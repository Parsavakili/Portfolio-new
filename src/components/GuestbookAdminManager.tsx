import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Inbox,
  MessageSquare,
  Reply,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useGuestbookStore } from '../store/useGuestbookStore';
import { useSiteSettingsStore } from '../store/useSiteSettingsStore';
import {
  GUESTBOOK_LIMITS,
  normalizeGuestbookContact,
  type AdminGuestbookEntry,
} from '../guestbook/guestbookTypes';

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-700 bg-[#090F1E] px-3 py-2 text-base text-slate-100 outline-none transition-colors placeholder:text-slate-500 focus:border-cyan-500 sm:text-sm';

type Filter = 'pending' | 'approved' | 'rejected' | 'all';

/**
 * Admin moderation for the anonymous guestbook: approve, reject, reply, delete.
 * Every action calls the authenticated API; this component holds no authority.
 */
export const GuestbookAdminManager: React.FC<{ isFa: boolean }> = ({ isFa }) => {
  const token = useSiteSettingsStore((s) => s.sessionToken);
  const adminEntries = useGuestbookStore((s) => s.adminEntries);
  const adminBusy = useGuestbookStore((s) => s.adminBusy);
  const adminError = useGuestbookStore((s) => s.adminError);
  const loadAdminEntries = useGuestbookStore((s) => s.loadAdminEntries);
  const moderateEntry = useGuestbookStore((s) => s.moderateEntry);
  const deleteEntry = useGuestbookStore((s) => s.deleteEntry);

  const [filter, setFilter] = useState<Filter>('pending');
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(null);

  useEffect(() => {
    void loadAdminEntries(token);
  }, [loadAdminEntries, token]);

  const safeEntries = useMemo(
    () => (Array.isArray(adminEntries) ? adminEntries : []),
    [adminEntries]
  );

  const counts = useMemo(
    () => ({
      pending: safeEntries.filter((e) => e.status === 'pending').length,
      approved: safeEntries.filter((e) => e.status === 'approved').length,
      rejected: safeEntries.filter((e) => e.status === 'rejected').length,
      all: safeEntries.length,
    }),
    [safeEntries]
  );

  const visible = useMemo(() => {
    const list =
      filter === 'all' ? safeEntries : safeEntries.filter((e) => e.status === filter);
    // Pending first, then newest first (null-safe).
    return list.slice().sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      const bTime = String(b.createdAt ?? '');
      const aTime = String(a.createdAt ?? '');
      return bTime.localeCompare(aTime);
    });
  }, [safeEntries, filter]);

  const handleReply = async (entry: AdminGuestbookEntry) => {
    const reply = String(replyDraft[entry.id] ?? entry.adminReply ?? '').trim();
    const ok = await moderateEntry(token, entry.id, { adminReply: reply });
    if (ok) {
      setSavedEntryId(entry.id);
      window.setTimeout(() => {
        setSavedEntryId((prev) => (prev === entry.id ? null : prev));
      }, 2200);
    }
  };

  const handleStatusChange = async (
    id: string,
    status: AdminGuestbookEntry['status']
  ) => {
    const ok = await moderateEntry(token, id, { status });
    if (ok) {
      setSavedEntryId(id);
      window.setTimeout(() => {
        setSavedEntryId((prev) => (prev === id ? null : prev));
      }, 2000);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['pending', 'approved', 'rejected', 'all'] as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:min-h-[34px] sm:px-2.5 ${
                filter === key
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-700 bg-[#090F1E] text-slate-300 hover:text-white'
              }`}
            >
              {key === 'pending' && <Clock className="h-3.5 w-3.5" aria-hidden="true" />}
              {key === 'approved' && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              {key === 'rejected' && <X className="h-3.5 w-3.5" aria-hidden="true" />}
              {key === 'all' && <Inbox className="h-3.5 w-3.5" aria-hidden="true" />}
              {isFa
                ? key === 'pending'
                  ? 'در انتظار'
                  : key === 'approved'
                    ? 'تأییدشده'
                    : key === 'rejected'
                      ? 'ردشده'
                      : 'همه'
                : key === 'pending'
                  ? 'Pending'
                  : key === 'approved'
                    ? 'Approved'
                    : key === 'rejected'
                      ? 'Rejected'
                      : 'All'}
              <span className="font-mono text-[11px] opacity-70">{counts[key]}</span>
            </button>
          ))}
        </div>
        {adminBusy && (
          <span className="text-xs text-slate-400">
            {isFa ? 'در حال به‌روزرسانی…' : 'Updating…'}
          </span>
        )}
      </div>

      {adminError && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {adminError}
        </p>
      )}

      {visible.length === 0 && !adminBusy && (
        <div className="rounded-xl border border-slate-800 bg-[#060B16] px-4 py-8 text-center text-sm text-slate-400">
          <MessageSquare className="mx-auto mb-2 h-5 w-5 opacity-60" aria-hidden="true" />
          {isFa ? 'پیامی در این دسته نیست.' : 'No messages in this tab.'}
        </div>
      )}

      <ul className="space-y-3">
        {visible.map((entry) => {
          const draft = String(replyDraft[entry.id] ?? entry.adminReply ?? '');
          const safeLink = normalizeGuestbookContact(entry.contact);
          const moderationNote =
            typeof entry.moderationNote === 'string' ? entry.moderationNote : '';

          return (
            <li
              key={entry.id}
              className="rounded-xl border border-slate-800 bg-[#060B16] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {String(entry.name || (isFa ? 'مهمان' : 'Guest'))}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {formatDateTime(entry.createdAt, isFa)}
                    {' · '}
                    {entry.status === 'pending'
                      ? isFa
                        ? 'در انتظار تأیید'
                        : 'pending review'
                      : entry.status === 'approved'
                        ? isFa
                          ? 'منتشر شده'
                          : 'published'
                        : isFa
                          ? 'رد شده'
                          : 'rejected'}
                  </p>
                </div>
                <StatusBadge status={entry.status} isFa={isFa} />
              </div>

              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-200">
                {String(entry.message || '')}
              </p>

              {safeLink && (
                <a
                  href={safeLink}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="mt-2 inline-block break-all font-mono text-[11px] text-cyan-400 underline underline-offset-2"
                >
                  {safeLink}
                </a>
              )}

              {moderationNote && (
                <p className="mt-2 inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-400">
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  {moderationNote}
                </p>
              )}

              {/* reply */}
              <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
                <label
                  htmlFor={`reply-${entry.id}`}
                  className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400"
                >
                  <Reply className="h-3 w-3" aria-hidden="true" />
                  {isFa ? 'پاسخ عمومی شما' : 'Your public reply'}
                </label>
                <textarea
                  id={`reply-${entry.id}`}
                  rows={2}
                  maxLength={GUESTBOOK_LIMITS.replyMax}
                  value={draft}
                  onChange={(e) =>
                    setReplyDraft((prev) => ({ ...prev, [entry.id]: e.target.value }))
                  }
                  placeholder={
                    isFa ? 'اگر بخواهی اینجا پاسخ بده…' : 'Reply here if you want to…'
                  }
                  className={`${INPUT_CLASS} resize-y`}
                />
                <div className="flex flex-wrap items-center gap-2">
                  {entry.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(entry.id, 'approved')}
                      disabled={adminBusy}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-[#02040a] hover:bg-emerald-400 disabled:opacity-50 sm:h-8 sm:min-h-0"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {isFa ? 'تأیید و انتشار' : 'Approve & publish'}
                    </button>
                  )}
                  {entry.status !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(entry.id, 'rejected')}
                      disabled={adminBusy}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090F1E] px-3 text-xs font-semibold text-slate-200 hover:text-white disabled:opacity-50 sm:h-8 sm:min-h-0"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      {isFa ? 'رد کردن' : 'Reject'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleReply(entry)}
                    disabled={adminBusy}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50 sm:h-8 sm:min-h-0"
                  >
                    <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                    {isFa ? 'ذخیره پاسخ' : 'Save reply'}
                  </button>

                  {savedEntryId === entry.id && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      {isFa ? 'ذخیره شد' : 'Saved'}
                    </span>
                  )}

                  {confirmDeleteId === entry.id ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteEntry(token, entry.id);
                          setConfirmDeleteId(null);
                        }}
                        disabled={adminBusy}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50 sm:h-8 sm:min-h-0"
                      >
                        {isFa ? 'تأیید حذف' : 'Confirm delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] px-2 text-xs text-slate-400 hover:text-white sm:h-8 sm:min-h-0"
                      >
                        {isFa ? 'انصراف' : 'Cancel'}
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(entry.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-slate-400 hover:text-rose-300 sm:h-8 sm:min-h-0"
                      aria-label={isFa ? 'حذف پیام' : 'Delete message'}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

const StatusBadge: React.FC<{
  status: AdminGuestbookEntry['status'] | string;
  isFa: boolean;
}> = ({ status, isFa }) => {
  const map: Record<string, { className: string; label: string }> = {
    pending: {
      className: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
      label: isFa ? 'در انتظار' : 'Pending',
    },
    approved: {
      className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
      label: isFa ? 'منتشرشده' : 'Published',
    },
    rejected: {
      className: 'border-slate-600/60 bg-slate-700/20 text-slate-400',
      label: isFa ? 'ردشده' : 'Rejected',
    },
  };
  const item = map[status] ?? map.pending;
  return (
    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${item.className}`}>
      {item.label}
    </span>
  );
};

function formatDateTime(iso: unknown, isFa: boolean): string {
  if (typeof iso !== 'string' || !iso.trim()) return '—';
  try {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso.slice(0, 16);
    return parsed.toLocaleString(isFa ? 'fa-IR' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}
