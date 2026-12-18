import React, { Suspense, lazy } from 'react';
import { Sliders } from 'lucide-react';
import type { AgenticDocumentFormat } from '../../utils/export/sharedTemplate';
import type { ByokConfig } from '../../features/byok/types';

const LazyToolsControlMenuContent = lazy(() => import('./ToolsControlMenuContent'));

interface ToolsControlPopoverProps {
  toolsMenuRef: React.RefObject<HTMLDivElement | null>;
  toolsMenuOpen: boolean;
  setToolsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toolsPopoverTab: 'tools' | 'settings';
  setToolsPopoverTab: React.Dispatch<React.SetStateAction<'tools' | 'settings'>>;
  isRtl: boolean;
  isMaximized: boolean;
  loading: boolean;
  webScrapeEnabled: boolean;
  setWebScrapeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  artifactModeEnabled: boolean;
  setArtifactModeEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  inspectRefinedPrompt: boolean;
  documentFormat: AgenticDocumentFormat | null;
  setDocumentFormat: React.Dispatch<React.SetStateAction<AgenticDocumentFormat | null>>;
  pendingAttachmentsCount: number;
  onOpenPrivacyModal: () => void;
  byokConfig: ByokConfig;
  onUpdateByokConfig: (next: ByokConfig) => void;
}

export const ToolsControlPopover: React.FC<ToolsControlPopoverProps> = ({
  toolsMenuRef,
  toolsMenuOpen,
  setToolsMenuOpen,
  toolsPopoverTab,
  setToolsPopoverTab,
  isRtl,
  isMaximized,
  loading,
  webScrapeEnabled,
  setWebScrapeEnabled,
  artifactModeEnabled,
  setArtifactModeEnabled,
  inspectRefinedPrompt,
  documentFormat,
  setDocumentFormat,
  pendingAttachmentsCount,
  onOpenPrivacyModal,
  byokConfig,
  onUpdateByokConfig,
}) => {
  const hasActiveIndicator =
    webScrapeEnabled ||
    artifactModeEnabled ||
    inspectRefinedPrompt ||
    Boolean(documentFormat) ||
    pendingAttachmentsCount > 0;

  return (
    <div ref={toolsMenuRef} className="shrink-0">
      <button
        type="button"
        data-testid="ai-chat-tools-menu-toggle"
        disabled={loading}
        onClick={() => setToolsMenuOpen((prev) => !prev)}
        aria-expanded={toolsMenuOpen}
        aria-label={isRtl ? 'ابزارها و تنظیمات گفتگو' : 'Chat tools and settings'}
        title={isRtl ? 'ابزارها و تنظیمات گفتگو' : 'Chat tools and settings'}
        className={`magma-key-indented relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-45 ${
          toolsMenuOpen ? 'border-[#FF5A36]/55 text-[#FF5A36]' : ''
        }`}
      >
        <Sliders className="h-4 w-4" />
        {hasActiveIndicator && (
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#FF5A36]" />
        )}
      </button>

      {toolsMenuOpen && (
        <Suspense fallback={null}>
          <LazyToolsControlMenuContent
            toolsPopoverTab={toolsPopoverTab}
            setToolsPopoverTab={setToolsPopoverTab}
            isRtl={isRtl}
            isMaximized={isMaximized}
            loading={loading}
            webScrapeEnabled={webScrapeEnabled}
            setWebScrapeEnabled={setWebScrapeEnabled}
            artifactModeEnabled={artifactModeEnabled}
            setArtifactModeEnabled={setArtifactModeEnabled}
            documentFormat={documentFormat}
            setDocumentFormat={setDocumentFormat}
            onOpenPrivacyModal={onOpenPrivacyModal}
            byokConfig={byokConfig}
            onUpdateByokConfig={onUpdateByokConfig}
          />
        </Suspense>
      )}
    </div>
  );
};
