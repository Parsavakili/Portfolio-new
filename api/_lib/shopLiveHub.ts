import crypto from 'node:crypto';
import type { Response } from 'express';

export type LiveTicketScope = 'admin' | 'order';

export interface LiveTicketPayload {
  purpose: 'shop_live_sse';
  scope: LiveTicketScope;
  sub?: string;
  orderCode?: string;
  exp: number;
}

export interface LiveClient {
  id: string;
  res: Response;
  isAdmin: boolean;
  orderCodes: Set<string>;
  lifetimeTimer?: ReturnType<typeof setTimeout> | null;
}

export interface LiveVersionSnapshot {
  eventId: number;
  productsVersion: number;
  settingsVersion: number;
  ordersVersion: number;
  reviewsVersion: number;
  serverTime: string;
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signHmac(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

export function signShopLiveTicket(
  payload: Omit<LiveTicketPayload, 'purpose' | 'exp'>,
  secret: string,
  ttlMs = 120_000
): string {
  const full: LiveTicketPayload = {
    purpose: 'shop_live_sse',
    scope: payload.scope,
    ...(payload.sub ? { sub: payload.sub } : {}),
    ...(payload.orderCode ? { orderCode: payload.orderCode.toUpperCase() } : {}),
    exp: Date.now() + Math.max(10_000, ttlMs),
  };
  const encoded = encodeBase64Url(JSON.stringify(full));
  const sig = signHmac(encoded, secret);
  return `${encoded}.${sig}`;
}

export function verifyShopLiveTicket(
  token: string,
  secret: string,
  nowMs = Date.now()
): LiveTicketPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expected = signHmac(encoded, secret);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(decodeBase64Url(encoded)) as Partial<LiveTicketPayload>;
    if (parsed.purpose !== 'shop_live_sse') return null;
    if (parsed.scope !== 'admin' && parsed.scope !== 'order') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp <= nowMs) return null;
    if (parsed.scope === 'order' && (!parsed.orderCode || typeof parsed.orderCode !== 'string')) {
      return null;
    }
    return {
      purpose: 'shop_live_sse',
      scope: parsed.scope,
      ...(typeof parsed.sub === 'string' ? { sub: parsed.sub } : {}),
      ...(typeof parsed.orderCode === 'string'
        ? { orderCode: parsed.orderCode.toUpperCase() }
        : {}),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function formatSseFrame(eventName: string, data: unknown, eventId?: number): string {
  const lines: string[] = [];
  if (typeof eventId === 'number' && Number.isFinite(eventId)) {
    lines.push(`id: ${eventId}`);
  }
  lines.push(`event: ${eventName}`);
  lines.push(`data: ${JSON.stringify(data)}`);
  return `${lines.join('\n')}\n\n`;
}

export interface ShopLiveHub {
  getVersions: () => LiveVersionSnapshot;
  getClientCount: () => number;
  subscribe: (
    res: Response,
    options?: { isAdmin?: boolean; orderCodes?: string[]; maxLifetimeMs?: number }
  ) => () => void;
  broadcastProductUpserted: (product: { id: string; isPublic: boolean }) => void;
  broadcastProductDeleted: (productId: string) => void;
  broadcastProductsSynced: <T extends { isPublic: boolean }>(allProducts: T[]) => void;
  broadcastSettingsUpdated: (
    settings: unknown,
    paymentInstructions: unknown,
    updatedAt: string | null
  ) => void;
  broadcastOrderCreated: <TOrder extends { id: string; orderCode: string }>(
    order: TOrder
  ) => void;
  broadcastOrderUpdated: <
    TOrder extends { id: string; orderCode: string },
    TSummary
  >(
    order: TOrder,
    toTrackedSummary: (ord: TOrder) => TSummary
  ) => void;
  broadcastOrderDeleted: (orderId: string, orderCode?: string) => void;
  broadcastReviewUpdated: (productId: string, summary?: unknown) => void;
  closeAll: () => void;
}

export function createShopLiveHub(heartbeatMs = 25_000): ShopLiveHub {
  const clients = new Map<string, LiveClient>();
  let eventId = 0;
  let productsVersion = 1;
  let settingsVersion = 1;
  let ordersVersion = 1;
  let reviewsVersion = 1;
  let nextClientSeq = 1;

  const getVersions = (): LiveVersionSnapshot => ({
    eventId,
    productsVersion,
    settingsVersion,
    ordersVersion,
    reviewsVersion,
    serverTime: new Date().toISOString(),
  });

  const safeWrite = (client: LiveClient, chunk: string): void => {
    try {
      if (client.res.writableEnded || client.res.destroyed) {
        clients.delete(client.id);
        return;
      }
      client.res.write(chunk);
    } catch {
      clients.delete(client.id);
    }
  };

  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  const ensureHeartbeat = () => {
    if (heartbeatTimer || heartbeatMs <= 0) return;
    heartbeatTimer = setInterval(() => {
      if (clients.size === 0) {
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        return;
      }
      const ping = `: keepalive ${Date.now()}\n\n`;
      for (const client of clients.values()) {
        safeWrite(client, ping);
      }
    }, heartbeatMs);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }
  };

  const subscribe: ShopLiveHub['subscribe'] = (res, options) => {
    const id = `sse_${nextClientSeq++}`;
    const orderCodes = new Set(
      (options?.orderCodes ?? [])
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean)
    );
    const client: LiveClient = {
      id,
      res,
      isAdmin: Boolean(options?.isAdmin),
      orderCodes,
      lifetimeTimer: null,
    };
    clients.set(id, client);
    ensureHeartbeat();

    const isVercelServerless =
      Boolean(process.env.VERCEL) && process.env.RENDER_AI_ONLY !== 'true';

    // Send immediate handshake with server versions
    // On Vercel Serverless, tell EventSource to reconnect after 5s before 50s clean close
    safeWrite(client, isVercelServerless ? 'retry: 5000\n\n' : 'retry: 3000\n');
    safeWrite(
      client,
      formatSseFrame(
        'shop:connected',
        {
          ...getVersions(),
          scope: client.isAdmin
            ? 'admin'
            : client.orderCodes.size > 0
              ? 'order'
              : 'public',
        },
        eventId
      )
    );

    const cleanup = () => {
      if (client.lifetimeTimer) {
        clearTimeout(client.lifetimeTimer);
        client.lifetimeTimer = null;
      }
      clients.delete(id);
      if (clients.size === 0 && heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const maxLifetimeMs =
      options?.maxLifetimeMs !== undefined
        ? options.maxLifetimeMs
        : isVercelServerless
          ? 50_000
          : 0;

    if (maxLifetimeMs > 0) {
      client.lifetimeTimer = setTimeout(() => {
        cleanup();
        try {
          if (!res.writableEnded && !res.destroyed) {
            res.end();
          }
        } catch {
          // Ignore close errors
        }
      }, maxLifetimeMs);
      if (typeof client.lifetimeTimer.unref === 'function') {
        client.lifetimeTimer.unref();
      }
    }

    return cleanup;
  };

  const broadcastProductUpserted: ShopLiveHub['broadcastProductUpserted'] = (
    product
  ) => {
    eventId += 1;
    productsVersion += 1;
    const versions = getVersions();
    const adminFrame = formatSseFrame(
      'shop:product:upserted',
      { product, versions },
      eventId
    );
    const publicFrame = product.isPublic
      ? adminFrame
      : formatSseFrame(
          'shop:product:deleted',
          { productId: product.id, hiddenFromPublic: true, versions },
          eventId
        );

    for (const client of clients.values()) {
      safeWrite(client, client.isAdmin ? adminFrame : publicFrame);
    }
  };

  const broadcastProductDeleted: ShopLiveHub['broadcastProductDeleted'] = (
    productId
  ) => {
    eventId += 1;
    productsVersion += 1;
    const frame = formatSseFrame(
      'shop:product:deleted',
      { productId, versions: getVersions() },
      eventId
    );
    for (const client of clients.values()) {
      safeWrite(client, frame);
    }
  };

  const broadcastProductsSynced: ShopLiveHub['broadcastProductsSynced'] = (
    allProducts
  ) => {
    eventId += 1;
    productsVersion += 1;
    const versions = getVersions();
    const publicProducts = allProducts.filter((p) => p.isPublic);
    const adminFrame = formatSseFrame(
      'shop:products:synced',
      { products: allProducts, versions },
      eventId
    );
    const publicFrame = formatSseFrame(
      'shop:products:synced',
      { products: publicProducts, versions },
      eventId
    );
    for (const client of clients.values()) {
      safeWrite(client, client.isAdmin ? adminFrame : publicFrame);
    }
  };

  const broadcastSettingsUpdated: ShopLiveHub['broadcastSettingsUpdated'] = (
    settings,
    paymentInstructions,
    updatedAt
  ) => {
    eventId += 1;
    settingsVersion += 1;
    const frame = formatSseFrame(
      'shop:settings:updated',
      {
        settings,
        paymentInstructions,
        updatedAt,
        versions: getVersions(),
      },
      eventId
    );
    for (const client of clients.values()) {
      safeWrite(client, frame);
    }
  };

  const broadcastOrderCreated: ShopLiveHub['broadcastOrderCreated'] = (order) => {
    eventId += 1;
    ordersVersion += 1;
    const frame = formatSseFrame(
      'shop:order:created',
      { order, versions: getVersions() },
      eventId
    );
    for (const client of clients.values()) {
      if (client.isAdmin) {
        safeWrite(client, frame);
      }
    }
  };

  const broadcastOrderUpdated: ShopLiveHub['broadcastOrderUpdated'] = (
    order,
    toTrackedSummary
  ) => {
    eventId += 1;
    ordersVersion += 1;
    const versions = getVersions();
    const orderCodeUpper = order.orderCode.toUpperCase();
    const adminFrame = formatSseFrame(
      'shop:order:updated',
      { order, versions },
      eventId
    );
    let customerFrame: string | null = null;

    for (const client of clients.values()) {
      if (client.isAdmin) {
        safeWrite(client, adminFrame);
      } else if (client.orderCodes.has(orderCodeUpper)) {
        if (!customerFrame) {
          customerFrame = formatSseFrame(
            'shop:order:updated',
            { summary: toTrackedSummary(order), versions },
            eventId
          );
        }
        safeWrite(client, customerFrame);
      }
    }
  };

  const broadcastOrderDeleted: ShopLiveHub['broadcastOrderDeleted'] = (
    orderId,
    orderCode
  ) => {
    eventId += 1;
    ordersVersion += 1;
    const versions = getVersions();
    const orderCodeUpper = orderCode ? orderCode.toUpperCase() : '';
    const frame = formatSseFrame(
      'shop:order:deleted',
      { orderId, ...(orderCodeUpper ? { orderCode: orderCodeUpper } : {}), versions },
      eventId
    );
    for (const client of clients.values()) {
      if (client.isAdmin || (orderCodeUpper && client.orderCodes.has(orderCodeUpper))) {
        safeWrite(client, frame);
      }
    }
  };

  const broadcastReviewUpdated: ShopLiveHub['broadcastReviewUpdated'] = (
    productId,
    summary
  ) => {
    eventId += 1;
    reviewsVersion += 1;
    const frame = formatSseFrame(
      'shop:review:updated',
      { productId, ...(summary ? { summary } : {}), versions: getVersions() },
      eventId
    );
    for (const client of clients.values()) {
      safeWrite(client, frame);
    }
  };

  const closeAll = (): void => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    for (const client of clients.values()) {
      if (client.lifetimeTimer) {
        clearTimeout(client.lifetimeTimer);
        client.lifetimeTimer = null;
      }
      try {
        if (!client.res.writableEnded) {
          client.res.end();
        }
      } catch {
        // Ignore close errors
      }
    }
    clients.clear();
  };

  return {
    getVersions,
    getClientCount: () => clients.size,
    subscribe,
    broadcastProductUpserted,
    broadcastProductDeleted,
    broadcastProductsSynced,
    broadcastSettingsUpdated,
    broadcastOrderCreated,
    broadcastOrderUpdated,
    broadcastOrderDeleted,
    broadcastReviewUpdated,
    closeAll,
  };
}
