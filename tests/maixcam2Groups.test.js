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
    ['catAI', 52],
    ['ExtendedFunction', 28],
    ['AI', 148]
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
