import type { AiRoutingMode } from '../../../utils/aiBackendRouting';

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

export type HealthTreeFilter = 'all' | 'issues' | 'healthy' | 'unconfigured' | 'errors';
export type HealthTreeViewMode = 'explorer' | 'map';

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

export interface HealthTreeSummaryCounts {
  healthy: number;
  degraded: number;
  warning: number;
  error: number;
  unconfigured: number;
  total: number;
}

export interface HealthTreeRenderTelemetry {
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
}

export interface HealthTreeApiResponse {
  ok: boolean;
  generatedAt: string;
  runtime: 'vercel' | 'render' | 'local';
  scope: HealthTreeScope;
  mode: HealthTreeMode;
  overallStatus: HealthTreeStatus;
  score: number;
  scanDurationMs?: number;
  cached?: boolean;
  summary: HealthTreeSummaryCounts;
  renderTelemetry?: HealthTreeRenderTelemetry;
  nodes: HealthTreeNode[];
}

export interface FullHealthTreeSnapshot {
  generatedAt: string;
  mode: HealthTreeMode;
  routingMode: AiRoutingMode;
  renderBaseConfigured: boolean;
  overallStatus: HealthTreeStatus;
  score: number;
  summary: HealthTreeSummaryCounts;
  renderTelemetry: HealthTreeRenderTelemetry | null;
  rootNode: HealthTreeNode;
}

export const STATUS_LABELS: Record<
  HealthTreeStatus,
  { en: string; fa: string; badgeClass: string; borderClass: string; dotClass: string }
> = {
  healthy: {
    en: 'Healthy',
    fa: 'سالم',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    borderClass: 'border-emerald-500/30',
    dotClass: 'bg-emerald-400',
  },
  degraded: {
    en: 'Degraded',
    fa: 'کند / نیمه‌پایدار',
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
    borderClass: 'border-cyan-500/35',
    dotClass: 'bg-cyan-400',
  },
  warning: {
    en: 'Warning',
    fa: 'هشدار',
    badgeClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    borderClass: 'border-amber-400/45',
    dotClass: 'bg-amber-400',
  },
  error: {
    en: 'Error',
    fa: 'خطا',
    badgeClass: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
    borderClass: 'border-rose-500/50',
    dotClass: 'bg-rose-400',
  },
  unconfigured: {
    en: 'Unconfigured',
    fa: 'تنظیم‌نشده',
    badgeClass: 'border-slate-500/40 bg-slate-600/20 text-slate-300',
    borderClass: 'border-slate-600/40',
    dotClass: 'bg-slate-400',
  },
};

export const BRANCH_LABELS: Record<HealthTreeBranch, { en: string; fa: string }> = {
  root: { en: 'Platform Root', fa: 'ریشه پلتفرم' },
  browser: { en: 'Browser & Client', fa: 'مرورگر و کلاینت' },
  vercel: { en: 'Vercel & APIs', fa: 'Vercel و APIها' },
  database: { en: 'Database & Firestore', fa: 'دیتابیس و Firestore' },
  comms: { en: 'SMTP & Notifications', fa: 'ایمیل SMTP و اعلان‌ها' },
  render: { en: 'Render AI & Spider', fa: 'سرور AI و Spider رندر' },
};

const SECRET_STRING_PATTERNS: Array<[RegExp, string]> = [
  [/nvapi-[A-Za-z0-9_-]{8,}/g, 'nvapi-[REDACTED]'],
  [/AIza[0-9A-Za-z_-]{12,}/g, 'AIza[REDACTED]'],
  [/\bsk-[A-Za-z0-9_-]{12,}/g, 'sk-[REDACTED]'],
  [/\bre_[A-Za-z0-9_-]{8,}/g, 're_[REDACTED]'],
  [/\b\d{6,12}:[A-Za-z0-9_-]{20,}\b/g, '[TELEGRAM_TOKEN_REDACTED]'],
  [/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED]'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[PRIVATE_KEY_REDACTED]'],
];

const SENSITIVE_KEY_RE =
  /^(api_?key|secret|password|pass|token|private_?key|app_?password|authorization|session_?secret)$/i;

export function maskSecretsClientString(input: string): string {
  let out = input;
  for (const [pattern, replacement] of SECRET_STRING_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function maskSecretsClientDeep<T>(value: T): T {
  if (typeof value === 'string') {
    return maskSecretsClientString(value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => maskSecretsClientDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k) && typeof v === 'string' && v.trim()) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = maskSecretsClientDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function worstHealthStatus(statuses: readonly HealthTreeStatus[]): HealthTreeStatus {
  const active = statuses.filter((s) => s !== 'unconfigured');
  if (active.length === 0) return 'unconfigured';
  if (active.includes('error')) return 'error';
  if (active.includes('degraded')) return 'degraded';
  if (active.includes('warning')) return 'warning';
  return 'healthy';
}

export function countLeafHealthNodes(nodes: readonly HealthTreeNode[]): HealthTreeSummaryCounts {
  const counts: HealthTreeSummaryCounts = {
    healthy: 0,
    degraded: 0,
    warning: 0,
    error: 0,
    unconfigured: 0,
    total: 0,
  };
  const walk = (node: HealthTreeNode) => {
    if (!node.children || node.children.length === 0) {
      counts.total += 1;
      counts[node.status] += 1;
      return;
    }
    for (const child of node.children) walk(child);
  };
  for (const node of nodes) walk(node);
  return counts;
}

export function computeOverallHealthScore(summary: HealthTreeSummaryCounts): number {
  if (summary.total === 0) return 100;
  const weighted =
    summary.healthy * 100 +
    summary.degraded * 72 +
    summary.warning * 65 +
    summary.unconfigured * 75 +
    summary.error * 10;
  return Math.max(0, Math.min(100, Math.round(weighted / summary.total)));
}

export function countNodeIssues(node: HealthTreeNode): number {
  if (!node.children || node.children.length === 0) {
    return node.status === 'error' || node.status === 'warning' || node.status === 'degraded'
      ? 1
      : 0;
  }
  return node.children.reduce((acc, child) => acc + countNodeIssues(child), 0);
}
