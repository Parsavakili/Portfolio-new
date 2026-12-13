import type {
  CartItem,
  ShopOrder,
  ShopProduct,
  TrackedOrderSummary,
} from './shopTypes';
import { makeCartKey } from './shopLogic';

/**
 * Idempotently upsert a product into the catalog list and keep deterministic sortOrder.
 * If `isAdmin` is false and the incoming product is not public, removes it from the public list.
 */
export function mergeUpsertedProduct(
  products: ShopProduct[],
  incoming: ShopProduct,
  isAdmin = false
): ShopProduct[] {
  if (!isAdmin && !incoming.isPublic) {
    return removeProductById(products, incoming.id);
  }
  const exists = products.some((p) => p.id === incoming.id);
  const next = exists
    ? products.map((p) => (p.id === incoming.id ? incoming : p))
    : [...products, incoming];
  next.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  return next;
}

/**
 * Idempotently remove a product by ID. Returns the same array reference if absent.
 */
export function removeProductById(
  products: ShopProduct[],
  productId: string
): ShopProduct[] {
  if (!products.some((p) => p.id === productId)) return products;
  return products.filter((p) => p.id !== productId);
}

/**
 * Reconciles the shopping cart against the latest live product catalog:
 * - Removes items whose product was deleted, made private, or dropped to 0 stock.
 * - Falls back a deleted variantId to the product's first remaining variant (or undefined).
 * - Merges duplicate cart lines if two removed variants collapse onto the same fallback.
 * - Clamps total quantity per product across variants so cart never exceeds live stock.
 */
export function reconcileCartWithProducts(
  cart: CartItem[],
  products: ShopProduct[]
): { cart: CartItem[]; changed: boolean } {
  if (cart.length === 0) return { cart, changed: false };

  const productById = new Map<string, ShopProduct>();
  for (const product of products) {
    productById.set(product.id, product);
  }

  const remainingByProduct = new Map<string, number>();
  const mergedByKey = new Map<string, CartItem>();
  const orderedKeys: string[] = [];

  for (const item of cart) {
    const product = productById.get(item.productId);
    if (!product || !product.isPublic || product.stockCount <= 0) {
      continue;
    }

    const available =
      remainingByProduct.get(product.id) ?? Math.max(0, Math.floor(product.stockCount));
    if (available <= 0) continue;

    let resolvedVariantId = item.variantId;
    if (product.variants.length > 0) {
      const hasVariant =
        Boolean(resolvedVariantId) &&
        product.variants.some((v) => v.id === resolvedVariantId);
      if (!hasVariant) {
        resolvedVariantId = product.variants[0].id;
      }
    } else {
      resolvedVariantId = undefined;
    }

    const desiredQty = Math.max(1, Math.min(50, Math.floor(item.quantity)));
    const grantedQty = Math.min(desiredQty, available);
    if (grantedQty <= 0) continue;

    remainingByProduct.set(product.id, available - grantedQty);

    const key = makeCartKey(product.id, resolvedVariantId);
    const existing = mergedByKey.get(key);
    if (existing) {
      mergedByKey.set(key, {
        ...existing,
        quantity: existing.quantity + grantedQty,
      });
    } else {
      orderedKeys.push(key);
      mergedByKey.set(key, {
        productId: product.id,
        ...(resolvedVariantId !== undefined ? { variantId: resolvedVariantId } : {}),
        quantity: grantedQty,
      });
    }
  }

  const nextCart = orderedKeys.map((k) => mergedByKey.get(k)!);
  const changed =
    nextCart.length !== cart.length ||
    nextCart.some((nextItem, idx) => {
      const prev = cart[idx];
      return (
        !prev ||
        prev.productId !== nextItem.productId ||
        (prev.variantId ?? '') !== (nextItem.variantId ?? '') ||
        prev.quantity !== nextItem.quantity
      );
    });

  return { cart: changed ? nextCart : cart, changed };
}

/**
 * Idempotently merge a created or updated order into the admin orders list,
 * sorted newest createdAt first without ever introducing duplicates.
 */
export function mergeOrderIntoList(
  orders: ShopOrder[],
  incoming: ShopOrder
): ShopOrder[] {
  const exists = orders.some((o) => o.id === incoming.id);
  const next = exists
    ? orders.map((o) => (o.id === incoming.id ? incoming : o))
    : [incoming, ...orders];
  next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return next;
}

