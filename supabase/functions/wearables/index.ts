// Trainvo wearables: connects a client's WHOOP or Oura account and pulls daily sleep / recovery / activity.
// Routes (all under /functions/v1/wearables):
//   GET  /providers                         -> which providers are set up (have client id + secret)
//   POST /start {provider, ct} | {provider, cid} + trainer login -> {url} of the WHOOP/Oura approval page
//   GET  /callback?code&state               -> finishes the approval, stores tokens, first sync, back to the app
//   POST /sync {ct} | {cid} with Authorization: Bearer <trainer jwt>  -> refresh the last 14 days (throttled)
//   POST /disconnect {provider, ct} | {provider, cid} + trainer jwt
// Secrets: WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET, OURA_CLIENT_ID, OURA_CLIENT_SECRET (set in Supabase, never in code).
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SVC = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(URL_, SVC, { auth: { persistSession: false } });
const SELF = `${URL_}/functions/v1/wearables`;
const APP = 'https://trainvo.app/';
const ALLOWED = ['https://trainvo.app', 'https://www.trainvo.app', 'https://angswheeler-alt.github.io', 'capacitor://localhost'];

type Prov = 'whoop' | 'oura';
const P = {
  whoop: {
    auth: 'https://api.prod.whoop.com/oauth/oauth2/auth',
    token: 'https://api.prod.whoop.com/oauth/oauth2/token',
    scope: 'offline read:recovery read:sleep read:cycles read:workout',
  },
  oura: {
    auth: 'https://cloud.ouraring.com/oauth/authorize',
    token: 'https://api.ouraring.com/oauth/token',
    scope: 'daily workout',
  },
} as const;
const cid = (p: Prov) => Deno.env.get(p.toUpperCase() + '_CLIENT_ID') ?? '';
const csec = (p: Prov) => Deno.env.get(p.toUpperCase() + '_CLIENT_SECRET') ?? '';
const ready = (p: Prov) => !!(cid(p) && csec(p));

