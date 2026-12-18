import React, { useState } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { clearByokKey, maskByokKey } from '../storage';
import { fetchByokModels, testByokKey } from '../streamClient';
import {
  BYOK_PROVIDER_META,
  type ByokConfig,
  type ByokModelOption,
  type ByokProviderId,
  type ByokTestResult,
} from '../types';

interface ByokSettingsSectionProps {
  config: ByokConfig;
  onChange: (next: ByokConfig) => void;
  isRtl: boolean;
  defaultOpen?: boolean;
}

const PROVIDERS: readonly ByokProviderId[] = ['gemini', 'openrouter', 'mistral'];

export const ByokSettingsSection: React.FC<ByokSettingsSectionProps> = ({
  config,
  onChange,
  isRtl,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen || config.enabled);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ByokTestResult | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsByProvider, setModelsByProvider] = useState<
    Partial<Record<ByokProviderId, ByokModelOption[]>>
  >({});

  const providerMeta = BYOK_PROVIDER_META[config.provider];
  const modelOptions = modelsByProvider[config.provider] ?? [...providerMeta.presets];

  const handleProviderChange = (provider: ByokProviderId) => {
    setTestResult(null);
    onChange({
      ...config,
      provider,
      modelId: BYOK_PROVIDER_META[provider].defaultModel,
    });
  };

  const handleRefreshModels = async () => {
    setLoadingModels(true);
    try {
      const list = await fetchByokModels(config.provider, config.apiKey);
      setModelsByProvider((prev) => ({ ...prev, [config.provider]: list }));
    } finally {
      setLoadingModels(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testByokKey(config);
      setTestResult(res);
    } finally {
      setTesting(false);
    }
  };

  const handleClear = () => {
    setTestResult(null);
    onChange(clearByokKey());
  };

  return (
    <div className="magma-surface-sunken rounded-xl border border-white/[0.08] p-2.5">
      <button
        type="button"
        aria-expanded={open}
        data-testid="byok-settings-toggle"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-start"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`magma-key-indented flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              config.enabled ? 'text-emerald-400' : 'text-[#FF5A36]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#F4F4F7]">
              {isRtl ? 'کلید API شخصی (BYOK)' : 'Personal API Key (BYOK)'}
            </p>
            <p className="truncate text-[10px] text-[#8E8E9E]">
              {config.enabled && config.apiKey
                ? `${providerMeta.nameEn} · ${maskByokKey(config.apiKey)}`
                : isRtl
                  ? 'اتصال مستقیم مرورگر بدون محدودیت سرور'
                  : 'Direct browser chat, zero server limits'}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#8E8E9E] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="mt-2.5 space-y-2.5 border-t border-white/[0.06] pt-2.5 text-[11px]">
          <div className="flex items-start gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2 text-[10px] leading-relaxed text-emerald-200">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              {isRtl
                ? 'کلید شما فقط در همین مرورگر ذخیره می‌شود و هرگز به سرورهای ما ارسال نمی‌شود.'
                : 'Your key stays strictly in this browser and is never sent to our servers.'}
            </span>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-2">
            <span className="font-medium text-[#EAEAEE]">
              {isRtl ? 'استفاده از کلید شخصی برای چت' : 'Enable Personal API Key'}
            </span>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => onChange({ ...config, enabled: e.target.checked })}
              className="h-4 w-4 accent-[#FF5A36]"
            />
          </label>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] text-[#9C9CAA]">
                {isRtl ? 'سرویس‌دهنده' : 'Provider'}
              </label>
              <a
                href={providerMeta.keyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:underline"
              >
                <span>{isRtl ? 'دریافت کلید رایگان' : 'Get Free Key'}</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
            <select
              aria-label={isRtl ? 'سرویس‌دهنده کلید شخصی' : 'BYOK provider'}
              value={config.provider}
              onChange={(e) => handleProviderChange(e.target.value as ByokProviderId)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#08080D] px-2.5 py-1.5 text-[11px] text-[#F4F4F7]"
            >
              {PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {isRtl ? BYOK_PROVIDER_META[p].nameFa : BYOK_PROVIDER_META[p].nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] text-[#9C9CAA]">
              {isRtl ? 'کلید API' : 'API Key'}
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                value={config.apiKey}
                onChange={(e) => {
                  setTestResult(null);
                  onChange({ ...config, apiKey: e.target.value });
                }}
                placeholder={providerMeta.keyPlaceholder}
                className="w-full rounded-lg border border-white/[0.1] bg-[#08080D] py-1.5 pr-8 pl-2.5 font-mono text-[11px] text-[#F4F4F7] placeholder:text-[#686878]"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide key' : 'Show key'}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-[#8E8E9E] hover:text-white"
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] text-[#9C9CAA]">
                {isRtl ? 'مدل (یا شناسه دلخواه)' : 'Model (Preset or Custom ID)'}
              </label>
              <button
                type="button"
                disabled={loadingModels}
                onClick={handleRefreshModels}
                className="inline-flex items-center gap-1 text-[10px] text-[#B8B8C6] hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${loadingModels ? 'animate-spin' : ''}`} />
                <span>{isRtl ? 'بروزرسانی مدل‌ها' : 'Refresh Models'}</span>
              </button>
            </div>
            <select
              aria-label={isRtl ? 'مدل آماده' : 'Preset model'}
              value={modelOptions.some((o) => o.id === config.modelId) ? config.modelId : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  onChange({ ...config, modelId: e.target.value });
                }
              }}
              className="w-full rounded-lg border border-white/[0.1] bg-[#08080D] px-2.5 py-1.5 text-[11px] text-[#F4F4F7]"
            >
              {modelOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
              <option value="__custom__">{isRtl ? 'مدل دلخواه...' : 'Custom Model ID...'}</option>
            </select>
            <input
              type="text"
              dir="ltr"
              value={config.modelId}
              onChange={(e) => onChange({ ...config, modelId: e.target.value })}
              placeholder={providerMeta.defaultModel}
              className="w-full rounded-lg border border-white/[0.08] bg-[#08080D] px-2.5 py-1 font-mono text-[10.5px] text-[#D8D8E4]"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-[10.5px] text-[#B8B8C6]">
            <input
              type="checkbox"
              checked={config.sessionOnly}
              onChange={(e) => onChange({ ...config, sessionOnly: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#FF5A36]"
            />
            <span>
              {isRtl ? 'فقط همین نشست (sessionStorage)' : 'Only this session (sessionStorage)'}
            </span>
          </label>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={testing || !config.apiKey.trim()}
              onClick={handleTest}
              className="flex-1 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-45"
            >
              {testing
                ? isRtl
                  ? 'در حال تست...'
                  : 'Testing...'
                : isRtl
                  ? 'تست کلید'
                  : 'Test Key'}
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3 w-3" />
              <span>{isRtl ? 'حذف کلید' : 'Clear Key'}</span>
            </button>
          </div>

          {testResult && (
            <div
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] ${
                testResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              )}
              <span className="truncate">
                {testResult.ok
                  ? isRtl
                    ? `کلید معتبر است (${testResult.latencyMs}ms)`
                    : `Key valid (${testResult.latencyMs}ms)`
                  : testResult.error || `HTTP ${testResult.status ?? 'error'}`}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
