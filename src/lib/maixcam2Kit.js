import * as Blockly from 'blockly';
import 'blockly/blocks';
import { pythonGenerator } from 'blockly/python';

if (!pythonGenerator.__cocopiVariableInitPatched) {
  const originalInit = pythonGenerator.init.bind(pythonGenerator);
  pythonGenerator.init = function initWithConvertedVariableSupport(workspace) {
    originalInit(workspace);
    const convertedWorkspace =
      workspace?.__cocopiSkipVariableInitialization ||
      workspace
        ?.getAllBlocks?.(false)
        ?.some((block) => block.type.startsWith('custom_python_'));
    if (convertedWorkspace) {
      delete this.definitions_.variables;
    }
  };
  pythonGenerator.__cocopiVariableInitPatched = true;
}

for (const procedureType of [
  'procedures_defreturn',
  'procedures_defnoreturn'
]) {
  const originalProcedureGenerator = pythonGenerator.forBlock[procedureType];
  if (
    typeof originalProcedureGenerator === 'function' &&
    !originalProcedureGenerator.__cocopiGlobalPatch
  ) {
    const patchedProcedureGenerator = function patchedProcedureGenerator(
      block,
      generator
    ) {
      const result = originalProcedureGenerator.call(this, block, generator);
      const convertedWorkspace =
        block.workspace?.__cocopiSkipVariableInitialization ||
        block.workspace
          ?.getAllBlocks?.(false)
          ?.some((item) => item.type.startsWith('custom_python_'));
      if (convertedWorkspace) {
        for (const [key, value] of Object.entries(generator.definitions_)) {
          if (key.startsWith('%') && typeof value === 'string') {
            generator.definitions_[key] = value.replace(
              /^\s*global [^\n]*\n/gm,
              ''
            );
          }
        }
      }
      return result;
    };
    patchedProcedureGenerator.__cocopiGlobalPatch = true;
    pythonGenerator.forBlock[procedureType] = patchedProcedureGenerator;
  }
}
import {
  buildMaixPythonPreamble,
  collectMaixCodeCapabilities,
  normalizePythonImports
} from './maixBlocks.js';
import { evaluateLegacyLocale } from './legacyLocale.js';
import { partitionNestedCategoryBlocks } from './maixcam2Groups.js';
import {
  getMaixcam2CategoryStyle,
  COCOPI2_CATEGORY_BLOCK_TYPES
} from './maixcam2CategoryStyles.js';

import toolboxConfig from '../../maixcam2-block-kit/toolbox.json';
import sampleIndex from '../../maixcam2-block-kit/samples/index.json';

const LOCALE_LOADERS = {
  'zh-hans': () => import('blockly/msg/zh-hans'),
  'zh-hant': () => import('blockly/msg/zh-hant'),
  en: () => import('blockly/msg/en')
};

const KIT_LOCALE_LOADERS = {
  'zh-hans': () => import('../../maixcam2-block-kit/i18n/zh-hans.js?raw'),
  'zh-hant': () => import('../../maixcam2-block-kit/i18n/zh-hant.js?raw'),
  en: () => import('../../maixcam2-block-kit/i18n/en.js?raw')
};

const KIT_MESSAGE_LOADERS = {
  'zh-hans': () =>
    import('../../maixcam2-block-kit/i18n/messages.zh-hans.json'),
  'zh-hant': () =>
    import('../../maixcam2-block-kit/i18n/messages.zh-hant.json'),
  en: () => import('../../maixcam2-block-kit/i18n/messages.en.json')
};

const BLOCK_SOURCE_LOADERS = {
  head: () => import('../../maixcam2-block-kit/runtime/head.js?raw'),
  citys: () => import('../../maixcam2-block-kit/runtime/citys.js?raw'),
  defineColors: () =>
    import('../../maixcam2-block-kit/runtime/define_colors.js?raw'),
  utility: () => import('../../maixcam2-block-kit/runtime/utility.js?raw'),
  pythonUtility: () =>
    import('../../maixcam2-block-kit/runtime/python_utility.js?raw'),
  time: () => import('../../maixcam2-block-kit/runtime/time.js?raw'),
  pythonTime: () =>
    import('../../maixcam2-block-kit/runtime/python_time.js?raw'),
  mpython: () =>
    import('../../maixcam2-block-kit/runtime/blocks_mpython.min.js?raw'),
  mpythonGenerator: () =>
    import('../../maixcam2-block-kit/runtime/python_mpython.min.js?raw'),
  ai: () => import('../../maixcam2-block-kit/blocks/ai.js?raw'),
  esp32: () => import('../../maixcam2-block-kit/blocks/esp32.js?raw'),
  screen: () =>
    import('../../maixcam2-block-kit/blocks/maixcam2_screen.js?raw'),
  camera: () =>
    import('../../maixcam2-block-kit/blocks/maixcam2_camera.js?raw'),
  audio: () =>
    import('../../maixcam2-block-kit/blocks/maixcam2_audio.js?raw'),
  nn: () => import('../../maixcam2-block-kit/blocks/maixcam2_nn.js?raw'),
  io: () => import('../../maixcam2-block-kit/blocks/maixcam2_io.js?raw'),
  imu: () => import('../../maixcam2-block-kit/blocks/maixcam2_imu.js?raw'),
  bluetooth: () =>
    import('../../maixcam2-block-kit/blocks/maixcam2_bluetooth.js?raw'),
  llm: () => import('../../maixcam2-block-kit/blocks/maixcam2_llm.js?raw'),
  llm4g: () => import('../../maixcam2-block-kit/blocks/maixcam2_llm4g.js?raw'),
  sd4g: () => import('../../maixcam2-block-kit/blocks/maixcam2_sd4g.js?raw'),
  speech: () =>
    import('../../maixcam2-block-kit/blocks/maixcam2_speech.js?raw'),
  power: () =>
    import('../../maixcam2-block-kit/blocks/maixcam2_power.js?raw'),
  extension: () =>
    import('../../maixcam2-block-kit/blocks/maixcam2_extension.js?raw')
};

const CORE_SOURCE_IDS = [
  'head',
  'citys',
  'defineColors',
  'utility',
  'pythonUtility',
  'time',
  'pythonTime',
  'mpython'
];

const CATEGORY_SOURCE_IDS = {
  catAI: [
    'ai',
    'esp32',
    'io',
    'imu',
    'bluetooth',
    'screen',
    'camera',
    'audio',
    'power'
  ],
  ExtendedFunction: ['ai', 'screen'],
  AI: ['ai', 'nn', 'llm', 'llm4g', 'sd4g', 'speech'],
  catAiVision: ['ai', 'nn'],
  catAiLlm: ['llm'],
  catAiCellular: ['llm4g', 'sd4g'],
  catAiAudio: ['llm', 'speech'],
  catTime: ['esp32'],
  catSerialComm: ['esp32', 'extension'],
  catFiles: ['esp32'],
  catIot: ['esp32'],
  catExtensions: ['esp32', 'extension']
};

