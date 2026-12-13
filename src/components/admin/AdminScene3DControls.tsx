import React from 'react';
import { Orbit } from 'lucide-react';
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_LIMITS,
  type SiteSettings,
} from '../../store/useSiteSettingsStore';
import {
  AdminCard,
  AdminColorPickerRow,
  AdminSegmentedChoice,
  AdminSliderRow,
  AdminToggleRow,
} from './AdminControlPrimitives';

export type Scene3DSliderKey =
  | 'planetOrbitSpeed'
  | 'autoOrbitSpeed'
  | 'sceneExposure'
  | 'glowIntensity'
  | 'pcbBackgroundIntensity'
  | 'starfieldOpacity'
  | 'starDensityScale'
  | 'fogDensityScale'
  | 'cameraFov';

const SPACE_BG_SWATCHES = [
  { hex: '#010308', nameEn: 'Void Black', nameFa: 'فضای عمیق' },
  { hex: '#020617', nameEn: 'Deep Navy', nameFa: 'سرمه‌ای شب' },
  { hex: '#030D10', nameEn: 'Cyber Teal', nameFa: 'تیره زمردی' },
  { hex: '#080412', nameEn: 'Nebula Indigo', nameFa: 'سحابی بنفش' },
  { hex: '#09090B', nameEn: 'Pure Carbon', nameFa: 'کربن خالص' },
] as const;

const SCENE_3D_PRESETS: Array<{
  id: string;
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
  patch: Partial<SiteSettings>;
}> = [
  {
    id: 'cinematic-solar',
    labelEn: 'Cinematic Solar System',
    labelFa: 'منظومه سینمایی',
    descEn: 'Balanced orbits, crisp exposure, rich stars & neon glow',
    descFa: 'چرخش متعادل، نوردهی شفاف و ستاره‌های درخشان',
    patch: {
      planetOrbitSpeed: 1.0,
      autoOrbitSpeed: 0.7,
      sceneExposure: 1.22,
      glowIntensity: 1.05,
      starfieldOpacity: 1.0,
      starDensityScale: 1.0,
      fogDensityScale: 1.0,
      cameraFov: 52,
      spaceBgColor: '#010308',
      preferredQualityTier: 'auto',
    },
  },
  {
    id: 'hyper-kinetic',
    labelEn: 'High-Energy Orbits',
    labelFa: 'مدارهای پرسرعت و پرنور',
    descEn: 'Faster planetary motion, wider FOV & intense neon aura',
    descFa: 'سرعت بالاتر سیاره‌ها، زاویه دید بازتر و درخشش قوی‌تر',
    patch: {
      planetOrbitSpeed: 1.8,
      autoOrbitSpeed: 1.2,
      sceneExposure: 1.38,
      glowIntensity: 1.35,
      starfieldOpacity: 1.3,
      starDensityScale: 1.35,
      fogDensityScale: 0.7,
      cameraFov: 60,
      spaceBgColor: '#020617',
    },
  },
  {
    id: 'still-studio',
    labelEn: 'Still Museum Showcase',
    labelFa: 'نمایشگاه آرام و کم‌مصرف',
    descEn: 'Paused camera drift, calm orbits & low GPU load',
    descFa: 'دوربین ثابت، حرکت آرام سیاره‌ها و مصرف پایین گرافیک',
    patch: {
      planetOrbitSpeed: 0.35,
      autoOrbitSpeed: 0.0,
      sceneExposure: 1.15,
      glowIntensity: 0.65,
      starfieldOpacity: 0.7,
      starDensityScale: 0.55,
      fogDensityScale: 1.2,
      cameraFov: 48,
      preferredQualityTier: 'medium',
    },
  },
];

type UpdateFieldFn = <K extends keyof SiteSettings>(
  key: K,
  value: SiteSettings[K]
) => void;

type PersistSingleFn = <K extends keyof SiteSettings>(
  key: K,
  value: SiteSettings[K],
  customNotice?: string
) => void;

