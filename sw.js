// Service worker: keeps a copy of the app's files, so it opens and works with no connection.
// Recipes and lists are in the browser's storage, not here, so an update never touches them.
//
// When you change any file in FILES, change VERSION too. The new version installs
// on the next visit with a connection. Until it has fully saved, the old copy keeps working.
const VERSION = 'kitchen-v2';

const FILES = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/app.js',
  './src/store.js',
  './src/collection.js',
  './src/item-list.js',
  './src/settings.js',
  './src/gemini.js',
  './src/amounts.js',
  './src/assistant.js',
  './src/scan.js',
];

self.addEventListener('install', (event) => {
  // addAll saves every file or none. With no connection it fails, so the old copy stays.
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Removes this app's older copies only after the new one is saved.
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((name) => name.startsWith('kitchen-') && name !== VERSION).map((name) => caches.delete(name)),
      ))
      .then(() => self.clients.claim()),
  );
});

// The app's own files come from the saved copy. Calls to other sites are left alone.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fromCopy(request));
});

async function fromCopy(request) {
  const saved = await caches.match(request, { ignoreSearch: true });
  if (saved) return saved;
  try {
    return await fetch(request);
  } catch (error) {
    if (request.mode === 'navigate') {
      const page = await caches.match('./index.html');
      if (page) return page;
    }
    throw error;
  }
}
