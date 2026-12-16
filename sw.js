const CACHE = 'hill-rush-expedition-normal-v32';
const SHELL = ['./', './index.html', './styles.css', './shop.css', './lobby.css', './customize.js', './scenes.js', './events.js', './event-ui.js', './icons/menu.svg', './icons/garage.svg', './icons/winter.svg', './arena.css', './main.js', './gameplay.js', './arena-client.js', './arena-ui.js', './lobby-art.js', './driver-art.js', './jeep-art.js', './wheel-art.js', './physics.js', './track-cars.js', './renderer.js', './vehicle-art.js', './audio.js', './catalog.js', './shop.js', './app-platform.js', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];
SHELL.push('./gifts.js', './gift-ui.js', './gifts.css');
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
  // An updated worker waits until existing game windows close to avoid mixing versions.
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('hill-rush-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  // Never send cached game pages for live admin, API or arena requests.
  if (url.pathname === '/arena' || url.pathname === '/healthz' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;
  if (event.request.referrer && new URL(event.request.referrer).pathname.startsWith('/admin')) return;
  // Shell assets are a single version: never overwrite active cached scripts
  // with a partially deployed release. Bump CACHE when shipping new assets.
  event.respondWith(caches.match(event.request).then(cached => {
    if (cached) return cached;
    return fetch(event.request).catch(async () => {
      if (event.request.mode === 'navigate') return caches.match('./index.html');
      return new Response('Offline', { status: 503 });
    });
  }));
});
