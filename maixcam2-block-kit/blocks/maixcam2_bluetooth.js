/*
 * cocopi2 BLE data transport blocks.
 *
 * MaixPy v4.12.4+ exposes Bluetooth through the Linux BlueZ stack. Bleak runs
 * on an asyncio loop in a background thread so the generated Python program can
 * keep its normal synchronous block loop. Defaults follow the common Nordic
 * UART service, while every UUID remains configurable on the connect block.
 */

function maixBleStr(value, fallback) {
    return JSON.stringify(String(value || fallback || ''));
}

function maixBleSetup() {
    var dependencyError = maixBleStr(
        Blockly.Msg.maixcam2_ble_error_dependency,
        'Bluetooth blocks require bleak. Run: pip install bleak'
    );
    var notConnectedError = maixBleStr(
        Blockly.Msg.maixcam2_ble_error_not_connected,
        'Bluetooth device is not connected'
    );
    var connectedMessage = maixBleStr(
        Blockly.Msg.maixcam2_ble_msg_connected,
        '[BLE] connected: '
    );
    var disconnectedMessage = maixBleStr(
        Blockly.Msg.maixcam2_ble_msg_disconnected,
        '[BLE] disconnected'
    );

    Blockly.Python.definitions_['maixcam2_ble_helper'] = `import asyncio as _maixBleAsyncio
import concurrent.futures as _maixBleFutures
import subprocess as _maixBleSubprocess
import threading as _maixBleThreading

try:
    from bleak import BleakClient as _MaixBleClient
    from bleak import BleakScanner as _MaixBleScanner
except ImportError as _maixBleImportError:
    raise RuntimeError(${dependencyError}) from _maixBleImportError


class _MaixBleBridge:
    def __init__(self):
        self._loop = _maixBleAsyncio.new_event_loop()
        self._ready = _maixBleThreading.Event()
        self._lock = _maixBleThreading.Lock()
        self._thread = _maixBleThreading.Thread(
            target=self._thread_main,
            daemon=True,
            name="cocopi2-ble",
        )
        self._client = None
        self._devices = []
        self._rx_text = ""
        self._rx_uuid = ""
        self._tx_uuid = ""
        self._connected = False
        self._thread.start()
        self._ready.wait(2.0)
        if not self._ready.is_set():
            raise RuntimeError("Bluetooth event loop did not start")

    def _thread_main(self):
        _maixBleAsyncio.set_event_loop(self._loop)
        self._ready.set()
        self._loop.run_forever()

    def _run(self, coroutine, timeout=15.0):
        future = _maixBleAsyncio.run_coroutine_threadsafe(
            coroutine,
            self._loop,
        )
        try:
            return future.result(timeout)
        except _maixBleFutures.TimeoutError as exc:
            future.cancel()
            raise RuntimeError("Bluetooth operation timed out") from exc

    async def _power_on_async(self):
        try:
            result = await _maixBleAsyncio.to_thread(
                _maixBleSubprocess.run,
                ["bluetoothctl", "power", "on"],
                capture_output=True,
                text=True,
                timeout=8,
                check=False,
            )
        except FileNotFoundError as exc:
            raise RuntimeError("bluetoothctl was not found") from exc
        output = ((result.stdout or "") + (result.stderr or "")).strip()
        print("[BLE] " + (output or "power on"))
        if result.returncode != 0:
            raise RuntimeError("Could not enable Bluetooth: " + output)

    async def _scan_async(self, seconds):
        timeout = max(0.5, min(float(seconds), 60.0))
        print("[BLE] scanning for %.1f s..." % timeout)
        devices = await _MaixBleScanner.discover(timeout=timeout)
        rows = []
        for device in devices:
            address = str(getattr(device, "address", "") or "")
            name = (
                str(getattr(device, "name", "") or "")
                or str(getattr(device, "local_name", "") or "")
                or "(unknown)"
            )
            rows.append({"address": address, "name": name})
            print("[BLE] %s  %s" % (address, name))
        with self._lock:
            self._devices = rows
        print("[BLE] found %d device(s)" % len(rows))
        return len(rows)

    def _on_disconnected(self, _client):
        with self._lock:
            self._connected = False
        print(${disconnectedMessage})

    def _on_notify(self, _characteristic, data):
        text = bytes(data).decode("utf-8", errors="replace")
        with self._lock:
            self._rx_text = text
        print("[BLE] rx: " + text)

    async def _connect_async(self, address, service_uuid, rx_uuid, tx_uuid):
        address = str(address or "").strip()
        service_uuid = str(service_uuid or "").strip()
        rx_uuid = str(rx_uuid or "").strip()
        tx_uuid = str(tx_uuid or "").strip()
        if not address:
            raise RuntimeError("Bluetooth address is empty")
        if not rx_uuid or not tx_uuid:
            raise RuntimeError("Bluetooth RX/TX UUID is empty")

        await self._disconnect_async()
        client = _MaixBleClient(
            address,
            timeout=15.0,
            disconnected_callback=self._on_disconnected,
        )
        try:
            await client.connect()
            if service_uuid and client.services.get_service(service_uuid) is None:
                raise RuntimeError(
                    "Bluetooth service UUID not found: " + service_uuid
                )
            if client.services.get_characteristic(rx_uuid) is None:
                raise RuntimeError(
                    "Bluetooth write characteristic not found: " + rx_uuid
                )
            if client.services.get_characteristic(tx_uuid) is None:
                raise RuntimeError(
                    "Bluetooth notify characteristic not found: " + tx_uuid
                )
            await client.start_notify(tx_uuid, self._on_notify)
        except Exception:
            if client.is_connected:
                await client.disconnect()
            raise

        with self._lock:
            self._client = client
            self._rx_uuid = rx_uuid
            self._tx_uuid = tx_uuid
            self._connected = True
            self._rx_text = ""
        print(${connectedMessage} + address)

    async def _disconnect_async(self):
        with self._lock:
            client = self._client
            tx_uuid = self._tx_uuid
            self._client = None
            self._connected = False
        if client is not None and client.is_connected:
            if tx_uuid:
                try:
                    await client.stop_notify(tx_uuid)
                except Exception:
                    pass
            await client.disconnect()

    async def _send_async(self, text, newline):
        with self._lock:
            client = self._client
            rx_uuid = self._rx_uuid
            connected = self._connected
        if client is None or not connected or not client.is_connected:
            raise RuntimeError(${notConnectedError})
        message = str(text)
        if newline:
            message += "\\n"
        payload = message.encode("utf-8")
        try:
            await client.write_gatt_char(rx_uuid, payload, response=True)
        except Exception:
            if not client.is_connected:
                raise
            await client.write_gatt_char(rx_uuid, payload, response=False)

    def power_on(self):
        return self._run(self._power_on_async(), timeout=12.0)

    def scan(self, seconds):
        return self._run(self._scan_async(seconds), timeout=65.0)

    def connect(self, address, service_uuid, rx_uuid, tx_uuid):
        return self._run(
            self._connect_async(address, service_uuid, rx_uuid, tx_uuid),
            timeout=25.0,
        )

    def disconnect(self):
        return self._run(self._disconnect_async(), timeout=10.0)

    def send(self, text, newline=False):
        return self._run(self._send_async(text, newline), timeout=15.0)

    def device_count(self):
        with self._lock:
            return len(self._devices)

    def device_address(self, index):
        with self._lock:
            try:
                return self._devices[int(index)]["address"]
            except (IndexError, TypeError, ValueError):
                return ""

    def receive(self):
        with self._lock:
            return self._rx_text

    def has_data(self):
        with self._lock:
            return bool(self._rx_text)

    def clear_received(self):
        with self._lock:
            self._rx_text = ""

    def is_connected(self):
        with self._lock:
            return self._connected


_maixBle = _MaixBleBridge()
`;
}

