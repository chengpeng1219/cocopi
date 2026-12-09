import fs from 'node:fs';
import { validateMaixPyCode } from '../src/lib/maixpyValidator.js';

const toolbox = JSON.parse(
  fs.readFileSync(
    new URL('../maixcam2-block-kit/toolbox.json', import.meta.url),
    'utf8'
  )
);
const allowedBlockTypes = new Set(toolbox.blockTypes || []);
for (const type of [
  'lcd_set_position',
  'lcd_set_color',
  'lcd_set_width_height',
  'ai_lcd_WH',
  'variables_set',
  'math_change',
  'custom_python_statement',
  'custom_python_expression',
  'custom_python_loop',
  'procedures_defnoreturn',
  'procedures_defreturn',
  'procedures_callnoreturn',
  'procedures_callreturn',
  'procedures_ifreturn',
  'procedures_mutatorcontainer',
  'procedures_mutatorarg',
  'esp32_main_controller_io_set_pin',
  'esp32_main_controller_io_high_low',
  'esp32_main_controller_buzzer_set_beat_lite',
  'procedures_callNothirdreturn'
]) {
  allowedBlockTypes.add(type);
}

const RULES = [
  {
    code: 'private-key',
    severity: 'high',
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
    message: '包含私钥'
  },
  {
    code: 'api-secret',
    severity: 'high',
    pattern: /\b(?:sk|AIza|ghp|xox[baprs])[-_A-Za-z0-9]{16,}\b/,
    message: '可能包含 API 密钥'
  },
  {
    code: 'destructive-shell',
    severity: 'high',
    pattern: /\brm\s+-rf\b|shutil\.rmtree|os\.remove\([^)]*['"]\/|mkfs\.|dd\s+if=/i,
    message: '包含高风险删除或磁盘操作',
    fields: ['code']
  },
  {
    code: 'credential-read',
    severity: 'high',
    pattern: /\/etc\/(?:shadow|passwd)|\/root\/\.ssh|id_rsa|device_credentials/i,
    message: '包含凭证或系统账号文件访问',
    fields: ['code', 'blocklyXml']
  },
  {
    code: 'dynamic-exec',
    severity: 'high',
    pattern: /\beval\s*\(|\bexec\s*\(|os\.system\s*\(|subprocess\.(?:run|call|Popen)/i,
    message: '包含动态执行或系统命令',
    fields: ['code']
  },
  {
    code: 'network-access',
    severity: 'medium',
    pattern: /\b(?:requests|urllib|httpx|socket|websocket|mqtt)\b|https?:\/\//i,
    message: '包含网络访问',
    fields: ['code']
  },
  {
    code: 'filesystem-write',
    severity: 'medium',
    pattern: /\bopen\s*\([^)]*,\s*['"][wa+]|os\.makedirs|os\.mkdir|shutil\.copy/i,
    message: '包含文件写入',
    fields: ['code']
  },
  {
    code: 'device-system-control',
    severity: 'medium',
    pattern: /\b(?:systemctl|reboot|poweroff|shutdown)\b/i,
    message: '包含设备系统控制',
    fields: ['code']
  },
  {
    code: 'external-link',
    severity: 'medium',
    pattern: /https?:\/\/\S+/i,
    message: '标题或简介包含外部链接',
    fields: ['title', 'description']
  }
];

function scanText(text, fields = ['code', 'blocklyXml']) {
  const haystack = fields.map((field) => String(text[field] || '')).join('\n');
  return RULES.filter(
    (rule) =>
      (!rule.fields || rule.fields.some((field) => fields.includes(field))) &&
      rule.pattern.test(haystack)
  ).map((rule) => ({
    code: rule.code,
    severity: rule.severity,
    message: rule.message
  }));
}

function collectBlockTypes(xml) {
  return [...String(xml || '').matchAll(/<block\s+type="([^"]+)"/g)].map(
    (match) => match[1]
  );
}

export function reviewAppSquareSubmission(input) {
  const flags = [
    ...scanText(input),
    ...scanText(input, ['title', 'description'])
  ];
  const uniqueFlags = [
    ...new Map(flags.map((flag) => [`${flag.code}:${flag.message}`, flag])).values()
  ];

  const unsupportedBlocks = [
    ...new Set(
      collectBlockTypes(input.blocklyXml).filter(
        (type) => !allowedBlockTypes.has(type)
      )
    )
  ];
  if (unsupportedBlocks.length) {
    uniqueFlags.push({
      code: 'unsupported-block',
      severity: 'high',
      message: `包含未知积木：${unsupportedBlocks.slice(0, 6).join(', ')}`
    });
  }

  let validation = { valid: true, errors: [] };
  if (String(input.code || '').trim()) {
    validation = validateMaixPyCode(input.code);
    if (!validation.valid) {
      uniqueFlags.push({
        code: 'python-validation',
        severity: 'high',
        message: validation.errors.slice(0, 4).join('；')
      });
    }
  }

  const hasHigh = uniqueFlags.some((flag) => flag.severity === 'high');
  const hasMedium = uniqueFlags.some((flag) => flag.severity === 'medium');
  const autoApproveSafe =
    process.env.APP_SQUARE_AUTO_APPROVE_SAFE === '1' &&
    !hasHigh &&
    !hasMedium;

  if (hasHigh) {
    return {
      status: 'rejected',
      reviewLabel: '自动审核拒绝',
      reviewNote: uniqueFlags
        .filter((flag) => flag.severity === 'high')
        .map((flag) => flag.message)
        .join('；'),
      flags: uniqueFlags
    };
  }

  if (autoApproveSafe) {
    return {
      status: 'approved',
      reviewLabel: '自动审核通过',
      reviewNote: '',
      flags: uniqueFlags
    };
  }

  return {
    status: 'pending',
    reviewLabel: '等待人工审核',
    reviewNote: hasMedium ? '包含需要人工确认的操作' : '',
    flags: uniqueFlags
  };
}
