import test from 'node:test';
import assert from 'node:assert/strict';
import { convertPythonToBlockState } from '../src/lib/pythonToBlocks.js';
import { validateMaixPyCode } from '../src/lib/maixpyValidator.js';

function blockSequence(state) {
  const blocks = [];
  for (const topBlock of state.blocks.blocks) {
    let block = topBlock;
    while (block) {
      blocks.push(block);
      block = block.next?.block || null;
    }
  }
  return blocks;
}

test('Python conversion preserves unsupported code in custom blocks', () => {
  const source = [
    'import custom_module',
    'count = 1',
    '',
    'while True:',
    '    disp.show(camera)',
    '    count += 1'
  ].join('\n');
  const result = convertPythonToBlockState(source);
  const sequence = blockSequence(result.state);

  assert.equal(sequence[0].type, 'custom_python_statement');
  assert.equal(
    sequence[0].extraState.code,
    'import custom_module'
  );
  assert.equal(sequence[1].type, 'variables_set');
  const loop = sequence[2];
  assert.equal(loop.type, 'controls_whileUntil');
  assert.equal(loop.fields.MODE, 'WHILE');
  assert.equal(loop.inputs.DO.block.type, 'custom_python_statement');
  assert.match(
    loop.inputs.DO.block.extraState.code,
    /disp\.show\(camera\)/
  );
  assert.equal(
    loop.inputs.DO.block.next.block.type,
    'variables_set'
  );
  assert.equal(result.stats.customBlocks, 2);
  assert.equal(result.stats.nativeBlocks, 8);
});

test('Python conversion maps variable assignments and expressions', () => {
  const result = convertPythonToBlockState(
    ['name = "cocopi2"', 'count = 3', 'copy = name'].join('\n')
  );
  const sequence = blockSequence(result.state);
  assert.deepEqual(
    sequence.map((block) => block.type),
    [
      'variables_set',
      'variables_set',
      'variables_set'
    ]
  );
  assert.equal(result.state.variables.length, 3);
  assert.equal(sequence[0].inputs.VALUE.block.type, 'text');
});

test('Python conversion maps arithmetic and conversion functions', () => {
  const result = convertPythonToBlockState(
    ['frame += 1', 'speed = math.sin(frame) * 2', 'x = int(speed)'].join(
      '\n'
    )
  );
  const sequence = blockSequence(result.state);
  assert.deepEqual(
    sequence.map((block) => block.type),
    ['variables_set', 'variables_set', 'variables_set']
  );
  assert.equal(
    sequence[0].inputs.VALUE.block.type,
    'math_arithmetic'
  );
  assert.equal(
    sequence[1].inputs.VALUE.block.type,
    'math_arithmetic'
  );
  assert.equal(
    sequence[2].inputs.VALUE.block.type,
    'math_convert'
  );
});

test('Python conversion maps if and else branches to native condition blocks', () => {
  const result = convertPythonToBlockState(
    [
      'value = 1',
      'if value > 0:',
      '    value += 1',
      'else:',
      '    value = 0'
    ].join('\n')
  );
  const conditional = blockSequence(result.state)[1];
  assert.equal(conditional.type, 'controls_if');
  assert.equal(conditional.extraState.hasElse, true);
  assert.equal(conditional.inputs.IF0.block.type, 'logic_compare');
  assert.equal(conditional.inputs.DO0.block.type, 'variables_set');
  assert.equal(conditional.inputs.ELSE.block.type, 'variables_set');
});

test('Python conversion maps elif branches to native condition blocks', () => {
  const result = convertPythonToBlockState(
    [
      'score = 2',
      'if score > 3:',
      '    level = 3',
      'elif score > 1:',
      '    level = 2',
      'else:',
      '    level = 1'
    ].join('\n')
  );
  const conditional = blockSequence(result.state)[1];
  assert.equal(conditional.type, 'controls_if');
  assert.equal(conditional.extraState.elseIfCount, 1);
  assert.equal(conditional.extraState.hasElse, true);
  assert.equal(conditional.inputs.IF1.block.type, 'logic_compare');
  assert.equal(conditional.inputs.DO1.block.type, 'variables_set');
  assert.equal(conditional.inputs.ELSE.block.type, 'variables_set');
});

test('reserved hardware names stay lossless instead of being renamed', () => {
  const result = convertPythonToBlockState('touch = touchscreen.TouchScreen()');
  assert.equal(result.state.blocks.blocks[0].type, 'custom_python_statement');
  assert.equal(
    result.state.blocks.blocks[0].extraState.code,
    'touch = touchscreen.TouchScreen()'
  );
});

