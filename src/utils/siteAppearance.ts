import type { SiteSettings } from '../store/useSiteSettingsStore';

export type FontPresetFa = 'tech-iranian' | 'modern-clean' | 'editorial-classic';
export type FontPresetEn = 'tech-grotesk' | 'clean-sans' | 'mono-lab';
export type SurfacePreset =
  | 'cyber-slate'
  | 'midnight-obsidian'
  | 'deep-emerald'
  | 'carbon-neutral';
export type BorderRadiusStyle = 'sharp' | 'balanced' | 'pill';
export type AvailabilityStatus = 'available' | 'busy' | 'hidden';
export type AnnouncementTone = 'emerald' | 'cyan' | 'amber' | 'rose';
export type PreferredQualityTier = 'auto' | 'high' | 'medium' | 'low';

export const FONT_PRESET_FA_VALUES: readonly FontPresetFa[] = [
  'tech-iranian',
  'modern-clean',
  'editorial-classic',
] as const;

export const FONT_PRESET_EN_VALUES: readonly FontPresetEn[] = [
  'tech-grotesk',
  'clean-sans',
  'mono-lab',
] as const;

export const SURFACE_PRESET_VALUES: readonly SurfacePreset[] = [
  'cyber-slate',
  'midnight-obsidian',
  'deep-emerald',
  'carbon-neutral',
] as const;

export const BORDER_RADIUS_STYLE_VALUES: readonly BorderRadiusStyle[] = [
  'sharp',
  'balanced',
  'pill',
] as const;

export const AVAILABILITY_STATUS_VALUES: readonly AvailabilityStatus[] = [
  'available',
  'busy',
  'hidden',
] as const;

export const ANNOUNCEMENT_TONE_VALUES: readonly AnnouncementTone[] = [
  'emerald',
  'cyan',
  'amber',
  'rose',
] as const;

export const PREFERRED_QUALITY_TIER_VALUES: readonly PreferredQualityTier[] = [
  'auto',
  'high',
  'medium',
  'low',
] as const;

export interface SurfacePalette {
  labelEn: string;
  labelFa: string;
  darkBg: string;
  lightBg: string;
  gridDark: string;
  gridLight: string;
}

export const SURFACE_PALETTES: Record<SurfacePreset, SurfacePalette> = {
  'cyber-slate': {
    labelEn: 'Cyber Slate',
    labelFa: 'سرمه‌ای سایبری',
    darkBg: '#0A0E17',
    lightBg: '#F8FAFC',
    gridDark: 'rgba(0, 229, 255, 0.055)',
    gridLight: 'rgba(15, 23, 42, 0.045)',
  },
  'midnight-obsidian': {
    labelEn: 'Midnight Obsidian',
    labelFa: 'شب ابسیدین',
    darkBg: '#04060D',
    lightBg: '#F4F6FA',
    gridDark: 'rgba(99, 102, 241, 0.065)',
    gridLight: 'rgba(30, 41, 59, 0.045)',
  },
  'deep-emerald': {
    labelEn: 'Deep Emerald PCB',
    labelFa: 'زمردی PCB',
    darkBg: '#04120F',
    lightBg: '#F3FAF7',
    gridDark: 'rgba(16, 185, 129, 0.065)',
    gridLight: 'rgba(6, 95, 70, 0.045)',
  },
  'carbon-neutral': {
    labelEn: 'Carbon Neutral',
    labelFa: 'کربن خنثی',
    darkBg: '#0C0D10',
    lightBg: '#F7F7F8',
    gridDark: 'rgba(255, 255, 255, 0.045)',
    gridLight: 'rgba(24, 24, 27, 0.04)',
  },
};

export const FONT_FA_STACKS: Record<
  FontPresetFa,
  {
    display: string;
    heading: string;
    card: string;
    hud: string;
    nav: string;
    body: string;
    ui: string;
  }
