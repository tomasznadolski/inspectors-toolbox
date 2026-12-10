/* Inspector's Toolbox — service worker (offline layer).
 *
 * BUILDERS: bump VERSION on EVERY publish that changes any cached file
 * (shell, styles, data). The cache name is the VERSION string, so a bump
 * makes browsers install a fresh cache and the activate step below retires
 * the old one. If you forget, phones in the field keep running the stale
 * copy until some later publish bumps it.
 *
 * Strategy:
 * - Install: precache the whole toolbox (shell + chart index + transcribed
 *   tables + work data) so the FIRST load is the only one that needs signal.
 * - Same-origin GETs: stale-while-revalidate — answer from cache instantly
 *   (dead zones: inside a vessel, Plum Island), refresh the cache from the
 *   network in the background when there is signal.
 * - Navigations offline: fall back to the cached index.html (single-page
 *   app — every route is the same shell).
 * - Cross-origin requests are NEVER intercepted or cached.
 */
'use strict';

var VERSION = 'it-v74';
var CACHE = VERSION;

var PRECACHE = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'js/interp.js',
  'data/strapping.json',
  'data/tables.json',
  'data/barges.json',
  'data/guides.json',
  'data/vef.json',
    'data/tags.json',
  'data/work.json',
  'data/licenses.json',
  'data/timelog.json',
  'img/banner.jpg',
  'img/mmc.jpg',
  'img/mmc-black.jpg',
  'img/mmc-green.jpg',
  'img/hermetic.jpg',
  'img/tanktech.jpg',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(PRECACHE);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (name) {
        if (name !== CACHE) return caches.delete(name);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return; // browser handles it; nothing to cache

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // cross-origin: untouched passthrough

  var isNav = req.mode === 'navigate' && req.destination !== 'iframe' && !/\.pdf($|\?)/i.test(url.pathname);
  var matchReq = isNav ? 'index.html' : req;

  var isData = /\/data\/[^/]+\.json$/.test(url.pathname);
  if (isData) {
    // Network-first for data files: height/VEF updates must show on the open
    // that has signal, not a later one. Cache remains the offline fallback.
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(matchReq, { ignoreSearch: true }).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) {
            cache.put(isNav ? 'index.html' : req, copy);
          });
        }
        return res;
      });

      if (cached) {
        // Stale-while-revalidate: serve the cache now, refresh it behind
        // the scenes so the next open (possibly offline) has the latest.
        try { event.waitUntil(network.catch(function () {})); } catch (e) { /* best effort */ }
        return cached;
      }

      return network.catch(function () {
        if (isNav) return caches.match('index.html', { ignoreSearch: true });
        throw new Error('Offline and not in cache: ' + req.url);
      });
    })
  );
});
