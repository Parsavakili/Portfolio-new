import React, { Suspense, lazy, useState } from 'react';
import { X } from 'lucide-react';
import type { CmsItemKind } from '../../../cms/cmsTypes';
import type {
  ProjectCategorySetting,
  SiteSettings,
} from '../../../store/useSiteSettingsStore';
import { INPUT_CLASS, type AdminTab, type SliderFieldKey } from './adminTabConfig';
import { AdminContactTab, AdminProfileTab } from './ProfileAndContactTabs';
import {
  AdminSectionsTab,
  AdminSeoTab,
  type ProjectHideCandidate,
} from './SectionsAndSeoTabs';
import { AdminBackupTab, AdminSecurityTab } from './SecurityAndBackupTabs';

const BlogAdminManager = lazy(() =>
  import('../../BlogAdminManager').then((m) => ({ default: m.BlogAdminManager }))
);
const CmsCollectionManager = lazy(() =>
  import('../../CmsCollectionManager').then((m) => ({ default: m.CmsCollectionManager }))
);
const ContactMessagesAdminManager = lazy(() =>
  import('../../ContactMessagesAdminManager').then((m) => ({
    default: m.ContactMessagesAdminManager,
  }))
);
const GuestbookAdminManager = lazy(() =>
  import('../../GuestbookAdminManager').then((m) => ({ default: m.GuestbookAdminManager }))
);
const OrdersAdminManager = lazy(() =>
  import('../../OrdersAdminManager').then((m) => ({ default: m.OrdersAdminManager }))
);
const ShopAdminManager = lazy(() =>
  import('../../ShopAdminManager').then((m) => ({ default: m.ShopAdminManager }))
);
const ShopAnalyticsCouponsManager = lazy(() =>
  import('../../ShopAnalyticsCouponsManager').then((m) => ({
    default: m.ShopAnalyticsCouponsManager,
  }))
);
const ShopCustomersAdminManager = lazy(() =>
  import('../../ShopCustomersAdminManager').then((m) => ({
    default: m.ShopCustomersAdminManager,
  }))
);
const StoreAlertsPaymentManager = lazy(() =>
  import('../../StoreAlertsPaymentManager').then((m) => ({
    default: m.StoreAlertsPaymentManager,
  }))
);
const AdminAiAssistantControls = lazy(() =>
  import('../AdminAiAssistantControls').then((m) => ({ default: m.AdminAiAssistantControls }))
);
const AdminDesignControls = lazy(() =>
  import('../AdminDesignControls').then((m) => ({ default: m.AdminDesignControls }))
);
const AdminNavigationControls = lazy(() =>
  import('../AdminHeroNavControls').then((m) => ({ default: m.AdminNavigationControls }))
);
const AdminShopBehaviorControls = lazy(() =>
  import('../AdminProjectsStoreControls').then((m) => ({
    default: m.AdminShopBehaviorControls,
  }))
);
const AdminScene3DControls = lazy(() =>
  import('../AdminScene3DControls').then((m) => ({ default: m.AdminScene3DControls }))
);
const SiteHealthTreePanel = lazy(() =>
  import('../health-tree/SiteHealthTreePanel').then((m) => ({ default: m.SiteHealthTreePanel }))
);
const AiAdminDashboard = lazy(() =>
  import('../modules/AiAdminDashboard').then((m) => ({ default: m.AiAdminDashboard }))
);
const AdminTrafficCapacityTab = lazy(() =>
  import('../traffic/AdminTrafficCapacityTab').then((m) => ({
    default: m.AdminTrafficCapacityTab,
  }))
);
const AdminDiscoveryPanel = lazy(() =>
  import('../../../features/modelCatalog/components/AdminDiscoveryPanel').then((m) => ({
    default: m.AdminDiscoveryPanel,
  }))
);

const AdminTabSkeleton: React.FC<{ isFa: boolean }> = ({ isFa }) => (
  <div
    role="status"
    aria-label={isFa ? 'در حال بارگذاری تب...' : 'Loading tab...'}
    className="space-y-3 py-2"
  >
    <div className="h-5 w-48 animate-pulse rounded bg-white/10" />
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/[0.04]" />
      <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/[0.04]" />
      <div className="h-20 animate-pulse rounded-xl border border-white/10 bg-white/[0.04]" />
    </div>
    <div className="h-44 animate-pulse rounded-xl border border-white/10 bg-white/[0.03]" />
  </div>
);

