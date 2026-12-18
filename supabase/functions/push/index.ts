// بيّاع — إشعارات الجوال حتى لو التطبيق مسكّر (Web Push)
// op=key  : بيرجّع المفتاح العام (وبيعمل المفاتيح أول مرة لحاله وبيخزّنها بقاعدة البيانات)
// op=tick : بيشيّك على التحديثات، الأصناف الجديدة، البضاعة اللي خلصت/قرّبت، والتاريخ — وبيبعت مرة وحدة لكل إشي
// op=test : بيبعت إشعار تجربة لجهاز واحد مسجّل
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY"))!);
const SITE = "https://aldiri-motion.github.io/basel-hisabat/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function getS(k: string) { const { data } = await sb.from("push_state").select("v").eq("k", k).maybeSingle(); return data ? data.v : null; }
async function setS(k: string, v: unknown) { await sb.from("push_state").upsert({ k, v }); }

let ready = false;
async function vapid() {
  let v = await getS("vapid");
  if (!v) { await sb.from("push_state").upsert({ k: "vapid", v: webpush.generateVAPIDKeys() }, { onConflict: "k", ignoreDuplicates: true }); v = await getS("vapid"); }
  if (!ready) { webpush.setVapidDetails(SITE, v.publicKey, v.privateKey); ready = true; }
  return v;
}

type Msg = { title: string; body: string; tag: string; url?: string };
// مين بيحقله يستقبل: بس الأجهزة المفعّلة لهاد المشترك. إذا انوقف الجهاز أو انحذف (انتهى الاشتراك) بيوقف يوصله
// جهاز صاحب بيّاع (vendor) بيستقبل بس إذا vendor_notify = true
async function receivers() {
  const { data: ds } = await sb.from("devices").select("device_id, user_id, approved");
  const { data: vs } = await sb.from("vendors").select("user_id");
  const vend = new Set((vs || []).map(v => v.user_id));
  const vOk = (await getS("vendor_notify")) === true;
  return new Set((ds || []).filter(d => vend.has(d.user_id) ? vOk : d.approved).map(d => d.device_id));
}
async function send(msg: Msg, only?: string, skipDevice?: string, logged?: boolean) {
  // كل إشعار عام بيتسجّل عشان تطبيق الأندرويد يسحبه لحاله بالخلفية
  if (!only && !logged) await sb.from("push_log").insert({ title: msg.title, body: msg.body, tag: msg.tag, pushed: true });
  await vapid();
  let q = sb.from("push_subs").select("endpoint, sub, device"); if (only) q = q.eq("endpoint", only);
  if (skipDevice) q = q.neq("device", skipDevice); // اللي عمل العملية ما بيوصله إشعار عن حاله
  const { data } = await q; const ok = only ? null : await receivers();
  const subs = (data || []).filter(x => !ok || ok.has(x.device));
  const res = await Promise.allSettled(subs.map(s => webpush.sendNotification(s.sub, JSON.stringify({ url: SITE, ...msg }), { TTL: 86400, urgency: "high" })));
  const dead: string[] = [];
  res.forEach((r, i) => { if (r.status === "rejected") { const c = (r.reason && r.reason.statusCode) || 0; if (c === 404 || c === 410) dead.push(subs[i].endpoint); } });
  if (dead.length) await sb.from("push_subs").delete().in("endpoint", dead);
  return { sent: res.filter(r => r.status === "fulfilled").length, failed: res.length - res.filter(r => r.status === "fulfilled").length, removed: dead.length };
}

const cmp = (a: string, b: string) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; } return 0; };
const fq = (n: number) => String(Math.round(+n * 1000) / 1000);
const list = (a: string[], n = 4) => a.slice(0, n).join("، ") + (a.length > n ? ` و${a.length - n} غيرهم` : "");
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hebron" }).format(new Date());
const hour = () => +new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Hebron", hour: "2-digit", hour12: false }).format(new Date());

// العمليات (بيع، إلغاء، تحصيل…) اللي سجّلتها قاعدة البيانات
async function ops() {
  const { data: pend } = await sb.from("push_log").select("id, tag, txid").eq("pushed", false).order("id").limit(200);
  if (!pend || !pend.length) return 0;
  // تعديل العدد اللي صار جوا بيع/إلغاء/مشتريات ما منبعته لحاله
  const big = new Set(pend.filter(r => r.tag !== "stock").map(r => r.txid));
  const drop = pend.filter(r => r.tag === "stock" && big.has(r.txid)).map(r => r.id);
  if (drop.length) await sb.from("push_log").delete().in("id", drop);
  const ids = pend.filter(r => !drop.includes(r.id)).map(r => r.id);
  if (!ids.length) return 0;
  const { data: mine } = await sb.from("push_log").update({ pushed: true }).in("id", ids).eq("pushed", false).select("id, title, body, tag, device").order("id");
  const L = mine || [];
  if (L.length > 6) { // كتير مرة وحدة: ملخص واحد
    await send({ title: `بيّاع: ${L.length} عمليات جديدة`, body: L.slice(0, 5).map(r => r.title).join("\n"), tag: "ops" }, undefined, undefined, true);
  } else for (const r of L) await send({ title: r.title, body: r.body, tag: "op" + r.id }, undefined, r.device || undefined, true);
  return L.length;
}