test('Python conversion maps function definitions and calls to procedures', () => {
  const result = convertPythonToBlockState(
    [
      'def move_head(canvas, x):',
      '    y = x + 10',
      '    canvas.draw_circle(x, y, 8)',
      '',
      'move_head(canvas, 20)'
    ].join('\n')
  );
  const sequence = blockSequence(result.state);
  const definition = sequence[0];
  const call = sequence[1];
  assert.equal(definition.type, 'procedures_defnoreturn');
  assert.equal(definition.fields.NAME, 'move_head');
  assert.deepEqual(
    definition.extraState.params.map((parameter) => parameter.name),
    ['canvas', 'x']
  );
  assert.equal(call.type, 'procedures_callnoreturn');
  assert.equal(call.extraState.name, 'move_head');
  assert.deepEqual(call.extraState.params, ['canvas', 'x']);
});

test('Python conversion maps common MaixPy calls to existing blocks', () => {
  const result = convertPythonToBlockState(
    [
      'cam = camera.Camera(640, 480)',
      'canvas = image.Image(640, 480, bg=image.COLOR_BLACK)',
      'while True:',
      '    img = cam.read()',
      '    canvas.clear()',
      '    canvas.draw_circle(10, 20, 8, color=image.Color.from_rgb(255,0,0), thickness=-1)',
      '    canvas.draw_string(10, 20, "hello", scale=2, color=image.Color.from_rgb(0,255,0))',
      '    time.sleep(0.05)',
      '    print("ready")'
    ].join('\n')
  );
  const types = new Set(Object.keys(result.stats.blockTypes));
  for (const type of [
    'ai_camera_init',
    'ai_lcd_createnonecarvas',
    'ai_camera_snapshot',
    'ai_lcd_clearcanvas',
    'ai_lcd_drawcirclecarvas',
    'ai_lcd_textcarvas',
    'time_delayseconds',
    'serial_comm_print'
  ]) {
    assert.equal(types.has(type), true, `missing mapped block: ${type}`);
  }
});

test('screen setup blocks absorb font and display initialization', () => {
  const result = convertPythonToBlockState(
    [
      "image.load_font('cocopi', '/font.otf', size=20)",
      "image.set_default_font('cocopi')",
      'disp = display.Display()'
    ].join('\n')
  );
  assert.equal(result.state.blocks.blocks.length, 1);
  assert.equal(result.state.blocks.blocks[0].type, 'ai_lcd_screeninit');
  assert.equal(result.stats.customBlocks, 0);
});

test('screen boilerplate and display wrappers are absorbed by native blocks', () => {
  const result = convertPythonToBlockState(
    [
      'disp = display.Display()',
      'DISP_W = disp.width()',
      'DISP_H = disp.height()',
      'ScreenOrientation = False',
      'CAM_W, CAM_H = DISP_W, DISP_H',
      '_canvas_w = 640',
      '_canvas_h =  480',
      '_canvas_x, _canvas_y = 0, 0',
      'def v831_display_show_canvas(displayShow):',
      '    if ScreenOrientation:',
      '        disp.show(displayShow)',
      '    else:',
      '        disp.show(displayShow)',
      'while True:',
      '    v831_display_show_canvas(canvas)'
    ].join('\n')
  );
  assert.equal(result.state.blocks.blocks[0].type, 'ai_lcd_screeninit');
  assert.equal(
    result.state.blocks.blocks.some(
      (block) => block.type === 'procedures_defnoreturn'
    ),
    false
  );
  assert.equal(
    JSON.stringify(result.state).includes('DISP_W'),
    false
  );
  assert.equal(
    JSON.stringify(result.state).includes('ai_lcd_showcarvas_set_display'),
    true
  );
  assert.equal(JSON.stringify(result.state).includes('_canvas_h'), false);
});

test('imports covered by native blocks are removed when unused', () => {
  const result = convertPythonToBlockState(
    [
      'from maix import display, image, camera, app',
      'import os',
      'import base64',
      'import time',
      'disp = display.Display()',
      'while True:',
      '    disp.show(canvas)',
      '    time.sleep(0.05)'
    ].join('\n')
  );
  const serialized = JSON.stringify(result.state);
  assert.equal(serialized.includes('import os'), false);
  assert.equal(serialized.includes('import base64'), false);
  assert.equal(serialized.includes('import time'), false);
  assert.equal(serialized.includes('from maix import'), false);
});