const COMPAT_LABELS = {
  'zh-hans': {
    not: '非 %1',
    repeat: '重复 %1 次',
    count: '变量 %1 从 %2 到 %3，每次增加 %4',
    forEach: '遍历 %2 中的每一项 %1',
    modulo: '%1 除以 %2 的余数',
    division: '整除 %1 ÷ %2',
    convertNumber: '将 %1 转换为 %2',
    listOpen: '列表 [',
    tupleOpen: '元组 (',
    dictOpen: '字典 {',
    codeBlock: '代码块',
    codeExpression: '代码表达式',
    customPythonStatement: 'Python 自定义积木',
    customPythonExpression: 'Python 自定义表达式',
    customPythonLoop: 'Python while 循环',
    customPythonCondition: '条件',
    keepDecimal: '保留 %2 的 %1 位小数',
    returnValue: '返回 %1',
    typeOf: '%1 的类型',
    typeIs: '%1 是 %2 类型',
    randomRange: '在 %1 到 %2 之间随机，步长 %3',
    evaluate: '执行 %1',
    bitInvert: '按位取反 %1',
    convertBase: '将 %1 转换为 %2 进制',
    fromBase: '将 %2 从 %1 进制转换',
    pack: '将 %2 打包为 %1 字节整数',
    tupleWith: '元组包含',
    setWith: '集合包含',
    dictWith: '字典包含',
    map: '将 %1 从 %2~%3 映射到 %4~%5',
    repeatForever: '重复执行',
    do: '执行',
    binary: '二进制',
    octal: '八进制',
    hexadecimal: '十六进制',
    integer: '整数',
    floatingPoint: '浮点数',
    boolean: '布尔值',
    text: '文字',
    list: '列表',
    tuple: '元组',
    dictionary: '字典',
    set: '集合'
  },
  'zh-hant': {
    not: '非 %1',
    repeat: '重複 %1 次',
    count: '變數 %1 從 %2 到 %3，每次增加 %4',
    forEach: '遍歷 %2 中的每一項 %1',
    modulo: '%1 除以 %2 的餘數',
    division: '整除 %1 ÷ %2',
    convertNumber: '將 %1 轉換為 %2',
    listOpen: '列表 [',
    tupleOpen: '元組 (',
    dictOpen: '字典 {',
    codeBlock: '程式碼區塊',
    codeExpression: '程式碼運算式',
    customPythonStatement: 'Python 自訂積木',
    customPythonExpression: 'Python 自訂運算式',
    customPythonLoop: 'Python while 迴圈',
    customPythonCondition: '條件',
    keepDecimal: '保留 %2 的 %1 位小數',
    returnValue: '回傳 %1',
    typeOf: '%1 的類型',
    typeIs: '%1 是 %2 類型',
    randomRange: '在 %1 到 %2 之間隨機，步長 %3',
    evaluate: '執行 %1',
    bitInvert: '位元取反 %1',
    convertBase: '將 %1 轉換為 %2 進位',
    fromBase: '將 %2 從 %1 進位轉換',
    pack: '將 %2 打包為 %1 位元組整數',
    tupleWith: '元組包含',
    setWith: '集合包含',
    dictWith: '字典包含',
    map: '將 %1 從 %2~%3 映射到 %4~%5',
    repeatForever: '重複執行',
    do: '執行',
    binary: '二進位',
    octal: '八進位',
    hexadecimal: '十六進位',
    integer: '整數',
    floatingPoint: '浮點數',
    boolean: '布林值',
    text: '文字',
    list: '列表',
    tuple: '元組',
    dictionary: '字典',
    set: '集合'
  },
  en: {
    not: 'not %1',
    repeat: 'repeat %1 times',
    count: 'count %1 from %2 to %3 by %4',
    forEach: 'for each %1 in %2',
    modulo: '%1 modulo %2',
    division: 'division result %1 ÷ %2',
    convertNumber: 'convert %1 to %2',
    listOpen: 'list [',
    tupleOpen: 'tuple (',
    dictOpen: 'dict {',
    codeBlock: 'Code block',
    codeExpression: 'Code expression',
    customPythonStatement: 'Custom Python block',
    customPythonExpression: 'Custom Python expression',
    customPythonLoop: 'Python while loop',
    customPythonCondition: 'Condition',
    keepDecimal: 'keep %1 decimal places for %2',
    returnValue: 'return %1',
    typeOf: 'type of %1',
    typeIs: 'is %1 a %2',
    randomRange: 'random from %1 to %2 step %3',
    evaluate: 'evaluate %1',
    bitInvert: 'bitwise invert %1',
    convertBase: 'convert %1 to base %2',
    fromBase: 'convert %2 from base %1',
    pack: 'pack %2 as %1-byte integer',
    tupleWith: 'tuple with',
    setWith: 'set with',
    dictWith: 'dictionary with',
    map: 'map %1 from %2 to %3 into %4 to %5',
    repeatForever: 'repeat forever',
    do: 'do',
    binary: 'binary',
    octal: 'octal',
    hexadecimal: 'hexadecimal',
    integer: 'integer',
    floatingPoint: 'float',
    boolean: 'boolean',
    text: 'text',
    list: 'list',
    tuple: 'tuple',
    dictionary: 'dictionary',
    set: 'set'
  }
};

const TOOLBOX_LABELS = {
  'zh-hans': {
    Logic: '逻辑',
    逻辑: '逻辑',
    Loops: '循环',
    循环: '循环',
    Math: '数学运算',
    数学运算: '数学运算',
    Variables: '变量',
    变量: '变量',
    Text: '文字',
    文字: '文字',
    Lists: '列表',
    列表: '列表',
    Dictionary: '字典',
    字典: '字典',
    Tuples: '元组',
    元组: '元组',
    Set: '集合',
    集合: '集合',
    Functions: '函数',
    函数: '函数',
    Python: 'Python',
    Time: '时间',
    时间: '时间',
    串口打印: '串口通信',
    串口通信: '串口通信',
    文件: '文件',
    物联网: '物联网',
    扩展模块: '扩展模块',
    动力: '动力',
    'cocopi2 设备': '基础硬件',
    媒体处理: '媒体处理',
    'cocopi2 AI': '人工智能'
  },
  'zh-hant': {
    Logic: '邏輯',
    逻辑: '邏輯',
    Loops: '迴圈',
    循环: '迴圈',
    Math: '數學運算',
    数学运算: '數學運算',
    Variables: '變數',
    变量: '變數',
    Text: '文字',
    文字: '文字',
    Lists: '列表',
    列表: '列表',
    Dictionary: '字典',
    字典: '字典',
    Tuples: '元組',
    元组: '元組',
    Set: '集合',
    集合: '集合',
    Functions: '函式',
    函数: '函式',
    Python: 'Python',
    Time: '時間',
    时间: '時間',
    串口打印: '串口通訊',
    串口通信: '串口通訊',
    文件: '檔案',
    物联网: '物聯網',
    扩展模块: '擴充模組',
    动力: '動力',
    'cocopi2 设备': '基礎硬體',
    媒体处理: '媒體處理',
    'cocopi2 AI': '人工智慧'
  },
  en: {
    Logic: 'Logic',
    逻辑: 'Logic',
    Loops: 'Loops',
    循环: 'Loops',
    Math: 'Math',
    数学运算: 'Math',
    Variables: 'Variables',
    变量: 'Variables',
    Text: 'Text',
    文字: 'Text',
    Lists: 'Lists',
    列表: 'Lists',
    Dictionary: 'Dictionary',
    字典: 'Dictionary',
    Tuples: 'Tuples',
    元组: 'Tuples',
    Set: 'Sets',
    集合: 'Sets',
    Functions: 'Functions',
    函数: 'Functions',
    Python: 'Python',
    Time: 'Time',
    时间: 'Time',
    串口打印: 'Serial',
    串口通信: 'Serial',
    文件: 'Files',
    物联网: 'IoT',
    扩展模块: 'Extensions',
    动力: 'Power',
    'cocopi2 设备': 'Basic hardware',
    媒体处理: 'Media',
    'cocopi2 AI': 'AI'
  }
};

const COCOPI_POWER_BLOCK_TYPES = [
  'extension_servo_setup_on_ai',
  'extension_servo_write_on_ai',
  'ai_motor_setup',
  'ai_motor_run'
];

const COCOPI_SINGLETON_GUARD_MARKER = '# cocopi2 singleton guard';
const COCOPI_SINGLETON_GUARD = `${COCOPI_SINGLETON_GUARD_MARKER}
import fcntl as _cocopi_lock_fcntl
import os as _cocopi_lock_os

_COCOPI_PROGRAM_LOCK_PATH = "/tmp/cocopi2-user-program.lock"
_COCOPI_PROGRAM_LOCK = open(_COCOPI_PROGRAM_LOCK_PATH, "a+")
try:
    _cocopi_lock_fcntl.flock(
        _COCOPI_PROGRAM_LOCK.fileno(),
        _cocopi_lock_fcntl.LOCK_EX | _cocopi_lock_fcntl.LOCK_NB,
    )
except BlockingIOError:
    print(
        "[COCOPI] another cocopi2 program is already running",
        flush=True,
    )
    _COCOPI_PROGRAM_LOCK.close()
    raise SystemExit(75)
`;