async function tick() {
  const out: Record<string, unknown> = {};
  out.ops = await ops();
  // ١) تحديث جديد
  try {
    const r = await fetch(SITE + "version.json?t=" + Date.now()); const info = await r.json();
    const last = await getS("last_ver");
    if (!last) await setS("last_ver", info.version);
    else if (cmp(info.version, last) > 0) {
      const notes = (info.log || []).filter((l: any) => cmp(l.v, last) > 0).flatMap((l: any) => l.notes || []);
      await setS("last_ver", info.version);
      out.update = await send({ title: `بيّاع: نزل تحديث جديد (${info.version})`, body: notes.slice(0, 3).map((n: string) => "• " + n).join("\n") + "\nافتح بيّاع واكبس «حدّث هلق» — بياناتك محفوظة", tag: "update" });
    }
  } catch (_) { /* إذا الموقع ما ردّ منكمّل */ }

  // ٢) أصناف جديدة انضافت
  const since = await getS("prod_since");
  if (!since) await setS("prod_since", new Date().toISOString());
  else {
    const { data: np } = await sb.from("products").select("name, created_at").gt("created_at", since).order("created_at");
    if (np && np.length) {
      await setS("prod_since", np[np.length - 1].created_at);
      out.newprod = await send({ title: np.length === 1 ? "🆕 انضاف صنف جديد" : `🆕 انضاف ${np.length} أصناف جديدة`, body: list(np.map(p => p.name)), tag: "newprod" });
    }
  }

  // ٣) بضاعة خلصت أو قرّبت تخلص (بنبعت بس لما تتغيّر حالة الصنف)
  const { data: prods } = await sb.from("products").select("id, name, stock, unit").eq("active", true);
  const { data: st } = await sb.from("push_prod").select("product_id, level");
  const prev = new Map((st || []).map(x => [x.product_id, x.level]));
  const init = await getS("stock_init");
  const outL: string[] = [], lowL: string[] = [], up: { product_id: string; level: string }[] = [], clear: string[] = [];
  for (const p of prods || []) {
    const lv = +p.stock <= 0 ? "out" : +p.stock <= 5 ? "low" : "";
    const was = prev.get(p.id) || "";
    if (lv && lv !== was) { up.push({ product_id: p.id, level: lv }); if (lv === "out") outL.push(p.name); else lowL.push(`${p.name} (${fq(p.stock)} ${p.unit || ""})`.replace(" )", ")")); }
    if (!lv && was) clear.push(p.id);
  }
  if (up.length) await sb.from("push_prod").upsert(up);
  if (clear.length) await sb.from("push_prod").delete().in("product_id", clear);
  if (!init) await setS("stock_init", true); // أول مرة بنسجّل الوضع بس، بدون ما نزعج
  else if (outL.length || lowL.length) {
    const body = [outL.length ? "⛔ خلص: " + list(outL) : "", lowL.length ? "⚠️ قرّب يخلص: " + list(lowL) : ""].filter(Boolean).join("\n");
    out.stock = await send({ title: outL.length ? "بيّاع: في بضاعة خلصت" : "بيّاع: في بضاعة قرّبت تخلص", body, tag: "stock" });
  }

  // ٤) مرة باليوم الصبح: أصناف تاريخها قرّب ينتهي
  if (hour() >= 9 && (await getS("daily")) !== today()) {
    await setS("daily", today());
    const lim = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    const { data: ex } = await sb.from("products").select("name, expiry").eq("active", true).gt("stock", 0).not("expiry", "is", null).lte("expiry", lim).order("expiry");
    if (ex && ex.length) out.expiry = await send({ title: "📅 بيّاع: تواريخ قرّبت تنتهي", body: list(ex.map(p => `${p.name} (${p.expiry})`)), tag: "expiry" });
  }
  return out;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const u = new URL(req.url);
    let b: any = {}; if (req.method === "POST") { try { b = await req.json(); } catch (_) { b = {}; } }
    const op = b.op || u.searchParams.get("op") || "tick";
    if (op === "key") return J({ key: (await vapid()).publicKey });
    if (op === "feed") { // تطبيق الأندرويد: بيعطي رقم الجهاز وآخر إشعار وصله
      const dv = String(b.device || u.searchParams.get("device") || req.headers.get("x-device-id") || "");
      if (dv.length < 8) return J({ error: "device" }, 400);
      if (!(await receivers()).has(dv)) return J({ error: "not approved" }, 403); // جهاز مش مفعّل أو اشتراك منتهي
      const since = +(b.since ?? u.searchParams.get("since") ?? 0);
      if (!since) { const { data: l } = await sb.from("push_log").select("id").order("id", { ascending: false }).limit(1); return J({ last: l && l[0] ? l[0].id : 0, items: [] }); }
      const { data: it } = await sb.from("push_log").select("id, title, body, tag").gt("id", since).eq("pushed", true).neq("device", dv).gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString()).order("id").limit(10);
      const items = it || [];
      return J({ last: items.length ? items[items.length - 1].id : since, items });
    }
    if (op === "test") {
      if (!b.endpoint) return J({ error: "endpoint" }, 400);
      return J(await send({ title: "بيّاع 🔔 إشعار تجربة", body: "الإشعارات شغّالة ✓ رح توصلك حتى لو بيّاع مسكّر", tag: "test" }, b.endpoint));
    }
    return J(await tick());
  } catch (e) { return J({ error: String(e && (e as Error).message || e) }, 500); }
});
