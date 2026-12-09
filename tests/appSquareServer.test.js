import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { reviewAppSquareSubmission } from '../server/appSquareModeration.js';

function request({ method = 'GET', url = '/api/app-square', body, headers = {} }) {
  const req = body
    ? Readable.from([Buffer.from(JSON.stringify(body))])
    : Readable.from([]);
  req.method = method;
  req.url = url;
  req.headers = headers;
  req.socket = { remoteAddress: '127.0.0.1' };
  return req;
}

function responseRecorder() {
  const chunks = [];
  return {
    statusCode: 200,
    headers: {},
    headersSent: false,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    end(chunk = '') {
      chunks.push(Buffer.from(chunk));
      this.headersSent = true;
    },
    json() {
      return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    }
  };
}

test('app square moderation rejects secrets and queues network programs', () => {
  const rejected = reviewAppSquareSubmission({
    title: '危险项目',
    description: '',
    blocklyXml: '<xml><block type="controls_if"></block></xml>',
    code: 'PRIVATE_KEY = "sk-abcdefghijklmnopqrstuvwxyz123456"'
  });
  assert.equal(rejected.status, 'rejected');
  assert.ok(rejected.flags.some((flag) => flag.code === 'api-secret'));

  const pending = reviewAppSquareSubmission({
    title: '网络项目',
    description: '请求网页',
    blocklyXml: '<xml><block type="controls_if"></block></xml>',
    code: 'import requests\nprint(requests.get("https://example.com"))'
  });
  assert.equal(pending.status, 'pending');
  assert.ok(pending.flags.some((flag) => flag.code === 'network-access'));
});

test('AI-generated internal blocks are accepted by moderation', () => {
  const review = reviewAppSquareSubmission({
    title: 'AI 生成画布程序',
    description: '',
    blocklyXml: [
      '<xml>',
      '<block type="custom_python_statement"></block>',
      '<block type="variables_set"></block>',
      '<block type="custom_python_expression"></block>',
      '<block type="ai_lcd_WH"></block>',
      '</xml>'
    ].join(''),
    code: 'print("ai canvas")'
  });
  assert.equal(
    review.flags.some((flag) => flag.code === 'unsupported-block'),
    false
  );
});

test('app square API stores pending projects and exposes them after approval', async () => {
  const dataFile = path.resolve(
    '.maixpy/verification/app-square-server-test.json'
  );
  await fs.rm(dataFile, { force: true });
  process.env.APP_SQUARE_DATA_FILE = dataFile;
  process.env.APP_SQUARE_ADMIN_TOKEN = 'server-test-admin';
  process.env.APP_SQUARE_AUTO_APPROVE_SAFE = '0';

  const { handleAppSquareRequest } = await import(
    '../server/appSquare.js'
  );

  const createResponse = responseRecorder();
  await handleAppSquareRequest(
    request({
      method: 'POST',
      body: {
        title: '服务端测试应用',
        description: '进入待审核队列',
        category: 'other',
        tags: '测试',
        blocklyXml: '<xml><block type="controls_if"></block></xml>',
        code: 'print("server test")'
      },
      headers: { 'content-type': 'application/json' }
    }),
    createResponse,
    {
      env: {
        ...process.env,
        APP_SQUARE_ADMIN_TOKEN: 'server-test-admin',
        APP_SQUARE_AUTO_APPROVE_SAFE: '0'
      }
    }
  );
  assert.equal(createResponse.statusCode, 201);
  const created = createResponse.json();
  assert.equal(created.project.status, 'pending');

  const publicBefore = responseRecorder();
  await handleAppSquareRequest(
    request({ url: '/api/app-square' }),
    publicBefore,
    { env: process.env }
  );
  assert.equal(publicBefore.statusCode, 200);
  assert.equal(publicBefore.json().projects.length, 0);

  const approve = responseRecorder();
  await handleAppSquareRequest(
    request({
      method: 'PATCH',
      url: `/api/app-square/${created.project.id}`,
      body: { status: 'approved', reviewNote: 'ok' },
      headers: {
        authorization: 'Bearer server-test-admin',
        'content-type': 'application/json'
      }
    }),
    approve,
    {
      env: {
        ...process.env,
        APP_SQUARE_ADMIN_TOKEN: 'server-test-admin'
      }
    }
  );
  assert.equal(approve.statusCode, 200);

  const publicAfter = responseRecorder();
  await handleAppSquareRequest(
    request({ url: '/api/app-square' }),
    publicAfter,
    { env: process.env }
  );
  assert.equal(publicAfter.statusCode, 200);
  assert.equal(publicAfter.json().projects.length, 1);
  assert.equal(publicAfter.json().projects[0].title, '服务端测试应用');

  await fs.rm(dataFile, { force: true });
});
