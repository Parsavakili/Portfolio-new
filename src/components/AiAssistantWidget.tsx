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
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CodeBlock } from './CodeBlock';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  intent?: string;
  isError?: boolean;
  refinedPrompt?: string;
}

function detectTextDirection(text: string): 'rtl' | 'ltr' {
  if (!text || text.trim().length === 0) return 'rtl';
  const rtlRegex = /[\u0600-\u06FF\u0750-\u077F\u0870-\u0891\u0897-\u08E1\u08E3-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;
  const ltrRegex = /[a-zA-Z]/;
  for (const char of text) {
    if (rtlRegex.test(char)) return 'rtl';
    if (ltrRegex.test(char)) return 'ltr';
  }
  return rtlRegex.test(text) ? 'rtl' : 'ltr';
}

export function normalizePersianMarkdown(text: string): string {
  if (!text) return '';
  let res = text;

  // 1. Ensure space after heading hashes (# through ######)
  res = res.replace(/^(#{1,6})([^\s#])/gm, '$1 $2');

  // 2. Ensure blank lines before and after tables
  const lines = res.split('\n');
  const processedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isTableLine = line.trim().startsWith('|') && line.trim().endsWith('|');
    const prevLine = i > 0 ? lines[i - 1].trim() : '';
    const nextLine = i < lines.length - 1 ? lines[i + 1].trim() : '';

    if (isTableLine) {
      if (i > 0 && prevLine !== '' && !prevLine.startsWith('|')) {
        processedLines.push('');
      }
      processedLines.push(line);
      if (i < lines.length - 1 && nextLine !== '' && !nextLine.startsWith('|')) {
        processedLines.push('');
      }
    } else {
      processedLines.push(line);
    }
  }
  res = processedLines.join('\n');

  // 3. Fix Persian bold/italic punctuation gluing
  res = res.replace(/\*\*([^*]+?)([«»:,،؛()]+)\*\*/g, '**$1**$2');
  res = res.replace(/\*\*([«»:,،؛()]+)([^*]+?)\*\*/g, '$1**$2**');

  return res;
}

function isPersian(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function createMarkdownComponents(isRTL: boolean) {
  return {
    h1: ({ children }: { children?: React.ReactNode }) => (
      <h1 className="text-base font-bold text-[#61AFEF] mt-4 mb-2.5 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1.5">{children}</h1>
    ),
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2 className="text-sm font-bold text-[#61AFEF] mt-3.5 mb-2 tracking-tight font-sans border-b border-[#3E4451]/60 pb-1">{children}</h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3 className="text-xs font-semibold text-[#E5C07B] mt-3 mb-1.5 font-sans">{children}</h3>
    ),
    h4: ({ children }: { children?: React.ReactNode }) => (
      <h4 className="text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans">{children}</h4>
    ),
    h5: ({ children }: { children?: React.ReactNode }) => (
      <h5 className="text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 font-sans">{children}</h5>
    ),
    h6: ({ children }: { children?: React.ReactNode }) => (
      <h6 className="text-[11px] font-semibold text-[#C678DD] mt-2 mb-0.5 font-sans">{children}</h6>
    ),
    p: ({ children }: { children?: React.ReactNode }) => (
      <p className="mb-2 last:mb-0 leading-relaxed text-sm text-[#D4D4D4] font-sans">{children}</p>
    ),
    ul: ({ children }: { children?: React.ReactNode }) => (
      <ul className={`list-disc ${isRTL ? 'pr-5' : 'pl-5'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#56B6C2]`}>{children}</ul>
    ),
    ol: ({ children }: { children?: React.ReactNode }) => (
      <ol className={`list-decimal ${isRTL ? 'pr-5' : 'pl-5'} my-2 space-y-1 text-[#D4D4D4] font-sans text-sm marker:text-[#C678DD] marker:font-semibold`}>{children}</ol>
    ),
    li: ({ children }: { children?: React.ReactNode }) => (
      <li className="leading-relaxed font-sans text-[#D4D4D4]">{children}</li>
    ),
    strong: ({ children }: { children?: React.ReactNode }) => (
      <strong className="font-bold text-[#E09F5A] font-sans">{children}</strong>
    ),
    em: ({ children }: { children?: React.ReactNode }) => (
      <em className="italic text-[#C678DD] font-sans">{children}</em>
    ),
    table: ({ children }: { children?: React.ReactNode }) => (
      <div className="my-3 w-full overflow-x-auto rounded-lg border border-[#3E4451] bg-[#1E222A]">
        <table className={`w-full border-collapse ${isRTL ? 'text-right' : 'text-left'} text-xs font-sans`}>{children}</table>
      </div>
    ),
    thead: ({ children }: { children?: React.ReactNode }) => (
      <thead className="bg-[#282C34] text-[#61AFEF] font-semibold">{children}</thead>
    ),
    tbody: ({ children }: { children?: React.ReactNode }) => (
      <tbody>{children}</tbody>
    ),
    tr: ({ children }: { children?: React.ReactNode }) => (
      <tr className="even:bg-[#232731]/50">{children}</tr>
    ),
    th: ({ children }: { children?: React.ReactNode }) => (
      <th className={`border-b ${isRTL ? 'border-l last:border-l-0' : 'border-r last:border-r-0'} border-[#3E4451]/70 px-3 py-2 align-top ${isRTL ? 'text-right' : 'text-left'} font-semibold text-[#61AFEF]`}>{children}</th>
    ),
    td: ({ children }: { children?: React.ReactNode }) => (
      <td className={`border-b ${isRTL ? 'border-l last:border-l-0' : 'border-r last:border-r-0'} border-[#3E4451]/70 px-3 py-2 align-top text-[#D4D4D4] ${isRTL ? 'text-right' : 'text-left'}`}>{children}</td>
    ),
    pre: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    code: ({ className, children, ...props }: { className?: string; children?: React.ReactNode }) => {
      const codeContent = String(children || '');
      const isFenced = Boolean(className && className.startsWith('language-')) || codeContent.includes('\n');
      if (isFenced) {
        const match = /language-(\w+)/.exec(className || '');
        const lang = match ? match[1] : 'code';
        return <CodeBlock code={codeContent.replace(/\n$/, '')} language={lang} />;
      }
      return (
        <code
          dir="ltr"
          style={{ direction: 'ltr', unicodeBidi: 'isolate' }}
          className="inline-block bg-[#282C34] text-[#98C379] border border-[#3E4451]/80 px-1.5 py-0.5 rounded font-mono text-[0.85em] mx-0.5 align-baseline"
          {...props}
        >
          {children}
        </code>
      );
    },
    blockquote: ({ children }: { children?: React.ReactNode }) => (
      <blockquote className={`my-3 ${isRTL ? 'border-r-4 pr-3 rounded-r' : 'border-l-4 pl-3 rounded-l'} border-[#6A9955] bg-[#1E242B]/70 py-1.5 text-[#89B482] italic font-sans text-sm`}>
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-4 border-[#3E4451]" />,
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#4FC1FF] underline underline-offset-2 hover:text-[#79D0FF] font-medium font-sans"
      >
        {children}
      </a>
    ),
  };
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

function normalizeHexColor(raw: string | undefined, fallback = '#06B6D4'): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : fallback;
}

function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightAccent(hex: string): boolean {
  const safe = normalizeHexColor(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance >= 0.55;
}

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
  const [inspectRefinedPrompt, setInspectRefinedPrompt] = useState(true);
  const [loadingStep, setLoadingStep] = useState<'refining' | 'answering'>('refining');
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

    const historyCap = Math.min(10, Math.max(0, siteSettings.aiMaxHistoryTurns ?? 6));
    const historySnapshot =
      historyCap > 0
        ? messagesRef.current
            .filter((m) => m.id !== 'welcome' && !m.isError)
            .slice(-historyCap)
            .map((m) => ({ role: m.role, text: m.text }))
        : [];

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setLoading(true);
    setLoadingStep('refining');
    const stepTimer = window.setTimeout(() => {
      setLoadingStep('answering');
    }, 500);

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
      window.clearTimeout(stepTimer);
      const dataJson = (await res.json().catch(() => null)) as {
        reply?: string;
        error?: string;
        intent?: string;
        refinedPrompt?: string;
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
            refinedPrompt: dataJson?.refinedPrompt,
          },
        ]);
      }
    } catch {
      window.clearTimeout(stepTimer);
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
      setLoadingStep('refining');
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

  const accentHex = normalizeHexColor(siteSettings.aiAccentColor);
  const accentTextOnSolid = isLightAccent(accentHex) ? '#020617' : '#ffffff';
  const maxPromptLength = Math.min(
    3000,
    Math.max(200, siteSettings.aiMaxPromptLength || 1500)
  );
  const composerPlaceholder = isRtl
    ? siteSettings.aiPlaceholderFa?.trim() ||
      'سوالت رو درباره علم، مقالات یا پارسا بنویس...'
    : siteSettings.aiPlaceholderEn?.trim() ||
      'Ask about science, blog articles, or Parsa...';

  // Respect admin position choice ('left' | 'right' | 'auto') while keeping clear of 3D D-pad
  const posChoice = siteSettings.aiWidgetPosition || 'auto';
  const launcherPosClass =
    posChoice === 'left'
      ? viewMode === '3D' && freeOrbit
        ? 'bottom-44 left-3 sm:bottom-48 sm:left-5'
        : viewMode === '3D'
          ? 'bottom-14 left-3 sm:bottom-5 sm:left-5'
          : 'bottom-4 left-3 sm:bottom-5 sm:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'bottom-14 right-3 sm:bottom-5 sm:right-5'
          : 'bottom-4 right-3 sm:bottom-5 sm:right-5'
        : viewMode === '3D'
          ? freeOrbit
            ? 'bottom-44 left-3 sm:bottom-48 sm:left-5'
            : 'bottom-14 left-3 sm:bottom-5 sm:left-5'
          : 'bottom-4 end-3 sm:bottom-5 sm:end-5';

  const dialogPosClass =
    posChoice === 'left'
      ? viewMode === '3D'
        ? 'bottom-24 left-3 sm:bottom-24 sm:left-5'
        : 'bottom-4 left-3 sm:bottom-5 sm:left-5'
      : posChoice === 'right'
        ? viewMode === '3D'
          ? 'bottom-24 right-3 sm:bottom-24 sm:right-5'
          : 'bottom-4 right-3 sm:bottom-5 sm:right-5'
        : viewMode === '3D'
          ? 'bottom-24 left-3 sm:bottom-24 sm:left-5'
          : 'bottom-4 end-3 sm:bottom-5 sm:end-5';

  // Liquid Glass mode & surface styling
  const isLiquidGlass = siteSettings.enableLiquidGlassMode;
  const surfaceClass = isLiquidGlass
    ? 'backdrop-blur-2xl bg-[#030914]/82 border border-white/28 shadow-[0_30px_90px_rgba(2,6,23,0.95),inset_0_1px_0_rgba(255,255,255,0.35)]'
    : 'border bg-[#050c1a] shadow-[0_24px_60px_rgba(2,6,23,0.92)]';

  const intentLabels = isRtl ? INTENT_LABELS_FA : INTENT_LABELS_EN;

  return (
    <>
      {!aiChatOpen && siteSettings.aiShowFloatingLauncher && (
        <button
          type="button"
          onClick={() => setAiChatOpen(true)}
          data-testid="ai-assistant-launcher"
          dir={isRtl ? 'rtl' : 'ltr'}
          aria-label={isRtl ? `باز کردن ${assistantName}` : `Open ${assistantName}`}
          style={{
            borderColor: hexToRgba(accentHex, 0.55),
            boxShadow: `0 8px 28px ${hexToRgba(accentHex, 0.28)}`,
          }}
          className={`fixed z-30 inline-flex h-11 items-center gap-2 rounded-full border bg-[#050d1c] px-4 text-xs font-semibold text-white transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 ${launcherPosClass}`}
        >
          <Sparkles className="h-4 w-4 shrink-0" style={{ color: accentHex }} />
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
          style={{ borderColor: hexToRgba(accentHex, 0.45) }}
          className={`fixed z-40 flex ${
            viewMode === '3D'
              ? 'h-[min(520px,calc(100dvh-9.5rem))]'
              : 'h-[min(560px,calc(100dvh-6rem))]'
          } w-[min(410px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl text-slate-100 ${surfaceClass} ${dialogPosClass}`}
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/12 bg-slate-900/75 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  borderColor: hexToRgba(accentHex, 0.4),
                  backgroundColor: hexToRgba(accentHex, 0.16),
                  color: accentHex,
                }}
              >
                <Bot className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">
                  {assistantName}
                </p>
                <p
                  className="truncate text-[10px] opacity-85"
                  style={{ color: accentHex }}
                >
                  {isRtl
                    ? siteSettings.aiAllowScientificQuestions
                      ? 'علمی · مقالات وبلاگ · راهنمای سایت'
                      : 'مقالات وبلاگ · راهنمای سایت و پروژه‌ها'
                    : siteSettings.aiAllowScientificQuestions
                      ? 'Science · Blog Articles · Portfolio'
                      : 'Blog Articles · Site & Projects'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setInspectRefinedPrompt(!inspectRefinedPrompt)}
                aria-label={isRtl ? 'نمایش پرامپت بهینه‌شده' : 'Inspect Refined Prompt'}
                title={isRtl ? 'نمایش پرامپت بهینه‌شده' : 'Inspect Refined Prompt'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  inspectRefinedPrompt
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
              </button>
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
            className="min-h-[120px] flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 text-xs"
          >
            {messages.map((m) => {
              const isMsgRTL = isPersian(m.text) || detectTextDirection(m.text) === 'rtl';
              const markdownComponents = createMarkdownComponents(isMsgRTL);
              return (
                <div
                  key={m.id}
                  dir={isMsgRTL ? 'rtl' : 'ltr'}
                  className={`flex ${
                    m.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    dir={isMsgRTL ? 'rtl' : 'ltr'}
                    style={
                      m.role === 'user'
                        ? { backgroundColor: accentHex, color: accentTextOnSolid }
                        : undefined
                    }
                    className={`group max-w-[88%] rounded-2xl px-3.5 py-2.5 font-sans ${
                      isMsgRTL ? 'text-right' : 'text-left'
                    } ${
                      m.role === 'user'
                        ? 'font-medium'
                        : m.isError
                          ? 'border border-rose-500/40 bg-rose-500/12 text-rose-100'
                          : 'border border-white/12 bg-white/[0.06] text-slate-100'
                    }`}
                  >
                  {m.role === 'assistant' && inspectRefinedPrompt && m.refinedPrompt && (
                    <div className="mb-2.5 rounded-lg border border-cyan-500/30 bg-cyan-950/40 p-2.5 text-[11px] text-cyan-200">
                      <div className="flex items-center justify-between font-semibold text-cyan-300 mb-1">
                        <span className="flex items-center gap-1">
                          <Sparkles className="h-3 w-3" />
                          {isRtl ? 'پرامپت بهینه‌شده (Stage 1):' : 'Refined Prompt (Stage 1):'}
                        </span>
                        {m.intent && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-cyan-300">
                            {intentLabels[m.intent] ?? m.intent}
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[10.5px] text-slate-300 whitespace-pre-wrap leading-relaxed">{m.refinedPrompt}</p>
                    </div>
                  )}

                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap leading-relaxed font-sans">{m.text}</p>
                  ) : (
                    <div dir={isMsgRTL ? 'rtl' : 'ltr'} className={`${isMsgRTL ? 'text-right' : 'text-left'} leading-relaxed text-sm text-slate-200 font-sans`}>
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                        {normalizePersianMarkdown(m.text)}
                      </ReactMarkdown>
                    </div>
                  )}

                  {m.role === 'assistant' && m.id !== 'welcome' && !m.isError && (
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-1.5 text-[10px] text-slate-400">
                      <span>
                        {siteSettings.aiShowIntentBadge && m.intent
                          ? intentLabels[m.intent] ?? m.intent
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.text)}
                        aria-label={isRtl ? 'کپی پاسخ' : 'Copy answer'}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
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
            );
          })}

            {loading && (
              <div className="flex justify-start">
                <div
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.06] px-3.5 py-2.5"
                  style={{ color: accentHex }}
                >
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>
                    {loadingStep === 'refining'
                      ? (isRtl ? 'در حال تحلیل و بهینه‌سازی سوال...' : 'Analyzing and refining prompt...')
                      : (isRtl ? 'در حال نوشتن پاسخ...' : 'Generating response...')}
                  </span>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Starter Quick Questions */}
          {siteSettings.aiShowStarterPrompts &&
            messages.length <= 2 &&
            starterPrompts.length > 0 &&
            !loading && (
              <div
                data-allow-scroll="true"
                className="flex max-h-48 shrink-0 flex-wrap gap-1.5 overflow-y-auto border-t border-white/10 bg-white/[0.02] px-3 pt-2 pb-2.5"
              >
                {starterPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    style={{
                      borderColor: hexToRgba(accentHex, 0.3),
                      backgroundColor: hexToRgba(accentHex, 0.1),
                    }}
                    className="rounded-lg border px-2.5 py-1 text-start text-[11px] leading-snug font-medium text-slate-100 transition-opacity hover:opacity-90"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

          {/* Input Composer */}
          {(() => {
            const inputDir = detectTextDirection(input);
            return (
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
                  dir={inputDir}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={composerPlaceholder}
                  aria-label={isRtl ? 'متن پیام برای دستیار هوشمند' : 'Ask the AI assistant'}
                  maxLength={maxPromptLength}
                  className={`lg-input flex-1 rounded-xl border border-white/15 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:outline-none sm:text-xs ${
                    inputDir === 'ltr' ? 'text-left font-mono' : 'text-right'
                  }`}
                />
            <button
              type="submit"
              data-testid="ai-assistant-send"
              disabled={!input.trim() || loading}
              aria-label={isRtl ? 'ارسال پیام' : 'Send message'}
              style={{
                backgroundColor: accentHex,
                color: accentTextOnSolid,
              }}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
            );
          })()}
        </div>
      )}
    </>
  );
};
