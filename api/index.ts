import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import nodemailer from 'nodemailer';
import { createFirestoreAdapter } from './firestoreAdapter.ts';
import {
  createFirestoreDocStoreDetailed,
  readServiceAccount,
  withinDocLimit,
  type FirestoreUnavailableReason,
} from './firestoreStore.ts';

// ============================================================================
// GUESTBOOK CONTRACT (duplicated on purpose)
//
// This module must stay self-contained: the deployment target bundles ONLY this
// file as a serverless function, so importing from ../src would drag the client
// tree across the boundary. Keep these constants in sync with
// src/guestbook/guestbookTypes.ts, which the browser uses for instant feedback;
// the server remains the authority and re-applies every rule below.
// ============================================================================

const GUESTBOOK_LIMITS = {
  nameMin: 2,
  nameMax: 60,
  messageMin: 10,
  messageMax: 1000,
  replyMax: 1000,
  contactMax: 160,
  itemsPerFetch: 100,
  submitLimit: 5,
  submitWindowMs: 10 * 60 * 1000,
  submitHourlyLimit: 20,
} as const;

type GuestbookStatus = 'pending' | 'approved' | 'rejected';

/** What a visitor may send. Nothing else is read from the public route. */
interface GuestbookSubmission {
  name: string;
  message: string;
  contact: string;
}

interface PublicGuestbookEntry {
  id: string;
  name: string;
  message: string;
  contact: string;
  adminReply: string;
  repliedAt: string | null;
  createdAt: string;
}

interface GuestbookStoredRecord {
  id: string;
  status: GuestbookStatus;
  name: string;
  message: string;
  contact: string;
  adminReply: string;
  repliedAt: string | null;
  moderationNote: string;
  originHash: string;
  createdAt: string;
  updatedAt: string;
}


const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// Zero-width + bidi override characters are a classic way to spoof displayed
// text, so they are stripped rather than rendered.
const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

/**
 * Collapses whitespace and removes control/invisible characters.
 * React escapes text on render, so this is about data hygiene and spoofing,
 * not about HTML escaping — that is deliberately NOT done here.
 */
function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(CONTROL_CHARS, '')
    .replace(INVISIBLE_CHARS, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen)
    .trim();
}

/** Only http(s) or bare domains are accepted as a public link. */
function normalizeGuestbookContact(value: unknown): string {
  const raw = cleanText(value, GUESTBOOK_LIMITS.contactMax);
  if (!raw) return '';
  if (raw.startsWith('/')) return raw;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    // Reject anything that is only a scheme/host with no real hostname shape.
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(parsed.hostname)) return '';
    return withScheme.slice(0, GUESTBOOK_LIMITS.contactMax);
  } catch {
    return '';
  }
}

const SPAM_PATTERNS: RegExp[] = [
  /\b(?:viagra|cialis|casino|porn|xxx|loan|crypto\s*airdrop)\b/i,
  /\b(?:free\s+money|make\s+money\s+fast|work\s+from\s+home)\b/i,
  /(?:https?:\/\/|www\.)[^\s]+/gi, // counted, not banned (see below)
];

/**
 * Cheap heuristic spam score. Nothing here blocks a legitimate message on its
 * own; the route requires several signals before rejecting.
 */
function scoreGuestbookSubmission(input: {
  name: string;
  message: string;
  contact: string;
}): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  const linkCount = (input.message.match(SPAM_PATTERNS[2]) ?? []).length;
  if (linkCount >= 4) {
    score += 3;
    reasons.push('many-links');
  } else if (linkCount >= 2) {
    score += 1;
    reasons.push('two-links');
  }

  for (const pattern of SPAM_PATTERNS.slice(0, 2)) {
    if (pattern.test(input.message) || pattern.test(input.name)) {
      score += 2;
      reasons.push('spam-keywords');
      break;
    }
  }

  // Repeated character runs and ALL CAPS shouting.
  if (/(.)\1{14,}/.test(input.message)) {
    score += 1;
    reasons.push('char-run');
  }
  const letters = input.message.replace(/[^A-Za-z]/g, '');
  if (letters.length > 40 && letters === letters.toUpperCase()) {
    score += 1;
    reasons.push('all-caps');
  }

  // Same text pasted twice in a row.
  const half = Math.floor(input.message.length / 2);
  if (half > 60 && input.message.slice(0, half) === input.message.slice(-half)) {
    score += 2;
    reasons.push('duplicated-body');
  }

  return { score, reasons };
}

/** Validate a public submission. Returns a user-facing error when invalid. */
function validateGuestbookSubmission(raw: unknown): {
  ok: true;
  value: GuestbookSubmission;
} | { ok: false; error: string } {
  const body = (raw ?? {}) as Record<string, unknown>;
  const name = cleanText(body.name, GUESTBOOK_LIMITS.nameMax);
  const message = cleanText(body.message, GUESTBOOK_LIMITS.messageMax);
  const contact = normalizeGuestbookContact(body.contact);

  if (name.length < GUESTBOOK_LIMITS.nameMin) {
    return { ok: false, error: 'Please enter a name of at least 2 characters.' };
  }
  if (message.length < GUESTBOOK_LIMITS.messageMin) {
    return {
      ok: false,
      error: `Please write at least ${GUESTBOOK_LIMITS.messageMin} characters.`,
    };
  }
  return { ok: true, value: { name, message, contact } };
}

// ============================================================================
// CONSTANTS & TYPES (Self-contained so Vercel Serverless needs zero .ts imports)
// ============================================================================

const AUTHORIZED_GOOGLE_ADMIN_EMAIL = 'parsa.vakili84@gmail.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'gen-lang-client-0956530531';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

const COMMON_WEAK_SUBSTRINGS = [
  'password',
  'qwerty',
  '123456',
  'admin123',
  'letmein',
  'welcome',
];

const CMS_ITEM_KINDS = [
  'project',
  'experience',
  'workshop',
  'skillGroup',
  'education',
  'language',
  'certification',
  'kpi',
  'testimonial',
  'customSection',
] as const;

type CmsItemKind = (typeof CMS_ITEM_KINDS)[number];
type AuthMethod = 'manual' | 'google';

interface SessionPayload {
  sub: string;
  method: AuthMethod;
  tv: number;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  adminSession?: SessionPayload;
}

interface AdminCredentialRow {
  id: number;
  username: string;
  normalized_username: string;
  password_hash: string;
  password_salt: string;
  token_version: number;
  created_at: string;
  updated_at: string;
}

interface LoginAttemptRow {
  bucket: string;
  fail_count: number;
  locked_until: number;
  updated_at: number;
}