function maixBleServerSetup() {
    var dependencyError = maixBleStr(
        Blockly.Msg.maixcam2_ble_error_server_dependency,
        'Bluetooth server blocks require bless. Run: pip install bless'
    );
    var notAdvertisingError = maixBleStr(
        Blockly.Msg.maixcam2_ble_error_server_not_started,
        'Bluetooth server is not advertising'
    );
    var notConnectedError = maixBleStr(
        Blockly.Msg.maixcam2_ble_error_not_connected,
        'Bluetooth client is not connected'
    );

    Blockly.Python.definitions_['maixcam2_ble_server_helper'] = `import asyncio as _maixBleServerAsyncio
import concurrent.futures as _maixBleServerFutures
import threading as _maixBleServerThreading
from uuid import UUID as _MaixBleServerUUID

try:
    from bless import BlessServer as _MaixBlessServer
    from bless import GATTAttributePermissions as _MaixBlePermissions
    from bless import GATTCharacteristicProperties as _MaixBleProperties
except ImportError as _maixBleServerImportError:
    raise RuntimeError(${dependencyError}) from _maixBleServerImportError


class _MaixBleServerBridge:
    def __init__(self):
        self._loop = _maixBleServerAsyncio.new_event_loop()
        self._ready = _maixBleServerThreading.Event()
        self._lock = _maixBleServerThreading.Lock()
        self._thread = _maixBleServerThreading.Thread(
            target=self._thread_main,
            daemon=True,
            name="cocopi2-ble-server",
        )
        self._server = None
        self._service_uuid = ""
        self._rx_uuid = ""
        self._tx_uuid = ""
        self._rx_text = ""
        self._tx_bytes = bytearray(b"")
        self._thread.start()
        self._ready.wait(2.0)
        if not self._ready.is_set():
            raise RuntimeError("Bluetooth server event loop did not start")

    def _thread_main(self):
        _maixBleServerAsyncio.set_event_loop(self._loop)
        self._ready.set()
        self._loop.run_forever()

    def _run(self, coroutine, timeout=20.0):
        future = _maixBleServerAsyncio.run_coroutine_threadsafe(
            coroutine,
            self._loop,
        )
        try:
            return future.result(timeout)
        except _maixBleServerFutures.TimeoutError as exc:
            future.cancel()
            raise RuntimeError("Bluetooth server operation timed out") from exc

    def _characteristic_uuid(self, characteristic):
        return str(
            getattr(
                characteristic,
                "uuid",
                getattr(characteristic, "UUID", ""),
            )
        ).lower()

    def _read_request(self, characteristic, **_kwargs):
        with self._lock:
            return bytearray(self._tx_bytes)

    def _write_request(self, characteristic, value, **_kwargs):
        if self._characteristic_uuid(characteristic) != self._rx_uuid:
            return
        text = bytes(value).decode("utf-8", errors="replace")
        with self._lock:
            self._rx_text = text
        print("[BLE server] rx: " + text)

    async def _start_async(self, name, service_uuid, rx_uuid, tx_uuid):
        await self._stop_async()
        name = str(name or "cocopi2-BLE").strip()
        service_uuid = str(_MaixBleServerUUID(str(service_uuid).strip()))
        rx_uuid = str(_MaixBleServerUUID(str(rx_uuid).strip()))
        tx_uuid = str(_MaixBleServerUUID(str(tx_uuid).strip()))

        server = _MaixBlessServer(name=name, loop=self._loop)
        server.read_request_func = self._read_request
        server.write_request_func = self._write_request
        await server.add_new_service(service_uuid)
        await server.add_new_characteristic(
            service_uuid,
            rx_uuid,
            (
                _MaixBleProperties.write
                | _MaixBleProperties.write_without_response
            ),
            None,
            _MaixBlePermissions.writeable,
        )
        await server.add_new_characteristic(
            service_uuid,
            tx_uuid,
            _MaixBleProperties.read | _MaixBleProperties.notify,
            bytearray(b""),
            _MaixBlePermissions.readable,
        )
        try:
            started = await server.start()
        except Exception:
            try:
                await server.stop()
            except Exception:
                pass
            raise
        if not started:
            raise RuntimeError("Bluetooth server failed to start")

        with self._lock:
            self._server = server
            self._service_uuid = service_uuid
            self._rx_uuid = rx_uuid
            self._tx_uuid = tx_uuid
            self._rx_text = ""
            self._tx_bytes = bytearray(b"")
        print("[BLE server] advertising as " + name)

    async def _stop_async(self):
        with self._lock:
            server = self._server
            self._server = None
            self._rx_uuid = ""
            self._tx_uuid = ""
        if server is not None:
            await server.stop()
            print("[BLE server] stopped")

    async def _connected_async(self):
        with self._lock:
            server = self._server
        if server is None:
            return False
        return await server.is_connected()

    async def _advertising_async(self):
        with self._lock:
            server = self._server
        if server is None:
            return False
        return await server.is_advertising()

    async def _send_async(self, text, newline):
        with self._lock:
            server = self._server
            service_uuid = self._service_uuid
            tx_uuid = self._tx_uuid
        if server is None:
            raise RuntimeError(${notAdvertisingError})
        if not await server.is_connected():
            raise RuntimeError(${notConnectedError})
        message = str(text)
        if newline:
            message += "\\n"
        payload = bytearray(message.encode("utf-8"))
        characteristic = server.get_characteristic(tx_uuid)
        if characteristic is None:
            raise RuntimeError("Bluetooth notify characteristic is missing")
        with self._lock:
            self._tx_bytes = bytearray(payload)
        characteristic.value = payload
        server.update_value(service_uuid, tx_uuid)

    def start(self, name, service_uuid, rx_uuid, tx_uuid):
        return self._run(
            self._start_async(name, service_uuid, rx_uuid, tx_uuid),
            timeout=25.0,
        )

    def stop(self):
        return self._run(self._stop_async(), timeout=10.0)

    def connected(self):
        return bool(self._run(self._connected_async(), timeout=5.0))

    def advertising(self):
        return bool(self._run(self._advertising_async(), timeout=5.0))

    def send(self, text, newline=False):
        return self._run(self._send_async(text, newline), timeout=15.0)

    def receive(self):
        with self._lock:
            return self._rx_text

    def has_data(self):
        with self._lock:
            return bool(self._rx_text)

    def clear_received(self):
        with self._lock:
            self._rx_text = ""


_maixBleServer = _MaixBleServerBridge()
`;
}

