import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Presentation,
} from 'lucide-react';
import {
  type AgenticDocumentFormat,
  type ParsedDocumentDeliverable,
  parseDocumentBlueprintFromMarkdown,
} from '../utils/export/sharedTemplate';

interface DocumentDeliverableCardProps {
  deliverable: ParsedDocumentDeliverable;
  isRtl: boolean;
}

const FORMAT_THEME: Record<
  AgenticDocumentFormat,
  {
    badge: string;
    labelFa: string;
    labelEn: string;
    borderClass: string;
    bgClass: string;
    badgeClass: string;
    buttonClass: string;
  }
> = {
  pdf: {
    badge: 'PDF',
    labelFa: 'فایل PDF',
    labelEn: 'PDF Report',
    borderClass: 'border-rose-500/35',
    bgClass: 'bg-rose-500/8',
    badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
    buttonClass: 'bg-rose-600 hover:bg-rose-500 text-white',
  },
  docx: {
    badge: 'DOCX',
    labelFa: 'سند Word',
    labelEn: 'Word Document',
    borderClass: 'border-sky-500/35',
    bgClass: 'bg-sky-500/8',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/30',
    buttonClass: 'bg-sky-600 hover:bg-sky-500 text-white',
  },
  pptx: {
    badge: 'PPTX',
    labelFa: 'پاورپوینت',
    labelEn: 'PowerPoint Deck',
    borderClass: 'border-amber-500/35',
    bgClass: 'bg-amber-500/8',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
    buttonClass: 'bg-amber-600 hover:bg-amber-500 text-white',
  },
};

