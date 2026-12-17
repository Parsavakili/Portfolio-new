import React from 'react';
import { CodeBlock } from '../CodeBlock';
import {
  SafeMarkdownImage,
  isSafeWebHref,
  type LightboxImageState,
} from '../ChatWebMediaCards';
import type { ChatArtifactType } from '../../utils/chatArtifacts';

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

export function createMarkdownComponents(
  isRTL: boolean,
  onOpenLightbox?: (img: LightboxImageState) => void,
  onPreviewCodeSnippet?: (type: ChatArtifactType, code: string) => void
) {
  const bidiDir = isRTL ? 'rtl' : 'ltr';
  const bidiStyle: React.CSSProperties = {
    direction: bidiDir,
    textAlign: isRTL ? 'right' : 'left',
  };

  return {
    h1: ({ children }: { children?: React.ReactNode }) => (
      <h1
        dir={bidiDir}
        style={bidiStyle}
        className="typo-heading text-base font-bold text-[#61AFEF] mt-4 mb-2.5 tracking-tight border-b border-[#3E4451]/60 pb-1.5 [overflow-wrap:anywhere]"
      >
        {children}
      </h1>
    ),
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2
        dir={bidiDir}
        style={bidiStyle}
        className="typo-heading text-sm font-bold text-[#61AFEF] mt-3.5 mb-2 tracking-tight border-b border-[#3E4451]/60 pb-1 [overflow-wrap:anywhere]"
      >
        {children}
      </h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3
        dir={bidiDir}
        style={bidiStyle}
        className="typo-heading text-xs font-semibold text-[#E5C07B] mt-3 mb-1.5 [overflow-wrap:anywhere]"
      >
        {children}
      </h3>
    ),
    h4: ({ children }: { children?: React.ReactNode }) => (
      <h4
        dir={bidiDir}
        style={bidiStyle}
        className="typo-heading text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 [overflow-wrap:anywhere]"
      >
        {children}
      </h4>
    ),
    h5: ({ children }: { children?: React.ReactNode }) => (
      <h5
        dir={bidiDir}
        style={bidiStyle}
        className="typo-heading text-xs font-semibold text-[#C678DD] mt-2.5 mb-1 [overflow-wrap:anywhere]"
      >
        {children}
      </h5>
    ),
    h6: ({ children }: { children?: React.ReactNode }) => (
      <h6
        dir={bidiDir}
        style={bidiStyle}
        className="typo-heading text-[11px] font-semibold text-[#C678DD] mt-2 mb-0.5 [overflow-wrap:anywhere]"
      >
        {children}
      </h6>
    ),
    p: ({ children }: { children?: React.ReactNode }) => (
      <p
        dir={bidiDir}
        style={bidiStyle}
        className="mb-2 last:mb-0 leading-relaxed text-sm text-[#D4D4D4] [overflow-wrap:anywhere]"
      >
        {children}
      </p>
    ),
    ul: ({ children }: { children?: React.ReactNode }) => (
      <ul
        dir={bidiDir}
        style={bidiStyle}
        className={`list-disc ${isRTL ? 'pr-5 pl-0' : 'pl-5 pr-0'} my-2 space-y-1 text-[#D4D4D4] text-sm marker:text-[#56B6C2]`}
      >
        {children}
      </ul>
    ),
    ol: ({ children }: { children?: React.ReactNode }) => (
      <ol
        dir={bidiDir}
        style={bidiStyle}
        className={`list-decimal ${isRTL ? 'pr-5 pl-0' : 'pl-5 pr-0'} my-2 space-y-1 text-[#D4D4D4] text-sm marker:text-[#C678DD] marker:font-semibold`}
      >
        {children}
      </ol>
    ),
    li: ({ children }: { children?: React.ReactNode }) => (
      <li
        dir={bidiDir}
        style={bidiStyle}
        className="leading-relaxed text-[#D4D4D4] [overflow-wrap:anywhere]"
      >
        {children}
      </li>
    ),
    strong: ({ children }: { children?: React.ReactNode }) => (
      <strong className="font-bold text-[#E09F5A]">{children}</strong>
    ),
    em: ({ children }: { children?: React.ReactNode }) => (
      <em className="italic text-[#C678DD]">{children}</em>
    ),
    table: ({ children }: { children?: React.ReactNode }) => (
      <div
        data-allow-scroll="true"
        dir={bidiDir}
        style={bidiStyle}
        className="my-3 w-full max-w-full min-w-0 overflow-x-auto overscroll-x-contain rounded-lg border border-[#3E4451] bg-[#1E222A]"
      >
        <table
          className={`w-full border-collapse ${isRTL ? 'text-right' : 'text-left'} text-xs`}
        >
          {children}
        </table>
      </div>
    ),
    thead: ({ children }: { children?: React.ReactNode }) => (
      <thead className="bg-[#282C34] text-[#61AFEF] font-semibold">{children}</thead>
    ),
    tbody: ({ children }: { children?: React.ReactNode }) => <tbody>{children}</tbody>,
    tr: ({ children }: { children?: React.ReactNode }) => (
      <tr className="even:bg-[#232731]/50">{children}</tr>
    ),
    th: ({ children }: { children?: React.ReactNode }) => (
      <th
        className={`border-b ${isRTL ? 'border-l last:border-l-0' : 'border-r last:border-r-0'} border-[#3E4451]/70 px-3 py-2 align-top ${isRTL ? 'text-right' : 'text-left'} font-semibold text-[#61AFEF]`}
      >
        {children}
      </th>
    ),
    td: ({ children }: { children?: React.ReactNode }) => (
      <td
        className={`border-b ${isRTL ? 'border-l last:border-l-0' : 'border-r last:border-r-0'} border-[#3E4451]/70 px-3 py-2 align-top text-[#D4D4D4] first:text-[#E5C07B] first:font-medium ${isRTL ? 'text-right' : 'text-left'}`}
      >
        {children}
      </td>
    ),
    pre: ({ children }: { children?: React.ReactNode }) => (
      <pre dir="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>
        {children}
      </pre>
    ),
    code: ({
      className,
      children,
      ...props
    }: {
      className?: string;
      children?: React.ReactNode;
    }) => {
      const codeContent = String(children || '');
      const isFenced =
        Boolean(className && className.startsWith('language-')) ||
        codeContent.includes('\n');
      if (isFenced) {
        const match = /language-(\w+)/.exec(className || '');
        const lang = match ? match[1] : 'code';
        return (
          <div dir="ltr" style={{ direction: 'ltr', unicodeBidi: 'isolate' }}>
            <CodeBlock
              code={codeContent.replace(/\n$/, '')}
              language={lang}
              onPreviewArtifact={onPreviewCodeSnippet}
            />
          </div>
        );
      }
      return (
        <code
          dir="ltr"
          style={{ direction: 'ltr', unicodeBidi: 'isolate' }}
          className="typo-code inline-block max-w-full break-all bg-[#282C34] text-[#98C379] border border-[#3E4451]/80 px-1.5 py-0.5 rounded font-mono text-[0.85em] mx-0.5 align-baseline"
          {...props}
        >
          {children}
        </code>
      );
    },
    blockquote: ({ children }: { children?: React.ReactNode }) => (
      <blockquote
        dir={bidiDir}
        style={bidiStyle}
        className={`typo-accent my-3 ${isRTL ? 'border-r-4 pr-3 pl-0 rounded-r' : 'border-l-4 pl-3 pr-0 rounded-l'} border-[#6A9955] bg-[#1E242B]/70 py-1.5 text-[#89B482] text-sm [overflow-wrap:anywhere]`}
      >
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-4 border-[#3E4451]" />,
    img: ({ src, alt }: { src?: string; alt?: string }) => (
      <SafeMarkdownImage src={src} alt={alt} onOpenLightbox={onOpenLightbox} />
    ),
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
      if (!isSafeWebHref(href)) {
        return (
          <span className="text-slate-300 [overflow-wrap:anywhere]">{children}</span>
        );
      }
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#4FC1FF] underline underline-offset-2 hover:text-[#79D0FF] font-medium break-all [overflow-wrap:anywhere]"
        >
          {children}
        </a>
      );
    },
  };
}
