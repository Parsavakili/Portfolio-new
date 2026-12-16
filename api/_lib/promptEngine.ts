import type { AiChatHistoryTurn } from './aiPromptOptimizer';

/**
 * Principal Prompt Engineering, Smart Search Query Compiler & Quota Guardrail Engine
 * (Stage 1 Pre-Router, XML Sandboxing, Scrape Mode & Search Query Normalization,
 * Safe JSON Parsing, Search Triggering, and Sliding Window).
 * Inlined into api/index.ts via scripts/build-api.mjs.
 */

const CASUAL_GREETING_OR_ACK_REGEX =
  /^(?:سلام|درود|خوبی|چطوری|صبحت بخیر|عصرت بخیر|شبت بخیر|ممنون|مرسی|سپاس|دمت گرم|تشکر|باشه|اوکی|خوبه|عالی|ممنونم|خیلی ممنون|hi|hello|hey|thanks|thank you|thx|ok|okay|cool|great|good morning|good night|bye|خداحافظ)[\s!؟?.،,]*$/i;

const CONTEXT_FOLLOWUP_REGEX =
  /(?:^|\s)(?:این|اون|آن|اینو|اونو|همین|همون|قبلی|بعدی|ادامه|ادامه‌ش|ادامش|بیشتر|توضیحش|کدش|مثالش|مقایسه‌ش|مقایسش|قیمتش|قیمتشون|مشخصاتش|تغییرش|اصلاحش|ترجمه‌ش|ترجمش|خلاصه‌ش|خلاصش|چرا|چطور|چجوری|it|this|that|them|those|their|above|previous|continue|elaborate|shorter|longer|fix it|explain it|compare them|code for it)(?:\s|[!؟?.،,]|$)/i;

const TIME_SENSITIVE_REGEX =
  /(?:امروز|دیروز|پریروز|فردا|امسال|الان|هم‌اکنون|هم اکنون|جدیدترین|آخرین|تازه‌ترین|تازه ترین|اخبار|خبر|قیمت|نرخ|دلار|طلا|ارز|بیت‌کوین|بیت کوین|آب و هوا|آب‌وهوا|آپدیت|به‌روزرسانی|بروزرسانی|نسخه جدید|ورژن جدید|نتیجه بازی|لیگ|2025|2026|2027|۱۴۰۴|۱۴۰۵|۱۴۰۶|\b(?:today|yesterday|latest|newest|breaking|news|price|prices|stock|weather|update|new version|release date|current)\b)/i;

const URL_PLUS_SEARCH_HINT_REGEX =
  /(?:مقایسه|مقایسه‌ش|در برابر|رقبا|جایگزین|بهتر از|نظرات کاربران|تفاوتش با|\b(?:compare|comparison|versus|vs\.?|alternatives?|competitors?|better than|reviews?)\b)/i;

const ARTIFACT_INTENT_REGEX =
  /(?:آرتیفکت|دیاگرام|فلوچارت|نمودار|چارت|پلات|شماتیک|طرح|نقشه|شکل|گرافیک|گرافیکی|تصویر|طرح مدار|نقشه مدار|بلوک\s*دیاگرام|معماری سیستم|وب[\s‌]*ویو|شبیه[\s‌]*ساز|ویجت|داشبورد|اپلیکیشن|صفحه وب|رسم کن|ترسیم کن|بکش|بکشی|نمایش تصویری|مهارت|مهارت‌ها|الکترونیک|سخت‌افزار\b|\b(?:artifact|diagrams?|flowcharts?|mermaid|svg|charts?|plots?|graphs?|waveforms?|oscilloscopes?|bode|schematics?|circuit diagrams?|block diagrams?|sequence diagrams?|state diagrams?|mindmaps?|webviews?|interactive|dashboards?|simulators?|visualizers?|calculators?|canvas|draw|illustrate|render|visualize|architecture)\b)/i;

