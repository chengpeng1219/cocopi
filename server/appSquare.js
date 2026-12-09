import crypto from 'node:crypto';
import { getRateLimitKey } from './aiProxy.js';
import { reviewAppSquareSubmission } from './appSquareModeration.js';
import {
  createAppSquareProject,
  deleteAppSquareProject,
  findAppSquareProjectByContentHash,
  getAppSquareProject,
  incrementAppSquareReport,
  listAppSquareProjects,
  updateAppSquareProject
} from './appSquareStore.js';

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_XML_BYTES = 700_000;
const MAX_CODE_BYTES = 180_000;
const RATE_WINDOW_MS = 10 * 60_000;
const RATE_LIMIT = 5;
const rateBuckets = new Map();

const CATEGORY_IMAGES = {
  ai: '/guide-assets/cocopi-platform-user-guide/08-face-detection-sample.png',
  screen: '/guide-assets/cocopi-platform-user-guide/03-studio.png',
  hardware: '/hardware-views/motor-ports.jpg',
  voice: '/guide-assets/cocopi-platform-user-guide/09-ai-coding.png',
  bluetooth: '/guide-assets/cocopi-platform-user-guide/04-bluetooth-blocks.png',
  other: '/guide-assets/cocopi-platform-user-guide/01-overview.png'
};

const AUTHORS = [
  '匿名创客 07',
  '匿名创客 19',
  '匿名创客 31',
  '匿名创客 42',
  '匿名创客 58',
  '匿名创客 73'
];

class RequestError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function getRequestPath(req) {
  try {
    const pathname = new URL(
      req.originalUrl || req.url || '/',
      'http://localhost'
    ).pathname;
    return pathname.startsWith('/api/app-square')
      ? pathname
      : `/api/app-square${pathname === '/' ? '' : pathname}`;
  } catch (_) {
    return '/api/app-square';
  }
}

function getSearchParams(req) {
  try {
    return new URL(
      req.originalUrl || req.url || '/',
      'http://localhost'
    ).searchParams;
  } catch (_) {
    return new URLSearchParams();
  }
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new RequestError(413, '提交内容过大');
    }
    chunks.push(chunk);
  }
  try {
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
  } catch (_) {
    throw new RequestError(400, '请求内容不是有效 JSON');
  }
}

function normalizeTags(value) {
  const source = Array.isArray(value) ? value : String(value || '').split(',');
  return [
    ...new Set(
      source
        .map((item) => String(item || '').trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 4)
    )
  ];
}

