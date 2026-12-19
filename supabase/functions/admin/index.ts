// بيّاع — دالة لوحة الشركة: إضافة حساب لمشترك (بإيميله وكلمة سره)، إرسال رابط تعيين كلمة سر، شيل حساب
// بتشتغل بس لصاحب بيّاع (vendors)
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY"))!);
const SITE = "https://aldiri-motion.github.io/bayya3/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-device-id", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: ud } = await sb.auth.getUser(jwt);
    const me = ud && ud.user;
    if (!me) return J({ error: "سجّل دخول" }, 401);
    const { data: v } = await sb.from("vendors").select("user_id").eq("user_id", me.id).maybeSingle();
    if (!v) return J({ error: "مش مسموح" }, 403);

    const b = await req.json().catch(() => ({}));
    const email = String(b.email || "").trim().toLowerCase();

    if (b.op === "add_user") {
      const tid = String(b.tenant_id || "");
      if (!tid || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return J({ error: "اكتب إيميل صحيح" }, 400);
      const { data: t } = await sb.from("tenants").select("id").eq("id", tid).maybeSingle();
      if (!t) return J({ error: "المشترك مش موجود" }, 404);
      let uid = "", invited = false;
      const pw = String(b.password || "");
      if (pw) {
        if (pw.length < 8) return J({ error: "كلمة السر لازم تكون ٨ حروف أو أكتر" }, 400);
        const r = await sb.auth.admin.createUser({ email, password: pw, email_confirm: true });
        if (r.error) return J({ error: /registered|exists/i.test(r.error.message) ? "هاد الإيميل إله حساب من قبل" : r.error.message }, 400);
        uid = r.data.user!.id;
      } else {
        const r = await sb.auth.admin.inviteUserByEmail(email, { redirectTo: SITE });
        if (r.error) return J({ error: /registered|exists/i.test(r.error.message) ? "هاد الإيميل إله حساب من قبل" : r.error.message }, 400);
        uid = r.data.user!.id; invited = true;
      }
      const { data: other } = await sb.from("members").select("tenant_id").eq("user_id", uid).maybeSingle();
      if (other && other.tenant_id !== tid) return J({ error: "هاد الحساب تابع لمشترك ثاني" }, 400);
      await sb.from("members").upsert({ user_id: uid, tenant_id: tid, role: "owner" });
      await sb.from("tenants").update({ owner_email: email }).eq("id", tid);
      // صاحب بيّاع بيطلع من نظام المحل لما يصير إله صاحب (كل محل إله نظامه)
      const { data: vs } = await sb.from("vendors").select("user_id");
      const vids = (vs || []).map(x => x.user_id);
      if (vids.length) await sb.from("members").delete().eq("tenant_id", tid).in("user_id", vids);
      return J({ ok: true, invited });
    }

    if (b.op === "reset") { // رابط تعيين كلمة سر جديدة على إيميل المشترك
      if (!email) return J({ error: "الإيميل" }, 400);
      const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: SITE });
      if (r.error) return J({ error: r.error.message }, 400);
      return J({ ok: true });
    }

    if (b.op === "set_password") { // صاحب بيّاع بيحط كلمة سر لحساب مشترك
      const uid = String(b.user_id || ""), pw = String(b.password || "");
      if (pw.length < 8) return J({ error: "كلمة السر لازم تكون ٨ حروف أو أكتر" }, 400);
      const { data: m } = await sb.from("members").select("user_id").eq("user_id", uid).maybeSingle();
      if (!m) return J({ error: "هاد الحساب مش تابع لمشترك" }, 400);
      const r = await sb.auth.admin.updateUserById(uid, { password: pw });
      if (r.error) return J({ error: r.error.message }, 400);
      return J({ ok: true });
    }

    if (b.op === "remove_user") { // بيشيل الحساب من المحل وبيحذف أجهزته (البيانات بتضل للمحل)
      const uid = String(b.user_id || "");
      if (!uid || uid === me.id) return J({ error: "ما بتقدر" }, 400);
      await sb.from("devices").delete().eq("user_id", uid);
      await sb.from("push_subs").delete().eq("user_id", uid);
      await sb.from("members").delete().eq("user_id", uid);
      await sb.auth.admin.deleteUser(uid);
      return J({ ok: true });
    }
    if (b.op === "delete_tenant") { // حذف مشترك نهائيًا: المحل وكل بياناته وحساباته
      const tid = String(b.tenant_id || "");
      if (!tid) return J({ error: "مين المشترك؟" }, 400);
      const { data: uids, error } = await sb.rpc("admin_tenant_purge", { tid });
      if (error) return J({ error: error.message }, 400);
      for (const uid of (uids || []) as string[]) { if (uid !== me.id) await sb.auth.admin.deleteUser(uid); }
      return J({ ok: true });
    }
    return J({ error: "op" }, 400);
  } catch (e) { return J({ error: String((e as Error).message || e) }, 500); }
});
