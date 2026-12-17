import { isStrictNoiseImage } from './contentCleaning';
import type {
  FeaturedCandidateMetadata,
  FeaturedRelevanceContext,
} from './types';

const IMAGE_QUERY_NOISE_REGEX =
  /(?:قیمت|نرخ|امروز|دیروز|فردا|الان|هم‌اکنون|هم اکنون|چنده|چقدره|جدیدترین|آخرین|اخبار|به تومان|به دلار|چیست|چیه|کجاست|ویژگی‌ها|ویژگی‌های|ویژگی|مشخصات|کاربردها|کاربرد|مزایا|معایب|دارد|است|چگونه|چطور|\b(?:price|today|yesterday|latest|newest|current|news|usd|vs|versus|specs|specifications|features|feature|overview|properties|characteristics|tutorial|guide|explained|definition|review|reviews|how to|what is|where is|2025|2026|2027|1404|1405)\b)/gi;

const FEATURED_IMAGE_NOISE_REGEX =
  /(?:flag_of|coat_of_arms|map_of|locator_map|blank_map|ambox|padlock|edit-clear|question_book|commons-logo|wiki-logo|wiktionary|stub_icon|symbol_question|crystal_clear|nuvola_|red_pog|blue_pog|green_pog|dot_yellow|icon-small|-icon\.|logo|favicon|avatar|placeholder)/i;

const AMBIGUOUS_SHORT_TOKENS = new Set([
  'dc',
  'ac',
  'ai',
  'os',
  'pc',
  'tv',
  'it',
  'io',
  'ui',
  'ux',
  'ip',
  'rf',
  'hv',
  'lv',
  'ev',
  'vr',
  'ar',
  'ml',
  'dl',
  'vs',
  'cc',
  'rx',
  'tx',
  'nc',
  'no',
  'on',
  'in',
  'to',
  'of',
  'at',
  'by',
  'is',
  'or',
  'an',
  'as',
  'us',
  'uk',
  'eu',
  'fa',
  'en',
  'and',
  'the',
  'for',
  'with',
  'from',
  'what',
  'how',
  'why',
  'step',
  'down',
  'mode',
  'type',
  'system',
  'systems',
  'device',
  'devices',
  'module',
  'board',
  'circuit',
  'circuits',
  'electronics',
  'power',
  'voltage',
  'current',
  'شرح',
  'توضیح',
  'درباره',
  'مورد',
  'برای',
  'بخش',
  'کار',
  'روش',
  'مدل',
  'انواع',
  'تفاوت',
  'مقایسه',
]);

const BILINGUAL_TECH_TOKEN_ALIASES: Array<[string[], string[]]> = [
  [['مبدل'], ['converter', 'converters', 'inverter', 'regulator']],
  [['باک'], ['buck']],
  [['بوست'], ['boost']],
  [['دیسی', 'دی‌سی'], ['dc-dc', 'direct current']],
  [['سلف'], ['inductor', 'inductors']],
  [['خازن'], ['capacitor', 'capacitors']],
  [['مقاومت'], ['resistor', 'resistors']],
  [['ترانزیستور'], ['transistor', 'transistors']],
  [['ماسفت'], ['mosfet']],
  [['دیود'], ['diode', 'diodes']],
  [['میکروکنترلر'], ['microcontroller', 'microcontrollers', 'mcu']],
  [['پردازنده'], ['processor', 'microprocessor', 'cpu']],
  [['مدار'], ['circuit', 'schematic']],
  [['باتری'], ['battery', 'batteries']],
  [['بیتکوین', 'بیت‌کوین'], ['bitcoin']],
  [['اتریوم'], ['ethereum']],
  [['آردوینو'], ['arduino']],
  [['رزبری', 'رزبری‌پای'], ['raspberry']],
  [['پایتون'], ['python']],
  [['لینوکس'], ['linux']],
  [['ماهواره'], ['satellite']],
  [['رادار'], ['radar']],
  [['ربات'], ['robot', 'robotics']],
];

const DISAMBIGUATION_REGEX = /(?:wikimedia disambiguation page|may refer to:)/i;

