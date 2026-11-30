const COCOPI_POWER_COLOUR = '#b45309';
const COCOPI_POWER_SERVO_ICON = '/blockly-media/power-servo.svg';
const COCOPI_POWER_MOTOR_ICON = '/blockly-media/power-motor.svg';

function cocopiPowerBaseDefinitions() {
  Blockly.Python.definitions_['cocopi_power_import_smbus2'] =
    'import smbus2';
  Blockly.Python.definitions_['cocopi_power_import_time'] = 'import time';
  Blockly.Python.definitions_['cocopi_power_import_sys'] = `import sys
sys.path.append("/root/")`;
  Blockly.Python.definitions_['cocopi_power_app_ready'] =
    'print("[APP_READY]")';
}

function cocopiPowerServoDefinitions() {
  cocopiPowerBaseDefinitions();
  Blockly.Python.definitions_['cocopi_power_import_pca'] =
    'from CocoPi import PCA9685, extServo, i2c_bus';
  Blockly.Python.definitions_['cocopi_power_servo_pca'] =
    '_ext_pca = PCA9685(i2c_bus, freq=400, min_us=460, max_us=2400, address=0x40)';
}

function cocopiPowerMotorDefinitions() {
  cocopiPowerBaseDefinitions();
  Blockly.Python.definitions_['cocopi_power_import_pca'] =
    'from CocoPi import PCA9685, extServo, i2c_bus';
  Blockly.Python.definitions_['cocopi_power_import_motor'] =
    'from CocoPi import extDcMotor';
  Blockly.Python.definitions_['cocopi_power_motor_pca'] =
    '_ext_pca_m12 = PCA9685(i2c_bus, freq=400, min_us=460, max_us=2400, address=0x41)';
}

Blockly.Blocks.extension_servo_setup_on_ai = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(COCOPI_POWER_SERVO_ICON, 45, 30, {
        alt: 'servo',
        flipRtl: 'FALSE'
      })
    );
    this.appendDummyInput().appendField(Blockly.Msg.COCOPI_POWER_SERVO_SETUP);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(COCOPI_POWER_COLOUR);
    this.setTooltip(Blockly.Msg.COCOPI_POWER_SERVO_SETUP_TOOLTIP);
  }
};

Blockly.Python.extension_servo_setup_on_ai = function () {
  cocopiPowerBaseDefinitions();
  return '';
};

Blockly.Blocks.extension_servo_write_on_ai = {
  init() {
    this.appendValueInput('degree')
      .setCheck('Number')
      .appendField(Blockly.Msg.COCOPI_POWER_SERVO_SET)
      .appendField(
        new Blockly.FieldDropdown([
          ['P0', 'P0'],
          ['P1', 'P1'],
          ['P2', 'P2'],
          ['P3', 'P3']
        ]),
        'gpio'
      )
      .appendField(Blockly.Msg.COCOPI_POWER_SERVO_ROTATE_TO);
    this.appendDummyInput().appendField(Blockly.Msg.COCOPI_POWER_DEGREE);
    this.setInputsInline(true);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(COCOPI_POWER_COLOUR);
    this.setTooltip(Blockly.Msg.COCOPI_POWER_SERVO_WRITE_TOOLTIP);
  }
};

Blockly.Python.extension_servo_write_on_ai = function (block) {
  cocopiPowerServoDefinitions();
  var pin = block.getFieldValue('gpio');
  var channel = Number(String(pin).replace(/^P/, '')) || 0;
  var degree =
    Blockly.Python.valueToCode(block, 'degree', Blockly.Python.ORDER_ATOMIC) ||
    '90';
  return `${pin} = extServo(_ext_pca, ${channel})
${pin}.position(${degree})
`;
};

Blockly.Blocks.ai_motor_setup = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(COCOPI_POWER_MOTOR_ICON, 45, 30, {
        alt: 'motor',
        flipRtl: 'FALSE'
      })
    );
    this.appendDummyInput().appendField(
      Blockly.Msg.COCOPI_POWER_MOTOR_SETUP
    );
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(COCOPI_POWER_COLOUR);
    this.setTooltip(Blockly.Msg.COCOPI_POWER_MOTOR_SETUP_TOOLTIP);
  }
};

Blockly.Python.ai_motor_setup = function () {
  cocopiPowerBaseDefinitions();
  return '';
};

Blockly.Blocks.ai_motor_run = {
  init() {
    this.appendValueInput('speed')
      .setCheck('Number')
      .appendField(Blockly.Msg.COCOPI_POWER_MOTOR_SET)
      .appendField(
        new Blockly.FieldDropdown([
          ['M1', 'M1'],
          ['M2', 'M2'],
          ['M3', 'M3'],
          ['M4', 'M4'],
          ['M5', 'M5'],
          ['M6', 'M6']
        ]),
        'motor_type'
      )
      .appendField(Blockly.Msg.COCOPI_POWER_MOTOR_SPEED);
    this.appendDummyInput()
      .appendField(Blockly.Msg.COCOPI_POWER_MOTOR_RANGE)
      .appendField(
        new Blockly.FieldDropdown([
          [Blockly.Msg.COCOPI_POWER_MOTOR_CW, 'pos'],
          [Blockly.Msg.COCOPI_POWER_MOTOR_CCW, 'neg']
        ]),
        'direction'
      )
      .appendField(Blockly.Msg.COCOPI_POWER_MOTOR_ROTATE);
    this.setInputsInline(true);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(COCOPI_POWER_COLOUR);
    this.setTooltip(Blockly.Msg.COCOPI_POWER_MOTOR_RUN_TOOLTIP);
  }
};

Blockly.Python.ai_motor_run = function (block) {
  cocopiPowerMotorDefinitions();
  var port = block.getFieldValue('motor_type');
  var direction = block.getFieldValue('direction');
  var motorDirection = direction === 'neg' ? 'B' : 'F';
  var speed =
    Blockly.Python.valueToCode(block, 'speed', Blockly.Python.ORDER_ATOMIC) ||
    '150';
  return `${port} = extDcMotor(_ext_pca_m12, ${JSON.stringify(motorDirection)})
${port}.speedControl(${speed})
`;
};
