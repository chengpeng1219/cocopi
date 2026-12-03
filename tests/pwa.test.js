import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('PWA manifest exposes an installable standalone app shell', () => {
  const manifest = JSON.parse(
    fs.readFileSync('public/manifest.webmanifest', 'utf8')
  );
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(
    manifest.icons.some((icon) => icon.sizes === '192x192')
  );
  assert.ok(
    manifest.icons.some((icon) => icon.sizes === '512x512')
  );
  assert.equal(manifest.theme_color, '#2563eb');
});

test('service worker retries critical caching and leaves API requests network-only', () => {
  const source = fs.readFileSync('public/sw.js', 'utf8');
  assert.match(source, /maixcam2-block-kit\/samples\/index\.json/);
  assert.match(source, /cacheBuildAssets/);
  assert.match(source, /ignoreVary: true/);
  assert.match(source, /cacheSamples/);
  assert.match(source, /fetchWithRetry/);
  assert.match(source, /critical: true/);
  assert.match(source, /scopedPath\.startsWith\('api\/'\)/);
  assert.match(source, /request\.mode === 'navigate'/);
});

test('production build emits a service worker asset manifest', () => {
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const source = fs.readFileSync('scripts/generate-sw-manifest.mjs', 'utf8');
  assert.equal(
    packageJson.scripts.postbuild,
    'node scripts/generate-sw-manifest.mjs'
  );
  assert.match(source, /sw-manifest\.json/);
  assert.match(source, /distRoot/);
  assert.match(source, /icon-192\.png/);
  assert.match(source, /icon-512\.png/);
});

test('service worker registration is production-only', () => {
  const source = fs.readFileSync('src/lib/pwa.js', 'utf8');
  assert.match(source, /import\.meta\.env\.DEV/);
  assert.match(source, /navigator\.serviceWorker/);
  assert.match(source, /sw\.js/);
});
