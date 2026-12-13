// Shared guestbook contract. Used by the API (validation authority) and the
// client (optimistic checks + rendering). All limits here are the single source
// of truth: the server re-applies every one of them on write.

export type GuestbookStatus = 'pending' | 'approved' | 'rejected';

export const GUESTBOOK_STATUSES: readonly GuestbookStatus[] = [
  'pending',
  'approved',
  'rejected',
] as const;

export const GUESTBOOK_LIMITS = {
  nameMin: 2,
  nameMax: 60,
  messageMin: 10,
  messageMax: 1000,
  replyMax: 1000,
  contactMax: 160,
  itemsPerFetch: 100,
  // per-IP submission budget
  submitLimit: 5,
  submitWindowMs: 10 * 60 * 1000,
  // per-IP hourly ceiling regardless of content
  submitHourlyLimit: 20,
} as const;

/** What a visitor may send. Nothing else is accepted from the public route. */
export interface GuestbookSubmission {
  name: string;
  message: string;
  /** Optional public link the author wants shown (e.g. their site). */
  contact: string;
}

/** What the API returns to the public. No IP, no moderation internals. */
export interface PublicGuestbookEntry {
  id: string;
  name: string;
  message: string;
  contact: string;
  adminReply: string;
  repliedAt: string | null;
  createdAt: string;
}

/** What the API returns to an authenticated admin. */
export interface AdminGuestbookEntry extends PublicGuestbookEntry {
  status: GuestbookStatus;
  /** Coarse origin for spam triage: hashed + truncated, never the raw IP. */
  originHash: string;
  moderationNote: string;
}

export interface GuestbookStoredRecord {
  id: string;
  status: GuestbookStatus;
  name: string;
  message: string;
  contact: string;
  adminReply: string;
  repliedAt: string | null;
  moderationNote: string;
  originHash: string;
  createdAt: string;
  updatedAt: string;
}

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// Zero-width + bidi override characters are a classic way to spoof displayed
// text, so they are stripped rather than rendered.
const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;

/**
 * Collapses whitespace and removes control/invisible characters.
 * React escapes text on render, so this is about data hygiene and spoofing,
 * not about HTML escaping — that is deliberately NOT done here.
 */
export function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(CONTROL_CHARS, '')
    .replace(INVISIBLE_CHARS, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen)
    .trim();
}

/** Only http(s) or bare domains are accepted as a public link. */
export function normalizeGuestbookContact(value: unknown): string {
  const raw = cleanText(value, GUESTBOOK_LIMITS.contactMax);
  if (!raw) return '';
  if (raw.startsWith('/')) return raw;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    // Reject anything that is only a scheme/host with no real hostname shape.
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(parsed.hostname)) return '';
    return withScheme.slice(0, GUESTBOOK_LIMITS.contactMax);
  } catch {
    return '';
  }
}

const SPAM_PATTERNS: RegExp[] = [
  /\b(?:viagra|cialis|casino|porn|xxx|loan|crypto\s*airdrop)\b/i,
  /\b(?:free\s+money|make\s+money\s+fast|work\s+from\s+home)\b/i,
  /(?:https?:\/\/|www\.)[^\s]+/gi, // counted, not banned (see below)
];

/**
 * Cheap heuristic spam score. Nothing here blocks a legitimate message on its
 * own; the route requires several signals before rejecting.
 */
export function scoreGuestbookSubmission(input: {
  name: string;
  message: string;
  contact: string;
}): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;

  const linkCount = (input.message.match(SPAM_PATTERNS[2]) ?? []).length;
  if (linkCount >= 4) {
    score += 3;
    reasons.push('many-links');
  } else if (linkCount >= 2) {
    score += 1;
    reasons.push('two-links');
  }

  for (const pattern of SPAM_PATTERNS.slice(0, 2)) {
    if (pattern.test(input.message) || pattern.test(input.name)) {
      score += 2;
      reasons.push('spam-keywords');
      break;
    }
  }

  // Repeated character runs and ALL CAPS shouting.
  if (/(.)\1{14,}/.test(input.message)) {
    score += 1;
    reasons.push('char-run');
  }
  const letters = input.message.replace(/[^A-Za-z]/g, '');
  if (letters.length > 40 && letters === letters.toUpperCase()) {
    score += 1;
    reasons.push('all-caps');
  }

  // Same text pasted twice in a row.
  const half = Math.floor(input.message.length / 2);
  if (half > 60 && input.message.slice(0, half) === input.message.slice(-half)) {
    score += 2;
    reasons.push('duplicated-body');
  }

  return { score, reasons };
}