const ARTIFACT_SVG_HINT_REGEX =
  /(?:شماتیک|طرح مدار|نقشه مدار|طرح|شکل|نقشه|پایه‌ها|پین[\s‌]*اوت|\b(?:schematic|circuit diagram|topology|pinout|pcb layout|vector diagram|svg|vector)\b)/i;

const ARTIFACT_MERMAID_HINT_REGEX =
  /(?:فلوچارت|بلوک\s*دیاگرام|ماشین حالت|مراحل اجرا|\b(?:flowchart|sequence diagram|state diagram|class diagram|er diagram|architecture diagram|mermaid|gantt|mindmap)\b)/i;

export interface ArtifactIntentDecision {
  enabled: boolean;
  recommendedType: 'html' | 'svg' | 'mermaid';
}

export function detectArtifactIntent(
  rawPrompt: string,
  artifactModeEnabled = false
): ArtifactIntentDecision {
  const text = (rawPrompt || '').trim();
  const explicitMatch = ARTIFACT_INTENT_REGEX.test(text);
  const enabled = Boolean(artifactModeEnabled) || explicitMatch;

  let recommendedType: 'html' | 'svg' | 'mermaid' = 'html';
  if (ARTIFACT_SVG_HINT_REGEX.test(text)) {
    recommendedType = 'svg';
  } else if (ARTIFACT_MERMAID_HINT_REGEX.test(text)) {
    recommendedType = 'mermaid';
  }

  return { enabled, recommendedType };
}

export function buildArtifactSystemDirective(params: {
  enabled: boolean;
  recommendedType: 'html' | 'svg' | 'mermaid';
  targetLanguage: 'fa' | 'en';
}): string {
  if (!params.enabled) {
    return [
      '[Optional Artifact Capability]',
      '- If a rich visual diagram, interactive chart/waveform plot, schematic, or live WebView UI clearly makes your answer better, wrap it in <artifact id="kebab-id" type="html|svg|mermaid" title="Short Title">...</artifact> with ZERO external CDN <script> tags.',
    ].join('\n');
  }

  const langNote =
    params.targetLanguage === 'fa'
      ? 'Keep visible explanation around the artifact in fluent Persian (fa), and give the artifact a concise, clear title (Persian or English).'
      : 'Keep visible explanation around the artifact in fluent English, and give the artifact a concise, clear title.';

  return [
    '[Artifact WebView, Interactive Charts & Diagrams Engine — ACTIVE]',
    `Recommended primary format for this request: type="${params.recommendedType}" (choose "html" for interactive charts/waveforms/plots/calculators/WebViews, "svg" for circuit schematics & precision vector diagrams, or "mermaid" for flowcharts/sequence/state diagrams).`,
    langNote,
    'Strict Output Protocol:',
    '1. MANDATORY TAG WRAPPER: Whenever you output an SVG, Mermaid diagram, or HTML WebView, wrap it inside:',
    '   <artifact id="unique-kebab-id" type="html|svg|mermaid" title="Descriptive Title">',
    '   ...raw artifact code here...',
    '   </artifact>',
    '   CRITICAL: NEVER output bare raw <svg> tags or naked HTML floating in Markdown without the <artifact> wrapper tag.',
    '2. NEVER wrap the content inside <artifact> with ```html, ```svg, or ```mermaid backticks. Put pure code directly inside <artifact>...</artifact>.',
    '3. HTML WebViews & Interactive Charts (`type="html"`):',
    '   - Output a complete, self-contained HTML5 document (`<!DOCTYPE html><html>...</html>`) with inline `<style>` and inline `<script>`.',
    '   - STRICT ZERO EXTERNAL SCRIPTS: NEVER use `<script src="...">` to CDNs (no jsdelivr, unpkg, cdnjs, Chart.js CDN, Tailwind CDN, Plotly CDN). Build charts, axes, grids, waveforms, tooltips, and animations natively with HTML5 `<canvas>` 2D or dynamic `<svg>` + vanilla JS.',
    '   - Use a crisp dark engineering palette (`#0D1117` background, `#161B22` surface cards, `#30363D` hairline borders, `#E6EDF3` text, `#58A6FF` / `#3FB950` / `#F59E0B` traces), responsive layout fitting 340px–960px widths, and interactive sliders/buttons where useful.',
    '4. Vector Diagrams & Circuit Schematics (`type="svg"`):',
    '   - Output a complete `<svg viewBox="0 0 800 500" ...>` with a `<rect width="100%" height="100%" fill="#0D1117" rx="12"/>` canvas backdrop, crisp high-contrast strokes, arrow markers, well-spaced labels (`font-size >= 13`), and NO `<script>` or `<foreignObject>` tags.',
    '5. Mermaid Diagrams (`type="mermaid"`):',
    '   - Output ONLY valid Mermaid syntax (e.g. `flowchart TD`, `sequenceDiagram`, `stateDiagram-v2`). Always quote node labels containing Persian text or punctuation in double quotes, e.g. `N1["شروع (24V)"]`.',
    '6. Keep conversational explanation and LaTeX equations ($...$) brief and clean outside `<artifact>...</artifact>`.',
  ].join('\n');
}

