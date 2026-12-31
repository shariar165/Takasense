// Keeps the whole site and app on the device so both open with no connection.
// VERSION is written by "npm run stamp"; run it before every release or people keep the old files.
const VERSION = '4ef859a068';
const FILES = ['./', './index.html', './site.js', './css/base.css', './css/site.css', './app/', './app/index.html', './app/app.css', './app/app.js', './app/engine.js', './app/store.js', './app/sample.js', './app/words.js', './fonts/anek-bengali.woff2', './fonts/anek-latin.woff2', './fonts/anek-latin-ext.woff2', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './manifest.webmanifest'];
const NAME = `takasense-${VERSION}`;
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('takasense-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
