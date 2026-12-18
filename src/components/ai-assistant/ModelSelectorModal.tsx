import React, { Suspense, lazy } from 'react';
import { Bot, Check, ChevronDown, Cpu, GraduationCap, Music, Sparkles, Zap } from 'lucide-react';
import type {
  FeaturedOrchestrationModeMeta,
  getOrchestrationModeUiMeta,
} from '../../services/orchestrationModes';
import type { TierActorContext } from '../../services/tiers';

const LazyModelSelectorMenuContent = lazy(() => import('./ModelSelectorMenuContent'));

function OrchestrationModeIcon({
  iconKey,
  className = 'h-4 w-4',
}: {
  iconKey: FeaturedOrchestrationModeMeta['iconKey'];
  className?: string;
}) {
  switch (iconKey) {
    case 'music':
      return <Music className={className} />;
    case 'bot':
      return <Bot className={className} />;
    case 'graduation':
      return <GraduationCap className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
}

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
        <Suspense
          fallback={
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="magma-popover fixed inset-x-3 top-[calc(env(safe-area-inset-top)_+_4.6rem)] z-50 mx-auto w-auto max-w-md rounded-2xl p-4 text-center text-xs text-[#9C9CAA] md:absolute md:inset-x-auto md:top-full md:mt-2 md:w-[23rem]"
            >
              <Check className="hidden" />
              {isRtl ? 'در حال بارگذاری مدل‌ها...' : 'Loading models...'}
            </div>
          }
        >
          <LazyModelSelectorMenuContent
            modelMenuOpen={modelMenuOpen}
            setModelMenuOpen={setModelMenuOpen}
            selectedModel={selectedModel}
            siteAiModel={siteAiModel}
            isFastDirectActive={isFastDirectActive}
            isRtl={isRtl}
            isMaximized={isMaximized}
            actorTier={actorTier}
            onSelectChatModel={onSelectChatModel}
            onOpenGuestAuthModal={onOpenGuestAuthModal}
          />
        </Suspense>
      )}
    </div>
  );
};
