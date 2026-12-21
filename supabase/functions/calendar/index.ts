// Trainvo calendar feed: GET /functions/v1/calendar?t=<cal_token>
// Returns an iCalendar (.ics) feed of the trainer's planned "with you" sessions.
// Turned on and off by the trainer in the app (trainers.settings.cal + cal_token).
import { createClient } from "jsr:@supabase/supabase-js@2";

const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { return Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"))[0] as string; } catch { return ""; } })();
const db = createClient(Deno.env.get("SUPABASE_URL")!, key, {
  auth: { persistSession: false },
});

const esc = (s: string) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (line: string) => {
  const out: string[] = [];
  let s = line;
  while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); }
  out.push(s);
  return out.join("\r\n");
};
const ymd = (k: string) => k.replace(/-/g, "");
const addMin = (k: string, hm: string, mins: number) => {
  const [y, mo, d] = k.split("-").map(Number);
  const [h, mi] = hm.split(":").map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi + mins));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}T${p(t.getUTCHours())}${p(t.getUTCMinutes())}00`;
};
const nextDay = (k: string) => {
  const [y, mo, d] = k.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, "");
};

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const t = url.searchParams.get("t") || (url.pathname.match(/([0-9a-f-]{36})(?:\.ics)?$/i) || [])[1] || "";
  if (!/^[0-9a-f-]{36}$/i.test(t)) return new Response("Not found", { status: 404 });
  const { data, error } = await db.rpc("cal_feed", { p_token: t });
  if (error) { console.error("cal_feed", error.message); return new Response("Calendar is unavailable right now", { status: 503 }); }
  if (!data) return new Response("Not found", { status: 404 });

  const now = new Date();
  const from = new Date(now.getTime() - 30 * 864e5).toISOString().slice(0, 10);
  const to = new Date(now.getTime() + 180 * 864e5).toISOString().slice(0, 10);
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Trainvo//Calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Trainvo sessions", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
  ];
  for (const c of data.clients || []) {
    const days: Record<string, string> = {};
    for (const p of c.programs || []) for (const d of p.days || []) days[d.id] = d.name;
    for (const [k, items] of Object.entries(c.plan || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < from || k > to || !Array.isArray(items)) continue;
      for (const it of items as any[]) {
        if (it.mode === "solo") continue;
        const wname = days[it.did] || "Workout";
        lines.push("BEGIN:VEVENT", `UID:${it.id}@trainvo.app`, `DTSTAMP:${stamp}`);
        if (it.at && /^\d{2}:\d{2}$/.test(it.at)) {
          const len = Number(it.len) > 0 ? Number(it.len) : 60;
          lines.push(`DTSTART:${addMin(k, it.at, 0)}`, `DTEND:${addMin(k, it.at, len)}`);
        } else {
          lines.push(`DTSTART;VALUE=DATE:${ymd(k)}`, `DTEND;VALUE=DATE:${nextDay(k)}`);
        }
        lines.push(fold(`SUMMARY:${esc("Trainvo session (" + (c.name || "Client").trim().split(/\s+/).map((w: string) => (w[0] || "").toUpperCase()).join("") + ")")} · ${esc(wname)}`), fold(`DESCRIPTION:${esc("Session planned in Trainvo")}`), "END:VEVENT");
      }
    }
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="trainvo.ics"',
      "Cache-Control": "max-age=900",
    },
  });
});
