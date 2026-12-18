import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHAT_MODEL_CATALOG,
  DEFAULT_FAST_CHAT_MODEL_ID as FRONTEND_DEFAULT_FAST_MODEL_ID,
  DIRECT_MODEL_BINDINGS as FRONTEND_DIRECT_MODEL_BINDINGS,
  MAIN_MODEL_CHAIN,
  NVIDIA_MODEL_IDS,
  SMART_ORCHESTRATOR_MODEL_ID,
  isAnyOrchestrationMode,
  isNvidiaModel,
  isSmartOrchestratorModel,
} from '../../src/services/modelConfig';
import {
  DEFAULT_FAST_CHAT_MODEL_ID as BACKEND_DEFAULT_FAST_MODEL_ID,
  DIRECT_MODEL_BINDINGS as BACKEND_DIRECT_MODEL_BINDINGS,
} from './modelConfig';
import { resolveModelDisplayMeta } from '../../src/components/ai-assistant/dialogLayout';
import { buildOptimizedPromptPackage } from './aiPromptOptimizer';
import {
  buildNvidiaChatRequestPayload,
  buildNvidiaDecisionRequestPayload,
  buildNvidiaStructuredDataPayload,
  convertGeminiContentsToOpenAiMessages,
  formatNvidiaDecisionMarkdown,
  formatNvidiaStructuredDataMarkdown,
  getNvidiaEndpointForModel,
  mapThinkingLevelToReasoningEffort,
  nvidiaModelSupportsVision,
  parseNvidiaSseLine,
  parseAttachedTableData,
  repairDecisionJson,
  sanitizeNvidiaErrorReason,
} from './nvidiaNemotron';
import {
  buildAggregatorSynthesisPrompt,
  planSmartOrchestration,
} from './smartOrchestrator';

test('NVIDIA_MODEL_IDS, SMART_ORCHESTRATOR_MODEL_ID, and MAIN_MODEL_CHAIN are configured cleanly', () => {
  assert.deepEqual(MAIN_MODEL_CHAIN, [
    'gemini-3.5-flash',
    'gemini-3.5-flash-preview',
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
  ]);
  assert.equal(SMART_ORCHESTRATOR_MODEL_ID, 'smart-orchestrator');
  assert.equal(isSmartOrchestratorModel('smart-orchestrator'), true);
  assert.equal(isSmartOrchestratorModel('gemini-3.5-flash'), false);

  assert.equal(NVIDIA_MODEL_IDS.length, 11);
  for (const id of NVIDIA_MODEL_IDS) {
    assert.equal(isNvidiaModel(id), true, `Expected isNvidiaModel(${id}) to be true`);
  }
  assert.equal(isNvidiaModel('gemini-3.5-flash'), false);
  assert.equal(isNvidiaModel('smart-orchestrator'), false);

  assert.equal(FRONTEND_DEFAULT_FAST_MODEL_ID, 'nvidia/nemotron-3.5-bolt-e4b');
  assert.equal(BACKEND_DEFAULT_FAST_MODEL_ID, 'nvidia/nemotron-3.5-bolt-e4b');
  assert.equal(isAnyOrchestrationMode(FRONTEND_DEFAULT_FAST_MODEL_ID), false);
  assert.equal(isSmartOrchestratorModel(FRONTEND_DEFAULT_FAST_MODEL_ID), false);

  const catalogIds = CHAT_MODEL_CATALOG.map((m) => m.id);
  assert.equal(catalogIds[0], 'smart-orchestrator');
  for (const id of NVIDIA_MODEL_IDS) {
    assert.ok(catalogIds.includes(id), `Expected catalog to include ${id}`);
  }
});

