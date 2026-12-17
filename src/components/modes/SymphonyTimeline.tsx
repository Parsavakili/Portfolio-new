import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Loader2,
  Music,
  Play,
  Square,
  Zap,
} from 'lucide-react';
import { useElapsedTimer } from '../../services/runtime/useElapsedTimer';
import type { OrchestrationLiveState } from '../../services/promptEngine';

const formatMs = (ms?: number): string => {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const LiveDurationBadge: React.FC<{
  active: boolean;
  startedAt?: number;
  elapsedMs?: number;
}> = ({ active, startedAt, elapsedMs }) => {
  const timer = useElapsedTimer({ active, startedAtMs: startedAt });
  const label = active ? timer.formatted : formatMs(elapsedMs);
  return (
    <span
      dir="ltr"
      className="typo-hud font-mono text-[10px] tabular-nums text-slate-300/90"
    >
      {label}
    </span>
  );
};

export interface SymphonyTimelineProps {
  state: OrchestrationLiveState;
  isStreaming?: boolean;
  isRtl: boolean;
  onStopSymphony?: () => void;
  onResumeCheckpoint?: (jobId: string) => void;
}

export const SymphonyTimeline: React.FC<SymphonyTimelineProps> = ({
  state,
  isStreaming,
  isRtl,
  onStopSymphony,
  onResumeCheckpoint,
}) => {
  const [debateOpen, setDebateOpen] = useState(false);
  const timeline = state.symphonyTimeline ?? [];
  const specialists = state.symphonySpecialists ?? [];
  const debateLog = state.symphonyDebateLog ?? [];

  const totalTimer = useElapsedTimer({
    active: Boolean(isStreaming),
    startedAtMs: state.startedAt,
  });

  const canResume =
    !isStreaming &&
    Boolean(state.jobId) &&
    Boolean(state.stoppedByUser || state.canResume);

  return (
    <div
      data-testid="symphony-orchestration-panel"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="mb-2.5 overflow-hidden rounded-xl border border-amber-400/35 bg-[#121622]/95 text-slate-100 shadow-[0_0_20px_rgba(245,158,11,0.12)]"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Music className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="typo-heading truncate text-[11.5px] font-bold text-amber-100">
            {isRtl
              ? 'سمفونی علمی (شورای دانشمندان)'
              : 'Symphony Mode · Council of Scientists'}
          </span>
          {state.resumedFromCheckpoint && (
            <span className="typo-hud text-[10px] font-medium text-cyan-300">
              {isRtl ? '· بازیابی‌شده' : '· Resumed'}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {typeof state.tokensSaved === 'number' && state.tokensSaved > 0 && (
            <span
              dir="ltr"
              className="typo-hud inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-emerald-300"
            >
              <Zap className="h-3 w-3" />
              {state.tokensSaved.toLocaleString()} {isRtl ? 'توکن صرفه‌جویی' : 'saved'}
            </span>
          )}

          {isStreaming && (state.heartbeatsReceived ?? 0) > 0 && (
            <span
              dir="ltr"
              title={isRtl ? 'سیگنال زنده بدون تایم‌اوت' : 'Zero-timeout live heartbeat'}
              className="typo-hud inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-amber-300/90"
            >
              <Activity className="h-3 w-3" />
              {state.heartbeatsReceived}
            </span>
          )}

          <span
            dir="ltr"
            data-testid="symphony-elapsed-timer"
            className="typo-hud inline-flex items-center gap-1 font-mono text-[10.5px] tabular-nums text-slate-200"
          >
            <Clock className="h-3 w-3 text-amber-400" />
            {isStreaming ? totalTimer.formatted : formatMs(state.elapsedMs)}
          </span>

          {isStreaming && onStopSymphony && (
            <button
              type="button"
              data-testid="symphony-stop-btn"
              onClick={onStopSymphony}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>{isRtl ? 'توقف سمفونی' : 'Stop Symphony'}</span>
            </button>
          )}

          {canResume && onResumeCheckpoint && state.jobId && (
            <button
              type="button"
              data-testid="symphony-resume-btn"
              onClick={() => onResumeCheckpoint(state.jobId!)}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-400/45 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/35"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              <span>{isRtl ? 'ادامه از آخرین نقطه ذخیره' : 'Resume from Last Checkpoint'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2 p-2.5">
        {state.fallbackNotice && (
          <div
            data-testid="orchestration-fallback-banner"
            className="flex items-start gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/12 px-2.5 py-1.5 text-[10px] text-amber-100"
          >
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-300" />
            <span>{state.fallbackNotice}</span>
          </div>
        )}

        {/* 4-Stage Orchestra Timeline */}
        {timeline.length > 0 && (
          <div
            data-testid="symphony-timeline"
            className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
          >
            {timeline.map((stage) => {
              const isRunning = stage.status === 'running';
              const isDone = stage.status === 'done';
              const isFb = stage.status === 'fallback';
              return (
                <div
                  key={stage.id}
                  data-testid={`symphony-stage-${stage.id}`}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[10.5px] transition-colors ${
                    isRunning
                      ? 'border-amber-400/60 bg-amber-500/15 text-amber-50'
                      : isDone
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                        : isFb
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                          : 'border-white/10 bg-white/[0.02] text-slate-400'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {isRunning ? (
                      <Loader2 className="h-3 w-3 animate-spin text-amber-300" />
                    ) : isDone ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    ) : isFb ? (
                      <AlertTriangle className="h-3 w-3 text-amber-300" />
                    ) : (
                      <span className="inline-block h-2 w-2 rounded-full bg-slate-600" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="typo-ui truncate font-semibold leading-tight">
                        {isRtl ? stage.labelFa : stage.labelEn}
                      </span>
                      {(isRunning || typeof stage.elapsedMs === 'number') && (
                        <LiveDurationBadge
                          active={isRunning}
                          startedAt={stage.startedAt}
                          elapsedMs={stage.elapsedMs}
                        />
                      )}
                    </div>
                    {stage.detail && (
                      <div className="mt-0.5 truncate text-[9.5px] leading-tight text-slate-300/80">
                        {stage.detail}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Per-Specialist Live Timers Row */}
        {specialists.length > 0 && (
          <div className="divide-y divide-white/5 rounded-lg border border-white/10 bg-slate-950/60">
            {specialists.map((spec) => {
              const running = spec.status === 'running';
              const done = spec.status === 'done';
              const fb = spec.status === 'fallback';
              return (
                <div
                  key={spec.id}
                  data-testid={`symphony-specialist-${spec.id}`}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[10px]"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    {running ? (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-amber-300" />
                    ) : done ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                    ) : fb ? (
                      <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
                    ) : (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-600" />
                    )}
                    <span className="truncate font-medium text-slate-200">
                      {spec.role}
                    </span>
                    <span dir="ltr" className="hidden truncate font-mono text-[9.5px] text-slate-400 sm:inline">
                      {spec.model}
                    </span>
                  </div>
                  <LiveDurationBadge
                    active={running}
                    startedAt={spec.startedAt}
                    elapsedMs={spec.elapsedMs}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible Scientists' Debate Log */}
        {debateLog.length > 0 && (
          <div className="border-t border-white/10 pt-2">
            <button
              type="button"
              data-testid="symphony-debate-toggle"
              aria-expanded={debateOpen}
              onClick={() => setDebateOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 text-[10.5px] font-semibold text-amber-200 transition-colors hover:border-amber-400/40 hover:bg-amber-500/10"
            >
              <span>
                {isRtl
                  ? `مشاهده گزارش بحث دانشمندان و داور (${debateLog.length})`
                  : `View Scientists' Debate Log (${debateLog.length})`}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                  debateOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {debateOpen && (
              <div
                data-testid="symphony-debate-log"
                className="mt-2 max-h-72 space-y-1.5 overflow-y-auto pe-1"
              >
                {debateLog.map((entry, idx) => (
                  <div
                    key={`${entry.model}-${idx}`}
                    className="rounded-lg border border-white/10 bg-slate-950/90 p-2.5 text-[10.5px]"
                  >
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="typo-heading font-semibold text-amber-200">
                        {entry.role}
                      </span>
                      <span
                        dir="ltr"
                        className="typo-hud font-mono text-[9.5px] tabular-nums text-slate-400"
                      >
                        {entry.model} · {(entry.latencyMs / 1000).toFixed(1)}s
                        {entry.tokensSaved ? ` · ${entry.tokensSaved} saved` : ''}
                      </span>
                    </div>
                    <p className="typo-editorial whitespace-pre-wrap text-[10.5px] leading-relaxed text-slate-300">
                      {entry.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
