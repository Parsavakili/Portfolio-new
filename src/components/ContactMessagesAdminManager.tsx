import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import {
  INQUIRY_TYPE_META,
  MESSAGE_STATUS_META,
  type ContactMessage,
  type ContactMessageStatus,
} from '../contact/contactTypes';
import {
  filterContactMessages,
  formatContactTimestamp,
} from '../contact/contactLogic';
import { useContactMessagesStore } from '../store/useContactMessagesStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';

interface ContactMessagesAdminManagerProps {
  isFa: boolean;
}

const FILTER_TABS: Array<{
  id: 'all' | ContactMessageStatus;
  en: string;
  fa: string;
}> = [
  { id: 'all', en: 'Inbox', fa: 'همه پیام‌ها' },
  { id: 'unread', en: 'Unread', fa: 'خوانده‌نشده' },
  { id: 'read', en: 'Read', fa: 'خوانده‌شده' },
  { id: 'replied', en: 'Replied', fa: 'پاسخ‌داده‌شده' },
  { id: 'archived', en: 'Archived', fa: 'آرشیو' },
];

export const ContactMessagesAdminManager: React.FC<
  ContactMessagesAdminManagerProps
> = ({ isFa }) => {
  const sessionToken = useSiteSettingsStore((s) => s.sessionToken);
  const adminUsername = useSiteSettingsStore((s) => s.adminUsername);
  const messages = useContactMessagesStore((s) => s.messages);
  const busy = useContactMessagesStore((s) => s.busy);
  const error = useContactMessagesStore((s) => s.error);
  const loadMessages = useContactMessagesStore((s) => s.loadMessages);
  const updateStatus = useContactMessagesStore((s) => s.updateStatus);
  const sendReply = useContactMessagesStore((s) => s.sendReply);
  const deleteMessage = useContactMessagesStore((s) => s.deleteMessage);

  const [statusFilter, setStatusFilter] = useState<'all' | ContactMessageStatus>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyBusyId, setReplyBusyId] = useState<string | null>(null);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'ok' | 'warn';
    text: string;
  } | null>(null);

  useEffect(() => {
    void loadMessages(sessionToken);
  }, [loadMessages, sessionToken]);

  const filtered = useMemo(
    () => filterContactMessages(messages, statusFilter, searchQuery),
    [messages, statusFilter, searchQuery]
  );

  const counts = useMemo(() => {
    let unread = 0;
    let replied = 0;
    let archived = 0;
    for (const m of messages) {
      if (m.status === 'unread') unread += 1;
      if (m.status === 'replied') replied += 1;
      if (m.status === 'archived') archived += 1;
    }
    return { total: messages.length, unread, replied, archived };
  }, [messages]);

  const selectedMessage: ContactMessage | null = useMemo(() => {
    if (filtered.length === 0) return null;
    if (selectedId) {
      const found = filtered.find((m) => m.id === selectedId);
      if (found) return found;
    }
    return filtered[0] ?? null;
  }, [filtered, selectedId]);

  const handleSelectMessage = async (msg: ContactMessage) => {
    setSelectedId(msg.id);
    setConfirmDeleteId(null);
    setNotice(null);
    if (msg.status === 'unread') {
      await updateStatus(sessionToken, msg.id, 'read');
    }
  };

  const handleChangeStatus = async (
    msg: ContactMessage,
    nextStatus: ContactMessageStatus
  ) => {
    setStatusBusyId(msg.id);
    setNotice(null);
    const ok = await updateStatus(sessionToken, msg.id, nextStatus);
    setStatusBusyId(null);
    if (ok) {
      const meta = MESSAGE_STATUS_META[nextStatus];
      setNotice({
        tone: 'ok',
        text: isFa
          ? `وضعیت پیام ${msg.referenceCode} به «${meta.fa}» تغییر یافت.`
          : `Message ${msg.referenceCode} marked as ${meta.en}.`,
      });
    }
  };

  const handleSendReply = async (msg: ContactMessage) => {
    const body = (replyDrafts[msg.id] ?? '').trim();
    if (body.length < 2) return;
    setReplyBusyId(msg.id);
    setNotice(null);
    const res = await sendReply(
      sessionToken,
      msg.id,
      body,
      adminUsername || 'Parsa Vakili'
    );
    setReplyBusyId(null);
    if (res.ok) {
      setReplyDrafts((prev) => ({ ...prev, [msg.id]: '' }));
      setNotice({
        tone: res.emailSent ? 'ok' : 'warn',
        text: res.emailSent
          ? isFa
            ? `پاسخ شما ثبت شد و ایمیل پاسخ از طریق ${res.emailProvider?.toUpperCase() || 'SMTP'} به ${msg.email} ارسال گردید.`
            : `Reply logged and emailed via ${res.emailProvider?.toUpperCase() || 'SMTP'} to ${msg.email}.`
          : isFa
            ? 'پاسخ در تاریخچه پیام ثبت شد، اما ارسال ایمیل انجام نشد (تنظیمات SMTP را بررسی کنید).'
            : 'Reply saved in history, but email delivery was skipped (check SMTP settings).',
      });
    }
  };

  const handleDelete = async (msg: ContactMessage) => {
    setStatusBusyId(msg.id);
    const ok = await deleteMessage(sessionToken, msg.id);
    setStatusBusyId(null);
    setConfirmDeleteId(null);
    if (ok) {
      if (selectedId === msg.id) setSelectedId(null);
      setNotice({
        tone: 'ok',
        text: isFa
          ? `پیام ${msg.referenceCode} حذف شد.`
          : `Message ${msg.referenceCode} deleted.`,
      });
    }
  };

  const handleCopyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      window.setTimeout(() => setCopiedEmail(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const statusToneText = (status: ContactMessageStatus): string => {
    switch (status) {
      case 'unread':
        return 'text-cyan-300';
      case 'replied':
        return 'text-emerald-300';
      case 'archived':
        return 'text-amber-300';
      default:
        return 'text-slate-400';
    }
  };

  return (
    <div data-testid="admin-messages-inbox" className="space-y-4">
      {/* Top Toolbar: Summary & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-white">
            {isFa ? 'صندوق پیام‌ها و درخواست‌های پروژه' : 'Contact & Project Inquiry Inbox'}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-400">
            <span>
              {isFa ? `کل: ${counts.total}` : `Total: ${counts.total}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className={counts.unread > 0 ? 'text-cyan-300 font-semibold' : ''}>
              {isFa ? `خوانده‌نشده: ${counts.unread}` : `Unread: ${counts.unread}`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-300/90">
              {isFa ? `پاسخ‌داده‌شده: ${counts.replied}` : `Replied: ${counts.replied}`}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadMessages(sessionToken)}
          disabled={busy}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-white disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>{isFa ? 'به‌روزرسانی' : 'Refresh'}</span>
        </button>
      </div>

      {/* Filter Bar + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={isFa ? 'فیلتر وضعیت پیام‌ها' : 'Message Status Filter'}
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900/90 p-1"
        >
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isFa ? tab.fa : tab.en}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isFa
                ? 'جستجو با نام، ایمیل، موضوع یا کد...'
                : 'Search name, email, subject, code...'
            }
            aria-label={isFa ? 'جستجو در پیام‌ها' : 'Search inbox messages'}
            className="w-full rounded-lg border border-slate-800 bg-slate-950/80 py-1.5 pe-3 ps-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
            notice.tone === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Loading State */}
      {busy && messages.length === 0 ? (
        <div className="space-y-2 py-4">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-14 animate-pulse rounded-lg border border-slate-800/80 bg-slate-900/50"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        /* Empty State */
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-slate-950/40 px-6 py-12 text-center">
          <Inbox className="h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-slate-200">
            {messages.length === 0
              ? isFa
                ? 'هنوز پیامی از فرم تماس ثبت نشده است'
                : 'No contact inquiries yet'
              : isFa
                ? 'پیامی مطابق با فیلتر یا جستجوی شما یافت نشد'
                : 'No messages match your current filter'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-400">
            {messages.length === 0
              ? isFa
                ? 'به‌محض اینکه بازدیدکننده‌ای از بخش تماس سایت پیام یا درخواست پروژه بفرستد، اینجا نمایش داده می‌شود و می‌توانید مستقیم از همینجا ایمیل پاسخ بدهید.'
                : 'When visitors submit the contact or project inquiry form, their messages appear here ready for one-click email replies.'
              : isFa
                ? 'فیلتر وضعیت یا عبارت جستجو را تغییر دهید.'
                : 'Try switching the status tab or clearing your search query.'}
          </p>
        </div>
      ) : (
        /* Two-Pane Inbox Workspace: Message List + Reader & Reply Composer */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Pane: Message List */}
          <div className="divide-y divide-slate-800/80 overflow-hidden rounded-xl border border-slate-800 bg-slate-950/60 lg:col-span-5">
            {filtered.map((msg) => {
              const active = selectedMessage?.id === msg.id;
              const typeMeta = INQUIRY_TYPE_META[msg.inquiryType];
              const statusMeta = MESSAGE_STATUS_META[msg.status];
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => void handleSelectMessage(msg)}
                  className={`block w-full px-3.5 py-3 text-start transition-colors ${
                    active
                      ? 'bg-cyan-500/12 text-white'
                      : 'hover:bg-slate-900/80 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate text-xs ${
                        msg.status === 'unread'
                          ? 'font-bold text-white'
                          : 'font-semibold text-slate-200'
                      }`}
                    >
                      {msg.name}
                    </span>
                    <span
                      dir="ltr"
                      className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500"
                    >
                      {msg.referenceCode}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-300">
                    {msg.subject}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                    <span className={statusToneText(msg.status)}>
                      {isFa ? statusMeta.fa : statusMeta.en}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{isFa ? typeMeta.shortFa : typeMeta.shortEn}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatContactTimestamp(msg.createdAt, isFa)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Pane: Selected Message Detail + Direct SMTP Reply */}
          {selectedMessage && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4 lg:col-span-7">
              {/* Message Header & Quick Actions */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-slate-400">
                    <span className="font-semibold text-cyan-300">
                      {selectedMessage.referenceCode}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={statusToneText(selectedMessage.status)}>
                      {isFa
                        ? MESSAGE_STATUS_META[selectedMessage.status].fa
                        : MESSAGE_STATUS_META[selectedMessage.status].en}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isFa
                        ? INQUIRY_TYPE_META[selectedMessage.inquiryType].fa
                        : INQUIRY_TYPE_META[selectedMessage.inquiryType].en}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-white">
                    {selectedMessage.subject}
                  </h4>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {formatContactTimestamp(selectedMessage.createdAt, isFa)}
                  </p>
                </div>

                {/* Status / Archive / Delete Actions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedMessage.status === 'unread' ? (
                    <button
                      type="button"
                      disabled={statusBusyId === selectedMessage.id}
                      onClick={() => void handleChangeStatus(selectedMessage, 'read')}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-500/60"
                    >
                      <MailOpen className="h-3.5 w-3.5" />
                      <span>{isFa ? 'خوانده شد' : 'Mark Read'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={statusBusyId === selectedMessage.id}
                      onClick={() => void handleChangeStatus(selectedMessage, 'unread')}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-500/60"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>{isFa ? 'خوانده‌نشده' : 'Mark Unread'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={statusBusyId === selectedMessage.id}
                    onClick={() =>
                      void handleChangeStatus(
                        selectedMessage,
                        selectedMessage.status === 'archived' ? 'read' : 'archived'
                      )
                    }
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-amber-500/60"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>
                      {selectedMessage.status === 'archived'
                        ? isFa
                          ? 'بازگردانی'
                          : 'Unarchive'
                        : isFa
                          ? 'آرشیو'
                          : 'Archive'}
                    </span>
                  </button>

                  {confirmDeleteId === selectedMessage.id ? (
                    <button
                      type="button"
                      disabled={statusBusyId === selectedMessage.id}
                      onClick={() => void handleDelete(selectedMessage)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-rose-500 bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isFa ? 'تأیید حذف' : 'Confirm Delete'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedMessage.id)}
                      aria-label={isFa ? 'حذف پیام' : 'Delete message'}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:border-rose-500/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isFa ? 'حذف' : 'Delete'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Sender & Project Metadata */}
              <div className="grid grid-cols-1 gap-2 border-b border-slate-800/80 pb-3.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-slate-500">
                    {isFa ? 'فرستنده: ' : 'Sender: '}
                  </span>
                  <span className="font-semibold text-slate-100">
                    {selectedMessage.name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">
                    {isFa ? 'ایمیل: ' : 'Email: '}
                  </span>
                  <a
                    href={`mailto:${selectedMessage.email}`}
                    dir="ltr"
                    className="truncate font-mono text-cyan-300 hover:underline"
                  >
                    {selectedMessage.email}
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyEmail(selectedMessage.email)}
                    aria-label={isFa ? 'کپی ایمیل' : 'Copy email'}
                    className="shrink-0 text-slate-400 hover:text-cyan-300"
                  >
                    {copiedEmail === selectedMessage.email ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                {selectedMessage.phoneOrTelegram && (
                  <div>
                    <span className="text-slate-500">
                      {isFa ? 'تلفن / تلگرام: ' : 'Phone / Telegram: '}
                    </span>
                    <span dir="ltr" className="font-mono text-slate-200">
                      {selectedMessage.phoneOrTelegram}
                    </span>
                  </div>
                )}
                {selectedMessage.budget && (
                  <div>
                    <span className="text-slate-500">
                      {isFa ? 'بودجه: ' : 'Budget: '}
                    </span>
                    <span className="text-slate-200">{selectedMessage.budget}</span>
                  </div>
                )}
                {selectedMessage.timeline && (
                  <div>
                    <span className="text-slate-500">
                      {isFa ? 'زمان‌بندی: ' : 'Timeline: '}
                    </span>
                    <span className="text-slate-200">
                      {selectedMessage.timeline}
                    </span>
                  </div>
                )}
              </div>

              {/* Message Body */}
              <div className="whitespace-pre-wrap rounded-lg border border-slate-800/80 bg-[#050b18] p-3.5 text-xs leading-relaxed text-slate-200">
                {selectedMessage.message}
              </div>

              {/* Previous Replies History */}
              {selectedMessage.replies && selectedMessage.replies.length > 0 && (
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <p className="text-[11px] font-semibold text-slate-400">
                    {isFa
                      ? `پاسخ‌های ارسال‌شده (${selectedMessage.replies.length})`
                      : `Sent Replies (${selectedMessage.replies.length})`}
                  </p>
                  {selectedMessage.replies.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3 text-xs"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span className="font-semibold text-emerald-300">
                          {rep.senderName}
                        </span>
                        <span className="tabular-nums">
                          {formatContactTimestamp(rep.createdAt, isFa)}
                          {' · '}
                          {rep.emailSent
                            ? isFa
                              ? `ایمیل شد (${rep.emailProvider || 'SMTP'})`
                              : `Emailed (${rep.emailProvider || 'SMTP'})`
                            : isFa
                              ? 'فقط ثبت داخلی'
                              : 'Logged only'}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-slate-200">
                        {rep.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Direct Email Reply Composer */}
              <div className="space-y-2 border-t border-slate-800 pt-3">
                <label
                  htmlFor={`reply-input-${selectedMessage.id}`}
                  className="block text-xs font-semibold text-slate-200"
                >
                  {isFa
                    ? `ارسال پاسخ ایمیلی مستقیم به ${selectedMessage.email}`
                    : `Send Direct Email Reply to ${selectedMessage.email}`}
                </label>
                <textarea
                  id={`reply-input-${selectedMessage.id}`}
                  rows={3}
                  value={replyDrafts[selectedMessage.id] ?? ''}
                  onChange={(e) =>
                    setReplyDrafts((prev) => ({
                      ...prev,
                      [selectedMessage.id]: e.target.value,
                    }))
                  }
                  placeholder={
                    isFa
                      ? 'پاسخ خود را بنویسید؛ با کلیک روی دکمه ارسال، ایمیل دوزبانه مستقیم برای کاربر ارسال می‌شود...'
                      : 'Write your reply; clicking Send will deliver a bilingual email directly via SMTP...'
                  }
                  className="w-full resize-y rounded-lg border border-slate-700 bg-[#050b18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    disabled={
                      replyBusyId === selectedMessage.id ||
                      (replyDrafts[selectedMessage.id] ?? '').trim().length < 2
                    }
                    onClick={() => void handleSendReply(selectedMessage)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {replyBusyId === selectedMessage.id ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{isFa ? 'در حال ارسال...' : 'Sending...'}</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {isFa ? 'ارسال پاسخ ایمیلی' : 'Send Email Reply'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
