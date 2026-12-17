import { DEFAULT_SITE_SETTINGS, SITE_SETTINGS_LIMITS } from './defaults';
import {
  clampBool,
  clampEnum,
  clampHexColor,
  clampNumber,
  clampString,
} from './normalizationHelpers';
import { sanitizeAppearanceAndShopSettings } from './sanitizeAppearanceAndShopSettings';
import { sanitizeProfileAndContactSettings } from './sanitizeCoreSettings';
import type { SiteSettings } from './types';

export type AiSettingsSlice = Pick<
  SiteSettings,
  | 'aiEnabled'
  | 'aiShowInSolarSystem'
  | 'aiPromptOptimizerEnabled'
  | 'aiIncludeLiveBlogContext'
  | 'aiIncludeLiveProjectsContext'
  | 'aiIncludeLiveShopContext'
  | 'aiAllowScientificQuestions'
  | 'aiRoutingMode'
  | 'aiModel'
  | 'aiThinkingLevel'
  | 'aiAssistantNameFa'
  | 'aiAssistantNameEn'
  | 'aiWelcomeMessageFa'
  | 'aiWelcomeMessageEn'
  | 'aiPlaceholderFa'
  | 'aiPlaceholderEn'
  | 'aiPersonaTone'
  | 'aiReplyLanguage'
  | 'aiResponseDetail'
  | 'aiSystemInstructionsFa'
  | 'aiSystemInstructionsEn'
  | 'aiScientificScopeFa'
  | 'aiScientificScopeEn'
  | 'aiSiteOwnerContextFa'
  | 'aiSiteOwnerContextEn'
  | 'aiKnowledgeBase'
  | 'aiBlockedTopics'
  | 'aiQuickPromptsFa'
  | 'aiQuickPromptsEn'
  | 'aiMaxPromptLength'
  | 'aiMaxHistoryTurns'
  | 'aiRateLimitPer5Min'
  | 'aiShowFloatingLauncher'
  | 'aiShowInNavbar'
  | 'aiShowInBlogArticles'
  | 'aiWidgetPosition'
  | 'aiAccentColor'
  | 'aiShowStarterPrompts'
  | 'aiShowIntentBadge'
  | 'aiOrbitSpeedMultiplier'
  | 'aiSolarStationTitleFa'
>;

