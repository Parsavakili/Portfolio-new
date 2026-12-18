import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from '../aiPromptOptimizer';
import {
  executeNvidiaNimRequest,
  resolveNvidiaApiKeyPool,
  type NvidiaApiKeySlot,
} from '../nvidiaNemotron';
import type {
  AcademicPaperConfig,
  AcademicPaperFormat,
  AcademicSectionProgress,
  OrchestrationLiveState,
  OrchestrationStepTrace,
} from '../promptEngine';
import type { ScrapedWebSource } from '../webScraper';
import { fetchLiveWebSearchFallback } from '../webScraperEngine';
import {
  throwIfOrchestratorAborted,
  type MultiModeOrchestratorResult,
  type OrchestratorGeminiRunner,
} from './types';

export function getInitialAcademicSections(): AcademicSectionProgress[] {
  return [
    { id: 'abstract', labelEn: 'Abstract', labelFa: 'چکیده', status: 'running' },
    { id: 'intro', labelEn: 'Introduction', labelFa: 'مقدمه', status: 'pending' },
    { id: 'methodology', labelEn: 'Methodology', labelFa: 'روش‌شناسی', status: 'pending' },
    { id: 'results', labelEn: 'Results & Discussion', labelFa: 'نتایج و تحلیل', status: 'pending' },
    { id: 'references', labelEn: 'References', labelFa: 'مراجع', status: 'pending' },
  ];
}

export function buildAcademicPaperSystemPrompt(config: AcademicPaperConfig): string {
  const formatGuide: Record<AcademicPaperFormat, string> = {
    ieee: 'IEEE Conference/Transactions style: numbered bracket citations [1], concise formal passive/active engineering prose, numbered theorem/equation structure, and IEEEtran-ready Markdown sections.',
    acm: 'ACM Computing Surveys / SIG style: structured problem motivation, threat/evaluation methodology, numbered citations [1], and clear reproducibility artifacts.',
    nature: 'Nature / Science journal style: high-impact accessible abstract (<220 words), crisp significance statement, superscribed/numbered citations [1], and figure/table captions.',
    general: 'Standard Academic Research Paper: structured scholarly prose, rigorous definitions, formal citations [1], and comprehensive bibliography.',
  };

  const langRule =
    config.language === 'fa'
      ? 'Write the complete academic manuscript in formal scholarly Persian (فارسی آکادمیک و رسمی) while preserving English technical terms in parentheses on first use and writing all equations in clean LaTeX ($...$, $$...$$).'
      : 'Write the complete academic manuscript in publication-grade formal English with zero conversational filler, strict citation discipline [1], and clean LaTeX math ($...$, $$...$$).';

  return [
    `[Academic Paper Writer — ${config.format.toUpperCase()} Manuscript Protocol]`,
    formatGuide[config.format],
    langRule,
    'Mandatory Structure (use exact Markdown `##` headings):',
    '1. `# Clear, Descriptive Paper Title`',
    '2. `## Abstract` — Concise background, method, quantitative/qualitative findings, and keywords.',
    '3. `## 1. Introduction` — Problem motivation, research gap, and explicit numbered contributions.',
    '4. `## 2. Related Work` — Synthesized literature positioning citing foundational works.',
    '5. `## 3. Methodology` — Formal problem formulation, mathematical model (`$$ ... $$`), algorithm/architecture, and complexity/convergence analysis.',
    '6. `## 4. Results and Discussion` — Experimental setup, structured Markdown comparison table(s), ablation/trade-off insights, and limitations.',
    '7. `## 5. Conclusion` — Summary of contributions and future work.',
    '8. `## References` — Numbered bibliographic entries (`[1] Author, Title, Venue/Year`). Never fabricate DOIs or fake stats; clearly label illustrative benchmark placeholders if real empirical runs are absent.',
  ].join('\n');
}