interface SiteSettingsRow {
  id: string;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

interface CmsItemRow {
  id: string;
  kind: string;
  is_public: number;
  deleted: number;
  sort_order: number;
  payload_json: string;
  updated_at: string;
  updated_by: string;
}

interface CmsItemRecord {
  id: string;
  kind: CmsItemKind;
  isPublic: boolean;
  deleted: boolean;
  sortOrder: number;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  metaEn: string;
  metaFa: string;
  extraEn: string;
  extraFa: string;
  bodyEn: string;
  bodyFa: string;
  bulletsEn: string[];
  bulletsFa: string[];
  tags: string[];
  imageUrl: string;
  linkUrl: string;
  badge: string;
  featured: boolean;
  isOverridden?: boolean;
}

const SHOP_CATEGORIES = [
  'can-automotive',
  'pcb-modules',
  'robotics-kits',
  'software-licenses',
] as const;
type ProductCategoryId = (typeof SHOP_CATEGORIES)[number];
type ShopCurrency = 'TOMAN' | 'USD';
type ShippingMethod = 'post' | 'express' | 'pickup';
type PaymentMethod = 'card_to_card' | 'cod' | 'invoice';
type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';
type PaymentStatus = 'unpaid' | 'submitted' | 'verified' | 'cod';

interface OrderMessageRecord {
  id: string;
  sender: 'customer' | 'admin';
  senderName: string;
  body: string;
  createdAt: string;
}

interface AdminNotificationConfig {
  telegramBotToken: string;
  telegramChatId: string;
  webhookUrl: string;
  resendApiKey: string;
  gmailUser?: string;
  gmailAppPassword?: string;
  notifyEmail: string;
  updatedAt: string;
}

const FREE_SHIPPING_THRESHOLD_TOMAN = 3_500_000;
const FREE_SHIPPING_THRESHOLD_USD = 60;
const SERVER_SHIPPING_RATES: Record<ShippingMethod, { toman: number; usd: number }> = {
  post: { toman: 95_000, usd: 4 },
  express: { toman: 185_000, usd: 9 },
  pickup: { toman: 0, usd: 0 },
};

interface ShopProductVariant {
  id: string;
  labelEn: string;
  labelFa: string;
  priceDeltaToman: number;
  priceDeltaUsd: number;
}

interface ShopProductRecord {
  id: string;
  sku: string;
  category: ProductCategoryId;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  descriptionEn: string;
  descriptionFa: string;
  specsEn: string[];
  specsFa: string[];
  tags: string[];
  priceToman: number;
  priceUsd: number;
  compareAtToman?: number;
  compareAtUsd?: number;
  stockCount: number;
  leadTimeEn: string;
  leadTimeFa: string;
  warrantyEn: string;
  warrantyFa: string;
  imageUrl: string;
  galleryUrls: string[];
  blueprint: string;
  variants: ShopProductVariant[];
  isPublic: boolean;
  featured: boolean;
  sortOrder: number;
  updatedAt?: string;
}

interface ShopProductRow {
  id: string;
  is_public: number;
  sort_order: number;
  stock_count: number;
  payload_json: string;
  updated_at: string;
}

interface ShopOrderItem {
  productId: string;
  sku: string;
  titleEn: string;
  titleFa: string;
  variantId?: string;
  variantLabelEn?: string;
  variantLabelFa?: string;
  quantity: number;
  unitPriceToman: number;
  unitPriceUsd: number;
}

interface ShopOrderRecord {
  id: string;
  orderCode: string;
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  paymentSubmittedAt?: string;
  receiptImageDataUrl?: string;
  invoiceNumber?: string;
  invoiceIssuedAt?: string;
  currency: ShopCurrency;
  items: ShopOrderItem[];
  subtotalToman: number;
  shippingToman: number;
  totalToman: number;
  subtotalUsd: number;
  shippingUsd: number;
  totalUsd: number;
  customerName: string;
  phone: string;
  email: string;
  city: string;
  postalCode: string;
  address: string;
  shippingMethod: ShippingMethod;
  paymentMethod: PaymentMethod;
  notes: string;
  adminNote: string;
  messages?: OrderMessageRecord[];
  createdAt: string;
  updatedAt: string;
}

interface ShopOrderRow {
  id: string;
  order_code: string;
  status: string;
  phone_digits: string;
  payload_json: string;
  created_at: string;
  updated_at: string;
}

// Storefront starts empty by default so only products/projects explicitly added via Admin are listed.
const DEFAULT_SEED_PRODUCTS: ShopProductRecord[] = [];


// Signing secret resolution order:
//   1. SESSION_SECRET (explicit, recommended for production)
//   2. Derived from ADMIN_USERNAME + ADMIN_PASSWORD (Vercel / serverless cold starts)
//   3. Persisted in the storage adapter (session_meta) so it survives restarts
//   4. Ephemeral random bytes (serverless without env credentials)
//
// Step 3 matters for local / self-hosted deployments: the secret used to be
// regenerated on every process start, which silently invalidated the admin
// session (and any unsaved admin-panel draft) after a server reload.
function resolveSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envPass = process.env.ADMIN_PASSWORD;
  if (envUser && envPass) {
    return crypto
      .createHmac('sha256', 'pv-portfolio-session-key-v1')
      .update(`${envUser.toLowerCase()}:${envPass}`)
      .digest('hex');
  }
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return crypto.randomBytes(32).toString('hex');
  }
  try {
    const store = getStore();
    const stored = store.getSessionSecret();
    if (stored && stored.length >= 32) return stored;
    const generated = crypto.randomBytes(32).toString('hex');
    store.setSessionSecret(generated);
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

// Resolved lazily and memoised: the storage adapter is initialised further down
// this module, so touching it during top-level evaluation would hit a TDZ error.
let cachedSessionSecret: string | null = null;
function getSessionSecret(): string {
  if (!cachedSessionSecret) cachedSessionSecret = resolveSessionSecret();
  return cachedSessionSecret;
}

// ============================================================================
// STORAGE ADAPTER
// - Standard Node / AI Studio: Parameterized SQLite via better-sqlite3 (./data/portfolio.db)
// - Vercel / AWS Lambda Serverless: Pure-JS JSON store in /tmp (zero native binary crash)
// ============================================================================

interface StorageAdapter {
  getAdminCredential(): AdminCredentialRow | undefined;
  createAdminCredentialIfEmpty(
    username: string,
    normalizedUsername: string,
    hash: string,
    salt: string,
    nowIso: string
  ): boolean;
  updateAdminCredential(
    username: string,
    normalizedUsername: string,
    hash: string,
    salt: string,
    nowIso: string
  ): void;
  incrementAdminTokenVersion(nowIso: string): void;

  getSessionVersion(key: string): number;
  bumpSessionVersion(key: string): number;
  getSessionSecret(): string | null;
  setSessionSecret(secret: string): void;

  getLoginAttempt(bucket: string): LoginAttemptRow | undefined;
  upsertLoginAttempt(row: LoginAttemptRow): void;
  deleteLoginAttempt(bucket: string): void;

  getSiteSettings(): SiteSettingsRow | undefined;
  upsertSiteSettings(payloadJson: string, updatedAt: string, updatedBy: string): void;
  deleteSiteSettings(): void;

  listCmsItems(includePrivate: boolean): CmsItemRow[];
  upsertCmsItem(row: CmsItemRow): void;
  deleteCmsItem(id: string): void;
  clearAllCmsItems(): void;

  listShopProducts(includePrivate: boolean): ShopProductRow[];
  upsertShopProduct(row: ShopProductRow): void;
  deleteShopProduct(id: string): void;
  resetShopProducts(): void;

  placeShopOrder(input: {
    items: Array<{ productId: string; variantId?: string; quantity: number }>;
    currency: ShopCurrency;
    customerName: string;
    phone: string;
    phoneDigits: string;
    email: string;
    city: string;
    postalCode: string;
    address: string;
    shippingMethod: ShippingMethod;
    paymentMethod: PaymentMethod;
    notes: string;
  }):
    | { ok: true; order: ShopOrderRecord }
    | { ok: false; status: number; error: string };
  listShopOrders(): ShopOrderRow[];
  findShopOrderForTracking(orderCode: string, phoneSuffix: string): ShopOrderRecord | null;
  updateShopOrderStatus(
    id: string,
    status: OrderStatus,
    adminNote: string,
    restoreStockOnCancel: boolean,
    paymentStatus?: PaymentStatus
  ): { ok: true; order: ShopOrderRecord } | { ok: false; status: number; error: string };
  submitOrderPaymentProof(
    orderCode: string,
    phoneSuffix: string,
    paymentRef: string,
    receiptImageDataUrl?: string
  ): { ok: true; order: ShopOrderRecord } | { ok: false; status: number; error: string };
  appendOrderMessage(opts: {
    idOrCode: string;
    sender: 'customer' | 'admin';
    senderName: string;
    body: string;
    verifyPhoneSuffix?: string;
  }): { ok: true; order: ShopOrderRecord } | { ok: false; status: number; error: string };
  deleteShopOrder(id: string): void;
  getAdminNotificationConfig(): AdminNotificationConfig | null;
  setAdminNotificationConfig(cfg: AdminNotificationConfig): void;

  listGuestbookEntries(filter: {
    status?: GuestbookStatus;
  }): GuestbookStoredRecord[];
  createGuestbookEntry(entry: GuestbookStoredRecord): void;
  updateGuestbookEntry(
    id: string,
    patch: Partial<
      Pick<
        GuestbookStoredRecord,
        'status' | 'adminReply' | 'repliedAt' | 'moderationNote' | 'updatedAt'
      >
    >
  ): GuestbookStoredRecord | null;
  deleteGuestbookEntry(id: string): void;
}

interface JsonStoreShape {
  adminCredential: AdminCredentialRow | null;
  sessionMeta: Record<string, number | string>;
  loginAttempts: Record<string, LoginAttemptRow>;
  siteSettings: SiteSettingsRow | null;
  cmsItems: Record<string, CmsItemRow>;
  shopProducts: Record<string, ShopProductRow>;
  shopOrders: Record<string, ShopOrderRow>;
  adminNotifyConfig?: AdminNotificationConfig | null;
  guestbook: Record<string, GuestbookStoredRecord>;
}

function createJsonFileStore(filePath: string): StorageAdapter {
  let cache: JsonStoreShape | null = null;

  function load(): JsonStoreShape {
    if (cache) return cache;
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(
          fs.readFileSync(filePath, 'utf8')
        ) as Partial<JsonStoreShape>;
        cache = {
          adminCredential: parsed.adminCredential ?? null,
          sessionMeta: parsed.sessionMeta ?? {},
          loginAttempts: parsed.loginAttempts ?? {},
          siteSettings: parsed.siteSettings ?? null,
          cmsItems: parsed.cmsItems ?? {},
          shopProducts: parsed.shopProducts ?? {},
          shopOrders: parsed.shopOrders ?? {},
          adminNotifyConfig: parsed.adminNotifyConfig ?? null,
          guestbook: parsed.guestbook ?? {},
        };
        return cache;
      }
    } catch {
      // Fallback to fresh store
    }
    cache = {
      adminCredential: null,
      sessionMeta: {},
      loginAttempts: {},
      siteSettings: null,
      cmsItems: {},
      shopProducts: {},
      shopOrders: {},
      adminNotifyConfig: null,
      guestbook: {},
    };
    return cache;
  }

  function persist(state: JsonStoreShape): void {
    cache = state;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(state), 'utf8');
    } catch {
      // Keep in-memory state if /tmp write fails
    }
  }

  return {
    getAdminCredential() {
      return load().adminCredential ?? undefined;
    },
    createAdminCredentialIfEmpty(username, normalizedUsername, hash, salt, nowIso) {
      const state = load();
      if (state.adminCredential) return false;
      state.adminCredential = {
        id: 1,
        username,
        normalized_username: normalizedUsername,
        password_hash: hash,
        password_salt: salt,
        token_version: 1,
        created_at: nowIso,
        updated_at: nowIso,
      };
      persist(state);
      return true;
    },
    updateAdminCredential(username, normalizedUsername, hash, salt, nowIso) {
      const state = load();
      if (!state.adminCredential) return;
      state.adminCredential = {
        ...state.adminCredential,
        username,
        normalized_username: normalizedUsername,
        password_hash: hash,
        password_salt: salt,
        token_version: state.adminCredential.token_version + 1,
        updated_at: nowIso,
      };
      persist(state);
    },
    incrementAdminTokenVersion(nowIso) {
      const state = load();
      if (!state.adminCredential) return;
      state.adminCredential.token_version += 1;
      state.adminCredential.updated_at = nowIso;
      persist(state);
    },
    getSessionVersion(key) {
      const val = load().sessionMeta[key];
      return typeof val === 'number' && val > 0 ? val : 1;
    },
    getSessionSecret() {
      const val = load().sessionMeta['signing_secret'];
      return typeof val === 'string' && val.length >= 32 ? val : null;
    },
    setSessionSecret(secret) {
      const state = load();
      state.sessionMeta['signing_secret'] = secret;
      persist(state);
    },
    bumpSessionVersion(key) {
      const state = load();
      const current = state.sessionMeta[key];
      const next = (typeof current === 'number' ? current : 1) + 1;
      state.sessionMeta[key] = next;
      persist(state);
      return next;
    },
    getLoginAttempt(bucket) {
      return load().loginAttempts[bucket];
    },
    upsertLoginAttempt(row) {
      const state = load();
      state.loginAttempts[row.bucket] = row;
      persist(state);
    },
    deleteLoginAttempt(bucket) {
      const state = load();
      delete state.loginAttempts[bucket];
      persist(state);
    },
    getSiteSettings() {
      return load().siteSettings ?? undefined;
    },
    upsertSiteSettings(payloadJson, updatedAt, updatedBy) {
      const state = load();
      state.siteSettings = {
        id: 'main',
        payload_json: payloadJson,
        updated_at: updatedAt,
        updated_by: updatedBy,
      };
      persist(state);
    },
    deleteSiteSettings() {
      const state = load();
      state.siteSettings = null;
      persist(state);
    },
    listCmsItems(includePrivate) {
      const all = Object.values(load().cmsItems);
      const filtered = includePrivate
        ? all
        : all.filter((row) => row.is_public === 1);
      filtered.sort(
        (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
      );
      return filtered.slice(0, includePrivate ? 200 : 150);
    },
    upsertCmsItem(row) {
      const state = load();
      state.cmsItems[row.id] = row;
      persist(state);
    },
    deleteCmsItem(id) {
      const state = load();
      delete state.cmsItems[id];
      persist(state);
    },
    clearAllCmsItems() {
      const state = load();
      state.cmsItems = {};
      persist(state);
    },
    listShopProducts(includePrivate) {
      const state = load();
      if (!state.sessionMeta.shop_seeded) {
        const nowIso = new Date().toISOString();
        for (const p of DEFAULT_SEED_PRODUCTS) {
          state.shopProducts[p.id] = {
            id: p.id,
            is_public: p.isPublic ? 1 : 0,
            sort_order: p.sortOrder,
            stock_count: p.stockCount,
            payload_json: JSON.stringify(p),
            updated_at: nowIso,
          };
        }
        state.sessionMeta.shop_seeded = 1;
        persist(state);
      }
      const all = Object.values(state.shopProducts);
      const filtered = includePrivate ? all : all.filter((r) => r.is_public === 1);
      filtered.sort(
        (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
      );
      return filtered.slice(0, 200);
    },
    upsertShopProduct(row) {
      const state = load();
      state.sessionMeta.shop_seeded = 1;
      state.shopProducts[row.id] = row;
      persist(state);
    },
    deleteShopProduct(id) {
      const state = load();
      state.sessionMeta.shop_seeded = 1;
      delete state.shopProducts[id];
      persist(state);
    },
    resetShopProducts() {
      const state = load();
      state.shopProducts = {};
      const nowIso = new Date().toISOString();
      for (const p of DEFAULT_SEED_PRODUCTS) {
        state.shopProducts[p.id] = {
          id: p.id,
          is_public: p.isPublic ? 1 : 0,
          sort_order: p.sortOrder,
          stock_count: p.stockCount,
          payload_json: JSON.stringify(p),
          updated_at: nowIso,
        };
      }
      state.sessionMeta.shop_seeded = 1;
      persist(state);
    },
    placeShopOrder(input) {
      const state = load();
      if (!state.sessionMeta.shop_seeded) {
        this.listShopProducts(true);
      }
      const built = buildAndVerifyServerOrder(
        input,
        (id) => {
          const row = state.shopProducts[id];
          return row ? rowToShopProduct(row) : null;
        }
      );
      if (!built.ok) return built;

      const nowIso = built.order.createdAt;
      for (const qtyChange of built.stockDeductions) {
        const row = state.shopProducts[qtyChange.productId];
        if (!row) continue;
        const parsed = rowToShopProduct(row);
        parsed.stockCount = Math.max(0, parsed.stockCount - qtyChange.qty);
        parsed.updatedAt = nowIso;
        state.shopProducts[row.id] = {
          ...row,
          stock_count: parsed.stockCount,
          payload_json: JSON.stringify(parsed),
          updated_at: nowIso,
        };
      }

      state.shopOrders[built.order.id] = {
        id: built.order.id,
        order_code: built.order.orderCode,
        status: built.order.status,
        phone_digits: input.phoneDigits,
        payload_json: JSON.stringify(built.order),
        created_at: nowIso,
        updated_at: nowIso,
      };
      persist(state);
      return { ok: true, order: built.order };
    },
    listShopOrders() {
      const all = Object.values(load().shopOrders);
      all.sort((a, b) => b.created_at.localeCompare(a.created_at));
      return all.slice(0, 300);
    },
    findShopOrderForTracking(orderCode, phoneSuffix) {
      const normCode = orderCode.trim().toUpperCase();
      for (const row of Object.values(load().shopOrders)) {
        if (row.order_code.toUpperCase() === normCode) {
          if (row.phone_digits.endsWith(phoneSuffix)) {
            return JSON.parse(row.payload_json) as ShopOrderRecord;
          }
          return null;
        }
      }
      return null;
    },
    updateShopOrderStatus(id, status, adminNote, restoreStockOnCancel, paymentStatus) {
      const state = load();
      const row = state.shopOrders[id];
      if (!row) {
        return { ok: false, status: 404, error: 'Order not found.' };
      }
      const order = JSON.parse(row.payload_json) as ShopOrderRecord;
      if (order.status === 'delivered' && status === 'cancelled') {
        return { ok: false, status: 409, error: 'Delivered orders cannot be cancelled.' };
      }
      const nowIso = new Date().toISOString();
      if (restoreStockOnCancel && order.status !== 'cancelled' && status === 'cancelled') {
        for (const item of order.items) {
          const prodRow = state.shopProducts[item.productId];
          if (prodRow) {
            const prod = rowToShopProduct(prodRow);
            prod.stockCount += item.quantity;
            prod.updatedAt = nowIso;
            state.shopProducts[prod.id] = {
              ...prodRow,
              stock_count: prod.stockCount,
              payload_json: JSON.stringify(prod),
              updated_at: nowIso,
            };
          }
        }
      }
      order.status = status;
      order.adminNote = adminNote;
      if (paymentStatus) {
        order.paymentStatus = paymentStatus;
        if (paymentStatus === 'verified') {
          if (!order.invoiceNumber) {
            order.invoiceNumber = order.orderCode.replace(/^PV-/, 'INV-');
          }
          if (!order.invoiceIssuedAt) {
            order.invoiceIssuedAt = nowIso;
          }
        }
      }
      order.updatedAt = nowIso;
      state.shopOrders[id] = {
        ...row,
        status,
        payload_json: JSON.stringify(order),
        updated_at: nowIso,
      };
      persist(state);
      return { ok: true, order };
    },
    submitOrderPaymentProof(orderCode, phoneSuffix, paymentRef, receiptImageDataUrl) {
      const state = load();
      const normCode = orderCode.trim().toUpperCase();
      for (const [id, row] of Object.entries(state.shopOrders)) {
        if (row.order_code.toUpperCase() === normCode) {
          if (!row.phone_digits.endsWith(phoneSuffix)) {
            return { ok: false, status: 403, error: 'Phone verification failed for this order.' };
          }
          const order = JSON.parse(row.payload_json) as ShopOrderRecord;
          const nowIso = new Date().toISOString();
          if (paymentRef) {
            order.paymentRef = paymentRef;
          }
          if (receiptImageDataUrl) {
            order.receiptImageDataUrl = receiptImageDataUrl;
          }
          order.paymentSubmittedAt = nowIso;
          order.paymentStatus = order.paymentStatus === 'verified' ? 'verified' : 'submitted';
          if (!order.invoiceNumber) {
            order.invoiceNumber = order.orderCode.replace(/^PV-/, 'INV-');
          }
          order.updatedAt = nowIso;
          state.shopOrders[id] = {
            ...row,
            payload_json: JSON.stringify(order),
            updated_at: nowIso,
          };
          persist(state);
          return { ok: true, order };
        }
      }
      return { ok: false, status: 404, error: 'No matching order was found.' };
    },
    appendOrderMessage(opts) {
      const state = load();
      const target = opts.idOrCode.trim();
      const targetUpper = target.toUpperCase();
      for (const [id, row] of Object.entries(state.shopOrders)) {
        if (id === target || row.order_code.toUpperCase() === targetUpper) {
          if (opts.verifyPhoneSuffix && !row.phone_digits.endsWith(opts.verifyPhoneSuffix)) {
            return { ok: false, status: 403, error: 'Phone verification failed for this order.' };
          }
          const order = JSON.parse(row.payload_json) as ShopOrderRecord;
          const nowIso = new Date().toISOString();
          const messages = Array.isArray(order.messages) ? [...order.messages] : [];
          messages.push({
            id: `msg-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
            sender: opts.sender,
            senderName: opts.senderName,
            body: opts.body,
            createdAt: nowIso,
          });
          order.messages = messages.slice(-60);
          order.updatedAt = nowIso;
          state.shopOrders[id] = {
            ...row,
            payload_json: JSON.stringify(order),
            updated_at: nowIso,
          };
          persist(state);
          return { ok: true, order };
        }
      }
      return { ok: false, status: 404, error: 'Order not found.' };
    },
    deleteShopOrder(id) {
      const state = load();
      delete state.shopOrders[id];
      persist(state);
    },
    getAdminNotificationConfig() {
      return load().adminNotifyConfig ?? null;
    },
    setAdminNotificationConfig(cfg) {
      const state = load();
      state.adminNotifyConfig = cfg;
      persist(state);
    },
    listGuestbookEntries(filter) {
      const all = Object.values(load().guestbook);
      const scoped = filter.status
        ? all.filter((entry) => entry.status === filter.status)
        : all;
      return scoped
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },
    createGuestbookEntry(entry) {
      const state = load();
      state.guestbook[entry.id] = entry;
      persist(state);
    },
    updateGuestbookEntry(id, patch) {
      const state = load();
      const existing = state.guestbook[id];
      if (!existing) return null;
      const updated = { ...existing, ...patch };
      state.guestbook[id] = updated;
      persist(state);
      return updated;
    },
    deleteGuestbookEntry(id) {
      const state = load();
      delete state.guestbook[id];
      persist(state);
    },
  };
}

interface SqliteStatement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

interface SqliteDatabase {
  pragma(sql: string): unknown;
  exec(sql: string): unknown;
  prepare(sql: string): SqliteStatement;
  transaction<T extends (...args: never[]) => unknown>(fn: T): T;
}

function tryCreateSqliteStore(): StorageAdapter | null {
  // Never attempt native C++ SQLite bindings inside Vercel / Lambda serverless
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return null;
  }

  try {
    const req = createRequire(path.resolve(process.cwd(), 'package.json'));
    const modName = ['better', 'sqlite3'].join('-');
    const DatabaseCtor = req(modName) as new (dbPath: string) => SqliteDatabase;

    const dataDir = path.resolve(process.cwd(), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const db = new DatabaseCtor(path.resolve(dataDir, 'portfolio.db'));
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    db.exec(`
      CREATE TABLE IF NOT EXISTS admin_credentials (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        username TEXT NOT NULL,
        normalized_username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        token_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS session_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS login_attempts (
        bucket TEXT PRIMARY KEY,
        fail_count INTEGER NOT NULL DEFAULT 0,
        locked_until INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS site_settings (
        id TEXT PRIMARY KEY CHECK (id = 'main'),
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cms_items (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        is_public INTEGER NOT NULL DEFAULT 1,
        deleted INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 100,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cms_items_public
        ON cms_items (is_public, sort_order);
      CREATE TABLE IF NOT EXISTS shop_products (
        id TEXT PRIMARY KEY,
        is_public INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 100,
        stock_count INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_shop_products_public
        ON shop_products (is_public, sort_order);
      CREATE TABLE IF NOT EXISTS shop_orders (
        id TEXT PRIMARY KEY,
        order_code TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL,
        phone_digits TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_shop_orders_created
        ON shop_orders (created_at DESC);

      CREATE TABLE IF NOT EXISTS guestbook_entries (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        origin_hash TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_guestbook_status_created
        ON guestbook_entries (status, created_at DESC);
    `);

    function ensureSeededShopProducts(): void {
      const seeded = db
        .prepare("SELECT value FROM session_meta WHERE key = 'shop_seeded'")
        .get() as { value: string } | undefined;
      if (seeded?.value === '1') return;
      const nowIso = new Date().toISOString();
      db.transaction(() => {
        const checkAgain = db
          .prepare("SELECT value FROM session_meta WHERE key = 'shop_seeded'")
          .get() as { value: string } | undefined;
        if (checkAgain?.value === '1') return;
        const insertStmt = db.prepare(
          `INSERT OR IGNORE INTO shop_products (id, is_public, sort_order, stock_count, payload_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        );
        for (const p of DEFAULT_SEED_PRODUCTS) {
          insertStmt.run(
            p.id,
            p.isPublic ? 1 : 0,
            p.sortOrder,
            p.stockCount,
            JSON.stringify(p),
            nowIso
          );
        }
        db.prepare(
          `INSERT INTO session_meta (key, value) VALUES ('shop_seeded', '1')
           ON CONFLICT(key) DO UPDATE SET value = '1'`
        ).run();
      })();
    }

    return {
      getAdminCredential() {
        return db
          .prepare('SELECT * FROM admin_credentials WHERE id = 1')
          .get() as AdminCredentialRow | undefined;
      },
      createAdminCredentialIfEmpty(username, normalizedUsername, hash, salt, nowIso) {
        return db.transaction(() => {
          const existing = db
            .prepare('SELECT id FROM admin_credentials WHERE id = 1')
            .get();
          if (existing) return false;
          db.prepare(
            `INSERT INTO admin_credentials
              (id, username, normalized_username, password_hash, password_salt, token_version, created_at, updated_at)
             VALUES (1, ?, ?, ?, ?, 1, ?, ?)`
          ).run(username, normalizedUsername, hash, salt, nowIso, nowIso);
          return true;
        })() as boolean;
      },
      updateAdminCredential(username, normalizedUsername, hash, salt, nowIso) {
        db.prepare(
          `UPDATE admin_credentials
           SET username = ?,
               normalized_username = ?,
               password_hash = ?,
               password_salt = ?,
               token_version = token_version + 1,
               updated_at = ?
           WHERE id = 1`
        ).run(username, normalizedUsername, hash, salt, nowIso);
      },
      incrementAdminTokenVersion(nowIso) {
        db.prepare(
          'UPDATE admin_credentials SET token_version = token_version + 1, updated_at = ? WHERE id = 1'
        ).run(nowIso);
      },
      getSessionVersion(key) {
        const row = db
          .prepare('SELECT value FROM session_meta WHERE key = ?')
          .get(key) as { value: string } | undefined;
        if (!row) return 1;
        const parsed = Number.parseInt(row.value, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
      },
      bumpSessionVersion(key) {
        const current = this.getSessionVersion(key);
        const next = current + 1;
        db.prepare(
          `INSERT INTO session_meta (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        ).run(key, String(next));
        return next;
      },
      getSessionSecret() {
        const row = db
          .prepare("SELECT value FROM session_meta WHERE key = 'signing_secret'")
          .get() as { value: string } | undefined;
        return row && typeof row.value === 'string' && row.value.length >= 32
          ? row.value
          : null;
      },
      setSessionSecret(secret) {
        db.prepare(
          `INSERT INTO session_meta (key, value) VALUES ('signing_secret', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        ).run(secret);
      },
      getLoginAttempt(bucket) {
        return db
          .prepare('SELECT * FROM login_attempts WHERE bucket = ?')
          .get(bucket) as LoginAttemptRow | undefined;
      },
      upsertLoginAttempt(row) {
        db.prepare(
          `INSERT INTO login_attempts (bucket, fail_count, locked_until, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(bucket) DO UPDATE SET
             fail_count = excluded.fail_count,
             locked_until = excluded.locked_until,
             updated_at = excluded.updated_at`
        ).run(row.bucket, row.fail_count, row.locked_until, row.updated_at);
      },
      deleteLoginAttempt(bucket) {
        db.prepare('DELETE FROM login_attempts WHERE bucket = ?').run(bucket);
      },
      getSiteSettings() {
        return db
          .prepare("SELECT * FROM site_settings WHERE id = 'main'")
          .get() as SiteSettingsRow | undefined;
      },
      upsertSiteSettings(payloadJson, updatedAt, updatedBy) {
        db.prepare(
          `INSERT INTO site_settings (id, payload_json, updated_at, updated_by)
           VALUES ('main', ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at,
             updated_by = excluded.updated_by`
        ).run(payloadJson, updatedAt, updatedBy);
      },
      deleteSiteSettings() {
        db.prepare("DELETE FROM site_settings WHERE id = 'main'").run();
      },
      listCmsItems(includePrivate) {
        return (
          includePrivate
            ? db
                .prepare(
                  'SELECT * FROM cms_items ORDER BY sort_order ASC, id ASC LIMIT 200'
                )
                .all()
            : db
                .prepare(
                  'SELECT * FROM cms_items WHERE is_public = 1 ORDER BY sort_order ASC, id ASC LIMIT 150'
                )
                .all()
        ) as CmsItemRow[];
      },
      upsertCmsItem(row) {
        db.prepare(
          `INSERT INTO cms_items (id, kind, is_public, deleted, sort_order, payload_json, updated_at, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             kind = excluded.kind,
             is_public = excluded.is_public,
             deleted = excluded.deleted,
             sort_order = excluded.sort_order,
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at,
             updated_by = excluded.updated_by`
        ).run(
          row.id,
          row.kind,
          row.is_public,
          row.deleted,
          row.sort_order,
          row.payload_json,
          row.updated_at,
          row.updated_by
        );
      },
      deleteCmsItem(id) {
        db.prepare('DELETE FROM cms_items WHERE id = ?').run(id);
      },
      clearAllCmsItems() {
        db.prepare('DELETE FROM cms_items').run();
      },
      listShopProducts(includePrivate) {
        ensureSeededShopProducts();
        return (
          includePrivate
            ? db
                .prepare(
                  'SELECT * FROM shop_products ORDER BY sort_order ASC, id ASC LIMIT 200'
                )
                .all()
            : db
                .prepare(
                  'SELECT * FROM shop_products WHERE is_public = 1 ORDER BY sort_order ASC, id ASC LIMIT 200'
                )
                .all()
        ) as ShopProductRow[];
      },
      upsertShopProduct(row) {
        db.prepare(
          `INSERT INTO session_meta (key, value) VALUES ('shop_seeded', '1')
           ON CONFLICT(key) DO UPDATE SET value = '1'`
        ).run();
        db.prepare(
          `INSERT INTO shop_products (id, is_public, sort_order, stock_count, payload_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             is_public = excluded.is_public,
             sort_order = excluded.sort_order,
             stock_count = excluded.stock_count,
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at`
        ).run(
          row.id,
          row.is_public,
          row.sort_order,
          row.stock_count,
          row.payload_json,
          row.updated_at
        );
      },
      deleteShopProduct(id) {
        db.prepare(
          `INSERT INTO session_meta (key, value) VALUES ('shop_seeded', '1')
           ON CONFLICT(key) DO UPDATE SET value = '1'`
        ).run();
        db.prepare('DELETE FROM shop_products WHERE id = ?').run(id);
      },
      resetShopProducts() {
        const nowIso = new Date().toISOString();
        db.transaction(() => {
          db.prepare('DELETE FROM shop_products').run();
          const insertStmt = db.prepare(
            `INSERT INTO shop_products (id, is_public, sort_order, stock_count, payload_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          );
          for (const p of DEFAULT_SEED_PRODUCTS) {
            insertStmt.run(
              p.id,
              p.isPublic ? 1 : 0,
              p.sortOrder,
              p.stockCount,
              JSON.stringify(p),
              nowIso
            );
          }
          db.prepare(
            `INSERT INTO session_meta (key, value) VALUES ('shop_seeded', '1')
             ON CONFLICT(key) DO UPDATE SET value = '1'`
          ).run();
        })();
      },
      placeShopOrder(input) {
        ensureSeededShopProducts();
        return db.transaction(() => {
          const built = buildAndVerifyServerOrder(input, (id) => {
            const row = db
              .prepare('SELECT * FROM shop_products WHERE id = ?')
              .get(id) as ShopProductRow | undefined;
            return row ? rowToShopProduct(row) : null;
          });
          if (!built.ok) return built;

          const nowIso = built.order.createdAt;
          for (const qtyChange of built.stockDeductions) {
            const row = db
              .prepare('SELECT * FROM shop_products WHERE id = ?')
              .get(qtyChange.productId) as ShopProductRow | undefined;
            if (!row) {
              return { ok: false as const, status: 409, error: 'Product unavailable.' };
            }
            const parsed = rowToShopProduct(row);
            if (parsed.stockCount < qtyChange.qty) {
              return {
                ok: false as const,
                status: 409,
                error: `Insufficient stock for ${parsed.titleEn}.`,
              };
            }
            parsed.stockCount -= qtyChange.qty;
            parsed.updatedAt = nowIso;
            db.prepare(
              `UPDATE shop_products
               SET stock_count = ?, payload_json = ?, updated_at = ?
               WHERE id = ?`
            ).run(parsed.stockCount, JSON.stringify(parsed), nowIso, row.id);
          }

          db.prepare(
            `INSERT INTO shop_orders (id, order_code, status, phone_digits, payload_json, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).run(
            built.order.id,
            built.order.orderCode,
            built.order.status,
            input.phoneDigits,
            JSON.stringify(built.order),
            nowIso,
            nowIso
          );

          return { ok: true as const, order: built.order };
        })();
      },
      listShopOrders() {
        return db
          .prepare('SELECT * FROM shop_orders ORDER BY created_at DESC LIMIT 300')
          .all() as ShopOrderRow[];
      },
      findShopOrderForTracking(orderCode, phoneSuffix) {
        const normCode = orderCode.trim().toUpperCase();
        const row = db
          .prepare('SELECT * FROM shop_orders WHERE UPPER(order_code) = ?')
          .get(normCode) as ShopOrderRow | undefined;
        if (!row) return null;
        if (!row.phone_digits.endsWith(phoneSuffix)) return null;
        return JSON.parse(row.payload_json) as ShopOrderRecord;
      },
      updateShopOrderStatus(id, status, adminNote, restoreStockOnCancel, paymentStatus) {
        return db.transaction(() => {
          const row = db
            .prepare('SELECT * FROM shop_orders WHERE id = ?')
            .get(id) as ShopOrderRow | undefined;
          if (!row) {
            return { ok: false as const, status: 404, error: 'Order not found.' };
          }
          const order = JSON.parse(row.payload_json) as ShopOrderRecord;
          if (order.status === 'delivered' && status === 'cancelled') {
            return {
              ok: false as const,
              status: 409,
              error: 'Delivered orders cannot be cancelled.',
            };
          }
          const nowIso = new Date().toISOString();
          if (
            restoreStockOnCancel &&
            order.status !== 'cancelled' &&
            status === 'cancelled'
          ) {
            for (const item of order.items) {
              const prodRow = db
                .prepare('SELECT * FROM shop_products WHERE id = ?')
                .get(item.productId) as ShopProductRow | undefined;
              if (prodRow) {
                const prod = rowToShopProduct(prodRow);
                prod.stockCount += item.quantity;
                prod.updatedAt = nowIso;
                db.prepare(
                  `UPDATE shop_products SET stock_count = ?, payload_json = ?, updated_at = ? WHERE id = ?`
                ).run(prod.stockCount, JSON.stringify(prod), nowIso, prod.id);
              }
            }
          }
          order.status = status;
          order.adminNote = adminNote;
          if (paymentStatus) {
            order.paymentStatus = paymentStatus;
            if (paymentStatus === 'verified') {
              if (!order.invoiceNumber) {
                order.invoiceNumber = order.orderCode.replace(/^PV-/, 'INV-');
              }
              if (!order.invoiceIssuedAt) {
                order.invoiceIssuedAt = nowIso;
              }
            }
          }
          order.updatedAt = nowIso;
          db.prepare(
            `UPDATE shop_orders SET status = ?, payload_json = ?, updated_at = ? WHERE id = ?`
          ).run(status, JSON.stringify(order), nowIso, id);
          return { ok: true as const, order };
        })();
      },
      submitOrderPaymentProof(orderCode, phoneSuffix, paymentRef, receiptImageDataUrl) {
        return db.transaction(() => {
          const normCode = orderCode.trim().toUpperCase();
          const row = db
            .prepare('SELECT * FROM shop_orders WHERE UPPER(order_code) = ?')
            .get(normCode) as ShopOrderRow | undefined;
          if (!row) {
            return { ok: false as const, status: 404, error: 'No matching order was found.' };
          }
          if (!row.phone_digits.endsWith(phoneSuffix)) {
            return { ok: false as const, status: 403, error: 'Phone verification failed for this order.' };
          }
          const order = JSON.parse(row.payload_json) as ShopOrderRecord;
          const nowIso = new Date().toISOString();
          if (paymentRef) {
            order.paymentRef = paymentRef;
          }
          if (receiptImageDataUrl) {
            order.receiptImageDataUrl = receiptImageDataUrl;
          }
          order.paymentSubmittedAt = nowIso;
          order.paymentStatus = order.paymentStatus === 'verified' ? 'verified' : 'submitted';
          if (!order.invoiceNumber) {
            order.invoiceNumber = order.orderCode.replace(/^PV-/, 'INV-');
          }
          order.updatedAt = nowIso;
          db.prepare(
            `UPDATE shop_orders SET payload_json = ?, updated_at = ? WHERE id = ?`
          ).run(JSON.stringify(order), nowIso, row.id);
          return { ok: true as const, order };
        })();
      },
      appendOrderMessage(opts) {
        return db.transaction(() => {
          const target = opts.idOrCode.trim();
          const targetUpper = target.toUpperCase();
          const row = db
            .prepare('SELECT * FROM shop_orders WHERE id = ? OR UPPER(order_code) = ?')
            .get(target, targetUpper) as ShopOrderRow | undefined;
          if (!row) {
            return { ok: false as const, status: 404, error: 'Order not found.' };
          }
          if (opts.verifyPhoneSuffix && !row.phone_digits.endsWith(opts.verifyPhoneSuffix)) {
            return { ok: false as const, status: 403, error: 'Phone verification failed for this order.' };
          }
          const order = JSON.parse(row.payload_json) as ShopOrderRecord;
          const nowIso = new Date().toISOString();
          const messages = Array.isArray(order.messages) ? [...order.messages] : [];
          messages.push({
            id: `msg-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
            sender: opts.sender,
            senderName: opts.senderName,
            body: opts.body,
            createdAt: nowIso,
          });
          order.messages = messages.slice(-60);
          order.updatedAt = nowIso;
          db.prepare(
            `UPDATE shop_orders SET payload_json = ?, updated_at = ? WHERE id = ?`
          ).run(JSON.stringify(order), nowIso, row.id);
          return { ok: true as const, order };
        })();
      },
      deleteShopOrder(id) {
        db.prepare('DELETE FROM shop_orders WHERE id = ?').run(id);
      },
      getAdminNotificationConfig() {
        const row = db
          .prepare("SELECT value FROM session_meta WHERE key = 'admin_notify_cfg'")
          .get() as { value: string } | undefined;
        if (!row) return null;
        try {
          return JSON.parse(row.value) as AdminNotificationConfig;
        } catch {
          return null;
        }
      },
      setAdminNotificationConfig(cfg) {
        db.prepare(
          `INSERT INTO session_meta (key, value) VALUES ('admin_notify_cfg', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        ).run(JSON.stringify(cfg));
      },
      listGuestbookEntries(filter) {
        const rows = (
          filter.status
            ? db
                .prepare(
                  `SELECT payload_json FROM guestbook_entries
                   WHERE status = ? ORDER BY created_at DESC LIMIT 500`
                )
                .all(filter.status)
            : db
                .prepare(
                  `SELECT payload_json FROM guestbook_entries
                   ORDER BY created_at DESC LIMIT 500`
                )
                .all()
        ) as Array<{ payload_json: string }>;
        const entries: GuestbookStoredRecord[] = [];
        for (const row of rows) {
          try {
            entries.push(JSON.parse(row.payload_json) as GuestbookStoredRecord);
          } catch {
            // Skip a corrupt row instead of failing the whole list
          }
        }
        return entries;
      },
      createGuestbookEntry(entry) {
        db.prepare(
          `INSERT INTO guestbook_entries
             (id, status, origin_hash, payload_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          entry.id,
          entry.status,
          entry.originHash,
          JSON.stringify(entry),
          entry.createdAt,
          entry.updatedAt
        );
      },
      updateGuestbookEntry(id, patch) {
        const row = db
          .prepare('SELECT payload_json FROM guestbook_entries WHERE id = ?')
          .get(id) as { payload_json: string } | undefined;
        if (!row) return null;
        let existing: GuestbookStoredRecord;
        try {
          existing = JSON.parse(row.payload_json) as GuestbookStoredRecord;
        } catch {
          return null;
        }
        const updated = { ...existing, ...patch };
        db.prepare(
          `UPDATE guestbook_entries
             SET status = ?, payload_json = ?, updated_at = ?
           WHERE id = ?`
        ).run(updated.status, JSON.stringify(updated), updated.updatedAt, id);
        return updated;
      },
      deleteGuestbookEntry(id) {
        db.prepare('DELETE FROM guestbook_entries WHERE id = ?').run(id);
      },
    };
  } catch {
    return null;
  }
}

let storageInstance: StorageAdapter | null = null;
let storageMode: 'sqlite' | 'json-tmp' | 'firestore' | null = null;

/**
 * Firestore-backed store. Preferred whenever it is available, because it is the
 * only option that actually survives a serverless cold start: Vercel's /tmp is
 * per-instance and wiped, which used to silently revert every admin setting a
 * few minutes after it was saved.
 */
let firestoreAdapter: ReturnType<typeof createFirestoreAdapterWithDeps> | null =
  null;
let firestoreInitAttempted = false;
/** Why Firestore is not in use, surfaced in the admin panel. */
let firestoreUnavailableReason: FirestoreUnavailableReason | null = null;

function createFirestoreAdapterWithDeps() {
  const { store: docStore, reason } = createFirestoreDocStoreDetailed();
  if (!docStore) {
    firestoreUnavailableReason = reason ?? 'no-credentials';
    return null;
  }
  return createFirestoreAdapter({
    docStore,
    seedProducts: DEFAULT_SEED_PRODUCTS,
    rowToShopProduct: (row) => rowToShopProduct(row),
    buildAndVerifyServerOrder,
  });
}

/**
 * Builds (once) the Firestore adapter, then waits for its initial hydration.
 * Safe to call repeatedly: only the first call does the network work.
 */
/**
 * Hard ceiling on the Firestore warm-up.
 *
 * This used to be unbounded. If Google's endpoints were slow or the SDK kept
 * retrying, the middleware below never called `next()`, so EVERY request hung
 * until the platform killed the invocation -- which surfaces to the browser as
 * an opaque `500 FUNCTION_INVOCATION_FAILED`, with no JSON body and no clue.
 * A request must always get an answer, so the wait is capped and we fall back.
 */
export const FIRESTORE_INIT_TIMEOUT_MS = 3500;
/** Ceiling for flushing queued writes before a "saved" response is sent. */
export const FIRESTORE_FLUSH_TIMEOUT_MS = 5000;

/**
 * Bounds a promise, resolving to `null` when the deadline passes. The losing
 * promise is NOT cancelled (the SDK may still finish warming up), it is simply
 * no longer waited on.
 */
function withDeadline<T>(
  promise: Promise<T>,
  ms: number
): Promise<{ timedOut: true } | { timedOut: false; value: T }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<{ timedOut: true }>((resolve) => {
    timer = setTimeout(() => resolve({ timedOut: true }), ms);
  });
  const settled = promise.then(
    (value) => ({ timedOut: false as const, value }),
    () => ({ timedOut: true as const })
  );
  return Promise.race([settled, deadline]).finally(() => {
    if (timer) clearTimeout(timer);
  }) as Promise<{ timedOut: true } | { timedOut: false; value: T }>;
}

async function initFirestoreStorage(): Promise<boolean> {
  if (firestoreInitAttempted) return Boolean(firestoreAdapter);
  firestoreInitAttempted = true;
  const adapter = createFirestoreAdapterWithDeps();
  if (!adapter) return false;

  const result = await withDeadline(
    (async () => {
      await adapter.hydrate();
      // A wrong key or a missing permission would otherwise surface as an empty
      // database, and every later save would fail. Fail here instead, where the
      // caller can still fall back to the local stores.
      const reachable = await adapter.probe();
      if (!reachable) throw new Error('Firestore is not reachable');
      return true;
    })(),
    FIRESTORE_INIT_TIMEOUT_MS
  );

  if (result.timedOut) {
    firestoreAdapter = null;
    if (!firestoreUnavailableReason) firestoreUnavailableReason = 'unreachable';
    return false;
  }

  firestoreAdapter = adapter;
  storageInstance = adapter as unknown as StorageAdapter;
  storageMode = 'firestore';
  firestoreUnavailableReason = null;
  return true;
}

/**
 * True when the process is expected to have a read-write filesystem, i.e. a
 * normal server. Serverless hosts hand out a throwaway /tmp, so the JSON
 * fallback must NOT be treated as persistent credentials there — see
 * `storageIsEphemeral`.
 */
function isServerlessHost(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function getStore(): StorageAdapter {
  if (storageInstance) return storageInstance;
  // Firestore is hydrated lazily by the request middleware; until then fall back
  // to the local stores so a synchronous caller never crashes.
  const sqlite = tryCreateSqliteStore();
  if (sqlite) {
    storageInstance = sqlite;
    storageMode = 'sqlite';
    return sqlite;
  }
  storageInstance = createJsonFileStore(
    path.resolve('/tmp', 'portfolio-data', 'store.json')
  );
  storageMode = 'json-tmp';
  return storageInstance;
}

/**
 * The JSON fallback lives in /tmp. On a server that is a real directory; on a
 * serverless host it is per-instance and wiped between cold starts, so any
 * admin account created there disappears — which looks like "the login stops
 * working". Exposed so the UI can say so instead of failing mysteriously.
 */
function storageIsEphemeral(): boolean {
  getStore();
  return storageMode === 'json-tmp' && isServerlessHost();
}

// One clear line in the host's logs whenever persistence is not durable.
let warnedEphemeral = false;
function warnIfStorageIsEphemeral(): void {
  if (warnedEphemeral) return;
  if (!isServerlessHost() || storageMode !== 'json-tmp') return;
  warnedEphemeral = true;
  console.warn(
    `[api] WARNING: durable storage is NOT active (reason: ${
      firestoreUnavailableReason ?? 'unknown'
    }). All admin changes are being written to the host's temporary /tmp and will be lost on the next restart. Set FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 (see FIREBASE-SETUP.md).`
  );
}

/** Human-readable storage backend, surfaced to the admin panel. */
function storageBackendLabel():
  | 'firestore'
  | 'sqlite'
  | 'json-file'
  | 'json-tmp' {
  getStore();
  if (storageMode === 'firestore') return 'firestore';
  if (storageMode === 'sqlite') return 'sqlite';
  return isServerlessHost() ? 'json-tmp' : 'json-file';
}

/**
 * Waits for queued Firestore writes before a route reports success, so the
 * admin is never told "saved" for a change that only exists in memory.
 */
async function flushStorage(): Promise<{ ok: boolean; failures: string[] }> {
  if (storageMode !== 'firestore' || !firestoreAdapter) {
    return { ok: true, failures: [] };
  }
  // A write that never completes must not hold the HTTP response open until the
  // platform kills the invocation: the admin gets an explicit failure instead.
  const result = await withDeadline(
    firestoreAdapter.flush(),
    FIRESTORE_FLUSH_TIMEOUT_MS
  );
  if (result.timedOut) {
    return { ok: false, failures: ['timed out waiting for the database'] };
  }
  return result.value;
}

/** True when the value can be stored as a single Firestore document. */
function payloadFitsInOneDocument(payloadJson: string): boolean {
  return withinDocLimit({ payload_json: payloadJson });
}

// ============================================================================
// CRYPTO & PASSWORD POLICY HELPERS
// ============================================================================

function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

function isStrongPassword(password: string, username: string): boolean {
  if (password.length < 12 || password.length > 128) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/[a-z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  if (!/[^A-Za-z0-9\s]/.test(password)) return false;
  if (password.trim().length === 0) return false;
  const lower = password.toLowerCase();
  const normUser = normalizeUsername(username);
  if (normUser.length >= 3 && lower.includes(normUser)) return false;
  if (COMMON_WEAK_SUBSTRINGS.some((s) => lower.includes(s))) return false;
  return true;
}

function hashPassword(
  password: string,
  salt = crypto.randomBytes(16).toString('hex')
): { hash: string; salt: string } {
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return { hash: derived.toString('hex'), salt };
}

function verifyPasswordHash(
  password: string,
  expectedHashHex: string,
  salt: string
): boolean {
  const derived = crypto.scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getEnvOverrideCredentials(): {
  username: string;
  password: string;
} | null {
  const username = process.env.ADMIN_USERNAME?.trim() ?? '';
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (username.length > 0 && password.length > 0) {
    return { username, password };
  }
  return null;
}

function getActiveTokenVersion(method: AuthMethod): number {
  const store = getStore();
  if (method === 'google') return store.getSessionVersion('google_tv');
  if (getEnvOverrideCredentials()) return store.getSessionVersion('env_tv');
  const cred = store.getAdminCredential();
  return cred ? cred.token_version : 1;
}

function issueSessionToken(sub: string, method: AuthMethod): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub,
    method,
    tv: getActiveTokenVersion(method),
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyBearerToken(authHeader: string | undefined): SessionPayload | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigA = Buffer.from(providedSig, 'utf8');
  const sigB = Buffer.from(expectedSig, 'utf8');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      (parsed.method !== 'manual' && parsed.method !== 'google') ||
      typeof parsed.tv !== 'number' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }
    const now = Math.floor(Date.now() / 1000);
    if (parsed.exp <= now) return null;
    if (parsed.tv !== getActiveTokenVersion(parsed.method)) return null;
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

function getAuthStatus(session: SessionPayload | null) {
  const envCreds = getEnvOverrideCredentials();
  const dbCred = getStore().getAdminCredential();
  const envOverrideActive = Boolean(envCreds);
  const needsSetup = !envOverrideActive && !dbCred;
  // On a serverless host with no env credentials the admin account lives in a
  // throwaway /tmp store, so it vanishes on the next cold start. Reporting this
  // is the difference between a mystery and a five-second fix.
  // Independent of env credentials on purpose: even when sign-in is durable via
  // ADMIN_USERNAME/PASSWORD, settings/gallery/orders are lost on the next cold
  // start unless the backend is actually durable.
  const storageEphemeral = storageIsEphemeral();

  if (!session) {
    return {
      needsSetup,
      // Report the real value even for anonymous callers: the UI uses it to
      // explain that the username/password come from environment variables
      // (and therefore cannot be changed from the panel).
      envOverrideActive,
      authenticated: false,
      method: null,
      identity: null,
      username: null,
      storageEphemeral,
      storageBackend: storageBackendLabel(),
      storageIssue: firestoreUnavailableReason,
    };
  }

  return {
    needsSetup,
    envOverrideActive,
    authenticated: true,
    method: session.method,
    identity: session.sub,
    username: envCreds?.username ?? dbCred?.username ?? null,
    storageEphemeral,
    storageBackend: storageBackendLabel(),
    storageIssue: firestoreUnavailableReason,
  };
}

// ============================================================================
// ZERO-DEPENDENCY FIREBASE ID TOKEN VERIFICATION (Google Public X.509 Certs)
// ============================================================================

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null =
  null;

function getFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
      };
      if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
        return parsed.projectId;
      }
    }
  } catch {
    // Fallback to configured project ID
  }
  return DEFAULT_FIREBASE_PROJECT_ID;
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Could not fetch Google signing certificates.');
  }
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number.parseInt(maxAgeMatch[1], 10) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  cachedGoogleCerts = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

async function verifyFirebaseGoogleIdToken(
  idToken: string
): Promise<
  | { ok: true; token: string; email: string }
  | { ok: false; status: number; error: string }
> {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 8192) {
    return { ok: false, status: 400, error: 'Missing Google ID token.' };
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: 'Malformed Google ID token.' };
  }
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(
      Buffer.from(headerB64, 'base64url').toString('utf8')
    ) as { alg?: string; kid?: string };
    const payload = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, status: 401, error: 'Unsupported token algorithm.' };
    }

    const projectId = getFirebaseProjectId();
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300
    ) {
      return { ok: false, status: 401, error: 'Google token claims invalid or expired.' };
    }

    const certs = await fetchGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) {
      return { ok: false, status: 401, error: 'Unknown Google signing key.' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) {
      return { ok: false, status: 401, error: 'Invalid Google token signature.' };
    }

    const email = payload.email?.trim().toLowerCase() ?? '';
    if (!payload.email_verified || email !== AUTHORIZED_GOOGLE_ADMIN_EMAIL) {
      return {
        ok: false,
        status: 403,
        error: 'This Google account is not authorized for admin access.',
      };
    }

    const token = issueSessionToken(email, 'google');
    return { ok: true, token, email };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Could not verify Google sign-in token. Please try signing in again.',
    };
  }
}

// ============================================================================
// BRUTE-FORCE RATE LIMITING
// ============================================================================

function getBuckets(clientIp: string, username: string): string[] {
  const safeIp = clientIp.slice(0, 96) || 'unknown';
  const normUser = normalizeUsername(username).slice(0, 64) || 'empty';
  return [`ip:${safeIp}`, `ip_user:${safeIp}:${normUser}`];
}

function checkLoginLockout(clientIp: string, username: string) {
  const store = getStore();
  const now = Date.now();
  let maxLockedUntil = 0;
  for (const bucket of getBuckets(clientIp, username)) {
    const row = store.getLoginAttempt(bucket);
    if (row && row.locked_until > now && row.locked_until > maxLockedUntil) {
      maxLockedUntil = row.locked_until;
    }
  }
  if (maxLockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
    };
  }
  return { locked: false, retryAfterSeconds: 0 };
}

function recordFailedLogin(clientIp: string, username: string) {
  const store = getStore();
  const now = Date.now();
  let highestFailCount = 0;
  let maxLockedUntil = 0;

  for (const bucket of getBuckets(clientIp, username)) {
    const existing = store.getLoginAttempt(bucket);
    const expired =
      !existing ||
      (existing.locked_until > 0 && existing.locked_until <= now) ||
      now - existing.updated_at > 30 * 60 * 1000;
    const nextCount = expired ? 1 : existing.fail_count + 1;
    const lockedUntil =
      nextCount >= MAX_FAILED_ATTEMPTS ? now + LOCKOUT_DURATION_MS : 0;

    store.upsertLoginAttempt({
      bucket,
      fail_count: nextCount,
      locked_until: lockedUntil,
      updated_at: now,
    });
    if (nextCount > highestFailCount) highestFailCount = nextCount;
    if (lockedUntil > maxLockedUntil) maxLockedUntil = lockedUntil;
  }

  if (maxLockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
      attemptsRemaining: 0,
    };
  }
  return {
    locked: false,
    retryAfterSeconds: 0,
    attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - highestFailCount),
  };
}

function clearLoginAttempts(clientIp: string, username: string): void {
  const store = getStore();
  for (const bucket of getBuckets(clientIp, username)) {
    store.deleteLoginAttempt(bucket);
  }
}

// ============================================================================
// SANITIZERS
// ============================================================================

function isSafeUrlValue(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

function clampString(
  val: unknown,
  fallback: string,
  minLen: number,
  maxLen: number
): string {
  const str = typeof val === 'string' ? val.trim() : fallback;
  const sliced = str.slice(0, maxLen);
  return sliced.length < minLen ? fallback.slice(0, maxLen) : sliced;
}

const SOCIAL_LINK_HOSTS: Record<string, string> = {
  telegram: 't.me',
  instagram: 'instagram.com',
  linkedin: 'linkedin.com',
  github: 'github.com',
};

// Social fields are shared as bare handles ("@parsa", "parsa", "in/parsa") far
// more often than as full URLs. Blanking those silently deleted the admin's
// input, so they are promoted to a full profile URL instead. Input that is not
// a usable handle and not a URL is kept verbatim (it is rendered as plain text,
// never as href) so nothing typed into the panel can vanish.
function normalizeSocialLink(val: unknown, kind: string, maxLen: number): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, maxLen);
  if (!trimmed) return '';
  const cleanHost = SOCIAL_LINK_HOSTS[kind];
  if (isSafeUrlValue(trimmed)) {
    const bareHandle = /^@[A-Za-z0-9._-]+$/.test(trimmed);
    return bareHandle ? `https://${cleanHost}/${trimmed.slice(1)}` : trimmed;
  }
  if (/^@[A-Za-z0-9._-]+$/.test(trimmed)) {
    return `https://${cleanHost}/${trimmed.slice(1)}`;
  }
  if (/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    return `https://${cleanHost}/${trimmed}`;
  }
  if (/^(in|company)\/[A-Za-z0-9._-]+$/.test(trimmed)) {
    return `https://${cleanHost}/${trimmed}`;
  }
  return trimmed;
}

function clampSafeUrl(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, maxLen);
  return isSafeUrlValue(trimmed) ? trimmed : '';
}

function clampBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
}

function clampList(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim().slice(0, maxItemLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

/** Human-readable notes for every field the sanitizer had to change. */
function diffSanitizedSettings(
  raw: Record<string, unknown>,
  sanitized: Record<string, unknown>
): Array<{ field: string; note: string }> {
  const notes: Array<{ field: string; note: string }> = [];
  for (const key of Object.keys(sanitized)) {
    if (!(key in raw)) continue;
    const before = raw[key];
    const after = sanitized[key];
    if (JSON.stringify(before) === JSON.stringify(after)) continue;
    if (key === 'sectionOrder') {
      notes.push({
        field: key,
        note: 'Missing sections were appended so the order stays complete.',
      });
    } else if (key === 'defaultViewMode') {
      notes.push({
        field: key,
        note: 'Allowed values are "space" (3D) or "classic" (2D).',
      });
    } else if (typeof before === 'string' && typeof after === 'string' && before !== after) {
      notes.push({
        field: key,
        note: `Stored as "${after.slice(0, 60)}".`,
      });
    } else {
      notes.push({
        field: key,
        note: `Value was adjusted to the allowed range/format (${JSON.stringify(after).slice(0, 60)}).`,
      });
    }
  }
  return notes.slice(0, 20);
}

function sanitizeIncomingSettings(raw: Record<string, unknown>): Record<string, unknown> {
  const hiddenRaw = Array.isArray(raw.hiddenProjectIds) ? raw.hiddenProjectIds : [];
  const hiddenProjectIds = Array.from(
    new Set(
      hiddenRaw
        .filter((x): x is string => typeof x === 'string')
        .map((s) => s.trim())
        .filter((s) => VALID_PROJECT_ID_RE.test(s))
    )
  ).slice(0, 20);

  const rawAccent =
    typeof raw.accentColor === 'string' ? raw.accentColor.trim() : '#00E5FF';
  const accentColor = VALID_HEX_COLOR_RE.test(rawAccent)
    ? rawAccent.toUpperCase()
    : '#00E5FF';

  return {
    nameEn: clampString(raw.nameEn, 'Parsa Vakili', 1, 120),
    nameFa: clampString(raw.nameFa, 'پارسا وکیلی', 1, 120),
    shortMark: clampString(raw.shortMark, 'PV', 1, 8),
    headlineEn: clampString(raw.headlineEn, 'Embedded Systems & Hardware Developer', 1, 240),
    headlineFa: clampString(raw.headlineFa, 'توسعه‌دهنده سیستم‌های نهفته و سخت‌افزار', 1, 240),
    summaryEn: clampString(raw.summaryEn, '', 0, 1600),
    summaryFa: clampString(raw.summaryFa, '', 0, 1600),
    locationEn: clampString(raw.locationEn, 'Tehran, Iran', 0, 120),
    locationFa: clampString(raw.locationFa, 'تهران، ایران', 0, 120),
    // data: URLs (small pasted images) are allowed; 200k covers a compressed avatar.
    profileImageUrl: clampSafeUrl(raw.profileImageUrl, 200000),
    announcementEn: clampString(raw.announcementEn, '', 0, 240),
    announcementFa: clampString(raw.announcementFa, '', 0, 240),
    showAnnouncement: clampBool(raw.showAnnouncement, false),
    footerCopyrightEn: clampString(raw.footerCopyrightEn, '', 0, 200),
    footerCopyrightFa: clampString(raw.footerCopyrightFa, '', 0, 200),
    email: clampString(raw.email, 'parsa.vakili84@gmail.com', 0, 160),
    phone: clampString(raw.phone, '+989144020676', 0, 40),
    phoneDisplay: clampString(raw.phoneDisplay, '+98 914 402 0676', 0, 40),
    telegram: normalizeSocialLink(raw.telegram, 'telegram', 240),
    telegramDisplay: clampString(raw.telegramDisplay, '', 0, 80),
    instagram: normalizeSocialLink(raw.instagram, 'instagram', 240),
    instagramDisplay: clampString(raw.instagramDisplay, '', 0, 80),
    linkedin: normalizeSocialLink(raw.linkedin, 'linkedin', 240),
    github: normalizeSocialLink(raw.github, 'github', 240),
    githubDisplay: clampString(raw.githubDisplay, '', 0, 120),
    website: clampSafeUrl(raw.website, 240),
    cvUrl: clampSafeUrl(raw.cvUrl, 2000),
    defaultLanguage:
      raw.defaultLanguage === 'en' || raw.defaultLanguage === 'fa'
        ? raw.defaultLanguage
        : 'en',
    // Accept both the stored vocabulary (space/classic) and the UI vocabulary
    // (3D/2D) so a value coming from the view toggle is never downgraded.
    defaultViewMode:
      raw.defaultViewMode === 'space' ||
      raw.defaultViewMode === '3D'
        ? 'space'
        : raw.defaultViewMode === 'classic' || raw.defaultViewMode === '2D'
          ? 'classic'
          : 'space',
    defaultTheme:
      raw.defaultTheme === 'dark' || raw.defaultTheme === 'light'
        ? raw.defaultTheme
        : 'dark',
    accentColor,
    pcbBackgroundIntensity: clampNum(raw.pcbBackgroundIntensity, 1.0, 0.1, 1.5),
    starfieldOpacity: clampNum(raw.starfieldOpacity, 1.0, 0.1, 1.5),
    autoOrbitSpeed: clampNum(raw.autoOrbitSpeed, 1.0, 0.0, 2.0),
    glowIntensity: clampNum(raw.glowIntensity, 0.8, 0.0, 1.5),
    showOnboardingGuide: clampBool(raw.showOnboardingGuide, true),
    showProjects: clampBool(raw.showProjects, true),
    showShop: clampBool(raw.showShop, true),
    showExperience: clampBool(raw.showExperience, true),
    showWorkshops: clampBool(raw.showWorkshops, true),
    showSkillsEdu: clampBool(raw.showSkillsEdu, true),
    showCertifications: clampBool(raw.showCertifications, true),
    showTestimonials: clampBool(raw.showTestimonials, true),
    showGuestbook: clampBool(raw.showGuestbook, true),
    showContact: clampBool(raw.showContact, true),
    showCustomSections: clampBool(raw.showCustomSections, true),
    hiddenProjectIds,
    shopCardNumber: clampString(raw.shopCardNumber, '', 0, 32),
    shopCardHolder: clampString(raw.shopCardHolder, 'پارسا وکیلی', 0, 100),
    shopBankName: clampString(raw.shopBankName, '', 0, 80),
    shopIban: clampString(raw.shopIban, '', 0, 40),
    shopPaymentLink: clampSafeUrl(raw.shopPaymentLink, 400),
    shopSupportWhatsapp: clampString(raw.shopSupportWhatsapp, '', 0, 40),
    sectionOrder: sanitizeSectionOrder(raw.sectionOrder),
    // Store economics: the server recalculates every order total from these.
    shippingPostToman: clampNum(raw.shippingPostToman, 95_000, 0, 5_000_000),
    shippingExpressToman: clampNum(raw.shippingExpressToman, 185_000, 0, 5_000_000),
    shippingPostUsd: clampNum(raw.shippingPostUsd, 4, 0, 500),
    shippingExpressUsd: clampNum(raw.shippingExpressUsd, 9, 0, 500),
    freeShippingThresholdToman: clampNum(
      raw.freeShippingThresholdToman,
      3_500_000,
      0,
      500_000_000
    ),
    freeShippingThresholdUsd: clampNum(raw.freeShippingThresholdUsd, 60, 0, 100_000),
    shopPaymentInstructionsEn: clampString(raw.shopPaymentInstructionsEn, '', 0, 800),
    shopPaymentInstructionsFa: clampString(raw.shopPaymentInstructionsFa, '', 0, 800),
    metaTitleEn: clampString(raw.metaTitleEn, '', 0, 120),
    metaTitleFa: clampString(raw.metaTitleFa, '', 0, 120),
    metaDescriptionEn: clampString(raw.metaDescriptionEn, '', 0, 320),
    metaDescriptionFa: clampString(raw.metaDescriptionFa, '', 0, 320),
    cvFilename: clampString(raw.cvFilename, '', 0, 120),
    projectCategories: sanitizeProjectCategories(raw.projectCategories),
  };
}

/**
 * Admin-editable project categories: `{ name, labelEn, labelFa }`. Blank/dupe
 * names are dropped and the list is capped. An empty result is allowed here —
 * the client falls back to the built-in three.
 */
function sanitizeProjectCategories(raw: unknown): Array<{
  name: string;
  labelEn: string;
  labelFa: string;
}> {
  const out: Array<{ name: string; labelEn: string; labelFa: string }> = [];
  const seen = new Set<string>();
  if (!Array.isArray(raw)) return out;
  for (const entry of raw.slice(0, 12)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 48) : '';
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const labelEn =
      typeof rec.labelEn === 'string' ? rec.labelEn.trim().slice(0, 60) : '';
    const labelFa =
      typeof rec.labelFa === 'string' ? rec.labelFa.trim().slice(0, 60) : '';
    out.push({ name, labelEn: labelEn || name, labelFa: labelFa || name });
  }
  return out;
}

const SECTION_ORDER_IDS = [
  'projects',
  'experience',
  'workshops',
  'skillsEdu',
  'certifications',
  'testimonials',
  'customSections',
  'contact',
] as const;

/** Keeps only known section ids, deduplicated, with any missing ones appended. */
function sanitizeSectionOrder(raw: unknown): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (id: unknown) => {
    if (typeof id !== 'string') return;
    if (!(SECTION_ORDER_IDS as readonly string[]).includes(id)) return;
    if (seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };
  if (Array.isArray(raw)) raw.slice(0, 24).forEach(push);
  (SECTION_ORDER_IDS as readonly string[]).forEach((id) => push(id));
  return out;
}

interface ShippingSettings {
  post: { toman: number; usd: number };
  express: { toman: number; usd: number };
  freeThresholdToman: number;
  freeThresholdUsd: number;
}

/** Reads the admin-configured shipping fees (falls back to the built-in defaults). */
function resolveShippingSettings(): ShippingSettings {
  let stored: Record<string, unknown> = {};
  try {
    const row = getStore().getSiteSettings();
    if (row) stored = JSON.parse(row.payload_json) as Record<string, unknown>;
  } catch {
    stored = {};
  }
  const num = (key: string, fallback: number) =>
    clampNum(stored[key], fallback, 0, 500_000_000);
  return {
    post: {
      toman: num('shippingPostToman', SERVER_SHIPPING_RATES.post.toman),
      usd: num('shippingPostUsd', SERVER_SHIPPING_RATES.post.usd),
    },
    express: {
      toman: num('shippingExpressToman', SERVER_SHIPPING_RATES.express.toman),
      usd: num('shippingExpressUsd', SERVER_SHIPPING_RATES.express.usd),
    },
    freeThresholdToman: num(
      'freeShippingThresholdToman',
      FREE_SHIPPING_THRESHOLD_TOMAN
    ),
    freeThresholdUsd: num('freeShippingThresholdUsd', FREE_SHIPPING_THRESHOLD_USD),
  };
}

function sanitizeIncomingCms(raw: Record<string, unknown>): Omit<CmsItemRecord, 'id' | 'isOverridden'> {
  const kindRaw = typeof raw.kind === 'string' ? raw.kind : 'customSection';
  const kind: CmsItemKind = (CMS_ITEM_KINDS as readonly string[]).includes(kindRaw)
    ? (kindRaw as CmsItemKind)
    : 'customSection';
  const sortRaw =
    typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
      ? raw.sortOrder
      : 100;

  return {
    kind,
    isPublic: typeof raw.isPublic === 'boolean' ? raw.isPublic : true,
    deleted: typeof raw.deleted === 'boolean' ? raw.deleted : false,
    sortOrder: Math.round(Math.min(10000, Math.max(0, sortRaw))),
    titleEn: clampString(raw.titleEn, '', 0, 200),
    titleFa: clampString(raw.titleFa, '', 0, 200),
    subtitleEn: clampString(raw.subtitleEn, '', 0, 240),
    subtitleFa: clampString(raw.subtitleFa, '', 0, 240),
    metaEn: clampString(raw.metaEn, '', 0, 200),
    metaFa: clampString(raw.metaFa, '', 0, 200),
    extraEn: clampString(raw.extraEn, '', 0, 240),
    extraFa: clampString(raw.extraFa, '', 0, 240),
    bodyEn: clampString(raw.bodyEn, '', 0, 3200),
    bodyFa: clampString(raw.bodyFa, '', 0, 3200),
    bulletsEn: clampList(raw.bulletsEn, 25, 400),
    bulletsFa: clampList(raw.bulletsFa, 25, 400),
    tags: clampList(raw.tags, 25, 80),
    imageUrl: clampSafeUrl(raw.imageUrl, 500),
    linkUrl: clampSafeUrl(raw.linkUrl, 500),
    badge: clampString(raw.badge, '', 0, 120),
    featured: typeof raw.featured === 'boolean' ? raw.featured : false,
  };
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim() || req.ip || 'unknown';
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const session = verifyBearerToken(req.headers.authorization);
  if (!session) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.adminSession = session;
  next();
}

function rowToCmsRecord(row: CmsItemRow): CmsItemRecord {
  const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
  const clean = sanitizeIncomingCms({
    ...parsed,
    kind: row.kind,
    isPublic: row.is_public === 1,
    deleted: row.deleted === 1,
    sortOrder: row.sort_order,
  });
  return { id: row.id, ...clean, isOverridden: true };
}

function normalizePhoneDigits(raw: string): string {
  const persianZero = '۰'.charCodeAt(0);
  const arabicZero = '٠'.charCodeAt(0);
  let out = '';
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (code >= persianZero && code <= persianZero + 9) {
      out += String(code - persianZero);
    } else if (code >= arabicZero && code <= arabicZero + 9) {
      out += String(code - arabicZero);
    } else if (ch >= '0' && ch <= '9') {
      out += ch;
    }
  }
  return out;
}

function sanitizeIncomingShopProduct(
  id: string,
  raw: Record<string, unknown>
): ShopProductRecord {
  const catRaw = typeof raw.category === 'string' ? raw.category : 'pcb-modules';
  const category: ProductCategoryId = (SHOP_CATEGORIES as readonly string[]).includes(
    catRaw
  )
    ? (catRaw as ProductCategoryId)
    : 'pcb-modules';

  const priceToman = Math.max(
    0,
    Math.round(
      typeof raw.priceToman === 'number' && Number.isFinite(raw.priceToman)
        ? Math.min(2_000_000_000, raw.priceToman)
        : 0
    )
  );
  const priceUsd = Math.max(
    0,
    Math.round(
      (typeof raw.priceUsd === 'number' && Number.isFinite(raw.priceUsd)
        ? Math.min(100_000, raw.priceUsd)
        : 0) * 100
    ) / 100
  );
  const compareAtToman =
    typeof raw.compareAtToman === 'number' &&
    Number.isFinite(raw.compareAtToman) &&
    raw.compareAtToman > priceToman
      ? Math.round(Math.min(2_000_000_000, raw.compareAtToman))
      : undefined;
  const compareAtUsd =
    typeof raw.compareAtUsd === 'number' &&
    Number.isFinite(raw.compareAtUsd) &&
    raw.compareAtUsd > priceUsd
      ? Math.round(Math.min(100_000, raw.compareAtUsd) * 100) / 100
      : undefined;

  const variantsRaw = Array.isArray(raw.variants) ? raw.variants : [];
  const variants: ShopProductVariant[] = variantsRaw
    .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
    .slice(0, 12)
    .map((v, idx) => {
      const vIdRaw = typeof v.id === 'string' ? v.id.trim() : `v-${idx + 1}`;
      const vId = VALID_DOC_ID_RE.test(vIdRaw) ? vIdRaw : `v-${idx + 1}`;
      return {
        id: vId,
        labelEn: clampString(v.labelEn, `Option ${idx + 1}`, 1, 80),
        labelFa: clampString(v.labelFa, `نسخه ${idx + 1}`, 1, 80),
        priceDeltaToman: Math.round(
          typeof v.priceDeltaToman === 'number' && Number.isFinite(v.priceDeltaToman)
            ? Math.min(500_000_000, Math.max(-priceToman, v.priceDeltaToman))
            : 0
        ),
        priceDeltaUsd:
          Math.round(
            (typeof v.priceDeltaUsd === 'number' && Number.isFinite(v.priceDeltaUsd)
              ? Math.min(50_000, Math.max(-priceUsd, v.priceDeltaUsd))
              : 0) * 100
          ) / 100,
      };
    });

  const galleryUrls = Array.isArray(raw.galleryUrls)
    ? raw.galleryUrls
        .map((u) => clampSafeUrl(u, 500))
        .filter((u) => u.length > 0)
        .slice(0, 8)
    : [];
  const imageUrl = clampSafeUrl(raw.imageUrl, 500) || galleryUrls[0] || '';
  if (imageUrl && !galleryUrls.includes(imageUrl)) {
    galleryUrls.unshift(imageUrl);
  }

  return {
    id,
    sku: clampString(raw.sku, `PV-${id.slice(0, 6).toUpperCase()}`, 1, 32),
    category,
    titleEn: clampString(raw.titleEn, 'Untitled Hardware', 1, 160),
    titleFa: clampString(raw.titleFa, 'محصول جدید', 1, 160),
    subtitleEn: clampString(raw.subtitleEn, '', 0, 240),
    subtitleFa: clampString(raw.subtitleFa, '', 0, 240),
    descriptionEn: clampString(raw.descriptionEn, '', 0, 3200),
    descriptionFa: clampString(raw.descriptionFa, '', 0, 3200),
    specsEn: clampList(raw.specsEn, 20, 240),
    specsFa: clampList(raw.specsFa, 20, 240),
    tags: clampList(raw.tags, 16, 48),
    priceToman,
    priceUsd,
    compareAtToman,
    compareAtUsd,
    stockCount: Math.max(
      0,
      Math.min(
        10_000,
        Math.round(
          typeof raw.stockCount === 'number' && Number.isFinite(raw.stockCount)
            ? raw.stockCount
            : 0
        )
      )
    ),
    leadTimeEn: clampString(raw.leadTimeEn, 'Ships within 2–3 business days', 0, 120),
    leadTimeFa: clampString(raw.leadTimeFa, 'ارسال طی ۲ تا ۳ روز کاری', 0, 120),
    warrantyEn: clampString(raw.warrantyEn, 'Tested before dispatch', 0, 120),
    warrantyFa: clampString(raw.warrantyFa, 'تست‌شده پیش از ارسال', 0, 120),
    imageUrl,
    galleryUrls: galleryUrls.slice(0, 8),
    blueprint: clampString(raw.blueprint, 'pcb', 1, 32),
    variants,
    isPublic: typeof raw.isPublic === 'boolean' ? raw.isPublic : true,
    featured: typeof raw.featured === 'boolean' ? raw.featured : false,
    sortOrder: Math.round(
      Math.min(
        10000,
        Math.max(
          0,
          typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
            ? raw.sortOrder
            : 100
        )
      )
    ),
    updatedAt: new Date().toISOString(),
  };
}

function rowToShopProduct(row: ShopProductRow): ShopProductRecord {
  const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
  return sanitizeIncomingShopProduct(row.id, {
    ...parsed,
    isPublic: row.is_public === 1,
    sortOrder: row.sort_order,
    stockCount: row.stock_count,
    updatedAt: row.updated_at,
  });
}

function buildAndVerifyServerOrder(
  input: {
    items: Array<{ productId: string; variantId?: string; quantity: number }>;
    currency: ShopCurrency;
    customerName: string;
    phone: string;
    email: string;
    city: string;
    postalCode: string;
    address: string;
    shippingMethod: ShippingMethod;
    paymentMethod: PaymentMethod;
    notes: string;
  },
  getProduct: (id: string) => ShopProductRecord | null,
  shippingSettings: ShippingSettings = resolveShippingSettings()
):
  | {
      ok: true;
      order: ShopOrderRecord;
      stockDeductions: Array<{ productId: string; qty: number }>;
    }
  | { ok: false; status: number; error: string } {
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 25) {
    return { ok: false, status: 400, error: 'Order must include between 1 and 25 items.' };
  }

  const orderItems: ShopOrderItem[] = [];
  const requestedPerProduct = new Map<string, number>();

  for (const line of input.items) {
    if (!line || typeof line.productId !== 'string' || !VALID_DOC_ID_RE.test(line.productId)) {
      return { ok: false, status: 400, error: 'Invalid product ID in cart.' };
    }
    const qty = Math.floor(Number(line.quantity));
    if (!Number.isFinite(qty) || qty < 1 || qty > 50) {
      return { ok: false, status: 400, error: 'Invalid quantity requested.' };
    }
    const product = getProduct(line.productId);
    if (!product || !product.isPublic) {
      return { ok: false, status: 404, error: `Product not available: ${line.productId}` };
    }

    const totalForProd = (requestedPerProduct.get(product.id) ?? 0) + qty;
    if (totalForProd > product.stockCount) {
      return {
        ok: false,
        status: 409,
        error: `Insufficient stock for ${product.titleEn} (available: ${product.stockCount}).`,
      };
    }
    requestedPerProduct.set(product.id, totalForProd);

    const variant =
      product.variants.length > 0
        ? product.variants.find((v) => v.id === line.variantId) ?? product.variants[0]
        : undefined;

    const unitPriceToman = Math.max(
      0,
      Math.round(product.priceToman + (variant?.priceDeltaToman ?? 0))
    );
    const unitPriceUsd =
      Math.round(Math.max(0, product.priceUsd + (variant?.priceDeltaUsd ?? 0)) * 100) /
      100;

    orderItems.push({
      productId: product.id,
      sku: product.sku,
      titleEn: product.titleEn,
      titleFa: product.titleFa,
      variantId: variant?.id,
      variantLabelEn: variant?.labelEn,
      variantLabelFa: variant?.labelFa,
      quantity: qty,
      unitPriceToman,
      unitPriceUsd,
    });
  }

  const subtotalToman = orderItems.reduce(
    (sum, item) => sum + item.unitPriceToman * item.quantity,
    0
  );
  const subtotalUsd =
    Math.round(
      orderItems.reduce((sum, item) => sum + item.unitPriceUsd * item.quantity, 0) * 100
    ) / 100;

  // Fees and the free-shipping thresholds come from the admin panel, so the
  // amount charged always matches what the storefront displayed.
  const freeShipping =
    input.shippingMethod === 'pickup' ||
    subtotalToman >= shippingSettings.freeThresholdToman ||
    subtotalUsd >= shippingSettings.freeThresholdUsd;

  const rate =
    input.shippingMethod === 'express'
      ? shippingSettings.express
      : input.shippingMethod === 'pickup'
        ? { toman: 0, usd: 0 }
        : shippingSettings.post;
  const shippingToman =
    input.shippingMethod === 'post' && freeShipping ? 0 : rate.toman;
  const shippingUsd =
    input.shippingMethod === 'post' && freeShipping ? 0 : rate.usd;

  const nowIso = new Date().toISOString();
  const codeSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const id = `ord-${Date.now().toString(36)}-${codeSuffix.toLowerCase()}`;
  const orderCode = `PV-${codeSuffix}`;

  const order: ShopOrderRecord = {
    id,
    orderCode,
    status: 'pending',
    paymentStatus: input.paymentMethod === 'cod' ? 'cod' : 'unpaid',
    invoiceNumber: `INV-${codeSuffix}`,
    currency: input.currency === 'USD' ? 'USD' : 'TOMAN',
    items: orderItems,
    subtotalToman,
    shippingToman,
    totalToman: subtotalToman + shippingToman,
    subtotalUsd,
    shippingUsd,
    totalUsd: Math.round((subtotalUsd + shippingUsd) * 100) / 100,
    customerName: input.customerName,
    phone: input.phone,
    email: input.email,
    city: input.city,
    postalCode: input.postalCode,
    address: input.address,
    shippingMethod: input.shippingMethod,
    paymentMethod: input.paymentMethod,
    notes: input.notes,
    adminNote: '',
    messages: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const stockDeductions = Array.from(requestedPerProduct.entries()).map(
    ([productId, qty]) => ({ productId, qty })
  );

  return { ok: true, order, stockDeductions };
}

function toTrackedOrderSummary(matched: ShopOrderRecord) {
  return {
    orderCode: matched.orderCode,
    status: matched.status,
    paymentStatus:
      matched.paymentStatus ?? (matched.paymentMethod === 'cod' ? 'cod' : 'unpaid'),
    paymentRef: matched.paymentRef,
    paymentSubmittedAt: matched.paymentSubmittedAt,
    receiptImageDataUrl: matched.receiptImageDataUrl,
    invoiceNumber:
      matched.invoiceNumber ?? matched.orderCode.replace(/^PV-/, 'INV-'),
    invoiceIssuedAt: matched.invoiceIssuedAt,
    currency: matched.currency,
    items: matched.items,
    subtotalToman: matched.subtotalToman,
    shippingToman: matched.shippingToman,
    totalToman: matched.totalToman,
    subtotalUsd: matched.subtotalUsd,
    shippingUsd: matched.shippingUsd,
    totalUsd: matched.totalUsd,
    customerName: matched.customerName,
    city: matched.city,
    shippingMethod: matched.shippingMethod,
    paymentMethod: matched.paymentMethod,
    adminNote: matched.adminNote,
    messages: Array.isArray(matched.messages) ? matched.messages : [],
    createdAt: matched.createdAt,
    updatedAt: matched.updatedAt,
  };
}

function sanitizeReceiptImageDataUrl(raw: unknown): {
  valid: boolean;
  value?: string;
  error?: string;
} {
  if (raw === undefined || raw === null || raw === '') {
    return { valid: true, value: undefined };
  }
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Invalid receipt image format.' };
  }
  const clean = raw.trim();
  const match = clean.match(
    /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    return {
      valid: false,
      error: 'Receipt image must be a valid JPG, PNG, or WebP upload.',
    };
  }
  if (clean.length > 980_000) {
    return {
      valid: false,
      error: 'Receipt image file is too large (max ~700 KB after optimization).',
    };
  }
  return { valid: true, value: clean };
}

function isAllowedPublicWebhookUrl(rawUrl: string): boolean {
  const clean = rawUrl.trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveEffectiveNotificationConfig(): {
  telegramBotToken: string;
  telegramChatId: string;
  webhookUrl: string;
  resendApiKey: string;
  gmailUser: string;
  gmailAppPassword: string;
  notifyEmail: string;
  envFlags: {
    telegram: boolean;
    webhook: boolean;
    email: boolean;
    gmail: boolean;
  };
} {
  const stored = getStore().getAdminNotificationConfig();
  const envTgToken = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
  const envTgChat = process.env.TELEGRAM_CHAT_ID?.trim() ?? '';
  const envWebhook = process.env.ORDER_WEBHOOK_URL?.trim() ?? '';
  const envResend = process.env.RESEND_API_KEY?.trim() ?? '';
  const envGmailUser = process.env.GMAIL_USER?.trim() ?? '';
  const envGmailPass = process.env.GMAIL_APP_PASSWORD?.trim() ?? '';
  const envEmail = process.env.NOTIFY_EMAIL?.trim() ?? '';

  const gmailUser = envGmailUser || stored?.gmailUser || '';
  const gmailAppPassword = envGmailPass || stored?.gmailAppPassword || '';
  const resendApiKey = envResend || stored?.resendApiKey || '';
  const notifyEmail =
    envEmail || stored?.notifyEmail || gmailUser || AUTHORIZED_GOOGLE_ADMIN_EMAIL;

  return {
    telegramBotToken: envTgToken || stored?.telegramBotToken || '',
    telegramChatId: envTgChat || stored?.telegramChatId || '',
    webhookUrl: envWebhook || stored?.webhookUrl || '',
    resendApiKey,
    gmailUser,
    gmailAppPassword,
    notifyEmail,
    envFlags: {
      telegram: Boolean(envTgToken && envTgChat),
      webhook: Boolean(envWebhook),
      email: Boolean((envResend || (envGmailUser && envGmailPass)) && notifyEmail),
      gmail: Boolean(envGmailUser && envGmailPass),
    },
  };
}

function formatNotificationPrice(order: ShopOrderRecord): string {
  if (order.currency === 'USD') {
    return `$${order.totalUsd}`;
  }
  return `${new Intl.NumberFormat('en-US').format(order.totalToman)} Toman`;
}

function escapeHtmlSafe(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendEmailViaProviders(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  receiptDataUrl?: string;
}): Promise<{ deliveredChannel: string | null; errors: string[] }> {
  const cfg = resolveEffectiveNotificationConfig();
  const errors: string[] = [];

  // 1. Prefer direct Gmail SMTP when configured (works seamlessly for arbitrary recipient addresses without domain verification)
  if (cfg.gmailUser && cfg.gmailAppPassword && opts.to) {
    try {
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
          user: cfg.gmailUser,
          pass: cfg.gmailAppPassword,
        },
        connectionTimeout: 4500,
        greetingTimeout: 4500,
        socketTimeout: 5000,
      });

      const attachments: Array<{
        filename: string;
        content: string;
        encoding: 'base64';
      }> = [];
      if (opts.receiptDataUrl) {
        const match = opts.receiptDataUrl.match(
          /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/
        );
        if (match) {
          attachments.push({
            filename: `receipt.${match[1] === 'jpeg' ? 'jpg' : match[1]}`,
            content: match[2],
            encoding: 'base64',
          });
        }
      }

      await transporter.sendMail({
        from: `"Parsa Vakili Store" <${cfg.gmailUser}>`,
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html,
        attachments,
      });
      return { deliveredChannel: 'gmail', errors };
    } catch (err) {
      errors.push(
        `gmail:${err instanceof Error ? err.message.slice(0, 40) : 'smtp_error'}`
      );
    }
  }

  // 2. Resend HTTPS API fallback/primary
  if (cfg.resendApiKey && opts.to) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.resendApiKey}`,
        },
        body: JSON.stringify({
          from: 'Store Alerts <onboarding@resend.dev>',
          to: [opts.to],
          subject: opts.subject,
          text: opts.text,
          ...(opts.html ? { html: opts.html } : {}),
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok) {
        return { deliveredChannel: 'resend', errors };
      }
      errors.push(`resend:${resp.status}`);
    } catch {
      errors.push('resend:network');
    }
  }

  return { deliveredChannel: null, errors };
}

function buildInvoiceEmailHtml(order: ShopOrderRecord, isPaidOfficial: boolean): string {
  const invoiceNo = order.invoiceNumber || order.orderCode.replace(/^PV-/, 'INV-');
  const rowsHtml = order.items
    .map(
      (item) =>
        `<tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtmlSafe(item.titleFa)} / ${escapeHtmlSafe(item.titleEn)}${
            item.variantLabelEn ? ` (${escapeHtmlSafe(item.variantLabelEn)})` : ''
          }</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:center;">${item.quantity}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">${
            order.currency === 'USD'
              ? `$${item.unitPriceUsd * item.quantity}`
              : `${new Intl.NumberFormat('en-US').format(item.unitPriceToman * item.quantity)} Toman`
          }</td>
        </tr>`
    )
    .join('');

  return `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:640px;margin:0 auto;padding:20px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;">
    <h2 style="margin:0 0 8px;color:#0f172a;">${
      isPaidOfficial ? 'فاکتور رسمی تاییدشده خرید' : 'گزارش ثبت سفارش / پیش‌فاکتور'
    }</h2>
    <p style="margin:0 0 14px;font-size:13px;color:#475569;">
      شماره فاکتور: <strong>${escapeHtmlSafe(invoiceNo)}</strong> | کد پیگیری: <strong>${escapeHtmlSafe(order.orderCode)}</strong>
    </p>
    <p style="margin:0 0 12px;font-size:13px;">
      خریدار: <strong>${escapeHtmlSafe(order.customerName)}</strong> (${escapeHtmlSafe(order.phone)})
      ${order.paymentRef ? ` | کد پیگیری واریز: <strong>${escapeHtmlSafe(order.paymentRef)}</strong>` : ''}
    </p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin:14px 0;">
      <thead>
        <tr style="background:#f8fafc;">
          <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #cbd5e1;">محصول</th>
          <th style="padding:8px 10px;text-align:center;border-bottom:2px solid #cbd5e1;">تعداد</th>
          <th style="padding:8px 10px;text-align:right;border-bottom:2px solid #cbd5e1;">مبلغ</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <p style="margin:12px 0 0;font-size:15px;font-weight:bold;">
      جمع کل: ${escapeHtmlSafe(formatNotificationPrice(order))}
      — وضعیت: <span style="color:${isPaidOfficial ? '#059669' : '#d97706'};">${
        isPaidOfficial ? 'پرداخت تایید شده' : 'در انتظار بررسی رسید'
      }</span>
    </p>
  </div>`;
}

async function dispatchSellerNotification(opts: {
  eventType: 'new_order' | 'payment_proof' | 'customer_message' | 'test';
  title: string;
  lines: string[];
  order?: ShopOrderRecord;
}): Promise<{ sentChannels: string[]; errors: string[] }> {
  const cfg = resolveEffectiveNotificationConfig();
  const sentChannels: string[] = [];
  const errors: string[] = [];
  const plainText = [opts.title, '', ...opts.lines].join('\n');

  const tasks: Array<Promise<void>> = [];

  if (cfg.telegramBotToken && cfg.telegramChatId) {
    tasks.push(
      (async () => {
        try {
          const resp = await fetch(
            `https://api.telegram.org/bot${encodeURIComponent(cfg.telegramBotToken)}/sendMessage`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: cfg.telegramChatId,
                text: plainText,
                disable_web_page_preview: true,
              }),
              signal: AbortSignal.timeout(4500),
            }
          );
          if (resp.ok) {
            sentChannels.push('telegram');
          } else {
            errors.push(`telegram:${resp.status}`);
          }
        } catch {
          errors.push('telegram:network');
        }
      })()
    );
  }

  if (cfg.webhookUrl && isAllowedPublicWebhookUrl(cfg.webhookUrl)) {
    tasks.push(
      (async () => {
        try {
          const resp = await fetch(cfg.webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: opts.eventType,
              title: opts.title,
              text: plainText,
              content: plainText,
              order: opts.order
                ? {
                    orderCode: opts.order.orderCode,
                    invoiceNumber: opts.order.invoiceNumber,
                    customerName: opts.order.customerName,
                    phone: opts.order.phone,
                    city: opts.order.city,
                    total: formatNotificationPrice(opts.order),
                    paymentStatus: opts.order.paymentStatus,
                    paymentRef: opts.order.paymentRef,
                  }
                : undefined,
            }),
            signal: AbortSignal.timeout(4500),
          });
          if (resp.ok) {
            sentChannels.push('webhook');
          } else {
            errors.push(`webhook:${resp.status}`);
          }
        } catch {
          errors.push('webhook:network');
        }
      })()
    );
  }

  if (cfg.notifyEmail && ((cfg.gmailUser && cfg.gmailAppPassword) || cfg.resendApiKey)) {
    tasks.push(
      (async () => {
        const htmlBody = opts.order
          ? buildInvoiceEmailHtml(opts.order, opts.order.paymentStatus === 'verified')
          : undefined;
        const emailResult = await sendEmailViaProviders({
          to: cfg.notifyEmail,
          subject: opts.title,
          text: plainText,
          html: htmlBody,
          receiptDataUrl: opts.order?.receiptImageDataUrl,
        });
        if (emailResult.deliveredChannel) {
          sentChannels.push(`email(${emailResult.deliveredChannel})`);
        }
        errors.push(...emailResult.errors);
      })()
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }

  return { sentChannels, errors };
}

