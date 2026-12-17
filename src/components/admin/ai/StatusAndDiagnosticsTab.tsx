import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  RefreshCw,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { SiteSettings } from '../../../store/useSiteSettingsStore';
import { ADMIN_INPUT_CLASS, AdminCard } from '../AdminControlPrimitives';
import type { AdminAiDiagnosticsState } from './useAdminAiDiagnostics';

interface StatusAndDiagnosticsTabProps {
  draft: SiteSettings;
  isFa: boolean;
  diagnostics: AdminAiDiagnosticsState;
}

const DEFAULT_SMOKE_MODES = [
  { mode: 'conductor-json-repair', status: 'pending', checks: {}, detail: 'Conductor JSON repair' },
  { mode: 'specialist-routing', status: 'pending', checks: {}, detail: 'Specialist routing' },
  { mode: 'checkpointing', status: 'pending', checks: {}, detail: 'Checkpoint save/restore' },
  { mode: 'fallback', status: 'pending', checks: {}, detail: 'Fallback-chain wiring' },
];

const WATERFALL_HEADERS = [
  'Time',
  'Mode / model',
  'Provider · key slot',
  'Stage',
  'HB',
  'Chunks',
  'Thinking',
  'Content',
  'Saved',
  'Elapsed',
  'Status',
];

