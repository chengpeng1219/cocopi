import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';

const DEFAULT_DATA_FILE = path.resolve('.data/app-square.json');
const databaseUrl =
  process.env.APP_SQUARE_DATABASE_URL || process.env.DATABASE_URL || '';
const dataFile = path.resolve(
  process.env.APP_SQUARE_DATA_FILE || DEFAULT_DATA_FILE
);

let pool;
let schemaReady;
let fileQueue = Promise.resolve();

function databasePool() {
  if (!databaseUrl) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl,
      ssl:
        process.env.APP_SQUARE_PGSSL === 'false'
          ? false
          : { rejectUnauthorized: false }
    });
  }
  return pool;
}

async function ensureDatabaseSchema() {
  const db = databasePool();
  if (!db) return;
  if (!schemaReady) {
    schemaReady = db.query(`
      CREATE TABLE IF NOT EXISTS app_square_projects (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        author TEXT NOT NULL,
        category TEXT NOT NULL,
        tags JSONB NOT NULL DEFAULT '[]'::jsonb,
        image TEXT NOT NULL DEFAULT '',
        blockly_xml TEXT NOT NULL DEFAULT '',
        code TEXT NOT NULL DEFAULT '',
        block_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        review_label TEXT NOT NULL DEFAULT '',
        review_note TEXT NOT NULL DEFAULT '',
        moderation_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
        owner_token_hash TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'anonymous',
        report_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL,
        published_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS app_square_status_published_idx
        ON app_square_projects (status, published_at DESC);
      CREATE INDEX IF NOT EXISTS app_square_content_hash_idx
        ON app_square_projects (content_hash);
    `);
  }
  await schemaReady;
}

function rowToProject(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    author: row.author,
    category: row.category,
    tags: Array.isArray(row.tags) ? row.tags : [],
    image: row.image,
    blocklyXml: row.blockly_xml,
    code: row.code,
    blockCount: Number(row.block_count || 0),
    status: row.status,
    reviewLabel: row.review_label,
    reviewNote: row.review_note,
    moderationFlags: Array.isArray(row.moderation_flags)
      ? row.moderation_flags
      : [],
    ownerTokenHash: row.owner_token_hash,
    contentHash: row.content_hash,
    source: row.source,
    reportCount: Number(row.report_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at
  };
}

async function readFileState() {
  try {
    const raw = await fs.readFile(dataFile, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      projects: Array.isArray(parsed.projects) ? parsed.projects : []
    };
  } catch (error) {
    if (error?.code === 'ENOENT') return { projects: [] };
    throw error;
  }
}

