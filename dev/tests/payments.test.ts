// Mocked-Stripe test of the payments function: captures the Deno.serve handler and fakes Stripe + Supabase REST.
const calls: {url:string,method:string,headers:Record<string,string>,body:string}[] = [];
const dbRows: Record<string, any[]> = { trainers: [{ id:'t1', name:'Sam', stripe_account:null, stripe_customer:'cus_1', plan:null, plan_until:null, active:true }], payments: [], clients: [] };
const enc = new TextEncoder();
Deno.env.set('SUPABASE_URL','https://db.test'); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','x');
Deno.env.set('STRIPE_SECRET_KEY','sk_test_x'); Deno.env.set('STRIPE_PRICE_ID','price_1'); Deno.env.set('STRIPE_WEBHOOK_SECRET','whsec_t');
let subStatus = 'trialing';
const realFetch = globalThis.fetch;
globalThis.fetch = async (input: any, init: any = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  const headers: Record<string,string> = {}; new Headers(init.headers||{}).forEach((v,k)=>headers[k]=v);
  const body = init.body ? String(init.body) : '';
  calls.push({ url, method: init.method||'GET', headers, body });
  const j = (o: unknown, st=200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });
  if (url.startsWith('https://db.test/auth/v1/user')) return j({ id:'t1', email:'s@x.com' });
  if (url.startsWith('https://db.test/rest/v1/')) {
    const table = new URL(url).pathname.split('/').pop()!;
    const m = init.method||'GET';
    if (m === 'PATCH') { const patch = JSON.parse(body); dbRows[table].forEach(r=>Object.assign(r,patch)); return j([]); }
    if (m === 'POST') { const row = JSON.parse(body); const arr = Array.isArray(row)?row:[row]; arr.forEach(r=>{ const i = dbRows[table].findIndex(x=>x.id===r.id); if(i>=0) dbRows[table][i]={...dbRows[table][i],...r}; else dbRows[table].push(r) }); return j([]); }
    const accept = headers['accept']||''; const rows = dbRows[table];
    return accept.includes('vnd.pgrst.object') ? j(rows[0] ?? null) : j(rows);
  }
  if (url.includes('api.stripe.com/v2/core/accounts') && m(init)==='POST') return j({ id:'acct_v2' });
  if (url.includes('api.stripe.com/v2/core/account_links')) return j({ url:'https://connect.stripe.com/onb' });
  if (url.includes('api.stripe.com/v2/core/accounts/acct_v2')) return j({ configuration:{ merchant:{ capabilities:{ card_payments:{ status:'active' } } } } });
  if (url.includes('/v1/subscriptions/sub_1')) return j({ id:'sub_1', status: subStatus, customer:'cus_1', items:{ data:[{ current_period_end: 1800000000 }] } });
  if (url.includes('/v1/subscriptions?')) return j({ data: [] });
  if (url.includes('/v1/checkout/sessions/cs_1')) return j({ id:'cs_1', mode:'subscription', payment_status:'no_payment_required', subscription:'sub_1', customer:'cus_1', client_reference_id:'t1', metadata:{ kind:'subscription' } });
  if (url.includes('/v1/checkout/sessions')) return j({ id:'cs_new', url:'https://checkout.stripe.com/x' });
  if (url.includes('/v1/prices/')) return j({ unit_amount:1900, recurring:{ interval:'month' } });
  return j({ error:{ message:'unmocked '+url } }, 500);
};
function m(init: any){ return init.method || (init.body ? 'POST' : 'GET'); }
let handler: (r: Request) => Promise<Response> = null as any;
// @ts-ignore capture
Deno.serve = (h: any) => { handler = h; return {} as any; };
await import('../../supabase/functions/payments/index.ts');
const F = 'https://x.supabase.co/functions/v1/payments';
async function sign(raw: string){ const t = Math.floor(Date.now()/1000); const k = await crypto.subtle.importKey('raw', enc.encode('whsec_t'), {name:'HMAC',hash:'SHA-256'}, false, ['sign']); const sig = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(`${t}.${raw}`)))).map(b=>b.toString(16).padStart(2,'0')).join(''); return `t=${t},v1=${sig}`; }
const ok = (c: boolean, msg: string) => { console.log((c?'PASS ':'FAIL ')+msg); if(!c) Deno.exitCode = 1; };

