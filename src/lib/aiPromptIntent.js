const CLOCK_PATTERN =
  /(?:实时|實時|即時|当前|當前|现在|現在|live|current)?\s*(?:时间|時間|时钟|時鐘)|clock|\btime\b/i;
const ANIMATION_PATTERN =
  /动画|動畫|跑步|奔跑|跑動|移动|移動|摆动|擺動|旋转|旋轉|跳动|跳動|行走|走路|animate|animation|running|movement|move|sweep|rotate/i;
const DOG_PATTERN = /小狗|狗狗|\bdog\b/i;
const DYNAMIC_STATE_PATTERN =
  /(?:frame|phase|angle|offset|x|y|pos_x|pos_y|dog_x)\s*[+\-]=|\bmath\.sin\s*\(|\bmath\.cos\s*\(|\btime\.time\s*\(|%\s*(?:640|DISP_W|WIDTH)/i;
const TIME_API_PATTERN =
  /\btime\.(?:strftime|localtime|time)\s*\(|datetime(?:\.datetime)?\.now\s*\(/;
const SHAPE_DRAW_PATTERN =
  /\.(?:draw_rect|draw_circle|draw_line|draw_image|draw_ellipse)\s*\(/;

export function detectPromptIntent(promptText) {
  const prompt = String(promptText || '');
  return {
    wantsClock: CLOCK_PATTERN.test(prompt),
    wantsAnimation: ANIMATION_PATTERN.test(prompt),
    wantsDog: DOG_PATTERN.test(prompt)
  };
}

export function validatePromptIntent(promptText, source) {
  const code = String(source || '');
  const intent = detectPromptIntent(promptText);
  const errors = [];
  const hasLoop = /\bwhile\s+True\s*:/.test(code);

  if ((intent.wantsClock || intent.wantsAnimation) && !hasLoop) {
    errors.push('需求包含实时变化效果，但代码没有持续刷新循环');
  }

  if (intent.wantsClock && !TIME_API_PATTERN.test(code)) {
    errors.push('需求包含实时时间，但代码没有读取系统时间');
  }

  if (intent.wantsAnimation && !DYNAMIC_STATE_PATTERN.test(code)) {
    errors.push('需求包含动画，但代码没有随时间改变位置、角度或姿态');
  }

  if (intent.wantsDog && !SHAPE_DRAW_PATTERN.test(code)) {
    errors.push('需求包含小狗形象，但代码没有绘制图形或图像组成的小狗');
  }

  if (intent.wantsAnimation && /\bdraw_string\s*\(/.test(code) && !SHAPE_DRAW_PATTERN.test(code)) {
    errors.push('动画需求不能只绘制文字，需要绘制动态图形或图像');
  }

  return errors;
}
