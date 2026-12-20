// 숨결 알림 보내기: 5분마다 예약 호출(pg_cron)로 깨어나, 각 기기가 정한 시각이 된 곳에만 "숨 고를 시간이에요"를 보내요.
// 테스트: POST { "test": "<endpoint>" } 는 그 기기(이미 구독된 경우만)에 바로 한 통 보내요.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

let cfg: Record<string, string> | null = null;
async function config() {
  if (cfg) return cfg;
  const { data, error } = await sb.from("sg_config").select("k,v");
  if (error) throw error;
  cfg = Object.fromEntries((data ?? []).map((r: { k: string; v: string }) => [r.k, r.v]));
  webpush.setVapidDetails("https://rladusgml190-debug.github.io/sumgyeol/", cfg.vapid_public, cfg.vapid_private);
  return cfg;
}

const MSGS: Record<string, { title: string; body: string }[]> = {
  night: [
    { title: "숨결", body: "잠들기 전, 숨 고를 시간이에요 🌙 오늘의 근심은 파도에 맡겨요" },
    { title: "숨결", body: "숨 고를 시간이에요. 1분만 밤바다에 다녀와요 🌊" },
  ],
  day: [
    { title: "숨결", body: "숨 고를 시간이에요 🌊 잠깐 바다에 다녀올까요?" },
    { title: "숨결", body: "쉬는 시간이에요. 숨 한 번, 파도 한 번 🌊" },
  ],
};
function pick(hhmm: string) {
  const h = +hhmm.slice(0, 2);
  const set = h >= 20 || h < 5 ? MSGS.night : MSGS.day;
  return set[Math.floor(Math.random() * set.length)];
}
function localNow(tz: string) {
  let parts: Intl.DateTimeFormatPart[];
  try { parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()); }
  catch { parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()); }
  const g = (t: string) => parts.find(p => p.type === t)!.value;
  return { day: `${g("year")}-${g("month")}-${g("day")}`, min: +g("hour") * 60 + +g("minute") };
}

type Row = { endpoint: string; p256dh: string; auth: string; times: string[]; tz: string; last_sent: Record<string, string>; fails: number };
async function send(r: Row, msg: { title: string; body: string }) {
  try {
    await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
      JSON.stringify({ ...msg, url: "https://rladusgml190-debug.github.io/sumgyeol/?from=push" }), { TTL: 1800, urgency: "normal" });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await sb.from("sg_push").delete().eq("endpoint", r.endpoint);
    else await sb.from("sg_push").update({ fails: (r.fails || 0) + 1 }).eq("endpoint", r.endpoint);
    console.log("push fail", code, String(e).slice(0, 200));
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const c = await config();
    const body = await req.json().catch(() => ({}));
    if (body && typeof body.test === "string") {
      const { data } = await sb.from("sg_push").select("*").eq("endpoint", body.test).maybeSingle();
      if (!data) return json({ ok: false, reason: "not subscribed" }, 404);
      const ok = await send(data as Row, { title: "숨결", body: "알림이 잘 와요! 정한 시간에 이렇게 알려 드릴게요 🌊" });
      return json({ ok });
    }
    if (req.headers.get("x-cron-secret") !== c.cron_secret) return json({ ok: false }, 401);
    const { data, error } = await sb.from("sg_push").select("*").lt("fails", 8);
    if (error) throw error;
    let sent = 0, due = 0;
    for (const r of (data ?? []) as Row[]) {
      const now = localNow(r.tz);
      const last = { ...(r.last_sent || {}) };
      let changed = false;
      for (const t of r.times || []) {
        const m = +t.slice(0, 2) * 60 + +t.slice(3, 5);
        const diff = now.min - m;
        if (diff >= 0 && diff < 15 && last[t] !== now.day) {
          due++;
          last[t] = now.day; changed = true;
          if (await send(r, pick(t))) sent++;
        }
      }
      if (changed) await sb.from("sg_push").update({ last_sent: last }).eq("endpoint", r.endpoint);
    }
    return json({ ok: true, checked: data?.length ?? 0, due, sent });
  } catch (e) {
    console.log("error", String(e));
    return json({ ok: false, error: String(e).slice(0, 200) }, 500);
  }
});