const OFFTOPIC_MUSIC_REGEX =
  /\b(?:rock band|heavy metal band|hard rock band|punk band|pop band|musical group|boy band|girl group|hip hop group|music duo|singer-songwriter|record producer|discography|studio album|live album|debut single|music video|concert tour|live at |world tour)\b/i;

const OFFTOPIC_ENTERTAINMENT_SPORTS_REGEX =
  /\b(?:feature film|television series|tv series|sitcom|animated series|video game|action-adventure game|role-playing game|football club|soccer club|footballer|basketball player|baseball player|cricket player)\b/i;

const OFFTOPIC_GEO_REGEX =
  /\b(?:municipality in|commune in|village in|census-designated place|unincorporated community|civil parish)\b/i;

const OFFTOPIC_ANIMAL_REGEX =
  /\b(?:genus of snakes|non-venomous snakes|species of snake|family of snakes|species of beetle|species of bird|species of fish|species of moth)\b/i;

const QUERY_MUSIC_ALLOW_REGEX =
  /(?:موسیقی|آهنگ|ترانه|خواننده|بند|گروه راک|آلبوم|کنسرت|\b(?:music|band|song|album|singer|guitar|concert|discography|rock)\b)/i;

const QUERY_ENTERTAINMENT_ALLOW_REGEX =
  /(?:فیلم|سریال|بازی|فوتبال|ورزش|باشگاه|\b(?:film|movie|series|game|football|soccer|basketball|player|club|sport)\b)/i;

const QUERY_TECH_CONTEXT_REGEX =
  /(?:مبدل|مدار|الکترونیک|میکروکنترلر|برنامه‌نویسی|نرم‌افزار|سخت‌افزار|کامپیوتر|الگوریتم|پایتون|ولتاژ|جریان|\b(?:buck|boost|converter|inverter|circuit|schematic|electronics|microcontroller|firmware|pcb|hardware|software|programming|code|python|stm32|esp32|arduino|voltage|power|engineering|physics)\b)/i;

/**
 * Strips temporal/conversational filler ("today", "price", "چقدره", "features") so entity-based
 * featured image lookup matches the core subject accurately.
 */
