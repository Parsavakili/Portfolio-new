import crypto from 'node:crypto';
import {
  COLLECTIONS,
  WriteQueue,
  bucketDocId,
  emptyCollections,
  withinDocLimit,
  type AdminCredentialRow,
  type AdminNotificationConfig,
  type BlogCommentStoredRecord,
  type BlogPostStoredRecord,
  type CmsItemRow,
  type ContactMessageStoredRecord,
  type GuestbookStoredRecord,
  type LoginAttemptRow,
  type RemoteDocStore,
  type ShopCouponStoredRecord,
  type ShopCustomerStoredRecord,
  type ShopOrderRow,
  type ShopProductRow,
  type ShopReviewStoredRecord,
  type SiteSettingsRow,
  type StoreCollections,
} from './firestoreStore.ts';
import {
  hydrateTrafficPolicyFromRawJson,
  registerTrafficPolicyPersistence,
  registerTrafficSessionSecretProvider,
} from './traffic/trafficPolicy';
import { invalidatePublicCacheByTag } from './traffic/publicCache';
import {
  hydrateModelCatalogFromRawJson,
  registerModelCatalogPersistence,
} from './ai/discovery/cache';

function coerceFirestoreIsoDate(value: unknown, fallback = ''): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    const ms = Date.parse(trimmed);
    return Number.isNaN(ms) ? fallback : new Date(ms).toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (value && typeof value === 'object') {
    const rec = value as { toDate?: () => Date; _seconds?: number; seconds?: number };
    if (typeof rec.toDate === 'function') {
      const d = rec.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) return d.toISOString();
    }
    const sec = typeof rec._seconds === 'number' ? rec._seconds : rec.seconds;
    if (typeof sec === 'number' && Number.isFinite(sec)) {
      return new Date(sec * 1000).toISOString();
    }
  }
  return fallback;
}

function normalizeGuestbookRecord(
  raw: unknown,
  idFallback = ''
): GuestbookStoredRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : idFallback;
  if (!id) return null;
  const nowIso = new Date().toISOString();
  const createdAt = coerceFirestoreIsoDate(r.createdAt, nowIso);
  const updatedAt = coerceFirestoreIsoDate(r.updatedAt, createdAt);
  const repliedAt = r.repliedAt ? coerceFirestoreIsoDate(r.repliedAt, '') : '';
  const status: GuestbookStoredRecord['status'] =
    r.status === 'approved' || r.status === 'rejected' || r.status === 'pending'
      ? r.status
      : 'pending';
  return {
    ...(r as GuestbookStoredRecord),
    id,
    name: typeof r.name === 'string' && r.name.trim() ? r.name : 'Visitor',
    message: typeof r.message === 'string' ? r.message : '',
    contact: typeof r.contact === 'string' ? r.contact : '',
    adminReply: typeof r.adminReply === 'string' ? r.adminReply : '',
    ...(repliedAt ? { repliedAt } : {}),
    moderationNote: typeof r.moderationNote === 'string' ? r.moderationNote : '',
    status,
    createdAt,
    updatedAt,
  };
}

/**
 * A `StorageAdapter` implementation backed by a remote document store
 * (Firestore). It mirrors the SQLite and /tmp-JSON adapters in api/index.ts
 * method for method, so the API layer does not need to know which one is live.
 *
 * Reads are synchronous (served from `state`), writes update `state` first and
 * then queue a durable Firestore write. On serverless hosts, `refreshIfStale`
 * re-hydrates periodically and before writes so multiple instances stay in sync,
 * and `placeShopOrderTransactional` uses a Firestore transaction to prevent
 * overselling across concurrent instances.
 */
export interface FirestoreBackedAdapter {
  hydrate(): Promise<void>;
  refreshIfStale(maxAgeMs?: number): Promise<void>;
  probe(): Promise<boolean>;
  flush(): Promise<{ ok: boolean; failures: string[] }>;
  pendingWrites(): number;
  state(): StoreCollections;
}

type OrderResult =
  | { ok: true; order: BuiltOrderLike }
  | { ok: false; status: number; error: string };

/** Same argument shape api/index.ts passes to its own builders. */
interface PlaceShopOrderInput {
  items: Array<{ productId: string; variantId?: string; quantity: number }>;
  currency: string;
  customerId?: string;
  couponCode?: string;
  customerName: string;
  phone: string;
  phoneDigits: string;
  email: string;
  city: string;
  postalCode: string;
  address: string;
  shippingMethod: string;
  paymentMethod: string;
  notes: string;
}

export interface SeedProductLike {
  id: string;
  isPublic: boolean;
  sortOrder: number;
  stockCount: number;
}

/** Minimal shape the adapter needs from a decoded product. */
export interface ShopProductLike {
  id: string;
  stockCount: number;
  updatedAt?: string;
}

/** The decoded order objects are richer than this, but always compatible. */
type DecodedOrder = Record<string, unknown>;

/** Minimal shape the adapter needs from a built order. */
export interface BuiltOrderLike {
  id: string;
  orderCode: string;
  status: string;
  items: Array<{ productId: string; quantity: number }>;
  createdAt: string;
  updatedAt: string;
}

