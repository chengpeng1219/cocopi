import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COCOPI_HW_TOTAL_MARKER,
  allowsFourGigabyteModels,
  parseHardwareTotalBytes
} from '../src/lib/deviceCapabilities.js';

test('hardware memory marker is parsed from shell output', () => {
  const output = `hostname\n${COCOPI_HW_TOTAL_MARKER} 4294967296\n`;
  assert.equal(parseHardwareTotalBytes(output), 4294967296);
});

test('4G-only models require a 4G-class device', () => {
  assert.equal(
    allowsFourGigabyteModels({ hardwareTotalBytes: 1024 ** 3 }),
    false
  );
  assert.equal(
    allowsFourGigabyteModels({ hardwareTotalBytes: 4 * 1024 ** 3 }),
    true
  );
  assert.equal(allowsFourGigabyteModels({}), true);
});
