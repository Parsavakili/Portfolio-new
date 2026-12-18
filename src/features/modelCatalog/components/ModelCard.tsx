import React from 'react';
import { Check, Eye, Brain } from 'lucide-react';
import {
  PROVIDER_LABELS,
  formatContextTokens,
  type DiscoveredModel,
} from '../types';

interface ModelCardProps {
  model: DiscoveredModel;
  active: boolean;
  isRtl: boolean;
  onSelect: (modelId: string) => void;
}

export const ModelCard: React.FC<ModelCardProps> = ({
  model,
  active,
  isRtl,
  onSelect,
}) => {
  const healthDotClass =
    model.healthState === 'healthy'
      ? 'bg-emerald-400'
      : model.healthState === 'degraded'
        ? 'bg-amber-400'
        : 'bg-rose-400';

  return (
    <button
      type="button"
      aria-pressed={active}
      data-testid={`discovered-model-option-${model.id}`}
      onClick={() => onSelect(model.id)}
      className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-start transition-colors ${
        active
          ? 'border-[#FF5A36]/60 bg-[#171316] text-[#F5F5F8]'
          : 'border-white/[0.06] bg-[#0D0D13] text-[#EAEAEE] hover:border-white/[0.16] hover:bg-[#12121A]'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${healthDotClass}`}
            title={model.healthState}
          />
          <span dir="ltr" className="typo-heading truncate text-xs font-semibold text-[#F4F4F7]">
            {model.displayName}
          </span>
          {model.isNew && (
            <span className="rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-semibold text-emerald-300">
              {isRtl ? 'جدید' : 'NEW'}
            </span>
          )}
          <span className="text-[9.5px] font-medium text-[#8E8E9E]">
            {PROVIDER_LABELS[model.provider] ?? model.provider}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#9C9CAA]">
          <span className="truncate">{isRtl ? model.useCaseFa : model.useCaseEn}</span>
          <span className="font-mono text-[9.5px] tabular-nums text-[#7C7C8E]">
            {formatContextTokens(model.contextLength)}
          </span>
          {model.supportsVision && (
            <span className="inline-flex items-center gap-0.5 text-[9.5px] text-cyan-300/90">
              <Eye className="h-2.5 w-2.5" />
              <span>{isRtl ? 'تصویر' : 'Vision'}</span>
            </span>
          )}
          {model.supportsReasoning && (
            <span className="inline-flex items-center gap-0.5 text-[9.5px] text-amber-300/90">
              <Brain className="h-2.5 w-2.5" />
              <span>{isRtl ? 'استدلال' : 'Reasoning'}</span>
            </span>
          )}
        </div>
      </div>
      {active && (
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF5A36]/15 text-[#FF5A36]">
          <Check className="h-3 w-3 stroke-[2.5]" />
        </span>
      )}
    </button>
  );
};
