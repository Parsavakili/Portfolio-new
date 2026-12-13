import type {
  CartItem,
  ProductRatingSummary,
  ShopCurrency,
  ShopOrder,
  ShopPaymentInstructions,
  ShopProduct,
  TrackedOrderSummary,
} from './shopTypes';

export interface ShopRealtimeHandlers {
  getAuthContext: () => {
    isAdmin: boolean;
    sessionToken: string | null;
  };
  getOrderSubscriptionTargets: () => Array<{ orderCode: string; phone: string }>;
  onProductUpserted: (product: ShopProduct) => void;
  onProductDeleted: (productId: string) => void;
  onProductsSynced: (products: ShopProduct[]) => void;
  onSettingsUpdated: (
    settings: Record<string, unknown> | null,
    paymentInstructions: ShopPaymentInstructions | null,
    updatedAt: string | null
  ) => void;
  onOrderCreated: (order: ShopOrder) => void;
  onOrderUpdated: (order: ShopOrder) => void;
  onTrackedOrderUpdated: (summary: TrackedOrderSummary) => void;
  onOrderDeleted: (orderId: string, orderCode?: string) => void;
  onReviewUpdated: (productId: string, summary?: ProductRatingSummary) => void;
  onCrossTabCartSync: (cart: CartItem[]) => void;
  onCrossTabCurrencySync: (currency: ShopCurrency) => void;
  onReconnectResync: (reasons: {
    products: boolean;
    settings: boolean;
    orders: boolean;
    reviews?: boolean;
  }) => Promise<void>;
}

interface VersionPayload {
  eventId?: number;
  productsVersion?: number;
  settingsVersion?: number;
  ordersVersion?: number;
  reviewsVersion?: number;
}

type CrossTabMessage =
  | { type: 'cart:updated'; cart: CartItem[]; senderId: string }
  | { type: 'currency:updated'; currency: ShopCurrency; senderId: string };

const BROADCAST_CHANNEL_NAME = 'pv-shop-live-sync-v1';

export class ShopRealtimeClient {
  private readonly handlers: ShopRealtimeHandlers;
  private readonly tabId = `tab_${Math.random().toString(36).slice(2, 10)}`;
  private eventSource: EventSource | null = null;
  private channel: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private started = false;
  private disposed = false;
  private currentScopeKey = '';
  private connectSeq = 0;
  private hasConnectedOnce = false;
  private lastVersions = {
    productsVersion: 0,
    settingsVersion: 0,
    ordersVersion: 0,
    reviewsVersion: 0,
  };

  constructor(handlers: ShopRealtimeHandlers) {
    this.handlers = handlers;
  }

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    this.disposed = false;