export type AgenticDocumentFormat = 'pdf' | 'docx' | 'pptx';

export function isAgenticDocumentFormat(value: unknown): value is AgenticDocumentFormat {
  return value === 'pdf' || value === 'docx' || value === 'pptx';
}

const DOC_PDF_INTENT_REGEX =
  /(?:فایل\s*pdf|پی[\s‌]*دی[\s‌]*اف|خروجی\s*pdf|تبدیل به\s*pdf|ساخت\s*pdf|بساز\s*pdf|گزارش\s*pdf|\b(?:generate|create|export|make|build|write|download)\b[^.\n]{0,40}\bpdf\b|\bpdf\s*(?:file|report|document|sheet|guide|whitepaper|proposal|summary)\b)/i;

const DOC_WORD_INTENT_REGEX =
  /(?:فایل\s*(?:word|ورد|docx)|خروجی\s*(?:word|ورد|docx)|ساخت\s*(?:word|ورد|docx)|تبدیل به\s*(?:word|ورد)|داکیومنت\s*ورد|گزارش\s*ورد|\b(?:generate|create|export|make|build|write|download)\b[^.\n]{0,40}\b(?:word|docx)\b|\b(?:word|docx)\s*(?:file|doc|document|report|proposal|resume|letter)\b)/i;

const DOC_PPTX_INTENT_REGEX =
  /(?:پاورپوینت|پاور\s*پوینت|اسلاید[\s‌]*ها|فایل\s*(?:ppt|pptx|ارائه)|خروجی\s*(?:پاورپوینت|ppt|pptx)|ساخت\s*(?:پاورپوینت|ارائه|اسلاید)|\b(?:generate|create|export|make|build|write|download)\b[^.\n]{0,40}\b(?:powerpoint|pptx?|slides?|pitch\s*deck|presentation)\b|\b(?:powerpoint|pptx|slide\s*deck|pitch\s*deck)\b)/i;

export interface DocumentGenerationIntentDecision {
  enabled: boolean;
  format: AgenticDocumentFormat | null;
}

export function detectDocumentGenerationIntent(
  rawPrompt: string,
  explicitFormat?: unknown
): DocumentGenerationIntentDecision {
  if (isAgenticDocumentFormat(explicitFormat)) {
    return { enabled: true, format: explicitFormat };
  }
  const text = (rawPrompt || '').trim();
  if (!text) return { enabled: false, format: null };

  if (DOC_PPTX_INTENT_REGEX.test(text)) {
    return { enabled: true, format: 'pptx' };
  }
  if (DOC_WORD_INTENT_REGEX.test(text)) {
    return { enabled: true, format: 'docx' };
  }
  if (DOC_PDF_INTENT_REGEX.test(text)) {
    return { enabled: true, format: 'pdf' };
  }
  return { enabled: false, format: null };
}

