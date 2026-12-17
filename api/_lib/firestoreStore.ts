import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  applicationDefault as firebaseAdminApplicationDefault,
  cert as firebaseAdminCert,
  getApps as firebaseAdminGetApps,
  initializeApp as firebaseAdminInitializeApp,
} from 'firebase-admin/app';
import { getFirestore as firebaseAdminGetFirestore } from 'firebase-admin/firestore';

/**
 * Durable, zero-native-dependency persistence for serverless hosting.
 *
 * WHY THIS EXISTS
 * ---------------
 * Vercel / Lambda have no writable disk that survives a cold start. The old
 * fallback wrote a JSON file to /tmp, which is per-instance and wiped between
 * invocations, so every admin setting silently reverted a few minutes after
 * being saved — the value *was* stored, the storage just evaporated.
 *
 * This adapter keeps the exact same shape as the other two stores (SQLite and
 * the /tmp JSON file) but persists every collection as a Firestore document, so
 * settings, the admin account, the guestbook and shop data all survive.
 *
 * DESIGN NOTES
 *  - All reads are synchronous and served from an in-process cache, because the
 *    Express handlers in api/index.ts are written synchronously. Each cold start
 *    hydrates the cache once (see `hydrate`), and every mutation writes through
 *    to Firestore before returning.
 *  - Document writes are awaited internally via a serialised promise queue. The
 *    in-memory state is the source of truth for the current instance, so a slow
 *    network round-trip can never lose a change: it is applied locally first and
 *    flushed in order. `flush()` lets a route wait for durability before it
 *    reports success to the admin.
 *  - Credentials: FIREBASE_SERVICE_ACCOUNT_JSON (the whole JSON key, single
 *    line) or GOOGLE_APPLICATION_CREDENTIALS. When neither is present we fall
 *    back to the emulator/ADC path so local development keeps working.
 */

// ---------------------------------------------------------------------------
// Types mirrored from api/index.ts (kept structural so this module stays
// self-contained and can be bundled on its own).
// ---------------------------------------------------------------------------

export interface AdminCredentialRow {
  id: number;
  username: string;
  normalized_username: string;
  password_hash: string;
  password_salt: string;
  token_version: number;
  created_at: string;
  updated_at: string;
}

export interface LoginAttemptRow {
  bucket: string;
  fail_count: number;
  locked_until: number;
  updated_at: number;
}

