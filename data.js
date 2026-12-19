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

  /* ===== البيع بدون نت =====
     كل إشي بيجي من السيرفر بنحفظ نسخة منه على الجهاز. إذا ما في نت: بنقرأ من النسخة،
     والعمليات (بيع، ديون، أصناف…) بتنحفظ بطابور على الجهاز وبترتفع لحالها أول ما يرجع النت */
  const RECENT = { orders: 'created_at', entries: 'day', purchases: 'created_at' }, FULL = new Set(); // الجداول اللي بتكبر مع الوقت
  const OUTK = 'bayya3_outbox', CK = t => 'bayya3_c_' + t, UK = 'bayya3_user';
  const isNet = e => !navigator.onLine || /failed to fetch|networkerror|load failed|network request|fetch failed|err_internet|timed? ?out/i.test(String(e && e.message || e));
  const cGet = t => { try { return JSON.parse(localStorage.getItem(CK(t)) || 'null'); } catch (e) { return null; } };
  const cSet = (t, v) => { try { localStorage.setItem(CK(t), JSON.stringify(v)); } catch (e) {} };
  const outbox = () => { try { return JSON.parse(localStorage.getItem(OUTK) || '[]'); } catch (e) { return []; } };
  const outSave = L => { try { localStorage.setItem(OUTK, JSON.stringify(L)); } catch (e) {} status(); };
  const queue = o => outSave([...outbox(), { ...o, at: new Date().toISOString() }]);
  let OFF = false, SYNCING = false; const LST = [];
  function status() { const st = { offline: OFF || !navigator.onLine, pending: outbox().length, syncing: SYNCING }; LST.forEach(f => { try { f(st); } catch (e) {} }); }
  // القراءة ما بتستنّى السيرفر أكتر من هيك: إذا النت بطيء بنفتح من النسخة اللي عالجهاز وبنكمّل نحاول من ورا
  const TO = (p, ms) => ms ? Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timed out')), ms))]) : p;
  let PROBE = null;
  function probe() {
    if (PROBE || !sb) return;
    PROBE = setTimeout(async () => {
      PROBE = null;
      if (!navigator.onLine) return probe();
      try { chk(await TO(sb.from('settings').select('id').limit(1), 8000)); OFF = false; status(); if (window.onDBOnline) window.onDBOnline(); } catch (e) { probe(); }
    }, 8000);
  }
  async function online(fn, offFn, ms) {
    if (navigator.onLine) { try { const r = await TO(fn(), ms); if (OFF) { OFF = false; status(); } return r; } catch (e) { if (!isNet(e)) throw e; } }
    OFF = true; probe(); const r = offFn(); status(); return r;
  }
  const cMut = (t, f) => { const L = cGet(t) || []; const r = f(L); cSet(t, L); return r; };
  async function sync() {
    if (!LIVE || SYNCING || !navigator.onLine || !outbox().length) return 0;
    SYNCING = true; status(); let done = 0;
    try {
      while (outbox().length) {
        const o = outbox()[0];
        try {
          if (o.op === 'add') chk(await sb.from(o.t).insert(o.row));
          else if (o.op === 'put') chk(await sb.from(o.t).update(o.patch).eq('id', o.id));
          else if (o.op === 'del') chk(await sb.from(o.t).delete().eq('id', o.id));
          else if (o.op === 'rpc') chk(await sb.rpc(o.fn, o.args));
          else if (o.op === 'settings') chk(await sb.from('settings').update(o.patch).not('id', 'is', null));
        } catch (e) {
          if (isNet(e)) { OFF = true; break; }
          if (!/duplicate key/i.test(e.message)) { try { const F = JSON.parse(localStorage.getItem(OUTK + '_failed') || '[]'); F.push({ ...o, err: e.message }); localStorage.setItem(OUTK + '_failed', JSON.stringify(F)); } catch (x) {} }
        }
        const L = outbox(); if (L.length && L[0].at === o.at && L[0].op === o.op) L.shift(); outSave(L); done++;
      }
    } finally { SYNCING = false; if (done && navigator.onLine) OFF = false; status(); }
    return done;
  }

  async function init() {
    if (!LIVE) return;
    const load1 = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(); }; document.head.appendChild(s); });
    // من نفس الموقع أول (بيشتغل بدون نت)، وإذا مش موجود من jsdelivr
    try { await load1('supabase.min.js'); } catch (e) { try { await load1('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js'); } catch (e2) { throw new Error('ما قدرنا نتصل بالسيرفر، تأكد من الإنترنت'); } }
    window.addEventListener('online', () => { sync().then(n => { if (n && window.onDBSynced) window.onDBSynced(n); }); status(); });
    window.addEventListener('offline', () => { OFF = true; status(); });
    setInterval(() => { if (outbox().length && navigator.onLine) sync().then(n => { if (n && window.onDBSynced) window.onDBSynced(n); }); }, 30000);
    RECOVERY = /type=(recovery|invite)/.test(location.hash); // رابط نسيت كلمة السر أو دعوة مشترك جديد
    sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { global: { headers: { 'x-device-id': DEVICE } }, auth: { lock: async (name, ms, fn) => await fn() } });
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

  // سطر بيعة: عادي، فرط (بالحبة من الباكيت)، أو بالمبلغ (بعشرة شيكل). take = قديش بينقص من المخزون
  const r6 = n => Math.round((+n || 0) * 1e6) / 1e6;
  function saleLine(pr, it) {
    if (it.mode === 'loose') {
      const lo = (pr.extra || {}).loose || {}, pn = +lo.n, lp = +lo.price;
      if (!(pn > 1) || !(lp > 0)) throw new Error('الصنف «' + pr.name + '» ما إله بيع فرط');
      const q = Math.max(1, Math.round(+it.qty || 1));
      return { take: q / pn, sub: lp * q, line: { product_id: pr.id, name: pr.name, unit: lo.u || 'حبة', price: lp, cost: Math.round(pr.cost / pn * 1e4) / 1e4, qty: q, pn } };
    }
    if (it.mode === 'amount') {
      const a = r2(+it.amount || 0); if (a <= 0) throw new Error('اكتب المبلغ'); if (!(+pr.price > 0)) throw new Error('الصنف «' + pr.name + '» ما إله سعر');
      const q = r6(a / pr.price);
      return { take: q, sub: a, line: { product_id: pr.id, name: pr.name, unit: pr.unit, price: pr.price, cost: pr.cost, qty: q, amt: a } };
    }
    const q = Math.max(0.001, r3(it.qty));
    return { take: q, sub: pr.price * q, line: { product_id: pr.id, name: pr.name, unit: pr.unit, price: pr.price, cost: pr.cost, qty: q } };
  }
  const takeOf = i => (+i.qty || 0) / (+i.pn || 1);
  function localPos(p) {
    const d = load();
    if (!p.shop_id) throw new Error('اختار المحل');
    if (!p.items || !p.items.length) throw new Error('الفاتورة فاضية');
    if (p.method === 'debt' && !p.customer_id) throw new Error('اختار الزبون اللي بدو ياخد دين');
    let sub = 0; const items = [];
    for (const it of p.items) {
      const pr = d.products.find(x => x.id === it.product_id && x.shop_id === p.shop_id); if (!pr) throw new Error('صنف مش من هاد المحل');
      const L = saleLine(pr, it); pr.stock = r6(pr.stock - L.take); sub += L.sub; items.push(L.line);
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
  function offPos(p) { // بيعة بدون نت: من نسخة الأصناف اللي عالجهاز
    if (!p.items || !p.items.length) throw new Error('الفاتورة فاضية');
    const prods = cGet('products') || [], custs = cGet('customers') || [];
    let sub = 0; const items = [];
    for (const it of p.items) { const pr = prods.find(x => x.id === it.product_id); if (!pr) throw new Error('صنف مش موجود'); const L = saleLine(pr, it); pr.stock = r6(+pr.stock - L.take); sub += L.sub; items.push(L.line); }
    cSet('products', prods); sub = r2(sub);
    const disc = Math.min(sub, Math.max(0, +p.discount || 0)), total = r2(sub - disc), cu = p.customer_id ? custs.find(c => c.id === p.customer_id) : null;
    const meth = p.method === 'debt' ? 'debt' : p.method === 'card' ? 'card' : 'cash';
    if (meth === 'debt' && !cu) throw new Error('اختار الزبون اللي بدو ياخد دين');
    const o = { id: uid(), shop_id: p.shop_id, number: 'بدون نت', created_at: new Date().toISOString(), source: p.source || 'pos', customer_name: cu ? cu.name : 'زبون المحل', phone: cu ? cu.phone : '', items, subtotal: sub, discount: disc, total, pay_method: meth, customer_id: cu ? cu.id : null, status: 'done', _off: true };
    cMut('orders', L => L.unshift(o));
    if (meth === 'debt') cMut('ledger', L => L.unshift({ id: 'off-' + o.id, customer_id: cu.id, kind: 'debt', amount: total, note: 'فاتورة (بدون نت)', created_at: o.created_at, _off: true }));
    queue({ op: 'rpc', fn: 'pos_sale', args: { p: { ...p, day: p.day || dstr(new Date()) } }, local: o.id });
    return o;
  }
  function offUndo(id, drop) { // إلغاء بيعة على النسخة اللي عالجهاز
    const orders = cGet('orders') || [], o = orders.find(x => x.id === id); if (!o) return;
    const prods = cGet('products') || []; o.items.forEach(i => { const pr = prods.find(x => x.id === i.product_id); if (pr) pr.stock = r6(+pr.stock + takeOf(i)); }); cSet('products', prods);
    if (drop) cSet('orders', orders.filter(x => x.id !== id)); else { o.status = 'cancelled'; cSet('orders', orders); }
    cMut('ledger', L => { const i = L.findIndex(l => l.id === 'off-' + id || (o.pay_method === 'debt' && l.customer_id === o.customer_id && l.note === 'فاتورة #' + o.number)); if (i >= 0) L.splice(i, 1); });
  }
  function offPurchase(p) {
    const prods = cGet('products') || []; let total = 0; const items = [];
    for (const it of (p.items || [])) { const pr = prods.find(x => x.id === it.product_id); const q = r3(it.qty), c = +it.cost || 0; if (!pr || q <= 0) continue; pr.stock = r3(+pr.stock + q); if (c > 0) pr.cost = c; total += q * c; items.push({ product_id: pr.id, name: pr.name, unit: pr.unit, qty: q, cost: c }); }
    if (!(p.supplier || '').trim()) throw new Error('اكتب اسم المورد');
    cSet('products', prods);
    const row = { id: uid(), shop_id: p.shop_id, supplier: p.supplier.trim(), items, total: r2(total), paid: r2(+p.paid || 0), note: p.note || '', created_at: new Date().toISOString(), _off: true };
    cMut('purchases', L => L.unshift(row)); queue({ op: 'rpc', fn: 'add_purchase', args: { p } }); return row;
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
  function localReturn(id, its) {
    const d = load(), o = d.orders.find(x => x.id === id);
    if (!o) throw new Error('الفاتورة مش موجودة'); if (o.status === 'cancelled') throw new Error('الفاتورة ملغية');
    let gross = 0;
    for (const it of its || []) {
      const q = r3(+it.qty || 0); if (q <= 0) continue;
      const li = o.items.find(i => i.product_id === it.product_id); if (!li) throw new Error('الصنف مش بهاي الفاتورة');
      if (q > +li.qty + 1e-9) throw new Error('بترجّع أكتر من اللي انباع');
      li.qty = r3(li.qty - q); li.ret = r3((+li.ret || 0) + q);
      const p = d.products.find(x => x.id === li.product_id); if (p) p.stock = r6(p.stock + q / (+li.pn || 1));
      gross += li.price * q;
    }
    if (gross <= 0) throw new Error('اختار شو بدك ترجّع');
    const ratio = o.subtotal > 0 ? o.total / o.subtotal : 1, refund = Math.min(o.total, r2(gross * ratio));
    o.subtotal = Math.max(0, r2(o.subtotal - gross)); o.total = Math.max(0, r2(o.total - refund)); o.discount = Math.max(0, r2(o.subtotal - o.total));
    if (o.items.reduce((s, i) => s + +i.qty, 0) <= 0) o.status = 'cancelled';
    if (o.pay_method === 'debt') { const l = d.ledger.find(l => l.customer_id === o.customer_id && l.kind === 'debt' && l.note === 'فاتورة #' + o.number); if (l) { if (l.amount - refund <= 0.004) d.ledger = d.ledger.filter(x => x !== l); else l.amount = r2(l.amount - refund); } }
    save(); return { refund, method: o.pay_method, number: o.number };
  }
  function localCancel(id) {
    const d = load(), o = d.orders.find(x => x.id === id);
    if (!o || o.status === 'cancelled') return;
    o.items.forEach(i => { const p = d.products.find(x => x.id === i.product_id); if (p) p.stock = r6(p.stock + takeOf(i)); });
    if (o.pay_method === 'debt') d.ledger = d.ledger.filter(l => !(l.customer_id === o.customer_id && l.note === 'فاتورة #' + o.number));
    o.status = 'cancelled'; save();
  }

  return {
    LIVE, init,
    async all(t) {
      const [c, a] = ORDER[t];
      if (LIVE) {
        if (outbox().length && navigator.onLine) await sync(); // ارفع اللي ناطر قبل ما نجيب جديد
        // على دفعات من 1000 (السيرفر ما بيرجّع أكتر بالمرة). الفواتير والمصاريف والمشتريات: آخر 400 يوم بس إلا إذا طلبنا الكل
        const since = RECENT[t] && !FULL.has(t) ? new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10) : null;
        return online(async () => {
          const r = [];
          for (let from = 0; ; from += 1000) {
            let q = sb.from(t).select('*').order(c, { ascending: a }).order('id', { ascending: true }).range(from, from + 999);
            if (since) q = q.gte(RECENT[t], since);
            const part = chk(await q); r.push(...part); if (part.length < 1000) break;
          }
          cSet(t, r); return r;
        }, () => cGet(t) || [], cGet(t) ? 12000 : 0);
      }
      return load()[t].slice().sort((x, y) => String(x[c]).localeCompare(String(y[c]), 'ar', { numeric: true }) * (a ? 1 : -1));
    },
    async add(t, row) {
      if (LIVE) { row = { id: row.id || uid(), ...row }; return online(async () => chk(await sb.from(t).insert(row).select().single()), () => { const r = { created_at: new Date().toISOString(), ...row, _off: true }; cMut(t, L => L.unshift(r)); queue({ op: 'add', t, row }); return r; }); }
      const r = { id: uid(), created_at: new Date().toISOString(), ...row };
      load()[t].push(r); save(); return r;
    },
    async put(t, id, patch) {
      if (LIVE) return online(async () => chk(await sb.from(t).update(patch).eq('id', id).select().single()), () => { const r = cMut(t, L => { const x = L.find(y => y.id === id); if (x) Object.assign(x, patch); return x; }); const Q = outbox(), a = Q.find(o => o.op === 'add' && o.t === t && o.row.id === id); if (a) { Object.assign(a.row, patch); outSave(Q); } else queue({ op: 'put', t, id, patch }); return r || { id, ...patch }; });
      const r = load()[t].find(x => x.id === id); Object.assign(r, patch); save(); return r;
    },
    async del(t, id) {
      if (LIVE) return online(async () => { chk(await sb.from(t).delete().eq('id', id)); }, () => { cMut(t, L => { const i = L.findIndex(y => y.id === id); if (i >= 0) L.splice(i, 1); }); const Q = outbox(), i = Q.findIndex(o => o.op === 'add' && o.t === t && o.row.id === id); if (i >= 0) { Q.splice(i, 1); outSave(Q); } else queue({ op: 'del', t, id }); });
      const d = load(); d[t] = d[t].filter(x => x.id !== id); save();
    },
    async settings() {
      if (LIVE) return online(async () => { const r = chk(await sb.from('settings').select('*').limit(1).maybeSingle()) || {}; cSet('settings', r); return r; }, () => cGet('settings') || {}, cGet('settings') ? 8000 : 0); // كل مشترك بيشوف إعداداته بس
      return load().settings;
    },
    async saveSettings(p) {
      if (LIVE) return online(async () => chk(await sb.from('settings').update(p).not('id', 'is', null).select().single()), () => { const r = { ...(cGet('settings') || {}), ...p }; cSet('settings', r); queue({ op: 'settings', patch: p }); return r; });
      Object.assign(load().settings, p); save(); return load().settings;
    },
    async posSale(p) { if (LIVE) return online(async () => chk(await sb.rpc('pos_sale', { p })), () => offPos(p)); return localPos(p); },
    async returnItems(id, its) {
      if (!LIVE) return localReturn(id, its);
      return online(async () => chk(await sb.rpc('return_items', { oid: id, its })), () => { throw new Error('المرتجع بدو نت، جرّب لما يرجع النت'); });
    },
    async cancelSale(id) {
      if (!LIVE) return localCancel(id);
      const Q = outbox(), i = Q.findIndex(o => o.op === 'rpc' && o.fn === 'pos_sale' && o.local === id);
      if (i >= 0) { Q.splice(i, 1); outSave(Q); offUndo(id, true); return; } // بيعة لسا ما ارتفعت: منشيلها من الطابور
      return online(async () => chk(await sb.rpc('cancel_sale', { oid: id })), () => { offUndo(id, false); queue({ op: 'rpc', fn: 'cancel_sale', args: { oid: id } }); });
    },
    async purchase(p) { if (LIVE) return online(async () => chk(await sb.rpc('add_purchase', { p })), () => offPurchase(p)); return localPurchase(p); },
    onStatus(f) { LST.push(f); status(); },
    sync,
    pending: () => outbox().length,
    async upload(file) {
      const blob = await shrink(file);
      if (!LIVE) return toDataURL(blob);
      const path = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      chk(await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }));
      return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    },
    async user() {
      if (!LIVE) return { demo: true };
      const cachedU = () => { try { const u = JSON.parse(localStorage.getItem(UK) || 'null'); return u ? { ...u, offline: true } : null; } catch (e) { return null; } };
      try { return await TO(window.DB._userOnline(), cachedU() ? 8000 : 0); } catch (e) { if (isNet(e)) { OFF = true; status(); probe(); return cachedU(); } throw e; }
    },
    async _userOnline() {
      const { data, error } = await sb.auth.getSession();
      if (!data.session) { if ((error && isNet(error)) || !navigator.onLine) throw new Error('Failed to fetch'); return null; }
      const email = data.session.user.email;
      const acct = chk(await sb.rpc('my_account')) || {};
      const dv = chk(await sb.rpc('device_hello', { lbl: devLabel() })) || {};
      // صاحب بيّاع: إذا ما إله محل بيشوف لوحة الشركة بس
      if (acct.vendor) return Object.assign(data.session.user, { vendor: true, acct, company: !acct.tenant || !acct.active });
      if (!acct.tenant) return { notAdmin: true, email };
      if (!acct.active) return { expired: true, acct, email };
      if (!dv.ok) return { locked: true, code: dv.code || '', email };
      const ok = chk(await sb.rpc('is_admin'));
      if (ok) { try { localStorage.setItem(UK, JSON.stringify({ id: data.session.user.id, email, vendor: false, acct })); } catch (e) {} }
      return ok ? Object.assign(data.session.user, { vendor: false, acct }) : { notAdmin: true, email };
    },
    async login(email, password) { chk(await sb.auth.signInWithPassword({ email, password })); try { await sb.rpc('device_takeover', { lbl: devLabel() }); } catch (e) {} }, // آخر جهاز بيدخل هو اللي بيشتغل
    async logout() { if (LIVE) { try { localStorage.removeItem(UK); } catch (e) {} await sb.auth.signOut(); } },
    async devices() { return chk(await sb.rpc('device_list')) || []; },
    async deviceSet(id, ok) { chk(await sb.rpc('device_set', { did: id, ok })); },
    // لوحة الشركة (صاحب بيّاع)
    async vTenants() { return chk(await sb.rpc('v_tenants')) || []; },
    async vSave(p) { return chk(await sb.rpc('v_tenant_save', { p })); },
    async vExtend(tid, days) { return chk(await sb.rpc('v_tenant_extend', { tid, days })); },
    async loadFull(t) { FULL.add(t); return this.all(t); }, // «كل الوقت»: هات القديم كمان
    get hasFull() { return FULL.size > 0; },
    async vStatus(tid, st) { chk(await sb.rpc('v_tenant_status', { tid, st })); },
    async vRequests() { return chk(await sb.rpc('v_requests')) || []; },
    async vReqDone(rid) { chk(await sb.rpc('v_request_done', { rid })); },
    async signupRequest(p) { if (!LIVE) return { ok: true }; return chk(await sb.rpc('request_signup', { p })); },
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
    async notifs() { if (!LIVE) return null; return online(async () => { const r = chk(await sb.rpc('my_notifs', { lim: 50 })) || []; cSet('notifs', r); return r; }, () => cGet('notifs') || [], 8000); },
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
