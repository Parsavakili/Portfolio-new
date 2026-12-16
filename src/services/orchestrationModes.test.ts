import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACADEMIC_FORMAT_OPTIONS,
  FEATURED_ORCHESTRATION_MODES,
  convertPaperMarkdownToLatex,
  getOrchestrationModeUiMeta,
} from './orchestrationModes';
import {
  ACADEMIC_WRITER_MODEL_ID,
  AUTONOMOUS_AGENT_MODEL_ID,
  CHAT_MODEL_CATALOG,
  SMART_ORCHESTRATOR_MODEL_ID,
  SYMPHONY_ORCHESTRATOR_MODEL_ID,
  isAcademicWriterModel,
  isAnyOrchestrationMode,
  isAutonomousAgentModel,
  isSymphonyOrchestratorModel,
} from './modelConfig';

test('orchestration mode predicates and featured UI metadata cover all 4 modes cleanly', () => {
  assert.equal(CHAT_MODEL_CATALOG[0].id, SMART_ORCHESTRATOR_MODEL_ID);

  assert.equal(isAnyOrchestrationMode(SMART_ORCHESTRATOR_MODEL_ID), true);
  assert.equal(isAnyOrchestrationMode(SYMPHONY_ORCHESTRATOR_MODEL_ID), true);
  assert.equal(isAnyOrchestrationMode(AUTONOMOUS_AGENT_MODEL_ID), true);
  assert.equal(isAnyOrchestrationMode(ACADEMIC_WRITER_MODEL_ID), true);
  assert.equal(isAnyOrchestrationMode('gemini-3.5-flash'), false);

  assert.equal(isSymphonyOrchestratorModel(SYMPHONY_ORCHESTRATOR_MODEL_ID), true);
  assert.equal(isAutonomousAgentModel(AUTONOMOUS_AGENT_MODEL_ID), true);
  assert.equal(isAcademicWriterModel(ACADEMIC_WRITER_MODEL_ID), true);

  assert.equal(FEATURED_ORCHESTRATION_MODES.length, 4);
  for (const mode of FEATURED_ORCHESTRATION_MODES) {
    assert.ok(mode.titleEn.length > 0);
    assert.ok(mode.titleFa.length > 0);
    assert.ok(mode.glowClass.includes('shadow-'));
    assert.equal(getOrchestrationModeUiMeta(mode.id)?.id, mode.id);
  }
  assert.equal(getOrchestrationModeUiMeta('unknown-model'), null);
  assert.equal(ACADEMIC_FORMAT_OPTIONS.length, 4);
});

test('convertPaperMarkdownToLatex outputs IEEEtran / article LaTeX and protects inline/display math underscores', () => {
  const samplePaper = [
    '# Quantum-Safe Routing via Mixed-Integer Optimization',
    '',
    '## Abstract',
    'We optimize latency_bound and routing cost with $x_1 + x_2 \\le C_{max}$ under noisy_channels.',
    '',
    '## 1. Introduction',
    'Modern networks require **deterministic** bounds and *low* jitter using `cuopt_solver`.',
    '',
    '## 3. Methodology',
    '$$',
    '\\min_{x_i} \\sum_{i=1}^{N} c_i x_i + \\lambda_k \\cdot y_k',
    '$$',
    '- Constraint one: capacity_limit <= 100%',
    '- Constraint two: verify $alpha_t$ convergence',
    '',
    '## References',
    '[1] Author A, Optimization Systems, 2025.',
  ].join('\n');

  const ieeeTex = convertPaperMarkdownToLatex(samplePaper, {
    format: 'ieee',
    language: 'en',
  });

  assert.ok(ieeeTex.includes('\\documentclass[conference]{IEEEtran}'));
  assert.ok(
    ieeeTex.includes('\\title{Quantum-Safe Routing via Mixed-Integer Optimization}')
  );
  assert.ok(ieeeTex.includes('\\begin{abstract}'));
  assert.ok(ieeeTex.includes('\\end{abstract}'));
  assert.ok(ieeeTex.includes('\\section{Introduction}'));
  assert.ok(ieeeTex.includes('\\section{Methodology}'));
  assert.ok(ieeeTex.includes('\\section{References}'));

  // Prose underscores & % must be escaped, while inline and display math underscores must remain raw
  assert.ok(ieeeTex.includes('latency\\_bound'));
  assert.ok(ieeeTex.includes('noisy\\_channels'));
  assert.ok(ieeeTex.includes('capacity\\_limit'));
  assert.ok(ieeeTex.includes('100\\%'));
  assert.ok(ieeeTex.includes('$x_1 + x_2 \\le C_{max}$'));
  assert.ok(ieeeTex.includes('$alpha_t$'));
  assert.ok(
    ieeeTex.includes('\\[\n\\min_{x_i} \\sum_{i=1}^{N} c_i x_i + \\lambda_k \\cdot y_k\n\\]')
  );
  assert.ok(ieeeTex.includes('\\textbf{deterministic}'));
  assert.ok(ieeeTex.includes('\\textit{low}'));
  assert.ok(ieeeTex.includes('\\texttt{cuopt\\_solver}'));

  const natureTex = convertPaperMarkdownToLatex(samplePaper, {
    format: 'nature',
    language: 'en',
  });
  assert.ok(natureTex.includes('\\documentclass[11pt,a4paper]{article}'));
});