async function writeFileState(state) {
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  const temporary = `${dataFile}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600
  });
  await fs.rename(temporary, dataFile);
}

function withFileLock(task) {
  const result = fileQueue.then(task, task);
  fileQueue = result.catch(() => {});
  return result;
}

export async function createAppSquareProject(project) {
  await ensureDatabaseSchema();
  const db = databasePool();
  if (db) {
    const result = await db.query(
      `INSERT INTO app_square_projects (
        id, title, description, author, category, tags, image,
        blockly_xml, code, block_count, status, review_label, review_note,
        moderation_flags, owner_token_hash, content_hash, source,
        report_count, created_at, updated_at, published_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,
        $14::jsonb,$15,$16,$17,$18,$19,$20,$21
      ) RETURNING *`,
      [
        project.id,
        project.title,
        project.description,
        project.author,
        project.category,
        JSON.stringify(project.tags || []),
        project.image,
        project.blocklyXml,
        project.code,
        project.blockCount,
        project.status,
        project.reviewLabel,
        project.reviewNote,
        JSON.stringify(project.moderationFlags || []),
        project.ownerTokenHash,
        project.contentHash,
        project.source,
        project.reportCount || 0,
        project.createdAt,
        project.updatedAt,
        project.publishedAt || null
      ]
    );
    return rowToProject(result.rows[0]);
  }

  return withFileLock(async () => {
    const state = await readFileState();
    state.projects.unshift(project);
    state.projects = state.projects.slice(0, 5000);
    await writeFileState(state);
    return project;
  });
}

export async function listAppSquareProjects({
  status = 'approved',
  limit = 60
} = {}) {
  await ensureDatabaseSchema();
  const db = databasePool();
  if (db) {
    const result = await db.query(
      `SELECT * FROM app_square_projects
       WHERE status = $1
       ORDER BY COALESCE(published_at, created_at) DESC
       LIMIT $2`,
      [status, Math.min(Math.max(Number(limit) || 60, 1), 100)]
    );
    return result.rows.map(rowToProject);
  }

  const state = await readFileState();
  return state.projects
    .filter((project) => project.status === status)
    .sort(
      (a, b) =>
        new Date(b.publishedAt || b.createdAt).getTime() -
        new Date(a.publishedAt || a.createdAt).getTime()
    )
    .slice(0, Math.min(Math.max(Number(limit) || 60, 1), 100));
}

export async function getAppSquareProject(id) {
  await ensureDatabaseSchema();
  const db = databasePool();
  if (db) {
    const result = await db.query(
      'SELECT * FROM app_square_projects WHERE id = $1',
      [id]
    );
    return rowToProject(result.rows[0]);
  }
  const state = await readFileState();
  return state.projects.find((project) => project.id === id) || null;
}

export async function findAppSquareProjectByContentHash(contentHash) {
  await ensureDatabaseSchema();
  const db = databasePool();
  if (db) {
    const result = await db.query(
      `SELECT * FROM app_square_projects
       WHERE content_hash = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [contentHash]
    );
    return rowToProject(result.rows[0]);
  }
  const state = await readFileState();
  return (
    state.projects.find((project) => project.contentHash === contentHash) ||
    null
  );
}

export async function updateAppSquareProject(id, patch) {
  await ensureDatabaseSchema();
  const db = databasePool();
  if (db) {
    const result = await db.query(
      `UPDATE app_square_projects SET
        status = COALESCE($2, status),
        review_label = COALESCE($3, review_label),
        review_note = COALESCE($4, review_note),
        updated_at = $5,
        published_at = CASE WHEN $2 = 'approved' THEN $6 ELSE published_at END
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.status || null,
        patch.reviewLabel || null,
        patch.reviewNote || null,
        patch.updatedAt || new Date().toISOString(),
        patch.publishedAt || null
      ]
    );
    return rowToProject(result.rows[0]);
  }

  return withFileLock(async () => {
    const state = await readFileState();
    const index = state.projects.findIndex((project) => project.id === id);
    if (index < 0) return null;
    state.projects[index] = {
      ...state.projects[index],
      ...patch
    };
    await writeFileState(state);
    return state.projects[index];
  });
}

export async function deleteAppSquareProject(id) {
  await ensureDatabaseSchema();
  const db = databasePool();
  if (db) {
    const result = await db.query(
      'DELETE FROM app_square_projects WHERE id = $1 RETURNING id',
      [id]
    );
    return result.rowCount > 0;
  }

  return withFileLock(async () => {
    const state = await readFileState();
    const next = state.projects.filter((project) => project.id !== id);
    if (next.length === state.projects.length) return false;
    await writeFileState({ projects: next });
    return true;
  });
}

export async function incrementAppSquareReport(id) {
  await ensureDatabaseSchema();
  const db = databasePool();
  if (db) {
    const result = await db.query(
      `UPDATE app_square_projects
       SET report_count = report_count + 1, updated_at = $2
       WHERE id = $1
       RETURNING report_count`,
      [id, new Date().toISOString()]
    );
    return result.rows[0]?.report_count || 0;
  }

  return withFileLock(async () => {
    const state = await readFileState();
    const project = state.projects.find((item) => item.id === id);
    if (!project) return null;
    project.reportCount = Number(project.reportCount || 0) + 1;
    project.updatedAt = new Date().toISOString();
    await writeFileState(state);
    return project.reportCount;
  });
}
