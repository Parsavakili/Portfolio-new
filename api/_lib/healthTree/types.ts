export type HealthTreeStatus =
  | 'healthy'
  | 'degraded'
  | 'warning'
  | 'error'
  | 'unconfigured';

export type HealthTreeScope = 'auto' | 'vercel' | 'render';
export type HealthTreeMode = 'quick' | 'deep';
export type HealthTreeBranch =
  | 'root'
  | 'browser'
  | 'vercel'
  | 'database'
  | 'comms'
  | 'render';

export interface HealthTreeNode {
  id: string;
  labelEn: string;
  labelFa: string;
  branch: HealthTreeBranch;
  status: HealthTreeStatus;
  latencyMs: number | null;
  summaryEn: string;
  summaryFa: string;
  metrics?: Record<string, string | number | boolean | null>;
  causeEn?: string;
  causeFa?: string;
  fixStepsEn?: string[];
  fixStepsFa?: string[];
  probeType?: 'quick' | 'deep' | 'static';
  httpStatus?: number | null;
  children?: HealthTreeNode[];
}

export interface HealthTreeStoreCounts {
  hasSiteSettings: boolean;
  settingsUpdatedAt: string | null;
  cmsItems: number;
  shopProducts: number;
  shopOrders: number;
  blogPosts: number;
  blogComments: number;
  guestbookEntries: number;
  contactMessages: number;
  shopCustomers: number;
  shopCoupons: number;
}

export interface HealthTreeAuthSummary {
  envCredentialsConfigured: boolean;
  hasAdminAccount: boolean;
  googleClientIdConfigured: boolean;
  sessionSecretMode: 'env' | 'firestore' | 'ephemeral';
}

export interface HealthTreeNotificationSummary {
  emailPrimaryProvider: string;
  providerOrder: string[];
  gmailConfigured: boolean;
  gmailUser: string;
  gmailAppPassword: string;
  smtpConfigured: boolean;
  smtpMissingPassword: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: 'auto' | 'ssl' | 'starttls';
  smtpUser: string;
  smtpPass: string;
  smtpFromEmail: string;
  smtpResendHost: boolean;
  smtpWebmailFromMismatch: boolean;
  resendConfigured: boolean;
  telegramConfigured: boolean;
  webhookConfigured: boolean;
  webhookUrl: string;
  notifyEmailConfigured: boolean;
  decryptionWarnings: {
    telegram: boolean;
    resend: boolean;
    gmail: boolean;
    smtp: boolean;
  };
}

export interface HealthTreeRuntimeContext {
  aiOnly: boolean;
  storageBackend: () => string;
  storageIsEphemeral: () => boolean;
  firestoreUnavailableReason: () => string | null;
  getStoreCounts: () => HealthTreeStoreCounts;
  getAuthSummary: () => HealthTreeAuthSummary;
  getNotificationSummary: () => HealthTreeNotificationSummary;
  testFirestorePing: () => Promise<{
    ok: boolean;
    latencyMs: number | null;
    error?: string;
  }>;
}

export interface HealthTreeSummaryCounts {
  healthy: number;
  degraded: number;
  warning: number;
  error: number;
  unconfigured: number;
  total: number;
}

export interface HealthTreeApiResponse {
  ok: boolean;
  generatedAt: string;
  runtime: 'vercel' | 'render' | 'local';
  scope: HealthTreeScope;
  mode: HealthTreeMode;
  overallStatus: HealthTreeStatus;
  score: number;
  summary: HealthTreeSummaryCounts;
  scanDurationMs?: number;
  cached?: boolean;
  renderTelemetry?: {
    rssMb: number;
    rssLimitMb: number;
    rssPercent: number;
    heapUsedMb: number;
    heapTotalMb: number;
    externalMb: number;
    eventLoopLagMs: number;
    uptimeSec: number;
    state: 'healthy' | 'warning' | 'shedding' | 'critical';
    activeAiStreams: number;
    maxAiStreams: number;
    activeCrawls: number;
    maxCrawls: number;
  };
  nodes: HealthTreeNode[];
}