export interface SiteSettingsRow {
  id: string;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

export interface CmsItemRow {
  id: string;
  kind: string;
  is_public: number;
  deleted: number;
  sort_order: number;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

export interface ShopProductRow {
  id: string;
  is_public: number;
  sort_order: number;
  stock_count: number;
  payload_json: string;
  updated_at: string;
}

export interface ShopOrderRow {
  id: string;
  order_code: string;
  status: string;
  phone_digits: string;
  payload_json: string;
  created_at: string;
  updated_at: string;
}

export interface GuestbookStoredRecord {
  id: string;
  name: string;
  message: string;
  contact?: string;
  adminReply?: string;
  repliedAt?: string;
  moderationNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface ShopReviewStoredRecord {
  id: string;
  productId: string;
  rating: number;
  authorName: string;
  title?: string;
  comment: string;
  verifiedPurchase?: boolean;
  adminReply?: string;
  repliedAt?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface ContactMessageStoredRecord {
  id: string;
  referenceCode: string;
  inquiryType: 'project' | 'collaboration' | 'consultation' | 'support' | 'general';
  name: string;
  email: string;
  phoneOrTelegram: string;
  subject: string;
  message: string;
  budget: string;
  timeline: string;
  language: 'fa' | 'en';
  source: '2d' | '3d';
  status: 'unread' | 'read' | 'replied' | 'archived';
  adminEmailSent: boolean;
  autoReplyEmailSent: boolean;
  replies: Array<{
    id: string;
    body: string;
    senderName: string;
    emailSent: boolean;
    emailProvider?: string;
    createdAt: string;
  }>;
  originHash: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface ShopCustomerStoredRecord {
  id: string;
  fullName: string;
  email: string;
  normalizedEmail: string;
  emailVerified: boolean;
  passwordHash: string;
  passwordSalt: string;
  tokenVersion: number;
  phone: string;
  city: string;
  postalCode: string;
  address: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
  [key: string]: unknown;
}

export interface ShopCouponStoredRecord {
  id: string;
  code: string;
  descriptionEn: string;
  descriptionFa: string;
  discountType: 'percent' | 'fixed_toman' | 'fixed_usd';
  discountValue: number;
  minSubtotalToman: number;
  minSubtotalUsd: number;
  maxUses: number;
  usedCount: number;
  expiresAt?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface BlogMediaStoredItem {
  id: string;
  kind: 'audio' | 'video' | 'image' | 'document' | 'link';
  provider:
    | 'google-drive'
    | 'dropbox'
    | 'onedrive'
    | 'youtube'
    | 'aparat'
    | 'soundcloud'
    | 'spotify'
    | 'mega'
    | 'direct';
  titleEn: string;
  titleFa: string;
  url: string;
  captionEn?: string;
  captionFa?: string;
  duration?: string;
}

export interface BlogPostStoredRecord {
  id: string;
  slug: string;
  category: 'article' | 'news' | 'music' | 'interesting' | 'tutorial';
  titleEn: string;
  titleFa: string;
  excerptEn: string;
  excerptFa: string;
  contentEn: string;
  contentFa: string;
  coverImageUrl: string;
  tags: string[];
  mediaItems: BlogMediaStoredItem[];
  allowComments: boolean;
  isPublic: boolean;
  pinned: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface BlogCommentStoredRecord {
  id: string;
  postId: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorEmail: string;
  authorRole: 'member' | 'admin';
  authorVerified: boolean;
  body: string;
  status: 'pending' | 'approved' | 'rejected';
  moderationNote?: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface AdminNotificationConfig {
  [key: string]: unknown;
}

/** Everything the API layer persists. */
export interface StoreCollections {
  adminCredential: AdminCredentialRow | null;
  sessionMeta: Record<string, number | string>;
  loginAttempts: Record<string, LoginAttemptRow>;
  siteSettings: SiteSettingsRow | null;
  cmsItems: Record<string, CmsItemRow>;
  shopProducts: Record<string, ShopProductRow>;
  shopOrders: Record<string, ShopOrderRow>;
  shopReviews: Record<string, ShopReviewStoredRecord>;
  shopCustomers: Record<string, ShopCustomerStoredRecord>;
  shopCoupons: Record<string, ShopCouponStoredRecord>;
  blogPosts: Record<string, BlogPostStoredRecord>;
  blogComments: Record<string, BlogCommentStoredRecord>;
  adminNotifyConfig: AdminNotificationConfig | null;
  guestbook: Record<string, GuestbookStoredRecord>;
  contactMessages: Record<string, ContactMessageStoredRecord>;
}

export interface RemoteDocStore {
  /** Firestore instance (or any compatible double used in tests). */
  readonly kind: 'firestore';
  /** Loads every collection into `collections`. Called once per instance and on cache refresh. */
  hydrate(): Promise<StoreCollections>;
  /** Round-trips one document to prove credentials work. Optional. */
  probe?(): Promise<boolean>;
  /** Writes a single document. Flushed in order by the adapter. */
  write(
    collection: string,
    id: string,
    value: Record<string, unknown> | null
  ): Promise<void>;
  /**
   * Executes an atomic Firestore transaction for concurrent multi-instance
   * operations such as stock verification + deduction + order creation.
   */
  runTransaction?<T>(
    fn: (tx: {
      getDoc(collection: string, id: string): Promise<Record<string, unknown> | null>;
      setDoc(collection: string, id: string, value: Record<string, unknown>): void;
    }) => Promise<T>
  ): Promise<T>;
}

// ---------------------------------------------------------------------------
// Firestore wiring
// ---------------------------------------------------------------------------

/** Firestore rejects documents above ~1 MiB. Stay safely under it. */
export const FIRESTORE_DOC_LIMIT_BYTES = 1_048_576;
/** Leave headroom for Firestore's accounting overhead. */
export const FIRESTORE_SAFE_DOC_BYTES = 900_000;

export const COLLECTIONS = {
  meta: 'pv_meta',
  adminCredential: 'pv_admin_credential',
  sessionMeta: 'pv_session_meta',
  loginAttempts: 'pv_login_attempts',
  siteSettings: 'pv_site_settings',
  cmsItems: 'pv_cms_items',
  shopProducts: 'pv_shop_products',
  shopOrders: 'pv_shop_orders',
  shopReviews: 'pv_shop_reviews',
  shopCustomers: 'pv_shop_customers',
  shopCoupons: 'pv_shop_coupons',
  blogPosts: 'pv_blog_posts',
  blogComments: 'pv_blog_comments',
  adminNotifyConfig: 'pv_admin_notify_config',
  guestbook: 'pv_guestbook',
  contactMessages: 'pv_contact_messages',
} as const;

/**
 * Reads the service account from the environment.
 *
 * Two accepted forms, because pasting a multi-line JSON into a dashboard is the
 * single most common way this fails:
 *   1. FIREBASE_SERVICE_ACCOUNT_JSON        -- the JSON, ideally on one line
 *   2. FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 -- the same JSON base64-encoded,
 *      which cannot be broken by newline handling at all.
 * A private key whose newlines arrived escaped (\\n) is repaired here.
 */
/** Strips dashboard mangling: surrounding quotes, a data-URL prefix, whitespace. */
function normalizeCredentialValue(value: string): string {
  let v = value.trim();
  // Some dashboards wrap the whole value in quotes when it is pasted.
  v = v.replace(/^["']+|["']+$/g, '').trim();
  // A data: URL is a common way to paste base64.
  v = v.replace(/^data:[^,]*;base64,/i, '').trim();
  // Base64 is newline-insensitive; wrapping or CRLF must not matter.
  v = v.replace(/\s+/g, '');
  // Accept the URL-safe alphabet too (it appears when a value round-trips
  // through a URL-safe encoder).
  v = v.replace(/-/g, '+').replace(/_/g, '/');
  // Restore missing standard base64 padding if stripped by a dashboard/encoder.
  const remainder = v.length % 4;
  if (remainder === 2 || remainder === 3) {
    v += '='.repeat(4 - remainder);
  }
  return v;
}

/**
 * Accepts a JSON candidate and returns it as a service account, or null.
 * Normalises the private key first, so a key whose newlines arrived escaped
 * still works.
 */
function asServiceAccount(candidate: string): Record<string, unknown> | null {
  try {
    let parsed: unknown = JSON.parse(candidate);
    if (typeof parsed === 'string') {
      parsed = JSON.parse(parsed);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.private_key === 'string') {
      record.private_key = record.private_key.replace(/\\n/g, '\n');
    }
    if (record.type === 'service_account' && record.private_key) return record;
    return null;
  } catch {
    return null;
  }
}

/** True when every character is valid base64 (padding aside). */
function looksLikeBase64(value: string): boolean {
  return /^[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length % 4 === 0 && value.length > 32;
}

/**
 * Reads the service account from the environment.
 *
 * The variable NAME must not matter. An operator who pastes the JSON into the
 * base64 variable (or the base64 into the JSON variable) still supplied a
 * perfectly good key, and rejecting it produced a mysterious
 * "no-credentials" while the dashboard clearly showed a value. Every variable is
 * therefore tried in every form: raw JSON first, then base64-decoded.
 *
 * Accepted sources:
 *   FIREBASE_SERVICE_ACCOUNT_JSON        -- the JSON, ideally on one line
 *   FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 -- the same JSON, base64-encoded (or raw JSON)
 *   GOOGLE_APPLICATION_CREDENTIALS_JSON  -- JSON (NOT a file path)
 */
export function readServiceAccount(): Record<string, unknown> | null {
  const rawValues = [
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64,
    process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON,
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

  for (const rawValue of rawValues) {
    const trimmed = rawValue.trim();
    // 1. Straight JSON in whichever variable it landed (including dashboard-quoted JSON).
    const direct = asServiceAccount(trimmed);
    if (direct) return direct;

    const unquoted = trimmed.replace(/^["']+|["']+$/g, '').trim();
    if (unquoted && unquoted !== trimmed) {
      const directUnquoted = asServiceAccount(unquoted);
      if (directUnquoted) return directUnquoted;
    }

    // 2. Base64 (padded, unpadded, or URL-safe), in whichever variable it landed.
    const cleaned = normalizeCredentialValue(rawValue);
    if (!looksLikeBase64(cleaned)) continue;
    const decoded = Buffer.from(cleaned, 'base64').toString('utf8');
    const fromBase64 = asServiceAccount(decoded);
    if (fromBase64) return fromBase64;
  }
  return null;
}

/** Why Firestore could not be used, for the admin panel (never a stack trace). */
export type FirestoreUnavailableReason =
  | 'no-credentials'
  | 'sdk-missing'
  | 'unreachable'
  /** A credential variable is present, but its content is not a usable key. */
  | 'invalid-key';

export function firestoreDatabaseId(): string {
  if (process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim()) {
    return process.env.FIREBASE_FIRESTORE_DATABASE_ID.trim();
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        firestoreDatabaseId?: string;
      };
      if (parsed.firestoreDatabaseId) return parsed.firestoreDatabaseId;
    }
  } catch {
    // Fall through to the default database.
  }
  return '(default)';
}

/**
 * Builds the Firestore-backed document store, or returns null when the
 * firebase-admin SDK / credentials are unavailable so the caller can fall back.
 */
export interface FirestoreFactoryResult {
  store: RemoteDocStore | null;
  reason: FirestoreUnavailableReason | null;
}

export function createFirestoreDocStoreDetailed(): FirestoreFactoryResult {
  const serviceAccount = readServiceAccount();
  if (!serviceAccount && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    // Report the real situation: a variable that exists but cannot be parsed is
    // a broken paste (fix the value), not a missing setting (add the variable).
    const anyCredentialEnv = Boolean(
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64?.trim() ||
        process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON?.trim()
    );
    return { store: null, reason: anyCredentialEnv ? 'invalid-key' : 'no-credentials' };
  }
  try {
    const makeCredential = (): unknown => {
      if (serviceAccount && typeof firebaseAdminCert === 'function') {
        return firebaseAdminCert(serviceAccount as Record<string, string>);
      }
      if (typeof firebaseAdminApplicationDefault === 'function') {
        return firebaseAdminApplicationDefault();
      }
      return undefined;
    };

    const appName = 'pv-api';
    let app: unknown;
    const apps =
      typeof firebaseAdminGetApps === 'function' ? firebaseAdminGetApps() : [];
    const existing = apps.find((a) => a?.name === appName);
    if (existing) {
      app = existing;
    } else {
      const credential = makeCredential();
      const options: Record<string, unknown> = {};
      if (credential !== undefined) options.credential = credential;
      if (serviceAccount?.project_id) options.projectId = serviceAccount.project_id;
      app = firebaseAdminInitializeApp(options, appName);
    }

    // A named database must be selected at construction time; calling
    // `settings({ databaseId })` afterwards does not switch collections.
    const databaseId = firestoreDatabaseId();
    const db = (
      databaseId && databaseId !== '(default)'
        ? firebaseAdminGetFirestore(app as never, databaseId)
        : firebaseAdminGetFirestore(app as never)
    ) as unknown as FirestoreLike;

    try {
      db.settings?.({ ignoreUndefinedProperties: true });
    } catch {
      // Firestore throws if settings() was already called on this instance;
      // stripUndefinedDeep below still guarantees clean payloads.
    }

    const stripUndefinedDeep = <T,>(input: T): T => {
      if (Array.isArray(input)) {
        return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
      }
      if (input && typeof input === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
          if (v !== undefined) {
            out[k] = stripUndefinedDeep(v);
          }
        }
        return out as T;
      }
      return input;
    };

    const store: RemoteDocStore = {
      kind: 'firestore',
      async hydrate() {
        const state = await hydrateFromFirestore(db);
        return state;
      },
      /**
       * Verifies the credentials really work. Without this a misconfigured key
       * would look like an empty database and every save would fail later; the
       * caller uses this to fall back to local storage instead.
       */
      async probe() {
        const ref = db.collection(COLLECTIONS.meta).doc('health');
        await ref.set({ checkedAt: new Date().toISOString() });
        const snap = await ref.get();
        return snap.exists;
      },
      async write(collection, id, value) {
        const ref = db.collection(collection).doc(id);
        if (value === null) {
          await ref.delete();
        } else {
          await ref.set(stripUndefinedDeep(value));
        }
      },
      async runTransaction<T>(
        fn: (tx: {
          getDoc(collection: string, id: string): Promise<Record<string, unknown> | null>;
          setDoc(collection: string, id: string, value: Record<string, unknown>): void;
        }) => Promise<T>
      ): Promise<T> {
        if (typeof db.runTransaction !== 'function') {
          return fn({
            async getDoc(col, id) {
              return readDoc(db, col, id);
            },
            setDoc(col, id, value) {
              void db.collection(col).doc(id).set(stripUndefinedDeep(value));
            },
          });
        }
        return db.runTransaction(async (fsTx) =>
          fn({
            async getDoc(col, id) {
              const snap = await fsTx.get(db.collection(col).doc(id));
              if (!snap.exists) return null;
              return snap.data() ?? null;
            },
            setDoc(col, id, value) {
              fsTx.set(db.collection(col).doc(id), stripUndefinedDeep(value));
            },
          })
        );
      },
    };
    return { store, reason: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return {
      store: null,
      reason: /Cannot find module|MODULE_NOT_FOUND/.test(message)
        ? 'sdk-missing'
        : 'invalid-key',
    };
  }
}

/** Backwards-compatible single-value accessor. */
export function createFirestoreDocStore(): RemoteDocStore | null {
  return createFirestoreDocStoreDetailed().store;
}

interface FirestoreDoc {
  id: string;
  data(): Record<string, unknown> | undefined;
}

interface FirestoreQuery {
  get(): Promise<{ docs: FirestoreDoc[] }>;
}

interface FirestoreDocRef {
  get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
  set(value: Record<string, unknown>): Promise<unknown>;
  delete(): Promise<unknown>;
}

interface FirestoreCollection {
  doc(id: string): FirestoreDocRef;
  get(): Promise<{ docs: FirestoreDoc[] }>;
  where(field: string, op: string, value: unknown): FirestoreQuery;
}

interface FirestoreTransactionLike {
  get(ref: FirestoreDocRef): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
  set(ref: FirestoreDocRef, value: Record<string, unknown>): unknown;
}

interface FirestoreLike {
  collection(name: string): FirestoreCollection;
  runTransaction?: <T>(fn: (tx: FirestoreTransactionLike) => Promise<T>) => Promise<T>;
  settings?: (opts: Record<string, unknown>) => void;
}

/** Reads one document, returning null when missing. */
async function readDoc(
  db: FirestoreLike,
  collection: string,
  id: string
): Promise<Record<string, unknown> | null> {
  try {
    const snap = await db.collection(collection).doc(id).get();
    if (!snap.exists) return null;
    return snap.data() ?? null;
  } catch {
    return null;
  }
}

/** Reads every document in a collection, tolerating a missing collection. */
async function readCollection(
  db: FirestoreLike,
  collection: string
): Promise<FirestoreDoc[]> {
  try {
    const snap = await db.collection(collection).get();
    return snap.docs;
  } catch {
    return [];
  }
}

const EMPTY_COLLECTIONS: StoreCollections = {
  adminCredential: null,
  sessionMeta: {},
  loginAttempts: {},
  siteSettings: null,
  cmsItems: {},
  shopProducts: {},
  shopOrders: {},
  shopReviews: {},
  shopCustomers: {},
  shopCoupons: {},
  blogPosts: {},
  blogComments: {},
  adminNotifyConfig: null,
  guestbook: {},
  contactMessages: {},
};

export function emptyCollections(): StoreCollections {
  return {
    ...EMPTY_COLLECTIONS,
    sessionMeta: {},
    loginAttempts: {},
    cmsItems: {},
    shopProducts: {},
    shopOrders: {},
    shopReviews: {},
    shopCustomers: {},
    shopCoupons: {},
    blogPosts: {},
    blogComments: {},
    guestbook: {},
    contactMessages: {},
  };
}

async function hydrateFromFirestore(
  db: FirestoreLike
): Promise<StoreCollections> {
  const state = emptyCollections();

  const [credential, settings, notify] = await Promise.all([
    readDoc(db, COLLECTIONS.adminCredential, 'main'),
    readDoc(db, COLLECTIONS.siteSettings, 'main'),
    readDoc(db, COLLECTIONS.adminNotifyConfig, 'main'),
  ]);

  if (credential) state.adminCredential = credential as unknown as AdminCredentialRow;
  if (settings) state.siteSettings = settings as unknown as SiteSettingsRow;
  if (notify) state.adminNotifyConfig = notify as AdminNotificationConfig;

  const [
    sessionDocs,
    attemptDocs,
    cmsDocs,
    productDocs,
    orderDocs,
    reviewDocs,
    customerDocs,
    couponDocs,
    blogPostDocs,
    blogCommentDocs,
    guestDocs,
    contactDocs,
  ] = await Promise.all([
    readCollection(db, COLLECTIONS.sessionMeta),
    readCollection(db, COLLECTIONS.loginAttempts),
    readCollection(db, COLLECTIONS.cmsItems),
    readCollection(db, COLLECTIONS.shopProducts),
    readCollection(db, COLLECTIONS.shopOrders),
    readCollection(db, COLLECTIONS.shopReviews),
    readCollection(db, COLLECTIONS.shopCustomers),
    readCollection(db, COLLECTIONS.shopCoupons),
    readCollection(db, COLLECTIONS.blogPosts),
    readCollection(db, COLLECTIONS.blogComments),
    readCollection(db, COLLECTIONS.guestbook),
    readCollection(db, COLLECTIONS.contactMessages),
  ]);

  for (const doc of sessionDocs) {
    const data = doc.data();
    if (data && 'value' in data) {
      state.sessionMeta[doc.id] = data.value as number | string;
    }
  }
  for (const doc of attemptDocs) {
    const data = doc.data();
    if (data) state.loginAttempts[doc.id] = data as unknown as LoginAttemptRow;
  }
  for (const doc of cmsDocs) {
    const data = doc.data();
    if (data) state.cmsItems[doc.id] = data as unknown as CmsItemRow;
  }
  for (const doc of productDocs) {
    const data = doc.data();
    if (data) state.shopProducts[doc.id] = data as unknown as ShopProductRow;
  }
  for (const doc of orderDocs) {
    const data = doc.data();
    if (data) state.shopOrders[doc.id] = data as unknown as ShopOrderRow;
  }
  for (const doc of reviewDocs) {
    const data = doc.data();
    if (data) state.shopReviews[doc.id] = data as unknown as ShopReviewStoredRecord;
  }
  for (const doc of customerDocs) {
    const data = doc.data();
    if (data) state.shopCustomers[doc.id] = data as unknown as ShopCustomerStoredRecord;
  }
  for (const doc of couponDocs) {
    const data = doc.data();
    if (data) state.shopCoupons[doc.id] = data as unknown as ShopCouponStoredRecord;
  }
  for (const doc of blogPostDocs) {
    const data = doc.data();
    if (data) state.blogPosts[doc.id] = data as unknown as BlogPostStoredRecord;
  }
  for (const doc of blogCommentDocs) {
    const data = doc.data();
    if (data) state.blogComments[doc.id] = data as unknown as BlogCommentStoredRecord;
  }
  for (const doc of guestDocs) {
    const data = doc.data();
    if (data) {
      state.guestbook[doc.id] = data as unknown as GuestbookStoredRecord;
    }
  }
  for (const doc of contactDocs) {
    const data = doc.data();
    if (data) {
      state.contactMessages[doc.id] = data as unknown as ContactMessageStoredRecord;
    }
  }

  return state;
}

// ---------------------------------------------------------------------------
// Serialised write queue
// ---------------------------------------------------------------------------

/**
 * Applies writes in order, one at a time, so two rapid admin saves can never
 * land out of order. Failed writes are collected (never thrown) so a transient
 * network blip cannot break the request that triggered it.
 */
export class WriteQueue {
  private readonly sink: RemoteDocStore;
  private tail: Promise<void> = Promise.resolve();
  private failures: string[] = [];
  private pending = 0;

  constructor(sink: RemoteDocStore) {
    this.sink = sink;
  }

  push(collection: string, id: string, value: Record<string, unknown> | null): void {
    this.pending += 1;
    this.tail = this.tail.then(async () => {
      try {
        await this.sink.write(collection, id, value);
      } catch (error) {
        this.failures.push(
          `${collection}/${id}: ${
            error instanceof Error ? error.message : 'unknown error'
          }`
        );
      } finally {
        this.pending -= 1;
      }
    });
  }

  /** Resolves once every queued write has been flushed. */
  async flush(): Promise<{ ok: boolean; failures: string[] }> {
    await this.tail;
    const failures = this.failures.slice();
    this.failures = [];
    return { ok: failures.length === 0, failures };
  }

  get pendingWrites(): number {
    return this.pending;
  }
}

/** Rough byte size of a document as Firestore will account for it. */
export function estimateDocBytes(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8');
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

export function withinDocLimit(value: unknown): boolean {
  return estimateDocBytes(value) <= FIRESTORE_SAFE_DOC_BYTES;
}

/** Stable id for a login-attempt bucket (bucket names contain `:` and IPs). */
export function bucketDocId(bucket: string): string {
  return crypto
    .createHash('sha256')
    .update(bucket, 'utf8')
    .digest('hex')
    .slice(0, 40);
}
