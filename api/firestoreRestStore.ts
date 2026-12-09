import crypto from 'node:crypto';
import { emptyCollections } from './firestoreStore.ts';

/**
 * Firestore over the plain REST API (no SDK).
 *
 * WHY THIS EXISTS
 * ---------------
 * The SDK path cannot be relied on inside a Vercel function. Bundling is decided
 * by static analysis, and a dependency required dynamically from inside an
 * IIFE may simply not be shipped with the function. When that happens the app
 * correctly degrades -- and every admin change silently reverts on the next
 * cold start, which is exactly the symptom this whole effort is meant to kill.
 *
 * This adapter talks to the same Firestore database using `fetch` and a
 * self-signed JWT, so it needs nothing but the service-account JSON:
 *
 *   1. build a JWT (RS256) and exchange it for an OAuth2 access token,
 *   2. cache that token until shortly before it expires,
 *   3. map each document to the Firestore REST value format.
 *
 * Interface-compatible with the SDK-backed store, so `createFirestoreAdapter`
 * accepts either one.
 */

/**
 * NOTE: this module is inlined into api/index.ts, which imports express. The
 * bare `Response` / `Request` names would then resolve to express's types and
 * silently break every fetch signature, so the DOM fetch types are aliased here.
 */
type FetchResponse = Awaited<ReturnType<typeof fetch>>;
type FetchInit = Parameters<typeof fetch>[1];

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPES = [
  'https://www.googleapis.com/auth/datastore',
  'https://www.googleapis.com/auth/cloud-platform',
].join(' ');

/** Refresh a little before expiry so a request never races the deadline. */
const TOKEN_SAFETY_MARGIN_MS = 60_000;

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
}

/** Firestore REST value wrapper. */
type RestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { mapValue: { fields: Record<string, RestValue> } }
  | { arrayValue: { values?: RestValue[] } }
  | { timestampValue: string };

type RestDocument = { fields?: Record<string, RestValue> };

function toRestValue(value: unknown): RestValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => toRestValue(item)) } };
  }
  return {
    mapValue: { fields: toRestFields(value as Record<string, unknown>) },
  };
}

function toRestFields(input: Record<string, unknown>): Record<string, RestValue> {
  const fields: Record<string, RestValue> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    fields[key] = toRestValue(value);
  }
  return fields;
}

function fromRestValue(value: RestValue): unknown {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('mapValue' in value) return fromRestFields(value.mapValue.fields ?? {});
  if ('arrayValue' in value) {
    return (value.arrayValue.values ?? []).map((item) => fromRestValue(item));
  }
  return null;
}

function fromRestFields(fields: Record<string, RestValue>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    output[key] = fromRestValue(value);
  }
  return output;
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** Builds the RS256-signed assertion Google exchanges for an access token. */
export function buildAssertion(account: ServiceAccount, nowMs = Date.now()): string {
  const iat = Math.floor(nowMs / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPES,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    })
  );
  const signingInput = `${header}.${claims}`;
  const signature = crypto
    .createSign('RSA-SHA256')
    .update(signingInput)
    .sign(account.private_key);
  return `${signingInput}.${base64url(signature)}`;
}

/**
 * Adapts the REST store to the `RemoteDocStore` shape the adapter already
 * expects, so both backends are interchangeable.
 */
/**
 * Blank snapshot. Uses `emptyCollections()` from the inlined store module so the
 * shape stays exactly in sync with what the adapter expects -- a hand-written
 * copy here drifted and produced a type error that only appeared after inlining.
 */
function emptyState() {
  return emptyCollections();
}

export function restDocStoreAsRemote(
  store: RestDocStore,
  collections: typeof import('./firestoreStore.ts').COLLECTIONS
) {
  return {
    kind: 'firestore-rest' as const,
    probe: () => store.probe(),
    async hydrate() {
      const state = emptyState();
      const [credential, settings, notify] = await Promise.all([
        store.get(collections.adminCredential, 'main'),
        store.get(collections.siteSettings, 'main'),
        store.get(collections.adminNotifyConfig, 'main'),
      ]);
      if (credential) state.adminCredential = credential as never;
      if (settings) state.siteSettings = settings as never;
      if (notify) state.adminNotifyConfig = notify as never;

      const [sessionDocs, attemptDocs, cmsDocs, productDocs, orderDocs, guestDocs] =
        await Promise.all([
          store.list(collections.sessionMeta),
          store.list(collections.loginAttempts),
          store.list(collections.cmsItems),
          store.list(collections.shopProducts),
          store.list(collections.shopOrders),
          store.list(collections.guestbook),
        ]);

      for (const doc of sessionDocs) {
        if (doc.data && 'value' in doc.data) {
          state.sessionMeta[decodeURIComponent(doc.id)] = doc.data.value as never;
        }
      }
      for (const doc of attemptDocs) {
        state.loginAttempts[doc.id] = doc.data as never;
      }
      for (const doc of cmsDocs) state.cmsItems[doc.id] = doc.data as never;
      for (const doc of productDocs) state.shopProducts[doc.id] = doc.data as never;
      for (const doc of orderDocs) state.shopOrders[doc.id] = doc.data as never;
      for (const doc of guestDocs) state.guestbook[doc.id] = doc.data as never;

      return state;
    },
    write(collection: string, id: string, value: Record<string, unknown> | null) {
      return store.write(collection, id, value);
    },
  };
}

