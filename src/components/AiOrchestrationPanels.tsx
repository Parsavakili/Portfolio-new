import {
  Bot,
  Check,
  GraduationCap,
  Lock,
  Music,
  Sparkles,
} from 'lucide-react';
import {
  FEATURED_ORCHESTRATION_MODES,
  type FeaturedOrchestrationModeMeta,
} from '../services/orchestrationModes';
import {
  tierPolicyEngine,
  type UserTier,
} from '../services/tiers/tierPolicyEngine';
import {
  SymphonyTimeline,
  AgentChecklistPanel,
  AcademicStudioBar,
  PaperProgressView,
  PaperExportActionBar,
} from './modes';

export {
  SymphonyTimeline as SymphonyOrchestrationView,
  AgentChecklistPanel as AutonomousAgentChecklistView,
  AcademicStudioBar as AcademicConfigBar,
  PaperProgressView as AcademicPaperProgressTracker,
  PaperExportActionBar as AcademicPaperActionBar,
};

export function OrchestrationModeIcon({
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

const MODE_REQUIRED_TIER_LABEL: Record<string, { en: string; fa: string }> = {
  'smart-orchestrator': { en: 'Standard+', fa: 'کاربر+' },
  'symphony-orchestrator': { en: 'VIP', fa: 'VIP' },
  'autonomous-agent': { en: 'VIP', fa: 'VIP' },
  'academic-writer': { en: 'VIP', fa: 'VIP' },
};

export function FeaturedOrchestrationModeGrid({
  selectedModel,
  isRtl,
  compact = false,
  actorTier = 'vip',
  onSelect,
  onLockedSelect,
}: {
  selectedModel: string;
  isRtl: boolean;
  compact?: boolean;
  actorTier?: UserTier;
  onSelect: (modelId: string) => void;
  onLockedSelect?: (modeId: string, reason: string) => void;
}) {
  return (
    <div
      data-testid={compact ? 'ai-tools-featured-modes' : 'ai-header-featured-modes'}
      className={compact ? 'grid grid-cols-1 gap-1.5' : 'grid grid-cols-1 gap-1.5 p-1'}
    >
      {FEATURED_ORCHESTRATION_MODES.map((mode) => {
        const active = selectedModel === mode.id;
        const access = tierPolicyEngine.checkModelAccess(
          { subjectId: `${actorTier}:ui-preview`, tier: actorTier },
          mode.id
        );
        const locked = !access.allowed;
        const tierBadge = MODE_REQUIRED_TIER_LABEL[mode.id] ?? {
          en: 'Pro',
          fa: 'حرفه‌ای',
        };

        return (
          <button
            key={mode.id}
            type="button"
            data-testid={`ai-model-option-${mode.id}`}
            onClick={() => {
              if (locked && onLockedSelect) {
                onLockedSelect(mode.id, access.reason ?? 'Upgrade required');
                return;
              }
              onSelect(mode.id);
            }}
            className={`group flex w-full items-start justify-between gap-2.5 rounded-xl px-3 py-2.5 text-start ${
              active
                ? 'magma-surface-raised border-[#FF5A36]/55 bg-[#171316] text-[#F5F5F8]'
                : locked
                  ? 'magma-surface-sunken text-[#8A8A98] hover:border-amber-400/30'
                  : 'magma-surface-raised text-[#EAEAEE]'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <span
                className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg magma-key-indented ${
                  active
                    ? 'border-[#FF5A36]/40 text-[#FF5A36]'
                    : locked
                      ? 'text-[#686876]'
                      : 'text-[#C8C8D4]'
                }`}
              >
                <OrchestrationModeIcon iconKey={mode.iconKey} className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] font-bold leading-snug text-[#F4F4F7]">
                    {isRtl ? mode.titleFa : mode.titleEn}
                  </span>
                  <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[9px] font-medium text-[#B8B8C6]">
                    {isRtl ? mode.badgeFa : mode.badgeEn}
                  </span>
                  <span
                    data-testid={`mode-tier-eligibility-${mode.id}`}
                    className={`magma-mono inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${
                      locked
                        ? 'border border-amber-400/30 bg-amber-500/10 text-amber-300'
                        : 'magma-eco-badge'
                    }`}
                  >
                    {locked && <Lock className="h-2.5 w-2.5" />}
                    <span>
                      {locked
                        ? isRtl
                          ? `نیاز به ${tierBadge.fa}`
                          : tierBadge.en
                        : isRtl
                          ? 'فعال'
                          : 'Ready'}
                    </span>
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-relaxed text-[#9C9CAA]">
                  {isRtl ? mode.descFa : mode.descEn}
                </p>
              </div>
            </div>
            {active && !locked && (
              <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
                <Check className="h-3 w-3 stroke-[2.5]" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