export const DocumentDeliverableCard: React.FC<DocumentDeliverableCardProps> = ({
  deliverable,
  isRtl,
}) => {
  const [busyFormat, setBusyFormat] = useState<AgenticDocumentFormat | null>(null);
  const [downloadedFormat, setDownloadedFormat] = useState<AgenticDocumentFormat | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewExpanded, setPreviewExpanded] = useState(false);

  const blueprint = useMemo(
    () => parseDocumentBlueprintFromMarkdown(deliverable.markdown, deliverable.title),
    [deliverable.markdown, deliverable.title]
  );

  const theme = FORMAT_THEME[deliverable.format];
  const headingItems = useMemo(
    () =>
      deliverable.format === 'pptx'
        ? blueprint.slides.map((s) => s.title)
        : blueprint.blocks
            .filter((b) => b.kind === 'heading')
            .map((b) => (b.kind === 'heading' ? b.text : ''))
            .filter(Boolean),
    [blueprint, deliverable.format]
  );

  const handleDownload = async (format: AgenticDocumentFormat) => {
    if (deliverable.isStreaming || busyFormat) return;
    setBusyFormat(format);
    setErrorMsg(null);
    try {
      const { downloadAgenticDocument } = await import('../utils/agenticDocumentExport');
      await downloadAgenticDocument({
        format,
        markdown: deliverable.markdown,
        title: deliverable.title,
        filename: format === deliverable.format ? deliverable.filename : deliverable.title,
      });
      setDownloadedFormat(format);
      window.setTimeout(() => {
        setDownloadedFormat((prev) => (prev === format ? null : prev));
      }, 2500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isRtl
            ? 'خطا در تولید فایل. دوباره تلاش کنید.'
            : 'Failed to generate file. Please try again.'
      );
    } finally {
      setBusyFormat(null);
    }
  };

  const FormatIcon =
    deliverable.format === 'pptx'
      ? Presentation
      : deliverable.format === 'docx'
        ? FileSpreadsheet
        : FileText;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="ai-document-deliverable-card"
      data-doc-format={deliverable.format}
      className={`my-3 overflow-hidden rounded-xl border ${theme.borderClass} ${theme.bgClass} text-slate-100 shadow-lg`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${theme.badgeClass}`}
          >
            {deliverable.isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FormatIcon className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                dir="ltr"
                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${theme.badgeClass}`}
              >
                {theme.badge}
              </span>
              <span className="truncate text-xs font-bold text-white">
                {deliverable.title}
              </span>
            </div>
            <p className="mt-1 truncate text-[11px] text-slate-300">
              {deliverable.isStreaming
                ? isRtl
                  ? `در حال نگارش ساختار ${theme.labelFa}...`
                  : `Drafting ${theme.labelEn} structure...`
                : deliverable.format === 'pptx'
                  ? isRtl
                    ? `${blueprint.slides.length} اسلاید آماده دانلود — ${deliverable.filename}`
                    : `${blueprint.slides.length} slides ready — ${deliverable.filename}`
                  : isRtl
                    ? `${blueprint.blocks.length} بخش محتوایی آماده دانلود — ${deliverable.filename}`
                    : `${blueprint.blocks.length} structured sections ready — ${deliverable.filename}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid={`ai-doc-download-primary-${deliverable.format}`}
            disabled={deliverable.isStreaming || busyFormat !== null}
            onClick={() => void handleDownload(deliverable.format)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold shadow transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${theme.buttonClass}`}
          >
            {busyFormat === deliverable.format ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : downloadedFormat === deliverable.format ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>
              {downloadedFormat === deliverable.format
                ? isRtl
                  ? 'دانلود شد'
                  : 'Downloaded'
                : isRtl
                  ? `دانلود ${theme.badge}`
                  : `Download ${theme.badge}`}
            </span>
          </button>
        </div>
      </div>

      {/* Cross-format quick export bar & outline preview toggle */}
      {!deliverable.isStreaming && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/45 px-3.5 py-2 text-[10px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400">
              {isRtl ? 'خروجی با فرمت دیگر:' : 'Also export as:'}
            </span>
            {(['pdf', 'docx', 'pptx'] as const)
              .filter((fmt) => fmt !== deliverable.format)
              .map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  data-testid={`ai-doc-download-alt-${fmt}`}
                  disabled={busyFormat !== null}
                  onClick={() => void handleDownload(fmt)}
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-200 transition-colors hover:border-cyan-400/50 hover:bg-white/10 disabled:opacity-45"
                >
                  {busyFormat === fmt ? (
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  ) : downloadedFormat === fmt ? (
                    <Check className="h-2.5 w-2.5 text-emerald-400" />
                  ) : (
                    <Download className="h-2.5 w-2.5" />
                  )}
                  <span>{fmt}</span>
                </button>
              ))}
          </div>

          <button
            type="button"
            onClick={() => setPreviewExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[10px] font-medium text-cyan-300 hover:text-cyan-200"
          >
            <span>
              {previewExpanded
                ? isRtl
                  ? 'بستن پیش‌نمایش ساختار'
                  : 'Hide outline'
                : isRtl
                  ? 'پیش‌نمایش ساختار فایل'
                  : 'Preview outline'}
            </span>
            {previewExpanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>
      )}

      {previewExpanded && !deliverable.isStreaming && (
        <div className="max-h-56 overflow-y-auto border-t border-white/10 bg-[#0D1117]/80 px-3.5 py-2.5 text-[11px] text-slate-300">
          {headingItems.length > 0 ? (
            <ol className="space-y-1">
              {headingItems.map((h, i) => (
                <li key={`${deliverable.id}-h-${i}`} className="flex items-baseline gap-2">
                  <span className="font-mono text-[10px] text-cyan-400">
                    {deliverable.format === 'pptx' ? `S${i + 1}` : `${i + 1}.`}
                  </span>
                  <span className="text-slate-200">{h}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="whitespace-pre-wrap text-slate-300">
              {deliverable.markdown.slice(0, 600)}
              {deliverable.markdown.length > 600 ? '…' : ''}
            </p>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="border-t border-rose-500/30 bg-rose-950/60 px-3.5 py-1.5 text-[10px] text-rose-200">
          {errorMsg}
        </div>
      )}
    </div>
  );
};
