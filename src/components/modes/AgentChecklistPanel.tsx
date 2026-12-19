import React from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  FileText,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  XCircle,
} from 'lucide-react';
import { useElapsedTimer } from '../../services/runtime/useElapsedTimer';
import type {
  AgentChecklistStep,
  OrchestrationLiveState,
} from '../../services/promptEngine';

const formatMs = (ms?: number): string => {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const StepTimer: React.FC<{
  active: boolean;
  startedAt?: number;
  elapsedMs?: number;
}> = ({ active, startedAt, elapsedMs }) => {
  const timer = useElapsedTimer({ active, startedAtMs: startedAt });
  return (
    <span dir="ltr" className="typo-hud font-mono text-[10px] tabular-nums text-slate-400">
      {active ? timer.formatted : formatMs(elapsedMs)}
    </span>
  );
};

function AgentToolIcon({ tool }: { tool: AgentChecklistStep['tool'] }) {
  switch (tool) {
    case 'web_search':
      return <Globe className="h-3 w-3 text-emerald-300" />;
    case 'cuopt':
      return <Cpu className="h-3 w-3 text-cyan-300" />;
    case 'artifact':
      return <Code2 className="h-3 w-3 text-violet-300" />;
    case 'document':
      return <FileText className="h-3 w-3 text-amber-300" />;
    case 'reasoning':
    default:
      return <Sparkles className="h-3 w-3 text-sky-300" />;
  }
}

export interface AgentChecklistPanelProps {
  state: OrchestrationLiveState;
  isStreaming?: boolean;
  isRtl: boolean;
  onStopAgent?: () => void;
  onResumeAgent?: (jobId: string) => void;
  onResolveConfirmation?: (approved: boolean) => void;
}

export const AgentChecklistPanel: React.FC<AgentChecklistPanelProps> = ({
  state,
  isStreaming,
  isRtl,
  onStopAgent,
  onResumeAgent,
  onResolveConfirmation,
}) => {
  const steps = state.agentSteps ?? [];
  const totalTimer = useElapsedTimer({
    active: Boolean(isStreaming),
    startedAtMs: state.startedAt,
  });

  const canResume =
    !isStreaming &&
    Boolean(state.jobId) &&
    Boolean(state.agentStoppedByUser || state.stoppedByUser || state.canResume);

  return (
    <div
      data-testid="autonomous-agent-panel"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="mb-2.5 overflow-hidden rounded-xl border border-emerald-400/35 bg-[#0E191B]/95 text-slate-100 shadow-[0_0_20px_rgba(16,185,129,0.12)]"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Bot className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="typo-heading truncate text-[11.5px] font-bold text-emerald-100">
            {isRtl ? 'عامل خودکار هدفمند (ReAct)' : 'Autonomous Agent Loop (ReAct)'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isStreaming && (state.heartbeatsReceived ?? 0) > 0 && (
            <span
              dir="ltr"
              className="typo-hud inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-emerald-300/90"
            >
              <Activity className="h-3 w-3" />
              {state.heartbeatsReceived}
            </span>
          )}

          <span
            dir="ltr"
            data-testid="agent-elapsed-timer"
            className="typo-hud inline-flex items-center gap-1 font-mono text-[10.5px] tabular-nums text-slate-200"
          >
            <Clock className="h-3 w-3 text-emerald-400" />
            {isStreaming ? totalTimer.formatted : formatMs(state.elapsedMs)}
          </span>

          {isStreaming && onStopAgent && (
            <button
              type="button"
              data-testid="ai-stop-agent-btn"
              onClick={onStopAgent}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-400/50 bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>{isRtl ? 'توقف ایجنت' : 'Stop Agent'}</span>
            </button>
          )}

          {canResume && onResumeAgent && state.jobId && (
            <button
              type="button"
              data-testid="agent-resume-btn"
              onClick={() => onResumeAgent(state.jobId!)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/35"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              <span>{isRtl ? 'ادامه از آخرین نقطه ذخیره' : 'Resume from Last Checkpoint'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2 p-2.5">
        {/* Irreversible Action Confirmation Gate Dialog */}
        {state.pendingConfirmation && (
          <div
            data-testid="agent-confirmation-dialog"
            className="rounded-xl border border-amber-400/55 bg-amber-500/15 p-3 text-xs text-amber-50"
          >
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold text-amber-100">
                  {isRtl
                    ? 'تاییدیه اقدام حساس و غیرقابل‌بازگشت'
                    : 'Confirmation Required · Irreversible Action'}
                </p>
                <p className="text-[11px] text-amber-100/90">
                  {state.pendingConfirmation.actionDescription}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  <button
                    type="button"
                    data-testid="agent-confirm-approve-btn"
                    onClick={() => onResolveConfirmation?.(true)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isRtl ? 'تایید و ادامه' : 'Approve & Continue'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="agent-confirm-decline-btn"
                    onClick={() => onResolveConfirmation?.(false)}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-400/45 bg-rose-500/20 px-3 py-1 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>{isRtl ? 'لغو این مرحله' : 'Cancel Action'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {!isStreaming && (state.agentStoppedByUser || state.stoppedByUser) && (
          <div
            data-testid="agent-stopped-banner"
            className="flex items-center gap-1.5 rounded-lg border border-slate-400/30 bg-slate-500/15 px-2.5 py-1.5 text-[10.5px] font-medium text-slate-200"
          >
            <Square className="h-3 w-3 shrink-0 fill-current text-amber-300" />
            <span>
              {isRtl
                ? 'اجرای ایجنت توسط کاربر متوقف شد.'
                : 'Execution stopped by user.'}
            </span>
          </div>
        )}

        {(state.phaseLabelEn || state.phaseLabelFa) && (
          <p className="text-[10.5px] font-medium text-emerald-300/90">
            {isRtl
              ? state.phaseLabelFa || state.phaseLabelEn
              : state.phaseLabelEn || state.phaseLabelFa}
          </p>
        )}

        {steps.length > 0 && (
          <div data-testid="agent-checklist" className="space-y-1.5">
            {steps.map((step) => {
              const running = step.status === 'running';
              const retrying = step.status === 'retrying';
              const verified = step.status === 'verified';
              const failed = step.status === 'failed';
              const stopped = step.status === 'stopped';
              const statusLabel = running
                ? isRtl
                  ? 'در حال اجرا...'
                  : 'Running...'
                : retrying
                  ? isRtl
                    ? 'تلاش مجدد ↻'
                    : 'Retrying ↻'
                  : verified
                    ? isRtl
                      ? 'تایید شد ✓'
                      : 'Verified ✓'
                    : failed
                      ? isRtl
                        ? 'ناموفق'
                        : 'Failed'
                      : stopped
                        ? isRtl
                          ? 'متوقف'
                          : 'Stopped'
                        : isRtl
                          ? 'در انتظار'
                          : 'Pending';

              return (
                <div
                  key={step.id}
                  data-testid={`agent-step-${step.index}`}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[10.5px] ${
                    running
                      ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-50'
                      : retrying
                        ? 'border-amber-400/55 bg-amber-500/15 text-amber-50'
                        : verified
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                          : failed || stopped
                            ? 'border-rose-400/35 bg-rose-500/10 text-rose-100'
                            : 'border-white/10 bg-white/[0.02] text-slate-400'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {running ? (
                      <Loader2 className="h-3 w-3 animate-spin text-emerald-300" />
                    ) : retrying ? (
                      <RefreshCw className="h-3 w-3 animate-spin text-amber-300" />
                    ) : verified ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    ) : failed || stopped ? (
                      <XCircle className="h-3 w-3 text-rose-300" />
                    ) : (
                      <span className="inline-block h-2 w-2 rounded-full bg-slate-600" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="typo-ui font-semibold leading-snug">
                        {step.index}. {step.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="typo-hud inline-flex items-center gap-1 font-mono text-[9.5px] text-slate-300">
                          <AgentToolIcon tool={step.tool} />
                          <span>{step.tool}</span>
                        </span>
                        <span className="typo-hud text-[9.5px] font-medium text-slate-300">
                          {statusLabel}
                        </span>
                        {(running || retrying || typeof step.elapsedMs === 'number') && (
                          <StepTimer
                            active={running || retrying}
                            startedAt={step.startedAt}
                            elapsedMs={step.elapsedMs}
                          />
                        )}
                      </div>
                    </div>

                    {step.summary && (
                      <p className="mt-0.5 text-[9.5px] leading-snug text-slate-300/85">
                        {step.summary}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
