import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('MaixCAM2 browser samples are generated from the single source directory', () => {
  const result = spawnSync(
    process.execPath,
    ['scripts/sync-maixcam2-samples.mjs', '--check'],
    { encoding: 'utf8' }
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /are in sync/);
});
