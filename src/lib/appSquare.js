const OWNER_TOKENS_KEY = 'cocopi-app-square-owner-tokens-v1';
const IMPORT_KEY = 'cocopi-app-square-import-v1';
const UPDATE_EVENT = 'cocopi-app-square-update';

const PREVIEW_IMAGES = {
  ai: '/guide-assets/cocopi-platform-user-guide/08-face-detection-sample.png',
  screen: '/guide-assets/cocopi-platform-user-guide/03-studio.png',
  hardware: '/hardware-views/motor-ports.jpg',
  voice: '/guide-assets/cocopi-platform-user-guide/09-ai-coding.png',
  bluetooth: '/guide-assets/cocopi-platform-user-guide/04-bluetooth-blocks.png',
  other: '/guide-assets/cocopi-platform-user-guide/01-overview.png'
};

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch (_) {
    return null;
  }
}

function readJson(key, fallback) {
  try {
    const value = storage()?.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (_) {
    return fallback;
  }
}

function emitUpdate() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
}

function saveOwnerToken(id, token) {
  if (!id || !token) return;
  const tokens = readJson(OWNER_TOKENS_KEY, {});
  tokens[id] = token;
  storage()?.setItem(OWNER_TOKENS_KEY, JSON.stringify(tokens));
}

export function getAppSquareOwnerToken(id) {
  return readJson(OWNER_TOKENS_KEY, {})[id] || '';
}

export function getAppSquarePreviewImage(category = 'other') {
  return PREVIEW_IMAGES[category] || PREVIEW_IMAGES.other;
}

export function createSuggestedAppTitle(prompt = '') {
  const compact = String(prompt || '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,，。.;；:：]+|[\s,，。.;；:：]+$/g, '')
    .trim();
  return compact.slice(0, 36) || '我的 cocopi2 应用';
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch (_) {
    payload = {};
  }
  if (!response.ok) {
    const error = new Error(payload.error || `请求失败（HTTP ${response.status}）`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

export async function listAppSquareProjects() {
  const payload = await requestJson('/api/app-square');
  return Array.isArray(payload.projects) ? payload.projects : [];
}

export async function getAppSquareProject(id) {
  const ownerToken = getAppSquareOwnerToken(id);
  const payload = await requestJson(`/api/app-square/${encodeURIComponent(id)}`, {
    headers: ownerToken ? { 'X-App-Square-Owner': ownerToken } : {}
  });
  return payload.project;
}

export async function publishAnonymousAppSquareProject(input) {
  const payload = await requestJson('/api/app-square', {
    method: 'POST',
    body: JSON.stringify({
      title: input.title,
      description: input.description,
      category: input.category,
      tags: input.tags,
      blocklyXml: String(input.blocklyXml || ''),
      code: String(input.code || '')
    })
  });
  saveOwnerToken(payload.project?.id, payload.ownerToken);
  emitUpdate();
  return payload;
}

export async function deleteAppSquareProject(id) {
  const ownerToken = getAppSquareOwnerToken(id);
  if (!ownerToken) throw new Error('当前浏览器没有该项目的管理凭证');
  await requestJson(`/api/app-square/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'X-App-Square-Owner': ownerToken }
  });
  emitUpdate();
}

export function subscribeAppSquareProjects(callback) {
  if (typeof window === 'undefined') return () => {};
  const listener = () => callback();
  window.addEventListener(UPDATE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(UPDATE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export function queueAppSquareImport(project) {
  if (!project?.blocklyXml && !project?.code) {
    throw new Error('这个应用没有可导入的程序');
  }
  storage()?.setItem(
    IMPORT_KEY,
    JSON.stringify({
      id: project.id,
      title: project.title,
      blocklyXml: project.blocklyXml || '',
      code: project.code || '',
      queuedAt: Date.now()
    })
  );
}

export function consumeAppSquareImport() {
  const queued = readJson(IMPORT_KEY, null);
  storage()?.removeItem(IMPORT_KEY);
  return queued;
}
