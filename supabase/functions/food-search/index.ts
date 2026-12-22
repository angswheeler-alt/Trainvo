// Trainvo food search: proxies USDA FoodData Central so the API key stays on the server.
// Public by design (clients sign in by name only); it only reads public USDA data.
// Body {q} searches by words; body {upc} looks up a packaged food by its barcode.
// Plain foods (USDA Standard Reference) are built into the app itself, so word searches
// here only add mixed dishes (FNDDS) and branded foods.
// Key comes from the FDC_API_KEY secret, or else from the server-only app_secrets table.
let KEY = Deno.env.get('FDC_API_KEY') ?? '';
async function getKey(): Promise<string> {
  if (KEY) return KEY;
  const url = Deno.env.get('SUPABASE_URL'), svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !svc) return '';
  try {
    const r = await fetch(`${url}/rest/v1/app_secrets?name=eq.FDC_API_KEY&select=value`, { headers: { apikey: svc, Authorization: `Bearer ${svc}` } });
    const rows = r.ok ? await r.json() : [];
    KEY = String(rows[0]?.value || '').trim();
  } catch (e) { console.error('key lookup failed', e); }
  return KEY;
}
// The iPhone app runs from capacitor://localhost.
const ALLOWED = ['https://trainvo.app', 'https://www.trainvo.app', 'https://angswheeler-alt.github.io', 'capacitor://localhost'];
const BASE = 'https://api.nal.usda.gov/fdc/v1/foods/search';

function cors(origin: string | null) {
  const o = origin && (ALLOWED.includes(origin) || origin.startsWith('http://localhost')) ? origin : ALLOWED[0];
  return {
    'Access-Control-Allow-Origin': o,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
const json = (body: unknown, origin: string | null, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } });

const small = new Set(['and', 'or', 'with', 'in', 'of', 'the', 'a', 'to', 'for', 'from', 'w/', 'no']);
function title(s: string) {
  return s.toLowerCase().split(/\s+/).map((w, i) => (i > 0 && small.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
function frac(t: string): number {
  t = t.trim();
  const m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/); if (m) return +m[1] + +m[2] / +m[3];
  const f = t.match(/^(\d+)\/(\d+)$/); if (f) return +f[1] / +f[2];
  const n = parseFloat(t); return isNaN(n) ? 1 : n;
}
// deno-lint-ignore no-explicit-any
function nut(f: any, nums: string[]): number | null {
  for (const n of nums) {
    // deno-lint-ignore no-explicit-any
    const x = (f.foodNutrients || []).find((v: any) => String(v.nutrientNumber) === n);
    if (x && typeof x.value === 'number') return x.value;
  }
  return null;
}
// USDA's branded data has placeholder rows uploaded by companies ("#TEST#", "1 Test", "1").
// Hide anything whose name is a test marker or has fewer than 3 letters.
// deno-lint-ignore no-explicit-any
function junk(f: any): boolean {
  const d = String(f.description || '').trim();
  if ((d.match(/[a-z]/gi) || []).length < 3) return true;
  if (/^#|#test#|\btest(ing)?\b|\bdo not use\b|\bplaceholder\b|\bsample product\b/i.test(d)) return true;
  return false;
}
// deno-lint-ignore no-explicit-any
function mapFood(f: any) {
  const p = nut(f, ['203']) ?? 0, c = nut(f, ['205']) ?? 0, fat = nut(f, ['204']) ?? 0;
  let cal = nut(f, ['208', '958', '957']);
  if (cal == null) cal = Math.round(4 * p + 4 * c + 9 * fat);
  const units: [string, number][] = [];
  for (const m of (f.foodMeasures || [])) {
    const t = String(m.disseminationText || '').trim();
    const g = Number(m.gramWeight);
    if (!t || !g || /quantity not specified/i.test(t)) continue;
    const mm = t.match(/^([\d.\/\s]+)\s+(.+)$/);
    const amt = mm ? frac(mm[1]) : 1;
    const label = (mm ? mm[2] : t).replace(/\s+/g, ' ').slice(0, 40);
    if (!units.some(u => u[0] === label)) units.push([label, Math.round((g / amt) * 10) / 10]);
    if (units.length >= 5) break;
  }
  const branded = f.dataType === 'Branded';
  const su = String(f.servingSizeUnit || '').toLowerCase();
  if (branded && f.servingSize && ['g', 'grm', 'ml', 'mlt'].includes(su)) {
    const h = String(f.householdServingFullText || '').trim();
    units.unshift([h ? `serving (${h.toLowerCase()})`.slice(0, 40) : `serving (${f.servingSize} ${su.startsWith('m') ? 'ml' : 'g'})`, Number(f.servingSize)]);
  }
  let name = title(String(f.description || '').replace(/,\s*UPC.*$/i, ''));
  const brand = f.brandName || f.brandOwner;
  if (branded && brand) name = `${name} (${title(String(brand))})`;
  return { n: name.slice(0, 90), src: branded ? 'Brand' : 'USDA', cal: Math.round(cal), p: +p.toFixed(1), c: +c.toFixed(1), f: +fat.toFixed(1), units };
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return json({ error: 'method' }, origin, 405);
  const key = await getKey();
  if (!key) return json({ error: 'no_key', foods: [] }, origin);
  let q = '';
  let upc = '';
  try { const b = await req.json(); q = String(b.q || '').trim(); upc = String(b.upc || '').replace(/\D/g, ''); } catch { /* empty */ }
  if (upc) {
    if (upc.length < 8 || upc.length > 14) return json({ foods: [] }, origin);
    const norm = (s: string) => String(s || '').replace(/\D/g, '').replace(/^0+/, '');
    try {
      const r = await fetch(`${BASE}?api_key=${key}&query=${upc}&pageSize=25&dataType=Branded`);
      const d = r.ok ? await r.json() : { foods: [] };
      // deno-lint-ignore no-explicit-any
      const hit = (d.foods || []).filter((f: any) => norm(f.gtinUpc) === norm(upc) && !junk(f)).slice(0, 3).map(mapFood);
      return json({ foods: hit }, origin);
    } catch (e) { console.error(e); return json({ error: 'upstream', foods: [] }, origin, 502); }
  }
  if (q.length < 2 || q.length > 60) return json({ foods: [] }, origin);
  const url = (types: string, n: number) => `${BASE}?api_key=${key}&query=${encodeURIComponent(q)}&pageSize=${n}&dataType=${encodeURIComponent(types)}`;
  try {
    const [gen, br] = await Promise.all([
      fetch(url('Survey (FNDDS)', 10)).then(r => r.ok ? r.json() : { foods: [] }),
      fetch(url('Branded', 14)).then(r => r.ok ? r.json() : { foods: [] }),
    ]);
    const seen = new Set<string>();
    const out = [...(gen.foods || []), ...(br.foods || [])].filter(f => !junk(f)).map(mapFood).filter(x => {
      const k = x.n.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true;
    }).slice(0, 16);
    return json({ foods: out }, origin);
  } catch (e) {
    console.error(e);
    return json({ error: 'upstream', foods: [] }, origin, 502);
  }
});