test('all 16 direct model bindings are synchronized and isolate the two GLM entries', () => {
  assert.equal(Object.keys(FRONTEND_DIRECT_MODEL_BINDINGS).length, 16);
  assert.equal(BACKEND_DIRECT_MODEL_BINDINGS.length, 16);
  for (const binding of BACKEND_DIRECT_MODEL_BINDINGS) {
    const front = FRONTEND_DIRECT_MODEL_BINDINGS[binding.internalModelId];
    assert.ok(front, `frontend binding missing ${binding.internalModelId}`);
    assert.equal(front.endpoint, binding.endpoint);
    assert.equal(front.upstreamModelId, binding.upstreamModelId);
    assert.equal(front.apiKeyEnvVar, binding.apiKeyEnvVar);
    assert.equal(front.apiKeySlot, binding.apiKeySlot);
  }
  const orcaGlm = BACKEND_DIRECT_MODEL_BINDINGS.find((entry) => entry.internalModelId === 'z-ai/glm-5.3-flash-free');
  const nimGlm = BACKEND_DIRECT_MODEL_BINDINGS.find((entry) => entry.internalModelId === 'z-ai/glm-5.3-flash');
  assert.ok(orcaGlm && nimGlm);
  assert.notEqual(orcaGlm.apiKeySlot, nimGlm.apiKeySlot);
  assert.notEqual(orcaGlm.endpoint, nimGlm.endpoint);
  assert.equal(orcaGlm.apiKeyEnvVar, 'ORCAROUTER_API_KEY');
  assert.match(nimGlm.apiKeyEnvVar, /NVIDIA_API_KEY/);
});

test('getNvidiaEndpointForModel maps all 11 NVIDIA NIM models to exact endpoints', () => {
  const chatModels = [
    'nvidia/nemotron-3.5-super-vl-120b-a12b',
    'nvidia/nemotron-3-ultra-550b-a55b',
    'nvidia/nemotron-3.5-lightning-30b-a3b',
    'nvidia/nemotron-3.5-bolt-e4b',
    'moonshotai/kimi-k3.1-pro',
    'minimaxai/minimax-m3.1-flash',
    'z-ai/glm-5.3-flash',
  ] as const;

  for (const m of chatModels) {
    assert.equal(
      getNvidiaEndpointForModel(m),
      'https://integrate.api.nvidia.com/v1/chat/completions'
    );
  }

  assert.equal(
    getNvidiaEndpointForModel('perplexity-ai/pplx-decider-v1.3'),
    'https://integrate.api.nvidia.com/v1/decisions'
  );
  assert.equal(
    getNvidiaEndpointForModel('nvidia/nemotron-3.5-decision-8b'),
    'https://integrate.api.nvidia.com/v1/systemone'
  );
  assert.equal(
    getNvidiaEndpointForModel('kumo-tabular'),
    'https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-tabular/predictions'
  );
  assert.equal(
    getNvidiaEndpointForModel('kumo-relational'),
    'https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-relational/predictions'
  );
});

test('nvidiaModelSupportsVision accurately flags multimodal NVIDIA models', () => {
  assert.equal(nvidiaModelSupportsVision('nvidia/nemotron-3.5-super-vl-120b-a12b'), true);
  assert.equal(nvidiaModelSupportsVision('moonshotai/kimi-k3.1-pro'), true);
  assert.equal(nvidiaModelSupportsVision('minimaxai/minimax-m3.1-flash'), true);
  assert.equal(nvidiaModelSupportsVision('nvidia/nemotron-3-ultra-550b-a55b'), false);
  assert.equal(nvidiaModelSupportsVision('z-ai/glm-5.3-flash'), false);
});

