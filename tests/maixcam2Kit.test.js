import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const kitRoot = path.resolve('maixcam2-block-kit');
const manifest = JSON.parse(
  fs.readFileSync(path.join(kitRoot, 'manifest.json'), 'utf8')
);
const toolbox = JSON.parse(
  fs.readFileSync(path.join(kitRoot, 'toolbox.json'), 'utf8')
);
const samples = JSON.parse(
  fs.readFileSync(path.join(kitRoot, 'samples/index.json'), 'utf8')
);

test('MaixCAM2 kit contains every declared block and runtime file', () => {
  for (const filename of manifest.blockFiles) {
    assert.equal(
      fs.existsSync(path.join(kitRoot, filename)),
      true,
      `missing block file: ${filename}`
    );
  }
  for (const filename of manifest.runtimeFiles) {
    assert.equal(
      fs.existsSync(path.join(kitRoot, filename)),
      true,
      `missing runtime file: ${filename}`
    );
  }
});

test('MaixCAM2 toolbox contains only allowed categories and block types', () => {
  const expectedCategories = [
    '逻辑',
    '循环',
    '数学运算',
    '变量',
    '文字',
    '列表',
    '字典',
    '元组',
    '集合',
    '函数',
    'Python',
    '时间',
    '串口打印',
    'cocopi2 设备',
    '媒体处理',
    'cocopi2 AI'
  ];
  const actualCategories = toolbox.categories.map((item) => item.name);
  assert.deepEqual(actualCategories, expectedCategories);
  assert.equal(new Set(toolbox.blockTypes).size, 358);
  assert.equal(manifest.toolboxBlockTypeCount, 358);
  assert.doesNotMatch(
    actualCategories.join(' '),
    /物联网|IoT|AIGC|扩展板|micro:bit|讯飞云/i
  );
});

test('all 52 MaixCAM2 examples exist and are indexed', () => {
  const indexedItems = samples.groups.flatMap((group) => group.items);
  assert.equal(samples.groups.length, 10);
  assert.equal(indexedItems.length, 52);
  for (const [, filename] of indexedItems) {
    assert.equal(
      fs.existsSync(path.join(kitRoot, 'samples', filename)),
      true,
      `missing sample: ${filename}`
    );
  }
});

test('browser sample XML stays in sync with source sample XML', () => {
  for (const [, filename] of samples.groups.flatMap((group) => group.items)) {
    const source = fs.readFileSync(
      path.join(kitRoot, 'samples', filename),
      'utf8'
    );
    const publicCopy = fs.readFileSync(
      path.resolve('public/maixcam2-block-kit/samples', filename),
      'utf8'
    );
    assert.equal(publicCopy, source, `sample copy differs: ${filename}`);
  }
});

test('focused screen samples use only the element families named by the sample', () => {
  const sampleTypes = (filename) => {
    const source = fs.readFileSync(
      path.join(kitRoot, 'samples', filename),
      'utf8'
    );
    return new Set(
      [...source.matchAll(/<block type="([^"]+)"/g)].map(
        (match) => match[1]
      )
    );
  };
  const common = [
    'ai_lcd_screeninit',
    'ai_lcd_createnonecarvas',
    'ai_lcd_showcarvas_set_cord',
    'ai_lcd_showcarvas_set_display',
    'lcd_set_width_height',
    'lcd_set_position',
    'lcd_set_color',
    'controls_repeat_forever',
    'time_delay',
    'math_number'
  ];

  const lineAndCircle = sampleTypes('pi2/screen/s1-line-circle.xml');
  const textOnly = sampleTypes('pi2/screen/s2a-text.xml');
  const allowedLineAndCircle = new Set([
    ...common,
    'ai_lcd_linecarvas',
    'ai_lcd_drawcirclecarvas'
  ]);
  const allowedText = new Set([...common, 'ai_lcd_textcarvas', 'text']);

  for (const type of lineAndCircle) {
    assert.ok(allowedLineAndCircle.has(type), `unexpected line/circle block: ${type}`);
  }
  for (const type of textOnly) {
    assert.ok(allowedText.has(type), `unexpected text block: ${type}`);
  }
});

