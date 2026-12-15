import type { AiChatHistoryTurn } from './aiPromptOptimizer';

/**
 * Zero-API-cost prompt efficiency & quota guard module
 * (inlined into api/index.ts via scripts/build-api.mjs).
 *
 * Responsibilities:
 * 1. Inject current real-world Gregorian + Persian (fa-IR) date into systemInstruction (0 API cost).
 * 2. Local heuristic pre-filter before Stage 1 prompt refiner (skips Stage 1 whenever unnecessary, saving ~50% RPM/RPD).
 * 3. Quota-safe Google Search trigger (only when user enabled Web Scraping toggle OR explicit time-sensitive keywords match).
 * 4. Token-efficient sliding-window conversation history trimmer.
 */

const CASUAL_GREETING_OR_ACK_REGEX =
  /^(?:سلام|درود|خوبی|چطوری|صبحت بخیر|عصرت بخیر|شبت بخیر|ممنون|مرسی|سپاس|دمت گرم|تشکر|باشه|اوکی|خوبه|عالی|ممنونم|خیلی ممنون|hi|hello|hey|thanks|thank you|thx|ok|okay|cool|great|good morning|good night|bye|خداحافظ)[\s!؟?.،,]*$/i;

const CONTEXT_FOLLOWUP_REGEX =
  /(?:^|\s)(?:این|اون|آن|اینو|اونو|همین|همون|قبلی|بعدی|ادامه|ادامه‌ش|ادامش|بیشتر|توضیحش|کدش|مثالش|مقایسه‌ش|مقایسش|تغییرش|اصلاحش|ترجمه‌ش|ترجمش|خلاصه‌ش|خلاصش|چرا|چطور|چجوری|it|this|that|them|those|above|previous|continue|elaborate|shorter|longer|fix it|explain it|compare them|code for it)(?:\s|[!؟?.،,]|$)/i;

const TIME_SENSITIVE_REGEX =
  /(?:امروز|دیروز|پریروز|فردا|امسال|الان|هم‌اکنون|هم اکنون|جدیدترین|آخرین|تازه‌ترین|تازه ترین|اخبار|خبر|قیمت|نرخ|دلار|طلا|ارز|بیت‌کوین|بیت کوین|آب و هوا|آب‌وهوا|آپدیت|به‌روزرسانی|بروزرسانی|نسخه جدید|ورژن جدید|نتیجه بازی|لیگ|2025|2026|2027|۱۴۰۴|۱۴۰۵|۱۴۰۶|\b(?:today|yesterday|latest|newest|breaking|news|price|stock|weather|update|new version|release date|current)\b)/i;

export interface Stage1PreFilterInput {
  rawPrompt: string;
  history: AiChatHistoryTurn[];
  hasAttachments: boolean;
  webScrapeEnabled: boolean;
  directUrlsCount: number;
}

export interface Stage1PreFilterDecision {
  shouldRunStage1: boolean;
  reason:
    | 'direct_url_scrape'
    | 'casual_or_short_standalone'
    | 'already_detailed'
    | 'web_scrape_single_call'
    | 'disambiguation_needed';
}

/**
 * Generates a compact, zero-API-cost current real-world date block
 * (both Gregorian and Persian Shamsi `fa-IR`) to inject into systemInstruction.
 */
export function buildCurrentDateContextBlock(now: Date = new Date()): string {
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

  return [
    '[Current Real-World Date]',
    `- Gregorian (UTC): ${gregorianDate} (${isoDate})`,
    ...(persianDate ? [`- Persian (Tehran / fa-IR): ${persianDate}`] : []),
    '- Use this date as the authoritative "today" when answering time-sensitive questions.',
  ].join('\n');
}

/**
 * Zero-API local heuristic pre-filter executed before Stage 1 prompt refinement.
 * Saves 50% RPM/RPD on casual messages, already-detailed prompts, and direct-URL
 * web scraping while preserving Stage 1 for ambiguous short follow-ups and vague
 * short technical queries.
 */
export function evaluateStage1PreFilter(
  input: Stage1PreFilterInput
): Stage1PreFilterDecision {
  const trimmed = input.rawPrompt.replace(/\s+/g, ' ').trim();

  // 1. Web Scraping mode (direct URL or live web search) -> go straight to single Stage 2 call (saves 50% RPM/RPD)
  if (input.webScrapeEnabled) {
    return {
      shouldRunStage1: false,
      reason: input.directUrlsCount > 0 ? 'direct_url_scrape' : 'web_scrape_single_call',
    };
  }

  // 2. Casual greeting / acknowledgement -> skip Stage 1
  if (!input.hasAttachments && CASUAL_GREETING_OR_ACK_REGEX.test(trimmed)) {
    return { shouldRunStage1: false, reason: 'casual_or_short_standalone' };
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  const hasFollowupSignal =
    input.history.length > 0 && CONTEXT_FOLLOWUP_REGEX.test(trimmed);

  // 3. Under 4 words without context-dependent pronouns or attachments -> skip Stage 1
  if (!input.hasAttachments && words.length < 4 && !hasFollowupSignal) {
    return { shouldRunStage1: false, reason: 'casual_or_short_standalone' };
  }

  // 4. Already clear, self-contained, and detailed (> 180 chars) without unresolved follow-up
  if (trimmed.length > 180 && !hasFollowupSignal) {
    return { shouldRunStage1: false, reason: 'already_detailed' };
  }

  // Otherwise, prompt benefits from Stage 1 disambiguation / engineering
  return { shouldRunStage1: true, reason: 'disambiguation_needed' };
}

/**
 * Quota-safe Google Search trigger:
 * Enables `googleSearch` ONLY when the user explicitly toggled Web Scraping ON
 * OR a fast local regex matches explicit time-sensitive keywords.
 */
export function shouldEnableGoogleSearch(params: {
  rawPrompt: string;
  webScrapeEnabled: boolean;
}): { enabled: boolean; reason: 'user_toggle' | 'time_sensitive_keyword' | 'disabled' } {
  if (params.webScrapeEnabled) {
    return { enabled: true, reason: 'user_toggle' };
  }
  if (TIME_SENSITIVE_REGEX.test(params.rawPrompt || '')) {
    return { enabled: true, reason: 'time_sensitive_keyword' };
  }
  return { enabled: false, reason: 'disabled' };
}

/**
 * Enforces a strict token-efficient sliding window over conversation history:
 * - Caps turn count (default max 6 recent turns)
 * - Caps individual turn length (default 900 chars)
 * - Caps combined history character budget (default 3600 chars, dropping oldest first)
 */
export function applySlidingHistoryWindow(
  history: AiChatHistoryTurn[],
  options?: {
    maxTurns?: number;
    maxCharsPerTurn?: number;
    maxTotalChars?: number;
  }
): AiChatHistoryTurn[] {
  const maxTurns = Math.min(8, Math.max(0, Math.round(options?.maxTurns ?? 6)));
  const maxCharsPerTurn = Math.max(200, Math.round(options?.maxCharsPerTurn ?? 900));
  const maxTotalChars = Math.max(600, Math.round(options?.maxTotalChars ?? 3600));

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
