import { estimateTokenCount } from './cacheAndTokenEstimator';
import type {
  ModerationCheckResult,
  PiiRedactionResult,
  PreRouteAnalysis,
  UrlPolicyOptions,
  UrlValidationResult,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
// Fast Pre-Router & Language Detector
// ─────────────────────────────────────────────────────────────────────────────

const URL_EXTRACT_REGEX = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi;

export function analyzePromptPreRoute(
  prompt: string,
  options: { hasAttachments?: boolean; historyTurns?: number } = {}
): PreRouteAnalysis {
  const trimmed = prompt.trim();
  const persianChars = (
    trimmed.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []
  ).length;
  const latinChars = (trimmed.match(/[a-zA-Z]/g) || []).length;
  const alphaTotal = persianChars + latinChars;
  const persianRatio = alphaTotal > 0 ? persianChars / alphaTotal : 0;
  const language: 'fa' | 'en' = persianRatio >= 0.25 ? 'fa' : 'en';
  const direction: 'rtl' | 'ltr' = language === 'fa' ? 'rtl' : 'ltr';

  const urls = Array.from(new Set(trimmed.match(URL_EXTRACT_REGEX) ?? []));
  const hasUrls = urls.length > 0;

  const hasCodeSignals =
    /```|\b(function|class|interface|const|async|await|import|SELECT|FROM|WHERE|def\s+\w+|#include|docker|kubernetes|typescript|python|rust|c\+\+|pcb|stm32|esp32|firmware|verilog)\b/i.test(
      trimmed
    );
  const hasMathSignals =
    /\$\$|\\frac|\\sum|\\int|\b(theorem|proof|eigenvalue|derivative|integral|matrix|differential|linear\s+programming|convex|milp|stochastic)\b|[∑∫√≈≠≤≥∞]/i.test(
      trimmed
    );
  const hasAcademicSignals =
    /\b(ieee|acm|nature|arxiv|latex|bibtex|literature\s+review|methodology|abstract|citations?|peer[\s-]review|مقاله|پژوهش|لاتک)\b/i.test(
      trimmed
    );
  const hasOptimizationSignals =
    /\b(cuopt|vrp|routing|portfolio\s+optimization|pareto|multi-objective|milp|mixed[\s-]integer|بهینه‌سازی)\b/i.test(
      trimmed
    );

  let complexityScore = 10;
  if (trimmed.length > 160) complexityScore += 15;
  if (trimmed.length > 500) complexityScore += 15;
  if (trimmed.length > 1400) complexityScore += 15;
  if (hasCodeSignals) complexityScore += 22;
  if (hasMathSignals) complexityScore += 22;
  if (hasAcademicSignals) complexityScore += 25;
  if (hasOptimizationSignals) complexityScore += 25;
  if (hasUrls) complexityScore += 12;
  if (options.hasAttachments) complexityScore += 18;
  if ((options.historyTurns ?? 0) >= 6) complexityScore += 8;
  complexityScore = Math.min(100, complexityScore);

  const routeTier: 'lightweight' | 'standard' | 'heavy' =
    complexityScore < 30
      ? 'lightweight'
      : complexityScore < 65
        ? 'standard'
        : 'heavy';

  return {
    language,
    direction,
    persianRatio: Number(persianRatio.toFixed(3)),
    urls,
    hasUrls,
    hasCodeSignals,
    hasMathSignals,
    hasAcademicSignals,
    hasOptimizationSignals,
    complexityScore,
    routeTier,
    skipHeavyRouter: routeTier === 'lightweight',
    estimatedInputTokens: estimateTokenCount(trimmed),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic Security & Moderation (SSRF, Domains, PII, Keywords)
// ─────────────────────────────────────────────────────────────────────────────

function parseIpv4(host: string): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const out: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    out.push(n);
  }
  return [out[0], out[1], out[2], out[3]];
}

function isPrivateIpv4(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / AWS & GCP metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateOrBlockedHost(rawHost: string): boolean {
  const host = rawHost
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host === 'ip6-localhost' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }

  // Reject decimal/hex/octal obfuscated IP literals (e.g. 2130706433, 0x7f000001)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) return true;

  const v4 = parseIpv4(host);
  if (v4) return isPrivateIpv4(v4);

  // IPv6 private/loopback/link-local/ULA/mapped-IPv4 checks
  if (host.includes(':')) {
    const cleanV6 = host.split('%')[0];
    if (cleanV6 === '::' || cleanV6 === '::1') return true;
    const mapped = cleanV6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) {
      const mappedV4 = parseIpv4(mapped[1]);
      return mappedV4 ? isPrivateIpv4(mappedV4) : true;
    }
    if (/^(?:fc|fd|fe[89ab]|ff)/i.test(cleanV6)) return true;
  }

  return false;
}

function domainMatches(hostname: string, rule: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  const r = rule.trim().toLowerCase().replace(/^\*\./, '').replace(/\.$/, '');
  if (!r) return false;
  return h === r || h.endsWith(`.${r}`);
}

export function validateOutboundUrl(
  rawUrl: string,
  policy: UrlPolicyOptions = {}
): UrlValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      allowed: false,
      reason: `Disallowed URL scheme "${parsed.protocol}". Only http/https are permitted.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      reason: 'Embedded credentials in URLs are blocked for security.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (isPrivateOrBlockedHost(hostname)) {
    return {
      allowed: false,
      hostname,
      reason: `SSRF guard blocked private, loopback, or metadata host "${hostname}".`,
    };
  }

  if (policy.blocklistDomains?.some((d) => domainMatches(hostname, d))) {
    return {
      allowed: false,
      hostname,
      reason: `Domain "${hostname}" is blocked by policy.`,
    };
  }

  if (
    policy.allowlistDomains &&
    policy.allowlistDomains.length > 0 &&
    !policy.allowlistDomains.some((d) => domainMatches(hostname, d))
  ) {
    return {
      allowed: false,
      hostname,
      reason: `Domain "${hostname}" is not on the configured allowlist.`,
    };
  }

  return {
    allowed: true,
    normalizedUrl: parsed.toString(),
    hostname,
  };
}

