/**
 * Mode 3: Academic Paper Writer Mode (Section-by-Section Checkpointed Studio)
 *
 * 3-Stage Zero-Timeout Scientific Writing Pipeline:
 *   Config State: Format (`ieee`, `acm`, `nature`, `general`),
 *                 Language (`en`, `fa`),
 *                 Output (`markdown_latex`, `pdf`, `word`, `bibtex`).
 *
 *   Step 1 — Literature & Outline:
 *     - Zero-token Spider Web Crawler extracts metadata & citations (DOI, authors,
 *       year, title, BM25 snippets) when URLs are supplied.
 *     - `GLM 5.3 Flash` drafts the structured outline (Abstract, Introduction,
 *       Related Work, Methodology, Results/Analysis, Discussion, Conclusion, References).
 *   Step 2 — Technical Drafting (Section-by-Section Checkpointing):
 *     - `Nemotron Ultra 550B` drafts math, `$$...$$` LaTeX equations, Methodology,
 *       and Results/Analysis.
 *     - `Gemini 3.5` drafts cohesive academic prose & in-text citations (Abstract,
 *       Introduction, Related Work, Discussion, Conclusion).
 *     - Deterministic formatter formats references (`IEEE`/`ACM`/`Nature`/`General`)
 *       and generates `.bib` BibTeX at 0 LLM tokens.
 *   Step 3 — Peer-Review Polish:
 *     - Deterministic citation-key consistency audit runs in code FIRST (0 tokens).
 *     - `Kimi K3.1 Pro` (unlimited wait) polishes formal academic tone & logical flow.
 */

import {
  pipelineStateStore,
  type PipelineStateStore,
} from '../runtime/pipelineStateStore';
import {
  isManualAbortError,
  type SseHeartbeatPayload,
} from '../runtime/zeroTimeoutTransport';
import {
  runDeterministicPreProcessor,
  type ConversationMessage,
} from '../deterministic/deterministicPipeline';
import {
  llmClient,
  GEMINI_FALLBACK_MODEL_ID,
  type UnifiedLlmClient,
} from '../llm';
import {
  spiderCrawlEngine,
  wrapUntrustedWebData,
  type SpiderCrawlEngine,
} from '../scraper';
import type { TierActorContext } from '../tiers/tierPolicyEngine';
import type {
  AcademicPaperConfig,
  AcademicPaperFormat,
  AcademicSectionProgress,
  CitationAuditResult,
  OrchestrationLiveState,
} from '../promptEngine';

export interface ExtractedCitationSource {
  key: string;
  index: number;
  title: string;
  authors: string;
  year: string;
  doi?: string;
  url: string;
  venue?: string;
  snippet: string;
}

export interface AcademicPaperRunOptions {
  prompt: string;
  systemPrompt?: string;
  config: AcademicPaperConfig;
  history?: ConversationMessage[];
  actor: TierActorContext;
  authBearerToken?: string;
  resumeJobId?: string;
  /** Bound ONLY to manual user Stop button. Never a timer. */
  signal?: AbortSignal;
  onStateChange?: (state: OrchestrationLiveState) => void;
  onDelta?: (chunk: string) => void;
  onHeartbeat?: (hb: SseHeartbeatPayload) => void;
  deps?: {
    llm?: UnifiedLlmClient;
    stateStore?: PipelineStateStore;
    spider?: SpiderCrawlEngine;
  };
}

export interface AcademicPaperRunResult {
  jobId: string;
  ok: boolean;
  manuscriptMarkdown: string;
  bibtex: string;
  sources: ExtractedCitationSource[];
  citationAudit: CitationAuditResult;
  state: OrchestrationLiveState;
  stoppedByUser: boolean;
  tokensSaved: number;
  elapsedMs: number;
}

export const ACADEMIC_MODELS = {
  outline: 'z-ai/glm-5.3-flash-free',
  technicalMath: 'nvidia/nemotron-3-ultra-550b-a55b',
  academicProse: GEMINI_FALLBACK_MODEL_ID,
  peerReviewPolish: 'moonshotai/kimi-k3.1-pro',
} as const;

/**
 * Deterministically extracts a DOI string from page metadata or text (0 tokens).
 */
export function extractDoiDeterministically(text: string): string | undefined {
  const match = text.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
  return match?.[1]?.replace(/[.,;)]+$/, '');
}