> = {
  'tech-iranian': {
    display: "'Lalezar', 'Mikhak', 'Syne', system-ui, sans-serif",
    heading: "'Mikhak', 'Chakra Petch', 'Estedad Persian', system-ui, sans-serif",
    card: "'Mikhak', 'Estedad Persian', 'Chakra Petch', system-ui, sans-serif",
    hud: "'Azeret Mono', 'Mikhak', 'Estedad Persian', ui-monospace, monospace",
    nav: "'Estedad Persian', 'Bricolage Grotesque', 'Vazirmatn', system-ui, sans-serif",
    body: "'Shabnam', 'Instrument Sans', 'Vazirmatn', system-ui, sans-serif",
    ui: "'Estedad Persian', 'Bricolage Grotesque', 'Vazirmatn', system-ui, sans-serif",
  },
  'modern-clean': {
    display: "'Estedad', 'Vazirmatn', 'Sora', sans-serif",
    heading: "'Estedad', 'Vazirmatn', 'Space Grotesk', sans-serif",
    card: "'Vazirmatn', 'Estedad', 'Outfit', sans-serif",
    hud: "'Vazirmatn', 'Sahel', 'Geist', sans-serif",
    nav: "'Estedad', 'Vazirmatn', 'Space Grotesk', sans-serif",
    body: "'Vazirmatn', 'Estedad', 'IBM Plex Sans', sans-serif",
    ui: "'Vazirmatn', 'Estedad', 'Geist', sans-serif",
  },
  'editorial-classic': {
    display: "'Parastoo', 'Mikhak', 'Newsreader', serif",
    heading: "'Mikhak', 'Parastoo', 'Estedad Persian', serif",
    card: "'Parastoo', 'Shabnam', 'Newsreader', serif",
    hud: "'Azeret Mono', 'Mikhak', 'Estedad Persian', monospace",
    nav: "'Estedad Persian', 'Parastoo', 'Bricolage Grotesque', sans-serif",
    body: "'Parastoo', 'Newsreader', 'Vazirmatn', serif",
    ui: "'Estedad Persian', 'Shabnam', 'Bricolage Grotesque', sans-serif",
  },
};

export const FONT_EN_STACKS: Record<
  FontPresetEn,
  {
    display: string;
    heading: string;
    card: string;
    hud: string;
    nav: string;
    body: string;
    ui: string;
  }
> = {
  'tech-grotesk': {
    display: "'Syne', 'Lalezar', 'Mikhak', system-ui, sans-serif",
    heading: "'Chakra Petch', 'Mikhak', 'Estedad Persian', system-ui, sans-serif",
    card: "'Chakra Petch', 'Bricolage Grotesque', 'Estedad Persian', system-ui, sans-serif",
    hud: "'Azeret Mono', 'Mikhak', 'Estedad Persian', ui-monospace, monospace",
    nav: "'Bricolage Grotesque', 'Estedad Persian', 'Vazirmatn', system-ui, sans-serif",
    body: "'Instrument Sans', 'Shabnam', 'Vazirmatn', system-ui, sans-serif",
    ui: "'Bricolage Grotesque', 'Estedad Persian', 'Vazirmatn', system-ui, sans-serif",
  },
  'clean-sans': {
    display: "'Plus Jakarta Sans', 'Geist', 'Outfit', -apple-system, sans-serif",
    heading: "'Plus Jakarta Sans', 'Geist', -apple-system, sans-serif",
    card: "'Geist', 'Plus Jakarta Sans', -apple-system, sans-serif",
    hud: "'Geist', 'IBM Plex Sans', -apple-system, sans-serif",
    nav: "'Plus Jakarta Sans', 'Geist', -apple-system, sans-serif",
    body: "'Geist', 'IBM Plex Sans', -apple-system, sans-serif",
    ui: "'Geist', 'Plus Jakarta Sans', -apple-system, sans-serif",
  },
  'mono-lab': {
    display: "'Syne', 'JetBrains Mono', 'Lalezar', monospace",
    heading: "'Chakra Petch', 'JetBrains Mono', 'Mikhak', monospace",
    card: "'Azeret Mono', 'JetBrains Mono', 'Chakra Petch', monospace",
    hud: "'Azeret Mono', 'JetBrains Mono', ui-monospace, monospace",
    nav: "'Azeret Mono', 'Bricolage Grotesque', monospace",
    body: "'Instrument Sans', 'Shabnam', sans-serif",
    ui: "'Azeret Mono', 'Estedad Persian', monospace",
  },
};

