import React from 'react';
import {
  Brain,
  Grip,
  History,
  Maximize2,
  Minimize2,
  Trash2,
  X,
} from 'lucide-react';
import type { getOrchestrationModeUiMeta } from '../../services/orchestrationModes';
import type { TierActorContext } from '../../services/tiers';
import type { ByokConfig } from '../../features/byok/types';
import { ByokStatusBadge } from '../../features/byok/components/ByokStatusBadge';
import { ModelSelectorModal } from './ModelSelectorModal';

interface ChatHeaderProps {
  assistantName: string;
  isRtl: boolean;
  isMaximized: boolean;
  setIsMaximized: React.Dispatch<React.SetStateAction<boolean>>;
  isDesktopViewport: boolean;
  dialogAnchoredLeft: boolean;
  historyDrawerOpen: boolean;
  setHistoryDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  hasMessagesToClear: boolean;
  onClearChat: () => void;
  onCloseChat: () => void;
  onResizePointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onResizeKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onResizeClick: () => void;
  modelMenuRef: React.RefObject<HTMLDivElement | null>;
  modelMenuOpen: boolean;
  setModelMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedModel: string;
  siteAiModel: string;
  isFastDirectActive: boolean;
  activeModelDisplayShortLabel: string;
  activeOrchMeta: ReturnType<typeof getOrchestrationModeUiMeta>;
  loading: boolean;
  actorTier: TierActorContext['tier'];
  onSelectChatModel: (modelId: string) => void;
  onOpenGuestAuthModal: () => void;
  byokConfig: ByokConfig;
  onOpenByokSettings: () => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  assistantName,
  isRtl,
  isMaximized,
  setIsMaximized,
  isDesktopViewport,
  dialogAnchoredLeft,
  historyDrawerOpen,
  setHistoryDrawerOpen,
  hasMessagesToClear,
  onClearChat,
  onCloseChat,
  onResizePointerDown,
  onResizeKeyDown,
  onResizeClick,
  modelMenuRef,
  modelMenuOpen,
  setModelMenuOpen,
  selectedModel,
  siteAiModel,
  isFastDirectActive,
  activeModelDisplayShortLabel,
  activeOrchMeta,
  loading,
  actorTier,
  onSelectChatModel,
  onOpenGuestAuthModal,
  byokConfig,
  onOpenByokSettings,
}) => {
  return (
    <div className="magma-header-bar relative flex shrink-0 items-center justify-between gap-2 px-3.5 pt-[max(0.7rem,env(safe-area-inset-top))] pb-2.5 md:px-4 md:py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="magma-key-indented group flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-[#121218] transition-transform duration-150 hover:scale-[1.04]">
          <Brain className="h-4 w-4 text-[#FF5A36]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p
              className={`typo-heading truncate font-bold text-[#F6F6F9] ${
                isRtl ? 'text-[14.5px] leading-tight' : 'text-[14px] leading-tight'
              }`}
            >
              {assistantName}
            </p>
            <span
              data-testid="magma-eco-status"
              className="magma-eco-badge typo-hud inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
              <span className="whitespace-nowrap sm:hidden">
                {isRtl ? 'کم‌مصرف' : 'Eco'}
              </span>
              <span className="hidden whitespace-nowrap sm:inline">
                {isRtl ? 'کم‌مصرف • Eco-Mode' : 'Eco-Mode'}
              </span>
            </span>
            <ByokStatusBadge
              config={byokConfig}
              isRtl={isRtl}
              onClick={onOpenByokSettings}
            />
          </div>
          <ModelSelectorModal
            modelMenuRef={modelMenuRef}
            modelMenuOpen={modelMenuOpen}
            setModelMenuOpen={setModelMenuOpen}
            selectedModel={selectedModel}
            siteAiModel={siteAiModel}
            isFastDirectActive={isFastDirectActive}
            activeModelDisplayShortLabel={activeModelDisplayShortLabel}
            activeOrchMeta={activeOrchMeta}
            isRtl={isRtl}
            isMaximized={isMaximized}
            loading={loading}
            actorTier={actorTier}
            onSelectChatModel={onSelectChatModel}
            onOpenGuestAuthModal={onOpenGuestAuthModal}
          />
        </div>
      </div>

      {/* Indented circular 3D utility keys */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setHistoryDrawerOpen(!historyDrawerOpen)}
          aria-label={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
          title={isRtl ? 'تاریخچه گفتگوها' : 'Chat history'}
          className={`magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full ${
            historyDrawerOpen ? 'border-[#FF5A36]/55 text-[#FF5A36]' : ''
          }`}
        >
          <History className="h-3.5 w-3.5" />
        </button>
        {!isMaximized && isDesktopViewport && (
          <button
            type="button"
            data-testid="ai-assistant-resize"
            onPointerDown={onResizePointerDown}
            onKeyDown={onResizeKeyDown}
            onClick={onResizeClick}
            aria-label={
              isRtl
                ? 'تغییر اندازه پنجره چت؛ با فلش‌ها تغییر دهید و برای بازنشانی کلیک کنید'
                : 'Resize chat window; use arrow keys to adjust or click to reset'
            }
            title={
              isRtl
                ? 'برای تغییر اندازه بکشید · کلیدهای جهت‌دار یا کلیک برای بازنشانی'
                : 'Drag to resize · use arrow keys or click to reset'
            }
            className={`magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36] ${
              dialogAnchoredLeft ? 'cursor-nesw-resize' : 'cursor-nwse-resize'
            }`}
          >
            <Grip className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setIsMaximized(!isMaximized)}
          aria-label={
            isMaximized
              ? isRtl
                ? 'بازگشت به حالت عادی'
                : 'Exit fullscreen'
              : isRtl
                ? 'بزرگ‌نمایی صفحه چت'
                : 'Maximize chat'
          }
          title={
            isMaximized
              ? isRtl
                ? 'بازگشت به حالت عادی'
                : 'Exit fullscreen'
              : isRtl
                ? 'بزرگ‌نمایی صفحه چت'
                : 'Maximize chat'
          }
          className="magma-key-indented hidden h-8 w-8 items-center justify-center rounded-full md:inline-flex"
        >
          {isMaximized ? (
            <Minimize2 className="h-3.5 w-3.5" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" />
          )}
        </button>
        {hasMessagesToClear && (
          <button
            type="button"
            onClick={onClearChat}
            aria-label={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
            title={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
            className="magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onCloseChat}
          data-testid="ai-assistant-close"
          aria-label={isRtl ? 'بستن چت‌بات' : 'Close assistant'}
          className="magma-key-indented inline-flex h-8 w-8 items-center justify-center rounded-full"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