test('buildNvidiaChatRequestPayload configures Nemotron Super VL, Bolt E4B, Ultra 550B, Lightning 30B, MiniMax M3.1, GLM 5.3, and Kimi K3.1', () => {
  const vlPayload = buildNvidiaChatRequestPayload({
    model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    systemInstruction: 'You are an expert.',
    stream: true,
    contents: [
      { role: 'user', parts: [{ text: 'Hello' }] },
      { role: 'model', parts: [{ text: 'Hi!' }] },
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: 'image/jpeg', data: 'AQID' } },
          { text: 'What is in this image?' },
        ],
      },
    ],
  });
  assert.equal(vlPayload.model, 'nvidia/nemotron-3.5-super-vl-120b-a12b');
  assert.equal(vlPayload.temperature, 1);
  assert.equal(vlPayload.top_p, 0.95);
  assert.equal(vlPayload.max_tokens, 16384);
  assert.equal(vlPayload.seed, 42);
  assert.equal(vlPayload.parallel_tool_calls, true);
  assert.deepEqual(vlPayload.chat_template_kwargs, { enable_thinking: true });
  const vlMsgs = vlPayload.messages as Array<{ role: string; content: unknown }>;
  assert.deepEqual(vlMsgs[3].content, [
    { type: 'text', text: 'What is in this image?' },
    { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AQID' } },
  ]);

  const boltPayload = buildNvidiaChatRequestPayload({
    model: 'nvidia/nemotron-3.5-bolt-e4b',
    systemInstruction: '',
    stream: true,
    contents: [{ role: 'user', parts: [{ text: 'Which number is larger, 9.11 or 9.8?' }] }],
  });
  assert.equal(boltPayload.max_tokens, 1024);
  assert.equal(boltPayload.seed, 42);
  assert.equal(boltPayload.parallel_tool_calls, true);
  assert.deepEqual(boltPayload.chat_template_kwargs, { enable_thinking: true });

  const ultraPayload = buildNvidiaChatRequestPayload({
    model: 'nvidia/nemotron-3-ultra-550b-a55b',
    systemInstruction: '',
    stream: true,
    contents: [{ role: 'user', parts: [{ text: 'Derive Kalman gain' }] }],
  });
  assert.equal(ultraPayload.temperature, 1);
  assert.equal(ultraPayload.top_p, 0.95);
  assert.equal(ultraPayload.max_tokens, 16384);
  assert.deepEqual(ultraPayload.chat_template_kwargs, { enable_thinking: true });

  const lightningPayload = buildNvidiaChatRequestPayload({
    model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    systemInstruction: '',
    stream: true,
    contents: [{ role: 'user', parts: [{ text: 'Optimize CAN filter' }] }],
  });
  assert.equal(lightningPayload.max_tokens, 16384);
  assert.equal(lightningPayload.reasoning_budget, 16384);
  assert.deepEqual(lightningPayload.chat_template_kwargs, { enable_thinking: true });

  const minimaxPayload = buildNvidiaChatRequestPayload({
    model: 'minimaxai/minimax-m3.1-flash',
    systemInstruction: '',
    stream: true,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { mimeType: 'image/png', data: 'ABCD' } },
          { text: 'Describe sign' },
        ],
      },
    ],
  });
  assert.equal(minimaxPayload.max_tokens, 16384);
  assert.equal(minimaxPayload.seed, 0);
  assert.equal(minimaxPayload.temperature, 1);
  assert.equal(minimaxPayload.top_p, 0.95);
  const mmMsgs = minimaxPayload.messages as Array<{ role: string; content: unknown }>;
  assert.ok(Array.isArray(mmMsgs[0].content));

  const glmPayload = buildNvidiaChatRequestPayload({
    model: 'z-ai/glm-5.3-flash',
    systemInstruction: '',
    stream: true,
    contents: [{ role: 'user', parts: [{ text: 'Hello GLM' }] }],
  });
  assert.equal(glmPayload.max_tokens, 1024);
  assert.equal(glmPayload.temperature, 0.5);
  assert.equal(glmPayload.top_p, 1);
  assert.equal(glmPayload.frequency_penalty, 0);
  assert.equal(glmPayload.presence_penalty, 0);
  assert.equal(glmPayload.seed, 0);

  assert.equal(mapThinkingLevelToReasoningEffort('minimal'), 'low');
  assert.equal(mapThinkingLevelToReasoningEffort('medium'), 'medium');
  assert.equal(mapThinkingLevelToReasoningEffort('high'), 'high');
  const kimiPayload = buildNvidiaChatRequestPayload({
    model: 'moonshotai/kimi-k3.1-pro',
    systemInstruction: 'Sys prompt',
    stream: false,
    thinkingLevel: 'minimal',
    contents: [{ role: 'user', parts: [{ text: 'Analyze circuit' }] }],
  });
  assert.equal(kimiPayload.max_tokens, 16384);
  assert.equal(kimiPayload.seed, 0);
  assert.equal(kimiPayload.reasoning_effort, 'low');
});

