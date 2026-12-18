import React from 'react';
import { Check, Copy, Download, Globe, Loader2 } from 'lucide-react';
import type { AgenticDocumentFormat } from '../../utils/export/sharedTemplate';
import {
  extractJsonBlocks,
  extractMarkdownTables,
  tableToUtf8BomCsv,
  triggerBrowserFileDownload,
} from '../../utils/chatDataExport';
import type { ChatMessage } from './types';

interface MessageExportBarProps {
  message: ChatMessage;
  isRtl: boolean;
  aiShowIntentBadge: boolean;
  intentLabels: Record<string, string>;
  exportingDocKey: string | null;
  copiedId: string | null;
  onExportMessageAsDocument: (
    msgId: string,
    format: AgenticDocumentFormat,
    markdownText: string
  ) => Promise<void>;
  onCopy: (id: string, text: string) => void;
}

const DOC_EXPORT_BUTTONS = [
  {
    format: 'pdf' as const,
    label: 'PDF',
    testId: 'ai-export-pdf-btn',
    colorClass: 'text-rose-300 hover:border-rose-400/60',
    ariaFa: 'دانلود پاسخ به صورت PDF',
    ariaEn: 'Export response as PDF',
  },
  {
    format: 'docx' as const,
    label: 'Word',
    testId: 'ai-export-docx-btn',
    colorClass: 'text-sky-300 hover:border-sky-400/60',
    ariaFa: 'دانلود پاسخ به صورت Word (DOCX)',
    ariaEn: 'Export response as Word (DOCX)',
  },
  {
    format: 'pptx' as const,
    label: 'PPT',
    testId: 'ai-export-pptx-btn',
    colorClass: 'text-amber-300 hover:border-amber-400/60',
    ariaFa: 'دانلود پاسخ به صورت PowerPoint (PPTX)',
    ariaEn: 'Export response as PowerPoint (PPTX)',
  },
] as const;

export const MessageExportBar: React.FC<MessageExportBarProps> = ({
  message: m,
  isRtl,
  aiShowIntentBadge,
  intentLabels,
  exportingDocKey,
  copiedId,
  onExportMessageAsDocument,
  onCopy,
}) => {
  const tables = extractMarkdownTables(m.text);
  const jsonBlocks = extractJsonBlocks(m.text);
  const isAcademicPaperMsg = m.orchestrationData?.mode === 'academic-writer';

  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-[10px] text-slate-400">
      <span className="typo-hud inline-flex flex-wrap items-center gap-1.5">
        {m.webScrapeUsed && (
          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
            <Globe className="h-2.5 w-2.5" />
            <span>{isRtl ? 'وب زنده' : 'Live Web'}</span>
          </span>
        )}
        {aiShowIntentBadge && m.intent ? intentLabels[m.intent] ?? m.intent : ''}
      </span>
      <div className="typo-hud flex flex-wrap items-center gap-2">
        {DOC_EXPORT_BUTTONS.filter(
          (btn) => !isAcademicPaperMsg || btn.format === 'pptx'
        ).map((btn) => {
          const busy = exportingDocKey === `${m.id}:${btn.format}`;
          return (
            <button
              key={btn.format}
              type="button"
              data-testid={btn.testId}
              disabled={exportingDocKey !== null}
              onClick={() => void onExportMessageAsDocument(m.id, btn.format, m.text)}
              aria-label={isRtl ? btn.ariaFa : btn.ariaEn}
              className={`inline-flex items-center gap-1 rounded border border-[#3E4451] bg-[#1E222A] px-1.5 py-0.5 transition-colors hover:bg-[#282C34] disabled:opacity-45 ${btn.colorClass}`}
            >
              {busy ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              ) : (
                <Download className="h-2.5 w-2.5" />
              )}
              <span>{btn.label}</span>
            </button>
          );
        })}
        {tables.length > 0 && (
          <button
            type="button"
            data-testid="ai-export-csv-btn"
            onClick={() => {
              const csv = tableToUtf8BomCsv(tables[0]);
              triggerBrowserFileDownload(
                csv,
                `ai-table-${new Date().toISOString().slice(0, 10)}.csv`,
                'text/csv;charset=utf-8;'
              );
            }}
            aria-label={
              isRtl ? 'دانلود جدول CSV (UTF-8)' : 'Download table as CSV (UTF-8)'
            }
            className="inline-flex items-center gap-1 rounded border border-[#3E4451] bg-[#1E222A] px-1.5 py-0.5 text-[#98C379] transition-colors hover:border-emerald-400/60 hover:bg-[#282C34]"
          >
            <Download className="h-3 w-3" />
            <span>CSV</span>
          </button>
        )}
        {jsonBlocks.length > 0 && (
          <button
            type="button"
            data-testid="ai-export-json-btn"
            onClick={() => {
              triggerBrowserFileDownload(
                jsonBlocks[0],
                `ai-data-${new Date().toISOString().slice(0, 10)}.json`,
                'application/json;charset=utf-8'
              );
            }}
            aria-label={isRtl ? 'دانلود داده JSON' : 'Download JSON data'}
            className="inline-flex items-center gap-1 rounded border border-[#3E4451] bg-[#1E222A] px-1.5 py-0.5 text-[#9CDCFE] transition-colors hover:border-cyan-400/60 hover:bg-[#282C34]"
          >
            <Download className="h-3 w-3" />
            <span>JSON</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onCopy(m.id, m.text)}
          aria-label={isRtl ? 'کپی پاسخ' : 'Copy answer'}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
        >
          {copiedId === m.id ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span>{isRtl ? 'کپی شد' : 'Copied'}</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>{isRtl ? 'کپی' : 'Copy'}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
