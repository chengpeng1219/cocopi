const COCOPI_POWER_COLOUR = '#b45309';
const COCOPI_POWER_SERVO_ICON = '/blockly-media/power-servo.svg';
const COCOPI_POWER_MOTOR_ICON = '/blockly-media/power-motor.svg';
const COCOPI_MOTOR_PCA = {
  M1: { address: 0x41, motorId: 'F' },
  M2: { address: 0x41, motorId: 'E' },
  M3: { address: 0x40, motorId: 'C' },
  M4: { address: 0x40, motorId: 'D' },
  M5: { address: 0x40, motorId: 'E' },
  M6: { address: 0x40, motorId: 'F' }
};

function cocopiPowerBaseDefinitions() {
  Blockly.Python.definitions_['cocopi_power_runtime'] = `import time
_COCOPI_POWER_PCAS = {}

def _cocopi_get_pca(address=0x40):
    from CocoPi import PCA9685, i2c_bus
    pca = _COCOPI_POWER_PCAS.get(address)
    if pca is None:
        pca = PCA9685(
            i2c_bus,
            freq=400,
            min_us=460,
            max_us=2400,
            address=address,
        )
        _COCOPI_POWER_PCAS[address] = pca
    return pca
`;
}

function cocopiPowerServoDefinitions() {
  cocopiPowerBaseDefinitions();
  Blockly.Python.definitions_['cocopi_power_servo_runtime'] = `_COCOPI_POWER_SERVOS = {}

def _cocopi_get_servo(channel):
    from CocoPi import extServo
    servo = _COCOPI_POWER_SERVOS.get(channel)
    if servo is None:
        servo = extServo(_cocopi_get_pca(0x40), channel)
        _COCOPI_POWER_SERVOS[channel] = servo
    return servo
`;
}

function cocopiPowerMotorDefinitions() {
  cocopiPowerBaseDefinitions();
  Blockly.Python.definitions_['cocopi_power_motor_runtime'] = `_COCOPI_POWER_MOTORS = {}

def _cocopi_get_motor(address, motor_id):
    from CocoPi import extDcMotor
    key = (address, motor_id)
    motor = _COCOPI_POWER_MOTORS.get(key)
    if motor is None:
        motor = extDcMotor(_cocopi_get_pca(address), motor_id)
        _COCOPI_POWER_MOTORS[key] = motor
    return motor
`;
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
  return `_cocopi_get_servo(${channel}).position(${degree})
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
  var motor = COCOPI_MOTOR_PCA[port] || COCOPI_MOTOR_PCA.M6;
  var speed =
    Blockly.Python.valueToCode(block, 'speed', Blockly.Python.ORDER_ATOMIC) ||
    '150';
  var signedSpeed = direction === 'neg' ? `-abs(${speed})` : `abs(${speed})`;
  return `_cocopi_get_motor(${motor.address}, ${JSON.stringify(motor.motorId)}).speedControl(${signedSpeed})
`;
};
