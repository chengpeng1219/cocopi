const DATABASE_NAME = 'cocopi-portal-backpack';
const DATABASE_VERSION = 1;
const STORE_NAME = 'backpack-items';
const LOCAL_STORAGE_KEY = 'cocopi-backpack-items-v1';
const MAX_ITEMS = 200;
const MAX_SERIALIZED_BYTES = 2 * 1024 * 1024;

let databasePromise;

function getLocalStorage() {
  try {
    return globalThis.localStorage || null;
  } catch (_) {
    return null;
  }
}

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `backpack-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeBackpackName(value, fallback = '未命名作品') {
  const name = String(value || '').replace(/\s+/g, ' ').trim();
  return (name || fallback).slice(0, 80);
}

function normalizeItem(item) {
  if (!item || typeof item !== 'object') return null;
  const kind = item.kind === 'block' ? 'block' : 'program';
  const now = Date.now();
  return {
    id: String(item.id || createId()),
    kind,
    name: normalizeBackpackName(item.name, kind === 'block' ? '积木片段' : '程序作品'),
    language: ['zh-hans', 'zh-hant', 'en'].includes(item.language)
      ? item.language
      : 'zh-hans',
    schemaVersion: 1,
    createdAt: Number(item.createdAt) || now,
    updatedAt: Number(item.updatedAt) || now,
    blockCount: Number(item.blockCount) || 0,
    rootType: String(item.rootType || ''),
    code: String(item.code || ''),
    state: item.state && typeof item.state === 'object' ? item.state : null,
    xml: typeof item.xml === 'string' ? item.xml : ''
  };
}

function readLocalItems() {
  try {
    const serialized = getLocalStorage()?.getItem(LOCAL_STORAGE_KEY);
    if (!serialized) return [];
    const parsed = JSON.parse(serialized);
    return Array.isArray(parsed)
      ? parsed.map(normalizeItem).filter(Boolean)
      : [];
  } catch (_) {
    return [];
  }
}

function writeLocalItems(items) {
  try {
    getLocalStorage()?.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_ITEMS))
    );
    return true;
  } catch (_) {
    return false;
  }
}

function sortItems(items) {
  return [...items].sort((left, right) => right.updatedAt - left.updatedAt);
}

function openDatabase() {
  if (!globalThis.indexedDB) return Promise.resolve(null);
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve) => {
    const request = globalThis.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
  return databasePromise;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listBackpackItems() {
  const database = await openDatabase();
  if (!database) return sortItems(readLocalItems());

  try {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const items = await requestToPromise(
      transaction.objectStore(STORE_NAME).getAll()
    );
    const normalized = (items || []).map(normalizeItem).filter(Boolean);
    writeLocalItems(normalized);
    return sortItems(normalized);
  } catch (_) {
    return sortItems(readLocalItems());
  }
}

export async function saveBackpackItem(input) {
  const item = normalizeItem({
    ...input,
    id: input?.id || createId(),
    updatedAt: Date.now()
  });
  if (!item) {
    return { ok: false, storage: null, item: null, error: new Error('无效的书包项目') };
  }
  if (item.kind === 'program' && !item.state) {
    return { ok: false, storage: null, item: null, error: new Error('程序没有可保存的积木状态') };
  }
  if (item.kind === 'block' && !item.xml) {
    return { ok: false, storage: null, item: null, error: new Error('积木片段为空') };
  }

  const serialized = JSON.stringify(item);
  const serializedBytes = new TextEncoder().encode(serialized).byteLength;
  if (serializedBytes > MAX_SERIALIZED_BYTES) {
    return { ok: false, storage: null, item: null, error: new Error('书包项目超过 2 MB 限制') };
  }

  const localItems = readLocalItems().filter((entry) => entry.id !== item.id);
  const nextLocalItems = sortItems([item, ...localItems]).slice(0, MAX_ITEMS);
  const localSaved = writeLocalItems(nextLocalItems);

  const database = await openDatabase();
  if (database) {
    try {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(item);
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      writeLocalItems(nextLocalItems);
      return { ok: true, storage: 'indexeddb', item, error: null };
    } catch (error) {
      if (localSaved) {
        return { ok: true, storage: 'local', item, error: null };
      }
      return { ok: false, storage: null, item: null, error };
    }
  }

  if (localSaved) {
    return { ok: true, storage: 'local', item, error: null };
  }
  return {
    ok: false,
    storage: null,
    item: null,
    error: new Error('浏览器存储空间不可用')
  };
}

export async function deleteBackpackItem(id) {
  const key = String(id || '');
  if (!key) return { ok: false, error: new Error('无效的书包项目 ID') };

  const nextLocalItems = readLocalItems().filter((item) => item.id !== key);
  const localSaved = writeLocalItems(nextLocalItems);
  const database = await openDatabase();
  if (database) {
    try {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(key);
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      });
      return { ok: true, storage: 'indexeddb', error: null };
    } catch (error) {
      return localSaved
        ? { ok: true, storage: 'local', error: null }
        : { ok: false, storage: null, error };
    }
  }

  return localSaved
    ? { ok: true, storage: 'local', error: null }
    : { ok: false, storage: null, error: new Error('浏览器存储空间不可用') };
}
