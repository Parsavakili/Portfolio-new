import type { Request, Response } from 'express';
import { verifyTrafficAdminRequest } from '../../traffic/rateLimiter';
import { taResolveRenderUrl } from '../../traffic/trafficAdminHelpers';
import {
  getCatalogSnapshot,
  syncModelCatalog,
  updateCatalogOverrides,
} from './cache';
import { mdSanitizeDiscoveryError } from './providers/openaiCompat';
import type { CatalogSnapshot } from './types';

function mdIsRenderOnlyRuntime(): boolean {
  return process.env.RENDER_AI_ONLY === 'true';
}

function mdBuildPublicSnapshot(snap: CatalogSnapshot): Omit<CatalogSnapshot, 'traces'> {
  const visible = snap.models.filter((m) => !m.hidden);
  const byCategory = {
    fast: snap.byCategory.fast.filter((m) => !m.hidden),
    coding: snap.byCategory.coding.filter((m) => !m.hidden),
    reasoning: snap.byCategory.reasoning.filter((m) => !m.hidden),
    vision: snap.byCategory.vision.filter((m) => !m.hidden),
    general: snap.byCategory.general.filter((m) => !m.hidden),
  };
  return {
    version: snap.version,
    syncedAt: snap.syncedAt,
    nextRefreshAt: snap.nextRefreshAt,
    ttlMs: snap.ttlMs,
    source: snap.source,
    models: visible,
    emergencyFallbackModels: (snap.emergencyFallbackModels ?? []).filter((m) => !m.hidden),
    byCategory,
    recommendedByCategory: snap.recommendedByCategory,
    diff: snap.diff,
    overrides: snap.overrides,
  };
}

async function mdRelayToRender(opts: {
  path: string;
  method: 'POST' | 'PUT';
  adminToken?: string;
  body?: unknown;
}): Promise<{ configured: boolean; synced: boolean; error?: string }> {
  const renderBase = taResolveRenderUrl();
  if (!renderBase || mdIsRenderOnlyRuntime()) {
    return { configured: false, synced: mdIsRenderOnlyRuntime() };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  if (typeof timer.unref === 'function') timer.unref();
  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (opts.adminToken) headers.Authorization = `Bearer ${opts.adminToken}`;
    const res = await fetch(`${renderBase}${opts.path}`, {
      method: opts.method,
      headers,
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { configured: true, synced: false, error: `HTTP ${res.status}` };
    }
    return { configured: true, synced: true };
  } catch (err) {
    return { configured: true, synced: false, error: mdSanitizeDiscoveryError(err) };
  } finally {
    clearTimeout(timer);
  }
}

async function handlePublicModelCatalogGet(req: Request, res: Response): Promise<void> {
  const wantAdmin = String(req.query?.includeAdmin || '') === '1';
  const auth = wantAdmin ? verifyTrafficAdminRequest(req) : { authenticated: false };
  const snap = await getCatalogSnapshot();

  if (wantAdmin && auth.authenticated) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, catalog: snap, traces: snap.traces });
    return;
  }

  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).json({ ok: true, catalog: mdBuildPublicSnapshot(snap) });
}

async function handleAdminModelSyncPost(req: Request, res: Response): Promise<void> {
  const auth = verifyTrafficAdminRequest(req);
  if (!auth.authenticated) {
    res.status(401).json({
      ok: false,
      error: 'Admin authentication required.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }

  const snap = await syncModelCatalog(true);
  const noRelay = String(req.query?.noRelay || '') === '1';
  const renderSync = noRelay
    ? { configured: false, synced: mdIsRenderOnlyRuntime() }
    : await mdRelayToRender({
        path: '/api/admin/models/sync?noRelay=1',
        method: 'POST',
        adminToken: auth.token,
      });

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    catalog: snap,
    traces: snap.traces,
    sync: { render: renderSync },
  });
}

async function handleAdminModelOverridesPut(req: Request, res: Response): Promise<void> {
  const auth = verifyTrafficAdminRequest(req);
  if (!auth.authenticated) {
    res.status(401).json({
      ok: false,
      error: 'Admin authentication required.',
      code: 'ADMIN_AUTH_REQUIRED',
    });
    return;
  }

  const prevAllow = (await getCatalogSnapshot({ allowStale: true })).overrides.allowLlamaEmergencyFallback;
  const updated = await updateCatalogOverrides(req.body ?? {});
  let activeCatalog = updated.catalog;
  if (updated.overrides.allowLlamaEmergencyFallback === true && prevAllow === false) {
    activeCatalog = await syncModelCatalog(true).catch(() => updated.catalog);
  }

  const noRelay = String(req.query?.noRelay || '') === '1';
  const renderSync = noRelay
    ? { configured: false, synced: mdIsRenderOnlyRuntime() }
    : await mdRelayToRender({
        path: '/api/admin/models/overrides?noRelay=1',
        method: 'PUT',
        adminToken: auth.token,
        body: updated.overrides,
      });

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    overrides: updated.overrides,
    catalog: activeCatalog,
    sync: {
      persisted: updated.persisted,
      ...(updated.error ? { persistError: updated.error } : {}),
      render: renderSync,
    },
  });
}

export function handleModelDiscoveryRouteMiddleware(req: Request, res: Response): boolean {
  const path = (req.path || req.originalUrl || '').split('?')[0].replace(/\/+$/, '');
  if (
    path !== '/api/models/catalog' &&
    path !== '/api/admin/models/sync' &&
    path !== '/api/admin/models/overrides'
  ) {
    return false;
  }

  const method = (req.method || 'GET').toUpperCase();
  const runAsync = (fn: () => Promise<void>) => {
    void fn().catch((err) => {
      if (!res.headersSent) {
        res.status(500).json({
          ok: false,
          error: mdSanitizeDiscoveryError(err),
          code: 'MODEL_CATALOG_ERROR',
        });
      }
    });
  };

  if (path === '/api/models/catalog' && method === 'GET') {
    runAsync(() => handlePublicModelCatalogGet(req, res));
    return true;
  }
  if (path === '/api/admin/models/sync' || path === '/api/admin/models/overrides') {
    if (typeof res.setHeader === 'function') {
      res.setHeader('Cache-Control', 'no-store');
    }
    const auth = verifyTrafficAdminRequest(req);
    if (!auth.authenticated) {
      res.status(401).json({
        ok: false,
        error: 'Admin authentication required.',
        code: 'ADMIN_AUTH_REQUIRED',
      });
      return true;
    }
  }
  if (path === '/api/admin/models/sync' && method === 'POST') {
    runAsync(() => handleAdminModelSyncPost(req, res));
    return true;
  }
  if (path === '/api/admin/models/overrides' && method === 'PUT') {
    runAsync(() => handleAdminModelOverridesPut(req, res));
    return true;
  }

  res.status(405).json({
    ok: false,
    error: 'Method not allowed for model catalog endpoint.',
    code: 'METHOD_NOT_ALLOWED',
  });
  return true;
}
