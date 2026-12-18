import React from 'react';
import { Check, ChevronDown, Zap } from 'lucide-react';
import {
  CHAT_MODEL_CATALOG,
  DEFAULT_FAST_CHAT_MODEL_ID,
  isAnyOrchestrationMode,
} from '../../services/modelConfig';
import type { TierActorContext } from '../../services/tiers';
import { FeaturedOrchestrationModeGrid } from '../AiOrchestrationPanels';
import { ChatModelPicker } from '../../features/modelCatalog/components/ChatModelPicker';

export interface ModelSelectorMenuContentProps {
  modelMenuOpen: boolean;
  setModelMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedModel: string;
  siteAiModel: string;
  isFastDirectActive: boolean;
  isRtl: boolean;
  isMaximized: boolean;
  actorTier: TierActorContext['tier'];
  onSelectChatModel: (modelId: string) => void;
  onOpenGuestAuthModal: () => void;
}

const ModelSelectorMenuContent: React.FC<ModelSelectorMenuContentProps> = ({
  modelMenuOpen,
  setModelMenuOpen,
  selectedModel,
  siteAiModel,
  isFastDirectActive,
  isRtl,
  isMaximized,
  actorTier,
  onSelectChatModel,
  onOpenGuestAuthModal,
}) => {
  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="ai-header-model-menu"
      style={{
        maxHeight: isMaximized ? 'min(66dvh, 520px)' : 'min(58dvh, 420px)',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
      }}
      className={`magma-popover fixed inset-x-3 top-[calc(env(safe-area-inset-top)_+_4.6rem)] z-50 mx-auto w-auto max-w-md overflow-y-auto overscroll-contain rounded-2xl p-2.5 pb-4 md:absolute md:inset-x-auto md:top-full md:mt-2 md:w-[23rem] md:max-w-none md:mx-0 ${
        isRtl ? 'md:left-auto md:right-0' : 'md:right-auto md:left-0'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/[0.06] px-2 pb-2">
        <span className="typo-heading text-[11px] font-bold text-[#EAEAEE]">
          {isRtl ? 'انتخاب مدل هوش مصنوعی' : 'Select AI Model'}
        </span>
        <span className="magma-eco-badge typo-hud inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
          <span>{isRtl ? 'کم‌مصرف • Eco' : 'Eco Battery'}</span>
        </span>
      </div>

      {/* Fast Direct Default Mode */}
      <div className="mb-2">
        <button
          type="button"
          aria-pressed={isFastDirectActive}
          data-testid="ai-model-option-fast-direct"
          onClick={() => onSelectChatModel(DEFAULT_FAST_CHAT_MODEL_ID)}
          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start transition-colors ${
            isFastDirectActive
              ? 'magma-surface-raised border-[#FF5A36]/60 bg-[#171316] text-[#F5F5F8]'
              : 'magma-surface-raised text-[#EAEAEE]'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 shrink-0 text-[#FF5A36]" />
              <span className="typo-heading truncate text-xs font-bold text-[#F4F4F7]">
                {isRtl ? 'حالت سریع (پاسخ مستقیم)' : 'Fast Direct Mode'}
              </span>
              <span className="magma-eco-badge typo-hud shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold">
                {isRtl ? 'پیش‌فرض' : 'Default'}
              </span>
            </div>
            <p className="typo-ui mt-0.5 truncate text-[10px] text-[#9C9CAA]">
              {isRtl
                ? 'پاسخ‌دهی فوری و مستقیم بدون تاخیر ارکستراسیون چندمرحله‌ای'
                : 'Instant direct answers with zero multi-stage orchestrator overhead'}
            </p>
          </div>
          {isFastDirectActive && (
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
              <Check className="h-3 w-3 stroke-[2.5]" />
            </span>
          )}
        </button>
      </div>

      <div className="mt-2 border-t border-white/[0.06] px-2 pt-2.5 pb-1.5 text-[10px] font-semibold text-[#8E8E9E]">
        {isRtl ? 'مدل‌های تکی مستقیم' : 'Direct Individual Models'}
      </div>
      <div className="space-y-1.5 p-0.5">
        {CHAT_MODEL_CATALOG.filter((m) => !isAnyOrchestrationMode(m.id)).map((m) => {
          const active = selectedModel === m.id;
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              data-testid={`ai-model-option-${m.id}`}
              onClick={() => onSelectChatModel(m.id)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start ${
                active
                  ? 'magma-surface-raised border-[#FF5A36]/55 bg-[#171316] text-[#F5F5F8]'
                  : 'magma-surface-raised text-[#EAEAEE]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    dir="ltr"
                    className="typo-heading truncate text-xs font-semibold text-[#F4F4F7]"
                  >
                    {m.label}
                  </span>
                  <span
                    className={`typo-hud shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${
                      m.provider === 'nvidia'
                        ? 'magma-eco-badge'
                        : 'border border-white/[0.08] bg-white/[0.04] text-[#B8B8C6]'
                    }`}
                  >
                    {isRtl ? m.badgeFa : m.badgeEn}
                  </span>
                </div>
                <p className="typo-ui mt-0.5 truncate text-[10px] text-[#9C9CAA]">
                  {isRtl ? m.descFa : m.descEn}
                </p>
              </div>
              {active && (
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
                  <Check className="h-3 w-3 stroke-[2.5]" />
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={selectedModel === 'auto'}
          onClick={() => onSelectChatModel('auto')}
          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start ${
            selectedModel === 'auto'
              ? 'magma-surface-raised border-[#FF5A36]/55 bg-[#171316] text-[#F5F5F8]'
              : 'magma-surface-raised text-[#EAEAEE]'
          }`}
        >
          <div className="min-w-0">
            <p className="typo-heading truncate text-xs font-semibold text-[#F4F4F7]">
              {isRtl ? 'پیش‌فرض تنظیمات سایت (Auto)' : 'Auto (Site Default)'}
            </p>
            <p className="typo-code magma-mono truncate text-[10px] text-[#8E8E9E]">
              {siteAiModel}
            </p>
          </div>
          {selectedModel === 'auto' && (
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
              <Check className="h-3 w-3 stroke-[2.5]" />
            </span>
          )}
        </button>
      </div>

      <div className="mt-2.5 border-t border-white/[0.06] px-1 pt-2.5">
        <div className="mb-1.5 px-1 text-[10px] font-semibold text-[#8E8E9E]">
          {isRtl ? 'کاتالوگ هوشمند مدل‌های رایگان' : 'Discovered Free Models Catalog'}
        </div>
        <ChatModelPicker
          selectedModel={selectedModel}
          isRtl={isRtl}
          enabled={modelMenuOpen}
          onSelect={onSelectChatModel}
        />
      </div>

      {/* Advanced Multi-Agent Orchestration Modes — collapsed by default */}
      <details className="mt-2.5 rounded-xl border border-white/[0.06] bg-[#0A0A0F] p-1.5">
        <summary className="flex cursor-pointer list-none items-center justify-between px-2 py-1.5 text-[10.5px] font-semibold text-[#9C9CAA] hover:text-[#F4F4F7]">
          <span>
            {isRtl
              ? 'حالت‌های پیشرفته ارکستراسیون چندمدله'
              : 'Advanced Multi-Agent Modes'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        </summary>
        <div className="pt-1.5">
          <FeaturedOrchestrationModeGrid
            selectedModel={selectedModel}
            isRtl={isRtl}
            actorTier={actorTier}
            onSelect={onSelectChatModel}
            onLockedSelect={() => {
              setModelMenuOpen(false);
              onOpenGuestAuthModal();
            }}
          />
        </div>
      </details>
    </div>
  );
};

export default ModelSelectorMenuContent;
