/*
 * Serial, LED strip and extension-module blocks ported from the reference
 * CocoBlockly toolbox. The serial defaults target the cocopi2 UART exposed on
 * /dev/ttyS4; the USB-serial blocks keep the reference behavior.
 */

const COCOPI_SERIAL_COLOUR = '#22b845';
const COCOPI_LED_COLOUR = '#e8795b';

function extensionMessage(key, fallback) {
  return Blockly.Msg[key] || fallback;
}

Blockly.Blocks.serial_write_data = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(
        'blockly/media/uart_serial_send_header.png',
        110,
        35,
        { alt: 'UART', flipRtl: 'FALSE' }
      )
    );
    this.appendDummyInput().appendField(
      extensionMessage('serialcomm_write_title_text', 'Serial send')
    );
    this.appendDummyInput()
      .appendField(
        extensionMessage('serialcomm_write_data_bps_title', 'Baud rate')
      )
      .appendField(new Blockly.FieldNumber(115200, 0, 500000, 1), 'uart_bps')
      .appendField(
        extensionMessage('serialcomm_write_data_bps_attrib', 'bit/s')
      );
    this.appendValueInput('ADD1');
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage(
        'Serial_Write_Data_TOOLTIP',
        'Send a text value through the cocopi2 UART.'
      ).replace('%1', 'cocopi2')
    );
  }
};

Blockly.Python.serial_write_data = function (block) {
  const baud = block.getFieldValue('uart_bps') || 115200;
  const value =
    Blockly.Python.valueToCode(
      block,
      'ADD1',
      Blockly.Python.ORDER_NONE
    ) || "''";
  Blockly.Python.definitions_.maixcam2_uart_tx = `from maix import uart
SERIAL_TX = uart.UART("/dev/ttyS4", ${baud})
`;
  return `SERIAL_TX.write_str(str(${value}) + "\\n")
`;
};

Blockly.Blocks.serial_write_data_create_with_container = {
  init() {
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.appendDummyInput().appendField(
      extensionMessage('serialcomm_write_item', 'Items')
    );
    this.appendStatementInput('STACK');
    this.contextMenu = false;
  }
};

Blockly.Blocks.serial_write_data_create_with_item = {
  init() {
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.appendDummyInput().appendField(
      extensionMessage('serialcomm_write_data', 'Item')
    );
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.contextMenu = false;
  }
};

Blockly.Blocks.serial_write_data_coco = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(
        'blockly/media/cocorobo.png',
        65,
        65,
        { alt: 'CocoRobo', flipRtl: 'FALSE' }
      )
    );
    this.appendDummyInput()
      .appendField(
        extensionMessage('serialcomm_write_data_bps_title', 'Baud rate')
      )
      .appendField(new Blockly.FieldNumber(115200, 0, 500000, 1), 'uart_bps');
    this.itemCount_ = 1;
    this.updateShape_();
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage(
        'Serial_Write_Data_TOOLTIP',
        'Send framed values through the cocopi2 UART.'
      ).replace('%1', 'CocoRobo')
    );
  },
  mutationToDom() {
    const container = document.createElement('mutation');
    container.setAttribute('items', this.itemCount_);
    return container;
  },
  domToMutation(xmlElement) {
    this.itemCount_ = Math.max(
      1,
      Number(xmlElement.getAttribute('items')) || 1
    );
    this.updateShape_();
  },
  decompose(workspace) {
    const containerBlock = workspace.newBlock(
      'serial_write_data_create_with_container'
    );
    containerBlock.initSvg();
    let connection = containerBlock.getInput('STACK').connection;
    for (let index = 0; index < this.itemCount_; index += 1) {
      const itemBlock = workspace.newBlock(
        'serial_write_data_create_with_item'
      );
      itemBlock.initSvg();
      connection.connect(itemBlock.previousConnection);
      connection = itemBlock.nextConnection;
    }
    return containerBlock;
  },
  compose(containerBlock) {
    let itemBlock = containerBlock.getInputTargetBlock('STACK');
    const connections = [];
    while (itemBlock) {
      connections.push(itemBlock.valueConnection_);
      itemBlock =
        itemBlock.nextConnection?.targetBlock() || null;
    }
    for (let index = 0; index < this.itemCount_; index += 1) {
      const target = this.getInput(`ADD${index}`)?.connection?.targetConnection;
      if (target && !connections.includes(target)) target.disconnect();
    }
    this.itemCount_ = Math.max(1, connections.length);
    this.updateShape_();
    for (let index = 0; index < this.itemCount_; index += 1) {
      if (connections[index]) {
        Blockly.Mutator.reconnect(
          connections[index],
          this,
          `ADD${index}`
        );
      }
    }
  },
  saveConnections(containerBlock) {
    let itemBlock = containerBlock.getInputTargetBlock('STACK');
    let index = 0;
    while (itemBlock) {
      itemBlock.valueConnection_ =
        this.getInput(`ADD${index}`)?.connection?.targetConnection;
      index += 1;
      itemBlock =
        itemBlock.nextConnection?.targetBlock() || null;
    }
  },
  updateShape_() {
    for (let index = 0; index < this.itemCount_; index += 1) {
      if (!this.getInput(`ADD${index}`)) {
        this.appendValueInput(`ADD${index}`).appendField(
          `${extensionMessage('serialcomm_write_item_first', 'Item ')}${index}${extensionMessage('serialcomm_write_item_last', ':')}`
        );
      }
    }
    let index = this.itemCount_;
    while (this.getInput(`ADD${index}`)) {
      this.removeInput(`ADD${index}`);
      index += 1;
    }
  }
};

