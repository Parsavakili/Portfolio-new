import React from 'react';
import {
  DEFAULT_SITE_SETTINGS,
  SITE_SETTINGS_LIMITS,
} from '../../../store/useSiteSettingsStore';
import {
  ADMIN_INPUT_CLASS,
  AdminCard,
  AdminColorPickerRow,
  AdminSegmentedChoice,
  AdminSliderRow,
  AdminToggleRow,
} from '../AdminControlPrimitives';
import {
  AI_ACCENT_SWATCHES,
  type AdminAiAssistantControlsProps,
  type StepNumericSettingFn,
} from './types';

interface Appearance3dTabProps extends AdminAiAssistantControlsProps {
  stepNumericSetting: StepNumericSettingFn;
}

export const Appearance3dTab: React.FC<Appearance3dTabProps> = ({
  draft,
  updateField,
  toggleImmediate,
  persistSingleSetting,
  stepNumericSetting,
  isFa,
}) => {
  return (
    <div className="space-y-4">
      <AdminCard
        title={
          isFa
            ? 'نقاط نمایش هوش مصنوعی در بخش‌های مختلف سایت'
            : 'AI Assistant Placement & UI Toggles'
        }
        description={
          isFa
            ? 'دقیقاً انتخاب کنید دستیار هوشمند در کدام قسمت‌های سایت، منوها و کارت‌های گفتگو قابل دسترسی و نمایش باشد.'
            : 'Choose exactly where visitors can launch or interact with the AI assistant across desktop, mobile, blog, and 3D.'
        }
      >
        <div className="divide-y divide-slate-800/80">
          <AdminToggleRow
            label={
              isFa
                ? 'دکمه شناور چت‌بات در گوشه صفحه'
                : 'Show Floating AI Launcher Pill'
            }
            hint={
              isFa
                ? 'دکمه شناور پایین صفحه در حالت سه‌بعدی، دوبعدی و وبلاگ.'
                : 'Bottom floating quick-launch pill visible across views.'
            }
            checked={draft.aiShowFloatingLauncher}
            onChange={(next) =>
              toggleImmediate(
                'aiShowFloatingLauncher',
                next,
                'دکمه شناور هوش مصنوعی',
                'Floating AI launcher'
              )
            }
            isFa={isFa}
            testId="toggle-ai-floating-launcher"
          />
          <AdminToggleRow
            label={
              isFa
                ? 'نمایش دکمه AI در نوار ناوبری و HUD بالا'
                : 'Show AI Button in Navbar & Top HUD'
            }
            hint={
              isFa
                ? 'نمایش میانبر هوش مصنوعی در منوی بالای نسخه کلاسیک، منوی موبایل و نوار HUD سه‌بعدی.'
                : 'Controls the top navigation bar, mobile drawer, and 3D top HUD AI buttons.'
            }
            checked={draft.aiShowInNavbar}
            onChange={(next) =>
              toggleImmediate(
                'aiShowInNavbar',
                next,
                'دکمه AI در نوار بالا',
                'Navbar & HUD AI trigger'
              )
            }
            isFa={isFa}
            testId="toggle-ai-navbar"
          />
          <AdminToggleRow
            label={
              isFa
                ? 'دکمه «پرسش درباره این مقاله» در صفحات وبلاگ'
                : 'Show "Ask AI About Article" Button in Blog Posts'
            }
            hint={
              isFa
                ? 'زیر عنوان هر مقاله در وبلاگ، دکمه‌ای برای خلاصه‌سازی و پرسش مستقیم درباره همان مقاله قرار می‌دهد.'
                : 'Displays a one-click Ask AI trigger beneath article headers inside Standalone Blog View.'
            }
            checked={draft.aiShowInBlogArticles}
            onChange={(next) =>
              toggleImmediate(
                'aiShowInBlogArticles',
                next,
                'دکمه AI در مقالات وبلاگ',
                'Blog article Ask AI button'
              )
            }
            isFa={isFa}
            testId="toggle-ai-blog-articles"
          />
          <AdminToggleRow
            label={
              isFa
                ? 'نمایش رصدخانه هوش مصنوعی در منظومه سه‌بعدی'
                : 'Show AI Observatory in 3D Solar System'
            }
            hint={
              isFa
                ? 'ایستگاه سه‌بعدی روی مدار اختصاصی دور هسته مرکزی می‌چرخد و با کلیک پنجره گفتگو را باز می‌کند.'
                : 'Places the orbiting clickable AI Neural Observatory inside the 3D Solar System.'
            }
            checked={draft.aiShowInSolarSystem}
            onChange={(next) =>
              toggleImmediate(
                'aiShowInSolarSystem',
                next,
                'نمایش ایستگاه AI در منظومه',
                '3D Solar System AI station'
              )
            }
            isFa={isFa}
            testId="toggle-ai-3d"
          />
          <AdminToggleRow
            label={
              isFa
                ? 'نمایش دکمه‌های سوالات پیشنهادی شروع گفتگو'
                : 'Show Quick Starter Prompt Chips'
            }
            hint={
              isFa
                ? 'پیشنهاد چند سوال آماده در پایین پنجره گفتگو برای شروع سریع‌تر کاربر.'
                : 'Displays clickable starter question buttons inside the chat drawer.'
            }
            checked={draft.aiShowStarterPrompts}
            onChange={(next) =>
              toggleImmediate(
                'aiShowStarterPrompts',
                next,
                'نمایش سوالات پیشنهادی',
                'Starter prompts visibility'
              )
            }
            isFa={isFa}
          />
          <AdminToggleRow
            label={
              isFa
                ? 'نمایش برچسب دسته‌بندی موضوع زیر پاسخ‌ها'
                : 'Show Intent Tag Below Replies'
            }
            hint={
              isFa
                ? 'نمایش تگ‌هایی مانند «علمی و مهندسی»، «تحلیل مقاله» یا «سایت و پارسا وکیلی».'
                : 'Displays the detected topic classification tag under assistant replies.'
            }
            checked={draft.aiShowIntentBadge}
            onChange={(next) =>
              toggleImmediate(
                'aiShowIntentBadge',
                next,
                'نمایش برچسب موضوع پاسخ',
                'Response intent badge'
              )
            }
            isFa={isFa}
          />
        </div>
      </AdminCard>

      <AdminCard
        title={
          isFa
            ? 'موقعیت پنجره چت و رنگ اختصاصی هوش مصنوعی'
            : 'Chat Drawer Position & Custom Accent Color'
        }
      >
        <div className="space-y-4">
          <AdminSegmentedChoice
            label={
              isFa ? 'موقعیت پنجره چت و دکمه شناور' : 'Widget & Launcher Position'
            }
            hint={
              isFa
                ? 'در حالت «خودکار»، در فضای سه‌بعدی سمت چپ (مقابل پنل HUD) و در نسخه کلاسیک در سمت انتهای صفحه قرار می‌گیرد.'
                : 'Auto avoids the right HUD drawer in 3D view and aligns cleanly with the layout in 2D/Blog.'
            }
            value={draft.aiWidgetPosition}
            onChange={(next) =>
              persistSingleSetting(
                'aiWidgetPosition',
                next,
                isFa ? 'موقعیت پنجره چت ذخیره شد.' : 'AI widget position saved.'
              )
            }
            testIdPrefix="ai-pos"
            options={[
              { value: 'auto', label: isFa ? 'هوشمند (خودکار)' : 'Auto (Smart)' },
              { value: 'left', label: isFa ? 'همیشه چپ' : 'Always Left' },
              { value: 'right', label: isFa ? 'همیشه راست' : 'Always Right' },
            ]}
          />

          <AdminColorPickerRow
            label={
              isFa
                ? 'رنگ تاکیدی پنجره گفتگو و رصدخانه سه‌بعدی'
                : 'Chat Widget & 3D Observatory Accent Color'
            }
            value={draft.aiAccentColor}
            swatches={AI_ACCENT_SWATCHES}
            onSelectSwatch={(hex) =>
              persistSingleSetting(
                'aiAccentColor',
                hex,
                isFa ? 'رنگ دستیار هوشمند ذخیره شد.' : 'AI accent color saved.'
              )
            }
            onChangeCustom={(hex) => updateField('aiAccentColor', hex)}
            isFa={isFa}
          />
        </div>
      </AdminCard>

      <AdminCard
        title={
          isFa
            ? 'تنظیمات اختصاصی ایستگاه هوش مصنوعی در منظومه سه‌بعدی'
            : '3D Solar System AI Station Settings'
        }
      >
        <div className="space-y-4">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="admin-ai-aiSolarStationTitleFa"
                className="text-xs font-medium text-slate-300"
              >
                {isFa
                  ? 'متن تابلوی نئونی رصدخانه در منظومه'
                  : '3D Station Signboard Marquee Title'}
              </label>
              <span className="font-mono text-[10px] tabular-nums text-slate-500">
                {draft.aiSolarStationTitleFa.length}/
                {SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.max}
              </span>
            </div>
            <input
              id="admin-ai-aiSolarStationTitleFa"
              type="text"
              data-testid="input-ai-solar-title"
              maxLength={SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.max}
              value={draft.aiSolarStationTitleFa}
              onChange={(e) => updateField('aiSolarStationTitleFa', e.target.value)}
              className={ADMIN_INPUT_CLASS}
            />
          </div>

          <AdminSliderRow
            label={
              isFa
                ? 'ضریب سرعت چرخش مدار ایستگاه AI'
                : 'AI Station Orbit Speed Multiplier'
            }
            hint={
              isFa
                ? 'مقدار 0 حرکت مداری رصدخانه را متوقف می‌کند؛ مقدار بالاتر سرعت چرخش دور هسته مرکزی را بیشتر می‌کند.'
                : '0x pauses the AI station’s orbital revolution in place; higher values orbit faster around the Core.'
            }
            value={draft.aiOrbitSpeedMultiplier}
            defaultValue={DEFAULT_SITE_SETTINGS.aiOrbitSpeedMultiplier}
            min={SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.min}
            max={SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.max}
            step={0.05}
            formatValue={(v) => `${v.toFixed(2)}x`}
            onLiveChange={(v) => updateField('aiOrbitSpeedMultiplier', v)}
            onCommit={(v) =>
              persistSingleSetting(
                'aiOrbitSpeedMultiplier',
                v,
                isFa
                  ? 'سرعت مدار ایستگاه AI ذخیره شد.'
                  : 'AI station orbit speed saved.'
              )
            }
            onStep={(delta) =>
              stepNumericSetting(
                'aiOrbitSpeedMultiplier',
                delta,
                SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.min,
                SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.max,
                2,
                'سرعت مدار ایستگاه AI ذخیره شد.',
                'AI station orbit speed saved.'
              )
            }
            onReset={() =>
              persistSingleSetting(
                'aiOrbitSpeedMultiplier',
                DEFAULT_SITE_SETTINGS.aiOrbitSpeedMultiplier,
                isFa
                  ? 'سرعت مدار ایستگاه AI بازنشانی شد.'
                  : 'AI station orbit speed reset.'
              )
            }
            isFa={isFa}
            testId="slider-ai-orbit-speed"
          />
        </div>
      </AdminCard>
    </div>
  );
};