test('buildNvidiaDecisionRequestPayload preserves explicit {state, questions} JSON or converts natural language prompts', () => {
  const rawJson = JSON.stringify({
    state: 'Proposed tool call: delete_rows(table="customers")',
    questions: {
      safe_to_run: {
        type: 'noul',
        instructions: 'Is this safe?',
        criteria: { true: 'Safe', false: 'Unsafe' },
      },
    },
  });

  const direct = buildNvidiaDecisionRequestPayload({
    model: 'perplexity-ai/pplx-decider-v1.3',
    rawPrompt: rawJson,
  });
  assert.equal(direct.model, 'perplexity-ai/pplx-decider-v1.3');
  assert.equal(direct.state, 'Proposed tool call: delete_rows(table="customers")');
  assert.ok('safe_to_run' in direct.questions);

  const nl = buildNvidiaDecisionRequestPayload({
    model: 'nvidia/nemotron-3.5-decision-8b',
    rawPrompt: 'Should we overwrite the approved report without backup?',
    contextText: 'Previous turn: preparing quarterly report',
  });
  assert.equal(nl.model, 'nvidia/nemotron-3.5-decision-8b');
  assert.match(nl.state, /Previous turn: preparing quarterly report/);
  assert.equal(nl.questions.safe_to_run.type, 'noul');
});

test('decision JSON repair handles fenced output, smart quotes, and trailing commas safely', () => {
  const repaired = repairDecisionJson('```json\n{ state: “approve?”, questions: { safe_to_run: { type: "noul", }, }, }\n```');
  assert.equal(repaired?.state, 'approve?');
  assert.equal(repairDecisionJson('not JSON at all'), null);
});

test('Kumo deterministically parses CSV, JSON records, and Markdown tables', () => {
  const csvPayload = buildNvidiaStructuredDataPayload({
    model: 'kumo-tabular',
    rawPrompt: 'Predict churn using this attached CSV:\nage,visits,churn\n25,10,no\n40,2,yes',
  });
  assert.equal(csvPayload?.model, 'kumo-tabular');
  assert.deepEqual((csvPayload?.predict as { instance_table: { rows: unknown[][] } }).instance_table.rows, [[40, 2, 'yes']]);
  const jsonTable = parseAttachedTableData('[{"age":20,"score":1.2},{"age":30,"score":2.4}]');
  assert.deepEqual(jsonTable?.columns, ['age', 'score']);
  const markdown = parseAttachedTableData('| age | churn |\n| --- | --- |\n| 25 | no |\n| 40 | yes |');
  assert.equal(markdown?.rows.length, 2);
  const tabPayload = buildNvidiaStructuredDataPayload({
    model: 'kumo-tabular',
    rawPrompt: 'feature_a,feature_b,target\n1,10,0\n2,20,1\n3,30,0\n4,40,1',
  });
  assert.ok(tabPayload);
  const schemaCols = Object.keys((tabPayload.schema as { instance_table: { columns: Record<string, unknown> } }).instance_table.columns);
  const contextCols = (tabPayload.context as { instance_table: { columns: string[] } }).instance_table.columns;
  assert.deepEqual(schemaCols, contextCols);

  const KUMO_DTYPE_WHITELIST = new Set(['bool', 'float32', 'float64', 'int32', 'int64', 'string', 'stringlist', 'timestamp[us]']);
  const relPayload = buildNvidiaStructuredDataPayload({
    model: 'kumo-relational',
    rawPrompt: 'timestamp,device_id,value\n2025-01-01,dev_a,100\n2025-01-02,dev_a,105\n2025-01-03,dev_b,90',
  });
  assert.ok(relPayload);
  const relSchema = relPayload.schema as {
    instance_table: { columns: Record<string, { dtype: string }>; primary_key: string };
    related_tables: Record<string, { columns: Record<string, { dtype: string }>; primary_key: string }>;
    relationships: Array<Record<string, unknown>>;
  };
  assert.equal(relSchema.instance_table.primary_key, 'instance_id');
  assert.ok('instance_id' in relSchema.instance_table.columns);
  const relSchemaCols = Object.keys(relSchema.instance_table.columns);
  const instanceContext = (relPayload.context as { instance_table: { columns: string[]; rows: unknown[][] } }).instance_table;
  const instancePredict = (relPayload.predict as { instance_table: { columns: string[]; rows: unknown[][] } }).instance_table;
  assert.deepEqual(relSchemaCols, instanceContext.columns);
  assert.deepEqual(relSchemaCols, instancePredict.columns);
  assert.ok(instanceContext.columns.includes('instance_id'));
  assert.ok(instancePredict.columns.includes('instance_id'));
  const instanceIdColIdx = instanceContext.columns.indexOf('instance_id');
  const contextInstanceIds = instanceContext.rows.map((row) => row[instanceIdColIdx]);
  const predictInstanceIds = instancePredict.rows.map((row) => row[instanceIdColIdx]);
  const allInstanceIds = [...contextInstanceIds, ...predictInstanceIds];
  assert.equal(new Set(contextInstanceIds).size, contextInstanceIds.length);
  assert.equal(new Set(allInstanceIds).size, allInstanceIds.length);
  assert.ok(instanceContext.rows.length >= 6);
  for (const colMeta of Object.values(relSchema.instance_table.columns)) {
    assert.ok(KUMO_DTYPE_WHITELIST.has(colMeta.dtype), `Unexpected instance_table dtype: ${colMeta.dtype}`);
  }
  assert.ok(Object.keys(relSchema.related_tables).length > 0);
  const relationships = relSchema.relationships;
  assert.equal(relationships.length, 1);
  assert.equal(relationships[0].source_table, 'instance_table');
  assert.deepEqual(Object.keys(relationships[0]).sort(), ['source_columns', 'source_table', 'target_columns', 'target_table'].sort());

  const targetTable = String(relationships[0].target_table);
  assert.ok(targetTable in relSchema.related_tables);
  const taskEntityTables = (relPayload.task as { entity_table_names?: string[] }).entity_table_names;
  assert.deepEqual(taskEntityTables, [targetTable]);

  const relatedTableSchema = relSchema.related_tables[targetTable];
  for (const colMeta of Object.values(relatedTableSchema.columns)) {
    assert.ok(KUMO_DTYPE_WHITELIST.has(colMeta.dtype), `Unexpected related_table dtype: ${colMeta.dtype}`);
  }
  const pkCol = relatedTableSchema.primary_key;
  assert.equal(pkCol, String((relationships[0].target_columns as string[])[0]));
  const fkCol = String((relationships[0].source_columns as string[])[0]);
  assert.equal(relSchema.instance_table.columns[fkCol].dtype, relatedTableSchema.columns[pkCol].dtype);

  const relatedContext = (relPayload.context as { related_tables: Record<string, { columns: string[]; rows: unknown[][] }> }).related_tables[targetTable];
  assert.ok(relatedContext);
  assert.ok(relatedContext.rows.length >= 3);
  const pkColIdx = relatedContext.columns.indexOf(pkCol);
  const pkValues = relatedContext.rows.map((row) => row[pkColIdx]);
  const uniquePkValues = new Set(pkValues);
  assert.equal(uniquePkValues.size, pkValues.length);

  const fkColIdx = instanceContext.columns.indexOf(fkCol);
  for (const row of [...instanceContext.rows, ...instancePredict.rows]) {
    assert.equal(row.length, instanceContext.columns.length);
    for (const cell of row) {
      assert.notEqual(cell, null);
      assert.notEqual(cell, undefined);
      if (typeof cell === 'number') assert.ok(Number.isFinite(cell));
    }
    const fkVal = row[fkColIdx];
    assert.ok(uniquePkValues.has(fkVal), `FK value ${String(fkVal)} must exist in target PK set`);
  }
});

