import {
  DEFAULT_FAST_CHAT_MODEL_ID,
  isAnyOrchestrationMode,
} from '../../services/modelConfig';
import type { ExtensionPreferences } from '../../services/extensions/extensionStore';
import type { AgenticDocumentFormat } from '../../utils/export/sharedTemplate';
import { FRONTEND_LLAMA_EXCLUDE_RE } from '../../features/modelCatalog/types';

export const AI_PREFS_VERSION = 1;
export const AI_PREFS_VERSION_KEY = 'pv_ai_prefs_version';
export const AI_SELECTED_MODEL_STORAGE_KEY = 'pv_ai_selected_model_v2';
export const AUTO_DISCIPLINES_STORAGE_KEY = 'parsa_auto_disciplines_enabled';
export const EXTENSION_PREFS_STORAGE_KEY = 'parsa_extension_prefs_v1';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const DEFAULT_AI_EXTENSION_PREFS: ExtensionPreferences = {
  activeAssistantId: null,
  tutorModeEnabled: false,
  practiceModeEnabled: false,
  citationVerifierEnabled: false,
  activeWorkspaceId: null,
};

export interface AiWidgetToolPrefs {
  selectedModel: string;
  webScrapeEnabled: boolean;
  artifactModeEnabled: boolean;
  documentFormat: AgenticDocumentFormat | null;
  autoDisciplinesEnabled: boolean;
  inspectRefinedPrompt: boolean;
}

export const DEFAULT_AI_WIDGET_PREFS: AiWidgetToolPrefs = {
  selectedModel: DEFAULT_FAST_CHAT_MODEL_ID,
  webScrapeEnabled: false,
  artifactModeEnabled: false,
  documentFormat: null,
  autoDisciplinesEnabled: false,
  inspectRefinedPrompt: false,
};

function getBrowserStorage(customStorage?: StorageLike | null): StorageLike | null {
  if (customStorage !== undefined) return customStorage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * One-time versioned migration resetting stale heavy toggles and orchestration defaults
 * while leaving saved conversation histories (pv_ai_sessions*) and BYOK keys (pv_byok*) intact.
 */
export function migrateLegacyAiPrefs(
  customStorage?: StorageLike | null
): { migrated: boolean; version: number } {
  const storage = getBrowserStorage(customStorage);
  if (!storage) {
    return { migrated: false, version: AI_PREFS_VERSION };
  }

  try {
    const currentVersion = Number(storage.getItem(AI_PREFS_VERSION_KEY) || '0');
    if (Number.isFinite(currentVersion) && currentVersion >= AI_PREFS_VERSION) {
      return { migrated: false, version: currentVersion };
    }

    storage.setItem(AUTO_DISCIPLINES_STORAGE_KEY, 'false');
    storage.setItem(
      EXTENSION_PREFS_STORAGE_KEY,
      JSON.stringify(DEFAULT_AI_EXTENSION_PREFS)
    );

    const savedModel = storage.getItem(AI_SELECTED_MODEL_STORAGE_KEY);
    if (
      !savedModel ||
      isAnyOrchestrationMode(savedModel) ||
      FRONTEND_LLAMA_EXCLUDE_RE.test(savedModel)
    ) {
      storage.setItem(AI_SELECTED_MODEL_STORAGE_KEY, DEFAULT_FAST_CHAT_MODEL_ID);
    }

    storage.setItem(AI_PREFS_VERSION_KEY, String(AI_PREFS_VERSION));
    return { migrated: true, version: AI_PREFS_VERSION };
  } catch {
    return { migrated: false, version: AI_PREFS_VERSION };
  }
}

export function resetAiToolPreferences(customStorage?: StorageLike | null): void {
  const storage = getBrowserStorage(customStorage);
  if (!storage) return;
  try {
    storage.setItem(AUTO_DISCIPLINES_STORAGE_KEY, 'false');
    storage.setItem(
      EXTENSION_PREFS_STORAGE_KEY,
      JSON.stringify(DEFAULT_AI_EXTENSION_PREFS)
    );
    storage.setItem(AI_SELECTED_MODEL_STORAGE_KEY, DEFAULT_FAST_CHAT_MODEL_ID);
    storage.setItem(AI_PREFS_VERSION_KEY, String(AI_PREFS_VERSION));
  } catch {
    // Ignore storage write errors
  }
}
