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

const referenceToolboxAdditions = {
  catFiles: [
    'iot_system_run',
    'iot_system_create_file',
    'iot_system_open_file',
    'iot_system_write_file',
    'iot_system_close_file',
    'iot_system_input_file',
    'iot_system_delete_file'
  ],
  catSerialComm: [
    'serial_write_data_coco',
    'serial_write_data',
    'serial_read_data_setup',
    'serial_read_data_setup_arduino',
    'serial_read_data_all',
    'serial_read_data',
    'serial_read_data_clear',
    'serial_send_data_to_microbit',
    'serial_send_data_to_control_panel',
    'serial_send_data_to_arduino'
  ],
  catAI: [
    'esp32_main_controller_io_from_digital_pin',
    'esp32_main_controller_io_set_digital_pin',
    'esp32_main_controller_io_set_analog_pin',
    'esp32_main_controller_io_from_analog_pin',
    'esp32_main_controller_motion_acceleration',
    'esp32_main_controller_motion_tilt_angle',
    'esp32_main_controller_motion_when_tilting_STATEMENT',
    'ai_lcd_XY',
    'ai_lcd_createnonecarvas',
    'ai_system_off',
    'ai_system_restart',
    'ai_system_refresh',
    'ai_system_volume',
    'ai_system_thread',
    'ai_system_thread_set_join',
    'ai_system_thread_start',
    'ai_system_set_queue',
    'ai_system_get_queue'
  ],
  AI: [
    'ai_model_edge_init',
    'ai_model_edge_loading',
    'ai_model_edge_result',
    'Numpy_Neural_Network_init',
    'Numpy_Neural_Network_LOading_test_train',
    'Numpy_Neural_Network_numpy_isStart',
    'Numpy_Neural_Network_setting_training_argument',
    'Numpy_Neural_Network_numpy_loading_model',
    'Numpy_Neural_Network_numpy_loading_model_fun',
    'Numpy_Neural_Network_numpy_loading_model_result',
    'Numpy_Neural_Network_numpy_clear'
  ],
  catIot: [
    'esp32_main_controller_wifi_connect_internet',
    'esp32_main_controller_get_wifi_connection_status',
    'esp32_main_controller_wifi_get_info',
    'esp32_main_controller_wifi_disconnect',
    'esp32_main_controller_wifi_ntptime',
    'v831_get_weather_init',
    'v831_set_city_and_time_new',
    'v831_get_weather_result',
    'esp32_network_http_get',
    'esp32_network_http_post',
    'CocoRobo_get',
    'esp32_network_http_get_data_from_local_server',
    'esp32_network_http_server_setup',
    'esp32_network_http_server_route',
    'esp32_network_http_server_route_respond',
    'cocopi_email_send',
    'v831_service_cococloud',
    'iot_service_cococloud_read',
    'iot_service_cococloud_read_data'
  ],
  catExtensions: [
    'esp32_main_controller_led_strip_setup',
    'iot_led_matrix_color_picker',
    'led_strip_color_rgb',
    'esp32_main_controller_led_strip_set',
    'led_strip_show_above',
    'esp32_main_controller_set_buzzer_init',
    'esp32_main_controller_set_buzzer',
    'esp32_main_controller_turn_off_buzzer',
    'esp32_main_controller_turn_off_buzzer_music',
    'v831_room_water_temperature',
    'v831_set_real_time_clock',
    'v831_real_time_clock'
  ]
};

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

test('browser kit loads current language and block sources through lazy chunks', () => {
  const source = fs.readFileSync('src/lib/maixcam2Kit.js', 'utf8');
  assert.match(source, /import\('blockly\/msg\/zh-hans'\)/);
  assert.match(source, /i18n\/zh-hans\.js\?raw/);
  assert.match(source, /BLOCK_SOURCE_LOADERS/);
  assert.match(source, /ensureMaixcam2Categories/);
  assert.match(source, /\[0, 300, 900\]/);
  assert.match(source, /COCOPI_SINGLETON_GUARD_MARKER/);
  assert.match(source, /_cocopi_lock_fcntl\.flock/);
  assert.match(source, /another cocopi2 program is already running/);
  assert.match(source, /raise SystemExit\(75\)/);
  assert.match(source, /catAiVision: \['ai', 'nn'\]/);
  assert.match(source, /catAiAudio: \['llm', 'speech'\]/);
  assert.match(source, /\^catIot[\s\S]*sourceCategoryId = 'catIot'/);
  assert.match(source, /\^catExt[\s\S]*sourceCategoryId = 'catExtensions'/);
  assert.doesNotMatch(source, /i18n\/messages\.json/);
  assert.doesNotMatch(source, /BLOCK_SOURCES\.join/);
});

