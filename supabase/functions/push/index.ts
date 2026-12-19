// بيّاع — الإشعارات (لكل مشترك لحاله، ولصاحب بيّاع إشعارات الشركة بس)
// op=key  : المفتاح العام لإشعارات المتصفح
// op=tick : العمليات، التحديثات، الأصناف الجديدة، البضاعة اللي خلصت/قرّبت، التواريخ، والاشتراكات
// op=feed : تطبيق الأندرويد بيسحب إشعاراته
// op=test : إشعار تجربة لجهاز واحد
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY"))!);
const SITE = "https://aldiri-motion.github.io/bayya3/";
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

// مين الأجهزة اللي بتستقبل: لكل مشترك أجهزته المفعّلة بس (اشتراك منتهي أو جهاز موقوف = ما في إشعارات)
type Who = { byTenant: Map<string, Set<string>>; vendor: Set<string>; tenantOf: Map<string, string>; isVendorDev: Set<string> };
async function who(): Promise<Who> {
  const [{ data: ds }, { data: ms }, { data: vs }, { data: ts }] = await Promise.all([
    sb.from("devices").select("device_id, user_id, approved"),
    sb.from("members").select("user_id, tenant_id"),
    sb.from("vendors").select("user_id"),
    sb.from("tenants").select("id, status, ends_at"),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const live = new Set((ts || []).filter(t => t.status === "active" && t.ends_at >= today).map(t => t.id));
  const mem = new Map((ms || []).map(m => [m.user_id, m.tenant_id]));
  const vend = new Set((vs || []).map(v => v.user_id));
  const w: Who = { byTenant: new Map(), vendor: new Set(), tenantOf: new Map(), isVendorDev: new Set() };
  for (const d of ds || []) {
    if (vend.has(d.user_id)) { w.vendor.add(d.device_id); w.isVendorDev.add(d.device_id); continue; }
    const t = mem.get(d.user_id);
    if (!t || !d.approved || !live.has(t)) continue;
    w.tenantOf.set(d.device_id, t);
    if (!w.byTenant.has(t)) w.byTenant.set(t, new Set());
    w.byTenant.get(t)!.add(d.device_id);
  }
  return w;
}

type Msg = { title: string; body: string; tag: string; url?: string };
type To = { tenant?: string | null; vendor?: boolean; only?: string; skipDevice?: string; logged?: boolean };
async function send(msg: Msg, to: To, w?: Who) {
  if (!to.only && !to.logged) await sb.from("push_log").insert({ title: msg.title, body: msg.body, tag: msg.tag, pushed: true, tenant_id: to.vendor ? null : to.tenant, for_vendor: !!to.vendor });
  await vapid();
  let q = sb.from("push_subs").select("endpoint, sub, device"); if (to.only) q = q.eq("endpoint", to.only);
  const { data } = await q;
  let subs = data || [];
  if (!to.only) {
    w = w || await who();
    const ok = to.vendor ? w.vendor : (w.byTenant.get(String(to.tenant)) || new Set());
    subs = subs.filter(x => ok.has(x.device) && x.device !== to.skipDevice); // اللي عمل العملية ما بيوصله إشعار عن حاله
  }
  const res = await Promise.allSettled(subs.map(s => webpush.sendNotification(s.sub, JSON.stringify({ url: SITE, ...msg }), { TTL: 86400, urgency: "high" })));
  const dead: string[] = [];
  res.forEach((r, i) => { if (r.status === "rejected") { const c = (r.reason && r.reason.statusCode) || 0; if (c === 404 || c === 410) dead.push(subs[i].endpoint); } });
  if (dead.length) await sb.from("push_subs").delete().in("endpoint", dead);
  return { sent: res.filter(r => r.status === "fulfilled").length, removed: dead.length };
}

const cmp = (a: string, b: string) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; } return 0; };
const fq = (n: number) => String(Math.round(+n * 1000) / 1000);
const list = (a: string[], n = 4) => a.slice(0, n).join("، ") + (a.length > n ? ` و${a.length - n} غيرهم` : "");
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hebron" }).format(new Date());
const hour = () => +new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Hebron", hour: "2-digit", hour12: false }).format(new Date());

