import { tokenTelemetry } from '../tokenTelemetry';
import {
  defaultResponseCache,
  estimateTokenCount,
  normalizePromptCacheKey,
} from './cacheAndTokenEstimator';
import {
  decodeBase64Utf8,
  encodeBase64Utf8,
  fnv1aHex,
  formatAndValidateCsv,
  formatAndValidateJson,
  formatAndValidateYaml,
  parseSlashCommand,
  sha256Hex,
} from './formattersAndHash';
import {
  evaluateDeterministicDateQuery,
  evaluateSafeMathExpression,
  evaluateUnitConversion,
} from './mathAndUnitEvaluator';
import {
  analyzePromptPreRoute,
  checkKeywordModeration,
  redactPiiDeterministic,
  validateOutboundUrl,
} from './preRouterAndModeration';
import type {
  DeterministicPipelineOptions,
  DeterministicPipelineResult,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Unified Deterministic Pre-Processor Pipeline
// ─────────────────────────────────────────────────────────────────────────────

const SIMPLE_GREETING_EN =
  /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|who\s+are\s+you|help)\s*[!?.]*$/i;
const SIMPLE_GREETING_FA =
  /^(?:سلام|درود|خوبی|چطوری|صبح\s+بخیر|عصر\s+بخیر|شب\s+بخیر|کمک|راهنما)\s*[!؟.]*$/i;

