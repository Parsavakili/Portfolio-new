import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  authenticateGoogleIdToken,
  authenticateManualLogin,
  claimFirstRunAdmin,
  getAuthStatus,
  revokeSession,
  updateAdminCredentials,
  verifyBearerToken,
  type SessionPayload,
} from './server/auth.ts';
import { getDb, type CmsItemRow, type SiteSettingsRow } from './server/db.ts';
import {
  isValidCmsDocId,
  sanitizeCmsItemPayload,
  type CmsItemKind,
  type CmsItemRecord,
} from './src/cms/cmsTypes.ts';

interface AuthenticatedRequest extends Request {
  adminSession?: SessionPayload;
}

const VALID_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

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

function sanitizeIncomingSettings(raw: Record<string, unknown>): Record<string, unknown> {
  const hiddenRaw = Array.isArray(raw.hiddenProjectIds) ? raw.hiddenProjectIds : [];
  const hiddenProjectIds = Array.from(
    new Set(
      hiddenRaw
        .filter((x): x is string => typeof x === 'string')
        .map((s) => s.trim())
        .filter((s) => VALID_ID_RE.test(s))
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

function sanitizeIncomingCms(raw: Record<string, unknown>) {
  const clean = sanitizeCmsItemPayload({
    ...raw,
    kind: (raw.kind as CmsItemKind) ?? 'customSection',
  });
  return {
    ...clean,
    imageUrl: isSafeUrlValue(clean.imageUrl) ? clean.imageUrl : '',
    linkUrl: isSafeUrlValue(clean.linkUrl) ? clean.linkUrl : '',
  };
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim() || req.ip || 'unknown';
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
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
  return {
    id: row.id,
    ...clean,
    isOverridden: true,
  };
}

async function startServer() {
  // Initialize SQLite tables on boot
  getDb();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // ===========================================================================
  // AUTH & SECURITY API
  // ===========================================================================

  app.get('/api/auth/status', (req: Request, res: Response) => {
    const session = verifyBearerToken(req.headers.authorization);
    res.json(getAuthStatus(session));
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const result = claimFirstRunAdmin(username, password);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({
      token: result.token,
      method: 'manual',
      identity: result.username,
      status: getAuthStatus(verifyBearerToken(`Bearer ${result.token}`)),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const clientIp = getClientIp(req);

    const result = authenticateManualLogin(clientIp, username, password);
    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        locked: result.locked ?? false,
        retryAfterSeconds: result.retryAfterSeconds ?? 0,
        attemptsRemaining: result.attemptsRemaining,
      });
      return;
    }

    res.json({
      token: result.token,
      method: 'manual',
      identity: result.username,
      status: getAuthStatus(verifyBearerToken(`Bearer ${result.token}`)),
    });
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { idToken?: unknown };
    const idToken = typeof body.idToken === 'string' ? body.idToken : '';
    const result = await authenticateGoogleIdToken(idToken);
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

  app.put(
    '/api/auth/credentials',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body ?? {}) as {
        currentPassword?: unknown;
        newUsername?: unknown;
        newPassword?: unknown;
      };
      const currentPassword =
        typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newUsername =
        typeof body.newUsername === 'string' ? body.newUsername : '';
      const newPassword =
        typeof body.newPassword === 'string' ? body.newPassword : '';

      const result = updateAdminCredentials(
        req.adminSession!,
        currentPassword,
        newUsername,
        newPassword
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({
        token: result.token,
        username: result.username,
        status: getAuthStatus(verifyBearerToken(`Bearer ${result.token}`)),
      });
    }
  );

  app.post(
    '/api/auth/logout',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      revokeSession(req.adminSession!);
      res.json({ ok: true });
    }
  );

  // ===========================================================================
  // SITE SETTINGS API (SQLite)
  // ===========================================================================

  app.get('/api/settings', (_req: Request, res: Response) => {
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM site_settings WHERE id = 'main'")
      .get() as SiteSettingsRow | undefined;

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
      const updatedBy = req.adminSession!.sub;
      const db = getDb();

      db.prepare(
        `INSERT INTO site_settings (id, payload_json, updated_at, updated_by)
         VALUES ('main', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`
      ).run(JSON.stringify(sanitized), updatedAt, updatedBy);

      res.json({ settings: sanitized, updatedAt });
    }
  );

  app.delete(
    '/api/settings',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const db = getDb();
      db.prepare("DELETE FROM site_settings WHERE id = 'main'").run();
      res.json({ ok: true });
    }
  );

  // ===========================================================================
  // CMS ITEMS API (SQLite)
  // ===========================================================================

  app.get('/api/cms', (req: Request, res: Response) => {
    const session = verifyBearerToken(req.headers.authorization);
    const db = getDb();
    const rows = (
      session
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
      if (!isValidCmsDocId(id)) {
        res.status(400).json({ error: `Invalid item ID: ${id}` });
        return;
      }

      const raw = (req.body ?? {}) as Record<string, unknown>;
      const clean = sanitizeIncomingCms(raw);
      const updatedAt = new Date().toISOString();
      const updatedBy = req.adminSession!.sub;
      const db = getDb();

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
        id,
        clean.kind,
        clean.isPublic ? 1 : 0,
        clean.deleted ? 1 : 0,
        clean.sortOrder,
        JSON.stringify(clean),
        updatedAt,
        updatedBy
      );

      res.json({
        item: {
          id,
          ...clean,
          isOverridden: true,
        },
      });
    }
  );

  app.delete(
    '/api/cms/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '');
      if (!isValidCmsDocId(id)) {
        res.status(400).json({ error: `Invalid item ID: ${id}` });
        return;
      }
      const db = getDb();
      db.prepare('DELETE FROM cms_items WHERE id = ?').run(id);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/cms/reorder',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body ?? {}) as {
        items?: Array<Record<string, unknown>>;
      };
      if (!Array.isArray(body.items) || body.items.length === 0) {
        res.status(400).json({ error: 'Items array is required.' });
        return;
      }

      const db = getDb();
      const updatedAt = new Date().toISOString();
      const updatedBy = req.adminSession!.sub;
      const upsert = db.prepare(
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
      );

      const saved: CmsItemRecord[] = [];
      const tx = db.transaction(() => {
        for (const entry of body.items!.slice(0, 10)) {
          const id = typeof entry.id === 'string' ? entry.id : '';
          if (!isValidCmsDocId(id)) continue;
          const clean = sanitizeIncomingCms(entry);
          upsert.run(
            id,
            clean.kind,
            clean.isPublic ? 1 : 0,
            clean.deleted ? 1 : 0,
            clean.sortOrder,
            JSON.stringify(clean),
            updatedAt,
            updatedBy
          );
          saved.push({ id, ...clean, isOverridden: true });
        }
      });
      tx();

      res.json({ items: saved });
    }
  );

  app.post(
    '/api/cms/reset',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const db = getDb();
      db.prepare('DELETE FROM cms_items').run();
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
      const db = getDb();
      const updatedAt = new Date().toISOString();
      const updatedBy = req.adminSession!.sub;

      let nextSettings: Record<string, unknown> | null = null;
      const importedItems: Record<string, CmsItemRecord> = {};

      const upsertCms = db.prepare(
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
      );

      const tx = db.transaction(() => {
        if (body.settings && typeof body.settings === 'object') {
          nextSettings = sanitizeIncomingSettings(body.settings);
          db.prepare(
            `INSERT INTO site_settings (id, payload_json, updated_at, updated_by)
             VALUES ('main', ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               payload_json = excluded.payload_json,
               updated_at = excluded.updated_at,
               updated_by = excluded.updated_by`
          ).run(JSON.stringify(nextSettings), updatedAt, updatedBy);
        }

        if (Array.isArray(body.cmsItems)) {
          for (const rawItem of body.cmsItems.slice(0, 180)) {
            if (!rawItem || typeof rawItem.id !== 'string') continue;
            if (!isValidCmsDocId(rawItem.id)) continue;
            const clean = sanitizeIncomingCms(rawItem);
            upsertCms.run(
              rawItem.id,
              clean.kind,
              clean.isPublic ? 1 : 0,
              clean.deleted ? 1 : 0,
              clean.sortOrder,
              JSON.stringify(clean),
              updatedAt,
              updatedBy
            );
            importedItems[rawItem.id] = {
              id: rawItem.id,
              ...clean,
              isOverridden: true,
            };
          }
        }
      });
      tx();

      res.json({
        settings: nextSettings,
        cmsItems: importedItems,
        updatedAt,
      });
    }
  );

  // ===========================================================================
  // FRONTEND SERVING (Vite Dev Middleware in Dev · Dist Static in Production)
  // ===========================================================================

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.resolve(distDir, 'index.html');
  const useProdStatic =
    process.env.NODE_ENV === 'production' ||
    (process.env.VITE_DEV_SERVER !== '1' && fs.existsSync(distIndex));

  if (useProdStatic) {
    app.use(express.static(distDir));
    app.get(/^\/(?!api(?:\/|$)).*/, (_req: Request, res: Response) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
