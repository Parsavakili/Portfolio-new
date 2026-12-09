export type ContactInquiryType =
  | 'project'
  | 'collaboration'
  | 'consultation'
  | 'support'
  | 'general';

export type ContactMessageStatus = 'unread' | 'read' | 'replied' | 'archived';

export const CONTACT_INQUIRY_TYPES: readonly ContactInquiryType[] = [
  'project',
  'collaboration',
  'consultation',
  'support',
  'general',
] as const;

export const CONTACT_MESSAGE_STATUSES: readonly ContactMessageStatus[] = [
  'unread',
  'read',
  'replied',
  'archived',
] as const;

export const CONTACT_LIMITS = {
  nameMin: 2,
  nameMax: 80,
  emailMax: 160,
  phoneMax: 60,
  subjectMin: 3,
  subjectMax: 160,
  messageMin: 10,
  messageMax: 3000,
  budgetMax: 100,
  timelineMax: 100,
  replyMin: 2,
  replyMax: 3000,
} as const;

export interface ContactReplyRecord {
  id: string;
  body: string;
  senderName: string;
  emailSent: boolean;
  emailProvider?: string;
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  referenceCode: string;
  inquiryType: ContactInquiryType;
  name: string;
  email: string;
  phoneOrTelegram: string;
  subject: string;
  message: string;
  budget: string;
  timeline: string;
  language: 'fa' | 'en';
  source: '2d' | '3d';
  status: ContactMessageStatus;
  adminEmailSent: boolean;
  autoReplyEmailSent: boolean;
  replies: ContactReplyRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ContactDraft {
  inquiryType: ContactInquiryType;
  name: string;
  email: string;
  phoneOrTelegram: string;
  subject: string;
  message: string;
  budget: string;
  timeline: string;
  website?: string; // Honeypot field (must remain empty for humans)
}

export const INQUIRY_TYPE_META: Record<
  ContactInquiryType,
  {
    en: string;
    fa: string;
    shortEn: string;
    shortFa: string;
    showProjectFields: boolean;
  }
> = {
  project: {
    en: 'Project Request',
    fa: 'سفارش پروژه',
    shortEn: 'Project',
    shortFa: 'پروژه',
    showProjectFields: true,
  },
  collaboration: {
    en: 'Collaboration',
    fa: 'همکاری و تیم',
    shortEn: 'Collab',
    shortFa: 'همکاری',
    showProjectFields: false,
  },
  consultation: {
    en: 'Technical Consultation',
    fa: 'مشاوره فنی',
    shortEn: 'Consult',
    shortFa: 'مشاوره',
    showProjectFields: true,
  },
  support: {
    en: 'Hardware / Store Support',
    fa: 'پشتیبانی سخت‌افزار',
    shortEn: 'Support',
    shortFa: 'پشتیبانی',
    showProjectFields: false,
  },
  general: {
    en: 'General Message',
    fa: 'پیام عمومی',
    shortEn: 'General',
    shortFa: 'عمومی',
    showProjectFields: false,
  },
};

export const MESSAGE_STATUS_META: Record<
  ContactMessageStatus,
  { en: string; fa: string; tone: 'cyan' | 'slate' | 'emerald' | 'amber' }
> = {
  unread: { en: 'Unread', fa: 'خوانده‌نشده', tone: 'cyan' },
  read: { en: 'Read', fa: 'خوانده‌شده', tone: 'slate' },
  replied: { en: 'Replied', fa: 'پاسخ‌داده‌شده', tone: 'emerald' },
  archived: { en: 'Archived', fa: 'آرشیوشده', tone: 'amber' },
};
