import fs from 'node:fs';
import path from 'node:path';

const distRoot = path.resolve('dist');

function listFiles(root, base = root) {
  if (!fs.existsSync(root)) return [];
  const files = [];
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const absolute = path.join(root, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(absolute, base));
    } else if (entry.isFile()) {
      files.push(
        path.relative(base, absolute).replaceAll('\\', '/')
      );
    }
  }
  return files;
}

const urls = new Set([
  'index.html',
  'manifest.webmanifest',
  'favicon.png',
  'favicon.svg',
  'icon-192.png',
  'icon-512.png',
  'cocopi-logo.png',
  'cocopi2-sim.html',
  ...listFiles(distRoot)
]);

urls.delete('sw.js');
urls.delete('sw-manifest.json');

const manifest = {
  version: 'cocopi-portal-20261202-5',
  generatedAt: new Date().toISOString(),
  urls: [...urls].sort()
};

fs.writeFileSync(
  path.join(distRoot, 'sw-manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`
);
console.log(`Generated service worker manifest with ${manifest.urls.length} URLs.`);
