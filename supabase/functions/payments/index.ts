// Trainvo payments (not published yet; only shown in the app's beta mode).
// Two money flows, both through Stripe:
//   1. Clients pay their trainer for a session package. Each trainer links their own Stripe account (Stripe Connect,
//      Express); the charge is made on the trainer's account, so the money goes straight to them.
//   2. Trainers pay Trainvo a monthly subscription (Stripe Checkout + Billing portal on Trainvo's own account).
// Routes (under /functions/v1/payments):
//   GET  /status             trainer  -> {configured, connected, charges, plan, plan_until, sub_price}
//   POST /connect {back}     trainer  -> {url} Stripe onboarding for the trainer's payout account
//   POST /dashboard          trainer  -> {url} Stripe Express dashboard (payouts, refunds)
//   POST /checkout {ct, req, back}  client -> {url} pay a payment request the trainer sent
//   POST /subscribe {back}   trainer  -> {url} start the Trainvo subscription
//   POST /portal {back}      trainer  -> {url} manage / cancel the subscription
//   POST /webhook            Stripe   -> marks payments paid, adds the sessions, updates the plan
// Trainer payout accounts use Accounts v2: Stripe collects its fees from the trainer and Stripe (not Trainvo) is
// liable for negative balances (losses_collector: stripe). Client payments are direct charges on the trainer's account.
// Every request pins API_VERSION, and create calls send an idempotency key so a retry never makes a duplicate.
// Webhooks re-fetch the object from Stripe before changing anything, so a late or repeated event can't apply stale data.
// Secrets: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (platform events), STRIPE_CONNECT_WEBHOOK_SECRET (connected
// account events), STRIPE_PRICE_ID (the Trainvo monthly price). Use test keys (sk_test_...) until launch.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
const PRICE = Deno.env.get('STRIPE_PRICE_ID') ?? '';
const APP = 'https://trainvo.app/';
// Pricing: free up to FREE_CLIENTS clients, Trainvo Pro (STRIPE_PRICE_ID, $19/month) unlimited, 30-day trial.
// No platform fee on client payments: checkout sessions never set application_fee_amount.
const TRIAL_DAYS = 30, FREE_CLIENTS = 5;
const API_VERSION = '2026-11-18.endive';
const ALLOWED = ['https://trainvo.app', 'https://www.trainvo.app', 'https://angswheeler-alt.github.io', 'capacitor://localhost'];

function cors(origin: string | null) {
  const o = origin && (ALLOWED.includes(origin) || origin.startsWith('http://localhost')) ? origin : ALLOWED[0];
  return { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Vary': 'Origin' };
}
const json = (b: unknown, origin: string | null, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
const safeBack = (b: unknown) => { const s = String(b || APP); return ALLOWED.some(a => s.startsWith(a)) || s.startsWith('http://localhost') ? s.split('#')[0] : APP; };

// Stripe's API takes form fields; nested objects become a[b][c]=v.
function form(o: Record<string, unknown>, pre = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const key = pre ? `${pre}[${k}]` : k;
    if (typeof v === 'object') form(v as Record<string, unknown>, key, out); else out.append(key, String(v));
  }
  return out;
}
// deno-lint-ignore no-explicit-any
async function stripe(path: string, body?: Record<string, unknown>, account?: string, method = 'POST', idem?: string): Promise<any> {
  const h: Record<string, string> = { Authorization: `Bearer ${KEY}`, 'Stripe-Version': API_VERSION };
  if (account) h['Stripe-Account'] = account;
  if (idem) h['Idempotency-Key'] = idem;
  if (body) h['Content-Type'] = 'application/x-www-form-urlencoded';
  const r = await fetch(`https://api.stripe.com/v1/${path}`, { method: body ? 'POST' : method, headers: h, body: body ? form(body) : undefined });
  const d = await r.json();
  if (!r.ok) throw new Error(`stripe ${path} ${r.status}: ${d?.error?.message ?? ''}`);
  return d;
}
// Accounts v2 takes JSON bodies.
// deno-lint-ignore no-explicit-any
async function stripe2(path: string, body?: Record<string, unknown>, idem?: string): Promise<any> {
  const h: Record<string, string> = { Authorization: `Bearer ${KEY}`, 'Stripe-Version': API_VERSION, 'Content-Type': 'application/json' };
  if (idem) h['Idempotency-Key'] = idem;
  const r = await fetch(`https://api.stripe.com/v2/${path}`, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json();
  if (!r.ok) throw new Error(`stripe v2 ${path} ${r.status}: ${d?.error?.message ?? ''}`);
  return d;
}
// Short stable key: same operation + same inputs within a 10-minute window = same Stripe object (stops double taps).
async function idemKey(...parts: unknown[]) {
  const win = Math.floor(Date.now() / 600000);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode([...parts, win].join('|')));
  return Array.from(new Uint8Array(buf)).slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}
// Can this trainer take card payments yet? v2 accounts report it on the merchant configuration; older v1 accounts on charges_enabled.
async function chargesReady(acct: string): Promise<boolean> {
  try { const a = await stripe2(`core/accounts/${acct}?include=configuration.merchant`); return a?.configuration?.merchant?.capabilities?.card_payments?.status === 'active'; }
  catch { try { const a = await stripe(`accounts/${acct}`, undefined, undefined, 'GET'); return !!a.charges_enabled; } catch { return false; } }
}

async function trainerFrom(req: Request) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  const { data } = await db.from('trainers').select('id, name, stripe_account, stripe_customer, plan, plan_until, active').eq('id', u.user.id).maybeSingle();
  return data ? { ...data, email: u.user.email } : null;
}