    this.setupBroadcastChannel();
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('storage', this.handleStorageEvent);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    void this.ensureConnection(true);
  }

  /**
   * Call whenever admin auth changes or customer starts tracking/places an order
   * so the SSE stream upgrades its server-verified scope immediately.
   */
  refreshScope(): void {
    if (!this.started || this.disposed) return;
    const nextKey = this.computeScopeKey();
    if (nextKey === this.currentScopeKey && this.eventSource) {
      return;
    }
    void this.ensureConnection(true);
  }

  broadcastCart(cart: CartItem[]): void {
    if (!this.channel) return;
    try {
      const msg: CrossTabMessage = {
        type: 'cart:updated',
        cart,
        senderId: this.tabId,
      };
      this.channel.postMessage(msg);
    } catch {
      // Ignore BroadcastChannel postMessage failures
    }
  }

  broadcastCurrency(currency: ShopCurrency): void {
    if (!this.channel) return;
    try {
      const msg: CrossTabMessage = {
        type: 'currency:updated',
        currency,
        senderId: this.tabId,
      };
      this.channel.postMessage(msg);
    } catch {
      // Ignore BroadcastChannel postMessage failures
    }
  }

  dispose(): void {
    this.disposed = true;
    this.started = false;
    this.clearReconnectTimer();
    this.closeEventSource();
    if (this.channel) {
      try {
        this.channel.close();
      } catch {
        // Ignore
      }
      this.channel = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('storage', this.handleStorageEvent);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private computeScopeKey(): string {
    const auth = this.handlers.getAuthContext();
    const orders = this.handlers
      .getOrderSubscriptionTargets()
      .map((o) => `${o.orderCode.trim().toUpperCase()}:${o.phone.replace(/\D/g, '').slice(-4)}`)
      .filter((k) => !k.startsWith(':') && !k.endsWith(':'))
      .sort();
    return `${auth.isAdmin && auth.sessionToken ? 'admin' : 'public'}|${orders.join(',')}`;
  }

  private setupBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<CrossTabMessage>) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object' || msg.senderId === this.tabId) return;
        if (msg.type === 'cart:updated' && Array.isArray(msg.cart)) {
          this.handlers.onCrossTabCartSync(msg.cart);
        } else if (
          msg.type === 'currency:updated' &&
          (msg.currency === 'TOMAN' || msg.currency === 'USD')
        ) {
          this.handlers.onCrossTabCurrencySync(msg.currency);
        }
      };
    } catch {
      this.channel = null;
    }
  }

  private handleStorageEvent = (event: StorageEvent): void => {
    if (event.key === 'pv-shop-cart-v1' && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue) as unknown;
        if (Array.isArray(parsed)) {
          this.handlers.onCrossTabCartSync(parsed as CartItem[]);
        }
      } catch {
        // Ignore invalid storage payload
      }
    } else if (
      event.key === 'pv-shop-currency-v1' &&
      (event.newValue === 'TOMAN' || event.newValue === 'USD')
    ) {
      this.handlers.onCrossTabCurrencySync(event.newValue);
    }
  };

  private handleOnline = (): void => {
    if (this.disposed) return;
    void this.ensureConnection(true);
    void this.handlers.onReconnectResync({
      products: true,
      settings: true,
      orders: true,
      reviews: true,
    });
  };

  private handleVisibilityChange = (): void => {
    if (this.disposed || document.visibilityState !== 'visible') return;
    if (!this.eventSource || this.eventSource.readyState === EventSource.CLOSED) {
      void this.ensureConnection(true);
    }
    void this.checkServerVersionAndResync();
  };

  private async checkServerVersionAndResync(): Promise<void> {
    try {
      const res = await fetch('/api/shop/sync-state', { cache: 'no-store' });
      if (!res.ok) return;
      const versions = (await res.json()) as VersionPayload;
      const productsChanged =
        typeof versions.productsVersion === 'number' &&
        versions.productsVersion !== this.lastVersions.productsVersion;
      const settingsChanged =
        typeof versions.settingsVersion === 'number' &&
        versions.settingsVersion !== this.lastVersions.settingsVersion;
      const ordersChanged =
        typeof versions.ordersVersion === 'number' &&
        versions.ordersVersion !== this.lastVersions.ordersVersion;
      const reviewsChanged =
        typeof versions.reviewsVersion === 'number' &&
        versions.reviewsVersion !== this.lastVersions.reviewsVersion;

      this.recordVersions(versions);

      if (productsChanged || settingsChanged || ordersChanged || reviewsChanged) {
        await this.handlers.onReconnectResync({
          products: productsChanged,
          settings: settingsChanged,
          orders: ordersChanged,
          reviews: reviewsChanged,
        });
      }
    } catch {
      // Ignore transient network errors when waking tab
    }
  }

  private recordVersions(v?: VersionPayload): void {
    if (!v) return;
    if (typeof v.productsVersion === 'number') {
      this.lastVersions.productsVersion = v.productsVersion;
    }
    if (typeof v.settingsVersion === 'number') {
      this.lastVersions.settingsVersion = v.settingsVersion;
    }
    if (typeof v.ordersVersion === 'number') {
      this.lastVersions.ordersVersion = v.ordersVersion;
    }
    if (typeof v.reviewsVersion === 'number') {
      this.lastVersions.reviewsVersion = v.reviewsVersion;
    }
  }

  private async mintTickets(): Promise<string[]> {
    const tickets: string[] = [];
    const auth = this.handlers.getAuthContext();

    if (auth.isAdmin && auth.sessionToken) {
      try {
        const res = await fetch('/api/shop/events/ticket', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.sessionToken}`,
          },
          body: JSON.stringify({}),
        });
        if (res.ok) {
          const data = (await res.json()) as { ticket?: string };
          if (data.ticket) tickets.push(data.ticket);
        }
      } catch {
        // Fall back to public stream if ticket mint fails
      }
    }

    const targets = this.handlers.getOrderSubscriptionTargets();
    const seenCodes = new Set<string>();
    for (const target of targets) {
      const code = target.orderCode.trim().toUpperCase();
      const phone = target.phone.trim();
      if (!code || !phone || seenCodes.has(code)) continue;
      seenCodes.add(code);
      try {
        const res = await fetch('/api/shop/events/ticket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderCode: code, phone }),
        });
        if (res.ok) {
          const data = (await res.json()) as { ticket?: string };
          if (data.ticket) tickets.push(data.ticket);
        }
      } catch {
        // Ignore individual order ticket failure
      }
    }

    return tickets;
  }

  private async ensureConnection(forceReconnect: boolean): Promise<void> {
    if (this.disposed || typeof EventSource === 'undefined') return;
    const seq = ++this.connectSeq;
    const scopeKey = this.computeScopeKey();

    if (!forceReconnect && this.eventSource && this.currentScopeKey === scopeKey) {
      return;
    }

    this.clearReconnectTimer();
    this.closeEventSource();
    this.currentScopeKey = scopeKey;

    const tickets = await this.mintTickets();
    if (this.disposed || seq !== this.connectSeq) return;

    const params = new URLSearchParams();
    for (const ticket of tickets) {
      params.append('ticket', ticket);
    }
    const qs = params.toString();
    const url = qs ? `/api/shop/events?${qs}` : '/api/shop/events';

    try {
      const es = new EventSource(url);
      this.eventSource = es;

      es.addEventListener('shop:connected', (ev: Event) => {
        if (this.disposed || this.eventSource !== es) return;
        this.reconnectAttempt = 0;
        const payload = this.parseEvent<VersionPayload>(ev);
        const wasReconnect = this.hasConnectedOnce;
        const prev = { ...this.lastVersions };
        this.hasConnectedOnce = true;
        this.recordVersions(payload ?? undefined);

        if (wasReconnect && payload) {
          const productsChanged =
            typeof payload.productsVersion === 'number' &&
            payload.productsVersion !== prev.productsVersion;
          const settingsChanged =
            typeof payload.settingsVersion === 'number' &&
            payload.settingsVersion !== prev.settingsVersion;
          const ordersChanged =
            typeof payload.ordersVersion === 'number' &&
            payload.ordersVersion !== prev.ordersVersion;
          const reviewsChanged =
            typeof payload.reviewsVersion === 'number' &&
            payload.reviewsVersion !== prev.reviewsVersion;
          if (productsChanged || settingsChanged || ordersChanged || reviewsChanged) {
            void this.handlers.onReconnectResync({
              products: productsChanged,
              settings: settingsChanged,
              orders: ordersChanged,
              reviews: reviewsChanged,
            });
          }
        }
      });

      es.addEventListener('shop:product:upserted', (ev: Event) => {
        const data = this.parseEvent<{
          product?: ShopProduct;
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        if (data.product) {
          this.handlers.onProductUpserted(data.product);
        }
      });

      es.addEventListener('shop:product:deleted', (ev: Event) => {
        const data = this.parseEvent<{
          productId?: string;
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        if (data.productId) {
          this.handlers.onProductDeleted(data.productId);
        }
      });

      es.addEventListener('shop:products:synced', (ev: Event) => {
        const data = this.parseEvent<{
          products?: ShopProduct[];
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        if (Array.isArray(data.products)) {
          this.handlers.onProductsSynced(data.products);
        }
      });

      es.addEventListener('shop:settings:updated', (ev: Event) => {
        const data = this.parseEvent<{
          settings?: Record<string, unknown> | null;
          paymentInstructions?: ShopPaymentInstructions | null;
          updatedAt?: string | null;
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        this.handlers.onSettingsUpdated(
          data.settings ?? null,
          data.paymentInstructions ?? null,
          data.updatedAt ?? null
        );
      });

      es.addEventListener('shop:order:created', (ev: Event) => {
        const data = this.parseEvent<{
          order?: ShopOrder;
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        if (data.order) {
          this.handlers.onOrderCreated(data.order);
        }
      });

      es.addEventListener('shop:order:updated', (ev: Event) => {
        const data = this.parseEvent<{
          order?: ShopOrder;
          summary?: TrackedOrderSummary;
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        if (data.order) {
          this.handlers.onOrderUpdated(data.order);
        } else if (data.summary) {
          this.handlers.onTrackedOrderUpdated(data.summary);
        }
      });

      es.addEventListener('shop:order:deleted', (ev: Event) => {
        const data = this.parseEvent<{
          orderId?: string;
          orderCode?: string;
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        if (data.orderId) {
          this.handlers.onOrderDeleted(data.orderId, data.orderCode);
        }
      });

      es.addEventListener('shop:review:updated', (ev: Event) => {
        const data = this.parseEvent<{
          productId?: string;
          summary?: ProductRatingSummary;
          versions?: VersionPayload;
        }>(ev);
        if (!data) return;
        this.recordVersions(data.versions);
        if (data.productId) {
          this.handlers.onReviewUpdated(data.productId, data.summary);
        }
      });

      es.onerror = () => {
        if (this.disposed || this.eventSource !== es) return;
        this.closeEventSource();
        this.scheduleReconnect();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    const delays = [1500, 3000, 5000, 8000, 12000];
    const delay = delays[Math.min(this.reconnectAttempt, delays.length - 1)];
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.disposed) {
        void this.ensureConnection(true);
      }
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeEventSource(): void {
    if (!this.eventSource) return;
    try {
      this.eventSource.close();
    } catch {
      // Ignore
    }
    this.eventSource = null;
  }

  private parseEvent<T>(ev: Event): T | null {
    const raw = (ev as MessageEvent<string>).data;
    if (typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
}