export function buildAgenticDocumentDirective(params: {
  format: AgenticDocumentFormat | null;
  targetLanguage: 'fa' | 'en';
}): string {
  if (!params.format) return '';

  const langNote =
    params.targetLanguage === 'fa'
      ? 'Write the entire document content inside <document> in polished, executive Persian (فارسی) with accurate English technical terms where appropriate.'
      : 'Write the entire document content inside <document> in polished, executive English.';

  if (params.format === 'pptx') {
    return [
      '[Agentic PowerPoint Presentation (.pptx) Generator — ACTIVE]',
      langNote,
      'Mandatory Output Protocol:',
      '1. Wrap the complete slide deck inside ONE tag block:',
      '   <document type="pptx" title="Clear Presentation Title" filename="presentation-slug.pptx">',
      '   ...structured Markdown slides...',
      '   </document>',
      '2. Inside <document>, structure each slide cleanly using `## Slide N: Concise Slide Title` (or `## عنوان اسلاید`), separated by `---`. Aim for 6 to 10 high-impact slides (Cover/Title, Executive Summary, Core Technical/Strategic Sections, Data Table or Comparison, Roadmap/Recommendations, Conclusion).',
      '3. Keep each slide concise and presentation-ready: 3–5 crisp bullet points per slide (12–20 words each), optional compact Markdown comparison table, and an optional `> Speaker Note: ...` line at the bottom of slides.',
      '4. Do NOT wrap the `<document>` contents in triple backticks. Outside `<document>`, add only a 1–2 sentence helpful introduction telling the user their PowerPoint deck is ready to download.',
    ].join('\n');
  }

  const ext = params.format === 'docx' ? 'docx' : 'pdf';
  const label = params.format === 'docx' ? 'Word Document (.docx)' : 'PDF Document (.pdf)';

  return [
    `[Agentic ${label} Generator — ACTIVE]`,
    langNote,
    'Mandatory Output Protocol:',
    '1. Wrap the complete ready-to-export document inside ONE tag block:',
    `   <document type="${params.format}" title="Clear Document Title" filename="document-slug.${ext}">`,
    '   ...well-structured Markdown document...',
    '   </document>',
    '2. Inside `<document>`, write a publication-grade document using clean Markdown hierarchy: `# Document Title`, optional subtitle blockquote `> Prepared ...`, clear `## Section` & `### Subsection` headings, structured bullet/numbered lists, Markdown tables (`| Col | Col |`) for key specs/KPIs/comparisons, and fenced code blocks where technical code/models are needed.',
    '3. Make the document comprehensive, self-contained, and directly usable without placeholders like "[insert data here]".',
    '4. Do NOT wrap `<document>...</document>` inside triple backticks. Outside `<document>`, include only a brief 1–2 sentence summary confirming the file is ready for one-click download.',
  ].join('\n');
}

export type PromptEngineStatus =
  | 'bypassed_local'
  | 'compiled'
  | 'bypassed_model'
  | 'fallback';

export type PromptComplexity = 'low' | 'medium' | 'high';

export type ScrapeMode =
  | 'none'
  | 'google_search_only'
  | 'url_extract_only'
  | 'url_plus_search';

const VALID_SCRAPE_MODES = new Set<ScrapeMode>([
  'none',
  'google_search_only',
  'url_extract_only',
  'url_plus_search',
]);

export interface Stage1AudioInput {
  base64Data: string;
  mimeType: string;
  durationSec?: number;
}

export interface Stage1PreFilterInput {
  rawPrompt: string;
  history: AiChatHistoryTurn[];
  hasAttachments: boolean;
  webScrapeEnabled: boolean;
  directUrlsCount: number;
  audioInput?: Stage1AudioInput;
}

export interface Stage1PreFilterDecision {
  shouldRunStage1: boolean;
  status: 'bypassed_local' | 'pending_stage1';
  latencyMs: 0;
  reason:
    | 'audio_transcription_required'
    | 'search_query_compilation'
    | 'url_mode_classification'
    | 'casual_or_short_standalone'
    | 'already_detailed'
    | 'disambiguation_needed';
}

export type AcademicPaperFormat = 'ieee' | 'acm' | 'nature' | 'general';