export function cleanSearchQueryForImageLookup(rawQuery: string): string {
  const cleaned = (rawQuery || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[؟?!،,;:"'`()[\]{}]/g, ' ')
    .replace(IMAGE_QUERY_NOISE_REGEX, ' ')
    .replace(/(?:^|\s)[و](?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  if (cleaned.length >= 2) return cleaned;
  return (rawQuery || '').replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
}

/**
 * Produces a concise, unambiguous English Wikipedia/Commons lookup phrase from a raw or
 * bilingual query (preventing e.g. `"مبدل dc dc buck"` from collapsing into `"dc dc"`).
 */
export function extractDistinctiveImageAnchorQuery(rawQuery: string): string {
  const cleaned = cleanSearchQueryForImageLookup(rawQuery)
    .replace(/\bdc\s*(?:to\s*)?dc\b/gi, 'dc-dc')
    .replace(/\bac\s*(?:to\s*)?dc\b/gi, 'ac-dc');

  const lower = cleaned.toLowerCase();
  if (/\bbuck\b/.test(lower) || /باک/.test(cleaned)) {
    return /\bboost\b/.test(lower) || /بوست/.test(cleaned)
      ? 'buck-boost converter'
      : 'buck converter';
  }
  if ((/\bboost\b/.test(lower) || /بوست/.test(cleaned)) && (/\bconverter\b/.test(lower) || /مبدل/.test(cleaned))) {
    return 'boost converter';
  }

  const latinTokensRaw = cleaned.match(/[A-Za-z0-9][A-Za-z0-9._-]{1,}/g) || [];
  const latinTokens: string[] = [];
  const seenLatin = new Set<string>();
  for (const tok of latinTokensRaw) {
    const key = tok.toLowerCase();
    if (seenLatin.has(key)) continue;
    seenLatin.add(key);
    latinTokens.push(tok);
  }

  const strongLatin = latinTokens.filter((t) => !AMBIGUOUS_SHORT_TOKENS.has(t.toLowerCase()));
  if (strongLatin.length > 0) {
    const ordered = latinTokens.filter(
      (t) => !AMBIGUOUS_SHORT_TOKENS.has(t.toLowerCase()) || t.includes('-') || t.length >= 3
    );
    const chosen = ordered.length > 0 ? ordered.slice(0, 4) : strongLatin.slice(0, 4);
    let phrase = chosen.join(' ');
    if (/مبدل/.test(cleaned) && !/\bconverter\b/i.test(phrase)) {
      phrase = `${phrase} converter`;
    } else if (/میکروکنترلر/.test(cleaned) && !/\bmicrocontroller\b/i.test(phrase) && phrase.split(/\s+/).length <= 2) {
      phrase = `${phrase} microcontroller`;
    }
    return phrase.slice(0, 80);
  }

  if (latinTokens.length > 0) {
    return latinTokens.slice(0, 4).join(' ').slice(0, 80);
  }

  return cleaned.slice(0, 80);
}

/**
 * Rejects icons, flags, locator maps, placeholders, SVGs, and low-resolution thumbnails
 * so only helpful featured photos and technical diagrams/schematics are shown.
 */
export function isDisallowedFeaturedImageCandidate(
  imageUrl: string,
  title = '',
  width?: number,
  height?: number
): boolean {
  if (!imageUrl || !imageUrl.startsWith('https://')) return true;
  if (isStrictNoiseImage(imageUrl, title, {
    ...(width ? { width: String(width) } : {}),
    ...(height ? { height: String(height) } : {}),
  })) {
    return true;
  }
  if (FEATURED_IMAGE_NOISE_REGEX.test(imageUrl) || FEATURED_IMAGE_NOISE_REGEX.test(title)) {
    return true;
  }
  if (typeof width === 'number' && width > 0 && width < 220) return true;
  if (typeof height === 'number' && height > 0 && height < 140) return true;
  return false;
}

export function getWikimediaFileKey(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const segments = pathname.split('/').filter(Boolean);
    // For Wikimedia thumb paths like /.../Bitcoin.svg/960px-Bitcoin.svg.png, prefer original filename
    const rawSeg =
      segments.length >= 2 && /^\d+px-/i.test(segments[segments.length - 1])
        ? segments[segments.length - 2]
        : segments[segments.length - 1] || pathname;
    return decodeURIComponent(rawSeg).toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

function extractSubjectTokenSet(texts: string[]): {
  distinctiveTokens: Set<string>;
  entityTokens: Set<string>;
} {
  const distinctiveTokens = new Set<string>();
  const entityTokens = new Set<string>();

  const addToken = (raw: string, isEntity = false) => {
    const norm = raw.toLowerCase().replace(/^[-_]+|[-_]+$/g, '');
    if (!norm || norm.length < 2) return;
    if (AMBIGUOUS_SHORT_TOKENS.has(norm)) return;
    // Split hyphenated terms like "buck-boost" or "ESP32-S3" while keeping whole term too
    if (/^[a-z0-9][a-z0-9._-]*$/i.test(norm)) {
      if (norm.length >= 3 || /\d/.test(norm)) {
        distinctiveTokens.add(norm);
        if (isEntity) entityTokens.add(norm);
      }
      for (const part of norm.split(/[-_.]+/)) {
        if (part.length >= 3 && !AMBIGUOUS_SHORT_TOKENS.has(part)) {
          distinctiveTokens.add(part);
          if (isEntity) entityTokens.add(part);
        }
      }
    } else if (/^[\u0600-\u06FF\u200C]{2,}$/.test(norm)) {
      distinctiveTokens.add(norm);
      if (isEntity) entityTokens.add(norm);
    }

    for (const [faList, enList] of BILINGUAL_TECH_TOKEN_ALIASES) {
      if (faList.some((f) => norm === f.replace(/\u200C/g, '') || norm === f)) {
        for (const en of enList) {
          distinctiveTokens.add(en);
          if (isEntity) entityTokens.add(en);
        }
      }
      if (enList.some((e) => norm === e)) {
        for (const fa of faList) {
          distinctiveTokens.add(fa);
          if (isEntity) entityTokens.add(fa);
        }
      }
    }
  };

  texts.forEach((txt, idx) => {
    const isEntity = idx === 0;
    const cleaned = cleanSearchQueryForImageLookup(txt || '').replace(/\u200C/g, '');
    for (const word of cleaned.split(/[\s/+,;:()[\]{}]+/)) {
      addToken(word, isEntity);
    }
  });

  return { distinctiveTokens, entityTokens };
}

/**
 * Pure relevance and domain-alignment scorer for candidate featured images.
 * Returns `-1` when off-topic, disambiguated wrongly, or lacking meaningful subject overlap;
 * otherwise returns a positive score (>= 6) reflecting match strength.
 */
export function scoreFeaturedImageCandidate(
  candidate: FeaturedCandidateMetadata,
  context: FeaturedRelevanceContext
): number {
  const combinedQueryContext = [
    ...context.imageQueries,
    ...context.searchQueries,
    context.userPrompt,
    context.compiledPrompt,
    context.domain,
  ]
    .filter(Boolean)
    .join(' ');

  const titleLower = (candidate.title || '').toLowerCase();
  const descLower = (candidate.description || '').toLowerCase();
  const extractLower = (candidate.extract || '').toLowerCase();
  const catLower = (candidate.categories || '').toLowerCase();
  const fileKey = getWikimediaFileKey(candidate.url);
  const allMetaText = `${titleLower} ${descLower} ${extractLower} ${catLower}`;

  if (DISAMBIGUATION_REGEX.test(allMetaText)) {
    return -1;
  }

  if (
    OFFTOPIC_MUSIC_REGEX.test(allMetaText) &&
    !QUERY_MUSIC_ALLOW_REGEX.test(combinedQueryContext)
  ) {
    return -1;
  }

  if (
    OFFTOPIC_ENTERTAINMENT_SPORTS_REGEX.test(allMetaText) &&
    !QUERY_ENTERTAINMENT_ALLOW_REGEX.test(combinedQueryContext)
  ) {
    return -1;
  }

  if (QUERY_TECH_CONTEXT_REGEX.test(combinedQueryContext)) {
    if (OFFTOPIC_GEO_REGEX.test(allMetaText) || OFFTOPIC_ANIMAL_REGEX.test(allMetaText)) {
      return -1;
    }
  }

  const { distinctiveTokens, entityTokens } = extractSubjectTokenSet([
    context.imageQueries.join(' '),
    ...context.searchQueries,
    context.userPrompt,
    context.compiledPrompt,
  ]);

  if (distinctiveTokens.size === 0) {
    return candidate.provider === 'commons' ? 6 : 8;
  }

  const tokenMatches = (text: string, token: string): boolean => {
    if (!text || !token) return false;
    if (/^[a-z0-9._-]+$/i.test(token)) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(text);
    }
    return text.replace(/\u200C/g, '').includes(token.replace(/\u200C/g, ''));
  };

  let score = 0;
  let distinctiveHits = 0;
  let titleOrDescHits = 0;
  let entityHits = 0;

  for (const tok of distinctiveTokens) {
    const inTitleOrSlug = tokenMatches(titleLower, tok) || tokenMatches(fileKey, tok);
    const inDesc = tokenMatches(descLower, tok);
    const inBody = tokenMatches(extractLower, tok) || tokenMatches(catLower, tok);

    if (inTitleOrSlug || inDesc || inBody) {
      distinctiveHits += 1;
      if (entityTokens.has(tok)) {
        entityHits += 1;
      }
      if (inTitleOrSlug) {
        score += 10;
        titleOrDescHits += 1;
      } else if (inDesc) {
        score += 6;
        titleOrDescHits += 1;
      } else {
        score += 3;
      }
    }
  }

  if (distinctiveHits === 0) {
    return -1;
  }

  // If Stage 1 explicitly gave concise entity names (`imageQueries`), require matching at least one
  if (entityTokens.size > 0 && entityHits === 0) {
    return -1;
  }

  // Commons search can match noisy filenames/categories unless subject appears in title/description
  if (candidate.provider === 'commons' && titleOrDescHits === 0) {
    return -1;
  }

  // Wikipedia articles that only mention the token once in a tangential body paragraph score < 6
  if (score < 6) {
    return -1;
  }

  // Slight quality preference: curated Wikipedia article PageImages > Commons raw search
  if (candidate.provider === 'wp_en') score += 3;
  else if (candidate.provider === 'wp_fa') score += 2;

  return score;
}
