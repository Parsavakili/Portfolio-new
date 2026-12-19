/**
 * Strict, deterministic response-language resolution and lock directives.
 * Pure zero-dependency module (< 180 lines).
 */

export type ResponseLanguage = 'en' | 'fa';

export interface ResolveResponseLanguageInput {
  userText: string;
  uiLocale?: string | null;
  recentUserMessages?: ReadonlyArray<string | null | undefined>;
}

const PERSIAN_ARABIC_LETTER_RE =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_LETTER_RE = /[A-Za-z]/g;

/** Strip code blocks, inline code, URLs, emails, file paths, HTML tags, and digits. */
export function stripNonProseTokens(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/https?:\/\/[^\s<>)"']+/gi, ' ')
    .replace(/\bwww\.[^\s<>)"']+/gi, ' ')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, ' ')
    .replace(/(?:^|\s)(?:\/|\.\/|\.\.\/|[A-Za-z]:\\)[^\s<>)"']+/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[0-9\u06F0-\u06F9\u0660-\u0669]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXPLICIT_ENGLISH_RE =
  /(?:\b(?:reply|respond|answer|write|explain|summarize|translate|speak|output)\s+(?:[^\s:.,;!?()[\]{}]{1,20}\s+){0,6}(?:in|into|to)\s+english\b|\benglish\s+only\b|\bin\s+english\s+please\b|\bin\s+english\s*[,.:;!?]?\s*$|به\s*انگلیسی(?:\s*(?:جواب|پاسخ|بنویس|ترجمه|توضیح|بگو|بده|خلاصه))?|انگلیسی\s+(?:جواب|پاسخ|بنویس|ترجمه|توضیح|بده|خلاصه)|فقط\s*(?:به\s*)?انگلیسی)/i;

const EXPLICIT_PERSIAN_RE =
  /(?:\b(?:reply|respond|answer|write|explain|summarize|translate|speak|output)\s+(?:[^\s:.,;!?()[\]{}]{1,20}\s+){0,6}(?:in|into|to)\s+(?:persian|farsi)\b|\b(?:persian|farsi)\s+only\b|\bin\s+(?:persian|farsi)\s+please\b|\bin\s+(?:persian|farsi)\s*[,.:;!?]?\s*$|به\s*(?:فارسی|پارسی)(?:\s*(?:جواب|پاسخ|بنویس|ترجمه|توضیح|بگو|بده|خلاصه))?|(?:فارسی|پارسی)\s+(?:جواب|پاسخ|بنویس|ترجمه|توضیح|بده|خلاصه)|فقط\s*(?:به\s*)?(?:فارسی|پارسی))/i;

function detectExplicitOverride(prose: string): ResponseLanguage | null {
  if (!prose) return null;
  const enMatch = prose.match(EXPLICIT_ENGLISH_RE);
  const faMatch = prose.match(EXPLICIT_PERSIAN_RE);
  if (enMatch && !faMatch) return 'en';
  if (faMatch && !enMatch) return 'fa';
  if (enMatch && faMatch) {
    // Whichever explicit directive appears last wins.
    return (enMatch.index ?? 0) >= (faMatch.index ?? 0) ? 'en' : 'fa';
  }
  return null;
}

function detectScriptLanguage(prose: string): ResponseLanguage | null {
  if (!prose) return null;
  const faMatches = prose.match(PERSIAN_ARABIC_LETTER_RE);
  const enMatches = prose.match(LATIN_LETTER_RE);
  const faCount = faMatches ? faMatches.length : 0;
  const enCount = enMatches ? enMatches.length : 0;

  if (faCount >= 2) return 'fa';
  if (enCount >= 2) return 'en';
  return null;
}

/**
 * Resolves the strict target reply language for a turn using 3-tier precedence:
 * 1. Explicit language override in current prompt (outside code/URLs).
 * 2. Script detection of current prompt (outside code/URLs/paths/HTML/digits).
 * 3. Most recent unambiguous user message in history, then `uiLocale` fallback.
 */
export function resolveResponseLanguage(
  input: ResolveResponseLanguageInput,
): ResponseLanguage {
  const currentProse = stripNonProseTokens(String(input.userText ?? ''));

  const explicit = detectExplicitOverride(currentProse);
  if (explicit) return explicit;

  const byScript = detectScriptLanguage(currentProse);
  if (byScript) return byScript;

  if (Array.isArray(input.recentUserMessages)) {
    for (let i = input.recentUserMessages.length - 1; i >= 0; i--) {
      const prev = input.recentUserMessages[i];
      if (!prev) continue;
      const prevProse = stripNonProseTokens(String(prev));
      const prevExplicit = detectExplicitOverride(prevProse);
      if (prevExplicit) return prevExplicit;
      const prevScript = detectScriptLanguage(prevProse);
      if (prevScript) return prevScript;
    }
  }

  return input.uiLocale === 'en' ? 'en' : 'fa';
}

export function buildLanguageDirective(targetLang: ResponseLanguage): string {
  if (targetLang === 'en') {
    return 'CRITICAL OUTPUT LANGUAGE RULE: Respond strictly in natural, fluent English ONLY. The user prompted in English. NEVER switch to Persian/Farsi even if the website UI locale, earlier conversation turns, system context, or attached text are in Persian (unless the user explicitly asks for Persian).';
  }
  return 'CRITICAL OUTPUT LANGUAGE RULE: Respond in natural, fluent Persian (Farsi), keeping code, URLs, and standard technical identifiers in English (unless the user explicitly asks for another language).';
}

export function buildFinalLanguageReminder(targetLang: ResponseLanguage): string {
  if (targetLang === 'en') {
    return 'FINAL LANGUAGE REMINDER: Respond strictly in English ONLY. Do NOT output Persian/Farsi prose even if any context above contains Persian.';
  }
  return 'FINAL LANGUAGE REMINDER: پاسخ را دقیقاً و کاملاً به فارسی روان و طبیعی بنویس (کدها، لینک‌ها و اصطلاحات فنی استاندارد می‌توانند انگلیسی بمانند).';
}

/** Keeps short/ambiguous prompts (e.g. "translate this", "quick test") on-task instead of triggering a self-introduction. */
export function buildTaskFidelityDirective(): string {
  return 'TASK FIDELITY RULE: Perform exactly the task in the user message (translate, rewrite, explain, convert, etc.) and output only its result. Do NOT introduce yourself, the website, or your capabilities unless the user explicitly asks who you are.';
}
