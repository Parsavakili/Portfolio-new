import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { usePortfolioI18n } from '../i18n/translations';
import { useBlogStore } from '../store/useBlogStore';
import { useSpaceStore } from '../store/useSpaceStore';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  isError?: boolean;
}

function renderInlineSegments(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((segment, index) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return (
        <strong key={index} className="font-semibold text-white">
          {segment.slice(2, -2)}
        </strong>
      );
    }
    if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      return (
        <code
          key={index}
          dir="ltr"
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[11px] text-cyan-200"
        >
          {segment.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={index}>{segment}</React.Fragment>;
  });
}

function renderFormattedText(text: string): React.ReactNode {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  if (blocks.length === 0) return null;

  return (
    <div className="space-y-2">
      {blocks.map((block, blockIdx) => {
        const lines = block.split('\n').map((l) => l.trimEnd());
        const isBulletList = lines.every((l) => /^[-*•]\s+/.test(l.trim()));
        const isNumberList = lines.every((l) => /^\d+[.)]\s+/.test(l.trim()));

        if (isBulletList) {
          return (
            <ul key={blockIdx} className="list-disc space-y-1 ps-4">
              {lines.map((line, lineIdx) => (
                <li key={lineIdx} className="leading-relaxed">
                  {renderInlineSegments(line.trim().replace(/^[-*•]\s+/, ''))}
                </li>
              ))}
            </ul>
          );
        }

        if (isNumberList) {
          return (
            <ol key={blockIdx} className="list-decimal space-y-1 ps-4">
              {lines.map((line, lineIdx) => (
                <li key={lineIdx} className="leading-relaxed">
                  {renderInlineSegments(line.trim().replace(/^\d+[.)]\s+/, ''))}
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={blockIdx} className="whitespace-pre-wrap leading-relaxed">
            {lines.map((line, lineIdx) => (
              <React.Fragment key={lineIdx}>
                {lineIdx > 0 && <br />}
                {renderInlineSegments(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

const INTENT_LABELS_FA: Record<string, string> = {
  scientific: 'علمی و مهندسی',
  article: 'تحلیل مقاله و وبلاگ',
  portfolio: 'سایت و پارسا وکیلی',
  shop: 'فروشگاه سخت‌افزار',
  general: 'گفتگوی عمومی',
};

const INTENT_LABELS_EN: Record<string, string> = {
  scientific: 'Science & Engineering',
  article: 'Blog & Article',
  portfolio: 'Site & Portfolio',
  shop: 'Hardware Store',
  general: 'General Q&A',
};

export const AiAssistantWidget: React.FC = () => {
  const { language, isRtl, siteSettings, data } = usePortfolioI18n();
  const viewMode = useSpaceStore((s) => s.viewMode);
  const activeSector = useSpaceStore((s) => s.activeSector);
  const freeOrbit = useSpaceStore((s) => s.freeOrbit);
  const inspectionTarget = useSpaceStore((s) => s.inspectionTarget);
  const aiChatOpen = useSpaceStore((s) => s.aiChatOpen);
  const setAiChatOpen = useSpaceStore((s) => s.setAiChatOpen);
  const aiChatInitialPrompt = useSpaceStore((s) => s.aiChatInitialPrompt);
  const consumeAiChatInitialPrompt = useSpaceStore(
    (s) => s.consumeAiChatInitialPrompt
  );

  const blogPosts = useBlogStore((s) => s.posts);
  const selectedPostSlug = useBlogStore((s) => s.selectedPostSlug);

  const assistantName = isRtl
    ? siteSettings.aiAssistantNameFa
    : siteSettings.aiAssistantNameEn;
  const welcomeMessage = isRtl
    ? siteSettings.aiWelcomeMessageFa
    : siteSettings.aiWelcomeMessageEn;

  const starterPrompts = useMemo(() => {
    const raw = isRtl
      ? siteSettings.aiQuickPromptsFa
      : siteSettings.aiQuickPromptsEn;
    return raw
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .slice(0, 5);
  }, [isRtl, siteSettings.aiQuickPromptsEn, siteSettings.aiQuickPromptsFa]);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: welcomeMessage,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  // Keep welcome message updated when admin edits welcome text or language flips
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === 'welcome') {
        return [{ id: 'welcome', role: 'assistant', text: welcomeMessage }];
      }
      return prev;
    });
  }, [welcomeMessage]);

  useEffect(() => {
    if (aiChatOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
  }, [aiChatOpen, messages]);

  useEffect(() => {
    if (!aiChatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAiChatOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [aiChatOpen, setAiChatOpen]);

  const buildPageContext = () => {
    const activePost =
      viewMode === 'BLOG'
        ? blogPosts.find(
            (p) => p.slug === selectedPostSlug || p.id === selectedPostSlug
          ) ?? blogPosts[0]
        : undefined;

    const inspectedProject =
      inspectionTarget?.kind === 'project'
        ? data.projects.find(
            (p) => p.id === inspectionTarget.id.replace('project:', '')
          )
        : undefined;

    return {
      view: viewMode.toLowerCase(),
      sector: viewMode === '3D' ? activeSector : undefined,
      activePostTitle: activePost
        ? isRtl
          ? activePost.titleFa || activePost.titleEn
          : activePost.titleEn || activePost.titleFa
        : undefined,
      activePostSummary: activePost
        ? isRtl
          ? activePost.excerptFa || activePost.excerptEn
          : activePost.excerptEn || activePost.excerptFa
        : undefined,
      activePostBody: activePost
        ? (isRtl
            ? activePost.contentFa || activePost.contentEn
            : activePost.contentEn || activePost.contentFa
          ).slice(0, 1400)
        : undefined,
      activeProjectTitle: inspectedProject?.title,
      activeProjectSummary: inspectedProject?.tagline,
    };
  };

  const sendMessage = async (textToSend?: string) => {
    const prompt = (textToSend ?? input).trim();
    if (!prompt || loading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: prompt,
    };

    const historySnapshot = messagesRef.current
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          history: historySnapshot,
          language,
          pageContext: buildPageContext(),
        }),
      });
      const dataJson = (await res.json().catch(() => null)) as {
        reply?: string;
        error?: string;
        intent?: string;
      } | null;

      if (!res.ok) {
        const errText =
          dataJson?.error ||
          (isRtl
            ? 'در حال حاضر دریافت پاسخ ممکن نیست. لطفاً دوباره امتحان کنید.'
            : 'Unable to reach the assistant right now. Please try again.');
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: errText,
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            text:
              dataJson?.reply ||
              (isRtl ? 'پاسخی دریافت نشد.' : 'No response received.'),
            intent: dataJson?.intent,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: isRtl
            ? 'خطا در برقراری ارتباط با سرور. اتصال اینترنت را بررسی کنید.'
            : 'Network error communicating with the server.',
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Auto-send prefilled prompt when triggered externally (e.g., from Admin Test or Blog article card)
  useEffect(() => {
    if (aiChatOpen && aiChatInitialPrompt) {
      const queued = aiChatInitialPrompt;
      consumeAiChatInitialPrompt();
      void sendMessage(queued);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiChatOpen, aiChatInitialPrompt]);

  if (!siteSettings.aiEnabled) {
    return null;
  }

  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: welcomeMessage,
      },
    ]);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  // Keep launcher clear of the 3D bottom footer & Free-Orbit D-pad (bottom-left) and HUD drawer (right)
  const launcherPosClass =
    viewMode === '3D'
      ? freeOrbit
        ? 'bottom-44 left-3 sm:bottom-48 sm:left-5'
        : 'bottom-14 left-3 sm:bottom-5 sm:left-5'
      : 'bottom-4 end-3 sm:bottom-5 sm:end-5';

  const dialogPosClass =
    viewMode === '3D'
      ? 'bottom-24 left-3 sm:bottom-24 sm:left-5'
      : 'bottom-4 end-3 sm:bottom-5 sm:end-5';

  // Crisp opaque high-contrast surface (no heavy blur over WebGL, zero background text bleed in 2D)
  const surfaceClass =
    'border border-cyan-500/40 bg-[#050c1a] shadow-[0_24px_60px_rgba(2,6,23,0.92)]';

  const intentLabels = isRtl ? INTENT_LABELS_FA : INTENT_LABELS_EN;

  return (
    <>
      {!aiChatOpen && (
        <button
          type="button"
          onClick={() => setAiChatOpen(true)}
          data-testid="ai-assistant-launcher"
          dir={isRtl ? 'rtl' : 'ltr'}
          aria-label={isRtl ? `باز کردن ${assistantName}` : `Open ${assistantName}`}
          className={`fixed z-30 inline-flex h-11 items-center gap-2 rounded-full border border-cyan-400/50 bg-[#050d1c] px-4 text-xs font-semibold text-white shadow-[0_8px_28px_rgba(6,182,212,0.28)] transition-transform hover:scale-[1.03] hover:border-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${launcherPosClass}`}
        >
          <Sparkles className="h-4 w-4 shrink-0 text-cyan-300" />
          <span className="max-w-[160px] truncate">{assistantName}</span>
        </button>
      )}

      {aiChatOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={assistantName}
          data-testid="ai-assistant-dialog"
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`fixed z-40 flex h-[min(510px,calc(100dvh-11rem))] w-[min(410px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl text-slate-100 ${surfaceClass} ${dialogPosClass}`}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/12 bg-slate-900/75 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
                <Bot className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">
                  {assistantName}
                </p>
                <p className="truncate text-[10px] text-cyan-200/80">
                  {isRtl
                    ? 'علمی · مقالات وبلاگ · راهنمای سایت'
                    : 'Science · Blog Articles · Portfolio'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  aria-label={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
                  title={isRtl ? 'پاک کردن گفتگو' : 'Clear conversation'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setAiChatOpen(false)}
                data-testid="ai-assistant-close"
                aria-label={isRtl ? 'بستن چت‌بات' : 'Close assistant'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            data-allow-scroll="true"
            className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 text-xs"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`group max-w-[88%] rounded-2xl px-3.5 py-2.5 ${
                    m.role === 'user'
                      ? 'bg-cyan-500 font-medium text-slate-950'
                      : m.isError
                        ? 'border border-rose-500/40 bg-rose-500/12 text-rose-100'
                        : 'border border-white/12 bg-white/[0.06] text-slate-100'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                  ) : (
                    renderFormattedText(m.text)
                  )}

                  {m.role === 'assistant' && m.id !== 'welcome' && !m.isError && (
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-[10px] text-slate-400">
                      <span>
                        {m.intent ? intentLabels[m.intent] ?? m.intent : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.text)}
                        aria-label={isRtl ? 'کپی پاسخ' : 'Copy answer'}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-cyan-300"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span>{isRtl ? 'کپی شد' : 'Copied'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>{isRtl ? 'کپی' : 'Copy'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.06] px-3.5 py-2.5 text-cyan-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {isRtl
                      ? 'در حال بهینه‌سازی پرسش و پاسخ‌گویی...'
                      : 'Optimizing prompt & generating reply...'}
                  </span>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Starter Quick Questions */}
          {messages.length <= 2 && starterPrompts.length > 0 && !loading && (
            <div
              data-allow-scroll="true"
              className="flex max-h-36 shrink-0 flex-wrap gap-1.5 overflow-y-auto border-t border-white/10 bg-white/[0.02] px-3 pt-2 pb-2.5"
            >
              {starterPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  className="rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-1 text-start text-[11px] font-medium text-cyan-200 transition-colors hover:border-cyan-400/50 hover:bg-cyan-500/20"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex shrink-0 items-center gap-2 border-t border-white/12 bg-slate-900/90 p-3"
          >
            <input
              ref={inputRef}
              type="text"
              data-testid="ai-assistant-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isRtl
                  ? 'سوالت رو درباره علم، مقالات یا پارسا بنویس...'
                  : 'Ask about science, blog articles, or Parsa...'
              }
              aria-label={isRtl ? 'متن پیام برای دستیار هوشمند' : 'Ask the AI assistant'}
              maxLength={1500}
              className="lg-input flex-1 rounded-xl border border-white/15 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none sm:text-xs"
            />
            <button
              type="submit"
              data-testid="ai-assistant-send"
              disabled={!input.trim() || loading}
              aria-label={isRtl ? 'ارسال پیام' : 'Send message'}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500 text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
