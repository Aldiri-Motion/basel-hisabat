// ملفات التطبيق محفوظة على الجهاز: بيّاع بيفتح من النسخة المحفوظة، ولما ينزل تحديث
// بيطلع شريط «في تحديث جديد» وبكبسة «تحديث الآن» بتنمسح الذاكرة وبتنزل النسخة الجديدة.
// ⚠️ اسم الذاكرة ثابت: ما تغيّره مع كل نسخة (إذا تغيّر بيتحدّث التطبيق لحاله بدون شريط التحديث).
const CACHE = 'bayya3-shell';
const SHELL = ['./', 'index.html', 'app.js', 'i18n.js', 'data.js', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'zxing.min.js', 'supabase.min.js', '591.supabase.js', 'fonts/plex-arabic-400.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-arabic-500.woff2', 'fonts/plex-latin-500.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-700.woff2'];
const ROOT = new URL('./', self.registration.scope).href;
const SHELL_URLS = new Set(SHELL.map(f => new URL(f, ROOT).href));
const fresh = url => fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(f => fresh(new URL(f, ROOT).href).then(r => { if (r.ok) return c.put(new URL(f, ROOT).href, r); }).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // البيانات من السيرفر دايمًا مباشرة
  const key = e.request.mode === 'navigate' ? ROOT : (u.search ? null : u.href);
  if (key && (key === ROOT || SHELL_URLS.has(key))) {
    // ملف من التطبيق: من الذاكرة أول، وإذا مش موجود منجيبه جديد ومنحفظه
    e.respondWith(caches.open(CACHE).then(c => c.match(key).then(hit => hit || fresh(key).then(r => { if (r.ok) c.put(key, r.clone()); return r; }))).catch(() => caches.match(ROOT)));
    return;
  }
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request).then(r => r || caches.match(ROOT))));
});
// لما تكبس على الإشعار بيفتح بيّاع
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : clients.openWindow(url)));
});
// إشعار جاي من السيرفر (حتى لو بيّاع مسكّر)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'بيّاع', { body: d.body || '', tag: d.tag || 'bayya3', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar', data: { url: d.url || './' } }));
});
