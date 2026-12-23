// Trainvo wearables: connects WHOOP or Oura (imports their workouts into Trainvo history) and Strava (posts finished
// Trainvo workouts there, with every set, rep and weight in the description).
// Routes (all under /functions/v1/wearables):
//   GET  /providers                         -> which providers are set up (have client id + secret)
//   POST /start {provider, ct} | {provider, cid} + trainer login -> {url} of the WHOOP/Oura approval page
//   GET  /callback?code&state               -> finishes the approval, stores tokens, first sync, back to the app
//   POST /sync {ct} | {cid} with Authorization: Bearer <trainer jwt>  -> import new workouts (throttled to 30 min)
//   POST /disconnect {provider, ct} | {provider, cid} + trainer jwt
//   POST /push {ct} | {cid} + trainer jwt, {s: {id, name, start, end, local, unit, exercises}} -> post one workout to Strava
// Secrets: WHOOP_CLIENT_ID/SECRET, OURA_CLIENT_ID/SECRET, STRAVA_CLIENT_ID/SECRET (set in Supabase, never in code).
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SVC = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(URL_, SVC, { auth: { persistSession: false } });
const SELF = `${URL_}/functions/v1/wearables`;
const APP = 'https://trainvo.app/';
const ALLOWED = ['https://trainvo.app', 'https://www.trainvo.app', 'https://angswheeler-alt.github.io', 'capacitor://localhost'];

