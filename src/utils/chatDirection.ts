const STRONG_RTL_CHAR_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u0870-\u0891\u0897-\u08E1\u08E3-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;
const STRONG_LTR_CHAR_REGEX = /[A-Za-z]/;
const GLOBAL_RTL_CHAR_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u0870-\u0891\u0897-\u08E1\u08E3-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/g;
const GLOBAL_LTR_CHAR_REGEX = /[A-Za-z]/g;

/**
 * First-strong-character BiDi direction detector with safe empty/neutral fallback.
 */
export function detectTextDirection(
  text: string,
  fallbackDir: 'rtl' | 'ltr' = 'rtl'
): 'rtl' | 'ltr' {
  if (!text || text.trim().length === 0) return fallbackDir;
  for (const char of text) {
    if (STRONG_RTL_CHAR_REGEX.test(char)) return 'rtl';
    if (STRONG_LTR_CHAR_REGEX.test(char)) return 'ltr';
  }
  return fallbackDir;
}

/**
 * Strips fenced code blocks, inline code, and URLs so technical identifiers do not
 * override the primary natural language direction of a chat message.
 */
function stripTechnicalTokensForBidi(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]+`/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ');
}

/**
 * Determines the container text direction for a chat message bubble without letting
 * an isolated Persian word flip an English response into RTL (or letting an English
 * acronym like "STM32" flip a Persian explanation into LTR).
 */
export function detectMessageDirection(
  text: string,
  fallbackDir: 'rtl' | 'ltr' = 'rtl'
): 'rtl' | 'ltr' {
  if (!text || text.trim().length === 0) return fallbackDir;

  const prose = stripTechnicalTokensForBidi(text).trim();
  const sample = prose.length > 0 ? prose : text;

  const firstDir = detectTextDirection(sample, fallbackDir);
  const rtlMatches = sample.match(GLOBAL_RTL_CHAR_REGEX);
  const ltrMatches = sample.match(GLOBAL_LTR_CHAR_REGEX);
  const rtlCount = rtlMatches ? rtlMatches.length : 0;
  const ltrCount = ltrMatches ? ltrMatches.length : 0;

  if (rtlCount === 0 && ltrCount === 0) {
    return detectTextDirection(text, fallbackDir);
  }
  if (rtlCount === 0) return 'ltr';
  if (ltrCount === 0) return 'rtl';

  if (firstDir === 'rtl') {
    // Only treat as LTR if the opening was a stray tiny Persian token inside a huge English text.
    if (ltrCount > rtlCount * 4 && rtlCount < 6) {
      return 'ltr';
    }
    return 'rtl';
  }

  // First strong prose char is Latin: keep LTR unless Persian clearly dominates
  // (e.g. "STM32 یک میکروکنترلر است ...").
  const firstLine = sample.split(/\r?\n/, 1)[0] ?? '';
  const firstLineHasRtl = STRONG_RTL_CHAR_REGEX.test(firstLine);
  if (firstLineHasRtl && rtlCount >= ltrCount) {
    return 'rtl';
  }
  if (rtlCount > ltrCount * 1.35) {
    return 'rtl';
  }
  return 'ltr';
}

export interface ScrollMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

/**
 * Returns true when the chat message scroller is anchored near the bottom so
 * streaming auto-scroll continues smoothly without fighting manual upward reading.
 */
export function shouldAutoScrollContainer(
  metrics: ScrollMetrics,
  thresholdPx = 72
): boolean {
  const distanceFromBottom =
    metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight;
  return distanceFromBottom <= thresholdPx;
}