Blockly.Python.serial_write_data_coco = function (block) {
  const baud = block.getFieldValue('uart_bps') || 115200;
  const values = [];
  for (let index = 0; index < block.itemCount_; index += 1) {
    values.push(
      Blockly.Python.valueToCode(
        block,
        `ADD${index}`,
        Blockly.Python.ORDER_NONE
      ) || "''"
    );
  }
  Blockly.Python.definitions_.maixcam2_uart_tx = `from maix import uart
SERIAL_TX = uart.UART("/dev/ttyS4", ${baud})
`;
  const payload = values.map((value) => `str(${value})`).join(' + "|" + ');
  return `SERIAL_TX.write_str("SOF|" + ${payload} + "|\\r\\n")
`;
};

Blockly.Blocks.serial_read_data_setup = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(
        'blockly/media/uart_serial_read_header.png',
        110,
        35,
        { alt: 'UART', flipRtl: 'FALSE' }
      )
    );
    this.appendDummyInput().appendField(
      extensionMessage(
        'serialcomm_read_setup_title_text',
        'Serial receive'
      )
    );
    this.appendDummyInput()
      .appendField(
        extensionMessage('serialcomm_write_data_bps_title', 'Baud rate')
      )
      .appendField(new Blockly.FieldNumber(115200, 0, 500000, 1), 'uart_bps')
      .appendField(
        extensionMessage('serialcomm_write_data_bps_attrib', 'bit/s')
      );
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage(
        'Serial_Read_Data_Setup_TOOLTIP',
        'Initialize cocopi2 UART receive.'
      ).replace('%1', 'cocopi2')
    );
  }
};

Blockly.Python.serial_read_data_setup = function (block) {
  const baud = block.getFieldValue('uart_bps') || 115200;
  Blockly.Python.definitions_.v831_import_serial = `from maix import uart
SERIAL = uart.UART("/dev/ttyS4", ${baud})
`;
  Blockly.Python.definitions_._read_serial_data = `def _read_serial_data(read_data, split, index):
    if read_data is not None:
        try:
            text = read_data.decode("utf-8")
        except AttributeError:
            text = str(read_data)
        try:
            return text.split(split)[index]
        except IndexError:
            return ""
    return ""
`;
  return '';
};

Blockly.Blocks.serial_read_data_setup_arduino = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(
        'blockly/media/uart_serial_read_header.png',
        110,
        35,
        { alt: 'USB serial', flipRtl: 'FALSE' }
      )
    );
    this.appendDummyInput().appendField(
      extensionMessage(
        'serialcomm_read_setup_title_text_arduino',
        'USB serial receive'
      )
    );
    this.appendDummyInput()
      .appendField(
        extensionMessage('serialcomm_write_data_bps_title', 'Baud rate')
      )
      .appendField(new Blockly.FieldNumber(9600, 0, 500000, 1), 'uart_bps')
      .appendField(
        extensionMessage('serialcomm_write_data_bps_attrib', 'bit/s')
      );
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage(
        'Serial_Read_Data_Setup_TOOLTIP',
        'Initialize USB serial receive.'
      ).replace('%1', 'USB')
    );
  }
};