test('buildNvidiaStructuredDataPayload & formatNvidiaStructuredDataMarkdown support Kumo Tabular and Relational', () => {
  const tabJson = JSON.stringify({
    model: 'kumo-tabular',
    task: { type: 'binary_classification', target: 'churned' },
    schema: {
      instance_table: {
        columns: [
          { name: 'age', type: 'numerical' },
          { name: 'churned', type: 'categorical' },
        ],
      },
    },
    context: { instance_table: { rows: [[28, 'no']] } },
    predict: { instance_table: { rows: [[45, null]] } },
  });

  const parsedTab = buildNvidiaStructuredDataPayload({
    model: 'kumo-tabular',
    rawPrompt: tabJson,
  });
  assert.ok(parsedTab);
  assert.equal(parsedTab?.model, 'kumo-tabular');
  assert.deepEqual(parsedTab?.output, { fields: ['prediction', 'probabilities'] });

  const md = formatNvidiaStructuredDataMarkdown(
    'kumo-tabular',
    { predictions: [{ predicted_value: 'no', probabilities: { no: 0.87, yes: 0.13 } }] },
    'en'
  );
  assert.match(md, /Structured Data Prediction \(kumo-tabular\)/);
  assert.match(md, /Row 1/);
  assert.match(md, /0\.87/);
  assert.match(md, /```json/);
});

test('planSmartOrchestration routes each domain to the right specialist APIs and buildAggregatorSynthesisPrompt unifies outputs', () => {
  const visionPlan = planSmartOrchestration({
    rawPrompt: 'Read the schematic in this photo',
    hasImages: true,
    targetLanguage: 'en',
  });
  assert.equal(visionPlan.category, 'vision');
  assert.ok(visionPlan.specialists.some((s) => s.model === 'nvidia/nemotron-3.5-super-vl-120b-a12b'));
  assert.ok(visionPlan.specialists.some((s) => s.model === 'moonshotai/kimi-k3.1-pro'));
  assert.ok(visionPlan.specialists.some((s) => s.model === 'minimaxai/minimax-m3.1-flash'));

  const decisionPlan = planSmartOrchestration({
    rawPrompt: 'Is it safe_to_run delete_rows on customers without backup?',
    hasImages: false,
    targetLanguage: 'en',
  });
  assert.equal(decisionPlan.category, 'decision');
  assert.ok(decisionPlan.specialists.some((s) => s.model === 'perplexity-ai/pplx-decider-v1.3'));
  assert.ok(decisionPlan.specialists.some((s) => s.model === 'nvidia/nemotron-3.5-decision-8b'));

  const codingPlan = planSmartOrchestration({
    rawPrompt: 'Write STM32 CAN bus filter firmware in C++',
    hasImages: false,
    intent: 'coding',
    targetLanguage: 'en',
  });
  assert.equal(codingPlan.category, 'coding_engineering');
  assert.ok(codingPlan.specialists.some((s) => s.model === 'nvidia/nemotron-3-ultra-550b-a55b'));
  assert.ok(codingPlan.specialists.some((s) => s.model === 'moonshotai/kimi-k3.1-pro'));

  const tabularPlan = planSmartOrchestration({
    rawPrompt: 'Run kumo-tabular prediction on instance_table',
    hasImages: false,
    targetLanguage: 'en',
  });
  assert.equal(tabularPlan.category, 'tabular');
  assert.equal(tabularPlan.specialists[0].model, 'kumo-tabular');

  const relationalPlan = planSmartOrchestration({
    rawPrompt: 'Run kumo-relational with related_tables and anchor_time_column',
    hasImages: false,
    targetLanguage: 'en',
  });
  assert.equal(relationalPlan.category, 'relational');
  assert.equal(relationalPlan.specialists[0].model, 'kumo-relational');

  const generalPlan = planSmartOrchestration({
    rawPrompt: 'سلام چطوری؟ امروز هوا چطوره؟',
    hasImages: false,
    targetLanguage: 'fa',
  });
  assert.equal(generalPlan.category, 'general');
  assert.equal(generalPlan.specialists.length, 3);

  const synth = buildAggregatorSynthesisPrompt({
    rawPrompt: 'Compare STM32 and ESP32',
    engineeredPrompt: 'Compare STM32F4 and ESP32-S3 for automotive telemetry',
    category: 'coding_engineering',
    aggregatorHint: 'Merge architectural depth and practical advice.',
    targetLanguage: 'fa',
    specialistOutputs: [
      { role: 'Architect', model: 'nvidia/nemotron-3-ultra-550b-a55b', output: 'STM32 has native bxCAN.' },
      { role: 'Verifier', model: 'nvidia/nemotron-3.5-lightning-30b-a3b', output: 'ESP32 has TWAI controller.' },
    ],
  });
  assert.match(synth, /Smart Multi-Model Synthesis Task/);
  assert.match(synth, /bxCAN/);
  assert.match(synth, /TWAI/);
});

test('parseNvidiaSseLine, decision formatting, and secret redaction remain intact', () => {
  const thinkingChunk = parseNvidiaSseLine(
    'data: {"choices":[{"delta":{"reasoning_content":"Let me think...","content":null}}]}'
  );
  assert.deepEqual(thinkingChunk, {
    done: false,
    deltaText: '',
    reasoningDelta: 'Let me think...',
  });

  const textChunk = parseNvidiaSseLine(
    'data: {"choices":[{"delta":{"content":"ESP32 Bluetooth overview"},"finish_reason":"stop"}]}'
  );
  assert.deepEqual(textChunk, {
    done: false,
    deltaText: 'ESP32 Bluetooth overview',
    reasoningDelta: '',
    finishReason: 'stop',
  });

  const doneChunk = parseNvidiaSseLine('data: [DONE]');
  assert.deepEqual(doneChunk, { done: true, deltaText: '', reasoningDelta: '' });

  const md = formatNvidiaDecisionMarkdown(
    'perplexity-ai/pplx-decider-v1.3',
    { results: { safe_to_run: { answer: false, probability: 0.94, explanation: 'No backup.' } } },
    'en'
  );
  assert.match(md, /Decision Evaluation \(perplexity-ai\/pplx-decider-v1\.3\)/);
  assert.match(md, /94\.0%/);

  const messages = convertGeminiContentsToOpenAiMessages({
    systemInstruction: '',
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/png', data: 'abc' } }] }],
    supportsVision: false,
  });
  assert.equal(messages.length, 0);
  for (const model of [
    'nvidia/nemotron-3.5-super-vl-120b-a12b',
    'moonshotai/kimi-k3.1-pro',
    'minimaxai/minimax-m3.1-flash',
  ]) {
    assert.equal(nvidiaModelSupportsVision(model), true);
    const visionMessages = convertGeminiContentsToOpenAiMessages({
      systemInstruction: '',
      contents: [{
        role: 'user',
        parts: [
          { text: 'Describe this image' },
          { inlineData: { mimeType: 'image/jpeg', data: 'ZmFrZQ==' } },
        ],
      }],
      supportsVision: nvidiaModelSupportsVision(model),
    });
    const content = visionMessages[0]?.content;
    assert.ok(Array.isArray(content));
    assert.deepEqual(content[1], {
      type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,ZmFrZQ==' },
    });
  }

  const redacted = sanitizeNvidiaErrorReason(
    'Authorization: Bearer nvapi-ExampleSecretToken123456 failed'
  );
  assert.equal(redacted.includes('nvapi-ExampleSecretToken'), false);
});

test('fast default mode uses MAGMAI branding without model name, skips optimization, and can disable Bolt thinking', () => {
  const rtlFast = resolveModelDisplayMeta(
    FRONTEND_DEFAULT_FAST_MODEL_ID,
    FRONTEND_DEFAULT_FAST_MODEL_ID,
    true
  );
  assert.equal(rtlFast.isFastDirectActive, true);
  assert.equal(rtlFast.activeModelDisplayShortLabel, 'حالت سریع · MAGMAI');

  const ltrFast = resolveModelDisplayMeta(
    FRONTEND_DEFAULT_FAST_MODEL_ID,
    FRONTEND_DEFAULT_FAST_MODEL_ID,
    false
  );
  assert.equal(ltrFast.isFastDirectActive, true);
  assert.equal(ltrFast.activeModelDisplayShortLabel, 'Fast Direct · MAGMAI');

  const autoFast = resolveModelDisplayMeta('auto', FRONTEND_DEFAULT_FAST_MODEL_ID, true);
  assert.equal(autoFast.isFastDirectActive, true);
  assert.equal(autoFast.activeModelDisplayShortLabel, 'حالت سریع · MAGMAI');

  const customPreserved = resolveModelDisplayMeta('gemini-3.5-flash', FRONTEND_DEFAULT_FAST_MODEL_ID, false);
  assert.equal(customPreserved.isFastDirectActive, false);
  assert.equal(customPreserved.activeModelDisplayShortLabel, 'Gemini 3.5');

  const boltFastPayload = buildNvidiaChatRequestPayload({
    model: 'nvidia/nemotron-3.5-bolt-e4b',
    systemInstruction: 'Direct assistant.',
    stream: true,
    enableThinking: false,
    contents: [{ role: 'user', parts: [{ text: 'سلام' }] }],
  });
  assert.deepEqual(boltFastPayload.chat_template_kwargs, { enable_thinking: false });

  const fastPkg = buildOptimizedPromptPackage({
    rawPrompt: 'Explain Ohm law',
    skipOptimizer: true,
  });
  assert.equal(fastPkg.optimizerApplied, false);
  assert.equal(fastPkg.optimizedUserPrompt, 'Explain Ohm law');
});
