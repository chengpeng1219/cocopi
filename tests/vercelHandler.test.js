import assert from 'node:assert/strict';
import test from 'node:test';
import { handleVercelRequest } from '../server/vercelHandler.js';

function createRequest(pathname, method = 'GET') {
  return {
    method,
    url: pathname,
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
    query: {},
    async *[Symbol.asyncIterator]() {}
  };
}

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    headersSent: false,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(value = '') {
      this.body += value;
      this.headersSent = true;
    }
  };
}

test('Vercel handler routes AI health checks', async () => {
  const req = createRequest('/api/ai/health');
  const res = createResponse();

  await handleVercelRequest(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), {
    ok: true,
    service: 'cocopi-ai-proxy'
  });
});

test('Vercel handler reports the persistent relay as unsupported', async () => {
  const req = createRequest('/api/device/relay/devices');
  const res = createResponse();

  await handleVercelRequest(req, res);

  assert.equal(res.statusCode, 501);
  assert.equal(JSON.parse(res.body).code, 'DEVICE_RELAY_UNSUPPORTED');
});

test('Vercel handler acknowledges disabled debug log storage', async () => {
  const req = createRequest('/api/debug-log', 'POST');
  const res = createResponse();

  await handleVercelRequest(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(JSON.parse(res.body).disabled, true);
});