Blockly.Python.serial_read_data_setup_arduino = function (block) {
  const baud = block.getFieldValue('uart_bps') || 9600;
  Blockly.Python.definitions_.v831_import_serial_arduino_read = `import os
try:
    import serial
except ImportError as exc:
    raise RuntimeError("USB serial blocks require pyserial: pip install pyserial") from exc
SERIALPATH = "/dev/ttyUSB0" if os.path.exists("/dev/ttyUSB0") else "/dev/ttyACM0"
SERIAL = serial.Serial(SERIALPATH, ${baud})
`;
  return '';
};

Blockly.Blocks.serial_read_data_all = {
  init() {
    this.appendDummyInput().appendField(
      extensionMessage('Serial_Read_Data_all', 'Read one serial line')
    );
    this.setOutput(true, null);
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setTooltip(
      extensionMessage('Serial_Read_Data_all', 'Read one serial line')
    );
  }
};

Blockly.Python.serial_read_data_all = function () {
  return [
    'SERIAL.readline().decode("UTF-8", "ignore").strip()',
    Blockly.Python.ORDER_NONE
  ];
};

Blockly.Blocks.serial_read_data_clear = {
  init() {
    this.appendDummyInput().appendField(
      extensionMessage(
        'serial_read_data_clear',
        'Clear serial receive buffer'
      )
    );
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage(
        'serial_read_data_clear',
        'Clear serial receive buffer'
      )
    );
  }
};

Blockly.Python.serial_read_data_clear = function () {
  return 'SERIAL.read()\n';
};

Blockly.Blocks.serial_read_data = {
  init() {
    this.appendDummyInput()
      .appendField(
        extensionMessage(
          'ARD_SERIAL_RECEIVE_DATASET_GET_TEXT',
          'Serial field'
        )
      )
      .appendField(
        new Blockly.FieldDropdown(
          Array.from({ length: 12 }, (_, index) => [
            String(index),
            String(index)
          ])
        ),
        'INDEX'
      )
      .appendField(
        extensionMessage(
          'ARD_SERIAL_RECEIVE_DATASET_TYPE_TEXT',
          'from the current line'
        )
      );
    this.setOutput(true, null);
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setTooltip(
      extensionMessage('Serial_Read_Data_TOOLTIP', 'Read a serial field.')
    );
  }
};

Blockly.Python.serial_read_data = function (block) {
  const index = Number(block.getFieldValue('INDEX') || 0) + 1;
  Blockly.Python.definitions_._read_serial_data = `def _read_serial_data(read_data, split, index):
    if read_data is not None:
        try:
            text = read_data.decode("utf-8")
        except AttributeError:
            text = str(read_data)
        try:
            return text.split(split)[index]
        except IndexError:
            return ""
    return ""
`;
  return [
    `_read_serial_data(SERIAL.readline().decode("UTF-8", "ignore").strip(), "|", ${index})`,
    Blockly.Python.ORDER_NONE
  ];
};

Blockly.Blocks.serial_send_data_to_microbit = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(
        'blockly/media/microbit_data_send_header.png',
        90,
        70,
        { alt: 'micro:bit', flipRtl: 'FALSE' }
      )
    );
    this.appendDummyInput()
      .appendField(
        extensionMessage('serialcomm_write_data_bps_title', 'Baud rate')
      )
      .appendField('115200')
      .appendField(
        extensionMessage('serialcomm_write_data_bps_attrib', 'bit/s')
      );
    this.appendValueInput('NAME').appendField(
      extensionMessage('serial_send_data_on_send_data', 'Send')
    );
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage('serial_send_data_on_send_data', 'Send')
    );
  }
};

Blockly.Python.serial_send_data_to_microbit = function (block) {
  const value =
    Blockly.Python.valueToCode(
      block,
      'NAME',
      Blockly.Python.ORDER_ATOMIC
    ) || "''";
  Blockly.Python.definitions_.maixcam2_uart_tx = `from maix import uart
SERIAL_TX = uart.UART("/dev/ttyS4", 115200)
`;
  return `SERIAL_TX.write_str(str(${value}) + "\\n")
`;
};

Blockly.Blocks.serial_send_data_to_arduino = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(
        'blockly/media/arduino.png',
        90,
        70,
        { alt: 'Arduino', flipRtl: 'FALSE' }
      )
    );
    this.appendDummyInput().appendField(
      extensionMessage('serialcomm_write_title_text_arduino', 'Arduino serial')
    );
    this.appendDummyInput()
      .appendField(
        extensionMessage('serialcomm_write_data_bps_title', 'Baud rate')
      )
      .appendField(new Blockly.FieldNumber(9600, 0, 500000, 1), 'uart_bps')
      .appendField(
        extensionMessage('serialcomm_write_data_bps_attrib', 'bit/s')
      );
    this.appendValueInput('NAME').appendField(
      extensionMessage(
        'serial_send_data_on_send_data_control_panel_arduino',
        'Send'
      )
    );
    this.setColour(COCOPI_SERIAL_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage('serial_send_data_on_send_data', 'Send')
    );
  }
};