test('every media asset referenced by migrated blocks is present', () => {
  const sourceFiles = manifest.blockFiles
    .filter(
      (filename) =>
        filename === 'blocks/ai.js' ||
        filename.includes('maixcam2_')
    )
    .map((filename) => path.join(kitRoot, filename))
    .concat(
      manifest.runtimeFiles
        .filter((filename) => filename.endsWith('.js'))
        .map((filename) => path.join(kitRoot, filename))
    );
  const assets = new Set();
  for (const filename of sourceFiles) {
    const source = fs.readFileSync(filename, 'utf8');
    for (const match of source.matchAll(/blockly\/media\/([A-Za-z0-9_./-]+)/g)) {
      assets.add(match[1]);
    }
  }
  for (const asset of assets) {
    assert.equal(
      fs.existsSync(path.resolve('public/maixcam2-block-kit/media', asset)),
      true,
      `missing media asset: ${asset}`
    );
  }
});

test('complete locale sources define the migrated Chinese block labels', () => {
  const source = fs.readFileSync(
    path.join(kitRoot, 'i18n/zh-hans.js'),
    'utf8'
  );
  const messages = {};
  new Function('Blockly', 'goog', source)(
    { Msg: messages, Categories: {} },
    { provide() {}, require() {} }
  );
  for (const key of [
    'ARD_TIME_DELAY',
    'ARD_TIME_MS',
    'ARD_TIME_DELAY_seconds',
    'maixcam2_touch_down',
    'maixcam2_touch_up',
    'maixcam2_pose_detect',
    'maixcam2_pose_count',
    'maixcam2_pose_list',
    'maixcam2_seg_init',
    'maixcam2_hand_detect',
    'maixcam2_obb_detect',
    'maixcam2_ocr_detect',
    'maixcam2_yworld_detect'
  ]) {
    assert.ok(messages[key], `missing Chinese block message: ${key}`);
  }
  assert.equal(messages.ARD_TIME_DELAY, '等待');
  assert.equal(messages.maixcam2_touch_down, '触摸刚按下？');
  assert.equal(messages.maixcam2_pose_detect, '检测人体关键点，图像源为:');
});