Blockly.Blocks['maixcam2_ble_power_on'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_power_on);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_power_on_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_power_on'] = function () {
    maixBleSetup();
    return '_maixBle.power_on()\n';
};

Blockly.Blocks['maixcam2_ble_scan'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_scan);
        this.appendValueInput('SECONDS')
            .setCheck('Number');
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_scan_unit);
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_scan_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_scan'] = function (block) {
    maixBleSetup();
    var seconds = Blockly.Python.valueToCode(
        block,
        'SECONDS',
        Blockly.Python.ORDER_ATOMIC
    ) || '3';
    return `_maixBle.scan(${seconds})\n`;
};

Blockly.Blocks['maixcam2_ble_device_count'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_device_count);
        this.setOutput(true, 'Number');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_device_count_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_device_count'] = function () {
    maixBleSetup();
    return [
        '_maixBle.device_count()',
        Blockly.Python.ORDER_FUNCTION_CALL
    ];
};

Blockly.Blocks['maixcam2_ble_device_address'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_device_address);
        this.appendValueInput('INDEX')
            .setCheck('Number');
        this.setInputsInline(true);
        this.setOutput(true, 'String');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_device_address_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_device_address'] = function (block) {
    maixBleSetup();
    var index = Blockly.Python.valueToCode(
        block,
        'INDEX',
        Blockly.Python.ORDER_ATOMIC
    ) || '0';
    return [
        `_maixBle.device_address(${index})`,
        Blockly.Python.ORDER_FUNCTION_CALL
    ];
};