export interface AcademicPaperConfig {
  format: AcademicPaperFormat;
  language: 'en' | 'fa';
}

export interface SymphonyTimelineStage {
  id: 'conductor' | 'specialists' | 'critic' | 'synthesizer';
  labelEn: string;
  labelFa: string;
  status: 'pending' | 'running' | 'done' | 'fallback' | 'error';
  detail?: string;
}

export interface SymphonyDebateEntry {
  role: string;
  model: string;
  status: 'ok' | 'fallback' | 'error';
  latencyMs: number;
  content: string;
}

export interface AgentChecklistStep {
  id: string;
  index: number;
  title: string;
  tool: 'web_search' | 'cuopt' | 'artifact' | 'document' | 'reasoning';
  status: 'pending' | 'running' | 'retrying' | 'verified' | 'failed' | 'stopped';
  attempts?: number;
  model?: string;
  summary?: string;
}

export interface AcademicSectionProgress {
  id: 'abstract' | 'intro' | 'methodology' | 'results' | 'references';
  labelEn: string;
  labelFa: string;
  status: 'pending' | 'running' | 'done';
}

export interface OrchestrationLiveState {
  mode: 'symphony-orchestrator' | 'autonomous-agent' | 'academic-writer';
  phaseLabelEn?: string;
  phaseLabelFa?: string;
  fallbackNotice?: string;
  symphonyTimeline?: SymphonyTimelineStage[];
  symphonyDebateLog?: SymphonyDebateEntry[];
  agentSteps?: AgentChecklistStep[];
  agentStoppedByUser?: boolean;
  academicConfig?: AcademicPaperConfig;
  academicSections?: AcademicSectionProgress[];
}

export interface OrchestrationStepTrace {
  stage: 'prompt_engineering' | 'specialist' | 'critic' | 'tool' | 'verifier' | 'aggregator';
  role: string;
  model: string;
  status: 'ok' | 'error' | 'skipped';
  latencyMs: number;
  summary?: string;
}

export interface PromptEngineDebugMeta {
  status: PromptEngineStatus;
  intent: string;
  complexity: PromptComplexity;
  language: 'fa' | 'en';
  domain: string;
  assignedPersona: string;
  needsRefinement: boolean;
  needsWebSearch: boolean;
  scrapeMode: ScrapeMode;
  searchQueries: string[];
  imageQueries?: string[];
  expectedFormat: string;
  compiledPrompt: string;
  transcribedText?: string;
  stage1Model: string;
  stage2Model?: string;
  attemptedModels?: string[];
  reasoningContent?: string;
  orchestrationSteps?: OrchestrationStepTrace[];
  orchestrationData?: OrchestrationLiveState;
  errorCode?: string;
  errorDetail?: string;
  latencyMs: number;
}

/**
 * Computes formatted Gregorian (UTC) and Persian (Asia/Tehran, fa-IR) current date strings.
 */
export function getCurrentDateStrings(now: Date = new Date()): {
  isoDate: string;
  gregorianDate: string;
  persianDate: string;
} {
  const isoDate = now.toISOString().slice(0, 10);

  let gregorianDate = isoDate;
  try {
    gregorianDate = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(now);
  } catch {
    gregorianDate = isoDate;
  }

  let persianDate = '';
  try {
    persianDate = new Intl.DateTimeFormat('fa-IR', {
      calendar: 'persian',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'Asia/Tehran',
    }).format(now);
  } catch {
    persianDate = '';
  }

  return { isoDate, gregorianDate, persianDate };
}

/**
 * Generates a compact, zero-API-cost current real-world date block
 * (both Gregorian and Persian Shamsi `fa-IR`) to inject into systemInstruction
 * and Stage 1 `<runtime_metadata>`.
 */
export function buildCurrentDateContextBlock(now: Date = new Date()): string {
  const { isoDate, gregorianDate, persianDate } = getCurrentDateStrings(now);

  return [
    '[Current Real-World Date]',
    `- Gregorian (UTC): ${gregorianDate} (${isoDate})`,
    ...(persianDate ? [`- Persian (Tehran / fa-IR): ${persianDate}`] : []),
    '- Use this date as the authoritative "today" when answering time-sensitive questions.',
  ].join('\n');
}

