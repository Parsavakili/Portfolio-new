import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';

// ============================================================================
// CONSTANTS & TYPES (Self-contained so Vercel Serverless needs zero .ts imports)
// ============================================================================

const AUTHORIZED_GOOGLE_ADMIN_EMAIL = 'parsa.vakili84@gmail.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0956530531';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

const COMMON_WEAK_SUBSTRINGS = [
  'password',
  'qwerty',
  '123456',
  'admin123',
  'letmein',
  'welcome',
];

const CMS_ITEM_KINDS = [
  'project',
  'experience',
  'workshop',
  'skillGroup',
  'education',
  'language',
  'certification',
  'kpi',
  'testimonial',
  'customSection',
] as const;

type CmsItemKind = (typeof CMS_ITEM_KINDS)[number];
type AuthMethod = 'manual' | 'google';

interface SessionPayload {
  sub: string;
  method: AuthMethod;
  tv: number;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  adminSession?: SessionPayload;
}

interface AdminCredentialRow {
  id: number;
  username: string;
  normalized_username: string;
  password_hash: string;
  password_salt: string;
  token_version: number;
  created_at: string;
  updated_at: string;
}

interface LoginAttemptRow {
  bucket: string;
  fail_count: number;
  locked_until: number;
  updated_at: number;
}

interface SiteSettingsRow {
  id: string;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

interface CmsItemRow {
  id: string;
  kind: string;
  is_public: number;
  deleted: number;
  sort_order: number;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

interface CmsItemRecord {
  id: string;
  kind: CmsItemKind;
  isPublic: boolean;
  deleted: boolean;
  sortOrder: number;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  metaEn: string;
  metaFa: string;
  extraEn: string;
  extraFa: string;
  bodyEn: string;
  bodyFa: string;
  bulletsEn: string[];
  bulletsFa: string[];
  tags: string[];
  imageUrl: string;
  linkUrl: string;
  badge: string;
  featured: boolean;
  isOverridden?: boolean;
}

// Signing secret: prefers SESSION_SECRET, then derives a stable HMAC key from
// ADMIN_USERNAME + ADMIN_PASSWORD (so Vercel serverless containers share the same
// key across cold starts), falling back to ephemeral random bytes.
function resolveSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envPass = process.env.ADMIN_PASSWORD;
  if (envUser && envPass) {
    return crypto
      .createHmac('sha256', 'pv-portfolio-session-key-v1')
      .update(`${envUser.toLowerCase()}:${envPass}`)
      .digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();

// ============================================================================
// STORAGE ADAPTER
// - Standard Node / AI Studio: Parameterized SQLite via better-sqlite3 (./data/portfolio.db)
// - Vercel / AWS Lambda Serverless: Pure-JS JSON store in /tmp (zero native binary crash)
// ============================================================================

interface StorageAdapter {
  getAdminCredential(): AdminCredentialRow | undefined;
  createAdminCredentialIfEmpty(
    username: string,
    normalizedUsername: string,
    hash: string,
    salt: string,
    nowIso: string
  ): boolean;
  updateAdminCredential(
    username: string,
    normalizedUsername: string,
    hash: string,
    salt: string,
    nowIso: string
  ): void;
  incrementAdminTokenVersion(nowIso: string): void;

  getSessionVersion(key: string): number;
  bumpSessionVersion(key: string): number;

  getLoginAttempt(bucket: string): LoginAttemptRow | undefined;
  upsertLoginAttempt(row: LoginAttemptRow): void;
  deleteLoginAttempt(bucket: string): void;

  getSiteSettings(): SiteSettingsRow | undefined;
  upsertSiteSettings(payloadJson: string, updatedAt: string, updatedBy: string): void;
  deleteSiteSettings(): void;

  listCmsItems(includePrivate: boolean): CmsItemRow[];
  upsertCmsItem(row: CmsItemRow): void;
  deleteCmsItem(id: string): void;
  clearAllCmsItems(): void;
}

interface JsonStoreShape {
  adminCredential: AdminCredentialRow | null;
  sessionMeta: Record<string, number>;
  loginAttempts: Record<string, LoginAttemptRow>;
  siteSettings: SiteSettingsRow | null;
  cmsItems: Record<string, CmsItemRow>;
}

function createJsonFileStore(filePath: string): StorageAdapter {
  let cache: JsonStoreShape | null = null;

  function load(): JsonStoreShape {
    if (cache) return cache;
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(
          fs.readFileSync(filePath, 'utf8')
        ) as Partial<JsonStoreShape>;
        cache = {
          adminCredential: parsed.adminCredential ?? null,
          sessionMeta: parsed.sessionMeta ?? {},
          loginAttempts: parsed.loginAttempts ?? {},
          siteSettings: parsed.siteSettings ?? null,
          cmsItems: parsed.cmsItems ?? {},
        };
        return cache;
      }
    } catch {
      // Fallback to fresh store
    }
    cache = {
      adminCredential: null,
      sessionMeta: {},
      loginAttempts: {},
      siteSettings: null,
      cmsItems: {},
    };
    return cache;
  }

