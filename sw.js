// BILIM Education Center — service worker (PWA)
// Stratehiýa: sahypa -> tor ileri (töwella keş); statiki faýllar -> keş ileri + arka planda täzele.
// /api/* we /ws hiç haçan keşlenmeýär.
const VERSION = 'bilim-v15';
const SHELL = [
  '/', '/index.html', '/style.css', '/boot.js', '/app.js', '/app-core.js', '/app-courses.js', '/app-learning.js',
  '/app-auth.js', '/app-dashboard.js', '/app-ai-chat-events.js', '/app-search-admin.js',
  '/app-content.js', '/app-attendance.js',
  '/app-chat-tools.js', '/app-attendance-pwa.js', '/courses.js', '/books.js',
  '/manifest.webmanifest', '/qr.js',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png',
  '/img/notebook-desk-1200.webp', '/img/photo-24-960.jpg',
  '/img/photo-d183-960.jpg', '/img/photo-m61682828-1200.webp'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => Promise.all(SHELL.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function put(req, res) {
  if (!res || !res.ok || res.type === 'opaque') return;
  caches.open(VERSION).then(cache => cache.put(req, res.clone())).catch(() => {});
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // Google Fonts we başgalar geçýär
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws') return;
  if (req.headers.has('range')) return;                      // wideo sargytlary (206) keşlenmeýär

  /* Sahypa we kod faýllary (.html/.js/.css): TOR ILERI, töwella keş.
     Şeýlelikde deploydan soň täze UI derrew görünýär; offline-da keşden açylýar. */
  const isCode = req.mode === 'navigate' || /\/(?:index\.html|sw\.js|manifest\.webmanifest)$/.test(url.pathname) || /\.(?:js|css)$/.test(url.pathname);
  if (isCode) {
    event.respondWith(
      fetch(req)
        .then(res => { put(req, res); return res; })
        .catch(() => caches.match(req).then(hit => hit || caches.match('/index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => { put(req, res); return res; }).catch(() => hit);
      return hit || net;
    })
  );
});
