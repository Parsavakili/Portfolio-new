import {
  CONTACT_INQUIRY_TYPES,
  CONTACT_LIMITS,
  type ContactDraft,
  type ContactInquiryType,
  type ContactMessage,
  type ContactMessageStatus,
} from './contactTypes';

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const INVISIBLE_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function cleanContactText(value: unknown, maxLen: number): string {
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

export function normalizeInquiryType(value: unknown): ContactInquiryType {
  if (
    typeof value === 'string' &&
    (CONTACT_INQUIRY_TYPES as readonly string[]).includes(value)
  ) {
    return value as ContactInquiryType;
  }
  return 'general';
}

export function isValidContactEmail(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > CONTACT_LIMITS.emailMax) return false;
  if (/[\r\n]/.test(trimmed)) return false;
  return EMAIL_REGEX.test(trimmed);
}

export interface ContactValidationErrors {
  name?: string;
  email?: string;
  subject?: string;
  message?: string;
}

export interface ContactValidationResult {
  ok: boolean;
  errors: ContactValidationErrors;
  sanitized: ContactDraft;
}

export function validateContactDraft(
  draft: Partial<ContactDraft>,
  isFa: boolean
): ContactValidationResult {
  const sanitized: ContactDraft = {
    inquiryType: normalizeInquiryType(draft.inquiryType),
    name: cleanContactText(draft.name, CONTACT_LIMITS.nameMax),
    email: cleanContactText(draft.email, CONTACT_LIMITS.emailMax).toLowerCase(),
    phoneOrTelegram: cleanContactText(
      draft.phoneOrTelegram,
      CONTACT_LIMITS.phoneMax
    ),
    subject: cleanContactText(draft.subject, CONTACT_LIMITS.subjectMax),
    message: cleanContactText(draft.message, CONTACT_LIMITS.messageMax),
    budget: cleanContactText(draft.budget, CONTACT_LIMITS.budgetMax),
    timeline: cleanContactText(draft.timeline, CONTACT_LIMITS.timelineMax),
    website: typeof draft.website === 'string' ? draft.website.trim() : '',
  };

  const errors: ContactValidationErrors = {};

  if (sanitized.name.length < CONTACT_LIMITS.nameMin) {
    errors.name = isFa
      ? 'لطفاً نام خود را وارد کنید (حداقل ۲ کاراکتر).'
      : 'Please enter your name (at least 2 characters).';
  }

  if (!isValidContactEmail(sanitized.email)) {
    errors.email = isFa
      ? 'لطفاً یک آدرس ایمیل معتبر وارد کنید.'
      : 'Please enter a valid email address.';
  }

  if (sanitized.subject.length < CONTACT_LIMITS.subjectMin) {
    errors.subject = isFa
      ? 'لطفاً موضوع پیام را وارد کنید (حداقل ۳ کاراکتر).'
      : 'Please enter a subject (at least 3 characters).';
  }

  if (sanitized.message.length < CONTACT_LIMITS.messageMin) {
    errors.message = isFa
      ? 'متن پیام باید حداقل ۱۰ کاراکتر باشد.'
      : 'Please write at least 10 characters in your message.';
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    sanitized,
  };
}

export function countUnreadMessages(messages: readonly ContactMessage[]): number {
  let count = 0;
  for (const msg of messages) {
    if (msg.status === 'unread') count += 1;
  }
  return count;
}

export function filterContactMessages(
  messages: readonly ContactMessage[],
  statusFilter: 'all' | ContactMessageStatus,
  query: string
): ContactMessage[] {
  const q = query.trim().toLowerCase();
  return messages.filter((msg) => {
    if (statusFilter === 'all') {
      // Keep archived items tucked away in the archived filter unless searched explicitly
      if (msg.status === 'archived' && !q) return false;
    } else if (msg.status !== statusFilter) {
      return false;
    }

    if (!q) return true;
    return (
      msg.name.toLowerCase().includes(q) ||
      msg.email.toLowerCase().includes(q) ||
      msg.subject.toLowerCase().includes(q) ||
      msg.message.toLowerCase().includes(q) ||
      msg.referenceCode.toLowerCase().includes(q) ||
      msg.phoneOrTelegram.toLowerCase().includes(q)
    );
  });
}

export function formatContactTimestamp(iso: string, isFa: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(isFa ? 'fa-IR' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}