export function sanitizeAiSettings(
  raw: Partial<SiteSettings> | Record<string, unknown>,
  d: SiteSettings
): AiSettingsSlice {
  return {
    aiEnabled: clampBool(raw.aiEnabled, d.aiEnabled),
    aiShowInSolarSystem: clampBool(
      raw.aiShowInSolarSystem,
      d.aiShowInSolarSystem
    ),
    aiPromptOptimizerEnabled: clampBool(
      raw.aiPromptOptimizerEnabled,
      d.aiPromptOptimizerEnabled
    ),
    aiIncludeLiveBlogContext: clampBool(
      raw.aiIncludeLiveBlogContext,
      d.aiIncludeLiveBlogContext
    ),
    aiIncludeLiveProjectsContext: clampBool(
      raw.aiIncludeLiveProjectsContext,
      d.aiIncludeLiveProjectsContext
    ),
    aiIncludeLiveShopContext: clampBool(
      raw.aiIncludeLiveShopContext,
      d.aiIncludeLiveShopContext
    ),
    aiAllowScientificQuestions: clampBool(
      raw.aiAllowScientificQuestions,
      d.aiAllowScientificQuestions
    ),
    aiRoutingMode: clampEnum(
      raw.aiRoutingMode,
      ['smart-split', 'vercel-only', 'render-first'] as const,
      d.aiRoutingMode
    ),
    aiModel: clampEnum(
      raw.aiModel,
      [
        'smart-orchestrator',
        'symphony-orchestrator',
        'autonomous-agent',
        'academic-writer',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-3.5-flash',
        'gemini-3.5-flash-lite',
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'nvidia/nemotron-3-ultra-550b-a55b',
        'nvidia/nemotron-3.5-super-vl-120b-a12b',
        'nvidia/nemotron-3.5-lightning-30b-a3b',
        'nvidia/nemotron-3.5-bolt-e4b',
        'moonshotai/kimi-k3.1-pro',
        'minimaxai/minimax-m3.1-flash',
        'z-ai/glm-5.3-flash',
        'perplexity-ai/pplx-decider-v1.3',
        'nvidia/nemotron-3.5-decision-8b',
        'kumo-tabular',
        'kumo-relational',
      ] as const,
      d.aiModel
    ),
    aiThinkingLevel: clampEnum(
      raw.aiThinkingLevel,
      ['minimal', 'low', 'medium', 'high'] as const,
      d.aiThinkingLevel
    ),
    aiAssistantNameFa: clampString(
      raw.aiAssistantNameFa,
      d.aiAssistantNameFa,
      SITE_SETTINGS_LIMITS.aiAssistantNameFa.min,
      SITE_SETTINGS_LIMITS.aiAssistantNameFa.max
    ),
    aiAssistantNameEn: clampString(
      raw.aiAssistantNameEn,
      d.aiAssistantNameEn,
      SITE_SETTINGS_LIMITS.aiAssistantNameEn.min,
      SITE_SETTINGS_LIMITS.aiAssistantNameEn.max
    ),
    aiWelcomeMessageFa: clampString(
      raw.aiWelcomeMessageFa,
      d.aiWelcomeMessageFa,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageFa.min,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageFa.max
    ),
    aiWelcomeMessageEn: clampString(
      raw.aiWelcomeMessageEn,
      d.aiWelcomeMessageEn,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageEn.min,
      SITE_SETTINGS_LIMITS.aiWelcomeMessageEn.max
    ),
    aiPlaceholderFa: clampString(
      raw.aiPlaceholderFa,
      d.aiPlaceholderFa,
      SITE_SETTINGS_LIMITS.aiPlaceholderFa.min,
      SITE_SETTINGS_LIMITS.aiPlaceholderFa.max
    ),
    aiPlaceholderEn: clampString(
      raw.aiPlaceholderEn,
      d.aiPlaceholderEn,
      SITE_SETTINGS_LIMITS.aiPlaceholderEn.min,
      SITE_SETTINGS_LIMITS.aiPlaceholderEn.max
    ),
    aiPersonaTone: clampEnum(
      raw.aiPersonaTone,
      ['scientific-mentor', 'friendly-guide', 'concise-engineer'] as const,
      d.aiPersonaTone
    ),
    aiReplyLanguage: clampEnum(
      raw.aiReplyLanguage,
      ['auto', 'fa', 'en'] as const,
      d.aiReplyLanguage
    ),
    aiResponseDetail: clampEnum(
      raw.aiResponseDetail,
      ['concise', 'balanced', 'detailed'] as const,
      d.aiResponseDetail
    ),
    aiSystemInstructionsFa: clampString(
      raw.aiSystemInstructionsFa,
      d.aiSystemInstructionsFa,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.min,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsFa.max
    ),
    aiSystemInstructionsEn: clampString(
      raw.aiSystemInstructionsEn,
      d.aiSystemInstructionsEn,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.min,
      SITE_SETTINGS_LIMITS.aiSystemInstructionsEn.max
    ),
    aiScientificScopeFa: clampString(
      raw.aiScientificScopeFa,
      d.aiScientificScopeFa,
      SITE_SETTINGS_LIMITS.aiScientificScopeFa.min,
      SITE_SETTINGS_LIMITS.aiScientificScopeFa.max
    ),
    aiScientificScopeEn: clampString(
      raw.aiScientificScopeEn,
      d.aiScientificScopeEn,
      SITE_SETTINGS_LIMITS.aiScientificScopeEn.min,
      SITE_SETTINGS_LIMITS.aiScientificScopeEn.max
    ),
    aiSiteOwnerContextFa: clampString(
      raw.aiSiteOwnerContextFa,
      d.aiSiteOwnerContextFa,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextFa.min,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextFa.max
    ),
    aiSiteOwnerContextEn: clampString(
      raw.aiSiteOwnerContextEn,
      d.aiSiteOwnerContextEn,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextEn.min,
      SITE_SETTINGS_LIMITS.aiSiteOwnerContextEn.max
    ),
    aiKnowledgeBase: clampString(
      raw.aiKnowledgeBase,
      d.aiKnowledgeBase,
      SITE_SETTINGS_LIMITS.aiKnowledgeBase.min,
      SITE_SETTINGS_LIMITS.aiKnowledgeBase.max
    ),
    aiBlockedTopics: clampString(
      raw.aiBlockedTopics,
      d.aiBlockedTopics,
      SITE_SETTINGS_LIMITS.aiBlockedTopics.min,
      SITE_SETTINGS_LIMITS.aiBlockedTopics.max
    ),
    aiQuickPromptsFa: clampString(
      raw.aiQuickPromptsFa,
      d.aiQuickPromptsFa,
      SITE_SETTINGS_LIMITS.aiQuickPromptsFa.min,
      SITE_SETTINGS_LIMITS.aiQuickPromptsFa.max
    ),
    aiQuickPromptsEn: clampString(
      raw.aiQuickPromptsEn,
      d.aiQuickPromptsEn,
      SITE_SETTINGS_LIMITS.aiQuickPromptsEn.min,
      SITE_SETTINGS_LIMITS.aiQuickPromptsEn.max
    ),
    aiMaxPromptLength: Math.round(
      clampNumber(
        raw.aiMaxPromptLength,
        d.aiMaxPromptLength,
        SITE_SETTINGS_LIMITS.aiMaxPromptLength.min,
        SITE_SETTINGS_LIMITS.aiMaxPromptLength.max
      )
    ),
    aiMaxHistoryTurns: Math.round(
      clampNumber(
        raw.aiMaxHistoryTurns,
        d.aiMaxHistoryTurns,
        SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.min,
        SITE_SETTINGS_LIMITS.aiMaxHistoryTurns.max
      )
    ),
    aiRateLimitPer5Min: Math.round(
      clampNumber(
        raw.aiRateLimitPer5Min,
        d.aiRateLimitPer5Min,
        SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.min,
        SITE_SETTINGS_LIMITS.aiRateLimitPer5Min.max
      )
    ),
    aiShowFloatingLauncher: clampBool(
      raw.aiShowFloatingLauncher,
      d.aiShowFloatingLauncher
    ),
    aiShowInNavbar: clampBool(raw.aiShowInNavbar, d.aiShowInNavbar),
    aiShowInBlogArticles: clampBool(
      raw.aiShowInBlogArticles,
      d.aiShowInBlogArticles
    ),
    aiWidgetPosition: clampEnum(
      raw.aiWidgetPosition,
      ['auto', 'left', 'right'] as const,
      d.aiWidgetPosition
    ),
    aiAccentColor: clampHexColor(raw.aiAccentColor, d.aiAccentColor),
    aiShowStarterPrompts: clampBool(
      raw.aiShowStarterPrompts,
      d.aiShowStarterPrompts
    ),
    aiShowIntentBadge: clampBool(raw.aiShowIntentBadge, d.aiShowIntentBadge),
    aiOrbitSpeedMultiplier: clampNumber(
      raw.aiOrbitSpeedMultiplier,
      d.aiOrbitSpeedMultiplier,
      SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.min,
      SITE_SETTINGS_LIMITS.aiOrbitSpeedMultiplier.max
    ),
    aiSolarStationTitleFa: clampString(
      raw.aiSolarStationTitleFa,
      d.aiSolarStationTitleFa,
      SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.min,
      SITE_SETTINGS_LIMITS.aiSolarStationTitleFa.max
    ),
  };
}

export function sanitizeSiteSettings(
  raw: Partial<SiteSettings> | Record<string, unknown>
): SiteSettings {
  const d = DEFAULT_SITE_SETTINGS;
  return {
    ...sanitizeProfileAndContactSettings(raw, d),
    ...sanitizeAppearanceAndShopSettings(raw, d),
    ...sanitizeAiSettings(raw, d),
  };
}