export interface RestStoreOptions {
  account: ServiceAccount;
  databaseId: string;
  /** Injected for tests. */
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export interface RestDocStore {
  kind: 'firestore-rest';
  probe(): Promise<boolean>;
  list(collection: string): Promise<Array<{ id: string; data: Record<string, unknown> }>>;
  get(collection: string, id: string): Promise<Record<string, unknown> | null>;
  write(
    collection: string,
    id: string,
    value: Record<string, unknown> | null
  ): Promise<void>;
}

/**
 * Creates the REST-backed store. `probe` performs a real read so credentials are
 * verified before this backend is adopted.
 */
export function createRestDocStore(options: RestStoreOptions): RestDocStore {
  const doFetch = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const account = options.account;
  const databaseId = options.databaseId || '(default)';

  let cachedToken: { value: string; expiresAt: number } | null = null;
  // Hydration fires several reads at once. Without sharing the in-flight
  // exchange, each one requests its own token -- wasteful and a needless way to
  // trip Google's rate limits on a cold start.
  let inFlightToken: Promise<string> | null = null;

  function documentsBase(): string {
    const project = encodeURIComponent(account.project_id);
    const db = encodeURIComponent(databaseId);
    return `https://firestore.googleapis.com/v1/projects/${project}/databases/${db}/documents`;
  }

  async function getAccessToken(): Promise<string> {
    if (cachedToken && cachedToken.expiresAt - TOKEN_SAFETY_MARGIN_MS > now()) {
      return cachedToken.value;
    }
    if (inFlightToken) return inFlightToken;
    inFlightToken = exchangeToken().finally(() => {
      inFlightToken = null;
    });
    return inFlightToken;
  }

  async function exchangeToken(): Promise<string> {
    const assertion = buildAssertion(account, now());
    const res = await doFetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(
        `token exchange failed (${res.status}): ${body.slice(0, 160)}`
      );
    }
    const json = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!json.access_token) throw new Error('token exchange returned no token');
    cachedToken = {
      value: json.access_token,
      expiresAt: now() + (json.expires_in ?? 3600) * 1000,
    };
    return cachedToken.value;
  }

  async function authedFetch(url: string, init: FetchInit = {}): Promise<FetchResponse> {
    const token = await getAccessToken();
    return doFetch(url, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
    });
  }

  const docUrl = (collection: string, id: string) =>
    `${documentsBase()}/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`;

  return {
    kind: 'firestore-rest',

    async probe() {
      const res = await authedFetch(
        `${documentsBase()}/${encodeURIComponent('pv_meta')}?pageSize=1`
      );
      return res.ok;
    },

    async list(collection: string) {
      const out: Array<{ id: string; data: Record<string, unknown> }> = [];
      let pageToken: string | undefined;
      // Firestore caps a page at 300; loop so a large collection is never
      // silently truncated (the SDK path read everything).
      for (let page = 0; page < 20; page += 1) {
        const params = new URLSearchParams({ pageSize: '300' });
        if (pageToken) params.set('pageToken', pageToken);
        const res = await authedFetch(
          `${documentsBase()}/${encodeURIComponent(collection)}?${params}`
        );
        if (res.status === 404) return out; // collection does not exist yet
        if (!res.ok) {
          throw new Error(`list ${collection} failed (${res.status})`);
        }
        const json = (await res.json()) as {
          documents?: Array<{ name: string } & RestDocument>;
          nextPageToken?: string;
        };
        for (const doc of json.documents ?? []) {
          out.push({
            // `name` is `projects/../databases/../documents/<collection>/<id>`.
            id: doc.name.split('/').pop() ?? '',
            data: fromRestFields(doc.fields ?? {}),
          });
        }
        if (!json.nextPageToken) break;
        pageToken = json.nextPageToken;
      }
      return out;
    },

    async get(collection, id) {
      const res = await authedFetch(docUrl(collection, id));
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`get ${collection}/${id} failed (${res.status})`);
      const doc = (await res.json()) as RestDocument;
      return fromRestFields(doc.fields ?? {});
    },

    async write(collection, id, value) {
      if (value === null) {
        const res = await authedFetch(docUrl(collection, id), { method: 'DELETE' });
        // Deleting something that is already gone is a success.
        if (!res.ok && res.status !== 404) {
          throw new Error(`delete ${collection}/${id} failed (${res.status})`);
        }
        return;
      }
      const res = await authedFetch(docUrl(collection, id), {
        method: 'PATCH',
        body: JSON.stringify({ fields: toRestFields(value) }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(
          `write ${collection}/${id} failed (${res.status}): ${body.slice(0, 160)}`
        );
      }
    },
  };
}
