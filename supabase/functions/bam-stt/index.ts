// 대나무숲: 외친 소리를 글로 바꿔요. 소리는 저장하지 않고 음성 인식에만 넘겨요.
// GEMINI_API_KEY가 없으면 ready:false라고 알려 주고, 화면은 직접 적기로 넘어가요.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MODEL = "gemini-3.5-flash-lite";

// 16 kHz mu-law(base64) -> 16비트 WAV(base64)
function toWav(b64: string): string {
  const s = atob(b64), n = s.length, buf = new Uint8Array(44 + n * 2), v = new DataView(buf.buffer);
  const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) buf[o + i] = t.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const y = s.charCodeAt(i) / 127.5 - 1; v.setInt16(44 + i * 2, Math.sign(y) * (Math.pow(256, Math.abs(y)) - 1) / 255 * 32767, true); }
  let r = ""; for (let i = 0; i < buf.length; i += 8192) r += String.fromCharCode(...buf.subarray(i, i + 8192));
  return btoa(r);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const key = Deno.env.get("GEMINI_API_KEY");
  if (req.method === "GET") return out({ ready: !!key });
  if (req.method !== "POST") return out({ error: "method" }, 405);
  if (!key) return out({ error: "not_ready" }, 503);
  let dev: unknown, audio: unknown;
  try { ({ dev, audio } = await req.json()); } catch { return out({ error: "bad_request" }, 400); }
  if (typeof dev !== "string" || typeof audio !== "string" || audio.length < 1000 || audio.length > 200000 || !/^[A-Za-z0-9+/]+=*$/.test(audio)) return out({ error: "bad_request" }, 400);

  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? null;
  const gate = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/bam_stt_gate", {
    method: "POST", headers: { "Content-Type": "application/json", apikey: svc, Authorization: "Bearer " + svc }, body: JSON.stringify({ p_dev: dev, p_ip: ip }),
  });
  if (!gate.ok) return out({ error: "too_fast" }, 429);

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [
        { text: "이 녹음에서 사람이 외친 말을 들리는 그대로 받아 적어 주세요. 한국어가 많고 욕설도 있을 수 있는데, 가리거나 순화하지 말고 그대로 적어요. 설명이나 따옴표 없이 받아 적은 글만 내보내요. 알아들을 수 있는 말이 없으면 아무것도 쓰지 마세요." },
        { inline_data: { mime_type: "audio/wav", data: toWav(audio) } },
      ] }],
      safetySettings: ["HARASSMENT", "HATE_SPEECH", "SEXUALLY_EXPLICIT", "DANGEROUS_CONTENT"].map((c) => ({ category: "HARM_CATEGORY_" + c, threshold: "BLOCK_NONE" })),
      generationConfig: { temperature: 0 },
    }),
  });
  if (!res.ok) { console.error("gemini", res.status, (await res.text()).slice(0, 300)); return out({ error: "stt_failed" }, 502); }
  const j = await res.json();
  const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text ?? "").join("").replace(/\s+/g, " ").trim().slice(0, 80);
  return out({ text });
});