test('language switching stays pinned through lazy category loading and generation', () => {
  const kitSource = fs.readFileSync('src/lib/maixcam2Kit.js', 'utf8');
  const sectionSource = fs.readFileSync(
    'src/components/BlocklySection.jsx',
    'utf8'
  );
  assert.match(
    kitSource,
    /ensureMaixcam2Categories\([\s\S]*language = initializedLanguage/
  );
  assert.match(
    kitSource,
    /generateMaixcam2Python\([\s\S]*language = initializedLanguage/
  );
  assert.match(sectionSource, /ensureMaixcam2Categories\(\[category\.id\], language\)/);
  assert.doesNotMatch(sectionSource, /preloadMaixcam2CommonCategories/);
  assert.doesNotMatch(sectionSource, /scheduleIdleTask/);
  assert.match(sectionSource, /generateMaixcam2Python\(workspace, language\)/);
  assert.match(sectionSource, /localizeStarterTextState/);
  assert.match(sectionSource, /cocopi2 is ready/);
  assert.match(sectionSource, /categorySelectionRef/);
  assert.match(
    sectionSource,
    /selectionId !== categorySelectionRef\.current/
  );
  assert.match(
    sectionSource,
    /preloadMaixcam2Categories\(\s*\[[\s\S]*'catAiVision',\s*'catAiAudio'/
  );
});

test('list and encoding blocks include localized legacy messages', () => {
  const requiredKeys = [
    'CocoRobo_return_list_MESSAGE0',
    'LIST_ORDER_ITEM_MESSAGE0',
    'CocoRobo_lists_append_MESSAGE0',
    'LIST_ITEM_EXIST_MESSAGE0',
    'CocoRobo_lists_extend_MESSAGE0',
    'CocoRobo_lists_clear_MESSAGE0',
    'CocoRobo_INT_TO_CHR_MESSAGE0',
    'CocoRobo_CHR_TO_INT_MESSAGE0',
    'CocoRobo_STR_TO_HEX_MESSAGE0',
    'CocoRobo_HEX_TO_BIN_STR_MESSAGE0',
    'CocoRobo_DATA_TO_BASE64_MESSAGE0',
    'CocoRobo_BASE64_TO_DATA_MESSAGE0',
    'maixcam2_ble_connect',
    'maixcam2_ble_send',
    'maixcam2_ble_receive',
    'maixcam2_ble_connected',
    'maixcam2_ble_server_start',
    'maixcam2_ble_server_send'
  ];
  for (const language of ['zh-hans', 'zh-hant', 'en']) {
    const messages = JSON.parse(
      fs.readFileSync(
        path.join(kitRoot, `i18n/messages.${language}.json`),
        'utf8'
      )
    );
    for (const key of requiredKeys) {
      assert.ok(messages[key], `${language} missing ${key}`);
      assert.doesNotMatch(messages[key], /MESSAGE\d+/);
    }
  }
});

test('loaded legacy blocks are re-registered after language changes', () => {
  const source = fs.readFileSync('src/lib/maixcam2Kit.js', 'utf8');
  assert.match(source, /KIT_MESSAGE_LOADERS/);
  assert.match(source, /legacyOwnedBlockTypes/);
  assert.match(source, /reloadLoadedSourcesForLanguage/);
  assert.match(source, /replaceLegacyBlocks: true/);
  assert.match(source, /Blockly\.Workspace\.getAll\(\)/);
  assert.match(source, /enqueueKitOperation/);
  assert.match(source, /kitOperationQueue/);
  assert.match(source, /initializeMaixcam2KitUnlocked/);
  assert.doesNotMatch(source, /Blockly\.Blocks\.text_list \|\|=/);
  assert.doesNotMatch(source, /Blockly\.Blocks\.text_tuple \|\|=/);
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
    '文件',
    '串口通信',
    'cocopi2 设备',
    '媒体处理',
    'cocopi2 AI',
    '物联网',
    '扩展模块'
  ];
  const actualCategories = toolbox.categories.map((item) => item.name);
  assert.deepEqual(actualCategories, expectedCategories);
  assert.equal(new Set(toolbox.blockTypes).size, 453);
  assert.equal(manifest.toolboxBlockTypeCount, 453);
});

test('reference toolbox gaps are present in their matching categories', () => {
  const blockTypes = new Set(toolbox.blockTypes);
  const categoryBlocks = new Map(
    toolbox.categories.map((category) => [
      category.id || category.name,
      new Set(category.blocks || [])
    ])
  );
  let additionCount = 0;
  for (const [categoryId, types] of Object.entries(
    referenceToolboxAdditions
  )) {
    const category = categoryBlocks.get(categoryId);
    assert.ok(category, `missing toolbox category: ${categoryId}`);
    for (const type of types) {
      assert.ok(blockTypes.has(type), `missing toolbox block: ${type}`);
      assert.ok(
        category.has(type),
        `${type} is not assigned to ${categoryId}`
      );
      additionCount += 1;
    }
  }
  assert.equal(additionCount, 77);
});

test('pinyin speech recognition blocks are removed from the toolbox', () => {
  const removedTypes = [
    'speech_recognition_phonetic_to_pinyin_setup',
    'speech_recognition_phonetic_to_pinyin_set_param_new',
    'speech_recognition_set_pinyin_tone',
    'speech_recognition_phonetic_to_pinyin_start_recognition',
    'speech_recognition_phonetic_to_pinyin_stop_recognition',
    'speech_recognition_phonetic_to_pinyin_pause_recognition',
    'speech_recognition_phonetic_to_pinyin_get_result'
  ];
  const blockTypes = new Set(toolbox.blockTypes);
  const categoryBlocks = new Set(
    toolbox.categories.flatMap((category) => category.blocks || [])
  );
  for (const type of removedTypes) {
    assert.equal(blockTypes.has(type), false, `${type} remains in blockTypes`);
    assert.equal(
      categoryBlocks.has(type),
      false,
      `${type} remains in a toolbox category`
    );
  }
});

test('all 55 MaixCAM2 examples exist and are indexed', () => {
  const indexedItems = samples.groups.flatMap((group) => group.items);
  assert.equal(samples.groups.length, 11);
  assert.equal(indexedItems.length, 55);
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
    'maixcam2_yworld_detect',
    'maixcam2_ble_connect',
    'maixcam2_ble_send',
    'maixcam2_ble_server_start'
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
  const definitions = {};
  const Blockly = {
    Blocks: {},
    Msg: {},
    Python: {
      definitions_: definitions,
      ORDER_ATOMIC: 0,
      valueToCode(_block, inputName) {
        return inputName === 'degree' ? '90' : '150';
      }
    }
  };
  new Function('Blockly', source)(Blockly);

  const servoCode = Blockly.Python.extension_servo_write_on_ai({
    getFieldValue() {
      return 'P0';
    }
  });
  assert.equal(servoCode, '_cocopi_get_servo(0).position(90)\n');
  assert.match(definitions.cocopi_power_runtime, /_cocopi_get_pca/);
  assert.match(definitions.cocopi_power_runtime, /address=address/);
  assert.match(definitions.cocopi_power_servo_runtime, /extServo/);

  for (const [port, address, motorId] of [
    ['M1', 65, 'F'],
    ['M2', 65, 'E'],
    ['M3', 64, 'C'],
    ['M4', 64, 'D'],
    ['M5', 64, 'E'],
    ['M6', 64, 'F']
  ]) {
    const code = Blockly.Python.ai_motor_run({
      getFieldValue(name) {
        return name === 'motor_type' ? port : 'pos';
      }
    });
    assert.equal(
      code,
      `_cocopi_get_motor(${address}, "${motorId}").speedControl(abs(150))\n`
    );
  }
  assert.match(definitions.cocopi_power_motor_runtime, /extDcMotor/);
  assert.match(
    definitions.cocopi_power_runtime,
    /def _cocopi_get_pca[\s\S]*from CocoPi/
  );
  assert.doesNotMatch(source, /from servo import Servo/);
  assert.doesNotMatch(source, /_cocopi_run_motor/);
});

test('legacy pinyin blocks avoid removed Blockly mutator and field APIs', () => {
  const source = fs.readFileSync(
    path.join(kitRoot, 'blocks/ai.js'),
    'utf8'
  );
  assert.doesNotMatch(source, /new Blockly\.Mutator/);
  assert.doesNotMatch(source, /\.setText\(/);
  assert.doesNotMatch(source, /\.appendInput_\(/);
});

test('Bluetooth blocks generate bleak BLE data transport helpers', () => {
  const source = fs.readFileSync(
    path.join(kitRoot, 'blocks/maixcam2_bluetooth.js'),
    'utf8'
  );
  const definitions = {};
  const Blockly = {
    Blocks: {},
    Msg: {},
    Python: {
      definitions_: definitions,
      ORDER_ATOMIC: 0,
      ORDER_NONE: 99,
      ORDER_FUNCTION_CALL: 1,
      valueToCode(block, inputName) {
        return block.values?.[inputName] || '';
      }
    }
  };
  new Function('Blockly', source)(Blockly);

  const connectCode = Blockly.Python['maixcam2_ble_connect']({
    getFieldValue(name) {
      return {
        ADDRESS_VALUE: 'AA:BB:CC:DD:EE:FF',
        SERVICE_VALUE: 'service-uuid',
        RX_VALUE: 'write-uuid',
        TX_VALUE: 'notify-uuid'
      }[name];
    }
  });
  assert.equal(
    connectCode,
    '_maixBle.connect("AA:BB:CC:DD:EE:FF", "service-uuid", "write-uuid", "notify-uuid")\n'
  );

  const helper = definitions.maixcam2_ble_helper;
  assert.match(helper, /from bleak import BleakClient/);
  assert.match(helper, /from bleak import BleakScanner/);
  assert.match(helper, /_MaixBleScanner\.discover/);
  assert.match(helper, /client\.start_notify/);
  assert.match(helper, /client\.write_gatt_char/);
  assert.match(helper, /_maixBleThreading\.Thread/);
  assert.match(helper, /message \+= "\\n"/);

  const receiveCode =
    Blockly.Python['maixcam2_ble_receive']()[0];
  assert.equal(receiveCode, '_maixBle.receive()');

  const serverStartCode = Blockly.Python['maixcam2_ble_server_start']({
    getFieldValue(name) {
      return {
        NAME_VALUE: 'cocopi2-BLE',
        SERVICE_VALUE: 'service-uuid',
        RX_VALUE: 'write-uuid',
        TX_VALUE: 'notify-uuid'
      }[name];
    }
  });
  assert.equal(
    serverStartCode,
    '_maixBleServer.start("cocopi2-BLE", "service-uuid", "write-uuid", "notify-uuid")\n'
  );
  const serverHelper = definitions.maixcam2_ble_server_helper;
  assert.match(serverHelper, /from bless import BlessServer/);
  assert.match(serverHelper, /add_new_service/);
  assert.match(serverHelper, /write_request_func/);
  assert.match(serverHelper, /server\.update_value/);
  assert.match(serverHelper, /_MaixBleProperties\.notify/);
});

test('custom detection labels split comma text and guard class ids', () => {
  const source = fs.readFileSync(
    path.join(kitRoot, 'blocks/maixcam2_nn.js'),
    'utf8'
  );
  const definitions = {};
  const Field = class {
    constructor(value) {
      this.value = value;
    }
  };
  const Blockly = {
    Blocks: {},
    Msg: new Proxy({}, { get: (_target, key) => String(key) }),
    FieldTextInput: Field,
    FieldDropdown: Field,
    FieldVariable: Field,
    FieldCheckbox: Field,
    FieldImage: Field,
    FieldAngle: Field,
    FieldColour: Field,
    FieldLabel: Field,
    Python: {
      definitions_: definitions,
      ORDER_ATOMIC: 0,
      ORDER_NONE: 99,
      ORDER_FUNCTION_CALL: 1,
      variableDB_: {
        getName(name) {
          return name;
        }
      },
      valueToCode() {
        return '["turnright,stop,turnleft,roadahead"]';
      },
      addVariable() {},
      moveVariableToEnd() {},
      addFunction() {}
    },
    Variables: { NAME_TYPE: 'VARIABLE' }
  };
  new Function('Blockly', source)(Blockly);

  Blockly.Python['ai_model_customized_init_setup']({
    getFieldValue(name) {
      return name === 'model_path'
        ? '/root/models/traffic_signs/yolo11n.mud'
        : 'YOLO11';
    }
  });
  assert.match(
    definitions.import_customized_labels,
    /split\(","\)/
  );

  const [labelCode] =
    Blockly.Python['ai_model_customized_get_result']({
      getFieldValue(name) {
        return name === 'varitem' ? 'i' : 'classid';
      }
    });
  assert.equal(
    labelCode,
    '(customLabels[i.class_id] if 0 <= i.class_id < len(customLabels) else str(i.class_id))'
  );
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
