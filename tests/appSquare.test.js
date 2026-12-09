import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeAppSquareImport,
  createSuggestedAppTitle,
  getAppSquareOwnerToken,
  listAppSquareProjects,
  publishAnonymousAppSquareProject,
  queueAppSquareImport
} from '../src/lib/appSquare.js';

function createStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
    clear() {
      values.clear();
    }
  };
}

const remoteProject = {
  id: 'remote-project-1',
  title: '测试广场应用',
  description: '匿名分享正式版',
  author: '匿名创客 31',
  category: 'ai',
  tags: ['AI', '测试'],
  image: '/preview.png',
  blockCount: 2,
  status: 'approved',
  reviewLabel: '自动审核通过',
  source: 'anonymous',
  createdAt: '2026-12-09T00:00:00.000Z',
  publishedAt: '2026-12-09T00:00:00.000Z',
  blocklyXml:
    '<xml><block type="controls_if"></block><block type="logic_boolean"></block></xml>',
  code: 'print("hello")'
};

test('anonymous app square publishing uses the server and keeps an owner token', async () => {
  globalThis.localStorage = createStorage();
  globalThis.localStorage.clear();
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    if (url === '/api/app-square' && options.method === 'POST') {
      return new Response(
        JSON.stringify({
          project: remoteProject,
          ownerToken: 'owner-secret'
        }),
        {
          status: 201,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
    if (url === '/api/app-square') {
      return new Response(
        JSON.stringify({ projects: [remoteProject] }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
    throw new Error(`unexpected request: ${url}`);
  };

  const result = await publishAnonymousAppSquareProject({
    title: '测试广场应用',
    description: '匿名分享正式版',
    category: 'ai',
    tags: 'AI, 测试',
    blocklyXml: remoteProject.blocklyXml,
    code: remoteProject.code
  });

  assert.equal(result.project.id, remoteProject.id);
  assert.equal(getAppSquareOwnerToken(remoteProject.id), 'owner-secret');
  assert.equal(requests[0].options.method, 'POST');

  const projects = await listAppSquareProjects();
  assert.equal(projects.length, 1);
  assert.equal(projects[0].title, '测试广场应用');

  queueAppSquareImport(remoteProject);
  const queued = consumeAppSquareImport();
  assert.equal(queued.id, remoteProject.id);
  assert.equal(queued.title, '测试广场应用');
  assert.equal(consumeAppSquareImport(), null);
});

test('titles are generated from prompts', () => {
  assert.equal(
    createSuggestedAppTitle('做一个可以识别人脸的程序'),
    '做一个可以识别人脸的程序'
  );
  assert.equal(createSuggestedAppTitle(''), '我的 cocopi2 应用');
});