function cors(origin: string | null) {
  const o = origin && (ALLOWED.includes(origin) || origin.startsWith('http://localhost')) ? origin : ALLOWED[0];
  return { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Vary': 'Origin' };
}
const json = (b: unknown, origin: string | null, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
const back = (q: string, to = APP) => new Response(null, { status: 302, headers: { Location: `${to}#${q}` } });

// Who is asking: a client (by their client token) or a trainer (by their login) acting on one of their clients.
async function whoClient(ct?: string | null, jwt?: string | null, clientId?: string | null) {
  if (ct) {
    const { data } = await db.from('clients').select('id, trainer_id').eq('client_token', ct).eq('client_access', true).maybeSingle();
    return data;
  }
  if (jwt && clientId) {
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return null;
    const { data } = await db.from('clients').select('id, trainer_id').eq('id', clientId).eq('trainer_id', u.user.id).maybeSingle();
    return data;
  }
  return null;
}

async function tokenCall(p: Prov, body: Record<string, string>) {
  const r = await fetch(P[p].token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cid(p), client_secret: csec(p), ...body }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error(`token ${p} ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d as { access_token: string; refresh_token?: string; expires_in?: number };
}

// deno-lint-ignore no-explicit-any
async function freshToken(link: any): Promise<string> {
  const p = link.provider as Prov;
  if (link.expires_at && new Date(link.expires_at).getTime() > Date.now() + 120000) return link.access_token;
  if (!link.refresh_token) return link.access_token;
  const t = await tokenCall(p, { grant_type: 'refresh_token', refresh_token: link.refresh_token, ...(p === 'whoop' ? { scope: 'offline' } : {}) });
  const expires_at = new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString();
  await db.from('wear_links').update({ access_token: t.access_token, refresh_token: t.refresh_token ?? link.refresh_token, expires_at }).eq('client_id', link.client_id).eq('provider', p);
  return t.access_token;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
// deno-lint-ignore no-explicit-any
async function getAll(url: string, tok: string, key: string, nextParam: string, nextField: string): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const out: any[] = []; let next: string | null = null;
  for (let i = 0; i < 6; i++) {
    const u: string = next ? `${url}&${nextParam}=${encodeURIComponent(next)}` : url;
    const r: Response = await fetch(u, { headers: { Authorization: `Bearer ${tok}` } });
    if (!r.ok) throw new Error(`fetch ${r.status} ${u.split('?')[0]}`);
    // deno-lint-ignore no-explicit-any
    const d: any = await r.json();
    out.push(...(d[key] ?? []));
    next = d[nextField] ?? null;
    if (!next) break;
  }
  return out;
}

// One row per day with the numbers a trainer cares about. Missing values are left out.
type Day = { sleep_h?: number; sleep_score?: number; recovery?: number; readiness?: number; rhr?: number; hrv?: number; strain?: number; activity?: number; steps?: number; kcal?: number; workouts?: number };
async function pull(p: Prov, tok: string, days = 14): Promise<Record<string, Day>> {
  const end = new Date(Date.now() + 86400000), start = new Date(Date.now() - days * 86400000);
  const D: Record<string, Day> = {}; const at = (k: string) => (D[k] ??= {});
  if (p === 'whoop') {
    const base = 'https://api.prod.whoop.com/developer/v2';
    const q = `?limit=25&start=${start.toISOString()}&end=${end.toISOString()}`;
    const [cycles, rec, sleep, wo] = await Promise.all([
      getAll(`${base}/cycle${q}`, tok, 'records', 'nextToken', 'next_token'),
      getAll(`${base}/recovery${q}`, tok, 'records', 'nextToken', 'next_token'),
      getAll(`${base}/activity/sleep${q}`, tok, 'records', 'nextToken', 'next_token'),
      getAll(`${base}/activity/workout${q}`, tok, 'records', 'nextToken', 'next_token'),
    ]);
    const cycDay: Record<string, string> = {};
    for (const c of cycles) { const k = String(c.start).slice(0, 10); cycDay[c.id] = k; const s = c.score ?? {};
      if (s.strain != null) at(k).strain = Math.round(s.strain * 10) / 10; if (s.kilojoule != null) at(k).kcal = Math.round(s.kilojoule / 4.184); }
    for (const r of rec) { const k = cycDay[r.cycle_id] ?? String(r.created_at).slice(0, 10); const s = r.score ?? {};
      if (s.recovery_score != null) at(k).recovery = Math.round(s.recovery_score); if (s.resting_heart_rate != null) at(k).rhr = Math.round(s.resting_heart_rate);
      if (s.hrv_rmssd_milli != null) at(k).hrv = Math.round(s.hrv_rmssd_milli); }
    for (const s of sleep) { if (s.nap) continue; const k = String(s.end).slice(0, 10); const sc = s.score ?? {}, st = sc.stage_summary ?? {};
      const ms = (st.total_in_bed_time_milli ?? 0) - (st.total_awake_time_milli ?? 0); if (ms > 0) at(k).sleep_h = Math.round(ms / 360000) / 10;
      if (sc.sleep_performance_percentage != null) at(k).sleep_score = Math.round(sc.sleep_performance_percentage); }
    for (const w of wo) { const k = String(w.start).slice(0, 10); at(k).workouts = (at(k).workouts ?? 0) + 1; }
  } else {
    const base = 'https://api.ouraring.com/v2/usercollection';
    const q = `?start_date=${ymd(start)}&end_date=${ymd(end)}`;
    const [ds, sl, rd, act, wo] = await Promise.all([
      getAll(`${base}/daily_sleep${q}`, tok, 'data', 'next_token', 'next_token'),
      getAll(`${base}/sleep${q}`, tok, 'data', 'next_token', 'next_token'),
      getAll(`${base}/daily_readiness${q}`, tok, 'data', 'next_token', 'next_token'),
      getAll(`${base}/daily_activity${q}`, tok, 'data', 'next_token', 'next_token'),
      getAll(`${base}/workout${q}`, tok, 'data', 'next_token', 'next_token'),
    ]);
    for (const d of ds) if (d.score != null) at(d.day).sleep_score = d.score;
    for (const s of sl) { if (s.type && s.type !== 'long_sleep') continue; const k = s.day;
      if (s.total_sleep_duration) at(k).sleep_h = Math.round(s.total_sleep_duration / 360) / 10;
      if (s.average_hrv != null) at(k).hrv = Math.round(s.average_hrv); if (s.lowest_heart_rate != null) at(k).rhr = s.lowest_heart_rate; }
    for (const d of rd) if (d.score != null) at(d.day).readiness = d.score;
    for (const d of act) { const k = d.day; if (d.score != null) at(k).activity = d.score; if (d.steps != null) at(k).steps = d.steps; if (d.active_calories != null) at(k).kcal = d.active_calories; }
    for (const w of wo) { const k = w.day; if (k) at(k).workouts = (at(k).workouts ?? 0) + 1; }
  }
  return D;
}

// deno-lint-ignore no-explicit-any
async function syncLink(link: any, force = false) {
  if (!force && link.last_sync && Date.now() - new Date(link.last_sync).getTime() < 30 * 60000) return { skipped: true };
  const tok = await freshToken(link);
  const D = await pull(link.provider, tok);
  const rows = Object.entries(D).map(([day, data]) => ({ client_id: link.client_id, provider: link.provider, day, trainer_id: link.trainer_id, data, updated_at: new Date().toISOString() }));
  if (rows.length) await db.from('wear_daily').upsert(rows);
  await db.from('wear_links').update({ last_sync: new Date().toISOString() }).eq('client_id', link.client_id).eq('provider', link.provider);
  return { days: rows.length };
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  const u = new URL(req.url), path = u.pathname.replace(/.*\/wearables/, '') || '/';
  try {
    if (path === '/providers') return json({ whoop: ready('whoop'), oura: ready('oura') }, origin);

    // POST /start {provider, ct} or {provider, cid} + trainer login -> {url} to open for the approval page.
    if (req.method === 'POST' && path === '/start') {
      const b = await req.json().catch(() => ({}));
      const p = b.provider as Prov;
      if (!P[p] || !ready(p)) return json({ error: 'unavailable' }, origin, 400);
      const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const c = await whoClient(b.ct, b.ct ? null : jwt, b.cid);
      if (!c) return json({ error: 'denied' }, origin, 403);
      const ret = String(b.back || APP);
      const backTo = (ALLOWED.some(a => ret.startsWith(a)) || ret.startsWith('http://localhost') ? ret : APP).split('#')[0];
      const state = crypto.randomUUID().replace(/-/g, '');
      await db.from('wear_states').insert({ state, client_id: c.id, provider: p, back: backTo });
      const q = new URLSearchParams({ response_type: 'code', client_id: cid(p), redirect_uri: `${SELF}/callback`, scope: P[p].scope, state });
      return json({ url: `${P[p].auth}?${q}` }, origin);
    }

    if (path === '/callback') {
      const state = u.searchParams.get('state') ?? '', code = u.searchParams.get('code');
      const { data: st } = await db.from('wear_states').select('*').eq('state', state).maybeSingle();
      if (!st) return back('wear=expired');
      await db.from('wear_states').delete().eq('state', state);
      const to = st.back || APP;
      if (!code || Date.now() - new Date(st.created_at).getTime() > 15 * 60000) return back('wear=cancelled', to);
      const p = st.provider as Prov;
      const t = await tokenCall(p, { grant_type: 'authorization_code', code, redirect_uri: `${SELF}/callback` });
      const { data: c } = await db.from('clients').select('id, trainer_id').eq('id', st.client_id).single();
      const link = { client_id: c!.id, provider: p, trainer_id: c!.trainer_id, access_token: t.access_token, refresh_token: t.refresh_token ?? null,
        expires_at: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString(), last_sync: null };
      await db.from('wear_links').upsert(link);
      try { await syncLink(link, true); } catch (e) { console.error('first sync', e); }
      return back(`wear=ok&provider=${p}`, to);
    }

    if (req.method === 'POST' && (path === '/sync' || path === '/disconnect')) {
      const b = await req.json().catch(() => ({}));
      const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const c = await whoClient(b.ct, b.ct ? null : jwt, b.cid);
      if (!c) return json({ error: 'denied' }, origin, 403);
      if (path === '/disconnect') {
        const p = b.provider as Prov;
        const { data: lk } = await db.from('wear_links').select('*').eq('client_id', c.id).eq('provider', p).maybeSingle();
        if (lk) {   // best effort: also revoke Trainvo's access at WHOOP / Oura
          try {
            const tok = await freshToken(lk);
            if (p === 'whoop') await fetch('https://api.prod.whoop.com/developer/v2/user/access', { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } });
            else await fetch(`https://api.ouraring.com/oauth/revoke?access_token=${encodeURIComponent(tok)}`);
          } catch (e) { console.error('revoke', e); }
        }
        await db.from('wear_links').delete().eq('client_id', c.id).eq('provider', p);
        await db.from('wear_daily').delete().eq('client_id', c.id).eq('provider', p);
        return json({ ok: true }, origin);
      }
      const { data: links } = await db.from('wear_links').select('*').eq('client_id', c.id);
      const out: Record<string, unknown> = {};
      for (const l of links ?? []) { try { out[l.provider] = await syncLink(l, !!b.force); } catch (e) { console.error(e); out[l.provider] = { error: String(e).slice(0, 120) }; } }
      return json({ ok: true, result: out }, origin);
    }
    return json({ error: 'not_found' }, origin, 404);
  } catch (e) {
    console.error(e);
    return path === '/callback' ? back('wear=error') : json({ error: 'server' }, origin, 500);
  }
});
