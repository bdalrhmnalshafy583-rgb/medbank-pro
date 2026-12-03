// MedBank Pro — Production PWA Service Worker (v60.1)
const CACHE_NAME = 'medbank-pro-v60.1';
const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon.png',
  './js/pdf.min.js',
  './js/pdf.worker.min.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(CORE_SHELL_ASSETS).catch(err => {
        console.warn('PWA Precache partial warning:', err);
      });
    })
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.map(key => {
          if (key !== CACHE_NAME && key !== 'medbank-pdf-cache-v3') {
            console.log('[SW] Purging outdated cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// System notification click handler (opens/focuses the app)
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Push notification listener
self.addEventListener('push', event => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { body: event.data.text() };
    }
  }
  const title = data.title || 'منصة MedBank Pro الطبية 🩺';
  const options = {
    body: data.body || 'تم تفعيل 5 أيام تجريبية لك مجاناً! ادخل وجرب جميع الأسئلة والامتحانات.',
    icon: './icon-192.png',
    badge: './favicon.png',
    vibrate: [200, 100, 200],
    data: { url: data.url || './' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // ⚡ NEVER INTERCEPT PDF BOOK FILES OR BINARY CHUNKS: Let browser fetch natively with zero SW overhead
  if (url.pathname.endsWith('.pdf') || url.pathname.endsWith('.chk') || url.pathname.includes('/books/') || url.pathname.includes('/books_chunks/')) {
    return;
  }

  // ⚡ ENCRYPTED VAULT CHUNKS CACHE (Instant Sub-Second Decryption Retrieval)
  if (url.pathname.includes('/data/vault_') && url.pathname.endsWith('.enc')) {
    event.respondWith(
      caches.open('medbank-vault-cache-v1').then(cache => {
        return cache.match(event.request).then(cachedResponse => {
          if (cachedResponse) {
            return cachedResponse;
          }
          return fetch(event.request).then(networkResponse => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          });
        });
      })
    );
    return;
  }

  // Never intercept APK, EXE, or MobileConfig installation files
  if (url.pathname.endsWith('.apk') || url.pathname.endsWith('.exe') || url.pathname.endsWith('.mobileconfig')) {
    return;
  }

  // 1. Never intercept Firebase Authentication, Firestore, or Google APIs
  if (
    url.origin.includes('firebase') || 
    url.origin.includes('google') || 
    url.origin.includes('googleapis') || 
    url.origin.includes('firestore')
  ) {
    return;
  }

  // 2. Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  // 3. Navigation requests: STRICT NETWORK-FIRST (fetch latest from edge server, fallback to cache offline)
  if (event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/')) {
    event.respondWith(
      fetch(event.request)
        .then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then(cached => {
            return cached || caches.match('./index.html');
          });
        })
    );
    return;
  }

  // 4. Static Assets: Network-first with cache fallback
  event.respondWith(
    fetch(event.request)
      .then(networkResponse => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});
