import test from 'node:test';
import assert from 'node:assert/strict';
import * as Blockly from 'blockly';
import {
  buildMaixPythonPreamble,
  collectMaixCodeCapabilities,
  createStarterWorkspaceState,
  generateMaixPython,
  getMaixToolbox,
  normalizePythonImports
} from '../src/lib/maixBlocks.js';

function loadWorkspace(state) {
  const workspace = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(state, workspace);
  return workspace;
}

function onStartState(bodyBlock) {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'maix_on_start',
          x: 40,
          y: 48,
          inputs: {
            DO: {
              block: bodyBlock
            }
          }
        }
      ]
    }
  };
}

test('starter block program generates runnable MaixCAM2 Python', () => {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(createStarterWorkspaceState(), workspace);
    const code = generateMaixPython(workspace);

    assert.match(code, /from maix import app, camera, display, image/);
    assert.match(code, /cam = camera\.Camera\(\)/);
    assert.match(code, /disp = display\.Display\(\)/);
    assert.match(code, /while not app\.need_exit\(\):/);
    assert.match(code, /\[APP_READY\]/);
    assert.doesNotMatch(code, /while True/);
    assert.doesNotMatch(code, /\/dev\/fb/);
    assert.doesNotMatch(code, /touch = touchscreen\.TouchScreen\(\)/);
    assert.doesNotMatch(code, /def maix_draw_rect\(/);
  } finally {
    workspace.dispose();
  }
});

test('empty Blockly workspace produces no Python preview', () => {
  const workspace = new Blockly.Workspace();
  try {
    assert.equal(generateMaixPython(workspace), '');
  } finally {
    workspace.dispose();
  }
});

test('Blockly toolbox and starter text support English and Hong Kong Chinese', () => {
  const english = getMaixToolbox('en');
  const traditional = getMaixToolbox('zh-hant');

  assert.equal(english.contents[0].name, 'Program');
  assert.equal(traditional.contents[0].name, '程式');
  assert.match(
    JSON.stringify(createStarterWorkspaceState('en')),
    /cocopi2 is ready/
  );
  assert.match(
    JSON.stringify(createStarterWorkspaceState('zh-hant')),
    /cocopi2 已就緒/
  );
});

test('starter capabilities only initialize hardware that the program uses', () => {
  const workspace = loadWorkspace(
    onStartState({
      type: 'maix_delay',
      inputs: {
        SECONDS: {
          shadow: {
            type: 'math_number',
            fields: { NUM: 0.1 }
          }
        }
      }
    })
  );
  try {
    const capabilities = collectMaixCodeCapabilities(workspace);
    const code = generateMaixPython(workspace);

    assert.deepEqual(capabilities, {
      app: true,
      camera: false,
      display: false,
      image: false,
      touchscreen: false,
      time: true,
      drawText: false,
      drawRect: false
    });
    assert.match(code, /from maix import app/);
    assert.match(code, /import time/);
    assert.doesNotMatch(code, /camera\.Camera/);
    assert.doesNotMatch(code, /display\.Display/);
    assert.doesNotMatch(code, /touchscreen\.TouchScreen/);
  } finally {
    workspace.dispose();
  }
});

test('touch-only programs do not initialize camera or display', () => {
  const workspace = loadWorkspace(
    onStartState({
      type: 'controls_if',
      inputs: {
        IF0: {
          block: { type: 'maix_touch_pressed' }
        }
      }
    })
  );
  try {
    const capabilities = collectMaixCodeCapabilities(workspace);
    const code = generateMaixPython(workspace);

    assert.equal(capabilities.touchscreen, true);
    assert.equal(capabilities.camera, false);
    assert.equal(capabilities.display, false);
    assert.match(code, /from maix import app, touchscreen/);
    assert.match(code, /touch = touchscreen\.TouchScreen\(\)/);
    assert.doesNotMatch(code, /camera\.Camera/);
    assert.doesNotMatch(code, /display\.Display/);
  } finally {
    workspace.dispose();
  }
});

test('Python import normalization merges modules and removes duplicates', () => {
  const input = [
    'from maix import camera',
    'from maix import image',
    'import os',
    'import os',
    'from maix import camera',
    'print("ready")'
  ].join('\n');

  assert.equal(
    normalizePythonImports(input),
    [
      'from maix import camera, image',
      'import os',
      'print("ready")'
    ].join('\n')
  );
});

test('preamble builder emits only requested helpers', () => {
  const preamble = buildMaixPythonPreamble({
    app: true,
    camera: true,
    display: true,
    image: true,
    drawText: true
  });

  assert.match(preamble, /from maix import app, camera, display, image/);
  assert.match(preamble, /def maix_draw_text/);
  assert.doesNotMatch(preamble, /touchscreen/);
  assert.doesNotMatch(preamble, /def maix_draw_rect/);
});
