import React from 'react';

export const MAGMA_EMBER_ACCENT = '#FF5A36';
export const MAGMA_BRAND_FA = 'ماگما AI';
export const MAGMA_BRAND_EN = 'Magma AI';
export const MAGMA_LOGO_SRC = '/assets/aistudio/1797505524398_a2aa6a35.jpg';

const LEGACY_DEFAULT_NAMES = new Set([
  '',
  'دستیار هوشمند پارسا',
  "Parsa's AI Assistant",
]);

/**
 * Resolves the assistant's display brand name, upgrading legacy defaults
 * seamlessly to "ماگما AI" / "Magma AI" while honoring custom admin overrides.
 */
export function resolveMagmaAssistantName(
  configuredName: string | undefined,
  isRtl: boolean
): string {
  const trimmed = (configuredName || '').trim();
  if (!trimmed || LEGACY_DEFAULT_NAMES.has(trimmed)) {
    return isRtl ? MAGMA_BRAND_FA : MAGMA_BRAND_EN;
  }
  return trimmed;
}

export interface MagmaMascotProps {
  size?: number;
  /** 'mark' tightly frames the iconic emerald-gold circuit M monogram; 'full' shows the complete MAGMA. CO emblem. */
  variant?: 'mark' | 'full';
  className?: string;
}

/**
 * Official Magma. Co brand logo framed inside a tactile, ultra-low-power
 * 3D obsidian bezel (1px top specular highlight, zero idle animations).
 */
export const MagmaMascot: React.FC<MagmaMascotProps> = ({
  size = 30,
  variant = 'mark',
  className = '',
}) => {
  const isFull = variant === 'full';
  const radius = isFull
    ? Math.max(12, Math.round(size * 0.2))
    : Math.max(6, Math.round(size * 0.28));

  return (
    <span
      data-testid={isFull ? 'magma-brand-logo-full' : 'magma-brand-logo'}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        boxShadow: isFull
          ? 'inset 0 1px 0 rgba(255,255,255,0.14), 0 12px 28px rgba(0,0,0,0.72), 0 0 0 1px rgba(52,211,153,0.14)'
          : 'inset 0 1px 0 rgba(255,255,255,0.18), 0 3px 8px rgba(0,0,0,0.6)',
      }}
      className={`relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden border border-emerald-400/20 bg-[#080C0B] ${className}`}
    >
      <img
        src={MAGMA_LOGO_SRC}
        alt="Magma. Co"
        width={size}
        height={size}
        loading="eager"
        decoding="async"
        draggable={false}
        style={
          isFull
            ? undefined
            : {
                transform: 'scale(2.02) translateY(9.5%)',
                transformOrigin: 'center center',
              }
        }
        className={`h-full w-full pointer-events-none ${
          isFull ? 'object-contain' : 'object-cover'
        }`}
      />
      {/* Crisp 1px top specular catchlight for sculpted 3D depth */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1.5 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
      />
    </span>
  );
};