function countBlocks(xml) {
  return [...String(xml || '').matchAll(/<block\b/g)].length;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function bearerToken(req) {
  const header = String(req.headers?.authorization || '');
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

function isAdmin(req, env) {
  const expected = String(env.APP_SQUARE_ADMIN_TOKEN || '');
  return Boolean(expected) && safeEqual(bearerToken(req), expected);
}

function isAdminConfigured(env) {
  return Boolean(String(env.APP_SQUARE_ADMIN_TOKEN || '').trim());
}

function ownerToken(req) {
  return String(req.headers?.['x-app-square-owner'] || '').trim();
}

function checkPublishRate(req, env) {
  const key = getRateLimitKey(req, env);
  const now = Date.now();
  const recent = (rateBuckets.get(key) || []).filter(
    (timestamp) => now - timestamp < RATE_WINDOW_MS
  );
  if (recent.length >= RATE_LIMIT) {
    throw new RequestError(429, '提交过于频繁，请稍后再试');
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 4096) {
    for (const [bucketKey, timestamps] of rateBuckets) {
      if (!timestamps.some((timestamp) => now - timestamp < RATE_WINDOW_MS)) {
        rateBuckets.delete(bucketKey);
      }
    }
  }
}

function summaryProject(project) {
  if (!project) return null;
  return {
    id: project.id,
    title: project.title,
    description: project.description,
    author: project.author,
    category: project.category,
    tags: project.tags,
    image: project.image,
    blockCount: project.blockCount,
    status: project.status,
    reviewLabel: project.reviewLabel,
    reviewNote: project.reviewNote,
    source: project.source,
    reportCount: project.reportCount,
    createdAt: project.createdAt,
    publishedAt: project.publishedAt
  };
}

function detailProject(project) {
  if (!project) return null;
  return {
    ...summaryProject(project),
    blocklyXml: project.blocklyXml,
    code: project.code,
    updatedAt: project.updatedAt
  };
}

function adminProject(project) {
  if (!project) return null;
  return {
    ...detailProject(project),
    moderationFlags: project.moderationFlags || []
  };
}

function canManage(project, req, env) {
  if (isAdmin(req, env)) return true;
  const token = ownerToken(req);
  return Boolean(token) && safeEqual(hashToken(token), project.ownerTokenHash);
}

async function createProject(req, res, env) {
  checkPublishRate(req, env);
  const body = await readJsonBody(req);
  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const blocklyXml = String(body.blocklyXml || '');
  const code = String(body.code || '');
  const category = CATEGORY_IMAGES[body.category] ? body.category : 'other';

  if (!title) throw new RequestError(400, '请输入应用名称');
  if (title.length > 80) throw new RequestError(400, '应用名称不能超过 80 个字符');
  if (description.length > 360) {
    throw new RequestError(400, '应用介绍不能超过 360 个字符');
  }
  if (!blocklyXml.trim() && !code.trim()) {
    throw new RequestError(400, '当前没有可分享的程序');
  }
  if (Buffer.byteLength(blocklyXml) > MAX_XML_BYTES) {
    throw new RequestError(413, '积木项目文件过大');
  }
  if (Buffer.byteLength(code) > MAX_CODE_BYTES) {
    throw new RequestError(413, 'Python 程序过大');
  }

  const now = new Date().toISOString();
  const ownerTokenValue = crypto.randomBytes(32).toString('base64url');
  const moderation = reviewAppSquareSubmission({
    title,
    description,
    blocklyXml,
    code
  });

  const contentHash = crypto
    .createHash('sha256')
    .update(`${blocklyXml}\n${code}`)
    .digest('hex');
  const duplicate = await findAppSquareProjectByContentHash(contentHash);
  if (duplicate) {
    throw new RequestError(409, '相同程序已经提交过，请勿重复发布');
  }

  const project = {
    id: crypto.randomUUID(),
    title,
    description,
    author: AUTHORS[Math.floor(Math.random() * AUTHORS.length)],
    category,
    tags: normalizeTags(body.tags),
    image: CATEGORY_IMAGES[category],
    blocklyXml,
    code,
    blockCount: countBlocks(blocklyXml),
    status: moderation.status,
    reviewLabel: moderation.reviewLabel,
    reviewNote: moderation.reviewNote,
    moderationFlags: moderation.flags,
    ownerTokenHash: hashToken(ownerTokenValue),
    contentHash,
    source: 'anonymous',
    reportCount: 0,
    createdAt: now,
    updatedAt: now,
    publishedAt: moderation.status === 'approved' ? now : null
  };

  const created = await createAppSquareProject(project);
  if (created.status === 'rejected') {
    sendJson(res, 422, {
      error: '内容未通过自动审核',
      code: 'AUTO_REVIEW_REJECTED',
      review: {
        status: created.status,
        label: created.reviewLabel,
        note: created.reviewNote,
        flags: created.moderationFlags
      }
    });
    return;
  }

  sendJson(res, 201, {
    project: summaryProject(created),
    ownerToken: ownerTokenValue
  });
}

async function handleProjectItem(req, res, env, id, action) {
  const project = await getAppSquareProject(id);
  if (!project) throw new RequestError(404, '应用不存在');

  if (action === 'report' && req.method === 'POST') {
    if (project.status !== 'approved') throw new RequestError(404, '应用不存在');
    const body = await readJsonBody(req);
    const reportCount = await incrementAppSquareReport(id);
    console.info('[app-square] report', {
      id,
      reason: String(body.reason || '').slice(0, 200),
      reportCount
    });
    sendJson(res, 200, { ok: true });
    return;
  }

  if (action) throw new RequestError(404, 'Not Found');

  if (req.method === 'GET') {
    if (
      project.status !== 'approved' &&
      !canManage(project, req, env)
    ) {
      throw new RequestError(404, '应用不存在或仍在审核中');
    }
    sendJson(res, 200, {
      project: isAdmin(req, env)
        ? adminProject(project)
        : detailProject(project)
    });
    return;
  }

  if (req.method === 'PATCH') {
    if (!isAdmin(req, env)) throw new RequestError(403, '没有审核权限');
    const body = await readJsonBody(req);
    const status = String(body.status || '');
    if (!['approved', 'rejected', 'pending'].includes(status)) {
      throw new RequestError(400, '审核状态无效');
    }
    const reviewNote = String(body.reviewNote || '').slice(0, 1000);
    const updated = await updateAppSquareProject(id, {
      status,
      reviewLabel:
        status === 'approved'
          ? '人工审核通过'
          : status === 'rejected'
            ? '人工审核拒绝'
            : '等待人工审核',
      reviewNote,
      updatedAt: new Date().toISOString(),
      publishedAt: status === 'approved' ? new Date().toISOString() : null
    });
    sendJson(res, 200, { project: adminProject(updated) });
    return;
  }

  if (req.method === 'DELETE') {
    if (!canManage(project, req, env)) throw new RequestError(403, '没有删除权限');
    await deleteAppSquareProject(id);
    sendJson(res, 200, { ok: true });
    return;
  }

  throw new RequestError(405, 'Method Not Allowed');
}

export async function handleAppSquareRequest(
  req,
  res,
  { env = process.env } = {}
) {
  const pathname = getRequestPath(req);
  const searchParams = getSearchParams(req);
  const relative = pathname.replace(/^\/api\/app-square\/?/, '');
  const parts = relative ? relative.split('/').filter(Boolean) : [];

  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  try {
    if (pathname === '/api/app-square/health') {
      sendJson(res, 200, {
        ok: true,
        service: 'cocopi-app-square',
        storage:
          env.APP_SQUARE_DATABASE_URL || env.DATABASE_URL
            ? 'postgres'
            : 'file',
        adminConfigured: isAdminConfigured(env)
      });
      return;
    }

    if (parts.length === 0) {
      if (req.method === 'GET') {
        const status = isAdmin(req, env)
          ? String(searchParams.get('status') || 'approved')
          : 'approved';
        if (!['approved', 'pending', 'rejected'].includes(status)) {
          throw new RequestError(400, '状态参数无效');
        }
        const projects = await listAppSquareProjects({ status, limit: 100 });
        sendJson(res, 200, {
          projects: projects.map(
            isAdmin(req, env) ? adminProject : summaryProject
          )
        });
        return;
      }
      if (req.method === 'POST') {
        await createProject(req, res, env);
        return;
      }
      throw new RequestError(405, 'Method Not Allowed');
    }

    if (parts[0] === 'admin' && parts[1] === 'queue') {
      if (!isAdminConfigured(env)) {
        throw new RequestError(
          503,
          '服务端尚未配置 APP_SQUARE_ADMIN_TOKEN'
        );
      }
      if (!isAdmin(req, env)) throw new RequestError(403, '没有审核权限');
      const status = String(searchParams.get('status') || 'pending');
      const projects = await listAppSquareProjects({ status, limit: 100 });
      sendJson(res, 200, { projects: projects.map(adminProject) });
      return;
    }

    await handleProjectItem(req, res, env, parts[0], parts[1]);
  } catch (error) {
    const statusCode =
      error instanceof RequestError ? error.statusCode : 500;
    if (statusCode >= 500) {
      console.error('[app-square] request failed', error);
    }
    sendJson(res, statusCode, {
      error:
        statusCode >= 500
          ? '应用广场服务暂时不可用'
          : error.message
    });
  }
}
