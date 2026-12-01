import { randomUUID, timingSafeEqual } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';

const RELAY_PATH = '/api/device/relay';
const MAX_DEVICE_ID_LENGTH = 128;
const MAX_COMMAND_LENGTH = 400 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_TIMEOUT_MS = 125_000;
const MAX_HTTP_BODY_BYTES = 512 * 1024;
const devices = new Map();
const relay = new WebSocketServer({
  noServer: true,
  maxPayload: 512 * 1024
});

function sendJson(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function sendHttpJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_HTTP_BODY_BYTES) {
      throw new Error('请求内容过大');
    }
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('请求内容不是有效的 JSON');
  }
}

function matchesToken(actual, expected) {
  const actualBuffer = Buffer.from(String(actual || ''));
  const expectedBuffer = Buffer.from(String(expected || ''));
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

function relayAccessAllowed(req, env) {
  const expectedToken = String(env.COCOPI_DEVICE_TOKEN || '');
  if (expectedToken) {
    return matchesToken(getBearerToken(req), expectedToken);
  }
  return /^(1|true|yes)$/i.test(
    String(env.COCOPI_RELAY_ALLOW_ANONYMOUS || '')
  );
}

function rejectUpgrade(socket, statusCode, message) {
  socket.write(
    `HTTP/1.1 ${statusCode} ${message}\r\n` +
      'Connection: close\r\n' +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      `Content-Length: ${Buffer.byteLength(message)}\r\n\r\n` +
      message
  );
  socket.destroy();
}

function getPath(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    return '';
  }
}

function getBearerToken(req) {
  const authorization = String(req.headers.authorization || '');
  return authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length).trim()
    : '';
}

function normalizeDeviceId(value) {
  const deviceId = String(value || '').trim();
  if (
    !deviceId ||
    deviceId.length > MAX_DEVICE_ID_LENGTH ||
    !/^[a-zA-Z0-9._:-]+$/.test(deviceId)
  ) {
    throw new Error('设备 ID 无效');
  }
  return deviceId;
}

function appendOutput(current, chunk) {
  const next = current + chunk;
  return Buffer.byteLength(next, 'utf8') <= MAX_OUTPUT_BYTES
    ? next
    : next.slice(-MAX_OUTPUT_BYTES);
}

function rejectPending(record, error) {
  for (const pending of record.pending.values()) {
    clearTimeout(pending.timer);
    pending.reject(error);
  }
  record.pending.clear();
}

function handleConnection(socket, req) {
  let record = null;

  socket.on('message', (raw, isBinary) => {
    if (isBinary) return;
    let message;
    try {
      message = JSON.parse(raw.toString('utf8'));
    } catch {
      sendJson(socket, { type: 'error', error: 'invalid json' });
      return;
    }

    if (message.type === 'hello') {
      try {
        const deviceId = normalizeDeviceId(message.deviceId);
        const previous = devices.get(deviceId);
        if (previous && previous.socket !== socket) {
          previous.socket.close(4001, 'replaced by a newer connection');
        }
        record = {
          deviceId,
          socket,
          version: String(message.version || '').slice(0, 80),
          hostname: String(message.hostname || '').slice(0, 160),
          connectedAt: Date.now(),
          lastSeenAt: Date.now(),
          pending: new Map()
        };
        devices.set(deviceId, record);
        sendJson(socket, { type: 'hello_ack', deviceId });
      } catch (error) {
        socket.close(4002, error.message);
      }
      return;
    }

    if (!record) {
      socket.close(4003, 'hello required');
      return;
    }
    record.lastSeenAt = Date.now();

    if (message.type === 'heartbeat') {
      record.version = String(message.version || record.version).slice(0, 80);
      sendJson(socket, { type: 'heartbeat_ack', timestamp: Date.now() });
      return;
    }

    if (message.type === 'chunk') {
      const pending = record.pending.get(String(message.requestId || ''));
      if (!pending) return;
      const stream = message.stream === 'stderr' ? 'stderr' : 'stdout';
      const data = String(message.data || '');
      pending[stream] = appendOutput(pending[stream], data);
      pending.onChunk?.({ stream, data });
      return;
    }

    if (message.type === 'result') {
      const requestId = String(message.requestId || '');
      const pending = record.pending.get(requestId);
      if (!pending) return;
      clearTimeout(pending.timer);
      record.pending.delete(requestId);
      const code = Number.isInteger(message.code) ? message.code : null;
      pending.resolve({
        ok: code === 0,
        code,
        stdout: pending.stdout,
        stderr: pending.stderr,
        error: message.error ? String(message.error).slice(0, 2000) : ''
      });
      return;
    }

    if (message.type === 'log') {
      console.log(
        `[device-relay:${record.deviceId}]`,
        String(message.message || '').slice(0, 2000)
      );
    }
  });

  socket.on('close', () => {
    if (!record) return;
    rejectPending(record, new Error(`设备 ${record.deviceId} 已离线`));
    if (devices.get(record.deviceId) === record) {
      devices.delete(record.deviceId);
    }
  });

  socket.on('error', (error) => {
    if (record) {
      rejectPending(record, error);
    }
  });
}

