// MedBank Pro — Production PWA Service Worker (v60.20)
const CACHE_NAME = 'medbank-pro-v60.20';
const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './js/study-bank.js?v=1',
  './modules.js?v=1',
  './student-nav.js?v=6',
  './student-theme.css?v=4',
  './css/medbank-v2.css?v=6',
  './js/medbank-v2-core.js?v=5',
  './js/medbank-v2-shell.js?v=8',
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
        keys.filter(key => key.startsWith('medbank-pro-v') && key !== CACHE_NAME).map(key => {
          // Auto-delete all old caches and outdated versions
          console.log('[SW] Purging old cache:', key);
          return caches.delete(key);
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

  // Only cache public shell assets. Never store signed URLs or private responses.
  if (url.origin !== self.location.origin || event.request.headers.has('Authorization')) return;
  const allowed = CORE_SHELL_ASSETS.some(asset => new URL(asset, self.registration.scope).pathname === url.pathname)
    || /^\/(?:modules|student-nav|student-theme|study|discussion|book-references|question-tutor|reference-ui|sample-quiz)\.(?:css|js)$/.test(url.pathname)
    || /^\/js\/firebase-10[.]8[.]0\/[\w.-]+[.]js$/.test(url.pathname);
  if (!allowed || [...url.searchParams.keys()].some(k => !['v', 'mode'].includes(k))) return;
  const cacheable = response => response && response.status === 200 && !response.redirected &&
    !/private|no-store/i.test(response.headers.get('Cache-Control') || '');

  // ⚡ NEVER INTERCEPT CHROME EXTENSION URLS: Cannot cache chrome-extension:// URLs
  if (url.protocol === 'chrome-extension:') {
    return;
  }

  // ⚡ NEVER INTERCEPT PDF BOOK FILES OR BINARY CHUNKS: Let browser fetch natively with zero SW overhead
  if (url.pathname.endsWith('.pdf') || url.pathname.endsWith('.chk') || url.pathname.includes('/books/') || url.pathname.includes('/books_chunks/')) {
    return;
  }

  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/data/')) return;

  // Never intercept APK, EXE, or MobileConfig installation files
  if (url.pathname==='/releases.json' || url.pathname.endsWith('.apk') || url.pathname.endsWith('.exe') || url.pathname.endsWith('.mobileconfig')) {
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
      fetch(event.request, {cache: "no-cache"})
        .then(networkResponse => {
          if (cacheable(networkResponse)) {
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
        if (cacheable(networkResponse)) {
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
