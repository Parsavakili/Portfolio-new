import {
  evaluateLlamaPolicy,
  resolveDefaultAllowLlamaEmergencyFallback,
} from '../constants';
import type {
  DiscoveryFetchOptions,
  DiscoveryProviderId,
  ProviderDebugTrace,
  ProviderFetchResult,
  RawDiscoveredModel,
} from '../types';
import { fetchCloudflareDiscoveryModels } from './cloudflare';
import { fetchGeminiDiscoveryModels } from './gemini';
import { fetchGithubDiscoveryModels } from './githubModels';
import { fetchMistralDiscoveryModels } from './mistral';
import { fetchNvidiaDiscoveryModels } from './nvidia';
import {
  fetchOpenAiCompatDiscoveryProvider,
  mdEmptyDroppedCounts,
  mdSanitizeDiscoveryError,
} from './openaiCompat';
import { fetchOpenRouterModels } from './openrouter';

const CEREBRAS_MODELS_URL = 'https://api.cerebras.ai/v1/models';
const SAMBANOVA_MODELS_URL = 'https://api.sambanova.ai/v1/models';

export async function fetchAllDiscoveryProviders(
  opts: DiscoveryFetchOptions = {}
): Promise<{
  models: RawDiscoveredModel[];
  traces: ProviderDebugTrace[];
  byProvider: Partial<Record<DiscoveryProviderId, RawDiscoveredModel[]>>;
}> {
  const env = opts.env ?? process.env;
  const allowEmergency =
    opts.allowLlamaEmergencyFallback ?? resolveDefaultAllowLlamaEmergencyFallback(env);
  const providerOpts: DiscoveryFetchOptions = {
    ...opts,
    allowLlamaEmergencyFallback: allowEmergency,
  };

  const jobs: Array<{
    provider: DiscoveryProviderId;
    run: () => Promise<ProviderFetchResult>;
  }> = [
    { provider: 'openrouter', run: () => fetchOpenRouterModels(providerOpts) },
    { provider: 'nvidia', run: () => fetchNvidiaDiscoveryModels(providerOpts) },
    { provider: 'gemini', run: () => fetchGeminiDiscoveryModels(providerOpts) },
    { provider: 'cloudflare', run: () => fetchCloudflareDiscoveryModels(providerOpts) },
    { provider: 'github', run: () => fetchGithubDiscoveryModels(providerOpts) },
    { provider: 'mistral', run: () => fetchMistralDiscoveryModels(providerOpts) },
  ];

  // Optional fast OpenAI-compatible providers ONLY if their env keys exist
  const cerebrasKey = (env.CEREBRAS_API_KEY || '').trim();
  if (cerebrasKey) {
    jobs.push({
      provider: 'cerebras',
      run: () =>
        fetchOpenAiCompatDiscoveryProvider(
          {
            provider: 'cerebras',
            url: CEREBRAS_MODELS_URL,
            apiKey: cerebrasKey,
            defaultContextLength: 131_072,
          },
          providerOpts
        ),
    });
  }

  const sambanovaKey = (env.SAMBANOVA_API_KEY || '').trim();
  if (sambanovaKey) {
    jobs.push({
      provider: 'sambanova',
      run: () =>
        fetchOpenAiCompatDiscoveryProvider(
          {
            provider: 'sambanova',
            url: SAMBANOVA_MODELS_URL,
            apiKey: sambanovaKey,
            defaultContextLength: 131_072,
          },
          providerOpts
        ),
    });
  }

  const settled = await Promise.allSettled(jobs.map((job) => job.run()));
  const traces: ProviderDebugTrace[] = [];
  const byProvider: Partial<Record<DiscoveryProviderId, RawDiscoveredModel[]>> = {};
  const merged: RawDiscoveredModel[] = [];
  const globalSeen = new Set<string>();

  settled.forEach((result, idx) => {
    const provider = jobs[idx].provider;
    if (result.status === 'fulfilled') {
      const { models, trace } = result.value;
      traces.push(trace);
      const safeModels: RawDiscoveredModel[] = [];
      for (const m of models) {
        const decision = evaluateLlamaPolicy(m.id, m.displayName, allowEmergency);
        if (decision === 'drop-llama') continue;
        const normalized: RawDiscoveredModel =
          decision === 'allow-emergency' ? { ...m, isEmergencyFallback: true } : m;
        safeModels.push(normalized);
        const dedupKey = `${normalized.provider}:${normalized.id.toLowerCase()}`;
        if (!globalSeen.has(dedupKey)) {
          globalSeen.add(dedupKey);
          merged.push(normalized);
        }
      }
      if (trace.configured && (trace.ok || safeModels.length > 0)) {
        byProvider[provider] = safeModels;
      }
    } else {
      traces.push({
        provider,
        configured: true,
        status: 'error',
        ok: false,
        durationMs: 0,
        httpStatus: null,
        rawCount: 0,
        keptCount: 0,
        droppedCounts: mdEmptyDroppedCounts(),
        errorCode: 'UNHANDLED_PROVIDER_ERROR',
        errorMessage: mdSanitizeDiscoveryError(result.reason),
      });
    }
  });

  return { models: merged, traces, byProvider };
}
