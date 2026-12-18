// بيّاع — قراءة الشيك بالذكاء الاصطناعي (Gemini من جوجل، وإذا في مفتاح Anthropic بيستعمله)
// بيشتغل بس لصاحب محل اشتراكه شغّال. المفتاح بينحط بـ Secrets: GEMINI_API_KEY
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY"))!);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-device-id", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const PROMPT = `You read Palestinian/Israeli/Jordanian bank cheques (Arabic, Hebrew or English, often handwritten).
Return ONLY JSON with these keys (use null when you can't read it, never guess):
{"number": cheque serial number (digits only, from the MICR line or printed top),
 "bank": bank name in Arabic (e.g. "بنك فلسطين","البنك العربي","بنك القدس","البنك الإسلامي الفلسطيني","البنك الإسلامي العربي","بنك الاستثمار الفلسطيني","البنك الوطني","بنك الأردن","بنك القاهرة عمان","بنك الصفا", or the printed name),
 "branch": branch name or number,
 "account": account number,
 "amount": number (the amount in figures; if only words are clear, convert the words to a number),
 "currency": "ILS" | "JOD" | "USD" | other,
 "due_date": "YYYY-MM-DD" (the date written on the cheque),
 "payee": name written after "ادفعوا لأمر" / "Pay to",
 "drawer": account holder / signer name printed on the cheque,
 "amount_words": the amount written in words,
 "notes": anything important (e.g. crossed, endorsed on the back),
 "confidence": 0..1}`;

async function gemini(key: string, imgs: { mime: string; data: string }[]) {
  const parts: any[] = [{ text: PROMPT }, ...imgs.map(i => ({ inline_data: { mime_type: i.mime, data: i.data } }))];
  let last = "";
  for (const model of [Deno.env.get("GEMINI_MODEL") || "gemini-flash-latest", "gemini-2.5-flash", "gemini-2.0-flash"]) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { const t = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "{}"; return JSON.parse(t.replace(/^```json|```$/g, "").trim()); }
    last = j?.error?.message || String(r.status);
    if (r.status !== 404 && r.status !== 400) break; // الموديل مش موجود: جرّب اللي بعده
  }
  throw new Error(last);
}
async function claude(key: string, imgs: { mime: string; data: string }[]) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: Deno.env.get("ANTHROPIC_MODEL") || "claude-haiku-5-5", max_tokens: 800,
      messages: [{ role: "user", content: [...imgs.map(i => ({ type: "image", source: { type: "base64", media_type: i.mime, data: i.data } })), { type: "text", text: PROMPT }] }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || String(r.status));
  const t = (j.content || []).map((c: any) => c.text || "").join("");
  return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    // مين بيطلب: لازم يكون صاحب محل اشتراكه شغّال، أو صاحب بيّاع
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud } = await sb.auth.getUser(jwt);
    if (!ud?.user) return J({ error: "سجّل دخول" }, 401);
    const { data: m } = await sb.from("members").select("tenant_id").eq("user_id", ud.user.id).maybeSingle();
    const { data: v } = await sb.from("vendors").select("user_id").eq("user_id", ud.user.id).maybeSingle();
    if (!m && !v) return J({ error: "مش مسموح" }, 403);
    if (m) { const { data: t } = await sb.from("tenants").select("status, ends_at").eq("id", m.tenant_id).maybeSingle(); if (!t || t.status !== "active" || t.ends_at < new Date().toISOString().slice(0, 10)) return J({ error: "الاشتراك منتهي" }, 403); }

    const b = await req.json().catch(() => ({}));
    const imgs = [b.front, b.back].filter(Boolean).map((u: string) => { const mm = String(u).match(/^data:(image\/[a-z+]+);base64,(.+)$/); return mm ? { mime: mm[1], data: mm[2] } : null; }).filter(Boolean) as { mime: string; data: string }[];
    if (!imgs.length) return J({ error: "ما في صورة" }, 400);
    if (imgs.some(i => i.data.length > 6_000_000)) return J({ error: "الصورة كبيرة كتير" }, 400);

    const gk = Deno.env.get("GEMINI_API_KEY"), ak = Deno.env.get("ANTHROPIC_API_KEY");
    if (!gk && !ak) return J({ error: "no_key" }, 503);
    const out = gk ? await gemini(gk, imgs) : await claude(ak!, imgs);
    return J({ ok: true, data: out, by: gk ? "gemini" : "claude" });
  } catch (e) { return J({ error: String((e as Error).message || e) }, 500); }
});
