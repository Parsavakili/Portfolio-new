import type {
  AcademicPaperConfig,
  AcademicPaperFormat,
} from './promptEngine';
import {
  ACADEMIC_WRITER_MODEL_ID,
  AUTONOMOUS_AGENT_MODEL_ID,
  SMART_ORCHESTRATOR_MODEL_ID,
  SYMPHONY_ORCHESTRATOR_MODEL_ID,
  type OrchestrationModeId,
} from './modelConfig';

export interface FeaturedOrchestrationModeMeta {
  id: OrchestrationModeId;
  iconKey: 'sparkles' | 'music' | 'bot' | 'graduation';
  emoji: string;
  titleEn: string;
  titleFa: string;
  shortLabelEn: string;
  shortLabelFa: string;
  badgeEn: string;
  badgeFa: string;
  descEn: string;
  descFa: string;
  borderActiveClass: string;
  glowClass: string;
  badgeClass: string;
  iconColorClass: string;
}

export const FEATURED_ORCHESTRATION_MODES: readonly FeaturedOrchestrationModeMeta[] = [
  {
    id: SMART_ORCHESTRATOR_MODEL_ID,
    iconKey: 'sparkles',
    emoji: '✨',
    titleEn: 'Smart Multi-Model Mode',
    titleFa: 'حالت هوشمند چندمدله',
    shortLabelEn: 'Smart Mode',
    shortLabelFa: 'حالت هوشمند',
    badgeEn: 'Router',
    badgeFa: 'مسیریاب هوشمند',
    descEn: 'Auto-routes domain specialists & unifies output via Gemini 3.5.',
    descFa: 'انتخاب خودکار مدل‌های متخصص و ترکیب نهایی با Gemini 3.5',
    borderActiveClass:
      'border-violet-400/75 bg-gradient-to-br from-violet-500/20 via-fuchsia-500/10 to-slate-900/90 text-violet-50',
    glowClass: 'shadow-[0_0_18px_rgba(139,92,246,0.34)]',
    badgeClass: 'bg-violet-500/25 text-violet-200 border border-violet-400/35',
    iconColorClass: 'text-violet-300',
  },
  {
    id: SYMPHONY_ORCHESTRATOR_MODEL_ID,
    iconKey: 'music',
    emoji: '🎼',
    titleEn: 'Symphony Mode',
    titleFa: 'حالت سمفونی (شورای دانشمندان)',
    shortLabelEn: 'Symphony',
    shortLabelFa: 'سمفونی علمی',
    badgeEn: 'Council',
    badgeFa: 'داوری همتا',
    descEn: 'Conductor + Parallel Specialists + Peer-Review Critic + Chief Synthesizer.',
    descFa: 'رهبر ارکستر، متخصصان موازی، داور نقاد علمی و تلفیق نهایی',
    borderActiveClass:
      'border-amber-400/75 bg-gradient-to-br from-amber-500/20 via-orange-500/10 to-slate-900/90 text-amber-50',
    glowClass: 'shadow-[0_0_18px_rgba(245,158,11,0.34)]',
    badgeClass: 'bg-amber-500/25 text-amber-200 border border-amber-400/35',
    iconColorClass: 'text-amber-300',
  },
  {
    id: AUTONOMOUS_AGENT_MODEL_ID,
    iconKey: 'bot',
    emoji: '🤖',
    titleEn: 'Autonomous Agent Mode',
    titleFa: 'ایجنت خودکار (ReAct)',
    shortLabelEn: 'Auto Agent',
    shortLabelFa: 'ایجنت خودکار',
    badgeEn: 'ReAct <=5',
    badgeFa: 'حلقه هدفمند',
    descEn: 'Plans <=5 steps, runs Web/cuOpt/Artifacts, verifies & self-corrects.',
    descFa: 'طراحی چک‌لیست، اجرای ابزارهای وب/cuOpt/Artifact و اصلاح خودکار',
    borderActiveClass:
      'border-emerald-400/75 bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-slate-900/90 text-emerald-50',
    glowClass: 'shadow-[0_0_18px_rgba(16,185,129,0.34)]',
    badgeClass: 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35',
    iconColorClass: 'text-emerald-300',
  },
  {
    id: ACADEMIC_WRITER_MODEL_ID,
    iconKey: 'graduation',
    emoji: '🎓',
    titleEn: 'Academic Paper Writer',
    titleFa: 'نویسنده مقاله علمی',
    shortLabelEn: 'Academic Paper',
    shortLabelFa: 'مقاله علمی',
    badgeEn: 'LaTeX + IEEE',
    badgeFa: 'مقاله‌نویس',
    descEn: 'Drafts formal IEEE/ACM/Nature manuscripts with LaTeX & citations.',
    descFa: 'نگارش ساختاریافته مقاله IEEE/ACM/Nature با فرمول LaTeX و منابع',
    borderActiveClass:
      'border-sky-400/75 bg-gradient-to-br from-sky-500/20 via-indigo-500/10 to-slate-900/90 text-sky-50',
    glowClass: 'shadow-[0_0_18px_rgba(56,189,248,0.34)]',
    badgeClass: 'bg-sky-500/25 text-sky-200 border border-sky-400/35',
    iconColorClass: 'text-sky-300',
  },
] as const;

export function getOrchestrationModeUiMeta(
  modelId: string | null | undefined
): FeaturedOrchestrationModeMeta | null {
  const trimmed = (modelId || '').trim();
  return FEATURED_ORCHESTRATION_MODES.find((m) => m.id === trimmed) ?? null;
}