relay.on('connection', handleConnection);

export function attachDeviceRelay(server, { env = process.env } = {}) {
  server.on('upgrade', (req, socket, head) => {
    if (getPath(req) !== RELAY_PATH) return;

    const expectedToken = String(env.COCOPI_DEVICE_TOKEN || '');
    const anonymousAllowed = /^(1|true|yes)$/i.test(
      String(env.COCOPI_RELAY_ALLOW_ANONYMOUS || '')
    );
    if (!expectedToken && !anonymousAllowed) {
      rejectUpgrade(
        socket,
        503,
        'device relay authentication is not configured'
      );
      return;
    }
    if (expectedToken && !matchesToken(getBearerToken(req), expectedToken)) {
      rejectUpgrade(socket, 401, 'unauthorized');
      return;
    }

    relay.handleUpgrade(req, socket, head, (webSocket) => {
      relay.emit('connection', webSocket, req);
    });
  });
}

export function listRelayDevices() {
  return [...devices.values()].map((record) => ({
    deviceId: record.deviceId,
    version: record.version,
    hostname: record.hostname,
    connectedAt: record.connectedAt,
    lastSeenAt: record.lastSeenAt
  }));
}

export function execRelayDevice(
  deviceId,
  command,
  { timeoutMs = 30_000, onChunk } = {}
) {
  const normalizedDeviceId = normalizeDeviceId(deviceId);
  const normalizedCommand = String(command || '');
  if (!normalizedCommand.trim()) {
    return Promise.reject(new Error('命令不能为空'));
  }
  if (normalizedCommand.length > MAX_COMMAND_LENGTH) {
    return Promise.reject(new Error('命令长度超过限制'));
  }

  const record = devices.get(normalizedDeviceId);
  if (!record || record.socket.readyState !== WebSocket.OPEN) {
    return Promise.reject(new Error(`设备 ${normalizedDeviceId} 不在线`));
  }

  const requestId = randomUUID();
  const safeTimeout = Math.min(
    MAX_TIMEOUT_MS,
    Math.max(1_000, Number(timeoutMs) || 30_000)
  );

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      record.pending.delete(requestId);
      reject(new Error('设备命令执行超时'));
    }, safeTimeout);
    timer.unref?.();

    record.pending.set(requestId, {
      resolve,
      reject,
      timer,
      stdout: '',
      stderr: '',
      onChunk
    });
    sendJson(record.socket, {
      type: 'exec',
      requestId,
      command: normalizedCommand,
      timeoutMs: safeTimeout
    });
  });
}

export function getRelayPath() {
  return RELAY_PATH;
}

export async function handleDeviceRelayRequest(
  req,
  res,
  { env = process.env } = {}
) {
  if (!relayAccessAllowed(req, env)) {
    sendHttpJson(res, 401, { error: 'Unauthorized' });
    return;
  }

  const pathname = getPath(req);
  if (pathname === `${RELAY_PATH}/devices`) {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      sendHttpJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }
    sendHttpJson(res, 200, { devices: listRelayDevices() });
    return;
  }

  if (pathname === `${RELAY_PATH}/exec`) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      sendHttpJson(res, 405, { error: 'Method Not Allowed' });
      return;
    }
    try {
      const body = await readJsonBody(req);
      const result = await execRelayDevice(body.deviceId, body.command, {
        timeoutMs: body.timeoutMs
      });
      sendHttpJson(res, 200, result);
    } catch (error) {
      sendHttpJson(res, 502, {
        error: error?.message || String(error)
      });
    }
    return;
  }

  sendHttpJson(res, 404, { error: 'Not Found' });
}