/** Coerces strings, numbers, Date, or Firestore Timestamp-like objects into a safe ISO string. */
export function coerceIsoDate(value: unknown, fallback = ''): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : trimmed;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? fallback : value.toISOString();
  }
  if (value && typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if (typeof rec.toDate === 'function') {
      try {
        const d = (rec.toDate as () => Date)();
        if (d instanceof Date && !Number.isNaN(d.getTime())) {
          return d.toISOString();
        }
      } catch {
        // Ignore broken toDate
      }
    }
    const secRaw =
      typeof rec._seconds === 'number'
        ? rec._seconds
        : typeof rec.seconds === 'number'
          ? rec.seconds
          : null;
    if (secRaw !== null && Number.isFinite(secRaw)) {
      const nsRaw =
        typeof rec._nanoseconds === 'number'
          ? rec._nanoseconds
          : typeof rec.nanoseconds === 'number'
            ? rec.nanoseconds
            : 0;
      const ms = secRaw * 1000 + Math.floor(nsRaw / 1_000_000);
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
    }
  }
  return fallback;
}

export function normalizeGuestbookStatus(value: unknown): GuestbookStatus {
  if (value === 'approved' || value === 'rejected' || value === 'pending') {
    return value;
  }
  return 'pending';
}

export function normalizePublicGuestbookEntry(
  raw: unknown
): PublicGuestbookEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === 'string' ? rec.id.trim() : '';
  const message = cleanText(rec.message, GUESTBOOK_LIMITS.messageMax);
  if (!id || !message) return null;
  const name = cleanText(rec.name, GUESTBOOK_LIMITS.nameMax) || 'Guest';
  const contact = normalizeGuestbookContact(rec.contact);
  const adminReply = cleanText(rec.adminReply, GUESTBOOK_LIMITS.replyMax);
  const repliedAtRaw = rec.repliedAt ? coerceIsoDate(rec.repliedAt, '') : '';
  const createdAt = coerceIsoDate(rec.createdAt, new Date(0).toISOString());

  return {
    id,
    name,
    message,
    contact,
    adminReply,
    repliedAt: repliedAtRaw || null,
    createdAt,
  };
}

export function normalizeAdminGuestbookEntry(
  raw: unknown
): AdminGuestbookEntry | null {
  const base = normalizePublicGuestbookEntry(raw);
  if (!base) return null;
  const rec = raw as Record<string, unknown>;
  return {
    ...base,
    status: normalizeGuestbookStatus(rec.status),
    originHash: typeof rec.originHash === 'string' ? rec.originHash.slice(0, 64) : '',
    moderationNote: cleanText(rec.moderationNote, 240),
  };
}

/** Validate a public submission. Returns a user-facing error when invalid. */
export function validateGuestbookSubmission(raw: unknown): {
  ok: true;
  value: GuestbookSubmission;
} | { ok: false; error: string } {
  const body = (raw ?? {}) as Record<string, unknown>;
  const name = cleanText(body.name, GUESTBOOK_LIMITS.nameMax);
  const message = cleanText(body.message, GUESTBOOK_LIMITS.messageMax);
  const contact = normalizeGuestbookContact(body.contact);

  if (name.length < GUESTBOOK_LIMITS.nameMin) {
    return { ok: false, error: 'Please enter a name of at least 2 characters.' };
  }
  if (message.length < GUESTBOOK_LIMITS.messageMin) {
    return {
      ok: false,
      error: `Please write at least ${GUESTBOOK_LIMITS.messageMin} characters.`,
    };
  }
  return { ok: true, value: { name, message, contact } };
}
