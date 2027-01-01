'use strict';

/**
 * Service Worker для офлайн-кешування App Shell (Local-first).
 * При оновленні файлів змініть версію CACHE_NAME.
 */
const CACHE_NAME = 'vmy-fin-v15';

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './js/constants.js',
  './js/utils.js',
  './js/calculator.js',
  './js/illustrations.js',
  './js/security.js',
  './js/db.js',
  './js/state.js',
  './js/ui.js',
  './js/views/input.js',
  './js/views/history.js',
  './js/views/debts.js',
  './js/views/budget.js',
  './js/views/report.js',
  './js/views/settings.js',
  './icons/icon-192.svg',
  './icons/icon-512.svg',
  './icons/icon-maskable.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

// Встановлення: попереднє кешування всіх статичних файлів
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Активація: видалення застарілих кешів і захоплення клієнтів всередині waitUntil
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Примусова активація за запитом користувача з UI
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Перевірка, чи це іконка або зображення
function isImageRequest(request, url) {
  return (
    request.destination === 'image' ||
    /\.(png|svg|jpe?g|webp|ico)$/i.test(url.pathname)
  );
}

// Стратегія Stale-While-Revalidate без підміни не-HTML запитів на index.html
function staleWhileRevalidate(request, cacheKey) {
  const key = cacheKey || request;
  return caches.open(CACHE_NAME).then((cache) =>
    cache.match(key).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            cache.put(key, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        // Фонове оновлення кешу, миттєва відповідь із кешу
        return cached;
      }

      return fetchPromise.then(
        (res) => res || new Response('Offline', { status: 504, statusText: 'Offline' })
      );
    })
  );
}

// Перехоплення запитів
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Не кешуємо та не перехоплюємо тестові файли
  if (url.pathname.endsWith('/tests.html') || url.pathname.endsWith('/js/tests.js')) {
    return;
  }

  // Навігаційні запити: Stale-While-Revalidate на ./index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match('./index.html').then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response && response.ok && response.type === 'basic') {
                cache.put('./index.html', response.clone());
              }
              return response;
            })
            .catch(() => null);

          if (cached) {
            return cached;
          }
          return networkPromise.then(
            (res) => res || new Response('Offline', { status: 504, statusText: 'Offline' })
          );
        })
      )
    );
    return;
  }

  // Іконки та зображення: Cache-First (ніколи не повертаємо index.html замість зображення)
  if (isImageRequest(request, url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => new Response('', { status: 504, statusText: 'Offline' }));
      })
    );
    return;
  }

  // JS / CSS / Manifest: Stale-While-Revalidate
  event.respondWith(staleWhileRevalidate(request));
});
