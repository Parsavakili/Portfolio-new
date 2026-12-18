import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Database,
  Layers,
  RefreshCw,
  Server,
  ShieldAlert,
  XCircle,
  Zap,
} from 'lucide-react';
import { useSiteSettingsStore } from '../../../store/useSiteSettingsStore';
import { TrafficClientsAndOps } from './TrafficClientsAndOps';
import { TrafficPolicyEditor } from './TrafficPolicyEditor';
import type {
  PolicySyncFeedback,
  TrafficOverviewPayload,
  TrafficPolicy,
} from './types';

export interface AdminTrafficCapacityTabProps {
  isFa: boolean;
}

const TRAFFIC_CACHE_TTL_MS = 15_000;
let trafficOverviewCache: { data: TrafficOverviewPayload; cachedAt: number } | null = null;

export const AdminTrafficCapacityTab: React.FC<AdminTrafficCapacityTabProps> = ({ isFa }) => {
  const sessionToken = useSiteSettingsStore((s) => s.sessionToken);

  const [overview, setOverview] = useState<TrafficOverviewPayload | null>(() =>
    trafficOverviewCache && Date.now() - trafficOverviewCache.cachedAt < TRAFFIC_CACHE_TTL_MS
      ? trafficOverviewCache.data
      : null
  );
  const [policyDraft, setPolicyDraft] = useState<TrafficPolicy | null>(() =>
    trafficOverviewCache && Date.now() - trafficOverviewCache.cachedAt < TRAFFIC_CACHE_TTL_MS
      ? trafficOverviewCache.data.policy
      : null
  );
  const [policyDirty, setPolicyDirty] = useState(false);
  const [loading, setLoading] = useState(
    () =>
      !(
        trafficOverviewCache && Date.now() - trafficOverviewCache.cachedAt < TRAFFIC_CACHE_TTL_MS
      )
  );
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<PolicySyncFeedback | null>(null);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [counterWindow, setCounterWindow] = useState<'last15Min' | 'sinceBoot'>('last15Min');

  const dirtyRef = useRef(false);
  dirtyRef.current = policyDirty;
  const overviewAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      overviewAbortRef.current?.abort();
      overviewAbortRef.current = null;
    };
  }, []);

  const buildHeaders = useCallback(
    (hasJsonBody = false): Record<string, string> => {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (hasJsonBody) headers['Content-Type'] = 'application/json';
      if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
      return headers;
    },
    [sessionToken]
  );

  const fetchOverview = useCallback(
    async (silent = false) => {
      overviewAbortRef.current?.abort();
      const controller = new AbortController();
      overviewAbortRef.current = controller;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await fetch('/api/admin/traffic/overview', {
          method: 'GET',
          credentials: 'include',
          headers: buildHeaders(false),
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => ({}))) as Partial<TrafficOverviewPayload> & {
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(
            data.error ||
              (res.status === 401
                ? isFa
                  ? 'نشست ادمین منقضی شده است. دوباره وارد شوید.'
                  : 'Admin session expired. Please sign in again.'
                : `HTTP ${res.status}`)
          );
        }
        const typed = data as TrafficOverviewPayload;
        trafficOverviewCache = { data: typed, cachedAt: Date.now() };
        if (!mountedRef.current || controller.signal.aborted) return;
        setOverview(typed);
        setError(null);
        if (!dirtyRef.current) {
          setPolicyDraft(typed.policy);
        }
      } catch (err) {
        if (controller.signal.aborted || !mountedRef.current) return;
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (mountedRef.current && overviewAbortRef.current === controller) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [buildHeaders, isFa]
  );

  useEffect(() => {
    const hasFreshCache =
      trafficOverviewCache !== null &&
      Date.now() - trafficOverviewCache.cachedAt < TRAFFIC_CACHE_TTL_MS;
    void fetchOverview(hasFreshCache);
  }, [fetchOverview]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void fetchOverview(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, fetchOverview]);

  const handleDraftChange = useCallback((patch: Partial<TrafficPolicy>) => {
    setPolicyDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setPolicyDirty(true);
    setSaveError(null);
  }, []);

  const handleResetDraft = useCallback(() => {
    if (overview?.policy) {
      setPolicyDraft(overview.policy);
    }
    setPolicyDirty(false);
    setSaveError(null);
  }, [overview]);

  const handleSavePolicy = useCallback(async () => {
    if (!policyDraft) return;
    setSavingPolicy(true);
    setSaveError(null);
    setSyncFeedback(null);
    try {
      const res = await fetch('/api/admin/traffic/policy', {
        method: 'PUT',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify(policyDraft),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        policy?: TrafficPolicy;
        sync?: {
          vercel?: { ok: boolean; persisted: boolean; storage: string; error?: string };
          render?: {
            configured: boolean;
            synced: boolean;
            latencyMs: number | null;
            error?: string;
          };
        };
      };
      if (!res.ok || !data.ok || !data.policy) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setPolicyDraft(data.policy);
      setPolicyDirty(false);
      setOverview((prev) => (prev ? { ...prev, policy: data.policy! } : prev));
      setSyncFeedback({
        savedAt: new Date().toLocaleTimeString(),
        vercelPersisted: Boolean(data.sync?.vercel?.persisted),
        vercelStorage: data.sync?.vercel?.storage || 'memory',
        renderConfigured: Boolean(data.sync?.render?.configured),
        renderSynced: Boolean(data.sync?.render?.synced),
        renderLatencyMs: data.sync?.render?.latencyMs ?? null,
        renderError: data.sync?.render?.error,
      });
      void fetchOverview(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingPolicy(false);
    }
  }, [buildHeaders, fetchOverview, policyDraft]);

  const handleTrafficAction = useCallback(
    async (payload: Record<string, unknown>, busyKey: string) => {
      setActionBusyKey(busyKey);
      setActionBanner(null);
      try {
        const res = await fetch('/api/admin/traffic/actions', {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          action?: string;
          policy?: TrafficPolicy;
          sync?: { persisted?: boolean; renderSynced?: boolean; renderError?: string };
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        if (data.policy && !dirtyRef.current) {
          setPolicyDraft(data.policy);
        }
        setActionBanner({
          tone: 'ok',
          text: isFa
            ? `عملیات «${String(payload.action)}» با موفقیت اجرا و همگام شد.`
            : `Action "${String(payload.action)}" executed successfully.`,
        });
        void fetchOverview(true);
      } catch (err) {
        setActionBanner({
          tone: 'err',
          text: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setActionBusyKey(null);
      }
    },
    [buildHeaders, fetchOverview, isFa]
  );

  const combinedJobs = useMemo(() => {
    if (!overview) return [];
    const all = [...(overview.queues.ai.jobs ?? []), ...(overview.queues.crawl.jobs ?? [])];
    return all.map((j) => ({
      jobId: j.jobId,
      kind: j.kind,
      status: j.status === 'active' ? ('running' as const) : ('queued' as const),
      maskedClient: j.maskedClient,
      tier: j.tier,
      modelOrMode: j.modelOrMode,
      position: j.queuePosition,
      estimatedWaitSec: j.estimatedWaitSec,
      durationSec: j.status === 'active' ? j.elapsedSec : j.waitSec,
    }));
  }, [overview]);

  if (loading && !overview) {
    return (
      <div
        data-testid="traffic-capacity-loading"
        className="space-y-3 border border-slate-800 bg-[#050914] p-6"
      >
        <div className="flex items-center gap-2 text-xs text-slate-300">
          <RefreshCw className="h-4 w-4 animate-spin text-cyan-400" />
          <span>
            {isFa
              ? 'در حال دریافت تله‌متری زنده ترافیک و ظرفیت...'
              : 'Loading live traffic & capacity telemetry...'}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-24 animate-pulse border border-slate-800 bg-[#03070f]" />
          ))}
        </div>
      </div>
    );
  }

  const counters = overview
    ? counterWindow === 'last15Min'
      ? overview.counters.last15Min
      : overview.counters.sinceBoot
    : null;

  const ramPct = overview?.resources.rssPercent ?? 0;
  const ramThreshold = overview?.policy.ramShedPercent ?? 82;
  const ramColor =
    ramPct >= ramThreshold
      ? 'bg-rose-500'
      : ramPct >= Math.max(55, ramThreshold - 12)
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  return (
    <div
      data-testid="admin-traffic-capacity-tab"
      dir={isFa ? 'rtl' : 'ltr'}
      className="space-y-4"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#050914] p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">
              {isFa ? 'مرکز کنترل ترافیک، صف و ظرفیت' : 'Traffic, Concurrency & Capacity Control'}
            </h2>
          </div>

          {overview && (
            <div className="flex items-center gap-2 border-slate-800 font-mono text-[11px] tabular-nums ltr:border-l ltr:pl-3 rtl:border-r rtl:pr-3">
              <span
                className={`h-2 w-2 ${
                  !overview.sync.renderConfigured
                    ? 'bg-cyan-400'
                    : overview.sync.renderReachable
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                }`}
              />
              <span className="text-slate-300">
                {overview.runtime === 'render-ai-only'
                  ? 'Render Direct'
                  : !overview.sync.renderConfigured
                    ? 'Vercel Local'
                    : overview.sync.renderReachable
                      ? `Vercel ↔ Render (${overview.sync.renderLatencyMs ?? 0}ms)`
                      : isFa
                        ? 'عدم دسترسی به Render'
                        : 'Render Unreachable'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overview && (
            <span className="font-mono text-[11px] tabular-nums text-slate-500" dir="ltr">
              {new Date(overview.generatedAt).toLocaleTimeString()}
            </span>
          )}
          <label className="inline-flex cursor-pointer items-center gap-1.5 border border-slate-800 bg-[#03070f] px-2.5 py-1 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>{isFa ? 'بروزرسانی ۵ ثانیه‌ای' : 'Auto 5s'}</span>
          </label>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchOverview(true)}
            className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#03070f] px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-500 hover:text-cyan-300 disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'بروزرسانی' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 border border-rose-500/50 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchOverview(false)}
            className="border border-rose-400/50 px-2 py-0.5 text-[11px] hover:bg-rose-500/20"
          >
            {isFa ? 'تلاش مجدد' : 'Retry'}
          </button>
        </div>
      )}

      {actionBanner && (
        <div
          className={`flex items-center justify-between gap-2 border px-3 py-2 text-xs ${
            actionBanner.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
              : 'border-rose-500/50 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-[11px] opacity-75 hover:opacity-100"
          >
            {isFa ? 'بستن' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Section 1: Top KPI & Health Strip */}
      {overview && counters && (
        <section
          aria-label={isFa ? 'شاخص‌های کلیدی سلامت و ظرفیت' : 'Top KPI & Health Strip'}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {/* Render RAM */}
            <div className="border border-slate-800 bg-[#050914] p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Server className="h-3.5 w-3.5 text-cyan-400" />
                  {isFa ? 'حافظه RAM رندر' : 'Render RAM'}
                </span>
                <span className="font-mono text-[10px] uppercase text-slate-500">
                  {overview.resources.state}
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums" dir="ltr">
                <span className="text-lg font-semibold text-white">
                  {overview.resources.rssMb.toFixed(0)}
                  <span className="text-xs font-normal text-slate-400">
                    {' '}
                    / {overview.resources.rssLimitMb} MiB
                  </span>
                </span>
                <span className="text-xs font-semibold text-slate-200">
                  {ramPct.toFixed(1)}%
                </span>
              </div>
              <div className="relative mt-2 h-1.5 w-full bg-slate-800">
                <div
                  className={`h-full transition-all ${ramColor}`}
                  style={{ width: `${Math.min(100, Math.max(0, ramPct))}%` }}
                />
                <div
                  title={`Shed threshold: ${ramThreshold}%`}
                  className="absolute top-0 h-full w-0.5 bg-rose-300"
                  style={{ left: `${Math.min(99, ramThreshold)}%` }}
                />
              </div>
              <p className="mt-1.5 font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                Heap: {overview.resources.heapUsedMb.toFixed(0)} MiB · Shed ≥ {ramThreshold}%
              </p>
            </div>

            {/* Event-Loop Lag */}
            <div className="border border-slate-800 bg-[#050914] p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                  {isFa ? 'تأخیر Event-Loop' : 'Event-Loop Lag'}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                  ≤ {overview.policy.eventLoopLagShedMs}ms
                </span>
              </div>
              <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-white" dir="ltr">
                {overview.resources.eventLoopLagMs.toFixed(1)}
                <span className="text-xs font-normal text-slate-400"> ms</span>
              </div>
              <p className="mt-2 font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                Uptime: {Math.floor(overview.resources.uptimeSec / 60)}m · Jobs:{' '}
                {overview.chatJobs.running}R/{overview.chatJobs.queued}Q
              </p>
            </div>

            {/* AI Streams & Priority Queue */}
            <div className="border border-slate-800 bg-[#050914] p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-cyan-400" />
                  {isFa ? 'استریم و صف AI' : 'AI Streams & Queue'}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                  Q {overview.queues.ai.queuedCount}/{overview.queues.ai.maxQueue}
                </span>
              </div>
              <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-white" dir="ltr">
                {overview.queues.ai.activeCount}
                <span className="text-xs font-normal text-slate-400">
                  {' '}
                  / {overview.queues.ai.maxConcurrent}
                </span>
              </div>
              <p className="mt-2 font-mono text-[10px] tabular-nums text-slate-400" dir="ltr">
                P0:{overview.queues.ai.queuedByTier.P0} · P1:{overview.queues.ai.queuedByTier.P1}{' '}
                · P2:{overview.queues.ai.queuedByTier.P2}
              </p>
            </div>

            {/* Spider Crawls */}
            <div className="border border-slate-800 bg-[#050914] p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-cyan-400" />
                  {isFa ? 'خزنده‌های Spider' : 'Spider Crawls'}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                  Q {overview.queues.crawl.queuedCount}/{overview.queues.crawl.maxQueue}
                </span>
              </div>
              <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-white" dir="ltr">
                {overview.queues.crawl.activeCount}
                <span className="text-xs font-normal text-slate-400">
                  {' '}
                  / {overview.queues.crawl.maxConcurrent}
                </span>
              </div>
              <p className="mt-2 font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                EWMA: {(overview.queues.crawl.ewmaDurationMs / 1000).toFixed(1)}s
              </p>
            </div>

            {/* Public SWR Read Cache */}
            <div className="border border-slate-800 bg-[#050914] p-3">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-cyan-400" />
                  {isFa ? 'کش خواندنی عمومی' : 'Public SWR Cache'}
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                  {overview.publicCache.entries}/{overview.publicCache.maxEntries}
                </span>
              </div>
              <div className="mt-2 font-mono text-lg font-semibold tabular-nums text-white" dir="ltr">
                {overview.publicCache.hitRate.toFixed(1)}
                <span className="text-xs font-normal text-slate-400">%</span>
              </div>
              <p className="mt-2 font-mono text-[10px] tabular-nums text-slate-500" dir="ltr">
                H:{overview.publicCache.hits} · M:{overview.publicCache.misses} · TTL:
                {overview.publicCache.ttlSec}s
              </p>
            </div>
          </div>

          {/* Rolling 15m / Since Boot Traffic Counters Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#050914] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-300">
                {isFa ? 'آمار ترافیک:' : 'Traffic Counters:'}
              </span>
              <div className="flex border border-slate-800 bg-[#03070f]">
                <button
                  type="button"
                  onClick={() => setCounterWindow('last15Min')}
                  className={`px-2 py-0.5 text-[11px] ${
                    counterWindow === 'last15Min'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {isFa ? '۱۵ دقیقه اخیر' : 'Last 15m'}
                </button>
                <button
                  type="button"
                  onClick={() => setCounterWindow('sinceBoot')}
                  className={`px-2 py-0.5 text-[11px] ${
                    counterWindow === 'sinceBoot'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {isFa ? 'از شروع سرور' : 'Since Boot'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
              <span className="text-slate-200">
                {isFa ? 'کل:' : 'Total:'}{' '}
                <strong className="text-white">{counters.totalRequests}</strong>
              </span>
              <span className={counters.rateLimited429 > 0 ? 'text-amber-300' : 'text-slate-400'}>
                429: <strong>{counters.rateLimited429}</strong>
              </span>
              <span className={counters.busyShed503 > 0 ? 'text-rose-300' : 'text-slate-400'}>
                503: <strong>{counters.busyShed503}</strong>
              </span>
              <span className={counters.blocked403 > 0 ? 'text-rose-300' : 'text-slate-400'}>
                403: <strong>{counters.blocked403}</strong>
              </span>
              <span className={counters.failoverSwitches > 0 ? 'text-cyan-300' : 'text-slate-400'}>
                {isFa ? 'سوییچ جایگزین:' : 'Failovers:'}{' '}
                <strong>{counters.failoverSwitches}</strong>
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Section 2: Traffic Mode Switcher & Live Policy Editor */}
      {policyDraft && (
        <TrafficPolicyEditor
          isFa={isFa}
          draft={policyDraft}
          dirty={policyDirty}
          saving={savingPolicy}
          syncFeedback={syncFeedback}
          saveError={saveError}
          onChangeDraft={handleDraftChange}
          onSave={handleSavePolicy}
          onResetDraft={handleResetDraft}
        />
      )}

      {/* Section 3: Provider Circuit Breakers Panel */}
      {overview && (
        <section
          aria-label={isFa ? 'مدارشکن ارائه‌دهندگان هوش مصنوعی' : 'Provider Circuit Breakers'}
          className="border border-slate-800 bg-[#050914] p-4"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-cyan-400" />
              <h3 className="text-sm font-semibold text-white">
                {isFa
                  ? 'مدارشکن هوشمند کلیدها و ارائه‌دهندگان (Circuit Breakers)'
                  : 'Provider Circuit Breakers'}
              </h3>
            </div>
            <span className="font-mono text-[10px] text-slate-500" dir="ltr">
              3 fails / 60s → Open 30s → Half-Open
            </span>
          </div>

          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {overview.breakers.map((b) => {
              const dotClass =
                b.state === 'closed'
                  ? 'bg-emerald-400'
                  : b.state === 'half-open'
                    ? 'bg-amber-400'
                    : 'bg-rose-500';
              const textClass =
                b.state === 'closed'
                  ? 'text-emerald-300'
                  : b.state === 'half-open'
                    ? 'text-amber-300'
                    : 'text-rose-300';
              const stateLabel =
                b.state === 'closed'
                  ? isFa
                    ? 'سالم (Closed)'
                    : 'CLOSED'
                  : b.state === 'half-open'
                    ? isFa
                      ? 'تست مجدد (Half-Open)'
                      : 'HALF-OPEN'
                    : isFa
                      ? 'باز / مسدود موقت (Open)'
                      : 'OPEN';

              return (
                <div key={b.slotId} className="border border-slate-800 bg-[#03070f] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{b.label}</span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold ${textClass}`}
                    >
                      <span className={`h-1.5 w-1.5 ${dotClass}`} />
                      {stateLabel}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2 font-mono text-[11px] tabular-nums">
                    <div>
                      <span className="block text-[10px] text-slate-500">
                        {isFa ? 'خطای پیاپی' : 'Consec'}
                      </span>
                      <span className="text-slate-200">{b.consecutiveFailures}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">
                        {isFa ? 'انتظار' : 'Cooldown'}
                      </span>
                      <span className={b.cooldownRemainingSec > 0 ? 'text-rose-300' : 'text-slate-200'}>
                        {b.cooldownRemainingSec}s
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">
                        {isFa ? 'دفعات قطع' : 'Trips'}
                      </span>
                      <span className="text-slate-200">{b.totalTrips}</span>
                    </div>
                  </div>

                  {b.lastFailureReason && (
                    <p
                      className="mt-2 truncate font-mono text-[10px] text-slate-400"
                      dir="ltr"
                      title={b.lastFailureReason}
                    >
                      {b.lastFailureReason}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 4: Live Jobs & Queue Monitor */}
      {overview && (
        <section
          aria-label={isFa ? 'مانیتور زنده کارها و صف انتظار' : 'Live Jobs and Queue Monitor'}
          className="border border-slate-800 bg-[#050914] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <h3 className="text-sm font-semibold text-white">
              {isFa ? 'مانیتور زنده کارهای در حال اجرا و صف انتظار' : 'Live Jobs & Queue Monitor'}
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-slate-400">
              {isFa
                ? `${combinedJobs.length} مورد فعال/در صف`
                : `${combinedJobs.length} active / queued`}
            </span>
          </div>

          <div className="mt-3 overflow-x-auto border border-slate-800">
            <table className="w-full min-w-[680px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#03070f] text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-2 text-start">Job ID</th>
                  <th className="px-3 py-2 text-start">{isFa ? 'نوع' : 'Kind'}</th>
                  <th className="px-3 py-2 text-start">{isFa ? 'کاربر' : 'Client'}</th>
                  <th className="px-3 py-2 text-start">{isFa ? 'اولویت' : 'Tier'}</th>
                  <th className="px-3 py-2 text-start">{isFa ? 'مدل / حالت' : 'Model / Mode'}</th>
                  <th className="px-3 py-2 text-start">{isFa ? 'وضعیت' : 'Status'}</th>
                  <th className="px-3 py-2 text-end">{isFa ? 'زمان' : 'Elapsed'}</th>
                  <th className="px-3 py-2 text-end">{isFa ? 'لغو' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {combinedJobs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-xs text-slate-500">
                      {isFa
                        ? 'در حال حاضر هیچ استریم AI یا خزنده‌ای در حال اجرا یا در صف نیست.'
                        : 'No active or queued AI streams or Spider crawls right now.'}
                    </td>
                  </tr>
                ) : (
                  combinedJobs.map((job) => (
                    <tr key={job.jobId} className="hover:bg-slate-900/40">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-300" dir="ltr">
                        {job.jobId.slice(0, 18)}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] uppercase text-slate-300">
                        {job.kind}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-300" dir="ltr">
                        {job.maskedClient}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-cyan-300" dir="ltr">
                        {job.tier}
                      </td>
                      <td className="max-w-[160px] truncate px-3 py-2 font-mono text-[11px] text-slate-300" dir="ltr">
                        {job.modelOrMode}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        {job.status === 'running' ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-300">
                            <span className="h-1.5 w-1.5 bg-emerald-400" />
                            {isFa ? 'در حال اجرا' : 'RUNNING'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-amber-300">
                            <span className="h-1.5 w-1.5 bg-amber-400" />
                            {isFa
                              ? `صف #${job.position} (~${job.estimatedWaitSec}ث)`
                              : `QUEUED #${job.position} (~${job.estimatedWaitSec}s)`}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums text-slate-300" dir="ltr">
                        {job.durationSec}s
                      </td>
                      <td className="px-3 py-2 text-end">
                        <button
                          type="button"
                          disabled={actionBusyKey !== null}
                          onClick={() =>
                            void handleTrafficAction(
                              { action: 'cancel_job', jobId: job.jobId },
                              `cancel:${job.jobId}`
                            )
                          }
                          className="inline-flex items-center gap-1 border border-rose-500/50 px-2 py-0.5 text-[10px] text-rose-300 hover:bg-rose-500/15 disabled:opacity-40"
                        >
                          <XCircle className="h-3 w-3" />
                          <span>{isFa ? 'لغو' : 'Cancel'}</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sections 5 & 6 */}
      {overview && (
        <TrafficClientsAndOps
          isFa={isFa}
          clients={overview.clients}
          trackedClientCount={overview.trackedClientCount}
          vipIdentifiers={overview.policy.vipIdentifiers}
          blockedIdentifiers={overview.policy.blockedIdentifiers}
          actionBusyKey={actionBusyKey}
          onAction={handleTrafficAction}
        />
      )}
    </div>
  );
};
