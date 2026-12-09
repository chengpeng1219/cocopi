import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { partitionNestedCategoryBlocks } from '../src/lib/maixcam2Groups.js';
import {
  COCOPI2_CATEGORY_STYLES,
  getMaixcam2CategoryStyle,
} from '../src/lib/maixcam2CategoryStyles.js';

const toolbox = JSON.parse(
  fs.readFileSync('maixcam2-block-kit/toolbox.json', 'utf8')
);

test('nested categories assign every hardware, media and AI block exactly once', () => {
  for (const [parentId, expectedCount] of [
    ['catAI', 88],
    ['ExtendedFunction', 28],
    ['AI', 159]
  ]) {
    const category = toolbox.categories.find((item) => item.id === parentId);
    const groups = partitionNestedCategoryBlocks(
      parentId,
      category.blocks,
      'zh-hans'
    );
    const assigned = groups.flatMap((group) => group.blocks);
    assert.equal(assigned.length, expectedCount);
    assert.equal(new Set(assigned).size, expectedCount);
    assert.deepEqual(new Set(assigned), new Set(category.blocks));
  }
});

test('nested category labels follow the selected language', () => {
  const blocks = toolbox.categories.find((item) => item.id === 'AI').blocks;
  const simplified = partitionNestedCategoryBlocks('AI', blocks, 'zh-hans');
  const english = partitionNestedCategoryBlocks('AI', blocks, 'en');
  assert.deepEqual(
    simplified.map((group) => group.name),
    ['AI 视觉', 'LLM 大模型', '大模型（需 4G）', 'AI 听觉']
  );
  assert.equal(english[0].name, 'AI vision');
});

test('Bluetooth blocks are grouped under basic hardware', () => {
  const blocks = toolbox.categories.find((item) => item.id === 'catAI').blocks;
  const groups = partitionNestedCategoryBlocks('catAI', blocks, 'zh-hans');
  const bluetooth = groups.find((group) => group.id === 'catHwBluetooth');

  assert.ok(bluetooth);
  assert.equal(bluetooth.name, '蓝牙');
  assert.equal(bluetooth.blocks.length, 19);
  assert.ok(bluetooth.blocks.every((type) => type.startsWith('maixcam2_ble_')));
});

test('IoT and extension blocks keep long flyouts split into subcategories', () => {
  const expectations = [
    {
      parentId: 'catIot',
      names: ['Wi-Fi', 'Web 服务', '云端'],
      counts: [5, 11, 3]
    },
    {
      parentId: 'catExtensions',
      names: ['灯带', '蜂鸣器与时钟'],
      counts: [5, 7]
    }
  ];
  for (const expectation of expectations) {
    const category = toolbox.categories.find(
      (item) => item.id === expectation.parentId
    );
    const groups = partitionNestedCategoryBlocks(
      expectation.parentId,
      category.blocks,
      'zh-hans'
    );
    assert.deepEqual(
      groups.map((group) => group.name),
      expectation.names
    );
    assert.deepEqual(
      groups.map((group) => group.blocks.length),
      expectation.counts
    );
    assert.equal(
      new Set(groups.flatMap((group) => group.blocks)).size,
      category.blocks.length
    );
  }
});

test('basic hardware has no Other group and IoT omits IFTTT/ThingSpeak', () => {
  const hardware = toolbox.categories.find((item) => item.id === 'catAI');
  const hardwareGroups = partitionNestedCategoryBlocks(
    'catAI',
    hardware.blocks,
    'zh-hans'
  );
  assert.equal(
    hardwareGroups.some((group) => group.id === 'catAIOther'),
    false
  );

  const iot = toolbox.categories.find((item) => item.id === 'catIot');
  const iotGroups = partitionNestedCategoryBlocks(
    'catIot',
    iot.blocks,
    'zh-hans'
  );
  assert.equal(
    iotGroups.some((group) => group.id === 'catIotService'),
    false
  );
  const iotBlocks = new Set(iot.blocks);
  for (const type of [
    'esp32_main_controller_ifttt_send_data',
    'esp32_main_controller_ifttt_touched',
    'iot_service_thingspeak',
    'iot_service_thingspeak_read',
    'iot_service_thingspeak_read_total',
    'iot_service_thingspeak_read_specific'
  ]) {
    assert.equal(iotBlocks.has(type), false, `${type} remains in IoT`);
  }
});

test('1G device profiles hide and exclude 4G-only AI blocks', () => {
  const blocks = toolbox.categories.find((item) => item.id === 'AI').blocks;
  const hidden = blocks.filter((type) => /^maixcam2_(asr4g|sd)_/.test(type));
  const groups = partitionNestedCategoryBlocks('AI', blocks, 'zh-hans', {
    allowFourGigabyteModels: false
  });
  const assigned = groups.flatMap((group) => group.blocks);

  assert.ok(hidden.length > 0);
  assert.equal(groups.some((group) => group.id === 'catAiCellular'), false);
  assert.equal(assigned.length, blocks.length - hidden.length);
  assert.equal(
    assigned.some((type) => /^maixcam2_(asr4g|sd)_/.test(type)),
    false
  );
});

test('every visible category has a unique colour and an icon', () => {
  const categories = toolbox.categories.filter(
    (category) => category.name !== 'Python'
  );
  const categoryIds = categories.map((category) => category.id);
  for (const category of categories) {
    for (const group of partitionNestedCategoryBlocks(
      category.id,
      category.blocks || [],
      'zh-hans'
    )) {
      categoryIds.push(group.id);
      assert.equal(group.colour, getMaixcam2CategoryStyle(group.id).colour);
    }
  }

  const colours = categoryIds.map(
    (id) => getMaixcam2CategoryStyle(id).colour
  );
  assert.equal(new Set(colours).size, categoryIds.length);
  for (const id of categoryIds) {
    const style = COCOPI2_CATEGORY_STYLES[id];
    assert.ok(style, `missing category style: ${id}`);
    assert.match(style.colour, /^#[0-9a-f]{6}$/i);
    assert.ok(style.icon);
  }
  const allColours = Object.values(COCOPI2_CATEGORY_STYLES).map(
    (style) => style.colour
  );
  assert.equal(new Set(allColours).size, allColours.length);
});