type Prov = 'whoop' | 'oura' | 'strava';
const P = {
  whoop: {
    auth: 'https://api.prod.whoop.com/oauth/oauth2/auth',
    token: 'https://api.prod.whoop.com/oauth/oauth2/token',
    scope: 'offline read:workout',
  },
  oura: {
    auth: 'https://cloud.ouraring.com/oauth/authorize',
    token: 'https://api.ouraring.com/oauth/token',
    scope: 'workout',
  },
  strava: {
    auth: 'https://www.strava.com/oauth/authorize',
    token: 'https://www.strava.com/oauth/token',
    scope: 'activity:write',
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

// Workouts from the provider, in one shape.
type Wo = { id: string; name: string; start: number; end: number; day: string; kcal?: number; km?: number; avgHr?: number; strain?: number };
const RENAME: Record<string, string> = { weightlifting_msk: 'Weightlifting', weightlifting: 'Weightlifting', activity: 'Workout', strengthTraining: 'Strength Training', hiit: 'HIIT', other: 'Workout' };
const nice = (x: string) => RENAME[String(x || '')] ?? (String(x || 'Workout').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\bmsk\b/i, '').trim().replace(/\b\w/g, c => c.toUpperCase()) || 'Workout');
function localDay(iso: string, off?: string) {   // the workout's own calendar day where it happened
  const m = /^([+-])(\d\d):?(\d\d)$/.exec(off || '');
  const ms = new Date(iso).getTime() + (m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60000 : 0);
  return new Date(ms).toISOString().slice(0, 10);
}
async function pull(p: Prov, tok: string, days: number): Promise<Wo[]> {
  const end = new Date(Date.now() + 86400000), start = new Date(Date.now() - days * 86400000);
  if (p === 'whoop') {
    const q = `?limit=25&start=${start.toISOString()}&end=${end.toISOString()}`;
    const wo = await getAll(`https://api.prod.whoop.com/developer/v2/activity/workout${q}`, tok, 'records', 'nextToken', 'next_token');
    return wo.filter(w => w.start && w.end).map(w => { const sc = w.score ?? {}; return {
      id: 'wh_' + w.id, name: nice(w.sport_name), start: Date.parse(w.start), end: Date.parse(w.end), day: localDay(w.start, w.timezone_offset),
      kcal: sc.kilojoule != null ? Math.round(sc.kilojoule / 4.184) : undefined, km: sc.distance_meter ? Math.round(sc.distance_meter / 10) / 100 : undefined,
      avgHr: sc.average_heart_rate ?? undefined, strain: sc.strain != null ? Math.round(sc.strain * 10) / 10 : undefined }; });
  }
  const q = `?start_date=${ymd(start)}&end_date=${ymd(end)}`;
  const wo = await getAll(`https://api.ouraring.com/v2/usercollection/workout${q}`, tok, 'data', 'next_token', 'next_token');
  return wo.filter(w => w.start_datetime && w.end_datetime).map(w => ({
    id: 'oura_' + w.id, name: nice(w.label || w.activity), start: Date.parse(w.start_datetime), end: Date.parse(w.end_datetime), day: String(w.start_datetime).slice(0, 10),
    kcal: w.calories != null ? Math.round(w.calories) : undefined, km: w.distance ? Math.round(w.distance / 10) / 100 : undefined }));
}

// Import new workouts as finished sessions. Skips ones already imported (even if later deleted) and ones that
// overlap a workout already logged in Trainvo, so nothing is counted twice.
// deno-lint-ignore no-explicit-any
async function syncLink(link: any, force = false) {
  if (!force && link.last_sync && Date.now() - new Date(link.last_sync).getTime() < 30 * 60000) return { skipped: true };
  const tok = await freshToken(link);
  const W = await pull(link.provider, tok, link.last_sync ? 4 : 14);
  const seen = new Set<string>(link.seen ?? []);
  const fresh = W.filter(w => !seen.has(w.id) && w.end > w.start && w.end - w.start < 12 * 3600000);
  let added = 0;
  if (fresh.length) {
    const { data: cl } = await db.from('clients').select('data').eq('id', link.client_id).single();
    const self = !!cl?.data?.self;
    const since = Math.min(...fresh.map(w => w.start)) - 86400000;
    const { data: ss } = await db.from('sessions').select('id, data').eq('client_id', link.client_id);
    const mine = (ss ?? []).map(r => r.data).filter(d => d && d.start && d.start >= since && !String(d.id || '').match(/^(wh|oura)_/));
    const rows = [];
    for (const w of fresh) {
      seen.add(w.id);
      const overlap = mine.some(d => { const e = d.end || d.start + 3600000; return Math.min(e, w.end) - Math.max(d.start, w.start) > 0.5 * (w.end - w.start); });
      if (overlap) continue;
      const secs = Math.round((w.end - w.start) / 1000);
      const bits = [w.km ? `${w.km} km` : '', w.kcal ? `${w.kcal} kcal` : '', w.avgHr ? `avg HR ${w.avgHr}` : '', w.strain != null ? `strain ${w.strain}` : ''].filter(Boolean);
      const src = link.provider === 'whoop' ? 'WHOOP' : 'Oura';
      const data = { id: w.id, cid: link.client_id, pid: '', did: '', dayName: w.name, date: w.day, start: w.start, end: w.end, status: 'done',
        ...(self ? {} : { by: 'client' }), notes: `From ${src}${bits.length ? ' · ' + bits.join(' · ') : ''}`, src: link.provider, warmup: [], cooldown: [],
        exercises: [{ id: w.id + '_1', name: w.name, type: 'time', notes: '', ss: false, vid: '', rest: 0, alts: [],
          sets: [{ r: '', w: '', t: String(secs), ar: '', aw: '', at: String(secs), done: true }] }] };
      rows.push({ id: w.id, client_id: link.client_id, trainer_id: link.trainer_id, by: self ? 'trainer' : 'client', data });
    }
    if (rows.length) { const { error } = await db.from('sessions').upsert(rows, { onConflict: 'id', ignoreDuplicates: true }); if (error) throw error; added = rows.length; }
  }
  await db.from('wear_links').update({ last_sync: new Date().toISOString(), seen: [...seen].slice(-400) }).eq('client_id', link.client_id).eq('provider', link.provider);
  return { added };
}

// The workout as text: one line per exercise with each finished set, then a short footer.
// deno-lint-ignore no-explicit-any
function describe(s: any): string {
  const u = s.unit === 'kg' ? 'kg' : 'lb';
  const fmtT = (t: number) => t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : `${t}s`;
  const lines: string[] = [];
  let sets = 0;
  // deno-lint-ignore no-explicit-any
  for (const e of (s.exercises ?? []).slice(0, 40)) {
    // deno-lint-ignore no-explicit-any
    const done = (e.sets ?? []).filter((x: any) => x && x.done);
    if (!done.length) continue;
    sets += done.length;
    // deno-lint-ignore no-explicit-any
    const parts = done.slice(0, 15).map((x: any) => {
      if (e.type === 'time') { const t = Number(x.at || x.t) || 0; return (Number(x.aw || x.w) ? `${x.aw || x.w}${u} ` : '') + fmtT(t); }
      const w = x.aw || x.w, r = x.ar || x.r;
      return w && Number(w) ? `${w}×${r}` : `${r || '?'} reps`;
    });
    const hasW = e.type !== 'time' && done.some((x: any) => Number(x.aw || x.w));
    lines.push(`${String(e.name || 'Exercise').slice(0, 60)}: ${parts.join(', ')}${hasW ? ' ' + u : ''}`);
  }
  return [`${sets} sets`, ...lines, '', 'Logged with Trainvo · trainvo.app'].join('\n').slice(0, 1900);
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  const u = new URL(req.url), path = u.pathname.replace(/.*\/wearables/, '') || '/';
  try {
    if (path === '/providers') return json({ whoop: ready('whoop'), oura: ready('oura'), strava: ready('strava') }, origin);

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
      const q = new URLSearchParams({ response_type: 'code', client_id: cid(p), redirect_uri: `${SELF}/callback`, scope: P[p].scope, state, ...(p === 'strava' ? { approval_prompt: 'auto' } : {}) });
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
        expires_at: new Date(Date.now() + (t.expires_in ?? 3600) * 1000).toISOString(), last_sync: null, seen: [] as string[] };
      const { data: old } = await db.from('wear_links').select('seen').eq('client_id', c!.id).eq('provider', p).maybeSingle();
      link.seen = old?.seen ?? [];   // keep the list of already-imported workouts across reconnects
      await db.from('wear_links').upsert(link);
      if (p !== 'strava') { try { await syncLink(link, true); } catch (e) { console.error('first sync', e); } }
      return back(`wear=ok&provider=${p}`, to);
    }

    // Post one finished Trainvo workout to the person's Strava, once.
    if (req.method === 'POST' && path === '/push') {
      const b = await req.json().catch(() => ({}));
      const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
      const c = await whoClient(b.ct, b.ct ? null : jwt, b.cid);
      if (!c) return json({ error: 'denied' }, origin, 403);
      const { data: lk } = await db.from('wear_links').select('*').eq('client_id', c.id).eq('provider', 'strava').maybeSingle();
      if (!lk) return json({ skipped: 'not_connected' }, origin);
      const s = b.s ?? {};
      const sid = String(s.id || '').slice(0, 80);
      if (!sid || (lk.seen ?? []).includes(sid)) return json({ skipped: 'already' }, origin);
      const secs = Math.round((Number(s.end) - Number(s.start)) / 1000);
      if (!(secs >= 60 && secs < 12 * 3600)) return json({ skipped: 'length' }, origin);
      const desc = describe(s);
      const tok = await freshToken(lk);
      const r = await fetch('https://www.strava.com/api/v3/activities', { method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ name: String(s.name || 'Workout').slice(0, 90), sport_type: 'WeightTraining', type: 'WeightTraining', start_date_local: String(s.local || new Date(Number(s.start)).toISOString()).slice(0, 19) + 'Z', elapsed_time: String(secs), description: desc, trainer: '1' }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { console.error('strava', r.status, JSON.stringify(d).slice(0, 200)); return json({ error: 'strava', status: r.status }, origin, 502); }
      await db.from('wear_links').update({ seen: [...(lk.seen ?? []), sid].slice(-400) }).eq('client_id', c.id).eq('provider', 'strava');
      return json({ ok: true, id: d.id }, origin);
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
            else if (p === 'strava') await fetch('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { Authorization: `Bearer ${tok}` } });
            else await fetch(`https://api.ouraring.com/oauth/revoke?access_token=${encodeURIComponent(tok)}`);
          } catch (e) { console.error('revoke', e); }
        }
        await db.from('wear_links').delete().eq('client_id', c.id).eq('provider', p);
        return json({ ok: true }, origin);
      }
      const { data: links } = await db.from('wear_links').select('*').eq('client_id', c.id);
      const out: Record<string, unknown> = {};
      for (const l of (links ?? []).filter(l => l.provider !== 'strava')) { try { out[l.provider] = await syncLink(l, !!b.force); } catch (e) { console.error(e); out[l.provider] = { error: String(e).slice(0, 120) }; } }
      return json({ ok: true, result: out }, origin);
    }
    return json({ error: 'not_found' }, origin, 404);
  } catch (e) {
    console.error(e);
    return path === '/callback' ? back('wear=error') : json({ error: 'server' }, origin, 500);
  }
});