interface AdminTabRegistryProps {
  tab: AdminTab;
  isFa: boolean;
  draft: SiteSettings;
  setDraft: React.Dispatch<React.SetStateAction<SiteSettings>>;
  updateField: <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => void;
  persistSingleSetting: <K extends keyof SiteSettings>(
    key: K,
    value: SiteSettings[K],
    customNotice?: string
  ) => void;
  applySettingsBatch: (patch: Partial<SiteSettings>, label: string) => void;
  persistSliderOnRelease: (
    key: SliderFieldKey,
    value: number,
    labelFa: string,
    labelEn: string
  ) => void;
  stepSlider: (
    key: SliderFieldKey,
    delta: number,
    min: number,
    max: number,
    labelFa: string,
    labelEn: string
  ) => void;
  resetSlider: (key: SliderFieldKey, labelFa: string, labelEn: string) => void;
  projectHideCandidates: ProjectHideCandidate[];
  authNotice: string | null;
  adminIdentity: string | null;
  authMethod: string | null;
  adminUsername: string | null;
  needsSetup: boolean;
  envOverrideActive: boolean;
  authBusy: boolean;
  saveBusy: boolean;
  cmsBusy: boolean;
  hasRemoteOverrides: boolean;
  cmsCount: number;
  confirmResetSettings: boolean;
  setConfirmResetSettings: React.Dispatch<React.SetStateAction<boolean>>;
  confirmResetCms: boolean;
  setConfirmResetCms: React.Dispatch<React.SetStateAction<boolean>>;
  clearError: () => void;
  clearAuthNotice: () => void;
  setSavedNotice: (notice: string | null) => void;
  setupManualAdmin: (username: string, password: string, isFa: boolean) => Promise<boolean>;
  updateManualCredentials: (
    currentPassword: string,
    username: string,
    newPassword: string,
    isFa: boolean
  ) => Promise<boolean>;
  onExportBackup: () => void;
  onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onResetSettings: () => Promise<boolean>;
  onResetCms: () => Promise<boolean>;
}

export const AdminTabRegistry: React.FC<AdminTabRegistryProps> = (props) => (
  <Suspense fallback={<AdminTabSkeleton isFa={props.isFa} />}>
    <AdminTabRegistryContent {...props} />
  </Suspense>
);