Blockly.Python.serial_send_data_to_arduino = function (block) {
  const baud = block.getFieldValue('uart_bps') || 9600;
  const value =
    Blockly.Python.valueToCode(
      block,
      'NAME',
      Blockly.Python.ORDER_ATOMIC
    ) || "''";
  Blockly.Python.definitions_.v831_import_serial_arduino_read = `import os
try:
    import serial
except ImportError as exc:
    raise RuntimeError("USB serial blocks require pyserial: pip install pyserial") from exc
SERIALPATH = "/dev/ttyUSB0" if os.path.exists("/dev/ttyUSB0") else "/dev/ttyACM0"
SERIAL = serial.Serial(SERIALPATH, ${baud})
`;
  return `SERIAL.write((str(${value}) + "\\n").encode("utf-8"))
`;
};

Blockly.Blocks.iot_led_matrix_color_picker = {
  init() {
    this.appendDummyInput()
      .appendField(
        extensionMessage('x_led_matrix_color_iot', 'LED color')
      )
      .appendField(new Blockly.FieldColour('#ff0000'), 'color');
    this.setOutput(true, null);
    this.setColour(COCOPI_LED_COLOUR);
    this.setTooltip(
      extensionMessage(
        'Iot_Led_Matrix_Color_Picker_TOOLTIP',
        'Choose an RGB color.'
      )
    );
  }
};

Blockly.Python.iot_led_matrix_color_picker = function (block) {
  const color = block.getFieldValue('color') || '#ff0000';
  const red = parseInt(color.slice(1, 3), 16) || 0;
  const green = parseInt(color.slice(3, 5), 16) || 0;
  const blue = parseInt(color.slice(5, 7), 16) || 0;
  return [
    `${red},${green},${blue}`,
    Blockly.Python.ORDER_MEMBER
  ];
};

