const CACHE_NAME = 'deen-day-v13';
const API_CACHE_NAME = 'deen-day-api-v3';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/favicon.ico',
  '/logo-minimal.svg',
  '/icon-192.png',
  '/icon-512.png',
];

// Install: Pre-cache minimal static shell immediately
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate: Purge ALL obsolete caches (including old Noor Quran caches) and claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== API_CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Offline-First with fresh manifest/icon/navigation handling
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith('http') || req.url.includes('/api/')) return;

  const url = new URL(req.url);

  // Never serve stale manifest, SW, or favicon when online
  if (
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/sw.js' ||
    url.pathname === '/favicon.ico'
  ) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() => caches.match(req))
    );
    return;
  }

  // 1. Audio Streaming Requests: Live network streaming when online.
  // When offline, immediately return clean offline response rather than hanging or polluting storage cache.
  if (
    req.url.includes('.mp3') ||
    req.url.includes('everyayah.com') ||
    req.url.includes('mp3quran.net')
  ) {
    event.respondWith(
      fetch(req).catch(() => {
        return new Response('Audio streaming unavailable in offline mode', {
          status: 503,
          statusText: 'Service Unavailable (Offline)',
          headers: { 'Content-Type': 'text/plain' },
        });
      })
    );
    return;
  }

  // 2. Quran API Requests (api.alquran.cloud): Cache responses when online, so they are available offline!
  if (req.url.includes('api.alquran.cloud')) {
    event.respondWith(
      caches.open(API_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const fetchPromise = fetch(req)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(req, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
    );
    return;
  }

  // 3. SPA Navigation fallback: always network-first with no-store so updated HTML/app name loads immediately
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedIndex = (await cache.match('/index.html')) || (await cache.match('/'));
        if (cachedIndex) return cachedIndex;
        const fallback = await caches.match('/index.html');
        return fallback || new Response('Offline', { status: 200, headers: { 'Content-Type': 'text/html' } });
      })
    );
    return;
  }

  // Bypass cache for Vite dev/HMR endpoints so live code updates are always fresh
  if (
    req.url.includes('/src/') ||
    req.url.includes('/@vite') ||
    req.url.includes('/@react-refresh') ||
    req.url.includes('/node_modules/.vite/')
  ) {
    return;
  }

  // 4. Static assets, scripts, stylesheets, fonts, and images: Network-first with offline cache fallback
  event.respondWith(
    fetch(req)
      .then((networkResponse) => {
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, clone).catch(() => {});
          });
        }
        return networkResponse;
      })
      .catch(() => caches.match(req))
  );
});

// 5. Handle Notification Clicks (focus open app and navigate to Ayah/Hadith or open URL)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const urlToOpen = data.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url && 'focus' in client) {
          if (data && (data.tab || data.surah || data.ayah)) {
            client.postMessage({
              type: 'NOTIFICATION_NAVIGATE',
              data,
            });
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(urlToOpen);
      }
    })
  );
});

// 6. Handle client message to show notification from background/service worker
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
    const { title, options } = event.data;
    if (self.registration && self.registration.showNotification) {
      self.registration.showNotification(title, options || {}).catch(() => {});
    }
  }
});

// 7. Handle incoming Web Push notifications
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Deen Day',
    body: 'নামাজ ও দৈনিক আমলের সময় হয়েছে।',
    url: '/',
    tag: 'deen-day-push',
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    try {
      const text = event.data ? event.data.text() : '';
      if (text) payload.body = text;
    } catch {
      // ignore
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: payload.tag,
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: payload.url || '/' },
    })
  );
});