const enc = new TextEncoder();
async function hmac(secret: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(msg)))).map(b => b.toString(16).padStart(2, '0')).join('');
}
async function verify(raw: string, sig: string | null): Promise<boolean> {
  if (!sig) return false;
  const parts = Object.fromEntries(sig.split(',').map(p => p.split('=') as [string, string]));
  const t = parts.t; const v1s = sig.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  if (!t || !v1s.length || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  for (const sec of [Deno.env.get('STRIPE_WEBHOOK_SECRET'), Deno.env.get('STRIPE_CONNECT_WEBHOOK_SECRET')]) {
    if (!sec) continue;
    const want = await hmac(sec, `${t}.${raw}`);
    if (v1s.includes(want)) return true;
  }
  return false;
}

// deno-lint-ignore no-explicit-any
async function onCheckoutDone(ev: any) {
  // Re-fetch the session (on the trainer's account for package payments) instead of trusting the event body.
  const s = await stripe(`checkout/sessions/${ev.data.object.id}`, undefined, ev.account || undefined, 'GET');
  if (s.payment_status !== 'paid') return;
  const m = s.metadata ?? {};
  if (m.kind === 'package') {
    const { data: rec } = await db.from('payments').select('amount, trainer_id').eq('id', s.id).maybeSingle();
    if (rec && (rec.amount !== s.amount_total || rec.trainer_id !== m.trainer_id)) { console.error('payment mismatch', s.id); return; }
    const { data: pay } = await db.from('payments').select('status').eq('id', s.id).maybeSingle();
    if (pay?.status === 'paid') return;                                  // Stripe can send an event twice
    const { data: c } = await db.from('clients').select('id, data').eq('id', m.client_id).eq('trainer_id', m.trainer_id).maybeSingle();
    if (c) {
      const d = c.data ?? {}; const pkg = { buys: [], ...(d.pkg ?? {}) };
      const amt = (s.amount_total ?? 0) / 100;
      pkg.buys = [...(pkg.buys ?? []), { id: crypto.randomUUID().slice(0, 11), at: Date.now(), n: Number(m.n) || 0, note: `Paid $${amt.toFixed(2)} in the app` }];
      const reqs = (d.payReqs ?? []).map((r: { id: string }) => r.id === m.req_id ? { ...r, paid: Date.now() } : r);
      await db.from('clients').update({ data: { ...d, pkg, payReqs: reqs } }).eq('id', c.id);
    }
    await db.from('payments').upsert({ id: s.id, trainer_id: m.trainer_id, client_id: m.client_id, kind: 'package', amount: s.amount_total ?? 0, currency: s.currency ?? 'usd', status: 'paid', meta: { n: Number(m.n) || 0, req: m.req_id } });
  } else if (m.kind === 'subscription') {
    const tid = s.client_reference_id;
    await db.from('trainers').update({ plan: 'pro', stripe_customer: s.customer }).eq('id', tid);
    await db.from('payments').upsert({ id: s.id, trainer_id: tid, kind: 'subscription', amount: s.amount_total ?? 0, currency: s.currency ?? 'usd', status: 'paid', meta: { subscription: s.subscription } });
  }
}
// deno-lint-ignore no-explicit-any
async function onSubscription(subId: string) {
  const sub = await stripe(`subscriptions/${subId}`, undefined, undefined, 'GET');
  const live = ['active', 'trialing', 'past_due'].includes(sub.status);
  const until = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
  await db.from('trainers').update({ plan: live ? 'pro' : null, plan_until: until ? new Date(until * 1000).toISOString() : null }).eq('stripe_customer', sub.customer);
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  const path = new URL(req.url).pathname.replace(/.*\/payments/, '') || '/';
  try {
    if (path === '/webhook') {
      const raw = await req.text();
      if (!(await verify(raw, req.headers.get('Stripe-Signature')))) return new Response('bad signature', { status: 400 });
      const ev = JSON.parse(raw);
      const o = ev.data?.object ?? {};
      if (ev.type === 'checkout.session.completed') {
        await onCheckoutDone(ev);
        if (o.mode === 'subscription' && o.subscription) await onSubscription(o.subscription);
      } else if (ev.type?.startsWith('customer.subscription.')) await onSubscription(o.id);
      else if (ev.type === 'invoice.paid' || ev.type === 'invoice.payment_failed') {
        // Renewal worked or failed: refresh the plan from the subscription's current status.
        const subId = o.parent?.subscription_details?.subscription ?? o.subscription;
        if (subId) await onSubscription(typeof subId === 'string' ? subId : subId.id);
      }
      return new Response('ok');
    }
    if (!KEY) return json({ configured: false }, origin);

    if (path === '/checkout' && req.method === 'POST') {
      const b = await req.json().catch(() => ({}));
      const { data: c } = await db.from('clients').select('id, trainer_id, data').eq('client_token', b.ct).eq('client_access', true).maybeSingle();
      if (!c) return json({ error: 'denied' }, origin, 403);
      const r = (c.data?.payReqs ?? []).find((x: { id: string; paid?: number }) => x.id === b.req && !x.paid);
      if (!r) return json({ error: 'gone' }, origin, 404);
      const { data: t } = await db.from('trainers').select('id, name, stripe_account').eq('id', c.trainer_id).single();
      if (!t?.stripe_account) return json({ error: 'trainer_not_ready' }, origin, 400);
      const amount = Math.round(Number(r.amount) * 100), n = Math.round(Number(r.n) || 0);
      if (!(amount >= 100 && amount <= 1000000)) return json({ error: 'amount' }, origin, 400);
      const back = safeBack(b.back);
      if (!(await chargesReady(t.stripe_account))) return json({ error: 'trainer_not_ready' }, origin, 400);
      const s = await stripe('checkout/sessions', {
        mode: 'payment',
        line_items: { 0: { quantity: 1, price_data: { currency: 'usd', unit_amount: amount, product_data: { name: n ? `${n} training session${n === 1 ? '' : 's'} with ${t.name || 'your trainer'}` : (r.note || 'Training') } } } },
        metadata: { kind: 'package', client_id: c.id, trainer_id: t.id, req_id: r.id, n },
        payment_intent_data: { metadata: { kind: 'package', client_id: c.id, trainer_id: t.id } },
        success_url: `${back}#paid=ok`, cancel_url: `${back}#paid=cancel`,
      }, t.stripe_account, 'POST', await idemKey('pkg', c.id, r.id, amount, n, back));
      await db.from('payments').upsert({ id: s.id, trainer_id: t.id, client_id: c.id, kind: 'package', amount, status: 'pending', meta: { n, req: r.id } });
      return json({ url: s.url }, origin);
    }

    const t = await trainerFrom(req);
    if (!t) return json({ error: 'denied' }, origin, 403);
    const b = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const back = safeBack(b.back);

    if (path === '/status') {
      let charges = false;
      if (t.stripe_account) charges = await chargesReady(t.stripe_account);
      let price = null;
      if (PRICE) { try { const p = await stripe(`prices/${PRICE}`, undefined, undefined, 'GET'); price = { amount: p.unit_amount, interval: p.recurring?.interval }; } catch { /* none */ } }
      return json({ configured: true, test: KEY.startsWith('sk_test_'), connected: !!t.stripe_account, charges, plan: t.plan, plan_until: t.plan_until, sub_price: price, trial_days: TRIAL_DAYS, free_clients: FREE_CLIENTS, trial_ok: !t.stripe_customer || !(await stripe(`subscriptions?customer=${t.stripe_customer}&status=all&limit=1`, undefined, undefined, 'GET').catch(() => ({ data: [] }))).data?.length }, origin);
    }
    if (path === '/connect') {
      let acct = t.stripe_account;
      if (!acct) {
        const a = await stripe2('core/accounts', {
          contact_email: t.email, display_name: t.name || undefined, dashboard: 'express',
          identity: { country: 'us', entity_type: 'individual' },
          configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
          defaults: { currency: 'usd', locales: ['en-US'], responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' } },
          metadata: { trainer_id: t.id },
        }, `acct-${t.id}`);
        acct = a.id;
        await db.from('trainers').update({ stripe_account: acct }).eq('id', t.id);
      }
      let url = '';
      try {
        const link = await stripe2('core/account_links', { account: acct, use_case: { type: 'account_onboarding', account_onboarding: { configurations: ['merchant'], refresh_url: `${back}#pay=retry`, return_url: `${back}#pay=linked` } } });
        url = link.url;
      } catch (e) {
        if (!String(e).includes(' 400') && !String(e).includes(' 404')) throw e;   // older v1 account: use v1 links
        url = (await stripe('account_links', { account: acct, type: 'account_onboarding', refresh_url: `${back}#pay=retry`, return_url: `${back}#pay=linked` })).url;
      }
      return json({ url }, origin);
    }
    if (path === '/dashboard') {
      if (!t.stripe_account) return json({ error: 'not_connected' }, origin, 400);
      try {
        const l = await stripe2('core/account_links', { account: t.stripe_account, use_case: { type: 'account_dashboard', account_dashboard: { refresh_url: `${back}#pay=dash` } } });
        return json({ url: l.url }, origin);
      } catch {
        const l = await stripe(`accounts/${t.stripe_account}/login_links`, {});
        return json({ url: l.url }, origin);
      }
    }
    if (path === '/subscribe') {
      if (!PRICE) return json({ error: 'no_price' }, origin, 400);
      let cus = t.stripe_customer;
      if (!cus) { const c = await stripe('customers', { email: t.email, name: t.name || undefined, metadata: { trainer_id: t.id } }, undefined, 'POST', `cus-${t.id}`); cus = c.id; await db.from('trainers').update({ stripe_customer: cus }).eq('id', t.id); }
      // One 30-day free trial per trainer: only if this customer never had a subscription.
      const prior = await stripe(`subscriptions?customer=${cus}&status=all&limit=1`, undefined, undefined, 'GET');
      const trial = !(prior?.data?.length);
      const s = await stripe('checkout/sessions', { mode: 'subscription', customer: cus, client_reference_id: t.id, line_items: { 0: { price: PRICE, quantity: 1 } },
        subscription_data: trial ? { trial_period_days: TRIAL_DAYS, metadata: { trainer_id: t.id } } : { metadata: { trainer_id: t.id } },
        metadata: { kind: 'subscription' }, success_url: `${back}#sub=ok`, cancel_url: `${back}#sub=cancel` },
        undefined, 'POST', await idemKey('sub', t.id, cus, trial, back));
      return json({ url: s.url }, origin);
    }
    if (path === '/portal') {
      if (!t.stripe_customer) return json({ error: 'no_customer' }, origin, 400);
      const s = await stripe('billing_portal/sessions', { customer: t.stripe_customer, return_url: back }, undefined, 'POST', await idemKey('portal', t.id, back));
      return json({ url: s.url }, origin);
    }
    return json({ error: 'not_found' }, origin, 404);
  } catch (e) {
    console.error(e);
    return json({ error: 'server', detail: String(e).slice(0, 160) }, origin, 500);
  }
});