async function dispatchCustomerInvoiceEmail(
  order: ShopOrderRecord
): Promise<{ sent: boolean; channel: string | null; error?: string }> {
  if (!order.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.email)) {
    return { sent: false, channel: null };
  }
  const invoiceNo = order.invoiceNumber || order.orderCode.replace(/^PV-/, 'INV-');
  const lines = [
    `با سلام ${order.customerName} عزیز،`,
    `پرداخت شما برای سفارش ${order.orderCode} با موفقیت تایید شد و فاکتور رسمی خرید به شماره ${invoiceNo} صادر گردید.`,
    `مبلغ تاییدشده: ${formatNotificationPrice(order)}`,
    order.adminNote ? `توضیحات فروشنده: ${order.adminNote}` : '',
  ].filter(Boolean);

  const res = await sendEmailViaProviders({
    to: order.email,
    subject: `فاکتور رسمی خرید ${invoiceNo} — فروشگاه پارسا وکیلی`,
    text: lines.join('\n'),
    html: buildInvoiceEmailHtml(order, true),
  });
  return {
    sent: Boolean(res.deliveredChannel),
    channel: res.deliveredChannel,
    error: res.errors[0],
  };
}

// ============================================================================
// EXPRESS API APPLICATION FACTORY
// ============================================================================