Blockly.Blocks['maixcam2_ble_connect'] = {
    init: function () {
        this.appendDummyInput('ADDRESS')
            .appendField(Blockly.Msg.maixcam2_ble_connect)
            .appendField(Blockly.Msg.maixcam2_ble_address)
            .appendField(
                new Blockly.FieldTextInput('AA:BB:CC:DD:EE:FF'),
                'ADDRESS_VALUE'
            );
        this.appendDummyInput('SERVICE')
            .appendField(Blockly.Msg.maixcam2_ble_service)
            .appendField(
                new Blockly.FieldTextInput(
                    '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
                ),
                'SERVICE_VALUE'
            );
        this.appendDummyInput('RX')
            .appendField(Blockly.Msg.maixcam2_ble_rx_uuid)
            .appendField(
                new Blockly.FieldTextInput(
                    '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
                ),
                'RX_VALUE'
            );
        this.appendDummyInput('TX')
            .appendField(Blockly.Msg.maixcam2_ble_tx_uuid)
            .appendField(
                new Blockly.FieldTextInput(
                    '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
                ),
                'TX_VALUE'
            );
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_connect_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_connect'] = function (block) {
    maixBleSetup();
    var address = JSON.stringify(block.getFieldValue('ADDRESS_VALUE') || '');
    var service = JSON.stringify(block.getFieldValue('SERVICE_VALUE') || '');
    var rx = JSON.stringify(block.getFieldValue('RX_VALUE') || '');
    var tx = JSON.stringify(block.getFieldValue('TX_VALUE') || '');
    return `_maixBle.connect(${address}, ${service}, ${rx}, ${tx})\n`;
};

Blockly.Blocks['maixcam2_ble_disconnect'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_disconnect);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_disconnect_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_disconnect'] = function () {
    maixBleSetup();
    return '_maixBle.disconnect()\n';
};