test('power blocks generate the real CocoPi servo and DC motor APIs', () => {
  const source = fs.readFileSync(
    path.join(kitRoot, 'blocks/maixcam2_power.js'),
    'utf8'
  );
  assert.match(source, /address=0x40/);
  assert.match(source, /extServo\(_ext_pca,/);
  assert.match(source, /\.position\(/);
  assert.match(source, /address=0x41/);
  assert.match(source, /extDcMotor\(_ext_pca_m12,/);
  assert.match(source, /\.speedControl\(/);
  assert.doesNotMatch(source, /from servo import Servo/);
  assert.doesNotMatch(source, /_cocopi_run_motor/);
});

test('screen and camera initialization keep dependency order in both block orders', () => {
  const screenSource = fs.readFileSync(
    path.join(kitRoot, 'blocks/maixcam2_screen.js'),
    'utf8'
  );
  const cameraSource = fs.readFileSync(
    path.join(kitRoot, 'blocks/maixcam2_camera.js'),
    'utf8'
  );

  const createGenerator = () => {
    const definitions = {};
    const python = {
      definitions_: definitions,
      addVariable(name, code, overwrite = false) {
        const key = `cocopi_variable_${name}`;
        if (overwrite || !definitions[key]) definitions[key] = code;
      },
      moveVariableToEnd(name, code) {
        const key = `cocopi_variable_${name}`;
        delete definitions[key];
        definitions[key] = code;
      }
    };
    const Blockly = {
      Blocks: {},
      Python: python,
      Msg: {}
    };
    const goog = { provide() {}, require() {} };
    new Function('Blockly', 'goog', screenSource)(Blockly, goog);
    new Function('Blockly', 'goog', cameraSource)(Blockly, goog);
    return Blockly;
  };

  const assertDependencyOrder = (definitions) => {
    const output = Object.values(definitions).join('\n');
    const displayIndex = output.indexOf('disp = display.Display()');
    const cameraWidthIndex = output.indexOf('CAM_W = DISP_W');
    const cameraIndex = output.indexOf(
      'cam = camera.Camera(CAM_W, CAM_H)'
    );

    assert.notEqual(displayIndex, -1);
    assert.notEqual(cameraWidthIndex, -1);
    assert.notEqual(cameraIndex, -1);
    assert.ok(displayIndex < cameraWidthIndex);
    assert.ok(cameraWidthIndex < cameraIndex);
  };

  const cameraFirst = createGenerator();
  cameraFirst.Python.ai_camera_init({});
  cameraFirst.Python.ai_lcd_screeninit({
    getFieldValue() {
      return 'False';
    }
  });
  assertDependencyOrder(cameraFirst.Python.definitions_);

  const screenFirst = createGenerator();
  screenFirst.Python.ai_lcd_screeninit({
    getFieldValue() {
      return 'False';
    }
  });
  screenFirst.Python.ai_camera_init({});
  assertDependencyOrder(screenFirst.Python.definitions_);
});

test('block finding and color analysis generators never emit empty arguments', () => {
  const source = fs.readFileSync(
    path.join(kitRoot, 'blocks/ai.js'),
    'utf8'
  );
  assert.equal(
    source.match(/Blockly\.Blocks\['ai_vision_find_lines'\]/g)?.length,
    1
  );

  const loadGenerator = (startMarker, endMarker) => {
    const start = source.lastIndexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    assert.notEqual(start, -1, `missing generator: ${startMarker}`);
    assert.notEqual(end, -1, `missing end marker: ${endMarker}`);
    const definitions = {};
    const Blockly = {
      Python: {
        definitions_: definitions,
        ORDER_ATOMIC: 0,
        ORDER_NONE: 99,
        variableDB_: {
          getName(name) {
            return name;
          }
        },
        valueToCode(block, inputName) {
          return block.values[inputName] || '';
        }
      },
      Variables: { NAME_TYPE: 'VARIABLE' }
    };
    new Function('Blockly', source.slice(start, end))(Blockly);
    return Blockly.Python;
  };

  const findBlobs = loadGenerator(
    "Blockly.Python['ai_vision_find_lines']",
    "Blockly.Blocks['ai_vision_find_blobs']"
  );
  const findBlock = {
    values: {},
    getFieldValue(fieldName) {
      return fieldName === 'varitem' ? 'img_v' : '';
    }
  };
  const [findCode] = findBlobs.ai_vision_find_lines(findBlock);

  assert.equal(
    findCode,
    'v831_find_blob_fun(img_v, (0, 0, img_v.width(), img_v.height()), ' +
      '[[0, 40, -128, 127, -128, 127]])'
  );
  assert.doesNotMatch(findCode, /\(,\s*,?\)/);
  assert.doesNotMatch(findCode, /\n/);
  assert.match(
    findBlobs.definitions_.v831_find_blob_fun,
    /def v831_find_blob_fun/
  );

  const colorAnalyze = loadGenerator(
    "Blockly.Python['ai_vision_color_analyze']",
    "Blockly.Blocks['ai_vision_get_blobs']"
  );
  const [colorCode] = colorAnalyze.ai_vision_color_analyze(findBlock);

  assert.equal(
    colorCode,
    'colorAnalyze(img_v, 0, 0, img_v.width(), img_v.height())'
  );
  assert.doesNotMatch(colorCode, /,\s*,/);
});
