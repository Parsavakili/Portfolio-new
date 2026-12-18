import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  GitBranch,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  PenTool,
  RefreshCw,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  type ChatArtifact,
  getArtifactDownloadSpec,
  prepareSandboxedHtmlDoc,
  sanitizeSvgCode,
} from '../utils/chatArtifacts';
import { triggerBrowserFileDownload } from '../utils/chatDataExport';
import { CodeBlock } from './CodeBlock';

interface ArtifactInlineCardProps {
  artifact: ChatArtifact;
  isActive: boolean;
  isRtl: boolean;
  onOpen: (artifact: ChatArtifact, initialTab?: 'preview' | 'code') => void;
}

function getArtifactTypeLabel(type: ChatArtifact['type'], isRtl: boolean): string {
  if (type === 'mermaid') return isRtl ? 'دیاگرام Mermaid' : 'Mermaid Diagram';
  if (type === 'svg') return isRtl ? 'طرح برداری SVG' : 'SVG Diagram';
  return isRtl ? 'وب‌ویو تعاملی' : 'Interactive WebView';
}

function ArtifactTypeIcon({ type }: { type: ChatArtifact['type'] }) {
  if (type === 'mermaid') {
    return <GitBranch className="h-4 w-4 shrink-0 text-emerald-400" />;
  }
  if (type === 'svg') {
    return <PenTool className="h-4 w-4 shrink-0 text-amber-400" />;
  }
  return <Globe className="h-4 w-4 shrink-0 text-cyan-400" />;
}

interface SafeSvgPreviewProps {
  svg: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}

