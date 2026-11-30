import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeProductBrand } from '../src/lib/brandText.js';

test('product brand normalization handles visible legacy variants', () => {
  assert.equal(
    normalizeProductBrand('MaixCAM2 MaixCam2 MAIXCAM 2 maixcam2'),
    'cocopi2 cocopi2 cocopi2 maixcam2'
  );
});

test('user-facing source and assets contain no legacy display brand', () => {
  const roots = ['src', 'maixcam2-block-kit', 'public/maixcam2-block-kit'];
  const extensions = new Set(['.js', '.jsx', '.json', '.xml', '.html']);
  const pattern = /MaixCAM\s*2|MaixCam\s*2|MAIXCAM\s*2/;
  const failures = [];

  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(file);
      } else if (
        extensions.has(path.extname(file)) &&
        !file.endsWith('.min.js')
      ) {
        const content = fs.readFileSync(file, 'utf8');
        if (pattern.test(content)) failures.push(file);
      }
    }
  }

  for (const root of roots) walk(root);
  assert.deepEqual(failures, []);
});
