import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getBoundedMapEntry,
  pruneAndEvictMap,
  setBoundedMap,
} from './boundedMap';

test('setBoundedMap enforces hard cap under burst of 5,000 unique keys', () => {
  const map = new Map<string, number>();
  const cap = 128;
  for (let i = 0; i < 5000; i += 1) {
    setBoundedMap(map, `key-${i}`, i, { maxEntries: cap });
    assert.ok(map.size <= cap, `Map exceeded cap at iteration ${i}: ${map.size}`);
  }
  assert.equal(map.size, cap);
  // Oldest keys evicted, newest keys retained
  assert.equal(map.has('key-0'), false);
  assert.equal(map.has(`key-${5000 - cap - 1}`), false);
  assert.equal(map.has(`key-${5000 - cap}`), true);
  assert.equal(map.has('key-4999'), true);
});

test('setBoundedMap refreshes LRU order on existing key update', () => {
  const map = new Map<string, number>();
  setBoundedMap(map, 'a', 1, { maxEntries: 3 });
  setBoundedMap(map, 'b', 2, { maxEntries: 3 });
  setBoundedMap(map, 'c', 3, { maxEntries: 3 });

  // Touch 'a' so 'b' becomes oldest
  setBoundedMap(map, 'a', 10, { maxEntries: 3 });
  setBoundedMap(map, 'd', 4, { maxEntries: 3 });

  assert.equal(map.size, 3);
  assert.equal(map.has('b'), false);
  assert.equal(map.get('a'), 10);
  assert.equal(map.get('c'), 3);
  assert.equal(map.get('d'), 4);
});

test('setBoundedMap prunes expired entries before evicting active entries', () => {
  let now = 10_000;
  const map = new Map<string, { val: string; expiresAt: number }>();
  const isExpired = (v: { val: string; expiresAt: number }) => v.expiresAt <= now;

  setBoundedMap(map, 'old-1', { val: 'x', expiresAt: 10_500 }, { maxEntries: 3, isExpired });
  setBoundedMap(map, 'keep-1', { val: 'y', expiresAt: 20_000 }, { maxEntries: 3, isExpired });
  setBoundedMap(map, 'keep-2', { val: 'z', expiresAt: 20_000 }, { maxEntries: 3, isExpired });

  // Advance clock so 'old-1' is expired, then insert 'keep-3'
  now = 11_000;
  const removed = setBoundedMap(
    map,
    'keep-3',
    { val: 'w', expiresAt: 20_000 },
    { maxEntries: 3, isExpired }
  );

  assert.equal(removed, 1);
  assert.equal(map.size, 3);
  assert.equal(map.has('old-1'), false);
  assert.equal(map.has('keep-1'), true);
  assert.equal(map.has('keep-2'), true);
  assert.equal(map.has('keep-3'), true);
});

test('pruneAndEvictMap and getBoundedMapEntry drop expired items and refresh order when requested', () => {
  let now = 1000;
  const map = new Map<string, { v: number; exp: number }>();
  map.set('expired', { v: 1, exp: 500 });
  map.set('first', { v: 2, exp: 5000 });
  map.set('second', { v: 3, exp: 5000 });

  assert.equal(
    getBoundedMapEntry(map, 'expired', (entry) => entry.exp <= now),
    undefined
  );
  assert.equal(map.has('expired'), false);

  const hit = getBoundedMapEntry(map, 'first', (entry) => entry.exp <= now, true);
  assert.deepEqual(hit, { v: 2, exp: 5000 });
  assert.deepEqual([...map.keys()], ['second', 'first']);

  const evicted = pruneAndEvictMap(map, 1, (entry) => entry.exp <= now);
  assert.equal(evicted, 1);
  assert.deepEqual([...map.keys()], ['first']);
});
