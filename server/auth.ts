import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  bumpSessionVersion,
  getAdminCredential,
  getDb,
  getSessionVersion,
  type LoginAttemptRow,
} from './db.ts';
import {
  evaluatePasswordStrength,
  isValidUsername,
  normalizeUsername,
} from '../src/utils/passwordPolicy.ts';

export const AUTHORIZED_GOOGLE_ADMIN_EMAIL = 'parsa.vakili84@gmail.com';
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
export const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

export type AuthMethod = 'manual' | 'google';

export interface SessionPayload {
  sub: string;
  method: AuthMethod;
  tv: number;
  iat: number;
  exp: number;
}

export interface AuthStatusInfo {
  needsSetup: boolean;
  envOverrideActive: boolean;
  authenticated: boolean;
  method: AuthMethod | null;
  identity: string | null;
  username: string | null;
  googleEmail: string;
}

// Signing secret: reads process.env.SESSION_SECRET with an in-memory random fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function getFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: string;
    };
    const projectId = raw.projectId?.trim();
    if (!projectId || projectId === 'remixed-project-id') return null;
    return projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth() {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project is not configured on the server.');
  }
  const app =
    getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export function getEnvOverrideCredentials(): {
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

export function hashPassword(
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

export function verifyPasswordHash(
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

function signToken(payload: SessionPayload): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function getActiveTokenVersion(method: AuthMethod): number {
  if (method === 'google') {
    return getSessionVersion('google_tv');
  }
  if (getEnvOverrideCredentials()) {
    return getSessionVersion('env_tv');
  }
  const cred = getAdminCredential();
  return cred ? cred.token_version : 1;
}

export function issueSessionToken(sub: string, method: AuthMethod): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub,
    method,
    tv: getActiveTokenVersion(method),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  return signToken(payload);
}

export function verifyBearerToken(authHeader: string | undefined): SessionPayload | null {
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

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length) return null;
  if (!crypto.timingSafeEqual(sigBufA, sigBufB)) return null;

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

    const currentTv = getActiveTokenVersion(parsed.method);
    if (parsed.tv !== currentTv) return null;

    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

export function revokeSession(session: SessionPayload): void {
  if (session.method === 'google') {
    bumpSessionVersion('google_tv');
    return;
  }
  if (getEnvOverrideCredentials()) {
    bumpSessionVersion('env_tv');
    return;
  }
  const db = getDb();
  db.prepare(
    'UPDATE admin_credentials SET token_version = token_version + 1, updated_at = ? WHERE id = 1'
  ).run(new Date().toISOString());
}

export function getAuthStatus(session: SessionPayload | null): AuthStatusInfo {
  const envCreds = getEnvOverrideCredentials();
  const dbCred = getAdminCredential();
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
// Brute-force Rate Limiting & Lockout (IP + Username buckets in SQLite)
// ============================================================================

function getBuckets(clientIp: string, username: string): string[] {
  const safeIp = clientIp.slice(0, 96) || 'unknown';
  const normUser = normalizeUsername(username).slice(0, 64) || 'empty';
  return [`ip:${safeIp}`, `ip_user:${safeIp}:${normUser}`];
}

export function checkLoginLockout(
  clientIp: string,
  username: string
): { locked: boolean; retryAfterSeconds: number } {
  const db = getDb();
  const now = Date.now();
  const buckets = getBuckets(clientIp, username);
  let maxLockedUntil = 0;

  for (const bucket of buckets) {
    const row = db
      .prepare('SELECT * FROM login_attempts WHERE bucket = ?')
      .get(bucket) as LoginAttemptRow | undefined;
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

export function recordFailedLogin(
  clientIp: string,
  username: string
): { locked: boolean; retryAfterSeconds: number; attemptsRemaining: number } {
  const db = getDb();
  const now = Date.now();
  const buckets = getBuckets(clientIp, username);
  let highestFailCount = 0;
  let maxLockedUntil = 0;

  const upsert = db.prepare(
    `INSERT INTO login_attempts (bucket, fail_count, locked_until, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(bucket) DO UPDATE SET
       fail_count = excluded.fail_count,
       locked_until = excluded.locked_until,
       updated_at = excluded.updated_at`
  );

  const tx = db.transaction(() => {
    for (const bucket of buckets) {
      const existing = db
        .prepare('SELECT * FROM login_attempts WHERE bucket = ?')
        .get(bucket) as LoginAttemptRow | undefined;

      // Reset counter if previous lockout expired or record is older than 30 min
      const expired =
        !existing ||
        (existing.locked_until > 0 && existing.locked_until <= now) ||
        now - existing.updated_at > 30 * 60 * 1000;

      const nextCount = expired ? 1 : existing.fail_count + 1;
      const lockedUntil =
        nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_DURATION_MS : 0;

      upsert.run(bucket, nextCount, lockedUntil, now);
      if (nextCount > highestFailCount) highestFailCount = nextCount;
      if (lockedUntil > maxLockedUntil) maxLockedUntil = lockedUntil;
    }
  });
  tx();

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

export function clearLoginAttempts(clientIp: string, username: string): void {
  const db = getDb();
  const buckets = getBuckets(clientIp, username);
  const del = db.prepare('DELETE FROM login_attempts WHERE bucket = ?');
  const tx = db.transaction(() => {
    for (const bucket of buckets) {
      del.run(bucket);
    }
  });
  tx();
}

// ============================================================================
// First-Run Setup, Manual Login, Google Login & Credential Rotation
// ============================================================================

export function claimFirstRunAdmin(
  username: string,
  password: string
): { ok: true; token: string; username: string } | { ok: false; status: number; error: string } {
  if (getEnvOverrideCredentials()) {
    return {
      ok: false,
      status: 409,
      error: 'Admin credentials are managed by server environment variables.',
    };
  }

  const trimmedUsername = username.trim();
  if (!isValidUsername(trimmedUsername)) {
    return {
      ok: false,
      status: 400,
      error:
        'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.',
    };
  }

  const strength = evaluatePasswordStrength(password, trimmedUsername);
  if (!strength.isValid) {
    return {
      ok: false,
      status: 400,
      error:
        'Password must be at least 12 characters with uppercase, lowercase, number, symbol, and no weak patterns.',
    };
  }

  const db = getDb();
  const { hash, salt } = hashPassword(password);
  const nowIso = new Date().toISOString();

  const created = db.transaction(() => {
    const existing = db
      .prepare('SELECT id FROM admin_credentials WHERE id = 1')
      .get();
    if (existing) {
      return false;
    }
    db.prepare(
      `INSERT INTO admin_credentials
        (id, username, normalized_username, password_hash, password_salt, token_version, created_at, updated_at)
       VALUES (1, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      trimmedUsername,
      normalizeUsername(trimmedUsername),
      hash,
      salt,
      nowIso,
      nowIso
    );
    return true;
  })();

  if (!created) {
    return {
      ok: false,
      status: 409,
      error: 'Admin account is already initialized. Please sign in instead.',
    };
  }

  const token = issueSessionToken(trimmedUsername, 'manual');
  return { ok: true, token, username: trimmedUsername };
}

export function authenticateManualLogin(
  clientIp: string,
  username: string,
  password: string
):
  | { ok: true; token: string; username: string }
  | {
      ok: false;
      status: number;
      error: string;
      locked?: boolean;
      retryAfterSeconds?: number;
      attemptsRemaining?: number;
    } {
  const lockCheck = checkLoginLockout(clientIp, username);
  if (lockCheck.locked) {
    return {
      ok: false,
      status: 429,
      error: 'Too many failed sign-in attempts. Please wait before trying again.',
      locked: true,
      retryAfterSeconds: lockCheck.retryAfterSeconds,
      attemptsRemaining: 0,
    };
  }

  const trimmedUsername = username.trim();
  const envCreds = getEnvOverrideCredentials();

  if (envCreds) {
    const userMatch = timingSafeStringEqual(
      normalizeUsername(trimmedUsername),
      normalizeUsername(envCreds.username)
    );
    const passMatch = timingSafeStringEqual(password, envCreds.password);
    if (userMatch && passMatch) {
      clearLoginAttempts(clientIp, trimmedUsername);
      const token = issueSessionToken(envCreds.username, 'manual');
      return { ok: true, token, username: envCreds.username };
    }
    const fail = recordFailedLogin(clientIp, trimmedUsername);
    return {
      ok: false,
      status: fail.locked ? 429 : 401,
      error: fail.locked
        ? 'Account temporarily locked due to too many failed attempts.'
        : 'Invalid username or password.',
      locked: fail.locked,
      retryAfterSeconds: fail.retryAfterSeconds,
      attemptsRemaining: fail.attemptsRemaining,
    };
  }

  const dbCred = getAdminCredential();
  if (!dbCred) {
    return {
      ok: false,
      status: 412,
      error: 'Admin setup is not complete yet. Create your master admin account first.',
    };
  }

  const userMatch = timingSafeStringEqual(
    normalizeUsername(trimmedUsername),
    dbCred.normalized_username
  );
  const passMatch = verifyPasswordHash(
    password,
    dbCred.password_hash,
    dbCred.password_salt
  );

  if (userMatch && passMatch) {
    clearLoginAttempts(clientIp, trimmedUsername);
    const token = issueSessionToken(dbCred.username, 'manual');
    return { ok: true, token, username: dbCred.username };
  }

  const fail = recordFailedLogin(clientIp, trimmedUsername);
  return {
    ok: false,
    status: fail.locked ? 429 : 401,
    error: fail.locked
      ? 'Account temporarily locked due to too many failed attempts.'
      : 'Invalid username or password.',
    locked: fail.locked,
    retryAfterSeconds: fail.retryAfterSeconds,
    attemptsRemaining: fail.attemptsRemaining,
  };
}

export async function authenticateGoogleIdToken(
  idToken: string
): Promise<
  | { ok: true; token: string; email: string }
  | { ok: false; status: number; error: string }
> {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 8192) {
    return { ok: false, status: 400, error: 'Missing Google ID token.' };
  }

  try {
    const adminAuth = getFirebaseAdminAuth();
    // Verifying ID token signature needs no IAM role and works on all project tiers
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = decoded.email?.trim().toLowerCase() ?? '';
    if (!decoded.email_verified || email !== AUTHORIZED_GOOGLE_ADMIN_EMAIL) {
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

export function updateAdminCredentials(
  session: SessionPayload,
  currentPassword: string,
  newUsername: string,
  newPassword: string
):
  | { ok: true; token: string; username: string }
  | { ok: false; status: number; error: string } {
  if (getEnvOverrideCredentials()) {
    return {
      ok: false,
      status: 409,
      error:
        'Credentials are controlled by ADMIN_USERNAME / ADMIN_PASSWORD environment variables.',
    };
  }

  const dbCred = getAdminCredential();
  if (!dbCred) {
    return {
      ok: false,
      status: 404,
      error: 'No manual admin account exists yet. Complete initial setup first.',
    };
  }

  // Require current password verification whenever manual credentials already exist
  if (!currentPassword) {
    return {
      ok: false,
      status: 400,
      error: 'Current password is required to update credentials.',
    };
  }

  if (
    !verifyPasswordHash(
      currentPassword,
      dbCred.password_hash,
      dbCred.password_salt
    )
  ) {
    return {
      ok: false,
      status: 401,
      error: 'Current password is incorrect.',
    };
  }

  const targetUsername = newUsername.trim() || dbCred.username;
  if (!isValidUsername(targetUsername)) {
    return {
      ok: false,
      status: 400,
      error:
        'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.',
    };
  }

  let nextHash = dbCred.password_hash;
  let nextSalt = dbCred.password_salt;

  if (newPassword) {
    const strength = evaluatePasswordStrength(newPassword, targetUsername);
    if (!strength.isValid) {
      return {
        ok: false,
        status: 400,
        error:
          'New password must be at least 12 characters with uppercase, lowercase, number, symbol, and no weak patterns.',
      };
    }
    const hashed = hashPassword(newPassword);
    nextHash = hashed.hash;
    nextSalt = hashed.salt;
  }

  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE admin_credentials
     SET username = ?,
         normalized_username = ?,
         password_hash = ?,
         password_salt = ?,
         token_version = token_version + 1,
         updated_at = ?
     WHERE id = 1`
  ).run(
    targetUsername,
    normalizeUsername(targetUsername),
    nextHash,
    nextSalt,
    nowIso
  );

  const nextToken = issueSessionToken(
    session.method === 'manual' ? targetUsername : session.sub,
    session.method
  );
  return { ok: true, token: nextToken, username: targetUsername };
}