test('unused standard imports are removed but used math stays', () => {
  const unused = convertPythonToBlockState('import os');
  assert.equal(JSON.stringify(unused.state).includes('import os'), false);
  const used = convertPythonToBlockState(
    ['import math', 'value = math.sin(angle)'].join('\n')
  );
  assert.equal(JSON.stringify(used.state).includes('import math'), true);
});

test('range loops and random calls use native blocks and prune random import', () => {
  const result = convertPythonToBlockState(
    [
      'import random',
      'stars = []',
      'for i in range(160):',
      '    stars.append(random.randint(-100, 500))'
    ].join('\n')
  );
  const serialized = JSON.stringify(result.state);
  assert.equal(serialized.includes('math_random_int'), true);
  assert.equal(serialized.includes('controls_for'), true);
  assert.equal(serialized.includes('import random'), false);
  const forLoop = blockSequence(result.state).find(
    (block) => block.type === 'controls_for'
  );
  assert.equal(forLoop.fields.VAR.name, 'i');
  assert.equal(forLoop.inputs.FROM.block.fields.NUM, 0);
  assert.equal(forLoop.inputs.TO.block.fields.NUM, 159);
});

test('list append with a non-scalar item falls back without invalid connections', () => {
  const result = convertPythonToBlockState(
    ['points = []', 'points.append([1, 2, 3])'].join('\n')
  );
  const sequence = blockSequence(result.state);
  assert.equal(sequence[1].type, 'custom_python_statement');
  assert.equal(
    sequence[1].extraState.code,
    'points.append([1, 2, 3])'
  );
  assert.equal(
    JSON.stringify(result.state).includes('lists_append'),
    false
  );
});

test('face detection loops and multiline drawing calls map to native blocks', () => {
  const result = convertPythonToBlockState(
    [
      'faceDetector = nn.YOLO11(model="/root/models/yolo11s_face.mud")',
      'while True:',
      '    img_cam = cam.read()',
      '    faces = faceDetector.detect(img_cam, conf_th=0.4, iou_th=0.45)',
      '    for f in faces:',
      '        img_cam.draw_rect(',
      '            f.x, f.y, f.w, f.h,',
      '            color=image.Color.from_rgb(255, 0, 0),',
      '            thickness=2',
      '        )',
      '        img_cam.draw_string(',
      '            10, 10, "Faces: " + str(len(faces)), scale=1.2,',
      '            color=image.Color.from_rgb(0, 255, 0),',
      '            thickness=1',
      '        )',
      '        count = len(faces)'
    ].join('\n')
  );
  const types = new Set(Object.keys(result.stats.blockTypes));
  for (const type of [
    'ai_model_face_recognition_init',
    'ai_model_face_recognition_load',
    'controls_forEach',
    'ai_lcd_draw_rectangle',
    'ai_lcd_textcarvas',
    'ai_model_face'
  ]) {
    assert.equal(types.has(type), true, `missing mapped block: ${type}`);
  }
  assert.ok(result.stats.customBlocks <= 1);
});

test('multiline literals remove inline comments without swallowing brackets', () => {
  const result = convertPythonToBlockState(
    [
      'planets = [',
      '    (55, 4, 2.0, image.Color.from_rgb(180, 180, 180), 0.0),  # 水星',
      '    (85, 6, 3.2, image.Color.from_rgb(230, 200, 120), 1.2),   # 金星',
      '    (120, 7, 4.5, image.Color.from_rgb(80, 150, 255), 2.4),   # 地球',
      ']'
    ].join('\n')
  );
  const serialized = JSON.stringify(result.state);
  assert.equal(serialized.includes('# 水星'), false);
  assert.equal(serialized.includes('# 金星'), false);
  assert.equal(serialized.includes('# 地球'), false);
  const valueBlock = blockSequence(result.state)[0].inputs.VALUE.block;
  assert.equal(valueBlock.type, 'custom_python_expression');
  assert.match(valueBlock.extraState.code, /\]$/);
  assert.equal(
    validateMaixPyCode(
      `from maix import image\nplanets = ${valueBlock.extraState.code}`
    ).valid,
    true
  );
});

test('empty Python code produces an empty Blockly state', () => {
  const result = convertPythonToBlockState('');
  assert.deepEqual(result.state.blocks.blocks, []);
  assert.equal(result.stats.totalBlocks, 0);
});
