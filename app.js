{
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const OUT_KINDS = ['كهرباء ومي', 'إيجار', 'رواتب', 'تغليف وأكياس', 'نقليات', 'صيانة', 'سحب صاحب المحل', 'غير ذلك'];
const IN_KINDS = ['دخل ثاني', 'إيداع من صاحب المحل'];
const OWNER = ['سحب صاحب المحل', 'إيداع من صاحب المحل'];
const UNITS = ['حبة', 'علبة', 'كروز', 'كيلو', 'كيس', 'كرتونة', 'باكيت', 'لتر'];
const PERIODS = [['today', 'اليوم'], ['week', 'هالأسبوع'], ['month', 'هالشهر'], ['year', 'هالسنة'], ['all', 'كل الوقت']];
const S = { set: {}, shops: [], cats: [], prods: [], shop: null, tab: 'home', period: 'month', ticket: [], tMethod: 'cash', tCust: '', tDisc: 0, salesMode: 'day', dayQty: {} };
const A = { orders: [], entries: [], custs: [], ledger: [], purch: [], creds: [], cledger: [], cheques: [] };
const PH = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#eee"/><path d="M30 65 L45 48 L55 58 L62 50 L72 65Z" fill="#ccc"/><circle cx="62" cy="36" r="6" fill="#ccc"/></svg>');

const r2 = n => Math.round((+n || 0) * 100) / 100;
const fq = n => String(Math.round((+n || 0) * 1000) / 1000);
const bcKey = c => String(c || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim().replace(/^0+(?=\d)/, '');
const sameBc = (a, b) => !!a && !!b && bcKey(a) === bcKey(b);
/* التعبئة: صنف بينباع بالباكيت وبيجي بكروز (فيه مثلًا ١٠ باكيت). المخزون دايمًا بالوحدة الصغيرة */
const BIG_UNITS = ['كروز', 'كرتونة', 'شدّة', 'صندوق', 'طرد', 'درزن'];
const pkOf = p => { const k = p && p.extra && p.extra.pk; return k && +k.n > 1 ? { u: k.u || 'كروز', n: +k.n } : null; };
const looseOf = p => { const k = p && p.extra && p.extra.loose; return k && +k.n > 1 && +k.price > 0 ? { u: k.u || 'حبة', n: +k.n, price: +k.price } : null; };
const WEIGHT = ['كيلو', 'غرام', 'لتر', 'متر'];
const amtOk = p => !!p && (WEIGHT.includes(p.unit) || !!(p.extra && p.extra.amt));
function qtyTxt(p, q) {
  q = +q || 0; const k = pkOf(p), lo = looseOf(p), u = (p && p.unit) || 'حبة';
  let whole = q, tail = '';
  if (lo) { whole = Math.floor(q + 1e-6); const pc = Math.round((q - whole) * lo.n); if (pc >= lo.n) { whole++; } else if (pc > 0) tail = fq(pc) + ' ' + lo.u; }
  else if (Math.abs(q - Math.round(q)) > 1e-6) return (k && q >= k.n ? fq(Math.floor(q / k.n)) + ' ' + k.u + ' و' : '') + fq(k && q >= k.n ? q - Math.floor(q / k.n) * k.n : q) + ' ' + u;
  let head = '';
  if (k && whole >= k.n) { const c = Math.floor(whole / k.n + 1e-9), r = whole - c * k.n; head = fq(c) + ' ' + k.u + (r > 0 ? ' و' + fq(r) + ' ' + u : ''); }
  else if (whole > 0 || !tail) head = fq(whole) + ' ' + u;
  return head && tail ? head + ' و' + tail : head || tail;
}
const money = n => r2(n).toLocaleString('en-US') + ' ' + (S.set.currency || '₪');
const img = p => (p.images && p.images[0]) || PH;
const waNum = p => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = (/^05[96]/.test(d) ? '970' : '972') + d.slice(1); return d; };
const waLink = (num, text) => 'https://wa.me/' + waNum(num) + '?text=' + encodeURIComponent(text);
const LOC = window.LANG === 'en' ? 'en-GB' : 'ar-PS-u-nu-latn';
const fdate = s => { const d = new Date(s); return d.toLocaleDateString(LOC, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' }); };
const dstr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dayOf = s => s.length === 10 ? s : dstr(new Date(s));
const today = () => dstr(new Date());
const daysTo = s => Math.round((new Date(s + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 864e5);
const shopName = id => (S.shops.find(s => s.id === id) || {}).name || '';
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const WDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hide'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hide'), 2800); }
function open(html, side) { const m = $('#mod'); m.onclick = null; m.className = 'mod' + (side ? ' side' : ''); m.innerHTML = '<button class="x" data-x aria-label="سكّر">×</button>' + html; $('#ov').classList.remove('hide'); }
function close() { stopCam(); $('#ov').classList.add('hide'); $('#mod').innerHTML = ''; }
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov' || e.target.closest('[data-x]')) close(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (document.getElementById('camOv')) stopCam(); else close(); } });
function ask(msg, yes = 'أكيد') {
  return new Promise(res => {
    open(`<h2 style="font-size:20px;margin:6px 0 16px">${esc(msg)}</h2><div class="row"><button class="btn" id="aY">${esc(yes)}</button><button class="btn ghost" id="aN">لا، رجوع</button></div>`);
    $('#aY').onclick = () => { close(); res(true); }; $('#aN').onclick = () => { close(); res(false); };
  });
}

/* ===== الفترات ===== */
function range(per) {
  const n = new Date(); const s = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (per === 'today') return [s, null];
  if (per === 'week') { const back = (s.getDay() + 1) % 7; s.setDate(s.getDate() - back); return [s, null]; } // الأسبوع من السبت
  if (per === 'month') return [new Date(n.getFullYear(), n.getMonth(), 1), null];
  if (per === 'year') return [new Date(n.getFullYear(), 0, 1), null];
  return [null, null];
}
function inPer(s, per = S.period) {
  const [from] = range(per); if (!from) return true;
  const d = new Date(s.length === 10 ? s + 'T12:00:00' : s); return d >= from;
}
const inShop = id => !S.shop || S.shop === 'all' || id === S.shop;
const custShop = id => (A.custs.find(c => c.id === id) || {}).shop_id;

/* ===== الحسابات الأساسية ===== */
function calc(per, shop) {
  const sh = x => shop === 'all' || x === shop;
  const sales = A.orders.filter(o => o.status !== 'cancelled' && sh(o.shop_id) && inPer(o.created_at, per));
  const salesT = sales.reduce((s, o) => s + +o.total, 0);
  const cashSales = sales.filter(o => o.pay_method === 'cash').reduce((s, o) => s + +o.total, 0);
  const cardSales = sales.filter(o => o.pay_method === 'card').reduce((s, o) => s + +o.total, 0);
  const debtSales = salesT - cashSales - cardSales;
  const cogs = sales.reduce((s, o) => s + o.items.reduce((a, i) => a + (+i.cost || 0) * i.qty, 0), 0);
  const ent = A.entries.filter(e => sh(e.shop_id) && inPer(e.day, per));
  const expenses = ent.filter(e => e.dir === 'out' && !OWNER.includes(e.kind)).reduce((s, e) => s + +e.amount, 0);
  const withdraw = ent.filter(e => e.dir === 'out' && OWNER.includes(e.kind)).reduce((s, e) => s + +e.amount, 0);
  const otherIn = ent.filter(e => e.dir === 'in' && !OWNER.includes(e.kind)).reduce((s, e) => s + +e.amount, 0);
  const deposit = ent.filter(e => e.dir === 'in' && OWNER.includes(e.kind)).reduce((s, e) => s + +e.amount, 0);
  const debtPaid = A.ledger.filter(l => l.kind === 'payment' && sh(custShop(l.customer_id)) && inPer(l.created_at, per)).reduce((s, l) => s + +l.amount, 0);
  const supPaid = A.purch.filter(p => sh(p.shop_id) && inPer(p.created_at, per)).reduce((s, p) => s + +p.paid, 0);
  const profit = salesT - cogs - expenses + otherIn;
  const inn = cashSales + cardSales + debtPaid + otherIn + deposit, out = expenses + withdraw + supPaid;
  return { salesT, cashSales, cardSales, debtSales, cogs, expenses, withdraw, otherIn, deposit, debtPaid, supPaid, profit, inn, out, count: sales.length };
}
const balance = id => r2(A.ledger.filter(l => l.customer_id === id).reduce((s, l) => s + (l.kind === 'debt' ? 1 : -1) * l.amount, 0));
function suppliers(shop) { const m = {}; A.purch.filter(p => shop === 'all' || p.shop_id === shop).forEach(p => { m[p.supplier] = r2((m[p.supplier] || 0) + (+p.total) - (+p.paid)); }); return m; }

/* ===== كلمة السر: العين + نسيت كلمة السر ===== */
const EYE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.4 0-10-7-10-7a18.6 18.6 0 0 1 5.1-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a18.8 18.8 0 0 1-2.2 3.2M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';
function pwBox(name, ac, extra = '') { return `<span class="pw"><input name="${name}" type="password" required autocomplete="${ac}" ${extra}><button type="button" class="eye" aria-label="اظهر كلمة السر" title="اظهر كلمة السر">${EYE}</button></span>`; }
document.addEventListener('click', e => {
  const b = e.target.closest('.pw .eye'); if (!b) return;
  const i = b.parentElement.querySelector('input'); const show = i.type === 'password';
  i.type = show ? 'text' : 'password'; b.innerHTML = show ? EYE_OFF : EYE;
  b.setAttribute('aria-label', show ? 'خبّي كلمة السر' : 'اظهر كلمة السر'); b.title = b.getAttribute('aria-label');
});
function forgotPw(email) {
  const root = $('#root');
  root.innerHTML = `<form class="card login" id="fg1"><h1 style="font-size:22px">نسيت كلمة السر</h1>
    <p class="muted" style="margin:0">اكتب إيميلك وبنبعتلك عليه رابط تغيّر فيه كلمة السر.</p>
    <label>الإيميل<input name="e" type="email" required autocomplete="username" value="${esc(email || '')}"></label>
    <button class="btn">ابعتلي الرابط</button>
    <button type="button" class="linkb" id="bk">رجوع للدخول</button></form>`;
  $('#bk').onclick = () => render();
  $('#fg1').onsubmit = async e => {
    e.preventDefault(); const em = e.target.e.value.trim(); const btn = e.target.querySelector('.btn'); btn.disabled = true; btn.textContent = 'لحظة...';
    try { await DB.forgot(em); sentStep(em); }
    catch (err) { btn.disabled = false; btn.textContent = 'ابعتلي الرابط'; toast(/rate|seconds/i.test(err.message) ? 'استنى شوي وجرّب كمان مرة' : 'ما زبط: ' + err.message); }
  };
}
function sentStep(email) {
  $('#root').innerHTML = `<div class="card login"><h1 style="font-size:22px">شوف إيميلك </h1>
    <p style="margin:0">بعتنا رابط على <b dir="ltr">${esc(email)}</b>.</p>
    <p class="muted" style="margin:0">افتح الإيميل واضغط على «Reset password». بيفتحلك النظام وبتحط كلمة سر جديدة. إذا ما لقيته شوف بالـ Spam.</p>
    <button type="button" class="linkb" id="rs">ما وصلني، ابعته كمان مرة</button>
    <button type="button" class="linkb" id="bk">رجوع للدخول</button></div>`;
  $('#bk').onclick = () => render();
  $('#rs').onclick = () => forgotPw(email);
}
function codeStep(email) {
  $('#root').innerHTML = `<form class="card login" id="fg2"><h1 style="font-size:22px">كلمة سر جديدة</h1>
    <p class="muted" style="margin:0">بعتنا رمز على <b dir="ltr">${esc(email)}</b>. إذا ما لقيته شوف بالـ Spam.</p>
    <label>الرمز اللي وصلك<input name="c" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6,10}" dir="ltr" style="text-align:center;font-size:22px;letter-spacing:6px"></label>
    <label>كلمة السر الجديدة${pwBox('p', 'new-password', 'minlength="6"')}</label>
    <label>عيدها كمان مرة${pwBox('p2', 'new-password', 'minlength="6"')}</label>
    <button class="btn">احفظ وادخل</button>
    <button type="button" class="linkb" id="rs">ما وصلني الرمز، ابعته كمان مرة</button>
    <button type="button" class="linkb" id="bk">رجوع للدخول</button></form>`;
  $('#bk').onclick = () => render();
  $('#rs').onclick = () => forgotPw(email);
  $('#fg2').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.p.value !== f.p2.value) return toast('كلمتين السر مش زي بعض');
    try { await DB.verifyCode(email, f.c.value.trim()); } catch (err) { return toast('الرمز غلط أو انتهى، اطلب رمز جديد'); }
    try { await DB.setPassword(f.p.value); toast('تغيّرت كلمة السر ✓'); const u2 = await DB.user(); if (u2 && !u2.notAdmin && !u2.locked) await refresh(); render(); } catch (err) { toast('ما زبط: ' + err.message); }
  };
}
function newPwForm() {
  $('#root').innerHTML = `<form class="card login" id="fg3"><h1 style="font-size:22px">حط كلمة سر جديدة</h1>
    <label>كلمة السر الجديدة${pwBox('p', 'new-password', 'minlength="6"')}</label>
    <label>عيدها كمان مرة${pwBox('p2', 'new-password', 'minlength="6"')}</label>
    <button class="btn">احفظ</button></form>`;
  $('#fg3').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.p.value !== f.p2.value) return toast('كلمتين السر مش زي بعض');
    try { await DB.setPassword(f.p.value); toast('تغيّرت كلمة السر ✓'); await refresh(); render(); } catch (err) { toast('ما زبط: ' + err.message); }
  };
}

const APP = 'بيّاع', APP_EN = 'Bayya3';
const SUPPORT_WA = '972569820993'; // رقم بيّاع للتفعيل والتجديد والدعم
const supWa = t => 'https://wa.me/' + SUPPORT_WA + '?text=' + encodeURIComponent(t);
const LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAAYLUlEQVR42u1dfZBU1ZX/nXvve/3NdA8DAzgC4qgwoFEJMXGtIOUao7irpUJtVbJFbZCEpIwfKchu3NoFNlWJMX4nYVfR7JJNdmthTXSj2Uo0AutqdAkqRka+/MJxmIH5YGCme7r73Xv2j/dezwwZgWlm+tE9/ahXFF3De9P3nHvO75zzO+cSTvNigLZioVyEbY7/2aamJjvba+YJkp8G83wDngNCA4NTBIozqtdwFwFgcC+BusFoEaC3QbTDsH4lFBdvLW1uzvk/uwUL1ZXYpgng031n0YLfjCViKTZrAHgU860JM/sXMfhGA17EjMaQEAoADAMaDMOMqvBPLhBBBAmC8KSTNcYhwn4B2kKgp46+H97yFezIA8AmLJFLsNkUqwhFKcAmQC4FNABsOGdefYR5GcEss0g0SRBybJB3hW1cXQH5NwFVJTihBfD3V+EmAoRFBJsENBh5Ns0MsTFDtHHFe2+1Hy+TMVMAd9dDLAX0Dyc1xVNRvgOg28NCTM6yQY7ZgNkQkQAgqiId1cswswGRsIlEiAT6jTkE8CPdaXr4tsPNvZsAuQQYkTU4ZQVYA4h17o7GT2fOuYGY7g0LcX6GDRxjnKrQS68MSggVcRVhLxN/84vvv/308bIaFQXwzcv36y+KTQnnH7SFWOEwI2eMAyJJp4ElqtdpAXAGs7aFUIoIOWM2tPVbd61uf7PvVF2COPnOX6iWAvqJ6U1NU8P5lyJCrkgbo/OuqVdV4QeKGYiIVJ7ZpI3RESFXTA3nX3pielPTUkCvwUJ1WhZgCxaqRdjmbJhxwZVREj8XRKmM1g4Rqeryn4EWgdmJSKkMc3eazU0rPtiz1ZfhiC3AmkHCj5B4loFU2mhdFf4ZbBGIVNpozUAqQuLZDTMuuHIRtjknsgR0Ip//aMPshTFJvzJA1GE2VAV55YINjCISAkj3ab7uKy27t30cJqCPQ/uPz7zgAtuIV0GoyVeFX5ZKYBEJMHpywlx26/t79gwXHdBwcT4aGuw+Ed8eEmJu2mgtQLK6pGUYK4J1VEiZNWZXzPQuQEtL7vg8wZBd7aZ2oXso9oOokHPTRjsEknxcaqp6l8dNIJk22okKObeHYj9YCujNWCKGtQC+j3h8+uzFUSGeyRjtAFXAVyEOwYkIqdLGXH/rgd3PDsYD5Jv+tQBNmzo/LNWxXbaQM3JsuOr3KwcP2CQoZ/QH2knMbT24o38twASw8E3/OsCQOnpnXKqZWdYagKia0cq4AYgsax2Xaiapo3euA4zvCoi9Ct3GabNr84r3KaIahxnVvH7lYUJFBIe5x3LovGWtu7sYgNiKhRIAZxV/KSpkKsfGcHX3V+ItcmxMVMhUVvGXAPBWLJQEgB6dP1/RoWO7bCEa84a5uvsr1wpYgihnzH6enJj7lR07HAWAcfjowjCp8/qNMVXhV/QlcoZNmOR5mcNHFwJ43gUChm6RRAywqa5RxccERhIxGboFnvm3cOhYs02iMc9VCzAu3AAJkWOzH5MTTUp39MxTEDNz7uav1vYr/6IcGxAw0+nomSeEFpfbJBS7maGqAowDBWBA2ySU0OJyRTALAFFl6o6vzKBXBzALhCExW4NRpXaNLyqZBsOQmC3APM0j71cVYPxYADIuh2yaYqBWM8BcVYDxpADa/btWCVCMXVRYvcZTBxIzBCimzHiFfwSQp/bsMuzHoSVgjCvCBwkCCQE2DNYaWrtsaSElSEqQILAxYDN+tEHxOGi2JHIF72QyyKczEJaCnUggkkwCALLHjiF77BhM3oEVjUBFIq4ieMCoktdIVXq8K5SEk+mHk+lH7ezzcc41V+Psz16O5KxzEKmtBQBkurpw5N338OH/vIz3fv0cunbvhYqEoSJhGEdXtlX8UcN5FavgJCX6u7tRM2M6Llt9Fy645UaoSOSE/8fJZLDnP5/Cq99/ED0fHEA4lYJLkKrQNfphhSoASYn+ri7MXnITrvzuPyA6eRIAwGjtQj8iEJHfUgV4wyuEdBnw6UOHsfVbf4/dm3+OcG1txSqBvG7CxLWV9qWElMh0dOCyVXfiqge+BysWg3F0AQuQ8AqexgDMgPcZCQEww2gDOxHHeTdcD53L4/3nX4Adj7uKUmkKcO2E2rWV5PSFksh0duGy1XfhijV3F3aukBIgF+WDuSBwEgI0zOdsDGAMZixaCJN38P5vt8CKRd3PqZIsQKJyFEAohUxXN+YsvRlXPfA9GK0hBu14NqYg8L62dhz+wy4ca/kI0rJgJxIFRSDPPRARjKcER955Fwd3vA47FnOVoFJc5Q/OauTKiPEFnP5+JM46C1/Y9mvY8VjhcwBgrUFSou21N/DqfQ/j4P/9Hv3d3QCAcCqFqZ/6JC5bdQemXHpx4Wd9pQGAXG8ffrbwGhz76COocLhilKByXIAQyPX24ZofPYDJF84FG1MAdEZrCCmx88c/wTPLVqBz9x6ACDIchrBtONksOnY1o/nfNyFSNxFT5l/igsVB7sGKhJFomIbm/3jSzRNUCB4QlYL4sz09OPfzV6Px+msLAvd3vpASO5/YiN/cvgoyFEI4lQJJ6WX9DEhKhFMpyFAIv7l9FXY+sRFCyiH4wWiNxuuvxbmfvxrZnp6ChSh7BaiQzhcwgEtWLh+KCT1T/tHvXsXzq76FcCoJCAHtOGAv7GMvDNSOAwiBcCqJ51d9Cx/97lVXSY4L/y5ZuXzIO8v9FpXg+3N9faj/xEWY/tkr3CqXvzuFgMnnseXutS4W8NH9x/JlTSEk3HL3Wph8HvAwhJASzIzpn70C9Z+4CLm+voFwsrxdQPnqL4NBguBkMmhcfA2EUoUda7Qb9+956pdo3f572Ik4jHZO+kyjHdiJOFq3/x57nvqlGwl4z2StIZRC4+Jr4GQybvGozG2AKHfTb7SGikUx63NX+XNyhqD/nRt/CmFbMN7OP6VnGgNhW9i58adDnuU/e9bnroKKRQcUo+oCghqKJOBks6iZMQN1c2YXAKEfy3ft24+213bCikZHFLaxMbCiUbS9thNd+/YP5Ac811I3ZzZqZsyAk83CnY9ZziDQTYOX502EfCaLujmzIUOhgpD9vw+8+DL6e46CpBrxs0kq9PccxYEXXx7yTDYGMhRC3ZzZyGeyYCKU8xqWuQUgsNaoPb9xiJDgmeq219/0+U/FDN0DyHvGoGf676g9v9GNMoiqhJAg6/1MQM30hiFCEp7P7nrnXQjLKowsx4gGLAHCstD1zrtDnum/o2Z6gztio8wJI+pMCONcKlZxyyhtG7H6+qEDj4ig83lkOjshbduV2QhDNiL32ZnOTuh8HtKyhrwjVl8PadtDQOJI6WlsOPCUsgpUf4mQT/fB6e+HsCwPUPEpd6iREMinM7Bj0cHjUkFEyPX2oq+9Hfl0GiafH3Hqljwl6mtvR663F5FUasgz7FgU+XRmoHI4Qtulc3lI24IVixXnokZLBPdPm8VBCd/kHUyacwEuuPHPUH/hXMhQaIiZPRXOn9Ea9RddiHCyZmAhiWAcBwd3vA6dy3vxehF8QsOQtoWp8y+BUGrI8/uP9KD9zT+4CaKR4AoAxnHQ8fYe7H3mV2jd8frQZ48HBfArd6lzZuKvXnqhYF7H4/Wza29AyyvbYceDKTMHBgKNMZCRiAvStAZx8b3JJMSwVoO1GQWIRiApht3NpyMwozWkbSNUUwNjtBtOjicQyMa4NXufhTMG4dSwghtFF3Y6FUHhfV8VDgdaWlbBYEACawM7Fh+gYxGNt9n+IADh2hRYGxAHAwOCcwHMUNEIxvvlg8ig8gmBhIEEBhuNSCo5ZDeMMxMAAIhPqXdncxECUYFALICv7YWwD+N7WkeQFkAElQMAc6FZA8zj8XwXAEBiSr2bAAtoDQK1AETVqQSDE0njxwIwg0ggMaV+RJm/M9WXF9M25n/jcG0KpCRMQBZABM3mLWv/rfVp5wOsaDRQbmEgLsAwgyyFmIcBqOwEb9xhE1KCHY1dG34Mpy+Ni1fdUeg+OlUboCJhkFIFlnIAiSAOLAQSSpXZlF0zJMP43tPPYNf6DfjwuS248OsrRwZoPa0PJ5NQluVaE0ElBwKltwDkLqQKhxGpTY06Bjj1HVhkzQHARy9sw5sPr0fbS69AhsOI1E2ECtlFNjSdnK5eebUAr2bvEypGdXeOgfD9RFXHG3/AG/c9jJbnXwAA2MkakBDoT6dHns/3lD6cSiKUSKCvowNSWCi1IxBB1AGMMVCRCKxRSAWzh8L9tu6efe/AOM7ouywi7PjOvXj350/DrqmBlYiDtS77JlERSBsXM2QoBCsaLd4F+IL3UHj37r3Y8qWvYuuK28bMBahQCHZNjdtTqM3pFpkBAKFEAqFUEtoZKAmX8lZBgSkVDhVNBCn0+UuJ3gMf4q31G/DO5l8g3daO+s98aswUgIuM+U+GK1zC6XjJBHpDF6x43OXDDdoNp4wfhEB/Ryd2PfZj7P3JvyFz6DBCqRRCqWT5UHRpgL8YSiZhtAmEFBJANZDBbCBtq+BbR5J4ISHQ8vwW/O8dq5E+2A4rEUd4Ym1h+GPZVQSJYEVCYNYIoiQUjAXQGtGJqYGWq1M02f6OObzjdRz74AASZ58NJ5t1B0CVcaeuFY0WogiueEZQQcmLF5iKRCBt20X7ZVxJLLCCUikYbQKpCYsgxrcarRGvnzwwo68IEFhJI9tEgDURFZQBKLtC0FgonPfMxNQpMIaDAoGlxwBseKAUXMzCfhxwJIJx8oPA4OgchMPGgJSCyeXxsc2mZVrSDs4CFFEI8sNFKx7zmYVDhCRDIfQeaMGxAy2YcM6MUY3V8719OLJ3H1ToOBq3pxB+SDuiLeyzgqZOcesBAVQESx8GsltKjU+uG/nO8X403tAAoeQf/eokBJx0Bi/e9g1c+PWViDecNeBqqLijtdgYZNoP4e3HNyLTfhgq9sfDJhhA3O9QLhoDBMMMDKweq4ohhHrKUjtvjps8yeeHKBAbAxUJo+O1N/Dbv1wBFQmfvmlmQGf7Xcsz3JRQ7dY16i6+yO/4GPErIrVJCCUDAbYldwGGGSQlQolEUaaYjUHsrGmYvOBSfPjcFtg1E4YkgJgZKhp1M216dAo1Vjw+dADFEIuTRmruHNReOLeQpRwpLcyKRl0XEEAeQARDBRMITUgUxwbydknTylsH8emHCRP16FXp/IGSw1HanHQGc1fe6k4oK7IyaEUigXUIl3ZGkNdyTVLBCkeK5hGyMZj22T/B7OXLkGk7BGFbpUXhRBC2hXRbG85dehPOveXGIUOkRswJqElCWrZbD0CFzwhiY6BsG+GaZNHhk59Cvuzbf4dZN9+AdGsbwAyh1ECj6SjfLgdQFHZ6+mA7Zlx/La546N5Cirr4MccisFS2CiL9KZWCtNTpdeYCINvGoifWI3l+I5o3/AsyHR2Qtu2a01FeUNYGJp+HcRxE6iZi/t9+Exevut3d9SMsah1vASKpJEITEug7XHpWkCrlywgEYzSseAzh5ITTS6B43UUkJS69ezXOXXoz3vvFf6H91e3oa22DzmRGDVWTELDiMcTPbsCUz1yGmX++eCDsK1b4w5zhN/hPRYeB7nrRqLVXsdaoaZyFi1ff6UZm2Sx0f3ZUf2EViUAMslqFMwVOQ/gFVtCEBKKpFI4ebHd5kswVGgYSwXEchFOpQVEAjUqDiXvECwNSQIZCY9J4WniHx0YaVbaxEIW9z5WeCBqLiSDuIp5a4aZwOqh3KqR/ouiI3jHKrKBIsqbAceRKTQT5k7djdRNHTAYZlWKRX9iREiRL109wKqwgFYnA8DiwAOyFawiKgCEEjr73Pt5/6hn0tR5EKJXE9OuuQd3FFwWnBADsQaygimYEsTaI1U0s+WQQX7gfvbANW5Z/DdnuI64fNwY7H1qPP3nguzj/i39RciXw1yCScmcFldoElDQMZGYYNpCWHUgnkpNO45W718JJZxCpn1wgmTqZDLav/Q7OuupKxKZOOe3ETtFAtgACuUJrAV7tPJysKbnpBxGO7NmH3g9bYCXiMLkcWGuYfB4yHEbuSA86XnsDhRNFS8w0mjC13o0wqIKrgQx3tn7YCwFLFu96r9HZrLvIx7+X3b2nszngDJkXVLnVQCLYPnumZN/S3VYTzpkJKx4bksTx/b2wLCS9cwdKXVhyLcCUwtnFlVsO9nxrdAzawk+leBSpn4zZy5ch3X4ITiYDdhzoXBZ9La2YddMNqJ3XFFgkMKKh0+XrAtzdqAIYD+eSSRiX/vU3EErWYP+mJ5HrPgIVjaDpy8txyeo7CgoaxBWprYXwZgVVbB7AzwHEJk1CMBlIV7hzVy7H3JXLkTvSAxWLDcnxB3XZAc0KUqVtR3JRbtAMah8D2F404oeDQf5iVmFWkCmZPAiAYuY+IsS4REkgKxxGvK5uyDl8gU0n8wBXkE0q/hpEk0ko2/JOLx37WUFeRN6nGKZLsIiZkZzVUnz53h3ocKY0cp5JzRxEIBIwXJLJ4SwAMjBdgkGtXgVqzHXOaAM7kUC0trb8B0SOshLGJk5EuKbGO42UxtoRsytzahVg2i28yuSYA0BLoa+zE0daWtwumDKfrzNqk0aNQba3F5mjRwsp4bGeTSEAuLIXvL1U82hICOQy/fjt/Q8VYnMej4OiB9dGHAckBF5c/xh6OzshLDXAoB7jG4K3KzBezoEdLyIYUxxgtEY0lcRrm57EjAULsPDrX/VO0dJ/nLetbLvvDcqUkLaNN558Clsf+RGiyeRxazFm6RiZY3YAvEyPYr61f+LBZluIxhyzoTHODvp0wGxvH6684zZcvfobA5nBcXbl+tJ48R8fw39/+zuQlgKJsW8PY8DYRCJnzP7GzqlNBACr66b9U5TEl9NsNJUiOUTuyd/p7m7UzToHTZ+/BtPmzYUKh8bB2QEE7eTRvnsv3v71b3Cw+W1Eampcl1iC786AEyUh02we+35H60oCgFW10/40LOm5fmYjSlgfEFIi39+PXF8aDAaBwOPA+Psgz45GYUciMEaXzPMZwISJRL/mq+/ran1eAaCjXVO3YWLrPotEYx5j7wb8S3tn50XD4cLSjJPYr8BS0iWcbMaAsUDUb8y+o13TtgGtpNYAch125Fdj2gYLdG/enVcmSomE2WhUr9IYAItIOaANj2FHfg2gyO9r+ZvEtFrH5n0CVGPOgMMkqtfoC18AMOAelaPz7jnW2sUeVYI3AeKeY62dhnFfiIRgoJqhqbzTyUyIhDCM++451tq5yZO9H/PTGoAwdWq4N0e7FGhGHsyiagUqY+t7vt8BfxC3eS4OHuxf5+WDCmWwyYBY39ubuzwW3a9IfEGjtFigeo0t3raIpCb9xe8eamueDIhmz8oXBLwZ0JsAeX9H+7NZ1k9ESSgDONW1K/vd70RJqCzrJ+7vaH92EyA3A/r4MTWFfy8BRENDgy0yersimptj1gTI6lKWpd/XNpF0mHeZiFzQ0tKS2+zufP44Uig3AfxgS0vGAd2smXsUkTRVUFiWfl8RSc3c44BufrClJdM0DOt82MLPEs9M3FU3ZaFi8SsGog7cLCFX1xZneorJAEa5DMi0Q+a6Bzvati05zvT717CmvRngNYC6J9373gI7+rIksVQQ2ZqhqQoMz3izr4gkGOm81osf6m7ftgZQ64cR/gmTPesAZw2gHu5p35rXejGYu23XHVSB4RkM+GwiCebuvNaLH+5p37oGUOtOILMTgrttgFkDqO9l+96dH4n/UoCvCJGY5oA1oywP/azYJA8AEyGhHDY7c8DiR460bz+Z8E+qAL4SLAHkP2d6D507IfavYY1JFtEnBRFp9+FEVUUISvDsx/iKSOSZNxyyeOnjHe2tSwD5cWb/pCBwuGsNINZ50cCdE6feQMz32iTOzzFDu4wiUcUHpd3xEqRsIuTY7GWibz7UefDp42U1agowOE+wGdBfmzQpHtbyDgbdbhNNdsDIMxvXFVWVYayEDkBYREKBkGM+ROBH+qV+eP3hw70e0jcjqasXZboHhxS3T55crzQtYyOWSYEmCUIeDM0MAxga4BlSlQh+6lPq/ZsBEoCQRLBA0GBog2YSZqMjeeMjhw61Hy+TkTMTigw5NwFiqffSLwNWtHbqIsDcCKZFhtBoESkvLg1kAFK5xvEEQBDBP04yz+wIxn4QbwHEU+mug1seA/IAsAmQS0e460dLAQrdfmsBORhtrkGT3VPXPY+YP80G8w1hDsANYEoRIV5VghO2a/WCuBugFsF4mwR2MNErNR2pt9ahOTcIk6m1gD7dfo7/BxHdT/VJyI4jAAAAAElFTkSuQmCC';
const logoImg = (c = 'logo') => `<img class="${c}" src="${LOGO}" alt="${APP}">`;
const ICO = {
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a1.5 1.5 0 0 0 1.5 1.1h8.8a1.5 1.5 0 0 0 1.5-1.2L21 7H6"/>',
  check: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v3h6V3"/><path d="M9 13l2 2 4-4"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="8" cy="8" r="1.5"/>',
  truck: '<path d="M1 4h13v11H1zM14 8h4l3 3v4h-7"/><circle cx="5.5" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3"/>',
  cheque: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 10h6M6 14h4M15 14h3"/>',
  hand: '<path d="M7 11V7a2 2 0 0 1 4 0v4"/><path d="M11 10V5a2 2 0 0 1 4 0v5"/><path d="M15 10V7a2 2 0 0 1 4 0v7a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.4L3 14a2 2 0 0 1 3.4-2.1L7 13"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21c0-3.9 3.1-7 7-7s7 3.1 7 7"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 21c0-3-1.8-5.6-4.5-6.6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  bars: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  more: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]}</svg>`;
const NAV = [
  { g: 'كل يوم', items: [['home', 'الحسابات', 'chart'], ['sales', 'البيع', 'cart'], ['close', 'جرد اليوم', 'check'], ['reports', 'التقارير', 'bars']] },
  { g: 'البضاعة', items: [['stock', 'البضاعة (المخزون)', 'box'], ['products', 'الأصناف', 'tag'], ['purch', 'المشتريات', 'truck'], ['cats', 'التصنيفات', 'folder']] },
  { g: 'الفلوس', items: [['coll', 'التحصيلات', 'coins'], ['cash', 'المدخلات والمخرجات', 'swap'], ['debts', 'ديون الزباين (إلي)', 'users'], ['creds', 'ديون التجار (عليّ)', 'hand'], ['checks', 'الشيكات', 'cheque']] },
  { g: '', items: [['settings', 'الإعدادات', 'gear']] }
];
const BOTTOM = [['home', 'الحسابات', 'chart'], ['sales', 'البيع', 'cart'], ['stock', 'البضاعة', 'box'], ['close', 'الجرد', 'check']];
const COMPANY = { g: 'شركة بيّاع', items: [['company', 'المشتركين', 'building']] };
const TITLE = Object.fromEntries([COMPANY, ...NAV].flatMap(x => x.items.map(([k, n]) => [k, n])));
const navList = () => S.companyOnly ? [COMPANY] : S.isVendor ? [COMPANY, ...NAV] : NAV;
function navMark() {
  document.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === S.tab));
  const t = $('#ptitle'); if (t) t.textContent = TITLE[S.tab] || '';
}
function moreSheet() {
  const sh = $('#sheet');
  sh.innerHTML = `<div class="sheet" role="dialog" aria-label="كل الأقسام"><div class="grab"></div>${navList().map(x => `${x.g ? `<h3>${x.g}</h3>` : '<hr>'}<div class="sgrid">${x.items.map(([k, n, i]) => `<button class="sbtn ${S.tab === k ? 'on' : ''}" data-t="${k}">${ic(i)}<span>${n}</span></button>`).join('')}</div>`).join('')}${DB.LIVE ? `<hr><button class="sbtn wide" id="out2">${ic('out')}<span>تسجيل خروج</span></button>` : ''}</div>`;
  sh.classList.add('open');
  sh.onclick = async e => {
    const b = e.target.closest('[data-t]');
    if (b) { sh.classList.remove('open'); go(b.dataset.t); return; }
    if (e.target.closest('#out2')) { sh.classList.remove('open'); await DB.logout(); render(); return; }
    if (e.target === sh) sh.classList.remove('open');
  };
}
/* تنقّل سريع بين الأقسام بدون ما نعيد تحميل كل إشي */
function go(k) {
  if (!TITLE[k] || !navList().some(x => x.items.some(i => i[0] === k))) return;
  const same = k === S.tab; S.tab = k; navMark();
  if (!same) window.scrollTo({ top: 0 });
  showTab(); bgSync();
}
let syncing = false;
const sig = () => [A.orders, A.entries, A.custs, A.ledger, A.purch].map(a => (a || []).length + ':' + JSON.stringify((a || [])[0] || '').length).join('|') + '|' + S.prods.map(p => p.id + p.stock + p.price).join(',').length;
async function bgSync() {
  if (!DB.LIVE || syncing) return; syncing = true;
  try {
    const before = sig(); await refresh(); await loadData();
    const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !$('#ov').classList.contains('hide');
    if (sig() !== before && !busy) showTab(true);
  } catch (e) {} finally { syncing = false; }
}
function showTab(quiet) {
  const p = $('#panel'); if (!p) return; netDraw();
  p.onclick = null; p.onchange = null; p.oninput = null;
  const needShop = ['sales', 'debts', 'purch', 'products', 'cats', 'creds', 'checks'];
  if (S.shop === 'all' && needShop.includes(S.tab)) {
    p.innerHTML = `<div class="pick"><h2 style="font-size:22px">هاد القسم لكل محل لحاله</h2><p class="muted">اختار المحل:</p>${S.shops.map(s => `<button class="btn" data-go="${esc(s.id)}" style="min-height:56px;font-size:18px">${esc(s.name)}</button>`).join('')}</div>`;
    p.onclick = e => { const b = e.target.closest('[data-go]'); if (b) { S.shop = b.dataset.go; render(); } };
  } else ({ company: pCompany, home: pHome, sales: pSales, close: pClose, coll: pColl, cash: pCash, debts: pDebts, purch: pPurch, stock: pStock, products: pProducts, cats: pCats, creds: pCreds, checks: pCheques, settings: pSettings, reports: pReports })[S.tab]();
  if (!quiet) { p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); }
}

/* ===================== الواجهة ===================== */
async function render() {
  const root = $('#root');
  let u; try { u = await DB.user(); } catch (e) { u = null; }
  if (u && u.locked) { // الحساب انفتح على جهاز تاني: هاد الجهاز بيطلع لحاله
    try { await DB.logout(); } catch (e) {}
    S.kicked = true; u = null;
  }
  if (!u || u.notAdmin) {
    root.innerHTML = `<form class="card login" id="lg"><div class="lbrand">${logoImg('lmark')}<div><div class="lname">${APP}</div><div class="muted" style="font-size:14px">حسابات وبضاعة المحل</div></div></div><h1 style="font-size:22px">دخول</h1>
      ${u && u.notAdmin ? '<p style="color:var(--bad)">هاد الحساب مش حساب صاحب المحل</p>' : ''}
      ${S.kicked ? '<p style="margin:0;padding:10px 12px;border-radius:12px;background:var(--soft)">حسابك انفتح على جهاز تاني، فتسكّر هون. إذا بدّك تشتغل من هاد الجهاز ادخل من جديد.</p>' : ''}
      <label>الإيميل<input name="e" type="email" required autocomplete="username"></label>
      <label>كلمة السر${pwBox('p', 'current-password')}</label>
      <button class="btn">ادخل</button>
      <button type="button" class="linkb" id="fgt">نسيت كلمة السر؟</button>
      <div class="lgsub"><span class="muted">ما عندك حساب؟</span><button type="button" class="btn ghost sm" id="lgSub">اشترك ببيّاع</button></div>
      <div class="lglinks"><button type="button" class="linkb" id="lgL" data-notr>${window.LANG === 'en' ? 'العربية' : 'English'}</button><a class="linkb" href="${supWa('مرحبا، عندي سؤال عن بيّاع')}" target="_blank" rel="noopener">تواصل معنا</a></div></form>`;
    $('#lg').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); try { await DB.login(f.get('e'), f.get('p')); } catch (err) { return toast('الإيميل أو كلمة السر غلط'); } try { const u2 = await DB.user(); if (u2 && !u2.notAdmin && !u2.locked) await refresh(); render(); } catch (err) { toast('صار خطأ: ' + err.message); } };
    $('#fgt').onclick = () => forgotPw($('#lg').e.value.trim());
    $('#lgL').onclick = () => window.setLang(window.LANG === 'en' ? 'ar' : 'en');
    $('#lgSub').onclick = () => signupForm();
    return;
  }
  if (DB.isRecovery && DB.isRecovery()) return newPwForm();
  if (u && u.expired) { // الاشتراك خلص أو موقوف: البيانات محفوظة بس النظام مسكّر
    const a = u.acct || {}, msg = encodeURIComponent('مرحبا، بدي أجدّد اشتراك بيّاع\nالمحل: ' + (a.name || '') + '\nالإيميل: ' + (u.email || ''));
    root.innerHTML = `<div class="card login" style="text-align:center"><div class="lbrand" style="justify-content:center">${logoImg('lmark')}<div style="text-align:start"><div class="lname">${APP}</div><div class="muted" style="font-size:14px">${esc(a.name || '')}</div></div></div>
      <h1 style="font-size:22px;margin:4px 0">${a.status === 'paused' ? 'الاشتراك موقوف' : 'اشتراكك ببيّاع خلص'}</h1>
      <p class="muted" style="margin:0">${a.status === 'paused' ? '' : 'خلص بتاريخ <bdi dir="ltr">' + esc(a.ends_at || '') + '</bdi>. '}كل بياناتك محفوظة (الأصناف، المبيعات، الديون) وبترجع زي ما هي أول ما تجدّد.</p>
      <a class="btn" href="https://wa.me/${SUPPORT_WA}?text=${msg}" target="_blank" rel="noopener" style="text-decoration:none">جدّد الاشتراك عالواتس</a>
      <button class="btn ghost" id="exRe">جدّدت؟ اضغط هون</button>
      <button type="button" class="linkb" id="exOut">خروج</button></div>`;
    $('#exRe').onclick = async () => { let u2 = null; try { u2 = await DB.user(); } catch (e) {} if (u2 && !u2.expired) { if (!u2.locked && !u2.notAdmin) await refresh(); render(); toast('رجع النظام ✓'); } else toast('لسا ما تجدّد'); };
    $('#exOut').onclick = async () => { await DB.logout(); render(); };
    return;
  }
  S.isVendor = !!(u && u.vendor);
  S.acct = (u && u.acct) || null; S.email = (u && u.email) || '';
  S.companyOnly = !!(u && u.company);
  if (S.companyOnly) S.tab = 'company';
  else if (S.tab === 'company' && !S.isVendor) S.tab = 'home';
  if (S.shops.length === 1) S.shop = S.shops[0].id;
  else if (!S.shop || (S.shop !== 'all' && !S.shops.some(s => s.id === S.shop))) S.shop = S.shops[0] ? S.shops[0].id : 'all';
  root.innerHTML = `<div class="app">
    <aside class="side"><div class="brand">${logoImg()}<div style="min-width:0"><b style="display:block;font-size:19px;line-height:1.2">${APP}</b><small class="muted" style="display:block;line-height:1.3">${esc(S.companyOnly ? 'لوحة الشركة' : S.set.business_name || '')}</small></div></div>
      ${navList().map(x => `${x.g ? `<h3>${x.g}</h3>` : '<hr>'}${x.items.map(([k, n, i]) => `<button class="nb ${S.tab === k ? 'on' : ''}" data-t="${k}">${ic(i)}<span>${n}</span></button>`).join('')}`).join('')}
      ${DB.LIVE ? `<hr><button class="nb" id="out">${ic('out')}<span>خروج</span></button>` : ''}</aside>
    <main class="main">
      <div class="abar"><button class="menu-b" id="menuB" aria-label="القائمة"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>${S.set.logo && !S.companyOnly ? `<img class="logo shoplogo" src="${esc(S.set.logo)}" alt="">` : logoImg()}<div style="flex:1;min-width:0"><small class="muted bname">${esc(S.companyOnly ? 'لوحة الشركة' : S.set.business_name || '')}</small><h1 id="ptitle">${esc(TITLE[S.tab] || '')}</h1></div>${DB.LIVE || !S.companyOnly ? `<button class="th-b bell-b" id="bellB" aria-label="الإشعارات" title="الإشعارات"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><span class="bdot hide" id="bellN"></span></button>` : ''}<button class="th-b" id="thB" aria-label="ليلي أو نهاري" title="ليلي / نهاري">${themeIcon()}</button>${hasCamera() && !S.companyOnly ? '<button class="cam-b" id="camB" aria-label="امسح باركود بالكاميرا" title="امسح باركود بالكاميرا"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10 8v8M13 8v8M16 8v8"/></svg><span>امسح باركود</span></button>' : ''}</div>
      <div id="netBar" class="netbar hide"></div>
      ${DB.LIVE ? '' : '<div class="demo"><span>نسخة تجريبية: البيانات محفوظة على هاد الجهاز بس، والأرقام أمثلة.</span><button class="btn ghost sm" id="rst">رجّع الأمثلة</button></div>'}
      ${S.shops.length > 1 && !S.companyOnly && S.tab !== 'company' ? `<nav class="shops">${S.shops.map(s => `<button data-sh="${esc(s.id)}" class="${S.shop === s.id ? 'on' : ''}">${esc(s.name)}</button>`).join('')}<button data-sh="all" class="all ${S.shop === 'all' ? 'on' : ''}">المحلين مع بعض</button></nav>` : ''}
      <div id="panel"></div>
    </main></div>
    <div class="side-bg" id="sideBg"></div>`;
  if (root.querySelector('.shops')) root.querySelector('.shops').onclick = e => { const b = e.target.closest('[data-sh]'); if (b) { S.shop = b.dataset.sh; S.ticket = []; S.dayQty = {}; try { localStorage.setItem('shop_sel', S.shop); } catch (x) {} render(); } };
  const side = root.querySelector('.side'), sbg = $('#sideBg');
  const drawer = on => { side.classList.toggle('open', on); sbg.classList.toggle('open', on); document.body.style.overflow = on ? 'hidden' : ''; };
  side.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { drawer(false); go(b.dataset.t); } });
  $('#menuB').onclick = () => drawer(true); sbg.onclick = () => drawer(false);
  if ($('#bellB')) { $('#bellB').onclick = openNotifs; bellDraw(); loadNotifs(); }
  $('#thB').onclick = () => { setTheme(isDark() ? 'light' : 'dark'); $('#thB').innerHTML = themeIcon(); if (S.tab === 'settings') pSettings(); };
  if ($('#camB')) $('#camB').onclick = () => camScan(onScan); // من أي مكان: صنف معروف بيطلع كرته، جديد بيفتح فورم الإضافة والباركود معبّى
  if ($('#out')) $('#out').onclick = async () => { await DB.logout(); render(); };
  if ($('#rst')) $('#rst').onclick = async () => { if (await ask('بدك ترجّع الأمثلة من الأول؟ كل إشي ضفته رح ينمسح')) { DB.resetDemo(); S.ticket = []; S.shop = null; await refresh(); render(); } };
  await loadData();
  showTab();
  pushRefresh().finally(() => setTimeout(dailyAlertNotify, 1500));
  startUpdateChecks();
}
async function loadData() { [A.orders, A.entries, A.custs, A.ledger, A.purch, A.creds, A.cledger, A.cheques] = await Promise.all(['orders', 'entries', 'customers', 'ledger', 'purchases', 'creditors', 'cred_ledger', 'cheques'].map(t => DB.all(t).catch(() => []))); }
const periodChips = () => `<div class="chips" style="margin-bottom:14px" id="perC">${PERIODS.map(([k, n]) => `<button class="chip ${S.period === k ? 'on' : ''}" data-per="${k}">${n}</button>`).join('')}</div>`;
const bindPeriod = fn => { $('#perC').onclick = async e => { const b = e.target.closest('[data-per]'); if (!b) return; S.period = b.dataset.per; if (S.period === 'all') await loadAllTime(); fn(); }; };
/* «كل الوقت»: أول مرة بنجيب الفواتير والمصاريف والمشتريات القديمة (عادةً بنجيب آخر 400 يوم بس عشان يضل سريع) */
async function loadAllTime() {
  if (!DB.LIVE || DB.hasFull) return;
  toast('لحظة، عم نجيب كل الفواتير القديمة…');
  try { [A.orders, A.entries, A.purch] = await Promise.all(['orders', 'entries', 'purchases'].map(t => DB.loadFull(t))); } catch (e) {}
}

/* ----- الحسابات ----- */
function pHome() {
  const c = calc(S.period, S.shop);
  const prods = S.prods.filter(p => inShop(p.shop_id));
  const custDebt = A.custs.filter(x => inShop(x.shop_id)).reduce((s, x) => s + Math.max(0, balance(x.id)), 0);
  const supDebt = Object.values(suppliers(S.shop)).reduce((s, v) => s + Math.max(0, v), 0);
  const stockVal = prods.reduce((s, p) => s + (+p.cost || 0) * Math.max(0, p.stock), 0);
  const top = {}; A.orders.filter(o => o.status !== 'cancelled' && inShop(o.shop_id) && inPer(o.created_at)).forEach(o => o.items.forEach(i => { const k = i.name; top[k] = top[k] || { v: 0, p: 0 }; top[k].v += i.qty * i.price; top[k].p += i.qty * (i.price - (+i.cost || 0)); }));
  const topA = Object.entries(top).sort((a, b) => b[1].p - a[1].p).slice(0, 6), mx = topA[0] ? topA[0][1].p : 1;
  const low = prods.filter(p => p.active && (p.stock <= 5 || ((d => d !== null && d <= 7)(daysLeft(p))))).sort((a, b) => a.stock - b.stock);
  const exp30 = prods.filter(p => p.expiry && daysTo(p.expiry) <= 30 && p.stock > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
  const cmp = S.shop === 'all' ? `<div class="card" style="margin-bottom:12px"><h2>مقارنة المحلين</h2><div class="scroll"><table class="t"><thead><tr><th>المحل</th><th class="n">المبيعات</th><th class="n">صافي الربح</th><th class="n">المدخلات</th><th class="n">المخرجات</th></tr></thead><tbody>
      ${S.shops.map(s => { const k = calc(S.period, s.id); return `<tr><td><b>${esc(s.name)}</b></td><td class="n">${esc(money(k.salesT))}</td><td class="n"><b>${esc(money(k.profit))}</b></td><td class="n">${esc(money(k.inn))}</td><td class="n">${esc(money(k.out))}</td></tr>`; }).join('')}</tbody></table></div></div>` : '';
  $('#panel').innerHTML = quickSaleBox() + alertsBar() + periodChips() + `
    <div class="kpis">
      <div class="card kpi big"><div class="l">صافي الربح</div><div class="v">${esc(money(c.profit))}</div><div class="s">المبيعات − تكلفة البضاعة − المصاريف</div></div>
      <div class="card kpi"><div class="l">المبيعات</div><div class="v">${esc(money(c.salesT))}</div><div class="s">${c.count} فاتورة${c.cardSales ? ' · فيزا ' + esc(money(c.cardSales)) : ''} · دين ${esc(money(c.debtSales))}</div></div>
      <div class="card kpi"><div class="l">تكلفة البضاعة المباعة</div><div class="v">${esc(money(c.cogs))}</div></div>
      <div class="card kpi"><div class="l">المصاريف</div><div class="v">${esc(money(c.expenses))}</div></div>
    </div>
    <div class="kpis k3">
      <div class="card kpi in"><div class="l">المدخلات (اللي دخل الدرج)</div><div class="v">${esc(money(c.inn))}</div></div>
      <div class="card kpi out"><div class="l">المخرجات (اللي طلع من الدرج)</div><div class="v">${esc(money(c.out))}</div></div>
      <div class="card kpi"><div class="l">الفرق بالصندوق</div><div class="v">${esc(money(c.inn - c.out))}</div></div>
    </div>
    ${cmp}
    <div class="kpis k3">
      <div class="card kpi"><div class="l">ديون على الزباين</div><div class="v" style="color:var(--bad)">${esc(money(custDebt))}</div></div>
      <div class="card kpi"><div class="l">ديون عليك للموردين</div><div class="v">${esc(money(supDebt))}</div></div>
      <div class="card kpi"><div class="l">قيمة البضاعة بالمحل</div><div class="v">${esc(money(stockVal))}</div><div class="s">على سعر التكلفة</div></div>
    </div>
    <div class="cols">
      <div class="card"><h2>أكثر الأصناف ربحًا</h2>${topA.length ? topA.map(([n, v]) => `<div class="tbar"><span>${esc(n)}</span><i style="width:${Math.max(6, v.p / mx * 100)}%"></i><b class="price">${esc(money(v.p))}</b></div>`).join('') : '<p class="muted">ما في مبيعات بهاي الفترة</p>'}</div>
      <div class="card"><h2>بضاعة قرّبت تخلص</h2>${low.length ? low.slice(0, 8).map(p => `<div class="sum"><span>${esc(p.name)}${S.shop === 'all' ? ' <small class="muted">· ' + esc(shopName(p.shop_id)) + '</small>' : ''}</span><b style="color:${p.stock > 0 ? 'inherit' : 'var(--bad)'}">${p.stock > 0 ? esc(qtyTxt(p, p.stock)) + ((d => d !== null && d <= 7 ? ' · <small style="color:var(--bad)">بيخلص ' + dayWord(d) + '</small>' : '')(daysLeft(p))) : 'خلصت'}</b></div>`).join('') : '<p class="muted">كل البضاعة متوفرة</p>'}</div>
      ${exp30.length ? `<div class="card"><h2>تواريخ انتهاء قريبة</h2>${exp30.map(p => { const d = daysTo(p.expiry); return `<div class="sum"><span>${esc(p.name)}</span><b style="color:${d <= 7 ? 'var(--bad)' : 'inherit'}">${d < 0 ? 'منتهي' : d === 0 ? 'بينتهي اليوم' : d === 1 ? 'بينتهي بكرة' : d === 2 ? 'بعد يومين' : d <= 10 ? 'بعد ' + d + ' أيام' : 'بعد ' + d + ' يوم'}</b></div>`; }).join('')}</div>` : ''}
    </div>`;
  bindPeriod(pHome);
  bindQuickSale(pHome);
}


/* ----- جرد آخر اليوم ----- */
let closeDay = null;
function pClose() {
  const day = closeDay || today();
  const sh = x => S.shop === 'all' || x === S.shop;
  const sales = A.orders.filter(o => o.status !== 'cancelled' && sh(o.shop_id) && dayOf(o.created_at) === day);
  const total = sales.reduce((s, o) => s + +o.total, 0);
  const cash = sales.filter(o => o.pay_method === 'cash').reduce((s, o) => s + +o.total, 0);
  const card = sales.filter(o => o.pay_method === 'card').reduce((s, o) => s + +o.total, 0);
  const debt = total - cash - card;
  const disc = sales.reduce((s, o) => s + (+o.discount || 0), 0);
  const cogs = sales.reduce((s, o) => s + o.items.reduce((a2, i) => a2 + (+i.cost || 0) * i.qty, 0), 0);
  const paidIn = A.ledger.filter(l => l.kind === 'payment' && sh(custShop(l.customer_id)) && dayOf(l.created_at) === day).reduce((s, l) => s + +l.amount, 0);
  const ent = A.entries.filter(e => sh(e.shop_id) && e.day === day);
  const eIn = ent.filter(e => e.dir === 'in').reduce((s, e) => s + +e.amount, 0);
  const eOut = ent.filter(e => e.dir === 'out').reduce((s, e) => s + +e.amount, 0);
  const sup = A.purch.filter(p => sh(p.shop_id) && dayOf(p.created_at) === day).reduce((s, p) => s + +p.paid, 0);
  const net = cash + paidIn + eIn - eOut - sup;
  const items = {};
  sales.forEach(o => o.items.forEach(i => { const k = i.product_id; items[k] = items[k] || { name: i.name, unit: i.unit, q: 0, v: 0, p: 0 }; items[k].q += +i.qty; items[k].v += i.qty * i.price; items[k].p += i.qty * (i.price - (+i.cost || 0)); }));
  const IL = Object.entries(items).sort((x, y) => y[1].v - x[1].v);
  const stockOf = id => { const p = S.prods.find(x => x.id === id); return p ? qtyTxt(p, p.stock) : '—'; };
  const low = S.prods.filter(p => sh(p.shop_id) && p.active && p.stock <= 5);
  const wd = WDAYS[new Date(day + 'T12:00:00').getDay()] + ' ' + day.slice(8) + '/' + day.slice(5, 7) + '/' + day.slice(0, 4);
  const where = S.shop === 'all' ? 'المحلين' : shopName(S.shop);
  $('#panel').innerHTML = `<div class="row" style="margin-bottom:14px"><label style="min-width:170px">يوم الجرد<input type="date" id="cday" value="${day}" max="${today()}"></label><span style="flex:1"></span><button class="btn ghost" id="cprint">طباعة</button><button class="btn" id="csend">ابعت الجرد عالواتس</button></div>
    <div class="inv" id="crep" style="background:var(--card);color:var(--ink);border:1px solid var(--line)">
      <div class="row" style="justify-content:space-between;margin-bottom:12px"><h2 style="font-size:22px">جرد ${esc(where)}</h2><b>${esc(wd)}</b></div>
      <div class="kpis"><div class="card kpi big"><div class="l">مبيعات اليوم</div><div class="v">${esc(money(total))}</div><div class="s">${sales.length} فاتورة${disc ? ' · خصومات ' + esc(money(disc)) : ''}</div></div>
        <div class="card kpi"><div class="l">ربح اليوم</div><div class="v" style="color:var(--ok)">${esc(money(total - cogs))}</div><div class="s">قبل المصاريف</div></div>
        <div class="card kpi"><div class="l">بيع كاش</div><div class="v">${esc(money(cash))}</div>${card ? `<div class="s">فيزا ${esc(money(card))}</div>` : ''}</div>
        <div class="card kpi"><div class="l">بيع دين</div><div class="v" style="color:var(--bad)">${esc(money(debt))}</div></div></div>
      <div class="cols" style="align-items:start">
        <div class="card"><h2>حساب الدرج</h2>
          <div class="sum"><span>بيع كاش</span><b class="price">${esc(money(cash))}</b></div>
          <div class="sum"><span>دفعات ديون استلمتها</span><b class="price">${esc(money(paidIn))}</b></div>
          ${eIn ? `<div class="sum"><span>مدخلات ثانية</span><b class="price">${esc(money(eIn))}</b></div>` : ''}
          <div class="sum"><span>مصاريف وسحوبات</span><b class="price" style="color:var(--bad)">− ${esc(money(eOut))}</b></div>
          <div class="sum"><span>دفعات للموردين</span><b class="price" style="color:var(--bad)">− ${esc(money(sup))}</b></div>
          <div class="sum t" style="border-top:1px solid var(--line);margin-top:6px;padding-top:8px"><span>صافي الدرج اليوم</span><span class="price">${esc(money(net))}</span></div>
          ${card ? `<div class="sum" style="margin-top:6px"><span>على الفيزا (مش بالدرج، بتنزل عالبنك)</span><b class="price">${esc(money(card))}</b></div>` : ''}
          <div class="grid2" style="margin-top:12px"><label>الفكة بأول اليوم<input type="number" id="cfl" min="0" step="0.5" value="${esc(S.float || '')}" placeholder="0"></label><label>عدّيت بالدرج<input type="number" id="ccnt" min="0" step="0.5" value="${esc(S.counted || '')}" placeholder="اكتب المبلغ"></label></div>
          <div class="margin" id="cdiff" style="margin-top:10px"></div></div>
        <div class="card"><h2>شو انباع اليوم</h2>${IL.length ? `<div class="scroll"><table class="t"><thead><tr><th>الصنف</th><th class="n">الكمية</th><th class="n">المبلغ</th><th class="n">الربح</th><th class="n">ضايل</th></tr></thead><tbody>${IL.map(([id, v]) => `<tr><td>${esc(v.name)}</td><td class="n">${fq(v.q)}</td><td class="n">${esc(money(v.v))}</td><td class="n" style="color:var(--ok)">${esc(money(v.p))}</td><td class="n">${esc(stockOf(id))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">ما في مبيعات بهاليوم</p>'}</div>
      </div>
      ${low.length ? `<div class="card" style="margin-top:12px"><h2>لازم تطلب بضاعة</h2>${low.map(p => `<div class="sum"><span>${esc(p.name)}</span><b style="color:${p.stock > 0 ? 'inherit' : 'var(--bad)'}">${p.stock > 0 ? fq(p.stock) + ' ' + esc(p.unit || '') : 'خلصت'}</b></div>`).join('')}</div>` : ''}
    </div>`;
  const diff = () => {
    const fl = +$('#cfl').value || 0, cnt = $('#ccnt').value; S.float = $('#cfl').value; S.counted = cnt;
    const exp = fl + net;
    if (cnt === '') { $('#cdiff').innerHTML = `لازم يكون بالدرج: <span class="price">${esc(money(exp))}</span>`; return; }
    const d = +cnt - exp;
    $('#cdiff').innerHTML = `لازم يكون: <span class="price">${esc(money(exp))}</span> · ${Math.abs(d) < 0.01 ? '<span style="color:var(--ok)">الدرج مزبوط</span>' : d > 0 ? `<span style="color:var(--ok)">زيادة ${esc(money(d))}</span>` : `<span style="color:var(--bad)">نقص ${esc(money(-d))}</span>`}`;
  };
  diff();
  $('#cfl').oninput = diff; $('#ccnt').oninput = diff;
  $('#cday').onchange = e => { closeDay = e.target.value || today(); S.counted = ''; pClose(); };
  $('#cprint').onclick = () => { try { window.print(); } catch (e) { toast('الطباعة مش متاحة هون'); } };
  $('#csend').onclick = () => {
    const fl = +$('#cfl').value || 0, cnt = $('#ccnt').value;
    let t = `جرد ${where} - ${wd}\n\nالمبيعات: ${money(total)} (${sales.length} فاتورة)\nكاش: ${money(cash)}${card ? '\nفيزا: ' + money(card) : ''}\nدين: ${money(debt)}\nربح اليوم: ${money(total - cogs)}\n\nدفعات ديون: ${money(paidIn)}\nمصاريف وسحوبات: ${money(eOut)}\nدفعات موردين: ${money(sup)}\nصافي الدرج: ${money(net)}`;
    if (cnt !== '') { const d = +cnt - (fl + net); t += `\nبالدرج فعليًا: ${money(cnt)} (${Math.abs(d) < 0.01 ? 'مزبوط' : d > 0 ? 'زيادة ' + money(d) : 'نقص ' + money(-d)})`; }
    if (IL.length) t += '\n\nأكثر إشي انباع:\n' + IL.slice(0, 8).map(([, v]) => `• ${v.name} × ${fq(v.q)} = ${money(v.v)}`).join('\n');
    if (low.length) t += '\n\nلازم تطلب:\n' + low.slice(0, 8).map(p => `• ${p.name} (${p.stock > 0 ? fq(p.stock) : 'خلص'})`).join('\n');
    if (!S.set.whatsapp) return toast('حط رقم الواتساب بالإعدادات');
    const a2 = document.createElement('a'); a2.href = waLink(S.set.whatsapp, t); a2.target = '_blank'; a2.rel = 'noopener'; document.body.appendChild(a2); a2.click(); a2.remove();
  };
}

/* ----- التحصيلات ----- */
function pColl() {
  const per = S.period === 'today' ? 'week' : S.period;
  if (per !== S.period) S.period = per;
  const sh = x => S.shop === 'all' || x === S.shop;
  const byYear = per === 'year' || per === 'all';
  const key = s => { const d = dayOf(s); return byYear ? d.slice(0, 7) : d; };
  const B = {};
  const add = (k, f, v) => { B[k] = B[k] || { cash: 0, card: 0, debt: 0, other: 0 }; B[k][f] += +v; };
  A.orders.filter(o => o.status !== 'cancelled' && (o.pay_method === 'cash' || o.pay_method === 'card') && sh(o.shop_id) && inPer(o.created_at, per)).forEach(o => add(key(o.created_at), o.pay_method, o.total));
  A.ledger.filter(l => l.kind === 'payment' && sh(custShop(l.customer_id)) && inPer(l.created_at, per)).forEach(l => add(key(l.created_at), 'debt', l.amount));
  A.entries.filter(e => e.dir === 'in' && !OWNER.includes(e.kind) && sh(e.shop_id) && inPer(e.day, per)).forEach(e => add(key(e.day), 'other', e.amount));
  // كل الأيام/الشهور بالفترة حتى الفاضية
  const keys = [];
  const [from] = range(per); const n = new Date();
  if (byYear) {
    const start = from || (Object.keys(B).sort()[0] ? new Date(Object.keys(B).sort()[0] + '-01T12:00:00') : n);
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= n; d.setMonth(d.getMonth() + 1)) keys.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
  } else for (let d = new Date(from); d <= n; d.setDate(d.getDate() + 1)) keys.push(dstr(d));
  const rows = keys.map(k => ({ k, ...(B[k] || { cash: 0, card: 0, debt: 0, other: 0 }) })).map(r => ({ ...r, t: r.cash + r.card + r.debt + r.other }));
  const tot = rows.reduce((s, r) => s + r.t, 0), mx = Math.max(1, ...rows.map(r => r.t));
  const lab = k => byYear ? MONTHS[+k.slice(5, 7) - 1] : per === 'week' ? WDAYS[new Date(k + 'T12:00:00').getDay()] : String(+k.slice(8));
  const avg = rows.length ? tot / rows.length : 0;
  $('#panel').innerHTML = `<div class="chips" style="margin-bottom:14px" id="perC">${PERIODS.filter(p => p[0] !== 'today').map(([k, n2]) => `<button class="chip ${S.period === k ? 'on' : ''}" data-per="${k}">${k === 'week' ? 'أسبوع' : k === 'month' ? 'شهر' : k === 'year' ? 'سنة' : n2}</button>`).join('')}</div>
    <div class="kpis k3">
      <div class="card kpi big"><div class="l">مجموع التحصيلات ${per === 'week' ? 'هالأسبوع' : per === 'month' ? 'هالشهر' : per === 'year' ? 'هالسنة' : 'كلها'}</div><div class="v">${esc(money(tot))}</div><div class="s">كاش المبيعات + دفعات الديون + دخل ثاني</div></div>
      <div class="card kpi"><div class="l">معدل ${byYear ? 'الشهر' : 'اليوم'}</div><div class="v">${esc(money(avg))}</div></div>
      <div class="card kpi"><div class="l">منها دفعات ديون</div><div class="v">${esc(money(rows.reduce((s, r) => s + r.debt, 0)))}</div></div>
    </div>
    <div class="card" style="margin-bottom:12px"><h2>التحصيل ${byYear ? 'بالشهر' : 'باليوم'}</h2>
      <div class="chart">${rows.map(r => `<div title="${esc(r.k)}"><b>${rows.length <= 12 && r.t ? esc(Math.round(r.t).toLocaleString('en-US')) : ''}</b><i style="height:${r.t / mx * 100}%"></i></div>`).join('')}</div>
      <div class="xl">${rows.map((r, i) => `<span>${rows.length > 16 && i % 3 ? '' : esc(lab(r.k))}</span>`).join('')}</div></div>
    <div class="card"><div class="scroll"><table class="t"><thead><tr><th>${byYear ? 'الشهر' : 'اليوم'}</th><th class="n">كاش مبيعات</th><th class="n">فيزا</th><th class="n">دفعات ديون</th><th class="n">دخل ثاني</th><th class="n">المجموع</th></tr></thead><tbody>
      ${rows.slice().reverse().map(r => `<tr><td>${esc(byYear ? MONTHS[+r.k.slice(5, 7) - 1] + ' ' + r.k.slice(0, 4) : WDAYS[new Date(r.k + 'T12:00:00').getDay()] + ' ' + r.k.slice(8) + '/' + r.k.slice(5, 7))}</td><td class="n">${esc(money(r.cash))}</td><td class="n">${esc(money(r.card))}</td><td class="n">${esc(money(r.debt))}</td><td class="n">${esc(money(r.other))}</td><td class="n"><b>${esc(money(r.t))}</b></td></tr>`).join('')}
    </tbody></table></div></div>`;
  bindPeriod(pColl);
}

/* ----- المبيعات: جرد اليوم + كاشير ----- */
function pSales() {
  $('#panel').innerHTML = `<div class="seg" style="max-width:520px;margin-bottom:16px" id="smode"><button data-sm="day" class="${S.salesMode === 'day' ? 'on' : ''}">سجّل شو بعت اليوم</button><button data-sm="pos" class="${S.salesMode === 'pos' ? 'on' : ''}">كاشير (بيعة بيعة)</button></div><div id="sbody"></div>
    <h2 style="font-size:18px;margin:22px 0 10px">آخر المبيعات</h2><div id="lastS"></div>`;
  $('#smode').onclick = e => { const b = e.target.closest('[data-sm]'); if (b) { S.salesMode = b.dataset.sm; pSales(); } };
  (S.salesMode === 'day' ? salesDay : salesPos)();
  const L = A.orders.filter(o => o.shop_id === S.shop).slice(0, 15);
  $('#lastS').innerHTML = L.length ? '<div class="list">' + L.map(o => `<div class="it" style="grid-template-columns:minmax(0,1fr) auto auto"><div><div class="t">#${esc(o.number)} · ${o.status === 'cancelled' ? '<span class="badge">ملغية</span>' : esc(o.pay_method === 'debt' ? 'دين على ' + o.customer_name : o.pay_method === 'card' ? 'فيزا' : o.source === 'daily' ? 'مبيعات يوم' : 'كاش')}</div><div class="s">${esc(fdate(o.created_at))} · ${o.items.length} صنف · ربح ${esc(money(o.total - o.items.reduce((a, i) => a + (+i.cost || 0) * i.qty, 0)))}</div></div><b class="price">${esc(money(o.total))}</b><div class="row" style="gap:6px"><button class="btn ghost sm" data-inv="${esc(o.id)}">تفاصيل</button>${o.status === 'cancelled' ? '' : `<button class="btn ghost sm" data-cn="${esc(o.id)}">إلغاء</button>`}<button class="btn ghost sm delb" data-rm="${esc(o.id)}">حذف</button></div></div>`).join('') + '</div>' : '<p class="muted">لسا ما في مبيعات</p>';
  $('#lastS').onclick = async e => {
    const i = e.target.closest('[data-inv]'), c = e.target.closest('[data-cn]'), rm = e.target.closest('[data-rm]');
    if (rm) { // حذف البيعة نهائيًا: إذا مش ملغية بنرجّع الكميات وبنشيل الدين أول
      const o = A.orders.find(x => x.id === rm.dataset.rm); if (!o) return;
      if (!await ask(`تحذف فاتورة #${o.number} نهائيًا؟ ${o.status === 'cancelled' ? '' : 'الكميات بترجع للبضاعة' + (o.pay_method === 'debt' ? ' والدين بينشال عن الزبون' : '') + '. '}ما بترجع.`, 'احذف')) return;
      try { if (o.status !== 'cancelled') await DB.cancelSale(o.id); await DB.del('orders', o.id); await refresh(); await loadData(); pSales(); toast('انحذفت الفاتورة ✓'); } catch (err) { toast(err.message); }
      return;
    }
    if (i) invoice(A.orders.find(x => x.id === i.dataset.inv));
    if (c && await ask('تلغي هاي الفاتورة؟ الكميات بترجع للمخزون', 'ألغيها')) { try { await DB.cancelSale(c.dataset.cn); await refresh(); await loadData(); pSales(); toast('انلغت'); } catch (err) { toast(err.message); } }
  };
}
function salesDay() {
  const prods = S.prods.filter(p => p.shop_id === S.shop && p.active);
  const cats = S.cats.filter(c => c.shop_id === S.shop);
  $('#sbody').innerHTML = `<div class="card"><div class="row" style="margin-bottom:12px"><label style="flex:1;min-width:150px">التاريخ<input type="date" id="dday" value="${today()}" max="${today()}"></label><label style="flex:2;min-width:180px">دوّر<input id="dq" type="search" placeholder="اسم الصنف"></label></div>
    <p class="muted" style="font-size:14px;margin:0 0 8px">اكتب جنب كل صنف كم بعت منه، والباقي خليه فاضي.</p>
    <div class="scroll"><table class="t" id="dt"><thead><tr><th>الصنف</th><th class="n">السعر</th><th class="n" style="width:110px">كم بعت</th><th class="n">المبلغ</th></tr></thead><tbody>
    ${cats.concat([{ id: null, name: 'بدون تصنيف' }]).map(c => { const ps = prods.filter(p => (p.category_id || null) === c.id); return ps.length ? `<tr class="ch"><td colspan="4" style="background:var(--soft);font-weight:800">${esc(c.name)}</td></tr>` + ps.map(p => `<tr data-row="${esc(p.id)}" data-name="${esc(p.name)}"><td><b>${esc(p.name)}</b><div class="muted" style="font-size:13px">بالمحل: ${fq(p.stock)} ${esc(p.unit || '')}</div></td><td class="n">${esc(money(p.price))}</td><td class="n"><input type="number" min="0" step="${p.unit === 'كيلو' ? 0.1 : 1}" inputmode="decimal" data-dq="${esc(p.id)}" value="${S.dayQty[p.id] || ''}" style="min-height:40px;text-align:center" aria-label="كم بعت من ${esc(p.name)}"></td><td class="n" data-am="${esc(p.id)}">—</td></tr>`).join('') : ''; }).join('')}
    </tbody></table></div>
    <div class="sum t" style="margin:14px 0 4px"><span>مجموع البيع</span><span class="price" id="dtot">0</span></div>
    <div class="sum"><span class="muted">الربح المتوقع</span><b class="price" id="dprof">0</b></div>
    <button class="btn" id="dsave" style="width:100%;margin-top:12px;min-height:54px;font-size:18px">احفظ مبيعات اليوم</button></div>`;
  const upd = () => {
    let t = 0, pr = 0;
    prods.forEach(p => { const q = +S.dayQty[p.id] || 0; const cell = $(`[data-am="${CSS.escape(p.id)}"]`); if (cell) cell.textContent = q ? money(q * p.price) : '—'; t += q * p.price; pr += q * (p.price - (+p.cost || 0)); });
    $('#dtot').textContent = money(t); $('#dprof').textContent = money(pr);
  };
  upd();
  $('#dt').oninput = e => { const i = e.target.closest('[data-dq]'); if (i) { S.dayQty[i.dataset.dq] = i.value; upd(); } };
  $('#dq').oninput = e => { const q = e.target.value.trim(); $$('#dt tr[data-row]').forEach(r => r.classList.toggle('hide', !!q && !hasQ(r.dataset.name, q))); $$('#dt tr.ch').forEach(r => r.classList.toggle('hide', !!q)); };
  $('#dsave').onclick = async () => {
    const items = prods.filter(p => +S.dayQty[p.id] > 0).map(p => ({ product_id: p.id, qty: +S.dayQty[p.id] }));
    if (!items.length) return toast('اكتب كمية لصنف واحد على الأقل');
    const btn = $('#dsave'); btn.disabled = true;
    try { const o = await DB.posSale({ shop_id: S.shop, items, method: 'cash', source: 'daily', day: $('#dday').value }); S.dayQty = {}; await refresh(); await loadData(); pSales(); toast('انحفظت مبيعات اليوم #' + o.number); }
    catch (err) { btn.disabled = false; toast(err.message); }
  };
}
/* ===== «اكتب شو بعت»: بتكتب البيعة بكلامك وبيّاع بيفهمها =====
   مثلًا: «٣ سجاير وينستون، باكيت مالبورو، معسل تفاحتين بعشرة». بيضيف الأسطر للفاتورة، وإنت بتأكد بـ«أتمم البيعة».
   ما بيحتاج نت ولا ذكاء اصطناعي: بيقرأ الأرقام والوحدات ودوّر على أقرب اسم صنف */
const arN = t => String(t || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.');
const arNorm = t => arN(t).toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\s+/g, ' ').trim();
const NUMW = { 'واحد': 1, 'واحده': 1, 'وحده': 1, 'وحدة': 1, 'حبه': 1, 'اثنين': 2, 'اتنين': 2, 'ثنتين': 2, 'تنتين': 2, 'تنين': 2, 'زوج': 2, 'ثلاث': 3, 'تلات': 3, 'ثلاثه': 3, 'تلاته': 3, 'اربع': 4, 'اربعه': 4, 'خمس': 5, 'خمسه': 5, 'ست': 6, 'سته': 6, 'سبع': 7, 'سبعه': 7, 'ثمان': 8, 'تمان': 8, 'ثمانيه': 8, 'تمنيه': 8, 'تسع': 9, 'تسعه': 9, 'عشر': 10, 'عشره': 10, 'عشرين': 20, 'ثلاثين': 30, 'تلاتين': 30, 'اربعين': 40, 'خمسين': 50, 'ميه': 100, 'مية': 100, 'نص': 0.5, 'ربع': 0.25 };
const UNITW = { loose: ['سيجاره', 'سجاره', 'سجاير', 'سجائر', 'سيجارات', 'فرط'], pk: ['كروز', 'كروزات', 'كرتونه', 'كراتين', 'شده', 'صندوق', 'درزن'], unit: ['باكيت', 'بكيت', 'باكيتات', 'بكيتات', 'علبه', 'علب', 'كيلو', 'كيلوات', 'غرام', 'لتر', 'حبه', 'حبات', 'قطعه', 'كيس', 'اكياس'] };
const STOPW = ['بعت', 'بعنا', 'بعتله', 'بيع', 'بيعه', 'ضيف', 'اضف', 'زيد', 'حط', 'اعطيت', 'اعطي', 'اخذ', 'اخد', 'من', 'صنف', 'نوع', 'شيكل', 'شيقل', 'شواكل', 'شيكلات', '₪', 'للزبون', 'زبون', 'كمان', 'و', 'كل', 'واحد'];
function parseSale(text, prods) {
  const sk = w => w.replace(/[اويه]/g, ''); // هيكل الكلمة بدون حروف المد: «ونستون» = «وينستون»
  const P = prods.map(p => ({ p, n: arNorm(p.name), w: arNorm(p.name).split(' ').filter(x => x.length > 1) }));
  // «و» بتفصل بين الأسطر لما بعدها رقم أو عدد أو وحدة (مش لما تكون أول حرف من اسم صنف زي «وينستون»)
  const SPL = new RegExp(' و(?=(?:\\d|ب\\s*\\d|ب?(?:' + Object.keys(NUMW).join('|') + ')(?= )|(?:' + [...UNITW.loose, ...UNITW.pk, ...UNITW.unit].join('|') + ')(?= )))', 'g');
  const segs = (' ' + arNorm(text).replace(/[،,؛;+\n]/g, ' | ') + ' ').replace(/ و (?=\S)/g, ' | ').replace(SPL, ' | ').split('|').map(x => x.trim()).filter(Boolean);
  const out = [], bad = [];
  for (const seg of segs) {
    let t = ' ' + seg + ' ', amount = 0, qty = 0, kind = '';
    // بالمبلغ: «بعشرة» «ب10» «بـ 10 شيكل»
    t = t.replace(/ ب\s*(\d+(?:\.\d+)?)\s*(?=\s)/, (z, n) => { amount = +n; return ' '; });
    if (!amount) t = t.replace(new RegExp(' ب(' + Object.keys(NUMW).join('|') + ')(?=\\s)'), (z, w) => { amount = NUMW[w]; return ' '; });
    t = t.replace(/ (\d+(?:\.\d+)?)(?=\s)/, (z, n) => { qty = +n; return ' '; });
    for (const k of ['loose', 'pk', 'unit']) { if (kind) break; for (const u of UNITW[k]) { const re = new RegExp(' ' + u + '(?=\\s)'); if (re.test(t)) { kind = k === 'unit' ? 'unit:' + u : k; t = t.replace(re, ' '); break; } } }
    if (!qty) { const w = Object.keys(NUMW).find(k => new RegExp(' ' + k + '(?=\\s)').test(t) && !STOPW.includes(k)); if (w) { qty = NUMW[w]; t = t.replace(new RegExp(' ' + w + '(?=\\s)'), ' '); } }
    const words = t.split(' ').filter(x => x && !STOPW.includes(x));
    if (!words.length) { bad.push(seg); continue; }
    // أقرب صنف: كل كلمة بتطابق كلمة من الاسم (أو بدايتها) بتزيد العلامة
    const q = words.join(' ');
    let best = null, bs = 0, tie = false;
    for (const c of P) {
      let sc = c.n === q ? 100 : c.n.includes(q) ? 60 : 0;
      words.forEach(w => { if (c.w.includes(w)) sc += 20; else if (w.length >= 3 && c.w.some(x => x.startsWith(w) || (w.length > 3 && x.length > 2 && w.startsWith(x)))) sc += 12; else if (w.length >= 4 && c.w.some(x => sk(x).length >= 3 && sk(x) === sk(w))) sc += 12; else if (w.length >= 3 && c.n.includes(w)) sc += 6; });
      if (sc > 0 && kind === 'loose' && looseOf(c.p)) sc += 15;
      if (sc > 0 && amount && amtOk(c.p)) sc += 15;
      if (sc > bs) { bs = sc; best = c.p; tie = false; } else if (sc === bs && sc > 0) tie = true;
    }
    if (!best || bs < 12 || (tie && bs < 60)) { bad.push(seg); continue; }
    const lo = looseOf(best), pk = pkOf(best);
    if (amount) out.push({ p: best, mode: 'amount', amount });
    else if (kind === 'loose' && lo) out.push({ p: best, mode: 'loose', qty: Math.max(1, Math.round(qty || 1)) });
    else if (kind === 'loose') out.push({ p: best, mode: 'loose', qty: Math.max(1, Math.round(qty || 1)), setup: true });
    else if (kind === 'pk' && pk) out.push({ p: best, qty: (qty || 1) * pk.n });
    else out.push({ p: best, qty: qty || 1 });
  }
  return { out, bad };
}
/* ===== بيعة سريعة من الواجهة الرئيسية: بتكتبها وبتنسجل لحالها =====
   «٣ سجاير وينستون» → بيعة كاش. «باكيت مالبورو دين على أبو أحمد» → دين على الزبون. «فيزا» → فيزا.
   بعد ما تنسجل بيطلع «تراجع» إذا صار غلط */
const parsedItem = x => x.mode === 'amount' ? { product_id: x.p.id, mode: 'amount', amount: r2(x.amount) } : x.mode === 'loose' ? { product_id: x.p.id, mode: 'loose', qty: Math.round(x.qty) } : { product_id: x.p.id, qty: x.qty };
const parsedDesc = x => x.mode === 'amount' ? `${x.p.name} بـ${money(x.amount)}` : x.mode === 'loose' ? `${fq(x.qty)} ${(looseOf(x.p) || {}).u || ''} ${x.p.name}` : `${qtyTxt(x.p, x.qty)} ${x.p.name}`;
function payOf(text, custs) {
  let t = ' ' + arNorm(text) + ' ', method = 'cash', cust = null;
  if (/ (فيزا|بطاقه|فيسا|visa) /.test(t)) { method = 'card'; t = t.replace(/ (بال)?(فيزا|بطاقه|فيسا|visa) /g, ' '); }
  const debt = / (دين|ديون|ع ?الحساب|على الحساب|عالحساب) /.test(t);
  const C = custs.map(c => ({ c, n: arNorm(c.name) })).filter(c => c.n.length > 1).sort((a, b) => b.n.length - a.n.length);
  const hit = C.find(c => t.includes(' ' + c.n + ' ') || t.includes(' ل' + c.n + ' ') || t.includes(' ع' + c.n + ' '));
  if (debt || hit) { t = t.replace(/ (دين|ديون|ع ?الحساب|على الحساب|عالحساب) /g, ' ').replace(/ (على|عند|لـ?) /g, ' '); }
  if (hit) { cust = hit.c; t = t.replace(' ل' + hit.n + ' ', ' ').replace(' ع' + hit.n + ' ', ' ').replace(' ' + hit.n + ' ', ' '); }
  if (debt) method = 'debt';
  return { t: t.trim(), method, cust, debt };
}
let qsMsg = '', qsOid = null;
const quickSaleBox = () => S.shop === 'all' ? '' : `<form class="card qsale" id="qsF"><label for="qsIn"><b>سجّل بيعة</b> <small class="muted">اكتبها وبتنسجل لحالها</small></label>
  <div class="saytxt"><input id="qsIn" autocomplete="off" placeholder="مثلًا: ٣ سجاير وينستون، معسل بعشرة"><button class="btn">سجّل</button></div>
  <div class="sayR" id="qsR">${qsMsg}</div></form>`;
function bindQuickSale(again) {
  const F = $('#qsF'); if (!F) return;
  F.onclick = async e => {
    if (!e.target.closest('#qsUndo') || !qsOid) return;
    const o = A.orders.find(x => x.id === qsOid);
    try { if (o && o.status !== 'cancelled') await DB.cancelSale(qsOid); await DB.del('orders', qsOid); qsOid = null; qsMsg = '<span class="muted">انشالت البيعة ✓</span>'; await refresh(); await loadData(); again(); } catch (err) { toast(err.message); }
  };
  F.onsubmit = async e => {
    e.preventDefault(); const raw = $('#qsIn').value.trim(); if (!raw) return;
    const prods = S.prods.filter(p => p.shop_id === S.shop && p.active), custs = A.custs.filter(c => c.shop_id === S.shop);
    const pay = payOf(raw, custs);
    if (pay.debt && !pay.cust) { $('#qsR').innerHTML = '<span class="no">على مين الدين؟ اكتب اسم الزبون زي ما هو محفوظ</span>'; return; }
    const r = parseSale(pay.t, prods);
    if (r.bad.length) { $('#qsR').innerHTML = `<span class="no">ما عرفت: ${r.bad.map(esc).join('، ')} — ما سجلت إشي. اكتب اسم الصنف زي ما هو محفوظ</span>`; return; }
    if (!r.out.length) return;
    const need = r.out.filter(x => x.setup);
    const go = async () => {
      const b = F.querySelector('.btn'); b.disabled = true;
      try {
        const o = await DB.posSale({ shop_id: S.shop, items: r.out.map(parsedItem), discount: 0, method: pay.method, customer_id: pay.cust ? pay.cust.id : null, source: 'pos' });
        saleFx(); qsOid = o.id;
        qsMsg = `<span class="ok">✓ بيعة #${esc(o.number)}: ${r.out.map(x => esc(parsedDesc(x))).join('، ')} · <b>${esc(money(o.total))}</b> ${pay.method === 'debt' ? 'دين على ' + esc(pay.cust.name) : pay.method === 'card' ? 'فيزا' : 'كاش'}</span> <button type="button" class="linkb" id="qsUndo">تراجع</button>`;
        await refresh(); await loadData(); again();
      } catch (err) { b.disabled = false; toast(err.message); }
    };
    const next = () => { const x = need.shift(); if (!x) return go(); looseSetup(x.p, () => { x.setup = false; next(); }); };
    next();
  };
}
/* تفعيل البيع الفرط لصنف من الكاشير مباشرة */
function looseSetup(p, done) {
  const d = preset().lo || { u: 'حبة', n: 10 };
  open(`<h2>${esc(p.name)} بالفرط</h2><p class="muted" style="margin-top:0">هاد الصنف لسا ما إله بيع فرط. عبّي هالتنتين مرة وحدة، وبعدها بيصير يبيع فرط لحاله.</p>
    <form id="lsf" style="display:grid;gap:10px"><div class="grid2"><label>اسم الحبة<input name="u" value="${esc(d.u)}"></label><label>كم ${esc(d.u)} بالـ${esc(p.unit || 'حبة')}؟<input name="n" type="number" inputmode="numeric" min="2" step="1" value="${d.n}" required></label></div>
      <label>سعر الـ${esc(d.u)} لما تبيعها فرط<input name="pr" type="number" inputmode="decimal" step="0.01" min="0.01" required class="bigin" placeholder="مثلًا: 1.5"></label>
      <p class="muted" style="margin:0;font-size:13px">سعر الـ${esc(p.unit || 'حبة')}: ${esc(money(p.price))}</p>
      <div class="row"><button class="btn">احفظ وضيف</button><button type="button" class="btn ghost" data-x>سكّر</button></div></form>`);
  setTimeout(() => { try { $('#lsf [name=pr]').focus(); } catch (e) {} }, 60);
  $('#lsf').onsubmit = async e => {
    e.preventDefault(); const f = e.target, lo = { u: f.u.value.trim() || 'حبة', n: Math.round(+f.n.value || 0), price: r2(+f.pr.value || 0) };
    if (lo.n < 2 || lo.price <= 0) return toast('عبّي العدد والسعر');
    const b = f.querySelector('.btn'); b.disabled = true;
    try { const ex = { ...(p.extra || {}), loose: lo }; await DB.put('products', p.id, { extra: ex }); p.extra = ex; const sp = S.prods.find(x => x.id === p.id); if (sp) sp.extra = ex; close(); toast('تمام ✓ صار ' + p.name + ' يبيع فرط'); done(lo); }
    catch (err) { b.disabled = false; toast(err.message); }
  };
}
/* بيع بالمبلغ: الزبون بيقول «بعشرة» وبيّاع بيحسب الكمية */
function amountAsk(p, done) {
  const q = a => Math.round(a / p.price * 1000) / 1000;
  open(`<h2>${esc(p.name)} · بقديش؟</h2><p class="muted" style="margin-top:0">سعر الـ${esc(p.unit || 'حبة')} ${esc(money(p.price))}</p>
    <div class="kchips">${[5, 10, 15, 20, 30, 50].map(v => `<button type="button" data-v="${v}">${v}</button>`).join('')}</div>
    <form id="amf" style="display:grid;gap:10px;margin-top:12px"><input name="a" type="number" inputmode="decimal" step="0.5" min="0.5" required class="bigin" placeholder="المبلغ">
      <p class="muted" id="amq" style="margin:0;text-align:center;min-height:1.4em"></p>
      <div class="row"><button class="btn">أضف للفاتورة</button><button type="button" class="btn ghost" data-x>سكّر</button></div></form>`);
  const inp = $('#amf [name=a]'), show = () => { const a = +inp.value || 0; $('#amq').textContent = a > 0 ? `= ${fq(q(a))} ${p.unit || ''}` : ''; };
  inp.oninput = show; setTimeout(() => inp.focus(), 60);
  $('#mod').querySelector('.kchips').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { inp.value = b.dataset.v; show(); } };
  $('#amf').onsubmit = e => { e.preventDefault(); const a = r2(+inp.value || 0); if (a <= 0) return; close(); done(a); };
}
function salesPos() {
  const hasCam = hasCamera();
  const custs = A.custs.filter(c => c.shop_id === S.shop);
  $('#sbody').innerHTML = `<div class="pos">
    <div><div class="row" style="margin-bottom:10px"><input id="bc" placeholder="امسح الباركود أو اكتب اسم الصنف" autocomplete="off" style="flex:1">${hasCam ? '<button class="btn ghost" id="cam">امسح بالكاميرا</button>' : ''}</div><div class="tiles" id="tiles"></div></div>
    <div class="card ticket"><form class="saytxt" id="sayF"><input id="say" autocomplete="off" placeholder="اكتب شو بعت: ٣ سجاير وينستون، معسل بعشرة"><button class="btn" aria-label="ضيف للفاتورة">ضيف</button></form><div id="sayR" class="sayR"></div><h2>الفاتورة</h2><div id="tl"></div>
      <label style="margin-top:10px">خصم<input id="disc" type="number" min="0" step="0.5" value="${S.tDisc || ''}" placeholder="0"></label>
      <div class="sum t" style="margin:10px 0"><span>المجموع</span><span class="price" id="ttot"></span></div>
      <div class="seg" id="pm"><button data-pm="cash" class="${S.tMethod === 'cash' ? 'on' : ''}">كاش</button><button data-pm="card" class="${S.tMethod === 'card' ? 'on' : ''}">فيزا</button><button data-pm="debt" class="${S.tMethod === 'debt' ? 'on' : ''}">دين على زبون</button></div>
      <div id="custBox" class="${S.tMethod === 'debt' ? '' : 'hide'}" style="margin-top:8px"><select id="tcust"><option value="">اختار الزبون</option>${custs.map(c => `<option value="${esc(c.id)}" ${S.tCust === c.id ? 'selected' : ''}>${esc(c.name)} (عليه ${esc(money(balance(c.id)))})</option>`).join('')}</select></div>
      <button class="btn" id="done" style="width:100%;margin-top:12px;min-height:54px;font-size:18px">أتمم البيعة</button>
      <button class="btn ghost sm" id="clr" style="width:100%;margin-top:8px">فاتورة جديدة</button></div></div>`;
  const prods = S.prods.filter(p => p.shop_id === S.shop && p.active);
  const tiles = () => { const q = $('#bc').value.trim(); const L = prods.filter(p => !q || hasQ(pText(p), q) || sameBc(p.barcode, q)).slice(0, 30); $('#tiles').innerHTML = L.map(p => { const lo = looseOf(p), am = amtOk(p); return `<div class="tilew"><button class="tile" data-add="${esc(p.id)}"><img src="${esc(img(p))}" alt=""><span>${esc(p.name)}</span><b class="price">${esc(money(p.price))}</b></button>${lo || am ? `<div class="tch">${lo ? `<button type="button" data-loose="${esc(p.id)}">${esc(lo.u)} ${esc(money(lo.price))}</button>` : ''}${am ? `<button type="button" data-amt="${esc(p.id)}">بالمبلغ</button>` : ''}</div>` : ''}</div>`; }).join('') || '<div class="empty">ما في صنف بهاد الاسم</div>'; };
  const lineT = l => l.mode === 'amount' ? +l.amount || 0 : l.price * l.qty;
  const total = () => { const sub = S.ticket.reduce((s, l) => s + lineT(l), 0); return sub - Math.min(sub, +S.tDisc || 0); };
  const draw = () => { $('#tl').innerHTML = S.ticket.length ? S.ticket.map((l, i) => `<div class="tline"><div><b>${esc(l.name)}</b><div class="muted" style="font-size:13px">${l.mode === 'amount' ? `بالمبلغ · ${esc(fq(Math.round(l.amount / l.price * 1000) / 1000))} ${esc(l.unit)}` : `${esc(money(l.price))} / ${esc(l.unit)}${l.mode === 'loose' ? ' · فرط' : ''}`}${l.pk && !l.mode ? ` · <button type="button" class="linkb" data-pkadd="${i}">+ ${esc(l.pk.u)} (${l.pk.n})</button>${l.qty >= l.pk.n ? ` · ${esc(qtyTxt({ unit: l.unit, extra: { pk: l.pk } }, l.qty))}` : ''}` : ''}</div></div>${l.mode === 'amount' ? `<input type="number" min="0" step="0.5" inputmode="decimal" value="${fq(l.amount)}" data-a="${i}" aria-label="المبلغ">` : `<input type="number" min="0" step="${WEIGHT.includes(l.unit) ? 0.1 : 1}" value="${fq(l.qty)}" data-q="${i}" aria-label="الكمية">`}<b class="price">${esc(money(lineT(l)))}</b><button data-rm="${i}" aria-label="شيل">×</button></div>`).join('') : '<p class="muted">امسح باركود أو اكبس على صنف عشان ينضاف</p>'; $('#ttot').textContent = money(total()); };
  const add = p => { const l = S.ticket.find(x => x.id === p.id && !x.mode); if (l) l.qty = Math.round((l.qty + 1) * 1000) / 1000; else S.ticket.push({ id: p.id, name: p.name, unit: p.unit || 'حبة', price: p.price, qty: 1, pk: pkOf(p) }); draw(); };
  const addLoose = p => { const lo = looseOf(p); if (!lo) return; const l = S.ticket.find(x => x.id === p.id && x.mode === 'loose'); if (l) l.qty++; else S.ticket.push({ id: p.id, mode: 'loose', name: p.name, unit: lo.u, price: lo.price, qty: 1 }); draw(); };
  const addAmt = p => amountAsk(p, a => { S.ticket.push({ id: p.id, mode: 'amount', name: p.name, unit: p.unit || 'حبة', price: p.price, amount: a, qty: 1 }); draw(); });
  tiles(); draw();
  $('#bc').oninput = tiles;
  $('#bc').onkeydown = e => {
    if (e.key !== 'Enter') return; e.preventDefault();
    const q = $('#bc').value.trim(); if (!q) return;
    const p = prods.find(x => sameBc(x.barcode, q)) || (prods.filter(x => hasQ(x.name, q)).length === 1 ? prods.find(x => hasQ(x.name, q)) : null);
    if (p) { add(p); $('#bc').value = ''; tiles(); } else if (/^\d{4,}$/.test(q)) { $('#bc').value = ''; tiles(); newFromScan(q); } else toast('ما لقينا هاد الصنف، اكبس عليه من تحت');
  };
  $('#sayF').onsubmit = e => {
    e.preventDefault(); const t = $('#say').value.trim(); if (!t) return;
    const r = parseSale(t, prods), need = r.out.filter(x => x.setup);
    r.out = r.out.filter(x => !x.setup);
    r.out.forEach(x => { if (x.mode === 'amount') S.ticket.push({ id: x.p.id, mode: 'amount', name: x.p.name, unit: x.p.unit || 'حبة', price: x.p.price, amount: x.amount, qty: 1 }); else if (x.mode === 'loose') { const lo = looseOf(x.p), l = S.ticket.find(y => y.id === x.p.id && y.mode === 'loose'); if (l) l.qty += x.qty; else S.ticket.push({ id: x.p.id, mode: 'loose', name: x.p.name, unit: lo.u, price: lo.price, qty: x.qty }); } else { const l = S.ticket.find(y => y.id === x.p.id && !y.mode); if (l) l.qty = Math.round((l.qty + x.qty) * 1000) / 1000; else S.ticket.push({ id: x.p.id, name: x.p.name, unit: x.p.unit || 'حبة', price: x.p.price, qty: x.qty, pk: pkOf(x.p) }); } });
    draw();
    const desc = x => x.mode === 'amount' ? `${x.p.name} بـ${money(x.amount)}` : x.mode === 'loose' ? `${fq(x.qty)} ${looseOf(x.p).u} ${x.p.name}` : `${qtyTxt(x.p, x.qty)} ${x.p.name}`;
    $('#sayR').innerHTML = (r.out.length ? `<span class="ok">✓ انضاف: ${r.out.map(x => esc(desc(x))).join('، ')}</span>` : '') + (r.bad.length ? `<span class="no">ما عرفت: ${r.bad.map(esc).join('، ')} — اكتب اسم الصنف زي ما هو محفوظ</span>` : '');
    if (!r.bad.length) $('#say').value = '';
    // صنف ما إله بيع فرط لسا: منسأله مرة وحدة كم سيجارة بالباكيت وسعرها، ومنكمّل
    const next = () => { const x = need.shift(); if (!x) return; looseSetup(x.p, lo => { const l = S.ticket.find(y => y.id === x.p.id && y.mode === 'loose'); if (l) l.qty += x.qty; else S.ticket.push({ id: x.p.id, mode: 'loose', name: x.p.name, unit: lo.u, price: lo.price, qty: x.qty }); draw(); tiles(); $('#sayR').insertAdjacentHTML('beforeend', `<span class="ok">✓ انضاف: ${esc(fq(x.qty) + ' ' + lo.u + ' ' + x.p.name)}</span>`); next(); }); };
    next();
  };
  $('#tiles').onclick = e => {
    const b = e.target.closest('[data-add]'), lb = e.target.closest('[data-loose]'), ab = e.target.closest('[data-amt]');
    if (b) add(prods.find(p => p.id === b.dataset.add));
    if (lb) addLoose(prods.find(p => p.id === lb.dataset.loose));
    if (ab) addAmt(prods.find(p => p.id === ab.dataset.amt));
  };
  $('#tl').oninput = e => {
    const q = e.target.closest('[data-q]'), a = e.target.closest('[data-a]');
    if (q) { const l = S.ticket[+q.dataset.q]; l.qty = +q.value || 0; q.parentElement.querySelector('.price').textContent = money(lineT(l)); }
    if (a) { const l = S.ticket[+a.dataset.a]; l.amount = +a.value || 0; a.parentElement.querySelector('.price').textContent = money(lineT(l)); }
    $('#ttot').textContent = money(total());
  };
  $('#tl').onclick = e => { const r = e.target.closest('[data-rm]'), k = e.target.closest('[data-pkadd]'); if (r) { S.ticket.splice(+r.dataset.rm, 1); draw(); } if (k) { const l = S.ticket[+k.dataset.pkadd]; l.qty = Math.round((l.qty + l.pk.n) * 1000) / 1000; draw(); } };
  $('#disc').oninput = e => { S.tDisc = +e.target.value || 0; $('#ttot').textContent = money(total()); };
  $('#pm').onclick = e => { const b = e.target.closest('[data-pm]'); if (!b) return; S.tMethod = b.dataset.pm; $$('[data-pm]').forEach(x => x.classList.toggle('on', x === b)); $('#custBox').classList.toggle('hide', S.tMethod !== 'debt'); };
  $('#tcust').onchange = e => { S.tCust = e.target.value; };
  $('#clr').onclick = () => { S.ticket = []; S.tDisc = 0; S.tMethod = 'cash'; S.tCust = ''; pSales(); };
  $('#done').onclick = async () => {
    const items = S.ticket.filter(l => l.mode === 'amount' ? l.amount > 0 : l.qty > 0).map(l => l.mode === 'amount' ? { product_id: l.id, mode: 'amount', amount: r2(l.amount) } : l.mode === 'loose' ? { product_id: l.id, mode: 'loose', qty: Math.round(l.qty) } : { product_id: l.id, qty: l.qty });
    if (!items.length) return toast('الفاتورة فاضية');
    $('#done').disabled = true;
    try { const o = await DB.posSale({ shop_id: S.shop, items, discount: S.tDisc || 0, method: S.tMethod, customer_id: S.tMethod === 'debt' ? S.tCust : null, source: 'pos' }); saleFx(); S.ticket = []; S.tDisc = 0; S.tMethod = 'cash'; S.tCust = ''; await refresh(); await loadData(); pSales(); toast('تمت البيعة #' + o.number); }
    catch (err) { $('#done').disabled = false; toast(err.message); }
  };
  if ($('#cam')) $('#cam').onclick = () => scan(code => { const p = prods.find(x => sameBc(x.barcode, code)); if (p) { add(p); toast('انضاف: ' + p.name); } else { stopCam(); newFromScan(code); } });
}
/* ===== قراءة الباركود بكاميرا الجوال =====
   بنستعمل BarcodeDetector إذا الجهاز بيدعمه، وإلا بنحمّل مكتبة ZXing (ببلاش) */
const hasCamera = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
let camStream = null, camLoop = null, camReader = null, camTimer = null;
function stopCam() {
  if (camLoop) cancelAnimationFrame(camLoop); camLoop = null;
  if (camTimer) clearInterval(camTimer); camTimer = null;
  if (camReader) { try { camReader.reset(); } catch (e) {} camReader = null; }
  if (camStream) camStream.getTracks().forEach(t => t.stop()); camStream = null;
  const o = document.getElementById('camOv'); if (o) o.remove();
}
let zxingP = null;
// قارئ الباركود: أول إشي من نفس الموقع (zxing.min.js)، وإذا مش موجود من jsdelivr
const loadJs = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(); }; document.head.appendChild(s); });
const zxingLib = () => zxingP || (zxingP = (async () => {
  if (window.ZXing) return window.ZXing;
  for (const src of ['zxing.min.js', 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js']) { try { await loadJs(src); if (window.ZXing) return window.ZXing; } catch (e) {} }
  zxingP = null; throw new Error('ما قدرنا نحمّل قارئ الباركود');
})());
function beep() { try { navigator.vibrate && navigator.vibrate(80); const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 1800; g.gain.value = 0.15; o.connect(g); g.connect(a.destination); o.start(); setTimeout(() => { o.stop(); a.close(); }, 120); } catch (e) {} }
// كاميرا خلفية بدقة HD (كافية وسريعة)، والفوكس متواصل إذا الجهاز بيدعم
const CAMV = { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
/* زر تكبير الكاميرا (إذا الجوال بيدعم): للباركود الصغير بتبعّد الجوال شوي وبتكبّر، فبيضل الفوكس منيح */
function camZoomBtn(st) {
  try {
    const t = st.getVideoTracks()[0], c = t.getCapabilities ? t.getCapabilities() : {}; if (!c.zoom || !(c.zoom.max > c.zoom.min)) return;
    const lv = [c.zoom.min, Math.min(c.zoom.max, 2), Math.min(c.zoom.max, 3)].filter((z, i, a) => a.indexOf(z) === i); let i = 0;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm camZ'; b.textContent = 'تكبير ×' + Math.round(lv[1] * 10) / 10;
    b.onclick = () => { i = (i + 1) % lv.length; t.applyConstraints({ advanced: [{ zoom: lv[i] }] }).catch(() => {}); b.textContent = i === lv.length - 1 ? 'بدون تكبير' : 'تكبير ×' + Math.round(lv[i + 1] * 10) / 10; };
    const top = document.querySelector('#camOv .camTop'); if (top) top.insertBefore(b, top.lastElementChild);
  } catch (e) {}
}
function camFocus(st) { try { const t = st && st.getVideoTracks()[0], c = t && t.getCapabilities ? t.getCapabilities() : {}; if (c.focusMode && c.focusMode.includes('continuous')) t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); } catch (e) {} }
/* once=true: بتسكّر بعد أول كود. once=false: بتضل مفتوحة (للكاشير) */
async function camScan(onCode, once = true) {
  if (!hasCamera()) return toast('هاد الجهاز ما فيه كاميرا أو المتصفح ما بيسمح');
  stopCam();
  const ov = document.createElement('div'); ov.id = 'camOv';
  ov.innerHTML = `<div class="camBox"><div class="camTop"><b>وجّه الكاميرا عالباركود</b><button type="button" class="btn ghost sm" id="camX">سكّر</button></div><div class="camV"><video id="camVid" playsinline muted autoplay></video><div class="camLine"></div></div><div class="camProg"><i id="camBar"></i></div><div class="camMsg" id="camMsg">${once ? 'قرّب الباركود لحد ما يصير واضح' : 'كل ما تمسح صنف بينضاف للفاتورة'}</div><form class="camIn" id="camF"><input id="camIn" inputmode="numeric" autocomplete="off" placeholder="أو اكتب رقم الباركود بإيدك"><button class="btn sm">تم</button></form></div>`;
  document.body.appendChild(ov);
  $('#camX').onclick = stopCam; ov.onclick = e => { if (e.target === ov) stopCam(); };
  let last = '', lastT = 0;
  const got = code => {
    code = String(code || '').trim(); if (!code) return; const now = Date.now();
    if (code === last && now - lastT < 1800) return; last = code; lastT = now; beep();
    if (once) { stopCam(); onCode(code); } else { const m = $('#camMsg'); if (m) m.textContent = '✓ ' + code; onCode(code); }
  };
  $('#camF').onsubmit = e => { e.preventDefault(); const c = $('#camIn').value.trim(); if (c) { $('#camIn').value = ''; last = ''; got(c); } };
  /* سريع ومتأكد: الكاميرا بتقرأ عشرات المرات بالثانية. باركود المنتجات (EAN/UPC) فيه رقم تحقق،
     فإذا انقرا نفس الرقم مرتين وصح الرقم التحققي منقبله فورًا (أقل من ثانية). الأنواع التانية لازم ٣ قراءات متطابقة.
     وإذا عدّت ثانية وفي رقم واضح غالب منقبله. */
  const MAXW = 1000, msgDef = once ? 'قرّب الباركود لحد ما يصير واضح' : 'كل ما تمسح صنف بينضاف للفاتورة';
  let win = null, seenT = 0;
  const eanOk = c => { const d = c.split('').map(Number), chk = d.pop(); let t = 0; d.reverse().forEach((x, i) => { t += x * (i % 2 ? 1 : 3); }); return (10 - t % 10) % 10 === chk; };
  // UPC-E (٨ أرقام، كتير على علب الدخان): الرقم التحققي بينحسب على النسخة الطويلة منه
  const upcE = c => { if (!/^[01]\d{7}$/.test(c)) return false; const d = c.slice(1, 7), l = +d[5]; const m = l <= 2 ? d.slice(0, 2) + l + '0000' + d.slice(2, 5) : l === 3 ? d.slice(0, 3) + '00000' + d.slice(3, 5) : l === 4 ? d.slice(0, 4) + '00000' + d[4] : d.slice(0, 5) + '0000' + l; return eanOk(c[0] + m + c[7]); };
  const chkOk = c => /^\d+$/.test(c) && [8, 12, 13, 14].includes(c.length) && (eanOk(c) || (c.length === 8 && upcE(c)));
  const hasChk = chkOk;
  const valid = c => c.length >= 4;
  const setMsg = (t, bad) => { const m = $('#camMsg'); if (m) { m.textContent = t; m.style.color = bad ? 'var(--bad)' : ''; } };
  const setBar = p => { const b = $('#camBar'); if (b) b.style.width = Math.round(Math.min(1, p) * 100) + '%'; };
  const accept = code => { win = null; setBar(1); setTimeout(() => setBar(0), 250); setMsg(msgDef); got(code); };
  const seen = raw => {
    const code = String(raw || '').trim(); if (!code || !valid(code)) return;
    const now = Date.now(); if (code === last && now - lastT < 1800) return; // نفس الصنف لسا قدام الكاميرا
    if (!win || now - seenT > 600) win = { start: now, counts: new Map() };
    const n = (win.counts.get(code) || 0) + 1; win.counts.set(code, n); seenT = now;
    const need = hasChk(code) ? 2 : /^\d+$/.test(code) && [8, 12, 13].includes(code.length) ? 4 : 3;
    if (n >= need) return accept(code);
    setBar(n / need);
  };
  camTimer = setInterval(() => {
    if (!win) return;
    const now = Date.now();
    if (now - seenT > 600) { win = null; setBar(0); return; }
    if (now - win.start < MAXW) return;
    let best = '', n = 0, tot = 0; win.counts.forEach((c, k) => { tot += c; if (c > n) { n = c; best = k; } });
    if (n >= 2 && n / tot >= 0.7) return accept(best);
    win = null; setBar(0); setMsg('قرّب الباركود شوي وثبّته', true);
  }, 50);
  const v = $('#camVid');
  try {
    /* القراءة: كل فريم منجرّب شكلين بالتناوب:
       ١) الصورة كاملة  ٢) نص الصورة مكبّر ×٢ (عشان الباركود الصغير) ومايل بزاوية (عشان الباكيت اللي مش دغري).
       الزوايا بتلف: 0، 90، ±20، ±40، ±60… فالباركود بينقرا حتى لو مايل. */
    const native = 'BarcodeDetector' in window;
    let det = null, rd = null, Z = null;
    if (native) det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'] });
    else {
      $('#camMsg').textContent = 'لحظة، عم نجهّز القارئ…';
      Z = await zxingLib(); if (!document.getElementById('camOv')) return;
      const H = new Map(), F = Z.BarcodeFormat;
      H.set(Z.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF]);
      H.set(Z.DecodeHintType.TRY_HARDER, true);
      rd = new Z.MultiFormatReader(); rd.setHints(H);
    }
    camStream = await navigator.mediaDevices.getUserMedia({ video: CAMV });
    if (!document.getElementById('camOv')) return stopCam();
    camFocus(camStream); camZoomBtn(camStream);
    v.srcObject = camStream; await v.play();
    setMsg(msgDef);
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    // القارئ بيتحمّل ميلان ±١٥ درجة، فالزوايا كل ٣٠ بتغطّي كل الاتجاهات، وبعدها الزوايا اللي بالنص
    const A1 = [0, 90, 30, -30, 60, -60], A2 = [15, -15, 45, -45, 75, -75];
    const VAR = native ? [[0.5, 0], [0.33, 0]] : [...A1.map(a => [0.5, a]), ...A1.map(a => [0.33, a]), ...A2.map(a => [0.5, a]), ...A2.map(a => [0.33, a])];
    let fr = 0, lock = null; // lock: لما ينقرا بشكل معيّن منضل عليه كم فريم عشان التأكيد يصير بسرعة
    const draw = (crop, ang, maxW) => {
      const W = v.videoWidth, H = v.videoHeight, sw = W * crop, sh = H * crop, sx = (W - sw) / 2, sy = (H - sh) / 2;
      const k = Math.min(maxW / sw, crop < 1 ? 2.5 : 1), w = sw * k, h = sh * k, r = ang * Math.PI / 180;
      const bw = Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r)), bh = Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r));
      cv.width = Math.round(bw); cv.height = Math.round(bh);
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      cx.save(); cx.translate(cv.width / 2, cv.height / 2); cx.rotate(r); cx.drawImage(v, sx, sy, sw, sh, -w / 2, -h / 2, w, h); cx.restore();
    };
    const zx = () => { try { const res = rd.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv)))); return res && res.getText(); } catch (e) { return null; } };
    const tick = async () => {
      if (!camStream) return;
      try {
        if (v.readyState >= 2 && v.videoWidth) {
          const full = !lock && fr % 3 === 0, vr = lock ? lock.v : VAR[(fr - Math.floor(fr / 3) - 1) % VAR.length];
          let got = null;
          if (native) {
            if (full) { const r = await det.detect(v); if (r[0]) got = r[0].rawValue; }
            else { draw(vr[0], 0, 1280); const r = await det.detect(cv); if (r[0]) got = r[0].rawValue; }
          } else {
            if (full) draw(1, 0, 1280); else draw(vr[0], vr[1], 1280);
            got = zx();
          }
          if (got) { seen(got); if (!full) lock = { v: vr, n: 8 }; }
          else if (lock && --lock.n <= 0) lock = null;
          fr++;
        }
      } catch (e) {}
      if (camStream) camLoop = requestAnimationFrame(tick);
    };
    tick();
  } catch (e) {
    // الكاميرا ما فتحت: منخلّي الشباك مفتوح عشان يقدر يكتب الرقم بإيده
    if (camReader) { try { camReader.reset(); } catch (x) {} camReader = null; }
    if (camStream) camStream.getTracks().forEach(t => t.stop()); camStream = null;
    const m = $('#camMsg'); if (m) { m.style.color = 'var(--bad)'; m.textContent = e && e.name === 'NotAllowedError' ? 'لازم تسمح للكاميرا من إعدادات المتصفح — أو اكتب الرقم تحت' : 'ما قدرنا نفتح الكاميرا — اكتب الرقم تحت'; }
    if ($('#camIn')) $('#camIn').focus();
  }
}
async function scan(onCode) { return camScan(onCode, false); }

/* ===== تصوير من جوا بيّاع =====
   تطبيق الأندرويد بيفتح الاستوديو بدل الكاميرا لما نكبس «صوّر». فأي خانة صورة فيها capture
   بنفتحلها كاميرا بيّاع: بتصوّر، بتشوف الصورة، وبتستعملها. وفي زر «من الاستوديو» إذا بدك صورة جاهزة. */
let phStream = null;
function phStop() { if (phStream) phStream.getTracks().forEach(t => t.stop()); phStream = null; const o = document.getElementById('phOv'); if (o) o.remove(); }
async function snapPhoto(inp) {
  phStop();
  const ov = document.createElement('div'); ov.id = 'phOv'; ov.className = 'phOv';
  ov.innerHTML = `<div class="phTop"><button type="button" class="btn ghost sm" id="phX">سكّر</button><button type="button" class="btn ghost sm" id="phG">من الاستوديو</button></div>
    <div class="phV"><video id="phVid" playsinline muted autoplay></video><img id="phImg" alt="" hidden></div>
    <div class="phBar"><button type="button" class="phShot" id="phS" aria-label="صوّر"></button><div class="phDone hide" id="phD"><button type="button" class="btn ghost" id="phR">صوّر كمان مرة</button><button type="button" class="btn" id="phU">استعمل الصورة</button></div></div>
    <p class="phMsg" id="phM">لحظة، عم نفتح الكاميرا…</p>`;
  document.body.appendChild(ov);
  const v = $('#phVid'); let blob = null;
  $('#phX').onclick = phStop;
  $('#phG').onclick = () => { phStop(); inp.removeAttribute('capture'); inp.dataset.native = '1'; inp.click(); setTimeout(() => { inp.setAttribute('capture', 'environment'); }, 1500); };
  try {
    phStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
    if (!document.getElementById('phOv')) return phStop();
    camFocus(phStream); v.srcObject = phStream; await v.play(); $('#phM').textContent = '';
  } catch (e) { $('#phM').textContent = e && e.name === 'NotAllowedError' ? 'لازم تسمح للكاميرا — أو اختار من الاستوديو' : 'ما قدرنا نفتح الكاميرا — اختار من الاستوديو'; $('#phS').disabled = true; return; }
  $('#phS').onclick = async () => {
    const w = v.videoWidth, h = v.videoHeight; if (!w) return; const k = Math.min(1, 1600 / Math.max(w, h));
    const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
    blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.86)); if (!blob) return;
    $('#phImg').src = URL.createObjectURL(blob); $('#phImg').hidden = false; v.hidden = true; $('#phS').classList.add('hide'); $('#phD').classList.remove('hide');
  };
  $('#phR').onclick = () => { blob = null; $('#phImg').hidden = true; v.hidden = false; $('#phS').classList.remove('hide'); $('#phD').classList.add('hide'); };
  $('#phU').onclick = () => {
    if (!blob) return; const file = new File([blob], 'photo-' + Date.now() + '.jpg', { type: 'image/jpeg' });
    phStop();
    try { const dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; } catch (e) { toast('حدّث المتصفح، أو اختار الصورة من الاستوديو'); return; }
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  };
}
document.addEventListener('click', e => {
  const inp = e.target.closest && e.target.closest('input[type=file][capture]'); if (!inp) return;
  if (inp.dataset.native) { delete inp.dataset.native; return; }
  if (!hasCamera()) return;
  e.preventDefault(); snapPhoto(inp);
}, true);

/* بندوّر على اسم وصورة الصنف من الباركود (قاعدة بيانات مفتوحة ومجانية) */
async function lookupBarcode(code) {
  if (!/^\d{8,14}$/.test(code)) return null;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_ar,brands,quantity,image_front_url`, { signal: ctl.signal });
    clearTimeout(t); if (!r.ok) return null; const j = await r.json();
    if (j.status !== 1 || !j.product) return null; const p = j.product;
    const name = [p.product_name_ar || p.product_name || '', p.quantity || ''].join(' ').trim();
    return name || p.image_front_url ? { name: name || (p.brands || ''), image: p.image_front_url || '' } : null;
  } catch (e) { return null; }
}

/* ===== طابعة جهاز الكاشير المحمول (Sunmi) =====
   جوا تطبيق الأندرويد بيكون في window.SunmiPOS، فبنرسم الفاتورة كصورة (عشان العربي يطلع صح) ونبعتها للطابعة */
const POS = () => (window.SunmiPOS && typeof window.SunmiPOS.printImage === 'function') ? window.SunmiPOS : null;
/* ===== باركود للأصناف اللي ما عليها باركود =====
   بنولّد رقم EAN-13 يبدأ بـ 20 (هاد المجال محجوز للاستعمال الداخلي بالمحلات، ما بيتعارض مع باركود الشركات)،
   ومنطبعه ملصق (اسم + سعر + باركود) على طابعة الجهاز، أو على ورق A4 */
const eanChk = d12 => { let t = 0; d12.split('').forEach((x, i) => { t += +x * (i % 2 ? 3 : 1); }); return String((10 - t % 10) % 10); };
function genCode() {
  const used = new Set(S.prods.map(p => p.barcode).filter(Boolean));
  for (let k = 0; k < 50; k++) { let d = '20'; for (let i = 0; i < 10; i++) d += Math.floor(Math.random() * 10); d += eanChk(d); if (!used.has(d)) return d; }
  return '';
}
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = EAN_L.map(c => c.split('').reverse().map(b => b === '1' ? '0' : '1').join(''));
const EAN_R = EAN_L.map(c => c.split('').map(b => b === '1' ? '0' : '1').join(''));
const EAN_P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
function eanBits(code) {
  if (!/^\d{13}$/.test(code)) return null; const d = code.split('').map(Number), pat = EAN_P[d[0]];
  let b = '101'; for (let i = 1; i <= 6; i++) b += (pat[i - 1] === 'L' ? EAN_L : EAN_G)[d[i]]; b += '01010'; for (let i = 7; i <= 12; i++) b += EAN_R[d[i]]; return b + '101';
}
/* ملصق واحد: عرضه 384 نقطة (طابعة ٥٨ ملم) */
function labelCanvas(p) {
  const W = 384, H = 250, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#000'; c.direction = 'rtl'; c.textAlign = 'center';
  const F = (sz, w = 600) => `${w} ${sz}px Plex, "Segoe UI", Tahoma, sans-serif`;
  c.font = F(16, 500); c.fillText((S.set && S.set.business_name) || shopName(p.shop_id) || '', W / 2, 22);
  c.font = F(24, 700); let nm = p.name; while (c.measureText(nm).width > W - 20 && nm.length > 4) nm = nm.slice(0, -2); if (nm !== p.name) nm += '…'; c.fillText(nm, W / 2, 54);
  c.font = F(30, 800); c.fillText(money(p.price), W / 2, 92);
  const bits = eanBits(p.barcode || '');
  if (bits) {
    const m = 3, bw = bits.length * m, x0 = Math.round((W - bw) / 2), y0 = 106, h = 104;
    for (let i = 0; i < bits.length; i++) if (bits[i] === '1') { const guard = i < 3 || (i >= 45 && i < 50) || i >= 92; c.fillRect(x0 + i * m, y0, m, h + (guard ? 10 : 0)); }
    c.direction = 'ltr'; c.font = F(20, 600); c.fillText(p.barcode, W / 2, y0 + h + 32);
  } else if (p.barcode) { c.direction = 'ltr'; c.font = F(22, 600); c.fillText(p.barcode, W / 2, 160); }
  return cv;
}
async function printLabels(list) {
  list = list.filter(p => p.barcode);
  if (!list.length) return toast('ما في أصناف عليها باركود للطباعة');
  open(`<h2>اطبع ملصقات باركود</h2><p class="muted" style="margin-top:0">الصق الملصق على الصنف، ولما تمسحه بالكاشير بينضاف للفاتورة.</p>
    <div class="ordl">${list.map((p, i) => `<label class="ordi" style="grid-template-columns:minmax(0,1fr) 74px auto"><span><b>${esc(p.name)}</b><small dir="ltr" style="text-align:right">${esc(p.barcode)} · ${esc(money(p.price))}</small></span><input type="number" inputmode="numeric" min="0" step="1" value="1" data-lq="${i}" aria-label="كم ملصق"><em>ملصق</em></label>`).join('')}</div>
    <div style="margin-top:12px;text-align:center"><img id="lbPrev" alt="شكل الملصق" style="width:240px;border:1px solid var(--line);border-radius:8px;background:#fff"></div>
    <div class="row" style="margin-top:12px"><button class="btn" id="lbGo">${POS() ? 'اطبع على الطابعة' : 'اطبع'}</button><button class="btn ghost" data-x>سكّر</button></div>`);
  try { await document.fonts.ready; } catch (e) {}
  $('#lbPrev').src = labelCanvas(list[0]).toDataURL('image/png');
  $('#lbGo').onclick = async () => {
    const jobs = []; list.forEach((p, i) => { const n = Math.min(200, Math.max(0, Math.round(+$(`[data-lq="${i}"]`).value || 0))); for (let k = 0; k < n; k++) jobs.push(p); });
    if (!jobs.length) return toast('اكتب كم ملصق بدك');
    const pos = POS();
    if (pos) { // طابعة جهاز الكاشير: ملصق ورا ملصق
      const imgs = new Map(list.map(p => [p.id, labelCanvas(p).toDataURL('image/png').split(',')[1]]));
      try { for (const p of jobs) { if (pos.printImage(imgs.get(p.id)) === false) { toast('الطابعة مش جاهزة، جرّب كمان مرة'); return; } } toast(`عم يطبع ${jobs.length} ملصق…`); close(); } catch (e) { toast('صار خطأ بالطباعة: ' + e.message); }
      return;
    }
    // ورق A4: ٣ ملصقات بالسطر
    const urls = new Map(list.map(p => [p.id, labelCanvas(p).toDataURL('image/png')]));
    const html = `<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>ملصقات باركود</title><style>@page{size:A4;margin:8mm}body{margin:0}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm}.g img{width:100%;border:0.3mm dashed #bbb;break-inside:avoid}</style></head><body><div class="g">${jobs.map(p => `<img src="${urls.get(p.id)}">`).join('')}</div></body></html>`;
    if (window.SunmiPOS) { // جوا تطبيق الأندرويد بدون طابعة: منبعت صورة الملصقات
      const per = 3, rows = Math.ceil(jobs.length / per), cv = document.createElement('canvas'); cv.width = 384 * per + 20 * (per + 1); cv.height = rows * 270 + 20;
      const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
      const lc = new Map(list.map(p => [p.id, labelCanvas(p)])); jobs.forEach((p, i) => c.drawImage(lc.get(p.id), 20 + (i % per) * 404, 20 + Math.floor(i / per) * 270));
      if (typeof window.SunmiPOS.shareImage === 'function' && window.SunmiPOS.shareImage(cv.toDataURL('image/png').split(',')[1], '')) return;
      return toast('حدّث تطبيق بيّاع من is.gd/bayya3');
    }
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px'; document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    const imgs = [...f.contentDocument.images]; await Promise.all(imgs.map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
    f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000);
  };
}
/* الأصناف اللي ما عليها باركود: منولّدلها كلها مرة وحدة ومنطبع ملصقاتها */
function noBarcodeSheet() {
  const L = S.prods.filter(p => p.shop_id === S.shop && p.active && !String(p.barcode || '').trim()).sort(byNameAr);
  const withGen = S.prods.filter(p => p.shop_id === S.shop && p.active && /^20\d{11}$/.test(p.barcode || '')).sort(byNameAr);
  open(`<h2>أصناف بدون باركود</h2>
    <p class="muted" style="margin-top:0">${L.length ? `في ${L.length} صنف ما عليهم باركود. منعطي كل واحد باركود خاص فيك ومنطبعلك ملصقاته، أو بتضل تبيعهم من الكاشير بالبحث بالاسم.` : 'كل أصنافك عليها باركود ✓'}</p>
    ${L.length ? `<div class="ordl">${L.map(p => `<label class="ordi" style="grid-template-columns:22px minmax(0,1fr) auto"><input type="checkbox" data-nb="${esc(p.id)}" checked><span><b>${esc(p.name)}</b><small>${esc(money(p.price))}</small></span><em></em></label>`).join('')}</div>
      <button class="btn" id="nbGo" style="width:100%;margin-top:12px">اعطيهم باركود واطبع الملصقات</button>` : ''}
    ${withGen.length ? `<button class="btn ghost" id="nbRe" style="width:100%;margin-top:10px">اطبع ملصقات الأصناف اللي أخدت باركود من بيّاع (${withGen.length})</button>` : ''}`);
  if ($('#nbRe')) $('#nbRe').onclick = () => printLabels(withGen);
  if ($('#nbGo')) $('#nbGo').onclick = async () => {
    const ids = $$('[data-nb]').filter(x => x.checked).map(x => x.dataset.nb); if (!ids.length) return toast('اختار صنف واحد على الأقل');
    const b = $('#nbGo'); b.disabled = true; b.textContent = 'لحظة…';
    try {
      for (const id of ids) { const p = S.prods.find(x => x.id === id); const code = genCode(); await DB.put('products', id, { barcode: code }); p.barcode = code; }
      await refresh(); toast(`صار عند ${ids.length} صنف باركود ✓`);
      printLabels(S.prods.filter(p => ids.includes(p.id)));
    } catch (e) { b.disabled = false; b.textContent = 'اعطيهم باركود واطبع الملصقات'; toast(e.message); }
  };
}

function receiptImage(r) {
  const W = 384, P = 10, cv = document.createElement('canvas'); cv.width = W; cv.height = 4000;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, cv.height); c.fillStyle = '#000'; c.direction = 'rtl';
  const F = (s, w = 500) => `${w} ${s}px Plex, "Segoe UI", Tahoma, sans-serif`;
  let y = 8;
  const line = () => { y += 6; c.fillRect(P, y, W - 2 * P, 2); y += 10; };
  const dash = () => { y += 4; for (let x = P; x < W - P; x += 10) c.fillRect(x, y, 6, 1.5); y += 10; };
  const center = (t, s, w) => { c.font = F(s, w); c.textAlign = 'center'; c.fillText(t, W / 2, y + s); y += s + 8; };
  const wrap = (t, maxW) => { const out = []; let cur = ''; for (const wd of String(t).split(' ')) { const tr = cur ? cur + ' ' + wd : wd; if (c.measureText(tr).width > maxW && cur) { out.push(cur); cur = wd; } else cur = tr; } if (cur) out.push(cur); return out; };
  const pair = (l, rr, s = 22, w = 500) => { c.font = F(s, w); c.textAlign = 'left'; const rw = c.measureText(rr).width; c.fillText(rr, P, y + s); c.textAlign = 'right'; const L = wrap(l, W - 2 * P - rw - 12); L.forEach((t, i) => { c.fillText(t, W - P, y + s); if (i < L.length - 1) y += s + 4; }); y += s + 8; };
  center(r.title || '', 30, 800);
  if (r.sub) center(r.sub, 20, 500);
  line();
  (r.meta || []).forEach(([a, b]) => pair(a, b, 20));
  if ((r.meta || []).length) dash();
  (r.items || []).forEach(it => { pair(it[0], it[2], 23, 700); c.font = F(19); c.textAlign = 'right'; c.fillText(it[1], W - P, y + 19); y += 19 + 10; });
  if ((r.items || []).length) line();
  (r.totals || []).forEach(([a, b, big]) => pair(a, b, big ? 28 : 22, big ? 800 : 500));
  if (r.foot) { dash(); center(r.foot, 19, 500); }
  y += 10;
  const out = document.createElement('canvas'); out.width = W; out.height = Math.ceil(y);
  out.getContext('2d').drawImage(cv, 0, 0);
  return out.toDataURL('image/png').split(',')[1];
}
async function posPrint(r) {
  const p = POS(); if (!p) return false;
  try { await document.fonts.ready; } catch (e) {}
  try { const ok = p.printImage(receiptImage(r)); if (ok === false) { toast('الطابعة مش جاهزة، جرّب كمان مرة'); return true; } toast('عم يطبع…'); }
  catch (e) { toast('صار خطأ بالطباعة: ' + e.message); }
  return true;
}
function invoiceReceipt(o) {
  const per = o.items.filter(i => +i.qty > 0).map(i => [i.name, `${fq(i.qty)} ${i.unit || ''} × ${money(i.price)}`, money(i.price * i.qty)]).concat(o.items.filter(i => +i.ret > 0).map(i => ['مرتجع: ' + i.name, `${fq(i.ret)} ${i.unit || ''}`, '']));
  const t = []; if (+o.discount) t.push(['خصم', '- ' + money(o.discount)]); t.push(['المجموع', money(o.total), true]);
  t.push(['الدفع', o.pay_method === 'debt' ? 'على الحساب' : o.pay_method === 'card' ? 'فيزا' : 'كاش']);
  return { title: S.set.business_name || '', sub: shopName(o.shop_id), meta: [['فاتورة', '#' + o.number], ['التاريخ', fdate(o.created_at)], ...(o.customer_name ? [['الزبون', o.customer_name]] : [])], items: per, totals: t, foot: o.status === 'cancelled' ? 'فاتورة ملغية' : 'شكرًا لزيارتكم' };
}
/* ===== صور الفواتير وكشوف الحساب: بتنرسم كصورة مرتّبة وبتنبعت عالواتس ===== */
const loadImg = src => new Promise(res => { if (!src) return res(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const tr2 = s => (window.tr ? window.tr(s) : s);
async function paper(spec) {
  try { await Promise.all(['400 16px Plex', '600 16px Plex', '700 16px Plex'].map(f => document.fonts.load(f, 'بيّاع 123'))); } catch (e) {}
  const W = 720, P = 36, CW = W - 2 * P, SC = 2, rtl = window.LANG !== 'en', RH = 42;
  const rows = spec.rows || [], totals = spec.totals || [], meta = (spec.meta || []).filter(m => m && m[1]);
  const [logo, mark] = await Promise.all([loadImg(S.set.logo), loadImg(LOGO)]);
  const H = P + 78 + 22 + meta.length * 26 + (meta.length ? 14 : 0) + 40 + rows.length * RH + 14 + totals.length * 38 + (spec.note ? 40 : 0) + 74 + P;
  const cv = document.createElement('canvas'); cv.width = W * SC; cv.height = H * SC;
  const c = cv.getContext('2d'); c.scale(SC, SC);
  const INK = '#1d1b1c', MUT = '#6b6a66', LINE = '#dcdfd8', RED = '#981c24', SOFT = '#eef0ea';
  const font = (w, s) => { c.font = `${w} ${s}px Plex, "Segoe UI", Tahoma, sans-serif`; };
  const X = d => rtl ? W - d : d; // مسافة من بداية السطر (يمين بالعربي)
  const fit = (s, max) => { s = String(s); if (c.measureText(s).width <= max) return s; while (s.length > 1 && c.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; };
  // d: المسافة من بداية السطر (يمين بالعربي). end: النص بيخلص عند d بدل ما يبلّش منه
  const txt = (s, d, y, { w = 400, size = 16, color = INK, end = false, num = false, max = 0 } = {}) => {
    font(w, size); c.fillStyle = color; c.direction = num ? 'ltr' : (rtl ? 'rtl' : 'ltr');
    c.textAlign = (!end) === rtl ? 'right' : 'left';
    c.fillText(max ? fit(tr2(s), max) : tr2(s), X(d), y);
  };

  const line = (y, col = LINE, w = 1) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(P, y); c.lineTo(W - P, y); c.stroke(); };
  // الورقة
  c.fillStyle = '#fbfbf9'; c.fillRect(0, 0, W, H); c.fillStyle = RED; c.fillRect(0, 0, W, 6);
  let y = P;
  // راس الصفحة: لوجو المحل واسمه، وعلى الطرف التاني نوع الورقة ورقمها
  let d0 = P;
  if (logo) { const s = 64, k = Math.min(s / logo.width, s / logo.height), w = logo.width * k, h = logo.height * k; c.drawImage(logo, rtl ? W - P - w : P, y + (s - h) / 2, w, h); d0 = P + 64 + 14; }
  txt(S.set.business_name || '', d0, y + 28, { w: 700, size: 25, max: CW * 0.55 - (d0 - P) });
  if (S.set.whatsapp) txt(S.set.whatsapp, d0, y + 56, { size: 15, color: MUT, num: true, end: false });
  txt(spec.title, W - P, y + 26, { w: 700, size: 22, color: RED, end: true });
  if (spec.no) txt(spec.no, W - P, y + 52, { w: 600, size: 15, color: INK, end: true, max: CW * 0.4 });
  txt(spec.date || fdate(new Date().toISOString()), W - P, y + 74, { size: 13.5, color: MUT, end: true });
  y += 78 + 22; line(y - 10);
  meta.forEach(([k, v]) => { txt(k + ': ', P, y + 12, { size: 15, color: MUT }); font(400, 15); const kw = c.measureText(tr2(k + ': ')).width; txt(v, P + kw, y + 12, { w: 600, size: 15, max: CW - kw }); y += 26; });
  if (meta.length) y += 14;
  // الجدول
  const cols = spec.cols; let acc = 0; const cell = cols.map(col => { const s = P + acc * CW; acc += col.w; return { s, e: P + acc * CW, num: col.num }; });
  c.fillStyle = SOFT; c.fillRect(P, y, CW, 34);
  cols.forEach((col, i) => { const k = cell[i]; if (col.num) txt(col.t, k.e - 8, y + 23, { w: 600, size: 13.5, color: MUT, end: true }); else txt(col.t, k.s + 10, y + 23, { w: 600, size: 13.5, color: MUT }); });
  y += 40;
  rows.forEach(r => {
    r.forEach((v, i) => { const k = cell[i]; if (cols[i].num) txt(v, k.e - 8, y + 26, { size: 15, num: true, end: true }); else txt(v, k.s + 10, y + 26, { size: 15, w: i === 0 ? 600 : 400, max: k.e - k.s - 16 }); });
    y += RH; line(y - 6);
  });
  y += 14;
  // المجاميع: المهم تحته خطين
  totals.forEach(([k, v, strong]) => {
    txt(k, W * 0.45, y + 24, { w: strong ? 700 : 400, size: strong ? 18 : 15, color: strong ? INK : MUT, end: false });
    txt(v, W - P - 8, y + 24, { w: strong ? 700 : 600, size: strong ? 20 : 15, color: strong ? RED : INK, num: true, end: true });
    if (strong) { font(700, 20); const tw = c.measureText(v).width, x0 = rtl ? P + 8 : W - P - 8 - tw; c.strokeStyle = RED; c.lineWidth = 1; [32, 36].forEach(dy => { c.beginPath(); c.moveTo(x0, y + dy); c.lineTo(x0 + tw, y + dy); c.stroke(); }); }
    y += 38;
  });
  if (spec.note) { y += 6; font(400, 15); c.fillStyle = MUT; c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = 'center'; c.fillText(tr2(spec.note), W / 2, y + 22); y += 34; }
  // التذييل: صادرة من بيّاع
  const fy = H - P - 18; line(fy - 30);
  font(400, 13); const ft = tr2('صادرة من بيّاع · حسابات وبضاعة المحل'), fw = c.measureText(ft).width + (mark ? 30 : 0), fx = (W - fw) / 2;
  if (mark) c.drawImage(mark, rtl ? fx + fw - 22 : fx, fy - 14, 22, 22);
  c.fillStyle = MUT; c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = rtl ? 'right' : 'left'; c.fillText(ft, rtl ? fx + fw - 30 : fx + 30, fy + 2);
  return cv;
}
// المعاينة والإرسال: واتساب من تطبيق بيّاع، أو قائمة المشاركة بالمتصفح، أو تنزيل الصورة
async function showPaper(spec, name, phone) {
  toast('لحظة، عم نجهّز الصورة…');
  let cv; try { cv = await paper(spec); } catch (e) { return toast('ما زبطت الصورة: ' + e.message); }
  const url = cv.toDataURL('image/png');
  open(`<h2 style="margin:0 0 10px">${esc(spec.title)}${spec.no ? ' ' + esc(spec.no) : ''}</h2><img src="${url}" alt="" style="width:100%;border:1px solid var(--line);border-radius:8px">
    <div class="row" style="margin-top:12px"><button class="btn" id="ppSend">ابعتها</button><button class="btn ghost" data-x>سكّر</button></div>`, true);
  $('#ppSend').onclick = async () => {
    const app = window.SunmiPOS;
    if (app && typeof app.shareImage === 'function') { if (app.shareImage(url.split(',')[1], '')) return; }
    else if (app) return toast('حدّث تطبيق بيّاع من is.gd/bayya3 عشان تقدر تبعت الصورة');
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')), file = new File([blob], name + '.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.png'; document.body.appendChild(a); a.click(); a.remove();
    toast('نزلت الصورة ✓ ابعتها من الاستوديو' + (phone ? '' : ''));
  };
}
const payName = o => o.pay_method === 'debt' ? 'على الحساب (دين)' : o.pay_method === 'card' ? 'فيزا' : 'كاش';
function invoiceImage(o) {
  showPaper({ title: 'فاتورة', no: '#' + o.number, date: fdate(o.created_at),
    meta: [['الزبون', o.customer_name && o.customer_name !== 'زبون المحل' ? o.customer_name : ''], ['الدفع', payName(o)], ['الحالة', o.status === 'cancelled' ? 'ملغية' : '']],
    cols: [{ t: 'الصنف', w: .46 }, { t: 'الكمية', w: .16, num: true }, { t: 'السعر', w: .18, num: true }, { t: 'المجموع', w: .20, num: true }],
    rows: o.items.filter(i => +i.qty > 0).map(i => [i.name, fq(i.qty) + ' ' + (i.unit || ''), money(i.price), money(i.price * i.qty)]).concat(o.items.filter(i => +i.ret > 0).map(i => ['مرتجع: ' + i.name, fq(i.ret) + ' ' + (i.unit || ''), money(i.price), '—'])),
    totals: [...(+o.discount ? [['خصم', '- ' + money(o.discount)]] : []), ['المجموع', money(o.total), true]],
    note: 'شكرًا لزيارتكم' }, 'فاتورة-' + o.number, o.phone);
}
function statementImage(c) {
  const L = A.ledger.filter(l => l.customer_id === c.id).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  let run = 0; const all = L.map(l => { const d = l.kind === 'debt' ? +l.amount : 0, p = l.kind === 'payment' ? +l.amount : 0; run = r2(run + d - p); return [new Date(l.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }), (l.kind === 'debt' ? 'دين' : 'دفعة') + (l.note && !['دين', 'دفعة'].includes(l.note) ? ' · ' + l.note : ''), d ? money(d) : '', p ? money(p) : '', money(run)]; });
  const debt = r2(L.filter(l => l.kind === 'debt').reduce((s, l) => s + +l.amount, 0)), pay = r2(L.filter(l => l.kind === 'payment').reduce((s, l) => s + +l.amount, 0));
  const rows = all.slice(-40);
  showPaper({ title: 'كشف حساب', no: c.name, date: fdate(new Date().toISOString()),
    meta: [['الزبون', c.name], ['الجوال', c.phone || ''], ['ملاحظة', all.length > rows.length ? 'آخر ' + rows.length + ' حركة' : '']],
    cols: [{ t: 'التاريخ', w: .17 }, { t: 'البيان', w: .32 }, { t: 'صار عليه', w: .17, num: true }, { t: 'دفع', w: .17, num: true }, { t: 'الباقي', w: .17, num: true }],
    rows, totals: [['مجموع الديون', money(debt)], ['مجموع الدفعات', money(pay)], [debt - pay >= 0 ? 'الباقي عليه' : 'إله عندك', money(Math.abs(debt - pay)), true]],
    note: 'يعطيك العافية' }, 'كشف-حساب-' + c.name, c.phone);
}

function invoice(o) {
  const msg = `فاتورة #${o.number} - ${shopName(o.shop_id)}\n` + o.items.filter(i => +i.qty > 0).map(i => `• ${i.name} × ${fq(i.qty)} = ${money(i.price * i.qty)}`).join('\n') + (+o.discount ? `\nخصم: ${money(o.discount)}` : '') + `\nالمجموع: ${money(o.total)}`;
  open(`<div class="inv"><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:14px"><div><h2 style="font-size:22px">${esc(S.set.business_name)}</h2><div style="font-size:14px;color:#555">${esc(shopName(o.shop_id))}</div></div><div style="text-align:left;font-size:14px"><b>فاتورة #${esc(o.number)}</b><br>${esc(fdate(o.created_at))}</div></div>
    <div style="margin-bottom:10px;font-size:15px">${esc(o.customer_name)}${o.pay_method === 'debt' ? ' · <b>على الحساب</b>' : o.pay_method === 'card' ? ' · <b>مدفوعة بالفيزا</b>' : ''}${o.status === 'cancelled' ? ' · <b>ملغية</b>' : ''}</div>
    <table><thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>المجموع</th></tr></thead><tbody>
    ${o.items.filter(i => +i.qty > 0).map(i => `<tr><td>${esc(i.name)}</td><td>${fq(i.qty)} ${esc(i.unit || '')}</td><td class="n">${esc(money(i.price))}</td><td class="n">${esc(money(i.price * i.qty))}</td></tr>`).join('')}
    ${o.items.filter(i => +i.ret > 0).map(i => `<tr class="retr"><td>مرتجع: ${esc(i.name)}</td><td>${fq(i.ret)} ${esc(i.unit || '')}</td><td class="n">${esc(money(i.price))}</td><td class="n">—</td></tr>`).join('')}
    ${+o.discount ? `<tr><td colspan="3">خصم</td><td class="n">- ${esc(money(o.discount))}</td></tr>` : ''}
    <tr><td colspan="3"><b>المجموع</b></td><td class="n"><b>${esc(money(o.total))}</b></td></tr></tbody></table></div>
    <div class="row" style="margin-top:14px"><button class="btn" id="pr">طباعة</button><button class="btn ghost" id="invImg">صورة الفاتورة</button>${o.status !== 'cancelled' && o.items.some(i => +i.qty > 0) ? '<button class="btn ghost" id="invRet">رجّع صنف</button>' : ''}${o.phone ? `<a class="btn ghost" target="_blank" rel="noopener" href="${esc(waLink(o.phone, msg))}">ابعتها للزبون عالواتس</a>` : ''}</div>`);
  $('#invImg').onclick = () => invoiceImage(o);
  if ($('#invRet')) $('#invRet').onclick = () => returnForm(o);
  $('#pr').onclick = async () => { if (await posPrint(invoiceReceipt(o))) return; try { window.print(); } catch (e) { toast('الطباعة مش متاحة هون'); } };
}

/* ----- مرتجع: الزبون رجّع صنف أو أكتر من فاتورة ----- */
function returnForm(o) {
  const L = o.items.filter(i => +i.qty > 0), ratio = +o.subtotal > 0 ? +o.total / +o.subtotal : 1;
  open(`<h2>مرتجع من فاتورة #${esc(o.number)}</h2><p class="muted" style="margin-top:0">اكتب كم رجّع الزبون من كل صنف. الكمية بترجع للبضاعة${o.pay_method === 'debt' ? ' وبينقص دينه' : ''}.</p>
    <div class="ordl">${L.map((i, k) => `<label class="ordi" style="grid-template-columns:minmax(0,1fr) 84px auto"><span><b>${esc(i.name)}</b><small>انباع ${fq(i.qty)} ${esc(i.unit || '')} × ${esc(money(i.price))}</small></span><input type="number" inputmode="decimal" min="0" max="${+i.qty}" step="any" value="0" data-rq="${k}" aria-label="الكمية اللي رجعت"><em>${esc(i.unit || '')}</em></label>`).join('')}</div>
    <div class="sum" style="margin-top:12px"><span>${o.pay_method === 'debt' ? 'بينقص من دين الزبون' : 'برجّعله'}</span><b class="price" id="rqT">${esc(money(0))}</b></div>
    <div class="row" style="margin-top:12px"><button class="btn" id="rqGo">رجّع</button><button class="btn ghost" data-x>سكّر</button></div>`);
  const vals = () => L.map((i, k) => ({ i, q: Math.min(+i.qty, Math.max(0, +$(`[data-rq="${k}"]`).value || 0)) }));
  const sum = () => r2(Math.min(+o.total, vals().reduce((s, v) => s + v.i.price * v.q, 0) * ratio));
  $('#mod').oninput = e => { if (e.target.closest('[data-rq]')) $('#rqT').textContent = money(sum()); };
  $('#rqGo').onclick = async () => {
    const its = vals().filter(v => v.q > 0).map(v => ({ product_id: v.i.product_id, qty: v.q }));
    if (!its.length) return toast('اكتب كم رجّع من صنف واحد على الأقل');
    const b = $('#rqGo'); b.disabled = true;
    try {
      const r = await DB.returnItems(o.id, its); close();
      await refresh(); await loadData(); showTab();
      toast(r.method === 'debt' ? `تمام ✓ نقص دين الزبون ${money(r.refund)}` : `تمام ✓ رجّع للزبون ${money(r.refund)}`);
    } catch (err) { b.disabled = false; toast(err.message); }
  };
}

/* ----- المدخلات والمخرجات ----- */
let cxF = 'all', cxN = 10;
const custName = id => (A.custs.find(c => c.id === id) || {}).name || 'زبون';
function cashMoves() {
  const sh = x => S.shop === 'all' || x === S.shop, M = [];
  const byDay = {};
  A.orders.filter(o => o.status !== 'cancelled' && (o.pay_method === 'cash' || o.pay_method === 'card') && sh(o.shop_id) && inPer(o.created_at)).forEach(o => {
    const k = dayOf(o.created_at) + '|' + o.pay_method; byDay[k] = byDay[k] || { day: dayOf(o.created_at), m: o.pay_method, t: 0, n: 0 }; byDay[k].t += +o.total; byDay[k].n++;
  });
  Object.values(byDay).forEach(x => M.push({ day: x.day, dir: 'in', amount: r2(x.t), t: x.m === 'card' ? 'مبيعات فيزا' : 'مبيعات كاش', s: x.n + ' فاتورة', auto: true, ord: 0 }));
  A.ledger.filter(l => l.kind === 'payment' && sh(custShop(l.customer_id)) && inPer(l.created_at)).forEach(l => M.push({ day: dayOf(l.created_at), dir: 'in', amount: +l.amount, t: 'دفعة دين', s: custName(l.customer_id), auto: true, ord: 1 }));
  A.purch.filter(p => sh(p.shop_id) && inPer(p.created_at) && +p.paid).forEach(p => M.push({ day: dayOf(p.created_at), dir: 'out', amount: +p.paid, t: 'دفعة لمورد', s: p.supplier, auto: true, ord: 2 }));
  A.entries.filter(e => sh(e.shop_id) && inPer(e.day)).forEach(e => M.push({ day: e.day, dir: e.dir, amount: +e.amount, t: e.kind, s: [e.title, S.shop === 'all' ? shopName(e.shop_id) : ''].filter(Boolean).join(' · '), id: e.id, ord: 3 }));
  return M;
}
function pCash() {
  const c = calc(S.period, S.shop), all = cashMoves();
  const L = all.filter(m => cxF === 'all' || m.dir === cxF);
  const D = {}; L.forEach(m => { (D[m.day] = D[m.day] || []).push(m); });
  const days = Object.keys(D).sort().reverse(), shown = days.slice(0, cxN);
  const dl = k => { const d = new Date(k + 'T12:00:00'); return k === today() ? 'اليوم' : k === dstr(new Date(Date.now() - 864e5)) ? 'مبارح' : WDAYS[d.getDay()] + ' ' + k.slice(8) + '/' + k.slice(5, 7); };
  const tot = (arr, d) => r2(arr.filter(m => m.dir === d).reduce((s, m) => s + m.amount, 0));
  const row = m => `<${m.id ? `button type="button" data-ee="${esc(m.id)}"` : 'div'} class="cxr${m.auto ? ' auto' : ''}"><span class="cxk ${m.dir}" aria-hidden="true">${m.dir === 'in' ? '+' : '−'}</span><span class="cxt"><b>${esc(m.t)}</b>${m.s ? `<small>${esc(m.s)}</small>` : ''}</span><b class="cxa ${m.dir}">${m.dir === 'in' ? '+' : '−'} ${esc(money(m.amount))}</b></${m.id ? 'button' : 'div'}>`;
  $('#panel').innerHTML = periodChips() + `
    <div class="card cxsum">
      <div><span>دخل</span><b class="in">${esc(money(c.inn))}</b></div>
      <div><span>طلع</span><b class="out">${esc(money(c.out))}</b></div>
      <div><span>الفرق</span><b>${esc(money(c.inn - c.out))}</b></div>
    </div>
    <div class="cxbtns"><button class="btn cxin" data-nw="in">+ مدخل</button><button class="btn cxout" data-nw="out">− مخرج</button></div>
    <div class="stF fit cxf">${[['all', 'الكل'], ['in', 'الداخل'], ['out', 'الطالع']].map(([k, n]) => `<button type="button" data-cf="${k}" class="${cxF === k ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${shown.length ? shown.map(k => { const A2 = D[k].sort((x, y) => x.ord - y.ord), i = tot(A2, 'in'), o = tot(A2, 'out'); return `<section class="cxday"><header><b>${esc(dl(k))}</b><span>${i ? `<em class="in">+${esc(money(i))}</em>` : ''}${o ? `<em class="out">−${esc(money(o))}</em>` : ''}</span></header><div class="cxl">${A2.map(row).join('')}</div></section>`; }).join('')
      : `<div class="card empty">ما في حركات بهاي الفترة. سجّل أول مدخل أو مخرج من فوق.</div>`}
    ${days.length > cxN ? `<button class="btn ghost cxmore" id="cxMore">اعرض أيام أكتر</button>` : ''}
    <p class="muted cxnote">المبيعات ودفعات الديون ودفعات الموردين بتنسجل هون لحالها. الحركات اللي سجلتها بإيدك بتكبس عليها لتعدّلها أو تحذفها.</p>`;
  bindPeriod(() => { cxN = 10; pCash(); });
  $('#panel').onclick = e => {
    const nw = e.target.closest('[data-nw]'), f = e.target.closest('[data-cf]'), ee = e.target.closest('[data-ee]');
    if (nw) return entryForm(nw.dataset.nw);
    if (f) { cxF = f.dataset.cf; cxN = 10; return pCash(); }
    if (ee) return entryForm(null, A.entries.find(x => x.id === ee.dataset.ee));
    if (e.target.closest('#cxMore')) { cxN += 10; pCash(); }
  };
}
/* نموذج حركة: تختار البند بكبسة، تكتب المبلغ، وخلص */
function entryForm(dir, ed) {
  dir = ed ? ed.dir : dir;
  const kinds = dir === 'out' ? OUT_KINDS : IN_KINDS, k0 = ed ? ed.kind : kinds[0], isT = !ed || ed.day === today();
  open(`<h2>${ed ? 'عدّل الحركة' : dir === 'in' ? 'مدخل جديد' : 'مخرج جديد'}</h2>
    <form id="enf" style="display:grid;gap:12px">
      <div class="kchips" role="radiogroup" aria-label="البند">${kinds.concat(ed && !kinds.includes(ed.kind) ? [ed.kind] : []).map(k => `<button type="button" role="radio" aria-checked="${k === k0}" data-k="${esc(k)}" class="${k === k0 ? 'on' : ''}">${esc(k)}</button>`).join('')}</div>
      <label>المبلغ<input name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" required class="bigin" value="${ed ? esc(ed.amount) : ''}"></label>
      <label>تفاصيل (اختياري)<input name="title" placeholder="${dir === 'out' ? 'مثلًا: فاتورة كهرباء الشهر' : 'مثلًا: بيع كرتون فاضي'}" value="${ed ? esc(ed.title || '') : ''}"></label>
      ${S.shop === 'all' && !ed ? `<label>المحل<select name="shop_id">${S.shops.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>` : ''}
      <div id="enD">${isT ? `<button type="button" class="linkb" id="enDay">اليوم · غيّر التاريخ</button><input type="hidden" name="day" value="${today()}">` : `<label>التاريخ<input name="day" type="date" required value="${esc(ed.day)}"></label>`}</div>
      <p class="muted" id="enHint" style="margin:0;font-size:13px"></p>
      <div class="row"><button class="btn">${ed ? 'احفظ' : 'سجّل'}</button>${ed ? '<button type="button" class="btn ghost danger" id="enDel">احذف</button>' : ''}<button type="button" class="btn ghost" data-x>سكّر</button></div>
    </form>`);
  let kind = k0;
  const hint = () => { $('#enHint').textContent = OWNER.includes(kind) ? (dir === 'out' ? 'السحب بيطلع من الدرج، بس ما بينحسب مصروف على الربح.' : 'الإيداع بيدخل الدرج، بس ما بينحسب دخل على الربح.') : ''; };
  hint();
  $('#enf').onclick = e => {
    const b = e.target.closest('[data-k]');
    if (b) { kind = b.dataset.k; $$('#enf [data-k]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); hint(); $('#enf [name=amount]').focus(); }
    if (e.target.closest('#enDay')) { $('#enD').innerHTML = `<label>التاريخ<input name="day" type="date" required value="${today()}"></label>`; $('#enD input').focus(); }
  };
  if (!ed) setTimeout(() => { try { $('#enf [name=amount]').focus(); } catch (e) {} }, 60);
  $('#enf').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), bt = e.target.querySelector('.btn'); bt.disabled = true;
    const row = { dir, kind, title: (f.title || '').trim(), amount: r2(f.amount), day: f.day || today() };
    try {
      if (ed) await DB.put('entries', ed.id, row); else await DB.add('entries', { ...row, shop_id: f.shop_id || S.shop });
      close(); await loadData(); pCash(); toast(ed ? 'انحفظ التعديل ✓' : dir === 'in' ? 'انسجل المدخل ✓' : 'انسجل المخرج ✓');
    } catch (err) { bt.disabled = false; toast(err.message); }
  };
  if ($('#enDel')) $('#enDel').onclick = async () => { if (!await ask('تحذف هاي الحركة؟', 'احذف')) return; try { await DB.del('entries', ed.id); close(); await loadData(); pCash(); toast('انحذفت'); } catch (err) { toast(err.message); } };
}

/* ----- الديون ----- */
function pDebts() {
  const L = A.custs.filter(c => c.shop_id === S.shop).map(c => ({ ...c, b: balance(c.id) })).sort((a, b) => b.b - a.b);
  const tot = L.reduce((s, c) => s + Math.max(0, c.b), 0);
  $('#panel').innerHTML = `<div class="kpis" style="grid-template-columns:minmax(0,1fr)"><div class="card kpi big"><div class="l">مجموع الديون على زباين ${esc(shopName(S.shop))}</div><div class="v">${esc(money(tot))}</div></div></div>
    <form class="row" id="cf" style="margin-bottom:14px"><input name="name" required placeholder="اسم زبون جديد" style="flex:2;min-width:160px"><input name="phone" inputmode="tel" placeholder="جواله" style="flex:1;min-width:120px"><button class="btn">ضيف</button></form>
    <input id="cq" type="search" placeholder="دوّر على زبون" style="margin-bottom:10px"><div class="list" id="clist"></div>`;
  const draw = () => { const q = $('#cq').value.trim(); const R = L.filter(c => !q || hasQ(c.name, q) || (c.phone || '').includes(q)); $('#clist').innerHTML = R.length ? R.map(c => `<button class="it" style="grid-template-columns:minmax(0,1fr) auto;text-align:start;width:100%" data-cu="${esc(c.id)}"><div><div class="t">${esc(c.name)}</div><div class="s">${esc(c.phone || 'بدون رقم')}</div></div><b class="price" style="color:${c.b > 0 ? 'var(--bad)' : 'var(--ok)'}">${c.b > 0 ? 'عليه ' : c.b < 0 ? 'إله ' : ''}${esc(money(Math.abs(c.b)))}</b></button>`).join('') : '<div class="empty">ما في زباين</div>'; };
  draw(); $('#cq').oninput = draw;
  $('#cf').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await DB.add('customers', { shop_id: S.shop, name: f.name.trim(), phone: f.phone.trim() }); await loadData(); pDebts(); toast('انضاف الزبون'); };
  $('#clist').onclick = e => { const b = e.target.closest('[data-cu]'); if (b) custSheet(b.dataset.cu); };
}
/* ===== صفحة حساب زبون / دائن: صار عليه، دفع، الباقي، وجدول حركات بالرصيد ===== */
function accTable(rows, who) { // rows: {id, at, txt, debt, pay, del}
  const asc = rows.slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  let run = 0; asc.forEach(r => { run = r2(run + (r.debt || 0) - (r.pay || 0)); r.run = run; });
  const L = asc.reverse();
  if (!L.length) return '<p class="muted">ما في حركات لسا</p>';
  return `<div class="acct"><div class="ah"><span>البيان</span><span>دين</span><span>دفع</span><span>${who}</span></div>${L.map(r => `<div class="ar"><span><b>${esc(r.txt)}</b><small class="muted">${esc(fdate(r.at))}</small>${r.del ? `<button class="linkb sm" data-dl="${esc(r.del)}" title="احذف هاي الحركة">احذف</button>` : ''}</span><span class="n" style="color:var(--bad)">${r.debt ? esc(money(r.debt)) : ''}</span><span class="n" style="color:var(--ok)">${r.pay ? esc(money(r.pay)) : ''}</span><span class="n"><b>${esc(money(Math.abs(r.run)))}</b>${r.run < 0 ? '<small class="muted">زيادة</small>' : ''}</span></div>`).join('')}</div>`;
}
function acc3(debt, pay, rem, mine) {
  return `<div class="acc3"><div><small>${mine ? 'صار عليّ' : 'صار عليه'}</small><b style="color:var(--bad)">${esc(money(debt))}</b></div><div><small>${mine ? 'دفعتله' : 'دفع'}</small><b style="color:var(--ok)">${esc(money(pay))}</b></div>
    <div class="big"><small>${rem > 0 ? (mine ? 'الباقي عليّ' : 'الباقي عليه') : rem < 0 ? (mine ? 'إلي عنده (دفعت زيادة)' : 'إله عندك (دفع زيادة)') : 'الحساب'}</small><b>${rem ? esc(money(Math.abs(rem))) : 'خالص ✓'}</b></div></div>`;
}
function moveForm(kind, title, hint, onSave, back) {
  open(`<h2>${title}</h2><form id="af2" class="grid1"><label>المبلغ<input name="amount" type="number" inputmode="decimal" min="0.01" step="0.01" required autofocus></label><label>ملاحظة<input name="note" placeholder="اختياري: شو السبب"></label>${hint ? `<p class="muted" style="margin:0">${hint}</p>` : ''}
    <div class="row"><button class="btn ${kind === 'payment' ? 'okb' : ''}">${kind === 'payment' ? 'سجّل الدفعة' : 'سجّل الدين'}</button><button type="button" class="btn ghost" id="afBack">رجوع</button></div></form>`, true);
  $('#afBack').onclick = back;
  $('#af2').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), bt = e.target.querySelector('.btn'); bt.disabled = true; try { await onSave(r2(f.amount), f.note.trim()); } catch (err) { bt.disabled = false; toast(err.message); } };
}
function custSheet(id) {
  const c = A.custs.find(x => x.id === id); if (!c) return;
  const L = A.ledger.filter(l => l.customer_id === id);
  const debt = r2(L.filter(l => l.kind === 'debt').reduce((s, l) => s + +l.amount, 0)), pay = r2(L.filter(l => l.kind === 'payment').reduce((s, l) => s + +l.amount, 0)), rem = r2(debt - pay);
  const remind = `مرحبا ${c.name}، حابين نذكرك إنه الباقي عليك عندنا ${money(rem)}. يعطيك العافية`;
  const rows = L.map(l => ({ id: l.id, at: l.created_at, txt: (l.kind === 'debt' ? 'دين' : 'دفعة') + (l.note && !['دين', 'دفعة'].includes(l.note) ? ' · ' + l.note : ''), debt: l.kind === 'debt' ? +l.amount : 0, pay: l.kind === 'payment' ? +l.amount : 0, del: /^(فاتورة #|شيك)/.test(l.note || '') ? '' : l.id }));
  open(`<div class="accH"><div><h2 style="font-size:22px;margin:0">${esc(c.name)}</h2><p class="muted" style="margin:2px 0 0">${esc(c.phone || '')}</p></div><button class="btn ghost sm delb" id="cuDel">حذف الزبون</button></div>
    ${acc3(debt, pay, rem, false)}
    <div class="accb"><button class="btn" id="aDebt">دين جديد عليه</button><button class="btn okb" id="aPay">دفع</button></div>
    <button class="btn ghost" id="cuChq" style="width:100%;margin-bottom:8px">دفع بشيك</button>
    ${c.phone && rem > 0 ? `<a class="btn ghost" style="width:100%;margin-bottom:12px" target="_blank" rel="noopener" href="${esc(waLink(c.phone, remind))}">ذكّره بالباقي عالواتس</a>` : ''}
    ${L.length ? `<button class="btn ghost" id="cuImg" style="width:100%;margin-bottom:8px">كشف حساب كصورة (للواتس)</button>` : ''}
    <h3 style="font-size:16px;margin:10px 0 6px">الحركات</h3>${accTable(rows, 'ضل عليه')}`, true);
  if ($('#cuImg')) $('#cuImg').onclick = () => statementImage(c);
  const save = kind => async (amount, note) => { await DB.add('ledger', { customer_id: id, kind, amount, note: note || (kind === 'payment' ? 'دفعة' : 'دين') }); await loadData(); custSheet(id); if (S.tab === 'debts') pDebts(); toast(kind === 'payment' ? 'انسجلت الدفعة ✓' : 'انسجل الدين ✓'); };
  $('#aDebt').onclick = () => moveForm('debt', `دين جديد على ${esc(c.name)}`, `الباقي عليه هلق: ${esc(money(Math.max(0, rem)))}`, save('debt'), () => custSheet(id));
  $('#aPay').onclick = () => moveForm('payment', `${esc(c.name)} دفع`, rem > 0 ? `الباقي عليه: <b>${esc(money(rem))}</b>` : 'ما عليه إشي هلق. إذا بدك تسجّل دين عليه اكبس «رجوع» واختار «دين جديد».', save('payment'), () => custSheet(id));
  $('#cuChq').onclick = () => chequeForm({ dir: 'in', customer_id: id });
  $('#cuDel').onclick = async () => {
    const warn = rem > 0 ? `لسا عليه ${money(rem)}، وهاد الدين رح ينمسح معه.` : rem < 0 ? `إله عندك ${money(-rem)}.` : '';
    if (!await ask(`تحذف الزبون «${c.name}» وكل حركاته؟ ${warn} الفواتير القديمة بتضل بالمبيعات.`, 'احذف الزبون')) return;
    try { await DB.del('customers', id); await loadData(); close(); if (S.tab === 'debts') pDebts(); toast('انحذف الزبون ✓'); } catch (err) { toast(err.message); }
  };
  $('#mod').onclick = async e => { const b = e.target.closest('[data-dl]'); if (!b) return; const l = A.ledger.find(x => x.id === b.dataset.dl); if (!l || !await ask(`تحذف ${l.kind === 'debt' ? 'الدين' : 'الدفعة'} (${money(l.amount)})؟`, 'احذف')) return; await DB.del('ledger', l.id); await loadData(); custSheet(id); if (S.tab === 'debts') pDebts(); toast('انحذفت ✓'); };
}

/* ===================== الدائنين (اللي إلهم عندك) ===================== */
const credBal = c => r2(A.cledger.filter(l => l.creditor_id === c.id).reduce((s, l) => s + (l.kind === 'debt' ? +l.amount : -l.amount), 0) + (suppliers(c.shop_id)[c.name] || 0));
function credList(shop) {
  const real = A.creds.filter(c => c.shop_id === shop);
  const names = new Set(real.map(c => c.name));
  const virt = Object.keys(suppliers(shop)).filter(n => !names.has(n)).map(n => ({ id: 'sup:' + n, shop_id: shop, name: n, phone: '', note: 'مورد', virtual: true }));
  return [...real, ...virt].map(c => ({ ...c, b: credBal(c) }));
}
async function realCred(c) { // مورد من المشتريات: منعمله صفحة دائن أول ما نسجّل عليه إشي
  if (!c.virtual) return c;
  const r = await DB.add('creditors', { shop_id: c.shop_id, name: c.name, phone: '', note: 'مورد' }); await loadData(); return r;
}
function pCreds() {
  const L = credList(S.shop).sort((a, b) => b.b - a.b);
  const tot = L.reduce((s, c) => s + Math.max(0, c.b), 0);
  const chq = A.cheques.filter(q => q.shop_id === S.shop && q.dir === 'out' && q.status === 'pending').reduce((s, q) => s + +q.amount, 0);
  $('#panel').innerHTML = `<div class="kpis"><div class="card kpi big"><div class="l">مجموع الباقي عليك للتجار</div><div class="v">${esc(money(tot))}</div></div><div class="card kpi"><div class="l">شيكات طالعة لسا ما انصرفت</div><div class="v">${esc(money(chq))}</div></div></div>
    <form class="row" id="crf" style="margin-bottom:14px"><input name="name" required placeholder="اسم تاجر جديد (مورد، شركة، شخص)" style="flex:2;min-width:160px"><input name="phone" inputmode="tel" placeholder="جواله" style="flex:1;min-width:120px"><button class="btn">ضيف</button></form>
    <input id="crq" type="search" placeholder="دوّر على تاجر" style="margin-bottom:10px"><div class="list" id="crlist"></div>`;
  const draw = () => { const q = $('#crq').value.trim(); const R = L.filter(c => !q || hasQ(c.name, q) || (c.phone || '').includes(q));
    $('#crlist').innerHTML = R.length ? R.map(c => `<button class="it" style="grid-template-columns:minmax(0,1fr) auto;text-align:start;width:100%" data-cr="${esc(c.id)}"><div><div class="t">${esc(c.name)}</div><div class="s">${esc(c.phone || c.note || 'بدون رقم')}</div></div><b class="price" style="color:${c.b > 0 ? 'var(--bad)' : 'var(--ok)'}">${c.b > 0 ? 'باقي عليّ ' + esc(money(c.b)) : c.b < 0 ? 'إلي عنده ' + esc(money(-c.b)) : 'خالص ✓'}</b></button>`).join('') : '<div class="empty">ما في تجار لسا. ضيف أول واحد فوق.</div>'; };
  draw(); $('#crq').oninput = draw;
  $('#crf').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); await DB.add('creditors', { shop_id: S.shop, name: f.name.trim(), phone: f.phone.trim(), note: '' }); await loadData(); pCreds(); toast('انضاف التاجر'); };
  $('#crlist').onclick = e => { const b = e.target.closest('[data-cr]'); if (b) credSheet(b.dataset.cr); };
}
function credSheet(id) {
  let c = credList(S.shop).find(x => x.id === id); if (!c) return;
  const sup = A.purch.filter(p => p.shop_id === c.shop_id && p.supplier === c.name);
  const rows = [
    ...A.cledger.filter(l => l.creditor_id === c.id).map(l => ({ at: l.created_at, txt: (l.kind === 'debt' ? 'دين' : 'دفعت') + (l.note && !['دين', 'دفعة كاش'].includes(l.note) ? ' · ' + l.note : ''), debt: l.kind === 'debt' ? +l.amount : 0, pay: l.kind === 'payment' ? +l.amount : 0, del: /^شيك/.test(l.note || '') ? '' : l.id })),
    ...sup.filter(p => +p.total > 0 || +p.paid > 0).map(p => ({ at: p.created_at, txt: +p.total > 0 ? 'مشتريات · ' + p.items.map(i => i.name).slice(0, 3).join('، ') : 'دفعة (من المشتريات)', debt: +p.total || 0, pay: +p.paid || 0, del: '' }))
  ];
  const debt = r2(rows.reduce((s, r) => s + r.debt, 0)), pay = r2(rows.reduce((s, r) => s + r.pay, 0)), rem = r2(debt - pay);
  const chq = A.cheques.filter(q => q.creditor_id === c.id);
  open(`<div class="accH"><div><h2 style="font-size:22px;margin:0">${esc(c.name)}</h2><p class="muted" style="margin:2px 0 0">${esc(c.phone || '')}${c.note ? ' · ' + esc(c.note) : ''}</p></div>${c.virtual ? '' : '<button class="btn ghost sm delb" id="crDel">حذف التاجر</button>'}</div>
    ${acc3(debt, pay, rem, true)}
    <div class="accb"><button class="btn" id="aDebt">دين جديد عليّ</button><button class="btn okb" id="aPay">دفعتله</button></div>
    <button class="btn ghost" id="crChq" style="width:100%;margin-bottom:8px">دفعتله بشيك</button>
    ${chq.length ? `<h3 style="font-size:16px;margin:10px 0 4px">الشيكات</h3>${chq.map(q => chequeRow(q)).join('')}` : ''}
    <h3 style="font-size:16px;margin:12px 0 6px">الحركات</h3>${accTable(rows, 'ضل عليّ')}`, true);
  const save = kind => async (amount, note) => { c = await realCred(c); await DB.add('cred_ledger', { creditor_id: c.id, kind, amount, note: note || (kind === 'payment' ? 'دفعة كاش' : 'دين') }); await loadData(); credSheet(c.id); if (S.tab === 'creds') pCreds(); toast(kind === 'payment' ? 'انسجلت الدفعة ✓' : 'انسجل الدين ✓'); };
  $('#aDebt').onclick = () => moveForm('debt', `دين جديد عليّ لـ ${esc(c.name)}`, `الباقي عليّ هلق: ${esc(money(Math.max(0, rem)))}`, save('debt'), () => credSheet(c.id));
  $('#aPay').onclick = () => moveForm('payment', `دفعت لـ ${esc(c.name)}`, rem > 0 ? `الباقي عليّ: <b>${esc(money(rem))}</b>` : 'ما عليك إشي إله هلق.', save('payment'), () => credSheet(c.id));
  $('#crChq').onclick = async () => { c = await realCred(c); chequeForm({ dir: 'out', creditor_id: c.id }); };
  if ($('#crDel')) $('#crDel').onclick = async () => { if (!await ask('تحذف «' + c.name + '» وكل حركاته؟', 'احذف')) return; await DB.del('creditors', c.id); await loadData(); close(); pCreds(); toast('انحذف'); };
  $('#mod').onclick = async e => { const b = e.target.closest('[data-dl]'); if (!b) return; const l = A.cledger.find(x => x.id === b.dataset.dl); if (!l || !await ask(`تحذف ${l.kind === 'debt' ? 'الدين' : 'الدفعة'} (${money(l.amount)})؟`, 'احذف')) return; await DB.del('cred_ledger', l.id); await loadData(); credSheet(c.id); if (S.tab === 'creds') pCreds(); toast('انحذفت ✓'); };
  bindChequeRows($('#mod'), () => credSheet(c.id));
}

/* ===================== الشيكات (إلي وعليّ) ===================== */
let chqDir = 'in', chqSt = 'pending';
const CHQ_ST = { pending: ['بالانتظار', '#fff1cc', '#7a5200'], cleared: ['انصرف', '#d9f3e6', '#13623f'], bounced: ['رجع', '#fde2e1', '#9b1c1c'], cancelled: ['انلغى', '#eee', '#555'] };
const dueTxt = q => { const d = daysTo(q.due_date); return q.status !== 'pending' ? esc(q.due_date) : d < 0 ? `<b style="color:var(--bad)">متأخر ${-d} ${-d === 1 ? 'يوم' : 'أيام'}</b>` : d === 0 ? '<b style="color:#a66300">اليوم</b>' : d <= 7 ? `<b style="color:#a66300">بعد ${d} ${d === 1 ? 'يوم' : 'أيام'}</b>` : esc(q.due_date); };
const chqParty = q => q.customer_id ? ((A.custs.find(x => x.id === q.customer_id) || {}).name || q.party) : q.creditor_id ? ((A.creds.find(x => x.id === q.creditor_id) || {}).name || q.party) : q.party;
function chequeRow(q) {
  const [st, bg, fg] = CHQ_ST[q.status];
  return `<div class="it chq" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="t">${q.dir === 'in' ? 'من' : 'لـ'} ${esc(chqParty(q) || '—')} <span class="badge" style="background:${bg};color:${fg}">${st}</span></div>
    <div class="s">${q.number ? 'رقم ' + esc(q.number) + ' · ' : ''}${q.bank ? esc(q.bank) + ' · ' : ''}بيستحق ${dueTxt(q)}${q.note ? ' · ' + esc(q.note) : ''}</div>
    ${(q.images || []).some(Boolean) ? `<div class="row" style="gap:6px;margin-top:8px">${(q.images || []).map((u, i) => u ? `<img src="${esc(u)}" alt="${i ? 'ورا' : 'قدام'}" class="qth" data-img="${esc(u)}">` : '').join('')}</div>` : ''}
    ${q.status === 'pending' ? `<div class="row" style="gap:6px;margin-top:8px"><button class="btn sm" data-cq="${esc(q.id)}" data-a="cleared">✓ انصرف</button><button class="btn sm ghost" data-cq="${esc(q.id)}" data-a="bounced">رجع</button><button class="btn sm ghost" data-cq="${esc(q.id)}" data-a="cancelled">إلغاء</button></div>` : ''}</div>
    <b class="price" style="color:${q.dir === 'in' ? 'var(--ok)' : 'var(--bad)'}">${esc(money(q.amount))}</b></div>`;
}
function bindChequeRows(root, after) {
  root.addEventListener('click', async e => {
    const im = e.target.closest('[data-img]'); if (im) { open(`<h2>صورة الشيك</h2><img src="${esc(im.dataset.img)}" alt="" style="width:100%;border-radius:12px">`); return; }
    const b = e.target.closest('[data-cq]'); if (!b) return;
    const q = A.cheques.find(x => x.id === b.dataset.cq), a = b.dataset.a; if (!q || q.status !== 'pending') return;
    const who = chqParty(q) || 'الشخص';
    const msg = a === 'cleared' ? `الشيك ${q.number ? 'رقم ' + q.number + ' ' : ''}انصرف؟` : a === 'bounced' ? `الشيك رجع؟ المبلغ (${money(q.amount)}) رح يرجع على حساب ${who}.` : `تلغي الشيك؟ المبلغ رح يرجع على حساب ${who}.`;
    if (!await ask(msg, a === 'cleared' ? 'انصرف ✓' : a === 'bounced' ? 'رجع' : 'ألغيه')) return;
    try {
      await DB.put('cheques', q.id, { status: a });
      if (a !== 'cleared') { // المبلغ بيرجع على الحساب
        const note = 'شيك' + (q.number ? ' رقم ' + q.number : '') + (a === 'bounced' ? ' رجع' : ' انلغى');
        if (q.dir === 'in' && q.customer_id) await DB.add('ledger', { customer_id: q.customer_id, kind: 'debt', amount: +q.amount, note });
        if (q.dir === 'out' && q.creditor_id) await DB.add('cred_ledger', { creditor_id: q.creditor_id, kind: 'debt', amount: +q.amount, note });
      }
      await loadData(); toast(a === 'cleared' ? 'انصرف ✓' : a === 'bounced' ? 'انسجل إنه رجع' : 'انلغى'); after();
    } catch (err) { toast(err.message); }
  });
}
function chequeForm(pre = {}) {
  const dir = pre.dir || chqDir;
  const cus = A.custs.filter(c => c.shop_id === S.shop), crs = A.creds.filter(c => c.shop_id === S.shop);
  const in7 = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  open(`<h2>شيك جديد</h2><form id="qf" class="grid1">
    <div class="seg" id="qdir" style="grid-template-columns:1fr 1fr"><button type="button" data-d="in" class="${dir === 'in' ? 'on' : ''}">إلي (من زبون)</button><button type="button" data-d="out" class="${dir === 'out' ? 'on' : ''}">عليّ (لدائن)</button></div>
    <div class="qph"><b>صور الشيك</b><p class="muted" style="margin:2px 0 8px">صوّر الوجه الأمامي وبنقرأ منه الرقم والبنك والتاريخ والمبلغ لحالنا. تأكد منهم قبل ما تحفظ.</p>
      <div class="grid2"><label class="qshot" id="qsF"><input type="file" accept="image/*" capture="environment" id="qF" hidden><span>من قدام</span></label><label class="qshot" id="qsB"><input type="file" accept="image/*" capture="environment" id="qB" hidden><span>من ورا</span></label></div>
      <div class="muted" id="qOcr" style="margin-top:6px"></div></div>
    <label id="qwho"></label>
    <div class="grid2"><label>المبلغ<input name="amount" type="number" min="0.1" step="0.01" required></label><label>تاريخ الاستحقاق<input name="due_date" type="date" required value="${in7}"></label></div>
    <div class="grid2"><label>رقم الشيك<input name="number" inputmode="numeric" dir="ltr"></label><label>البنك<input name="bank" list="banks" placeholder="مثلًا: بنك فلسطين"><datalist id="banks">${['بنك فلسطين', 'البنك العربي', 'بنك القدس', 'البنك الإسلامي الفلسطيني', 'البنك الإسلامي العربي', 'بنك الاستثمار الفلسطيني', 'البنك الوطني', 'بنك الأردن', 'بنك القاهرة عمان', 'بنك الصفا'].map(b => `<option value="${b}">`).join('')}</datalist></label></div>
    <label>ملاحظة<input name="note" placeholder="اختياري"></label>
    <p class="muted" id="qhint" style="margin:0"></p>
    <div class="row"><button class="btn">احفظ الشيك</button><button type="button" class="btn ghost" data-x>إلغاء</button></div></form>`, true);
  let d = dir; const shots = { F: null, B: null };
  const shot = k => e => {
    const f = e.target.files && e.target.files[0]; if (!f) return; shots[k] = f;
    const box = $('#qs' + k); box.style.backgroundImage = `url(${URL.createObjectURL(f)})`; box.classList.add('has');
    if (k !== 'F') return;
    const fill = (n, v) => { const i = $('#qf [name=' + n + ']'); if (i && v && !i.value.trim()) { i.value = v; i.classList.add('ocr'); i.dispatchEvent(new Event('change')); return true; } return false; };
    readCheque(f, shots.B, m => { $('#qOcr').textContent = m; }).then(r => {
      $('#qf [name=due_date]').value === in7 && r.due_date && ($('#qf [name=due_date]').value = '');
      const got = [fill('number', r.number) && 'الرقم', fill('bank', r.bank) && 'البنك', fill('due_date', r.due_date) && 'التاريخ', fill('amount', r.amount) && 'المبلغ'].filter(Boolean);
      const who = d === 'in' ? r.drawer : r.payee, sel = $('#qf [name=who]');
      if (who && sel && !sel.value) { const hit = nameMatch(who, d === 'in' ? cus : crs); if (hit) { sel.value = hit.id; sel.dispatchEvent(new Event('change')); got.push('الاسم (' + hit.name + ')'); } else if (fill('party', who)) got.push('الاسم'); }
      if (r.extra) fill('note', r.extra);
      if (!$('#qf [name=due_date]').value) { $('#qf [name=due_date]').value = in7; $('#qf [name=due_date]').dispatchEvent(new Event('change')); }
      $('#qOcr').innerHTML = got.length ? `${r.ai ? '' : ''}قرأنا: <b>${got.join('، ')}</b> — تأكد منهم (معلّمين بالأصفر)` : 'ما قدرنا نقرأ الشيك منيح. عبّي المعلومات بإيدك، والصورة بتنحفظ مع الشيك.';
    }).catch(() => { $('#qOcr').textContent = 'ما قدرنا نقرأ الشيك هلق (بدّه نت). عبّي المعلومات بإيدك، والصورة بتنحفظ مع الشيك.'; });
  };
  $('#qF').onchange = shot('F'); $('#qB').onchange = shot('B');
  const who = () => {
    const L = d === 'in' ? cus : crs, sel = d === 'in' ? pre.customer_id : pre.creditor_id;
    $('#qwho').innerHTML = `${d === 'in' ? 'من مين (الزبون)' : 'لمين (الدائن)'}<select name="who"><option value="">— شخص مش بالقائمة —</option>${L.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><input name="party" placeholder="اكتب الاسم" style="margin-top:6px">`;
    const sync = () => { const has = !!$('#qf [name=who]').value; $('#qf [name=party]').style.display = has ? 'none' : ''; $('#qf [name=party]').required = !has; $('#qhint').textContent = has ? (d === 'in' ? 'المبلغ بينزل من دين الزبون. إذا الشيك رجع بيرجع عليه لحاله.' : 'المبلغ بينزل من اللي إله عندك. إذا الشيك رجع بيرجع عليك لحاله.') : ''; };
    $('#qf [name=who]').onchange = sync; sync();
  };
  who();
  datePick($('#qf [name=due_date]'));
  $('#qdir').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; d = b.dataset.d; $$('#qdir button').forEach(x => x.classList.toggle('on', x === b)); pre = {}; who(); };
  $('#qf').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), bt = e.target.querySelector('.btn'); bt.disabled = true;
    const id = f.who || null, L = d === 'in' ? cus : crs, nm = id ? (L.find(x => x.id === id) || {}).name : f.party.trim();
    const row = { shop_id: S.shop, dir: d, customer_id: d === 'in' ? id : null, creditor_id: d === 'out' ? id : null, party: nm || '', amount: r2(f.amount), number: f.number.trim(), bank: f.bank.trim(), due_date: f.due_date, status: 'pending', note: f.note.trim() };
    try {
      if (shots.F || shots.B) { $('#qOcr').textContent = 'عم نرفع الصور…'; row.images = [shots.F ? await DB.upload(shots.F) : '', shots.B ? await DB.upload(shots.B) : '']; }
      await DB.add('cheques', row);
      const note = 'شيك' + (row.number ? ' رقم ' + row.number : '') + (row.bank ? ' · ' + row.bank : '') + ' · بيستحق ' + row.due_date;
      if (row.customer_id) await DB.add('ledger', { customer_id: row.customer_id, kind: 'payment', amount: row.amount, note });
      if (row.creditor_id) await DB.add('cred_ledger', { creditor_id: row.creditor_id, kind: 'payment', amount: row.amount, note });
      await loadData(); close(); toast('انحفظ الشيك ✓'); chqDir = d; if (S.tab === 'checks') pCheques(); else if (S.tab === 'creds') pCreds(); else if (S.tab === 'debts') pDebts();
    } catch (err) { bt.disabled = false; toast(err.message); }
  };
}
function pCheques() {
  const all = A.cheques.filter(q => q.shop_id === S.shop);
  const pin = all.filter(q => q.dir === 'in' && q.status === 'pending'), pout = all.filter(q => q.dir === 'out' && q.status === 'pending');
  const soon = all.filter(q => q.status === 'pending' && daysTo(q.due_date) <= 7);
  const L = all.filter(q => q.dir === chqDir && (chqSt === 'all' || q.status === chqSt)).sort((a, b) => chqSt === 'pending' ? a.due_date.localeCompare(b.due_date) : b.due_date.localeCompare(a.due_date));
  $('#panel').innerHTML = `<div class="kpis">
      <div class="card kpi"><div class="l">شيكات إلك (لسا ما انصرفت)</div><div class="v" style="color:var(--ok)">${esc(money(pin.reduce((s, q) => s + +q.amount, 0)))}</div><div class="s">${pin.length} شيك</div></div>
      <div class="card kpi"><div class="l">شيكات عليك (لسا ما انصرفت)</div><div class="v" style="color:var(--bad)">${esc(money(pout.reduce((s, q) => s + +q.amount, 0)))}</div><div class="s">${pout.length} شيك</div></div>
      <div class="card kpi big"><div class="l">بتستحق خلال أسبوع</div><div class="v">${soon.length}</div><div class="s">${esc(money(soon.filter(q => q.dir === 'in').reduce((s, q) => s + +q.amount, 0)))} إلك · ${esc(money(soon.filter(q => q.dir === 'out').reduce((s, q) => s + +q.amount, 0)))} عليك</div></div></div>
    <div class="stbar"><div class="stact"><button class="btn" id="qNew">+ شيك جديد</button></div>
      <div class="stF" id="qD" style="grid-template-columns:1fr 1fr"><button class="${chqDir === 'in' ? 'on' : ''}" data-d="in">إلي <b>${pin.length}</b></button><button class="${chqDir === 'out' ? 'on' : ''}" data-d="out">عليّ <b>${pout.length}</b></button></div>
      <div class="stF" id="qS" style="grid-template-columns:repeat(4,1fr)">${[['pending', 'بالانتظار'], ['cleared', 'انصرف'], ['bounced', 'رجع'], ['all', 'الكل']].map(([k, n]) => `<button class="${chqSt === k ? 'on' : ''}" data-s="${k}">${n}</button>`).join('')}</div></div>
    <div class="list" id="qL">${L.length ? L.map(chequeRow).join('') : `<div class="empty">ما في شيكات ${chqDir === 'in' ? 'إلك' : 'عليك'} هون.</div>`}</div>`;
  $('#qNew').onclick = () => chequeForm({ dir: chqDir });
  $('#qD').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { chqDir = b.dataset.d; pCheques(); } };
  $('#qS').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { chqSt = b.dataset.s; pCheques(); } };
  bindChequeRows($('#qL'), pCheques);
}
/* ===== اختيار تاريخ سهل: أزرار سريعة + دولاب (يوم/شهر/سنة) + كتابة باليد ===== */
const MON_AR = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const dNice = s => { if (!s) return 'اختار التاريخ'; const [y, m, d] = s.split('-').map(Number); return `${d} ${MON_AR[m - 1]} ${y}`; };
const dAdd = (days, months = 0) => { const t = new Date(); t.setMonth(t.getMonth() + months); t.setDate(t.getDate() + days); return dstr(t); };
function parseHandDate(v) {
  const t = String(v || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
  let m = t.match(/^(\d{1,2})\D+(\d{1,2})\D+(\d{2,4})$/), y, mo, d;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; } else if ((m = t.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})$/))) { y = +m[1]; mo = +m[2]; d = +m[3]; } else if ((m = t.match(/^(\d{2})(\d{2})(\d{4}|\d{2})$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; } else return '';
  if (y < 100) y += 2000;
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(y, mo, 0).getDate() || y < 2000 || y > 2100) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
/* بيحوّل <input type="date"> لزر حلو بيفتح الاختيار */
function datePick(inp) {
  inp.type = 'hidden';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'dpBtn';
  inp.after(btn);
  const show = () => { btn.innerHTML = `<b>${esc(dNice(inp.value))}</b>${inp.value ? `<small>${dueWords(inp.value)}</small>` : ''}`; btn.classList.toggle('ocr', inp.classList.contains('ocr')); };
  inp.addEventListener('change', show); show();
  btn.onclick = () => dateSheet(inp.value || today(), v => { inp.value = v; inp.classList.remove('ocr'); show(); });
}
const dueWords = s => { const d = daysTo(s); return d === 0 ? 'اليوم' : d === 1 ? 'بكرة' : d === -1 ? 'مبارح' : d > 0 ? `بعد ${d} ${d <= 10 ? 'أيام' : 'يوم'}` : `من ${-d} ${-d <= 10 ? 'أيام' : 'يوم'}`; };
function dateSheet(val, onPick) {
  let [y, m, d] = val.split('-').map(Number);
  const Y0 = new Date().getFullYear() - 1, YS = Array.from({ length: 8 }, (_, i) => Y0 + i);
  const sh = document.createElement('div'); sh.className = 'dpOv';
  sh.innerHTML = `<div class="dpBox" role="dialog" aria-label="اختار التاريخ"><div class="dpTop"><b id="dpNow"></b><button type="button" class="btn ghost sm" data-dx>إلغاء</button></div>
    <div class="dpQuick">${[['اليوم', 0, 0], ['بكرة', 1, 0], ['بعد أسبوع', 7, 0], ['بعد أسبوعين', 14, 0], ['بعد شهر', 0, 1], ['بعد شهرين', 0, 2]].map(([n, a, b]) => `<button type="button" data-q="${dAdd(a, b)}">${n}</button>`).join('')}</div>
    <div class="dpWheels"><div class="dpCol" id="dpD"></div><div class="dpCol" id="dpM"></div><div class="dpCol" id="dpY"></div><div class="dpBand"></div></div>
    <div class="dpHand"><input id="dpIn" inputmode="numeric" dir="ltr" placeholder="أو اكتبه: 25/1/2027" autocomplete="off"></div>
    <button type="button" class="btn" id="dpOk" style="width:100%;min-height:52px;font-size:17px">تم</button></div>`;
  document.body.appendChild(sh);
  const H = 44, cols = { D: $('#dpD'), M: $('#dpM'), Y: $('#dpY') };
  const fill = () => {
    const dim = new Date(y, m, 0).getDate(); if (d > dim) d = dim;
    cols.D.innerHTML = Array.from({ length: dim }, (_, i) => `<div class="dpIt" data-v="${i + 1}">${i + 1}</div>`).join('');
    cols.M.innerHTML = MON_AR.map((n, i) => `<div class="dpIt" data-v="${i + 1}">${n}</div>`).join('');
    cols.Y.innerHTML = YS.map(v => `<div class="dpIt" data-v="${v}">${v}</div>`).join('');
  };
  const cur = () => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const label = () => { $('#dpNow').textContent = dNice(cur()) + ' · ' + dueWords(cur()); sh.querySelectorAll('.dpIt').forEach(e => e.classList.remove('on')); [['D', d], ['M', m], ['Y', y]].forEach(([k, v]) => { const e = cols[k].querySelector(`[data-v="${v}"]`); if (e) e.classList.add('on'); }); };
  const place = (smooth) => { [['D', d - 1], ['M', m - 1], ['Y', YS.indexOf(y)]].forEach(([k, i]) => cols[k].scrollTo({ top: Math.max(0, i) * H, behavior: smooth ? 'smooth' : 'auto' })); label(); };
  let lock = false;
  const onScroll = k => { let t; return () => { if (lock) return; clearTimeout(t); t = setTimeout(() => {
    const i = Math.round(cols[k].scrollTop / H), it = cols[k].children[Math.min(cols[k].children.length - 1, Math.max(0, i))]; if (!it) return;
    const v = +it.dataset.v; if (k === 'D') d = v; if (k === 'M') m = v; if (k === 'Y') y = v;
    if (k !== 'D') { const dim = new Date(y, m, 0).getDate(); if (cols.D.children.length !== dim) { lock = true; fill(); place(false); setTimeout(() => { lock = false; }, 60); } }
    label(); $('#dpIn').value = ''; }, 90); }; };
  Object.keys(cols).forEach(k => { cols[k].addEventListener('scroll', onScroll(k)); cols[k].addEventListener('click', e => { const it = e.target.closest('.dpIt'); if (it) cols[k].scrollTo({ top: [...cols[k].children].indexOf(it) * H, behavior: 'smooth' }); }); });
  const setV = v => { [y, m, d] = v.split('-').map(Number); if (!YS.includes(y)) { YS.push(y); YS.sort(); } lock = true; fill(); place(true); setTimeout(() => { lock = false; }, 400); };
  fill(); requestAnimationFrame(() => place(false));
  sh.querySelector('.dpQuick').onclick = e => { const b = e.target.closest('[data-q]'); if (b) { setV(b.dataset.q); $('#dpIn').value = ''; } };
  $('#dpIn').oninput = () => { const v = parseHandDate($('#dpIn').value); $('#dpIn').classList.toggle('bad', !!$('#dpIn').value && !v); if (v) setV(v); };
  const end = () => sh.remove();
  sh.onclick = e => { if (e.target === sh || e.target.closest('[data-dx]')) end(); };
  $('#dpOk').onclick = () => { const hv = $('#dpIn').value.trim(); if (hv && !parseHandDate(hv)) return toast('التاريخ اللي كتبته مش صحيح: اكتبه زي 25/1/2027'); onPick(cur()); end(); };
}

/* ===== قراءة الشيك من الصورة (Tesseract، ببلاش وعلى الجهاز نفسه) ===== */
let ocrP = null;
const ocrLib = () => ocrP || (ocrP = (async () => {
  if (!window.Tesseract) await loadJs('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
  return window.Tesseract.createWorker(['ara', 'eng'], 1);
})().catch(e => { ocrP = null; throw e; }));
const CHQ_BANKS = [[/الإسلامي\s*الفلسطيني|palestine\s*islamic|islamic\s*bank\s*of\s*palest/i, 'البنك الإسلامي الفلسطيني'], [/الإسلامي\s*العربي|arab\s*islamic/i, 'البنك الإسلامي العربي'], [/الاستثمار|investment/i, 'بنك الاستثمار الفلسطيني'], [/القاهرة|cairo/i, 'بنك القاهرة عمان'], [/الأردن|الاردن|bank\s*of\s*jordan/i, 'بنك الأردن'], [/القدس|quds/i, 'بنك القدس'], [/الوطني|national\s*bank|\bTNB\b/i, 'البنك الوطني'], [/الصفا|safa/i, 'بنك الصفا'], [/بنك\s*فلسطين|bank\s*of\s*palestine/i, 'بنك فلسطين'], [/العربي|arab\s*bank/i, 'البنك العربي']];
function parseCheque(raw) {
  const t = String(raw || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const r = {};
  for (const [re, n] of CHQ_BANKS) if (re.test(t)) { r.bank = n; break; }
  let m = t.match(/\b(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(20\d{2})\b/) , y, mo, d;
  if (m) { d = +m[1]; mo = +m[2]; y = +m[3]; } else if ((m = t.match(/\b(20\d{2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\b/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  if (y && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) r.due_date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const num = s => +String(s).replace(/,/g, '');
  const N = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)'; // نفس السطر بس
  m = t.match(new RegExp('#[ \\t]*' + N + '[ \\t]*#')) || t.match(new RegExp(N + '[ \\t]*(?:NIS|ILS|₪|شيكل|شيقل)', 'i')) || t.match(new RegExp('(?:NIS|ILS|₪)[ \\t]*' + N, 'i')) || t.match(/\b(\d{1,3}(?:,\d{3})*\.\d{2})\b/);
  if (m && num(m[1]) > 0) r.amount = num(m[1]);
  const lines = t.split('\n').map(x => x.trim()).filter(Boolean);
  for (const ln of lines.slice(-3).reverse()) { const g = (ln.match(/\d{6,10}/g) || []).filter(x => !(r.due_date && r.due_date.replace(/-/g, '').includes(x))); if (g.length) { r.number = g.sort((a, b) => (a.startsWith('0') ? 0 : 1) - (b.startsWith('0') ? 0 : 1) || a.length - b.length)[0]; break; } }
  return r;
}
const smallPic = (file, max = 1600) => new Promise((ok, no) => { const im = new Image(), u = URL.createObjectURL(file); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.85)); }; im.onerror = no; im.src = u; });
const BANK_AR = s => { if (!s) return ''; for (const [re, n] of CHQ_BANKS) if (re.test(s)) return n; return s; };
/* أول إشي الذكاء الاصطناعي (بيقرأ خط الإيد)، وإذا مش متاح القارئ العادي (المطبوع بس) */
async function readCheque(front, back, onMsg) {
  if (DB.LIVE && DB.readChequeAI) {
    try {
      onMsg('عم نقرأ الشيك بالذكاء الاصطناعي…');
      const a = await DB.readChequeAI(await smallPic(front), back ? await smallPic(back) : null) || {};
      const amt = +String(a.amount == null ? '' : a.amount).replace(/[^\d.]/g, '');
      const dd = a.due_date && /^\d{4}-\d{2}-\d{2}$/.test(a.due_date) ? a.due_date : (parseHandDate(a.due_date || '') || '');
      return { ai: true, number: String(a.number || '').replace(/\D/g, ''), bank: BANK_AR(a.bank), amount: amt > 0 ? amt : '', due_date: dd, drawer: a.drawer || '', payee: a.payee || '', extra: [a.branch && 'فرع ' + a.branch, a.account && 'حساب ' + a.account, a.currency && a.currency !== 'ILS' && 'العملة: ' + a.currency, a.notes].filter(Boolean).join(' · ') };
    } catch (e) { if (!/no_key/.test(e.message)) console.warn('AI cheque', e.message); }
  }
  onMsg('عم نقرأ الشيك… (أول مرة بتاخد شوي)');
  const w = await ocrLib();
  const { data } = await w.recognize(front);
  return parseCheque(data.text);
}
const nameMatch = (name, L) => { const n = String(name || '').replace(/\s+/g, ' ').trim(); if (n.length < 2) return null; return L.find(x => x.name.trim() === n) || L.find(x => n.includes(x.name.trim()) || x.name.trim().includes(n)) || null; };

/* ----- المشتريات ----- */
function pPurch() {
  const sup = suppliers(S.shop);
  const prods = S.prods.filter(p => p.shop_id === S.shop);
  const opts = prods.map(p => `<option value="${esc(p.id)}" data-c="${esc(p.cost)}">${esc(p.name)}</option>`).join('');
  const row = () => `<div class="prow" style="display:grid;grid-template-columns:minmax(0,1fr) 80px 96px;gap:8px;margin-bottom:8px"><select name="pid">${opts}</select><input name="qty" type="number" min="0" step="0.1" placeholder="الكمية" aria-label="الكمية"><input name="cost" type="number" min="0" step="0.01" placeholder="سعر الحبة" aria-label="سعر التكلفة"><div class="pu" style="grid-column:1/-1"></div></div>`;
  const list = A.purch.filter(p => p.shop_id === S.shop);
  $('#panel').innerHTML = `<div class="cols" style="align-items:start">
    <form class="card" id="pf" style="display:grid;gap:10px"><h2>بضاعة وصلت</h2>
      <label>المورد<input name="supplier" list="sups" required placeholder="اسم المورد أو الشركة"></label><datalist id="sups">${Object.keys(sup).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div class="row muted" style="font-size:13px;gap:0"><span style="flex:1">الصنف</span><span style="width:88px">الكمية</span><span style="width:96px">سعر الحبة عليك</span></div>
      <div id="prows">${row()}</div><button type="button" class="btn ghost sm" id="addPR">+ صنف ثاني</button>
      <div class="sum t"><span>مجموع الفاتورة</span><span class="price" id="ptot"></span></div>
      <label>دفعت هلأ<input name="paid" type="number" min="0" step="0.01" value="0"></label>
      <button class="btn">احفظ، والكميات بتنضاف للمخزون</button></form>
    <div class="card"><h2>حسابات الموردين</h2>${Object.keys(sup).length ? Object.entries(sup).map(([n, v]) => `<div class="sum" style="padding:8px 0;border-bottom:1px solid var(--line);align-items:center"><span>${esc(n)}</span><span class="row" style="gap:8px"><b class="price" style="color:${v > 0 ? 'var(--bad)' : 'inherit'}">${v > 0 ? 'إله ' + esc(money(v)) : 'خالص'}</b>${v > 0 ? `<button class="btn ghost sm" data-pay="${esc(n)}">دفعة</button>` : ''}</span></div>`).join('') : '<p class="muted">ما في موردين لسا</p>'}</div></div>
    <h2 style="font-size:18px;margin:22px 0 10px">آخر المشتريات</h2>
    <div class="list">${list.length ? list.map(p => `<div class="it" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="t">${esc(p.supplier)} · ${esc(fdate(p.created_at))}</div><div class="s">${p.items.length ? p.items.map(i => esc(i.name) + ' × ' + esc(qtyTxt(S.prods.find(x => x.id === i.product_id) || { unit: '' }, i.qty)).trim()).join('، ') : 'دفعة للمورد'}</div></div><div style="text-align:left"><b class="price">${esc(money(p.total))}</b><div class="s muted">دفعت ${esc(money(p.paid))}</div></div></div>`).join('') : '<div class="empty">ما في مشتريات</div>'}</div>`;
  const recalc = () => { const t = $$('.prow').reduce((s, r) => s + (+r.querySelector('[name=qty]').value || 0) * (+r.querySelector('[name=cost]').value || 0), 0); $('#ptot').textContent = money(t); };
  // صنف إله كروز/كرتونة: بتختار إذا الكمية بالكروز أو بالباكيت، والسعر بيتغيّر معها
  const fillCost = r => {
    const o = r.querySelector('[name=pid]').selectedOptions[0], pr = o && S.prods.find(x => x.id === o.value), k = pkOf(pr), m = +(r.dataset.m || 1);
    if (!k) { r.dataset.m = 1; r.querySelector('.pu').innerHTML = ''; } else if (!r.querySelector('.pu [data-m]')) r.querySelector('.pu').innerHTML = `<div class="seg sm" style="margin-top:2px"><button type="button" data-m="1" class="on">بالـ${esc(pr.unit || 'حبة')}</button><button type="button" data-m="${k.n}">بالـ${esc(k.u)} (${k.n} ${esc(pr.unit || '')})</button></div>`;
    r.querySelector('[name=cost]').value = o ? Math.round(+o.dataset.c * (k ? +(r.dataset.m || 1) : 1) * 100) / 100 : '';
    r.querySelector('[name=cost]').placeholder = k && +(r.dataset.m || 1) > 1 ? 'سعر الـ' + k.u : 'سعر الحبة';
  };
  $$('.prow').forEach(fillCost); recalc();
  $('#addPR').onclick = () => { $('#prows').insertAdjacentHTML('beforeend', row()); fillCost($$('.prow').at(-1)); };
  $('#pf').oninput = recalc;
  $('#pf').onchange = e => { if (e.target.name === 'pid') { const r = e.target.closest('.prow'); r.dataset.m = 1; r.querySelector('.pu').innerHTML = ''; fillCost(r); recalc(); } };
  $('#prows').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; const r = b.closest('.prow'); r.dataset.m = b.dataset.m; r.querySelectorAll('.pu [data-m]').forEach(x => x.classList.toggle('on', x === b)); fillCost(r); recalc(); };
  $('#pf').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    const items = $$('.prow').map(r => { const m = +(r.dataset.m || 1); return { product_id: r.querySelector('[name=pid]').value, qty: Math.round((+r.querySelector('[name=qty]').value || 0) * m * 1000) / 1000, cost: Math.round((+r.querySelector('[name=cost]').value || 0) / m * 10000) / 10000 }; }).filter(i => i.qty > 0);
    if (!items.length) return toast('اكتب كمية لصنف واحد على الأقل');
    try { await DB.purchase({ shop_id: S.shop, supplier: f.supplier, items, paid: +f.paid || 0 }); await refresh(); await loadData(); pPurch(); toast('انحفظت الفاتورة وزاد المخزون'); } catch (err) { toast(err.message); }
  };
  $('#panel').onclick = e => {
    const b = e.target.closest('[data-pay]'); if (!b) return; const n = b.dataset.pay;
    open(`<h2 style="font-size:20px;margin-bottom:12px">دفعة لـ ${esc(n)}</h2><form id="spf" style="display:grid;gap:10px"><label>المبلغ<input name="paid" type="number" min="0.1" step="0.01" required value="${esc(sup[n])}"></label><button class="btn">سجّل الدفعة</button></form>`);
    $('#spf').onsubmit = async ev => { ev.preventDefault(); try { await DB.purchase({ shop_id: S.shop, supplier: n, items: [], paid: +new FormData(ev.target).get('paid') }); close(); await loadData(); pPurch(); toast('انسجلت الدفعة'); } catch (err) { toast(err.message); } };
  };
}


/* ----- المخزون: قديش ضايل بضاعة ----- */
let stockF = 'all', stockQ = '', stCat = null; // stCat: المجموعة اللي فايت عليها (null = كل المجموعات)
function pStock() {
  const cn = id => (S.cats.find(c => c.id === id) || {}).name || 'بدون تصنيف';
  const all = S.prods.filter(p => inShop(p.shop_id) && p.active);
  const state = p => p.stock <= 0 ? 'out' : p.stock <= 5 ? 'low' : 'ok';
  const cnt = { all: all.length, low: all.filter(p => state(p) === 'low').length, out: all.filter(p => state(p) === 'out').length };
  const costV = all.reduce((s, p) => s + Math.max(0, p.stock) * (+p.cost || 0), 0);
  const sellV = all.reduce((s, p) => s + Math.max(0, p.stock) * (+p.price || 0), 0);
  $('#panel').innerHTML = `
    <div class="kpis">
      <div class="card kpi"><div class="l">عدد الأصناف</div><div class="v">${cnt.all}</div></div>
      <div class="card kpi"><div class="l">قيمة البضاعة (عليك)</div><div class="v">${esc(money(costV))}</div></div>
      <div class="card kpi"><div class="l">قيمتها لما تنباع</div><div class="v">${esc(money(sellV))}</div></div>
      <div class="card kpi big"><div class="l">الربح المتوقع منها</div><div class="v">${esc(money(sellV - costV))}</div></div>
    </div>
    <div class="stbar">
      <div class="stact">
        <button class="btn" id="stAdd">+ صنف جديد</button>
        <button class="btn ghost" id="stScan">امسح باركود</button>
        <button class="btn ghost" id="stSend">ابعتها عالواتس</button>
        <button class="btn ghost" id="stOrder">طلبية للمورد</button>
      </div>
      <div class="stfind">
        <input id="stQ" type="search" placeholder="دوّر على صنف بالاسم أو الباركود" value="${esc(stockQ)}">
        <div class="stF" id="stF">
          <button class="${stockF === 'all' ? 'on' : ''}" data-sf="all">الكل <b>${cnt.all}</b></button>
          <button class="${stockF === 'low' ? 'on' : ''}" data-sf="low">قرّب يخلص <b>${cnt.low}</b></button>
          <button class="${stockF === 'out' ? 'on' : ''}" data-sf="out">خلص <b>${cnt.out}</b></button>
        </div>
      </div>
    </div>
    <div class="stl" id="stT"></div>`;
  const draw = () => {
    const q = stockQ.trim();
    const L = all.filter(p => (stockF === 'all' || state(p) === stockF) && (!q || hasQ(pText(p), q))).sort((x, y) => x.stock - y.stock);
    const stName = { out: 'خلص', low: 'قرّب يخلص', ok: 'متوفر' };
    const rowOf = (p, catName) => { const st = state(p), sub = [catName, pExtra(p)].filter(Boolean).join(' · '); return `<div class="sti s-${st}">
        <img class="sti-i" src="${esc(img(p))}" alt="" loading="lazy" data-ed="${esc(p.id)}">
        <div class="sti-m" data-ed="${esc(p.id)}" title="اضغط لتعديل الصنف"><b>${esc(p.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
        <div class="sti-q"><b>${esc(qtyTxt(p, p.stock))}</b>${pkOf(p) && p.stock >= pkOf(p).n ? `<small>(${fq(p.stock)} ${esc(p.unit || '')})</small>` : ''}${(() => { const dl = daysLeft(p); return dl !== null && dl <= 7 && st !== 'out' ? `<span class="soon">بيخلص ${dayWord(dl)}</span>` : `<span>${stName[st]}</span>`; })()}</div>
        <div class="sti-v"><small>قيمته عليك</small>${esc(money(Math.max(0, p.stock) * (+p.cost || 0)))}</div>
        <div class="sti-a"><button class="btn ghost sm sti-in" data-in="${esc(p.id)}">+ وصل</button><button class="btn ghost sm" data-fix="${esc(p.id)}">عدّل</button></div>
      </div>`; };
    const groups = catGroups(all), byName = byNameAr;
    const empty = msg => `<div class="card empty">${msg}</div>`;
    if (!all.length) { $('#stT').innerHTML = empty(`ما في أصناف لسا.<br><button class="btn" id="stNew" style="margin-top:10px">+ ضيف أول صنف</button>`); }
    else if (q || stockF !== 'all') { // بحث أو «قرّب يخلص/خلص»: كل النتايج مع اسم مجموعتها
      $('#stT').innerHTML = L.length ? `<div class="stl-list">${L.slice().sort(byName).map(p => rowOf(p, cn(p.category_id))).join('')}</div>` : empty(q ? 'ما في صنف بهاد الاسم' : stockF === 'low' ? 'ما في أصناف قرّبت تخلص ✓' : 'ما في أصناف خلصت ✓');
    } else if (stCat === null || !groups.some(g => g.id === stCat)) { stCat = null; // كل المجموعات
      $('#stT').innerHTML = catTiles(groups);
    } else { // جوّا مجموعة
      const g = groups.find(x => x.id === stCat);
      $('#stT').innerHTML = catHead(g) + `${g.L.length ? `<div class="stl-list">${g.L.slice().sort(byName).map(p => rowOf(p)).join('')}</div>` : empty(`ما في أصناف بهاي المجموعة لسا.<br><button class="btn" id="stNew" style="margin-top:10px">+ ضيف صنف هون</button>`)}`;
    }
    if ($('#stNew')) $('#stNew').onclick = stockNewProd;
    if ($('#stScan')) $('#stScan').onclick = () => camScan(onScan);
  };
  draw();
  $('#stF').onclick = e => { const b = e.target.closest('[data-sf]'); if (b) { stockF = b.dataset.sf; pStock(); } };
  $('#stQ').oninput = e => { stockQ = e.target.value; draw(); };
  $('#stT').onclick = e => {
    const bh = e.target.closest('[data-cat]'); if (bh) { stCat = bh.dataset.cat; draw(); window.scrollTo({ top: $('#stT').offsetTop - 90 }); return; }
    if (e.target.closest('[data-back]')) { stCat = null; draw(); return; }
    const be = e.target.closest('[data-ed]'); if (be) { const p = S.prods.find(x => x.id === be.dataset.ed); if (p) { if (S.shop === 'all') S.shop = p.shop_id; productForm(p); } return; }
    const bi = e.target.closest('[data-in]'), bf = e.target.closest('[data-fix]');
    if (bi) stockMove(bi.dataset.in, 'add'); else if (bf) stockMove(bf.dataset.fix, 'set');
  };
  $('#stAdd').onclick = stockNewProd;
  $('#stOrder').onclick = orderForm;
  $('#stSend').onclick = () => {
    if (!S.set.whatsapp) return toast('حط رقم الواتساب بالإعدادات');
    const L = all.slice().sort((x, y) => x.stock - y.stock);
    const t = `المخزون - ${S.shop === 'all' ? 'المحلين' : shopName(S.shop)}\n\n` + L.map(p => `${state(p) === 'ok' ? '•' : ''} ${p.name}: ${qtyTxt(p, p.stock)}`).join('\n') + `\n\nقيمة البضاعة: ${money(costV)}`;
    const a2 = document.createElement('a'); a2.href = waLink(S.set.whatsapp, t); a2.target = '_blank'; a2.rel = 'noopener'; document.body.appendChild(a2); a2.click(); a2.remove();
  };
}

/* صنف جديد من قسم البضاعة: إذا المحلين مختارين بنسأل لأي محل */
function stockNewProd() {
  if (S.shop !== 'all') return productForm(null, stCat);
  open(`<h2 style="font-size:20px;margin:6px 0 14px">الصنف الجديد لأي محل؟</h2><div style="display:grid;gap:10px">${S.shops.map(s => `<button class="btn" data-ns="${esc(s.id)}" style="min-height:56px;font-size:18px">${esc(s.name)}</button>`).join('')}</div>`);
  $('#mod').onclick = e => { const b = e.target.closest('[data-ns]'); if (!b) return; S.shop = b.dataset.ns; try { localStorage.setItem('shop_sel', S.shop); } catch (x) {} close(); render().then(() => productForm()); };
}

/* ===== مسدس الباركود =====
   المسدس بيشتغل زي الكيبورد: بيكتب أرقام الباركود بسرعة كبيرة وبعدين Enter.
   إذا في خانة مفتوحة بيكتب فيها عادي. إذا ما في، النظام بيلقط الكود لحاله. */
let scanBuf = '', scanT = 0;
document.addEventListener('keydown', e => {
  const el = document.activeElement;
  if (el && el.name === 'barcode' && e.key === 'Enter') { e.preventDefault(); toast('انقرا الباركود ✓'); return; } // ما يحفظ الفورم قبل ما تكمّل
  if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
  if ($('#ov') && !$('#ov').classList.contains('hide')) return;
  const now = Date.now();
  if (e.key === 'Enter') { const c = scanBuf; scanBuf = ''; if (c.length >= 4 && now - scanT < 150) { e.preventDefault(); onScan(c); } return; }
  if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
  if (now - scanT > 100) scanBuf = '';
  scanBuf += e.key; scanT = now;
}, true);
document.addEventListener('click', e => { const b = e.target.closest('.alerts [data-gt]'); if (b) go(b.dataset.gt); });
function onScan(code) {
  if (!$('#panel') || !S.prods) return;
  const p = S.prods.find(x => sameBc(x.barcode, code) && (S.shop === 'all' || x.shop_id === S.shop));
  if (S.tab === 'sales' && $('#bc')) {
    if (p) { $('#bc').value = code; $('#bc').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
    else newFromScan(code);
    return;
  }
  if (p) scanCard(p); else newFromScan(code);
}
function scanCard(p) {
  open(`<div style="display:flex;gap:12px;align-items:center;margin-top:6px"><img src="${esc(img(p))}" alt="" style="width:76px;height:76px;border-radius:14px;object-fit:cover;background:var(--soft);flex:none"><div><h2 style="font-size:20px;margin:0 0 4px">${esc(p.name)}</h2><div class="muted">سعر البيع <b>${esc(money(p.price))}</b> · عندك <b>${esc(fq(p.stock))} ${esc(p.unit || '')}</b></div></div></div>
    <div class="grid2" style="margin-top:16px"><button class="btn" id="scSell" style="min-height:52px">بيع</button><button class="btn ghost" id="scIn" style="min-height:52px">+ وصل</button><button class="btn ghost" id="scFix">عدّل العدد</button><button class="btn ghost" id="scEd">تعديل الصنف</button></div>`);
  $('#scSell').onclick = () => { close(); S.salesMode = 'pos'; if (S.shop === 'all') S.shop = p.shop_id; go('sales'); setTimeout(() => { if ($('#bc')) { $('#bc').value = p.barcode; $('#bc').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } }, 80); };
  $('#scIn').onclick = () => { close(); stockMove(p.id, 'add'); };
  $('#scFix').onclick = () => { close(); stockMove(p.id, 'set'); };
  $('#scEd').onclick = () => { close(); if (S.shop === 'all') S.shop = p.shop_id; productForm(p); };
}
async function newFromScan(code) {
  if (!await ask(`الباركود ${code} مش مسجّل على ولا صنف. بدك تضيف صنف جديد فيه؟`, 'ضيف صنف')) return;
  if (S.shop === 'all' && S.shops[0]) S.shop = S.shops[0].id;
  const cats = S.cats.filter(c => c.shop_id === S.shop);
  productForm({ name: '', price: '', cost: '', stock: 0, unit: 'حبة', barcode: code, expiry: '', category_id: cats[0] ? cats[0].id : null, images: [], active: true });
}

/* ===== تنبيهات الصفحة الرئيسية ===== */
function alertsBar() {
  const prods = S.prods.filter(p => inShop(p.shop_id) && p.active !== false);
  const out = prods.filter(p => +p.stock <= 0).length, low = prods.filter(p => +p.stock > 0 && +p.stock <= 5).length;
  const exp = prods.filter(p => p.expiry && +p.stock > 0 && daysTo(p.expiry) <= 30), expired = exp.filter(p => daysTo(p.expiry) < 0).length;
  const month = 30 * 864e5;
  const old = A.custs.filter(c => inShop(c.shop_id) && balance(c.id) > 0 && !A.ledger.some(l => l.customer_id === c.id && Date.now() - new Date(l.created_at) < month));
  const it = [];
  if (out) it.push(['bad', '', `${out} صنف خلص`, 'stock']);
  if (low) it.push(['warn', '', `${low} صنف قرّب يخلص`, 'stock']);
  if (expired) it.push(['bad', '', `${expired} صنف انتهى تاريخه`, 'products']);
  if (exp.length - expired) it.push(['warn', '', `${exp.length - expired} صنف بينتهي خلال شهر`, 'products']);
  if (old.length) it.push(['warn', '', `${old.length} زبون عليه دين من أكتر من شهر`, 'debts']);
  const qs = A.cheques.filter(q => inShop(q.shop_id) && q.status === 'pending' && daysTo(q.due_date) <= 3);
  const qLate = qs.filter(q => daysTo(q.due_date) < 0).length;
  if (qLate) it.push(['bad', '', `${qLate} شيك تاريخه فات ولسا ما انصرف`, 'checks']);
  if (qs.length - qLate) it.push(['warn', '', `${qs.length - qLate} شيك بيستحق خلال ٣ أيام`, 'checks']);
  if (!it.length) return `<div class="alerts"><span class="al ok">كل إشي تمام: ما في تنبيهات</span></div>`;
  return `<div class="alerts">${it.map(([t, i, x, g]) => `<button class="al ${t}" data-gt="${g}">${i} ${esc(x)}</button>`).join('')}</div>`;
}

/* ===== تنزيل Excel ===== */
async function xlsxLib() {
  if (window.XLSX) return window.XLSX;
  // من نفس الموقع أول (محفوظة على الجهاز وبتشتغل بدون نت)، وإذا مش موجودة من jsdelivr
  for (const src of ['xlsx.full.min.js', 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js']) { try { await loadJs(src); if (window.XLSX) break; } catch (e) {} }
  if (!window.XLSX) throw new Error('ما قدرت أحمّل أداة الإكسل، تأكد من النت');
  return window.XLSX;
}
async function saveXlsx(file, sheets) {
  if (window.SunmiPOS && typeof window.SunmiPOS.saveFile !== 'function') { toast('التنزيل من جهاز الكاشير مش متاح، افتح بيّاع من الكمبيوتر أو الجوال'); return; }
  try {
    const X = await xlsxLib(); const wb = X.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
    for (const [name, rows] of sheets) {
      const ws = X.utils.json_to_sheet(rows.length ? rows : [{ '': 'ما في بيانات' }]);
      const keys = Object.keys(rows[0] || { '': '' });
      ws['!cols'] = keys.map(k => ({ wch: Math.min(40, Math.max(10, k.length + 2, ...rows.slice(0, 200).map(r => String(r[k] ?? '').length + 2))) }));
      X.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    }
    X.writeFile(wb, file); toast('نزل الملف ✓');
  } catch (e) { toast(e.message); }
}

/* ----- التقارير ----- */
let repSort = 'profit';
function pReports() {
  const sales = A.orders.filter(o => o.status !== 'cancelled' && inShop(o.shop_id) && inPer(o.created_at));
  const P = {};
  sales.forEach(o => o.items.forEach(i => { const k = i.product_id || i.name; const r = P[k] = P[k] || { name: i.name, unit: i.unit || '', qty: 0, rev: 0, cost: 0 }; r.qty += +i.qty; r.rev += i.qty * i.price; r.cost += i.qty * (+i.cost || 0); }));
  const rows = Object.values(P).map(r => ({ ...r, profit: r.rev - r.cost, margin: r.rev ? (r.rev - r.cost) / r.rev * 100 : 0 })).sort((a, b) => b[repSort] - a[repSort]);
  const tot = rows.reduce((s, r) => s + r.rev, 0), totP = rows.reduce((s, r) => s + r.profit, 0);
  const n = new Date(), m0 = new Date(n.getFullYear(), n.getMonth(), 1), m1 = new Date(n.getFullYear(), n.getMonth() - 1, 1);
  const st = (from, to) => { const L = A.orders.filter(o => o.status !== 'cancelled' && inShop(o.shop_id) && new Date(o.created_at) >= from && new Date(o.created_at) < to); const t = L.reduce((s, o) => s + +o.total, 0); const c = L.reduce((s, o) => s + o.items.reduce((a, i) => a + (+i.cost || 0) * i.qty, 0), 0); return { t, p: t - c, n: L.length, avg: L.length ? t / L.length : 0 }; };
  const cur = st(m0, new Date(n.getFullYear(), n.getMonth() + 1, 1));
  const prev = st(m1, new Date(n.getFullYear(), n.getMonth() - 1, Math.min(n.getDate(), new Date(n.getFullYear(), n.getMonth(), 0).getDate()) + 1));
  const chg = (a, b) => { if (!b) return a ? '<b class="chUp">جديد</b>' : '<b class="muted">—</b>'; const p = Math.round((a - b) / b * 100); return `<b class="${p >= 0 ? 'chUp' : 'chDown'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}%</b>`; };
  const pm = { cash: 0, card: 0, debt: 0 }; sales.forEach(o => { pm[o.pay_method] = (pm[o.pay_method] || 0) + +o.total; });
  const H = Array(24).fill(0); sales.forEach(o => { H[new Date(o.created_at).getHours()] += +o.total; });
  const hs = H.map((v, h) => ({ h, v })).filter(x => x.h >= 7 || x.v), mx = Math.max(1, ...hs.map(x => x.v));
  const best = H.indexOf(Math.max(...H));
  $('#panel').innerHTML = periodChips() + `
    <div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">هالشهر مقارنة بنفس الأيام من الشهر الماضي</h2></div>
      <div class="kpis" style="margin-top:12px">
        <div class="card kpi"><div class="l">المبيعات</div><div class="v">${esc(money(cur.t))}</div><div class="s">${chg(cur.t, prev.t)} · كان ${esc(money(prev.t))}</div></div>
        <div class="card kpi"><div class="l">الربح</div><div class="v" style="color:var(--ok)">${esc(money(cur.p))}</div><div class="s">${chg(cur.p, prev.p)} · كان ${esc(money(prev.p))}</div></div>
        <div class="card kpi"><div class="l">عدد الفواتير</div><div class="v">${cur.n}</div><div class="s">${chg(cur.n, prev.n)} · كان ${prev.n}</div></div>
        <div class="card kpi"><div class="l">معدل الفاتورة</div><div class="v">${esc(money(cur.avg))}</div><div class="s">${chg(cur.avg, prev.avg)}</div></div>
      </div></div>
    <div class="cols" style="align-items:start;margin-bottom:12px">
      <div class="card"><h2>طرق الدفع</h2>
        ${[['cash', 'كاش'], ['card', 'فيزا'], ['debt', 'دين']].map(([k, l]) => `<div class="sum"><span>${l}</span><b class="price">${esc(money(pm[k] || 0))}</b></div><div class="bar"><i style="width:${tot ? (pm[k] || 0) / tot * 100 : 0}%"></i></div>`).join('')}</div>
      <div class="card"><h2>أكتر ساعات بتبيع فيها</h2>${sales.length ? `<p class="muted" style="margin:0 0 8px">أقوى ساعة: <b>${best}:00 – ${best + 1}:00</b></p>` : ''}
        <div class="chart" style="height:120px">${hs.map(x => `<div title="${x.h}:00"><i style="height:${x.v / mx * 100}%"></i></div>`).join('')}</div>
        <div class="xl">${hs.map((x, i) => `<span>${i % 3 ? '' : x.h}</span>`).join('')}</div></div>
    </div>
    <div class="card"><div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px"><h2 style="margin:0">مبيعات وربح كل صنف</h2>
      <div class="row" style="gap:8px"><div class="seg" id="rsort" style="grid-template-columns:repeat(3,auto);display:grid;min-width:0"><button data-rs="profit" class="${repSort === 'profit' ? 'on' : ''}">الأربح</button><button data-rs="rev" class="${repSort === 'rev' ? 'on' : ''}">الأكتر مبيعًا</button><button data-rs="qty" class="${repSort === 'qty' ? 'on' : ''}">الكمية</button></div><button class="btn ghost sm" id="rx">Excel</button></div></div>
      ${rows.length ? `<div class="scroll"><table class="t"><thead><tr><th>#</th><th>الصنف</th><th class="n">الكمية</th><th class="n">المبيعات</th><th class="n">الربح</th><th class="n">نسبة الربح</th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr><td class="muted">${i + 1}</td><td><b>${esc(r.name)}</b></td><td class="n">${esc(fq(r.qty))} ${esc(r.unit)}</td><td class="n">${esc(money(r.rev))}</td><td class="n" style="color:${r.profit >= 0 ? 'var(--ok)' : 'var(--bad)'}"><b>${esc(money(r.profit))}</b></td><td class="n">${Math.round(r.margin)}%</td></tr>`).join('')}
        <tr style="border-top:2px solid var(--line)"><td></td><td><b>المجموع</b></td><td></td><td class="n"><b>${esc(money(tot))}</b></td><td class="n" style="color:var(--ok)"><b>${esc(money(totP))}</b></td><td class="n">${tot ? Math.round(totP / tot * 100) : 0}%</td></tr>
      </tbody></table></div>` : '<p class="muted">ما في مبيعات بهاي الفترة.</p>'}</div>`;
  bindPeriod(pReports);
  $('#rsort').onclick = e => { const b = e.target.closest('[data-rs]'); if (b) { repSort = b.dataset.rs; pReports(); } };
  $('#rx').onclick = () => saveXlsx(`تقرير-الأصناف-${today()}.xlsx`, [['الأصناف', rows.map((r, i) => ({ '#': i + 1, 'الصنف': r.name, 'الكمية': r2(r.qty), 'الوحدة': r.unit, 'المبيعات': r2(r.rev), 'التكلفة': r2(r.cost), 'الربح': r2(r.profit), 'نسبة الربح %': Math.round(r.margin) }))]]);
}

/* ===== نسخة احتياطية كاملة ===== */
function backupCard() {
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginBottom = '14px';
  box.innerHTML = `<h2>نسخة احتياطية</h2><div class="row" style="justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><p class="muted" style="margin:0;flex:1;min-width:200px">ملف Excel فيه كل إشي: الأصناف، الفواتير، الديون، الشيكات والمشتريات. احتفظ فيه عندك.</p><button class="btn ghost" type="button" id="bkUp">نزّل النسخة</button></div>`;
  $('#panel').appendChild(box);
  box.querySelector('#bkUp').onclick = async () => { try { await loadAllTime(); } catch (e) {} backupNow(); };
}
function backupNow() {
  const cn = id => (S.cats.find(c => c.id === id) || {}).name || '';
  const mName = { cash: 'كاش', card: 'فيزا', debt: 'دين' };
  const custN = id => (A.custs.find(c => c.id === id) || {}).name || '';
  saveXlsx(`بيّاع-نسخة-احتياطية-${today()}.xlsx`, [
    ['الأصناف', S.prods.map(p => ({ 'الصنف': p.name, 'التصنيف': cn(p.category_id), 'الوحدة': p.unit, 'سعر الشرا': +p.cost || 0, 'سعر البيع': +p.price || 0, 'الكمية': +p.stock || 0, 'الباركود': p.barcode || '', 'تاريخ الانتهاء': p.expiry || '' }))],
    ['الفواتير', A.orders.map(o => ({ 'رقم': o.number, 'التاريخ': fdate(o.created_at), 'الدفع': mName[o.pay_method] || o.pay_method, 'الزبون': o.customer_name || '', 'المجموع': +o.total, 'الخصم': +o.discount || 0, 'الحالة': o.status === 'cancelled' ? 'ملغية' : 'تمت' }))],
    ['تفاصيل المبيعات', A.orders.filter(o => o.status !== 'cancelled').flatMap(o => o.items.map(i => ({ 'فاتورة': o.number, 'التاريخ': fdate(o.created_at), 'الصنف': i.name, 'الكمية': +i.qty, 'سعر البيع': +i.price, 'سعر الشرا': +i.cost || 0, 'الربح': r2(i.qty * (i.price - (+i.cost || 0))) })))],
    ['الزباين والديون', A.custs.map(c => ({ 'الزبون': c.name, 'التلفون': c.phone || '', 'الدين الحالي': balance(c.id) }))],
    ['حركة الديون', A.ledger.map(l => ({ 'الزبون': custN(l.customer_id), 'النوع': l.kind === 'debt' ? 'دين' : 'دفعة', 'المبلغ': +l.amount, 'ملاحظة': l.note || '', 'التاريخ': fdate(l.created_at) }))],
    ['المدخلات والمخرجات', A.entries.map(e => ({ 'اليوم': e.day, 'النوع': e.dir === 'in' ? 'مدخل' : 'مخرج', 'البند': e.kind, 'تفاصيل': e.title || '', 'المبلغ': +e.amount }))],
    ['ديون التجار', A.creds.map(c => ({ 'التاجر': c.name, 'التلفون': c.phone || '', 'الباقي عليّ': credBal(c) }))],
    ['الشيكات', A.cheques.map(q => ({ 'النوع': q.dir === 'in' ? 'إلي' : 'عليّ', 'من مين / لمين': q.party || '', 'المبلغ': +q.amount, 'البنك': q.bank || '', 'رقم الشيك': q.number || '', 'تاريخ الاستحقاق': q.due_date || '', 'الحالة': ({ pending: 'بالانتظار', cleared: 'انصرف', bounced: 'رجع', cancelled: 'ملغي' })[q.status] || q.status, 'ملاحظة': q.note || '' }))],
    ['المشتريات', A.purch.map(p => ({ 'التاريخ': fdate(p.created_at), 'المورد': p.supplier, 'المجموع': +p.total, 'المدفوع': +p.paid, 'الباقي': r2(p.total - p.paid), 'ملاحظة': p.note || '' }))]
  ]);
}

/* ===== التحديثات =====
   كل ما نرفع نسخة جديدة: منرفع رقم APP_VER هون ومنضيف ملاحظاتها بأول version.json.
   التطبيق بيشيّك على version.json لما يفتح، وكل ربع ساعة، ولما يرجع للشاشة.
   التحديث بس بيجيب ملفات التطبيق الجديدة — البيانات (السيرفر وذاكرة الجهاز) ما بتنلمس. */
const APP_VER = '2.9.0';
const APP_LABEL = '1.8'; // الرقم اللي بيشوفه المشترك (APP_VER داخلي للمقارنة بس)
const vLabel = info => (info && (info.label || info.version)) || '';
const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; } return 0; };
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
let VERINFO = null, updTimer = null;
async function fetchVer() {
  try { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; const j = await r.json(); return j && j.version ? j : null; } catch (e) { return null; }
}
const notesSince = (info, from, to) => (info.log || []).filter(l => verCmp(l.v, from) > 0 && verCmp(l.v, to) <= 0);
const notesHtml = L => L.map(l => `<div class="vlog">${l.label ? `<b>نسخة <bdi dir="ltr">${esc(l.label)}</bdi></b> ` : ''}<small class="muted">${esc(l.date || '')}</small><ul>${(l.notes || []).map(n => `<li>${esc(n)}</li>`).join('')}</ul></div>`).join('');
async function applyUpdate() {
  if (S.ticket && S.ticket.length && !(await ask('في فاتورة مفتوحة لسا ما خلصت. إذا حدّثت هلق بتنمسح الفاتورة المفتوحة بس (المبيعات المحفوظة ما بتنلمس). بدك تكمّل؟', 'حدّث'))) return;
  const info = VERINFO || await fetchVer() || { version: '', log: [] };
  const notes = notesSince(info, APP_VER, info.version).flatMap(l => l.notes || []);
  // المدة حسب التفاصيل: نص دقيقة لكل ميزة، أقل إشي دقيقة وأكتر إشي دقيقتين
  const DUR = Math.min(120, Math.max(60, notes.length * 30)) * 1000;
  const steps = [[0, 'بجهّز التحديث…'], [8, 'بحمّل النسخة الجديدة من بيّاع…'], [22, 'بتأكد إن بياناتك محفوظة (الأصناف، المبيعات، الديون)…'], [35, null], [92, 'بلمسات أخيرة…']];
  const b = document.getElementById('updBar'); if (b) b.remove();
  const ov = document.createElement('div'); ov.id = 'updOv';
  ov.innerHTML = `<div class="uo-box"><div class="uo-logo">${logoImg('lmark')}</div><h2>بيّاع عم يتحدّث${info.version ? ' لنسخة <bdi dir="ltr">' + esc(vLabel(info)) + '</bdi>' : ''}</h2>
    <div class="uo-pct"><b id="uoP">0</b>٪</div><div class="uo-bar"><i id="uoB"></i></div><div class="uo-st" id="uoS">بجهّز التحديث…</div>
    ${notes.length ? `<div class="uo-list"><b>الجديد:</b>${notes.map((n, i) => `<div class="uo-it" data-i="${i}"><span class="uo-ck">○</span><span>${esc(n)}</span></div>`).join('')}</div>` : ''}</div>`;
  document.body.appendChild(ov);
  // الشغل الحقيقي بيصير بالأول، والعداد بيكمّل بهدوء
  const work = (async () => {
    try { if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } } catch (e) {}
    try { await Promise.all(['./', 'index.html', 'app.js', 'i18n.js', 'data.js', 'config.js', 'sw.js', 'version.json'].map(u => fetch(u, { cache: 'reload' }).catch(() => {}))); } catch (e) {}
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (e) {}
  })();
  const t0 = Date.now();
  await new Promise(done => {
    const tick = () => {
      const p = Math.min(100, Math.floor((Date.now() - t0) / DUR * 100));
      $('#uoP').textContent = p; $('#uoB').style.width = p + '%';
      let st = steps.filter(s => p >= s[0]).pop()[1];
      if (st === null) { // تركيب الميزات وحدة وحدة
        const k = notes.length ? Math.min(notes.length - 1, Math.floor((p - 35) / (57 / notes.length))) : -1;
        st = k >= 0 ? 'بركّب: ' + notes[k] : 'بحدّث الشاشات…';
        document.querySelectorAll('.uo-it').forEach(el => { const i = +el.dataset.i; el.classList.toggle('done', i < k); el.classList.toggle('now', i === k); el.querySelector('.uo-ck').textContent = i < k ? '✓' : i === k ? '' : '○'; });
      } else if (p >= 92) document.querySelectorAll('.uo-it').forEach(el => { el.classList.add('done'); el.classList.remove('now'); el.querySelector('.uo-ck').textContent = '✓'; });
      $('#uoS').textContent = p >= 100 ? 'خلص التحديث' : st;
      if (p >= 100) return done();
      setTimeout(tick, 200);
    };
    tick();
  });
  await work;
  setTimeout(() => location.reload(), 900);
}
function updBar(info) {
  let b = document.getElementById('updBar');
  const L = notesSince(info, APP_VER, info.version);
  if (!b) { b = document.createElement('div'); b.id = 'updBar'; document.body.appendChild(b); }
  b.innerHTML = `<div class="ub-in"><div class="ub-t"><b>في تحديث جديد لبيّاع (${esc(vLabel(info))})</b><small>بياناتك كلها محفوظة وما رح يضيع إشي</small></div><button class="btn ghost sm" id="ubMore">شو الجديد؟</button><button class="btn sm" id="ubGo">تحديث الآن</button><button class="ub-x" id="ubX" aria-label="بعدين">×</button></div>`;
  $('#ubGo').onclick = applyUpdate;
  $('#ubX').onclick = () => b.remove();
  $('#ubMore').onclick = () => { open(`<h2>شو الجديد بنسخة ${esc(vLabel(info))}</h2>${notesHtml(L) || '<p class="muted">تحسينات عامة</p>'}<p class="muted">التحديث بس بيغيّر شكل وميزات التطبيق. الأصناف والمبيعات والديون والحسابات كلها بتضل زي ما هي.</p><div class="row"><button class="btn" id="ubGo2">تحديث الآن</button><button class="btn ghost" data-x>بعدين</button></div>`); $('#ubGo2').onclick = () => { close(); applyUpdate(); }; };
}
async function checkUpdate(manual) {
  const info = await fetchVer(); if (!info) { if (manual) toast('ما قدرنا نشيّك هلق، جرّب كمان شوي'); return; }
  VERINFO = info;
  if (verCmp(info.version, APP_VER) > 0) {
    updBar(info);
    if (!PUSH_ON && lsGet('bayya3_upd_notified') !== info.version) {
      const L = notesSince(info, APP_VER, info.version), first = (L[0] && L[0].notes) || [];
      if (await notify(`بيّاع: في تحديث جديد (${vLabel(info)})`, (first.slice(0, 3).map(n => '• ' + n).join('\n') || 'تحسينات جديدة') + '\nافتح بيّاع واكبس «تحديث الآن» — بياناتك محفوظة', 'update')) lsSet('bayya3_upd_notified', info.version);
    }
    if (manual) toast('في تحديث جديد ✓');
    return;
  }
  // إحنا على آخر نسخة: إذا لسا متحدّث، منوريه شو اللي تغيّر مرة وحدة
  const seen = lsGet('bayya3_seen_ver');
  if (!seen) { lsSet('bayya3_seen_ver', APP_VER); }
  else if (verCmp(APP_VER, seen) > 0) {
    lsSet('bayya3_seen_ver', APP_VER);
    const L = notesSince(info, seen, APP_VER);
    if (L.length) open(`<h2>تحدّث بيّاع لنسخة ${esc(APP_LABEL)}</h2><p class="muted">بياناتك كلها زي ما هي. هاد اللي انضاف:</p>${notesHtml(L)}<div class="row"><button class="btn" data-x>تمام</button></div>`);
  }
  if (manual) toast('عندك آخر نسخة ✓');
}
function cacheTools() {
  try { if (!window.caches || !navigator.onLine) return; caches.open('bayya3-shell').then(c => c.match('xlsx.full.min.js').then(hit => hit || c.add('xlsx.full.min.js'))).catch(() => {}); } catch (e) {}
}
function startUpdateChecks() {
  if (updTimer) return;
  setTimeout(cacheTools, 8000);
  if (!('BarcodeDetector' in window)) setTimeout(() => zxingLib().catch(() => {}), 4000); // قارئ الباركود جاهز قبل أول مسح
  setTimeout(() => checkUpdate(false), 2500);
  updTimer = setInterval(() => checkUpdate(false), 15 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(false); });
}
function aboutCard() {
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginTop = '14px';
  box.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="margin:0">الإصدار <bdi dir="ltr">${esc(APP_LABEL)}</bdi></h2><a class="btn" href="${supWa('مرحبا، عندي سؤال عن بيّاع')}" target="_blank" rel="noopener" style="text-decoration:none">تواصل معنا</a></div>`;
  $('#panel').appendChild(box);
}

/* ===== إشعارات الجوال ===== */
const canNotify = () => 'Notification' in window && !window.SunmiPOS;
function alertsList() {
  const prods = S.prods.filter(p => inShop(p.shop_id) && p.active !== false);
  const out = prods.filter(p => +p.stock <= 0), low = prods.filter(p => +p.stock > 0 && +p.stock <= 5);
  const exp = prods.filter(p => p.expiry && +p.stock > 0 && daysTo(p.expiry) <= 30);
  const L = [];
  if (out.length) L.push(`⛔ خلص: ${out.slice(0, 3).map(p => p.name).join('، ')}${out.length > 3 ? ' و' + (out.length - 3) + ' غيرهم' : ''}`);
  if (low.length) L.push(`⚠️ قرّب يخلص: ${low.slice(0, 3).map(p => p.name + ' (' + fq(p.stock) + ')').join('، ')}${low.length > 3 ? ' و' + (low.length - 3) + ' غيرهم' : ''}`);
  if (exp.length) L.push(`📅 ${exp.length} صنف تاريخه قرّب ينتهي`);
  return L;
}
const NOFF_K = 'bayya3_notify_off';
const notifOff = () => { try { return localStorage.getItem(NOFF_K) === '1'; } catch (e) { return false; } };
async function setNotifOff(off) {
  try { if (off) localStorage.setItem(NOFF_K, '1'); else localStorage.removeItem(NOFF_K); } catch (e) {}
  if (off) {
    if (appNotify()) { try { window.SunmiPOS.setDevice(''); } catch (e) {} }
    try { const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration(); const sub = reg && reg.pushManager && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) {}
    PUSH_ON = false;
  } else { appRegister(); if (canPush() && Notification.permission === 'granted') { try { await pushSubscribe(); } catch (e) {} } }
}
async function notify(title, body, tag) {
  if (notifOff()) return false;
  if (!canNotify() || Notification.permission !== 'granted') return false;
  const opt = { body, tag: tag || 'bayya3', icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar', renotify: true };
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) { await reg.showNotification(title, opt); return true; } } catch (e) {}
  try { new Notification(title, opt); return true; } catch (e) { return false; }
}
async function dailyAlertNotify() {
  if (!canNotify() || Notification.permission !== 'granted' || PUSH_ON) return;
  const k = 'bayya3_notified', d = today(); let last = null; try { last = localStorage.getItem(k); } catch (e) {}
  if (last === d) return;
  const L = alertsList(); if (!L.length) return;
  if (await notify('بيّاع · تنبيهات اليوم', L.join('\n'), 'daily')) { try { localStorage.setItem(k, d); } catch (e) {} }
}
/* إشعارات حتى لو التطبيق مسكّر (Web Push): بيشتغل على أندرويد (Chrome) والكمبيوتر، وعلى الآيفون بس لما يكون بيّاع مضاف للشاشة الرئيسية */
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const canPush = () => !!(DB.LIVE && canNotify() && 'serviceWorker' in navigator && 'PushManager' in window && location.protocol === 'https:');
let PUSH_ON = false;
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
async function pushSubscribe() {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(await DB.pushKey()) });
  await DB.pushSave(sub.toJSON()); PUSH_ON = true; return sub;
}
/* تطبيق الأندرويد (bayya3.apk): الإشعارات بتطلع باسم بيّاع من التطبيق نفسه، مش من Chrome */
const appNotify = () => !!(window.SunmiPOS && typeof window.SunmiPOS.setDevice === 'function');
function appRegister() { if (!appNotify() || !DB.LIVE || notifOff()) return; try { const d = localStorage.getItem('bayya3_device'); if (d) window.SunmiPOS.setDevice(d); } catch (e) {} }
async function pushRefresh() { // كل ما يفتح: إذا كان مفعّل منتأكد إنه لسا مسجّل عالسيرفر
  appRegister();
  if (notifOff() || !canPush() || Notification.permission !== 'granted') return;
  try { await pushSubscribe(); } catch (e) {}
}
function notifyCard() {
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginTop = '14px';
  const head = on => `<div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="margin:0">الإشعارات</h2>${on}</div>`;
  const ON = '<button class="btn ghost" id="nStop">وقّف الإشعارات</button>', OFF = '<button class="btn" id="nRes">شغّل الإشعارات</button>';
  const wire = () => {
    if ($('#nStop')) $('#nStop').onclick = async () => { await setNotifOff(true); toast('وقّفنا الإشعارات على هاد الجهاز'); pSettings(); };
    if ($('#nRes')) $('#nRes').onclick = async () => {
      try { localStorage.removeItem(NOFF_K); } catch (e) {}
      if (appNotify()) { if (!window.SunmiPOS.notifyAllowed()) { window.SunmiPOS.askNotify(); setTimeout(() => { if (S.tab === 'settings') pSettings(); }, 4000); } appRegister(); toast('تمام ✓ الإشعارات شغّالة'); pSettings(); return; }
      if (Notification.permission !== 'granted') { const r = await Notification.requestPermission(); if (r !== 'granted') { toast('ما سمحت بالإشعارات'); pSettings(); return; } }
      if (canPush()) { try { await pushSubscribe(); } catch (e) {} }
      toast('تمام ✓ الإشعارات شغّالة'); pSettings();
    };
  };
  if (appNotify()) { // جوا تطبيق بيّاع
    const on = window.SunmiPOS.notifyAllowed() && !notifOff();
    box.innerHTML = head(on ? ON : OFF);
    $('#panel').appendChild(box); appRegister(); wire(); return;
  }
  if (window.SunmiPOS) { // نسخة قديمة من التطبيق
    box.innerHTML = head('<a class="btn" href="https://is.gd/bayya3" style="text-decoration:none">نزّل النسخة الجديدة من التطبيق</a>');
    $('#panel').appendChild(box); return;
  }
  const st = !canNotify() ? 'na' : Notification.permission;
  const on = st === 'granted' && !notifOff();
  box.innerHTML = head(st === 'na' ? '<span class="muted">مش مدعومة هون</span>' : st === 'denied' ? '<span class="muted">مسكّرة من إعدادات الجوال</span>' : on ? ON : OFF);
  $('#panel').appendChild(box); wire();
  if (on && canPush()) pushRefresh();
}

/* زيادة البضاعة أو تعديل عددها */
function stockMove(id, mode) {
  const p = S.prods.find(x => x.id === id); if (!p) return;
  const pk = pkOf(p);
  const step = p.unit === 'كيلو' ? 0.1 : 1;
  open(`<h2 style="font-size:20px;margin:6px 0 4px">${mode === 'add' ? 'وصلت بضاعة' : 'تعديل العدد'}: ${esc(p.name)}</h2>
    <p class="muted" style="margin:0 0 14px">الموجود هسا: <b>${esc(qtyTxt(p, p.stock))}</b>${pk ? ` <small>(${esc(pk.u)} = ${pk.n} ${esc(p.unit || '')})</small>` : ''}</p>
    <form id="smf">
      <label>${mode === 'add' ? 'قديش وصل؟' : 'قديش في بالزبط بالمحل؟'}<input name="q" type="number" min="0" step="${step}" inputmode="decimal" required autofocus style="font-size:22px;text-align:center"></label>
      ${pk ? `<div class="seg" id="smu" style="margin:10px 0"><button type="button" class="on" data-u="1">${esc(p.unit || 'حبة')}</button><button type="button" data-u="${pk.n}">${esc(pk.u)} (${pk.n} ${esc(p.unit || '')})</button></div>` : ''}
      <p class="muted" id="smr" style="font-size:15px;min-height:22px"></p>
      <button class="btn" style="width:100%;min-height:52px;font-size:18px">احفظ</button>
    </form>`);
  let mult = 1;
  const f = $('#smf'), inp = f.q;
  const prev = () => { const q = (+inp.value || 0) * mult; $('#smr').textContent = inp.value === '' ? '' : 'رح يصير: ' + qtyTxt(p, mode === 'add' ? +p.stock + q : q); };
  inp.oninput = prev;
  if ($('#smu')) $('#smu').onclick = e => { const b = e.target.closest('[data-u]'); if (!b) return; mult = +b.dataset.u; $('#smu').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); prev(); };
  f.onsubmit = async ev => {
    ev.preventDefault();
    const q = (+inp.value || 0) * mult;
    try {
      await refresh();
      const cur = S.prods.find(x => x.id === id) || p;
      const nw = Math.round((mode === 'add' ? +cur.stock + q : q) * 1000) / 1000;
      await DB.put('products', id, { stock: nw });
      close(); await refresh(); pStock();
      toast(mode === 'add' ? `انضاف ${qtyTxt(cur, q)} ← صار ${qtyTxt(cur, nw)}` : `صار ${qtyTxt(cur, nw)}`);
    } catch (err) { toast(err.message); }
  };
  setTimeout(() => inp.focus(), 50);
}

/* ===== مجموعات الأصناف (حسب التصنيف): كروت بتفوت عليها — بقسم البضاعة وقسم الأصناف ===== */
const pState = p => p.stock <= 0 ? 'out' : p.stock <= 5 ? 'low' : 'ok';
function catGroups(all) {
  const cats = S.cats.filter(c => c.shop_id === S.shop).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const inCat = (p, id) => id ? p.category_id === id : !cats.some(c => c.id === p.category_id);
  return [...cats.map(c => ({ id: c.id, name: c.name })), { id: '', name: 'بدون تصنيف' }].map(g => ({ ...g, L: all.filter(p => inCat(p, g.id)) })).filter(g => g.L.length || g.id);
}
const catTiles = groups => `<div class="stgrid">${groups.map(g => { const lo = g.L.filter(p => pState(p) === 'low').length, ou = g.L.filter(p => pState(p) === 'out').length, pics = g.L.slice(0, 4);
  return `<button class="stc" data-cat="${esc(g.id)}"><span class="stc-p n${Math.max(1, pics.length)}">${pics.length ? pics.map(p => `<img src="${esc(img(p))}" alt="" loading="lazy">`).join('') : '<i></i>'}</span>
    <b>${esc(g.name)}</b><small>${g.L.length ? g.L.length + ' صنف' : 'فاضية'}</small>${lo || ou ? `<em>${ou ? `<span class="o">${ou} خلص</span>` : ''}${lo ? `<span class="w">${lo} قرّب يخلص</span>` : ''}</em>` : ''}</button>`; }).join('')}</div>`;
const catHead = g => `<div class="stcat-h"><button class="btn ghost sm" data-back="1"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg> كل المجموعات</button><h2>${esc(g.name)}</h2><small class="muted">${g.L.length} صنف</small></div>`;
const byNameAr = (a, b) => a.name.localeCompare(b.name, 'ar');

/* ----- الأصناف ----- */
let prCat = null; // المجموعة اللي فايت عليها بقسم الأصناف
function pProducts() {
  const cn = id => (S.cats.find(c => c.id === id) || {}).name || 'بدون تصنيف';
  $('#panel').innerHTML = `<div class="row" style="margin-bottom:12px"><input id="pq" type="search" placeholder="دوّر بالاسم أو الباركود" style="flex:1;min-width:180px"><button class="btn" id="newP">+ صنف جديد</button><button class="btn ghost" id="pScan">امسح باركود</button><button class="btn ghost" id="pNoBc">أصناف بدون باركود${(n => n ? ` (${n})` : '')(S.prods.filter(p => p.shop_id === S.shop && p.active && !String(p.barcode || '').trim()).length)}</button></div><div id="plist"></div>`;
  const row = (p, catName) => { const pr = p.price - (+p.cost || 0), st = pState(p); return `<div class="pri s-${st}">
      <img class="sti-i" src="${esc(img(p))}" alt="" loading="lazy" data-ed="${esc(p.id)}">
      <div class="sti-m" data-ed="${esc(p.id)}"><b>${esc(p.name)}${p.active ? '' : ' <span class="badge">موقّف</span>'}</b>${catName || pExtra(p) ? `<small>${esc([catName, pExtra(p)].filter(Boolean).join(' · '))}</small>` : ''}
        <span class="pri-p"><span>عليك <b>${esc(money(p.cost))}</b></span><span>بتبيعه <b>${esc(money(p.price))}</b></span><span>ربحه <b style="color:${pr > 0 ? 'var(--ok)' : 'var(--bad)'}">${esc(money(pr))}</b></span></span></div>
      <div class="sti-q"><b>${esc(qtyTxt(p, p.stock))}</b>${p.expiry ? `<span class="pri-e">ينتهي <bdi dir="ltr">${esc(p.expiry)}</bdi></span>` : ''}</div>
      <div class="sti-a"><button class="btn ghost sm" data-ed="${esc(p.id)}">تعديل</button><button class="btn ghost sm" data-dl="${esc(p.id)}">حذف</button></div></div>`; };
  const draw = () => {
    const q = $('#pq').value.trim();
    const all = S.prods.filter(p => p.shop_id === S.shop), groups = catGroups(all);
    if (!all.length) { $('#plist').innerHTML = '<div class="card empty">ما في أصناف لسا. اكبس «+ صنف جديد» وضيف أول صنف</div>'; return; }
    if (q) { const L = all.filter(p => hasQ(pText(p), q)).sort(byNameAr); $('#plist').innerHTML = L.length ? `<div class="stl-list">${L.map(p => row(p, (S.cats.find(c => c.id === p.category_id) || {}).name || '')).join('')}</div>` : '<div class="card empty">ما في صنف بهاد الاسم</div>'; return; }
    const g = prCat === null ? null : groups.find(x => x.id === prCat);
    if (!g) { prCat = null; $('#plist').innerHTML = catTiles(groups); return; }
    $('#plist').innerHTML = catHead(g) + (g.L.length ? `<div class="stl-list">${g.L.slice().sort(byNameAr).map(p => row(p)).join('')}</div>` : '<div class="card empty">ما في أصناف بهاي المجموعة لسا.</div>');
  };
  draw(); $('#pq').oninput = draw;
  $('#newP').onclick = () => productForm(null, prCat);
  $('#pScan').onclick = () => camScan(onScan);
  $('#pNoBc').onclick = noBarcodeSheet;
  $('#plist').onclick = async e => {
    const bc = e.target.closest('[data-cat]'); if (bc) { prCat = bc.dataset.cat; draw(); window.scrollTo({ top: 0 }); return; }
    if (e.target.closest('[data-back]')) { prCat = null; draw(); return; }
    const ed = e.target.closest('[data-ed]'), dl = e.target.closest('[data-dl]');
    if (ed) productForm(S.prods.find(p => p.id === ed.dataset.ed));
    if (dl && await ask('بدك تحذف هاد الصنف؟', 'احذف')) { try { await DB.del('products', dl.dataset.dl); await refresh(); pProducts(); toast('انحذف'); } catch (err) { toast(err.message); } }
  };
}
/* ===== قالب لكل نوع محل: الوحدات، التصنيفات الجاهزة، والخانات اللي بتلزمه ===== */
const PRESETS = [
  { k: 'tobacco', m: /دخان|أراجيل|اراجيل|معسل|سجائر/, units: ['باكيت', 'علبة', 'حبة', 'كيلو', 'غرام'], unit: 'باكيت', pk: { u: 'كروز', n: 10 }, lo: { u: 'سيجارة', n: 20 }, cats: ['سجائر', 'معسل', 'فحم', 'أراجيل وقطعها', 'ولّاعات وإكسسوارات'], f: [], ph: 'مثلًا: مالبورو أحمر' },
  { k: 'pharmacy', m: /صيدل|أدوية|ادوية|دواء/, units: ['علبة', 'شريط', 'حبة', 'زجاجة', 'أنبوب', 'قطعة'], unit: 'علبة', cats: ['أدوية', 'مكمّلات وفيتامينات', 'عناية بالبشرة', 'أطفال', 'مستلزمات طبية'], f: ['expiry', 'sci', 'batch'], ph: 'مثلًا: بنادول ٥٠٠ ملغ' },
  { k: 'cars', m: /سيار|ميكانيك|كراج|قطع/, units: ['قطعة', 'طقم', 'لتر', 'علبة', 'متر'], unit: 'قطعة', cats: ['قطع محرك', 'فرامل وعفشة', 'زيوت وفلاتر', 'كهرباء وبطاريات', 'إطارات', 'أجرة تصليح'], f: ['part_no', 'car'], ph: 'مثلًا: فلتر زيت كورولا ٢٠١٥' },
  { k: 'clothes', m: /ملابس|أحذية|احذية|إكسسوار|اكسسوار|بوتيك/, units: ['قطعة', 'زوج', 'طقم'], unit: 'قطعة', cats: ['رجالي', 'نسائي', 'أطفال', 'أحذية', 'إكسسوارات'], f: ['size', 'color'], ph: 'مثلًا: بلوزة قطن' },
  { k: 'phones', m: /جوال|موبايل|اتصالات|خلوي/, units: ['قطعة', 'علبة'], unit: 'قطعة', cats: ['أجهزة', 'إكسسوارات', 'شواحن وكوابل', 'شحن رصيد', 'صيانة'], f: ['serial'], ph: 'مثلًا: شاحن سامسونج ٢٥ واط' },
  { k: 'market', m: /سوبر|ماركت|بقال|غذائي|خضار|فواكه|مخبز|حلويات|ملحمة|مطعم/, units: ['حبة', 'كيلو', 'كرتونة', 'كيس', 'لتر', 'علبة'], unit: 'حبة', cats: ['مواد غذائية', 'ألبان وأجبان', 'مشروبات', 'منظفات', 'سناكات وحلويات', 'خضار وفواكه'], f: ['expiry'], ph: 'مثلًا: حليب الجنيدي ١ لتر' }
];
const GENERAL = { k: 'general', units: UNITS, unit: 'حبة', cats: [], f: ['expiry'], ph: 'مثلًا: حليب الجنيدي ١ لتر' };
const XF = { part_no: 'رقم القطعة', car: 'لأي سيارة (الماركة والموديل)', sci: 'الاسم العلمي', batch: 'رقم التشغيلة', size: 'المقاس', color: 'اللون', serial: 'الرقم التسلسلي (IMEI)' };
const bizType = () => DB.LIVE ? ((S.acct && S.acct.business_type) || '') : lsGet('bayya3_demo_type') || '';
const preset = () => { const t = bizType(); return PRESETS.find(x => x.m.test(t)) || GENERAL; };
const pText = p => [p.name, p.barcode, ...Object.values(p.extra || {}).filter(v => typeof v === 'string')].join(' ');
const hasQ = (txt, q) => arNorm(txt).includes(arNorm(q));
/* الأرقام العربية (٠١٢٣) بخانات الأرقام: منحوّلها لإنجليزي لحالها، عشان المتصفح ما يرفضها */
document.addEventListener('beforeinput', e => {
  const el = e.target; if (!el || el.tagName !== 'INPUT' || el.type !== 'number' || !e.data || !/[٠-٩۰-۹٫]/.test(e.data)) return;
  e.preventDefault(); el.value = (el.value || '') + arN(e.data); el.dispatchEvent(new Event('input', { bubbles: true }));
}, true); // البحث بيشمل رقم القطعة والاسم العلمي…
const pExtra = p => { const e = p.extra || {}; return Object.keys(XF).filter(k => e[k]).map(k => XF[k].split(' (')[0] + ': ' + e[k]).join(' · '); };
/* أول مرة المحل بيفتح وهو فاضي: بنحطله تصنيفات نوعه */
async function seedPreset() {
  if (!DB.LIVE || S.companyOnly || !S.shop || S.cats.length || S.prods.length) return;
  const pr = preset(); if (!pr.cats.length || lsGet('bayya3_seeded_' + S.shop)) return;
  lsSet('bayya3_seeded_' + S.shop, '1');
  try { for (let i = 0; i < pr.cats.length; i++) await DB.add('categories', { shop_id: S.shop, name: pr.cats[i], sort: i + 1 }); await refresh(); } catch (e) {}
}
function productForm(p, defCat) {
  const cats = S.cats.filter(c => c.shop_id === S.shop);
  const pr = preset();
  p = p || { name: '', price: '', cost: '', stock: 0, unit: pr.unit, barcode: '', expiry: '', category_id: defCat || (defCat === '' ? null : cats[0] ? cats[0].id : null), images: [], active: true, extra: {} };
  const units = [...new Set([...pr.units, p.unit || pr.unit])], xf = pr.f.filter(k => XF[k]), ex = p.extra || {};
  const showExp = pr.f.includes('expiry') || !!p.expiry;
  const pk0 = pkOf(p), pkD = pk0 || pr.pk || { u: 'كرتونة', n: 12 };
  const lo0 = looseOf(p), loD = lo0 || pr.lo || { u: 'حبة', n: 10 };
  let ims = (p.images || []).slice(0, 1);
  open(`<h2 style="font-size:22px;margin-bottom:12px">${p.id ? 'تعديل صنف' : 'صنف جديد'} · ${esc(shopName(S.shop))}</h2><form id="pf2" style="display:grid;gap:10px">
    <label>صورة الصنف</label><div class="thumbs" id="th"></div>
    <div class="row"><label class="up">صوّر الصنف<input type="file" id="pcam" accept="image/*" capture="environment"></label><label class="up">اختار من الاستوديو<input type="file" id="pgal" accept="image/*"></label></div>
    <label>اسم الصنف<input name="name" required value="${esc(p.name)}" placeholder="${esc(pr.ph)}"></label>
    <div class="grid2"><label>التصنيف<select name="category_id"><option value="">بدون تصنيف</option>${cats.map(c => `<option value="${esc(c.id)}" ${c.id === p.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label>بتبيعه بالـ<select name="unit">${units.map(u => `<option ${u === (p.unit || pr.unit) ? 'selected' : ''}>${u}</option>`).join('')}</select></label></div>
    <div class="pkbox"><label class="tog"><input type="checkbox" id="pkOn" ${pk0 ? 'checked' : ''}> بيجيك بكروز أو كرتونة</label>
      <div id="pkD" class="${pk0 ? '' : 'hide'}"><div class="grid2"><label>شو اسمه؟<select id="pkU">${[...new Set([...BIG_UNITS, pkD.u])].map(u => `<option ${u === pkD.u ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label><label>كم <b class="pkS">${esc(p.unit || pr.unit)}</b> بالـ<b class="pkB">${esc(pkD.u)}</b>؟<input id="pkN" type="number" inputmode="numeric" min="2" step="1" value="${pkD.n}"></label></div>
        <label style="margin-top:10px">سعر الـ<b class="pkB">${esc(pkD.u)}</b> عليك (اختياري، بنحسب منه سعر الـ<b class="pkS">${esc(p.unit || pr.unit)}</b>)<input id="pkC" type="number" inputmode="decimal" step="0.01" min="0" placeholder="مثلًا: 180" value="${pk0 && +p.cost ? esc(Math.round(p.cost * pk0.n * 100) / 100) : ''}"></label></div></div>
    ${xf.length ? `<div class="grid2">${xf.map(k => `<label>${XF[k]}<input name="x_${k}" value="${esc(ex[k] || '')}" ${k === 'part_no' || k === 'serial' || k === 'batch' ? 'dir="ltr"' : ''}></label>`).join('')}</div>` : ''}
    <div class="pkbox"><label class="tog"><input type="checkbox" id="loOn" ${lo0 ? 'checked' : ''}> بتبيعه فرط كمان (بالحبة)</label>
      <div id="loD" class="${lo0 ? '' : 'hide'}"><div class="grid2"><label>اسم الحبة<input id="loU" value="${esc(loD.u)}" placeholder="مثلًا: سيجارة"></label><label>كم وحدة بالـ<b class="pkS">${esc(p.unit || pr.unit)}</b>؟<input id="loN" type="number" inputmode="numeric" min="2" step="1" value="${loD.n}"></label></div>
        <label style="margin-top:10px">سعر الحبة لما تبيعها فرط<input id="loP" type="number" inputmode="decimal" step="0.01" min="0" value="${lo0 ? esc(lo0.price) : ''}" placeholder="مثلًا: 1.5"></label></div></div>
    ${WEIGHT.includes(p.unit || pr.unit) ? '' : `<label class="tog"><input type="checkbox" id="amOn" ${p.extra && p.extra.amt ? 'checked' : ''}> بتبيعه بالمبلغ كمان (الزبون بيقول «بعشرة»)</label>`}
    <div class="grid2"><label>سعر الـ<b class="pkS">${esc(p.unit || pr.unit)}</b> عليك (التكلفة)<input name="cost" type="number" step="0.0001" min="0" required value="${esc(p.cost)}"></label><label>سعر بيع الـ<b class="pkS">${esc(p.unit || pr.unit)}</b><input name="price" type="number" step="0.01" min="0" required value="${esc(p.price)}"></label></div>
    <div class="margin" id="mg"></div>
    <div class="stkBox"><span class="lbl">كم عندك هسا؟</span>
      <div class="stk2 pkOnly ${pk0 ? '' : 'hide'}"><label><b class="pkB">${esc(pkD.u)}</b><input id="stB" type="number" inputmode="numeric" min="0" step="1" value="${pk0 ? Math.floor(Math.max(0, +p.stock) / pk0.n + 1e-9) : 0}"></label><span class="plus">و</span><label><b class="pkS">${esc(p.unit || pr.unit)}</b> فلت<input id="stS" type="number" inputmode="decimal" min="0" step="any" value="${pk0 ? fq(Math.max(0, +p.stock) - Math.floor(Math.max(0, +p.stock) / pk0.n + 1e-9) * pk0.n) : 0}"></label></div>
      <label class="stk1 ${pk0 ? 'hide' : ''}"><span class="sr"><b class="pkS">${esc(p.unit || pr.unit)}</b></span><input name="stock" type="number" step="0.001" required value="${esc(p.stock)}"></label>
      <small class="muted" id="stT"></small></div>
    <div class="grid2"><label>باركود الصنف<div class="bcRow"><input name="barcode" inputmode="numeric" autocomplete="off" placeholder="امسحه أو اكتبه" value="${esc(p.barcode || '')}"><button type="button" class="btn ghost" id="bcCam" title="امسح بالكاميرا"></button></div><small class="muted" id="bcMsg">امسح بالمسدس أو بالكاميرا وبننزّله لحاله</small><span class="row" style="gap:12px;margin-top:4px"><button type="button" class="linkb" id="bcGen">ما عليه باركود؟ اعطيه واحد</button>${p.id && p.barcode ? '<button type="button" class="linkb" id="bcPr">اطبع ملصق</button>' : ''}</span></label></div>
    <div class="grid2">${showExp ? `<label>تاريخ الانتهاء (اختياري)<input name="expiry" type="date" value="${esc(p.expiry || '')}"></label>` : '<span></span>'}<label class="tog" style="margin-top:22px"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> الصنف شغّال</label></div>
    <button class="btn" id="psv">احفظ</button></form>`);
  const th = () => { $('#th').innerHTML = ims.length ? ims.map((u, i) => `<div><img src="${esc(u)}" alt=""><button type="button" data-ri="${i}" aria-label="شيل الصورة">×</button></div>`).join('') : '<span class="muted" style="font-size:14px">ما في صورة لسا</span>'; };
  const F = $('#pf2'), pkOn = () => $('#pkOn').checked, pkN = () => Math.max(2, Math.round(+$('#pkN').value || 0)), unitS = () => F.unit.value, unitB = () => $('#pkU').value;
  const mg = () => { const c = +F.cost.value || 0, pr = +F.price.value || 0, d = pr - c; $('#mg').innerHTML = pr ? `ربحك بالـ${esc(unitS())}: <span style="color:${d > 0 ? 'var(--ok)' : 'var(--bad)'}">${esc(money(d))}</span>${c ? ` <span class="muted">(${Math.round(d / c * 100)}% فوق التكلفة)</span>` : ''}${pkOn() && +$('#pkN').value > 1 ? ` · بالـ${esc(unitB())}: <span style="color:${d > 0 ? 'var(--ok)' : 'var(--bad)'}">${esc(money(d * pkN()))}</span>` : ''}` : 'اكتب السعر اللي عليك وسعر البيع عشان تشوف ربحك'; };
  const stk = () => { if (!pkOn()) { $('#stT').textContent = ''; return; } const t = Math.round(((+$('#stB').value || 0) * pkN() + (+$('#stS').value || 0)) * 1000) / 1000; F.stock.value = t; $('#stT').textContent = `المجموع: ${fq(t)} ${unitS()}`; };
  const names = () => { $$('#pf2 .pkS').forEach(x => { x.textContent = unitS(); }); $$('#pf2 .pkB').forEach(x => { x.textContent = unitB(); }); };
  const pkShow = () => { const on = pkOn(); $('#pkD').classList.toggle('hide', !on); $$('#pf2 .pkOnly').forEach(x => x.classList.toggle('hide', !on)); $('#pf2 .stk1').classList.toggle('hide', on);
    if (on) { const t = Math.max(0, +F.stock.value || 0), n = pkN(), b = Math.floor(t / n + 1e-9); $('#stB').value = b; $('#stS').value = fq(t - b * n); } stk(); mg(); };
  const fromBig = () => { const c = +$('#pkC').value; if (c > 0) F.cost.value = Math.round(c / pkN() * 10000) / 10000; mg(); };
  th(); names(); stk(); mg();
  F.oninput = e => { const n = e.target.name, id = e.target.id; if (n === 'cost' || n === 'price') mg(); if (id === 'pkC') fromBig(); if (id === 'pkN') { if (+$('#pkC').value) fromBig(); stk(); mg(); } if (id === 'stB' || id === 'stS') stk(); };
  F.onchange = e => { const id = e.target.id; if (id === 'pkOn') pkShow(); if (id === 'loOn') $('#loD').classList.toggle('hide', !e.target.checked); if (id === 'pkU' || e.target.name === 'unit') { names(); stk(); mg(); } };
  $('#th').onclick = e => { const b = e.target.closest('[data-ri]'); if (b) { ims = []; th(); } };
  const up = async e => {
    if (!e.target.files[0]) return; const btn = $('#psv'); btn.disabled = true; btn.textContent = 'عم نرفع الصورة…';
    try { ims = [await DB.upload(e.target.files[0])]; th(); } catch (err) { toast('ما زبط رفع الصورة: ' + err.message); }
    btn.disabled = false; btn.textContent = 'احفظ'; e.target.value = '';
  };
  $('#pcam').onchange = up; $('#pgal').onchange = up;
  /* الباركود: لما ينقرا (كاميرا أو مسدس) بنفحص إذا مكرر وبندوّر على اسمه وصورته */
  const bcIn = $('#pf2 [name=barcode]'), bcMsg = $('#bcMsg');
  const gotBc = async code => {
    code = String(code || '').trim(); bcIn.value = code; if (!code) return;
    const dup = S.prods.find(x => sameBc(x.barcode, code) && x.id !== p.id && x.shop_id === S.shop);
    if (dup) { bcMsg.innerHTML = `<span style="color:var(--bad)">هاد الباركود لصنف «${esc(dup.name)}»</span>`; return; }
    bcMsg.innerHTML = '✓ انقرا الباركود: <b dir="ltr">' + esc(code) + '</b>';
    const nm = $('#pf2 [name=name]');
    if (p.id && nm.value.trim()) return;
    bcMsg.innerHTML += ' · عم ندوّر على اسمه…';
    const info = await lookupBarcode(code);
    if (bcIn.value.trim() !== code) return;
    if (info) {
      if (!nm.value.trim() && info.name) nm.value = info.name;
      if (!ims.length && info.image) { ims = [info.image]; th(); }
      bcMsg.innerHTML = '✓ <b dir="ltr">' + esc(code) + '</b> · لقينا اسمه' + (info.image ? ' وصورته' : '') + '، راجعه وحط السعر';
    } else bcMsg.innerHTML = '✓ <b dir="ltr">' + esc(code) + '</b> · صنف جديد، اكتب اسمه وسعره';
  };
  $('#bcCam').onclick = () => camScan(gotBc);
  let genC = '';
  $('#bcGen').onclick = () => { const c = genCode(); genC = c; bcIn.value = c; bcMsg.innerHTML = '✓ باركود خاص فيك: <b dir="ltr">' + esc(c) + '</b> · احفظ الصنف واطبع ملصقه'; };
  if ($('#bcPr')) $('#bcPr').onclick = () => printLabels([{ ...p, name: $('#pf2 [name=name]').value.trim() || p.name, price: +$('#pf2 [name=price]').value || p.price, barcode: bcIn.value.trim() }]);
  bcIn.addEventListener('keydown', e => { if (e.key === 'Enter') setTimeout(() => gotBc(bcIn.value), 0); });
  bcIn.addEventListener('change', () => gotBc(bcIn.value));
  if (!p.id && p.barcode && !p.name) gotBc(p.barcode);
  $('#pf2').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    const row = { shop_id: S.shop, name: f.get('name').trim(), category_id: f.get('category_id') || null, unit: f.get('unit'), price: +f.get('price') || 0, cost: +f.get('cost') || 0, stock: +f.get('stock') || 0, barcode: f.get('barcode').trim(), expiry: f.get('expiry') || null, active: !!f.get('active'), images: ims };
    if (pkOn()) stk();
    row.stock = +F.stock.value || 0;
    const e2 = { ...(p.extra || {}) }; xf.forEach(k => { const v = String(f.get('x_' + k) || '').trim(); if (v) e2[k] = v; else delete e2[k]; });
    if (pkOn()) { if (unitB() === row.unit) return toast(`الـ${row.unit} الكبير لازم يكون غير الـ${row.unit} اللي بتبيعه`); e2.pk = { u: unitB(), n: pkN() }; } else delete e2.pk;
    if ($('#loOn').checked) { const n = Math.round(+$('#loN').value || 0), pc = r2(+$('#loP').value || 0), u = $('#loU').value.trim() || 'حبة'; if (n < 2) return toast('اكتب كم حبة بالـ' + row.unit); if (pc <= 0) return toast('اكتب سعر الحبة الفرط'); e2.loose = { u, n, price: pc }; } else delete e2.loose;
    if ($('#amOn') && $('#amOn').checked) e2.amt = true; else delete e2.amt;
    if (xf.length || p.extra || pkOn() || e2.loose || e2.amt) row.extra = e2;
    if (row.barcode && S.prods.some(x => sameBc(x.barcode, row.barcode) && x.id !== p.id && x.shop_id === S.shop)) return toast('هاد الباركود مستعمل لصنف ثاني');
    try { if (p.id) await DB.put('products', p.id, row); else await DB.add('products', row); close(); await refresh(); showTab(true); toast(p.id ? 'انحفظ الصنف' : 'انضاف الصنف للبضاعة ✓'); if (genC && row.barcode === genC) printLabels([{ ...row, id: p.id || 'new' }]); } catch (err) { toast(err.message); }
  };
}

/* ----- التصنيفات ----- */
function pCats() {
  const cats = S.cats.filter(c => c.shop_id === S.shop);
  const count = id => S.prods.filter(p => p.category_id === id).length;
  $('#panel').innerHTML = `<form class="row" id="cf" style="margin-bottom:14px"><input name="n" required placeholder="اسم تصنيف جديد" style="flex:1;min-width:180px"><button class="btn">ضيف</button></form>
    <div class="list">${cats.length ? cats.map(c => `<div class="it" style="grid-template-columns:minmax(0,1fr) auto"><div><input value="${esc(c.name)}" data-rn="${esc(c.id)}" aria-label="اسم التصنيف"><div class="s muted" style="margin-top:4px">${count(c.id)} صنف</div></div><button class="btn ghost sm" data-dc="${esc(c.id)}">حذف</button></div>`).join('') : '<div class="empty">ما في تصنيفات</div>'}</div>`;
  $('#cf').onsubmit = async e => { e.preventDefault(); const n = new FormData(e.target).get('n').trim(); if (!n) return; await DB.add('categories', { shop_id: S.shop, name: n, sort: S.cats.length + 1 }); await refresh(); pCats(); };
  $('#panel').onchange = async e => { const r = e.target.closest('[data-rn]'); if (r && r.value.trim()) { await DB.put('categories', r.dataset.rn, { name: r.value.trim() }); await refresh(); toast('انحفظ الاسم'); } };
  $('#panel').onclick = async e => {
    const dc = e.target.closest('[data-dc]');
    if (dc && await ask('تحذف التصنيف؟ الأصناف اللي فيه بتضل بس بدون تصنيف', 'احذف')) { for (const p of S.prods.filter(p => p.category_id === dc.dataset.dc)) await DB.put('products', p.id, { category_id: null }); await DB.del('categories', dc.dataset.dc); await refresh(); pCats(); }
  };
}

/* ----- الإعدادات ----- */
function pSettings() {
  const s = S.set;
  $('#panel').innerHTML = `<form class="card" id="sf" style="display:grid;gap:12px;max-width:720px;margin-bottom:14px"><h2>عام</h2>
    <label>اسم صاحب الشغل أو الشركة<input name="business_name" required value="${esc(s.business_name)}"></label>
    <div class="grid2"><label>رقم واتساب صاحب المحل (بيوصله الجرد)<input name="whatsapp" inputmode="tel" value="${esc(s.whatsapp)}"></label><label>العملة<select name="currency">${['₪', '$', 'JD'].map(c => `<option ${s.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
    <button class="btn">احفظ</button></form>
    <div class="card" style="max-width:720px;margin-bottom:14px"><h2>اسم المحل</h2>
      ${S.shops.map(x => `<div class="row" style="margin-bottom:8px"><input value="${esc(x.name)}" data-shn="${esc(x.id)}" style="flex:1" aria-label="اسم المحل"></div>`).join('')}
      </div>
    ${DB.LIVE ? '' : `<div class="card" style="max-width:720px;margin-bottom:14px"><h2>نوع المحل (للتجربة)</h2><p class="muted" style="margin:0 0 8px">بتغيّر الوحدات والخانات بنموذج الصنف حسب نوع المحل.</p><select id="dType"><option value="">عام</option>${['دخان وأراجيل', 'سوبرماركت', 'صيدلية', 'قطع سيارات وميكانيكي', 'ملابس', 'جوالات وإكسسوارات'].map(x => `<option ${bizType() === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`}
    ${DB.LIVE ? '' : `<div class="card" style="max-width:720px"><h2>بدّك تبلش بأصنافك؟</h2><p class="muted">بيمسح كل الأمثلة (الأصناف والمبيعات والديون) وبيخلّي المحل فاضي عشان تضيف أصنافك الحقيقية.</p><button class="btn ghost" id="wipe">امسح الأمثلة وابدأ فاضي</button></div>`}`;
  $('#sf').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { S.set = await DB.saveSettings(f); applyTheme(); render(); toast('انحفظت الإعدادات'); } catch (err) { toast(err.message); } };
  $('#panel').onchange = async e => { const n = e.target.closest('[data-shn]'); if (n && n.value.trim()) { await DB.put('shops', n.dataset.shn, { name: n.value.trim() }); await refresh(); render(); toast('انحفظ اسم المحل'); } };
  if ($('#dType')) $('#dType').onchange = e => { lsSet('bayya3_demo_type', e.target.value); toast('تمام ✓ افتح «صنف جديد» وشوف الفرق'); };
  if ($('#wipe')) $('#wipe').onclick = async () => {
    if (!await ask('أكيد؟ كل الأمثلة رح تنمسح', 'امسح')) return;
    for (const t of ['ledger', 'orders', 'purchases', 'entries', 'customers', 'products', 'categories']) for (const r of await DB.all(t)) await DB.del(t, r.id);
    await refresh(); S.tab = 'products'; render(); toast('صار النظام فاضي، ضيف أصنافك');
  };
  subCard();
  logoCard();
  passCard();
  backupCard();
  langCard();
  themeCard();
  notifyCard();
  aboutCard();
}
/* ===== الجرس: قائمة الإشعارات ===== */
let NOTIFS = [], NOTIF_AT = 0;
const NSEEN_K = 'bayya3_notif_seen';
const nSeen = () => +(lsGet(NSEEN_K) || 0);
function bellDraw() {
  const b = $('#bellN'); if (!b) return;
  const n = NOTIFS.filter(x => +x.id > nSeen()).length;
  b.textContent = n > 9 ? '9+' : n; b.classList.toggle('hide', !n);
}
async function loadNotifs(force) {
  if (!force && Date.now() - NOTIF_AT < 30000) return bellDraw();
  NOTIF_AT = Date.now();
  try {
    if (DB.LIVE) NOTIFS = (await DB.notifs()) || [];
    else NOTIFS = alertsList().map((t, i) => ({ id: i + 1, title: 'تنبيه من بيّاع', body: t, created_at: new Date().toISOString() }));
  } catch (e) {}
  bellDraw();
}
async function openNotifs() {
  const seen = nSeen(); // الجديد بيضل مميّز طول ما القائمة مفتوحة
  const draw = () => {
    open(`<h2 style="margin:0 0 12px">الإشعارات</h2>${NOTIFS.length ? `<div class="nlist">${NOTIFS.map(n => `<div class="nit${+n.id > seen ? ' new' : ''}"><b>${esc(n.title || '')}</b>${n.body ? `<p>${esc(n.body)}</p>` : ''}<small>${esc(fdate(n.created_at))}</small></div>`).join('')}</div>` : '<p class="muted" style="text-align:center;padding:30px 0">ما في إشعارات لسا</p>'}`, true);
    if (NOTIFS.length) { lsSet(NSEEN_K, String(Math.max(...NOTIFS.map(x => +x.id || 0)))); bellDraw(); }
  };
  draw(); await loadNotifs(true); if ($('#mod') && $('.nlist, #mod p.muted')) draw();
}
setInterval(() => { if (!document.hidden && $('#bellB')) loadNotifs(); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#bellB')) loadNotifs(true); });

/* ===== سرعة البيع: «بيخلص بعد كم يوم» (حسب آخر 14 يوم) ===== */
let RATE = null, RATE_SIG = '';
function rates() {
  const sig = A.orders.length + ':' + (A.orders[0] ? A.orders[0].id : '');
  if (RATE && RATE_SIG === sig) return RATE;
  const since = Date.now() - 14 * 864e5, m = {};
  A.orders.forEach(o => { if (o.status === 'cancelled' || new Date(o.created_at).getTime() < since) return; (o.items || []).forEach(i => { m[i.product_id] = (m[i.product_id] || 0) + (+i.qty || 0) / (+i.pn || 1); }); });
  Object.keys(m).forEach(k => { m[k] = m[k] / 14; }); RATE = m; RATE_SIG = sig; return m;
}
const daysLeft = p => { const r = rates()[p.id] || 0; return r > 0 && p.stock > 0 ? Math.floor(p.stock / r) : null; };
const dayWord = n => n <= 0 ? 'اليوم' : n === 1 ? 'بكرة' : n === 2 ? 'بعد يومين' : n <= 10 ? `بعد ${n} أيام` : `بعد ${n} يوم`;
/* طلبية للمورد: اللي خلص أو رح يخلص خلال أسبوع، بكمية بتكفي أسبوعين، وبتنبعت عالواتس */
function orderForm() {
  const R = rates(), all = S.prods.filter(p => p.shop_id === S.shop && p.active !== false);
  const need = all.map(p => ({ p, dl: daysLeft(p), r: R[p.id] || 0 })).filter(x => x.p.stock <= 5 || (x.dl !== null && x.dl <= 7)).sort((a, b) => (a.dl ?? -1) - (b.dl ?? -1) || a.p.stock - b.p.stock);
  const sugg = x => Math.max(1, Math.ceil(x.r * 14 - Math.max(0, x.p.stock)) || 10);
  const sups = credList(S.shop).filter(c => c.phone);
  open(`<h2>طلبية للمورد</h2><p class="muted" style="margin-top:0">الأصناف اللي خلصت أو رح تخلص خلال أسبوع. الكمية المقترحة بتكفي أسبوعين حسب بيعك. عدّل اللي بدّك، وشيل الصح عن اللي ما بدّك إياه.</p>
    ${need.length ? `<div class="ordl">${need.map((x, i) => `<label class="ordi"><input type="checkbox" data-o="${i}" checked><span><b>${esc(x.p.name)}</b><small>بالمحل ${fq(x.p.stock)} ${esc(x.p.unit || '')}${x.dl !== null ? ' · بيخلص ' + dayWord(x.dl) : x.p.stock <= 0 ? ' · خلص' : ''}</small></span><input type="number" inputmode="numeric" min="0" step="1" value="${sugg(x)}" data-q="${i}" aria-label="الكمية"><em>${esc(x.p.unit || '')}</em></label>`).join('')}</div>` : '<p class="card empty">كل البضاعة متوفرة، ما في إشي لازم تطلبه ✓</p>'}
    ${need.length ? `<label style="margin-top:10px">لمين؟<select id="ordTo"><option value="">بختار من الواتس</option>${sups.map(c => `<option value="${esc(c.phone)}">${esc(c.name)}</option>`).join('')}</select></label>
    <div class="row" style="margin-top:12px"><button class="btn" id="ordSend">ابعت الطلبية عالواتس</button><button class="btn ghost" data-x>سكّر</button></div>` : ''}`);
  if (!need.length) return;
  $('#ordSend').onclick = () => {
    const L = need.map((x, i) => ({ x, on: $(`[data-o="${i}"]`).checked, q: +$(`[data-q="${i}"]`).value })).filter(y => y.on && y.q > 0);
    if (!L.length) return toast('اختار صنف واحد على الأقل');
    const t = `مرحبا، بدي طلبية لـ ${S.set.business_name || 'المحل'}:\n` + L.map(y => `• ${y.x.p.name}: ${fq(y.q)} ${y.x.p.unit || ''}`).join('\n') + '\n\nيعطيك العافية';
    const ph = $('#ordTo').value, a = document.createElement('a');
    a.href = ph ? waLink(ph, t) : 'https://wa.me/?text=' + encodeURIComponent(t); a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  };
}
/* ===== إحساس البيعة: ✓ بتنرسم مع صوت خفيف ورجّة ===== */
const SFX_K = 'bayya3_sale_fx', saleFxOn = () => lsGet(SFX_K) !== '0';
let AC = null;
function saleFx() {
  if (!saleFxOn()) return;
  try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t0 = AC.currentTime + 0.01;
    [[1318.5, 0], [1760, 0.09]].forEach(([f, d]) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.16, t0 + d + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.32); o.connect(g); g.connect(AC.destination); o.start(t0 + d); o.stop(t0 + d + 0.36); });
  } catch (e) {}
  const el = document.createElement('div'); el.className = 'sfx'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27.5l7.5 7.5L37.5 19"/></svg>';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1150);
}

/* ===== ليلي ونهاري ===== */
const THEME_K = 'bayya3_theme';
const getTheme = () => { try { const t = localStorage.getItem(THEME_K); return t === 'light' || t === 'dark' ? t : 'auto'; } catch (e) { return 'auto'; } };
const isDark = () => { const t = getTheme(); return t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); };
function applyMode() {
  const t = getTheme(), r = document.documentElement;
  if (t === 'auto') delete r.dataset.theme; else r.dataset.theme = t;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = isDark() ? '#161314' : '#981c24';
}
function setTheme(t) { try { if (t === 'auto') localStorage.removeItem(THEME_K); else localStorage.setItem(THEME_K, t); } catch (e) {} applyMode(); }
const themeIcon = () => isDark()
  ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
  : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/></svg>';
applyMode();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (getTheme() === 'auto') { applyMode(); if ($('#thB')) $('#thB').innerHTML = themeIcon(); } }); } catch (e) {}
function logoCard() {
  if (S.companyOnly) return;
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginBottom = '14px';
  const lg = S.set.logo;
  box.innerHTML = `<h2>لوجو المحل</h2><div class="row" style="gap:14px;align-items:center">
    <div class="lgprev">${lg ? `<img src="${esc(lg)}" alt="">` : '<span class="muted">ما في لوجو</span>'}</div>
    <div style="display:grid;gap:8px;flex:1;min-width:180px"><p class="muted" style="margin:0;font-size:14px">بيطلع فوق باسم المحل، وعلى صور الفواتير وكشوف الحساب.</p>
    <div class="row" style="gap:8px"><label class="btn ghost sm" style="cursor:pointer">${lg ? 'غيّر اللوجو' : 'اختار صورة'}<input type="file" id="lgUp" accept="image/*" hidden></label>${lg ? '<button class="btn ghost sm delb" id="lgDel">شيل اللوجو</button>' : ''}</div></div></div>`;
  $('#panel').appendChild(box);
  $('#lgUp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; toast('عم نرفع اللوجو…');
    try { const url = await DB.upload(f); S.set = await DB.saveSettings({ logo: url }); render(); toast('انحفظ اللوجو ✓'); } catch (err) { toast('ما زبط: ' + err.message); }
  };
  if ($('#lgDel')) $('#lgDel').onclick = async () => { try { S.set = await DB.saveSettings({ logo: '' }); render(); toast('انشال اللوجو'); } catch (err) { toast(err.message); } };
}
function langCard() {
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginBottom = '14px';
  box.innerHTML = `<h2 data-notr>اللغة · Language</h2><div class="stF fit" style="grid-template-columns:repeat(2,minmax(0,1fr))" data-notr>${[['ar', 'العربية'], ['en', 'English']].map(([k, n]) => `<button type="button" class="${(window.LANG || 'ar') === k ? 'on' : ''}" data-lg="${k}">${n}</button>`).join('')}</div>`;
  box.onclick = e => { const b = e.target.closest('[data-lg]'); if (b && b.dataset.lg !== (window.LANG || 'ar')) window.setLang(b.dataset.lg); };
  $('#panel').appendChild(box);
}
function themeCard() {
  const t = getTheme();
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginBottom = '14px';
  box.innerHTML = `<h2>المظهر</h2><div class="stF fit" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['light', 'نهاري'], ['dark', 'ليلي'], ['auto', 'تلقائي']].map(([k, n]) => `<button type="button" class="${t === k ? 'on' : ''}" data-th="${k}">${n}</button>`).join('')}</div>`;
  box.insertAdjacentHTML('beforeend', `<label class="tog" style="margin-top:12px"><input type="checkbox" id="sfxT" ${saleFxOn() ? 'checked' : ''}> صوت ورجّة خفيفة لما تخلص البيعة</label>`);
  box.querySelector('#sfxT').onchange = e => { lsSet(SFX_K, e.target.checked ? '1' : '0'); if (e.target.checked) saleFx(); };
  box.onclick = e => { const b = e.target.closest('[data-th]'); if (!b) return; setTheme(b.dataset.th); if ($('#thB')) $('#thB').innerHTML = themeIcon(); pSettings(); };
  $('#panel').appendChild(box);
}

/* ===== طلب اشتراك جديد (من شاشة الدخول): بيوصل لحكاية إشعار وبيطلع بلوحة الشركة ===== */
function signupForm() {
  const root = $('#root');
  root.innerHTML = `<form class="card login" id="sgf" style="max-width:460px"><div class="lbrand">${logoImg('lmark')}<div><div class="lname">${APP}</div><div class="muted" style="font-size:14px">حسابات وبضاعة المحل</div></div></div>
    <h1 style="font-size:22px">اشتراك جديد</h1>
    <p class="muted" style="margin:0;font-size:14px">عبّي بياناتك، وبنتواصل معك لنجهّزلك الحساب.</p>
    <label>الاسم الرباعي<input name="owner_name" required autocomplete="name"></label>
    <div class="grid2 keep"><label>رقم الجوال<input name="phone" type="tel" inputmode="tel" dir="ltr" required placeholder="05xxxxxxxx" autocomplete="tel"></label><label>الإيميل (اختياري)<input name="email" type="email" dir="ltr" autocomplete="email"></label></div>
    <div class="grid2 keep"><label>اسم المحل<input name="business_name" required></label><label>نوع المحل<input name="business_type" list="sgT" placeholder="اختار أو اكتب"><datalist id="sgT">${TYPES.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label></div>
    <label>نظام الاشتراك<select name="plan"><option value="شهري">اشتراك شهري</option><option value="سنوي">اشتراك سنوي</option><option value="شراء كامل">شراء كامل للنظام</option></select></label>
    <label>ملاحظات (اختياري)<input name="notes"></label>
    <button class="btn">ابعت الطلب</button>
    <button type="button" class="linkb" id="sgBack">رجوع للدخول</button></form>`;
  $('#sgBack').onclick = () => render();
  $('#sgf').onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), btn = e.target.querySelector('.btn');
    if (String(f.phone || '').replace(/\D/g, '').length < 9) return toast('اكتب رقم جوال صحيح');
    btn.disabled = true;
    try { await DB.signupRequest(f); } catch (err) { btn.disabled = false; return toast(isNetErr(err) ? 'ما في نت، جرّب كمان مرة' : err.message); }
    root.innerHTML = `<div class="card login" style="text-align:center"><div class="lbrand" style="justify-content:center">${logoImg('lmark')}<div style="text-align:start"><div class="lname">${APP}</div></div></div>
      <h1 style="font-size:22px;margin:4px 0">وصلنا طلبك ✓</h1>
      <p class="muted" style="margin:0">بنتواصل معك على <bdi dir="ltr">${esc(f.phone)}</bdi> قريبًا لنجهّزلك حساب ${esc(f.business_name)}.</p>
      <button class="btn ghost" id="sgOk">رجوع للدخول</button></div>`;
    $('#sgOk').onclick = () => render();
  };
}
const isNetErr = e => /failed to fetch|network|load failed/i.test(String(e && e.message || e));

/* تفاصيل المشترك واشتراكه */
/* تغيير كلمة السر من جوا الإعدادات */
function passCard() {
  if (!DB.LIVE) return;
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginBottom = '14px';
  box.innerHTML = `<details><summary style="cursor:pointer;font-weight:600;font-size:17px">كلمة السر</summary>
    <form id="pwF" style="display:grid;gap:10px;margin-top:12px"><p class="muted" style="margin:0">${S.email ? 'حسابك: <bdi dir="ltr">' + esc(S.email) + '</bdi>' : ''}</p>
      <div class="grid2"><label>كلمة السر الجديدة${pwBox('p1', 'new-password', 'minlength="8"')}</label><label>أعد كتابتها${pwBox('p2', 'new-password', 'minlength="8"')}</label></div>
      <button class="btn">غيّر كلمة السر</button></form></details>`;
  $('#panel').appendChild(box);
  box.querySelector('#pwF').onsubmit = async e => {
    e.preventDefault(); const f = e.target, a = f.p1.value, b = f.p2.value;
    if (a.length < 8) return toast('كلمة السر لازم تكون ٨ حروف أو أكتر');
    if (a !== b) return toast('الكلمتين مش زي بعض');
    const bt = f.querySelector('.btn'); bt.disabled = true;
    try { await DB.setPassword(a); f.reset(); toast('تغيّرت كلمة السر ✓'); } catch (err) { toast(/same|different/i.test(err.message) ? 'هاي نفس كلمة السر القديمة' : 'ما زبط: ' + err.message); }
    bt.disabled = false;
  };
}
function subCard() {
  const a = S.acct; if (!DB.LIVE || !a || !a.tenant) return;
  const life = a.plan === 'شراء كامل';
  const fd = d => d ? new Date(d + 'T00:00:00').toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
  const left = +a.days_left;
  const per = a.plan === 'سنوي' ? ' بالسنة' : a.plan === 'شهري' ? ' بالشهر' : '';
  const row = (k, v) => v ? `<div class="sum"><span class="muted">${k}</span><b>${v}</b></div>` : '';
  const st = a.status === 'paused' ? '<span class="badge" style="background:#fde2e0;color:#9b1c13">موقوف</span>'
    : life ? '<span class="badge" style="background:#d9f3e6;color:#13623f">النظام إلك ✓</span>'
    : `<span class="badge" style="background:${left <= 7 ? '#fde7c8;color:#8a4b00' : '#d9f3e6;color:#13623f'}">فعّال · ضايل ${left} ${left === 1 ? 'يوم' : left === 2 ? 'يومين' : left <= 10 ? 'أيام' : 'يوم'}</span>`;
  const msg = encodeURIComponent('مرحبا، بخصوص اشتراكي ببيّاع\nالمحل: ' + (a.name || '') + '\nالإيميل: ' + (S.email || ''));
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginBottom = '14px';
  box.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="margin:0">اشتراكك</h2>${st}</div>
    <div style="margin-top:10px">
      ${row('المصلحة', esc(a.name) + (a.business_type ? ' <small class="muted">· ' + esc(a.business_type) + '</small>' : ''))}
      ${row('صاحب المصلحة', esc(a.owner_name || ''))}
      ${row('الجوال', a.phone ? '<bdi dir="ltr">' + esc(a.phone) + '</bdi>' : '')}
      ${row('إيميل الدخول', S.email ? '<bdi dir="ltr">' + esc(S.email) + '</bdi>' : '')}
      ${row('نظام الاشتراك', life ? 'شراء كامل للنظام' : 'اشتراك ' + esc(a.plan || ''))}
      ${row('السعر', +a.price > 0 ? esc(money(a.price)) + per : '')}
      ${row('من تاريخ', '<bdi>' + fd(a.starts_at) + '</bdi>')}
      ${row(life ? 'المدة' : 'بيخلص', life ? 'ما بيخلص' : '<bdi>' + fd(a.ends_at) + '</bdi>')}
    </div>
    <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">${life ? '' : `<a class="btn" href="https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent('مرحبا، بدي أجدّد اشتراك بيّاع\nالمحل: ' + (a.name || '') + '\nالإيميل: ' + (S.email || ''))}" target="_blank" rel="noopener" style="text-decoration:none">جدّد الاشتراك</a>`}<a class="btn ghost" href="https://wa.me/${SUPPORT_WA}?text=${msg}" target="_blank" rel="noopener" style="text-decoration:none">بدّك تغيّر إشي؟ احكي معنا</a></div>`;
  $('#panel').prepend(box);
}
/* أجهزة الزباين: بتبين بس لحكاية */
async function devicesCard() {
  const box = document.createElement('div'); box.className = 'card'; box.style.maxWidth = '720px'; box.style.marginTop = '14px';
  box.innerHTML = '<h2>الأجهزة المفعّلة</h2><p class="muted">بتبين إلك بس (حكاية). أي جهاز جديد بيفوت بيطلع هون، وما بيفتح إلا لما تفعّله.</p><div id="devL" class="muted">لحظة...</div>';
  $('#panel').appendChild(box);
  const draw = async () => {
    let L = []; try { L = await DB.devices(); } catch (e) { $('#devL').textContent = 'ما قدرت أجيب الأجهزة: ' + e.message; return; }
    $('#devL').outerHTML = '<div id="devL">' + (L.length ? L.map(d => `<div class="sum" style="border-bottom:1px solid var(--line);padding:10px 0;align-items:center;gap:10px;flex-wrap:wrap"><span style="flex:1;min-width:200px"><b dir="ltr" style="letter-spacing:2px">${esc(d.code)}</b> · ${esc(d.label || 'جهاز')}<br><small class="muted">${esc(d.email)} · آخر مرة ${esc(fdate(d.last_seen))}</small></span>${d.approved ? '<span class="badge" style="background:#d9f3e6;color:#13623f">مفعّل</span>' : '<span class="badge" style="background:#fde7c8;color:#8a4b00">بستنى</span>'}<button class="btn sm ${d.approved ? 'ghost' : ''}" data-dv="${esc(d.id)}" data-ok="${d.approved ? '0' : '1'}">${d.approved ? 'وقّفه' : 'فعّله'}</button><button class="btn ghost sm" data-dv="${esc(d.id)}" data-ok="x">احذف</button></div>`).join('') : '<p class="muted">ما في أجهزة لسا.</p>') + '</div>';
  };
  box.onclick = async e => {
    const b = e.target.closest('[data-dv]'); if (!b) return;
    if (b.dataset.ok === 'x' && !await ask('تحذف هاد الجهاز؟ إذا رجع فات بيطلب تفعيل من جديد', 'احذف')) return;
    try { await DB.deviceSet(b.dataset.dv, b.dataset.ok === 'x' ? null : b.dataset.ok === '1'); toast('تمام ✓'); draw(); } catch (err) { toast(err.message); }
  };
  draw();
}

/* ===================== لوحة الشركة (صاحب بيّاع) =====================
   المشتركين (المحلات) واشتراكاتهم وحساباتهم وأجهزتهم */
let VT = [];
const LIFE = 'شراء كامل';
const planName = p => p === LIFE ? 'شراء كامل للنظام' : p === 'سنوي' ? 'اشتراك سنوي' : 'اشتراك شهري';
const subBadge = t => {
  if (t.plan === LIFE) return t.status === 'paused' ? '<span class="badge" style="background:#eee;color:#555">موقوف</span>' : '<span class="badge" style="background:#e5e9ff;color:#2a3a8f">مشترى</span>';
  if (t.status === 'paused') return '<span class="badge" style="background:#eee;color:#555">موقوف</span>';
  if (t.days_left < 0) return '<span class="badge" style="background:#fde2e1;color:#9b1c1c">منتهي</span>';
  if (t.days_left <= 7) return `<span class="badge" style="background:#fff1cc;color:#7a5200">بيخلص بعد ${t.days_left} ${t.days_left === 1 ? 'يوم' : 'أيام'}</span>`;
  return '<span class="badge" style="background:#d9f3e6;color:#13623f">شغّال</span>';
};
async function pCompany() {
  const p = $('#panel');
  p.innerHTML = '<div class="card muted">لحظة، عم نجيب المشتركين…</div>';
  let REQ = []; try { REQ = await DB.vRequests(); } catch (e) {}
  try { VT = await DB.vTenants(); } catch (e) { p.innerHTML = `<div class="card" style="color:var(--bad)">ما قدرنا نجيب المشتركين: ${esc(e.message)}</div>`; return; }
  const act = VT.filter(t => t.active), soon = VT.filter(t => t.active && t.plan !== LIFE && t.days_left <= 7), off = VT.filter(t => !t.active);
  const pend = VT.reduce((s, t) => s + (t.devices || []).filter(d => !d.approved).length, 0);
  const subs = act.filter(t => t.plan !== LIFE), bought = VT.filter(t => t.plan === LIFE);
  const income = subs.reduce((s, t) => s + (+t.price || 0) * (t.plan === 'سنوي' ? 1 / 12 : 1), 0);
  const sold = bought.reduce((s, t) => s + (+t.price || 0), 0);
  p.innerHTML = `
    <div class="kpis">
      <div class="card kpi"><div class="l">كل المشتركين</div><div class="v">${VT.length}</div></div>
      <div class="card kpi"><div class="l">اشتراكات شغّالة</div><div class="v" style="color:var(--ok)">${subs.length}</div></div>
      <div class="card kpi"><div class="l">اشتروا النظام كامل</div><div class="v" style="color:#2a3a8f">${bought.length}</div></div>
      <div class="card kpi"><div class="l">بيخلصو خلال أسبوع</div><div class="v" style="color:${soon.length ? '#a66300' : 'inherit'}">${soon.length}</div></div>
      <div class="card kpi"><div class="l">دخل الاشتراكات بالشهر</div><div class="v">${esc(money(income))}</div></div>
      <div class="card kpi big"><div class="l">مجموع بيع النظام</div><div class="v">${esc(money(sold))}</div></div>
    </div>
    ${pend ? `<div class="alerts"><button class="al warn" data-pend="1">في ${pend} ${pend === 1 ? 'جهاز' : 'أجهزة'} بستنّى تفعيل</button></div>` : ''}
    ${off.length ? `<div class="alerts"><span class="al bad">${off.length} مشترك اشتراكه منتهي أو موقوف</span></div>` : ''}
    ${REQ.length ? `<div class="card" style="margin:12px 0"><h2>طلبات اشتراك جديدة (${REQ.length})</h2><div class="grid1">${REQ.map(r => `<div class="sum" style="align-items:center;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:8px 0"><span style="flex:1;min-width:200px"><b>${esc(r.business_name)}</b>${r.business_type ? ' <small class="muted">· ' + esc(r.business_type) + '</small>' : ''}<br><small class="muted">${esc(r.owner_name)} · <bdi dir="ltr">${esc(r.phone)}</bdi>${r.email ? ' · <bdi dir="ltr">' + esc(r.email) + '</bdi>' : ''} · ${esc(planName(r.plan))} · ${esc(fdate(r.created_at))}</small>${r.notes ? '<br><small>' + esc(r.notes) + '</small>' : ''}</span><span class="row" style="gap:6px"><button class="btn sm" data-rq="${esc(r.id)}">اعمله اشتراك</button><a class="btn sm ghost" href="tel:${esc(r.phone)}" style="text-decoration:none">اتصل</a><button class="btn sm ghost" data-rqx="${esc(r.id)}">احذف</button></span></div>`).join('')}</div></div>` : ''}
    <div class="stact" style="margin:12px 0"><button class="btn" id="vNew">+ مشترك جديد</button></div>
    ${VT.length > 4 ? '<input id="vQ" placeholder="دوّر على مشترك (اسم المحل، صاحبه، الجوال)" style="margin-bottom:10px">' : ''}
    <div class="vrows">${VT.length ? VT.map(t => `<button class="vrow" data-open="${esc(t.id)}" data-q="${esc([t.name, t.owner_name, t.phone, t.business_type].join(' '))}">
        <span class="vr-m"><b>${esc(t.name)}</b><small>${esc(t.owner_name || '—')}${t.business_type ? ' · ' + esc(t.business_type) : ''}</small></span>
        <span class="vr-s">${subBadge(t)}<small>${t.plan === LIFE ? 'شراء كامل' : 'لحد <bdi dir="ltr">' + esc(t.ends_at) + '</bdi>'}</small></span>
        <svg class="vr-c" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
      </button>`).join('') : '<div class="card muted" style="text-align:center;padding:30px">ما في مشتركين لسا. اكبس «+ مشترك جديد».</div>'}</div>`;
  const T = id => VT.find(x => x.id === id);
  $('#vNew').onclick = () => tenantForm(null);
  if ($('#vQ')) $('#vQ').oninput = e => { const q = e.target.value.trim(); p.querySelectorAll('.vrow').forEach(r => { r.style.display = !q || r.dataset.q.includes(q) ? '' : 'none'; }); };
  const doAct = async b => {
    if (b.dataset.open) { const t = T(b.dataset.open); if (t) tenantSheet(t, doAct); return; }
    if (b.dataset.pend) { const t = VT.find(x => (x.devices || []).some(d => !d.approved)); if (t) devForm(t); return; }
    if (b.dataset.ext) {
      const t = T(b.dataset.ext), d = +b.dataset.d;
      if (!await ask(`تمدّد اشتراك «${t.name}» ${d === 365 ? 'سنة' : 'شهر'}؟`, 'مدّد')) return;
      try { const e2 = await DB.vExtend(t.id, d); toast('صار لحد ' + e2 + ' ✓'); pCompany(); } catch (err) { toast(err.message); }
    }
    if (b.dataset.st) {
      const t = T(b.dataset.st), v = b.dataset.v;
      if (v === 'paused' && !await ask(`توقف اشتراك «${t.name}»؟ النظام بيتسكّر عنده لحد ما تشغّله (بياناته بتضل محفوظة)`, 'وقّفه')) return;
      try { await DB.vStatus(t.id, v); toast('تمام ✓'); pCompany(); } catch (err) { toast(err.message); }
    }
    if (b.dataset.rq) { const r = REQ.find(x => x.id === b.dataset.rq); if (r) tenantForm(null, { name: r.business_name, business_type: r.business_type, owner_name: r.owner_name, phone: r.phone, owner_email: r.email, plan: r.plan, req: r.id }); return; }
    if (b.dataset.rqx) { if (!await ask('تحذف طلب الاشتراك؟', 'احذف')) return; try { await DB.vReqDone(b.dataset.rqx); pCompany(); } catch (err) { toast(err.message); } return; }
    if (b.dataset.ed) tenantForm(T(b.dataset.ed));
    if (b.dataset.acc) accForm(T(b.dataset.acc));
    if (b.dataset.dev) devForm(T(b.dataset.dev));
  };
  p.onclick = e => { const b = e.target.closest('button'); if (b) doAct(b); };
}
/* صفحة المشترك: كل تفاصيله وأزراره */
function tenantSheet(t, act) {
  const dv = t.devices || [], ok = dv.filter(d => d.approved).length;
  const acc = (t.users || []).filter(u => !u.vendor);
  const ph = String(t.phone || '').replace(/[^0-9+]/g, ''), wa = ph.replace(/^0/, '972');
  const row = (k, v) => `<div class="sum"><span class="muted">${k}</span><b>${v}</b></div>`;
  open(`<div class="tsh"><h2 style="margin:0 0 4px">${esc(t.name)}</h2><div class="row" style="gap:6px">${subBadge(t)}${t.business_type ? `<span class="badge">${esc(t.business_type)}</span>` : ''}</div></div>
    <div class="card" style="margin:14px 0 10px"><h2>صاحب المحل</h2>
      ${row('الاسم', esc(t.owner_name || '—'))}
      ${row('الجوال', ph ? '<bdi dir="ltr">' + esc(t.phone) + '</bdi>' : '—')}
      ${row('إيميل الدخول', acc.length ? '<bdi dir="ltr">' + esc(acc.map(u => u.email).join(', ')) + '</bdi>' : '<span style="color:var(--bad)">لسا ما إله حساب</span>')}
      ${ph ? `<div class="row" style="gap:8px;margin-top:10px"><a class="btn sm ghost" href="tel:${esc(ph)}" style="text-decoration:none">اتصل</a><a class="btn sm ghost" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener" style="text-decoration:none">واتساب</a></div>` : ''}
    </div>
    <div class="card" style="margin-bottom:10px"><h2>الاشتراك</h2>
      ${row('النظام', esc(planName(t.plan)))}
      ${+t.price ? row('السعر', esc(money(t.price)) + (t.plan === 'سنوي' ? ' بالسنة' : t.plan === LIFE ? '' : ' بالشهر')) : ''}
      ${row('من تاريخ', '<bdi dir="ltr">' + esc(t.starts_at) + '</bdi>')}
      ${t.plan === LIFE ? '' : row('لحد', '<bdi dir="ltr">' + esc(t.ends_at) + '</bdi>' + (t.days_left >= 0 ? ' <small class="muted">(ضايل ' + t.days_left + ' يوم)</small>' : ''))}
      ${row('الأجهزة', ok + ' من ' + t.max_devices)}
    </div>
    <div class="card" style="margin-bottom:10px"><h2>الشغل</h2>
      ${row('مبيعات آخر ٣٠ يوم', esc(money(t.sales30)) + ' <small class="muted">(' + (t.orders30 || 0) + ' فاتورة)</small>')}
      ${row('عدد الأصناف', esc(t.products || 0))}
      ${row('آخر بيعة', t.last_sale ? esc(fdate(t.last_sale)) : '—')}
      ${t.notes ? `<p class="muted" style="margin:8px 0 0">${esc(t.notes)}</p>` : ''}
    </div>
    <div class="tsh-a">
      ${t.plan === LIFE ? '' : `<button class="btn" data-ext="${esc(t.id)}" data-d="30">+ شهر</button><button class="btn ghost" data-ext="${esc(t.id)}" data-d="365">+ سنة</button>`}
      <button class="btn ghost" data-ed="${esc(t.id)}">تعديل البيانات</button>
      <button class="btn ghost" data-acc="${esc(t.id)}">الحساب وكلمة السر</button>
      <button class="btn ghost" data-dev="${esc(t.id)}">الأجهزة</button>
      <button class="btn ghost" data-st="${esc(t.id)}" data-v="${t.status === 'paused' ? 'active' : 'paused'}" style="${t.status === 'paused' ? '' : 'color:var(--bad)'}">${t.status === 'paused' ? 'شغّل الاشتراك' : 'وقّف الاشتراك'}</button>
    </div>
    <button class="btn ghost delb" data-del="${esc(t.id)}" style="width:100%;margin-top:14px">احذف المشترك</button>`, true);
  $('#mod').onclick = e => { const b = e.target.closest('button[data-ext],button[data-ed],button[data-acc],button[data-dev],button[data-st]'); if (b) act(b); if (e.target.closest('[data-del]')) delTenant(t); };
}
/* حذف مشترك نهائيًا: لازم يكتب اسم المحل عشان ما ينحذف بالغلط */
function delTenant(t) {
  open(`<h2 style="color:var(--bad)">حذف «${esc(t.name)}» نهائيًا</h2>
    <p>رح ينمسح المحل وكل بياناته: الأصناف، المبيعات، الديون، الشيكات، والحساب تبعه. <b>ما بيرجع.</b></p>
    <p class="muted" style="margin:0 0 8px">إذا بدّك توقّفه بس وتضل بياناته محفوظة، استعمل «وقّف الاشتراك» بداله.</p>
    <form id="dtf" class="grid1"><label>اكتب اسم المحل للتأكيد: <b>${esc(t.name)}</b><input name="n" autocomplete="off" required></label>
    <div class="row"><button class="btn" style="background:var(--bad)" disabled>احذف نهائيًا</button><button type="button" class="btn ghost" data-x>إلغاء</button></div></form>`);
  const f = $('#dtf'), btn = f.querySelector('.btn');
  f.n.oninput = () => { btn.disabled = f.n.value.trim() !== String(t.name).trim(); };
  f.onsubmit = async e => {
    e.preventDefault(); if (f.n.value.trim() !== String(t.name).trim()) return;
    btn.disabled = true; btn.textContent = 'عم نحذف…';
    try { await DB.vAdmin({ op: 'delete_tenant', tenant_id: t.id }); close(); toast('انحذف «' + t.name + '» ✓'); pCompany(); }
    catch (err) { btn.disabled = false; btn.textContent = 'احذف نهائيًا'; toast(err.message); }
  };
}
const TYPES = ['سوبرماركت', 'دخان وأراجيل', 'ملابس', 'أحذية', 'قطع سيارات', 'إكسسوارات', 'أدوات منزلية', 'خضار وفواكه', 'ملحمة', 'مخبز وحلويات', 'مطعم', 'صيدلية', 'مكتبة وقرطاسية', 'جوالات', 'مواد بناء'];
function tenantForm(t, pre) {
  const n = !t; t = t || { name: '', business_type: '', owner_name: '', owner_email: '', phone: '', plan: 'شهري', price: '', starts_at: today(), ends_at: '', max_devices: 1, notes: '', ...(pre || {}) };
  const in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  open(`<h2>${n ? 'مشترك جديد' : 'تعديل: ' + esc(t.name)}</h2><form id="tf" class="grid1">
    <b>صاحب المصلحة</b>
    <label>الاسم الرباعي<input name="owner_name" required autocomplete="off" placeholder="مثلًا: باسل محمد أحمد المشني" value="${esc(t.owner_name)}"></label>
    <div class="grid2"><label>رقم الجوال<input name="phone" type="tel" inputmode="tel" dir="ltr" required placeholder="05xxxxxxxx" value="${esc(t.phone)}"></label><label>الإيميل<input name="owner_email" type="email" dir="ltr" ${n ? 'required' : ''} autocomplete="off" value="${esc(t.owner_email)}"></label></div>
    <b>المصلحة</b>
    <div class="grid2"><label>اسم المصلحة<input name="name" required placeholder="مثلًا: دخان وأراجيل المشني" value="${esc(t.name)}"></label><label>نوع المصلحة<input name="business_type" list="btypes" required placeholder="اختار أو اكتب" value="${esc(t.business_type || '')}"><datalist id="btypes">${TYPES.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label></div>
    <b>البيع والسعر</b>
    <div class="grid2"><label>عدد الأجهزة (الأساس جهاز واحد)<input name="max_devices" type="number" min="1" max="20" value="${esc(t.max_devices)}"></label><span></span></div>
    <div class="grid2"><label>طريقة البيع<select name="plan" id="tfPlan"><option value="شهري" ${t.plan === 'شهري' ? 'selected' : ''}>اشتراك شهري</option><option value="سنوي" ${t.plan === 'سنوي' ? 'selected' : ''}>اشتراك سنوي</option><option value="${LIFE}" ${t.plan === LIFE ? 'selected' : ''}>شراء كامل للنظام</option></select></label><label><span id="tfPriceL">السعر (₪)</span><input name="price" type="number" step="0.01" min="0" placeholder="بنحطه بعدين" value="${esc(t.price || '')}"></label></div>
    <div class="grid2"><label>من تاريخ<input name="starts_at" type="date" value="${esc(t.starts_at)}"></label><label id="tfEnd">لحد تاريخ<input name="ends_at" type="date" value="${esc(t.plan === LIFE ? in30 : (t.ends_at || in30))}"></label></div>
    <p class="muted" id="tfLife" style="margin:0">شراء كامل: بيدفع مرة وحدة والنظام بيضل إله وما بيخلص.</p>
    ${n ? `<fieldset class="card" style="background:var(--soft);border:0"><b>حساب الدخول</b><p class="muted" style="margin:4px 0 8px">بيفوت بالإيميل اللي فوق. إذا تركت كلمة السر فاضية، بيوصله إيميل يختار فيه كلمة السر بنفسه.</p>
      <label>كلمة سر أولية (اختياري)${pwBox('pw', 'new-password').replace(' required', '')}</label></fieldset>` : ''}
    <label>ملاحظات<textarea name="notes" rows="2">${esc(t.notes)}</textarea></label>
    <div class="row"><button class="btn">${n ? 'ضيف المشترك' : 'احفظ'}</button><button type="button" class="btn ghost" data-x>إلغاء</button></div></form>`, true);
  const planUI = () => { const life = $('#tfPlan').value === LIFE; $('#tfEnd').style.display = life ? 'none' : ''; $('#tfLife').style.display = life ? '' : 'none'; $('#tfPriceL').textContent = life ? 'سعر الشراء، مرة وحدة (₪)' : $('#tfPlan').value === 'سنوي' ? 'السعر بالسنة (₪)' : 'السعر بالشهر (₪)'; };
  $('#tfPlan').onchange = planUI; planUI();
  $('#tf').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), btn = e.target.querySelector('.btn'); btn.disabled = true;
    const row = Object.fromEntries(['name', 'business_type', 'owner_name', 'phone', 'max_devices', 'plan', 'price', 'starts_at', 'ends_at', 'notes', 'owner_email'].map(k => [k, String(f.get(k) || '').trim()]));
    if (!n) row.id = t.id;
    try {
      const tid = await DB.vSave(row);
      if (n && row.owner_email) {
        try { const r = await DB.vAdmin({ op: 'add_user', tenant_id: tid, email: row.owner_email, password: String(f.get('pw') || '') }); toast(r.invited ? 'انضاف ✓ وبعتنا إيميل لصاحب المحل يختار كلمة السر' : 'انضاف ✓ والحساب جاهز'); }
        catch (err) { toast('المشترك انضاف، بس الحساب ما انعمل: ' + err.message); }
      } else toast('انحفظ ✓');
      if (n && pre && pre.req) { try { await DB.vReqDone(pre.req); } catch (e) {} }
      close(); pCompany();
    } catch (err) { btn.disabled = false; toast(err.message); }
  };
}
function accForm(t) {
  const acc = (t.users || []).filter(u => !u.vendor);
  open(`<h2>حساب ${esc(t.name)}</h2>
    ${acc.length ? acc.map(u => `<div class="sum" style="align-items:center;gap:8px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:10px 0"><b dir="ltr" style="flex:1;min-width:180px">${esc(u.email)}</b><button class="btn sm" data-pw="${esc(u.user_id)}" data-em="${esc(u.email)}">غيّر كلمة السر</button><button class="btn sm ghost" data-rs="${esc(u.email)}">ابعتله رابط يغيّرها هو</button><button class="btn sm ghost" data-rm="${esc(u.user_id)}">شيل الحساب</button></div>`).join('') : '<p class="muted">لسا ما إله حساب.</p>'}
    <form id="af" style="margin-top:12px"><b>${acc.length ? 'ضيف حساب ثاني لنفس المحل' : 'اعمل حساب لصاحب المحل'}</b>
      <label>الإيميل<input name="e" type="email" dir="ltr" required autocomplete="off" value="${acc.length ? '' : esc(t.owner_email || '')}"></label>
      <label>كلمة السر (إنت بتختارها)${pwBox('pw', 'new-password', 'minlength="8"').replace(' required', '')}</label>
      <p class="muted" style="margin:0">اكتب كلمة سر (٨ حروف أو أكتر) والحساب بيكون جاهز فورًا. إذا تركتها فاضية، بيوصله إيميل يختار فيه كلمة السر بنفسه.</p>
      <div class="row"><button class="btn">اعمل الحساب</button><button type="button" class="btn ghost" data-x>سكّر</button></div></form>`, true);
  $('#mod').onclick = async e => {
    const b = e.target.closest('[data-rs],[data-rm],[data-pw]'); if (!b) return;
    if (b.dataset.pw) { // إنت بتكتب كلمة السر الجديدة
      open(`<h2>كلمة سر جديدة</h2><p class="muted" dir="ltr" style="text-align:end">${esc(b.dataset.em)}</p><form id="pf"><label>كلمة السر الجديدة (٨ حروف أو أكتر)${pwBox('pw', 'new-password', 'minlength="8"')}</label><div class="row"><button class="btn">احفظ</button><button type="button" class="btn ghost" data-x>إلغاء</button></div></form>`);
      const uid = b.dataset.pw;
      $('#pf').onsubmit = async ev => { ev.preventDefault(); const bt = ev.target.querySelector('.btn'); bt.disabled = true; try { await DB.vAdmin({ op: 'set_password', user_id: uid, password: new FormData(ev.target).get('pw') }); toast('تغيّرت كلمة السر ✓'); close(); } catch (err) { bt.disabled = false; toast(err.message); } };
      return;
    }
    try {
      if (b.dataset.rs) { await DB.vAdmin({ op: 'reset', email: b.dataset.rs }); toast('بعتنا رابط على ' + b.dataset.rs + ' ✓'); }
      else if (await ask('تشيل هاد الحساب؟ ما عاد يقدر يفوت، وأجهزته بتنحذف. بيانات المحل بتضل.', 'شيله')) { await DB.vAdmin({ op: 'remove_user', user_id: b.dataset.rm }); toast('انشال ✓'); close(); pCompany(); }
    } catch (err) { toast(err.message); }
  };
  $('#af').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), btn = e.target.querySelector('.btn'); btn.disabled = true;
    try { const r = await DB.vAdmin({ op: 'add_user', tenant_id: t.id, email: String(f.get('e')).trim(), password: String(f.get('pw') || '') }); toast(r.invited ? 'انعمل ✓ وبعتنا إيميل يختار كلمة السر' : 'الحساب جاهز ✓'); close(); pCompany(); }
    catch (err) { btn.disabled = false; toast(err.message); }
  };
}
function devForm(t) {
  const L = t.devices || [];
  open(`<h2>أجهزة ${esc(t.name)}</h2><p class="muted">مسموحله ${+t.max_devices === 1 ? 'جهاز واحد بس' : t.max_devices + ' أجهزة'}. أي جهاز جديد بيستنّى لحد ما تفعّله، ولما تفعّله بيتسكّر القديم لحاله.</p>
    <div id="dl">${L.length ? L.map(d => `<div class="sum" style="border-bottom:1px solid var(--line);padding:10px 0;align-items:center;gap:8px;flex-wrap:wrap"><span style="flex:1;min-width:180px"><b dir="ltr" style="letter-spacing:2px">${esc(d.code)}</b> · ${esc(d.label || 'جهاز')}<br><small class="muted">${esc(d.email)} · آخر مرة ${esc(fdate(d.last_seen))}</small></span>${d.approved ? '<span class="badge" style="background:#d9f3e6;color:#13623f">مفعّل</span>' : '<span class="badge" style="background:#fde7c8;color:#8a4b00">بستنّى</span>'}<button class="btn sm ${d.approved ? 'ghost' : ''}" data-dv="${esc(d.id)}" data-ok="${d.approved ? '0' : '1'}">${d.approved ? 'وقّفه' : 'فعّله'}</button><button class="btn ghost sm" data-dv="${esc(d.id)}" data-ok="x">احذف</button></div>`).join('') : '<p class="muted">لسا ما فات من ولا جهاز.</p>'}</div>
    <div class="row" style="margin-top:12px"><button class="btn ghost" data-x>سكّر</button></div>`, true);
  $('#mod').onclick = async e => {
    const b = e.target.closest('[data-dv]'); if (!b) return;
    if (b.dataset.ok === 'x' && !await ask('تحذف هاد الجهاز؟ إذا رجع فات بيطلب تفعيل من جديد', 'احذف')) return;
    if (b.dataset.ok === '1') {
      const on = L.filter(d => d.approved && d.id !== b.dataset.dv);
      const mx = Math.max(1, +t.max_devices || 1);
      if (on.length >= mx) { const old = on.slice(mx - 1); if (!await ask('مسموحله ' + (mx === 1 ? 'جهاز واحد' : mx + ' أجهزة') + '. تفعيل هاد الجهاز بيسكّر ' + old.map(d => d.code + ' · ' + (d.label || 'جهاز')).join('، ') + '. نكمل؟', 'فعّله')) return; }
    }
    try { await DB.vDevice(b.dataset.dv, b.dataset.ok === 'x' ? null : b.dataset.ok === '1'); toast('تمام ✓'); VT = await DB.vTenants(); const t2 = VT.find(x => x.id === t.id); close(); if (t2) devForm(t2); if (S.tab === 'company') pCompany(); } catch (err) { toast(err.message); }
  };
}

/* ===== بدون نت: شريط الحالة ===== */
let NET = { offline: false, pending: 0, syncing: false };
function netDraw() {
  const b = document.getElementById('netBar'); if (!b) return;
  const { offline, pending, syncing } = NET;
  if (!offline && !pending) { b.className = 'netbar hide'; b.innerHTML = ''; return; }
  b.className = 'netbar ' + (offline ? 'off' : 'up');
  b.innerHTML = offline
    ? `<b>ما في نت</b> — كمّل شغلك عادي${pending ? `، و<b>${pending}</b> ${pending === 1 ? 'عملية بتستنّى' : 'عمليات بتستنّى'} ترتفع لحالها أول ما يرجع النت` : '، وكل إشي بيرتفع لحاله أول ما يرجع النت'}`
    : `${syncing ? 'عم نرفع' : 'بتستنّى ترفع'} <b>${pending}</b> ${pending === 1 ? 'عملية' : 'عمليات'} عملتها بدون نت…`;
}
if (DB.onStatus) DB.onStatus(st => { NET = st; netDraw(); });
async function checkKick() { if (!DB.LIVE || document.hidden || !S.acct) return; try { const u = await DB.user(); if (u && u.locked) render(); } catch (e) {} }
document.addEventListener('visibilitychange', checkKick); setInterval(checkKick, 60000);
window.onDBOnline = async () => { try { const u = await DB.user(); if (!u || u.offline) return; if (u.locked || u.expired || u.notAdmin) return render(); S.acct = u.acct || S.acct; await refresh(); await loadData(); showTab(true); } catch (e) {} };
window.onDBSynced = async n => { toast(`رفعنا ${n} ${n === 1 ? 'عملية' : 'عمليات'} عملتها بدون نت`); try { await refresh(); await loadData(); showTab(true); } catch (e) {} };

/* ===================== تشغيل ===================== */
function applyTheme() { /* لون اللوجو الأصلي للكل */ document.documentElement.style.setProperty('--c', '#981c24'); document.documentElement.style.setProperty('--c2', '#731319'); document.title = (S.set.business_name || '') + ' — الحسابات'; }
window.render = render;
async function refresh() { [S.set, S.shops, S.cats, S.prods] = await Promise.all([DB.settings(), DB.all('shops'), DB.all('categories'), DB.all('products')]); S.shops = S.shops.slice(0, 1); /* كل اشتراك إله محل واحد */ if (S.shops[0]) S.shop = S.shops[0].id; applyTheme(); }
(async () => {
  try { await DB.init(); try { S.shop = localStorage.getItem('shop_sel'); } catch (e) {} let u = null; try { u = await DB.user(); } catch (e) {} if (u && !u.notAdmin && !u.locked) { await refresh(); S.acct = u.acct || null; if (S.shops[0]) S.shop = S.shops[0].id; await seedPreset(); } render(); }
  catch (e) { document.body.innerHTML = '<div style="padding:40px;text-align:center;font:18px Plex,sans-serif">ما قدرنا نفتح النظام: ' + esc(e.message) + '</div>'; }
})();
}
