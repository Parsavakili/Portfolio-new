/**
 * Detects whether rendered chat message prose should be LTR or RTL.
 * Strips fenced code, inline code, URLs, HTML tags, and Markdown syntax so
 * a single quoted/code Persian word never flips an English message to RTL.
 */

const PERSIAN_ARABIC_RE =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LATIN_RE = /[A-Za-z]/g;

export function detectMessageDirection(text: string): 'ltr' | 'rtl' {
  if (!text) return 'ltr';

  const prose = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/https?:\/\/[^\s<>)"']+/gi, ' ')
    .replace(/\bwww\.[^\s<>)"']+/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1 ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1 ')
    .replace(/[#>*_~|[\]()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!prose) return 'ltr';

  const faCount = prose.match(PERSIAN_ARABIC_RE)?.length ?? 0;
  const enCount = prose.match(LATIN_RE)?.length ?? 0;

  if (faCount === 0) return 'ltr';
  if (enCount === 0) return 'rtl';

  // Require meaningful Persian presence so short quoted terms inside English prose stay LTR.
  return faCount >= enCount * 0.35 ? 'rtl' : 'ltr';
}