const SafeSvgPreview: React.FC<SafeSvgPreviewProps> = ({ svg, alt, className, style }) => {
  const [blobUrl, setBlobUrl] = useState<string>('');

  useEffect(() => {
    if (!svg || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setBlobUrl('');
      return;
    }
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [svg]);

  if (!blobUrl) return null;
  return (
    <img
      src={blobUrl}
      alt={alt}
      draggable={false}
      referrerPolicy="no-referrer"
      style={style}
      className={className}
    />
  );
};

export const ArtifactInlineCard: React.FC<ArtifactInlineCardProps> = ({
  artifact,
  isActive,
  isRtl,
  onOpen,
}) => {
  const lineCount = useMemo(
    () => (artifact.code ? artifact.code.split(/\r?\n/).length : 0),
    [artifact.code]
  );
  const sanitizedSvg = useMemo(
    () => (artifact.type === 'svg' ? sanitizeSvgCode(artifact.code) : ''),
    [artifact.code, artifact.type]
  );

  if (!artifact.isComplete) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-testid="artifact-streaming-card"
        className="my-2.5 flex items-center justify-between gap-3 w-full overflow-hidden rounded-xl border border-cyan-500/35 bg-[#161B22] px-3.5 py-2.5 text-xs text-slate-200"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/12">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-400 shrink-0" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-white">{artifact.title}</p>
            <p className="mt-0.5 text-[11px] text-cyan-300/90 truncate">
              {isRtl
                ? `در حال تولید ${getArtifactTypeLabel(artifact.type, true)}...`
                : `Generating ${getArtifactTypeLabel(artifact.type, false)}...`}
            </p>
          </div>
        </div>
        <span dir="ltr" className="shrink-0 font-mono text-[10px] text-slate-400">
          {lineCount} lines
        </span>
      </div>
    );
  }

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const spec = getArtifactDownloadSpec(artifact);
    triggerBrowserFileDownload(spec.content, spec.filename, spec.mimeType);
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="artifact-inline-card"
      onClick={() => onOpen(artifact, 'preview')}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(artifact, 'preview');
        }
      }}
      className={`my-2.5 flex cursor-pointer flex-col gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
        isActive
          ? 'border-cyan-400/75 bg-[#1A2332] shadow-[0_0_0_1px_rgba(34,211,238,0.2)]'
          : 'border-[#3E4451] bg-[#161B22] hover:border-cyan-500/55 hover:bg-[#1B222D]'
      }`}
    >
      <div className="flex items-center justify-between gap-3 w-full overflow-hidden">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0D1117]">
            <ArtifactTypeIcon type={artifact.type} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-white" title={artifact.title}>
              {artifact.title}
            </p>
            <p className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
              <span className="truncate">{getArtifactTypeLabel(artifact.type, isRtl)}</span>
              <span dir="ltr" className="shrink-0 font-mono text-slate-500">
                {lineCount}L
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="artifact-card-preview-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(artifact, 'preview');
          }}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/18 px-3 py-1.5 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/30 hover:text-white"
        >
          <Eye className="h-3.5 w-3.5 shrink-0" />
          <span>{isRtl ? 'پیش‌نمایش' : 'Preview'}</span>
        </button>
      </div>

      {artifact.type === 'svg' && sanitizedSvg && (
        <div
          data-testid="artifact-card-svg-preview"
          onClick={() => onOpen(artifact, 'preview')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpen(artifact, 'preview');
            }
          }}
          className="group/svg relative my-1 flex max-h-[380px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-[#3E4451] bg-[#0D1117] p-3 text-slate-100 transition-colors hover:border-cyan-400/60"
          title={isRtl ? 'برای باز کردن و کنترل بزرگ‌نمایی در پنل کلیک کنید' : 'Click to inspect in Artifact Workbench'}
        >
          <SafeSvgPreview
            svg={sanitizedSvg}
            alt={artifact.title}
            className="block max-h-[340px] w-auto max-w-full object-contain transition-transform group-hover/svg:scale-[1.01]"
          />
        </div>
      )}

      {artifact.type === 'html' && (
        <div
          data-testid="artifact-card-html-cta"
          onClick={() => onOpen(artifact, 'preview')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpen(artifact, 'preview');
            }
          }}
          className="my-1 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-2.5 text-xs transition-colors hover:border-cyan-400/60 hover:bg-cyan-500/15"
        >
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-cyan-400" />
            <span className="text-[11px] font-medium text-cyan-200">
              {isRtl ? 'وب‌ویو و شبیه‌ساز تعاملی (برای اجرا کلیک کنید)' : 'Interactive WebView & Simulation (click to run)'}
            </span>
          </div>
          <span className="shrink-0 rounded-md bg-cyan-500 px-2 py-1 text-[11px] font-bold text-slate-950">
            {isRtl ? 'اجرا' : 'Run'}
          </span>
        </div>
      )}

      <div className="flex items-center justify-end gap-1.5 border-t border-white/8 pt-2">
        <button
          type="button"
          data-testid="artifact-card-code-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(artifact, 'code');
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[#3E4451] bg-[#0D1117] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          title={isRtl ? 'مشاهده کد' : 'View code'}
        >
          <Code2 className="h-3.5 w-3.5" />
          <span>{isRtl ? 'کد' : 'Code'}</span>
        </button>
        <button
          type="button"
          data-testid="artifact-card-download-btn"
          onClick={handleDownload}
          aria-label={isRtl ? 'دانلود فایل آرتیفکت' : 'Download artifact'}
          title={isRtl ? 'دانلود فایل آرتیفکت' : 'Download artifact'}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#3E4451] bg-[#0D1117] text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
        >
          <Download className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

interface ArtifactWorkbenchPaneProps {
  artifact: ChatArtifact;
  activeTab: 'preview' | 'code';
  onTabChange: (tab: 'preview' | 'code') => void;
  onClose: () => void;
  isRtl: boolean;
  isMaximized: boolean;
  onToggleMaximize?: () => void;
}

export const ArtifactWorkbenchPane: React.FC<ArtifactWorkbenchPaneProps> = ({
  artifact,
  activeTab,
  onTabChange,
  onClose,
  isRtl,
  isMaximized,
  onToggleMaximize,
}) => {
  const reactUid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [lightBackdrop, setLightBackdrop] = useState(false);

  const [mermaidSvg, setMermaidSvg] = useState<string>('');
  const [mermaidLoading, setMermaidLoading] = useState(false);
  const [mermaidError, setMermaidError] = useState<string | null>(null);

  useEffect(() => {
    setZoom(1);
    setLightBackdrop(false);
  }, [artifact.id]);

  const preparedHtmlDoc = useMemo(() => {
    if (artifact.type !== 'html') return '';
    return prepareSandboxedHtmlDoc(artifact.code, { isRtl });
  }, [artifact.code, artifact.type, isRtl]);

  const sanitizedSvg = useMemo(() => {
    if (artifact.type !== 'svg') return '';
    return sanitizeSvgCode(artifact.code);
  }, [artifact.code, artifact.type]);

  useEffect(() => {
    if (artifact.type !== 'mermaid' || activeTab !== 'preview') {
      return;
    }
    let cancelled = false;
    const renderMermaid = async () => {
      setMermaidLoading(true);
      setMermaidError(null);
      try {
        const mermaidMod = await import('mermaid');
        const mermaid = mermaidMod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: lightBackdrop ? 'default' : 'dark',
          flowchart: {
            useMaxWidth: true,
            htmlLabels: true,
          },
          themeVariables: lightBackdrop
            ? undefined
            : {
                darkMode: true,
                background: '#0D1117',
                primaryColor: '#1E293B',
                primaryTextColor: '#E2E8F0',
                primaryBorderColor: '#38BDF8',
                lineColor: '#94A3B8',
                secondaryColor: '#0F172A',
                tertiaryColor: '#1E222A',
              },
        });
        const renderId = `mmd-${reactUid}-${reloadNonce}-${Date.now()}`;
        const { svg } = await mermaid.render(renderId, artifact.code.trim());
        if (!cancelled) {
          setMermaidSvg(svg);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setMermaidError(
            err instanceof Error ? err.message : 'Unable to parse Mermaid diagram syntax.'
          );
          setMermaidSvg('');
        }
      } finally {
        if (!cancelled) {
          setMermaidLoading(false);
        }
      }
    };
    void renderMermaid();
    return () => {
      cancelled = true;
    };
  }, [artifact.code, artifact.type, activeTab, lightBackdrop, reactUid, reloadNonce]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(artifact.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownload = () => {
    const spec = getArtifactDownloadSpec(artifact);
    triggerBrowserFileDownload(spec.content, spec.filename, spec.mimeType);
  };

  const supportsDiagramTools = artifact.type === 'svg' || artifact.type === 'mermaid';

  return (
    <section
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="artifact-workbench-pane"
      aria-label={artifact.title}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#0D1117] text-slate-100"
    >
      {/* Workbench Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#3E4451] bg-[#161B22] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0D1117]">
            <ArtifactTypeIcon type={artifact.type} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-xs font-bold text-white">{artifact.title}</h3>
            <p className="text-[10px] text-slate-400">
              {getArtifactTypeLabel(artifact.type, isRtl)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Preview / Code Switcher */}
          <div className="inline-flex rounded-lg border border-[#3E4451] bg-[#0D1117] p-0.5 text-[11px]">
            <button
              type="button"
              data-testid="artifact-tab-preview"
              onClick={() => onTabChange('preview')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                activeTab === 'preview'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="h-3 w-3" />
              <span>{isRtl ? 'پیش‌نمایش' : 'Preview'}</span>
            </button>
            <button
              type="button"
              data-testid="artifact-tab-code"
              onClick={() => onTabChange('code')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                activeTab === 'code'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Code2 className="h-3 w-3" />
              <span>{isRtl ? 'کد' : 'Code'}</span>
            </button>
          </div>

          {activeTab === 'preview' && supportsDiagramTools && (
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#3E4451] bg-[#0D1117] px-1 py-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                aria-label={isRtl ? 'کوچک‌نمایی' : 'Zoom out'}
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <ZoomOut className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-1 font-mono text-slate-300 hover:text-white"
                title={isRtl ? 'بزرگنمایی ۱۰۰٪' : 'Reset zoom'}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
                aria-label={isRtl ? 'بزرگ‌نمایی' : 'Zoom in'}
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <ZoomIn className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setLightBackdrop((prev) => !prev)}
                aria-label={isRtl ? 'تغییر رنگ پس‌زمینه دیاگرام' : 'Toggle diagram backdrop'}
                title={isRtl ? 'تغییر پس‌زمینه تیره/روشن' : 'Toggle dark/light paper backdrop'}
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-amber-300"
              >
                {lightBackdrop ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
              </button>
            </div>
          )}

          {activeTab === 'preview' && artifact.type === 'html' && (
            <button
              type="button"
              data-testid="artifact-reload-btn"
              onClick={() => setReloadNonce((n) => n + 1)}
              aria-label={isRtl ? 'اجرای مجدد وب‌ویو' : 'Reload WebView'}
              title={isRtl ? 'اجرای مجدد وب‌ویو' : 'Reload WebView'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#3E4451] bg-[#0D1117] text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            data-testid="artifact-copy-btn"
            onClick={() => void handleCopyCode()}
            aria-label={isRtl ? 'کپی کد آرتیفکت' : 'Copy artifact code'}
            title={isRtl ? 'کپی کد' : 'Copy code'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#3E4451] bg-[#0D1117] text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            data-testid="artifact-download-btn"
            onClick={handleDownload}
            aria-label={isRtl ? 'دانلود فایل' : 'Download file'}
            title={isRtl ? 'دانلود فایل' : 'Download file'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#3E4451] bg-[#0D1117] text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          {onToggleMaximize && (
            <button
              type="button"
              data-testid="artifact-maximize-btn"
              onClick={onToggleMaximize}
              aria-label={isMaximized ? (isRtl ? 'کوچک کردن' : 'Exit fullscreen') : isRtl ? 'تمام‌صفحه' : 'Maximize'}
              title={isMaximized ? (isRtl ? 'کوچک کردن' : 'Exit fullscreen') : isRtl ? 'تمام‌صفحه' : 'Maximize'}
              className="hidden h-7 w-7 items-center justify-center rounded-lg border border-[#3E4451] bg-[#0D1117] text-slate-300 transition-colors hover:border-slate-500 hover:text-white sm:inline-flex"
            >
              {isMaximized ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          <button
            type="button"
            data-testid="artifact-close-btn"
            onClick={onClose}
            aria-label={isRtl ? 'بستن پنجره آرتیفکت' : 'Close artifact panel'}
            title={isRtl ? 'بستن پنجره آرتیفکت' : 'Close artifact panel'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#3E4451] bg-[#0D1117] text-slate-300 transition-colors hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Workbench Canvas / Code Body */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeTab === 'preview' ? (
          artifact.type === 'html' ? (
            <iframe
              key={`${artifact.id}-${reloadNonce}`}
              data-testid="artifact-webview-iframe"
              title={artifact.title}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              srcDoc={preparedHtmlDoc}
              className="h-full w-full flex-1 border-0 bg-[#0D1117]"
            />
          ) : artifact.type === 'svg' ? (
            <div
              data-allow-scroll="true"
              data-testid="artifact-svg-viewport"
              className={`flex h-full flex-1 items-center justify-center overflow-auto overscroll-contain p-4 transition-colors ${
                lightBackdrop ? 'bg-[#F8FAFC] text-slate-900' : 'bg-[#0D1117] text-slate-100'
              }`}
            >
              {sanitizedSvg ? (
                <SafeSvgPreview
                  svg={sanitizedSvg}
                  alt={artifact.title}
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="block max-h-[75vh] w-auto max-w-full object-contain transition-transform duration-150"
                />
              ) : (
                <p className="text-xs text-slate-400">
                  {isRtl ? 'محتوای SVG معتبری یافت نشد.' : 'No valid SVG diagram markup found.'}
                </p>
              )}
            </div>
          ) : (
            <div
              data-allow-scroll="true"
              data-testid="artifact-mermaid-viewport"
              className={`flex h-full flex-1 items-center justify-center overflow-auto overscroll-contain p-4 transition-colors ${
                lightBackdrop ? 'bg-[#F8FAFC] text-slate-900' : 'bg-[#0D1117] text-slate-100'
              }`}
            >
              {mermaidLoading ? (
                <div className="flex items-center gap-2 text-xs text-cyan-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{isRtl ? 'در حال رندر دیاگرام...' : 'Rendering diagram...'}</span>
                </div>
              ) : mermaidError ? (
                <div className="max-w-lg space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
                  <p className="font-semibold">
                    {isRtl
                      ? 'خطا در ترسیم خودکار دیاگرام Mermaid:'
                      : 'Unable to render Mermaid syntax:'}
                  </p>
                  <p dir="ltr" className="font-mono text-[11px] text-amber-200/90">
                    {mermaidError}
                  </p>
                  <CodeBlock code={artifact.code} language="mermaid" />
                </div>
              ) : mermaidSvg ? (
                <div
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="max-w-full transition-transform duration-150 [&>svg]:max-h-[78vh] [&>svg]:max-w-full"
                  dangerouslySetInnerHTML={{ __html: mermaidSvg }}
                />
              ) : null}
            </div>
          )
        ) : (
          <div data-allow-scroll="true" className="h-full flex-1 overflow-auto overscroll-contain p-3">
            <CodeBlock
              code={artifact.code}
              language={artifact.type === 'svg' ? 'xml' : artifact.type}
            />
          </div>
        )}
      </div>
    </section>
  );
};