function passesLuhn(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function redactPiiDeterministic(text: string): PiiRedactionResult {
  let out = text;
  let count = 0;
  const types = new Set<string>();

  const replacePattern = (
    regex: RegExp,
    label: string,
    replacement: string
  ) => {
    out = out.replace(regex, () => {
      count += 1;
      types.add(label);
      return replacement;
    });
  };

  // API keys & secrets
  replacePattern(
    /\b(?:sk-[a-zA-Z0-9_-]{20,}|nvapi-[a-zA-Z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[a-zA-Z0-9]{20,}|or_[a-zA-Z0-9_-]{20,}|xox[baprs]-[a-zA-Z0-9-]{16,})\b/g,
    'api_key',
    '[REDACTED_API_KEY]'
  );

  // Emails
  replacePattern(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    'email',
    '[REDACTED_EMAIL]'
  );

  // Credit/debit cards (13-19 digits, Luhn verified)
  out = out.replace(/\b(?:\d[ -]*?){13,19}\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && passesLuhn(digits)) {
      count += 1;
      types.add('card_number');
      return '[REDACTED_CARD]';
    }
    return match;
  });

  // US SSN
  replacePattern(/\b\d{3}-\d{2}-\d{4}\b/g, 'ssn', '[REDACTED_SSN]');

  // Iranian national ID (explicitly labelled or standard 10-digit pattern with label)
  replacePattern(
    /(?:کد\s*ملی|national\s*id|nid)\s*[:：#-]?\s*\d{10}\b/gi,
    'national_id',
    '[REDACTED_NATIONAL_ID]'
  );

  // Phone numbers (Iranian mobile +989/09 + general E.164/US)
  replacePattern(
    /(?:\+98|0098|0)9\d{9}\b|\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
    'phone',
    '[REDACTED_PHONE]'
  );

  return {
    redactedText: out,
    redactionCount: count,
    detectedTypes: Array.from(types),
  };
}

const DEFAULT_SEVERE_MODERATION_PATTERNS: RegExp[] = [
  /\b(?:build|make|create)\s+(?:a\s+)?(?:ransomware|keylogger|botnet|trojan)\b/i,
  /\b(?:how\s+to\s+hack\s+into|exploit\s+sql\s+injection\s+on)\s+https?:\/\//i,
];

export function checkKeywordModeration(
  text: string,
  blockedKeywords: string[] = []
): ModerationCheckResult {
  const lower = text.toLowerCase();
  for (const kw of blockedKeywords) {
    const clean = kw.trim().toLowerCase();
    if (clean && lower.includes(clean)) {
      return {
        allowed: false,
        matchedTerm: kw.trim(),
        reason: `Request blocked by content moderation policy ("${kw.trim()}").`,
      };
    }
  }
  for (const pattern of DEFAULT_SEVERE_MODERATION_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      return {
        allowed: false,
        matchedTerm: match[0],
        reason: 'Request blocked by deterministic safety filter.',
      };
    }
  }
  return { allowed: true };
}
