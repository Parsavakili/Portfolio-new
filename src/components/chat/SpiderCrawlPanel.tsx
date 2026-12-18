import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe,
  Pause,
  Play,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useElapsedTimer } from '../../services/runtime/useElapsedTimer';
import {
  addCrawledPagesToRagKnowledgeBase,
  exportCrawledDataset,
  type CrawlStrategy,
  type CrawledPageRecord,
  type DatasetExportFormat,
  type SpiderCrawlOptions,
  type SpiderCrawlProgress,
} from '../../services/scraper';
import { triggerBrowserFileDownload } from '../../utils/chatDataExport';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';

const STRATEGY_META: Record<
  CrawlStrategy,
  { en: string; fa: string; shortEn: string; shortFa: string }
> = {
  single: {
    en: 'Single-Page Scrape',
    fa: 'اسکرپ تک‌صفحه',
    shortEn: 'Single',
    shortFa: 'تک‌صفحه',
  },
  bfs: {
    en: 'BFS Spider',
    fa: 'خزنده سطحی (BFS)',
    shortEn: 'BFS',
    shortFa: 'BFS',
  },
  dfs: {
    en: 'DFS Spider',
    fa: 'خزنده عمقی (DFS)',
    shortEn: 'DFS',
    shortFa: 'DFS',
  },
  relevance: {
    en: 'Relevance Spider',
    fa: 'خزنده هوشمند (BM25)',
    shortEn: 'Relevance',
    shortFa: 'مرتبط‌ترین',
  },
};

