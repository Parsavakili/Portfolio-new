import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_FAST_CHAT_MODEL_ID } from '../../services/modelConfig';
import { extensionStore } from '../../services/extensions/extensionStore';
import { buildSystemPrompt } from '../../skills/systemPromptComposer';
import { buildOptimizedPromptPackage } from '../../../api/_lib/aiPromptOptimizer';
import { buildStage2DirectivesAndSystem } from '../../../api/_lib/ai/chatStage2Prep';
import {
  AI_PREFS_VERSION,
  AI_PREFS_VERSION_KEY,
  AI_SELECTED_MODEL_STORAGE_KEY,
  AUTO_DISCIPLINES_STORAGE_KEY,
  DEFAULT_AI_EXTENSION_PREFS,
  DEFAULT_AI_WIDGET_PREFS,
  EXTENSION_PREFS_STORAGE_KEY,
  migrateLegacyAiPrefs,
  resetAiToolPreferences,
  type StorageLike,
} from './defaultPrefs';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

describe('Phase 1 AI Assistant Clean Defaults & Startup Lean Path', () => {
  it('enforces zero-extras default preferences across widget, extensionStore, and auto-disciplines', () => {
    assert.equal(DEFAULT_AI_WIDGET_PREFS.selectedModel, DEFAULT_FAST_CHAT_MODEL_ID);
    assert.equal(DEFAULT_AI_WIDGET_PREFS.webScrapeEnabled, false);
    assert.equal(DEFAULT_AI_WIDGET_PREFS.artifactModeEnabled, false);
    assert.equal(DEFAULT_AI_WIDGET_PREFS.documentFormat, null);
    assert.equal(DEFAULT_AI_WIDGET_PREFS.autoDisciplinesEnabled, false);
    assert.equal(DEFAULT_AI_WIDGET_PREFS.inspectRefinedPrompt, false);

    assert.equal(DEFAULT_AI_EXTENSION_PREFS.citationVerifierEnabled, false);
    assert.equal(DEFAULT_AI_EXTENSION_PREFS.tutorModeEnabled, false);
    assert.equal(DEFAULT_AI_EXTENSION_PREFS.practiceModeEnabled, false);
    assert.equal(DEFAULT_AI_EXTENSION_PREFS.activeAssistantId, null);

    const extPrefs = extensionStore.getPreferences();
    assert.equal(extPrefs.citationVerifierEnabled, false);

    const composedWithoutOptIn = buildSystemPrompt({
      userTier: 'regular',
      language: 'en',
      promptText: 'Debug my React render loop and git merge conflict',
    });
    assert.ok(!composedWithoutOptIn.includes('[Layer 5: Conditional Engineering Disciplines]'));
  });

  it('migrates legacy heavy toggles to clean fast defaults once while preserving sessions and BYOK keys', () => {
    const storage = createMemoryStorage({
      [AUTO_DISCIPLINES_STORAGE_KEY]: 'true',
      [AI_SELECTED_MODEL_STORAGE_KEY]: 'smart-orchestrator',
      [EXTENSION_PREFS_STORAGE_KEY]: JSON.stringify({
        activeAssistantId: 'legacy-helper',
        tutorModeEnabled: true,
        practiceModeEnabled: true,
        citationVerifierEnabled: true,
        activeWorkspaceId: 'ws-1',
      }),
      pv_ai_sessions_user1: '[{"id":"s1","messages":[]}]',
      pv_byok_config_v1: '{"enabled":true,"provider":"gemini","apiKey":"AIzaSyTest12345"}',
    });

    const firstPass = migrateLegacyAiPrefs(storage);
    assert.equal(firstPass.migrated, true);
    assert.equal(firstPass.version, AI_PREFS_VERSION);

    const afterFirst = storage.dump();
    assert.equal(afterFirst[AI_PREFS_VERSION_KEY], String(AI_PREFS_VERSION));
    assert.equal(afterFirst[AUTO_DISCIPLINES_STORAGE_KEY], 'false');
    assert.equal(afterFirst[AI_SELECTED_MODEL_STORAGE_KEY], DEFAULT_FAST_CHAT_MODEL_ID);
    assert.deepEqual(
      JSON.parse(afterFirst[EXTENSION_PREFS_STORAGE_KEY]),
      DEFAULT_AI_EXTENSION_PREFS
    );
    assert.equal(afterFirst.pv_ai_sessions_user1, '[{"id":"s1","messages":[]}]');
    assert.equal(
      afterFirst.pv_byok_config_v1,
      '{"enabled":true,"provider":"gemini","apiKey":"AIzaSyTest12345"}'
    );

    // Subsequent user changes stay untouched once version >= 1
    storage.setItem(AI_SELECTED_MODEL_STORAGE_KEY, 'nvidia/nemotron-3.5-lightning-30b-a3b');
    const secondPass = migrateLegacyAiPrefs(storage);
    assert.equal(secondPass.migrated, false);
    assert.equal(
      storage.getItem(AI_SELECTED_MODEL_STORAGE_KEY),
      'nvidia/nemotron-3.5-lightning-30b-a3b'
    );

    resetAiToolPreferences(storage);
    assert.equal(storage.getItem(AI_SELECTED_MODEL_STORAGE_KEY), DEFAULT_FAST_CHAT_MODEL_ID);
    assert.equal(storage.getItem(AUTO_DISCIPLINES_STORAGE_KEY), 'false');
  });

  it('keeps backend lean fast-path prompts concise and free of bloated GFM/LaTeX/cuOpt dumps', () => {
    const pkg = buildOptimizedPromptPackage({
      rawPrompt: 'Hello, explain Ohm law simply.',
      requestedLanguage: 'en',
      leanFastPath: true,
    });

    assert.ok(!pkg.systemInstruction.includes('Markdown Formatting Rules:'));
    assert.ok(!pkg.systemInstruction.includes('Code Generation Rules:'));
    assert.ok(!pkg.systemInstruction.includes('Scientific & Engineering Guidance:'));
    assert.ok(pkg.systemInstruction.includes('Identity:'));
    assert.ok(pkg.systemInstruction.includes('Safety & Grounding Rules:'));

    const stage2 = buildStage2DirectivesAndSystem({
      rawPrompt: 'Hello, explain Ohm law simply.',
      refinedResult: {
        needsRefinement: false,
        compiledPrompt: 'Hello, explain Ohm law simply.',
        assignedPersona: 'Physics Tutor',
        clarifyingQuestion: null,
        promptSpec: null,
        mode: 'bypass',
        latencyMs: 1,
        compilerModel: 'none',
      },
      activeScrapeMode: 'none',
      targetLanguage: 'en',
      optimizedSystemInstruction: pkg.systemInstruction,
      artifactModeEnabled: false,
      explicitDocumentFormat: null,
      cuoptSkillsInput: [],
      leanFastPath: true,
    });

    assert.equal(stage2.artifactDecision.enabled, false);
    assert.equal(stage2.activeCuoptSkills.length, 0);
    assert.equal(stage2.documentIntent.enabled, false);
    assert.ok(!stage2.systemInstructionWithDate.includes('Format mathematical formulas'));
    assert.ok(!stage2.systemInstructionWithDate.includes('[Assigned Specialist Persona'));
  });

  it('removes dead mock modals/cuOpt tab from Tools UI and eliminates nested <form> in SpiderCrawlPanel', () => {
    const toolsMenuPath = path.resolve(
      process.cwd(),
      'src/components/ai-assistant/ToolsControlMenuContent.tsx'
    );
    const toolsMenuSrc = fs.readFileSync(toolsMenuPath, 'utf8');
    assert.ok(toolsMenuSrc.includes("'tools'") && toolsMenuSrc.includes("'settings'"));
    assert.ok(!toolsMenuSrc.includes("'skills'"));
    for (const forbidden of [
      'cuOpt',
      'SkillStoreModal',
      'OAuthConnectors',
      'AccountModal',
      'HelpCenterModal',
      'Citations',
    ]) {
      assert.ok(
        !toolsMenuSrc.includes(forbidden),
        `Expected ToolsControlMenuContent.tsx not to include ${forbidden}`
      );
    }

    const spiderPanelPath = path.resolve(
      process.cwd(),
      'src/components/chat/SpiderCrawlPanel.tsx'
    );
    const spiderPanelSrc = fs.readFileSync(spiderPanelPath, 'utf8');
    assert.ok(!/<form\b/i.test(spiderPanelSrc), 'SpiderCrawlPanel must not render nested <form>');
  });
});
