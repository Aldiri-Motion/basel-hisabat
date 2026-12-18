// طبقة البيانات: Supabase إذا في إعدادات، وإلا نسخة تجريبية محلية
window.DB = (() => {
  const CFG = window.STORE_CONFIG || {};
  const LIVE = !!(CFG.supabaseUrl && CFG.supabaseKey);
  const KEY = 'twoshops_demo_v1';
  const BUCKET = 'media';
  let sb = null, mem = null;

  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const ORDER = { shops: ['sort', true], categories: ['sort', true], products: ['name', true], orders: ['created_at', false], entries: ['day', false], customers: ['name', true], ledger: ['created_at', false], purchases: ['created_at', false], creditors: ['name', true], cred_ledger: ['created_at', false], cheques: ['due_date', true] };
  const r3 = n => Math.round((+n || 0) * 1000) / 1000;
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const dstr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  function load() {
    if (mem) return mem;
    try { const s = localStorage.getItem(KEY); if (s) mem = JSON.parse(s); } catch (e) {}
    if (!mem) { mem = seed(); save(); }
    ['creditors', 'cred_ledger', 'cheques'].forEach(k => { if (!Array.isArray(mem[k])) mem[k] = []; }); // جداول الدائنين والشيكات
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} }
  function chk(r) { if (r.error) throw new Error(r.error.message); return r.data; }

  async function init() {
    if (!LIVE) return;
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
      s.onload = res; s.onerror = () => rej(new Error('ما قدرنا نتصل بالسيرفر، تأكد من الإنترنت'));
      document.head.appendChild(s);
    });
    RECOVERY = /type=(recovery|invite)/.test(location.hash); // رابط نسيت كلمة السر أو دعوة مشترك جديد
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { global: { headers: { 'x-device-id': DEVICE } } });
    sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') { RECOVERY = true; if (window.render) window.render(); } });
  }
  let RECOVERY = false;
  // بصمة الجهاز: النظام ما بيفتح إلا على جهاز مفعّل
  const DEVICE = (() => { const k = 'bayya3_device'; let v = null; try { v = localStorage.getItem(k); } catch (e) {} if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)); try { localStorage.setItem(k, v); } catch (e) {} } return v; })();
  const devLabel = () => { const u = navigator.userAgent; const os = /Android/.test(u) ? 'أندرويد' : /iPhone|iPad/.test(u) ? 'آيفون' : /Windows/.test(u) ? 'ويندوز' : /Mac/.test(u) ? 'ماك' : 'جهاز'; return (window.SunmiPOS ? 'جهاز الكاشير' : os) + (window.matchMedia && matchMedia('(display-mode: standalone)').matches ? ' · تطبيق' : ' · متصفح'); };

  async function shrink(file, max = 700) {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    return new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
  }
  const toDataURL = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

  function localPos(p) {
    const d = load();
    if (!p.shop_id) throw new Error('اختار المحل');
    if (!p.items || !p.items.length) throw new Error('الفاتورة فاضية');
    if (p.method === 'debt' && !p.customer_id) throw new Error('اختار الزبون اللي بدو ياخد دين');
    let sub = 0; const items = [];
    for (const it of p.items) {
      const pr = d.products.find(x => x.id === it.product_id && x.shop_id === p.shop_id); if (!pr) throw new Error('صنف مش من هاد المحل');
      const q = Math.max(0.001, r3(it.qty));
      pr.stock = r3(pr.stock - q); sub += pr.price * q;
      items.push({ product_id: pr.id, name: pr.name, unit: pr.unit, price: pr.price, cost: pr.cost, qty: q });
    }
    sub = r2(sub);
    const disc = Math.min(sub, Math.max(0, +p.discount || 0)), total = r2(sub - disc);
    const cu = p.customer_id ? d.customers.find(c => c.id === p.customer_id) : null;
    d.seq = (d.seq || 1000) + 1;
    const when = (p.day && p.day !== dstr(new Date())) ? new Date(p.day + 'T20:00:00').toISOString() : new Date().toISOString();
    const o = { id: uid(), shop_id: p.shop_id, number: d.seq, created_at: when, source: p.source || 'pos', customer_name: cu ? cu.name : 'زبون المحل', phone: cu ? cu.phone : '',
      items, subtotal: sub, discount: disc, total, pay_method: p.method === 'debt' ? 'debt' : p.method === 'card' ? 'card' : 'cash', customer_id: cu ? cu.id : null, status: 'done' };
    d.orders.push(o);
    if (o.pay_method === 'debt') d.ledger.push({ id: uid(), customer_id: cu.id, kind: 'debt', amount: total, note: 'فاتورة #' + o.number, created_at: o.created_at });
    save(); return o;
  }
  function localPurchase(p) {
    const d = load(); let total = 0; const items = [];
    if (!p.shop_id) throw new Error('اختار المحل');
    for (const it of (p.items || [])) {
      const pr = d.products.find(x => x.id === it.product_id && x.shop_id === p.shop_id); if (!pr) continue;
      const q = r3(it.qty), c = +it.cost || 0; if (q <= 0) continue;
      pr.stock = r3(pr.stock + q); if (c > 0) pr.cost = c; total += q * c;
      items.push({ product_id: pr.id, name: pr.name, unit: pr.unit, qty: q, cost: c });
    }
    const row = { id: uid(), shop_id: p.shop_id, supplier: (p.supplier || '').trim(), items, total: r2(total), paid: r2(+p.paid || 0), note: p.note || '', created_at: new Date().toISOString() };
    if (!row.supplier) throw new Error('اكتب اسم المورد');
    d.purchases.push(row); save(); return row;
  }
  function localCancel(id) {
    const d = load(), o = d.orders.find(x => x.id === id);
    if (!o || o.status === 'cancelled') return;
    o.items.forEach(i => { const p = d.products.find(x => x.id === i.product_id); if (p) p.stock = r3(p.stock + i.qty); });
    if (o.pay_method === 'debt') d.ledger = d.ledger.filter(l => !(l.customer_id === o.customer_id && l.note === 'فاتورة #' + o.number));
    o.status = 'cancelled'; save();
  }

  return {
    LIVE, init,
    async all(t) {
      const [c, a] = ORDER[t];
      if (LIVE) return chk(await sb.from(t).select('*').order(c, { ascending: a }));
      return load()[t].slice().sort((x, y) => String(x[c]).localeCompare(String(y[c]), 'ar', { numeric: true }) * (a ? 1 : -1));
    },
    async add(t, row) {
      if (LIVE) return chk(await sb.from(t).insert(row).select().single());
      const r = { id: uid(), created_at: new Date().toISOString(), ...row };
      load()[t].push(r); save(); return r;
    },
    async put(t, id, patch) {
      if (LIVE) return chk(await sb.from(t).update(patch).eq('id', id).select().single());
      const r = load()[t].find(x => x.id === id); Object.assign(r, patch); save(); return r;
    },
    async del(t, id) {
      if (LIVE) { chk(await sb.from(t).delete().eq('id', id)); return; }
      const d = load(); d[t] = d[t].filter(x => x.id !== id); save();
    },
    async settings() {
      if (LIVE) return chk(await sb.from('settings').select('*').limit(1).maybeSingle()) || {}; // كل مشترك بيشوف إعداداته بس
      return load().settings;
    },
    async saveSettings(p) {
      if (LIVE) return chk(await sb.from('settings').update(p).not('id', 'is', null).select().single());
      Object.assign(load().settings, p); save(); return load().settings;
    },
    async posSale(p) { if (LIVE) return chk(await sb.rpc('pos_sale', { p })); return localPos(p); },
    async cancelSale(id) { if (LIVE) return chk(await sb.rpc('cancel_sale', { oid: id })); return localCancel(id); },
    async purchase(p) { if (LIVE) return chk(await sb.rpc('add_purchase', { p })); return localPurchase(p); },
    async upload(file) {
      const blob = await shrink(file);
      if (!LIVE) return toDataURL(blob);
      const path = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      chk(await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }));
      return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    },
    async user() {
      if (!LIVE) return { demo: true };
      const { data } = await sb.auth.getSession();
      if (!data.session) return null;
      const email = data.session.user.email;
      const acct = chk(await sb.rpc('my_account')) || {};
      const dv = chk(await sb.rpc('device_hello', { lbl: devLabel() })) || {};
      // صاحب بيّاع: إذا ما إله محل بيشوف لوحة الشركة بس
      if (acct.vendor) return Object.assign(data.session.user, { vendor: true, acct, company: !acct.tenant || !acct.active });
      if (!acct.tenant) return { notAdmin: true, email };
      if (!acct.active) return { expired: true, acct, email };
      if (!dv.ok) return { locked: true, code: dv.code || '', email };
      const ok = chk(await sb.rpc('is_admin'));
      return ok ? Object.assign(data.session.user, { vendor: false, acct }) : { notAdmin: true, email };
    },
    async login(email, password) { chk(await sb.auth.signInWithPassword({ email, password })); },
    async logout() { if (LIVE) await sb.auth.signOut(); },
    async devices() { return chk(await sb.rpc('device_list')) || []; },
    async deviceSet(id, ok) { chk(await sb.rpc('device_set', { did: id, ok })); },
    // لوحة الشركة (صاحب بيّاع)
    async vTenants() { return chk(await sb.rpc('v_tenants')) || []; },
    async vSave(p) { return chk(await sb.rpc('v_tenant_save', { p })); },
    async vExtend(tid, days) { return chk(await sb.rpc('v_tenant_extend', { tid, days })); },
    async vStatus(tid, st) { chk(await sb.rpc('v_tenant_status', { tid, st })); },
    async vDevice(did, ok) { chk(await sb.rpc('v_device_set', { did, ok })); },
    // قراءة الشيك بالذكاء الاصطناعي (على السيرفر)
    async readChequeAI(front, back) {
      const { data, error } = await sb.functions.invoke('cheque', { body: { front, back } });
      if (error) { let m = error.message; try { const j = await error.context.json(); m = j.error || m; } catch (e) {} throw new Error(m); }
      return data && data.data;
    },
    async vAdmin(body) {
      const { data, error } = await sb.functions.invoke('admin', { body });
      if (error) { let m = error.message; try { const j = await error.context.json(); m = j.error || m; } catch (e) {} throw new Error(m); }
      return data;
    },
    // إشعارات حتى لو التطبيق مسكّر
    pushUrl: (CFG.supabaseUrl || '') + '/functions/v1/push',
    async pushKey() { const r = await fetch(this.pushUrl + '?op=key'); const j = await r.json(); if (!j.key) throw new Error('key'); return j.key; },
    async pushSave(s) { chk(await sb.rpc('push_save', { s })); },
    async pushRemove(ep) { chk(await sb.rpc('push_remove', { ep })); },
    async pushTest(ep) { const r = await fetch(this.pushUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'test', endpoint: ep }) }); return r.json(); },
    isRecovery() { return LIVE && RECOVERY; },
    async forgot(email) { if (!LIVE) throw new Error('بالنسخة التجريبية ما في كلمة سر'); chk(await sb.auth.resetPasswordForEmail(email, location.protocol.startsWith('http') ? { redirectTo: location.origin + location.pathname } : {})); },
    async verifyCode(email, token) { chk(await sb.auth.verifyOtp({ email, token, type: 'recovery' })); },
    async setPassword(password) { chk(await sb.auth.updateUser({ password })); RECOVERY = false; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} },
    resetDemo() { if (!LIVE) { mem = seed(); save(); } }
  };

  // ===== بيانات تجريبية =====
  function art(type, col, bg, label) {
    const S = {
      carton: `<path d="M70 60 L100 38 L130 60 L130 168 L70 168Z" fill="${col}"/><path d="M70 60 L130 60 L130 168 L70 168Z" fill="#fff" opacity=".85"/><rect x="70" y="96" width="60" height="36" fill="${col}"/><path d="M85 38 L115 38 L100 30Z" fill="${col}"/>`,
      jar: `<rect x="62" y="78" width="76" height="90" rx="14" fill="#fff"/><rect x="58" y="62" width="84" height="22" rx="6" fill="${col}"/><rect x="62" y="108" width="76" height="34" fill="${col}" opacity=".85"/>`,
      bag: `<path d="M60 58 Q100 44 140 58 L150 168 Q100 178 50 168Z" fill="${col}"/><path d="M62 58 Q100 46 138 58 L136 72 Q100 62 64 72Z" fill="#000" opacity=".12"/><rect x="72" y="100" width="56" height="34" rx="8" fill="#fff" opacity=".9"/>`,
      bottle: `<rect x="88" y="26" width="24" height="18" rx="4" fill="${col}"/><path d="M86 44 L114 44 L124 72 L124 168 L76 168 L76 72Z" fill="${col}" opacity=".9"/><rect x="76" y="100" width="48" height="36" fill="#fff" opacity=".85"/>`,
      box: `<path d="M56 64 L140 64 L148 168 L52 168Z" fill="${col}"/><path d="M56 64 L100 48 L144 64Z" fill="#000" opacity=".1"/><rect x="66" y="98" width="68" height="40" rx="6" fill="#fff" opacity=".9"/>`,
      pack: `<rect x="66" y="46" width="68" height="122" rx="6" fill="#fff"/><rect x="66" y="46" width="68" height="40" rx="6" fill="${col}"/><rect x="74" y="118" width="52" height="30" rx="4" fill="#ddd"/>`,
      round: `<circle cx="100" cy="112" r="50" fill="${col}"/><path d="M92 64 Q100 54 112 60 Q104 66 100 66Z" fill="#3f8a3a"/><ellipse cx="84" cy="96" rx="12" ry="8" fill="#fff" opacity=".35"/>`,
      long: `<ellipse cx="100" cy="112" rx="26" ry="62" fill="${col}" transform="rotate(30 100 112)"/><ellipse cx="88" cy="90" rx="5" ry="16" fill="#fff" opacity=".3" transform="rotate(30 100 112)"/>`
    };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="${bg}"/><ellipse cx="100" cy="176" rx="58" ry="7" fill="#000" opacity=".08"/>${S[type]}${label ? `<text x="100" y="${type === 'pack' ? 140 : 124}" font-family="Tahoma,sans-serif" font-size="13" font-weight="700" text-anchor="middle" fill="#333">${label}</text>` : ''}</svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }
  function seed() {
    const now = Date.now(), day = 864e5;
    const iso = (n, h = 0) => new Date(now - n * day - h * 36e5).toISOString();
    const ds = n => { const d = new Date(now + n * day); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const shops = [{ id: uid(), name: 'السوبر ماركت', sort: 1, created_at: iso(90) }, { id: uid(), name: 'محل الدخان', sort: 2, created_at: iso(90) }];
    const [SM, TB] = [shops[0].id, shops[1].id];
    const cats = [[SM, 'مواد غذائية'], [SM, 'ألبان وأجبان'], [SM, 'خضار وفواكه'], [SM, 'مشروبات'], [SM, 'منظفات'], [TB, 'سجائر'], [TB, 'معسل'], [TB, 'فحم ولوازم أرجيلة']]
      .map(([shop_id, name], i) => ({ id: uid(), shop_id, name, sort: i + 1, created_at: iso(60) }));
    const C = n => cats.find(c => c.name === n).id;
    const prods = [
      [SM, 'حليب طازج ١ لتر', 'ألبان وأجبان', 'حبة', 7, 5.5, 24, '7290000000011', 5, 'carton', '#2f7fd1', '#e7f1fb', 'حليب'],
      [SM, 'لبنة ٥٠٠ غرام', 'ألبان وأجبان', 'علبة', 12, 9, 10, '7290000000028', 12, 'jar', '#2fa37a', '#e6f5ef', 'لبنة'],
      [SM, 'أرز ٥ كيلو', 'مواد غذائية', 'كيس', 35, 27, 15, '7290000000035', 300, 'bag', '#d9a441', '#fbf3e1', 'أرز'],
      [SM, 'سكر', 'مواد غذائية', 'كيلو', 5, 3.8, 40, '', null, 'bag', '#b8b8b8', '#f2f2f2', 'سكر'],
      [SM, 'زيت زيتون ١ لتر', 'مواد غذائية', 'حبة', 35, 28, 12, '7290000000042', 400, 'bottle', '#6d8b2e', '#eef3e1', 'زيت'],
      [SM, 'مشروب غازي ١.٥ لتر', 'مشروبات', 'حبة', 6, 4.2, 30, '7290000000059', 120, 'bottle', '#c8323a', '#fbe7e8', ''],
      [SM, 'مياه معدنية (٦ حبات)', 'مشروبات', 'كرتونة', 10, 7, 20, '7290000000066', 200, 'box', '#3aa0d8', '#e5f4fb', 'مياه'],
      [SM, 'مسحوق غسيل ٣ كيلو', 'منظفات', 'حبة', 38, 29, 12, '7290000000073', null, 'box', '#7a4fc9', '#efe9fa', 'غسيل'],
      [SM, 'بندورة', 'خضار وفواكه', 'كيلو', 4, 2.5, 25, '', 4, 'round', '#e0412f', '#fdebe7', ''],
      [SM, 'خيار', 'خضار وفواكه', 'كيلو', 4, 2.6, 18, '', 5, 'long', '#4f9a3a', '#ebf5e6', ''],
      [TB, 'مالبورو أحمر (علبة)', 'سجائر', 'علبة', 25, 22, 60, '7290000000080', null, 'pack', '#c8102e', '#fbe9ea', ''],
      [TB, 'ونستون أزرق (علبة)', 'سجائر', 'علبة', 22, 19.5, 40, '7290000000103', null, 'pack', '#2f5d8a', '#e6edf5', ''],
      [TB, 'مالبورو أحمر (كروز)', 'سجائر', 'كرتونة', 245, 218, 6, '7290000000110', null, 'box', '#555', '#eeeeee', 'كروز'],
      [TB, 'معسل نخلة تفاحتين ٢٥٠ غ', 'معسل', 'علبة', 30, 24, 3, '7290000000097', null, 'pack', '#8a5a2b', '#f3ece4', ''],
      [TB, 'معسل الفاخر نعنع ٢٥٠ غ', 'معسل', 'علبة', 30, 24, 14, '7290000000127', null, 'pack', '#2f9a6a', '#e5f4ec', ''],
      [TB, 'فحم أرجيلة ١ كيلو', 'فحم ولوازم أرجيلة', 'كيس', 18, 12, 20, '', null, 'bag', '#333', '#ececec', 'فحم'],
      [TB, 'ولاعة', 'فحم ولوازم أرجيلة', 'حبة', 3, 1.5, 80, '7290000000134', null, 'bottle', '#e07a2f', '#fbeee3', '']
    ].map(([shop_id, name, cat, unit, price, cost, stock, barcode, exp, t, col, bg, lb], i) => ({
      id: uid(), shop_id, name, category_id: C(cat), unit, price, cost, stock, barcode, expiry: exp == null ? null : ds(exp), active: true,
      images: [art(t, col, bg, lb)], created_at: iso(30 - i)
    }));
    const P = n => prods.find(p => p.name === n);
    const customers = [[SM, 'أبو أحمد', '0599334455'], [SM, 'أم خالد', '0568112233'], [TB, 'محمود الطيطي', '0597665544'], [TB, 'سامر', '0592001100']].map(([shop_id, name, phone]) => ({ id: uid(), shop_id, name, phone, created_at: iso(40) }));
    const CU = n => customers.find(c => c.name === n);
    let seq = 1000; const orders = [], ledger = [];
    const sale = (shop_id, ago, h, lines, cu, disc = 0) => {
      const items = lines.map(([n, q]) => { const p = P(n); return { product_id: p.id, name: p.name, unit: p.unit, price: p.price, cost: p.cost, qty: q }; });
      const sub = r2(items.reduce((s, x) => s + x.price * x.qty, 0));
      const o = { id: uid(), shop_id, number: ++seq, created_at: iso(ago, h), customer_name: cu ? cu.name : 'زبون المحل', phone: cu ? cu.phone : '', items, subtotal: sub, discount: disc, total: r2(sub - disc), pay_method: cu ? 'debt' : 'cash', customer_id: cu ? cu.id : null, status: 'done' };
      orders.push(o); if (cu) ledger.push({ id: uid(), customer_id: cu.id, kind: 'debt', amount: o.total, note: 'فاتورة #' + o.number, created_at: o.created_at });
    };
    for (let d = 12; d >= 0; d--) {
      sale(SM, d, 9, [['خبز', 0], ['حليب طازج ١ لتر', 2], ['لبنة ٥٠٠ غرام', 1]].filter(x => P(x[0])));
      sale(SM, d, 6, [['أرز ٥ كيلو', d % 3 ? 0 : 1], ['سكر', 2], ['بندورة', 1.5], ['مشروب غازي ١.٥ لتر', 2]].filter(x => x[1] > 0));
      sale(SM, d, 3, [['زيت زيتون ١ لتر', 1], ['مياه معدنية (٦ حبات)', 2], ['خيار', 2], ['حليب طازج ١ لتر', 3]]);
      sale(SM, d, 1, [['مسحوق غسيل ٣ كيلو', d % 2], ['لبنة ٥٠٠ غرام', 2], ['أرز ٥ كيلو', 1], ['مشروب غازي ١.٥ لتر', 3]].filter(x => x[1] > 0));
      sale(TB, d, 8, [['مالبورو أحمر (علبة)', 3 + (d % 4)], ['ولاعة', 2]]);
      sale(TB, d, 4, [['معسل الفاخر نعنع ٢٥٠ غ', 1 + (d % 2)], ['فحم أرجيلة ١ كيلو', 1], ['ونستون أزرق (علبة)', 2]]);
      if (d % 4 === 0) sale(TB, d, 2, [['مالبورو أحمر (كروز)', 1]]);
    }
    sale(SM, 6, 5, [['حليب طازج ١ لتر', 2], ['زيت زيتون ١ لتر', 1]], CU('أبو أحمد'));
    sale(SM, 2, 3, [['بندورة', 2.5], ['خيار', 1.5]], CU('أم خالد'));
    sale(TB, 3, 3, [['مالبورو أحمر (علبة)', 4]], CU('محمود الطيطي'));
    sale(TB, 1, 3, [['معسل نخلة تفاحتين ٢٥٠ غ', 2], ['فحم أرجيلة ١ كيلو', 1]], CU('سامر'));
    ledger.push({ id: uid(), customer_id: CU('أبو أحمد').id, kind: 'debt', amount: 95, note: 'دين قديم', created_at: iso(20) });
    ledger.push({ id: uid(), customer_id: CU('أبو أحمد').id, kind: 'payment', amount: 50, note: 'دفعة', created_at: iso(1, 2) });
    ledger.push({ id: uid(), customer_id: CU('محمود الطيطي').id, kind: 'payment', amount: 60, note: 'دفعة', created_at: iso(0, 1) });
    const purchases = [
      { id: uid(), shop_id: SM, supplier: 'شركة الألبان', items: [{ product_id: P('حليب طازج ١ لتر').id, name: 'حليب طازج ١ لتر', unit: 'حبة', qty: 24, cost: 5.5 }, { product_id: P('لبنة ٥٠٠ غرام').id, name: 'لبنة ٥٠٠ غرام', unit: 'علبة', qty: 12, cost: 9 }], total: 240, paid: 140, note: '', created_at: iso(7) },
      { id: uid(), shop_id: SM, supplier: 'موزع المشروبات', items: [{ product_id: P('مشروب غازي ١.٥ لتر').id, name: 'مشروب غازي ١.٥ لتر', unit: 'حبة', qty: 36, cost: 4.2 }], total: 151.2, paid: 151.2, note: '', created_at: iso(5) },
      { id: uid(), shop_id: TB, supplier: 'موزع الدخان', items: [{ product_id: P('مالبورو أحمر (علبة)').id, name: 'مالبورو أحمر (علبة)', unit: 'علبة', qty: 50, cost: 22 }, { product_id: P('معسل الفاخر نعنع ٢٥٠ غ').id, name: 'معسل الفاخر نعنع ٢٥٠ غ', unit: 'علبة', qty: 10, cost: 24 }], total: 1340, paid: 1000, note: '', created_at: iso(8) }
    ];
    const entries = [
      { id: uid(), shop_id: SM, dir: 'out', kind: 'كهرباء ومي', title: 'فاتورة كهرباء', amount: 180, day: ds(-6), created_at: iso(6) },
      { id: uid(), shop_id: SM, dir: 'out', kind: 'تغليف وأكياس', title: 'أكياس', amount: 45, day: ds(-3), created_at: iso(3) },
      { id: uid(), shop_id: TB, dir: 'out', kind: 'إيجار', title: 'إيجار المحل', amount: 900, day: ds(-5), created_at: iso(5) },
      { id: uid(), shop_id: TB, dir: 'out', kind: 'سحب صاحب المحل', title: 'مصروف البيت', amount: 200, day: ds(-2), created_at: iso(2) },
      { id: uid(), shop_id: SM, dir: 'in', kind: 'دخل ثاني', title: 'شحن رصيد جوالات', amount: 60, day: ds(-1), created_at: iso(1) }
    ];
    return {
      settings: { id: 1, business_name: 'باسل المشني', color: '#981c24', whatsapp: '0599000000', currency: '₪' },
      shops, categories: cats, products: prods, orders, entries, customers, ledger, purchases, seq
    };
  }
})();