export type BuildOrderResult =
  | {
      ok: true;
      order: BuiltOrderLike;
      stockDeductions: Array<{ productId: string; qty: number }>;
      appliedCouponId?: string;
    }
  | { ok: false; status: number; error: string };

/** Generic over the app's own product/order types so no casts are needed. */
export interface AdapterDeps<
  Product extends ShopProductLike = ShopProductLike,
> {
  docStore: RemoteDocStore;
  /** Mirrors the SQLite adapter's shop seeding. */
  seedProducts: readonly SeedProductLike[];
  rowToShopProduct: (row: ShopProductRow) => Product;
  buildAndVerifyServerOrder: (
    input: never,
    lookup: (id: string) => Product | null,
    shippingSettings?: never,
    lookupCoupon?: (code: string) => ShopCouponStoredRecord | null
  ) => BuildOrderResult;
}

export function createFirestoreAdapter<
  Product extends ShopProductLike = ShopProductLike,
>(deps: AdapterDeps<Product>) {
  const { docStore, seedProducts, rowToShopProduct } = deps;
  let state: StoreCollections = emptyCollections();
  const queue = new WriteQueue(docStore);
  let lastHydratedAt = 0;
  let inflightRefresh: Promise<void> | null = null;

  // ---- internal helpers ---------------------------------------------------

  function persistDoc(
    collection: string,
    id: string,
    value: Record<string, unknown> | null
  ): void {
    queue.push(collection, id, value);
  }

  function saveSessionMeta(key: string): void {
    const value = state.sessionMeta[key];
    if (value === undefined) {
      persistDoc(COLLECTIONS.sessionMeta, encodeURIComponent(key), null);
      return;
    }
    persistDoc(COLLECTIONS.sessionMeta, encodeURIComponent(key), { value });
  }

  function seedShopProductsIfNeeded(): void {
    if (state.sessionMeta.shop_seeded) return;
    const nowIso = new Date().toISOString();
    for (const p of seedProducts) {
      state.shopProducts[p.id] = {
        id: p.id,
        is_public: p.isPublic ? 1 : 0,
        sort_order: p.sortOrder,
        stock_count: p.stockCount,
        payload_json: JSON.stringify(p),
        updated_at: nowIso,
      };
      persistDoc(COLLECTIONS.shopProducts, p.id, {
        ...state.shopProducts[p.id],
      });
    }
    state.sessionMeta.shop_seeded = 1;
    saveSessionMeta('shop_seeded');
  }

  // ---- adapter surface ----------------------------------------------------

  const adapter = {
    async hydrate(): Promise<void> {
      state = await docStore.hydrate();
      lastHydratedAt = Date.now();
      hydrateTrafficPolicyFromRawJson(state.sessionMeta['traffic_policy_v1']);
      hydrateModelCatalogFromRawJson(state.sessionMeta['model_catalog_meta_v1']);
    },

    /**
     * Re-reads Firestore when the in-memory snapshot is older than `maxAgeMs`,
     * flushing any pending local writes first so local mutations are never
     * overwritten by stale reads. Concurrent callers share one refresh flight.
     */
    async refreshIfStale(maxAgeMs = 5_000): Promise<void> {
      if (Date.now() - lastHydratedAt < maxAgeMs) return;
      if (inflightRefresh) {
        await inflightRefresh;
        return;
      }
      inflightRefresh = (async () => {
        try {
          if (queue.pendingWrites > 0) {
            await queue.flush();
          }
          const fresh = await docStore.hydrate();
          state = fresh;
          lastHydratedAt = Date.now();
          hydrateTrafficPolicyFromRawJson(state.sessionMeta['traffic_policy_v1']);
          hydrateModelCatalogFromRawJson(state.sessionMeta['model_catalog_meta_v1']);
        } finally {
          inflightRefresh = null;
        }
      })();
      await inflightRefresh;
    },

    /** Proves the remote credentials work before we commit to this backend. */
    async probe(): Promise<boolean> {
      if (!docStore.probe) return true;
      try {
        return await docStore.probe();
      } catch {
        return false;
      }
    },

    flush() {
      return queue.flush();
    },

    pendingWrites() {
      return queue.pendingWrites;
    },

    state() {
      return state;
    },

    // -- admin credential ---------------------------------------------------

    getAdminCredential(): AdminCredentialRow | undefined {
      return state.adminCredential ?? undefined;
    },

    createAdminCredentialIfEmpty(
      username: string,
      normalizedUsername: string,
      hash: string,
      salt: string,
      nowIso: string
    ): boolean {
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
      persistDoc(COLLECTIONS.adminCredential, 'main', {
        ...state.adminCredential,
      });
      return true;
    },

    updateAdminCredential(
      username: string,
      normalizedUsername: string,
      hash: string,
      salt: string,
      nowIso: string
    ): void {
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
      persistDoc(COLLECTIONS.adminCredential, 'main', {
        ...state.adminCredential,
      });
    },

    incrementAdminTokenVersion(nowIso: string): void {
      if (!state.adminCredential) return;
      state.adminCredential.token_version += 1;
      state.adminCredential.updated_at = nowIso;
      persistDoc(COLLECTIONS.adminCredential, 'main', {
        ...state.adminCredential,
      });
    },

    // -- session meta -------------------------------------------------------

    getSessionVersion(key: string): number {
      const val = state.sessionMeta[key];
      return typeof val === 'number' && val > 0 ? val : 1;
    },

    getSessionSecret(): string | null {
      const val = state.sessionMeta['signing_secret'];
      return typeof val === 'string' && val.length >= 32 ? val : null;
    },

    setSessionSecret(secret: string): void {
      state.sessionMeta['signing_secret'] = secret;
      saveSessionMeta('signing_secret');
    },

    bumpSessionVersion(key: string): number {
      const current = state.sessionMeta[key];
      const next = (typeof current === 'number' ? current : 1) + 1;
      state.sessionMeta[key] = next;
      saveSessionMeta(key);
      return next;
    },

    // -- login attempts -----------------------------------------------------

    getLoginAttempt(bucket: string): LoginAttemptRow | undefined {
      return (
        state.loginAttempts[bucket] ??
        state.loginAttempts[bucketDocId(bucket)] ??
        undefined
      );
    },

    upsertLoginAttempt(row: LoginAttemptRow): void {
      const id = bucketDocId(row.bucket);
      state.loginAttempts[row.bucket] = row;
      persistDoc(COLLECTIONS.loginAttempts, id, { ...row });
    },

    deleteLoginAttempt(bucket: string): void {
      delete state.loginAttempts[bucket];
      persistDoc(COLLECTIONS.loginAttempts, bucketDocId(bucket), null);
    },

    // -- site settings ------------------------------------------------------

    getSiteSettings(): SiteSettingsRow | undefined {
      return state.siteSettings ?? undefined;
    },

    upsertSiteSettings(
      payloadJson: string,
      updatedAt: string,
      updatedBy: string
    ): void {
      state.siteSettings = {
        id: 'main',
        payload_json: payloadJson,
        updated_at: updatedAt,
        updated_by: updatedBy,
      };
      persistDoc(COLLECTIONS.siteSettings, 'main', { ...state.siteSettings });
      invalidatePublicCacheByTag('settings');
    },

    deleteSiteSettings(): void {
      state.siteSettings = null;
      persistDoc(COLLECTIONS.siteSettings, 'main', null);
      invalidatePublicCacheByTag('settings');
    },

    // -- CMS ----------------------------------------------------------------

    listCmsItems(includePrivate: boolean): CmsItemRow[] {
      const all = Object.values(state.cmsItems);
      const filtered = includePrivate
        ? all
        : all.filter((row) => row.is_public === 1);
      filtered.sort(
        (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
      );
      return filtered.slice(0, includePrivate ? 200 : 150);
    },

    upsertCmsItem(row: CmsItemRow): void {
      state.cmsItems[row.id] = row;
      persistDoc(COLLECTIONS.cmsItems, row.id, { ...row });
      invalidatePublicCacheByTag('cms');
    },

    deleteCmsItem(id: string): void {
      delete state.cmsItems[id];
      persistDoc(COLLECTIONS.cmsItems, id, null);
      invalidatePublicCacheByTag('cms');
    },

    clearAllCmsItems(): void {
      for (const id of Object.keys(state.cmsItems)) {
        persistDoc(COLLECTIONS.cmsItems, id, null);
      }
      state.cmsItems = {};
      invalidatePublicCacheByTag('cms');
    },

    // -- shop products ------------------------------------------------------

    listShopProducts(includePrivate: boolean): ShopProductRow[] {
      seedShopProductsIfNeeded();
      const all = Object.values(state.shopProducts);
      const filtered = includePrivate
        ? all
        : all.filter((r) => r.is_public === 1);
      filtered.sort(
        (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
      );
      return filtered.slice(0, 200);
    },

    upsertShopProduct(row: ShopProductRow): void {
      state.sessionMeta.shop_seeded = 1;
      state.shopProducts[row.id] = row;
      persistDoc(COLLECTIONS.shopProducts, row.id, { ...row });
      saveSessionMeta('shop_seeded');
      invalidatePublicCacheByTag('shop');
    },

    deleteShopProduct(id: string): void {
      state.sessionMeta.shop_seeded = 1;
      delete state.shopProducts[id];
      persistDoc(COLLECTIONS.shopProducts, id, null);
      saveSessionMeta('shop_seeded');
      invalidatePublicCacheByTag('shop');
    },

    resetShopProducts(): void {
      for (const id of Object.keys(state.shopProducts)) {
        persistDoc(COLLECTIONS.shopProducts, id, null);
      }
      state.shopProducts = {};
      const nowIso = new Date().toISOString();
      for (const p of seedProducts) {
        state.shopProducts[p.id] = {
          id: p.id,
          is_public: p.isPublic ? 1 : 0,
          sort_order: p.sortOrder,
          stock_count: p.stockCount,
          payload_json: JSON.stringify(p),
          updated_at: nowIso,
        };
        persistDoc(COLLECTIONS.shopProducts, p.id, {
          ...state.shopProducts[p.id],
        });
      }
      state.sessionMeta.shop_seeded = 1;
      saveSessionMeta('shop_seeded');
      invalidatePublicCacheByTag('shop');
    },

    // -- orders -------------------------------------------------------------

    placeShopOrder(input: PlaceShopOrderInput): OrderResult {
      seedShopProductsIfNeeded();
      const built = deps.buildAndVerifyServerOrder(
        input as never,
        (id) => {
          const row = state.shopProducts[id];
          return row ? rowToShopProduct(row) : null;
        },
        undefined,
        (code) => {
          const norm = code.trim().toUpperCase();
          return (
            Object.values(state.shopCoupons ?? {}).find(
              (c) => c.code.trim().toUpperCase() === norm
            ) ?? null
          );
        }
      );
      if (!built.ok) {
        return {
          ok: false,
          status: built.status,
          error: built.error,
        };
      }

      const nowIso = built.order.createdAt;
      const orderRow: ShopOrderRow = {
        id: built.order.id,
        order_code: built.order.orderCode,
        status: built.order.status,
        phone_digits: String(input.phoneDigits ?? ''),
        payload_json: JSON.stringify(built.order),
        created_at: nowIso,
        updated_at: nowIso,
      };

      // Validate Firestore document size BEFORE mutating stock or order state.
      if (!withinDocLimit(orderRow)) {
        return {
          ok: false,
          status: 413,
          error: 'Order payload exceeds storage size limit.',
        };
      }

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
        persistDoc(COLLECTIONS.shopProducts, row.id, {
          ...state.shopProducts[row.id],
        });
      }

      if (built.appliedCouponId && state.shopCoupons?.[built.appliedCouponId]) {
        const existingCoupon = state.shopCoupons[built.appliedCouponId];
        const nextCoupon: ShopCouponStoredRecord = {
          ...existingCoupon,
          usedCount: (Number(existingCoupon.usedCount) || 0) + 1,
          updatedAt: nowIso,
        };
        state.shopCoupons[built.appliedCouponId] = nextCoupon;
        persistDoc(COLLECTIONS.shopCoupons, built.appliedCouponId, { ...nextCoupon });
      }

      state.shopOrders[built.order.id] = orderRow;
      persistDoc(COLLECTIONS.shopOrders, built.order.id, {
        ...state.shopOrders[built.order.id],
      });

      return { ok: true, order: built.order };
    },

    /**
     * Atomic multi-instance order placement using a Firestore transaction so
     * concurrent orders across serverless instances can never oversell stock.
     */
    async placeShopOrderTransactional(
      input: PlaceShopOrderInput
    ): Promise<OrderResult> {
      seedShopProductsIfNeeded();
      if (!docStore.runTransaction) {
        return adapter.placeShopOrder(input);
      }

      if (queue.pendingWrites > 0) {
        await queue.flush();
      }

      const uniqueProductIds = Array.from(
        new Set(
          (Array.isArray(input.items) ? input.items : [])
            .map((it) => (typeof it?.productId === 'string' ? it.productId.trim() : ''))
            .filter(Boolean)
        )
      );

      const couponNorm =
        typeof input.couponCode === 'string' ? input.couponCode.trim().toUpperCase() : '';
      const candidateCoupon = couponNorm
        ? Object.values(state.shopCoupons ?? {}).find(
            (c) => c.code.trim().toUpperCase() === couponNorm
          )
        : undefined;

      let committedProducts: Record<string, ShopProductRow> = {};
      let committedOrderRow: ShopOrderRow | null = null;
      let committedCoupon: ShopCouponStoredRecord | null = null;

      const result = await docStore.runTransaction<OrderResult>(async (tx) => {
        const freshRows: Record<string, ShopProductRow> = {};
        for (const pid of uniqueProductIds) {
          const doc = await tx.getDoc(COLLECTIONS.shopProducts, pid);
          if (doc) {
            freshRows[pid] = doc as unknown as ShopProductRow;
          }
        }
        let freshCoupon: ShopCouponStoredRecord | null = null;
        if (candidateCoupon) {
          const cDoc = await tx.getDoc(COLLECTIONS.shopCoupons, candidateCoupon.id);
          if (cDoc) {
            freshCoupon = cDoc as unknown as ShopCouponStoredRecord;
          }
        }

        const built = deps.buildAndVerifyServerOrder(
          input as never,
          (id) => {
            const row = freshRows[id];
            return row ? rowToShopProduct(row) : null;
          },
          undefined,
          (code) => {
            if (!freshCoupon) return null;
            return freshCoupon.code.trim().toUpperCase() === code.trim().toUpperCase()
              ? freshCoupon
              : null;
          }
        );
        if (!built.ok) {
          return { ok: false, status: built.status, error: built.error };
        }

        const nowIso = built.order.createdAt;
        const orderRow: ShopOrderRow = {
          id: built.order.id,
          order_code: built.order.orderCode,
          status: built.order.status,
          phone_digits: String(input.phoneDigits ?? ''),
          payload_json: JSON.stringify(built.order),
          created_at: nowIso,
          updated_at: nowIso,
        };

        if (!withinDocLimit(orderRow)) {
          return {
            ok: false,
            status: 413,
            error: 'Order payload exceeds storage size limit.',
          };
        }

        const nextProducts: Record<string, ShopProductRow> = {};
        for (const qtyChange of built.stockDeductions) {
          const row = freshRows[qtyChange.productId];
          if (!row) continue;
          const parsed = rowToShopProduct(row);
          parsed.stockCount = Math.max(0, parsed.stockCount - qtyChange.qty);
          parsed.updatedAt = nowIso;
          const updatedRow: ShopProductRow = {
            ...row,
            stock_count: parsed.stockCount,
            payload_json: JSON.stringify(parsed),
            updated_at: nowIso,
          };
          nextProducts[row.id] = updatedRow;
          tx.setDoc(COLLECTIONS.shopProducts, row.id, { ...updatedRow });
        }

        if (built.appliedCouponId && freshCoupon && freshCoupon.id === built.appliedCouponId) {
          const nextCoupon: ShopCouponStoredRecord = {
            ...freshCoupon,
            usedCount: (Number(freshCoupon.usedCount) || 0) + 1,
            updatedAt: nowIso,
          };
          committedCoupon = nextCoupon;
          tx.setDoc(COLLECTIONS.shopCoupons, nextCoupon.id, { ...nextCoupon });
        }

        tx.setDoc(COLLECTIONS.shopOrders, built.order.id, { ...orderRow });
        committedProducts = nextProducts;
        committedOrderRow = orderRow;
        return { ok: true, order: built.order };
      });

      if (result.ok && committedOrderRow) {
        for (const [pid, prow] of Object.entries(committedProducts)) {
          state.shopProducts[pid] = prow;
        }
        if (committedCoupon) {
          const c = committedCoupon as ShopCouponStoredRecord;
          if (!state.shopCoupons) state.shopCoupons = {};
          state.shopCoupons[c.id] = c;
        }
        state.shopOrders[result.order.id] = committedOrderRow;
      }

      return result;
    },

    listShopOrders(): ShopOrderRow[] {
      const all = Object.values(state.shopOrders);
      all.sort((a, b) => b.created_at.localeCompare(a.created_at));
      return all.slice(0, 300);
    },

    findShopOrderForTracking(
      orderCode: string,
      phoneSuffix: string
    ): Record<string, unknown> | null {
      const normCode = orderCode.trim().toUpperCase();
      for (const row of Object.values(state.shopOrders)) {
        if (row.order_code.toUpperCase() === normCode) {
          if (row.phone_digits.endsWith(phoneSuffix)) {
            return JSON.parse(row.payload_json) as Record<string, unknown>;
          }
          return null;
        }
      }
      return null;
    },

    updateShopOrderStatus(
      id: string,
      status: string,
      adminNote: string,
      restoreStockOnCancel: boolean,
      paymentStatus?: string,
      trackingCode?: string
    ): { ok: true; order: DecodedOrder } | { ok: false; status: number; error: string } {
      const row = state.shopOrders[id];
      if (!row) {
        return { ok: false, status: 404, error: 'Order not found.' };
      }
      const order = JSON.parse(row.payload_json) as Record<string, unknown> & {
        status: string;
        items: Array<{ productId: string; quantity: number }>;
        adminNote?: string;
        trackingCode?: string;
        paymentStatus?: string;
        invoiceNumber?: string;
        invoiceIssuedAt?: string;
        orderCode: string;
        updatedAt: string;
      };
      if (order.status === 'delivered' && status === 'cancelled') {
        return {
          ok: false,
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
          const prodRow = state.shopProducts[item.productId];
          if (!prodRow) continue;
          const prod = rowToShopProduct(prodRow);
          prod.stockCount += item.quantity;
          prod.updatedAt = nowIso;
          state.shopProducts[prod.id] = {
            ...prodRow,
            stock_count: prod.stockCount,
            payload_json: JSON.stringify(prod),
            updated_at: nowIso,
          };
          persistDoc(COLLECTIONS.shopProducts, prod.id, {
            ...state.shopProducts[prod.id],
          });
        }
      }
      order.status = status;
      order.adminNote = adminNote;
      if (trackingCode !== undefined) {
        order.trackingCode = trackingCode;
      }
      if (paymentStatus) {
        order.paymentStatus = paymentStatus;
        if (paymentStatus === 'verified') {
          if (!order.invoiceNumber) {
            order.invoiceNumber = order.orderCode.replace(/^PV-/, 'INV-');
          }
          if (!order.invoiceIssuedAt) order.invoiceIssuedAt = nowIso;
        }
      }
      order.updatedAt = nowIso;
      state.shopOrders[id] = {
        ...row,
        status,
        payload_json: JSON.stringify(order),
        updated_at: nowIso,
      };
      persistDoc(COLLECTIONS.shopOrders, id, { ...state.shopOrders[id] });
      return { ok: true, order };
    },

    submitOrderPaymentProof(
      orderCode: string,
      phoneSuffix: string,
      paymentRef?: string,
      receiptImageDataUrl?: string,
      options?: { skipPhoneCheck?: boolean }
    ): { ok: true; order: DecodedOrder } | { ok: false; status: number; error: string } {
      const normCode = orderCode.trim().toUpperCase();
      for (const [id, row] of Object.entries(state.shopOrders)) {
        if (row.order_code.toUpperCase() !== normCode) continue;
        if (!options?.skipPhoneCheck && !row.phone_digits.endsWith(phoneSuffix)) {
          return {
            ok: false,
            status: 403,
            error: 'Phone verification failed for this order.',
          };
        }
        const order = JSON.parse(row.payload_json) as Record<string, unknown> & {
          paymentRef?: string;
          receiptImageDataUrl?: string;
          paymentSubmittedAt?: string;
          paymentStatus?: string;
          invoiceNumber?: string;
          orderCode: string;
          updatedAt: string;
        };
        const nowIso = new Date().toISOString();
        const nextOrder = {
          ...order,
          ...(paymentRef ? { paymentRef } : {}),
          ...(receiptImageDataUrl ? { receiptImageDataUrl } : {}),
          paymentSubmittedAt: nowIso,
          paymentStatus:
            order.paymentStatus === 'verified' ? 'verified' : 'submitted',
          invoiceNumber:
            order.invoiceNumber || order.orderCode.replace(/^PV-/, 'INV-'),
          updatedAt: nowIso,
        };
        const nextRow: ShopOrderRow = {
          ...row,
          payload_json: JSON.stringify(nextOrder),
          updated_at: nowIso,
        };
        // Check Firestore single-document limit BEFORE mutating state or persisting.
        if (!withinDocLimit(nextRow)) {
          return {
            ok: false,
            status: 413,
            error:
              'The attached receipt image makes this order too large to store. Please upload a smaller image.',
          };
        }
        state.shopOrders[id] = nextRow;
        persistDoc(COLLECTIONS.shopOrders, id, { ...nextRow });
        return { ok: true, order: nextOrder };
      }
      return { ok: false, status: 404, error: 'No matching order was found.' };
    },

    appendOrderMessage(opts: {
      idOrCode: string;
      sender: 'customer' | 'admin';
      senderName: string;
      body: string;
      verifyPhoneSuffix?: string;
    }): { ok: true; order: DecodedOrder } | { ok: false; status: number; error: string } {
      const target = opts.idOrCode.trim();
      const targetUpper = target.toUpperCase();
      for (const [id, row] of Object.entries(state.shopOrders)) {
        if (id !== target && row.order_code.toUpperCase() !== targetUpper) {
          continue;
        }
        if (
          opts.verifyPhoneSuffix &&
          !row.phone_digits.endsWith(opts.verifyPhoneSuffix)
        ) {
          return {
            ok: false,
            status: 403,
            error: 'Phone verification failed for this order.',
          };
        }
        const order = JSON.parse(row.payload_json) as Record<string, unknown> & {
          messages?: Array<Record<string, unknown>>;
          orderCode: string;
          updatedAt: string;
        };
        const nowIso = new Date().toISOString();
        const messages = Array.isArray(order.messages) ? [...order.messages] : [];
        messages.push({
          id: `msg-${Date.now().toString(36)}-${crypto
            .randomBytes(2)
            .toString('hex')}`,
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
        persistDoc(COLLECTIONS.shopOrders, id, { ...state.shopOrders[id] });
        return { ok: true, order };
      }
      return { ok: false, status: 404, error: 'Order not found.' };
    },

    recordOrderEmailDelivery(
      idOrCode: string,
      delivery: Record<string, unknown>
    ): DecodedOrder | null {
      const target = idOrCode.trim();
      const targetUpper = target.toUpperCase();
      for (const [id, row] of Object.entries(state.shopOrders)) {
        if (id !== target && row.order_code.toUpperCase() !== targetUpper) {
          continue;
        }
        try {
          const order = JSON.parse(row.payload_json) as Record<string, unknown>;
          const nowIso = new Date().toISOString();
          const nextOrder = {
            ...order,
            emailDelivery: delivery,
          };
          const nextRow: ShopOrderRow = {
            ...row,
            payload_json: JSON.stringify(nextOrder),
            updated_at: nowIso,
          };
          if (!withinDocLimit(nextRow)) {
            return nextOrder;
          }
          state.shopOrders[id] = nextRow;
          persistDoc(COLLECTIONS.shopOrders, id, { ...nextRow });
          return nextOrder;
        } catch {
          return null;
        }
      }
      return null;
    },

    deleteShopOrder(id: string): void {
      delete state.shopOrders[id];
      persistDoc(COLLECTIONS.shopOrders, id, null);
    },

    // -- notifications ------------------------------------------------------

    getAdminNotificationConfig(): AdminNotificationConfig | null {
      return (state.adminNotifyConfig as AdminNotificationConfig | null) ?? null;
    },

    setAdminNotificationConfig(cfg: AdminNotificationConfig): void {
      state.adminNotifyConfig = cfg;
      persistDoc(COLLECTIONS.adminNotifyConfig, 'main', { ...cfg });
    },

    // -- guestbook ----------------------------------------------------------

    listGuestbookEntries(filter: {
      status?: GuestbookStoredRecord['status'];
    }): GuestbookStoredRecord[] {
      const normalized = Object.entries(state.guestbook ?? {})
        .map(([id, raw]) => normalizeGuestbookRecord(raw, id))
        .filter((entry): entry is GuestbookStoredRecord => entry !== null);
      const scoped = filter.status
        ? normalized.filter((entry) => entry.status === filter.status)
        : normalized;
      return scoped
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },

    createGuestbookEntry(entry: GuestbookStoredRecord): void {
      state.guestbook[entry.id] = entry;
      persistDoc(COLLECTIONS.guestbook, entry.id, { ...entry });
    },

    updateGuestbookEntry(
      id: string,
      patch: Partial<
        Pick<
          GuestbookStoredRecord,
          'status' | 'adminReply' | 'repliedAt' | 'moderationNote' | 'updatedAt'
        >
      >
    ): GuestbookStoredRecord | null {
      const existing = normalizeGuestbookRecord(state.guestbook[id], id);
      if (!existing) return null;
      const updated = { ...existing, ...patch };
      state.guestbook[id] = updated;
      persistDoc(COLLECTIONS.guestbook, id, { ...updated });
      return updated;
    },

    deleteGuestbookEntry(id: string): void {
      delete state.guestbook[id];
      persistDoc(COLLECTIONS.guestbook, id, null);
    },

    // -- shop reviews -------------------------------------------------------

    listShopReviews(filter?: {
      productId?: string;
      status?: ShopReviewStoredRecord['status'];
    }): ShopReviewStoredRecord[] {
      const all = Object.values(state.shopReviews ?? {});
      const scoped = all.filter((rev) => {
        if (filter?.productId && rev.productId !== filter.productId) return false;
        if (filter?.status && rev.status !== filter.status) return false;
        return true;
      });
      return scoped
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },

    createShopReview(entry: ShopReviewStoredRecord): void {
      if (!state.shopReviews) state.shopReviews = {};
      state.shopReviews[entry.id] = entry;
      persistDoc(COLLECTIONS.shopReviews, entry.id, { ...entry });
    },

    updateShopReview(
      id: string,
      patch: Partial<
        Pick<
          ShopReviewStoredRecord,
          'status' | 'adminReply' | 'repliedAt' | 'rating' | 'title' | 'comment' | 'verifiedPurchase' | 'updatedAt'
        >
      >
    ): ShopReviewStoredRecord | null {
      const existing = state.shopReviews?.[id];
      if (!existing) return null;
      const updated = { ...existing, ...patch };
      state.shopReviews[id] = updated;
      persistDoc(COLLECTIONS.shopReviews, id, { ...updated });
      return updated;
    },

    deleteShopReview(id: string): void {
      if (state.shopReviews) {
        delete state.shopReviews[id];
      }
      persistDoc(COLLECTIONS.shopReviews, id, null);
    },

    // -- contact messages ---------------------------------------------------

    listContactMessages(filter?: {
      status?: ContactMessageStoredRecord['status'];
    }): ContactMessageStoredRecord[] {
      const all = Object.values(state.contactMessages ?? {});
      const scoped = filter?.status
        ? all.filter((entry) => entry.status === filter.status)
        : all;
      return scoped
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },

    getContactMessage(id: string): ContactMessageStoredRecord | null {
      return state.contactMessages?.[id] ?? null;
    },

    createContactMessage(entry: ContactMessageStoredRecord): void {
      if (!state.contactMessages) state.contactMessages = {};
      state.contactMessages[entry.id] = entry;
      persistDoc(COLLECTIONS.contactMessages, entry.id, { ...entry });
    },

    updateContactMessage(
      id: string,
      patch: Partial<
        Pick<
          ContactMessageStoredRecord,
          | 'status'
          | 'replies'
          | 'adminEmailSent'
          | 'autoReplyEmailSent'
          | 'updatedAt'
        >
      >
    ): ContactMessageStoredRecord | null {
      const existing = state.contactMessages?.[id];
      if (!existing) return null;
      const updated = { ...existing, ...patch };
      state.contactMessages[id] = updated;
      persistDoc(COLLECTIONS.contactMessages, id, { ...updated });
      return updated;
    },

    deleteContactMessage(id: string): void {
      if (state.contactMessages) {
        delete state.contactMessages[id];
      }
      persistDoc(COLLECTIONS.contactMessages, id, null);
    },

    // -- shop customers -----------------------------------------------------

    listShopCustomers(): ShopCustomerStoredRecord[] {
      return Object.values(state.shopCustomers ?? {})
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },

    getShopCustomerById(id: string): ShopCustomerStoredRecord | null {
      return state.shopCustomers?.[id] ?? null;
    },

    getShopCustomerByEmail(normalizedEmail: string): ShopCustomerStoredRecord | null {
      const norm = normalizedEmail.trim().toLowerCase();
      return (
        Object.values(state.shopCustomers ?? {}).find(
          (c) => c.normalizedEmail === norm
        ) ?? null
      );
    },

    createShopCustomer(customer: ShopCustomerStoredRecord): void {
      if (!state.shopCustomers) state.shopCustomers = {};
      state.shopCustomers[customer.id] = customer;
      persistDoc(COLLECTIONS.shopCustomers, customer.id, { ...customer });
    },

    updateShopCustomer(
      id: string,
      patch: Partial<ShopCustomerStoredRecord>
    ): ShopCustomerStoredRecord | null {
      const existing = state.shopCustomers?.[id];
      if (!existing) return null;
      const updated: ShopCustomerStoredRecord = { ...existing, ...patch };
      state.shopCustomers[id] = updated;
      persistDoc(COLLECTIONS.shopCustomers, id, { ...updated });
      return updated;
    },

    // -- shop coupons -------------------------------------------------------

    listShopCoupons(): ShopCouponStoredRecord[] {
      return Object.values(state.shopCoupons ?? {})
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },

    getShopCouponByCode(normalizedCode: string): ShopCouponStoredRecord | null {
      const norm = normalizedCode.trim().toUpperCase();
      return (
        Object.values(state.shopCoupons ?? {}).find(
          (c) => c.code.trim().toUpperCase() === norm
        ) ?? null
      );
    },

    upsertShopCoupon(coupon: ShopCouponStoredRecord): void {
      if (!state.shopCoupons) state.shopCoupons = {};
      state.shopCoupons[coupon.id] = coupon;
      persistDoc(COLLECTIONS.shopCoupons, coupon.id, { ...coupon });
    },

    deleteShopCoupon(id: string): void {
      if (state.shopCoupons) {
        delete state.shopCoupons[id];
      }
      persistDoc(COLLECTIONS.shopCoupons, id, null);
    },

    // -- blog posts & threaded comments ------------------------------------

    listBlogPosts(includeHidden = false): BlogPostStoredRecord[] {
      const items = Object.values(state.blogPosts ?? {}).filter(
        (p) => includeHidden || p.isPublic
      );
      return items.slice().sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.publishedAt.localeCompare(a.publishedAt);
      });
    },

    getBlogPost(idOrSlug: string): BlogPostStoredRecord | null {
      const key = idOrSlug.trim();
      if (!key) return null;
      if (state.blogPosts?.[key]) return state.blogPosts[key];
      const lower = key.toLowerCase();
      return (
        Object.values(state.blogPosts ?? {}).find(
          (p) => p.slug.toLowerCase() === lower
        ) ?? null
      );
    },

    upsertBlogPost(post: BlogPostStoredRecord): void {
      if (!state.blogPosts) state.blogPosts = {};
      state.blogPosts[post.id] = post;
      persistDoc(COLLECTIONS.blogPosts, post.id, { ...post });
      invalidatePublicCacheByTag('blog');
    },

    deleteBlogPost(id: string): void {
      if (state.blogPosts) {
        delete state.blogPosts[id];
      }
      persistDoc(COLLECTIONS.blogPosts, id, null);
      // Cascade-delete comments belonging to this post
      for (const [cid, c] of Object.entries(state.blogComments ?? {})) {
        if (c.postId === id) {
          delete state.blogComments[cid];
          persistDoc(COLLECTIONS.blogComments, cid, null);
        }
      }
      invalidatePublicCacheByTag('blog');
    },

    listBlogComments(filter?: {
      postId?: string;
      status?: BlogCommentStoredRecord['status'];
    }): BlogCommentStoredRecord[] {
      let items = Object.values(state.blogComments ?? {});
      if (filter?.postId) {
        items = items.filter((c) => c.postId === filter.postId);
      }
      if (filter?.status) {
        items = items.filter((c) => c.status === filter.status);
      }
      return items
        .slice()
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    },

    getBlogComment(id: string): BlogCommentStoredRecord | null {
      return state.blogComments?.[id] ?? null;
    },

    createBlogComment(comment: BlogCommentStoredRecord): void {
      if (!state.blogComments) state.blogComments = {};
      state.blogComments[comment.id] = comment;
      persistDoc(COLLECTIONS.blogComments, comment.id, { ...comment });
    },

    updateBlogComment(
      id: string,
      patch: Partial<
        Pick<
          BlogCommentStoredRecord,
          'status' | 'moderationNote' | 'body' | 'updatedAt'
        >
      >
    ): BlogCommentStoredRecord | null {
      const existing = state.blogComments?.[id];
      if (!existing) return null;
      const updated: BlogCommentStoredRecord = { ...existing, ...patch };
      state.blogComments[id] = updated;
      persistDoc(COLLECTIONS.blogComments, id, { ...updated });
      return updated;
    },

    deleteBlogComment(id: string): void {
      if (state.blogComments) {
        delete state.blogComments[id];
      }
      persistDoc(COLLECTIONS.blogComments, id, null);
    },
  };

  registerTrafficSessionSecretProvider(() => adapter.getSessionSecret());
  registerTrafficPolicyPersistence({
    savePolicy: async (policy) => {
      state.sessionMeta['traffic_policy_v1'] = JSON.stringify(policy);
      saveSessionMeta('traffic_policy_v1');
      const flushRes = await queue.flush();
      return {
        ok: flushRes.ok,
        ...(flushRes.failures.length > 0
          ? { error: flushRes.failures.join('; ') }
          : {}),
      };
    },
  });
  registerModelCatalogPersistence({
    saveMeta: async (meta) => {
      state.sessionMeta['model_catalog_meta_v1'] = JSON.stringify(meta);
      saveSessionMeta('model_catalog_meta_v1');
      const flushRes = await queue.flush();
      return {
        ok: flushRes.ok,
        ...(flushRes.failures.length > 0
          ? { error: flushRes.failures.join('; ') }
          : {}),
      };
    },
  });

  return adapter;
}
