import React from 'react';
import { KeyRound } from 'lucide-react';
import { isByokActive } from '../storage';
import { BYOK_PROVIDER_META, type ByokConfig } from '../types';

interface ByokStatusBadgeProps {
  config: ByokConfig;
  isRtl: boolean;
  onClick: () => void;
}

export const ByokStatusBadge: React.FC<ByokStatusBadgeProps> = ({
  config,
  isRtl,
  onClick,
}) => {
  if (!isByokActive(config)) return null;
  const providerLabel =
    config.provider === 'gemini'
      ? 'Gemini'
      : config.provider === 'openrouter'
        ? 'OpenRouter'
        : 'Mistral';

  return (
    <button
      type="button"
      data-testid="byok-header-badge"
      onClick={onClick}
      title={
        isRtl
          ? `حالت کلید شخصی فعال (${BYOK_PROVIDER_META[config.provider].nameFa}) — کلیک برای تنظیمات`
          : `Personal API Key active (${BYOK_PROVIDER_META[config.provider].nameEn}) — click to configure`
      }
      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-300 transition-colors hover:border-emerald-400/70 hover:bg-emerald-500/20"
    >
      <KeyRound className="h-2.5 w-2.5 shrink-0" />
      <span className="whitespace-nowrap">
        {isRtl ? `کلید شخصی · ${providerLabel}` : `BYOK · ${providerLabel}`}
      </span>
    </button>
  );
};
