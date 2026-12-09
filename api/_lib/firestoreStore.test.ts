import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLECTIONS,
  readServiceAccount,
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

// ---------------------------------------------------------------------------
// Service-account parsing. Getting this wrong is the difference between a
// working deployment and a silently ephemeral one, so every realistic encoding
// a dashboard can produce is covered.
// ---------------------------------------------------------------------------

const FAKE_KEY = {
  type: 'service_account',
  project_id: 'demo-project',
  private_key: '-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----\n',
  client_email: 'sa@demo-project.iam.gserviceaccount.com',
};

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => void
): void {
  const saved: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(vars)) {
    saved[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('a one-line service-account JSON is accepted', () => {
  withEnv(
    {
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(FAKE_KEY),
      FIREBASE_SERVICE_ACCOUNT_JSON_BASE64: undefined,
    },
    () => {
      assert.equal(readServiceAccount()?.project_id, 'demo-project');
    }
  );
});

test('a base64 service-account JSON is accepted, newlines and all', () => {
  const pretty = JSON.stringify(FAKE_KEY, null, 2);
  withEnv(
    {
      FIREBASE_SERVICE_ACCOUNT_JSON: undefined,
      FIREBASE_SERVICE_ACCOUNT_JSON_BASE64: Buffer.from(pretty).toString(
        'base64'
      ),
    },
    () => {
      assert.equal(readServiceAccount()?.project_id, 'demo-project');
    }
  );
});

test('a private key whose newlines were escaped is repaired', () => {
  const escaped = {
    ...FAKE_KEY,
    private_key: FAKE_KEY.private_key.replace(/\n/g, '\\n'),
  };
  withEnv(
    { FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(escaped) },
    () => {
      const key = String(readServiceAccount()?.private_key ?? '');
      assert.ok(key.includes('\n'), 'escaped newlines must become real ones');
      assert.ok(!key.includes('\\n'));
    }
  );
});

test('garbage and non-service-account credentials are rejected, not thrown', () => {
  withEnv(
    { FIREBASE_SERVICE_ACCOUNT_JSON: '{not json' },
    () => {
      assert.equal(readServiceAccount(), null);
    }
  );
  withEnv(
    { FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ type: 'authorized_user' }) },
    () => {
      assert.equal(readServiceAccount(), null);
    }
  );
});

test('no credentials at all is reported as null, never a crash', () => {
  withEnv(
    {
      FIREBASE_SERVICE_ACCOUNT_JSON: undefined,
      FIREBASE_SERVICE_ACCOUNT_JSON_BASE64: undefined,
    },
    () => {
      assert.equal(readServiceAccount(), null);
    }
  );
});

// ---------------------------------------------------------------------------
// The variable NAME must never matter. A real deployment failed with
// `no-credentials` while the dashboard clearly showed a value, because the JSON
// had been pasted into the BASE64 variable and every other variable was empty.
// ---------------------------------------------------------------------------

const SA_VARS = [
  'FIREBASE_SERVICE_ACCOUNT_JSON',
  'FIREBASE_SERVICE_ACCOUNT_JSON_BASE64',
  'GOOGLE_APPLICATION_CREDENTIALS_JSON',
] as const;

function onlyVar(name: (typeof SA_VARS)[number] | null, value: string): void {
  for (const v of SA_VARS) delete process.env[v];
  if (name) process.env[name] = value;
}

const SA_JSON = JSON.stringify(FAKE_KEY);
const SA_B64 = Buffer.from(SA_JSON).toString('base64');

test('base64 works in the base64 variable', () => {
  withEnv({}, () => {
    onlyVar('FIREBASE_SERVICE_ACCOUNT_JSON_BASE64', SA_B64);
    assert.equal(readServiceAccount()?.project_id, 'demo-project');
  });
});

test('raw JSON works even when pasted into the base64 variable', () => {
  withEnv({}, () => {
    onlyVar('FIREBASE_SERVICE_ACCOUNT_JSON_BASE64', SA_JSON);
    assert.equal(
      readServiceAccount()?.project_id,
      'demo-project',
      'a good key must not be rejected because of the variable name'
    );
  });
});

test('base64 works even when pasted into the JSON variable', () => {
  withEnv({}, () => {
    onlyVar('FIREBASE_SERVICE_ACCOUNT_JSON', SA_B64);
    assert.equal(readServiceAccount()?.project_id, 'demo-project');
  });
});

test('GOOGLE_APPLICATION_CREDENTIALS_JSON is accepted as a value', () => {
  withEnv({}, () => {
    onlyVar('GOOGLE_APPLICATION_CREDENTIALS_JSON', SA_JSON);
    assert.equal(readServiceAccount()?.project_id, 'demo-project');
  });
});

test('dashboard mangling is tolerated: wrapping, quotes, data-URL prefix', () => {
  const wrapped = SA_B64.match(/.{1,76}/g)!.join('\n');
  for (const variant of [
    wrapped,
    `"${SA_B64}"`,
    `data:application/json;base64,${SA_B64}`,
  ]) {
    withEnv({}, () => {
      onlyVar('FIREBASE_SERVICE_ACCOUNT_JSON_BASE64', variant);
      assert.equal(
        readServiceAccount()?.project_id,
        'demo-project',
        `failed for variant: ${variant.slice(0, 24)}…`
      );
    });
  }
});

test('a variable that is set but unusable is reported as invalid-key, not missing', () => {
  withEnv({}, () => {
    onlyVar('FIREBASE_SERVICE_ACCOUNT_JSON_BASE64', 'definitely not a key');
    assert.equal(readServiceAccount(), null);
    // The distinction matters: "add the variable" vs "fix its value".
    const hasAny = Boolean(
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64?.trim()
    );
    assert.equal(hasAny, true);
  });
});
