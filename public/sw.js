const CACHE_NAME = 'reussite-offline-secure-v125-1';
const STATIC_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apk/icon-192.png'];
// v57.0 — liste des fichiers du build injectée par scripts/inject-sw-precache.mjs.
// L’installation ne précache que le squelette (HTML, CSS, JS principal, icônes) :
// le catalogue (plusieurs Mo) est mis en cache en arrière-plan, par petits lots,
// après la première ouverture — l’application s’affiche donc tout de suite.
const BUILD_ASSETS = [];
const MAX_CACHE_ENTRIES = 400;

// Service Worker Security Firewall: allowed MIME prefixes for offline cache (Anti-Cache Poisoning)
const ALLOWED_CACHE_MIME_PREFIXES = [
  'text/html',
  'text/css',
  'application/javascript',
  'text/javascript',
  'image/svg+xml',
  'image/png',
  'image/webp',
  'image/x-icon',
  'application/manifest+json',
  'application/json',
  'font/woff2',
  'font/woff',
];

// Path Traversal / Injection / Malicious URL Firewall patterns
const SUSPICIOUS_URL_PATTERNS = [
  /\.\.[\\/]/i,
  /%2e%2e/i,
  /%00|\0/i,
  /<script/i,
  /javascript:/i,
  /vbscript:/i,
  /union\s+select/i,
  /drop\s+table/i,
  /etc\/passwd/i,
  /wp-admin|wp-login|\.env|\.git\//i,
  // Garde anti-escalade « Admin__ » : aucune requête contenant la commande privilégiée
  /admin[\s_]*_{2,}/i,
  /_{2,}[\s]*admin/i,
];

function isUrlSafe(url) {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  const decoded = decodeURIComponent(url.pathname + url.search);
  return !SUSPICIOUS_URL_PATTERNS.some((re) => re.test(decoded));
}

function isCacheableContentType(response) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  if (!ct) return false;
  return ALLOWED_CACHE_MIME_PREFIXES.some((prefix) => ct.startsWith(prefix));
}

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    const excess = keys.slice(0, keys.length - maxItems);
    await Promise.all(excess.map((k) => cache.delete(k)));
  }
}

function isCoreAsset(asset) {
  return (
    asset === '/' ||
    asset === '/index.html' ||
    asset === '/manifest.webmanifest' ||
    asset.endsWith('.css') ||
    /\/assets\/index-[^/]+\.js$/.test(asset) ||
    asset.endsWith('/icon.svg') ||
    asset.endsWith('/icon-192.png') ||
    asset.endsWith('/icon-512.png')
  );
}

const CORE_ASSETS = [...STATIC_ASSETS, ...BUILD_ASSETS.filter(isCoreAsset)];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        // v57.0 — seul le squelette est précaché à l’installation ; les
        // données pédagogiques arrivent ensuite, sans retarder l’ouverture.
        Promise.allSettled(CORE_ASSETS.map((asset) => cache.add(asset)))
      )
      .catch(() => {})
  );
  self.skipWaiting();
});

/* v57.0 — mise en cache du reste du build, en arrière-plan et par petits lots. */
const DEFERRED_START_DELAY_MS = 5000;
const DEFERRED_BATCH_SIZE = 4;

async function precacheDeferred(baseDelayMs) {
  try {
    const connection = self.navigator && self.navigator.connection;
    if (connection && connection.saveData) return;
    if (baseDelayMs) await new Promise((resolve) => setTimeout(resolve, baseDelayMs));
    const cache = await caches.open(CACHE_NAME);
    const existing = new Set(
      (await cache.keys()).map((request) => {
        try {
          return new URL(request.url).pathname;
        } catch {
          return '';
        }
      })
    );
    const missing = BUILD_ASSETS.filter((asset) => !existing.has(asset));
    for (let index = 0; index < missing.length; index += DEFERRED_BATCH_SIZE) {
      await Promise.allSettled(
        missing.slice(index, index + DEFERRED_BATCH_SIZE).map((asset) => cache.add(asset))
      );
    }
    await trimCache(CACHE_NAME, MAX_CACHE_ENTRIES);
  } catch {
    /* réseau coupé : la mise en cache reprendra à la prochaine ouverture */
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'PRECACHE_DEFERRED') {
    if (typeof event.waitUntil === 'function') event.waitUntil(precacheDeferred(0));
    else void precacheDeferred(0);
    return;
  }
  // v66.0 — « Mettre à jour maintenant » : le nouveau service worker prend la
  // main immédiatement, la page recharge ensuite sur le nouveau build.
  if (data && data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
  // Filet de sécurité : même sans message de la page, le catalogue se met en
  // cache quelques secondes après l’activation, hors du chemin critique.
  setTimeout(() => void precacheDeferred(0), DEFERRED_START_DELAY_MS);
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Firewall rule 1: Block malicious traversal/injection requests to same-origin paths
  if (url.origin === self.location.origin && !isUrlSafe(url)) {
    event.respondWith(
      new Response('Requête bloquée par le pare-feu Nova Éducation.', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    );
    return;
  }

  // Firewall rule 2: Never cache cross-origin responses, API/Auth requests, or Authorization headers
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/rest/v1') ||
    url.pathname.startsWith('/auth/') ||
    // v76.0 — le proxy filtrant `/api/supabase/...` ne doit JAMAIS être mis en
    // cache : réponses personnelles, jetons et quotas en temps réel.
    url.pathname.startsWith('/api/') ||
    request.headers.has('Authorization')
  ) {
    return;
  }

  // v58.0 — les fichiers à télécharger (APK) ne passent JAMAIS par le cache :
  // le service worker ne doit ni les remplacer par index.html ni les modifier.
  if (
    url.pathname.startsWith('/downloads/') ||
    url.pathname.startsWith('/get/') ||
    url.pathname.startsWith('/apk/')
  ) {
    return;
  }

  // v66.0 — manifeste de version : TOUJOURS le réseau d’abord. Servi depuis le
  // cache, il annoncerait indéfiniment l’ancienne version et l’application ne
  // proposerait jamais la mise à jour.
  if (url.pathname === '/app-release.json') {
    event.respondWith(
      fetch(request)
        .then((response) => response)
        .catch(() =>
          caches.match(request).then(
            (hit) =>
              hit ||
              new Response('{"unreachable":true}', {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              })
          )
        )
    );
    return;
  }

  // v58.0 — navigation : réseau d’abord, cache seulement si hors ligne.
  // (évite de servir indéfiniment une ancienne page avec d’anciens liens)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('/index.html', clone).then(() => trimCache(CACHE_NAME, MAX_CACHE_ENTRIES));
            });
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('/index.html')))
        .then((response) => response || caches.match('/index.html'))
    );
    return;
  }

  // Do not intercept Vite dev server / HMR endpoints
  if (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/node_modules') ||
    url.pathname.includes('hot-update')
  ) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          // Firewall rule 3: Strict Anti-Cache Poisoning check (same-origin basic, 200 OK, allowed MIME)
          if (
            response &&
            response.status === 200 &&
            response.type === 'basic' &&
            isCacheableContentType(response)
          ) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, clone).then(() => trimCache(CACHE_NAME, MAX_CACHE_ENTRIES));
            });
          }
          return response;
        })
        .catch(() => cached || caches.match('/index.html'));

      return cached || networkFetch;
    })
  );
});
