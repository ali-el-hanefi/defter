// Uygulama dosyaları önbellekten açılır (çevrimdışı çalışır), arkada güncellenir.
const CACHE = 'defter-v20';
const FILES = ['./', 'index.html', 'style.css', 'config.js', 'tema.js', 'store.js', 'ui.js', 'native.js', 'editor.js', 'birlestir.js', 'sync.js', 'blocks.js', 'db.js', 'extras.js', 'ai.js', 'notion.js', 'share.js', 'multi.js', 'yan.js', 'app.js', 'gecmis.js', 'kisayol.js', 'bicim.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/inter-latin-wght-normal.woff2', 'fonts/inter-latin-ext-wght-normal.woff2', 'fonts/amiri-arabic-400-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('defter-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (/\/(__yerel|indir)\//.test(e.request.url)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
