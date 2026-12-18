import React, { useState } from 'react';
import { ChevronDown, Copy, Check, Bug } from 'lucide-react';
import { PROVIDER_LABELS, type ProviderDebugTrace } from '../types';

interface ProviderDebugPanelProps {
  traces: ProviderDebugTrace[];
  syncedAt?: string;
  source?: string;
  isFa: boolean;
}

export const ProviderDebugPanel: React.FC<ProviderDebugPanelProps> = ({
  traces,
  syncedAt,
  source,
  isFa,
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const safePayload = {
      syncedAt: syncedAt ?? null,
      source: source ?? 'unknown',
      traces,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(safePayload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="border border-slate-800 bg-[#050914]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white"
        >
          <Bug className="h-3.5 w-3.5 text-cyan-400" />
          <span>
            {isFa
              ? `دیباگ زنده پروایدرها (${traces.length})`
              : `Provider Debug Trace (${traces.length})`}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500 hover:text-cyan-300"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>
            {copied
              ? isFa
                ? 'کپی شد'
                : 'Copied'
              : isFa
                ? 'کپی JSON امن دیباگ'
                : 'Copy Safe Debug JSON'}
          </span>
        </button>
      </div>

      {open && (
        <div className="border-t border-slate-800 overflow-x-auto">
          {traces.length === 0 ? (
            <p className="px-3.5 py-3 text-[11px] text-slate-400">
              {isFa
                ? 'هنوز همگام‌سازی زنده‌ای اجرا نشده است. روی «همگام‌سازی فوری (۰ توکن)» بزنید.'
                : 'No live provider traces recorded yet. Click "Sync Now (0 Tokens)" to inspect.'}
            </p>
          ) : (
            <table className="w-full text-start text-[11px] text-slate-300">
              <thead className="border-b border-slate-800 bg-[#03070f] text-[10px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-start">{isFa ? 'پروایدر' : 'Provider'}</th>
                  <th className="px-3 py-2 text-start">{isFa ? 'وضعیت' : 'Status'}</th>
                  <th className="px-3 py-2 text-start">HTTP</th>
                  <th className="px-3 py-2 text-start">{isFa ? 'تاخیر' : 'Latency'}</th>
                  <th className="px-3 py-2 text-start">
                    {isFa ? 'قیف فیلتر (خام → حذف → حفظ)' : 'Funnel (Raw → Drop → Kept)'}
                  </th>
                  <th className="px-3 py-2 text-start">{isFa ? 'خطا' : 'Error'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {traces.map((t) => {
                  const statusTone =
                    t.status === 'ok'
                      ? 'text-emerald-400'
                      : t.status === 'unconfigured'
                        ? 'text-slate-400'
                        : 'text-rose-400';
                  return (
                    <tr key={t.provider} className="hover:bg-slate-900/40">
                      <td className="px-3 py-2 font-medium text-white">
                        {PROVIDER_LABELS[t.provider] ?? t.provider}
                      </td>
                      <td className={`px-3 py-2 font-mono font-semibold ${statusTone}`}>
                        {t.status}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-400">
                        {t.httpStatus ?? '—'}
                      </td>
                      <td className="px-3 py-2 font-mono tabular-nums text-slate-300">
                        {t.durationMs}ms
                      </td>
                      <td className="px-3 py-2 font-mono text-[10.5px] tabular-nums">
                        <span className="text-slate-200">{t.rawCount}</span>
                        <span className="mx-1 text-slate-500">→</span>
                        <span className="text-amber-300/90">
                          paid:{t.droppedCounts.paid} llama:{t.droppedCounts.llama} nonChat:
                          {t.droppedCounts.nonChat} dup:{t.droppedCounts.duplicate}
                        </span>
                        <span className="mx-1 text-slate-500">→</span>
                        <span className="font-semibold text-emerald-400">{t.keptCount}</span>
                        {(t.emergencyLlamaCount ?? 0) > 0 && (
                          <span className="ms-1.5 text-amber-300">
                            (eLlama:{t.emergencyLlamaCount})
                          </span>
                        )}
                      </td>
                      <td className="max-w-[220px] truncate px-3 py-2 text-rose-300">
                        {t.errorMessage || t.errorCode || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