interface AdminScene3DControlsProps {
  draft: SiteSettings;
  updateField: UpdateFieldFn;
  persistSingleSetting: PersistSingleFn;
  onApplyPreset: (patch: Partial<SiteSettings>, label: string) => void;
  onCommitSlider: (
    key: Scene3DSliderKey,
    value: number,
    labelFa: string,
    labelEn: string
  ) => void;
  onStepSlider: (
    key: Scene3DSliderKey,
    delta: number,
    min: number,
    max: number,
    labelFa: string,
    labelEn: string
  ) => void;
  onResetSlider: (
    key: Scene3DSliderKey,
    labelFa: string,
    labelEn: string
  ) => void;
  isFa: boolean;
}

export const AdminScene3DControls: React.FC<AdminScene3DControlsProps> = ({
  draft,
  updateField,
  persistSingleSetting,
  onApplyPreset,
  onCommitSlider,
  onStepSlider,
  onResetSlider,
  isFa,
}) => {
  const sliders: Array<{
    key: Scene3DSliderKey;
    labelEn: string;
    labelFa: string;
    hintEn: string;
    hintFa: string;
    min: number;
    max: number;
    step: number;
    format: (v: number) => string;
  }> = [
    {
      key: 'planetOrbitSpeed',
      labelEn: 'Planet Orbital Revolution Speed',
      labelFa: 'سرعت چرخش سیاره‌ها حول مرکز',
      hintEn: '0× freezes every planet on its orbital track; up to 2.5× speeds up the whole solar system.',
      hintFa: 'مقدار ۰ سیاره‌ها را متوقف می‌کند و تا ۲.۵ برابر سرعت کل منظومه را افزایش می‌دهد.',
      min: SITE_SETTINGS_LIMITS.planetOrbitSpeed.min,
      max: SITE_SETTINGS_LIMITS.planetOrbitSpeed.max,
      step: 0.05,
      format: (v) => (v <= 0.001 ? (isFa ? 'متوقف' : 'Paused') : `${v.toFixed(2)}×`),
    },
    {
      key: 'autoOrbitSpeed',
      labelEn: 'Camera Auto-Orbit Drift Speed',
      labelFa: 'سرعت چرخش خودکار دوربین',
      hintEn: 'Controls idle camera drift around the selected sector or overview.',
      hintFa: 'سرعت چرخش آرام دوربین هنگام عدم تعامل کاربر.',
      min: SITE_SETTINGS_LIMITS.autoOrbitSpeed.min,
      max: SITE_SETTINGS_LIMITS.autoOrbitSpeed.max,
      step: 0.05,
      format: (v) => (v <= 0.001 ? (isFa ? 'خاموش' : 'Off') : `${v.toFixed(2)}×`),
    },
    {
      key: 'sceneExposure',
      labelEn: 'Renderer Tone-Mapping Exposure',
      labelFa: 'میزان نوردهی صحنه سه‌بعدی (Exposure)',
      hintEn: 'Adjusts overall brightness and highlight punch across planets and neon rings.',
      hintFa: 'روشنایی کلی صحنه، سیاره‌ها و حلقه‌های نورانی را تنظیم می‌کند.',
      min: SITE_SETTINGS_LIMITS.sceneExposure.min,
      max: SITE_SETTINGS_LIMITS.sceneExposure.max,
      step: 0.05,
      format: (v) => `${v.toFixed(2)} EV`,
    },
    {
      key: 'glowIntensity',
      labelEn: 'Neon & Ring Glow Intensity',
      labelFa: 'شدت درخشش نئونی سیاره‌ها و مدارها',
      hintEn: 'Controls emissive rings, atmospheric halos, and spotlight energy.',
      hintFa: 'درخشش حلقه‌های مداری، هاله سیاره‌ها و نورهای محیطی را کنترل می‌کند.',
      min: SITE_SETTINGS_LIMITS.glowIntensity.min,
      max: SITE_SETTINGS_LIMITS.glowIntensity.max,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      key: 'pcbBackgroundIntensity',
      labelEn: 'PCB Floor Trace Luminance',
      labelFa: 'نور خطوط مدار چاپی (PCB) پس‌زمینه',
      hintEn: 'Brightness of the holographic PCB trace plane beneath the solar system.',
      hintFa: 'روشنایی صفحه مدار چاپی زیر منظومه سه‌بعدی.',
      min: SITE_SETTINGS_LIMITS.pcbBackgroundIntensity.min,
      max: SITE_SETTINGS_LIMITS.pcbBackgroundIntensity.max,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      key: 'starfieldOpacity',
      labelEn: 'Starfield Brightness / Opacity',
      labelFa: 'شفافیت و درخشش ستاره‌های فضا',
      hintEn: 'Controls brightness of the deep-space starfield particles.',
      hintFa: 'میزان درخشندگی ستارگان پس‌زمینه فضا.',
      min: SITE_SETTINGS_LIMITS.starfieldOpacity.min,
      max: SITE_SETTINGS_LIMITS.starfieldOpacity.max,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      key: 'starDensityScale',
      labelEn: 'Visible Star Count Density',
      labelFa: 'تراکم تعداد ستاره‌ها',
      hintEn: 'Reduces or increases how many stars render simultaneously (lower saves GPU).',
      hintFa: 'تعداد ستاره‌های نمایش‌داده‌شده در فضا را کم یا زیاد می‌کند.',
      min: SITE_SETTINGS_LIMITS.starDensityScale.min,
      max: SITE_SETTINGS_LIMITS.starDensityScale.max,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      key: 'fogDensityScale',
      labelEn: 'Cosmic Depth Fog Density',
      labelFa: 'غلظت مه عمق فضایی (Fog)',
      hintEn: '0% removes distance haze completely; higher values increase atmospheric depth.',
      hintFa: 'مقدار ۰٪ مه فاصله را کاملاً حذف می‌کند و مقادیر بالاتر عمق فضایی می‌سازد.',
      min: SITE_SETTINGS_LIMITS.fogDensityScale.min,
      max: SITE_SETTINGS_LIMITS.fogDensityScale.max,
      step: 0.1,
      format: (v) => `${Math.round(v * 100)}%`,
    },
    {
      key: 'cameraFov',
      labelEn: 'Camera Field of View (FOV)',
      labelFa: 'زاویه دید دوربین سه‌بعدی (FOV)',
      hintEn: 'Lower degrees feel cinematic & telephoto; wider degrees feel expansive.',
      hintFa: 'زاویه کمتر حالت سینمایی‌تر و زاویه بیشتر دید وسیع‌تری از منظومه می‌دهد.',
      min: SITE_SETTINGS_LIMITS.cameraFov.min,
      max: SITE_SETTINGS_LIMITS.cameraFov.max,
      step: 1,
      format: (v) => `${Math.round(v)}°`,
    },
  ];

  return (
    <div className="space-y-4">
      {/* 1-Click 3D Scene Presets */}
      <AdminCard
        tone="cyan"
        title={isFa ? 'پریست‌های سریع صحنه سه‌بعدی' : 'Quick 3D Engine Presets'}
        description={
          isFa
            ? 'سرعت چرخش، نوردهی، زاویه دید و کیفیت را با یک کلیک تنظیم کنید.'
            : 'Apply a complete live 3D physics, lighting, and camera configuration in one click.'
        }
      >
        <div className="grid gap-2.5 sm:grid-cols-3">
          {SCENE_3D_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`scene3d-preset-${preset.id}`}
              onClick={() =>
                onApplyPreset(preset.patch, isFa ? preset.labelFa : preset.labelEn)
              }
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-start transition-all hover:border-cyan-400/60 hover:bg-slate-900/90"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Orbit className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span>{isFa ? preset.labelFa : preset.labelEn}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                {isFa ? preset.descFa : preset.descEn}
              </p>
            </button>
          ))}
        </div>
      </AdminCard>

      {/* Space Background Color & Render Quality */}
      <AdminCard
        title={isFa ? 'رنگ پس‌زمینه فضا و کیفیت رندر گرافیکی' : 'Space Sky Color & GPU Quality Tier'}
      >
        <div className="space-y-4">
          <AdminColorPickerRow
            isFa={isFa}
            label={isFa ? 'رنگ پس‌زمینه فضای سه‌بعدی' : '3D Space Backdrop Color'}
            value={draft.spaceBgColor}
            swatches={SPACE_BG_SWATCHES}
            onSelectSwatch={(hex) =>
              persistSingleSetting(
                'spaceBgColor',
                hex,
                isFa ? 'رنگ فضای سه‌بعدی ذخیره شد.' : '3D space color saved.'
              )
            }
            onChangeCustom={(hex) => updateField('spaceBgColor', hex)}
          />

          <AdminSegmentedChoice
            label={isFa ? 'سطح کیفیت رندر (Quality Tier)' : 'Render Quality Tier'}
            hint={
              isFa
                ? 'حالت خودکار بر اساس قدرت دستگاه کاربر تصمیم می‌گیرد؛ برای صرفه‌جویی باتری می‌توانید روی متوسط یا کم بگذارید.'
                : 'Auto adapts to each visitor GPU; override to High, Medium, or Low manually.'
            }
            value={draft.preferredQualityTier}
            columns={4}
            onChange={(v) => updateField('preferredQualityTier', v)}
            options={[
              { value: 'auto', label: isFa ? 'خودکار' : 'Auto' },
              { value: 'high', label: isFa ? 'بالا (High)' : 'High' },
              { value: 'medium', label: isFa ? 'متوسط' : 'Medium' },
              { value: 'low', label: isFa ? 'کم‌مصرف' : 'Low' },
            ]}
          />
        </div>
      </AdminCard>

      {/* Live 3D Engine Sliders */}
      <div className="grid gap-3 sm:grid-cols-2">
        {sliders.map((slider) => (
          <AdminSliderRow
            key={slider.key}
            isFa={isFa}
            testId={`slider-${slider.key}`}
            label={isFa ? slider.labelFa : slider.labelEn}
            hint={isFa ? slider.hintFa : slider.hintEn}
            value={draft[slider.key]}
            defaultValue={DEFAULT_SITE_SETTINGS[slider.key]}
            min={slider.min}
            max={slider.max}
            step={slider.step}
            formatValue={slider.format}
            onLiveChange={(v) => updateField(slider.key, v)}
            onCommit={(v) =>
              onCommitSlider(slider.key, v, slider.labelFa, slider.labelEn)
            }
            onStep={(delta) =>
              onStepSlider(
                slider.key,
                delta,
                slider.min,
                slider.max,
                slider.labelFa,
                slider.labelEn
              )
            }
            onReset={() =>
              onResetSlider(slider.key, slider.labelFa, slider.labelEn)
            }
          />
        ))}
      </div>

      {/* 3D HUD & Interaction Toggles */}
      <AdminCard
        title={isFa ? 'کنترل‌های HUD و تعامل در نمای سه‌بعدی' : '3D HUD & Navigation Behavior'}
        description={
          isFa
            ? 'تمام عناصر راهنما و ناوبری روی صحنه سه‌بعدی را فوراً کنترل کنید.'
            : 'Control overlays, wheel navigation, and default HUD panel state (saved immediately).'
        }
      >
        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'جابه‌جایی بین سیاره‌ها با چرخ اسکرول ماوس' : 'Mouse Wheel Sector Navigation'}
            checked={draft.enableWheelSectorNav}
            onChange={(v) => updateField('enableWheelSectorNav', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نشانگر هدف‌گیری روی سیاره‌ها (Targeting Reticle)' : '3D Hover Targeting Reticle'}
            checked={draft.showTargetingReticle}
            onChange={(v) => updateField('showTargetingReticle', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'استپر عمودی بخش‌ها در سمت چپ صحنه' : 'Left Vertical Sector Stepper'}
            checked={draft.show3dStepper}
            onChange={(v) => updateField('show3dStepper', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'باز بودن پنل جزئیات هنگام ورود به صحنه سه‌بعدی' : 'Open Details Panel by Default on Launch'}
            checked={draft.hudDefaultPanelOpen}
            onChange={(v) => updateField('hudDefaultPanelOpen', v)}
          />
          <AdminToggleRow
            isFa={isFa}
            label={isFa ? 'نمایش راهنمای تعاملی ورود اول (Onboarding Bar)' : 'Show First-Visit 3D Onboarding Guide'}
            checked={draft.showOnboardingGuide}
            onChange={(v) => updateField('showOnboardingGuide', v)}
          />
        </div>
      </AdminCard>
    </div>
  );
};
