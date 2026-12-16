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
            className={`group flex w-full items-start justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-start transition-all ${
              active
                ? `${mode.borderActiveClass} ${mode.glowClass}`
                : locked
                  ? 'border-white/10 bg-slate-950/75 text-slate-400 hover:border-amber-400/35 hover:bg-amber-500/5'
                  : 'border-white/12 bg-slate-900/75 text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
            }`}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <span
                className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-black/30 ${
                  locked ? 'text-slate-500' : mode.iconColorClass
                }`}
              >
                <OrchestrationModeIcon iconKey={mode.iconKey} className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11.5px] font-bold leading-snug">
                    {isRtl ? mode.titleFa : mode.titleEn}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${mode.badgeClass}`}
                  >
                    {isRtl ? mode.badgeFa : mode.badgeEn}
                  </span>
                  <span
                    data-testid={`mode-tier-eligibility-${mode.id}`}
                    className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                      locked
                        ? 'border border-amber-400/35 bg-amber-500/15 text-amber-300'
                        : 'border border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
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
                <p className="mt-0.5 text-[10px] leading-snug text-slate-300/85">
                  {isRtl ? mode.descFa : mode.descEn}
                </p>
              </div>
            </div>
            {active && !locked && (
              <Check className={`mt-1 h-3.5 w-3.5 shrink-0 ${mode.iconColorClass}`} />
            )}
          </button>
        );
      })}
    </div>
  );
}