/**
 * Remove an order from the admin orders list by ID.
 */
export function removeOrderById(orders: ShopOrder[], orderId: string): ShopOrder[] {
  if (!orders.some((o) => o.id === orderId)) return orders;
  return orders.filter((o) => o.id !== orderId);
}

/**
 * Applies a live TrackedOrderSummary push onto an existing full ShopOrder (such as `lastOrder`)
 * without discarding private customer checkout fields (address/email/phone) already in memory.
 */
export function applySummaryToShopOrder(
  existing: ShopOrder | null,
  summary: TrackedOrderSummary
): ShopOrder | null {
  if (!existing) return null;
  if (existing.orderCode.toUpperCase() !== summary.orderCode.toUpperCase()) {
    return existing;
  }
  return {
    ...existing,
    status: summary.status,
    paymentStatus: summary.paymentStatus,
    paymentRef: summary.paymentRef,
    paymentSubmittedAt: summary.paymentSubmittedAt,
    receiptImageDataUrl: summary.receiptImageDataUrl,
    invoiceNumber: summary.invoiceNumber,
    invoiceIssuedAt: summary.invoiceIssuedAt,
    adminNote: summary.adminNote,
    messages: summary.messages ?? existing.messages,
    updatedAt: summary.updatedAt,
  };
}

/**
 * Converts a full ShopOrder into a TrackedOrderSummary (used when an admin also has the
 * same order open in the customer tracking drawer).
 */
export function shopOrderToTrackedSummary(order: ShopOrder): TrackedOrderSummary {
  return {
    orderCode: order.orderCode,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentRef: order.paymentRef,
    paymentSubmittedAt: order.paymentSubmittedAt,
    receiptImageDataUrl: order.receiptImageDataUrl,
    invoiceNumber: order.invoiceNumber,
    invoiceIssuedAt: order.invoiceIssuedAt,
    currency: order.currency,
    items: order.items,
    subtotalToman: order.subtotalToman,
    shippingToman: order.shippingToman,
    totalToman: order.totalToman,
    subtotalUsd: order.subtotalUsd,
    shippingUsd: order.shippingUsd,
    totalUsd: order.totalUsd,
    customerName: order.customerName,
    city: order.city,
    shippingMethod: order.shippingMethod,
    paymentMethod: order.paymentMethod,
    adminNote: order.adminNote,
    messages: order.messages,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/**
 * Always resolves the freshest live copy of the order being displayed inside OfficialInvoiceModal,
 * preferring the latest updated copy across admin `orders`, `lastOrder`, and `trackedOrder`.
 */
export function resolveLiveInvoiceOrder(
  invoiceOrder: ShopOrder | TrackedOrderSummary | null,
  orders: ShopOrder[],
  lastOrder: ShopOrder | null,
  trackedOrder: TrackedOrderSummary | null,
  drawerMode: string
): ShopOrder | TrackedOrderSummary | null {
  const targetCode = invoiceOrder?.orderCode?.toUpperCase();
  if (targetCode) {
    const candidates: Array<ShopOrder | TrackedOrderSummary> = [invoiceOrder!];
    const fromAdmin = orders.find((o) => o.orderCode.toUpperCase() === targetCode);
    if (fromAdmin) candidates.push(fromAdmin);
    if (lastOrder && lastOrder.orderCode.toUpperCase() === targetCode) {
      candidates.push(lastOrder);
    }
    if (trackedOrder && trackedOrder.orderCode.toUpperCase() === targetCode) {
      candidates.push(trackedOrder);
    }
    // Prefer newest updatedAt; on tie prefer full ShopOrder (which has address/phone)
    candidates.sort((a, b) => {
      const cmp = (b.updatedAt || '').localeCompare(a.updatedAt || '');
      if (cmp !== 0) return cmp;
      const aFull = 'address' in a ? 1 : 0;
      const bFull = 'address' in b ? 1 : 0;
      return bFull - aFull;
    });
    return candidates[0];
  }
  return drawerMode === 'track' && trackedOrder
    ? trackedOrder
    : lastOrder ?? trackedOrder;
}