/**
 * Deterministically formats a list of citation sources in IEEE, ACM, Nature,
 * or General Academic style at 0 LLM tokens.
 */
export function formatCitationsDeterministically(
  sources: readonly ExtractedCitationSource[],
  format: AcademicPaperFormat
): string {
  if (sources.length === 0) return '';

  return sources
    .map((src) => {
      const doiPart = src.doi ? ` doi:${src.doi}.` : '';
      const urlPart = src.url ? ` Available: ${src.url}` : '';
      switch (format) {
        case 'ieee':
          return `[${src.index}] ${src.authors}, "${src.title}," ${src.venue || 'Technical Resource'}, ${src.year}.${doiPart}${urlPart}`;
        case 'acm':
          return `[${src.index}] ${src.authors}. ${src.year}. ${src.title}. ${src.venue || 'Online Technical Report'}.${doiPart}${urlPart}`;
        case 'nature':
          return `${src.index}. ${src.authors} ${src.title}. *${src.venue || 'Scientific Archive'}* (${src.year}).${doiPart}${urlPart}`;
        case 'general':
        default:
          return `[${src.index}] ${src.authors} (${src.year}). *${src.title}*. ${src.venue || 'Web Source'}.${doiPart}${urlPart}`;
      }
    })
    .join('\n');
}

/**
 * Deterministically generates a clean `.bib` BibTeX bibliography at 0 LLM tokens.
 */
export function generateBibtexFromSources(
  sources: readonly ExtractedCitationSource[]
): string {
  if (sources.length === 0) return '';
  return sources
    .map((src) => {
      const cleanTitle = src.title.replace(/[{}]/g, '');
      const cleanAuthor = src.authors.replace(/[{}]/g, '');
      const lines = [
        `@misc{${src.key},`,
        `  author = {${cleanAuthor}},`,
        `  title = {{${cleanTitle}}},`,
        `  year = {${src.year}},`,
      ];
      if (src.doi) lines.push(`  doi = {${src.doi}},`);
      if (src.url) lines.push(`  howpublished = {\\url{${src.url}}},`);
      lines.push('}');
      return lines.join('\n');
    })
    .join('\n\n');
}

/**
 * Deterministically audits in-text numeric citation keys (`[1]`, `[2, 3]`)
 * against the manuscript's References section (0 LLM tokens).
 */
export function auditCitationKeyConsistency(
  manuscriptMarkdown: string
): CitationAuditResult {
  const refHeaderMatch = manuscriptMarkdown.match(
    /^##\s*(?:\d+\.\s*)?(?:References|Bibliography|مراجع|منابع)\b/im
  );
  const splitIdx = refHeaderMatch?.index ?? manuscriptMarkdown.length;
  const body = manuscriptMarkdown.slice(0, splitIdx);
  const refsBlock = manuscriptMarkdown.slice(splitIdx);

  const citedKeys = new Set<string>();
  const citeRegex = /\[(\d+(?:\s*,\s*\d+)*)\]/g;
  let m: RegExpExecArray | null;
  while ((m = citeRegex.exec(body)) !== null) {
    for (const part of m[1].split(',')) {
      const num = part.trim();
      if (num) citedKeys.add(num);
    }
  }

  const definedKeys = new Set<string>();
  const refLineRegex = /^\s*(?:\[(\d+)\]|(\d+)\.)\s+\S/gm;
  while ((m = refLineRegex.exec(refsBlock)) !== null) {
    const key = m[1] || m[2];
    if (key) definedKeys.add(key);
  }

  const missingKeys: string[] = [];
  for (const k of citedKeys) {
    if (!definedKeys.has(k)) missingKeys.push(`[${k}]`);
  }

  const unusedKeys: string[] = [];
  for (const k of definedKeys) {
    if (!citedKeys.has(k)) unusedKeys.push(`[${k}]`);
  }

  return {
    totalCitations: citedKeys.size,
    totalReferences: definedKeys.size,
    missingKeys,
    unusedKeys,
    valid: missingKeys.length === 0,
  };
}