export function createApiApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.startsWith('/api/auth')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  // ---------------------------------------------------------------------------
  // Durable storage bootstrap.
  //
  // Every handler below reads the store synchronously, so the remote store must
  // be hydrated exactly once before the first of them runs. Doing it here (and
  // memoising) means a cold start pays the cost once, and every later request on
  // the same instance skips it. When Firestore is unavailable the previous local
  // adapters still take over, so nothing hard-fails.
  // ---------------------------------------------------------------------------
  app.use((_req: Request, _res: Response, next: NextFunction) => {
    if (firestoreInitAttempted) {
      warnIfStorageIsEphemeral();
      next();
      return;
    }
    // `next()` must run exactly once, even if the warm-up itself rejects for a
    // reason we did not anticipate. Without this a single unexpected failure
    // turned into a hung request instead of a served one.
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      try {
        warnIfStorageIsEphemeral();
      } catch {
        // Never let logging block the request.
      }
      next();
    };
    void initFirestoreStorage()
      .then(() => release(), () => release());
  });

  // No "saved" response may be sent before the change is durable. Every
  // mutating request waits for the queued Firestore writes, and reports a real
  // error if they could not be flushed. Doing this once, centrally, means a
  // newly added route cannot accidentally forget to persist.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const mutating =
      req.method === 'POST' ||
      req.method === 'PUT' ||
      req.method === 'PATCH' ||
      req.method === 'DELETE';
    if (!mutating) {
      next();
      return;
    }
    const originalJson = res.json.bind(res);
    let settled = false;
    res.json = ((body: unknown) => {
      if (settled) return res;
      settled = true;
      void (async () => {
        const flushed = await flushStorage();
        if (!flushed.ok) {
          if (!res.headersSent) {
            res.status(502);
            originalJson({
              error:
                'The database write did not complete, so this change was not saved. Please retry.',
              detail: flushed.failures.slice(0, 3),
            });
          }
          return;
        }
        originalJson(body);
      })();
      return res;
    }) as typeof res.json;
    next();
  });

  // ---------------------------------------------------------------------------
  // DIAGNOSTICS
  //
  // Public on purpose: it exposes only booleans and short labels (never a key,
  // never a secret) and exists so a broken deployment can be explained without
  // reading server logs. If sign-in returns 500, open this endpoint first.
  // ---------------------------------------------------------------------------
  app.get('/api/diagnostics', (_req: Request, res: Response) => {
    const serviceAccount = readServiceAccount();
    let adminSdkInstalled = false;
    try {
      const require = createRequire(path.resolve(process.cwd(), 'package.json'));
      require.resolve('firebase-admin');
      adminSdkInstalled = true;
    } catch {
      adminSdkInstalled = false;
    }
    res.json({
      ok: true,
      runtime: {
        serverless: isServerlessHost(),
        node: process.version,
        // Distinguishes a crashed import from a runtime error.
        moduleLoaded: true,
      },
      storage: {
        backend: storageBackendLabel(),
        ephemeral: storageIsEphemeral(),
        issue: firestoreUnavailableReason,
      },
      firestore: {
        hasServiceAccountEnv: Boolean(serviceAccount),
        hasAdcPath: Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS),
        serviceAccountProject:
          typeof serviceAccount?.project_id === 'string'
            ? serviceAccount.project_id
            : null,
        serviceAccountEmail:
          typeof serviceAccount?.client_email === 'string'
            ? serviceAccount.client_email
            : null,
        adminSdkInstalled,
        databaseId:
          process.env.FIREBASE_FIRESTORE_DATABASE_ID?.trim() ||
          'from firebase-applet-config.json',
      },
      auth: {
        envCredentialsConfigured: Boolean(getEnvOverrideCredentials()),
        hasStoredAdminAccount: Boolean(getStore().getAdminCredential()),
      },
    });
  });

  // Auth status
  app.get('/api/auth/status', (req: Request, res: Response) => {
    const session = verifyBearerToken(req.headers.authorization);
    res.json(getAuthStatus(session));
  });

  // First-run master admin claim
  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (getEnvOverrideCredentials()) {
      res.status(409).json({
        error: 'Admin credentials are managed by server environment variables.',
      });
      return;
    }
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({
        error:
          'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (!isStrongPassword(password, username)) {
      res.status(400).json({
        error:
          'Password must be at least 12 characters with uppercase, lowercase, number, symbol, and no weak patterns.',
      });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const created = getStore().createAdminCredentialIfEmpty(
      username,
      normalizeUsername(username),
      hash,
      salt,
      new Date().toISOString()
    );
    if (!created) {
      res.status(409).json({
        error: 'Admin account is already initialized. Please sign in instead.',
      });
      return;
    }

    const token = issueSessionToken(username, 'manual');
    res.status(201).json({
      token,
      method: 'manual',
      identity: username,
      status: getAuthStatus(verifyBearerToken(`Bearer ${token}`)),
    });
  });

  // Manual strong login
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const clientIp = getClientIp(req);

    const lockCheck = checkLoginLockout(clientIp, username);
    if (lockCheck.locked) {
      res.status(429).json({
        error: 'Too many failed sign-in attempts. Please wait before trying again.',
        locked: true,
        retryAfterSeconds: lockCheck.retryAfterSeconds,
      });
      return;
    }

    const envCreds = getEnvOverrideCredentials();
    if (envCreds) {
      const userMatch = timingSafeStringEqual(
        normalizeUsername(username),
        normalizeUsername(envCreds.username)
      );
      const passMatch = timingSafeStringEqual(password, envCreds.password);
      if (userMatch && passMatch) {
        clearLoginAttempts(clientIp, username);
        const token = issueSessionToken(envCreds.username, 'manual');
        res.json({
          token,
          method: 'manual',
          identity: envCreds.username,
          status: getAuthStatus(verifyBearerToken(`Bearer ${token}`)),
        });
        return;
      }
      const fail = recordFailedLogin(clientIp, username);
      res.status(fail.locked ? 429 : 401).json({
        error: fail.locked
          ? 'Sign-in temporarily locked due to too many failed attempts.'
          : 'Invalid username or password.',
        locked: fail.locked,
        retryAfterSeconds: fail.retryAfterSeconds,
      });
      return;
    }

    const dbCred = getStore().getAdminCredential();
    if (!dbCred) {
      res.status(412).json({
        error: 'Initial admin setup has not been completed yet.',
        locked: false,
        retryAfterSeconds: 0,
      });
      return;
    }

    const userMatch = timingSafeStringEqual(
      normalizeUsername(username),
      dbCred.normalized_username
    );
    const passMatch = verifyPasswordHash(
      password,
      dbCred.password_hash,
      dbCred.password_salt
    );
    if (userMatch && passMatch) {
      clearLoginAttempts(clientIp, username);
      const token = issueSessionToken(dbCred.username, 'manual');
      res.json({
        token,
        method: 'manual',
        identity: dbCred.username,
        status: getAuthStatus(verifyBearerToken(`Bearer ${token}`)),
      });
      return;
    }

    const fail = recordFailedLogin(clientIp, username);
    res.status(fail.locked ? 429 : 401).json({
      error: fail.locked
        ? 'Sign-in temporarily locked due to too many failed attempts.'
        : 'Invalid username or password.',
      locked: fail.locked,
      retryAfterSeconds: fail.retryAfterSeconds,
    });
  });

  // Google normal login (verifies Firebase ID token via Google public X.509 certs)
  app.post('/api/auth/google', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { idToken?: unknown };
    const idToken = typeof body.idToken === 'string' ? body.idToken : '';
    const result = await verifyFirebaseGoogleIdToken(idToken);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      token: result.token,
      method: 'google',
      identity: result.email,
      status: getAuthStatus(verifyBearerToken(`Bearer ${result.token}`)),
    });
  });

  // Update manual credentials
  app.put(
    '/api/auth/credentials',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      if (getEnvOverrideCredentials()) {
        res.status(409).json({
          error:
            'Credentials are controlled by ADMIN_USERNAME / ADMIN_PASSWORD environment variables.',
        });
        return;
      }
      const store = getStore();
      const dbCred = store.getAdminCredential();
      if (!dbCred) {
        res.status(404).json({
          error: 'No manual admin account exists yet. Complete initial setup first.',
        });
        return;
      }

      const body = (req.body ?? {}) as {
        currentPassword?: unknown;
        newUsername?: unknown;
        newPassword?: unknown;
      };
      const currentPassword =
        typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newUsername =
        typeof body.newUsername === 'string' ? body.newUsername.trim() : '';
      const newPassword =
        typeof body.newPassword === 'string' ? body.newPassword : '';

      if (
        !currentPassword ||
        !verifyPasswordHash(
          currentPassword,
          dbCred.password_hash,
          dbCred.password_salt
        )
      ) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const targetUsername = newUsername || dbCred.username;
      if (!USERNAME_RE.test(targetUsername)) {
        res.status(400).json({
          error:
            'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.',
        });
        return;
      }

      let nextHash = dbCred.password_hash;
      let nextSalt = dbCred.password_salt;
      if (newPassword) {
        if (!isStrongPassword(newPassword, targetUsername)) {
          res.status(400).json({
            error:
              'New password must be at least 12 characters with uppercase, lowercase, number, symbol, and no weak patterns.',
          });
          return;
        }
        const hashed = hashPassword(newPassword);
        nextHash = hashed.hash;
        nextSalt = hashed.salt;
      }

      store.updateAdminCredential(
        targetUsername,
        normalizeUsername(targetUsername),
        nextHash,
        nextSalt,
        new Date().toISOString()
      );

      const session = req.adminSession!;
      const nextToken = issueSessionToken(
        session.method === 'manual' ? targetUsername : session.sub,
        session.method
      );
      res.json({
        token: nextToken,
        username: targetUsername,
        status: getAuthStatus(verifyBearerToken(`Bearer ${nextToken}`)),
      });
    }
  );

  // Logout (revokes server token version)
  app.post(
    '/api/auth/logout',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const session = req.adminSession!;
      const store = getStore();
      if (session.method === 'google') {
        store.bumpSessionVersion('google_tv');
      } else if (getEnvOverrideCredentials()) {
        store.bumpSessionVersion('env_tv');
      } else {
        store.incrementAdminTokenVersion(new Date().toISOString());
      }
      res.json({ ok: true });
    }
  );

  // Site settings
  app.get('/api/settings', (_req: Request, res: Response) => {
    const row = getStore().getSiteSettings();
    if (!row) {
      res.json({ exists: false, settings: null, updatedAt: null });
      return;
    }
    try {
      const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
      res.json({
        exists: true,
        settings: sanitizeIncomingSettings(parsed),
        updatedAt: row.updated_at,
      });
    } catch {
      res.json({ exists: false, settings: null, updatedAt: null });
    }
  });

  app.put(
    '/api/settings',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const raw = (req.body ?? {}) as Record<string, unknown>;
      const sanitized = sanitizeIncomingSettings(raw);
      const payloadJson = JSON.stringify(sanitized);
      if (!payloadFitsInOneDocument(payloadJson)) {
        res.status(413).json({
          error:
            'These settings are too large to persist. Reduce very long text fields and try again.',
        });
        return;
      }
      const updatedAt = new Date().toISOString();
      getStore().upsertSiteSettings(
        payloadJson,
        updatedAt,
        req.adminSession!.sub
      );
      // Wait for the durable write, so "saved" never means "in memory only".
      const flushed = await flushStorage();
      if (!flushed.ok) {
        res.status(502).json({
          error:
            'Settings were applied but could not be written to the database. Please retry.',
          detail: flushed.failures.slice(0, 3),
        });
        return;
      }
      // Tell the panel which fields the server had to normalise, so a value is
      // never silently altered (this is what used to look like "not saving").
      const adjusted = diffSanitizedSettings(raw, sanitized);
      res.json({ settings: sanitized, updatedAt, adjusted });
    }
  );

  app.delete(
    '/api/settings',
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      getStore().deleteSiteSettings();
      const flushed = await flushStorage();
      res.json({ ok: flushed.ok, detail: flushed.failures.slice(0, 3) });
    }
  );

  // ==========================================================================
  // GUESTBOOK (anonymous messages, admin-moderated)
  //
  // Security model:
  //  - The public route accepts ONLY { name, message, contact }; everything else
  //    (status, adminReply, ids) is server-assigned, so a visitor can never
  //    publish directly or overwrite an existing entry.
  //  - New entries are always 'pending'. Nothing reaches the public list until
  //    an authenticated admin approves it.
  //  - Only approved entries are exposed publicly, and only whitelisted fields:
  //    the origin hash, moderation notes and status never leave the server.
  //  - Rate limited per IP (burst + hourly), with a honeypot and a minimum fill
  //    time to stop trivial bots; all limits are enforced server-side.
  //  - ids are server-generated and validated on every admin mutation.
  // ==========================================================================
  const guestbookWindow = new Map<string, number[]>();
  function isGuestbookRateLimited(
    bucket: string,
    limit: number,
    windowMs: number
  ): boolean {
    const now = Date.now();
    const list = (guestbookWindow.get(bucket) ?? []).filter(
      (t) => now - t < windowMs
    );
    if (list.length >= limit) {
      guestbookWindow.set(bucket, list);
      return true;
    }
    list.push(now);
    guestbookWindow.set(bucket, list);
    // Keep the map from growing without bound under a distributed flood.
    if (guestbookWindow.size > 5000) {
      for (const [key, stamps] of guestbookWindow) {
        if (stamps.every((t) => now - t >= windowMs)) guestbookWindow.delete(key);
      }
    }
    return false;
  }

  // Anonymous, non-reversible tag for moderation triage (never the raw IP).
  function guestbookOriginHash(ip: string): string {
    return crypto
      .createHmac('sha256', getSessionSecret())
      .update(`guestbook:${ip}`)
      .digest('hex')
      .slice(0, 16);
  }

  function toPublicGuestbookEntry(
    entry: GuestbookStoredRecord
  ): PublicGuestbookEntry {
    return {
      id: entry.id,
      name: entry.name,
      message: entry.message,
      contact: entry.contact,
      adminReply: entry.adminReply,
      repliedAt: entry.repliedAt,
      createdAt: entry.createdAt,
    };
  }

  // Public: only approved entries, only safe fields.
  app.get('/api/guestbook', (_req: Request, res: Response) => {
    const approved = getStore().listGuestbookEntries({ status: 'approved' });
    res.json({
      entries: approved
        .slice(0, GUESTBOOK_LIMITS.itemsPerFetch)
        .map(toPublicGuestbookEntry),
    });
  });

  // Public: submit a message. Always lands as 'pending'.
  app.post('/api/guestbook', async (req: Request, res: Response) => {
    const clientIp = getClientIp(req);

    if (
      isGuestbookRateLimited(
        `gb:burst:${clientIp}`,
        GUESTBOOK_LIMITS.submitLimit,
        GUESTBOOK_LIMITS.submitWindowMs
      ) ||
      isGuestbookRateLimited(`gb:hour:${clientIp}`, GUESTBOOK_LIMITS.submitHourlyLimit, 60 * 60 * 1000)
    ) {
      res.status(429).json({
        error: 'Too many messages from this address. Please try again later.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;

    // Honeypot: a hidden field real users never fill. Answer 202 so bots think
    // they succeeded, but store nothing.
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      res.status(202).json({ ok: true, status: 'pending' });
      return;
    }

    // Minimum fill time: anything submitted under ~1.5s is a script. Clients
    // send the ms they took; a missing/absurd value is treated as suspicious
    // only when combined with other signals, so it never blocks real users.
    const elapsedMs = Number(body.elapsedMs);
    const tooFast = Number.isFinite(elapsedMs) && elapsedMs >= 0 && elapsedMs < 1200;

    const validation = validateGuestbookSubmission(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const { name, message, contact } = validation.value;
    if (tooFast) {
      res.status(202).json({ ok: true, status: 'pending' });
      return;
    }

    const spam = scoreGuestbookSubmission({ name, message, contact });
    if (spam.score >= 5) {
      // Silently drop clear spam but keep the response identical to success so
      // a bot cannot probe which of its signals tripped the filter.
      res.status(202).json({ ok: true, status: 'pending' });
      return;
    }

    const nowIso = new Date().toISOString();
    const entry: GuestbookStoredRecord = {
      id: `gb_${crypto.randomBytes(9).toString('hex')}`,
      status: 'pending',
      name,
      message,
      contact,
      adminReply: '',
      repliedAt: null,
      moderationNote:
        spam.score > 0 ? `auto:${spam.reasons.join('+')} (score ${spam.score})` : '',
      originHash: guestbookOriginHash(clientIp),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (!payloadFitsInOneDocument(JSON.stringify(entry))) {
      res.status(413).json({ error: 'Message is too long to be stored.' });
      return;
    }
    getStore().createGuestbookEntry(entry);
    // Confirm durability so a guest never sees a "thank you" for a lost message.
    const guestFlush = await flushStorage();
    if (!guestFlush.ok) {
      res.status(502).json({
        error: 'Your message could not be saved right now. Please try again.',
      });
      return;
    }

    res.status(201).json({
      ok: true,
      status: 'pending',
      id: entry.id,
      message:
        'Your message was received. It will appear after review by the site owner.',
    });
  });

  // Admin: full moderation list (pending first, then the rest by date).
  app.get(
    '/api/guestbook/admin',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const all = getStore().listGuestbookEntries({});
      res.json({ entries: all });
    }
  );

  // Admin: approve / reject / reply / edit note.
  app.put(
    '/api/guestbook/admin/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      if (!/^gb_[a-f0-9]{18}$/.test(id)) {
        res.status(400).json({ error: 'Invalid entry id.' });
        return;
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      const patch: Partial<
        Pick<
          GuestbookStoredRecord,
          'status' | 'adminReply' | 'repliedAt' | 'moderationNote' | 'updatedAt'
        >
      > = {};

      if (body.status !== undefined) {
        const next = String(body.status) as GuestbookStatus;
        if (next !== 'pending' && next !== 'approved' && next !== 'rejected') {
          res.status(400).json({ error: 'Invalid status value.' });
          return;
        }
        patch.status = next;
      }
      if (body.adminReply !== undefined) {
        const reply = cleanText(body.adminReply, GUESTBOOK_LIMITS.replyMax);
        patch.adminReply = reply;
        patch.repliedAt = reply ? new Date().toISOString() : null;
      }
      if (body.moderationNote !== undefined) {
        patch.moderationNote = cleanText(body.moderationNote, 240);
      }
      if (Object.keys(patch).length === 0) {
        res.status(400).json({ error: 'Nothing to update.' });
        return;
      }
      patch.updatedAt = new Date().toISOString();

      const updated = getStore().updateGuestbookEntry(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Entry not found.' });
        return;
      }
      res.json({ entry: updated });
    }
  );

  // Admin: delete permanently.
  app.delete(
    '/api/guestbook/admin/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      if (!/^gb_[a-f0-9]{18}$/.test(id)) {
        res.status(400).json({ error: 'Invalid entry id.' });
        return;
      }
      getStore().deleteGuestbookEntry(id);
      res.json({ ok: true });
    }
  );

  // CMS items
  app.get('/api/cms', (req: Request, res: Response) => {
    const session = verifyBearerToken(req.headers.authorization);
    const rows = getStore().listCmsItems(Boolean(session));
    const items: Record<string, CmsItemRecord> = {};
    for (const row of rows) {
      try {
        items[row.id] = rowToCmsRecord(row);
      } catch {
        // Skip malformed row
      }
    }
    res.json({ items });
  });

  app.put(
    '/api/cms/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '');
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: `Invalid item ID: ${id}` });
        return;
      }
      const clean = sanitizeIncomingCms((req.body ?? {}) as Record<string, unknown>);
      getStore().upsertCmsItem({
        id,
        kind: clean.kind,
        is_public: clean.isPublic ? 1 : 0,
        deleted: clean.deleted ? 1 : 0,
        sort_order: clean.sortOrder,
        payload_json: JSON.stringify(clean),
        updated_at: new Date().toISOString(),
        updated_by: req.adminSession!.sub,
      });
      res.json({ item: { id, ...clean, isOverridden: true } });
    }
  );

  app.delete(
    '/api/cms/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '');
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: `Invalid item ID: ${id}` });
        return;
      }
      getStore().deleteCmsItem(id);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/cms/reorder',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body ?? {}) as { items?: Array<Record<string, unknown>> };
      if (!Array.isArray(body.items) || body.items.length === 0) {
        res.status(400).json({ error: 'Items array is required.' });
        return;
      }
      const store = getStore();
      const updatedAt = new Date().toISOString();
      const updatedBy = req.adminSession!.sub;
      const saved: CmsItemRecord[] = [];
      for (const entry of body.items.slice(0, 10)) {
        const id = typeof entry.id === 'string' ? entry.id : '';
        if (!VALID_DOC_ID_RE.test(id)) continue;
        const clean = sanitizeIncomingCms(entry);
        store.upsertCmsItem({
          id,
          kind: clean.kind,
          is_public: clean.isPublic ? 1 : 0,
          deleted: clean.deleted ? 1 : 0,
          sort_order: clean.sortOrder,
          payload_json: JSON.stringify(clean),
          updated_at: updatedAt,
          updated_by: updatedBy,
        });
        saved.push({ id, ...clean, isOverridden: true });
      }
      res.json({ items: saved });
    }
  );

  app.post(
    '/api/cms/reset',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      getStore().clearAllCmsItems();
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/backup/import',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body ?? {}) as {
        settings?: Record<string, unknown>;
        cmsItems?: Array<Record<string, unknown>>;
      };
      const store = getStore();
      const updatedAt = new Date().toISOString();
      const updatedBy = req.adminSession!.sub;

      let nextSettings: Record<string, unknown> | null = null;
      const importedItems: Record<string, CmsItemRecord> = {};

      if (body.settings && typeof body.settings === 'object') {
        nextSettings = sanitizeIncomingSettings(body.settings);
        store.upsertSiteSettings(JSON.stringify(nextSettings), updatedAt, updatedBy);
      }

      if (Array.isArray(body.cmsItems)) {
        for (const rawItem of body.cmsItems.slice(0, 180)) {
          if (!rawItem || typeof rawItem.id !== 'string') continue;
          if (!VALID_DOC_ID_RE.test(rawItem.id)) continue;
          const clean = sanitizeIncomingCms(rawItem);
          store.upsertCmsItem({
            id: rawItem.id,
            kind: clean.kind,
            is_public: clean.isPublic ? 1 : 0,
            deleted: clean.deleted ? 1 : 0,
            sort_order: clean.sortOrder,
            payload_json: JSON.stringify(clean),
            updated_at: updatedAt,
            updated_by: updatedBy,
          });
          importedItems[rawItem.id] = {
            id: rawItem.id,
            ...clean,
            isOverridden: true,
          };
        }
      }

      res.json({ settings: nextSettings, cmsItems: importedItems, updatedAt });
    }
  );

  // ============================================================================
  // HARDWARE & ENGINEERING STORE ROUTES
  // ============================================================================

  app.get('/api/shop/products', (req: Request, res: Response) => {
    const session = verifyBearerToken(req.headers.authorization);
    const rows = getStore().listShopProducts(Boolean(session));
    const products: ShopProductRecord[] = [];
    for (const row of rows) {
      try {
        products.push(rowToShopProduct(row));
      } catch {
        // Skip malformed row
      }
    }
    res.json({ products });
  });

  app.put(
    '/api/shop/products/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: `Invalid product ID: ${id}` });
        return;
      }
      const clean = sanitizeIncomingShopProduct(
        id,
        (req.body ?? {}) as Record<string, unknown>
      );
      const updatedAt = clean.updatedAt ?? new Date().toISOString();
      getStore().upsertShopProduct({
        id,
        is_public: clean.isPublic ? 1 : 0,
        sort_order: clean.sortOrder,
        stock_count: clean.stockCount,
        payload_json: JSON.stringify(clean),
        updated_at: updatedAt,
      });
      res.json({ product: clean });
    }
  );

  app.delete(
    '/api/shop/products/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: `Invalid product ID: ${id}` });
        return;
      }
      getStore().deleteShopProduct(id);
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/shop/products/reset',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      getStore().resetShopProducts();
      const rows = getStore().listShopProducts(true);
      const products = rows.map(rowToShopProduct);
      res.json({ products });
    }
  );

  // Rate limit order placement & order lookup per IP (lightweight in-memory sliding window)
  const publicOrderWindow = new Map<string, number[]>();
  function isOrderRateLimited(ip: string, limit: number, windowMs: number): boolean {
    const now = Date.now();
    const list = (publicOrderWindow.get(ip) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= limit) {
      publicOrderWindow.set(ip, list);
      return true;
    }
    list.push(now);
    publicOrderWindow.set(ip, list);
    return false;
  }

  app.post('/api/shop/orders', async (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    if (isOrderRateLimited(`create:${clientIp}`, 12, 10 * 60 * 1000)) {
      res.status(429).json({
        error: 'Too many order submissions from this address. Please wait a few minutes.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const customerName = clampString(body.customerName, '', 0, 120);
    const phone = clampString(body.phone, '', 0, 40);
    const phoneDigits = normalizePhoneDigits(phone);
    const email = clampString(body.email, '', 0, 160);
    const city = clampString(body.city, '', 0, 80);
    const postalCode = clampString(body.postalCode, '', 0, 24);
    const address = clampString(body.address, '', 0, 400);
    const notes = clampString(body.notes, '', 0, 600);

    const shippingRaw = typeof body.shippingMethod === 'string' ? body.shippingMethod : 'post';
    const shippingMethod: ShippingMethod =
      shippingRaw === 'express' || shippingRaw === 'pickup' ? shippingRaw : 'post';

    const paymentRaw = typeof body.paymentMethod === 'string' ? body.paymentMethod : 'card_to_card';
    const paymentMethod: PaymentMethod =
      paymentRaw === 'cod' || paymentRaw === 'invoice' ? paymentRaw : 'card_to_card';

    const currency: ShopCurrency = body.currency === 'USD' ? 'USD' : 'TOMAN';

    if (customerName.length < 2) {
      res.status(400).json({ error: 'Customer full name is required.' });
      return;
    }
    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      res.status(400).json({ error: 'Valid phone number (8–15 digits) is required.' });
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Invalid email address format.' });
      return;
    }
    if (shippingMethod !== 'pickup') {
      if (city.length < 2 || address.length < 8) {
        res
          .status(400)
          .json({ error: 'City and full delivery address are required for shipping.' });
        return;
      }
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems
      .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
      .map((it) => ({
        productId: typeof it.productId === 'string' ? it.productId.trim() : '',
        variantId: typeof it.variantId === 'string' ? it.variantId.trim() : undefined,
        quantity: Number(it.quantity),
      }));

    const result = getStore().placeShopOrder({
      items,
      currency,
      customerName,
      phone,
      phoneDigits,
      email,
      city,
      postalCode,
      address,
      shippingMethod,
      paymentMethod,
      notes,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const ord = result.order;
    // A receipt image is stored inside the order document, so an oversized one
    // would be rejected by Firestore after the order looked successful.
    if (
      ord.receiptImageDataUrl &&
      !payloadFitsInOneDocument(JSON.stringify(ord))
    ) {
      res.status(413).json({
        error:
          'This order cannot be stored because the attached receipt is too large. Please upload a smaller image.',
      });
      return;
    }
    // Durability first: the buyer must not be told "order placed" for a write
    // that only exists in this instance's memory.
    const orderFlush = await flushStorage();
    if (!orderFlush.ok) {
      res.status(502).json({
        error:
          'The order could not be written to the database. Please try again in a moment.',
        detail: orderFlush.failures.slice(0, 3),
      });
      return;
    }
    await dispatchSellerNotification({
      eventType: 'new_order',
      title: `🛒 سفارش جدید فروشگاه: ${ord.orderCode}`,
      order: ord,
      lines: [
        `مشتری: ${ord.customerName}`,
        `شماره تماس: ${ord.phone}`,
        ord.email ? `ایمیل: ${ord.email}` : '',
        `شهر/آدرس: ${ord.city ? `${ord.city} — ` : ''}${ord.address || 'تحویل حضوری'}`,
        `اقلام: ${ord.items.map((it) => `${it.titleFa || it.titleEn} x${it.quantity}`).join(' | ')}`,
        `مبلغ کل: ${formatNotificationPrice(ord)}`,
        `روش ارسال: ${ord.shippingMethod} | پرداخت: ${ord.paymentMethod}`,
        ord.notes ? `یادداشت: ${ord.notes}` : '',
      ].filter(Boolean),
    });

    res.status(201).json({ order: ord });
  });

  app.post('/api/shop/orders/track', (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    if (isOrderRateLimited(`track:${clientIp}`, 25, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many tracking lookups. Please wait briefly.' });
      return;
    }

    const body = (req.body ?? {}) as { orderCode?: unknown; phone?: unknown };
    const orderCode =
      typeof body.orderCode === 'string' ? body.orderCode.trim().slice(0, 32) : '';
    const phoneDigits = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    if (!/^PV-[A-Z0-9]{4,12}$/i.test(orderCode) || phoneDigits.length < 4) {
      res.status(400).json({
        error: 'Enter a valid order code (e.g. PV-XXXXXX) and at least the last 4 digits of your phone.',
      });
      return;
    }

    const phoneSuffix = phoneDigits.slice(-4);
    const matched = getStore().findShopOrderForTracking(orderCode, phoneSuffix);
    if (!matched) {
      res.status(404).json({
        error: 'No matching order was found for that tracking code and phone number.',
      });
      return;
    }

    // Return order summary without exposing full street address / postal code
    res.json({ summary: toTrackedOrderSummary(matched) });
  });

  app.post('/api/shop/orders/payment-proof', async (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    if (isOrderRateLimited(`payproof:${clientIp}`, 20, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many payment reference submissions. Please wait briefly.' });
      return;
    }

    const body = (req.body ?? {}) as {
      orderCode?: unknown;
      phone?: unknown;
      paymentRef?: unknown;
      receiptImageDataUrl?: unknown;
    };
    const orderCode =
      typeof body.orderCode === 'string' ? body.orderCode.trim().slice(0, 32) : '';
    const phoneDigits = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const paymentRef = clampString(body.paymentRef, '', 0, 160);
    const imgCheck = sanitizeReceiptImageDataUrl(body.receiptImageDataUrl);
    if (!imgCheck.valid) {
      res.status(400).json({ error: imgCheck.error });
      return;
    }

    if (!/^PV-[A-Z0-9]{4,12}$/i.test(orderCode) || phoneDigits.length < 4) {
      res.status(400).json({
        error: 'Valid order code and phone verification are required.',
      });
      return;
    }
    if (paymentRef.length < 3 && !imgCheck.value) {
      res.status(400).json({
        error: 'Upload a transfer receipt image or enter a valid bank tracking number.',
      });
      return;
    }

    const updated = getStore().submitOrderPaymentProof(
      orderCode,
      phoneDigits.slice(-4),
      paymentRef || (imgCheck.value ? 'RECEIPT-IMG' : ''),
      imgCheck.value
    );
    if (!updated.ok) {
      res.status(updated.status).json({ error: updated.error });
      return;
    }

    await dispatchSellerNotification({
      eventType: 'payment_proof',
      title: `💳 رسید کارت‌به‌کارت جدید ثبت شد: ${updated.order.orderCode}`,
      order: updated.order,
      lines: [
        `مشتری: ${updated.order.customerName} (${updated.order.phone})`,
        `شماره فاکتور: ${updated.order.invoiceNumber || updated.order.orderCode}`,
        `شماره پیگیری / فیش: ${updated.order.paymentRef || 'تصویر رسید ضمیمه شد'}`,
        imgCheck.value ? 'تصویر رسید کارت‌به‌کارت توسط مشتری آپلود و ضمیمه گردید.' : '',
        `مبلغ: ${formatNotificationPrice(updated.order)}`,
      ].filter(Boolean),
    });

    res.json({
      order: updated.order,
      summary: toTrackedOrderSummary(updated.order),
    });
  });

  app.post('/api/shop/orders/message', async (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    if (isOrderRateLimited(`msg:${clientIp}`, 30, 10 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many messages sent. Please wait briefly.' });
      return;
    }

    const body = (req.body ?? {}) as {
      orderCode?: unknown;
      phone?: unknown;
      message?: unknown;
    };
    const orderCode =
      typeof body.orderCode === 'string' ? body.orderCode.trim().slice(0, 32) : '';
    const phoneDigits = normalizePhoneDigits(
      typeof body.phone === 'string' ? body.phone : ''
    );
    const messageText = clampString(body.message, '', 0, 800);

    if (!/^PV-[A-Z0-9]{4,12}$/i.test(orderCode) || phoneDigits.length < 4) {
      res.status(400).json({
        error: 'Valid order code and phone verification are required.',
      });
      return;
    }
    if (messageText.length < 2) {
      res.status(400).json({ error: 'Message text cannot be empty.' });
      return;
    }

    const matched = getStore().findShopOrderForTracking(
      orderCode,
      phoneDigits.slice(-4)
    );
    if (!matched) {
      res.status(404).json({
        error: 'No matching order found for that code and phone number.',
      });
      return;
    }

    const appended = getStore().appendOrderMessage({
      idOrCode: matched.id,
      sender: 'customer',
      senderName: matched.customerName,
      body: messageText,
      verifyPhoneSuffix: phoneDigits.slice(-4),
    });
    if (!appended.ok) {
      res.status(appended.status).json({ error: appended.error });
      return;
    }

    await dispatchSellerNotification({
      eventType: 'customer_message',
      title: `💬 پیام جدید مشتری روی سفارش ${appended.order.orderCode}`,
      order: appended.order,
      lines: [
        `از طرف: ${appended.order.customerName} (${appended.order.phone})`,
        `متن پیام: ${messageText}`,
      ],
    });

    res.json({
      order: appended.order,
      summary: toTrackedOrderSummary(appended.order),
    });
  });

  app.get(
    '/api/shop/orders',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const rows = getStore().listShopOrders();
      const orders: ShopOrderRecord[] = [];
      for (const row of rows) {
        try {
          orders.push(JSON.parse(row.payload_json) as ShopOrderRecord);
        } catch {
          // Skip malformed order
        }
      }
      res.json({ orders });
    }
  );

  app.patch(
    '/api/shop/orders/:id',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const body = (req.body ?? {}) as {
        status?: unknown;
        adminNote?: unknown;
        restoreStockOnCancel?: unknown;
        paymentStatus?: unknown;
      };
      const validStatuses: readonly OrderStatus[] = [
        'pending',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
      ];
      const statusRaw = typeof body.status === 'string' ? body.status : '';
      if (!(validStatuses as readonly string[]).includes(statusRaw)) {
        res.status(400).json({ error: 'Invalid order status.' });
        return;
      }
      const validPayStatuses: readonly PaymentStatus[] = [
        'unpaid',
        'submitted',
        'verified',
        'cod',
      ];
      const paymentStatus =
        typeof body.paymentStatus === 'string' &&
        (validPayStatuses as readonly string[]).includes(body.paymentStatus)
          ? (body.paymentStatus as PaymentStatus)
          : undefined;
      const adminNote = clampString(body.adminNote, '', 0, 500);
      const restoreStock = body.restoreStockOnCancel !== false;

      const updated = getStore().updateShopOrderStatus(
        id,
        statusRaw as OrderStatus,
        adminNote,
        restoreStock,
        paymentStatus
      );
      if (!updated.ok) {
        res.status(updated.status).json({ error: updated.error });
        return;
      }

      let customerInvoiceEmailSent = false;
      if (paymentStatus === 'verified') {
        const mailRes = await dispatchCustomerInvoiceEmail(updated.order);
        customerInvoiceEmailSent = mailRes.sent;
      }

      res.json({
        order: updated.order,
        customerInvoiceEmailSent,
      });
    }
  );

  app.post(
    '/api/shop/orders/:id/message',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const body = (req.body ?? {}) as { message?: unknown };
      const messageText = clampString(body.message, '', 0, 800);
      if (messageText.length < 1) {
        res.status(400).json({ error: 'Reply text cannot be empty.' });
        return;
      }
      const appended = getStore().appendOrderMessage({
        idOrCode: id,
        sender: 'admin',
        senderName: req.adminSession?.sub || 'Admin',
        body: messageText,
      });
      if (!appended.ok) {
        res.status(appended.status).json({ error: appended.error });
        return;
      }
      res.json({ order: appended.order });
    }
  );

  app.delete(
    '/api/shop/orders/:id',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const id = String(req.params.id ?? '').trim();
      if (!VALID_DOC_ID_RE.test(id)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      getStore().deleteShopOrder(id);
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/admin/notifications',
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const stored = getStore().getAdminNotificationConfig();
      const effective = resolveEffectiveNotificationConfig();
      let webhookHost = '';
      if (effective.webhookUrl) {
        try {
          webhookHost = new URL(effective.webhookUrl).hostname;
        } catch {
          webhookHost = '';
        }
      }
      res.json({
        telegramConfigured: Boolean(effective.telegramBotToken && effective.telegramChatId),
        telegramChatId: stored?.telegramChatId || effective.telegramChatId,
        webhookConfigured: Boolean(effective.webhookUrl && isAllowedPublicWebhookUrl(effective.webhookUrl)),
        webhookUrl: stored?.webhookUrl ?? '',
        webhookHost,
        gmailConfigured: Boolean(effective.gmailUser && effective.gmailAppPassword),
        gmailUser: stored?.gmailUser || effective.gmailUser,
        resendConfigured: Boolean(effective.resendApiKey),
        emailConfigured: Boolean(
          ((effective.gmailUser && effective.gmailAppPassword) || effective.resendApiKey) &&
            effective.notifyEmail
        ),
        notifyEmail: stored?.notifyEmail || effective.notifyEmail,
        envOverrides: effective.envFlags,
        updatedAt: stored?.updatedAt ?? null,
      });
    }
  );

  app.put(
    '/api/admin/notifications',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body ?? {}) as {
        telegramBotToken?: unknown;
        telegramChatId?: unknown;
        clearTelegramToken?: unknown;
        webhookUrl?: unknown;
        resendApiKey?: unknown;
        clearResendKey?: unknown;
        gmailUser?: unknown;
        gmailAppPassword?: unknown;
        clearGmailPassword?: unknown;
        notifyEmail?: unknown;
      };
      const prev = getStore().getAdminNotificationConfig();
      const nextBotToken =
        body.clearTelegramToken === true
          ? ''
          : typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim()
            ? body.telegramBotToken.trim().slice(0, 200)
            : prev?.telegramBotToken ?? '';
      const nextChatId =
        typeof body.telegramChatId === 'string'
          ? body.telegramChatId.trim().slice(0, 64)
          : prev?.telegramChatId ?? '';
      const rawWebhook =
        typeof body.webhookUrl === 'string'
          ? body.webhookUrl.trim().slice(0, 500)
          : prev?.webhookUrl ?? '';
      if (rawWebhook && !isAllowedPublicWebhookUrl(rawWebhook)) {
        res.status(400).json({
          error: 'Webhook URL must be a valid public HTTPS endpoint.',
        });
        return;
      }
      const nextResendKey =
        body.clearResendKey === true
          ? ''
          : typeof body.resendApiKey === 'string' && body.resendApiKey.trim()
            ? body.resendApiKey.trim().slice(0, 200)
            : prev?.resendApiKey ?? '';
      const nextGmailUser =
        typeof body.gmailUser === 'string'
          ? body.gmailUser.trim().slice(0, 160)
          : prev?.gmailUser ?? '';
      if (nextGmailUser && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextGmailUser)) {
        res.status(400).json({ error: 'Invalid Gmail address.' });
        return;
      }
      const nextGmailPass =
        body.clearGmailPassword === true
          ? ''
          : typeof body.gmailAppPassword === 'string' && body.gmailAppPassword.trim()
            ? body.gmailAppPassword.replace(/\s+/g, '').slice(0, 64)
            : prev?.gmailAppPassword ?? '';
      const nextEmail =
        typeof body.notifyEmail === 'string'
          ? body.notifyEmail.trim().slice(0, 160)
          : prev?.notifyEmail ?? '';
      if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        res.status(400).json({ error: 'Invalid notification email address.' });
        return;
      }

      const nextCfg: AdminNotificationConfig = {
        telegramBotToken: nextBotToken,
        telegramChatId: nextChatId,
        webhookUrl: rawWebhook,
        resendApiKey: nextResendKey,
        gmailUser: nextGmailUser,
        gmailAppPassword: nextGmailPass,
        notifyEmail: nextEmail,
        updatedAt: new Date().toISOString(),
      };
      getStore().setAdminNotificationConfig(nextCfg);

      const effective = resolveEffectiveNotificationConfig();
      res.json({
        telegramConfigured: Boolean(effective.telegramBotToken && effective.telegramChatId),
        telegramChatId: nextCfg.telegramChatId || effective.telegramChatId,
        webhookConfigured: Boolean(effective.webhookUrl && isAllowedPublicWebhookUrl(effective.webhookUrl)),
        webhookUrl: nextCfg.webhookUrl,
        gmailConfigured: Boolean(effective.gmailUser && effective.gmailAppPassword),
        gmailUser: nextCfg.gmailUser || effective.gmailUser,
        resendConfigured: Boolean(effective.resendApiKey),
        emailConfigured: Boolean(
          ((effective.gmailUser && effective.gmailAppPassword) || effective.resendApiKey) &&
            effective.notifyEmail
        ),
        notifyEmail: nextCfg.notifyEmail || effective.notifyEmail,
        envOverrides: effective.envFlags,
        updatedAt: nextCfg.updatedAt,
      });
    }
  );

  app.post(
    '/api/admin/notifications/test',
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      const result = await dispatchSellerNotification({
        eventType: 'test',
        title: '✅ پیام آزمایشی اطلاع‌رسانی فروشگاه پارسا وکیلی',
        lines: [
          'اتصال سیستم اطلاع‌رسانی سفارش‌ها با موفقیت برقرار است.',
          `زمان: ${new Date().toISOString()}`,
        ],
      });
      res.json(result);
    }
  );

  app.use(
    (err: unknown, req: Request, res: Response, _next: NextFunction) => {
      // Log the real cause. Without this a 500 on a serverless host is a dead
      // end: the client only ever sees "Internal server error" and there is no
      // way to tell a bad env var from a missing package.
      const isProdError =
        err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      console.error(
        `[api] ${req.method} ${req.path} failed:`,
        isProdError,
        err instanceof Error ? err.stack?.split('\n').slice(0, 4).join(' | ') : ''
      );
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal server error.',
          // A short, non-sensitive hint so the admin UI can point somewhere.
          hint: err instanceof Error ? err.message.slice(0, 200) : undefined,
        });
      }
    }
  );

  return app;
}