Blockly.Blocks['maixcam2_ble_send'] = {
    init: function () {
        this.appendValueInput('TEXT')
            .setCheck(null)
            .appendField(Blockly.Msg.maixcam2_ble_send);
        this.appendDummyInput()
            .appendField(
                new Blockly.FieldCheckbox('FALSE'),
                'NEWLINE'
            )
            .appendField(Blockly.Msg.maixcam2_ble_newline);
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_send_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_send'] = function (block) {
    maixBleSetup();
    var text =
        Blockly.Python.valueToCode(
            block,
            'TEXT',
            Blockly.Python.ORDER_NONE
        ) || '""';
    var newline =
        block.getFieldValue('NEWLINE') === 'TRUE' ? 'True' : 'False';
    return `_maixBle.send(${text}, ${newline})\n`;
};

Blockly.Blocks['maixcam2_ble_receive'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_receive);
        this.setOutput(true, 'String');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_receive_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_receive'] = function () {
    maixBleSetup();
    return ['_maixBle.receive()', Blockly.Python.ORDER_FUNCTION_CALL];
};

Blockly.Blocks['maixcam2_ble_has_data'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_has_data);
        this.setOutput(true, 'Boolean');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_has_data_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_has_data'] = function () {
    maixBleSetup();
    return ['_maixBle.has_data()', Blockly.Python.ORDER_FUNCTION_CALL];
};

Blockly.Blocks['maixcam2_ble_clear_receive'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_clear);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_clear_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_clear_receive'] = function () {
    maixBleSetup();
    return '_maixBle.clear_received()\n';
};

Blockly.Blocks['maixcam2_ble_connected'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_connected);
        this.setOutput(true, 'Boolean');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_connected_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_connected'] = function () {
    maixBleSetup();
    return ['_maixBle.is_connected()', Blockly.Python.ORDER_FUNCTION_CALL];
};