export async function runAcademicPaperOrchestrator(params: {
  nvidiaApiKey: string;
  nvidiaKeyPool?: NvidiaApiKeySlot[];
  geminiApiKey: string;
  rawPrompt: string;
  academicConfig: AcademicPaperConfig;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  needsWebSearch: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  stream: boolean;
  abortSignal?: AbortSignal;
  onOrchestration?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunkText: string) => void;
  runGeminiRunner?: OrchestratorGeminiRunner;
}): Promise<MultiModeOrchestratorResult> {
  const startedAt = Date.now();
  const traces: OrchestrationStepTrace[] = [];
  const attemptedModels: string[] = ['academic-writer'];
  const keyPool =
    params.nvidiaKeyPool !== undefined
      ? params.nvidiaKeyPool
      : resolveNvidiaApiKeyPool(process.env, params.nvidiaApiKey);
  const effectiveNvidiaKey = keyPool[0]?.key || params.nvidiaApiKey;

  let sections = getInitialAcademicSections();
  let fallbackNotice: string | undefined;

  const emitAcademicState = (phaseEn: string, phaseFa: string) => {
    params.onOrchestration?.({
      mode: 'academic-writer',
      phaseLabelEn: phaseEn,
      phaseLabelFa: phaseFa,
      ...(fallbackNotice ? { fallbackNotice } : {}),
      academicConfig: params.academicConfig,
      academicSections: sections.map((s) => ({ ...s })),
    });
  };

  const markSection = (
    id: AcademicSectionProgress['id'],
    status: AcademicSectionProgress['status']
  ) => {
    sections = sections.map((s) => (s.id === id ? { ...s, status } : s));
  };

  emitAcademicState('Surveying literature & outlining...', 'بررسی ادبیات موضوع و طراحی ساختار مقاله...');

  // Step 1: Literature Context + Outline
  const gatheredSources: ScrapedWebSource[] = [];
  let literatureContext = '';
  const litFb = await fetchLiveWebSearchFallback(
    [params.rawPrompt, `${params.rawPrompt} research paper arxiv`],
    params.academicConfig.language,
    2800
  ).catch(() => null);
  if (litFb?.contextBlock) literatureContext = litFb.contextBlock;
  if (litFb?.sources?.length) gatheredSources.push(...litFb.sources);

  markSection('abstract', 'done');
  markSection('intro', 'running');
  emitAcademicState(
    'Formulating equations & technical methodology...',
    'تدوین معادلات ریاضی و بخش روش‌شناسی...'
  );

  // Step 2: Parallel Technical Math (Nemotron Ultra) + Academic Prose Draft (Gemini 3.5)
  const academicDirective = buildAcademicPaperSystemPrompt(params.academicConfig);
  let mathDraft = '';
  let proseDraft = '';

  const mathPromise = effectiveNvidiaKey
    ? (async () => {
        const t0 = Date.now();
        try {
          throwIfOrchestratorAborted(params.abortSignal);
          const res = await executeNvidiaNimRequest({
            apiKey: effectiveNvidiaKey,
            fallbackKeyPool: keyPool,
            model: 'nvidia/nemotron-3-ultra-550b-a55b',
            rawPrompt: params.rawPrompt,
            systemInstruction:
              'You are a quantitative methodology co-author. Derive rigorous LaTeX equations ($...$, $$...$$), notation definitions, theorems/algorithms, and formal evaluation metrics for this paper topic.',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Paper Format: ${params.academicConfig.format.toUpperCase()}\nLanguage: ${params.academicConfig.language}\nTopic:\n${params.rawPrompt}`,
                  },
                ],
              },
            ],
            stream: false,
            timeoutMs: 25_000,
            maxTokensOverride: 2400,
            abortSignal: params.abortSignal,
          });
          if (!attemptedModels.includes(res.modelUsed)) attemptedModels.push(res.modelUsed);
          traces.push({
            stage: 'specialist',
            role: 'Mathematical Formulation Co-Author',
            model: res.modelUsed,
            status: 'ok',
            latencyMs: Math.max(1, Date.now() - t0),
          });
          return res.text.trim();
        } catch (err) {
          if (/ABORTED_BY_USER/i.test(String(err))) throw err;
          return '';
        }
      })()
    : Promise.resolve('');

  const runGeminiRunner = params.runGeminiRunner;
  const prosePromise =
    params.geminiApiKey && runGeminiRunner
      ? (async () => {
          const t0 = Date.now();
          try {
            throwIfOrchestratorAborted(params.abortSignal);
            const res = await runGeminiRunner({
              systemInstruction: academicDirective,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: [
                        literatureContext,
                        `Write a structured scholarly draft (Abstract, Introduction, Related Work, Evaluation framing, References) for:\n${params.rawPrompt}`,
                      ]
                        .filter(Boolean)
                        .join('\n\n'),
                    },
                  ],
                },
              ],
              enableGoogleSearch: params.needsWebSearch,
              abortSignal: params.abortSignal,
            });
            for (const m of res.attemptedModels) {
              if (!attemptedModels.includes(m)) attemptedModels.push(m);
            }
            if (res.groundingSources.length > 0) {
              gatheredSources.push(...res.groundingSources);
            }
            traces.push({
              stage: 'specialist',
              role: 'Academic Prose Co-Author (Gemini 3.5)',
              model: res.modelUsed,
              status: 'ok',
              latencyMs: Math.max(1, Date.now() - t0),
            });
            return res.text.trim();
          } catch (err) {
            if (/ABORTED_BY_USER/i.test(String(err))) throw err;
            return '';
          }
        })()
      : Promise.resolve('');

  const [mOut, pOut] = await Promise.all([mathPromise, prosePromise]);
  throwIfOrchestratorAborted(params.abortSignal);
  mathDraft = mOut;
  proseDraft = pOut;

  markSection('intro', 'done');
  markSection('methodology', 'done');
  markSection('results', 'running');
  markSection('references', 'running');
  emitAcademicState(
    'Peer-review polishing full manuscript...',
    'بازبینی علمی و ویراستاری نهایی مقاله...'
  );

  // Step 3: Peer-Review Polish (Kimi K3.1 Pro long-context streamed -> Gemini fallback)
  const polishPrompt = [
    academicDirective,
    '[Peer-Review Integration & Final Manuscript Polish]',
    'Integrate the rigorous mathematical formulation and scholarly prose drafts below into ONE publication-ready manuscript conforming strictly to all required headings (`## Abstract`, `## 1. Introduction`, `## 2. Related Work`, `## 3. Methodology`, `## 4. Results and Discussion`, `## 5. Conclusion`, `## References`).',
    `Original Topic:\n${params.rawPrompt}`,
    ...(literatureContext ? [`[Verified Web Literature Context]\n${literatureContext}`] : []),
    ...(mathDraft ? [`[Quantitative & Mathematical Co-Author Contribution]\n${mathDraft.slice(0, 4500)}`] : []),
    ...(proseDraft ? [`[Scholarly Prose & Literature Co-Author Draft]\n${proseDraft.slice(0, 5000)}`] : []),
  ].join('\n\n');

  const polishStart = Date.now();
  if (effectiveNvidiaKey) {
    try {
      const polishRes = await executeNvidiaNimRequest({
        apiKey: effectiveNvidiaKey,
        fallbackKeyPool: keyPool,
        model: 'moonshotai/kimi-k3.1-pro',
        rawPrompt: params.rawPrompt,
        systemInstruction: academicDirective,
        contents: [{ role: 'user', parts: [{ text: polishPrompt }] }],
        stream: params.stream,
        thinkingLevel: params.thinkingLevel,
        targetLanguage: params.academicConfig.language,
        maxTokensOverride: 8192,
        abortSignal: params.abortSignal,
        onDelta: params.stream ? params.onDelta : undefined,
      });
      for (const m of polishRes.attemptedModels) {
        if (!attemptedModels.includes(m)) attemptedModels.push(m);
      }
      traces.push({
        stage: 'aggregator',
        role: 'Peer-Review Manuscript Editor (Kimi K3.1 Pro)',
        model: polishRes.modelUsed,
        status: 'ok',
        latencyMs: Math.max(1, Date.now() - polishStart),
      });
      markSection('results', 'done');
      markSection('references', 'done');
      const finalState: OrchestrationLiveState = {
        mode: 'academic-writer',
        phaseLabelEn: 'Manuscript complete',
        phaseLabelFa: 'نگارش مقاله علمی تکمیل شد',
        ...(fallbackNotice ? { fallbackNotice } : {}),
        academicConfig: params.academicConfig,
        academicSections: sections,
      };
      params.onOrchestration?.(finalState);
      return {
        text: polishRes.text,
        ...(polishRes.reasoningContent ? { reasoningContent: polishRes.reasoningContent } : {}),
        latencyMs: Math.max(1, Date.now() - startedAt),
        groundingSources: gatheredSources,
        modelUsed: `academic-writer (${polishRes.modelUsed})`,
        attemptedModels,
        orchestrationSteps: traces,
        orchestrationData: finalState,
        finishReason: polishRes.finishReason,
      };
    } catch (kimiErr) {
      if (/ABORTED_BY_USER/i.test(String(kimiErr))) throw kimiErr;
      fallbackNotice =
        params.academicConfig.language === 'fa'
          ? 'ویراستار Kimi در دسترس نبود؛ نسخه نهایی با Gemini 3.5 تدوین شد.'
          : 'Kimi K3.1 Pro editor unavailable; finalized manuscript via Gemini 3.5.';
    }
  }

  if (params.geminiApiKey && params.runGeminiRunner) {
    const gemFinal = await params.runGeminiRunner({
      systemInstruction: academicDirective,
      contents: [{ role: 'user', parts: [{ text: polishPrompt }] }],
      enableGoogleSearch: params.needsWebSearch,
      abortSignal: params.abortSignal,
      onDelta: params.stream ? params.onDelta : undefined,
    });
    for (const m of gemFinal.attemptedModels) {
      if (!attemptedModels.includes(m)) attemptedModels.push(m);
    }
    traces.push({
      stage: 'aggregator',
      role: 'Peer-Review Manuscript Editor (Gemini 3.5)',
      model: gemFinal.modelUsed,
      status: 'ok',
      latencyMs: Math.max(1, Date.now() - polishStart),
    });
    markSection('results', 'done');
    markSection('references', 'done');
    const finalState: OrchestrationLiveState = {
      mode: 'academic-writer',
      phaseLabelEn: 'Manuscript complete',
      phaseLabelFa: 'نگارش مقاله علمی تکمیل شد',
      ...(fallbackNotice ? { fallbackNotice } : {}),
      academicConfig: params.academicConfig,
      academicSections: sections,
    };
    params.onOrchestration?.(finalState);
    return {
      text: gemFinal.text,
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources:
        gemFinal.groundingSources.length > 0 ? gemFinal.groundingSources : gatheredSources,
      modelUsed: `academic-writer (${gemFinal.modelUsed})`,
      attemptedModels,
      orchestrationSteps: traces,
      orchestrationData: finalState,
      finishReason: gemFinal.finishReason,
    };
  }

  const rescue = proseDraft || mathDraft;
  if (rescue) {
    if (params.stream) params.onDelta?.(rescue);
    markSection('results', 'done');
    markSection('references', 'done');
    const finalState: OrchestrationLiveState = {
      mode: 'academic-writer',
      phaseLabelEn: 'Manuscript complete',
      phaseLabelFa: 'نگارش مقاله علمی تکمیل شد',
      ...(fallbackNotice ? { fallbackNotice } : {}),
      academicConfig: params.academicConfig,
      academicSections: sections,
    };
    params.onOrchestration?.(finalState);
    return {
      text: rescue,
      latencyMs: Math.max(1, Date.now() - startedAt),
      groundingSources: gatheredSources,
      modelUsed: 'academic-writer',
      attemptedModels,
      orchestrationSteps: traces,
      orchestrationData: finalState,
    };
  }

  throw new Error('Academic Paper Writer could not obtain output from any configured model.');
}