// ١) العمليات اللي سجّلتها قاعدة البيانات (بيع، إلغاء، تحصيل…)
async function ops(w: Who) {
  const { data: pend } = await sb.from("push_log").select("id, tag, txid").eq("pushed", false).order("id").limit(300);
  if (!pend || !pend.length) return 0;
  const big = new Set(pend.filter(r => r.tag !== "stock").map(r => r.txid));
  const drop = pend.filter(r => r.tag === "stock" && big.has(r.txid)).map(r => r.id); // تعديل عدد جوا بيع/إلغاء/مشتريات
  if (drop.length) await sb.from("push_log").delete().in("id", drop);
  const ids = pend.filter(r => !drop.includes(r.id)).map(r => r.id);
  if (!ids.length) return 0;
  const { data: mine } = await sb.from("push_log").update({ pushed: true }).in("id", ids).eq("pushed", false).select("id, title, body, tag, device, tenant_id, for_vendor").order("id");
  const groups = new Map<string, any[]>();
  for (const r of mine || []) { const k = r.for_vendor ? "vendor" : String(r.tenant_id); if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r); }
  for (const [k, L] of groups) {
    const to: To = k === "vendor" ? { vendor: true, logged: true } : { tenant: k, logged: true };
    if (L.length > 6) await send({ title: `بيّاع: ${L.length} عمليات جديدة`, body: L.slice(0, 5).map(r => r.title).join("\n"), tag: "ops" }, to, w);
    else for (const r of L) await send({ title: r.title, body: r.body, tag: "op" + r.id }, { ...to, skipDevice: r.device || undefined }, w);
  }
  return (mine || []).length;
}

