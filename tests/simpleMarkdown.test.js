import test from 'node:test';
import assert from 'node:assert/strict';
import {
  markdownHeadingId,
  markdownHeadings,
  parseSimpleMarkdown
} from '../src/lib/simpleMarkdown.js';

test('simple Markdown parser reads headings, lists, tables and code', () => {
  const blocks = parseSimpleMarkdown(
    [
      '## 第一次连接设备',
      '',
      '普通段落。',
      '',
      '- 第一项',
      '- 第二项',
      '',
      '1. 第一步',
      '2. 第二步',
      '',
      '| 按钮 | 作用 |',
      '| --- | --- |',
      '| 运行 | 启动程序 |',
      '',
      '```shell',
      'bluetoothctl show',
      '```',
      '',
      '![设备面板](./assets/test.png)'
    ].join('\n')
  );

  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].id, '第一次连接设备');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'unordered-list');
  assert.equal(blocks[3].type, 'ordered-list');
  assert.equal(blocks[4].type, 'table');
  assert.deepEqual(blocks[4].headers, ['按钮', '作用']);
  assert.deepEqual(blocks[4].rows, [['运行', '启动程序']]);
  assert.equal(blocks[5].type, 'code');
  assert.equal(blocks[5].language, 'shell');
  assert.equal(blocks[6].type, 'paragraph');
});

test('Markdown heading ids match Chinese guide anchors', () => {
  assert.equal(
    markdownHeadingId('3D 硬件仿真工作台'),
    '3d-硬件仿真工作台'
  );
  assert.equal(
    markdownHeadingId('上传、运行、停止、重启的区别'),
    '上传运行停止重启的区别'
  );

  const blocks = parseSimpleMarkdown(
    ['## 平台是什么', '内容', '## 连接诊断', '内容'].join('\n')
  );
  assert.deepEqual(
    markdownHeadings(blocks, 2).map((item) => item.id),
    ['平台是什么', '连接诊断']
  );
});
