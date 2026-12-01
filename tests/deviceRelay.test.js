import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import {
  attachDeviceRelay,
  execRelayDevice,
  listRelayDevices
} from '../server/deviceRelay.js';

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

test('device relay authenticates, registers and executes a streamed command', async (t) => {
  const token = 'test-device-relay-token';
  const server = http.createServer();
  attachDeviceRelay(server, { env: { COCOPI_DEVICE_TOKEN: token } });
  const port = await listen(server);
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/api/device/relay`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  t.after(() => {
    socket.close();
    server.close();
  });

  socket.on('message', (raw) => {
    const message = JSON.parse(raw.toString('utf8'));
    if (message.type !== 'exec') return;
    socket.send(JSON.stringify({
      type: 'chunk',
      requestId: message.requestId,
      stream: 'stdout',
      data: 'agent-ok\n'
    }));
    socket.send(JSON.stringify({
      type: 'result',
      requestId: message.requestId,
      code: 0
    }));
  });

  await once(socket, 'open');
  socket.send(JSON.stringify({
    type: 'hello',
    deviceId: 'cocopi-test-001',
    version: '0.1.0',
    hostname: 'test-device'
  }));

  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (listRelayDevices().some((device) => device.deviceId === 'cocopi-test-001')) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  const chunks = [];
  const result = await execRelayDevice('cocopi-test-001', 'echo agent-ok', {
    timeoutMs: 5000,
    onChunk: (chunk) => chunks.push(chunk)
  });

  assert.equal(result.ok, true);
  assert.equal(result.code, 0);
  assert.equal(result.stdout, 'agent-ok\n');
  assert.deepEqual(chunks, [{ stream: 'stdout', data: 'agent-ok\n' }]);
  assert.ok(
    listRelayDevices().some((device) => device.deviceId === 'cocopi-test-001')
  );
});

test('device relay rejects commands for offline devices', async () => {
  await assert.rejects(
    execRelayDevice('offline-device', 'uname -a'),
    /不在线/
  );
});

test('device relay supports explicit anonymous trusted-pilot mode', async (t) => {
  const server = http.createServer();
  attachDeviceRelay(server, {
    env: { COCOPI_RELAY_ALLOW_ANONYMOUS: '1' }
  });
  const port = await listen(server);
  const socket = new WebSocket(`ws://127.0.0.1:${port}/api/device/relay`);

  t.after(() => {
    socket.close();
    server.close();
  });

  socket.on('message', (raw) => {
    const message = JSON.parse(raw.toString('utf8'));
    if (message.type !== 'exec') return;
    socket.send(JSON.stringify({
      type: 'result',
      requestId: message.requestId,
      code: 0
    }));
  });

  await once(socket, 'open');
  socket.send(JSON.stringify({
    type: 'hello',
    deviceId: 'cocopi-anonymous-001',
    version: '0.1.0'
  }));

  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (
      listRelayDevices().some(
        (device) => device.deviceId === 'cocopi-anonymous-001'
      )
    ) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  const result = await execRelayDevice('cocopi-anonymous-001', 'true');
  assert.equal(result.ok, true);
});