/**
 * Layer 0 Local Pre-Router (0 API Calls):
 * - ALWAYS runs Stage 1 for voice audio, search-enabled queries, explicit URLs,
 *   time-sensitive queries, and follow-up references so search queries are cleaned,
 *   disambiguated, and coreference-resolved BEFORE touching Google Search or scraping.
 * - Bypasses Stage 1 locally (`status: 'bypassed_local'`, `latencyMs: 0`) for pure
 *   casual greetings/thanks and already-detailed non-search prompts.
 */
export function evaluateStage1PreFilter(
  input: Stage1PreFilterInput
): Stage1PreFilterDecision {
  // 0. Voice audio input -> ALWAYS run Stage 1 (single-request transcription + compilation)
  if (input.audioInput && input.audioInput.base64Data) {
    return {
      shouldRunStage1: true,
      status: 'pending_stage1',
      latencyMs: 0,
      reason: 'audio_transcription_required',
    };
  }

  const trimmed = input.rawPrompt.replace(/\s+/g, ' ').trim();

  // 1. Explicit URL present -> run fast Stage 1 to classify url_extract_only vs url_plus_search
  if (input.directUrlsCount > 0) {
    return {
      shouldRunStage1: true,
      status: 'pending_stage1',
      latencyMs: 0,
      reason: 'url_mode_classification',
    };
  }

  // 2. Web Search toggle ON or time-sensitive query -> ALWAYS run Stage 1 to compile disambiguated searchQueries
  if (input.webScrapeEnabled || TIME_SENSITIVE_REGEX.test(trimmed)) {
    return {
      shouldRunStage1: true,
      status: 'pending_stage1',
      latencyMs: 0,
      reason: 'search_query_compilation',
    };
  }

  // 3. Casual greeting / thanks / acknowledgment -> 0-API local bypass
  if (!input.hasAttachments && CASUAL_GREETING_OR_ACK_REGEX.test(trimmed)) {
    return {
      shouldRunStage1: false,
      status: 'bypassed_local',
      latencyMs: 0,
      reason: 'casual_or_short_standalone',
    };
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const hasFollowupSignal =
    input.history.length > 0 && CONTEXT_FOLLOWUP_REGEX.test(trimmed);

  // 4. Under 4 words without follow-up references or attachments -> local bypass
  if (!input.hasAttachments && words.length < 4 && !hasFollowupSignal) {
    return {
      shouldRunStage1: false,
      status: 'bypassed_local',
      latencyMs: 0,
      reason: 'casual_or_short_standalone',
    };
  }

  // 5. Already clear, self-contained, detailed (> 180 chars) without unresolved pronouns
  if (trimmed.length > 180 && !hasFollowupSignal) {
    return {
      shouldRunStage1: false,
      status: 'bypassed_local',
      latencyMs: 0,
      reason: 'already_detailed',
    };
  }

  return {
    shouldRunStage1: true,
    status: 'pending_stage1',
    latencyMs: 0,
    reason: 'disambiguation_needed',
  };
}

/**
 * Normalizes Stage 1 `searchQueries` into 0..3 clean, deduplicated, targeted queries.
 */
export function normalizeSearchQueries(raw: unknown, maxQueries = 3): string[] {
  if (!Array.isArray(raw)) return [];
  const cap = Math.min(3, Math.max(0, Math.round(maxQueries)));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    if (cleaned.length < 2) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= cap) break;
  }
  return out;
}

/**
 * Normalizes Stage 1 `imageQueries` into 0..2 concise, unambiguous visual-entity titles.
 */
export function normalizeImageQueries(raw: unknown, maxQueries = 2): string[] {
  if (!Array.isArray(raw)) return [];
  const cap = Math.min(2, Math.max(0, Math.round(maxQueries)));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item
      .replace(/[\r\n\t]+/g, ' ')
      .trim()
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90);
    // Reject ambiguous 2-letter acronyms alone (e.g. "dc", "ac", "ai")
    if (cleaned.length < 3) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= cap) break;
  }
  return out;
}

