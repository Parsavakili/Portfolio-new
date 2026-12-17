import React, { useState } from 'react';
import {
  Cpu,
  Flame,
  Infinity as InfinityIcon,
  Key,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Zap,
} from 'lucide-react';
import {
  adminStore,
  type ModelParamConfig,
  type ApiKeyVaultEntry,
} from '../../../services/admin/adminStore';

interface ModelManagerTabProps {
  isRtl: boolean;
  canEdit: boolean;
}

export const ModelManagerTab: React.FC<ModelManagerTabProps> = ({
  isRtl,
  canEdit,
}) => {
  const [config, setConfig] = useState(() => adminStore.getCurrentConfig());
  const [models, setModels] = useState<ModelParamConfig[]>(config.models);
  const [selectedModelId, setSelectedModelId] = useState<string>(
    config.models[0]?.id || 'nemotron-ultra-550b'
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [vaultEntries] = useState<ApiKeyVaultEntry[]>(() =>
    adminStore.getApiVaultEntries()
  );

  const activeModel = models.find((m) => m.id === selectedModelId) || models[0];

  const handleUpdateActiveModel = (patch: Partial<ModelParamConfig>) => {
    if (!canEdit) return;
    setModels((prev) =>
      prev.map((m) => (m.id === activeModel.id ? { ...m, ...patch } : m))
    );
  };

  const handleSaveAll = () => {
    if (!canEdit) return;
    const next = adminStore.saveConfig(
      { models },
      'Admin',
      `Updated model parameters (${activeModel.name})`
    );
    setConfig(next);
    setSavedNotice(
      isRtl ? 'تنظیمات مدل‌ها و قانون عدم تایم‌اوت ذخیره شد (نسخه جدید ایجاد گردید).' : 'Model parameters & zero-timeout policy saved (new version created).'
    );
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleRollback = (ver: number) => {
    if (!canEdit) return;
    const rolled = adminStore.rollbackConfig(ver, 'Admin');
    if (rolled) {
      setConfig(rolled);
      setModels(rolled.models);
      setSavedNotice(isRtl ? `تنظیمات به نسخه ${ver} بازگردانی شد.` : `Rolled back to version ${ver}.`);
      setTimeout(() => setSavedNotice(null), 3000);
    }
  };

  const history = adminStore.getConfigHistory();

  return (
    <div className="space-y-6 text-slate-200">
      {/* Top Banner: Global Unlimited Wait / Zero-Timeout Law */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 rounded-xl border border-cyan-400/40 bg-gradient-to-r from-cyan-950/40 via-slate-900/60 to-blue-950/40 p-4 shadow-lg shadow-cyan-950/20">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-500/20 text-cyan-300">
            <InfinityIcon className="h-6 w-6 animate-pulse" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>{isRtl ? 'قانون سراسری صبر بی‌پایان و عدم تایم‌اوت (Universal Zero-Timeout Law)' : 'Universal Zero-Timeout & Patient-Wait Policy'}</span>
              <span className="rounded-full bg-cyan-500/30 px-2 py-0.5 text-[10px] font-mono text-cyan-200 border border-cyan-400/40">
                ACTIVE • ∞
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {isRtl
                ? 'هیچ فراخوانی LLM، ارکستراتور، استیج استدلال یا خزنده‌ای به دلیل زمان تفکر طولانی لغو نمی‌شود.'
                : 'No LLM reasoning stage, agentic orchestrator, or crawler will ever be killed or aborted due to long thinking/queueing time.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-1 rounded-lg animate-fade-in">
              {savedNotice}
            </span>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={handleSaveAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-cyan-600/30 hover:bg-cyan-500 transition-colors"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isRtl ? 'ذخیره و ایجاد نسخه جدید' : 'Save & Bump Version'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Model Selection Tabs & Active Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Models List */}
        <div className="lg:col-span-4 space-y-2">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
            {isRtl ? 'مدل‌های ثبت‌شده و ارائه‌دهندگان' : 'Registered Models & Providers'}
          </h4>
          <div className="space-y-1.5">
            {models.map((m) => {
              const isSelected = m.id === activeModel.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedModelId(m.id)}
                  className={`w-full text-start p-3 rounded-xl border transition-all flex items-center justify-between ${
                    isSelected
                      ? 'border-cyan-400/70 bg-cyan-950/40 text-white shadow-md'
                      : 'border-white/10 bg-slate-900/40 text-slate-300 hover:border-white/20 hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Cpu className={`h-4 w-4 shrink-0 ${isSelected ? 'text-cyan-400' : 'text-slate-400'}`} />
                    <div className="truncate">
                      <div className="text-xs font-semibold truncate">{m.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono capitalize">
                        {m.provider} • max {m.maxTokens.toLocaleString()} tokens
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-mono border ${
                      m.enabled
                        ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {m.enabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Version History & Rollback Widget */}
          <div className="mt-4 rounded-xl border border-white/10 bg-slate-900/60 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300 border-b border-white/10 pb-1.5">
              <span className="flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5 text-cyan-400" />
                {isRtl ? 'تاریخچه نسخه‌ها و بازگردانی' : 'Version History & Rollback'}
              </span>
              <span className="font-mono text-[10px] text-cyan-400">v{config.version}</span>
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {history.map((h) => (
                <div
                  key={h.version}
                  className="flex items-center justify-between text-[11px] rounded-lg bg-slate-950/50 p-2 border border-white/5"
                >
                  <div>
                    <span className="font-mono font-bold text-cyan-300">v{h.version}</span>
                    <span className="text-slate-400 text-[10px] ms-1.5">
                      {new Date(h.updatedAt).toLocaleTimeString()}
                    </span>
                    <p className="text-[10px] text-slate-300 truncate max-w-[150px]">{h.note}</p>
                  </div>
                  {canEdit && h.version !== config.version && (
                    <button
                      type="button"
                      onClick={() => handleRollback(h.version)}
                      className="rounded bg-slate-800 hover:bg-cyan-900/60 hover:text-cyan-200 text-slate-300 px-2 py-0.5 text-[10px] border border-white/10 transition-colors"
                    >
                      {isRtl ? 'بازگردانی' : 'Rollback'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Active Model Parameter Controls */}
        <div className="lg:col-span-8 space-y-5 rounded-2xl border border-white/10 bg-slate-900/50 p-5 backdrop-blur-sm">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sliders className="h-4 w-4 text-cyan-400" />
                <span>{activeModel.name}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono text-cyan-300">
                  {activeModel.id}
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">{activeModel.description}</p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <span className="text-xs font-semibold text-slate-300">
                {activeModel.enabled ? (isRtl ? 'فعال' : 'Enabled') : (isRtl ? 'غیرفعال' : 'Disabled')}
              </span>
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={activeModel.enabled}
                onChange={(e) => handleUpdateActiveModel({ enabled: e.target.checked })}
                className="h-4 w-4 rounded accent-cyan-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Temperature */}
            <div className="space-y-1.5 rounded-xl border border-white/5 bg-slate-950/40 p-3">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  {isRtl ? 'دما (Temperature)' : 'Temperature'}
                </span>
                <span className="font-mono text-cyan-300 font-bold">{activeModel.temperature}</span>
              </div>
              <input
                type="range"
                aria-label={isRtl ? 'دما' : 'Temperature'}
                min="0"
                max="1"
                step="0.05"
                disabled={!canEdit}
                value={activeModel.temperature}
                onChange={(e) => handleUpdateActiveModel({ temperature: parseFloat(e.target.value) })}
                className="w-full accent-cyan-500"
              />
              <p className="text-[10px] text-slate-400">
                {isRtl ? 'مقادیر پایین‌تر (0.1) برای محاسبات ریاضی و منطق قطعی مناسب است.' : 'Lower values (0.1) yield deterministic reasoning and structured specs.'}
              </p>
            </div>

            {/* Top-P */}
            <div className="space-y-1.5 rounded-xl border border-white/5 bg-slate-950/40 p-3">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1">
                  <Zap className="h-3.5 w-3.5 text-blue-400" />
                  Top-P (Nucleus Sampling)
                </span>
                <span className="font-mono text-cyan-300 font-bold">{activeModel.topP}</span>
              </div>
              <input
                type="range"
                aria-label="Top-P (Nucleus Sampling)"
                min="0.5"
                max="1"
                step="0.05"
                disabled={!canEdit}
                value={activeModel.topP}
                onChange={(e) => handleUpdateActiveModel({ topP: parseFloat(e.target.value) })}
                className="w-full accent-cyan-500"
              />
              <p className="text-[10px] text-slate-400">
                {isRtl ? 'محدوده توزیع احتمال انتخاب توکن‌های واژگان.' : 'Controls the cumulative probability threshold for candidate tokens.'}
              </p>
            </div>

            {/* Max Output Tokens */}
            <div className="space-y-1.5 rounded-xl border border-white/5 bg-slate-950/40 p-3">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-300">{isRtl ? 'حداکثر توکن خروجی' : 'Max Output Tokens'}</span>
                <span className="font-mono text-cyan-300 font-bold">{activeModel.maxTokens.toLocaleString()}</span>
              </div>
              <input
                type="number"
                aria-label={isRtl ? 'حداکثر توکن خروجی' : 'Maximum output tokens'}
                disabled={!canEdit}
                value={activeModel.maxTokens}
                onChange={(e) => handleUpdateActiveModel({ maxTokens: parseInt(e.target.value, 10) || 4096 })}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-1 text-xs text-white"
              />
            </div>

            {/* Patient Retry Count */}
            <div className="space-y-1.5 rounded-xl border border-white/5 bg-slate-950/40 p-3">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-300">{isRtl ? 'تعداد تلاش مجدد صبورانه' : 'Patient Retries'}</span>
                <span className="font-mono text-cyan-300 font-bold">{activeModel.patientRetryCount}</span>
              </div>
              <input
                type="number"
                aria-label={isRtl ? 'تعداد تلاش مجدد صبورانه' : 'Patient retries'}
                min="1"
                max="10"
                disabled={!canEdit}
                value={activeModel.patientRetryCount}
                onChange={(e) => handleUpdateActiveModel({ patientRetryCount: parseInt(e.target.value, 10) || 5 })}
                className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-1 text-xs text-white"
              />
            </div>
          </div>

          {/* Toggle Switches */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/50 p-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <InfinityIcon className="h-3.5 w-3.5 text-cyan-400" />
                  {isRtl ? 'عدم تایم‌اوت نامحدود' : 'Infinite Zero-Timeout'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isRtl ? 'اتصال SSE پایدار بدون وقفه زمانی' : 'Always keep connection open indefinitely'}
                </div>
              </div>
              <input
                type="checkbox"
                aria-label={isRtl ? 'فعال‌سازی عدم تایم‌اوت نامحدود' : 'Enable infinite zero-timeout'}
                disabled={!canEdit}
                checked={activeModel.zeroTimeoutEnabled}
                onChange={(e) => handleUpdateActiveModel({ zeroTimeoutEnabled: e.target.checked })}
                className="h-4 w-4 rounded accent-cyan-500"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/50 p-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  {isRtl ? 'کش قطعی صفر توکن' : 'Zero-Token Deterministic Cache'}
                </div>
                <div className="text-[10px] text-slate-400">
                  {isRtl ? 'صرفه‌جویی توکن در پرسش‌های تکراری' : 'Bypasses LLM for deterministic duplicates'}
                </div>
              </div>
              <input
                type="checkbox"
                aria-label={isRtl ? 'فعال‌سازی کش قطعی صفر توکن' : 'Enable zero-token deterministic cache'}
                disabled={!canEdit}
                checked={activeModel.deterministicCacheEnabled}
                onChange={(e) => handleUpdateActiveModel({ deterministicCacheEnabled: e.target.checked })}
                className="h-4 w-4 rounded accent-cyan-500"
              />
            </div>
          </div>

          {/* API Key Vault Panel */}
          <div className="mt-6 border-t border-white/10 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Key className="h-4 w-4 text-amber-400" />
                <span>{isRtl ? 'صندوق کلیدهای API و مدیریت مصرف' : 'API Key Vault & Spend Caps'}</span>
              </h4>
              <span className="text-[10px] text-slate-400 font-mono">
                {isRtl ? 'کلیدها به صورت امن و پوشیده ذخیره می‌شوند' : 'Keys masked & proxy-routed'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {vaultEntries.map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl border border-white/10 bg-slate-950/70 p-3 space-y-2 text-xs"
                >
                  <div className="font-semibold text-slate-200 truncate">{v.provider}</div>
                  <div className="font-mono text-[11px] text-slate-400 bg-slate-900 px-2 py-1 rounded border border-white/5">
                    {v.maskedKey}
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>{isRtl ? 'مصرف فعلی' : 'Spend'}</span>
                      <span className="font-mono text-cyan-300">
                        ${v.currentSpendUsd.toFixed(2)} / ${v.usageCapUsd.toFixed(0)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 rounded-full"
                        style={{ width: `${Math.min(100, (v.currentSpendUsd / v.usageCapUsd) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
