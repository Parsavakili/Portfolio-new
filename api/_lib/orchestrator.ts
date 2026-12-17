/**
 * Multi-Mode AI Orchestrator Facade
 * (modularized under api/_lib/orchestrator/; inlined into api/index.ts via scripts/build-api.mjs).
 */

export type {
  MultiModeOrchestratorResult,
  OrchestratorGeminiRunner,
  SymphonyConductorPlan,
  SymphonySpecialistAssignment,
} from './orchestrator/types';

export {
  buildDeterministicSymphonyPlan,
  buildSymphonySynthesisPrompt,
  getInitialSymphonyTimeline,
} from './orchestrator/symphonyPlanning';

export { runSymphonyOrchestrator } from './orchestrator/symphonyRunner';

export {
  buildDeterministicAgentPlan,
  normalizeAgentChecklistPlan,
} from './orchestrator/agentPlanning';

export { runAutonomousAgentOrchestrator } from './orchestrator/agentRunner';

export {
  buildAcademicPaperSystemPrompt,
  getInitialAcademicSections,
  runAcademicPaperOrchestrator,
} from './orchestrator/academicWriter';