// ---------------------------------------------------------------------------
// ENTRY POINT
//
// Building the Express app touches no I/O, so it is safe at module scope -- but
// if it ever throws the platform answers with a bare
// `500 FUNCTION_INVOCATION_FAILED` and NOTHING else: no JSON, no message, no
// log line the browser can reach. That is exactly how the last outage looked.
// Capture the failure and answer every request with a readable explanation
// instead, so the next crash diagnoses itself.
// ---------------------------------------------------------------------------
let bootError: Error | null = null;
let vercelApp: Express | null = null;
try {
  vercelApp = createApiApp();
} catch (error) {
  bootError = error instanceof Error ? error : new Error(String(error));
  console.error('[api] FATAL: the API failed to initialise:', bootError.message);
  console.error(bootError.stack?.split('\n').slice(0, 12).join('\n'));
}

export default function handler(req: Request, res: Response): void {
  if (vercelApp) {
    vercelApp(req, res);
    return;
  }
  if (!res.headersSent) {
    res.status(500).json({
      error: 'The API failed to start.',
      // Safe to expose: this is a configuration/import failure, not user data.
      hint: bootError?.message.slice(0, 300) ?? 'Unknown initialisation error.',
      endpoint: '/api/diagnostics',
      docs: 'FIREBASE-SETUP.md',
    });
  }
}
