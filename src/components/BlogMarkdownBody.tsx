import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CodeBlock } from './CodeBlock';
import {
  SafeMarkdownImage,
  isSafeWebHref,
} from './ai-assistant/markdownSafeMedia';

interface BlogMarkdownBodyProps {
  content: string;
  isRtl: boolean;
}

/**
 * Renders blog post bodies as GFM Markdown with accessible heading levels
 * (h2-h4 so the article keeps a single primary h1), safe links/images, and
 * strictly LTR inline & fenced code blocks with copy buttons.
 */
export const BlogMarkdownBody: React.FC<BlogMarkdownBodyProps> = ({
  content,
  isRtl,
}) => {
  const components = useMemo(() => {
    const dir = isRtl ? 'rtl' : 'ltr';
    const alignClass = isRtl ? 'text-right' : 'text-left';
    return {
      h1: ({ children }: { children?: React.ReactNode }) => (
        <h2 dir={dir} className={`typo-heading mt-6 mb-2.5 text-xl font-bold text-slate-950 dark:text-white ${alignClass}`}>
          {children}
        </h2>
      ),
      h2: ({ children }: { children?: React.ReactNode }) => (
        <h2 dir={dir} className={`typo-heading mt-6 mb-2.5 text-xl font-bold text-slate-950 dark:text-white ${alignClass}`}>
          {children}
        </h2>
      ),
      h3: ({ children }: { children?: React.ReactNode }) => (
        <h3 dir={dir} className={`typo-heading mt-5 mb-2 text-lg font-semibold text-slate-900 dark:text-slate-100 ${alignClass}`}>
          {children}
        </h3>
      ),
      h4: ({ children }: { children?: React.ReactNode }) => (
        <h4 dir={dir} className={`typo-heading mt-4 mb-1.5 text-base font-semibold text-slate-900 dark:text-slate-100 ${alignClass}`}>
          {children}
        </h4>
      ),
      p: ({ children }: { children?: React.ReactNode }) => (
        <p dir={dir} className={`mb-4 whitespace-pre-wrap leading-[1.85] last:mb-0 ${alignClass}`}>
          {children}
        </p>
      ),
      ul: ({ children }: { children?: React.ReactNode }) => (
        <ul dir={dir} className={`my-3 list-disc space-y-1.5 ${isRtl ? 'pr-6' : 'pl-6'}`}>
          {children}
        </ul>
      ),
      ol: ({ children }: { children?: React.ReactNode }) => (
        <ol dir={dir} className={`my-3 list-decimal space-y-1.5 ${isRtl ? 'pr-6' : 'pl-6'}`}>
          {children}
        </ol>
      ),
      blockquote: ({ children }: { children?: React.ReactNode }) => (
        <blockquote
          dir={dir}
          className="my-4 border-s-4 border-cyan-500/60 bg-slate-100/70 px-4 py-2 text-slate-700 dark:bg-white/5 dark:text-slate-300"
        >
          {children}
        </blockquote>
      ),
      pre: ({ children }: { children?: React.ReactNode }) => (
        <div dir="ltr" className="my-4 text-left">
          {children}
        </div>
      ),
      code: ({
        className,
        children,
      }: {
        className?: string;
        children?: React.ReactNode;
      }) => {
        const match = /language-([\w-]+)/.exec(className || '');
        const raw = String(children ?? '').replace(/\n$/, '');
        if (match || raw.includes('\n')) {
          return (
            <CodeBlock
              language={match?.[1] || 'text'}
              code={raw}
            />
          );
        }
        return (
          <code
            dir="ltr"
            style={{ unicodeBidi: 'isolate' }}
            className="inline-block rounded-md border border-slate-300/70 bg-slate-200/70 px-1.5 py-0.5 font-mono text-[0.88em] text-cyan-800 dark:border-white/15 dark:bg-slate-800/80 dark:text-cyan-300"
          >
            {children}
          </code>
        );
      },
      a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
        if (!href || !isSafeWebHref(href)) {
          return <span>{children}</span>;
        }
        const isExternal = /^https?:\/\//i.test(href);
        return (
          <a
            href={href}
            {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="font-medium text-cyan-700 underline underline-offset-2 hover:text-cyan-600 dark:text-cyan-300 dark:hover:text-cyan-200"
          >
            {children}
          </a>
        );
      },
      img: ({ src, alt }: { src?: string; alt?: string }) => (
        <SafeMarkdownImage src={src} alt={alt || ''} />
      ),
      table: ({ children }: { children?: React.ReactNode }) => (
        <div className="my-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full border-collapse text-sm">{children}</table>
        </div>
      ),
      th: ({ children }: { children?: React.ReactNode }) => (
        <th className={`border-b border-slate-200 bg-slate-100/80 px-3 py-2 font-semibold dark:border-white/10 dark:bg-white/5 ${alignClass}`}>
          {children}
        </th>
      ),
      td: ({ children }: { children?: React.ReactNode }) => (
        <td className={`border-b border-slate-200/70 px-3 py-2 dark:border-white/10 ${alignClass}`}>
          {children}
        </td>
      ),
    };
  }, [isRtl]);

  return (
    <div className="typo-editorial mt-7 text-[15px] leading-[1.85] text-slate-800 dark:text-slate-200">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  );
};
