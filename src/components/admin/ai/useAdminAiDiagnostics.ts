import { useCallback, useEffect, useState } from 'react';
import type { SiteSettings } from '../../../store/useSiteSettingsStore';
import { fetchAiWithVercelFallback } from '../../../utils/aiBackendRouting';
import type {
  AiDiagnosticModel,
  AiDiagnosticPing,
  AiLiveTestResult,
  AiOptimizerPreviewResult,
  AiRequestDiagnostic,
  AiServerStatusResponse,
  AiSmokeTestResult,
} from './types';

interface UseAdminAiDiagnosticsArgs {
  draft: SiteSettings;
  isFa: boolean;
  sessionToken: string | null;
}

export function useAdminAiDiagnostics({
  draft,
  isFa,
  sessionToken,
}: UseAdminAiDiagnosticsArgs) {
  const [diagnosticModels, setDiagnosticModels] = useState<AiDiagnosticModel[]>([]);
  const [pingResults, setPingResults] = useState<Record<string, AiDiagnosticPing>>({});
  const [pingLoading, setPingLoading] = useState<string | null>(null);
  const [smokeResult, setSmokeResult] = useState<AiSmokeTestResult | null>(null);
  const [smokeLoading, setSmokeLoading] = useState(false);
  const [requestLogs, setRequestLogs] = useState<AiRequestDiagnostic[]>([]);
  const [requestFilter, setRequestFilter] = useState('');
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);
  const [copiedDiagnostics, setCopiedDiagnostics] = useState(false);

  // Server health & metrics state
  const [serverStatus, setServerStatus] = useState<AiServerStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  // End-to-end live test chat state
  const [testPrompt, setTestPrompt] = useState(
    isFa
      ? 'در دو جمله توضیح بده پارسا وکیلی در چه زمینه‌هایی تخصص دارد؟'
      : 'In two sentences, what are Parsa Vakili’s core engineering specialties?'
  );
  const [testLoading, setTestLoading] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<AiLiveTestResult | null>(null);

  // Backend Prompt Optimizer dry-run state
  const [samplePrompt, setSamplePrompt] = useState(
    isFa
      ? 'سلام، شبكه CAN چطور کار میکنه و چه ربطي به پروژه هاي پارسا داره؟'
      : 'Hi! How does CAN bus work and how has Parsa used it in projects?'
  );
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<AiOptimizerPreviewResult | null>(
    null
  );

  const buildAiOverridePayload = useCallback(
    () => ({
      aiEnabled: draft.aiEnabled,
      aiModel: draft.aiModel,
      aiThinkingLevel: draft.aiThinkingLevel,
      aiPromptOptimizerEnabled: draft.aiPromptOptimizerEnabled,
      aiAllowScientificQuestions: draft.aiAllowScientificQuestions,
      aiIncludeLiveBlogContext: draft.aiIncludeLiveBlogContext,
      aiIncludeLiveProjectsContext: draft.aiIncludeLiveProjectsContext,
      aiIncludeLiveShopContext: draft.aiIncludeLiveShopContext,
      aiAssistantNameFa: draft.aiAssistantNameFa,
      aiAssistantNameEn: draft.aiAssistantNameEn,
      aiPersonaTone: draft.aiPersonaTone,
      aiReplyLanguage: draft.aiReplyLanguage,
      aiResponseDetail: draft.aiResponseDetail,
      aiSystemInstructionsFa: draft.aiSystemInstructionsFa,
      aiSystemInstructionsEn: draft.aiSystemInstructionsEn,
      aiScientificScopeFa: draft.aiScientificScopeFa,
      aiScientificScopeEn: draft.aiScientificScopeEn,
      aiSiteOwnerContextFa: draft.aiSiteOwnerContextFa,
      aiSiteOwnerContextEn: draft.aiSiteOwnerContextEn,
      aiKnowledgeBase: draft.aiKnowledgeBase,
      aiBlockedTopics: draft.aiBlockedTopics,
      aiMaxPromptLength: draft.aiMaxPromptLength,
      aiMaxHistoryTurns: draft.aiMaxHistoryTurns,
      aiRateLimitPer5Min: draft.aiRateLimitPer5Min,
    }),
    [draft]
  );

  const loadServerStatus = useCallback(async () => {
    if (!sessionToken) return;
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await fetchAiWithVercelFallback('/api/ai/admin/status', {
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
      });
      const json = (await res.json().catch(() => null)) as
        | (AiServerStatusResponse & { error?: string })
        | null;
      if (!res.ok || !json) {
        setStatusError(
          json?.error ||
            (isFa
              ? 'خطا در دریافت وضعیت سرور هوش مصنوعی.'
              : 'Failed to load AI server status.')
        );
      } else {
        setServerStatus(json);
      }
    } catch {
      setStatusError(
        isFa ? 'خطای شبکه هنگام دریافت وضعیت سرور.' : 'Network error reading status.'
      );
    } finally {
      setStatusLoading(false);
    }
  }, [isFa, sessionToken]);

  useEffect(() => {
    void loadServerStatus();
  }, [loadServerStatus]);

  const loadDiagnostics = useCallback(async () => {
    if (!sessionToken) return;
    const headers = { Authorization: `Bearer ${sessionToken}` };
    try {
      const [modelsResponse, requestsResponse] = await Promise.all([
        fetchAiWithVercelFallback('/api/admin/ai-diagnostics/models', { headers }),
        fetchAiWithVercelFallback('/api/admin/ai-diagnostics/requests', { headers }),
      ]);
      if (!modelsResponse.ok || !requestsResponse.ok) {
        throw new Error('Admin diagnostics access was denied.');
      }
      const [modelsJson, requestsJson] = (await Promise.all([
        modelsResponse.json(),
        requestsResponse.json(),
      ])) as [
        { models?: AiDiagnosticModel[] },
        { requests?: AiRequestDiagnostic[] },
      ];
      setDiagnosticModels(Array.isArray(modelsJson.models) ? modelsJson.models : []);
      setRequestLogs(Array.isArray(requestsJson.requests) ? requestsJson.requests : []);
      setDiagnosticError(null);
    } catch (error) {
      setDiagnosticError(
        error instanceof Error ? error.message : 'Failed to load AI diagnostics.'
      );
    }
  }, [sessionToken]);

  useEffect(() => {
    void loadDiagnostics();
    const timer = window.setInterval(() => void loadDiagnostics(), 12_000);
    return () => window.clearInterval(timer);
  }, [loadDiagnostics]);

  const runModelPing = async (
    model: AiDiagnosticModel
  ): Promise<AiDiagnosticPing | null> => {
    if (!sessionToken) return null;
    try {
      const response = await fetchAiWithVercelFallback('/api/admin/ai-diagnostics/ping', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          internalModelId: model.internalModelId,
          apiKeySlot: model.apiKeySlot,
        }),
      });
      const payload = (await response.json()) as {
        result?: AiDiagnosticPing;
        error?: string;
      };
      if (!response.ok || !payload.result) {
        throw new Error(payload.error || 'Model probe failed.');
      }
      setPingResults((current) => ({
        ...current,
        [model.internalModelId]: payload.result!,
      }));
      return payload.result;
    } catch (error) {
      const failed: AiDiagnosticPing = {
        internalModelId: model.internalModelId,
        status: 'failed',
        ttftMs: null,
        totalMs: 0,
        supportsStreaming: false,
        detectedThinkingTokens: 0,
        apiKeySlot: model.apiKeySlot,
        httpStatus: null,
        rawError: error instanceof Error ? error.message : 'Probe failed.',
      };
      setPingResults((current) => ({ ...current, [model.internalModelId]: failed }));
      return failed;
    }
  };

  const runSingleModelPing = async (model: AiDiagnosticModel) => {
    setPingLoading(model.internalModelId);
    await runModelPing(model);
    setPingLoading(null);
  };

  const runAllModelPings = async () => {
    if (!diagnosticModels.length || pingLoading) return;
    setPingLoading('all');
    setDiagnosticError(null);
    try {
      for (let index = 0; index < diagnosticModels.length; index += 4) {
        await Promise.all(diagnosticModels.slice(index, index + 4).map(runModelPing));
      }
    } finally {
      setPingLoading(null);
      void loadDiagnostics();
    }
  };

  const runDiagnosticsSmoke = async () => {
    if (!sessionToken || smokeLoading) return;
    setSmokeLoading(true);
    setDiagnosticError(null);
    try {
      const response = await fetchAiWithVercelFallback('/api/admin/ai-diagnostics/smoke', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      });
      const result = (await response.json()) as AiSmokeTestResult | null;
      if (!result) throw new Error('Smoke-test response was empty.');
      setSmokeResult(result);
      if (!response.ok && result.ok) {
        throw new Error('Smoke-test request failed unexpectedly.');
      }
    } catch (error) {
      setDiagnosticError(error instanceof Error ? error.message : 'Smoke test failed.');
    } finally {
      setSmokeLoading(false);
    }
  };

  const copyDiagnosticsJson = async () => {
    const debugJson = JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        pings: pingResults,
        smokeTest: smokeResult,
        last50Requests: requestLogs,
      },
      null,
      2
    );
    try {
      await navigator.clipboard.writeText(debugJson);
      setCopiedDiagnostics(true);
      window.setTimeout(() => setCopiedDiagnostics(false), 1800);
    } catch {
      setDiagnosticError(
        isFa ? 'کپی در کلیپ‌بورد انجام نشد.' : 'Could not copy diagnostics to clipboard.'
      );
    }
  };

  const filteredRequestLogs = requestLogs.filter((item) => {
    const query = requestFilter.trim().toLowerCase();
    return (
      !query ||
      [
        item.modeOrModelId,
        item.provider,
        item.apiKeySlot,
        item.stage,
        item.status,
        item.error || '',
      ].some((value) => value.toLowerCase().includes(query))
    );
  });

  const handleRunLiveTest = async () => {
    if (!testPrompt.trim() || testLoading) return;
    setTestLoading(true);
    setTestError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (sessionToken) {
        headers.Authorization = `Bearer ${sessionToken}`;
      }
      const res = await fetchAiWithVercelFallback(
        '/api/ai/admin/test-chat',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt: testPrompt,
            language: isFa ? 'fa' : 'en',
            settingsOverride: buildAiOverridePayload(),
          }),
        },
        {
          routingMode: draft.aiRoutingMode,
          modelId: draft.aiModel,
          thinkingLevel: draft.aiThinkingLevel,
        }
      );
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        code?: string;
        reply?: string;
        model?: string;
        thinkingLevel?: string;
        latencyMs?: number;
        intent?: string;
        targetLanguage?: string;
        blocked?: boolean;
        matchedBlockedTopic?: string;
      } | null;

      if (!res.ok || !json?.reply) {
        setTestError(
          json?.code === 'GEMINI_KEY_MISSING'
            ? isFa
              ? 'کلید GEMINI_API_KEY در تنظیمات سرور (Settings > Secrets) تنظیم نشده است.'
              : 'GEMINI_API_KEY is missing. Add it under Settings > Secrets.'
            : json?.code === 'NVIDIA_KEY_MISSING'
              ? isFa
                ? 'کلید NVIDIA_API_KEY در تنظیمات سرور (Settings > Secrets) تنظیم نشده است.'
                : 'NVIDIA_API_KEY is missing. Add it under Settings > Secrets.'
              : json?.error ||
                  (isFa ? 'تست زنده هوش مصنوعی ناموفق بود.' : 'Live AI test failed.')
        );
        setTestResult(null);
      } else {
        setTestResult({
          reply: json.reply,
          model: json.model ?? draft.aiModel,
          thinkingLevel: json.thinkingLevel ?? draft.aiThinkingLevel,
          latencyMs: json.latencyMs ?? 0,
          intent: json.intent ?? 'general',
          targetLanguage: json.targetLanguage ?? (isFa ? 'fa' : 'en'),
          blocked: json.blocked,
          matchedBlockedTopic: json.matchedBlockedTopic,
        });
        void loadServerStatus();
      }
    } catch {
      setTestError(
        isFa ? 'خطای ارتباط با سرور در تست زنده.' : 'Network error running live test.'
      );
    } finally {
      setTestLoading(false);
    }
  };

  const handleRunPreview = async () => {
    if (!samplePrompt.trim() || previewLoading) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (sessionToken) {
        headers.Authorization = `Bearer ${sessionToken}`;
      }
      const res = await fetchAiWithVercelFallback('/api/ai/admin/preview-prompt', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt: samplePrompt,
          language: isFa ? 'fa' : 'en',
          settingsOverride: buildAiOverridePayload(),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        intent?: string;
        detectedLanguage?: string;
        targetLanguage?: string;
        cleanedInput?: string;
        optimizedUserPrompt?: string;
        hadInjectionAttempt?: boolean;
        matchedBlockedTopic?: string | null;
      } | null;

      if (!res.ok || !json?.optimizedUserPrompt) {
        setPreviewError(
          json?.error ||
            (isFa
              ? 'خطا در پیش‌نمایش بهینه‌ساز پرامپت.'
              : 'Failed to preview optimized prompt.')
        );
      } else {
        setPreviewResult({
          intent: json.intent ?? 'general',
          detectedLanguage: json.detectedLanguage ?? 'fa',
          targetLanguage: json.targetLanguage ?? 'fa',
          cleanedInput: json.cleanedInput ?? '',
          optimizedUserPrompt: json.optimizedUserPrompt,
          hadInjectionAttempt: Boolean(json.hadInjectionAttempt),
          matchedBlockedTopic: json.matchedBlockedTopic ?? null,
        });
      }
    } catch {
      setPreviewError(
        isFa ? 'خطا در ارتباط با سرور.' : 'Network error calling preview endpoint.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  return {
    diagnosticModels,
    pingResults,
    pingLoading,
    smokeResult,
    smokeLoading,
    filteredRequestLogs,
    requestFilter,
    setRequestFilter,
    diagnosticError,
    copiedDiagnostics,
    serverStatus,
    statusLoading,
    statusError,
    testPrompt,
    setTestPrompt,
    testLoading,
    testError,
    testResult,
    samplePrompt,
    setSamplePrompt,
    previewLoading,
    previewError,
    previewResult,
    loadServerStatus,
    loadDiagnostics,
    runSingleModelPing,
    runAllModelPings,
    runDiagnosticsSmoke,
    copyDiagnosticsJson,
    handleRunLiveTest,
    handleRunPreview,
  };
}

export type AdminAiDiagnosticsState = ReturnType<typeof useAdminAiDiagnostics>;
