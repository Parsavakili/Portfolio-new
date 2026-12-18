import type { NextFunction, Request, Response } from 'express';
import { getActiveTrafficPolicy } from './trafficPolicy';

export const PUBLIC_CACHE_MAX_ENTRIES = 50;

export type PublicCacheTag = 'settings' | 'blog' | 'shop' | 'cms';

interface PublicCacheEntry<T = unknown> {
  key: string;
  tag: PublicCacheTag;
  value: T;
  contentType?: string;
  statusCode?: number;
  createdAt: number;
  expiresAt: number;
}

export interface PublicCacheStats {
  entries: number;
  maxEntries: number;
  ttlSec: number;
  hits: number;
  misses: number;
  evictions: number;
  invalidations: number;
  hitRate: number;
}

const pcStore = new Map<string, PublicCacheEntry>();
let pcHits = 0;
let pcMisses = 0;
let pcEvictions = 0;
let pcInvalidations = 0;

export function getPublicCacheTtlMs(): number {
  const ttlSec = getActiveTrafficPolicy().publicCacheTtlSec;
  return Math.max(0, Math.floor(ttlSec)) * 1000;
}

export function prunePublicCache(nowMs: number = Date.now()): number {
  let removed = 0;
  for (const [key, entry] of pcStore.entries()) {
    if (entry.expiresAt <= nowMs) {
      pcStore.delete(key);
      removed += 1;
    }
  }
  while (pcStore.size > PUBLIC_CACHE_MAX_ENTRIES) {
    const oldestKey = pcStore.keys().next().value;
    if (!oldestKey) break;
    pcStore.delete(oldestKey);
    pcEvictions += 1;
    removed += 1;
  }
  return removed;
}

export function publicCacheGet<T = unknown>(
  key: string,
  nowMs: number = Date.now()
): { hit: true; value: T; entry: PublicCacheEntry<T> } | { hit: false } {
  const ttlMs = getPublicCacheTtlMs();
  if (ttlMs <= 0) {
    pcMisses += 1;
    return { hit: false };
  }
  const entry = pcStore.get(key) as PublicCacheEntry<T> | undefined;
  if (!entry) {
    pcMisses += 1;
    return { hit: false };
  }
  if (entry.expiresAt <= nowMs) {
    pcStore.delete(key);
    pcMisses += 1;
    return { hit: false };
  }
  // Refresh LRU order
  pcStore.delete(key);
  pcStore.set(key, entry);
  pcHits += 1;
  return { hit: true, value: entry.value, entry };
}

export function publicCacheSet<T = unknown>(
  key: string,
  tag: PublicCacheTag,
  value: T,
  opts?: { ttlMs?: number; contentType?: string; statusCode?: number; nowMs?: number }
): void {
  const nowMs = opts?.nowMs ?? Date.now();
  const ttlMs = opts?.ttlMs ?? getPublicCacheTtlMs();
  if (ttlMs <= 0) return;

  if (pcStore.has(key)) {
    pcStore.delete(key);
  }
  if (pcStore.size >= PUBLIC_CACHE_MAX_ENTRIES) {
    prunePublicCache(nowMs);
    while (pcStore.size >= PUBLIC_CACHE_MAX_ENTRIES) {
      const oldestKey = pcStore.keys().next().value;
      if (!oldestKey) break;
      pcStore.delete(oldestKey);
      pcEvictions += 1;
    }
  }

  pcStore.set(key, {
    key,
    tag,
    value,
    contentType: opts?.contentType,
    statusCode: opts?.statusCode,
    createdAt: nowMs,
    expiresAt: nowMs + ttlMs,
  });
}

export function invalidatePublicCacheByTag(tag: PublicCacheTag): number {
  let removed = 0;
  for (const [key, entry] of pcStore.entries()) {
    if (entry.tag === tag) {
      pcStore.delete(key);
      removed += 1;
    }
  }
  pcInvalidations += removed;
  return removed;
}

export function invalidatePublicCacheByPrefix(prefix: string): number {
  let removed = 0;
  for (const key of pcStore.keys()) {
    if (key.startsWith(prefix)) {
      pcStore.delete(key);
      removed += 1;
    }
  }
  pcInvalidations += removed;
  return removed;
}

export function clearPublicCache(): number {
  const count = pcStore.size;
  pcStore.clear();
  pcInvalidations += count;
  return count;
}

export function getPublicCacheStats(nowMs: number = Date.now()): PublicCacheStats {
  prunePublicCache(nowMs);
  const totalLookups = pcHits + pcMisses;
  const hitRate =
    totalLookups > 0 ? Math.round((pcHits / totalLookups) * 1000) / 10 : 0;
  return {
    entries: pcStore.size,
    maxEntries: PUBLIC_CACHE_MAX_ENTRIES,
    ttlSec: getActiveTrafficPolicy(nowMs).publicCacheTtlSec,
    hits: pcHits,
    misses: pcMisses,
    evictions: pcEvictions,
    invalidations: pcInvalidations,
    hitRate,
  };
}

