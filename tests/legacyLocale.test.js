import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLegacyLocale } from '../src/lib/legacyLocale.js';
import * as blockly from './fixtures/localeBlockly.mjs';

test('legacy locale scripts can write messages on an immutable Blockly module', () => {
  const categories = evaluateLegacyLocale(
    `
      Blockly.Msg.TEST_LABEL = "测试积木";
      Blockly.Msg.TEST_BRIDGE = Blockly.Blocks.marker;
      Blockly.Categories = {};
      Blockly.Categories.motion = "motion";
    `,
    blockly
  );

  assert.equal(blockly.Msg.TEST_LABEL, '测试积木');
  assert.equal(blockly.Msg.TEST_BRIDGE, 'blockly-bridge');
  assert.equal(categories.motion, 'motion');
});