  function persist(state: JsonStoreShape): void {
    cache = state;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(state), 'utf8');
    } catch {
      // Keep in-memory state if /tmp write fails
    }
  }

  return {
    getAdminCredential() {
      return load().adminCredential ?? undefined;
    },
    createAdminCredentialIfEmpty(username, normalizedUsername, hash, salt, nowIso) {
      const state = load();
      if (state.adminCredential) return false;
      state.adminCredential = {
        id: 1,
        username,
        normalized_username: normalizedUsername,
        password_hash: hash,
        password_salt: salt,
        token_version: 1,
        created_at: nowIso,
        updated_at: nowIso,
      };
      persist(state);
      return true;
    },
    updateAdminCredential(username, normalizedUsername, hash, salt, nowIso) {
      const state = load();
      if (!state.adminCredential) return;
      state.adminCredential = {
        ...state.adminCredential,
        username,
        normalized_username: normalizedUsername,
        password_hash: hash,
        password_salt: salt,
        token_version: state.adminCredential.token_version + 1,
        updated_at: nowIso,
      };
      persist(state);
    },
    incrementAdminTokenVersion(nowIso) {
      const state = load();
      if (!state.adminCredential) return;
      state.adminCredential.token_version += 1;
      state.adminCredential.updated_at = nowIso;
      persist(state);
    },
    getSessionVersion(key) {
      const val = load().sessionMeta[key];
      return typeof val === 'number' && val > 0 ? val : 1;
    },
    bumpSessionVersion(key) {
      const state = load();
      const next = (state.sessionMeta[key] ?? 1) + 1;
      state.sessionMeta[key] = next;
      persist(state);
      return next;
    },
    getLoginAttempt(bucket) {
      return load().loginAttempts[bucket];
    },
    upsertLoginAttempt(row) {
      const state = load();
      state.loginAttempts[row.bucket] = row;
      persist(state);
    },
    deleteLoginAttempt(bucket) {
      const state = load();
      delete state.loginAttempts[bucket];
      persist(state);
    },
    getSiteSettings() {
      return load().siteSettings ?? undefined;
    },
    upsertSiteSettings(payloadJson, updatedAt, updatedBy) {
      const state = load();
      state.siteSettings = {
        id: 'main',
        payload_json: payloadJson,
        updated_at: updatedAt,
        updated_by: updatedBy,
      };
      persist(state);
    },
    deleteSiteSettings() {
      const state = load();
      state.siteSettings = null;
      persist(state);
    },
    listCmsItems(includePrivate) {
      const all = Object.values(load().cmsItems);
      const filtered = includePrivate
        ? all
        : all.filter((row) => row.is_public === 1);
      filtered.sort(
        (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
      );
      return filtered.slice(0, includePrivate ? 200 : 150);
    },
    upsertCmsItem(row) {
      const state = load();
      state.cmsItems[row.id] = row;
      persist(state);
    },
    deleteCmsItem(id) {
      const state = load();
      delete state.cmsItems[id];
      persist(state);
    },
    clearAllCmsItems() {
      const state = load();
      state.cmsItems = {};
      persist(state);
    },
  };
}

interface SqliteStatement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  pragma(sql: string): unknown;
  exec(sql: string): unknown;
  prepare(sql: string): SqliteStatement;
  transaction<T extends (...args: never[]) => unknown>(fn: T): T;
}