Blockly.Blocks['maixcam2_ble_server_start'] = {
    init: function () {
        this.appendDummyInput('NAME')
            .appendField(Blockly.Msg.maixcam2_ble_server_start)
            .appendField(Blockly.Msg.maixcam2_ble_server_name)
            .appendField(
                new Blockly.FieldTextInput('cocopi2-BLE'),
                'NAME_VALUE'
            );
        this.appendDummyInput('SERVICE')
            .appendField(Blockly.Msg.maixcam2_ble_service)
            .appendField(
                new Blockly.FieldTextInput(
                    '6e400001-b5a3-f393-e0a9-e50e24dcca9e'
                ),
                'SERVICE_VALUE'
            );
        this.appendDummyInput('RX')
            .appendField(Blockly.Msg.maixcam2_ble_rx_uuid)
            .appendField(
                new Blockly.FieldTextInput(
                    '6e400002-b5a3-f393-e0a9-e50e24dcca9e'
                ),
                'RX_VALUE'
            );
        this.appendDummyInput('TX')
            .appendField(Blockly.Msg.maixcam2_ble_tx_uuid)
            .appendField(
                new Blockly.FieldTextInput(
                    '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
                ),
                'TX_VALUE'
            );
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_start_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_start'] = function (block) {
    maixBleServerSetup();
    var name = JSON.stringify(block.getFieldValue('NAME_VALUE') || '');
    var service = JSON.stringify(block.getFieldValue('SERVICE_VALUE') || '');
    var rx = JSON.stringify(block.getFieldValue('RX_VALUE') || '');
    var tx = JSON.stringify(block.getFieldValue('TX_VALUE') || '');
    return `_maixBleServer.start(${name}, ${service}, ${rx}, ${tx})\n`;
};

Blockly.Blocks['maixcam2_ble_server_stop'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_server_stop);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_stop_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_stop'] = function () {
    maixBleServerSetup();
    return '_maixBleServer.stop()\n';
};

Blockly.Blocks['maixcam2_ble_server_connected'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_server_connected);
        this.setOutput(true, 'Boolean');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_connected_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_connected'] = function () {
    maixBleServerSetup();
    return [
        '_maixBleServer.connected()',
        Blockly.Python.ORDER_FUNCTION_CALL
    ];
};

Blockly.Blocks['maixcam2_ble_server_advertising'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_server_advertising);
        this.setOutput(true, 'Boolean');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_advertising_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_advertising'] = function () {
    maixBleServerSetup();
    return [
        '_maixBleServer.advertising()',
        Blockly.Python.ORDER_FUNCTION_CALL
    ];
};

Blockly.Blocks['maixcam2_ble_server_send'] = {
    init: function () {
        this.appendValueInput('TEXT')
            .setCheck(null)
            .appendField(Blockly.Msg.maixcam2_ble_server_send);
        this.appendDummyInput()
            .appendField(
                new Blockly.FieldCheckbox('FALSE'),
                'NEWLINE'
            )
            .appendField(Blockly.Msg.maixcam2_ble_newline);
        this.setInputsInline(true);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_send_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_send'] = function (block) {
    maixBleServerSetup();
    var text =
        Blockly.Python.valueToCode(
            block,
            'TEXT',
            Blockly.Python.ORDER_NONE
        ) || '""';
    var newline =
        block.getFieldValue('NEWLINE') === 'TRUE' ? 'True' : 'False';
    return `_maixBleServer.send(${text}, ${newline})\n`;
};

Blockly.Blocks['maixcam2_ble_server_receive'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_server_receive);
        this.setOutput(true, 'String');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_receive_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_receive'] = function () {
    maixBleServerSetup();
    return [
        '_maixBleServer.receive()',
        Blockly.Python.ORDER_FUNCTION_CALL
    ];
};

Blockly.Blocks['maixcam2_ble_server_has_data'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_server_has_data);
        this.setOutput(true, 'Boolean');
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_has_data_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_has_data'] = function () {
    maixBleServerSetup();
    return [
        '_maixBleServer.has_data()',
        Blockly.Python.ORDER_FUNCTION_CALL
    ];
};

Blockly.Blocks['maixcam2_ble_server_clear_receive'] = {
    init: function () {
        this.appendDummyInput()
            .appendField(Blockly.Msg.maixcam2_ble_server_clear);
        this.setPreviousStatement(true, null);
        this.setNextStatement(true, null);
        this.setColour('#2f6fb3');
        this.setTooltip(Blockly.Msg.maixcam2_ble_server_clear_TOOLTIP);
        this.setHelpUrl('');
    }
};

Blockly.Python['maixcam2_ble_server_clear_receive'] = function () {
    maixBleServerSetup();
    return '_maixBleServer.clear_received()\n';
};
