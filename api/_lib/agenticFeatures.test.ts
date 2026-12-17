import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NVIDIA_CUOPT_SKILL_IDS,
  buildCuoptSkillsSystemDirective,
  detectMatchingCuoptSkills,
  isNvidiaCuoptSkillId,
  normalizeCuoptSkillSelection,
} from './nvidiaCuoptSkills';
import {
  executeNvidiaNimRequest,
  isChatbothelperKeyConfigured,
  isNvidiaRateLimitOrQuotaError,
  markNvidiaKeyRateLimited,
  orderNvidiaKeyPoolByHealth,
  resetNvidiaKeyCooldownsForTests,
  resolveChatbothelperApiKey,
  resolveNvidiaApiKeyPool,
} from './nvidiaNemotron';
import {
  buildAgenticDocumentDirective,
  detectDocumentGenerationIntent,
  isAgenticDocumentFormat,
} from './promptEngine';
import { planSmartOrchestration, runSmartMultiModelOrchestrator } from './smartOrchestrator';
import {
  buildSafeExportFilename,
  containsRtlScript,
  extractDocumentDeliverables,
  parseDocumentBlueprintFromMarkdown,
} from '../../src/utils/agenticDocumentExport';

// ---------------------------------------------------------------------------
// 1. NVIDIA cuOpt Agentic Skills
// ---------------------------------------------------------------------------
test('Smart Multi-Model waits for slow specialists after HTTP 500 and synthesizes surviving outputs', async () => {
  const originalFetch = globalThis.fetch;
  let slowPeerFinished = false;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const payload = JSON.parse(String(init?.body ?? '{}')) as { model?: string };
    if (payload.model === 'nvidia/nemotron-3-ultra-550b-a55b') {
      return new Response(JSON.stringify({ error: 'synthetic specialist failure' }), { status: 500 });
    }
    if (payload.model === 'nvidia/nemotron-3.5-lightning-30b-a3b') {
      await new Promise((resolve) => setTimeout(resolve, 60));
      slowPeerFinished = true;
    }
    const content = payload.model === 'z-ai/glm-5.3-flash'
      ? JSON.stringify({ engineered_prompt: 'Refined task', specialist_prompts: {} })
      : `Completed output from ${payload.model}`;
    return new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;

  try {
    const result = await runSmartMultiModelOrchestrator({
      nvidiaApiKey: 'mock-nvidia-key',
      nvidiaKeyPool: [{ label: 'primary', key: 'mock-nvidia-key' }],
      geminiApiKey: 'mock-gemini-key',
      rawPrompt: 'Explain quantum physics and verify recent benchmark comparisons',
      systemInstruction: 'Base instructions',
      contents: [{ role: 'user', parts: [{ text: 'Explain quantum physics and verify recent benchmark comparisons' }] }],
      hasImages: false,
      targetLanguage: 'en',
      stream: false,
      runGeminiAggregator: async () => ({
        text: 'Synthesized from the surviving specialist results.',
        latencyMs: 10,
        groundingSources: [],
        modelUsed: 'gemini-3.5-flash',
        attemptedModels: ['gemini-3.5-flash'],
      }),
    });
    assert.equal(slowPeerFinished, true);
    assert.match(result.text, /surviving specialist/);
    assert.ok(result.orchestrationSteps.some((step) => step.status === 'error' && /500/.test(step.summary || '')));
    assert.ok(result.orchestrationSteps.some((step) => step.role === 'Specialist Fan-Out Recovery Notice'));
    assert.ok(result.orchestrationSteps.some((step) => step.model === 'nvidia/nemotron-3.5-lightning-30b-a3b' && step.status === 'ok'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('registers all 4 NVIDIA cuOpt skills and validates selection', () => {
  assert.deepEqual(Array.from(NVIDIA_CUOPT_SKILL_IDS), [
    'cuopt',
    'cuopt-mip-algorithm-discovery',
    'portfolio-optimization',
    'cuopt-multi-objective-exploration',
  ]);
  assert.equal(isNvidiaCuoptSkillId('cuopt'), true);
  assert.equal(isNvidiaCuoptSkillId('portfolio-optimization'), true);
  assert.equal(isNvidiaCuoptSkillId('unknown-skill'), false);
  assert.deepEqual(
    normalizeCuoptSkillSelection(['cuopt', 'invalid', 'cuopt', 'portfolio-optimization']),
    ['cuopt', 'portfolio-optimization']
  );
});

test('auto-detects matching NVIDIA cuOpt skills including plural terms and Persian queries', () => {
  const mipSkills = detectMatchingCuoptSkills(
    'Improve MILP gap with tighter cutting planes, primal heuristics, and valid inequalities'
  );
  assert.ok(mipSkills.includes('cuopt-mip-algorithm-discovery'));

  const portfolioSkills = detectMatchingCuoptSkills(
    'بهینه‌سازی سبد سرمایه‌گذاری با مدل Mean-CVaR و نسبت شارپ'
  );
  assert.ok(portfolioSkills.includes('portfolio-optimization'));

  const paretoSkills = detectMatchingCuoptSkills(
    'Compute the Pareto frontier with epsilon-constraint multi-objective optimization'
  );
  assert.ok(paretoSkills.includes('cuopt-multi-objective-exploration'));

  const vrpSkills = detectMatchingCuoptSkills(
    'Solve CVRPTW fleet vehicle routing using NVIDIA cuOpt'
  );
  assert.ok(vrpSkills.includes('cuopt'));

  const directive = buildCuoptSkillsSystemDirective(['cuopt', 'portfolio-optimization'], 'fa');
  assert.match(directive, /NVIDIA cuOpt/i);
  assert.match(directive, /CVaR/i);
});

// ---------------------------------------------------------------------------
// 2. Chatbothelper API Key Resolution, Cooldown & Automatic Failover
// ---------------------------------------------------------------------------
test('resolves Chatbothelper API key aliases and deduplicates pool', () => {
  assert.equal(
    resolveChatbothelperApiKey({ CHATBOTHELPER_API_KEY: 'nvapi-helper-1' }),
    'nvapi-helper-1'
  );
  assert.equal(
    resolveChatbothelperApiKey({ Chatbothelper: 'nvapi-helper-alias' }),
    'nvapi-helper-alias'
  );
  assert.equal(isChatbothelperKeyConfigured({ CHATBOTHELPER_API_KEY: 'nvapi-helper-1' }), true);
  assert.equal(isChatbothelperKeyConfigured({}), false);

  const pool = resolveNvidiaApiKeyPool({
    NVIDIA_API_KEY: 'nvapi-primary',
    CHATBOTHELPER_API_KEY: 'nvapi-backup',
  });
  assert.deepEqual(
    pool.map((s) => s.label),
    ['primary', 'chatbothelper']
  );

  // Deduplicates when both env vars hold the same key
  const deduped = resolveNvidiaApiKeyPool({
    NVIDIA_API_KEY: 'nvapi-same',
    CHATBOTHELPER_API_KEY: 'nvapi-same',
  });
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].label, 'primary');
});

test('orders key pool by cooldown health and detects rate-limit errors', () => {
  resetNvidiaKeyCooldownsForTests();
  const pool = [
    { label: 'primary' as const, key: 'nvapi-primary' },
    { label: 'chatbothelper' as const, key: 'nvapi-backup' },
  ];
  const now = 1_000_000;
  markNvidiaKeyRateLimited('primary', now);
  const ordered = orderNvidiaKeyPoolByHealth(pool, now + 5_000);
  assert.deepEqual(
    ordered.map((s) => s.label),
    ['chatbothelper', 'primary']
  );
  // Recovers after 90s cooldown
  const recovered = orderNvidiaKeyPoolByHealth(pool, now + 95_000);
  assert.deepEqual(
    recovered.map((s) => s.label),
    ['primary', 'chatbothelper']
  );
  // Cooldowns are scoped per model: one model's quota must not penalize the same slot for another.
  resetNvidiaKeyCooldownsForTests();
  markNvidiaKeyRateLimited('primary', now, 'model-a');
  const isolated = orderNvidiaKeyPoolByHealth(pool, now + 5_000, 'model-b');
  assert.deepEqual(isolated.map((slot) => slot.label), ['primary', 'chatbothelper']);
  const scoped = orderNvidiaKeyPoolByHealth(pool, now + 5_000, 'model-a');
  assert.deepEqual(scoped.map((slot) => slot.label), ['chatbothelper', 'primary']);

  assert.equal(isNvidiaRateLimitOrQuotaError(429), true);
  assert.equal(isNvidiaRateLimitOrQuotaError(new Error('HTTP_429 Too Many Requests')), true);
  assert.equal(isNvidiaRateLimitOrQuotaError(new Error('HTTP_400 Bad Request')), false);
  resetNvidiaKeyCooldownsForTests();
});

test('patiently retries NVIDIA HTTP 429 then fails over to the alternate key slot', async () => {
  resetNvidiaKeyCooldownsForTests();
  const originalFetch = globalThis.fetch;
  const authHeadersSeen: string[] = [];

  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const headers = init?.headers as Record<string, string> | undefined;
    const auth = headers?.Authorization ?? '';
    authHeadersSeen.push(auth);

    if (auth.includes('nvapi-primary-exhausted')) {
      return new Response(JSON.stringify({ error: { message: 'Rate limit exceeded' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: 'stop',
            message: { content: 'Recovered via Chatbothelper API!' },
          },
        ],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }) as typeof fetch;

  try {
    const result = await executeNvidiaNimRequest({
      apiKey: 'nvapi-primary-exhausted',
      fallbackKeyPool: [
        { label: 'primary', key: 'nvapi-primary-exhausted' },
        { label: 'chatbothelper', key: 'nvapi-chatbothelper-live' },
      ],
      model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
      rawPrompt: 'Hello',
      systemInstruction: 'Be brief.',
      contents: [{ role: 'user', parts: [{ text: 'Hello' }] }],
      stream: false,
    });

    assert.equal(result.text, 'Recovered via Chatbothelper API!');
    assert.equal(result.keyProviderUsed, 'chatbothelper');
    assert.equal(result.failoverTriggered, true);
    assert.ok(result.attemptedModels.includes('chatbothelper-api'));
    assert.equal(authHeadersSeen.length, 4);
    assert.ok(authHeadersSeen.slice(0, 3).every((value) => value.includes('nvapi-primary-exhausted')));
    assert.match(authHeadersSeen[3], /nvapi-chatbothelper-live/);
  } finally {
    globalThis.fetch = originalFetch;
    resetNvidiaKeyCooldownsForTests();
  }
});

// ---------------------------------------------------------------------------
// 3. Agentic Document Intent Detection & Smart Orchestrator Routing
// ---------------------------------------------------------------------------
test('detects PDF, Word, and PowerPoint generation intents in Persian and English', () => {
  assert.equal(isAgenticDocumentFormat('pdf'), true);
  assert.equal(isAgenticDocumentFormat('docx'), true);
  assert.equal(isAgenticDocumentFormat('pptx'), true);
  assert.equal(isAgenticDocumentFormat('xlsx'), false);

  const pdfDecision = detectDocumentGenerationIntent('یک فایل PDF گزارش فنی درباره BMS بساز');
  assert.equal(pdfDecision.enabled, true);
  assert.equal(pdfDecision.format, 'pdf');

  const wordDecision = detectDocumentGenerationIntent('Generate a Word document proposal for IoT');
  assert.equal(wordDecision.enabled, true);
  assert.equal(wordDecision.format, 'docx');

  const pptDecision = detectDocumentGenerationIntent('یک پاورپوینت ارائه برای هوش مصنوعی بساز');
  assert.equal(pptDecision.enabled, true);
  assert.equal(pptDecision.format, 'pptx');

  const normalChat = detectDocumentGenerationIntent('سلام حالت چطوره؟');
  assert.equal(normalChat.enabled, false);
  assert.equal(normalChat.format, null);

  const directive = buildAgenticDocumentDirective({ format: 'pptx', targetLanguage: 'fa' });
  assert.match(directive, /<document type="pptx"/i);
});

test('Smart Multi-Model Orchestrator routes cuOpt optimization and document generation tasks', () => {
  const optPlan = planSmartOrchestration({
    rawPrompt: 'Optimize fleet routing with time windows',
    hasImages: false,
    targetLanguage: 'en',
    activeCuoptSkills: ['cuopt', 'cuopt-mip-algorithm-discovery'],
  });
  assert.equal(optPlan.category, 'optimization');
  assert.ok(optPlan.specialists.length >= 2);
  assert.ok(optPlan.specialists.some((s) => s.model === 'nvidia/nemotron-3-ultra-550b-a55b'));

  const docPlan = planSmartOrchestration({
    rawPrompt: 'Create an executive presentation on NVIDIA cuOpt',
    hasImages: false,
    targetLanguage: 'en',
    documentFormat: 'pptx',
  });
  assert.equal(docPlan.category, 'document');
  assert.ok(docPlan.specialists.length >= 2);
});

// ---------------------------------------------------------------------------
// 4. Document Deliverable Parsing & Slide Blueprint Compilation
// ---------------------------------------------------------------------------
test('extracts <document> deliverables and compiles slide deck without duplicate cover subtitle slide', () => {
  const reply = [
    'این هم ارائه آماده شما:',
    '',
    '<document type="pptx" title="هوش مصنوعی در صنعت" filename="ai-industry.pptx">',
    '# هوش مصنوعی در صنعت',
    '> نقشه راه اجرایی ۲۰۲۶',
    '',
    '## چالش‌های فعلی',
    '- هزینه‌های نگهداری پیش‌بینی‌نشده',
    '- نبود پایش لحظه‌ای خطوط تولید',
    '',
    '## شاخص‌های کلیدی',
    '| شاخص | قبل | بعد |',
    '| --- | --- | --- |',
    '| بهره‌وری | 72% | 91% |',
    '</document>',
  ].join('\n');

  const extracted = extractDocumentDeliverables(reply, { messageId: 'm1' });
  assert.equal(extracted.deliverables.length, 1);
  assert.equal(extracted.deliverables[0].format, 'pptx');
  assert.equal(extracted.deliverables[0].filename, 'ai-industry.pptx');

  const blueprint = parseDocumentBlueprintFromMarkdown(
    extracted.deliverables[0].markdown,
    extracted.deliverables[0].title
  );
  assert.equal(blueprint.isRtl, true);
  assert.equal(containsRtlScript(blueprint.title), true);
  assert.equal(blueprint.subtitle, 'نقشه راه اجرایی ۲۰۲۶');
  // Cover slide + 2 content slides = 3 slides total (no extra duplicate slide for the subtitle blockquote)
  assert.equal(blueprint.slides.length, 3);
  assert.equal(blueprint.slides[0].isCover, true);
  assert.equal(blueprint.slides[1].title, 'چالش‌های فعلی');
  assert.equal(blueprint.slides[2].title, 'شاخص‌های کلیدی');
  assert.ok(blueprint.slides[2].table);

  assert.equal(buildSafeExportFilename('Report: Q1/2026*', 'pdf'), 'Report-Q1-2026.pdf');
});
