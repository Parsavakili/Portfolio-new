/**
 * Tiny, zero-dependency bounded Map helper for 512 MiB Render memory safety.
 * Prunes expired entries first, then evicts oldest (FIFO/LRU) entries before
 * inserting new keys so burst traffic can never grow past `maxEntries`.
 */

export interface BoundedSetOptions<K, V> {
  maxEntries: number;
  isExpired?: (value: V, key: K) => boolean;
  /** When true (default), updating an existing key moves it to the newest position (LRU). */
  refreshOrder?: boolean;
}

export function pruneAndEvictMap<K, V>(
  map: Map<K, V>,
  maxEntries: number,
  isExpired?: (value: V, key: K) => boolean
): number {
  let removed = 0;
  if (isExpired) {
    for (const [key, value] of map.entries()) {
      if (isExpired(value, key)) {
        map.delete(key);
        removed += 1;
      }
    }
  }
  const cap = Math.max(1, Math.floor(maxEntries));
  while (map.size > cap) {
    const oldest = map.keys().next();
    if (oldest.done) break;
    map.delete(oldest.value);
    removed += 1;
  }
  return removed;
}

export function setBoundedMap<K, V>(
  map: Map<K, V>,
  key: K,
  value: V,
  opts: BoundedSetOptions<K, V>
): number {
  const cap = Math.max(1, Math.floor(opts.maxEntries));
  let removed = 0;
  const hasExisting = map.has(key);

  if (hasExisting) {
    if (opts.refreshOrder !== false) {
      map.delete(key);
    }
  } else if (map.size >= cap) {
    removed += pruneAndEvictMap(map, cap, opts.isExpired);
    while (map.size >= cap) {
      const oldest = map.keys().next();
      if (oldest.done) break;
      map.delete(oldest.value);
      removed += 1;
    }
  }

  map.set(key, value);
  return removed;
}

export function getBoundedMapEntry<K, V>(
  map: Map<K, V>,
  key: K,
  isExpired?: (value: V, key: K) => boolean,
  refreshOrder = false
): V | undefined {
  if (!map.has(key)) return undefined;
  const val = map.get(key) as V;
  if (isExpired && isExpired(val, key)) {
    map.delete(key);
    return undefined;
  }
  if (refreshOrder) {
    map.delete(key);
    map.set(key, val);
  }
  return val;
}