async function tick() {
  const out: Record<string, unknown> = {};
  const w = await who();
  out.ops = await ops(w);
  const { data: tenants } = await sb.from("tenants").select("id, name, status, ends_at");
  const T = tenants || [];

  // ٢) تحديث جديد لبيّاع: لكل المشتركين
  try {
    const r = await fetch(SITE + "version.json?t=" + Date.now()); const info = await r.json();
    const last = await getS("last_ver");
    if (!last) await setS("last_ver", info.version);
    else if (cmp(info.version, last) > 0) {
      const notes = (info.log || []).filter((l: any) => cmp(l.v, last) > 0).flatMap((l: any) => l.notes || []);
      await setS("last_ver", info.version);
      const m = { title: `بيّاع: نزل تحديث جديد (${info.label || info.version})`, body: notes.slice(0, 3).map((n: string) => "• " + n).join("\n") + "\nافتح بيّاع واكبس «تحديث الآن» — بياناتك محفوظة", tag: "update" };
      for (const t of T) await send(m, { tenant: t.id }, w);
    }
  } catch (_) { /* منكمّل */ }

  const { data: shops } = await sb.from("shops").select("id, tenant_id");
  const shopT = new Map((shops || []).map(s => [s.id, s.tenant_id]));
  const { data: prods } = await sb.from("products").select("id, shop_id, name, stock, unit, expiry, created_at").eq("active", true);
  const P = prods || [];
  const { data: st } = await sb.from("push_prod").select("product_id, level");
  const prev = new Map((st || []).map(x => [x.product_id, x.level]));
  const up: { product_id: string; level: string }[] = [], clear: string[] = [];
  const in2 = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
  const { data: cqs } = await sb.from("cheques").select("shop_id, dir, party, amount, due_date, number").eq("status", "pending").lte("due_date", in2).order("due_date");

  for (const t of T) {
    const mineP = P.filter(p => shopT.get(p.shop_id) === t.id);
    // ٣) أصناف جديدة
    const sk = "prod_since:" + t.id, since = await getS(sk);
    if (!since) await setS(sk, new Date().toISOString());
    else {
      const np = mineP.filter(p => p.created_at > since).sort((a, b) => a.created_at < b.created_at ? -1 : 1);
      if (np.length) {
        await setS(sk, np[np.length - 1].created_at);
        await send({ title: np.length === 1 ? "🆕 انضاف صنف جديد" : `🆕 انضاف ${np.length} أصناف جديدة`, body: list(np.map(p => p.name)), tag: "newprod" }, { tenant: t.id }, w);
      }
    }
    // ٤) بضاعة خلصت أو قرّبت تخلص (مرة وحدة لكل تغيير)
    const outL: string[] = [], lowL: string[] = [];
    for (const p of mineP) {
      const lv = +p.stock <= 0 ? "out" : +p.stock <= 5 ? "low" : "";
      const was = prev.get(p.id) || "";
      if (lv && lv !== was) { up.push({ product_id: p.id, level: lv }); if (lv === "out") outL.push(p.name); else lowL.push(`${p.name} (${fq(p.stock)} ${p.unit || ""})`.replace(" )", ")")); }
      if (!lv && was) clear.push(p.id);
    }
    const ik = "stock_init:" + t.id;
    if (!(await getS(ik))) await setS(ik, true);
    else if (outL.length || lowL.length) {
      const body = [outL.length ? "⛔ خلص: " + list(outL) : "", lowL.length ? "⚠️ قرّب يخلص: " + list(lowL) : ""].filter(Boolean).join("\n");
      await send({ title: outL.length ? "بيّاع: في بضاعة خلصت" : "بيّاع: في بضاعة قرّبت تخلص", body, tag: "stock" }, { tenant: t.id }, w);
    }
    // ٥) الصبح: تواريخ قرّبت تنتهي + الاشتراك قرّب يخلص
    const dk = "daily:" + t.id;
    if (hour() >= 9 && (await getS(dk)) !== today()) {
      await setS(dk, today());
      const lim = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
      const ex = mineP.filter(p => p.expiry && +p.stock > 0 && p.expiry <= lim).sort((a, b) => a.expiry < b.expiry ? -1 : 1);
      // الشيكات المستحقة اليوم/بكرة/بعده أو اللي فات تاريخها
      const cq = (cqs || []).filter(q => shopT.get(q.shop_id) === t.id);
      if (cq.length) {
        const tIn = cq.filter(q => q.dir === "in").reduce((s, q) => s + +q.amount, 0), tOut = cq.filter(q => q.dir === "out").reduce((s, q) => s + +q.amount, 0);
        const late = cq.filter(q => q.due_date < today()).length;
        await send({ title: `🏦 ${cq.length} ${cq.length === 1 ? "شيك" : "شيكات"} ${late ? "تاريخها فات أو " : ""}بتستحق خلال يومين`, body: [tIn ? `إلك: ${fq(tIn)} ₪` : "", tOut ? `عليك: ${fq(tOut)} ₪` : "", list(cq.map(q => `${q.dir === "in" ? "من" : "لـ"} ${q.party || "—"} ${fq(q.amount)} ₪ (${q.due_date})`), 3)].filter(Boolean).join("\n"), tag: "cheques" }, { tenant: t.id }, w);
      }
      if (ex.length) await send({ title: "📅 بيّاع: تواريخ قرّبت تنتهي", body: list(ex.map(p => `${p.name} (${p.expiry})`)), tag: "expiry" }, { tenant: t.id }, w);
      const left = Math.round((Date.parse(t.ends_at) - Date.parse(today())) / 864e5);
      if (t.status === "active" && [7, 3, 1, 0].includes(left)) {
        const when = left === 0 ? "بيخلص اليوم" : `بيخلص بعد ${left} ${left === 1 ? "يوم" : "أيام"}`;
        await send({ title: `⏳ اشتراكك ببيّاع ${when}`, body: "جدّد الاشتراك عشان يضل النظام شغّال — بياناتك محفوظة", tag: "sub" }, { tenant: t.id }, w);
        await send({ title: `⏳ اشتراك ${t.name} ${when}`, body: `بينتهي ${t.ends_at} — جدّده من لوحة الشركة`, tag: "vsub" + t.id }, { vendor: true }, w);
      }
      if (t.status === "active" && left === -1) await send({ title: `⛔ اشتراك ${t.name} خلص`, body: "النظام تسكّر عنده لحد ما يجدّد", tag: "vsub" + t.id }, { vendor: true }, w);
    }
  }
  if (up.length) await sb.from("push_prod").upsert(up);
  if (clear.length) await sb.from("push_prod").delete().in("product_id", clear);
  return out;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const u = new URL(req.url);
    let b: any = {}; if (req.method === "POST") { try { b = await req.json(); } catch (_) { b = {}; } }
    const op = b.op || u.searchParams.get("op") || "tick";
    if (op === "key") return J({ key: (await vapid()).publicKey });
    if (op === "feed") { // تطبيق الأندرويد
      const dv = String(b.device || u.searchParams.get("device") || req.headers.get("x-device-id") || "");
      if (dv.length < 8) return J({ error: "device" }, 400);
      const w = await who();
      const isV = w.isVendorDev.has(dv), t = w.tenantOf.get(dv);
      if (!isV && !t) return J({ error: "not approved" }, 403); // جهاز مش مفعّل أو اشتراك منتهي
      const since = +(b.since ?? u.searchParams.get("since") ?? 0);
      if (!since) { const { data: l } = await sb.from("push_log").select("id").order("id", { ascending: false }).limit(1); return J({ last: l && l[0] ? l[0].id : 0, items: [] }); }
      let q = sb.from("push_log").select("id, title, body, tag").gt("id", since).eq("pushed", true).neq("device", dv).gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString());
      q = isV ? q.eq("for_vendor", true) : q.eq("tenant_id", t!).eq("for_vendor", false);
      const { data: it } = await q.order("id").limit(10);
      const items = it || [];
      return J({ last: items.length ? items[items.length - 1].id : since, items });
    }
    if (op === "test") {
      if (!b.endpoint) return J({ error: "endpoint" }, 400);
      return J(await send({ title: "بيّاع 🔔 إشعار تجربة", body: "الإشعارات شغّالة ✓ رح توصلك حتى لو بيّاع مسكّر", tag: "test" }, { only: b.endpoint }));
    }
    return J(await tick());
  } catch (e) { return J({ error: String(e && (e as Error).message || e) }, 500); }
});