export const ACADEMIC_FORMAT_OPTIONS: Array<{
  id: AcademicPaperFormat;
  labelEn: string;
  labelFa: string;
}> = [
  { id: 'ieee', labelEn: 'IEEE', labelFa: 'IEEE' },
  { id: 'acm', labelEn: 'ACM', labelFa: 'ACM' },
  { id: 'nature', labelEn: 'Nature', labelFa: 'Nature' },
  { id: 'general', labelEn: 'General', labelFa: 'عمومی' },
];

function escapeLatexTextSegment(text: string): string {
  return text
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function formatInlineMarkdownToLatex(line: string): string {
  // Preserve inline math $...$ before escaping prose punctuation
  const mathTokens: string[] = [];
  const withPlaceholders = line.replace(/\$([^$\n]+)\$/g, (_full, expr: string) => {
    const idx = mathTokens.length;
    mathTokens.push(`$${expr}$`);
    return `\uE000MATH${idx}END\uE001`;
  });

  let escaped = escapeLatexTextSegment(withPlaceholders);
  escaped = escaped
    .replace(/\*\*([^*]+)\*\*/g, '\\textbf{$1}')
    .replace(/\*([^*]+)\*/g, '\\textit{$1}')
    .replace(/`([^`]+)`/g, '\\texttt{$1}');

  return escaped.replace(/\uE000MATH(\d+)END\uE001/g, (_full, idxStr: string) => {
    const idx = Number.parseInt(idxStr, 10);
    return mathTokens[idx] ?? '';
  });
}

/**
 * Converts a generated Markdown + LaTeX academic manuscript into a clean,
 * compilable LaTeX document (`\documentclass{IEEEtran}` or `article`) preserving
 * display equations, inline math, sections, bullet lists, and references.
 */
export function convertPaperMarkdownToLatex(
  markdown: string,
  config: AcademicPaperConfig = { format: 'ieee', language: 'en' }
): string {
  const raw = (markdown || '').trim();
  const docClass =
    config.format === 'ieee'
      ? '\\documentclass[conference]{IEEEtran}'
      : '\\documentclass[11pt,a4paper]{article}';

  let paperTitle = 'Generated Research Manuscript';
  const lines = raw.split(/\r?\n/);
  const bodyLines: string[] = [];
  let inDisplayMath = false;
  let inCodeBlock = false;
  let inList = false;

  const closeListIfOpen = () => {
    if (inList) {
      bodyLines.push('\\end{itemize}');
      inList = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      closeListIfOpen();
      if (!inCodeBlock) {
        inCodeBlock = true;
        bodyLines.push('\\begin{verbatim}');
      } else {
        inCodeBlock = false;
        bodyLines.push('\\end{verbatim}');
      }
      continue;
    }

    if (inCodeBlock) {
      bodyLines.push(line);
      continue;
    }

    if (trimmed.startsWith('$$')) {
      closeListIfOpen();
      if (trimmed.length > 2 && trimmed.endsWith('$$')) {
        bodyLines.push('\\[');
        bodyLines.push(trimmed.slice(2, -2).trim());
        bodyLines.push('\\]');
      } else if (!inDisplayMath) {
        inDisplayMath = true;
        bodyLines.push('\\[');
      } else {
        inDisplayMath = false;
        bodyLines.push('\\]');
      }
      continue;
    }

    if (inDisplayMath) {
      bodyLines.push(line);
      continue;
    }

    if (!trimmed) {
      closeListIfOpen();
      bodyLines.push('');
      continue;
    }

    const h1Match = trimmed.match(/^#\s+(.+)$/);
    if (h1Match && paperTitle === 'Generated Research Manuscript') {
      closeListIfOpen();
      paperTitle = formatInlineMarkdownToLatex(h1Match[1].trim());
      continue;
    }

    const h2Match = trimmed.match(/^##\s+(.+)$/);
    if (h2Match) {
      closeListIfOpen();
      const heading = h2Match[1].replace(/^\d+\.\s*/, '').trim();
      if (/^abstract$/i.test(heading)) {
        bodyLines.push('\\begin{abstract}');
      } else {
        if (bodyLines.includes('\\begin{abstract}') && !bodyLines.includes('\\end{abstract}')) {
          bodyLines.push('\\end{abstract}');
        }
        bodyLines.push(`\\section{${formatInlineMarkdownToLatex(heading)}}`);
      }
      continue;
    }

    const h3Match = trimmed.match(/^###\s+(.+)$/);
    if (h3Match) {
      closeListIfOpen();
      bodyLines.push(
        `\\subsection{${formatInlineMarkdownToLatex(h3Match[1].trim())}}`
      );
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (!inList) {
        bodyLines.push('\\begin{itemize}');
        inList = true;
      }
      bodyLines.push(`  \\item ${formatInlineMarkdownToLatex(bulletMatch[1])}`);
      continue;
    }

    closeListIfOpen();
    bodyLines.push(formatInlineMarkdownToLatex(trimmed));
  }

  closeListIfOpen();
  if (inDisplayMath) bodyLines.push('\\]');
  if (inCodeBlock) bodyLines.push('\\end{verbatim}');
  if (bodyLines.includes('\\begin{abstract}') && !bodyLines.includes('\\end{abstract}')) {
    bodyLines.push('\\end{abstract}');
  }

  return [
    docClass,
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage{amsmath,amssymb,amsfonts}',
    '\\usepackage{graphicx}',
    '\\usepackage{hyperref}',
    '',
    `\\title{${paperTitle}}`,
    '\\author{Parsa AI Assistant — Academic Paper Writer}',
    '',
    '\\begin{document}',
    '\\maketitle',
    '',
    bodyLines.join('\n'),
    '',
    '\\end{document}',
    '',
  ].join('\n');
}
