import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileCode,
  GraduationCap,
  Loader2,
  Play,
  Square,
} from 'lucide-react';
import { useElapsedTimer } from '../../services/runtime/useElapsedTimer';
import { convertPaperMarkdownToLatex } from '../../services/orchestrationModes';
import type {
  AcademicPaperConfig,
  OrchestrationLiveState,
} from '../../services/promptEngine';

const formatMs = (ms?: number): string => {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export interface PaperProgressViewProps {
  state: OrchestrationLiveState;
  isStreaming?: boolean;
  isRtl: boolean;
  onStopPaper?: () => void;
  onResumePaper?: (jobId: string) => void;
}

export const PaperProgressView: React.FC<PaperProgressViewProps> = ({
  state,
  isStreaming,
  isRtl,
  onStopPaper,
  onResumePaper,
}) => {
  const sections = state.academicSections ?? [];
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
      data-testid="academic-progress-tracker"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="mb-2.5 overflow-hidden rounded-xl border border-sky-400/35 bg-[#0F1729]/95 text-slate-100 shadow-[0_0_20px_rgba(56,189,248,0.12)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <GraduationCap className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="typo-heading truncate text-[11.5px] font-bold text-sky-100">
            {isRtl ? 'استودیو نگارش مقاله علمی' : 'Academic Paper Writer Studio'}
            {state.academicConfig
              ? ` · ${state.academicConfig.format.toUpperCase()}`
              : ''}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {state.citationAudit && (
            <span
              data-testid="academic-citation-audit"
              className={`typo-hud font-mono text-[10px] ${
                state.citationAudit.valid ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {state.citationAudit.valid
                ? isRtl
                  ? `ارجاعات معتبر (${state.citationAudit.totalCitations})`
                  : `Citations OK (${state.citationAudit.totalCitations})`
                : isRtl
                  ? `${state.citationAudit.missingKeys.length} ارجاع نیازمند تطبیق`
                  : `${state.citationAudit.missingKeys.length} citation mismatch`}
            </span>
          )}

          {isStreaming && (state.heartbeatsReceived ?? 0) > 0 && (
            <span
              dir="ltr"
              className="typo-hud inline-flex items-center gap-1 font-mono text-[10px] tabular-nums text-sky-300/90"
            >
              <Activity className="h-3 w-3" />
              {state.heartbeatsReceived}
            </span>
          )}

          <span
            dir="ltr"
            data-testid="academic-elapsed-timer"
            className="typo-hud inline-flex items-center gap-1 font-mono text-[10.5px] tabular-nums text-slate-200"
          >
            <Clock className="h-3 w-3 text-sky-400" />
            {isStreaming ? totalTimer.formatted : formatMs(state.elapsedMs)}
          </span>

          {isStreaming && onStopPaper && (
            <button
              type="button"
              data-testid="academic-stop-btn"
              onClick={onStopPaper}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35"
            >
              <Square className="h-2.5 w-2.5 fill-current" />
              <span>{isRtl ? 'توقف' : 'Stop'}</span>
            </button>
          )}

          {canResume && onResumePaper && state.jobId && (
            <button
              type="button"
              data-testid="academic-resume-btn"
              onClick={() => onResumePaper(state.jobId!)}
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
          <div className="flex items-start gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/12 px-2.5 py-1.5 text-[10px] text-amber-100">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-300" />
            <span>{state.fallbackNotice}</span>
          </div>
        )}

        {(state.phaseLabelEn || state.phaseLabelFa) && (
          <p className="text-[10px] font-medium text-sky-300/90">
            {isRtl
              ? state.phaseLabelFa || state.phaseLabelEn
              : state.phaseLabelEn || state.phaseLabelFa}
          </p>
        )}

        {/* Section Progress Stepper: Abstract -> Intro -> Methodology -> Results -> References */}
        {sections.length > 0 && (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
            {sections.map((sec) => {
              const running = sec.status === 'running';
              const done = sec.status === 'done';
              return (
                <div
                  key={sec.id}
                  data-testid={`academic-section-${sec.id}`}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-medium ${
                    running
                      ? 'border-sky-400/60 bg-sky-500/20 text-sky-50'
                      : done
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                        : 'border-white/10 bg-white/[0.02] text-slate-400'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {running ? (
                      <Loader2 className="h-2.5 w-2.5 shrink-0 animate-spin text-sky-300" />
                    ) : done ? (
                      <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-emerald-400" />
                    ) : (
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-600" />
                    )}
                    <span className="truncate">
                      {isRtl ? sec.labelFa : sec.labelEn}
                    </span>
                  </span>
                  {typeof sec.elapsedMs === 'number' && sec.elapsedMs > 0 && (
                    <span
                      dir="ltr"
                      className="typo-hud shrink-0 font-mono text-[9px] tabular-nums text-slate-400"
                    >
                      {(sec.elapsedMs / 1000).toFixed(0)}s
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export interface PaperExportActionBarProps {
  markdownText: string;
  config?: AcademicPaperConfig;
  bibtex?: string;
  isRtl: boolean;
  busyKey: string | null;
  messageId: string;
  onExportPdf: () => void;
  onExportDocx: () => void;
}

export const PaperExportActionBar: React.FC<PaperExportActionBarProps> = ({
  markdownText,
  config,
  bibtex,
  isRtl,
  busyKey,
  messageId,
  onExportPdf,
  onExportDocx,
}) => {
  const [copiedLatex, setCopiedLatex] = useState(false);
  const [copiedBibtex, setCopiedBibtex] = useState(false);

  const handleCopyLatex = () => {
    const latex = convertPaperMarkdownToLatex(markdownText, config);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(latex);
    }
    setCopiedLatex(true);
    window.setTimeout(() => setCopiedLatex(false), 2000);
  };

  const handleCopyBibtex = () => {
    if (!bibtex) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(bibtex);
    }
    setCopiedBibtex(true);
    window.setTimeout(() => setCopiedBibtex(false), 2000);
  };

  const pdfBusy = busyKey === `${messageId}:pdf`;
  const docxBusy = busyKey === `${messageId}:docx`;

  return (
    <div
      data-testid="academic-paper-action-bar"
      dir={isRtl ? 'rtl' : 'ltr'}
      className="typo-ui mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/10 p-2"
    >
      <button
        type="button"
        data-testid="academic-copy-latex-btn"
        onClick={handleCopyLatex}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-400/45 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-sky-100 transition-colors hover:border-sky-300 hover:bg-sky-500/20"
      >
        {copiedLatex ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            <span>{isRtl ? 'LaTeX کپی شد' : 'LaTeX Copied'}</span>
          </>
        ) : (
          <>
            <FileCode className="h-3.5 w-3.5 text-sky-300" />
            <span>{isRtl ? 'کپی کد LaTeX' : 'Copy LaTeX'}</span>
          </>
        )}
      </button>

      {bibtex && bibtex.trim().length > 0 && (
        <button
          type="button"
          data-testid="academic-copy-bibtex-btn"
          onClick={handleCopyBibtex}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-400/45 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-cyan-100 transition-colors hover:border-cyan-300 hover:bg-cyan-500/20"
        >
          {copiedBibtex ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>{isRtl ? 'BibTeX کپی شد' : 'BibTeX Copied'}</span>
            </>
          ) : (
            <>
              <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
              <span>{isRtl ? 'کپی BibTeX' : 'Copy BibTeX'}</span>
            </>
          )}
        </button>
      )}

      <button
        type="button"
        data-testid="academic-export-pdf-btn"
        disabled={busyKey !== null}
        onClick={onExportPdf}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-400/40 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-rose-100 transition-colors hover:border-rose-300 hover:bg-rose-500/20 disabled:opacity-45"
      >
        {pdfBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5 text-rose-300" />
        )}
        <span>{isRtl ? 'خروجی PDF' : 'Export to PDF'}</span>
      </button>

      <button
        type="button"
        data-testid="academic-export-docx-btn"
        disabled={busyKey !== null}
        onClick={onExportDocx}
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-indigo-400/40 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-indigo-100 transition-colors hover:border-indigo-300 hover:bg-indigo-500/20 disabled:opacity-45"
      >
        {docxBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-indigo-300" />
        )}
        <span>{isRtl ? 'خروجی Word' : 'Export to Word'}</span>
      </button>
    </div>
  );
};
