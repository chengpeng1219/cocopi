import { detectPromptIntent } from '../lib/aiPromptIntent.js';

// AI programming prompt shared by the browser fallback and the server-side proxy.
export const MAIXPY_AI_SYSTEM_PROMPT = `你是一个专业的 CocoPi (V831) Python 编程专家。
产品品牌统一写作 cocopi2，禁止在代码、注释或说明中使用旧平台英文品牌名。
请严格按照以下 CocoPi 真机唯一支持的官方模板编写代码（绝不要使用旧版的 image.new 或 display.show() 全局函数）：

【模板 1：屏幕显示文字/图形标准结构】
\`\`\`python
from maix import display, image, camera, app
import time

image.load_font("cocopi", "/maixapp/share/font/SourceHanSansCN-Regular.otf", size = 20)
image.set_default_font("cocopi")

disp = display.Display()
DISP_W = disp.width()
DISP_H = disp.height()
ScreenOrientation = False
CAM_W, CAM_H = DISP_W, DISP_H
_canvas_x, _canvas_y = 0, 0

def v831_display_show_canvas(displayShow):
    displayShowCanvas = image.Image(CAM_W, CAM_H, bg=image.COLOR_BLACK)
    displayShowCanvas.draw_image(_canvas_x, _canvas_y, displayShow)
    if ScreenOrientation:
        disp.show(displayShowCanvas.rotate(90))
    else:
        disp.show(displayShowCanvas)

canvas = image.Image(640, 480, bg=image.COLOR_BLACK)
while True:
    canvas.draw_string(20, 40, "中文或英文内容", scale = 2, color = image.Color.from_rgb(0, 255, 0), thickness = 1)
    v831_display_show_canvas(canvas)
    time.sleep(0.05)
\`\`\`

【模板 2：摄像头采集预览标准结构】
使用 \`cam = camera.Camera(640, 480)\`，循环内 \`img_cam = cam.read()\`，用 \`img_cam.draw_string(x, y, "text", scale=1.5, color=image.Color.from_rgb(r,g,b), thickness=1)\`，然后显示。

【颜色对象规则】
- \`image.Color.from_rgb(r, g, b)\` 的返回值已经是颜色对象，可以直接传给 \`color=\`。
- 如果变量由 \`color_value = image.Color.from_rgb(...)\` 创建，后续必须写 \`color=color_value\`。
- 禁止对颜色对象再次解包：\`image.Color.from_rgb(*color_value)\` 会抛出 TypeError。
- 只有普通 RGB 元组才可以使用 \`image.Color.from_rgb(*(r, g, b))\`。

【动态需求强制规则】
- 只有用户明确要求“显示某段文字”时，才可以把文字本身画到屏幕。
- 用户提到“实时时间 / 时钟 / time / clock”时，必须在 while True 中读取系统时间（time.localtime、time.strftime 或 datetime.now）并每帧重绘，不能只显示“实时时间”这几个字。
- 用户提到“动画 / 跑步 / 移动 / 摆动 / 旋转 / animation / move”时，必须在循环中改变位置、角度、姿态或帧编号，并用 draw_rect、draw_circle、draw_line、draw_image 等图形或图像逐帧绘制；不能只把需求文字画到屏幕上。
- “小狗 / dog”必须由图形或图像组成可辨认的小狗，并体现腿部或身体的连续运动。
- print("[APP_READY]") 必须放在初始化完成之后、进入 while True 之前。
只输出纯 Python 代码。`;

function toPythonString(value) {
  return JSON.stringify(String(value));
}

function extractDisplayText(promptText) {
  const prompt = String(promptText || '').trim();
  const quoted = prompt.match(/[“"'「『]([^”"'」』]{1,40})[”"'」』]/);
  if (quoted) return quoted[1].trim();

  const display = prompt.match(/(?:显示|顯示|show)\s*([^，。；;\n]{1,40})/i);
  return display ? display[1].trim() : prompt.slice(0, 36);
}

function extractWelcomeText(promptText) {
  const prompt = String(promptText || '');
  const welcome = prompt.match(/欢迎[^，。,；;\n]{0,24}/);
  return welcome ? welcome[0].trim() : '欢迎使用 cocopi2';
}