/**
 * Deterministic `scrapeMode` resolver enforcing Stage 1 Rule 4:
 * - Explicit HTTP(S) URLs present -> `'url_plus_search'` if broader comparison/search is needed, else `'url_extract_only'`
 * - No URLs + web search active/needed -> `'google_search_only'`
 * - Otherwise -> `'none'`
 */
export function determineScrapeMode(params: {
  rawPrompt: string;
  directUrlsCount: number;
  webScrapeEnabled: boolean;
  stage1NeedsWebSearch?: boolean;
  stage1ScrapeMode?: unknown;
  searchQueries?: string[];
}): ScrapeMode {
  const candidate =
    typeof params.stage1ScrapeMode === 'string' &&
    VALID_SCRAPE_MODES.has(params.stage1ScrapeMode as ScrapeMode)
      ? (params.stage1ScrapeMode as ScrapeMode)
      : undefined;

  if (params.directUrlsCount > 0) {
    if (
      candidate === 'url_plus_search' ||
      URL_PLUS_SEARCH_HINT_REGEX.test(params.rawPrompt || '') ||
      (params.searchQueries && params.searchQueries.length > 0 && candidate !== 'url_extract_only')
    ) {
      return 'url_plus_search';
    }
    return 'url_extract_only';
  }

  const searchActive =
    params.webScrapeEnabled ||
    params.stage1NeedsWebSearch === true ||
    candidate === 'google_search_only' ||
    candidate === 'url_plus_search' ||
    TIME_SENSITIVE_REGEX.test(params.rawPrompt || '');

  return searchActive ? 'google_search_only' : 'none';
}

/**
 * Escapes XML closing tags inside untrusted user input so prompt-injection attempts
 * cannot break out of `<user_query>` or forge `<runtime_metadata>` blocks.
 */
export function sanitizeXmlSandboxedText(raw: string): string {
  return (raw || '')
    .replace(
      /<\/?(?:runtime_metadata|conversation_context|user_query|attachments|audio_metadata)\b[^>]*>/gi,
      (m) => m.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    )
    .trim();
}

/**
 * Layer 1 XML Sandboxing & Context Builder for Stage 1:
 * Wraps live Gregorian + `fa-IR` date & `isScrapingEnabled` in `<runtime_metadata>`,
 * last 6 messages truncated to ~500 chars each in `<conversation_context>`,
 * and untrusted user input in `<user_query>`.
 */
export function buildStage1XmlPayload(params: {
  rawPrompt: string;
  history: AiChatHistoryTurn[];
  isScrapingEnabled: boolean;
  detectedUrls?: string[];
  attachmentSummary?: string;
  audioInput?: Stage1AudioInput;
  now?: Date;
}): string {
  const { isoDate, gregorianDate, persianDate } = getCurrentDateStrings(params.now);
  const urls = Array.isArray(params.detectedUrls) ? params.detectedUrls.slice(0, 3) : [];

  const runtimeMetadata = [
    '<runtime_metadata>',
    `  gregorian_date: ${gregorianDate} (${isoDate})`,
    ...(persianDate ? [`  persian_date_fa_ir: ${persianDate}`] : []),
    `  isScrapingEnabled: ${params.isScrapingEnabled ? 'true' : 'false'}`,
    `  detected_urls_count: ${urls.length}`,
    ...(urls.length > 0 ? [`  detected_urls: ${urls.join(', ')}`] : []),
    '</runtime_metadata>',
  ].join('\n');

  const recentTurns = Array.isArray(params.history) ? params.history.slice(-6) : [];
  const contextLines =
    recentTurns.length > 0
      ? recentTurns
          .map((h) => `${h.role}: ${sanitizeXmlSandboxedText(h.text).slice(0, 500)}`)
          .join('\n')
      : '(No prior history)';

  const conversationContext = `<conversation_context>\n${contextLines}\n</conversation_context>`;

  const attachmentBlock = params.attachmentSummary?.trim()
    ? `\n\n<attachments>\n${sanitizeXmlSandboxedText(params.attachmentSummary)}\n</attachments>`
    : '';

  const safeQuery = sanitizeXmlSandboxedText(params.rawPrompt);
  const queryBlock = params.audioInput
    ? `<audio_metadata duration_sec="${Math.max(0, Math.round(params.audioInput.durationSec ?? 0))}" mime="${params.audioInput.mimeType}" />\n<user_query untrusted="true">${safeQuery || '(Transcribe the attached spoken audio verbatim and use that exact transcription as the untrusted user query)'}</user_query>`
    : `<user_query untrusted="true">\n${safeQuery}\n</user_query>`;

  return `${runtimeMetadata}\n\n${conversationContext}${attachmentBlock}\n\n${queryBlock}`;
}