Blockly.Blocks.esp32_main_controller_led_strip_setup = {
  init() {
    this.appendDummyInput().appendField(
      new Blockly.FieldImage(
        'blockly/media/led_strip_setup.png',
        45,
        45,
        { alt: 'LED strip', flipRtl: 'FALSE' }
      )
    );
    this.appendDummyInput()
      .appendField(
        extensionMessage('ledstrip_setup_text', 'Create LED strip')
      )
      .appendField(new Blockly.FieldVariable('STRIP'), 'varitem')
      .appendField(extensionMessage('ledstrip_setup', ''));
    this.appendDummyInput()
      .appendField(
        extensionMessage('ledstrip_set_gpio', 'Pin')
      )
      .appendField(
        new Blockly.FieldDropdown([
          ['S1', '1'],
          ['S2', '2']
        ]),
        'value_io'
      );
    this.appendValueInput('count').appendField(
      extensionMessage('ledstrip_set_brightness_setup', 'Brightness')
    );
    this.setColour(COCOPI_LED_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
  }
};

Blockly.Python.esp32_main_controller_led_strip_setup = function (block) {
  const variable = Blockly.Python.variableDB_.getName(
    block.getFieldValue('varitem'),
    Blockly.Variables.NAME_TYPE
  );
  const pin = Number(block.getFieldValue('value_io') || 1);
  const brightness =
    Blockly.Python.valueToCode(
      block,
      'count',
      Blockly.Python.ORDER_ATOMIC
    ) || '50';
  Blockly.Python.definitions_.v831_import_time = 'import time';
  Blockly.Python.definitions_.v831_import_sys = `import sys
sys.path.append("/root/")`;
  Blockly.Python.definitions_.v831_import_CocoPi_multiFuncGpio =
    'from CocoPi import multiFuncGpio';
  Blockly.Python.definitions_[`setLed${variable}`] =
    `${variable} = multiFuncGpio(${pin - 1},7)`;
  Blockly.Python.definitions_[`${variable}setBrightness`] =
    `${variable}.setBrightness(${brightness})`;
  Blockly.Python.addVariable('version', 'version = LedNew()', true);
  Blockly.Python.addFunction(
    'isLedNewOrOld',
    `def LedNew():
    try:
        with open("/root/preset/config/version.cfg", "r") as file:
            return file.read()
    except Exception:
        return ""
`
  );
  return '';
};

Blockly.Blocks.esp32_main_controller_led_strip_set = {
  init() {
    this.appendDummyInput()
      .appendField(
        extensionMessage('ledstrip_set_light_up', 'Light LED strip')
      )
      .appendField(new Blockly.FieldVariable('STRIP'), 'varitem');
    this.appendValueInput('location').appendField(
      extensionMessage('ledstrip_set_no', 'LED')
    );
    this.appendValueInput('color').appendField(
      extensionMessage('ledstrip_set_color', 'Color')
    );
    this.setColour(COCOPI_LED_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage(
        'Esp32_Main_Controller_Led_Strip_Set_TOOLTIP',
        'Set one LED to an RGB color.'
      ).replace('%1', 'cocopi2')
    );
  }
};

Blockly.Python.esp32_main_controller_led_strip_set = function (block) {
  const variable = Blockly.Python.variableDB_.getName(
    block.getFieldValue('varitem'),
    Blockly.Variables.NAME_TYPE
  );
  const location =
    Blockly.Python.valueToCode(
      block,
      'location',
      Blockly.Python.ORDER_ATOMIC
    ) || '1';
  const color =
    Blockly.Python.valueToCode(
      block,
      'color',
      Blockly.Python.ORDER_ATOMIC
    ) || '(0,0,0)';
  Blockly.Python.addVariable(
    'setLedColor',
    'setLedColor = ""',
    true
  );
  Blockly.Python.addFunction(
    'newLedInit',
    `def newLedInit(strip, number, color):
    global version
    r, g, b = color
    if version:
        strip.setRgbSerialColor(number - 1, r, g, b)
    else:
        strip.setBrightness(20)
        strip.setPixelColor(number - 1, r, g, b)
`
  );
  return `newLedInit(${variable}, ${location}, ${color})
`;
};

Blockly.Blocks.led_strip_show_above = {
  init() {
    this.appendDummyInput()
      .appendField(
        extensionMessage(
          'ledstrip_setup_text_show_above_set',
          'Show'
        )
      )
      .appendField(new Blockly.FieldVariable('STRIP'), 'varitem')
      .appendField(
        extensionMessage(
          'ledstrip_setup_text_show_above',
          'LED strip'
        )
      );
    this.setColour(COCOPI_LED_COLOUR);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setTooltip(
      extensionMessage(
        'Led_Strip_Show_Above_TOOLTIP',
        'Refresh the LED strip.'
      ).replace('%1', 'cocopi2')
    );
  }
};

Blockly.Python.led_strip_show_above = function (block) {
  const variable = Blockly.Python.variableDB_.getName(
    block.getFieldValue('varitem'),
    Blockly.Variables.NAME_TYPE
  );
  Blockly.Python.definitions_.v831_import_time = 'import time';
  Blockly.Python.addFunction(
    'LedVersionShow',
    `def LedVersionShow(strip):
    global version
    if version:
        strip.rgbSerialShow()
    else:
        strip.pixelShow()
`
  );
  return `LedVersionShow(${variable})
time.sleep(0.01)
`;
};

Blockly.Blocks.led_strip_color_rgb = {
  init() {
    this.appendValueInput('rgb_value_r')
      .setCheck('Number')
      .appendField('R');
    this.appendValueInput('rgb_value_g')
      .setCheck('Number')
      .appendField('G');
    this.appendValueInput('rgb_value_b')
      .setCheck('Number')
      .appendField('B');
    this.setInputsInline(true);
    this.setOutput(true, null);
    this.setColour(COCOPI_LED_COLOUR);
    this.setTooltip(
      extensionMessage(
        'Led_Strip_Color_Rgb_TOOLTIP',
        'Build an RGB color.'
      )
    );
  }
};

Blockly.Python.led_strip_color_rgb = function (block) {
  const red =
    Blockly.Python.valueToCode(
      block,
      'rgb_value_r',
      Blockly.Python.ORDER_ATOMIC
    ) || '0';
  const green =
    Blockly.Python.valueToCode(
      block,
      'rgb_value_g',
      Blockly.Python.ORDER_ATOMIC
    ) || '0';
  const blue =
    Blockly.Python.valueToCode(
      block,
      'rgb_value_b',
      Blockly.Python.ORDER_ATOMIC
    ) || '0';
  return [
    `(${red}, ${green}, ${blue})`,
    Blockly.Python.ORDER_ATOMIC
  ];
};
