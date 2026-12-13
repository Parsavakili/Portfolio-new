import React from 'react';
import { Sparkles } from 'lucide-react';
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_LIMITS,
  type SiteSettings,
} from '../../store/useSiteSettingsStore';
import { DESIGN_PRESETS, SURFACE_PALETTES } from '../../utils/siteAppearance';
import {
  AdminCard,
  AdminColorPickerRow,
  AdminSegmentedChoice,
  AdminSliderRow,
  AdminToggleRow,
} from './AdminControlPrimitives';

const PRIMARY_SWATCHES = [
  { hex: '#00E5FF', nameEn: 'Cyan', nameFa: 'فیروزه‌ای' },
  { hex: '#10B981', nameEn: 'Emerald', nameFa: 'زمردی' },
  { hex: '#38BDF8', nameEn: 'Sky', nameFa: 'آسمانی' },
  { hex: '#F59E0B', nameEn: 'Amber', nameFa: 'کهربایی' },
  { hex: '#A78BFA', nameEn: 'Violet', nameFa: 'بنفش' },
  { hex: '#F43F5E', nameEn: 'Rose', nameFa: 'رز' },
] as const;

const SECONDARY_SWATCHES = [
  { hex: '#10B981', nameEn: 'Emerald', nameFa: 'زمردی' },
  { hex: '#22D3EE', nameEn: 'Aqua', nameFa: 'آکوا' },
  { hex: '#F59E0B', nameEn: 'Amber', nameFa: 'طلایی' },
  { hex: '#6366F1', nameEn: 'Indigo', nameFa: 'نیلی' },
  { hex: '#EC4899', nameEn: 'Magenta', nameFa: 'سرخابی' },
] as const;

type UpdateFieldFn = <K extends keyof SiteSettings>(
  key: K,
  value: SiteSettings[K]
) => void;

type PersistSingleFn = <K extends keyof SiteSettings>(
  key: K,
  value: SiteSettings[K],
  customNotice?: string
) => void;

interface AdminDesignControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  persistSingleSetting: PersistSingleFn;
  onApplyDesignPreset: (patch: Partial<SiteSettings>, label: string) => void;
  onCommitSlider: (
    key: 'fontScale' | 'glassBlurStrength' | 'liquidWaveIntensity',
    value: number,
    labelFa: string,
    labelEn: string
  ) => void;
  onStepSlider: (
    key: 'fontScale' | 'glassBlurStrength' | 'liquidWaveIntensity',
    delta: number,
    min: number,
    max: number,
    labelFa: string,
    labelEn: string
  ) => void;
  onResetSlider: (
    key: 'fontScale' | 'glassBlurStrength' | 'liquidWaveIntensity',
    labelFa: string,
    labelEn: string
  ) => void;
  isFa: boolean;
}

