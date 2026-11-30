import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPromptIntent,
  validatePromptIntent
} from '../src/lib/aiPromptIntent.js';
import { generateLocalMaixPyFallback } from '../src/data/maixpy.js';
import { validateMaixPyCode } from '../src/lib/maixpyValidator.js';

const BASE = `
from maix import display, image
import time

disp = display.Display()
canvas = image.Image(640, 480)
print("[APP_READY]")
`;

test('clock prompts reject static text-only programs', () => {
  const code = `${BASE}
while True:
    canvas.draw_string(20, 40, "实时时间", scale = 2, color = image.Color.from_rgb(255,255,255))
    disp.show(canvas)
    time.sleep(0.05)
`;
  assert.deepEqual(detectPromptIntent('显示实时时间'), {
    wantsClock: true,
    wantsAnimation: false,
    wantsDog: false
  });
  assert.ok(validatePromptIntent('显示实时时间', code).length > 0);
});

test('clock prompts accept programs that read and redraw system time', () => {
  const code = `${BASE}
while True:
    now = time.strftime("%H:%M:%S")
    canvas.clear()
    canvas.draw_string(20, 40, now, scale = 2, color = image.Color.from_rgb(255,255,255))
    disp.show(canvas)
    time.sleep(0.05)
`;
  assert.deepEqual(validatePromptIntent('显示实时时间', code), []);
});

test('animation prompts reject a static text placeholder', () => {
  const code = `${BASE}
while True:
    canvas.draw_string(20, 40, "小狗跑步动画", scale = 2, color = image.Color.from_rgb(255,255,255))
    disp.show(canvas)
    time.sleep(0.05)
`;
  assert.ok(validatePromptIntent('小狗跑步动画', code).length > 0);
});

test('animation prompts accept frame-based shape animation', () => {
  const code = `${BASE}
import math
frame = 0
while True:
    canvas.clear()
    x = 100 + math.sin(frame * 0.2) * 80
    canvas.draw_rect(int(x), 120, 80, 50, color = image.Color.from_rgb(200,140,70), thickness = -1)
    canvas.draw_circle(int(x + 20), 110, 8, color = image.Color.from_rgb(20,20,20), thickness = -1)
    disp.show(canvas)
    frame += 1
    time.sleep(0.04)
`;
  assert.deepEqual(validatePromptIntent('小狗跑步动画', code), []);
});

test('local fallback creates dynamic clock and dog animation programs', () => {
  const clockCode = generateLocalMaixPyFallback(
    '在画面中显示欢迎使用coopi，并且显示实时时间'
  );
  assert.match(clockCode, /time\.strftime\(/);
  assert.match(clockCode, /欢迎使用coopi/);
  assert.ok(validateMaixPyCode(clockCode).valid);
  assert.deepEqual(
    validatePromptIntent('在画面中显示欢迎使用coopi，并且显示实时时间', clockCode),
    []
  );

  const dogCode = generateLocalMaixPyFallback('小狗跑步动画');
  assert.match(dogCode, /draw_dog/);
  assert.match(dogCode, /draw_rect/);
  assert.match(dogCode, /draw_circle/);
  assert.match(dogCode, /frame \+= 1/);
  assert.ok(validateMaixPyCode(dogCode).valid);
  assert.deepEqual(validatePromptIntent('小狗跑步动画', dogCode), []);
  assert.ok(dogCode.indexOf('[APP_READY]') < dogCode.indexOf('while True:'));
});
