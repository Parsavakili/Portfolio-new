import React, { Suspense, lazy } from 'react';
import { FileText, Globe, Layers, Shield } from 'lucide-react';
import type { AgenticDocumentFormat } from '../../utils/export/sharedTemplate';
import type { ByokConfig } from '../../features/byok/types';

const LazyByokSettingsSection = lazy(() =>
  import('../../features/byok/components/ByokSettingsSection').then((m) => ({
    default: m.ByokSettingsSection,
  }))
);

export interface ToolsControlMenuContentProps {
  toolsPopoverTab: 'tools' | 'settings';
  setToolsPopoverTab: React.Dispatch<React.SetStateAction<'tools' | 'settings'>>;
  isRtl: boolean;
  isMaximized: boolean;
  loading: boolean;
  webScrapeEnabled: boolean;
  setWebScrapeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  artifactModeEnabled: boolean;
  setArtifactModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  documentFormat: AgenticDocumentFormat | null;
  setDocumentFormat: React.Dispatch<React.SetStateAction<AgenticDocumentFormat | null>>;
  onOpenPrivacyModal: () => void;
  byokConfig: ByokConfig;
  onUpdateByokConfig: (next: ByokConfig) => void;
}

const DOC_FORMAT_OPTIONS = [
  { id: 'pdf' as const, labelFa: 'فایل PDF', labelEn: 'PDF' },
  { id: 'docx' as const, labelFa: 'فایل Word', labelEn: 'Word' },
  { id: 'pptx' as const, labelFa: 'پاورپوینت', labelEn: 'PPTX' },
] as const;