// 1. connect creates a v2 account with Stripe-owned losses, pinned version, idempotency key
let r = await handler(new Request(F+'/connect', { method:'POST', headers:{ Authorization:'Bearer jwt', 'content-type':'application/json' }, body: JSON.stringify({ back:'https://trainvo.app/' }) }));
let jb = await r.json(); ok(jb.url === 'https://connect.stripe.com/onb', 'connect returns onboarding url');
const acc = calls.find(c=>c.url.endsWith('/v2/core/accounts') )!;
const ab = JSON.parse(acc.body);
ok(ab.defaults.responsibilities.losses_collector==='stripe' && ab.defaults.responsibilities.fees_collector==='stripe' && ab.dashboard==='express', 'v2 account: Stripe owns losses and fees, express dashboard');
ok(acc.headers['stripe-version']==='2026-11-18.endive' && acc.headers['idempotency-key']==='acct-t1', 'pinned version + idempotency key on account create');
ok(dbRows.trainers[0].stripe_account==='acct_v2', 'account id saved');

// 2. status reports charges via v2 capability + trial eligibility
r = await handler(new Request(F+'/status', { headers:{ Authorization:'Bearer jwt' } })); jb = await r.json();
ok(jb.charges===true && jb.trial_ok===true && jb.sub_price.amount===1900, 'status: charges active, trial ok, $19 price');

// 3. subscribe: trial applied + idempotent repeat gives same key
calls.length = 0;
await handler(new Request(F+'/subscribe', { method:'POST', headers:{ Authorization:'Bearer jwt' }, body: JSON.stringify({ back:'https://trainvo.app/' }) }));
await handler(new Request(F+'/subscribe', { method:'POST', headers:{ Authorization:'Bearer jwt' }, body: JSON.stringify({ back:'https://trainvo.app/' }) }));
const subs = calls.filter(c=>c.url.endsWith('/v1/checkout/sessions'));
ok(subs.length===2 && subs[0].headers['idempotency-key']===subs[1].headers['idempotency-key'], 'double tap on subscribe reuses one idempotency key');
ok(decodeURIComponent(subs[0].body).includes('subscription_data[trial_period_days]=30'), '30-day trial on first subscription');

// 4. webhook: bad signature rejected
r = await handler(new Request(F+'/webhook', { method:'POST', headers:{ 'Stripe-Signature':'t=1,v1=bad' }, body:'{}' }));
ok(r.status===400, 'bad signature rejected');

// 5. trial checkout completed -> plan pro via fresh subscription fetch
let raw = JSON.stringify({ type:'checkout.session.completed', data:{ object:{ id:'cs_1', mode:'subscription', subscription:'sub_1', payment_status:'no_payment_required' } } });
r = await handler(new Request(F+'/webhook', { method:'POST', headers:{ 'Stripe-Signature': await sign(raw) }, body: raw }));
ok(r.status===200 && dbRows.trainers[0].plan==='pro', 'trial checkout makes the trainer Pro');

// 6. failed renewal then cancel: an old payload saying active cannot keep Pro, because status is re-fetched
subStatus = 'canceled';
raw = JSON.stringify({ type:'invoice.payment_failed', data:{ object:{ parent:{ subscription_details:{ subscription:'sub_1' } } } } });
await handler(new Request(F+'/webhook', { method:'POST', headers:{ 'Stripe-Signature': await sign(raw) }, body: raw }));
ok(dbRows.trainers[0].plan===null, 'invoice event refreshes plan from current subscription (canceled -> free)');
raw = JSON.stringify({ type:'customer.subscription.updated', data:{ object:{ id:'sub_1', status:'active', customer:'cus_1' } } });
await handler(new Request(F+'/webhook', { method:'POST', headers:{ 'Stripe-Signature': await sign(raw) }, body: raw }));
ok(dbRows.trainers[0].plan===null, 'stale "active" event payload is ignored in favor of fresh status');
subStatus = 'active';
raw = JSON.stringify({ type:'invoice.paid', data:{ object:{ subscription:'sub_1' } } });
await handler(new Request(F+'/webhook', { method:'POST', headers:{ 'Stripe-Signature': await sign(raw) }, body: raw }));
ok(dbRows.trainers[0].plan==='pro', 'invoice.paid restores Pro');