export async function runAcademicPaperMode(
  options: AcademicPaperRunOptions
): Promise<AcademicPaperRunResult> {
  const llm = options.deps?.llm ?? llmClient;
  const store = options.deps?.stateStore ?? pipelineStateStore;
  const spider = options.deps?.spider ?? spiderCrawlEngine;

  const startedAt = Date.now();
  const jobId =
    options.resumeJobId ||
    `paper_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const existingCheckpoint = options.resumeJobId
    ? await store.loadCheckpoint(options.resumeJobId)
    : null;
  const resumedFromCheckpoint = Boolean(existingCheckpoint);

  const det = await runDeterministicPreProcessor(options.prompt, {
    bypassCache: true,
    enableGreetingOffload: false,
    historyTurns: Math.floor((options.history?.length ?? 0) / 2),
  });

  const config: AcademicPaperConfig = {
    format: options.config.format || 'ieee',
    language: options.config.language || (det.preRoute.language === 'fa' ? 'fa' : 'en'),
    output: options.config.output || 'markdown_latex',
  };

  let heartbeatsReceived = 0;
  let tokensSaved = det.tokensSaved;
  const fallbackNotices: string[] = [];

  const sections: AcademicSectionProgress[] = [
    {
      id: 'abstract',
      labelEn: 'Abstract & Outline',
      labelFa: 'چکیده و ساختار',
      status: 'pending',
      model: ACADEMIC_MODELS.outline,
    },
    {
      id: 'intro',
      labelEn: 'Introduction & Related Work',
      labelFa: 'مقدمه و پیشینه پژوهش',
      status: 'pending',
      model: ACADEMIC_MODELS.academicProse,
    },
    {
      id: 'methodology',
      labelEn: 'Methodology & Equations',
      labelFa: 'روش‌شناسی و معادلات',
      status: 'pending',
      model: ACADEMIC_MODELS.technicalMath,
    },
    {
      id: 'results',
      labelEn: 'Results & Discussion',
      labelFa: 'نتایج و بحث علمی',
      status: 'pending',
      model: ACADEMIC_MODELS.technicalMath,
    },
    {
      id: 'references',
      labelEn: 'References & Peer-Review Polish',
      labelFa: 'مراجع و ویرایش داوری همتا',
      status: 'pending',
      model: ACADEMIC_MODELS.peerReviewPolish,
    },
  ];

  let citationAudit: CitationAuditResult | undefined;
  let bibtex = '';

  const buildLiveState = (patch?: Partial<OrchestrationLiveState>): OrchestrationLiveState => ({
    mode: 'academic-writer',
    jobId,
    startedAt,
    elapsedMs: Date.now() - startedAt,
    heartbeatsReceived,
    tokensSaved,
    resumedFromCheckpoint,
    canResume: true,
    academicConfig: config,
    academicSections: sections.map((s) => ({ ...s })),
    citationAudit,
    bibtex: bibtex || undefined,
    fallbackNotice: fallbackNotices.length > 0 ? fallbackNotices.join(' · ') : undefined,
    ...patch,
  });

  const emitState = (patch?: Partial<OrchestrationLiveState>) => {
    options.onStateChange?.(buildLiveState(patch));
  };

  const trackHeartbeat = (hb: SseHeartbeatPayload) => {
    heartbeatsReceived += 1;
    options.onHeartbeat?.(hb);
    emitState();
  };

  if (!existingCheckpoint) {
    await store.startPipeline({
      jobId,
      mode: 'academic-writer',
      prompt: det.sanitizedPrompt,
      language: config.language,
      metadata: { config, urlsDetected: det.preRoute.urls },
    });
  }

  const langDirective =
    config.language === 'fa'
      ? 'Write formal academic Persian (فارسی علمی و دانشگاهی) with standard English technical terms where appropriate and valid LaTeX math ($...$, $$...$$).'
      : 'Write publication-grade formal academic English with rigorous terminology and valid LaTeX math ($...$, $$...$$).';

  // ── STEP 1: LITERATURE EXTRACTION (0 TOKENS) & OUTLINE (GLM 5.3 Flash) ─────
  const step1Start = Date.now();
  sections[0].status = 'running';
  sections[0].startedAt = step1Start;
  emitState({
    phaseLabelEn: 'Step 1 · Extracting citations & drafting paper outline...',
    phaseLabelFa: 'مرحله ۱ · استخراج منابع علمی و طراحی ساختار مقاله...',
  });

  let sources =
    (await store.getStageOutput<ExtractedCitationSource[]>(jobId, 'sources')) ?? [];

  if (sources.length === 0 && det.preRoute.urls.length > 0) {
    try {
      const crawlCtrl = spider.start({
        seedUrl: det.preRoute.urls[0],
        strategy: 'relevance',
        maxDepth: 1,
        maxPages: 5,
        goalQuery: det.sanitizedPrompt,
        actor: options.actor,
        useBackendProxy: typeof window !== 'undefined',
        authBearerToken: options.authBearerToken,
        onHeartbeat: trackHeartbeat,
      });
      const onAbort = () => crawlCtrl.stop();
      options.signal?.addEventListener('abort', onAbort, { once: true });
      const crawlRes = await crawlCtrl.promise;
      options.signal?.removeEventListener('abort', onAbort);

      tokensSaved += crawlRes.tokensSavedByCompression;
      sources = crawlRes.pages
        .filter((p) => p.status === 'crawled')
        .map((p, idx) => {
          const yearMatch =
            (p.publishedDate || p.markdown).match(/\b(19|20)\d{2}\b/)?.[0] ??
            String(new Date().getFullYear());
          let hostAuthor = 'Web Reference';
          try {
            hostAuthor = new URL(p.canonicalUrl).hostname.replace(/^www\./, '');
          } catch {
            // Keep default
          }
          return {
            key: `ref${idx + 1}_${yearMatch}`,
            index: idx + 1,
            title: p.title || p.canonicalUrl,
            authors: hostAuthor,
            year: yearMatch,
            doi: extractDoiDeterministically(`${p.description} ${p.markdown}`),
            url: p.canonicalUrl,
            venue: hostAuthor,
            snippet: p.markdown.slice(0, 500),
          };
        });
      await store.saveStageComplete(jobId, 'sources', sources, {
        label: 'Zero-Token Citation Extraction',
        modelOrTool: 'spider-crawler',
      });
    } catch {
      // Proceed even if web extraction fails
    }
  }

  const groundedLiteratureBlock =
    sources.length > 0
      ? wrapUntrustedWebData(
          sources[0].url,
          sources
            .map(
              (s) =>
                `[${s.index}] ${s.title} (${s.authors}, ${s.year})${s.doi ? ` DOI:${s.doi}` : ''}\n${s.snippet}`
            )
            .join('\n\n')
        )
      : '';

  const runCheckpointedSection = async (
    stageKey: string,
    sectionIndex: number,
    modelId: string,
    sectionPrompt: string,
    temperature: number
  ): Promise<string> => {
    const cached = await store.getStageOutput<string>(jobId, stageKey);
    if (cached) {
      sections[sectionIndex].status = 'done';
      sections[sectionIndex].elapsedMs = 0;
      emitState();
      return cached;
    }

    const sStart = Date.now();
    sections[sectionIndex].status = 'running';
    sections[sectionIndex].startedAt = sStart;
    sections[sectionIndex].model = modelId;
    await store.markStageRunning(
      jobId,
      stageKey,
      sections[sectionIndex].labelEn,
      modelId
    );
    emitState();

    const res = await llm.chat({
      prompt: sectionPrompt,
      modelId,
      temperature,
      stream: true,
      bypassCache: true,
      actor: options.actor,
      signal: options.signal,
      onHeartbeat: trackHeartbeat,
      onFallback: (fb) => {
        fallbackNotices.push(
          `${sections[sectionIndex].labelEn}: ${fb.fromModel} → ${fb.toModel} (${fb.reason})`
        );
        emitState();
      },
    });

    tokensSaved += res.tokensEstimated.saved;
    sections[sectionIndex].status = 'done';
    sections[sectionIndex].model = res.modelId;
    sections[sectionIndex].elapsedMs = Date.now() - sStart;
    await store.saveStageComplete(jobId, stageKey, res.text, {
      label: sections[sectionIndex].labelEn,
      modelOrTool: res.modelId,
    });
    emitState();
    return res.text;
  };

  try {
    // Stage 1: Outline & Abstract (`GLM 5.3 Flash`)
    const outlineAndAbstract = await runCheckpointedSection(
      'section_abstract_outline',
      0,
      ACADEMIC_MODELS.outline,
      [
        `You are drafting a ${config.format.toUpperCase()} research manuscript.`,
        langDirective,
        'Produce: (1) an authoritative Paper Title as `# Title`, (2) `## Abstract` (150–220 words), and (3) concise key bullets outlining Introduction, Related Work, Methodology, Results/Analysis, Discussion, and Conclusion.',
        `Research Topic:\n${det.sanitizedPrompt}`,
        groundedLiteratureBlock
          ? `Extracted Literature Evidence (cite using [1], [2], etc.):\n${groundedLiteratureBlock}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      0.3
    );

    // Stage 2A: Introduction & Related Work (`Gemini 3.5`)
    emitState({
      phaseLabelEn: 'Step 2 · Drafting Introduction & Related Work (Gemini 3.5)...',
      phaseLabelFa: 'مرحله ۲ · نگارش مقدمه و پیشینه پژوهش (Gemini 3.5)...',
    });
    const introAndRelated = await runCheckpointedSection(
      'section_intro_related',
      1,
      ACADEMIC_MODELS.academicProse,
      [
        `Continue this ${config.format.toUpperCase()} manuscript.`,
        langDirective,
        'Draft `## 1. Introduction` and `## 2. Related Work` with cohesive academic prose and numbered in-text citations `[1]`, `[2]`, etc. matching the extracted literature where available.',
        `Manuscript Title & Abstract:\n${outlineAndAbstract}`,
        groundedLiteratureBlock
          ? `Extracted Literature:\n${groundedLiteratureBlock}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      0.35
    );

    // Stage 2B: Methodology & Equations (`Nemotron Ultra 550B`)
    emitState({
      phaseLabelEn: 'Step 2 · Drafting Methodology & LaTeX Equations (Nemotron Ultra 550B)...',
      phaseLabelFa: 'مرحله ۲ · نگارش روش‌شناسی و معادلات ریاضی LaTeX (Nemotron Ultra 550B)...',
    });
    const methodologySection = await runCheckpointedSection(
      'section_methodology',
      2,
      ACADEMIC_MODELS.technicalMath,
      [
        `Draft the technical \`## 3. Methodology\` section for this ${config.format.toUpperCase()} paper.`,
        langDirective,
        'Include formal mathematical definitions, algorithmic steps, and display equations wrapped in `$$...$$` plus inline variables in `$...$`.',
        `Topic:\n${det.sanitizedPrompt}`,
        `Paper Outline & Abstract:\n${outlineAndAbstract}`,
      ].join('\n\n'),
      0.25
    );

    // Stage 2C: Results, Discussion & Conclusion (`Nemotron Ultra 550B` + `Gemini 3.5`)
    emitState({
      phaseLabelEn: 'Step 2 · Drafting Results, Analysis & Conclusion...',
      phaseLabelFa: 'مرحله ۲ · نگارش نتایج، تحلیل کمی، بحث و نتیجه‌گیری...',
    });
    const resultsSection = await runCheckpointedSection(
      'section_results_discussion',
      3,
      ACADEMIC_MODELS.technicalMath,
      [
        `Draft \`## 4. Results and Analysis\`, \`## 5. Discussion\`, and \`## 6. Conclusion\` for this ${config.format.toUpperCase()} paper.`,
        langDirective,
        'Include quantitative comparison tables (Markdown tables), error/complexity analysis, limitations, and future work.',
        `Methodology Draft:\n${methodologySection.slice(0, 2400)}`,
      ].join('\n\n'),
      0.3
    );

    // Deterministic Reference Formatting & BibTeX Generation (0 LLM tokens)
    const formattedRefs = formatCitationsDeterministically(sources, config.format);
    bibtex = generateBibtexFromSources(sources);

    const assembledDraft = [
      outlineAndAbstract.trim(),
      introAndRelated.trim(),
      methodologySection.trim(),
      resultsSection.trim(),
      formattedRefs
        ? `## References\n\n${formattedRefs}`
        : '## References\n\n[1] Primary sources and foundational works cited in the text.',
    ].join('\n\n');

    // Stage 3: Deterministic Citation-Key Audit (0 tokens) + Kimi K3.1 Pro Polish
    citationAudit = auditCitationKeyConsistency(assembledDraft);
    const step3Start = Date.now();
    sections[4].status = 'running';
    sections[4].startedAt = step3Start;
    sections[4].model = ACADEMIC_MODELS.peerReviewPolish;
    emitState({
      phaseLabelEn: `Step 3 · Citation audit (${citationAudit.valid ? 'valid' : `${citationAudit.missingKeys.length} missing keys`}) & Peer-Review Polish (Kimi K3.1 Pro)...`,
      phaseLabelFa: `مرحله ۳ · بررسی ارجاعات و ویرایش نهایی داوری همتا (Kimi K3.1 Pro)...`,
    });

    const cachedPolished = await store.getStageOutput<string>(
      jobId,
      'section_polished_final'
    );

    let finalManuscript = cachedPolished ?? '';
    if (!finalManuscript) {
      const auditDirective = citationAudit.valid
        ? 'All numeric citation keys match the References list; preserve exact citation numbers.'
        : `Deterministic citation audit flagged missing keys (${citationAudit.missingKeys.join(', ')}) and unused keys (${citationAudit.unusedKeys.join(', ')}). Reconcile every in-text citation key with the References section.`;

      const polishRes = await llm.chat({
        prompt: [
          `You are a Senior Peer Reviewer polishing a ${config.format.toUpperCase()} manuscript for publication.`,
          langDirective,
          auditDirective,
          'Ensure seamless transitions between sections, preserve ALL LaTeX `$$...$$` equations and Markdown tables intact, and output the complete, publication-ready Markdown + LaTeX paper.',
          `Assembled Draft:\n${assembledDraft}`,
        ].join('\n\n'),
        modelId: ACADEMIC_MODELS.peerReviewPolish,
        temperature: 0.2,
        stream: true,
        bypassCache: true,
        actor: options.actor,
        signal: options.signal,
        onHeartbeat: trackHeartbeat,
        onFallback: (fb) => {
          fallbackNotices.push(
            `Peer-Review Polish: ${fb.fromModel} → ${fb.toModel} (${fb.reason})`
          );
          emitState();
        },
        onDelta: (d) => {
          if (d.text) {
            finalManuscript += d.text;
            options.onDelta?.(d.text);
          }
        },
      });

      if (!finalManuscript && polishRes.text) {
        finalManuscript = polishRes.text;
        options.onDelta?.(finalManuscript);
      }

      sections[4].model = polishRes.modelId;
      await store.saveStageComplete(jobId, 'section_polished_final', finalManuscript, {
        label: 'Peer-Review Polish',
        modelOrTool: polishRes.modelId,
      });
    } else {
      options.onDelta?.(finalManuscript);
    }

    // Re-run deterministic citation audit on final polished paper
    citationAudit = auditCitationKeyConsistency(finalManuscript);
    sections[4].status = 'done';
    sections[4].elapsedMs = Date.now() - step3Start;

    await store.setStatus(jobId, 'completed', {
      tokensSaved,
      citationAudit,
    });

    const doneState = buildLiveState({
      canResume: false,
      phaseLabelEn: `Publication-ready ${config.format.toUpperCase()} manuscript complete.`,
      phaseLabelFa: `نگارش و ویرایش نهایی مقاله علمی (${config.format.toUpperCase()}) تکمیل شد.`,
    });
    options.onStateChange?.(doneState);

    return {
      jobId,
      ok: true,
      manuscriptMarkdown: finalManuscript,
      bibtex,
      sources,
      citationAudit,
      state: doneState,
      stoppedByUser: false,
      tokensSaved,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (isManualAbortError(err) || options.signal?.aborted) {
      await store.setStatus(jobId, 'cancelled');
      const stoppedState = buildLiveState({
        stoppedByUser: true,
        phaseLabelEn: 'Academic Paper drafting stopped by user (completed sections checkpointed).',
        phaseLabelFa: 'نگارش مقاله توسط کاربر متوقف شد (بخش‌های تکمیل‌شده ذخیره شدند).',
      });
      options.onStateChange?.(stoppedState);
      return {
        jobId,
        ok: false,
        manuscriptMarkdown: '',
        bibtex,
        sources,
        citationAudit: citationAudit ?? {
          totalCitations: 0,
          totalReferences: sources.length,
          missingKeys: [],
          unusedKeys: [],
          valid: true,
        },
        state: stoppedState,
        stoppedByUser: true,
        tokensSaved,
        elapsedMs: Date.now() - startedAt,
      };
    }

    await store.setStatus(jobId, 'failed');
    throw err;
  }
}