export const StatusAndDiagnosticsTab: React.FC<StatusAndDiagnosticsTabProps> = ({
  draft,
  isFa,
  diagnostics,
}) => {
  const {
    diagnosticModels,
    pingResults,
    pingLoading,
    smokeResult,
    smokeLoading,
    filteredRequestLogs,
    requestFilter,
    setRequestFilter,
    diagnosticError,
    copiedDiagnostics,
    serverStatus,
    statusLoading,
    statusError,
    testPrompt,
    setTestPrompt,
    testLoading,
    testError,
    testResult,
    samplePrompt,
    setSamplePrompt,
    previewLoading,
    previewError,
    previewResult,
    loadServerStatus,
    loadDiagnostics,
    runSingleModelPing,
    runAllModelPings,
    runDiagnosticsSmoke,
    copyDiagnosticsJson,
    handleRunLiveTest,
    handleRunPreview,
  } = diagnostics;

  return (
    <div className="space-y-4">
      <AdminCard
        title={
          isFa
            ? 'سلامت سرور جمنای، کلید API و آمار لحظه‌ای'
            : 'Gemini Server Health, API Key Status & Telemetry'
        }
        description={
          isFa
            ? 'وضعیت اتصال سرور به Gemini API و آمار درخواست‌ها از زمان روشن شدن سرور را مشاهده کنید. کلید API فقط در Settings > Secrets نگهداری می‌شود.'
            : 'Verify server-side Gemini API key wiring and inspect live request metrics. API keys are managed strictly via Settings > Secrets.'
        }
        action={
          <button
            type="button"
            data-testid="ai-status-refresh"
            onClick={() => void loadServerStatus()}
            disabled={statusLoading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${statusLoading ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'به‌روزرسانی' : 'Refresh'}</span>
          </button>
        }
      >
        {statusError && (
          <p className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            {statusError}
          </p>
        )}

        {serverStatus && !serverStatus.keyConfigured && (
          <div className="mb-3 flex items-start gap-2.5 rounded-xl border border-amber-500/45 bg-amber-500/10 p-3 text-[11px] text-amber-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-bold">
                {isFa
                  ? 'کلید GEMINI_API_KEY روی سرور تنظیم نشده است'
                  : 'GEMINI_API_KEY is not configured on the server'}
              </p>
              <p className="mt-1 leading-relaxed text-amber-200/90">
                {isFa
                  ? 'برای فعال‌سازی پاسخ‌های هوش مصنوعی، کلید رایگان Gemini را در بخش Settings > Secrets با نام GEMINI_API_KEY ثبت کنید.'
                  : 'Add your Gemini API key under Settings > Secrets using the exact variable name GEMINI_API_KEY.'}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <p className="text-[10px] text-slate-400">
              {isFa ? 'وضعیت کلیدهای API' : 'API Key Status'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                {serverStatus?.keyConfigured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-[11px] font-bold text-emerald-300">Gemini</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-[11px] font-bold text-amber-300">
                      {serverStatus ? 'Gemini' : '—'}
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-1">
                {serverStatus?.nvidiaKeyConfigured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-[11px] font-bold text-emerald-300">NVIDIA</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-[11px] font-medium text-slate-400">
                      {serverStatus ? 'NVIDIA' : '—'}
                    </span>
                  </>
                )}
              </div>
              <div
                className="flex items-center gap-1"
                title={
                  isFa
                    ? 'کلید پشتیبان خودکار انویدیا (CHATBOTHELPER_API_KEY) در زمان محدودیت سهمیه'
                    : 'Automatic NVIDIA failover key (CHATBOTHELPER_API_KEY) on rate/quota limits'
                }
              >
                {serverStatus?.chatbothelperKeyConfigured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400" />
                    <span className="text-[11px] font-bold text-cyan-300">
                      Chatbothelper
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 text-slate-500" />
                    <span className="text-[11px] font-medium text-slate-400">
                      {serverStatus ? 'Chatbothelper' : '—'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <p className="text-[10px] text-slate-400">
              {isFa ? 'مدل فعال سرور' : 'Active Model'}
            </p>
            <p
              dir="ltr"
              className="mt-1 truncate font-mono text-[11px] font-bold text-cyan-300"
            >
              {serverStatus?.model ?? draft.aiModel}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <p className="text-[10px] text-slate-400">
              {isFa ? 'کل درخواست / موفق' : 'Requests / Success'}
            </p>
            <p
              dir="ltr"
              className="mt-1 font-mono text-xs font-bold tabular-nums text-white"
            >
              {serverStatus
                ? `${serverStatus.telemetry.totalRequests} / ${serverStatus.telemetry.totalSuccess}`
                : '—'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
            <p className="text-[10px] text-slate-400">
              {isFa ? 'زمان پاسخ اخیر / مسدودشده' : 'Last Latency / Blocked'}
            </p>
            <p
              dir="ltr"
              className="mt-1 font-mono text-xs font-bold tabular-nums text-slate-200"
            >
              {serverStatus
                ? `${
                    serverStatus.telemetry.lastLatencyMs != null
                      ? `${serverStatus.telemetry.lastLatencyMs}ms`
                      : '—'
                  } · ${serverStatus.telemetry.blockedCount}`
                : '—'}
            </p>
          </div>
        </div>
      </AdminCard>

      {/* End-to-End Live Test Chat Against Gemini */}
      <AdminCard
        title={
          isFa
            ? 'تست زنده چت با جمنای (با تنظیمات فعلی پیش‌نویس)'
            : 'End-to-End Live Gemini Test Chat (Uses Draft Overrides)'
        }
        description={
          isFa
            ? 'قبل از ذخیره نهایی هم می‌توانید پیام آزمایشی بفرستید تا پاسخ واقعی مدل، مدل انتخابی، عمق استدلال و فیلتر موضوعات ممنوعه را امتحان کنید.'
            : 'Send a live test prompt directly to Gemini with your current unsaved draft instructions, model, thinking depth, and blocked topics.'
        }
      >
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              aria-label={isFa ? 'متن پیام آزمایشی زنده' : 'Live test message'}
              data-testid="ai-live-test-input"
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
            <button
              type="button"
              data-testid="ai-live-test-btn"
              onClick={() => void handleRunLiveTest()}
              disabled={!testPrompt.trim() || testLoading}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>
                {testLoading
                  ? isFa
                    ? 'در حال ارسال...'
                    : 'Running...'
                  : isFa
                    ? 'ارسال تست زنده'
                    : 'Run Live Test'}
              </span>
            </button>
          </div>

          {testError && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
              {testError}
            </p>
          )}

          {testResult && (
            <div
              data-testid="ai-live-test-output"
              className="space-y-2 rounded-xl border border-emerald-500/35 bg-slate-950/90 p-3 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <span className="font-mono text-emerald-300">{testResult.model}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isFa ? 'استدلال:' : 'Thinking:'}{' '}
                  <strong>{testResult.thinkingLevel}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isFa ? 'نوع:' : 'Intent:'} <strong>{testResult.intent}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span dir="ltr" className="font-mono tabular-nums">
                  {testResult.latencyMs}ms
                </span>
                {testResult.blocked && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-300">
                      {isFa ? 'مسدودشده توسط خط قرمز' : 'Blocked by guardrail'}
                    </span>
                  </>
                )}
              </div>
              <p className="whitespace-pre-wrap leading-relaxed text-slate-100">
                {testResult.reply}
              </p>
            </div>
          )}
        </div>
      </AdminCard>

      {/* Backend Prompt Optimizer Dry-Run */}
      <AdminCard
        title={
          isFa
            ? 'آزمایشگاه تمیزسازی و بهینه‌سازی پرامپت بک‌اند'
            : 'Backend Prompt Optimizer Live Preview'
        }
        description={
          isFa
            ? 'پیام خام وارد کنید تا بدون مصرف سهمیه جمنای، خروجی تمیزسازی و تزریق کانتکست بک‌اند را بررسی کنید.'
            : 'Inspect how the backend cleans, classifies, checks guardrails, and enriches prompts before calling Gemini (zero API quota used).'
        }
      >
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              aria-label={
                isFa
                  ? 'نمونه متن برای آزمایش بهینه‌ساز پرامپت'
                  : 'Sample text for prompt optimizer preview'
              }
              data-testid="ai-optimizer-sample-input"
              value={samplePrompt}
              onChange={(e) => setSamplePrompt(e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
            <button
              type="button"
              data-testid="ai-optimizer-preview-btn"
              onClick={() => void handleRunPreview()}
              disabled={!samplePrompt.trim() || previewLoading}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {previewLoading
                  ? isFa
                    ? 'در حال تحلیل...'
                    : 'Testing...'
                  : isFa
                    ? 'پیش‌نمایش پرامپت تمیز'
                    : 'Preview Optimized Prompt'}
              </span>
            </button>
          </div>

          {previewError && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
              {previewError}
            </p>
          )}

          {previewResult && (
            <div
              data-testid="ai-optimizer-preview-output"
              className="space-y-2 rounded-xl border border-cyan-500/30 bg-slate-950/90 p-3 text-[11px]"
            >
              <div className="flex flex-wrap items-center gap-3 text-slate-300">
                <span>
                  <strong className="text-cyan-300">
                    {isFa ? 'نوع سوال:' : 'Intent:'}
                  </strong>{' '}
                  {previewResult.intent}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-cyan-300">
                    {isFa ? 'زبان خروجی:' : 'Target Language:'}
                  </strong>{' '}
                  {previewResult.targetLanguage}
                </span>
                {previewResult.hadInjectionAttempt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-300">
                      {isFa
                        ? 'تلاش تزریق دستور خنثی شد'
                        : 'Prompt-injection sanitized'}
                    </span>
                  </>
                )}
                {previewResult.matchedBlockedTopic && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-rose-300">
                      {isFa
                        ? `تطابق با موضوع مسدود: «${previewResult.matchedBlockedTopic}»`
                        : `Blocked topic hit: "${previewResult.matchedBlockedTopic}"`}
                    </span>
                  </>
                )}
              </div>
              <pre
                dir="auto"
                className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-[#040812] p-2.5 font-mono text-[11px] leading-relaxed text-slate-200"
              >
                {previewResult.optimizedUserPrompt}
              </pre>
            </div>
          )}
        </div>
      </AdminCard>

      <AdminCard
        title={
          isFa
            ? 'تشخیص زنده مدل‌ها و آبشار درخواست‌ها'
            : 'Live Model Diagnostics & Request Waterfall'
        }
        description={
          isFa
            ? '۱۶ اتصال مستقیم مدل را بررسی کنید؛ کلیدها هرگز در گزارش تشخیصی ذخیره نمی‌شوند.'
            : 'Probe all 16 direct model bindings and inspect the in-memory, strictly masked last-50 request trace.'
        }
        action={
          <button
            type="button"
            onClick={() => void copyDiagnosticsJson()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
          >
            <Copy className="h-3.5 w-3.5" />
            {copiedDiagnostics
              ? isFa
                ? 'کپی شد'
                : 'Copied'
              : isFa
                ? 'کپی JSON دیباگ'
                : 'Copy Debug JSON'}
          </button>
        }
      >
        {diagnosticError && (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200"
          >
            {diagnosticError}
          </p>
        )}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runAllModelPings()}
            disabled={pingLoading !== null || diagnosticModels.length === 0}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-cyan-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${pingLoading === 'all' ? 'animate-spin' : ''}`}
            />
            {pingLoading === 'all'
              ? isFa
                ? 'در حال بررسی ۱۶ مدل…'
                : 'Testing 16 models…'
              : isFa
                ? 'تست همه ۱۶ مدل'
                : 'Test All 16 Models'}
          </button>
          <button
            type="button"
            onClick={() => void runDiagnosticsSmoke()}
            disabled={smokeLoading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-violet-400/45 bg-violet-500/10 px-3.5 text-xs font-semibold text-violet-100 hover:bg-violet-500/20 disabled:opacity-50"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {smokeLoading
              ? isFa
                ? 'در حال اجرا…'
                : 'Running smoke tests…'
              : isFa
                ? 'تست دود چهارحالته'
                : 'Run Four-Mode Smoke Test'}
          </button>
          <button
            type="button"
            onClick={() => void loadDiagnostics()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs text-slate-200 hover:border-cyan-400/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {isFa ? 'تازه‌سازی لاگ' : 'Refresh log'}
          </button>
        </div>

        <div className="mb-4 grid gap-3 xl:grid-cols-2">
          <section
            className="rounded-xl border border-slate-800 bg-[#080D17]/90 p-3"
            aria-label={isFa ? 'نتایج پینگ مدل‌ها' : 'Model ping results'}
          >
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold text-cyan-100">
                {isFa
                  ? `مدل‌ها (${diagnosticModels.length}/16)`
                  : `Model pings (${diagnosticModels.length}/16)`}
              </h3>
              <span className="text-[10px] text-slate-500">
                OrcaRouter · NVIDIA NIM · Gemini
              </span>
            </div>
            <div className="max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
              {diagnosticModels.map((model) => {
                const result = pingResults[model.internalModelId];
                const tone =
                  result?.status === 'healthy'
                    ? 'text-emerald-300 border-emerald-500/30'
                    : result?.status === 'slow'
                      ? 'text-amber-300 border-amber-500/30'
                      : result
                        ? 'text-rose-300 border-rose-500/30'
                        : 'text-slate-400 border-slate-700';
                return (
                  <div
                    key={model.internalModelId}
                    className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="break-all font-mono text-[10px] text-slate-200">
                          {model.internalModelId}
                        </div>
                        <div className="mt-0.5 text-[9px] text-slate-500">
                          {model.provider} · {model.apiKeySlot}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${tone}`}
                        >
                          {result?.status || 'untested'}
                        </span>
                        <button
                          type="button"
                          aria-label={`${isFa ? 'پینگ' : 'Ping'} ${model.internalModelId}`}
                          onClick={() => void runSingleModelPing(model)}
                          disabled={pingLoading !== null}
                          className="rounded border border-cyan-500/30 px-2 py-1 text-[10px] text-cyan-200 hover:bg-cyan-500/10 disabled:opacity-50"
                        >
                          {pingLoading === model.internalModelId
                            ? '…'
                            : isFa
                              ? 'پینگ'
                              : 'Ping'}
                        </button>
                      </div>
                    </div>
                    {result && (
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[9px] text-slate-400">
                        <span>TTFT {result.ttftMs ?? '—'}ms</span>
                        <span>Total {result.totalMs}ms</span>
                        <span>HTTP {result.httpStatus ?? '—'}</span>
                        <span>Stream {result.supportsStreaming ? 'yes' : 'no'}</span>
                        <span>Thinking {result.detectedThinkingTokens}</span>
                        {result.rawError && (
                          <details className="basis-full">
                            <summary className="cursor-pointer text-rose-300">
                              {isFa
                                ? 'خطای خام (پاک‌سازی‌شده)'
                                : 'Sanitized raw error'}
                            </summary>
                            <pre
                              dir="auto"
                              className="mt-1 whitespace-pre-wrap break-words rounded bg-rose-950/30 p-2 text-rose-200"
                            >
                              {result.rawError}
                            </pre>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {diagnosticModels.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  {isFa
                    ? 'در انتظار اتصال به سرور مدیریتی…'
                    : 'Waiting for the admin diagnostics API…'}
                </p>
              )}
            </div>
          </section>

          <section
            className="rounded-xl border border-slate-800 bg-[#080D17]/90 p-3"
            aria-label={isFa ? 'تست دود چهارحالته' : 'Four-mode smoke test'}
          >
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold text-violet-100">
                {isFa ? 'تست دود ارکستراسیون' : 'Orchestration smoke test'}
              </h3>
              <span
                className={`text-[10px] font-bold ${
                  smokeResult?.ok
                    ? 'text-emerald-300'
                    : smokeResult
                      ? 'text-rose-300'
                      : 'text-slate-500'
                }`}
              >
                {smokeResult
                  ? smokeResult.ok
                    ? isFa
                      ? 'همه سالم'
                      : 'ALL HEALTHY'
                    : isFa
                      ? 'نیازمند بررسی'
                      : 'CHECK FAILURES'
                  : isFa
                    ? 'اجرا نشده'
                    : 'NOT RUN'}
              </span>
            </div>
            <div className="space-y-2">
              {(smokeResult?.modes || DEFAULT_SMOKE_MODES).map((mode) => (
                <div
                  key={mode.mode}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2"
                >
                  <span className="min-w-0">
                    <span className="block font-mono text-[10px] text-slate-200">
                      {mode.mode}
                    </span>
                    <span className="block text-[9px] text-slate-500">
                      {'detail' in mode ? mode.detail : ''}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-[9px] font-bold uppercase ${
                      mode.status === 'healthy'
                        ? 'text-emerald-300'
                        : mode.status === 'failed'
                          ? 'text-rose-300'
                          : 'text-slate-500'
                    }`}
                  >
                    {mode.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-800 bg-[#080D17]/90">
          <div className="flex flex-col gap-2 border-b border-slate-800 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-xs font-bold text-cyan-100">
                {isFa ? 'آبشار آخرین ۵۰ درخواست' : 'Last-50 request waterfall'}
              </h3>
              <p className="mt-0.5 text-[10px] text-slate-500">
                {isFa
                  ? 'حافظه موقت همین نمونه سرور؛ کلیدها ماسک‌شده‌اند.'
                  : 'In-memory per-instance ring buffer · credential values are masked.'}
              </p>
            </div>
            <input
              type="search"
              value={requestFilter}
              onChange={(event) => setRequestFilter(event.target.value)}
              placeholder={
                isFa
                  ? 'فیلتر مدل، مرحله یا وضعیت…'
                  : 'Filter model, stage, provider, status…'
              }
              aria-label={isFa ? 'فیلتر درخواست‌ها' : 'Filter requests'}
              className="h-8 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-[11px] text-slate-100 outline-none focus:border-cyan-400/60 sm:max-w-xs"
            />
          </div>
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full min-w-[1050px] border-collapse text-left font-mono text-[9px]">
              <thead className="sticky top-0 bg-slate-950 text-slate-400">
                <tr>
                  {WATERFALL_HEADERS.map((heading) => (
                    <th
                      key={heading}
                      className="border-b border-slate-800 px-2 py-2 font-semibold"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRequestLogs.map((entry, index) => (
                  <tr
                    key={`${entry.timestamp}-${index}`}
                    className="border-b border-slate-900/80 hover:bg-cyan-950/20"
                  >
                    <td className="whitespace-nowrap px-2 py-2 text-slate-500">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="max-w-[180px] truncate px-2 py-2 text-cyan-100">
                      {entry.modeOrModelId}
                    </td>
                    <td className="px-2 py-2 text-slate-400">
                      {entry.provider}
                      <br />
                      {entry.apiKeySlot}
                    </td>
                    <td className="max-w-[150px] truncate px-2 py-2 text-amber-200">
                      {entry.stage}
                    </td>
                    <td className="px-2 py-2">{entry.heartbeatCount}</td>
                    <td className="px-2 py-2">{entry.chunkCount}</td>
                    <td className="px-2 py-2">{entry.thinkingTokens}</td>
                    <td className="px-2 py-2">{entry.contentTokens}</td>
                    <td className="px-2 py-2">{entry.tokensSavedDeterministic}</td>
                    <td className="whitespace-nowrap px-2 py-2">{entry.elapsedMs}ms</td>
                    <td className="px-2 py-2">
                      <span
                        className={
                          entry.status === 'success'
                            ? 'text-emerald-300'
                            : 'text-rose-300'
                        }
                      >
                        {entry.status}
                      </span>
                      {entry.error && (
                        <details>
                          <summary className="cursor-pointer text-rose-300">
                            {isFa ? 'خطا' : 'error'}
                          </summary>
                          <span
                            dir="auto"
                            className="block max-w-64 whitespace-pre-wrap break-words text-rose-200"
                          >
                            {entry.error}
                          </span>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
                {filteredRequestLogs.length === 0 && (
                  <tr>
                    <td colSpan={11} className="px-3 py-8 text-center text-slate-500">
                      {isFa
                        ? 'درخواستی در گزارش موجود نیست.'
                        : 'No matching requests in the in-memory log.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </AdminCard>
    </div>
  );
};