function tryCreateSqliteStore(): StorageAdapter | null {
  // Never attempt native C++ SQLite bindings inside Vercel / Lambda serverless
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return null;
  }

  try {
    const req = createRequire(path.resolve(process.cwd(), 'package.json'));
    const modName = ['better', 'sqlite3'].join('-');
    const DatabaseCtor = req(modName) as new (dbPath: string) => SqliteDatabase;

    const dataDir = path.resolve(process.cwd(), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new DatabaseCtor(path.resolve(dataDir, 'portfolio.db'));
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

    return {
      getAdminCredential() {
        return db
          .prepare('SELECT * FROM admin_credentials WHERE id = 1')
          .get() as AdminCredentialRow | undefined;
      },
      createAdminCredentialIfEmpty(username, normalizedUsername, hash, salt, nowIso) {
        return db.transaction(() => {
          const existing = db
            .prepare('SELECT id FROM admin_credentials WHERE id = 1')
            .get();
          if (existing) return false;
          db.prepare(
            `INSERT INTO admin_credentials
              (id, username, normalized_username, password_hash, password_salt, token_version, created_at, updated_at)
             VALUES (1, ?, ?, ?, ?, 1, ?, ?)`
          ).run(username, normalizedUsername, hash, salt, nowIso, nowIso);
          return true;
        })() as boolean;
      },
      updateAdminCredential(username, normalizedUsername, hash, salt, nowIso) {
        db.prepare(
          `UPDATE admin_credentials
           SET username = ?,
               normalized_username = ?,
               password_hash = ?,
               password_salt = ?,
               token_version = token_version + 1,
               updated_at = ?
           WHERE id = 1`
        ).run(username, normalizedUsername, hash, salt, nowIso);
      },
      incrementAdminTokenVersion(nowIso) {
        db.prepare(
          'UPDATE admin_credentials SET token_version = token_version + 1, updated_at = ? WHERE id = 1'
        ).run(nowIso);
      },
      getSessionVersion(key) {
        const row = db
          .prepare('SELECT value FROM session_meta WHERE key = ?')
          .get(key) as { value: string } | undefined;
        if (!row) return 1;
        const parsed = Number.parseInt(row.value, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
      },
      bumpSessionVersion(key) {
        const current = this.getSessionVersion(key);
        const next = current + 1;
        db.prepare(
          `INSERT INTO session_meta (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        ).run(key, String(next));
        return next;
      },
      getLoginAttempt(bucket) {
        return db
          .prepare('SELECT * FROM login_attempts WHERE bucket = ?')
          .get(bucket) as LoginAttemptRow | undefined;
      },
      upsertLoginAttempt(row) {
        db.prepare(
          `INSERT INTO login_attempts (bucket, fail_count, locked_until, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(bucket) DO UPDATE SET
             fail_count = excluded.fail_count,
             locked_until = excluded.locked_until,
             updated_at = excluded.updated_at`
        ).run(row.bucket, row.fail_count, row.locked_until, row.updated_at);
      },
      deleteLoginAttempt(bucket) {
        db.prepare('DELETE FROM login_attempts WHERE bucket = ?').run(bucket);
      },
      getSiteSettings() {
        return db
          .prepare("SELECT * FROM site_settings WHERE id = 'main'")
          .get() as SiteSettingsRow | undefined;
      },
      upsertSiteSettings(payloadJson, updatedAt, updatedBy) {
        db.prepare(
          `INSERT INTO site_settings (id, payload_json, updated_at, updated_by)
           VALUES ('main', ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at,
             updated_by = excluded.updated_by`
        ).run(payloadJson, updatedAt, updatedBy);
      },
      deleteSiteSettings() {
        db.prepare("DELETE FROM site_settings WHERE id = 'main'").run();
      },
      listCmsItems(includePrivate) {
        return (
          includePrivate
            ? db
                .prepare(
                  'SELECT * FROM cms_items ORDER BY sort_order ASC, id ASC LIMIT 200'
                )
                .all()
            : db
                .prepare(
                  'SELECT * FROM cms_items WHERE is_public = 1 ORDER BY sort_order ASC, id ASC LIMIT 150'
                )
                .all()
        ) as CmsItemRow[];
      },
      upsertCmsItem(row) {
        db.prepare(
          `INSERT INTO cms_items (id, kind, is_public, deleted, sort_order, payload_json, updated_at, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             kind = excluded.kind,
             is_public = excluded.is_public,
             deleted = excluded.deleted,
             sort_order = excluded.sort_order,
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at,
             updated_by = excluded.updated_by`
        ).run(
          row.id,
          row.kind,
          row.is_public,
          row.deleted,
          row.sort_order,
          row.payload_json,
          row.updated_at,
          row.updated_by
        );
      },
      deleteCmsItem(id) {
        db.prepare('DELETE FROM cms_items WHERE id = ?').run(id);
      },
      clearAllCmsItems() {
        db.prepare('DELETE FROM cms_items').run();
      },
    };
  } catch {
    return null;
  }
}

let storageInstance: StorageAdapter | null = null;

function getStore(): StorageAdapter {
  if (storageInstance) return storageInstance;
  const sqlite = tryCreateSqliteStore();
  if (sqlite) {
    storageInstance = sqlite;
    return sqlite;
  }
  storageInstance = createJsonFileStore(
    path.resolve('/tmp', 'portfolio-data', 'store.json')
  );
  return storageInstance;
}

// ============================================================================
// CRYPTO & PASSWORD POLICY HELPERS
// ============================================================================

function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

function isStrongPassword(password: string, username: string): boolean {
  if (password.length < 12 || password.length > 128) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/[a-z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  if (!/[^A-Za-z0-9\s]/.test(password)) return false;
  if (password.trim().length === 0) return false;
  const lower = password.toLowerCase();
  const normUser = normalizeUsername(username);
  if (normUser.length >= 3 && lower.includes(normUser)) return false;
  if (COMMON_WEAK_SUBSTRINGS.some((s) => lower.includes(s))) return false;
  return true;
}

function hashPassword(
  password: string,
  salt = crypto.randomBytes(16).toString('hex')
): { hash: string; salt: string } {
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return { hash: derived.toString('hex'), salt };
}

function verifyPasswordHash(
  password: string,
  expectedHashHex: string,
  salt: string
): boolean {
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getEnvOverrideCredentials(): {
  username: string;
  password: string;
} | null {
  const username = process.env.ADMIN_USERNAME?.trim() ?? '';
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (username.length > 0 && password.length > 0) {
    return { username, password };
  }
  return null;
}

function getActiveTokenVersion(method: AuthMethod): number {
  const store = getStore();
  if (method === 'google') return store.getSessionVersion('google_tv');
  if (getEnvOverrideCredentials()) return store.getSessionVersion('env_tv');
  const cred = store.getAdminCredential();
  return cred ? cred.token_version : 1;
}

function issueSessionToken(sub: string, method: AuthMethod): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub,
    method,
    tv: getActiveTokenVersion(method),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyBearerToken(authHeader: string | undefined): SessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigA = Buffer.from(providedSig, 'utf8');
  const sigB = Buffer.from(expectedSig, 'utf8');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      (parsed.method !== 'manual' && parsed.method !== 'google') ||
      typeof parsed.tv !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    const now = Math.floor(Date.now() / 1000);
    if (parsed.exp <= now) return null;
    if (parsed.tv !== getActiveTokenVersion(parsed.method)) return null;
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

function getAuthStatus(session: SessionPayload | null) {
  const envCreds = getEnvOverrideCredentials();
  const dbCred = getStore().getAdminCredential();
  const envOverrideActive = Boolean(envCreds);
  const needsSetup = !envOverrideActive && !dbCred;

  return {
    needsSetup,
    envOverrideActive,
    authenticated: Boolean(session),
    method: session?.method ?? null,
    identity: session?.sub ?? null,
    username: session ? (envCreds?.username ?? dbCred?.username ?? null) : null,
    googleEmail: AUTHORIZED_GOOGLE_ADMIN_EMAIL,
  };
}

// ============================================================================
// ZERO-DEPENDENCY FIREBASE ID TOKEN VERIFICATION (Google Public X.509 Certs)
// ============================================================================

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null =
  null;

function getFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
      };
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        return parsed.projectId;
      }
    }
  } catch {
    // Fallback to configured project ID
  }
  return DEFAULT_FIREBASE_PROJECT_ID;
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Could not fetch Google signing certificates.');
  }
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number.parseInt(maxAgeMatch[1], 10) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  cachedGoogleCerts = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

async function verifyFirebaseGoogleIdToken(
  idToken: string
): Promise<
  | { ok: true; token: string; email: string }
  | { ok: false; status: number; error: string }
> {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 8192) {
    return { ok: false, status: 400, error: 'Missing Google ID token.' };
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed Google ID token.' };
  }
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8')
    ) as { alg?: string; kid?: string };
    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, status: 401, error: 'Unsupported token algorithm.' };
    }

    const projectId = getFirebaseProjectId();
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300
    ) {
      return { ok: false, status: 401, error: 'Google token claims invalid or expired.' };
    }

    const certs = await fetchGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) {
      return { ok: false, status: 401, error: 'Unknown Google signing key.' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) {
      return { ok: false, status: 401, error: 'Invalid Google token signature.' };
    }

    const email = payload.email?.trim().toLowerCase() ?? '';
    if (!payload.email_verified || email !== AUTHORIZED_GOOGLE_ADMIN_EMAIL) {
      return {
        ok: false,
        status: 403,
        error: `Google account (${email || 'unknown'}) is not authorized for admin access.`,
      };
    }

    const token = issueSessionToken(email, 'google');
    return { ok: true, token, email };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Could not verify Google sign-in token. Please try signing in again.',
    };
  }
}

// ============================================================================
// BRUTE-FORCE RATE LIMITING
// ============================================================================

function getBuckets(clientIp: string, username: string): string[] {
  const safeIp = clientIp.slice(0, 96) || 'unknown';
  const normUser = normalizeUsername(username).slice(0, 64) || 'empty';
  return [`ip:${safeIp}`, `ip_user:${safeIp}:${normUser}`];
}

function checkLoginLockout(clientIp: string, username: string) {
  const store = getStore();
  const now = Date.now();
  let maxLockedUntil = 0;
  for (const bucket of getBuckets(clientIp, username)) {
    const row = store.getLoginAttempt(bucket);
    if (row && row.locked_until > now && row.locked_until > maxLockedUntil) {
      maxLockedUntil = row.locked_until;
    }
  }
  if (maxLockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
    };
  }
  return { locked: false, retryAfterSeconds: 0 };
}

function recordFailedLogin(clientIp: string, username: string) {
  const store = getStore();
  const now = Date.now();
  let highestFailCount = 0;
  let maxLockedUntil = 0;

  for (const bucket of getBuckets(clientIp, username)) {
    const existing = store.getLoginAttempt(bucket);
    const expired =
      !existing ||
      (existing.locked_until > 0 && existing.locked_until <= now) ||
      now - existing.updated_at > 30 * 60 * 1000;
    const nextCount = expired ? 1 : existing.fail_count + 1;
    const lockedUntil =
      nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_DURATION_MS : 0;

    store.upsertLoginAttempt({
      bucket,
      fail_count: nextCount,
      locked_until: lockedUntil,
      updated_at: now,
    });
    if (nextCount > highestFailCount) highestFailCount = nextCount;
    if (lockedUntil > maxLockedUntil) maxLockedUntil = lockedUntil;
  }

  if (maxLockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
      attemptsRemaining: 0,
    };
  }
  return {
    locked: false,
    retryAfterSeconds: 0,
    attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - highestFailCount),
  };
}

function clearLoginAttempts(clientIp: string, username: string): void {
  const store = getStore();
  for (const bucket of getBuckets(clientIp, username)) {
    store.deleteLoginAttempt(bucket);
  }
}

// ============================================================================
// SANITIZERS
// ============================================================================

function isSafeUrlValue(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

function clampString(
  val: unknown,
  fallback: string,
  minLen: number,
  maxLen: number
): string {
  const str = typeof val === 'string' ? val.trim() : fallback;
  const sliced = str.slice(0, maxLen);
  return sliced.length < minLen ? fallback.slice(0, maxLen) : sliced;
}

function clampSafeUrl(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, maxLen);
  return isSafeUrlValue(trimmed) ? trimmed : '';
}

function clampBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
}

function clampList(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, maxItemLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

function sanitizeIncomingSettings(raw: Record<string, unknown>): Record<string, unknown> {
  const hiddenRaw = Array.isArray(raw.hiddenProjectIds) ? raw.hiddenProjectIds : [];
  const hiddenProjectIds = Array.from(
    new Set(
      hiddenRaw
        .filter((x): x is string => typeof x === 'string')
        .map((s) => s.trim())
        .filter((s) => VALID_PROJECT_ID_RE.test(s))
    )
  ).slice(0, 20);

  const rawAccent =
    typeof raw.accentColor === 'string' ? raw.accentColor.trim() : '#00E5FF';
  const accentColor = VALID_HEX_COLOR_RE.test(rawAccent)
    ? rawAccent.toUpperCase()
    : '#00E5FF';

  return {
    nameEn: clampString(raw.nameEn, 'Parsa Vakili', 1, 120),
    nameFa: clampString(raw.nameFa, 'پارسا وکیلی', 1, 120),
    shortMark: clampString(raw.shortMark, 'PV', 1, 8),
    headlineEn: clampString(raw.headlineEn, 'Embedded Systems & Hardware Developer', 1, 240),
    headlineFa: clampString(raw.headlineFa, 'توسعه‌دهنده سیستم‌های نهفته و سخت‌افزار', 1, 240),
    summaryEn: clampString(raw.summaryEn, '', 0, 1600),
    summaryFa: clampString(raw.summaryFa, '', 0, 1600),
    locationEn: clampString(raw.locationEn, 'Tehran, Iran', 1, 120),
    locationFa: clampString(raw.locationFa, 'تهران، ایران', 1, 120),
    profileImageUrl: clampSafeUrl(raw.profileImageUrl, 500),
    announcementEn: clampString(raw.announcementEn, '', 0, 240),
    announcementFa: clampString(raw.announcementFa, '', 0, 240),
    showAnnouncement: clampBool(raw.showAnnouncement, false),
    footerCopyrightEn: clampString(raw.footerCopyrightEn, '', 0, 200),
    footerCopyrightFa: clampString(raw.footerCopyrightFa, '', 0, 200),
    email: clampString(raw.email, 'parsa.vakili84@gmail.com', 3, 160),
    phone: clampString(raw.phone, '+989371419130', 5, 40),
    phoneDisplay: clampString(raw.phoneDisplay, '+98 937 141 9130', 5, 40),
    telegram: clampSafeUrl(raw.telegram, 240),
    telegramDisplay: clampString(raw.telegramDisplay, '', 0, 80),
    instagram: clampSafeUrl(raw.instagram, 240),
    instagramDisplay: clampString(raw.instagramDisplay, '', 0, 80),
    linkedin: clampSafeUrl(raw.linkedin, 240),
    github: clampSafeUrl(raw.github, 240),
    githubDisplay: clampString(raw.githubDisplay, '', 0, 120),
    website: clampSafeUrl(raw.website, 240),
    cvUrl: clampSafeUrl(raw.cvUrl, 300),
    defaultLanguage:
      raw.defaultLanguage === 'en' || raw.defaultLanguage === 'fa'
        ? raw.defaultLanguage
        : 'en',
    defaultViewMode:
      raw.defaultViewMode === 'space' || raw.defaultViewMode === 'classic'
        ? raw.defaultViewMode
        : 'space',
    defaultTheme:
      raw.defaultTheme === 'dark' || raw.defaultTheme === 'light'
        ? raw.defaultTheme
        : 'dark',
    accentColor,
    pcbBackgroundIntensity: clampNum(raw.pcbBackgroundIntensity, 1.0, 0.1, 1.5),
    starfieldOpacity: clampNum(raw.starfieldOpacity, 1.0, 0.1, 1.5),
    autoOrbitSpeed: clampNum(raw.autoOrbitSpeed, 1.0, 0.0, 2.0),
    showOnboardingGuide: clampBool(raw.showOnboardingGuide, true),
    showProjects: clampBool(raw.showProjects, true),
    showExperience: clampBool(raw.showExperience, true),
    showWorkshops: clampBool(raw.showWorkshops, true),
    showSkillsEdu: clampBool(raw.showSkillsEdu, true),
    showCertifications: clampBool(raw.showCertifications, true),
    showTestimonials: clampBool(raw.showTestimonials, true),
    showContact: clampBool(raw.showContact, true),
    showCustomSections: clampBool(raw.showCustomSections, true),
    hiddenProjectIds,
  };
}

function sanitizeIncomingCms(raw: Record<string, unknown>): Omit<CmsItemRecord, 'id' | 'isOverridden'> {
  const kindRaw = typeof raw.kind === 'string' ? raw.kind : 'customSection';
  const kind: CmsItemKind = (CMS_ITEM_KINDS as readonly string[]).includes(kindRaw)
    ? (kindRaw as CmsItemKind)
    : 'customSection';
  const sortRaw =
    typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
      ? raw.sortOrder
      : 100;

  return {
    kind,
    isPublic: typeof raw.isPublic === 'boolean' ? raw.isPublic : true,
    deleted: typeof raw.deleted === 'boolean' ? raw.deleted : false,
    sortOrder: Math.round(Math.min(10000, Math.max(0, sortRaw))),
    titleEn: clampString(raw.titleEn, '', 0, 200),
    titleFa: clampString(raw.titleFa, '', 0, 200),
    subtitleEn: clampString(raw.subtitleEn, '', 0, 240),
    subtitleFa: clampString(raw.subtitleFa, '', 0, 240),
    metaEn: clampString(raw.metaEn, '', 0, 200),
    metaFa: clampString(raw.metaFa, '', 0, 200),
    extraEn: clampString(raw.extraEn, '', 0, 240),
    extraFa: clampString(raw.extraFa, '', 0, 240),
    bodyEn: clampString(raw.bodyEn, '', 0, 3200),
    bodyFa: clampString(raw.bodyFa, '', 0, 3200),
    bulletsEn: clampList(raw.bulletsEn, 25, 400),
    bulletsFa: clampList(raw.bulletsFa, 25, 400),
    tags: clampList(raw.tags, 25, 80),
    imageUrl: clampSafeUrl(raw.imageUrl, 500),
    linkUrl: clampSafeUrl(raw.linkUrl, 500),
    badge: clampString(raw.badge, '', 0, 120),
    featured: typeof raw.featured === 'boolean' ? raw.featured : false,
  };
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim() || req.ip || 'unknown';
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const session = verifyBearerToken(req.headers.authorization);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.adminSession = session;
  next();
}

function rowToCmsRecord(row: CmsItemRow): CmsItemRecord {
  const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
  const clean = sanitizeIncomingCms({
    ...parsed,
    kind: row.kind,
    isPublic: row.is_public === 1,
    deleted: row.deleted === 1,
    sortOrder: row.sort_order,
  });
  return { id: row.id, ...clean, isOverridden: true };
}

// ============================================================================
// EXPRESS API APPLICATION FACTORY
// ============================================================================

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Auth status
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const session = verifyBearerToken(req.headers.authorization);
    res.json(getAuthStatus(session));
  });

  // First-run master admin claim
  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (getEnvOverrideCredentials()) {
      res.status(409).json({
        error: 'Admin credentials are managed by server environment variables.',
      });
      return;
    }
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({
        error:
          'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (!isStrongPassword(password, username)) {
      res.status(400).json({
        error:
          'Password must be at least 12 characters with uppercase, lowercase, number, symbol, and no weak patterns.',
      });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const created = getStore().createAdminCredentialIfEmpty(
      username,
      normalizeUsername(username),
      hash,
      salt,
      new Date().toISOString()
    );
    if (!created) {
      res.status(409).json({
        error: 'Admin account is already initialized. Please sign in instead.',
      });
      return;
    }

    const token = issueSessionToken(username, 'manual');
    res.status(201).json({
      token,
      method: 'manual',
      identity: username,
      status: getAuthStatus(verifyBearerToken(`Bearer ${token}`)),
    });
  });

  // Manual strong login
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const clientIp = getClientIp(req);

    const lockCheck = checkLoginLockout(clientIp, username);
    if (lockCheck.locked) {
      res.status(429).json({
        error: 'Too many failed sign-in attempts. Please wait before trying again.',
        locked: true,
        retryAfterSeconds: lockCheck.retryAfterSeconds,
        attemptsRemaining: 0,
      });
      return;
    }

    const envCreds = getEnvOverrideCredentials();
    if (envCreds) {
      const userMatch = timingSafeStringEqual(
        normalizeUsername(username),
        normalizeUsername(envCreds.username)
      );
      const passMatch = timingSafeStringEqual(password, envCreds.password);
      if (userMatch && passMatch) {
        clearLoginAttempts(clientIp, username);
        const token = issueSessionToken(envCreds.username, 'manual');
        res.json({
          token,
          method: 'manual',
          identity: envCreds.username,
          status: getAuthStatus(verifyBearerToken(`Bearer ${token}`)),
        });
        return;
      }
      const fail = recordFailedLogin(clientIp, username);
      res.status(fail.locked ? 429 : 401).json({
        error: fail.locked
          ? 'Account temporarily locked due to too many failed attempts.'
          : 'Invalid username or password.',
        locked: fail.locked,
        retryAfterSeconds: fail.retryAfterSeconds,
        attemptsRemaining: fail.attemptsRemaining,
      });
      return;
    }

    const dbCred = getStore().getAdminCredential();
    if (!dbCred) {
      res.status(412).json({
        error: 'Admin setup is not complete yet. Create your master admin account first.',
        locked: false,
        retryAfterSeconds: 0,
      });
      return;
    }

    const userMatch = timingSafeStringEqual(
      normalizeUsername(username),
      dbCred.normalized_username
    );
    const passMatch = verifyPasswordHash(
      password,
      dbCred.password_hash,
      dbCred.password_salt
    );
    if (userMatch && passMatch) {
      clearLoginAttempts(clientIp, username);
      const token = issueSessionToken(dbCred.username, 'manual');
      res.json({
        token,
        method: 'manual',
        identity: dbCred.username,
        status: getAuthStatus(verifyBearerToken(`Bearer ${token}`)),
      });
      return;
    }

    const fail = recordFailedLogin(clientIp, username);
    res.status(fail.locked ? 429 : 401).json({
      error: fail.locked
        ? 'Account temporarily locked due to too many failed attempts.'
        : 'Invalid username or password.',
      locked: fail.locked,
      retryAfterSeconds: fail.retryAfterSeconds,
      attemptsRemaining: fail.attemptsRemaining,
    });
  });

  // Google normal login (verifies Firebase ID token via Google public X.509 certs)
  app.post('/api/auth/google', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { idToken?: unknown };
    const idToken = typeof body.idToken === 'string' ? body.idToken : '';
    const result = await verifyFirebaseGoogleIdToken(idToken);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      token: result.token,
      method: 'google',
      identity: result.email,
      status: getAuthStatus(verifyBearerToken(`Bearer ${result.token}`)),
    });
  });

  // Update manual credentials
  app.put(
    '/api/auth/credentials',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      if (getEnvOverrideCredentials()) {
        res.status(409).json({
          error:
            'Credentials are controlled by ADMIN_USERNAME / ADMIN_PASSWORD environment variables.',
        });
        return;
      }
      const store = getStore();
      const dbCred = store.getAdminCredential();
      if (!dbCred) {
        res.status(404).json({
          error: 'No manual admin account exists yet. Complete initial setup first.',
        });
        return;
      }

      const body = (req.body ?? {}) as {
        currentPassword?: unknown;
        newUsername?: unknown;
        newPassword?: unknown;
      };
      const currentPassword =
        typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newUsername =
        typeof body.newUsername === 'string' ? body.newUsername.trim() : '';
      const newPassword =
        typeof body.newPassword === 'string' ? body.newPassword : '';

      if (
        !currentPassword ||
        !verifyPasswordHash(
          currentPassword,
          dbCred.password_hash,
          dbCred.password_salt
        )
      ) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const targetUsername = newUsername || dbCred.username;
      if (!USERNAME_RE.test(targetUsername)) {
        res.status(400).json({
          error:
            'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.',
        });
        return;
      }

      let nextHash = dbCred.password_hash;
      let nextSalt = dbCred.password_salt;
      if (newPassword) {
        if (!isStrongPassword(newPassword, targetUsername)) {
          res.status(400).json({
            error:
              'New password must be at least 12 characters with uppercase, lowercase, number, symbol, and no weak patterns.',
          });
          return;
        }
        const hashed = hashPassword(newPassword);
        nextHash = hashed.hash;
        nextSalt = hashed.salt;
      }

      store.updateAdminCredential(
        targetUsername,
        normalizeUsername(targetUsername),
        nextHash,
        nextSalt,
        new Date().toISOString()
      );

      const session = req.adminSession!;
      const nextToken = issueSessionToken(
        session.method === 'manual' ? targetUsername : session.sub,
        session.method
      );
      res.json({
        token: nextToken,
        username: targetUsername,
        status: getAuthStatus(verifyBearerToken(`Bearer ${nextToken}`)),
      });
    }
  );

  // Logout (revokes server token version)
  app.post(
    '/api/auth/logout',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const session = req.adminSession!;
      const store = getStore();
      if (session.method === 'google') {
        store.bumpSessionVersion('google_tv');
      } else if (getEnvOverrideCredentials()) {
        store.bumpSessionVersion('env_tv');
      } else {
        store.incrementAdminTokenVersion(new Date().toISOString());
      }
      res.json({ ok: true });
    }
  );

  // Site settings
  app.get('/api/settings', (_req: Request, res: Response) => {
    const row = getStore().getSiteSettings();
    if (!row) {
      res.json({ exists: false, settings: null, updatedAt: null });
      return;
    }
    try {
      const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
      res.json({
        exists: true,
        settings: sanitizeIncomingSettings(parsed),
        updatedAt: row.updated_at,
      });
    } catch {
      res.json({ exists: false, settings: null, updatedAt: null });
    }
  });

  app.put(
    '/api/settings',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const raw = (req.body ?? {}) as Record<string, unknown>;
      const sanitized = sanitizeIncomingSettings(raw);
      const updatedAt = new Date().toISOString();
      getStore().upsertSiteSettings(
        JSON.stringify(sanitized),
        updatedAt,
        req.adminSession!.sub
      );
      res.json({ settings: sanitized, updatedAt });
    }
  );

  app.delete(
    '/api/settings',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      getStore().deleteSiteSettings();
      res.json({ ok: true });
    }
  );

  // CMS items
  app.get('/api/cms', (req: Request, res: Response) => {
    const session = verifyBearerToken(req.headers.authorization);
    const rows = getStore().listCmsItems(Boolean(session));
    const items: Record<string, CmsItemRecord> = {};
    for (const row of rows) {
      try {
        items[row.id] = rowToCmsRecord(row);
      } catch {
        // Skip malformed row
      }
    }
    res.json({ items });
  });

  app.put(
    '/api/cms/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '');
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: `Invalid item ID: ${id}` });
        return;
      }
      const clean = sanitizeIncomingCms((req.body ?? {}) as Record<string, unknown>);
      getStore().upsertCmsItem({
        id,
        kind: clean.kind,
        is_public: clean.isPublic ? 1 : 0,
        deleted: clean.deleted ? 1 : 0,
        sort_order: clean.sortOrder,
        payload_json: JSON.stringify(clean),
        updated_at: new Date().toISOString(),
        updated_by: req.adminSession!.sub,
      });
      res.json({ item: { id, ...clean, isOverridden: true } });
    }
  );

  app.delete(
    '/api/cms/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '');
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: `Invalid item ID: ${id}` });
        return;
      }
      getStore().deleteCmsItem(id);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/cms/reorder',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body ?? {}) as { items?: Array<Record<string, unknown>> };
      if (!Array.isArray(body.items) || body.items.length === 0) {
        res.status(400).json({ error: 'Items array is required.' });
        return;
      }
      const store = getStore();
      const updatedAt = new Date().toISOString();
      const updatedBy = req.adminSession!.sub;
      const saved: CmsItemRecord[] = [];
      for (const entry of body.items.slice(0, 10)) {
        const id = typeof entry.id === 'string' ? entry.id : '';
        if (!VALID_DOC_ID_RE.test(id)) continue;
        const clean = sanitizeIncomingCms(entry);
        store.upsertCmsItem({
          id,
          kind: clean.kind,
          is_public: clean.isPublic ? 1 : 0,
          deleted: clean.deleted ? 1 : 0,
          sort_order: clean.sortOrder,
          payload_json: JSON.stringify(clean),
          updated_at: updatedAt,
          updated_by: updatedBy,
        });
        saved.push({ id, ...clean, isOverridden: true });
      }
      res.json({ items: saved });
    }
  );

  app.post(
    '/api/cms/reset',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      getStore().clearAllCmsItems();
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/backup/import',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body ?? {}) as {
        settings?: Record<string, unknown>;
        cmsItems?: Array<Record<string, unknown>>;
      };
      const store = getStore();
      const updatedAt = new Date().toISOString();
      const updatedBy = req.adminSession!.sub;

      let nextSettings: Record<string, unknown> | null = null;
      const importedItems: Record<string, CmsItemRecord> = {};

      if (body.settings && typeof body.settings === 'object') {
        nextSettings = sanitizeIncomingSettings(body.settings);
        store.upsertSiteSettings(JSON.stringify(nextSettings), updatedAt, updatedBy);
      }

      if (Array.isArray(body.cmsItems)) {
        for (const rawItem of body.cmsItems.slice(0, 180)) {
          if (!rawItem || typeof rawItem.id !== 'string') continue;
          if (!VALID_DOC_ID_RE.test(rawItem.id)) continue;
          const clean = sanitizeIncomingCms(rawItem);
          store.upsertCmsItem({
            id: rawItem.id,
            kind: clean.kind,
            is_public: clean.isPublic ? 1 : 0,
            deleted: clean.deleted ? 1 : 0,
            sort_order: clean.sortOrder,
            payload_json: JSON.stringify(clean),
            updated_at: updatedAt,
            updated_by: updatedBy,
          });
          importedItems[rawItem.id] = {
            id: rawItem.id,
            ...clean,
            isOverridden: true,
          };
        }
      }

      res.json({ settings: nextSettings, cmsItems: importedItems, updatedAt });
    }
  );

  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const message =
        err instanceof Error ? err.message : 'Internal server error.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  );

  return app;
}

const vercelApp = createApiApp();

export default function handler(req: Request, res: Response): void {
  vercelApp(req, res);
}