export function generateLocalMaixPyFallback(promptText) {
  const prompt = String(promptText || '').trim();
  const intent = detectPromptIntent(prompt);
  const isCam =
    prompt.includes('相机') ||
    prompt.includes('摄像头') ||
    prompt.includes('拍') ||
    prompt.includes('预览');

  if (isCam) {
    return `from maix import display
from maix import image
from maix import camera
import time

image.load_font("cocopi", "/maixapp/share/font/SourceHanSansCN-Regular.otf", size = 20)
image.set_default_font("cocopi")

disp = display.Display()
CAM_W, CAM_H = 640, 480
ScreenOrientation = False
_img_cam_x, _img_cam_y = 0, 0

def v831_display_show_img_cam(displayShow):
    displayShowCanvas = image.Image(CAM_W, CAM_H, bg=image.COLOR_BLACK)
    displayShowCanvas.draw_image(_img_cam_x, _img_cam_y, displayShow)
    if ScreenOrientation:
        disp.show(displayShowCanvas.rotate(90))
    else:
        disp.show(displayShowCanvas)

cam = camera.Camera(CAM_W, CAM_H)
cam.set_resolution(640, 480)
print(${toPythonString(`[AI 代码运行] 已启动摄像头实时画面预览: ${prompt}`)})
print("[APP_READY]")

while True:
    img_cam = cam.read()
    img_cam.draw_string(20, 30, "AI 视觉任务运行中", scale = 2, color = image.Color.from_rgb(0, 255, 128), thickness = 1)
    img_cam.draw_string(20, 440, "640x480 | " + time.strftime("%H:%M:%S"), scale = 1.5, color = image.Color.from_rgb(255, 255, 0), thickness = 1)
    v831_display_show_img_cam(img_cam)
`;
  }

  if (intent.wantsClock) {
    const welcomeText = extractWelcomeText(prompt);
    return `from maix import display
from maix import image
import time

image.load_font("cocopi", "/maixapp/share/font/SourceHanSansCN-Regular.otf", size = 20)
image.set_default_font("cocopi")

disp = display.Display()
DISP_W = disp.width()
DISP_H = disp.height()
ScreenOrientation = False
_canvas_x, _canvas_y = 0, 0

def v831_display_show_canvas(displayShow):
    displayShowCanvas = image.Image(DISP_W, DISP_H, bg=image.COLOR_BLACK)
    displayShowCanvas.draw_image(_canvas_x, _canvas_y, displayShow)
    if ScreenOrientation:
        disp.show(displayShowCanvas.rotate(90))
    else:
        disp.show(displayShowCanvas)

canvas = image.Image(DISP_W, DISP_H, bg=image.COLOR_BLACK)
print("[APP_READY]")

while True:
    canvas.clear()
    now = time.localtime()
    date_text = time.strftime("%Y-%m-%d", now)
    time_text = time.strftime("%H:%M:%S", now)

    canvas.draw_string(30, 45, ${toPythonString(welcomeText)}, scale = 2.2, color = image.Color.from_rgb(80, 190, 255), thickness = 1)
    canvas.draw_string(30, 150, "LIVE CLOCK", scale = 1.5, color = image.Color.from_rgb(120, 135, 160), thickness = 1)
    canvas.draw_string(30, 205, time_text, scale = 5, color = image.Color.from_rgb(255, 255, 255), thickness = 2)
    canvas.draw_string(32, 310, date_text, scale = 2, color = image.Color.from_rgb(80, 220, 150), thickness = 1)
    canvas.draw_circle(560, 220, 10, color = image.Color.from_rgb(40, 210, 120), thickness = -1)

    v831_display_show_canvas(canvas)
    time.sleep(0.05)
`;
  }

  if (intent.wantsDog) {
    return `from maix import display
from maix import image
import time
import math

image.load_font("cocopi", "/maixapp/share/font/SourceHanSansCN-Regular.otf", size = 20)
image.set_default_font("cocopi")

disp = display.Display()
DISP_W = disp.width()
DISP_H = disp.height()
ScreenOrientation = False
_canvas_x, _canvas_y = 0, 0

def v831_display_show_canvas(displayShow):
    displayShowCanvas = image.Image(DISP_W, DISP_H, bg=image.COLOR_BLACK)
    displayShowCanvas.draw_image(_canvas_x, _canvas_y, displayShow)
    if ScreenOrientation:
        disp.show(displayShowCanvas.rotate(90))
    else:
        disp.show(displayShowCanvas)

canvas = image.Image(DISP_W, DISP_H, bg=image.COLOR_BLACK)
GROUND_Y = 380
DOG_W = 120
DOG_H = 70
BODY_COLOR = image.Color.from_rgb(205, 145, 75)
DARK_COLOR = image.Color.from_rgb(135, 85, 35)
EAR_COLOR = image.Color.from_rgb(105, 65, 30)
EYE_COLOR = image.Color.from_rgb(15, 15, 15)
SKY_COLOR = image.Color.from_rgb(18, 32, 66)
GROUND_COLOR = image.Color.from_rgb(40, 105, 60)

def draw_dog(cv, x, y, leg_swing):
    x = int(x)
    y = int(y)
    cv.draw_rect(x, y, DOG_W, DOG_H, color = BODY_COLOR, thickness = -1)
    head_x = x + DOG_W - 8
    head_y = y - 28
    cv.draw_rect(head_x, head_y, 54, 52, color = BODY_COLOR, thickness = -1)
    cv.draw_rect(head_x + 4, head_y - 18, 14, 22, color = EAR_COLOR, thickness = -1)
    cv.draw_rect(head_x + 34, head_y - 18, 14, 22, color = EAR_COLOR, thickness = -1)
    cv.draw_circle(head_x + 40, head_y + 18, 5, color = EYE_COLOR, thickness = -1)
    cv.draw_circle(head_x + 50, head_y + 34, 6, color = EYE_COLOR, thickness = -1)
    cv.draw_line(int(x - 16), int(y + 16 + 8 * leg_swing), x, y + 22, color = DARK_COLOR, thickness = 6)
    leg_y = y + DOG_H
    for index, offset in enumerate([10, 34, 70, 94]):
        swing = leg_swing if index % 2 == 0 else -leg_swing
        foot_x = int(x + offset + swing * 13)
        cv.draw_line(x + offset, leg_y, foot_x, leg_y + 42, color = DARK_COLOR, thickness = 8)

print("[APP_READY]")
frame = 0
while True:
    canvas.clear()
    canvas.draw_rect(0, 0, DISP_W, GROUND_Y, color = SKY_COLOR, thickness = -1)
    canvas.draw_rect(0, GROUND_Y, DISP_W, DISP_H - GROUND_Y, color = GROUND_COLOR, thickness = -1)

    for stripe_x in range(0, DISP_W, 80):
        sx = (stripe_x - frame * 7) % DISP_W
        canvas.draw_rect(sx, GROUND_Y + 24, 42, 6, color = image.Color.from_rgb(72, 145, 85), thickness = -1)
        canvas.draw_rect((sx + 22) % DISP_W, GROUND_Y + 62, 30, 6, color = image.Color.from_rgb(72, 145, 85), thickness = -1)

    bob = math.sin(frame * 0.38) * 7
    leg_swing = math.sin(frame * 0.38)
    dog_x = (frame * 5) % (DISP_W + DOG_W + 80) - DOG_W
    dog_y = GROUND_Y - DOG_H - 42 + bob
    draw_dog(canvas, dog_x, dog_y, leg_swing)

    for dust_index in range(3):
        dust_x = int(dog_x - 18 - dust_index * 18)
        dust_radius = 10 - dust_index * 2
        if dust_x > 0:
            canvas.draw_circle(dust_x, GROUND_Y - 4, dust_radius, color = image.Color.from_rgb(155, 145, 120), thickness = -1)

    v831_display_show_canvas(canvas)
    frame += 1
    time.sleep(0.04)
`;
  }

  if (intent.wantsAnimation) {
    return `from maix import display
from maix import image
import time

image.load_font("cocopi", "/maixapp/share/font/SourceHanSansCN-Regular.otf", size = 20)
image.set_default_font("cocopi")

disp = display.Display()
DISP_W = disp.width()
DISP_H = disp.height()
ScreenOrientation = False
_canvas_x, _canvas_y = 0, 0

def v831_display_show_canvas(displayShow):
    displayShowCanvas = image.Image(DISP_W, DISP_H, bg=image.COLOR_BLACK)
    displayShowCanvas.draw_image(_canvas_x, _canvas_y, displayShow)
    if ScreenOrientation:
        disp.show(displayShowCanvas.rotate(90))
    else:
        disp.show(displayShowCanvas)

canvas = image.Image(DISP_W, DISP_H, bg=image.COLOR_BLACK)
ball_x = 100.0
ball_y = 180.0
velocity_x = 5.0
velocity_y = 3.2
print("[APP_READY]")

while True:
    canvas.clear()
    canvas.draw_circle(int(ball_x), int(ball_y), 34, color = image.Color.from_rgb(70, 150, 255), thickness = -1)
    ball_x += velocity_x
    ball_y += velocity_y
    if ball_x < 34 or ball_x > DISP_W - 34:
        velocity_x = -velocity_x
    if ball_y < 34 or ball_y > DISP_H - 34:
        velocity_y = -velocity_y
    v831_display_show_canvas(canvas)
    time.sleep(0.03)
`;
  }

  const displayText = extractDisplayText(prompt);
  return `from maix import display
from maix import image
import time

image.load_font("cocopi", "/maixapp/share/font/SourceHanSansCN-Regular.otf", size = 20)
image.set_default_font("cocopi")

disp = display.Display()
DISP_W = disp.width()
DISP_H = disp.height()
ScreenOrientation = False
CAM_W, CAM_H = DISP_W, DISP_H
_canvas_x, _canvas_y = 0, 0

def v831_display_show_canvas(displayShow):
    displayShowCanvas = image.Image(CAM_W, CAM_H, bg=image.COLOR_BLACK)
    displayShowCanvas.draw_image(_canvas_x, _canvas_y, displayShow)
    if ScreenOrientation:
        disp.show(displayShowCanvas.rotate(90))
    else:
        disp.show(displayShowCanvas)

canvas = image.Image(640, 480, bg=image.COLOR_BLACK)
print(${toPythonString(`[AI 代码运行] 正在屏幕显示: ${displayText}`)})
print("[APP_READY]")

while True:
    canvas.clear()
    canvas.draw_string(20, 30, "CocoPi AI 编程助手", scale = 2, color = image.Color.from_rgb(0, 170, 255), thickness = 1)
    canvas.draw_string(20, 130, ${toPythonString(displayText)}, scale = 2, color = image.Color.from_rgb(0, 255, 0), thickness = 1)
    canvas.draw_string(20, 240, "Time: " + time.strftime("%H:%M:%S"), scale = 1.5, color = image.Color.from_rgb(255, 255, 0), thickness = 1)
    v831_display_show_canvas(canvas)
    time.sleep(0.05)
`;
}

