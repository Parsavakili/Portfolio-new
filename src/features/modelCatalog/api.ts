import type { CatalogOverrides, CatalogSnapshot, ProviderDebugTrace } from './types';

function buildHeaders(token?: string | null, hasJsonBody = false): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (hasJsonBody) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchPublicModelCatalog(
  signal?: AbortSignal
): Promise<CatalogSnapshot> {
  const res = await fetch('/api/models/catalog', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    catalog?: CatalogSnapshot;
    error?: string;
  };
  if (!res.ok || !data.catalog) {
    throw new Error(data.error || `Failed to load model catalog (HTTP ${res.status}).`);
  }
  return data.catalog;
}

export async function fetchAdminModelCatalog(
  token?: string | null,
  signal?: AbortSignal
): Promise<{ catalog: CatalogSnapshot; traces: ProviderDebugTrace[] }> {
  const res = await fetch('/api/models/catalog?includeAdmin=1', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: buildHeaders(token, false),
    signal,
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    catalog?: CatalogSnapshot;
    traces?: ProviderDebugTrace[];
    error?: string;
  };
  if (!res.ok || !data.catalog) {
    throw new Error(data.error || `Failed to load admin catalog (HTTP ${res.status}).`);
  }
  return {
    catalog: data.catalog,
    traces: Array.isArray(data.traces) ? data.traces : data.catalog.traces ?? [],
  };
}

export async function triggerAdminModelSync(
  token?: string | null
): Promise<{
  catalog: CatalogSnapshot;
  traces: ProviderDebugTrace[];
  renderSynced: boolean;
  renderConfigured: boolean;
}> {
  const res = await fetch('/api/admin/models/sync', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(token, true),
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    catalog?: CatalogSnapshot;
    traces?: ProviderDebugTrace[];
    sync?: { render?: { configured?: boolean; synced?: boolean } };
    error?: string;
  };
  if (!res.ok || !data.catalog) {
    throw new Error(data.error || `Sync failed (HTTP ${res.status}).`);
  }
  return {
    catalog: data.catalog,
    traces: Array.isArray(data.traces) ? data.traces : data.catalog.traces ?? [],
    renderSynced: Boolean(data.sync?.render?.synced),
    renderConfigured: Boolean(data.sync?.render?.configured),
  };
}

export async function saveAdminModelOverrides(
  token: string | null | undefined,
  overrides: Partial<CatalogOverrides>
): Promise<{
  overrides: CatalogOverrides;
  catalog: CatalogSnapshot;
  persisted: boolean;
  renderSynced: boolean;
}> {
  const res = await fetch('/api/admin/models/overrides', {
    method: 'PUT',
    credentials: 'include',
    headers: buildHeaders(token, true),
    body: JSON.stringify(overrides),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    overrides?: CatalogOverrides;
    catalog?: CatalogSnapshot;
    sync?: { persisted?: boolean; render?: { synced?: boolean } };
    error?: string;
  };
  if (!res.ok || !data.catalog || !data.overrides) {
    throw new Error(data.error || `Save failed (HTTP ${res.status}).`);
  }
  return {
    overrides: data.overrides,
    catalog: data.catalog,
    persisted: Boolean(data.sync?.persisted),
    renderSynced: Boolean(data.sync?.render?.synced),
  };
}
