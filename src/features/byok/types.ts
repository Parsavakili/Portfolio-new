export type ByokProviderId = 'gemini' | 'openrouter' | 'mistral';

export interface ByokConfig {
  enabled: boolean;
  provider: ByokProviderId;
  apiKey: string;
  modelId: string;
  sessionOnly: boolean;
}

export interface ByokModelOption {
  id: string;
  label: string;
}

export interface ByokTestResult {
  ok: boolean;
  latencyMs: number;
  status: number | null;
  error?: string;
}

export interface ByokNoticeState {
  status: number | null;
  provider: ByokProviderId;
  messageFa: string;
  messageEn: string;
}

export const BYOK_LLAMA_EXCLUDE_RE = /llama|meta-llama/i;

export const BYOK_PROVIDER_META: Record<
  ByokProviderId,
  {
    nameEn: string;
    nameFa: string;
    keyUrl: string;
    keyPlaceholder: string;
    defaultModel: string;
    presets: readonly ByokModelOption[];
  }
> = {
  gemini: {
    nameEn: 'Google Gemini',
    nameFa: 'گوگل جمنای (Gemini)',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIzaSy...',
    defaultModel: 'gemini-3.5-flash-lite',
    presets: [
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
      { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
    ],
  },
  openrouter: {
    nameEn: 'OpenRouter',
    nameFa: 'اوپن‌روتر (OpenRouter)',
    keyUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: 'sk-or-v1-...',
    defaultModel: 'openrouter/free',
    presets: [
      { id: 'openrouter/free', label: 'OpenRouter Free Auto' },
    ],
  },
  mistral: {
    nameEn: 'Mistral AI',
    nameFa: 'میسترال (Mistral AI)',
    keyUrl: 'https://console.mistral.ai',
    keyPlaceholder: 'mistral-...',
    defaultModel: 'mistral-small-latest',
    presets: [
      { id: 'mistral-small-latest', label: 'Mistral Small Latest' },
      { id: 'codestral-latest', label: 'Codestral Latest (Coding)' },
      { id: 'mistral-medium-latest', label: 'Mistral Medium Latest' },
    ],
  },
};

export const DEFAULT_BYOK_CONFIG: ByokConfig = {
  enabled: false,
  provider: 'gemini',
  apiKey: '',
  modelId: BYOK_PROVIDER_META.gemini.defaultModel,
  sessionOnly: false,
};