const ToolsControlMenuContent: React.FC<ToolsControlMenuContentProps> = ({
  toolsPopoverTab,
  setToolsPopoverTab,
  isRtl,
  isMaximized,
  loading,
  webScrapeEnabled,
  setWebScrapeEnabled,
  artifactModeEnabled,
  setArtifactModeEnabled,
  documentFormat,
  setDocumentFormat,
  onOpenPrivacyModal,
  byokConfig,
  onUpdateByokConfig,
}) => {
  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="ai-chat-tools-dropdown"
      className={`magma-popover absolute bottom-full mb-2.5 left-3 right-3 z-50 mx-auto flex w-auto max-w-md flex-col overflow-hidden rounded-2xl p-2 ${
        isMaximized ? 'max-h-[min(480px,62dvh)]' : 'max-h-[min(365px,54dvh)]'
      }`}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-2.5 pt-1 pb-2">
        <span className="typo-heading text-[11.5px] font-bold text-[#F4F4F7]">
          {isRtl ? 'پنل کنترل و ابزارها' : 'Control Panel & Tools'}
        </span>
        <span
          data-testid="magma-drawer-eco-badge"
          className="magma-eco-badge typo-hud inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
          <span>
            {isRtl ? 'کم‌مصرف • Eco' : 'Eco Optimized'}
          </span>
        </span>
      </div>

      {/* Strictly 2 tabs: Tools and Settings */}
      <div
        role="tablist"
        aria-label={isRtl ? 'دسته‌بندی ابزارها' : 'Tool categories'}
        className="magma-segment-well mt-2 grid shrink-0 grid-cols-2 gap-1 rounded-xl p-1"
      >
        {(['tools', 'settings'] as const).map((tab) => {
          const label =
            tab === 'tools'
              ? isRtl
                ? 'ابزارها'
                : 'Tools'
              : isRtl
                ? 'تنظیمات'
                : 'Settings';
          const isSelected = toolsPopoverTab === tab;
          return (
            <button
              key={tab}
              type="button"
              id={`ai-tools-tab-${tab}`}
              role="tab"
              aria-selected={isSelected}
              aria-controls="ai-chat-tools-content"
              onClick={() => setToolsPopoverTab(tab)}
              className={`typo-ui rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all duration-150 ${
                isSelected
                  ? 'magma-pill-3d border-[#FF5A36]/45 text-[#FFFFFF]'
                  : 'text-[#8E8E9E] hover:text-[#EAEAEE]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div
        id="ai-chat-tools-content"
        role="tabpanel"
        aria-labelledby={`ai-tools-tab-${toolsPopoverTab}`}
        data-testid="ai-chat-tools-content"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 pt-2.5 pb-1"
      >
        {toolsPopoverTab === 'tools' && (
          <div className="space-y-1.5">
            {/* 1. Web Scraping & Live Search Toggle */}
            <button
              type="button"
              data-testid="ai-web-scrape-toggle"
              disabled={loading}
              onClick={() => setWebScrapeEnabled((prev) => !prev)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start ${
                webScrapeEnabled
                  ? 'magma-surface-raised border-[#FF5A36]/50 text-[#F4F4F7]'
                  : 'magma-surface-sunken text-[#D4D4DE] hover:border-white/15'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    webScrapeEnabled ? 'text-[#FF5A36]' : 'text-[#8E8E9E]'
                  }`}
                >
                  <Globe className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                    {isRtl
                      ? 'وب‌اسکرپینگ و جستجوی زنده'
                      : 'Web Scraping & Live Search'}
                  </p>
                  <p className="truncate text-[10px] text-[#8E8E9E]">
                    {isRtl
                      ? 'جستجوی اینترنت و استخراج لینک'
                      : 'Search live web & extract links'}
                  </p>
                </div>
              </div>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-white/10 p-0.5 transition-colors duration-150 ${
                  webScrapeEnabled ? 'bg-[#FF5A36]' : 'bg-[#181820]'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition duration-150 ${
                    webScrapeEnabled
                      ? isRtl
                        ? '-translate-x-4'
                        : 'translate-x-4'
                      : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            {/* 2. Artifact & Interactive WebView Toggle */}
            <button
              type="button"
              data-testid="ai-artifact-mode-toggle"
              disabled={loading}
              onClick={() => setArtifactModeEnabled((prev) => !prev)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start ${
                artifactModeEnabled
                  ? 'magma-surface-raised border-[#FF5A36]/50 text-[#F4F4F7]'
                  : 'magma-surface-sunken text-[#D4D4DE] hover:border-white/15'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    artifactModeEnabled ? 'text-[#FF5A36]' : 'text-[#8E8E9E]'
                  }`}
                >
                  <Layers className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                    {isRtl
                      ? 'آرتیفکت و وب‌ویو تعاملی'
                      : 'Artifacts & Interactive WebViews'}
                  </p>
                  <p className="truncate text-[10px] text-[#8E8E9E]">
                    {isRtl
                      ? 'رسم نمودار، فلوچارت و شماتیک'
                      : 'Generate charts, schematics & WebViews'}
                  </p>
                </div>
              </div>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border border-white/10 p-0.5 transition-colors duration-150 ${
                  artifactModeEnabled ? 'bg-[#FF5A36]' : 'bg-[#181820]'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition duration-150 ${
                    artifactModeEnabled
                      ? isRtl
                        ? '-translate-x-4'
                        : 'translate-x-4'
                      : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            {/* 3. Agentic File Generator (PDF / Word / PowerPoint) */}
            <div
              data-testid="ai-tools-doc-generator"
              className="magma-surface-sunken rounded-xl p-2.5"
            >
              <div className="mb-2 flex items-center justify-between px-0.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#EAEAEE]">
                  <FileText className="h-3.5 w-3.5 text-[#FF5A36]" />
                  {isRtl
                    ? 'تولید فایل ایجنتیک (PDF / Word / PPT)'
                    : 'Agentic Document Generator'}
                </span>
                {documentFormat && (
                  <span
                    dir="ltr"
                    className="typo-hud magma-mono rounded-md bg-[#FF5A36]/18 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#FF8C72]"
                  >
                    {documentFormat}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {DOC_FORMAT_OPTIONS.map((opt) => {
                  const active = documentFormat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`ai-doc-mode-${opt.id}`}
                      disabled={loading}
                      onClick={() =>
                        setDocumentFormat((prev) =>
                          prev === opt.id ? null : opt.id
                        )
                      }
                      className={`rounded-lg px-2 py-1.5 text-center text-[10.5px] font-semibold ${
                        active
                          ? 'magma-pill-3d border-[#FF5A36]/55 text-[#FFFFFF]'
                          : 'magma-key-indented text-[#B8B8C6]'
                      }`}
                    >
                      {isRtl ? opt.labelFa : opt.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {toolsPopoverTab === 'settings' && (
          <div className="space-y-1.5">
            <Suspense fallback={null}>
              <LazyByokSettingsSection
                config={byokConfig}
                onChange={onUpdateByokConfig}
                isRtl={isRtl}
              />
            </Suspense>
            <button
              type="button"
              data-testid="ai-local-privacy-btn"
              onClick={onOpenPrivacyModal}
              className="magma-surface-raised flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start text-[#EAEAEE]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="magma-key-indented flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-emerald-400">
                  <Shield className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#F4F4F7]">
                    {isRtl ? 'حریم خصوصی و داده‌های محلی' : 'Local Privacy & Data Controls'}
                  </p>
                  <p className="truncate text-[10px] text-[#8E8E9E]">
                    {isRtl
                      ? 'پاک کردن تاریخچه، کلید BYOK و خروجی JSON گفتگو'
                      : 'Clear chat history, wipe BYOK key & export JSON'}
                  </p>
                </div>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ToolsControlMenuContent;