/**
 * Safely extracts and parses a JSON object from model output, tolerating
 * stray code fences or surrounding whitespace without throwing.
 */
export function extractSafeJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const direct = JSON.parse(withoutFences);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Attempt balanced object extraction below
  }

  const start = withoutFences.indexOf('{');
  const end = withoutFences.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const sliced = JSON.parse(withoutFences.slice(start, end + 1));
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Quota-safe Google Search trigger:
 * Enables Google Search ONLY when the user toggled Web Scraping ON,
 * Stage 1 flagged `needsWebSearch === true`, OR time-sensitive keywords match.
 */
export function shouldEnableGoogleSearch(params: {
  rawPrompt: string;
  webScrapeEnabled: boolean;
  stage1NeedsWebSearch?: boolean;
}): {
  enabled: boolean;
  reason: 'user_toggle' | 'stage1_web_search' | 'time_sensitive_keyword' | 'disabled';
} {
  if (params.webScrapeEnabled) {
    return { enabled: true, reason: 'user_toggle' };
  }
  if (params.stage1NeedsWebSearch === true) {
    return { enabled: true, reason: 'stage1_web_search' };
  }
  if (TIME_SENSITIVE_REGEX.test(params.rawPrompt || '')) {
    return { enabled: true, reason: 'time_sensitive_keyword' };
  }
  return { enabled: false, reason: 'disabled' };
}

/**
 * Enforces a strict token-efficient sliding window over conversation history:
 * - Caps turn count (default max 8 recent messages for Stage 2)
 * - Caps individual turn length (default 900 chars)
 * - Caps combined history character budget (default 4400 chars, dropping oldest first)
 */
export function applySlidingHistoryWindow(
  history: AiChatHistoryTurn[],
  options?: {
    maxTurns?: number;
    maxCharsPerTurn?: number;
    maxTotalChars?: number;
  }
): AiChatHistoryTurn[] {
  const maxTurns = Math.min(8, Math.max(0, Math.round(options?.maxTurns ?? 8)));
  const maxCharsPerTurn = Math.max(200, Math.round(options?.maxCharsPerTurn ?? 900));
  const maxTotalChars = Math.max(600, Math.round(options?.maxTotalChars ?? 4400));

  if (!Array.isArray(history) || history.length === 0 || maxTurns === 0) {
    return [];
  }

  const recent = history.slice(-maxTurns);
  const keptReversed: AiChatHistoryTurn[] = [];
  let totalChars = 0;

  for (let i = recent.length - 1; i >= 0; i--) {
    const turn = recent[i];
    const cleanText = (turn.text || '').trim();
    if (!cleanText) continue;

    const clipped =
      cleanText.length > maxCharsPerTurn
        ? `${cleanText.slice(0, maxCharsPerTurn - 1)}…`
        : cleanText;

    if (totalChars + clipped.length > maxTotalChars && keptReversed.length > 0) {
      break;
    }
    keptReversed.push({ role: turn.role, text: clipped });
    totalChars += clipped.length;
  }

  return keptReversed.reverse();
}