export function resetPublicCacheForTests(): void {
  pcStore.clear();
  pcHits = 0;
  pcMisses = 0;
  pcEvictions = 0;
  pcInvalidations = 0;
}

function pcMatchPublicGetTag(req: Request): PublicCacheTag | null {
  const path = (req.path || req.originalUrl || '').split('?')[0].replace(/\/+$/, '');
  const query = (req.query ?? {}) as Record<string, unknown>;
  // Never serve cached private/admin filtered lists
  if (
    query.includeHidden === '1' ||
    query.includeHidden === 'true' ||
    query.includePrivate === '1' ||
    query.includePrivate === 'true' ||
    query.admin === '1' ||
    query.admin === 'true'
  ) {
    return null;
  }

  if (path === '/api/settings' || path === '/api/site-settings') {
    return 'settings';
  }
  if (path === '/api/blog' || path === '/api/blog/posts') {
    return 'blog';
  }
  if (path === '/api/shop/products') {
    return 'shop';
  }
  if (path === '/api/cms' || path === '/api/cms/items') {
    return 'cms';
  }
  return null;
}

function pcMatchMutationInvalidationTags(reqPath: string): PublicCacheTag[] {
  const path = reqPath.split('?')[0].replace(/\/+$/, '');
  const tags: PublicCacheTag[] = [];
  if (path.startsWith('/api/settings') || path.startsWith('/api/site-settings') || path.includes('/backup/import')) {
    tags.push('settings', 'cms');
  }
  if (path.startsWith('/api/blog')) {
    tags.push('blog');
  }
  if (path.startsWith('/api/shop/products') || path.startsWith('/api/shop/orders')) {
    tags.push('shop');
  }
  if (path.startsWith('/api/cms')) {
    tags.push('cms');
  }
  return tags;
}

const PC_HOOK_SYMBOL = Symbol.for('pv.publicSwrCache.applied');

/**
 * Transparent SWR in-memory response cache for high-traffic public GET reads
 * (`siteSettings`, published `blogPosts`, active `shopProducts`, public `cms`)
 * with immediate invalidation on admin/store mutations.
 */
export function applyPublicSwrCacheMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): boolean {
  const flaggedRes = res as unknown as Record<symbol, boolean>;
  if (flaggedRes[PC_HOOK_SYMBOL]) return false;
  flaggedRes[PC_HOOK_SYMBOL] = true;

  const method = (req.method || 'GET').toUpperCase();
  const rawPath = req.path || req.originalUrl || '';

  if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
    const tagsToInvalidate = pcMatchMutationInvalidationTags(rawPath);
    if (tagsToInvalidate.length > 0 && typeof res.on === 'function') {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          for (const tag of tagsToInvalidate) {
            invalidatePublicCacheByTag(tag);
          }
        }
      });
    }
    return false;
  }

  if (method !== 'GET') return false;

  const tag = pcMatchPublicGetTag(req);
  if (!tag) return false;

  // Never serve cached responses to authenticated admin requests that may expect private fields
  const hasAuthHeader = Boolean(req.headers?.authorization);
  if (hasAuthHeader && tag !== 'settings') {
    return false;
  }

  const ttlMs = getPublicCacheTtlMs();
  if (ttlMs <= 0) {
    if (typeof res.setHeader === 'function') {
      res.setHeader('X-Public-Cache', 'BYPASS');
    }
    return false;
  }

  const cacheKey = `${tag}:${req.originalUrl || req.path || '/'}`;
  const cached = publicCacheGet<unknown>(cacheKey);
  if (cached.hit) {
    if (typeof res.setHeader === 'function') {
      res.setHeader('X-Public-Cache', 'HIT');
      const ttlSec = Math.max(1, Math.floor(ttlMs / 1000));
      res.setHeader('Cache-Control', `public, max-age=${Math.min(15, ttlSec)}, stale-while-revalidate=${ttlSec}`);
    }
    res.status(cached.entry.statusCode ?? 200).json(cached.value);
    return true;
  }

  if (typeof res.json === 'function') {
    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      try {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          publicCacheSet(cacheKey, tag, body, { statusCode: res.statusCode });
          if (typeof res.setHeader === 'function') {
            res.setHeader('X-Public-Cache', 'MISS');
          }
        }
      } catch {
        // Never disrupt JSON responses on cache write error
      }
      return originalJson(body);
    }) as typeof res.json;
  }

  void next;
  return false;
}
