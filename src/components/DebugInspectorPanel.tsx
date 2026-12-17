import React from 'react';
import { AlertTriangle, Braces, ChevronDown, ChevronUp, Copy, Cpu, Globe, Layers, Search, Timer } from 'lucide-react';
import type { PromptEngineDebugMeta } from '../services/promptEngine';
import { DEFAULT_FAST_CHAT_MODEL_ID } from '../services/modelConfig';
import { CodeBlock } from './CodeBlock';

interface DebugInspectorPanelProps {
  debugMeta?: PromptEngineDebugMeta;
  refinedPrompt?: string;
  intent?: string;
  isExpanded: boolean;
  onToggle: () => void;
  isRtl: boolean;
}

const STATUS_BADGE_STYLES: Record<string, string> = {
  compiled: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200',
  bypassed_local: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
  bypassed_model: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  fallback: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
};

const SCRAPE_MODE_BADGE_STYLES: Record<string, string> = {
  none: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
  google_search_only: 'border-sky-500/40 bg-sky-500/15 text-sky-200',
  url_extract_only: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
  url_plus_search: 'border-violet-500/40 bg-violet-500/15 text-violet-200',
};

export const DebugInspectorPanel: React.FC<DebugInspectorPanelProps> = ({
  debugMeta,
  refinedPrompt,
  intent,
  isExpanded,
  onToggle,
  isRtl,
}) => {
  const [copiedDebugJson, setCopiedDebugJson] = React.useState(false);
  if (!debugMeta && !refinedPrompt) return null;

  const status = debugMeta?.status ?? (refinedPrompt ? 'compiled' : 'bypassed_local');
  const displayIntent = debugMeta?.intent ?? intent ?? 'general';
  const complexity = debugMeta?.complexity ?? 'low';
  const domain = debugMeta?.domain ?? 'general';
  const assignedPersona = debugMeta?.assignedPersona ?? 'Technical Assistant';
  const scrapeMode = debugMeta?.scrapeMode ?? 'none';
  const searchQueries = Array.isArray(debugMeta?.searchQueries) ? debugMeta.searchQueries : [];
  const stage1Model = debugMeta?.stage1Model ?? 'local-pre-router';
  const stage2Model = debugMeta?.stage2Model ?? DEFAULT_FAST_CHAT_MODEL_ID;
  const attemptedModels = Array.isArray(debugMeta?.attemptedModels)
    ? debugMeta.attemptedModels
    : [];
  const orchestrationSteps = Array.isArray(debugMeta?.orchestrationSteps)
    ? debugMeta.orchestrationSteps
    : [];
  const errorCode = typeof debugMeta?.errorCode === 'string' ? debugMeta.errorCode : '';
  const errorDetail = typeof debugMeta?.errorDetail === 'string' ? debugMeta.errorDetail : '';
  const hasErrorDiagnostics = Boolean(errorCode || errorDetail);
  const latencyMs = typeof debugMeta?.latencyMs === 'number' ? debugMeta.latencyMs : 0;
  const routePath = debugMeta?.routePath;
  const routeReasonCode = debugMeta?.routeReasonCode;
  const routeReasonLabel = debugMeta?.routeReasonLabel;
  const failoverNotice = debugMeta?.failoverNotice;
  const compiledPrompt = debugMeta?.compiledPrompt || refinedPrompt || '';

  return (
    <div
      dir="ltr"
      data-testid="ai-debug-inspector"
      className={`typo-code mb-2.5 w-full max-w-full overflow-hidden rounded-lg border bg-[#161B22] text-left font-mono text-[11px] text-[#D4D4D4] ${
        hasErrorDiagnostics ? 'border-rose-500/50' : 'border-[#3E4451]'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 transition-colors hover:bg-[#1E242E]"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Braces className="h-3.5 w-3.5 shrink-0 text-[#56B6C2]" />
          <span className="typo-heading font-semibold text-[#61AFEF]">
            {isRtl ? 'دیباگ پرامپت' : 'Prompt Debug'}
          </span>
          <span
            className={`typo-hud rounded border px-1.5 py-0.5 text-[10px] font-medium ${
              STATUS_BADGE_STYLES[status] ?? STATUS_BADGE_STYLES.compiled
            }`}
          >
            {status}
          </span>
          {errorCode && (
            <span
              data-testid="ai-debug-error-badge"
              className="typo-hud inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-200"
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              {errorCode}
            </span>
          )}
          {routePath && (
            <span
              data-testid="ai-debug-route-path"
              className={`typo-hud rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                routePath === 'gemini-failover' || routePath === 'vercel-failover'
                  ? 'border-amber-500/45 bg-amber-500/15 text-amber-200'
                  : routePath === 'render-ai'
                    ? 'border-violet-500/45 bg-violet-500/15 text-violet-200'
                    : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              {routePath}
            </span>
          )}
          {scrapeMode !== 'none' && (
            <span
              className={`typo-hud rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                SCRAPE_MODE_BADGE_STYLES[scrapeMode] ?? SCRAPE_MODE_BADGE_STYLES.google_search_only
              }`}
            >
              {scrapeMode}
            </span>
          )}
          <span className="typo-hud inline-flex items-center gap-0.5 text-[10px] text-[#98C379]">
            <Timer className="h-3 w-3" />
            {latencyMs}ms
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[10px] text-slate-400">
          <span>
            {isExpanded
              ? isRtl
                ? 'بستن'
                : 'Hide'
              : isRtl
                ? 'جزئیات'
                : 'Inspect'}
          </span>
          {isExpanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </span>
      </button>

      {isExpanded && (
        <div className="space-y-2 border-t border-[#3E4451]/80 bg-[#0D1117]/80 p-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              data-testid="ai-debug-copy-json"
              onClick={async () => {
                const payload = JSON.stringify({ intent: displayIntent, debugMeta, refinedPrompt }, (_key, value) => {
                  if (typeof value !== 'string') return value;
                  return value
                    .replace(/Bearer\s+[^\s,;"']+/gi, 'Bearer [redacted]')
                    .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[redacted-key]')
                    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted-key]')
                    .replace(/sk-(?:or-v1-)?[A-Za-z0-9_-]{16,}/gi, '[redacted-key]')
                    .replace(/(api[_-]?key|token|authorization)[=: ]+[^\s,;&"']+/gi, '$1=[redacted]');
                }, 2);
                try {
                  await navigator.clipboard.writeText(payload);
                  setCopiedDebugJson(true);
                  window.setTimeout(() => setCopiedDebugJson(false), 1800);
                } catch {
                  setCopiedDebugJson(false);
                }
              }}
              className="inline-flex items-center gap-1 rounded border border-cyan-500/35 bg-cyan-500/10 px-2 py-1 text-[10px] text-cyan-200 hover:bg-cyan-500/20"
            >
              <Copy className="h-3 w-3" />
              {copiedDebugJson ? (isRtl ? 'کپی شد' : 'Copied') : (isRtl ? 'کپی JSON دیباگ' : 'Copy Debug JSON')}
            </button>
          </div>
          {hasErrorDiagnostics && (
            <div
              data-testid="ai-debug-error-detail"
              className="space-y-1 rounded border border-rose-500/45 bg-rose-500/10 p-2 text-[11px] text-rose-100"
            >
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>upstreamError{errorCode ? `: ${errorCode}` : ''}</span>
              </div>
              {errorDetail && (
                <div className="break-words whitespace-pre-wrap leading-relaxed text-rose-200/95">
                  {errorDetail}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-1.5 text-[10px] sm:grid-cols-2">
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1">
              <span className="text-[#6E7681]">status: </span>
              <span className="text-[#98C379]">{status}</span>
            </div>
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1">
              <span className="text-[#6E7681]">intent: </span>
              <span className="text-[#E5C07B]">{displayIntent}</span>
            </div>
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1">
              <span className="text-[#6E7681]">complexity: </span>
              <span className="text-[#C678DD]">{complexity}</span>
            </div>
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1">
              <span className="text-[#6E7681]">domain: </span>
              <span className="text-[#56B6C2]">{domain}</span>
            </div>
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1 sm:col-span-2">
              <span className="inline-flex items-center gap-1 text-[#6E7681]">
                <Globe className="h-3 w-3" />
                scrapeMode:{' '}
              </span>
              <span
                data-testid="ai-debug-scrape-mode"
                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                  SCRAPE_MODE_BADGE_STYLES[scrapeMode] ?? SCRAPE_MODE_BADGE_STYLES.none
                }`}
              >
                {scrapeMode}
              </span>
            </div>
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1 sm:col-span-2">
              <span className="text-[#6E7681]">assignedPersona: </span>
              <span className="text-[#E09F5A]">{assignedPersona}</span>
            </div>
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1">
              <span className="inline-flex items-center gap-1 text-[#6E7681]">
                <Cpu className="h-3 w-3" />
                stage1Model:{' '}
              </span>
              <span className="text-[#9CDCFE]">{stage1Model}</span>
            </div>
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1">
              <span className="inline-flex items-center gap-1 text-[#6E7681]">
                <Cpu className="h-3 w-3" />
                stage2Model:{' '}
              </span>
              <span className="text-[#9CDCFE]">{stage2Model}</span>
            </div>
            {attemptedModels.length > 0 && (
              <div
                data-testid="ai-debug-attempted-models"
                className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1 sm:col-span-2"
              >
                <span className="text-[#6E7681]">attemptedModels: </span>
                <span className="text-[#E5C07B]">{attemptedModels.join(' → ')}</span>
              </div>
            )}
            <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1 sm:col-span-2">
              <span className="text-[#6E7681]">latencyMs: </span>
              <span className="text-[#B5CEA8]">{latencyMs} ms</span>
            </div>
            {(routePath || routeReasonCode || failoverNotice) && (
              <div className="min-w-0 break-words rounded border border-[#3E4451]/60 bg-[#161B22] px-2 py-1 sm:col-span-2">
                <span className="text-[#6E7681]">routePath: </span>
                <span className="text-amber-200">{routePath ?? 'auto'}</span>
                {routeReasonCode ? (
                  <span className="ml-2 text-cyan-300">[{routeReasonCode}]</span>
                ) : null}
                {routeReasonLabel ? (
                  <span className="ml-2 text-slate-300">· {routeReasonLabel}</span>
                ) : null}
                {failoverNotice ? (
                  <span className="ml-2 text-slate-300">— {failoverNotice}</span>
                ) : null}
              </div>
            )}
          </div>

          <div className="space-y-1" data-testid="ai-debug-search-queries">
            <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#56B6C2]">
              <Search className="h-3 w-3" />
              <span>searchQueries ({searchQueries.length}):</span>
            </p>
            {searchQueries.length > 0 ? (
              <ul className="space-y-1">
                {searchQueries.map((q, idx) => (
                  <li
                    key={`${idx}-${q}`}
                    dir="auto"
                    className="break-words rounded border border-[#3E4451]/70 bg-[#1E1E1E] px-2 py-1 text-[11px] text-[#98C379]"
                  >
                    {idx + 1}. {q}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded border border-[#3E4451]/50 bg-[#161B22] px-2 py-1 text-[10px] text-[#6E7681]">
                []
              </div>
            )}
          </div>

          {orchestrationSteps.length > 0 && (
            <div className="space-y-1" data-testid="ai-debug-orchestration-steps">
              <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-300">
                <Layers className="h-3 w-3" />
                <span>orchestrationSteps ({orchestrationSteps.length}):</span>
              </p>
              <ul className="space-y-1">
                {orchestrationSteps.map((step, idx) => (
                  <li
                    key={`${idx}-${step.stage}-${step.model}`}
                    className="rounded border border-[#3E4451]/70 bg-[#1E1E1E] px-2 py-1.5 text-[10px]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded border px-1 py-0.5 text-[9px] font-semibold uppercase ${
                            step.stage === 'aggregator'
                              ? 'border-violet-500/45 bg-violet-500/15 text-violet-200'
                              : step.stage === 'prompt_engineering'
                                ? 'border-cyan-500/45 bg-cyan-500/15 text-cyan-200'
                                : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                          }`}
                        >
                          {step.stage}
                        </span>
                        <span className="font-semibold text-[#9CDCFE]">{step.model}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={
                            step.status === 'ok'
                              ? 'text-emerald-300'
                              : step.status === 'error'
                                ? 'text-rose-300'
                                : 'text-amber-300'
                          }
                        >
                          {step.status}
                        </span>
                        <span className="text-[#98C379]">{step.latencyMs}ms</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400">{step.role}</p>
                    {step.summary && (
                      <p dir="auto" className="mt-0.5 break-words text-[10px] text-slate-300">
                        {step.summary}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {debugMeta?.reasoningContent && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-[#C678DD]">reasoningContent:</p>
              <div className="max-h-40 overflow-y-auto break-words rounded border border-[#3E4451]/70 bg-[#1E1E1E] p-2 text-[11px] leading-relaxed text-[#D4D4D4] whitespace-pre-wrap">
                {debugMeta.reasoningContent}
              </div>
            </div>
          )}

          {compiledPrompt && (
            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-[#61AFEF]">compiledPrompt:</p>
              <div className="max-h-40 overflow-y-auto break-words rounded border border-[#3E4451]/70 bg-[#1E1E1E] p-2 text-[11px] leading-relaxed text-[#D4D4D4] whitespace-pre-wrap">
                {compiledPrompt}
              </div>
            </div>
          )}

          {refinedPrompt && refinedPrompt !== compiledPrompt && (
            <CodeBlock code={refinedPrompt} language="json" />
          )}
        </div>
      )}
    </div>
  );
};
