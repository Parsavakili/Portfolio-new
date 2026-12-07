import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export interface AdminCredentialRow {
  id: number;
  username: string;
  normalized_username: string;
  password_hash: string;
  password_salt: string;
  token_version: number;
  created_at: string;
  updated_at: string;
}

export interface LoginAttemptRow {
  bucket: string;
  fail_count: number;
  locked_until: number;
  updated_at: number;
}

export interface SiteSettingsRow {
  id: string;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

export interface CmsItemRow {
  id: string;
  kind: string;
  is_public: number;
  deleted: number;
  sort_order: number;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

// On serverless platforms (e.g. Vercel), process.cwd() is read-only so use /tmp
const IS_READONLY_FS = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);
const DATA_DIR = IS_READONLY_FS
  ? path.resolve('/tmp', 'portfolio-data')
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'portfolio.db');

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_credentials (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL,
      normalized_username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS session_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      bucket TEXT PRIMARY KEY,
      fail_count INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      id TEXT PRIMARY KEY CHECK (id = 'main'),
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cms_items (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      is_public INTEGER NOT NULL DEFAULT 1,
      deleted INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 100,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      updated_by TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_cms_items_public
      ON cms_items (is_public, sort_order);
  `);

  dbInstance = db;
  return db;
}

export function getAdminCredential(): AdminCredentialRow | undefined {
  const db = getDb();
  return db
    .prepare('SELECT * FROM admin_credentials WHERE id = 1')
    .get() as AdminCredentialRow | undefined;
}

export function getSessionVersion(key: string): number {
  const db = getDb();
  const row = db
    .prepare('SELECT value FROM session_meta WHERE key = ?')
    .get(key) as { value: string } | undefined;
  if (!row) return 1;
  const parsed = Number.parseInt(row.value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function bumpSessionVersion(key: string): number {
  const db = getDb();
  const next = getSessionVersion(key) + 1;
  db.prepare(
    `INSERT INTO session_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, String(next));
  return next;
}