const formatDurationMs = (ms: number): string => {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const safeHref = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Page Markdown / JSON Preview Modal
// ─────────────────────────────────────────────────────────────────────────────

interface PagePreviewModalProps {
  page: CrawledPageRecord;
  isRtl: boolean;
  onClose: () => void;
}

const PagePreviewModal: React.FC<PagePreviewModalProps> = ({
  page,
  isRtl,
  onClose,
}) => {
  const [tab, setTab] = useState<'rendered' | 'markdown' | 'json'>('rendered');
  const [copied, setCopied] = useState(false);
  const dialogRef = useAccessibleDialog(true, onClose);

  const jsonPayload = useMemo(
    () =>
      JSON.stringify(
        {
          url: page.canonicalUrl,
          title: page.title,
          depth: page.depth,
          status: page.status,
          httpStatus: page.httpStatus,
          wordCount: page.wordCount,
          publishedDate: page.publishedDate,
          language: page.language,
          renderedViaJs: page.renderedViaJs,
          promptInjectionTrapsRemoved: page.promptInjectionTrapsRemoved,
          metadata: page.metadata,
          tables: page.tables,
          selectorMatches: page.selectorMatches,
        },
        null,
        2
      ),
    [page]
  );

  const handleCopy = async () => {
    const content = tab === 'json' ? jsonPayload : page.markdown;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors in restricted frames
    }
  };

  const linkHref = safeHref(page.canonicalUrl);

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'پیش‌نمایش صفحه خزیده‌شده' : 'Crawled page preview'}
    >
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D131F] text-slate-100 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-white">
              {page.title || page.canonicalUrl}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
              {linkHref ? (
                <a
                  href={linkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  dir="ltr"
                  className="inline-flex max-w-full items-center gap-1 truncate font-mono text-cyan-300 hover:underline"
                >
                  <span className="truncate">{page.canonicalUrl}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              ) : (
                <span dir="ltr" className="truncate font-mono">
                  {page.canonicalUrl}
                </span>
              )}
              <span className="font-mono tabular-nums">
                {isRtl ? `عمق ${page.depth}` : `Depth ${page.depth}`}
              </span>
              <span className="font-mono tabular-nums">
                {page.wordCount.toLocaleString()} {isRtl ? 'کلمه' : 'words'}
              </span>
              {page.tables.length > 0 && (
                <span className="font-mono tabular-nums text-emerald-300">
                  {page.tables.length} {isRtl ? 'جدول' : 'tables'}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن' : 'Close'}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/60 px-4 py-2">
          <div className="flex items-center gap-1">
            {(
              [
                ['rendered', isRtl ? 'نمایش خوانا' : 'Preview'],
                ['markdown', isRtl ? 'متن Markdown' : 'Raw Markdown'],
                ['json', isRtl ? 'ساختار JSON و جداول' : 'JSON & Tables'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  tab === key
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-200 transition-colors hover:bg-white/10"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>
              {copied
                ? isRtl
                  ? 'کپی شد'
                  : 'Copied'
                : isRtl
                  ? 'کپی محتوا'
                  : 'Copy'}
            </span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 text-xs leading-relaxed">
          {tab === 'rendered' && (
            <div className="prose prose-invert prose-sm max-w-none break-words text-slate-200">
              {page.markdown ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {page.markdown}
                </ReactMarkdown>
              ) : (
                <p className="text-slate-400">
                  {isRtl
                    ? 'محتوای متنی قابل استخراج برای این صفحه یافت نشد.'
                    : 'No readable Markdown content extracted for this page.'}
                </p>
              )}
            </div>
          )}

          {tab === 'markdown' && (
            <pre
              dir="ltr"
              className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-slate-950/90 p-3 font-mono text-[11px] leading-relaxed text-slate-200"
            >
              {page.markdown || '(empty)'}
            </pre>
          )}

          {tab === 'json' && (
            <pre
              dir="ltr"
              className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-slate-950/90 p-3 font-mono text-[11px] leading-relaxed text-cyan-100"
            >
              {jsonPayload}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Inline Live Spider Monitor Card
// ─────────────────────────────────────────────────────────────────────────────

export interface SpiderCrawlPanelProps {
  progress: SpiderCrawlProgress;
  isRtl: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onDismiss: () => void;
  onSynthesizeWithAi: (progress: SpiderCrawlProgress) => void;
  onOpenAuth?: () => void;
}

export const SpiderCrawlPanel: React.FC<SpiderCrawlPanelProps> = ({
  progress,
  isRtl,
  onPause,
  onResume,
  onStop,
  onDismiss,
  onSynthesizeWithAi,
  onOpenAuth,
}) => {
  const [treeExpanded, setTreeExpanded] = useState(false);
  const [previewPage, setPreviewPage] = useState<CrawledPageRecord | null>(null);
  const [ragAddedNote, setRagAddedNote] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const isRunning = progress.status === 'running';
  const isPaused = progress.status === 'paused';
  const isActive = isRunning || isPaused;

  const timer = useElapsedTimer({
    active: isRunning,
    startedAtMs: progress.startedAt,
  });

  const displayElapsed = isRunning
    ? timer.formatted
    : formatDurationMs(progress.elapsedMs);

  const crawledPages = useMemo(
    () => progress.pages.filter((p) => p.status === 'crawled'),
    [progress.pages]
  );

  const strategyInfo = STRATEGY_META[progress.strategy] ?? STRATEGY_META.relevance;

  const statusText = useMemo(() => {
    switch (progress.status) {
      case 'running':
        return isRtl ? 'در حال خزش (۰ توکن)' : 'Crawling (0 tokens)';
      case 'paused':
        return isRtl ? 'متوقف موقت' : 'Paused';
      case 'stopped':
        return isRtl ? 'متوقف‌شده توسط کاربر' : 'Stopped by user';
      case 'completed':
        return isRtl ? 'خزش تکمیل شد' : 'Crawl complete';
      case 'blocked':
        return isRtl ? 'محدودیت سطح دسترسی' : 'Tier limit reached';
      case 'error':
        return isRtl ? 'خطا در خزش' : 'Crawl error';
      default:
        return isRtl ? 'آماده' : 'Ready';
    }
  }, [progress.status, isRtl]);

  const statusTone =
    progress.status === 'completed'
      ? 'text-emerald-300'
      : progress.status === 'error' || progress.status === 'blocked'
        ? 'text-amber-300'
        : progress.status === 'paused'
          ? 'text-amber-200'
          : 'text-cyan-300';

  const handleExport = (format: DatasetExportFormat) => {
    if (crawledPages.length === 0) return;
    let hostSlug = 'spider-crawl';
    try {
      hostSlug = new URL(progress.seedUrl).hostname.replace(/[^a-z0-9.-]/gi, '-');
    } catch {
      // Fallback slug
    }
    const payload = exportCrawledDataset(crawledPages, format, `crawl-${hostSlug}`);
    triggerBrowserFileDownload(payload.content, payload.filename, payload.mimeType);
    setExportNote(
      isRtl
        ? `فایل ${payload.filename} دانلود شد`
        : `Downloaded ${payload.filename}`
    );
    window.setTimeout(() => setExportNote(null), 2600);
  };

  const handleAddToRag = () => {
    if (crawledPages.length === 0) return;
    const res = addCrawledPagesToRagKnowledgeBase(progress.jobId, crawledPages);
    setRagAddedNote(
      isRtl
        ? `${res.addedCount} صفحه به پایگاه دانش RAG افزوده شد (مجموع ${res.totalCount})`
        : `Added ${res.addedCount} pages to RAG KB (${res.totalCount} total)`
    );
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="spider-crawl-panel"
      className="mx-3 mb-2 overflow-hidden rounded-xl border border-cyan-500/30 bg-[#0E1524]/95 text-slate-100 shadow-lg"
    >
      {/* Top Status & Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Bug className="h-4 w-4 shrink-0 text-cyan-400" />
          <span className="truncate text-xs font-semibold text-white">
            {isRtl ? strategyInfo.fa : strategyInfo.en}
          </span>
          <span className="text-slate-600">·</span>
          <span className={`text-[11px] font-medium ${statusTone}`}>
            {statusText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            dir="ltr"
            data-testid="spider-elapsed-timer"
            className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-slate-300"
          >
            <Clock className="h-3 w-3 text-cyan-400" />
            {displayElapsed}
          </span>

          {isRunning && (
            <button
              type="button"
              data-testid="spider-pause-btn"
              onClick={onPause}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-400/30 bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-500/25"
            >
              <Pause className="h-3 w-3" />
              <span>{isRtl ? 'مکث' : 'Pause'}</span>
            </button>
          )}

          {isPaused && (
            <button
              type="button"
              data-testid="spider-resume-btn"
              onClick={onResume}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
            >
              <Play className="h-3 w-3" />
              <span>{isRtl ? 'ادامه' : 'Resume'}</span>
            </button>
          )}

          {isActive ? (
            <button
              type="button"
              data-testid="spider-stop-btn"
              onClick={onStop}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-[11px] font-medium text-rose-200 transition-colors hover:bg-rose-500/25"
            >
              <Square className="h-3 w-3" />
              <span>{isRtl ? 'توقف' : 'Stop Crawl'}</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="spider-dismiss-btn"
              onClick={onDismiss}
              aria-label={isRtl ? 'بستن پنل خزنده' : 'Dismiss crawl panel'}
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Live Metrics Strip */}
      <div className="grid grid-cols-5 divide-x divide-white/10 border-b border-white/10 bg-slate-950/50 text-center rtl:divide-x-reverse">
        <div className="px-1.5 py-1.5">
          <div className="text-[10px] text-slate-400">
            {isRtl ? 'کشف‌شده' : 'Discovered'}
          </div>
          <div className="font-mono text-xs font-semibold tabular-nums text-white">
            {progress.discoveredCount}
          </div>
        </div>
        <div className="px-1.5 py-1.5">
          <div className="text-[10px] text-slate-400">
            {isRtl ? 'خزیده‌شده' : 'Crawled'}
          </div>
          <div className="font-mono text-xs font-semibold tabular-nums text-emerald-300">
            {progress.crawledCount}/{progress.maxPages}
          </div>
        </div>
        <div className="px-1.5 py-1.5">
          <div className="text-[10px] text-slate-400">
            {isRtl ? 'رد/خطا' : 'Skip/Fail'}
          </div>
          <div className="font-mono text-xs font-semibold tabular-nums text-slate-300">
            {progress.skippedCount + progress.failedCount}
          </div>
        </div>
        <div className="px-1.5 py-1.5">
          <div className="text-[10px] text-slate-400">
            {isRtl ? 'عمق' : 'Depth'}
          </div>
          <div className="font-mono text-xs font-semibold tabular-nums text-cyan-300">
            {progress.currentDepth}/{progress.maxDepth}
          </div>
        </div>
        <div className="px-1.5 py-1.5">
          <div className="text-[10px] text-slate-400">
            {isRtl ? 'توکن صرفه‌جویی' : 'Tokens Saved'}
          </div>
          <div className="font-mono text-xs font-semibold tabular-nums text-emerald-300">
            {progress.tokensSavedByCompression.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Active URL / Error / Limit Notice */}
      {isRunning && progress.activeUrl && (
        <div className="flex items-center gap-2 border-b border-white/10 bg-slate-950/35 px-3 py-1.5 text-[11px] text-slate-300">
          <Globe className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          <span dir="ltr" className="truncate font-mono text-cyan-200/90">
            {progress.activeUrl}
          </span>
        </div>
      )}

      {(progress.status === 'blocked' || progress.status === 'error') &&
        progress.errorMessage && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <div className="flex min-w-0 items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <div className="min-w-0">
                <p className="break-words">{progress.errorMessage}</p>
                {progress.limitViolation?.resetAt && (
                  <p className="mt-0.5 font-mono text-[10px] text-amber-300/80">
                    {isRtl ? 'ریست سهمیه:' : 'Resets at:'}{' '}
                    {new Date(progress.limitViolation.resetAt).toLocaleString()}
                  </p>
                )}
              </div>
            </div>
            {progress.status === 'blocked' && onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="shrink-0 whitespace-nowrap rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/30"
              >
                {isRtl ? 'ورود / ارتقای حساب' : 'Sign In / Upgrade'}
              </button>
            )}
          </div>
        )}

      {/* Collapsible Crawled URL Tree / Page List */}
      {progress.pages.length > 0 && (
        <div className="border-b border-white/10">
          <button
            type="button"
            data-testid="spider-toggle-tree-btn"
            onClick={() => setTreeExpanded((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
          >
            <span className="flex items-center gap-1.5">
              {treeExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-cyan-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-cyan-400 rtl:rotate-180" />
              )}
              <span>
                {isRtl
                  ? `درخت صفحات خزیده‌شده (${progress.pages.length})`
                  : `Crawled URL Tree (${progress.pages.length})`}
              </span>
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {isRtl ? 'کلیک برای پیش‌نمایش Markdown / JSON' : 'Click any page for Markdown / JSON'}
            </span>
          </button>

          {treeExpanded && (
            <div className="max-h-48 divide-y divide-white/5 overflow-y-auto bg-slate-950/40">
              {progress.pages.map((page, idx) => {
                const depthPadClass =
                  (['ps-3', 'ps-6', 'ps-9', 'ps-12', 'ps-14'] as const)[
                    Math.max(0, Math.min(page.depth, 4))
                  ] ?? 'ps-3';
                const statusColor =
                  page.status === 'crawled'
                    ? 'text-emerald-300'
                    : page.status === 'failed'
                      ? 'text-rose-300'
                      : 'text-amber-300';

                return (
                  <div
                    key={`${page.canonicalUrl}-${idx}`}
                    className={`flex items-center justify-between gap-2 py-1.5 pe-3 text-[11px] hover:bg-white/5 ${depthPadClass}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`shrink-0 font-mono text-[10px] uppercase ${statusColor}`}>
                          {page.status}
                        </span>
                        <span className="truncate font-medium text-slate-100">
                          {page.title || page.canonicalUrl}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span dir="ltr" className="truncate font-mono">
                          {page.canonicalUrl}
                        </span>
                        {page.status === 'crawled' ? (
                          <span className="shrink-0 font-mono tabular-nums text-slate-300">
                            {page.wordCount}w
                            {page.tables.length > 0 ? ` · ${page.tables.length}t` : ''}
                          </span>
                        ) : (
                          page.skipOrErrorReason && (
                            <span className="shrink-0 text-amber-300/80">
                              {page.skipOrErrorReason}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    {page.status === 'crawled' && (
                      <button
                        type="button"
                        onClick={() => setPreviewPage(page)}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-cyan-200 transition-colors hover:bg-cyan-500/20"
                      >
                        <Eye className="h-3 w-3" />
                        <span>{isRtl ? 'مشاهده' : 'Inspect'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Zero-Token Actions Bar (available once crawled pages exist and not actively running) */}
      {crawledPages.length > 0 && !isRunning && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-medium text-slate-400">
              {isRtl ? 'خروجی بدون توکن:' : 'Export (0 tokens):'}
            </span>
            {(
              [
                ['markdown', 'MD', FileText],
                ['json', 'JSON', FileCode2],
                ['csv', 'CSV', Download],
                ['excel', 'Excel', FileSpreadsheet],
              ] as const
            ).map(([fmt, label, Icon]) => (
              <button
                key={fmt}
                type="button"
                data-testid={`spider-export-${fmt}`}
                onClick={() => handleExport(fmt)}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:border-cyan-400/40 hover:bg-cyan-500/15 hover:text-white"
              >
                <Icon className="h-3 w-3 text-cyan-300" />
                <span>{label}</span>
              </button>
            ))}

            <button
              type="button"
              data-testid="spider-add-rag-btn"
              onClick={handleAddToRag}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
            >
              <Database className="h-3 w-3" />
              <span>{isRtl ? 'افزودن به RAG' : 'Add to RAG KB'}</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="spider-synthesize-ai-btn"
            onClick={() => onSynthesizeWithAi(progress)}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-500 px-3 py-1 text-[11px] font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{isRtl ? 'تحلیل هوشمند با AI' : 'Synthesize with AI'}</span>
          </button>
        </div>
      )}

      {(ragAddedNote || exportNote) && (
        <div className="border-t border-white/10 bg-emerald-500/10 px-3 py-1 text-[11px] text-emerald-200">
          {exportNote || ragAddedNote}
        </div>
      )}

      {previewPage && (
        <PagePreviewModal
          page={previewPage}
          isRtl={isRtl}
          onClose={() => setPreviewPage(null)}
        />
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Composer Quick-Config Popover
// ─────────────────────────────────────────────────────────────────────────────

export interface SpiderQuickConfigPopoverProps {
  open: boolean;
  isRtl: boolean;
  disabled?: boolean;
  onClose: () => void;
  onStartCrawl: (options: SpiderCrawlOptions) => void;
}

export const SpiderQuickConfigPopover: React.FC<SpiderQuickConfigPopoverProps> = ({
  open,
  isRtl,
  disabled,
  onClose,
  onStartCrawl,
}) => {
  const [seedUrl, setSeedUrl] = useState('');
  const [strategy, setStrategy] = useState<CrawlStrategy>('single');
  const [maxDepth, setMaxDepth] = useState(1);
  const [maxPages, setMaxPages] = useState(5);
  const [goalQuery, setGoalQuery] = useState('');
  const [extractionInstruction, setExtractionInstruction] = useState('');
  const [sameDomain, setSameDomain] = useState(true);
  const [urlError, setUrlError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    const trimmed = seedUrl.trim();
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed
        ? `https://${trimmed}`
        : '';
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Invalid protocol');
      }
    } catch {
      setUrlError(
        isRtl
          ? 'لطفاً یک آدرس وب معتبر (https://...) وارد کنید.'
          : 'Please enter a valid web URL (https://...).'
      );
      return;
    }

    setUrlError(null);
    onStartCrawl({
      seedUrl: normalized,
      strategy,
      maxDepth: strategy === 'single' ? 0 : maxDepth,
      maxPages: strategy === 'single' ? 1 : maxPages,
      sameDomain,
      jsRendering: false,
      goalQuery: goalQuery.trim() || extractionInstruction.trim() || undefined,
      extractionInstruction: extractionInstruction.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="spider-quick-config-popover"
      className="absolute bottom-full mb-2 left-3 right-3 z-50 max-h-[65vh] overflow-y-auto overscroll-contain mx-auto w-auto max-w-md rounded-2xl border border-cyan-500/30 bg-[#0E1524] text-slate-100 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Bug className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-semibold text-white">
            {isRtl ? 'خزنده وب بدون توکن (Spider)' : 'Zero-Token Spider Crawl'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isRtl ? 'بستن' : 'Close'}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        onKeyDown={(e) => {
          if (
            e.key === 'Enter' &&
            !e.shiftKey &&
            e.target instanceof HTMLInputElement &&
            e.target.type !== 'checkbox' &&
            e.target.type !== 'range'
          ) {
            handleSubmit(e);
          }
        }}
        className="min-w-0 space-y-3 p-3 text-xs"
      >
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isRtl ? 'آدرس شروع (URL)' : 'Seed URL'}
          </label>
          <input
            aria-label={isRtl ? 'نشانی شروع خزش' : 'Crawl seed URL'}
            type="text"
            dir="ltr"
            data-testid="spider-url-input"
            value={seedUrl}
            onChange={(e) => {
              setSeedUrl(e.target.value);
              if (urlError) setUrlError(null);
            }}
            placeholder="https://docs.example.com"
            className="w-full min-w-0 rounded-lg border border-white/15 bg-slate-950/90 px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          {urlError && (
            <p className="mt-1 text-[11px] text-rose-300">{urlError}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isRtl ? 'استراتژی خزش' : 'Crawl Strategy'}
          </label>
          <div className="grid min-w-0 grid-cols-2 gap-1.5">
            {(['single', 'relevance', 'bfs', 'dfs'] as CrawlStrategy[]).map(
              (item) => {
                const active = strategy === item;
                const meta = STRATEGY_META[item];
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStrategy(item)}
                    className={`min-w-0 rounded-lg border px-2 py-1.5 text-center text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {isRtl ? meta.shortFa : meta.shortEn}
                  </button>
                );
              }
            )}
          </div>
        </div>

        {strategy !== 'single' && (
          <div className="grid min-w-0 grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="mb-1 flex min-w-0 items-center justify-between gap-1 text-[11px] text-slate-300">
                <span>{isRtl ? 'حداکثر عمق' : 'Max Depth'}</span>
                <span className="font-mono text-cyan-300">{maxDepth}</span>
              </label>
              <input
                aria-label={isRtl ? 'حداکثر عمق خزش' : 'Maximum crawl depth'}
                type="range"
                min={1}
                max={4}
                value={maxDepth}
                onChange={(e) => setMaxDepth(Number(e.target.value))}
                className="w-full min-w-0 accent-cyan-400"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1 flex min-w-0 items-center justify-between gap-1 text-[11px] text-slate-300">
                <span>{isRtl ? 'حداکثر صفحه' : 'Max Pages'}</span>
                <span className="font-mono text-cyan-300">{maxPages}</span>
              </label>
              <input
                aria-label={isRtl ? 'حداکثر تعداد صفحات خزش' : 'Maximum crawl pages'}
                type="number"
                min={1}
                max={100}
                value={maxPages}
                onChange={(e) =>
                  setMaxPages(Math.max(1, Math.min(100, Number(e.target.value) || 1)))
                }
                className="w-full min-w-0 rounded-lg border border-white/15 bg-slate-950/90 px-2 py-1 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isRtl ? 'کلیدواژه هدف (اختیاری - رتبه‌بندی BM25)' : 'Goal Keywords (optional BM25 filter)'}
          </label>
          <input
            aria-label={isRtl ? 'کلیدواژه هدف خزش' : 'Crawl goal keywords'}
            type="text"
            value={goalQuery}
            onChange={(e) => setGoalQuery(e.target.value)}
            placeholder={
              isRtl ? 'مثلاً: pricing, API limits, authentication' : 'e.g. pricing, API reference, limits'
            }
            className="w-full min-w-0 rounded-lg border border-white/15 bg-slate-950/90 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-300">
            {isRtl ? 'دستور استخراج (اختیاری)' : 'Extraction instruction (optional)'}
          </label>
          <input
            aria-label={isRtl ? 'دستور استخراج (اختیاری)' : 'Extraction instruction (optional)'}
            type="text"
            data-testid="spider-extraction-instruction-input"
            value={extractionInstruction}
            onChange={(e) => setExtractionInstruction(e.target.value)}
            placeholder={
              isRtl
                ? 'مثلاً: فقط نام و قیمت محصولات را به صورت جدول بده'
                : 'e.g. extract product names and prices as a JSON list'
            }
            className="w-full min-w-0 rounded-lg border border-white/15 bg-slate-950/90 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-0.5 text-[11px] text-slate-300">
          <label className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={sameDomain}
              onChange={(e) => setSameDomain(e.target.checked)}
              className="rounded border-white/20 bg-slate-900 accent-cyan-400"
            />
            <span className="min-w-0 break-words">{isRtl ? 'فقط همین دامنه' : 'Same-domain only'}</span>
          </label>
        </div>

        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 pt-1">
          <span
            dir="ltr"
            className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-400"
            title="/crawl <url> --depth=1 --max=5 --strategy=single"
          >
            /crawl &lt;url&gt; --depth=1 --max=5 --strategy=single
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => handleSubmit()}
            data-testid="spider-start-btn"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
          >
            <Bug className="h-3.5 w-3.5" />
            <span>{isRtl ? 'شروع خزش' : 'Start Crawl'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
