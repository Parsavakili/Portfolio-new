import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { buildAssertion, createRestDocStore } from './firestoreRestStore.ts';

/**
 * The REST transport exists because the SDK could not be relied on inside the
 * deployed function. It therefore has to be provably correct on its own:
 * unsigned-but-well-formed JWTs, or a mis-mapped value, would silently corrupt
 * stored data on every save.
 */

// A throwaway RSA key so the tests do not depend on any real credential.
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const ACCOUNT = {
  client_email: 'test@example.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  project_id: 'demo-project',
};

const decode = (part: string) =>
  JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

test('the assertion is a JWT signed with the service-account key', () => {
  const jwt = buildAssertion(ACCOUNT);
  const [header, claims, signature] = jwt.split('.');
  assert.equal(decode(header).alg, 'RS256');
  assert.equal(decode(claims).iss, ACCOUNT.client_email);
  assert.ok(
    String(decode(claims).scope).includes('datastore'),
    'must request the datastore scope'
  );
  const valid = crypto
    .createVerify('RSA-SHA256')
    .update(`${header}.${claims}`)
    .verify(publicKey, Buffer.from(signature, 'base64url'));
  assert.equal(valid, true, 'signature must verify against the public key');
});

test('the assertion expires in an hour, not immediately or never', () => {
  const now = 1_700_000_000_000;
  const claims = decode(buildAssertion(ACCOUNT, now).split('.')[1]);
  assert.equal(claims.iat, Math.floor(now / 1000));
  assert.equal(claims.exp - claims.iat, 3600);
});

test('writes are mapped to Firestore REST values', async () => {
  const seen: any[] = [];
  const fetchImpl = (async (url: any, init: any = {}) => {
    if (String(url).includes('oauth2')) {
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), {
        status: 200,
      });
    }
    if (init.method === 'PATCH') seen.push(JSON.parse(init.body).fields);
    return new Response('{}', { status: 200 });
  }) as unknown as typeof fetch;

  const store = createRestDocStore({
    account: ACCOUNT,
    databaseId: 'db',
    fetchImpl,
  });
  await store.write('pv_site_settings', 'main', {
    id: 'main',
    payload_json: '{"glowIntensity":1.5}',
    stock: 7,
    ratio: 0.5,
    active: true,
    nested: { a: [1, 2] },
  });

  const fields = seen[0];
  assert.deepEqual(fields.id, { stringValue: 'main' });
  assert.deepEqual(fields.stock, { integerValue: '7' });
  assert.deepEqual(fields.ratio, { doubleValue: 0.5 });
  assert.deepEqual(fields.active, { booleanValue: true });
  assert.deepEqual(fields.nested.mapValue.fields.a.arrayValue.values, [
    { integerValue: '1' },
    { integerValue: '2' },
  ]);
});

test('an access token is reused instead of exchanged on every write', async () => {
  let tokenCalls = 0;
  const fetchImpl = (async (url: any, init: any = {}) => {
    if (String(url).includes('oauth2')) {
      tokenCalls += 1;
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), {
        status: 200,
      });
    }
    return new Response('{}', { status: init.method === 'DELETE' ? 404 : 200 });
  }) as unknown as typeof fetch;

  const store = createRestDocStore({
    account: ACCOUNT,
    databaseId: 'db',
    fetchImpl,
  });
  await store.write('c', 'a', { x: 1 });
  await store.write('c', 'b', { x: 2 });
  await store.write('c', 'c', { x: 3 });
  assert.equal(tokenCalls, 1, 'one token exchange must cover several writes');
});

test('deleting a document that is already gone counts as success', async () => {
  const fetchImpl = (async (url: any, init: any = {}) => {
    if (String(url).includes('oauth2')) {
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), {
        status: 200,
      });
    }
    return new Response('{}', { status: init.method === 'DELETE' ? 404 : 200 });
  }) as unknown as typeof fetch;

  const store = createRestDocStore({ account: ACCOUNT, databaseId: 'db', fetchImpl });
  await assert.doesNotReject(() => store.write('c', 'missing', null));
});

test('a failed write throws, so the caller can refuse to say "saved"', async () => {
  const fetchImpl = (async (url: any) => {
    if (String(url).includes('oauth2')) {
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), {
        status: 200,
      });
    }
    return new Response('permission denied', { status: 403 });
  }) as unknown as typeof fetch;

  const store = createRestDocStore({ account: ACCOUNT, databaseId: 'db', fetchImpl });
  await assert.rejects(() => store.write('c', 'a', { x: 1 }), /403/);
});

test('a missing collection reads as empty rather than crashing', async () => {
  const fetchImpl = (async (url: any) => {
    if (String(url).includes('oauth2')) {
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;

  const store = createRestDocStore({ account: ACCOUNT, databaseId: 'db', fetchImpl });
  assert.deepEqual(await store.list('pv_guestbook'), []);
  assert.equal(await store.get('pv_guestbook', 'x'), null);
});

test('a rejected token exchange surfaces the provider message', async () => {
  const fetchImpl = (async () =>
    new Response('invalid_grant', { status: 400 })) as unknown as typeof fetch;
  const store = createRestDocStore({ account: ACCOUNT, databaseId: 'db', fetchImpl });
  await assert.rejects(() => store.probe(), /invalid_grant/);
});

test('concurrent requests share a single token exchange', async () => {
  let tokenCalls = 0;
  const fetchImpl = (async (url: any) => {
    if (String(url).includes('oauth2')) {
      tokenCalls += 1;
      return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), {
        status: 200,
      });
    }
    return new Response(JSON.stringify({ documents: [] }), { status: 200 });
  }) as unknown as typeof fetch;

  const store = createRestDocStore({ account: ACCOUNT, databaseId: 'db', fetchImpl });
  // Hydration reads several collections at once on a cold start.
  await Promise.all([store.probe(), store.list('a'), store.list('b'), store.list('c')]);
  assert.equal(tokenCalls, 1, 'parallel callers must share one exchange');
});
