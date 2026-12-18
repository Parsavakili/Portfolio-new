import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Pin, EyeOff, Eye, Save, Sparkles, Search } from 'lucide-react';
import { useSiteSettingsStore } from '../../../store/useSiteSettingsStore';
import {
  fetchAdminModelCatalog,
  saveAdminModelOverrides,
  triggerAdminModelSync,
} from '../api';
import {
  MODEL_CATEGORY_META,
  PROVIDER_LABELS,
  formatContextTokens,
  type CatalogOverrides,
  type CatalogSnapshot,
  type ModelCategory,
  type ModelCategoryFilter,
  type ProviderDebugTrace,
} from '../types';
import { ModelCategoryTabs } from './ModelCategoryTabs';
import { ProviderDebugPanel } from './ProviderDebugPanel';

const CATEGORY_OPTIONS: readonly ModelCategory[] = [
  'fast',
  'coding',
  'reasoning',
  'vision',
  'general',
];

export const AdminDiscoveryPanel: React.FC<{ isFa: boolean }> = ({ isFa }) => {
  const sessionToken = useSiteSettingsStore((s) => s.sessionToken);
  const [catalog, setCatalog] = useState<CatalogSnapshot | null>(null);
  const [traces, setTraces] = useState<ProviderDebugTrace[]>([]);
  const [overrides, setOverrides] = useState<CatalogOverrides>({
    pinnedIds: [],
    hiddenIds: [],
    categoryOverrides: {},
    autoRefreshHours: 6,
    allowLlamaEmergencyFallback: true,
  });
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [category, setCategory] = useState<ModelCategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminModelCatalog(sessionToken);
      setCatalog(data.catalog);
      setTraces(data.traces);
      setOverrides(data.catalog.overrides);
      setDirty(false);
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Failed to load model catalog.',
      });
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleSyncNow = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await triggerAdminModelSync(sessionToken);
      setCatalog(res.catalog);
      setTraces(res.traces);
      setOverrides(res.catalog.overrides);
      setDirty(false);
      setNotice({
        tone: 'ok',
        text: isFa
          ? `همگام‌سازی با ۰ توکن انجام شد (${res.catalog.models.length} مدل رایگان).`
          : `Zero-token sync completed (${res.catalog.models.length} free models).`,
      });
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'Sync failed.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveOverrides = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await saveAdminModelOverrides(sessionToken, overrides);
      setCatalog(res.catalog);
      setOverrides(res.overrides);
      setDirty(false);
      setNotice({
        tone: 'ok',
        text: isFa
          ? `تنظیمات کاتالوگ ذخیره شد${res.renderSynced ? ' و با Render همگام شد.' : '.'}`
          : `Catalog overrides saved${res.renderSynced ? ' and synced to Render.' : '.'}`,
      });
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLlamaEmergency = async () => {
    const nextVal = !(overrides.allowLlamaEmergencyFallback ?? true);
    const nextOverrides: CatalogOverrides = {
      ...overrides,
      allowLlamaEmergencyFallback: nextVal,
    };
    setOverrides(nextOverrides);
    setSaving(true);
    setNotice(null);
    try {
      const res = await saveAdminModelOverrides(sessionToken, nextOverrides);
      setCatalog(res.catalog);
      setOverrides(res.overrides);
      setDirty(false);
      setNotice({
        tone: 'ok',
        text: isFa
          ? `پشتیبان اضطراری Llama ${nextVal ? 'فعال' : 'غیرفعال'} شد${res.renderSynced ? ' و با Render همگام شد.' : '.'}`
          : `Llama Emergency Fallback ${nextVal ? 'enabled' : 'disabled'}${res.renderSynced ? ' and synced to Render.' : '.'}`,
      });
    } catch (err) {
      setDirty(true);
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const toggleListId = (field: 'pinnedIds' | 'hiddenIds', id: string) => {
    setOverrides((prev) => {
      const exists = prev[field].includes(id);
      const next = exists ? prev[field].filter((x) => x !== id) : [...prev[field], id];
      return { ...prev, [field]: next };
    });
    setDirty(true);
  };

  const setModelCategoryOverride = (id: string, cat: ModelCategory) => {
    setOverrides((prev) => ({
      ...prev,
      categoryOverrides: { ...prev.categoryOverrides, [id]: cat },
    }));
    setDirty(true);
  };

  const filtered = useMemo(() => {
    const models = [
      ...(catalog?.models ?? []),
      ...(catalog?.emergencyFallbackModels ?? []),
    ];
    const q = search.trim().toLowerCase();
    return models.filter((m) => {
      const effectiveCat = overrides.categoryOverrides[m.id] ?? m.primaryCategory;
      if (category !== 'all' && effectiveCat !== category && !m.secondaryCategories.includes(category)) {
        return false;
      }
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q)
      );
    });
  }, [catalog, category, overrides.categoryOverrides, search]);

  const emergencyEnabled = overrides.allowLlamaEmergencyFallback ?? true;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#050914] p-4">
        <div>
          <h3 className="text-sm font-bold text-white">
            {isFa ? 'کشف خودکار مدل‌های رایگان (۰ توکن)' : 'Zero-Token Free Model Discovery'}
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            {isFa
              ? 'فهرست مدل‌های چت رایگان از OpenRouter، NVIDIA، Gemini، Cloudflare، GitHub و Mistral با اولویت غیر-Llama.'
              : 'Metadata-only discovery (0 LLM tokens) across OpenRouter, NVIDIA, Gemini, Cloudflare, GitHub & Mistral.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncNow}
            className="inline-flex items-center gap-1.5 border border-cyan-500/60 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{isFa ? 'همگام‌سازی فوری (۰ توکن)' : 'Sync Now (0 Tokens)'}</span>
          </button>
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={handleSaveOverrides}
            className="inline-flex items-center gap-1.5 border border-emerald-500/60 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{isFa ? 'ذخیره تنظیمات' : 'Save Overrides'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#050914] px-4 py-3">
        <div>
          <p className="text-xs font-semibold text-slate-100">
            {isFa
              ? 'پشتیبان اضطراری Llama (فقط مدل‌های بزرگ، اولویت آخر)'
              : 'Llama Emergency Fallback (large models only, last resort)'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {isFa
              ? 'در انتخابگر عادی و بهترین خودکار پنهان می‌ماند و فقط در صورت خطای کامل همه پروایدرهای غیر-Llama فعال می‌شود.'
              : 'Stays hidden from normal model pickers & Auto Best; used only if all non-Llama providers fail.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={emergencyEnabled}
          disabled={saving}
          onClick={handleToggleLlamaEmergency}
          className={`inline-flex items-center gap-2 border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
            emergencyEnabled
              ? 'border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>
            {emergencyEnabled
              ? isFa
                ? 'فعال (فقط اضطراری)'
                : 'Enabled (Last Resort)'
              : isFa
                ? 'غیرفعال'
                : 'Disabled'}
          </span>
        </button>
      </div>

      {notice && (
        <div
          className={`border px-3.5 py-2 text-xs ${
            notice.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {catalog && catalog.diff.newlyDiscovered.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="font-semibold">
            {isFa
              ? `${catalog.diff.newlyDiscovered.length} مدل رایگان جدید کشف شد:`
              : `${catalog.diff.newlyDiscovered.length} newly discovered free models:`}
          </span>
          <span dir="ltr" className="font-mono text-[11px] text-emerald-100">
            {catalog.diff.newlyDiscovered.slice(0, 5).join(', ')}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ModelCategoryTabs value={category} onChange={setCategory} isRtl={isFa} />
        <div className="relative w-full sm:w-64">
          <Search
            className={`pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 ${
              isFa ? 'right-2.5' : 'left-2.5'
            }`}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isFa ? 'فیلتر مدل یا پروایدر...' : 'Filter model or provider...'}
            className={`w-full border border-slate-800 bg-[#050914] py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none ${
              isFa ? 'pr-8 pl-2.5' : 'pr-2.5 pl-8'
            }`}
          />
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-800 bg-[#050914]">
        <table className="w-full text-start text-xs text-slate-200">
          <thead className="border-b border-slate-800 bg-[#03070f] text-[10px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3 py-2 text-start">{isFa ? 'مدل' : 'Model'}</th>
              <th className="px-3 py-2 text-start">{isFa ? 'پروایدر' : 'Provider'}</th>
              <th className="px-3 py-2 text-start">{isFa ? 'دسته' : 'Category'}</th>
              <th className="px-3 py-2 text-start">{isFa ? 'امتیاز' : 'Score'}</th>
              <th className="px-3 py-2 text-start">{isFa ? 'کانتکست' : 'Ctx'}</th>
              <th className="px-3 py-2 text-end">{isFa ? 'عملیات' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                  {isFa ? 'در حال بارگذاری...' : 'Loading catalog...'}
                </td>
              </tr>
            )}
            {!loading &&
              filtered.map((m) => {
                const isPinned = overrides.pinnedIds.includes(m.id);
                const isHidden = overrides.hiddenIds.includes(m.id);
                const effectiveCat = overrides.categoryOverrides[m.id] ?? m.primaryCategory;
                return (
                  <tr
                    key={`${m.provider}:${m.id}`}
                    className={`${isHidden ? 'opacity-50' : ''} hover:bg-slate-900/40`}
                  >
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-white">{m.displayName}</span>
                        {m.isNew && (
                          <span className="bg-emerald-500/20 px-1 py-0.5 text-[9px] font-semibold text-emerald-300">
                            {isFa ? 'جدید' : 'NEW'}
                          </span>
                        )}
                        {m.isEmergencyFallback && (
                          <span className="border border-amber-500/40 bg-amber-500/15 px-1 py-0.5 text-[9px] font-semibold text-amber-200">
                            {isFa ? 'اضطراری' : 'Emergency'}
                          </span>
                        )}
                      </div>
                      <p dir="ltr" className="font-mono text-[10px] text-slate-400">
                        {m.id}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-slate-300">
                      {PROVIDER_LABELS[m.provider] ?? m.provider}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        aria-label={`Category for ${m.id}`}
                        value={effectiveCat}
                        onChange={(e) =>
                          setModelCategoryOverride(m.id, e.target.value as ModelCategory)
                        }
                        className="border border-slate-700 bg-[#03070f] px-2 py-1 text-[11px] text-slate-200"
                      >
                        {CATEGORY_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {isFa ? MODEL_CATEGORY_META[c].fa : MODEL_CATEGORY_META[c].en}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-cyan-300">
                      {m.overallScore}
                    </td>
                    <td className="px-3 py-2 font-mono tabular-nums text-slate-400">
                      {formatContextTokens(m.contextLength)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1.5">
                        {!m.isEmergencyFallback && (
                          <button
                            type="button"
                            onClick={() => toggleListId('pinnedIds', m.id)}
                            title={isFa ? 'پین کردن در بالا' : 'Pin to top'}
                            className={`inline-flex items-center gap-1 border px-2 py-1 text-[10.5px] ${
                              isPinned
                                ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                                : 'border-slate-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            <Pin className="h-3 w-3" />
                            <span>{isFa ? 'پین' : 'Pin'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleListId('hiddenIds', m.id)}
                          title={isFa ? 'مخفی از کاربران' : 'Hide from users'}
                          className={`inline-flex items-center gap-1 border px-2 py-1 text-[10.5px] ${
                            isHidden
                              ? 'border-rose-400/60 bg-rose-500/15 text-rose-200'
                              : 'border-slate-700 text-slate-400 hover:text-white'
                          }`}
                        >
                          {isHidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                          <span>{isHidden ? (isFa ? 'نمایش' : 'Show') : isFa ? 'مخفی' : 'Hide'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      <ProviderDebugPanel
        traces={traces}
        syncedAt={catalog?.syncedAt}
        source={catalog?.source}
        isFa={isFa}
      />
    </div>
  );
};
