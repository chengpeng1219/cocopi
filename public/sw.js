const VERSION = 'cocopi-portal-20261208-1';
const SCOPE_URL = new URL(self.registration.scope);
const APP_CACHE = `${VERSION}-app`;
const STATIC_CACHE = `${VERSION}-static`;
const SAMPLE_CACHE = `${VERSION}-samples`;
const CACHE_MATCH_OPTIONS = { ignoreVary: true, ignoreSearch: true };
const CACHE_RETRY_DELAY_MS = 250;

const scopedUrl = (relativePath) =>
  new URL(String(relativePath).replace(/^\/+/, ''), SCOPE_URL).href;

const INDEX_URL = scopedUrl('index.html');
const MANIFEST_URL = scopedUrl('sw-manifest.json');
const SAMPLE_INDEX = scopedUrl('maixcam2-block-kit/samples/index.json');
const APP_SHELL = [
  self.registration.scope,
  INDEX_URL,
  scopedUrl('manifest.webmanifest'),
  scopedUrl('favicon.png'),
  scopedUrl('favicon.svg'),
  scopedUrl('icon-192.png'),
  scopedUrl('icon-512.png')
];

async function retryDelay(attempt) {
  if (attempt <= 0) return;
  await new Promise((resolve) =>
    setTimeout(resolve, CACHE_RETRY_DELAY_MS * attempt)
  );
}

async function fetchWithRetry(url, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, { cache: 'reload' });
      if (response.ok) return response;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await retryDelay(attempt);
  }
  throw lastError || new Error(`Failed to fetch ${url}`);
}

async function cacheUrl(cache, url, attempts = 3) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetchWithRetry(url, 1);
      await cache.put(url, response);
      return true;
    } catch (_) {
      await retryDelay(attempt);
    }
  }
  return false;
}

async function cacheMany(cache, urls, { critical = false } = {}) {
  const results = await Promise.all(
    urls.map(async (url) => ({
      url,
      cached: await cacheUrl(cache, url)
    }))
  );
  const failures = results.filter((item) => !item.cached).map((item) => item.url);
  if (failures.length > 0) {
    console.warn('[sw] failed to cache resources', failures);
    if (critical) {
      throw new Error(`Critical offline resources failed: ${failures.join(', ')}`);
    }
  }
  return failures;
}

async function cacheCoreAssets() {
  const cache = await caches.open(APP_CACHE);
  await cacheMany(cache, APP_SHELL, { critical: true });
}

async function cacheBuildAssets() {
  const cache = await caches.open(APP_CACHE);
  const manifestResponse = await fetchWithRetry(MANIFEST_URL);
  const manifest = await manifestResponse.json();
  const urls = (manifest.urls || []).map(scopedUrl);
  const criticalUrls = urls.filter((url) =>
    /\/assets\/[^/]+\.(?:js|css)$/i.test(new URL(url).pathname)
  );
  await cacheMany(cache, urls);
  await cacheMany(cache, criticalUrls, { critical: true });
}

async function cacheSamples() {
  const cache = await caches.open(SAMPLE_CACHE);
  try {
    const response = await fetchWithRetry(SAMPLE_INDEX);
    const index = await response.json();
    const filenames = (index.groups || []).flatMap((group) =>
      (group.items || []).map((item) => item[1]).filter(Boolean)
    );
    await cache.put(SAMPLE_INDEX, response.clone());
    await cacheMany(
      cache,
      filenames.map((filename) =>
        scopedUrl(`maixcam2-block-kit/samples/${filename}`)
      )
    );
  } catch (error) {
    console.warn('[sw] sample precache failed', error);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([cacheCoreAssets(), cacheBuildAssets(), cacheSamples()]).then(
      () => self.skipWaiting()
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (_) {
    return (
      (await cache.match(request, CACHE_MATCH_OPTIONS)) ||
      (await caches.match(INDEX_URL, CACHE_MATCH_OPTIONS)) ||
      (await caches.match(self.registration.scope, CACHE_MATCH_OPTIONS)) ||
      new Response('Offline', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      })
    );
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, CACHE_MATCH_OPTIONS);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(STATIC_CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

function getScopedPath(url) {
  const scopePath = SCOPE_URL.pathname;
  return url.pathname.startsWith(scopePath)
    ? url.pathname.slice(scopePath.length)
    : url.pathname.replace(/^\/+/, '');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const scopedPath = getScopedPath(url);
  if (scopedPath.startsWith('api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  if (
    scopedPath.startsWith('maixcam2-block-kit/samples/') ||
    scopedPath.startsWith('blockly-media/') ||
    scopedPath.startsWith('assets/') ||
    scopedPath === 'cocopi2-sim.html' ||
    /\.(?:css|js|json|xml|png|jpg|jpeg|webp|svg|mp3|woff2?)$/i.test(
      scopedPath
    )
  ) {
    event.respondWith(cacheFirst(request));
  }
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