const AdminTabRegistryContent: React.FC<AdminTabRegistryProps> = ({
  tab,
  isFa,
  draft,
  setDraft,
  updateField,
  persistSingleSetting,
  applySettingsBatch,
  persistSliderOnRelease,
  stepSlider,
  resetSlider,
  projectHideCandidates,
  authNotice,
  adminIdentity,
  authMethod,
  adminUsername,
  needsSetup,
  envOverrideActive,
  authBusy,
  saveBusy,
  cmsBusy,
  hasRemoteOverrides,
  cmsCount,
  confirmResetSettings,
  setConfirmResetSettings,
  confirmResetCms,
  setConfirmResetCms,
  clearError,
  clearAuthNotice,
  setSavedNotice,
  setupManualAdmin,
  updateManualCredentials,
  onExportBackup,
  onImportFile,
  onResetSettings,
  onResetCms,
}) => {
  const [credSubKind, setCredSubKind] = useState<CmsItemKind>('workshop');
  const [skillsSubKind, setSkillsSubKind] = useState<CmsItemKind>('skillGroup');
  const [kpiSubKind, setKpiSubKind] = useState<CmsItemKind>('kpi');

  const updateProjectCategory = (index: number, patch: Partial<ProjectCategorySetting>) => {
    updateField(
      'projectCategories',
      draft.projectCategories.map((cat, i) => (i === index ? { ...cat, ...patch } : cat))
    );
  };

  if (tab === 'profile') {
    return <AdminProfileTab draft={draft} updateField={updateField} isFa={isFa} />;
  }

  if (tab === 'navigation') {
    return <AdminNavigationControls draft={draft} updateField={updateField} isFa={isFa} />;
  }

  if (tab === 'contact') {
    return <AdminContactTab draft={draft} updateField={updateField} isFa={isFa} />;
  }

  if (tab === 'appearance') {
    return (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {isFa ? 'زبان پیش‌فرض بازدیدکنندگان' : 'Default Language'}
            </label>
            <select
              aria-label={isFa ? 'زبان پیش‌فرض بازدیدکنندگان' : 'Default visitor language'}
              value={draft.defaultLanguage}
              onChange={(e) => updateField('defaultLanguage', e.target.value as 'en' | 'fa')}
              className="lg-select w-full py-2 text-sm"
            >
              <option value="en">English (EN)</option>
              <option value="fa">فارسی (FA)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {isFa ? 'نمای پیش‌فرض ورود' : 'Default View Mode'}
            </label>
            <select
              aria-label={isFa ? 'نمای پیش‌فرض سایت' : 'Default site view'}
              value={draft.defaultViewMode}
              onChange={(e) =>
                updateField('defaultViewMode', e.target.value as 'space' | 'classic')
              }
              className="lg-select w-full py-2 text-sm"
            >
              <option value="space">
                {isFa ? 'نمای سه‌بعدی (3D PCB)' : '3D Interactive PCB'}
              </option>
              <option value="classic">{isFa ? 'نمای ساده (2D)' : 'Classic 2D View'}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              {isFa ? 'تم پیش‌فرض نمای ساده' : 'Default 2D Theme'}
            </label>
            <select
              aria-label={isFa ? 'پوسته پیش‌فرض نمای دوبعدی' : 'Default 2D theme'}
              value={draft.defaultTheme}
              onChange={(e) => updateField('defaultTheme', e.target.value as 'dark' | 'light')}
              className="lg-select w-full py-2 text-sm"
            >
              <option value="dark">{isFa ? 'تیره (Dark)' : 'Dark'}</option>
              <option value="light">{isFa ? 'روشن (Light)' : 'Light'}</option>
            </select>
          </div>
        </div>

        <AdminDesignControls
          draft={draft}
          updateField={updateField}
          persistSingleSetting={persistSingleSetting}
          onApplyDesignPreset={applySettingsBatch}
          onCommitSlider={persistSliderOnRelease}
          onStepSlider={stepSlider}
          onResetSlider={resetSlider}
          isFa={isFa}
        />
      </div>
    );
  }

  if (tab === 'scene3d') {
    return (
      <AdminScene3DControls
        draft={draft}
        updateField={updateField}
        persistSingleSetting={persistSingleSetting}
        onApplyPreset={applySettingsBatch}
        onCommitSlider={persistSliderOnRelease}
        onStepSlider={stepSlider}
        onResetSlider={resetSlider}
        isFa={isFa}
      />
    );
  }

  if (tab === 'sections') {
    return (
      <AdminSectionsTab
        draft={draft}
        updateField={updateField}
        applySettingsBatch={applySettingsBatch}
        projectHideCandidates={projectHideCandidates}
        isFa={isFa}
      />
    );
  }

  if (tab === 'seo') {
    return <AdminSeoTab draft={draft} updateField={updateField} isFa={isFa} />;
  }

  if (tab === 'ai_assistant') {
    return (
      <AdminAiAssistantControls
        draft={draft}
        updateField={updateField}
        toggleImmediate={(key, next, labelFa, labelEn) =>
          persistSingleSetting(
            key,
            next as SiteSettings[typeof key],
            isFa ? `${labelFa} ذخیره شد.` : `${labelEn} saved.`
          )
        }
        persistSingleSetting={persistSingleSetting}
        isFa={isFa}
      />
    );
  }

  if (tab === 'ai_studio') return <AiAdminDashboard isRtl={isFa} />;
  if (tab === 'model_discovery') return <AdminDiscoveryPanel isFa={isFa} />;
  if (tab === 'site_health_tree') return <SiteHealthTreePanel isFa={isFa} />;
  if (tab === 'traffic_capacity') return <AdminTrafficCapacityTab isFa={isFa} />;

  if (tab === 'security') {
    return (
      <AdminSecurityTab
        isFa={isFa}
        authNotice={authNotice}
        adminIdentity={adminIdentity}
        authMethod={authMethod}
        adminUsername={adminUsername}
        needsSetup={needsSetup}
        envOverrideActive={envOverrideActive}
        authBusy={authBusy}
        clearError={clearError}
        clearAuthNotice={clearAuthNotice}
        setSavedNotice={setSavedNotice}
        setupManualAdmin={setupManualAdmin}
        updateManualCredentials={updateManualCredentials}
      />
    );
  }

  if (tab === 'backup') {
    return (
      <AdminBackupTab
        isFa={isFa}
        saveBusy={saveBusy}
        cmsBusy={cmsBusy}
        hasRemoteOverrides={hasRemoteOverrides}
        cmsCount={cmsCount}
        confirmResetSettings={confirmResetSettings}
        setConfirmResetSettings={setConfirmResetSettings}
        confirmResetCms={confirmResetCms}
        setConfirmResetCms={setConfirmResetCms}
        onExportBackup={onExportBackup}
        onImportFile={onImportFile}
        onResetSettings={onResetSettings}
        onResetCms={onResetCms}
        setDraft={setDraft}
        setSavedNotice={setSavedNotice}
      />
    );
  }

  if (tab === 'cms_projects') {
    return (
      <div className="space-y-5">
        <div className="border border-slate-800 bg-[#050914] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-white">
                {isFa ? 'دسته‌بندی پروژه‌ها' : 'Project Categories'}
              </p>
              <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-slate-400">
                {isFa
                  ? 'نام دسته در فیلترها و روی کارت پروژه‌ها نمایش داده می‌شود. توجه: «کلید» همان مقداری است که پروژه‌ها با آن دسته‌بندی می‌شوند؛ اگر کلید را عوض کنی، پروژه‌های قبلی دیگر در آن دسته دیده نمی‌شوند.'
                  : 'The labels are shown in the filter and on project cards. The "key" is the stored value projects are grouped by — renaming a key moves existing projects out of that category.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateField('projectCategories', [
                  ...draft.projectCategories,
                  {
                    name: isFa ? 'دسته جدید' : 'New Category',
                    labelEn: 'New Category',
                    labelFa: 'دسته جدید',
                  },
                ])
              }
              disabled={draft.projectCategories.length >= 12}
              className="inline-flex h-7 items-center gap-1 border border-slate-700 px-2.5 text-[11px] text-slate-200 hover:border-cyan-500 hover:text-cyan-400 disabled:opacity-40"
            >
              <span aria-hidden="true">+</span> {isFa ? 'افزودن دسته' : 'Add category'}
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {draft.projectCategories.length > 0 && (
              <div className="hidden gap-2 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:grid sm:grid-cols-[1fr_1fr_1fr_36px]">
                <span>{isFa ? 'کلید سیستمی (Key)' : 'Category Key'}</span>
                <span>{isFa ? 'عنوان انگلیسی' : 'English Label'}</span>
                <span>{isFa ? 'عنوان فارسی' : 'Persian Label'}</span>
                <span className="sr-only">{isFa ? 'حذف' : 'Remove'}</span>
              </div>
            )}
            {draft.projectCategories.map((cat, idx) => (
              <div
                key={`${cat.name}-${idx}`}
                className="grid gap-2 border border-slate-800 bg-[#03070f] p-2.5 sm:grid-cols-[1fr_1fr_1fr_auto]"
              >
                <input
                  type="text"
                  dir="ltr"
                  aria-label="category key"
                  placeholder={isFa ? 'کلید' : 'Key'}
                  className={`${INPUT_CLASS} font-mono text-[11px]`}
                  value={cat.name}
                  maxLength={48}
                  onChange={(e) => updateProjectCategory(idx, { name: e.target.value })}
                />
                <input
                  type="text"
                  dir="ltr"
                  aria-label="English label"
                  placeholder="English Label"
                  className={INPUT_CLASS}
                  value={cat.labelEn}
                  maxLength={60}
                  onChange={(e) => updateProjectCategory(idx, { labelEn: e.target.value })}
                />
                <input
                  type="text"
                  dir="rtl"
                  aria-label="Persian label"
                  placeholder="عنوان فارسی"
                  className={INPUT_CLASS}
                  value={cat.labelFa}
                  maxLength={60}
                  onChange={(e) => updateProjectCategory(idx, { labelFa: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() =>
                    updateField(
                      'projectCategories',
                      draft.projectCategories.filter((_, i) => i !== idx)
                    )
                  }
                  className="inline-flex h-9 w-9 items-center justify-center border border-slate-700 text-xs text-rose-300 hover:border-rose-500 hover:text-rose-200"
                  aria-label={isFa ? 'حذف دسته' : 'Remove category'}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {draft.projectCategories.length === 0 && (
              <p className="text-[11px] text-amber-300">
                {isFa
                  ? 'بدون دسته، سه دسته‌ی پیش‌فرض استفاده می‌شود.'
                  : 'With no categories saved, the three built-in ones are used.'}
              </p>
            )}
          </div>
        </div>
        <CmsCollectionManager kind="project" isFa={isFa} />
      </div>
    );
  }

  if (tab === 'cms_experience') return <CmsCollectionManager kind="experience" isFa={isFa} />;

  if (tab === 'cms_credentials') {
    return (
      <div className="space-y-4">
        <div className="flex gap-2">
          {(
            [
              { id: 'workshop', en: 'Workshops', fa: 'کارگاه‌ها' },
              { id: 'certification', en: 'Certifications', fa: 'مدارک و گواهینامه‌ها' },
            ] as const
          ).map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setCredSubKind(sub.id)}
              className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                credSubKind === sub.id
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                  : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
              }`}
            >
              {isFa ? sub.fa : sub.en}
            </button>
          ))}
        </div>
        <CmsCollectionManager kind={credSubKind} isFa={isFa} />
      </div>
    );
  }

  if (tab === 'cms_skills_edu') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'skillGroup', en: 'Skill Groups', fa: 'گروه‌های مهارتی' },
              { id: 'education', en: 'Education', fa: 'تحصیلات' },
              { id: 'language', en: 'Languages', fa: 'زبان‌ها' },
            ] as const
          ).map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSkillsSubKind(sub.id)}
              className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                skillsSubKind === sub.id
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                  : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
              }`}
            >
              {isFa ? sub.fa : sub.en}
            </button>
          ))}
        </div>
        <CmsCollectionManager kind={skillsSubKind} isFa={isFa} />
      </div>
    );
  }

  if (tab === 'cms_kpis_reviews') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'kpi', en: 'Hero KPIs', fa: 'آمارهای شاخص (KPI)' },
              { id: 'testimonial', en: 'Recommendations', fa: 'توصیه‌نامه‌ها' },
            ] as const
          ).map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setKpiSubKind(sub.id)}
              className={`border px-3 py-1.5 text-xs font-semibold transition-colors ${
                kpiSubKind === sub.id
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                  : 'border-slate-800 bg-[#050914] text-slate-400 hover:text-white'
              }`}
            >
              {isFa ? sub.fa : sub.en}
            </button>
          ))}
        </div>
        <CmsCollectionManager kind={kpiSubKind} isFa={isFa} />
      </div>
    );
  }

  if (tab === 'cms_custom') return <CmsCollectionManager kind="customSection" isFa={isFa} />;
  if (tab === 'messages') return <ContactMessagesAdminManager isFa={isFa} />;
  if (tab === 'guestbook') {
    return (
      <div className="space-y-4">
        <p className="text-xs text-slate-400">
          {isFa
            ? 'پیام‌های ناشناس که منتظر تأیید هستند. فقط پیام‌های تأییدشده در سایت دیده می‌شوند و می‌توانی به هرکدام پاسخ عمومی بدهی.'
            : 'Anonymous messages awaiting review. Only approved messages are visible on the site, and you can attach a public reply to any of them.'}
        </p>
        <GuestbookAdminManager isFa={isFa} />
      </div>
    );
  }
  if (tab === 'blog') return <BlogAdminManager isFa={isFa} />;
  if (tab === 'shop_analytics') return <ShopAnalyticsCouponsManager isFa={isFa} />;
  if (tab === 'shop_products') return <ShopAdminManager isFa={isFa} />;
  if (tab === 'shop_orders') return <OrdersAdminManager isFa={isFa} />;
  if (tab === 'shop_customers') return <ShopCustomersAdminManager isFa={isFa} />;
  if (tab === 'shop_behavior') {
    return <AdminShopBehaviorControls draft={draft} updateField={updateField} isFa={isFa} />;
  }
  if (tab === 'shop_alerts') return <StoreAlertsPaymentManager isFa={isFa} />;

  return null;
};