export function hexToRgbChannels(hex: string, fallback = '00E5FF'): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex.trim())
    ? hex.trim().slice(1)
    : fallback;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

export type AppearanceInput = Pick<
  SiteSettings,
  | 'accentColor'
  | 'secondaryAccentColor'
  | 'surfacePreset'
  | 'fontPresetFa'
  | 'fontPresetEn'
  | 'fontScale'
  | 'borderRadiusStyle'
  | 'glassBlurStrength'
  | 'enableLiquidButtonWave'
  | 'liquidWaveIntensity'
>;

export interface ComputedAppearanceTokens {
  cssVars: Record<string, string>;
  dataAttrs: Record<string, string>;
}

/**
 * Pure mapper from SiteSettings appearance fields to root CSS custom properties
 * and data-* attributes. Tested directly with node:test and applied in App.tsx
 * and AdminPanelModal.tsx live preview.
 */
export function computeAppearanceTokens(
  settings: AppearanceInput
): ComputedAppearanceTokens {
  const accentHex = /^#[0-9a-fA-F]{6}$/.test(settings.accentColor)
    ? settings.accentColor.toUpperCase()
    : '#00E5FF';
  const secondaryHex = /^#[0-9a-fA-F]{6}$/.test(settings.secondaryAccentColor)
    ? settings.secondaryAccentColor.toUpperCase()
    : '#10B981';

  const surface =
    SURFACE_PALETTES[settings.surfacePreset] ?? SURFACE_PALETTES['cyber-slate'];
  const faStack =
    FONT_FA_STACKS[settings.fontPresetFa] ?? FONT_FA_STACKS['tech-iranian'];
  const enStack =
    FONT_EN_STACKS[settings.fontPresetEn] ?? FONT_EN_STACKS['tech-grotesk'];

  const safeFontScale = Number.isFinite(settings.fontScale)
    ? Math.min(1.15, Math.max(0.9, settings.fontScale))
    : 1.0;
  const safeGlassBlur = Number.isFinite(settings.glassBlurStrength)
    ? Math.min(1.6, Math.max(0.0, settings.glassBlurStrength))
    : 1.0;
  const safeLiquidIntensity = Number.isFinite(settings.liquidWaveIntensity)
    ? Math.min(1.6, Math.max(0.4, settings.liquidWaveIntensity))
    : 1.0;

  return {
    cssVars: {
      '--accent-primary': accentHex,
      '--accent-rgb': hexToRgbChannels(accentHex, '00E5FF'),
      '--accent-secondary': secondaryHex,
      '--accent-secondary-rgb': hexToRgbChannels(secondaryHex, '10B981'),
      '--surface-dark-bg': surface.darkBg,
      '--surface-light-bg': surface.lightBg,
      '--surface-grid-dark': surface.gridDark,
      '--surface-grid-light': surface.gridLight,
      '--font-scale': `${Math.round(safeFontScale * 100)}%`,
      '--glass-blur-scale': `${safeGlassBlur.toFixed(2)}`,
      '--liquid-wave-scale': `${safeLiquidIntensity.toFixed(2)}`,
      '--font-fa-display': faStack.display,
      '--font-fa-heading': faStack.heading,
      '--font-fa-card': faStack.card,
      '--font-fa-hud': faStack.hud,
      '--font-fa-nav': faStack.nav,
      '--font-fa-body': faStack.body,
      '--font-fa-ui': faStack.ui,
      '--font-en-display': enStack.display,
      '--font-en-heading': enStack.heading,
      '--font-en-card': enStack.card,
      '--font-en-hud': enStack.hud,
      '--font-en-nav': enStack.nav,
      '--font-en-body': enStack.body,
      '--font-en-ui': enStack.ui,
    },
    dataAttrs: {
      'data-radius-style': settings.borderRadiusStyle,
      'data-surface-preset': settings.surfacePreset,
      'data-liquid-wave': settings.enableLiquidButtonWave ? 'on' : 'off',
    },
  };
}