function withCocopiSingletonGuard(code) {
  if (!code || code.includes(COCOPI_SINGLETON_GUARD_MARKER)) return code;
  return `${COCOPI_SINGLETON_GUARD}\n${code}`;
}
const COCOPI_BLUETOOTH_BLOCK_TYPES = [
  'maixcam2_ble_power_on',
  'maixcam2_ble_scan',
  'maixcam2_ble_device_count',
  'maixcam2_ble_device_address',
  'maixcam2_ble_connect',
  'maixcam2_ble_disconnect',
  'maixcam2_ble_send',
  'maixcam2_ble_receive',
  'maixcam2_ble_has_data',
  'maixcam2_ble_clear_receive',
  'maixcam2_ble_connected',
  'maixcam2_ble_server_start',
  'maixcam2_ble_server_stop',
  'maixcam2_ble_server_connected',
  'maixcam2_ble_server_advertising',
  'maixcam2_ble_server_send',
  'maixcam2_ble_server_receive',
  'maixcam2_ble_server_has_data',
  'maixcam2_ble_server_clear_receive'
];

let initialized = false;
let initializedLanguage = '';
const toolboxCache = new Map();
const localeCache = new Map();
const kitLocaleCache = new Map();
const sourceCache = new Map();
const loadedSourceIds = new Set();
const sourceLoadPromises = new Map();
let legacyOwnedBlockTypes = new Set();
let activeSourceBlockCollector = null;
let kitOperationQueue = Promise.resolve();
let legacyBlockly;
let legacyPythonGenerator;
let baseMessageKeys = new Set();

function normalizeKitLanguage(language) {
  if (language === 'en') return 'en';
  if (language === 'zh-hant') return 'zh-hant';
  return 'zh-hans';
}

function enqueueKitOperation(task) {
  const result = kitOperationQueue.then(task, task);
  kitOperationQueue = result.catch(() => {});
  return result;
}

function installLegacyGeneratorShim() {
  if (!pythonGenerator.variableDB_) {
    pythonGenerator.variableDB_ = {
      getName(name) {
        return (
          pythonGenerator.nameDB_?.getName(
            name,
            Blockly.Names.NameType.VARIABLE
          ) || name
        );
      }
    };
  }
  if (!pythonGenerator.addVariable) {
    pythonGenerator.addVariable = function addVariable(
      name,
      code,
      overwrite = false
    ) {
      const key = `cocopi_variable_${name}`;
      if (overwrite || !this.definitions_[key]) {
        this.definitions_[key] = code;
      }
    };
  }
  if (!pythonGenerator.moveVariableToEnd) {
    pythonGenerator.moveVariableToEnd = function moveVariableToEnd(name, code) {
      const key = `cocopi_variable_${name}`;
      delete this.definitions_[key];
      this.definitions_[key] = code;
      return key;
    };
  }
  if (!pythonGenerator.addFunction) {
    pythonGenerator.addFunction = function addFunction(name, code) {
      const functionName = String(name || 'generated_function');
      this.definitions_[`cocopi_function_${functionName}`] = code;
      return functionName;
    };
  }
  if (!pythonGenerator.__legacyInputShim) {
    const originalValueToCode = pythonGenerator.valueToCode.bind(pythonGenerator);
    const originalStatementToCode =
      pythonGenerator.statementToCode.bind(pythonGenerator);
    pythonGenerator.valueToCode = function valueToCode(block, name, order) {
      if (!block?.getInput?.(name)) return '';
      return originalValueToCode(block, name, order);
    };
    pythonGenerator.statementToCode = function statementToCode(block, name) {
      if (!block?.getInput?.(name)) return '';
      return originalStatementToCode(block, name);
    };
    pythonGenerator.__legacyInputShim = true;
  }
}

function installLegacyJsonInitShim() {
  if (Blockly.Block.prototype.__cocopiJsonInitShim) return;
  const originalJsonInit = Blockly.Block.prototype.jsonInit;
  Blockly.Block.prototype.jsonInit = function jsonInit(jsonDefinition) {
    const normalized = { ...jsonDefinition };
    for (let index = 0; index < 10; index += 1) {
      const args = normalized[`args${index}`];
      if (!Array.isArray(args) || args.length === 0) continue;
      const messageKey = `message${index}`;
      let message = String(normalized[messageKey] || '');
      if (message.includes('%{BKY_')) continue;
      const seen = new Set();
      message = message.replace(/%(\d+)/g, (token, number) => {
        if (seen.has(Number(number))) return '';
        seen.add(Number(number));
        return token;
      });
      const referenced = new Set(
        [...message.matchAll(/%(\d+)/g)].map((match) => Number(match[1]))
      );
      for (let argument = 1; argument <= args.length; argument += 1) {
        if (!referenced.has(argument)) {
          message += `${message ? ' ' : ''}%${argument}`;
        }
      }
      normalized[messageKey] = message;
    }
    if (
      import.meta.env.DEV &&
      [
        'logic_negate',
        'controls_repeat_ext',
        'math_modulo',
        'math_constrain',
        'controls_for',
        'controls_forEach'
      ].includes(this.type)
    ) {
      globalThis.__cocopi2_JSON_DEBUG__ ??= [];
      globalThis.__cocopi2_JSON_DEBUG__.push({
        type: this.type,
        message0: normalized.message0,
        args0: normalized.args0,
        init: String(this.constructor?.prototype?.init || '')
      });
    }
    return originalJsonInit.call(this, normalized);
  };
  Blockly.Block.prototype.__cocopiJsonInitShim = true;
}

function createLegacyBlocklyProxy() {
  if (legacyBlockly) return legacyBlockly;
  installLegacyGeneratorShim();
  const LegacyFieldImage = function LegacyFieldImage(
    source,
    width,
    height,
    alt,
    flipRtl
  ) {
    // Upstream block images use paths from another host. Keep those omitted,
    // but allow images hosted by this portal to render normally.
    if (String(source || '').startsWith('/blockly-media/')) {
      return new Blockly.FieldImage(source, width, height, alt, flipRtl);
    }
    return new Blockly.FieldLabel('');
  };
  const LegacyFieldColour = function LegacyFieldColour(value) {
    return new Blockly.FieldTextInput(value || '#000000');
  };
  const LegacyMutator = function LegacyMutator() {};
  if (!legacyPythonGenerator) {
    legacyPythonGenerator = new Proxy(pythonGenerator, {
      get(target, property) {
        if (Reflect.has(target, property)) return Reflect.get(target, property);
        return target.forBlock[property];
      },
      set(target, property, value) {
        if (Reflect.has(target, property)) {
          return Reflect.set(target, property, value);
        }
        target.forBlock[property] = value;
        return true;
      }
    });
  }
  const legacyMessages = new Proxy(Blockly.Msg, {
    get(target, property) {
      const value = Reflect.get(target, property);
      if (value !== undefined || typeof property !== 'string') return value;
      return property
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (character) => character.toUpperCase());
    }
  });
  const legacyBlocks = new Proxy(Blockly.Blocks, {
    set(target, property, value) {
      if (
        typeof property === 'string' &&
        target[property] &&
        !property.startsWith('CocoRobo_')
      ) {
        return true;
      }
      const result = Reflect.set(target, property, value);
      if (result && typeof property === 'string') {
        activeSourceBlockCollector?.add(property);
      }
      return result;
    }
  });
  legacyBlockly = Object.assign(Object.create(null), Blockly, {
    Python: legacyPythonGenerator,
    Msg: legacyMessages,
    Blocks: legacyBlocks,
    FieldImage: LegacyFieldImage,
    FieldColour: LegacyFieldColour,
    FieldColor: LegacyFieldColour,
    FieldTextArea: Blockly.FieldTextInput,
    Mutator: LegacyMutator
  });
  return legacyBlockly;
}

