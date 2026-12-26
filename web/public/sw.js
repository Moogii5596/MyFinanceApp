// Хуудсыг сүлжээнээс, сүлжээгүй үед хадгалсан хуулбараас нээнэ. Хэрэглэгчийн мэдээлэл энд хадгалагдахгүй.
const CACHE = 'minii-sankhuu-v2';
const PAGES = ['/', '/start/', '/transactions/', '/budget/', '/goals/', '/tools/', '/report/', '/accounts/', '/debts/', '/plan/', '/check/', '/learn/', '/help/', '/settings/', '/account/'];
const keep = async (req, res) => { if (res.ok) (await caches.open(CACHE)).put(req, res.clone()); return res; };
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PAGES);
    // Хуудас бүрийн скрипт, загварыг хамт хадгална.
    const assets = new Set();
    for (const p of PAGES) for (const m of (await (await cache.match(p)).text()).matchAll(/\/_next\/static\/[^"'\\\s)]+/g)) assets.add(m[0]);
    await Promise.all([...assets].map((a) => cache.add(a).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('minii-sankhuu-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/static/')) { e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request).then((r) => keep(e.request, r)))); return; }
  e.respondWith(fetch(e.request).then((r) => keep(e.request, r)).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('/') : Response.error())));
});