export const AdminDesignControls: React.FC<AdminDesignControlsProps> = ({
  draft,
  updateField,
  persistSingleSetting,
  onApplyDesignPreset,
  onCommitSlider,
  onStepSlider,
  onResetSlider,
  isFa,
}) => (
  <div className="space-y-4">
    {/* 1-Click Design Presets */}
    <AdminCard
      tone="cyan"
      title={isFa ? 'پریست‌های آماده طراحی (تغییر یک‌کلیکی)' : 'One-Click Design Presets'}
      description={
        isFa
          ? 'کل هویت بصری، رنگ‌ها، فونت، شیشه و عملکرد سایت را با یک کلیک تغییر دهید.'
          : 'Switch colors, surface palette, typography, glass blur, and motion profile in one click.'
      }
    >
      <div className="grid gap-2.5 sm:grid-cols-2">
        {DESIGN_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            data-testid={`design-preset-${preset.id}`}
            onClick={() =>
              onApplyDesignPreset(
                preset.patch,
                isFa ? preset.labelFa : preset.labelEn
              )
            }
            className="group flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-start transition-all hover:border-cyan-400/60 hover:bg-slate-900/90"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span>{isFa ? preset.labelFa : preset.labelEn}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                {isFa ? preset.descFa : preset.descEn}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1 pt-0.5">
              {preset.patch.accentColor && (
                <span
                  className="h-3.5 w-3.5 rounded-full border border-white/25"
                  style={{ backgroundColor: preset.patch.accentColor }}
                />
              )}
              {preset.patch.secondaryAccentColor && (
                <span
                  className="h-3.5 w-3.5 rounded-full border border-white/25"
                  style={{ backgroundColor: preset.patch.secondaryAccentColor }}
                />
              )}
            </div>
          </button>
        ))}
      </div>
    </AdminCard>

    {/* Colors & Surface Background */}
    <AdminCard
      title={isFa ? 'پالت رنگی و پس‌زمینه سطح' : 'Color Palette & Surface Theme'}
      description={
        isFa
          ? 'رنگ اصلی، رنگ مکمل و تم پس‌زمینه صفحه را زنده تنظیم کنید.'
          : 'Customize primary accent, secondary emerald/highlight accent, and canvas surface tone live.'
      }
    >
      <div className="space-y-4">
        <AdminColorPickerRow
          isFa={isFa}
          label={isFa ? 'رنگ اصلی (Primary Accent)' : 'Primary Accent Color'}
          value={draft.accentColor}
          swatches={PRIMARY_SWATCHES}
          onSelectSwatch={(hex) =>
            persistSingleSetting(
              'accentColor',
              hex,
              isFa ? 'رنگ اصلی ذخیره شد.' : 'Primary accent saved.'
            )
          }
          onChangeCustom={(hex) => updateField('accentColor', hex)}
        />

        <AdminColorPickerRow
          isFa={isFa}
          label={isFa ? 'رنگ مکمل (Secondary Accent)' : 'Secondary Accent Color'}
          value={draft.secondaryAccentColor}
          swatches={SECONDARY_SWATCHES}
          onSelectSwatch={(hex) =>
            persistSingleSetting(
              'secondaryAccentColor',
              hex,
              isFa ? 'رنگ مکمل ذخیره شد.' : 'Secondary accent saved.'
            )
          }
          onChangeCustom={(hex) => updateField('secondaryAccentColor', hex)}
        />

        <div>
          <p className="mb-2 text-xs font-medium text-slate-300">
            {isFa ? 'پالت پس‌زمینه (Surface Preset)' : 'Canvas Surface Palette'}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              Object.keys(SURFACE_PALETTES) as Array<keyof typeof SURFACE_PALETTES>
            ).map((key) => {
              const p = SURFACE_PALETTES[key];
              const active = draft.surfacePreset === key;
              return (
                <button
                  key={key}
                  type="button"
                  data-testid={`surface-preset-${key}`}
                  onClick={() => updateField('surfacePreset', key)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-start text-xs transition-all ${
                    active
                      ? 'border-cyan-400/75 bg-cyan-500/15 font-semibold text-white'
                      : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                    style={{ backgroundColor: p.darkBg }}
                  />
                  <span className="truncate">{isFa ? p.labelFa : p.labelEn}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </AdminCard>

    {/* Typography & Font Presets */}
    <AdminCard
      title={isFa ? 'تایپوگرافی و فونت‌ها' : 'Typography & Fonts'}
      description={
        isFa
          ? 'فونت فارسی، فونت انگلیسی و مقیاس کلی اندازه نوشته‌ها را در کل سایت تغییر دهید.'
          : 'Switch Persian and English font families and scale global text legibility.'
      }
    >
      <div className="space-y-4">
        <AdminSegmentedChoice
          label={isFa ? 'پریست فونت فارسی' : 'Persian Font Preset'}
          value={draft.fontPresetFa}
          columns={3}
          testIdPrefix="font-fa"
          onChange={(v) => updateField('fontPresetFa', v)}
          options={[
            {
              value: 'tech-iranian',
              label: isFa ? 'تکنولوژی ایرانی' : 'Tech Iranian',
              sublabel: 'Yekan Bakh + Estedad',
            },
            {
              value: 'modern-clean',
              label: isFa ? 'مدرن و تمیز' : 'Modern Clean',
              sublabel: 'Vazirmatn',
            },
            {
              value: 'editorial-classic',
              label: isFa ? 'تحریری و کلاسیک' : 'Editorial Classic',
              sublabel: 'Lalezar + Vazirmatn',
            },
          ]}
        />

        <AdminSegmentedChoice
          label={isFa ? 'پریست فونت انگلیسی' : 'English Font Preset'}
          value={draft.fontPresetEn}
          columns={3}
          testIdPrefix="font-en"
          onChange={(v) => updateField('fontPresetEn', v)}
          options={[
            {
              value: 'tech-grotesk',
              label: isFa ? 'مهندسی مدرن' : 'Tech Grotesk',
              sublabel: 'Syne + Space Grotesk',
            },
            {
              value: 'clean-sans',
              label: isFa ? 'مینیمال خوانا' : 'Clean Sans',
              sublabel: 'Plus Jakarta Sans',
            },
            {
              value: 'mono-lab',
              label: isFa ? 'آزمایشگاهی مونو' : 'Mono Lab',
              sublabel: 'JetBrains Mono',
            },
          ]}
        />

        <AdminSliderRow
          isFa={isFa}
          testId="slider-fontScale"
          label={isFa ? 'مقیاس اندازه فونت کل سایت' : 'Global Font Scale'}
          hint={
            isFa
              ? 'برای خوانایی بیشتر می‌توانید تا ۱۱۵٪ بزرگ‌تر یا تا ۹۰٪ فشرده‌تر کنید.'
              : 'Scale all text globally from 90% compact to 115% large-print readability.'
          }
          value={draft.fontScale}
          defaultValue={DEFAULT_SITE_SETTINGS.fontScale}
          min={SITE_SETTINGS_LIMITS.fontScale.min}
          max={SITE_SETTINGS_LIMITS.fontScale.max}
          step={0.05}
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onLiveChange={(v) => updateField('fontScale', v)}
          onCommit={(v) =>
            onCommitSlider('fontScale', v, 'مقیاس فونت', 'Font scale')
          }
          onStep={(d) =>
            onStepSlider(
              'fontScale',
              d,
              SITE_SETTINGS_LIMITS.fontScale.min,
              SITE_SETTINGS_LIMITS.fontScale.max,
              'مقیاس فونت',
              'Font scale'
            )
          }
          onReset={() =>
            onResetSlider('fontScale', 'مقیاس فونت', 'Font scale')
          }
        />
      </div>
    </AdminCard>

    {/* Shape, Glass & Liquid Wave */}
    <AdminCard
      title={isFa ? 'فرم گوشه‌ها، شیشه مایع و افکت‌های حرکتی' : 'Shape, Liquid Glass & Visual Effects'}
      description={
        isFa
          ? 'انحنای کارت‌ها، شدت تاری شیشه، موج مایع دکمه‌ها و افکت‌های نمای دوبعدی را کنترل کنید.'
          : 'Tune corner radius, glass blur intensity, liquid click wave, and 2D motion effects.'
      }
    >
      <div className="space-y-4">
        <AdminSegmentedChoice
          label={isFa ? 'انحنای گوشه کارت‌ها و دکمه‌ها' : 'Corner Radius Style'}
          value={draft.borderRadiusStyle}
          columns={3}
          testIdPrefix="radius-style"
          onChange={(v) => updateField('borderRadiusStyle', v)}
          options={[
            { value: 'sharp', label: isFa ? 'تیز و صنعتی' : 'Sharp / Industrial' },
            { value: 'balanced', label: isFa ? 'متعادل (پیش‌فرض)' : 'Balanced (Default)' },
            { value: 'pill', label: isFa ? 'کاملاً گرد و نرم' : 'Soft / Pill' },
          ]}
        />

        <AdminSliderRow
          isFa={isFa}
          testId="slider-glassBlurStrength"
          label={isFa ? 'شدت تاری شیشه (Glass Blur)' : 'Liquid Glass Blur Strength'}
          value={draft.glassBlurStrength}
          defaultValue={DEFAULT_SITE_SETTINGS.glassBlurStrength}
          min={SITE_SETTINGS_LIMITS.glassBlurStrength.min}
          max={SITE_SETTINGS_LIMITS.glassBlurStrength.max}
          step={0.1}
          formatValue={(v) => `${Math.round(v * 100)}%`}
          onLiveChange={(v) => updateField('glassBlurStrength', v)}
          onCommit={(v) =>
            onCommitSlider(
              'glassBlurStrength',
              v,
              'شدت تاری شیشه',
              'Glass blur strength'
            )
          }
          onStep={(d) =>
            onStepSlider(
              'glassBlurStrength',
              d,
              SITE_SETTINGS_LIMITS.glassBlurStrength.min,
              SITE_SETTINGS_LIMITS.glassBlurStrength.max,
              'شدت تاری شیشه',
              'Glass blur strength'
            )
          }
          onReset={() =>
            onResetSlider(
              'glassBlurStrength',
              'شدت تاری شیشه',
              'Glass blur strength'
            )
          }
        />

        <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5">
          <AdminToggleRow
            isFa={isFa}
            testId="admin-toggle-liquidWave"
            label={isFa ? 'افکت موج مایع هنگام کلیک روی دکمه‌ها' : 'Liquid Wave Animation on Button Clicks'}
            checked={draft.enableLiquidButtonWave}
            onChange={(v) => updateField('enableLiquidButtonWave', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'شیب سه‌بعدی کارت‌ها هنگام حرکت ماوس (Tilt)' : '3D Hover Tilt on Cards'}
            checked={draft.enableCardTilt}
            onChange={(v) => updateField('enableCardTilt', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'خط مدار اسکرول کناری (Scroll Circuit Rail)' : 'Side Scroll Circuit Rail'}
            checked={draft.showScrollCircuitRail}
            onChange={(v) => updateField('showScrollCircuitRail', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'هاله‌های نوری پس‌زمینه (Ambient Orbs)' : 'Ambient Background Glow Orbs'}
            checked={draft.showAmbientOrbs}
            onChange={(v) => updateField('showAmbientOrbs', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'صحنه برد سه‌بعدی پس‌زمینه در نمای دوبعدی' : '3D PCB Background Layer in Classic 2D'}
            checked={draft.enable2dBgScene}
            onChange={(v) => updateField('enable2dBgScene', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'انیمیشن ظاهر شدن بخش‌ها هنگام اسکرول' : 'Scroll Reveal Animations'}
            checked={draft.enableScrollReveal}
            onChange={(v) => updateField('enableScrollReveal', v)}
          />
        </div>

        {draft.enableLiquidButtonWave && (
          <AdminSliderRow
            isFa={isFa}
            testId="slider-liquidWaveIntensity"
            label={isFa ? 'شدت موج مایع دکمه‌ها' : 'Liquid Button Wave Intensity'}
            value={draft.liquidWaveIntensity}
            defaultValue={DEFAULT_SITE_SETTINGS.liquidWaveIntensity}
            min={SITE_SETTINGS_LIMITS.liquidWaveIntensity.min}
            max={SITE_SETTINGS_LIMITS.liquidWaveIntensity.max}
            step={0.1}
            formatValue={(v) => `${Math.round(v * 100)}%`}
            onLiveChange={(v) => updateField('liquidWaveIntensity', v)}
            onCommit={(v) =>
              onCommitSlider(
                'liquidWaveIntensity',
                v,
                'شدت موج مایع',
                'Liquid wave intensity'
              )
            }
            onStep={(d) =>
              onStepSlider(
                'liquidWaveIntensity',
                d,
                SITE_SETTINGS_LIMITS.liquidWaveIntensity.min,
                SITE_SETTINGS_LIMITS.liquidWaveIntensity.max,
                'شدت موج مایع',
                'Liquid wave intensity'
              )
            }
            onReset={() =>
              onResetSlider(
                'liquidWaveIntensity',
                'شدت موج مایع',
                'Liquid wave intensity'
              )
            }
          />
        )}
      </div>
    </AdminCard>
  </div>
);