function defineCompatibilityBlocks(language = 'zh-hans') {
  const labels = COMPAT_LABELS[language] || COMPAT_LABELS['zh-hans'];
  Blockly.Blocks.math ||= { HUE: 230 };
  Blockly.Blocks.time ||= { HUE: '#fabe23' };
  Blockly.Blocks.procedures ||= { HUE: '#ff6381' };
  Blockly.Blocks.utility ||= { HUE: 230 };
  Blockly.Blocks.logic_negate = {
    init() {
      this.jsonInit({
        message0: labels.not,
        args0: [{ type: 'input_value', name: 'BOOL', check: 'Boolean' }],
        inputsInline: true,
        output: 'Boolean',
        colour: 210
      });
    }
  };
  Blockly.Blocks.controls_repeat_ext = {
    init() {
      this.jsonInit({
        message0: labels.repeat,
        args0: [{ type: 'input_value', name: 'TIMES', check: 'Number' }],
        message1: '%1',
        args1: [{ type: 'input_statement', name: 'DO' }],
        previousStatement: null,
        nextStatement: null,
        colour: 120
      });
    }
  };
  Blockly.Blocks.controls_for = {
    init() {
      this.jsonInit({
        message0: labels.count,
        args0: [
          { type: 'field_variable', name: 'VAR', variable: 'i' },
          { type: 'input_value', name: 'FROM', check: 'Number' },
          { type: 'input_value', name: 'TO', check: 'Number' },
          { type: 'input_value', name: 'BY', check: 'Number' }
        ],
        message1: '%1',
        args1: [{ type: 'input_statement', name: 'DO' }],
        inputsInline: true,
        previousStatement: null,
        nextStatement: null,
        colour: 120
      });
    }
  };
  Blockly.Blocks.controls_forEach = {
    init() {
      this.jsonInit({
        message0: labels.forEach,
        args0: [
          { type: 'field_variable', name: 'VAR', variable: 'i' },
          { type: 'input_value', name: 'LIST' }
        ],
        message1: '%1',
        args1: [{ type: 'input_statement', name: 'DO' }],
        inputsInline: true,
        previousStatement: null,
        nextStatement: null,
        colour: 120
      });
    }
  };
  Blockly.Blocks.math_modulo = {
    init() {
      this.jsonInit({
        message0: labels.modulo,
        args0: [
          { type: 'input_value', name: 'DIVIDEND', check: 'Number' },
          { type: 'input_value', name: 'DIVISOR', check: 'Number' }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };

  Blockly.Blocks.math_division_consult = {
    init() {
      this.jsonInit({
        message0: labels.division,
        args0: [
          { type: 'input_value', name: 'DIVIDEND', check: 'Number' },
          { type: 'input_value', name: 'DIVISOR', check: 'Number' }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.math_convert = {
    init() {
      this.jsonInit({
        message0: labels.convertNumber,
        args0: [
          { type: 'input_value', name: 'INPUT0', check: ['Number', 'String'] },
          {
            type: 'field_dropdown',
            name: 'TYPE0',
            options: [
              [labels.integer, 'int'],
              [labels.floatingPoint, 'float']
            ]
          }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.math_number_bits_ops = {
    init() {
      this.jsonInit({
        message0: '%1 %2 %3',
        args0: [
          { type: 'input_value', name: 'A', check: 'Number' },
          {
            type: 'field_dropdown',
            name: 'OP',
            options: [
              ['|', ' | '],
              ['&', ' & '],
              ['^', ' ^ '],
              ['<<', ' << '],
              ['>>', ' >> ']
            ]
          },
          { type: 'input_value', name: 'B', check: 'Number' }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.text_list = {
    init() {
      this.appendDummyInput()
        .appendField(labels.listOpen)
        .appendField(new Blockly.FieldTextInput(''), 'TEXT')
        .appendField(']');
      this.setOutput(true, 'Array');
      this.setColour(Blockly.Blocks.lists.HUE);
    }
  };
  Blockly.Blocks.text_tuple = {
    init() {
      this.appendDummyInput()
        .appendField(labels.tupleOpen)
        .appendField(new Blockly.FieldTextInput(''), 'TEXT')
        .appendField(')');
      this.setOutput(true, 'Array');
      this.setColour(192);
    }
  };
  Blockly.Blocks.text_dict = {
    init() {
      this.appendDummyInput()
        .appendField(labels.dictOpen)
        .appendField(new Blockly.FieldTextInput(''), 'TEXT')
        .appendField('}');
      this.setOutput(true, 'Array');
      this.setColour(32);
    }
  };
  Blockly.Blocks.raw_block = {
    init() {
      this.appendDummyInput()
        .appendField(labels.codeBlock)
        .appendField(new Blockly.FieldTextInput(''), 'TEXT');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour(Blockly.Blocks.utility.HUE);
    }
  };
  Blockly.Blocks.raw_expression = {
    init() {
      this.appendDummyInput()
        .appendField(labels.codeExpression)
        .appendField(new Blockly.FieldTextInput(''), 'TEXT');
      this.setOutput(true, null);
      this.setColour(Blockly.Blocks.utility.HUE);
    }
  };
  Blockly.Blocks.custom_python_statement = {
    init() {
      this.appendDummyInput()
        .appendField(labels.customPythonStatement)
        .appendField(new Blockly.FieldLabel(''), 'PREVIEW');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#475569');
      this.setTooltip('保存无法映射为原生积木的 Python 语句。');
      this.cocopiCode = '';
    },
    saveExtraState() {
      return { code: this.cocopiCode || '' };
    },
    loadExtraState(state) {
      this.cocopiCode = String(state?.code || '');
      const preview =
        this.cocopiCode.split(/\r?\n/).find((line) => line.trim()) || '';
      this.setFieldValue(preview.slice(0, 70), 'PREVIEW');
    }
  };
  Blockly.Blocks.custom_python_expression = {
    init() {
      this.appendDummyInput()
        .appendField(labels.customPythonExpression)
        .appendField(new Blockly.FieldLabel(''), 'PREVIEW');
      this.setOutput(true, null);
      this.setColour('#475569');
      this.setTooltip('保存无法映射为原生积木的 Python 表达式。');
      this.cocopiCode = '';
    },
    saveExtraState() {
      return { code: this.cocopiCode || '' };
    },
    loadExtraState(state) {
      this.cocopiCode = String(state?.code || '');
      this.setFieldValue(this.cocopiCode.slice(0, 70), 'PREVIEW');
    }
  };
  Blockly.Blocks.custom_python_loop = {
    init() {
      this.appendDummyInput()
        .appendField(labels.customPythonLoop)
        .appendField(new Blockly.FieldLabel(labels.customPythonCondition))
        .appendField(new Blockly.FieldTextInput('True'), 'CONDITION');
      this.appendStatementInput('DO');
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#475569');
      this.setTooltip('保留原始 while 条件，并把循环体中的可识别语句转换为积木。');
    }
  };
  Blockly.Blocks.math_keep_decimal = {
    init() {
      this.jsonInit({
        message0: labels.keepDecimal,
        args0: [
          { type: 'input_value', name: 'PLACE', check: 'Number' },
          { type: 'input_value', name: 'NUM', check: 'Number' }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.CocoRobo_return = {
    init() {
      this.jsonInit({
        message0: labels.returnValue,
        args0: [{ type: 'input_value', name: 'VAR' }],
        inputsInline: true,
        previousStatement: null,
        nextStatement: null,
        colour: Blockly.Blocks.procedures.HUE
      });
    }
  };
  Blockly.Blocks.CocoRobo_type = {
    init() {
      this.jsonInit({
        message0: labels.typeOf,
        args0: [{ type: 'input_value', name: 'VAR' }],
        inputsInline: true,
        output: null,
        colour: Blockly.Blocks.procedures.HUE
      });
    }
  };
  Blockly.Blocks.CocoRobo_type_is = {
    init() {
      this.jsonInit({
        message0: labels.typeIs,
        args0: [
          { type: 'input_value', name: 'VAR' },
          {
            type: 'field_dropdown',
            name: 'TYPE',
            options: [
              [labels.integer, 'int'],
              [labels.floatingPoint, 'float'],
              [labels.boolean, 'bool'],
              [labels.text, 'str'],
              [labels.list, 'list'],
              [labels.tuple, 'tuple'],
              [labels.dictionary, 'dict'],
              [labels.set, 'set']
            ]
          }
        ],
        inputsInline: true,
        output: 'Boolean',
        colour: Blockly.Blocks.procedures.HUE
      });
    }
  };
  Blockly.Blocks.math_random_randrange = {
    init() {
      this.jsonInit({
        message0: labels.randomRange,
        args0: [
          { type: 'input_value', name: 'start', check: 'Number' },
          { type: 'input_value', name: 'stop', check: 'Number' },
          { type: 'input_value', name: 'step', check: 'Number' }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.CocoRobo_eval = {
    init() {
      this.jsonInit({
        message0: labels.evaluate,
        args0: [{ type: 'input_value', name: 'VAR', check: 'String' }],
        output: null,
        colour: Blockly.Blocks.procedures.HUE
      });
    }
  };
  Blockly.Blocks.bit_inversion = {
    init() {
      this.jsonInit({
        message0: labels.bitInvert,
        args0: [{ type: 'input_value', name: 'data', check: 'Number' }],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.CocoRobo_ten_convert_to = {
    init() {
      this.jsonInit({
        message0: labels.convertBase,
        args0: [
          { type: 'input_value', name: 'int_num', check: 'Number' },
          {
            type: 'field_dropdown',
            name: 'ten_convert_to',
            options: [
              [labels.binary, 'bin'],
              [labels.octal, 'oct'],
              [labels.hexadecimal, 'hex']
            ]
          }
        ],
        inputsInline: true,
        output: 'String',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.CocoRobo_convert_to_ten = {
    init() {
      this.jsonInit({
        message0: labels.fromBase,
        args0: [
          {
            type: 'field_dropdown',
            name: 'convert_choice',
            options: [
              [labels.binary, '2'],
              [labels.octal, '8'],
              [labels.hexadecimal, '16']
            ]
          },
          { type: 'input_value', name: 'convert_str', check: 'String' }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  Blockly.Blocks.CocoRobo_ten_converted_to_bytes = {
    init() {
      this.jsonInit({
        message0: labels.pack,
        args0: [
          {
            type: 'field_dropdown',
            name: 'convert_choice',
            options: [
              ['2', "'<H'"],
              ['4', "'<L'"]
            ]
          },
          { type: 'input_value', name: 'convert_num', check: 'Number' }
        ],
        inputsInline: true,
        output: null,
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  const definitionWithItems = (type, label, colour, outputCheck) => {
    Blockly.Blocks[type] = {
      init() {
        this.setColour(colour);
        this.appendDummyInput().appendField(label);
        this.itemCount_ = 2;
        this.updateShape_();
        this.setOutput(true, outputCheck || null);
      },
      mutationToDom() {
        const mutation = document.createElement('mutation');
        mutation.setAttribute('items', this.itemCount_);
        return mutation;
      },
      domToMutation(xmlElement) {
        this.itemCount_ = Math.max(
          0,
          Number(xmlElement.getAttribute('items')) || 0
        );
        this.updateShape_();
      },
      updateShape_() {
        for (let index = 0; this.getInput(`ADD${index}`); index += 1) {
          this.removeInput(`ADD${index}`);
        }
        for (let index = 0; index < this.itemCount_; index += 1) {
          const input = this.appendValueInput(`ADD${index}`);
          if (index === 0) input.appendField(label);
        }
      }
    };
  };
  definitionWithItems(
    'tuple_create_with_items_insert',
    labels.tupleWith,
    192,
    'Array'
  );
  definitionWithItems(
    'set_create_with_items_insert',
    labels.setWith,
    Blockly.Blocks.lists.HUE,
    'Array'
  );
  Blockly.Blocks.dict_create_with_items_insert = {
    init() {
      this.setColour(32);
      this.appendDummyInput().appendField(labels.dictWith);
      this.itemCount_ = 2;
      this.updateShape_();
      this.setOutput(true, null);
    },
    mutationToDom() {
      const mutation = document.createElement('mutation');
      mutation.setAttribute('items', this.itemCount_);
      return mutation;
    },
    domToMutation(xmlElement) {
      this.itemCount_ = Math.max(
        0,
        Number(xmlElement.getAttribute('items')) || 0
      );
      this.updateShape_();
    },
    updateShape_() {
      for (let index = 0; this.getInput(`ADD${index}`); index += 1) {
        this.removeInput(`ADD${index}`);
      }
      for (let index = 0; index < this.itemCount_; index += 1) {
        const input = this.appendValueInput(`ADD${index}`);
        input.appendField(
          new Blockly.FieldTextInput(`key${index + 1}`),
          `KEY${index}`
        );
      }
    }
  };
  Blockly.Blocks.labplus_mapping = {
    init() {
      this.jsonInit({
        message0: labels.map,
        args0: [
          { type: 'input_value', name: 'inputNum', check: 'Number' },
          { type: 'input_value', name: 'bMin', check: 'Number' },
          { type: 'input_value', name: 'bMax', check: 'Number' },
          { type: 'input_value', name: 'cMin', check: 'Number' },
          { type: 'input_value', name: 'cMax', check: 'Number' }
        ],
        inputsInline: true,
        output: 'Number',
        colour: Blockly.Blocks.math.HUE
      });
    }
  };
  pythonGenerator.forBlock.math_division_consult ||= (block, generator) => {
    const dividend =
      generator.valueToCode(block, 'DIVIDEND', generator.ORDER_MULTIPLICATIVE) ||
      '0';
    const divisor =
      generator.valueToCode(block, 'DIVISOR', generator.ORDER_MULTIPLICATIVE) ||
      '0';
    return [`${dividend} // ${divisor}`, generator.ORDER_MULTIPLICATIVE];
  };
  pythonGenerator.forBlock.math_convert ||= (block, generator) => {
    const input =
      generator.valueToCode(block, 'INPUT0', generator.ORDER_ATOMIC) || '0';
    return [
      `${block.getFieldValue('TYPE0')}(${input})`,
      generator.ORDER_FUNCTION_CALL
    ];
  };
  pythonGenerator.forBlock.math_number_bits_ops ||= (block, generator) => {
    const operation = block.getFieldValue('OP');
    const left = generator.valueToCode(block, 'A', generator.ORDER_ATOMIC) || '0';
    const right =
      generator.valueToCode(block, 'B', generator.ORDER_ATOMIC) || '0';
    const precedence =
      operation.includes('<<') || operation.includes('>>')
        ? generator.ORDER_BITWISE_SHIFT
        : generator.ORDER_BITWISE_OR;
    return [`${left}${operation}${right}`, precedence];
  };
  pythonGenerator.forBlock.text_list ||= (block) => [
    `[${JSON.stringify(block.getFieldValue('TEXT') || '')}]`,
    pythonGenerator.ORDER_ATOMIC
  ];
  pythonGenerator.forBlock.text_tuple ||= (block) => [
    `(${JSON.stringify(block.getFieldValue('TEXT') || '')},)`,
    pythonGenerator.ORDER_ATOMIC
  ];
  pythonGenerator.forBlock.text_dict ||= (block) => [
    `{${JSON.stringify(block.getFieldValue('TEXT') || '')}: None}`,
    pythonGenerator.ORDER_ATOMIC
  ];
  pythonGenerator.forBlock.raw_block ||= (block) =>
    `${block.getFieldValue('TEXT') || ''}\n`;
  pythonGenerator.forBlock.raw_expression ||= (block) => [
    block.getFieldValue('TEXT') || '',
    pythonGenerator.ORDER_ATOMIC
  ];
  pythonGenerator.forBlock.custom_python_statement ||= (block) => {
    const code = String(block.cocopiCode || '').trimEnd();
    return code ? `${code}\n` : '';
  };
  pythonGenerator.forBlock.custom_python_expression ||= (block) => [
    String(block.cocopiCode || '').trim() || 'None',
    pythonGenerator.ORDER_ATOMIC
  ];
  pythonGenerator.forBlock.custom_python_loop ||= (block, generator) => {
    const condition = String(
      block.getFieldValue('CONDITION') || 'True'
    ).trim();
    const body =
      generator.statementToCode(block, 'DO') || `${generator.INDENT}pass\n`;
    return `while ${condition}:\n${body}\n`;
  };
  Blockly.Blocks.controls_repeat_forever = {
    init() {
      this.appendDummyInput().appendField(labels.repeatForever);
      this.appendStatementInput('DO').appendField(labels.do);
      this.setPreviousStatement(true, null);
      this.setNextStatement(true, null);
      this.setColour('#9d64fd');
    }
  };
  pythonGenerator.forBlock.controls_repeat_forever = (block, generator) => {
    generator.definitions_['cocopi_import_app'] ??= 'from maix import app';
    const body =
      generator.statementToCode(block, 'DO') || `${generator.INDENT}pass\n`;
    return `while not app.need_exit():\n${body}`;
  };
}

function localizeToolbox(root, language) {
  const labels = TOOLBOX_LABELS[language] || TOOLBOX_LABELS['zh-hans'];
  root.querySelectorAll('category').forEach((category) => {
    const name = category.getAttribute('name');
    if (String(name || '').trim().toLowerCase() === 'python') {
      category.remove();
      return;
    }
    if (labels[name]) category.setAttribute('name', labels[name]);
  });
  root.querySelectorAll('label[web-class]').forEach((label) => {
    label.removeAttribute('web-class');
    label.removeAttribute('style');
  });
}

function addPowerBlocksToToolbox(root) {
  const document = root.ownerDocument;
  const hardwareCategory = Array.from(root.children).find(
    (node) =>
      node.nodeName.toLowerCase() === 'category' &&
      node.getAttribute('id') === 'catAI'
  );
  if (!hardwareCategory) return;

  const existingTypes = new Set(
    Array.from(hardwareCategory.children)
      .filter((node) => node.nodeName.toLowerCase() === 'block')
      .map((node) => node.getAttribute('type'))
  );
  for (const type of COCOPI_POWER_BLOCK_TYPES) {
    if (existingTypes.has(type)) continue;
    const block = document.createElement('block');
    block.setAttribute('type', type);
    const defaultInput =
      type === 'extension_servo_write_on_ai'
        ? { name: 'degree', value: '90' }
        : type === 'ai_motor_run'
          ? { name: 'speed', value: '150' }
          : null;
    if (defaultInput) {
      const value = document.createElement('value');
      value.setAttribute('name', defaultInput.name);
      const shadow = document.createElement('shadow');
      shadow.setAttribute('type', 'math_number');
      const field = document.createElement('field');
      field.setAttribute('name', 'NUM');
      field.textContent = defaultInput.value;
      shadow.appendChild(field);
      value.appendChild(shadow);
      block.appendChild(value);
    }
    hardwareCategory.appendChild(block);
  }
}

function addBluetoothBlocksToToolbox(root) {
  const document = root.ownerDocument;
  const hardwareCategory = Array.from(root.children).find(
    (node) =>
      node.nodeName.toLowerCase() === 'category' &&
      node.getAttribute('id') === 'catAI'
  );
  if (!hardwareCategory) return;

  const existingTypes = new Set(
    Array.from(hardwareCategory.children)
      .filter((node) => node.nodeName.toLowerCase() === 'block')
      .map((node) => node.getAttribute('type'))
  );
  const fieldDefaults = {
    maixcam2_ble_connect: {
      ADDRESS_VALUE: 'AA:BB:CC:DD:EE:FF',
      SERVICE_VALUE: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
      RX_VALUE: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
      TX_VALUE: '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
    },
    maixcam2_ble_send: {
      NEWLINE: 'FALSE'
    },
    maixcam2_ble_server_start: {
      NAME_VALUE: 'cocopi2-BLE',
      SERVICE_VALUE: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
      RX_VALUE: '6e400002-b5a3-f393-e0a9-e50e24dcca9e',
      TX_VALUE: '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
    },
    maixcam2_ble_server_send: {
      NEWLINE: 'FALSE'
    }
  };
  const shadowDefaults = {
    maixcam2_ble_scan: { name: 'SECONDS', type: 'math_number', field: 'NUM', value: '3' },
    maixcam2_ble_device_address: { name: 'INDEX', type: 'math_number', field: 'NUM', value: '0' },
    maixcam2_ble_send: { name: 'TEXT', type: 'text', field: 'TEXT', value: 'Hello' },
    maixcam2_ble_server_send: { name: 'TEXT', type: 'text', field: 'TEXT', value: 'Hello from server' }
  };

  for (const type of COCOPI_BLUETOOTH_BLOCK_TYPES) {
    if (existingTypes.has(type)) continue;
    const block = document.createElement('block');
    block.setAttribute('type', type);
    for (const [name, value] of Object.entries(fieldDefaults[type] || {})) {
      const field = document.createElement('field');
      field.setAttribute('name', name);
      field.textContent = value;
      block.appendChild(field);
    }
    const shadowDefault = shadowDefaults[type];
    if (shadowDefault) {
      const value = document.createElement('value');
      value.setAttribute('name', shadowDefault.name);
      const shadow = document.createElement('shadow');
      shadow.setAttribute('type', shadowDefault.type);
      const field = document.createElement('field');
      field.setAttribute('name', shadowDefault.field);
      field.textContent = shadowDefault.value;
      shadow.appendChild(field);
      value.appendChild(shadow);
      block.appendChild(value);
    }
    hardwareCategory.appendChild(block);
  }
}

function addNestedToolboxCategories(root, language, options = {}) {
  const document = root.ownerDocument;
  const categories = Array.from(root.children).filter(
    (node) => node.nodeName.toLowerCase() === 'category'
  );
  for (const parent of categories) {
    const parentId = parent.getAttribute('id');
    const blocks = Array.from(parent.children).filter(
      (node) => node.nodeName.toLowerCase() === 'block'
    );
    const groups = partitionNestedCategoryBlocks(
      parentId,
      blocks.map((block) => block.getAttribute('type')).filter(Boolean),
      language,
      options
    );
    if (groups.length === 0) continue;
    const byType = new Map(
      blocks.map((block) => [block.getAttribute('type'), block])
    );
    parent.setAttribute('cocopi-group', 'true');
    let insertionPoint = parent.nextSibling;
    for (const group of groups) {
      const category = document.createElement('category');
      category.setAttribute('id', group.id);
      category.setAttribute('name', group.name);
      category.setAttribute('colour', group.colour);
      category.setAttribute('cocopi-parent', parentId);
      for (const type of group.blocks) {
        const source = byType.get(type);
        if (source) category.appendChild(source.cloneNode(true));
      }
      root.insertBefore(category, insertionPoint);
      insertionPoint = category.nextSibling;
    }
  }
}

function applyToolboxCategoryStyles(root) {
  root.querySelectorAll('category').forEach((category) => {
    const style = getMaixcam2CategoryStyle(category.getAttribute('id'));
    category.setAttribute('colour', style.colour);
  });
}

function getMaixcam2BlockColourMap(language) {
  const colours = {};
  for (const category of toolboxConfig.categories) {
    const categoryId = category.id || category.name;
    const categoryStyle = getMaixcam2CategoryStyle(categoryId);
    const blockTypes = category.blocks || [];
    const groups = partitionNestedCategoryBlocks(
      categoryId,
      blockTypes,
      language
    );

    if (groups.length > 0) {
      for (const group of groups) {
        for (const type of group.blocks) {
          colours[type] = group.colour;
        }
      }
    } else {
      for (const type of blockTypes) {
        colours[type] = categoryStyle.colour;
      }
    }

    for (const type of COCOPI2_CATEGORY_BLOCK_TYPES[categoryId] || []) {
      colours[type] = categoryStyle.colour;
    }
  }
  return colours;
}

function applyCategoryBlockColours(language) {
  const colourMap = getMaixcam2BlockColourMap(language);
  for (const [type, colour] of Object.entries(colourMap)) {
    const definition = Blockly.Blocks[type];
    if (!definition) continue;

    if (typeof definition === 'function') {
      if (definition.__cocopiCategoryColour === colour) continue;
      const originalInit = definition;
      const wrapped = function initWithCategoryColour() {
        originalInit.call(this);
        this.setColour?.(colour);
      };
      wrapped.__cocopiCategoryColour = colour;
      Blockly.Blocks[type] = wrapped;
      continue;
    }

    if (definition.__cocopiCategoryColour === colour) continue;
    const originalInit = definition.init;
    if (typeof originalInit !== 'function') continue;
    definition.init = function initWithCategoryColour() {
      originalInit.call(this);
      this.setColour?.(colour);
    };
    definition.__cocopiCategoryColour = colour;
  }

  for (const workspace of Blockly.Workspace.getAll()) {
    for (const block of workspace.getAllBlocks(false)) {
      const colour = colourMap[block.type];
      if (colour && block.getColour?.() !== colour) {
        block.setColour(colour);
      }
    }
  }
}

async function loadLocaleBundle(normalized) {
  if (!localeCache.has(normalized)) {
    localeCache.set(normalized, LOCALE_LOADERS[normalized]());
  }
  if (!kitLocaleCache.has(normalized)) {
    kitLocaleCache.set(normalized, KIT_LOCALE_LOADERS[normalized]());
  }
  const [localeModule, kitLocaleModule, messagesModule] = await Promise.all([
    localeCache.get(normalized),
    kitLocaleCache.get(normalized),
    KIT_MESSAGE_LOADERS[normalized]()
  ]);
  return {
    locale: localeModule,
    kitSource: kitLocaleModule.default ?? kitLocaleModule,
    messages: messagesModule.default ?? messagesModule
  };
}

async function loadRawSource(sourceId) {
  if (!BLOCK_SOURCE_LOADERS[sourceId]) {
    throw new Error(`未知的积木模块: ${sourceId}`);
  }
  if (!sourceCache.has(sourceId)) {
    if (!sourceLoadPromises.has(sourceId)) {
      sourceLoadPromises.set(
        sourceId,
        (async () => {
          let lastError;
          for (const delayMs of [0, 300, 900]) {
            if (delayMs > 0) {
              await new Promise((resolve) =>
                setTimeout(resolve, delayMs)
              );
            }
            try {
              const module = await BLOCK_SOURCE_LOADERS[sourceId]();
              return module.default ?? module;
            } catch (error) {
              lastError = error;
            }
          }
          throw lastError;
        })()
      );
    }
    try {
      sourceCache.set(sourceId, await sourceLoadPromises.get(sourceId));
    } finally {
      sourceLoadPromises.delete(sourceId);
    }
  }
  return sourceCache.get(sourceId);
}

function evaluateSourceBundle(
  sourceIds,
  { replaceLegacyBlocks = false } = {}
) {
  const sources = sourceIds
    .map((sourceId) => sourceCache.get(sourceId))
    .filter(Boolean);
  if (sources.length === 0) return;

  const legacy = createLegacyBlocklyProxy();
  Blockly.Blocks.lists ||= { HUE: 260 };
  Blockly.Blocks.texts ||= { HUE: 160 };

  if (replaceLegacyBlocks) {
    for (const type of legacyOwnedBlockTypes) {
      delete Blockly.Blocks[type];
    }
  }
  const preservedBlocks = new Map(Object.entries(Blockly.Blocks));
  const preservedGenerators = new Map(Object.entries(pythonGenerator.forBlock));
  const goog = {
    provide(name) {
      const parts = String(name).split('.');
      let target = parts[0] === 'Blockly' ? legacy : globalThis;
      for (
        let index = parts[0] === 'Blockly' ? 1 : 0;
        index < parts.length;
        index += 1
      ) {
        const key = parts[index];
        if (!target[key]) target[key] = {};
        target = target[key];
      }
    },
    require() {}
  };
  const collector = new Set();
  activeSourceBlockCollector = collector;
  try {
    new Function(
      'Blockly',
      'goog',
      'window',
      'document',
      sources.join('\n\n')
    )(legacy, goog, globalThis.window, globalThis.document);
  } finally {
    activeSourceBlockCollector = null;
  }
  for (const [type, definition] of preservedBlocks) {
    Blockly.Blocks[type] = definition;
  }
  for (const [type, generator] of preservedGenerators) {
    pythonGenerator.forBlock[type] = generator;
  }
  if (replaceLegacyBlocks) {
    legacyOwnedBlockTypes = collector;
  } else {
    collector.forEach((type) => legacyOwnedBlockTypes.add(type));
  }
}

function reloadLoadedSourcesForLanguage() {
  if (loadedSourceIds.size === 0) return;
  evaluateSourceBundle([...loadedSourceIds], {
    replaceLegacyBlocks: true
  });
}

async function ensureSourceIds(sourceIds) {
  const pending = [...new Set(sourceIds)].filter(
    (sourceId) => !loadedSourceIds.has(sourceId)
  );
  if (pending.length === 0) return;
  await Promise.all(pending.map(loadRawSource));
  evaluateSourceBundle(pending);
  pending.forEach((sourceId) => loadedSourceIds.add(sourceId));
}

function categorySourceIds(categoryIds = []) {
  const ids = [];
  for (const categoryId of categoryIds) {
    if (CATEGORY_SOURCE_IDS[categoryId]) {
      ids.push(...CATEGORY_SOURCE_IDS[categoryId]);
      continue;
    }
    let sourceCategoryId = categoryId;
    if (/^catHw|^catMedia/.test(categoryId)) {
      sourceCategoryId = categoryId.startsWith('catMedia')
        ? 'ExtendedFunction'
        : 'catAI';
    } else if (/^catIot/.test(categoryId)) {
      sourceCategoryId = 'catIot';
    } else if (/^catExt/.test(categoryId)) {
      sourceCategoryId = 'catExtensions';
    } else if (/^catAi/.test(categoryId)) {
      sourceCategoryId = 'AI';
    }
    ids.push(...(CATEGORY_SOURCE_IDS[sourceCategoryId] || []));
  }
  return [...new Set(ids)];
}

function categoriesForBlockTypes(blockTypes = []) {
  const requested = new Set(blockTypes);
  const categories = new Set();
  let hasUnknownBlock = false;
  for (const type of requested) {
    let matched = false;
    for (const category of toolboxConfig.categories) {
      if (category.blocks?.includes(type)) {
        categories.add(category.id || category.name);
        matched = true;
      }
    }
    if (!matched && !type.startsWith('maix_')) {
      hasUnknownBlock = true;
    }
  }
  if (hasUnknownBlock) {
    toolboxConfig.categories.forEach((category) => {
      if (category.id) categories.add(category.id);
    });
  }
  return [...categories];
}

async function ensureMaixcam2CategoriesUnlocked(
  categoryIds = [],
  language = initializedLanguage || 'zh-hans'
) {
  await initializeMaixcam2KitUnlocked(language);
  const sourceIds = categorySourceIds(categoryIds);
  if (sourceIds.length > 0) {
    await ensureSourceIds(['mpythonGenerator', ...sourceIds]);
    defineCompatibilityBlocks(initializedLanguage);
    applyCategoryBlockColours(initializedLanguage);
  }
  return sourceIds;
}

export function ensureMaixcam2Categories(
  categoryIds = [],
  language = initializedLanguage || 'zh-hans'
) {
  return enqueueKitOperation(() =>
    ensureMaixcam2CategoriesUnlocked(categoryIds, language)
  );
}

export function preloadMaixcam2Categories(categoryIds = []) {
  const sourceIds = categorySourceIds(categoryIds);
  return Promise.all(sourceIds.map(loadRawSource));
}

async function ensureMaixcam2BlocksForTypesUnlocked(
  blockTypes = [],
  language = initializedLanguage || 'zh-hans'
) {
  return ensureMaixcam2CategoriesUnlocked(
    categoriesForBlockTypes(blockTypes),
    language
  );
}

export function ensureMaixcam2BlocksForTypes(
  blockTypes = [],
  language = initializedLanguage || 'zh-hans'
) {
  return enqueueKitOperation(() =>
    ensureMaixcam2BlocksForTypesUnlocked(blockTypes, language)
  );
}

async function ensureMaixcam2GeneratorUnlocked(
  language = initializedLanguage || 'zh-hans'
) {
  await initializeMaixcam2KitUnlocked(language);
  await ensureSourceIds(['mpythonGenerator']);
  defineCompatibilityBlocks(initializedLanguage);
}

export function ensureMaixcam2Generator(
  language = initializedLanguage || 'zh-hans'
) {
  return enqueueKitOperation(() =>
    ensureMaixcam2GeneratorUnlocked(language)
  );
}

async function initializeMaixcam2KitUnlocked(
  language = 'zh-hans',
  { categoryIds = [], blockTypes = [] } = {}
) {
  const normalized = normalizeKitLanguage(language);
  const { locale, kitSource, messages } = await loadLocaleBundle(normalized);
  const languageChanged = initializedLanguage !== normalized;
  if (languageChanged) {
    for (const key of Object.keys(Blockly.Msg)) {
      delete Blockly.Msg[key];
    }
    Blockly.setLocale(locale);
    baseMessageKeys = new Set(Object.keys(locale));
    const preservedBaseMessages = new Map(
      [...baseMessageKeys].map((key) => [key, Blockly.Msg[key]])
    );
    evaluateLegacyLocale(kitSource, Blockly);
    for (const [key, value] of Object.entries(messages || {})) {
      if (!baseMessageKeys.has(key) || Blockly.Msg[key] === undefined) {
        Blockly.Msg[key] = value;
      }
    }
    for (const [key, value] of preservedBaseMessages) {
      if (value !== undefined) Blockly.Msg[key] = value;
    }
    Blockly.Variables.NAME_TYPE ||= 'VARIABLE';
    installLegacyJsonInitShim();
  }

  if (!initialized) {
    await ensureSourceIds(CORE_SOURCE_IDS);
    defineCompatibilityBlocks(normalized);
    initialized = true;
  } else if (languageChanged) {
    reloadLoadedSourcesForLanguage();
    defineCompatibilityBlocks(normalized);
    applyCategoryBlockColours(normalized);
  }
  initializedLanguage = normalized;

  const requestedCategories = [
    ...categoryIds,
    ...categoriesForBlockTypes(blockTypes)
  ];
  if (requestedCategories.length > 0) {
    await ensureMaixcam2CategoriesUnlocked(requestedCategories, normalized);
  }

  if (import.meta.env.DEV) {
    globalThis.__cocopi2_KIT_DEBUG__ = {
      language: normalized,
      loadedSources: [...loadedSourceIds],
      loadedBlocks: Object.keys(Blockly.Blocks).length
    };
  }
  return normalized;
}

export function initializeMaixcam2Kit(
  language = 'zh-hans',
  options = {}
) {
  return enqueueKitOperation(() =>
    initializeMaixcam2KitUnlocked(language, options)
  );
}

async function getMaixcam2ToolboxUnlocked(
  language = 'zh-hans',
  options = {}
) {
  const normalized = await initializeMaixcam2KitUnlocked(language);
  const allowFourGigabyteModels =
    options.allowFourGigabyteModels !== false;
  const cacheKey = `${normalized}:${allowFourGigabyteModels ? '4g' : '1g'}`;
  const cached = toolboxCache.get(cacheKey);
  if (cached) return cached.cloneNode(true);
  const root = Blockly.utils.xml.textToDom(toolboxConfig.toolboxXml);
  localizeToolbox(root, normalized);
  addPowerBlocksToToolbox(root);
  addBluetoothBlocksToToolbox(root);
  addNestedToolboxCategories(root, normalized, {
    allowFourGigabyteModels
  });
  applyToolboxCategoryStyles(root);
  applyCategoryBlockColours(normalized);
  toolboxCache.set(cacheKey, root.cloneNode(true));
  return root;
}

export function getMaixcam2Toolbox(language = 'zh-hans', options = {}) {
  return enqueueKitOperation(() =>
    getMaixcam2ToolboxUnlocked(language, options)
  );
}

export function getMaixcam2CategoryList(language = 'zh-hans', options = {}) {
  const normalized = normalizeKitLanguage(language);
  const labels = TOOLBOX_LABELS[normalized] || TOOLBOX_LABELS['zh-hans'];
  let categoryIndex = 0;
  const categories = [];
  for (const category of toolboxConfig.categories) {
    if (String(category.name || '').trim().toLowerCase() === 'python') {
      continue;
    }
    const style = getMaixcam2CategoryStyle(category.id || category.name);
    const parent = {
      index: categoryIndex,
      id: category.id || category.name,
      name: labels[category.name] || category.name,
      colour: style.colour,
      icon: style.icon,
      parentId: '',
      blockCount: category.blocks?.length || 0,
      children: []
    };
    categoryIndex += 1;
    for (const group of partitionNestedCategoryBlocks(
      category.id,
      category.blocks || [],
      normalized,
      options
    )) {
      const childStyle = getMaixcam2CategoryStyle(group.id);
      parent.children.push({
        index: categoryIndex,
        id: group.id,
        name: group.name,
        colour: childStyle.colour,
        icon: childStyle.icon,
        parentId: category.id,
        blockCount: group.blocks.length
      });
      categoryIndex += 1;
    }
    categories.push(parent);
  }
  return categories;
}

export function getMaixcam2SampleGroups() {
  return sampleIndex.groups;
}

export function scanMaixcam2ToolboxDefinitions() {
  const missingBlocks = toolboxConfig.blockTypes.filter(
    (type) => !Blockly.Blocks[type]
  );
  const missingGenerators = toolboxConfig.blockTypes.filter(
    (type) => !pythonGenerator.forBlock[type]
  );
  const result = {
    total: toolboxConfig.blockTypes.length,
    missingBlocks,
    missingGenerators
  };
  if (typeof window !== 'undefined') {
    window.__cocopi2_KIT_SCAN__ = result;
  }
  return result;
}

async function generateMaixcam2PythonUnlocked(
  workspace,
  language = initializedLanguage || 'zh-hans'
) {
  await ensureMaixcam2GeneratorUnlocked(language);
  const code = normalizePythonImports(
    pythonGenerator.workspaceToCode(workspace)
  ).trim();
  const usesLegacyStarterBlocks = workspace
    .getAllBlocks(false)
    .some((block) =>
      ['maix_on_start', 'maix_camera_frame', 'maix_display_show'].includes(
        block.type
      )
    );
  if (code && usesLegacyStarterBlocks) {
    const preamble = buildMaixPythonPreamble(
      collectMaixCodeCapabilities(workspace)
    ).trim();
    return withCocopiSingletonGuard(
      normalizePythonImports(
        `${preamble ? `${preamble}\n\n` : ''}${code}`
      ).trim()
    );
  }
  return withCocopiSingletonGuard(code);
}

export function generateMaixcam2Python(
  workspace,
  language = initializedLanguage || 'zh-hans'
) {
  return enqueueKitOperation(() =>
    generateMaixcam2PythonUnlocked(workspace, language)
  );
}

export async function loadMaixcam2Sample(filename) {
  const response = await fetch(
    `${import.meta.env.BASE_URL}maixcam2-block-kit/samples/${filename}`
  );
  if (!response.ok) {
    throw new Error(`样例加载失败（HTTP ${response.status}）`);
  }
  return response.text();
}
