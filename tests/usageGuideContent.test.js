import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { USAGE_GUIDE_CONTENT } from '../src/data/usageGuideContent.js';

test('usage guide content is complete in every supported language', () => {
  for (const language of ['zh-hans', 'zh-hant', 'en']) {
    const content = USAGE_GUIDE_CONTENT[language];
    assert.ok(content, `missing language: ${language}`);
    assert.equal(content.intro.highlights.length, 4);
    assert.equal(content.quickStart.steps.length, 5);
    assert.equal(content.ports.groups.length, 4);
    assert.equal(content.website.steps.length, 6);
    assert.equal(content.faq.items.length, 5);
    assert.ok(content.safety.items.length >= 4);
    for (const key of ['intro', 'hardware', 'quickStart', 'website', 'faq']) {
      assert.ok(content.nav[key], `${language} missing nav label: ${key}`);
    }
  }
});

test('detailed Chinese guide and screenshots are available to the web page', () => {
  const markdown = fs.readFileSync(
    'docs/cocopi-platform-complete-user-guide.md',
    'utf8'
  );
  for (const heading of [
    '第一次连接设备',
    '连接诊断',
    '上传、运行、停止、重启的区别',
    '人脸检测和人脸识别',
    '蓝牙通信完整教程',
    '常见故障排查'
  ]) {
    assert.match(markdown, new RegExp(`## ${heading}`));
  }
  const images = [...markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(
    (match) => match[1]
  );
  assert.ok(images.length >= 9);
  for (const image of images) {
    const filename = path.basename(image);
    assert.equal(
      fs.existsSync(
        path.resolve(
          'public/guide-assets/cocopi-platform-user-guide',
          filename
        )
      ),
      true,
      `missing public guide image: ${filename}`
    );
  }
});