export async function runDeterministicPreProcessor(
  rawPrompt: string,
  options: DeterministicPipelineOptions = {}
): Promise<DeterministicPipelineResult> {
  const telemetry = options.telemetryStore ?? tokenTelemetry;
  const cache = options.cacheAdapter ?? defaultResponseCache;
  const trimmed = rawPrompt.trim();

  // 1. Pre-route & language detection
  const preRoute = analyzePromptPreRoute(trimmed, {
    hasAttachments: options.hasAttachments,
    historyTurns: options.historyTurns,
  });

  // 2. PII Redaction (deterministic regex)
  const piiRedaction = options.redactPii
    ? redactPiiDeterministic(trimmed)
    : { redactedText: trimmed, redactionCount: 0, detectedTypes: [] };
  const sanitizedPrompt = piiRedaction.redactedText;

  // 3. Deterministic Security & Moderation
  const moderation = checkKeywordModeration(
    sanitizedPrompt,
    options.blockedKeywords ?? []
  );
  if (!moderation.allowed) {
    return {
      handled: true,
      blocked: true,
      blockReason: moderation.reason,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls: [],
      tokensSaved: preRoute.estimatedInputTokens,
    };
  }

  // Validate any URLs found in the prompt against SSRF + domain policy
  const validatedUrls = preRoute.urls.map((url) => ({
    url,
    result: validateOutboundUrl(url, options.urlPolicy),
  }));
  const blockedUrl = validatedUrls.find((u) => !u.result.allowed);
  if (blockedUrl) {
    return {
      handled: true,
      blocked: true,
      blockReason: blockedUrl.result.reason ?? 'Blocked URL detected.',
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: preRoute.estimatedInputTokens,
    };
  }

  // 4. Slash-command parsing
  const slashCommand = parseSlashCommand(sanitizedPrompt);
  if (slashCommand) {
    // Handle deterministic utility slash commands at zero token cost
    if (slashCommand.command === 'calc' && slashCommand.rawArgs) {
      const val = evaluateSafeMathExpression(slashCommand.rawArgs);
      if (val !== null) {
        const saved = preRoute.estimatedInputTokens + 80;
        telemetry.recordDeterministicOffloadSaving(saved);
        return {
          handled: true,
          blocked: false,
          handlerKind: 'math',
          slashCommand,
          directResponse: `\`${slashCommand.rawArgs}\` = **${val}**`,
          sanitizedPrompt,
          piiRedaction,
          preRoute,
          validatedUrls,
          tokensSaved: saved,
        };
      }
    }

    if (slashCommand.command === 'base64' && slashCommand.rawArgs) {
      const mode = slashCommand.positional[0]?.toLowerCase();
      const payload = slashCommand.rawArgs.replace(/^(?:encode|decode)\s+/i, '');
      try {
        const output =
          mode === 'decode'
            ? decodeBase64Utf8(payload)
            : encodeBase64Utf8(mode === 'encode' ? payload : slashCommand.rawArgs);
        const saved = preRoute.estimatedInputTokens + 90;
        telemetry.recordDeterministicOffloadSaving(saved);
        return {
          handled: true,
          blocked: false,
          handlerKind: 'encoding_hash',
          slashCommand,
          directResponse: `\`\`\`text\n${output}\n\`\`\``,
          sanitizedPrompt,
          piiRedaction,
          preRoute,
          validatedUrls,
          tokensSaved: saved,
        };
      } catch {
        return {
          handled: true,
          blocked: false,
          handlerKind: 'encoding_hash',
          slashCommand,
          directResponse: 'Invalid Base64 input.',
          sanitizedPrompt,
          piiRedaction,
          preRoute,
          validatedUrls,
          tokensSaved: preRoute.estimatedInputTokens,
        };
      }
    }

    if (slashCommand.command === 'url' && slashCommand.rawArgs) {
      const mode = slashCommand.positional[0]?.toLowerCase();
      const payload = slashCommand.rawArgs.replace(/^(?:encode|decode)\s+/i, '');
      const output =
        mode === 'decode'
          ? decodeURIComponent(payload)
          : encodeURIComponent(mode === 'encode' ? payload : slashCommand.rawArgs);
      const saved = preRoute.estimatedInputTokens + 70;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'encoding_hash',
        slashCommand,
        directResponse: `\`${output}\``,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    if (slashCommand.command === 'hash' && slashCommand.rawArgs) {
      const sha = await sha256Hex(slashCommand.rawArgs);
      const fnv = fnv1aHex(slashCommand.rawArgs);
      const saved = preRoute.estimatedInputTokens + 85;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'encoding_hash',
        slashCommand,
        directResponse: `- **SHA-256:** \`${sha}\`\n- **FNV-1a (32-bit):** \`${fnv}\``,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    if (slashCommand.command === 'format' && slashCommand.rawArgs) {
      const kind = slashCommand.positional[0]?.toLowerCase();
      const payload = slashCommand.rawArgs
        .replace(/^(?:json|csv|yaml)\s+/i, '')
        .trim();
      const res =
        kind === 'csv'
          ? formatAndValidateCsv(payload)
          : kind === 'yaml'
            ? formatAndValidateYaml(payload)
            : formatAndValidateJson(payload);
      const saved = preRoute.estimatedInputTokens + 120;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'formatter',
        slashCommand,
        directResponse: res.valid
          ? `${res.summary}\n\`\`\`${res.format}\n${res.formatted}\n\`\`\``
          : `${res.summary}${res.error ? ` (${res.error})` : ''}`,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    if (slashCommand.command === 'help') {
      const saved = preRoute.estimatedInputTokens + 140;
      telemetry.recordDeterministicOffloadSaving(saved);
      const msg =
        preRoute.language === 'fa'
          ? '**دستورهای سریع بدون مصرف توکن:**\n- `/calc <عبارت>` محاسبه ریاضی دقیق\n- `/format json|yaml|csv <داده>` فرمت و اعتبارسنجی\n- `/base64 encode|decode <متن>` کدگذاری Base64\n- `/url encode|decode <متن>` کدگذاری URL\n- `/hash <متن>` محاسبه SHA-256 و FNV-1a\n- `/crawl <url>`, `/skills`, `/triage`, `/export`, `/quota`'
          : '**Available Slash Commands:**\n- `/calc <expr>` — deterministic math evaluator\n- `/format json|yaml|csv <data>` — validate & pretty-print\n- `/base64 encode|decode <text>` — UTF-8 Base64 utility\n- `/url encode|decode <text>` — URL encoding utility\n- `/hash <text>` — SHA-256 & FNV-1a hashes\n- `/crawl <url>`, `/skills`, `/triage`, `/export`, `/quota`';
      return {
        handled: true,
        blocked: false,
        handlerKind: 'slash_command',
        slashCommand,
        directResponse: msg,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    // Non-utility slash commands (/crawl, /skills, /triage, etc.) pass structured parsed command downstream
    return {
      handled: false,
      blocked: false,
      slashCommand,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: 0,
    };
  }

  // 5. Response Cache Hit (zero tokens)
  if (!options.bypassCache && !options.hasAttachments) {
    const cacheKey = normalizePromptCacheKey(
      sanitizedPrompt,
      options.cacheScope ?? 'default'
    );
    const cached = cache.get(cacheKey);
    if (cached) {
      const saved =
        cached.estimatedTokens ||
        preRoute.estimatedInputTokens + estimateTokenCount(cached.response);
      telemetry.recordCacheSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'cache',
        directResponse: cached.response,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }
  }

  // 6. Direct Zero-Token Evaluators (Math, Units, Date/Time, Inline JSON)
  const mathResult = evaluateSafeMathExpression(sanitizedPrompt);
  if (mathResult !== null) {
    const saved = preRoute.estimatedInputTokens + 80;
    telemetry.recordDeterministicOffloadSaving(saved);
    return {
      handled: true,
      blocked: false,
      handlerKind: 'math',
      directResponse: `**${mathResult}**`,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: saved,
    };
  }

  const unitResult = evaluateUnitConversion(sanitizedPrompt);
  if (unitResult !== null) {
    const saved = preRoute.estimatedInputTokens + 90;
    telemetry.recordDeterministicOffloadSaving(saved);
    return {
      handled: true,
      blocked: false,
      handlerKind: 'unit_conversion',
      directResponse: unitResult.formatted,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: saved,
    };
  }

  const dateResult = evaluateDeterministicDateQuery(sanitizedPrompt);
  if (dateResult !== null) {
    const saved = preRoute.estimatedInputTokens + 90;
    telemetry.recordDeterministicOffloadSaving(saved);
    return {
      handled: true,
      blocked: false,
      handlerKind: 'date_time',
      directResponse: dateResult,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: saved,
    };
  }

  // Optional admin-toggled simple greeting/help handler
  if (options.enableGreetingOffload) {
    if (SIMPLE_GREETING_FA.test(sanitizedPrompt)) {
      const saved = preRoute.estimatedInputTokens + 110;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'greeting_help',
        directResponse:
          'سلام! من دستیار هوش مصنوعی پارسا هستم. می‌توانید سوال فنی، کدنویسی، پژوهش، تحلیل سند یا دستور `/help` را بپرسید.',
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }
    if (SIMPLE_GREETING_EN.test(sanitizedPrompt)) {
      const saved = preRoute.estimatedInputTokens + 110;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'greeting_help',
        directResponse:
          "Hello! I'm Parsa's AI Assistant. Ask anything about engineering, code, research, or type `/help` to view zero-token commands.",
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }
  }

  // 7. Quota Pre-Check before calling any LLM
  if (options.quotaPreCheck) {
    const quotaCheck = options.quotaPreCheck(preRoute.estimatedInputTokens);
    if (!quotaCheck.allowed) {
      return {
        handled: true,
        blocked: true,
        blockReason: quotaCheck.reason ?? 'Quota limit reached.',
        blockActionCta: quotaCheck.actionCta,
        blockResetAt: quotaCheck.resetAt,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: preRoute.estimatedInputTokens,
      };
    }
  }

  return {
    handled: false,
    blocked: false,
    sanitizedPrompt,
    piiRedaction,
    preRoute,
    validatedUrls,
    tokensSaved: 0,
  };
}
