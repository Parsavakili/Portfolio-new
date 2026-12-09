import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLECTIONS,
  WriteQueue,
  bucketDocId,
  emptyCollections,
  estimateDocBytes,
  withinDocLimit,
  type RemoteDocStore,
  type StoreCollections,
} from './firestoreStore.ts';

/**
 * In-memory stand-in for Firestore. It records every write so tests can assert
 * ordering and durability, and can be told to fail specific writes.
 */
class FakeDocStore implements RemoteDocStore {
  readonly kind = 'firestore' as const;
  readonly writes: Array<{
    collection: string;
    id: string;
    value: Record<string, unknown> | null;
  }> = [];
  failNext = 0;
  private readonly data = new Map<string, Map<string, Record<string, unknown>>>();

  seed(collection: string, id: string, value: Record<string, unknown>): void {
    if (!this.data.has(collection)) this.data.set(collection, new Map());
    this.data.get(collection)!.set(id, value);
  }

  async hydrate(): Promise<StoreCollections> {
    const state = emptyCollections();
    const cred = this.data.get(COLLECTIONS.adminCredential)?.get('main');
    if (cred) state.adminCredential = cred as never;
    const settings = this.data.get(COLLECTIONS.siteSettings)?.get('main');
    if (settings) state.siteSettings = settings as never;
    for (const [id, value] of this.data.get(COLLECTIONS.cmsItems) ?? []) {
      state.cmsItems[id] = value as never;
    }
    for (const [id, value] of this.data.get(COLLECTIONS.guestbook) ?? []) {
      state.guestbook[id] = value as never;
    }
    for (const [id, value] of this.data.get(COLLECTIONS.sessionMeta) ?? []) {
      state.sessionMeta[decodeURIComponent(id)] = value.value as never;
    }
    return state;
  }

  async write(
    collection: string,
    id: string,
    value: Record<string, unknown> | null
  ): Promise<void> {
    if (this.failNext > 0) {
      this.failNext -= 1;
      throw new Error('simulated network failure');
    }
    this.writes.push({ collection, id, value });
    if (!this.data.has(collection)) this.data.set(collection, new Map());
    const bucket = this.data.get(collection)!;
    if (value === null) bucket.delete(id);
    else bucket.set(id, value);
  }
}

test('a write queue flushes in order and reports success', async () => {
  const store = new FakeDocStore();
  const queue = new WriteQueue(store);
  queue.push(COLLECTIONS.siteSettings, 'main', { payload_json: '{"a":1}' });
  queue.push(COLLECTIONS.cmsItems, 'x', { id: 'x' });
  queue.push(COLLECTIONS.cmsItems, 'x', null);

  assert.equal(queue.pendingWrites, 3);
  const result = await queue.flush();
  assert.deepEqual(result, { ok: true, failures: [] });
  assert.equal(queue.pendingWrites, 0);
  assert.deepEqual(
    store.writes.map((w) => `${w.collection}/${w.id}:${w.value === null ? 'del' : 'set'}`),
    [
      `${COLLECTIONS.siteSettings}/main:set`,
      `${COLLECTIONS.cmsItems}/x:set`,
      `${COLLECTIONS.cmsItems}/x:del`,
    ]
  );
});

test('a failed write is reported instead of silently lost', async () => {
  const store = new FakeDocStore();
  store.failNext = 1;
  const queue = new WriteQueue(store);
  queue.push(COLLECTIONS.siteSettings, 'main', { payload_json: '{}' });
  const result = await queue.flush();
  assert.equal(result.ok, false);
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /simulated network failure/);
});

test('one failure does not drop the writes queued after it', async () => {
  const store = new FakeDocStore();
  store.failNext = 1;
  const queue = new WriteQueue(store);
  queue.push(COLLECTIONS.cmsItems, 'a', { id: 'a' });
  queue.push(COLLECTIONS.cmsItems, 'b', { id: 'b' });
  await queue.flush();
  // 'b' must still have reached the store even though 'a' failed.
  assert.deepEqual(
    store.writes.map((w) => w.id),
    ['b']
  );
});

test('login attempt buckets become stable, safe document ids', () => {
  const ip = 'ip:203.0.113.9';
  const first = bucketDocId(ip);
  const second = bucketDocId(ip);
  assert.equal(first, second);
  // No colons, dots or slashes are allowed in a Firestore document id.
  assert.match(first, /^[a-f0-9]{40}$/);
  assert.notEqual(first, bucketDocId('ip:203.0.113.10'));
});

test('documents are measured in bytes, not characters', () => {
  const ascii = { text: 'a'.repeat(100) };
  const multibyte = { text: 'پ'.repeat(100) };
  assert.ok(estimateDocBytes(multibyte) > estimateDocBytes(ascii));
});

test('the document size guard rejects payloads Firestore would refuse', () => {
  assert.ok(withinDocLimit({ payload_json: 'x'.repeat(1000) }));
  assert.ok(!withinDocLimit({ payload_json: 'x'.repeat(2_000_000) }));
});

test('hydration restores every collection that was persisted', async () => {
  const store = new FakeDocStore();
  store.seed(COLLECTIONS.siteSettings, 'main', {
    id: 'main',
    payload_json: '{"glowIntensity":1.5}',
    updated_at: '2026-01-01T00:00:00.000Z',
    updated_by: 'admin',
  });
  store.seed(COLLECTIONS.adminCredential, 'main', {
    id: 1,
    username: 'admin',
    normalized_username: 'admin',
    password_hash: 'h',
    password_salt: 's',
    token_version: 1,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  });
  store.seed(COLLECTIONS.sessionMeta, encodeURIComponent('signing_secret'), {
    value: 'secret',
  });
  store.seed(COLLECTIONS.cmsItems, 'project-1', {
    id: 'project-1',
    kind: 'project',
    is_public: 1,
    deleted: 0,
    sort_order: 1,
    payload_json: '{}',
    updated_at: '2026-01-01T00:00:00.000Z',
    updated_by: 'admin',
  });

  const state = await store.hydrate();
  assert.equal(state.siteSettings?.payload_json, '{"glowIntensity":1.5}');
  assert.equal(state.adminCredential?.username, 'admin');
  assert.equal(state.sessionMeta['signing_secret'], 'secret');
  assert.ok(state.cmsItems['project-1']);
});

test('the empty snapshot is not shared between instances', () => {
  const a = emptyCollections();
  const b = emptyCollections();
  a.cmsItems['x'] = {} as never;
  assert.deepEqual(b.cmsItems, {});
  assert.deepEqual(a.guestbook, {});
});
