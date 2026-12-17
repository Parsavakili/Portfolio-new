import React from 'react';
import { Check, ChevronDown, Cpu, Zap } from 'lucide-react';
import {
  CHAT_MODEL_CATALOG,
  DEFAULT_FAST_CHAT_MODEL_ID,
  isAnyOrchestrationMode,
} from '../../services/modelConfig';
import { getOrchestrationModeUiMeta } from '../../services/orchestrationModes';
import type { TierActorContext } from '../../services/tiers';
import type { ExtensionPreferences } from '../../services/extensions/extensionStore';
import {
  FeaturedOrchestrationModeGrid,
  OrchestrationModeIcon,
} from '../AiOrchestrationPanels';
import { ExtensionToolsBar } from '../extensions';

interface ModelSelectorModalProps {
  modelMenuRef: React.RefObject<HTMLDivElement | null>;
  modelMenuOpen: boolean;
  setModelMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  selectedModel: string;
  siteAiModel: string;
  isFastDirectActive: boolean;
  activeModelDisplayShortLabel: string;
  activeOrchMeta: ReturnType<typeof getOrchestrationModeUiMeta>;
  isRtl: boolean;
  isMaximized: boolean;
  loading: boolean;
  actorTier: TierActorContext['tier'];
  extensionPreferences: ExtensionPreferences;
  onSyncExtensionPreferences: (preferences: ExtensionPreferences) => void;
  onSelectChatModel: (modelId: string) => void;
  onOpenGuestAuthModal: () => void;
}

export const ModelSelectorModal: React.FC<ModelSelectorModalProps> = ({
  modelMenuRef,
  modelMenuOpen,
  setModelMenuOpen,
  selectedModel,
  siteAiModel,
  isFastDirectActive,
  activeModelDisplayShortLabel,
  activeOrchMeta,
  isRtl,
  isMaximized,
  loading,
  actorTier,
  extensionPreferences,
  onSyncExtensionPreferences,
  onSelectChatModel,
  onOpenGuestAuthModal,
}) => {
  return (
    <div ref={modelMenuRef} className="relative mt-1">
      <button
        type="button"
        data-testid="ai-header-model-btn"
        disabled={loading}
        onClick={() => setModelMenuOpen((prev) => !prev)}
        aria-expanded={modelMenuOpen}
        aria-label={isRtl ? 'انتخاب مدل هوش مصنوعی' : 'Select AI model'}
        className="magma-pill-3d typo-ui inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium disabled:opacity-50"
      >
        {isFastDirectActive ? (
          <Zap className="h-3 w-3 shrink-0 text-[#FF5A36]" />
        ) : activeOrchMeta ? (
          <OrchestrationModeIcon
            iconKey={activeOrchMeta.iconKey}
            className="h-3 w-3 shrink-0 text-[#FF5A36]"
          />
        ) : (
          <Cpu className="h-3 w-3 shrink-0 text-[#FF5A36]" />
        )}
        <span
          dir={isRtl && (isFastDirectActive || Boolean(activeOrchMeta)) ? 'rtl' : 'ltr'}
          className={`truncate ${
            isFastDirectActive || activeOrchMeta ? 'typo-ui' : 'typo-heading font-semibold'
          }`}
        >
          {selectedModel === 'auto' && !isFastDirectActive
            ? `Auto · ${activeModelDisplayShortLabel}`
            : activeModelDisplayShortLabel}
        </span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 text-[#9C9CAA] transition-transform duration-150 ${
            modelMenuOpen ? 'rotate-180 text-[#FF5A36]' : ''
          }`}
        />
      </button>

      {modelMenuOpen && (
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
              {isRtl ? 'انتخاب مدل و حالت هوش مصنوعی' : 'Model & Orchestration'}
            </span>
            <span className="magma-eco-badge typo-hud inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
              <span>{isRtl ? 'کم‌مصرف • Eco' : 'Eco Battery'}</span>
            </span>
          </div>

          <div className="mb-2 rounded-xl border border-white/[0.06] bg-[#08080B] p-2">
            <p className="mb-1.5 px-1 text-[10px] font-medium text-[#8E8E9E]">
              {isRtl ? 'سبک گفتگو' : 'Chat style'}
            </p>
            <ExtensionToolsBar
              isRtl={isRtl}
              variant="modes"
              preferences={extensionPreferences}
              onPreferencesChange={onSyncExtensionPreferences}
            />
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

          <div className="px-2 py-1 text-[10px] font-semibold text-[#8E8E9E]">
            {isRtl ? 'حالت‌های ارکستراسیون چندمدله' : 'Multi-Agent Orchestration Modes'}
          </div>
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
        </div>
      )}
    </div>
  );
};
