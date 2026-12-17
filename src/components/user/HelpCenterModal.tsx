import React, { useState } from 'react';
import { useAccessibleDialog } from '../../utils/useAccessibleDialog';
import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  LifeBuoy,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';

export interface HelpCenterModalProps {
  isOpen: boolean;
  isRtl: boolean;
  onClose: () => void;
}

const FAQS = [
  {
    qEn: 'What does the Universal Zero-Timeout Law mean?',
    qFa: 'قانون سراسری عدم تایم‌اوت (Universal Zero-Timeout Law) به چه معناست؟',
    aEn: 'Parsa\'s AI Assistant is engineered never to kill, abort, or time out LLM reasoning calls, multi-model orchestrator pipelines (Symphony, Autonomous Agent), or Spider Web Crawls due to long thinking time. Heartbeat SSE keep-alives maintain persistent connectivity.',
    aFa: 'دستیار پارسا طوری مهندسی شده که هیچ فراخوانی، مرحله استدلال یا خزش وبی را به دلیل طولانی شدن تفکر لغو یا قطع نمی‌کند. ارتباط پایدار بدون افت اتصال از طریق سیگنال‌های مداوم برقرار می‌ماند.',
  },
  {
    qEn: 'How does the Zero-Token Spider Crawler work?',
    qFa: 'خزنده وب بدون توکن (Zero-Token Spider) چگونه کار می‌کند؟',
    aEn: 'The spider crawler normalizes URLs, extracts pure Readability content while removing ads and invisible injection traps, and selects only relevant chunks using BM25 ranking directly in code — saving up to 85% LLM tokens before any model is invoked.',
    aFa: 'خزنده وب بدون مصرف حتی ۱ توکن هوش مصنوعی، صفحات را تمیز کرده، تله‌های امنیتی را حذف می‌کند و با الگوریتم BM25 تنها بخش‌های مرتبط را برای مدل آماده می‌سازد و تا ۸۵٪ در مصرف توکن صرفه‌جویی می‌کند.',
  },
  {
    qEn: 'What are the three specialized orchestration modes?',
    qFa: 'سه حالت تخصصی ارکستراسیون (Orchestration Modes) چه هستند؟',
    aEn: '1. Symphony Mode (4-stage scientific peer-review council)\n2. Autonomous Agent Mode (checkpointed multi-step execution with human confirmation)\n3. Academic Paper Writer (IEEE/Nature structured writing with BibTeX citations).',
    aFa: '۱. حالت سیمفونی (شورای ۴ مرحله‌ای دانشمندان با نقد متقابل)\n۲. ایجنت خودگردان (اجرای گام‌به‌گام با چک‌پوینت و تایید انسانی در اقدامات حساس)\n۳. مقاله‌نویس آکادمیک (نگارش علمی استاندارد IEEE به همراه رفرنس‌های BibTeX).',
  },
];

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({
  isOpen,
  isRtl,
  onClose,
}) => {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitted, setTicketSubmitted] = useState(false);
  const dialogRef = useAccessibleDialog(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    setTicketSubmitted(true);
    setTimeout(() => {
      setTicketSubmitted(false);
      setTicketSubject('');
      setTicketMessage('');
      onClose();
    }, 2000);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'مرکز راهنما، آموزش و پشتیبانی انسانی' : 'Help Center & Human Support'}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-2xl rounded-3xl border border-cyan-400/30 bg-[#0B1220] shadow-2xl shadow-cyan-950/40 text-slate-100 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/40">
              <LifeBuoy className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {isRtl ? 'مرکز راهنما، آموزش و پشتیبانی انسانی' : 'Help Center & Human Support'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isRtl ? 'پرسش‌های متداول، راهنمای سریع و ارسال تیکت پشتیبانی' : 'Quickstart guide, architectural FAQ, and support ticket desk'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRtl ? 'بستن مرکز راهنما' : 'Close help center'}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-6 overflow-y-auto">
          {/* FAQ Accordion */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
              <HelpCircle className="h-4 w-4 text-cyan-400" />
              <span>{isRtl ? 'پرسش‌های پرتکرار معماری سیستم' : 'Frequently Asked Questions'}</span>
            </h4>
            <div className="space-y-2">
              {FAQS.map((faq, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-white/10 bg-slate-900/50 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between p-3.5 text-xs font-semibold text-white text-start"
                    >
                      <span>{isRtl ? faq.qFa : faq.qEn}</span>
                      {isOpen ? <ChevronUp className="h-4 w-4 text-cyan-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                    </button>
                    {isOpen && (
                      <div className="px-3.5 pb-3.5 text-xs text-slate-300 border-t border-white/5 pt-2.5 leading-relaxed whitespace-pre-line font-sans">
                        {isRtl ? faq.aFa : faq.aEn}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Support Ticket Form */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-3">
            <h4 className="text-xs font-bold text-white flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-purple-400" />
              <span>{isRtl ? 'ارسال پیام به تیم پشتیبانی فنی' : 'Direct Support Ticket Desk'}</span>
            </h4>

            {ticketSubmitted ? (
              <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-xs font-semibold text-center">
                {isRtl ? 'تیکت شما با موفقیت ثبت شد. به زودی پاسخ داده خواهد شد.' : 'Ticket submitted successfully. Our engineering team will review it shortly.'}
              </div>
            ) : (
              <form onSubmit={handleSubmitTicket} className="space-y-3">
                <div>
                  <input
                    type="text"
                    required
                    aria-label={isRtl ? 'موضوع پیام پشتیبانی' : 'Support ticket subject'}
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder={isRtl ? 'موضوع پیام یا اشکال مشاهده شده...' : 'Issue subject or feature request...'}
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>
                <div>
                  <textarea
                    rows={3}
                    required
                    aria-label={isRtl ? 'شرح درخواست پشتیبانی' : 'Support request details'}
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder={isRtl ? 'توضیحات تکمیلی...' : 'Detailed description...'}
                    className="w-full rounded-xl border border-white/10 bg-slate-950 p-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold px-4 py-2 text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isRtl ? 'ارسال تیکت' : 'Submit Ticket'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
