import React, { useState } from 'react';
import {
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Wrench,
} from 'lucide-react';
import {
  BRANCH_LABELS,
  maskSecretsClientDeep,
  STATUS_LABELS,
  type HealthTreeNode,
} from './types';

export interface HealthNodeInspectorProps {
  node: HealthTreeNode | null;
  isFa: boolean;
  retesting: boolean;
  onRetestNode: (nodeId: string) => void;
}

export const HealthNodeInspector: React.FC<HealthNodeInspectorProps> = ({
  node,
  isFa,
  retesting,
  onRetestNode,
}) => {
  const [copied, setCopied] = useState(false);

  if (!node) {
    return (
      <aside className="rounded-2xl border border-white/12 bg-[#040915]/95 p-4 text-xs text-slate-400">
        {isFa
          ? 'روی یکی از گره‌های درخت سلامت کلیک کنید تا جزئیات عیب‌یابی و راه‌حل آن نمایش داده شود.'
          : 'Click any node in the health tree to inspect diagnostics, metrics, and actionable fixes.'}
      </aside>
    );
  }

  const statusMeta = STATUS_LABELS[node.status];
  const branchMeta = BRANCH_LABELS[node.branch];
  const cause = isFa ? node.causeFa || node.causeEn : node.causeEn || node.causeFa;
  const fixSteps = isFa
    ? node.fixStepsFa ?? node.fixStepsEn
    : node.fixStepsEn ?? node.fixStepsFa;

  const handleCopyJson = async () => {
    try {
      const clean = maskSecretsClientDeep(node);
      await navigator.clipboard.writeText(JSON.stringify(clean, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard write failure in restricted contexts
    }
  };

  return (
    <aside
      data-testid="health-node-inspector"
      className="flex flex-col gap-3 rounded-2xl border border-white/14 bg-[#040915]/95 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
        <div className="min-w-0">
          <div className="typo-hud flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300/85">
            <Stethoscope className="h-3.5 w-3.5" />
            <span>{isFa ? branchMeta.fa : branchMeta.en}</span>
          </div>
          <h4 className="typo-heading mt-1 break-words text-sm font-bold text-white">
            {isFa ? node.labelFa : node.labelEn}
          </h4>
          <p className="typo-code mt-0.5 font-mono text-[10px] text-slate-500">{node.id}</p>
        </div>

        <div className="flex items-center gap-1.5">
          {node.latencyMs !== null && (
            <span className="typo-hud rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[11px] text-slate-200">
              {node.latencyMs}ms
            </span>
          )}
          <span
            className={`typo-hud inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold ${statusMeta.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} />
            {isFa ? statusMeta.fa : statusMeta.en}
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-200">
        {isFa ? node.summaryFa : node.summaryEn}
      </p>

      {cause && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3">
          <p className="text-[11px] font-semibold text-amber-200">
            {isFa ? 'علت احتمالی (Root Cause)' : 'Root Cause'}
          </p>
          <p className="mt-1 break-words text-xs leading-relaxed text-amber-100/90">
            {cause}
          </p>
        </div>
      )}

      {fixSteps && fixSteps.length > 0 && (
        <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
            <Wrench className="h-3.5 w-3.5" />
            <span>{isFa ? 'اقدامات پیشنهادی رفع خطا' : 'Actionable Fix Steps'}</span>
          </p>
          <ul className="mt-1.5 list-disc space-y-1 ps-4 text-xs leading-relaxed text-cyan-100/90">
            {fixSteps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ul>
        </div>
      )}

      {node.metrics && Object.keys(node.metrics).length > 0 && (
        <div>
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {isFa ? 'متریک‌های لحظه‌ای (کلیدها مخفی شده‌اند)' : 'Live Telemetry & Flags (Secrets Masked)'}
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {Object.entries(node.metrics).map(([k, v]) => (
              <div
                key={k}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5"
              >
                <span className="typo-code truncate font-mono text-[10px] text-slate-400">{k}</span>
                <span className="typo-hud shrink-0 font-mono text-[11px] font-semibold text-slate-100">
                  {v === null ? '—' : typeof v === 'boolean' ? (v ? 'true' : 'false') : String(v)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
        <button
          type="button"
          data-testid="health-inspector-retest"
          disabled={retesting}
          onClick={() => onRetestNode(node.id)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${retesting ? 'animate-spin' : ''}`} />
          <span>{isFa ? 'تست مجدد این نود (عمیق)' : 'Re-test Node (Deep)'}</span>
        </button>

        <button
          type="button"
          data-testid="health-inspector-copy"
          onClick={handleCopyJson}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/30 hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>
            {copied
              ? isFa
                ? 'کپی شد (بدون کلید مخفی)'
                : 'Copied (Masked JSON)'
              : isFa
                ? 'کپی JSON دیباگ'
                : 'Copy Node Debug JSON'}
          </span>
        </button>

        <span className="ms-auto inline-flex items-center gap-1 text-[10px] text-emerald-300/80">
          <ShieldCheck className="h-3 w-3" />
          <span>{isFa ? 'کلیدها سانسور شدند' : 'Secrets scrubbed'}</span>
        </span>
      </div>
    </aside>
  );
};
