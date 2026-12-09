import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deleteBackpackItem,
  listBackpackItems,
  normalizeBackpackName,
  saveBackpackItem
} from '../src/lib/blocklyBackpack.js';

function installLocalStorage() {
  const values = new Map();
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    }
  };
  return values;
}

test('backpack stores, lists and deletes program items', async () => {
  installLocalStorage();
  const result = await saveBackpackItem({
    id: 'program-1',
    kind: 'program',
    name: '  测试 程序  ',
    language: 'zh-hans',
    blockCount: 3,
    code: 'print("ok")',
    state: { blocks: { languageVersion: 0, blocks: [] } }
  });

  assert.equal(result.ok, true);
  assert.equal(result.item.name, '测试 程序');
  const items = await listBackpackItems();
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'program-1');

  const deleted = await deleteBackpackItem('program-1');
  assert.equal(deleted.ok, true);
  assert.deepEqual(await listBackpackItems(), []);
});

test('backpack rejects empty block fragments and clamps names', async () => {
  installLocalStorage();
  const empty = await saveBackpackItem({
    kind: 'block',
    name: 'empty',
    xml: ''
  });
  assert.equal(empty.ok, false);
  assert.equal(normalizeBackpackName('').length > 0, true);
  assert.equal(normalizeBackpackName('x'.repeat(120)).length, 80);
});