export function applySiteAppearanceToRoot(
  root: HTMLElement,
  settings: AppearanceInput
): void {
  const { cssVars, dataAttrs } = computeAppearanceTokens(settings);
  for (const [prop, val] of Object.entries(cssVars)) {
    root.style.setProperty(prop, val);
  }
  for (const [attr, val] of Object.entries(dataAttrs)) {
    root.setAttribute(attr, val);
  }
}

export interface DesignPresetDefinition {
  id: string;
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
  patch: Partial<SiteSettings>;
}

export const DESIGN_PRESETS: readonly DesignPresetDefinition[] = [
  {
    id: 'cyber-default',
    labelEn: 'Cyber Hardware (Default)',
    labelFa: 'سخت‌افزار سایبری (پیش‌فرض)',
    descEn: 'Cyan & Emerald neon accents, tech Iranian fonts, full 3D optics.',
    descFa: 'رنگ فیروزه‌ای و زمردی، فونت تکنولوژیک فارسی، افکت‌های کامل سه‌بعدی.',
    patch: {
      accentColor: '#00E5FF',
      secondaryAccentColor: '#10B981',
      surfacePreset: 'cyber-slate',
      fontPresetFa: 'tech-iranian',
      fontPresetEn: 'tech-grotesk',
      borderRadiusStyle: 'balanced',
      glassBlurStrength: 1.0,
      enableLiquidButtonWave: true,
      liquidWaveIntensity: 1.0,
      spaceBgColor: '#03110E',
      glowIntensity: 0.8,
      sceneExposure: 1.15,
    },
  },
  {
    id: 'emerald-pcb',
    labelEn: 'Emerald PCB Lab',
    labelFa: 'آزمایشگاه PCB زمردی',
    descEn: 'Deep emerald solder-mask atmosphere with gold/amber accents.',
    descFa: 'فضای سبز برد مدار چاپی با رنگ مکمل طلایی و فونت خوانا.',
    patch: {
      accentColor: '#10B981',
      secondaryAccentColor: '#F59E0B',
      surfacePreset: 'deep-emerald',
      fontPresetFa: 'tech-iranian',
      fontPresetEn: 'mono-lab',
      borderRadiusStyle: 'sharp',
      glassBlurStrength: 1.0,
      enableLiquidButtonWave: true,
      spaceBgColor: '#02150E',
      glowIntensity: 0.95,
      sceneExposure: 1.2,
    },
  },
  {
    id: 'executive-minimal',
    labelEn: 'Executive Minimal',
    labelFa: 'مینیمال و رسمی',
    descEn: 'Clean typography, subtle glow, crisp neutral obsidian canvas.',
    descFa: 'تایپوگرافی بسیار تمیز، درخشش ملایم و پس‌زمینه تیره خنثی.',
    patch: {
      accentColor: '#3B82F6',
      secondaryAccentColor: '#06B6D4',
      surfacePreset: 'carbon-neutral',
      fontPresetFa: 'modern-clean',
      fontPresetEn: 'clean-sans',
      borderRadiusStyle: 'balanced',
      glassBlurStrength: 0.75,
      enableLiquidButtonWave: true,
      liquidWaveIntensity: 0.7,
      spaceBgColor: '#070910',
      glowIntensity: 0.45,
      sceneExposure: 1.05,
    },
  },
  {
    id: 'battery-performance',
    labelEn: 'Ultra Fast / Low GPU',
    labelFa: 'سریع و کم‌مصرف',
    descEn: 'Disables heavy blur, orbs, tilt, and lowers 3D load for maximum speed.',
    descFa: 'کاهش بلور، غیرفعال‌سازی افکت‌های سنگین و بهینه‌سازی برای سرعت بالا.',
    patch: {
      glassBlurStrength: 0.25,
      enableLiquidButtonWave: false,
      enableCardTilt: false,
      showAmbientOrbs: false,
      enable2dBgScene: false,
      glowIntensity: 0.3,
      starDensityScale: 0.45,
      preferredQualityTier: 'low',
    },
  },
];
