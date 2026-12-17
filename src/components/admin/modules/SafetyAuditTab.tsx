import React, { useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  History,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { adminStore, type AuditLogEntry } from '../../../services/admin/adminStore';
import {
  feedbackStore,
  type ModerationQueueItem,
} from '../../../services/feedback/feedbackStore';

interface SafetyAuditTabProps {
  isRtl: boolean;
  canEdit: boolean;
}

export const SafetyAuditTab: React.FC<SafetyAuditTabProps> = ({
  isRtl,
  canEdit,
}) => {
  const [subSection, setSubSection] = useState<'moderation_queue' | 'audit_log' | 'spider_firewall'>('moderation_queue');
  const [queue, setQueue] = useState<ModerationQueueItem[]>(() =>
    feedbackStore.getModerationQueue()
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    adminStore.getAuditLogs()
  );

  // Spider Crawler firewall state
  const [allowedDomains, setAllowedDomains] = useState<string[]>([
    '*.github.com',
    '*.arxiv.org',
    'docs.nvidia.com',
    'wikipedia.org',
  ]);
  const [blockedDomains, setBlockedDomains] = useState<string[]>([
    'malicious-trap.internal',
    'phishing-link.net',
    'login.suspicious.com',
  ]);
  const [newAllowedDomain, setNewAllowedDomain] = useState('');
  const [newBlockedDomain, setNewBlockedDomain] = useState('');

  const handleUpdateStatus = (id: string, status: ModerationQueueItem['status']) => {
    if (!canEdit) return;
    feedbackStore.updateQueueItemStatus(id, status, 'ADMIN');
    setQueue([...feedbackStore.getModerationQueue()]);
    adminStore.recordAudit('Moderation Queue', `Marked item ${id} as ${status}`);
    setAuditLogs([...adminStore.getAuditLogs()]);
  };

  const handleAddAllowed = () => {
    if (!newAllowedDomain.trim() || !canEdit) return;
    setAllowedDomains([...allowedDomains, newAllowedDomain.trim()]);
    adminStore.recordAudit('Spider Firewall', `Added allowed domain: ${newAllowedDomain.trim()}`);
    setNewAllowedDomain('');
    setAuditLogs([...adminStore.getAuditLogs()]);
  };

  const handleAddBlocked = () => {
    if (!newBlockedDomain.trim() || !canEdit) return;
    setBlockedDomains([...blockedDomains, newBlockedDomain.trim()]);
    adminStore.recordAudit('Spider Firewall', `Added blocked domain: ${newBlockedDomain.trim()}`);
    setNewBlockedDomain('');
    setAuditLogs([...adminStore.getAuditLogs()]);
  };

  return (
    <div className="space-y-6 text-slate-200">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex gap-2">
          {[
            { id: 'moderation_queue', labelEn: 'Human Review Queue', labelFa: 'صف بررسی بازبین انسانی' },
            { id: 'audit_log', labelEn: 'Immutable Audit Log', labelFa: 'لاگ غیرقابل تغییر تغییرات (Audit)' },
            { id: 'spider_firewall', labelEn: 'Spider Domain Firewall', labelFa: 'فایروال دامنه‌های خزنده وب' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubSection(tab.id as any)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                subSection === tab.id
                  ? 'border border-cyan-400/60 bg-cyan-500/20 text-cyan-200 shadow-md'
                  : 'border border-white/5 bg-slate-900/40 text-slate-400 hover:border-white/15 hover:text-white'
              }`}
            >
              {isRtl ? tab.labelFa : tab.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* 1. Human Review Queue */}
      {subSection === 'moderation_queue' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                <span>{isRtl ? 'صف بررسی درخواست‌های پرچسب‌خورده' : 'Flagged Inquiries & Review Queue'}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {isRtl
                  ? 'پیام‌های شناسایی شده توسط حفاظ‌های قطعی یا هوش مصنوعی جهت تایید، رد یا ارجاع.'
                  : 'Deterministic & AI triggered safety flags requiring human oversight.'}
              </p>
            </div>
            <span className="font-mono text-xs text-amber-400 bg-amber-950/60 border border-amber-500/30 px-3 py-1 rounded-xl">
              {queue.filter((q) => q.status === 'pending').length} Pending
            </span>
          </div>

          <div className="space-y-3">
            {queue.map((item) => {
              const isPending = item.status === 'pending';
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-mono font-bold uppercase ${
                          item.severity === 'high'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : item.severity === 'medium'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                        }`}
                      >
                        {item.severity} severity
                      </span>
                      <span className="font-mono text-[11px] text-cyan-300">{item.id}</span>
                      <span className="text-slate-400 font-mono text-[10px]">
                        {new Date(item.createdAt).toLocaleTimeString()}
                      </span>
                    </div>

                    <span
                      className={`font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                        item.status === 'approved'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : item.status === 'dismissed'
                            ? 'bg-slate-800 text-slate-400'
                            : item.status === 'escalated'
                              ? 'bg-purple-500/20 text-purple-300'
                              : 'bg-amber-500/20 text-amber-300 animate-pulse'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">
                        {isRtl ? 'درخواست کاربر' : 'User Prompt'}
                      </span>
                      <div className="bg-slate-950/70 p-2.5 rounded-xl border border-white/5 font-sans text-white">
                        {item.userPrompt}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">
                        {isRtl ? 'پاسخ ارائه‌شده توسط دستیار' : 'Assistant Safe Response'}
                      </span>
                      <div className="bg-slate-950/70 p-2.5 rounded-xl border border-white/5 font-sans text-slate-300">
                        {item.assistantResponse}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-amber-300 font-mono flex items-center gap-1.5 pt-1">
                    <AlertOctagon className="h-3.5 w-3.5" />
                    <span>Trigger: {item.flagReason}</span>
                  </div>

                  {canEdit && isPending && (
                    <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-2.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item.id, 'dismissed')}
                        className="rounded-xl border border-white/10 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700 transition-colors"
                      >
                        {isRtl ? 'صرف‌نظر و بایگانی' : 'Dismiss'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item.id, 'escalated')}
                        className="rounded-xl border border-purple-500/40 bg-purple-600/30 px-3 py-1.5 text-xs text-purple-200 hover:bg-purple-600/50 transition-colors"
                      >
                        {isRtl ? 'ارجاع به مدیر ارشد' : 'Escalate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUpdateStatus(item.id, 'approved')}
                        className="rounded-xl border border-emerald-400/50 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
                      >
                        {isRtl ? 'تأیید ایمنی' : 'Approve Safe'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Immutable Audit Log */}
      {subSection === 'audit_log' && (
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <History className="h-4 w-4 text-cyan-400" />
                <span>{isRtl ? 'لاگ ثبت تمام تغییرات مدیریتی' : 'Immutable Administration Audit Trail'}</span>
              </h3>
              <p className="text-xs text-slate-400">
                {isRtl ? 'هرگونه ذخیره، بازگردانی، تغییر سهمیه و تغییر وضعیت ثبت می‌گردد.' : 'Records all role actions, configuration rollbacks, and policy overrides.'}
              </p>
            </div>
            <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-2.5 py-1 rounded-lg">
              {auditLogs.length} Records
            </span>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {auditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                {isRtl ? 'هنوز تغییری ثبت نشده است.' : 'No audit records logged yet.'}
              </div>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-white/5 bg-slate-950/60 p-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-cyan-300">{log.action}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.2 text-[9px] font-mono text-slate-300">
                        {log.module}
                      </span>
                      <span className="text-slate-500 text-[10px] font-mono">
                        by {log.actor} ({log.role})
                      </span>
                    </div>
                    <p className="text-slate-300 text-[11px]">{log.detail}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slate-500">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. Spider Domain Firewall */}
      {subSection === 'spider_firewall' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Allowlist */}
          <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/50 p-5 space-y-4">
            <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              <span>{isRtl ? 'دامنه‌های مجاز خزنده وب (Allowlist)' : 'Crawler Domain Allowlist'}</span>
            </h3>
            {canEdit && (
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label={isRtl ? 'افزودن دامنه به فهرست مجاز خزنده' : 'Add domain to crawler allowlist'}
                  placeholder="e.g. *.nature.com"
                  value={newAllowedDomain}
                  onChange={(e) => setNewAllowedDomain(e.target.value)}
                  className="flex-1 rounded-xl border border-white/10 bg-slate-950 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  aria-label={isRtl ? 'افزودن دامنه مجاز' : 'Add allowed domain'}
                  onClick={handleAddAllowed}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <div className="space-y-1.5">
              {allowedDomains.map((d, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg bg-slate-950/60 border border-white/5 p-2 text-xs font-mono text-slate-200"
                >
                  <span>{d}</span>
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={isRtl ? `حذف دامنه مجاز ${d}` : `Remove allowed domain ${d}`}
                      onClick={() => setAllowedDomains(allowedDomains.filter((_, idx) => idx !== i))}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Blocklist */}
          <div className="rounded-2xl border border-rose-500/30 bg-slate-900/50 p-5 space-y-4">
            <h3 className="text-sm font-bold text-rose-400 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" />
              <span>{isRtl ? 'دامنه‌های مسدود شده خزنده (Blocklist)' : 'Crawler Domain Blocklist'}</span>
            </h3>
            {canEdit && (
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label={isRtl ? 'افزودن دامنه به فهرست مسدود شده خزنده' : 'Add domain to crawler blocklist'}
                  placeholder="e.g. trap-site.com"
                  value={newBlockedDomain}
                  onChange={(e) => setNewBlockedDomain(e.target.value)}
                  className="flex-1 rounded-xl border border-white/10 bg-slate-950 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  aria-label={isRtl ? 'افزودن دامنه مسدودشده' : 'Add blocked domain'}
                  onClick={handleAddBlocked}
                  className="rounded-xl bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <div className="space-y-1.5">
              {blockedDomains.map((d, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg bg-slate-950/60 border border-white/5 p-2 text-xs font-mono text-slate-200"
                >
                  <span>{d}</span>
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={isRtl ? `حذف دامنه مسدودشده ${d}` : `Remove blocked domain ${d}`}
                      onClick={() => setBlockedDomains(blockedDomains.filter((_, idx) => idx !== i))}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
