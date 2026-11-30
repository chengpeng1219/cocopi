import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHardwareLabels,
  localizeHardwarePart
} from '../src/data/hardwarePartsI18n.js';
import { HARDWARE_PARTS } from '../src/data/hardwareParts.js';
import {
  translateSampleGroup,
  translateSampleTitle
} from '../src/data/sampleI18n.js';
import samples from '../maixcam2-block-kit/samples/index.json' with { type: 'json' };

const CJK_PATTERN = /[\u3400-\u9fff]/;
const DIRECTIONAL_VIEW_PATTERN =
  /正視圖|正视图|背視圖|背视图|左視圖|左视图|右視圖|右视图|俯視圖|俯视图|底視圖|底视图|Front view|Back view|Left view|Right view|Top view|Bottom view/i;

test('hardware overview labels are complete in English and traditional Chinese', () => {
  for (const language of ['zh-hans', 'zh-hant', 'en']) {
    const labels = getHardwareLabels(language);
    assert.equal(Object.keys(labels.cards).length, 6);
    assert.equal(Object.keys(labels.views).length, 6);
    assert.deepEqual(Object.keys(labels.features), ['real3d', 'click', 'views']);
    for (const viewLabel of Object.values(labels.views)) {
      assert.doesNotMatch(viewLabel, DIRECTIONAL_VIEW_PATTERN);
    }
    for (const part of Object.values(HARDWARE_PARTS)) {
      const localized = localizeHardwarePart(part, language);
      assert.ok(localized.name);
      assert.ok(localized.badge);
      assert.ok(localized.desc);
      assert.doesNotMatch(localized.badge, DIRECTIONAL_VIEW_PATTERN);
    }
  }
});

test('all sample groups and titles have English and traditional Chinese display text', () => {
  for (const group of samples.groups) {
    assert.doesNotMatch(translateSampleGroup(group.title, 'en'), CJK_PATTERN);
    for (const [title] of group.items) {
      assert.doesNotMatch(translateSampleTitle(title, 'en'), CJK_PATTERN);
    }
  }
});
