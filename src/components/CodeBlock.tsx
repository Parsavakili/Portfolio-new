import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Eye } from 'lucide-react';
import {
  triggerBrowserFileDownload,
  tryFormatValidJson,
} from '../utils/chatDataExport';
import type { ChatArtifactType } from '../utils/chatArtifacts';

interface CodeBlockProps {
  code: string;
  language?: string;
  onPreviewArtifact?: (type: ChatArtifactType, code: string) => void;
}

const CONTROL_KEYWORDS = new Set([
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'default',
  'return',
  'break',
  'continue',
  'try',
  'catch',
  'finally',
  'throw',
  'import',
  'from',
  'export',
  'as',
  'async',
  'await',
  'def',
  'class',
  'yield',
  'with',
  'pass',
  'raise',
  'elif',
  'in',
  'not',
  'and',
  'or',
]);

const STORAGE_KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'int',
  'float',
  'double',
  'char',
  'bool',
  'void',
  'unsigned',
  'signed',
  'long',
  'short',
  'uint8_t',
  'uint16_t',
  'uint32_t',
  'int8_t',
  'int16_t',
  'int32_t',
  'size_t',
  'struct',
  'enum',
  'typedef',
  'template',
  'typename',
  'namespace',
  'using',
  'static',
  'extern',
  'volatile',
  'inline',
  'public',
  'private',
  'protected',
  'virtual',
  'override',
  'this',
  'new',
  'delete',
  'true',
  'false',
  'null',
  'nullptr',
  'undefined',
  'None',
  'True',
  'False',
  'String',
  'boolean',
  'byte',
  'auto',
  'interface',
  'type',
]);

const PREPROCESSOR_REGEX =
  /^(\s*)(#(?:include|define|undef|ifdef|ifndef|if|elif|else|endif|pragma)\b)(.*)$/;

type TokenType =
  | 'comment'
  | 'preprocessor'
  | 'string'
  | 'keywordControl'
  | 'keywordStorage'
  | 'constant'
  | 'function'
  | 'number'
  | 'default';

interface TokenPart {
  type: TokenType;
  text: string;
}

function getTokenClass(type: TokenType): string {
  switch (type) {
    case 'comment':
      return 'text-[#6A9955] italic';
    case 'preprocessor':
      return 'text-[#C586C0]';
    case 'string':
      return 'text-[#CE9178]';
    case 'keywordControl':
      return 'text-[#C586C0]';
    case 'keywordStorage':
      return 'text-[#569CD6]';
    case 'constant':
      return 'text-[#4FC1FF]';
    case 'function':
      return 'text-[#DCDCAA]';
    case 'number':
      return 'text-[#B5CEA8]';
    default:
      return 'text-[#D4D4D4]';
  }
}

function tokenizeSegment(segment: string, isHashCommentLang: boolean): TokenPart[] {
  const parts: TokenPart[] = [];
  let i = 0;

  while (i < segment.length) {
    // Line comment `// ...`
    if (segment[i] === '/' && segment[i + 1] === '/') {
      parts.push({ type: 'comment', text: segment.slice(i) });
      break;
    }

    // Inline block comment `/* ... */`
    if (segment[i] === '/' && segment[i + 1] === '*') {
      const closeIdx = segment.indexOf('*/', i + 2);
      const end = closeIdx === -1 ? segment.length : closeIdx + 2;
      parts.push({ type: 'comment', text: segment.slice(i, end) });
      i = end;
      continue;
    }

    // Python/Bash `# ...` comment
    if (isHashCommentLang && segment[i] === '#') {
      parts.push({ type: 'comment', text: segment.slice(i) });
      break;
    }

    // Strings & chars ("...", '...', `...`)
    const ch = segment[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let end = i + 1;
      while (end < segment.length) {
        if (segment[end] === '\\') {
          end += 2;
          continue;
        }
        if (segment[end] === ch) {
          end++;
          break;
        }
        end++;
      }
      parts.push({ type: 'string', text: segment.slice(i, end) });
      i = end;
      continue;
    }

    // Identifiers, keywords, constants, functions
    const wordMatch = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(segment.slice(i));
    if (wordMatch) {
      const word = wordMatch[0];
      let j = i + word.length;
      while (j < segment.length && segment[j] === ' ') j++;
      const isFunc = j < segment.length && segment[j] === '(';

      if (CONTROL_KEYWORDS.has(word)) {
        parts.push({ type: 'keywordControl', text: word });
      } else if (STORAGE_KEYWORDS.has(word)) {
        parts.push({ type: 'keywordStorage', text: word });
      } else if (/^[A-Z][A-Z0-9_]+$/.test(word)) {
        parts.push({ type: 'constant', text: word });
      } else if (isFunc) {
        parts.push({ type: 'function', text: word });
      } else {
        parts.push({ type: 'default', text: word });
      }
      i += word.length;
      continue;
    }

    // Numbers: hex, binary, float, int
    const numMatch = /^(?:0x[0-9a-fA-F]+|0b[01]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?[fFlLuU]*)/.exec(
      segment.slice(i)
    );
    if (numMatch && (i === 0 || !/[a-zA-Z0-9_]/.test(segment[i - 1]))) {
      parts.push({ type: 'number', text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }

    parts.push({ type: 'default', text: ch });
    i++;
  }

  return parts;
}

function tokenizeLine(line: string, language?: string): React.ReactNode {
  if (!line) return <span>{' '}</span>;

  const lang = (language || '').toLowerCase();
  const isHashCommentLang = [
    'py',
    'python',
    'bash',
    'sh',
    'shell',
    'zsh',
    'yaml',
    'yml',
    'toml',
    'ruby',
    'rb',
    'r',
  ].includes(lang);

  // Preprocessor directives (#include <...>, #define ..., etc.)
  const prepMatch = !isHashCommentLang ? PREPROCESSOR_REGEX.exec(line) : null;
  if (prepMatch) {
    const [, indent, directive, rest] = prepMatch;
    const parts: TokenPart[] = [];
    if (indent) parts.push({ type: 'default', text: indent });
    parts.push({ type: 'preprocessor', text: directive });

    // Highlight <header.h> inside #include
    const angleMatch = /^(\s*)(<[^>]+>)(.*)$/.exec(rest);
    if (angleMatch) {
      if (angleMatch[1]) parts.push({ type: 'default', text: angleMatch[1] });
      parts.push({ type: 'string', text: angleMatch[2] });
      if (angleMatch[3]) {
        parts.push(...tokenizeSegment(angleMatch[3], false));
      }
    } else if (rest) {
      parts.push(...tokenizeSegment(rest, false));
    }

    return (
      <>
        {parts.map((p, idx) => (
          <span key={`p-${idx}`} className={getTokenClass(p.type)}>
            {p.text}
          </span>
        ))}
      </>
    );
  }

  const parts = tokenizeSegment(line, isHashCommentLang);
  return (
    <>
      {parts.map((p, idx) => (
        <span key={`t-${idx}`} className={getTokenClass(p.type)}>
          {p.text}
        </span>
      ))}
    </>
  );
}

function tokenizeSegmentStateful(
  segment: string,
  isHashCommentLang: boolean,
  inBlockComment: boolean
): { parts: TokenPart[]; inBlockComment: boolean } {
  const parts: TokenPart[] = [];
  let i = 0;
  let blockOpen = inBlockComment;

  if (blockOpen) {
    const closeIdx = segment.indexOf('*/');
    if (closeIdx === -1) {
      return { parts: [{ type: 'comment', text: segment }], inBlockComment: true };
    }
    parts.push({ type: 'comment', text: segment.slice(0, closeIdx + 2) });
    i = closeIdx + 2;
    blockOpen = false;
  }

  while (i < segment.length) {
    if (segment[i] === '/' && segment[i + 1] === '/') {
      parts.push({ type: 'comment', text: segment.slice(i) });
      break;
    }

    if (segment[i] === '/' && segment[i + 1] === '*') {
      const closeIdx = segment.indexOf('*/', i + 2);
      if (closeIdx === -1) {
        parts.push({ type: 'comment', text: segment.slice(i) });
        blockOpen = true;
        break;
      }
      parts.push({ type: 'comment', text: segment.slice(i, closeIdx + 2) });
      i = closeIdx + 2;
      continue;
    }

    if (isHashCommentLang && segment[i] === '#') {
      parts.push({ type: 'comment', text: segment.slice(i) });
      break;
    }

    const restParts = tokenizeSegment(segment.slice(i), isHashCommentLang);
    // Advance until next multi-line block comment start if any exists in remainder
    const nextBlockStart = segment.indexOf('/*', i);
    if (nextBlockStart === -1) {
      parts.push(...restParts);
      break;
    }
    // Fall back to character-accurate handling before `/*`
    const before = segment.slice(i, nextBlockStart);
    if (before) {
      parts.push(...tokenizeSegment(before, isHashCommentLang));
    }
    i = nextBlockStart;
  }

  return { parts, inBlockComment: blockOpen };
}

function highlightCode(code: string, language?: string): React.ReactNode[] {
  const lines = code.split('\n');
  const lang = (language || '').toLowerCase();
  const isHashCommentLang = [
    'py',
    'python',
    'bash',
    'sh',
    'shell',
    'zsh',
    'yaml',
    'yml',
    'toml',
    'ruby',
    'rb',
    'r',
  ].includes(lang);
  let inBlockComment = false;

  return lines.map((line, lineIdx) => {
    let renderedLine: React.ReactNode;
    if (!line) {
      renderedLine = <span>{' '}</span>;
    } else if (!inBlockComment && !line.includes('/*')) {
      renderedLine = tokenizeLine(line, language);
    } else {
      const res = tokenizeSegmentStateful(line, isHashCommentLang, inBlockComment);
      inBlockComment = res.inBlockComment;
      renderedLine = (
        <>
          {res.parts.map((p, idx) => (
            <span key={`b-${idx}`} className={getTokenClass(p.type)}>
              {p.text}
            </span>
          ))}
        </>
      );
    }

    return (
      <span key={`line-${lineIdx}`} className="table-row">
        <span
          className="typo-code table-cell select-none pr-4 pl-2 text-right text-[#6E7681] text-xs font-mono min-w-[2.5rem]"
          style={{ userSelect: 'none' }}
        >
          {lineIdx + 1}
        </span>
        <span className="typo-code table-cell whitespace-pre text-[#D4D4D4] font-mono pr-3">
          {renderedLine}
        </span>
      </span>
    );
  });
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language, onPreviewArtifact }) => {
  const [copied, setCopied] = useState(false);
  const cleanLang = language ? language.replace(/^language-/, '') : 'code';
  const lowerLang = cleanLang.toLowerCase();
  const validJson = useMemo(
    () => (lowerLang === 'json' ? tryFormatValidJson(code) : null),
    [lowerLang, code]
  );

  const previewableType: ChatArtifactType | null = useMemo(() => {
    if (!onPreviewArtifact) return null;
    if (lowerLang === 'html' || lowerLang === 'htm') return 'html';
    if (lowerLang === 'svg') return 'svg';
    if (lowerLang === 'mermaid' || lowerLang === 'mmd') return 'mermaid';
    if (lowerLang === 'xml' && /^\s*<svg\b/i.test(code)) return 'svg';
    return null;
  }, [code, lowerLang, onPreviewArtifact]);

  const handleDownloadJson = () => {
    if (!validJson) return;
    triggerBrowserFileDownload(
      validJson,
      `ai-data-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json;charset=utf-8'
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div
      dir="ltr"
      style={{ direction: 'ltr', textAlign: 'left', unicodeBidi: 'isolate' }}
      className="my-3.5 max-w-full min-w-0 rounded-xl overflow-hidden border border-[#3E4451] bg-[#1E1E1E] shadow-lg text-left"
    >
      {/* Top Header Bar */}
      <div className="bg-[#252526] border-b border-[#3E4451]/90 px-3.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] inline-block" />
          </div>
          <span className="typo-hud text-[#9CDCFE] text-xs font-mono uppercase tracking-wide font-semibold">
            {cleanLang}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {previewableType && onPreviewArtifact && (
            <button
              type="button"
              data-testid="codeblock-preview-artifact"
              onClick={() => onPreviewArtifact(previewableType, code)}
              className="typo-hud inline-flex items-center gap-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 px-2 py-1 text-xs text-cyan-200 transition-colors font-mono"
              title="Run interactive preview in Artifact Workbench"
              aria-label="Preview artifact"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </button>
          )}
          {validJson && (
            <button
              type="button"
              data-testid="codeblock-download-json"
              onClick={handleDownloadJson}
              className="typo-hud inline-flex items-center gap-1 rounded bg-[#2D333B] hover:bg-[#38404A] px-2 py-1 text-xs text-[#9CDCFE] transition-colors font-mono"
              title="Download JSON"
              aria-label="Download JSON"
            >
              <Download className="h-3.5 w-3.5" />
              <span>.json</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="typo-hud inline-flex items-center gap-1 rounded bg-[#333333] hover:bg-[#3C3C3C] px-2.5 py-1 text-xs text-[#CCCCCC] transition-colors font-mono"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#98C379]" />
                <span className="text-[#98C379] font-medium">Copied ✓</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Code Body */}
      <div
        dir="ltr"
        data-allow-scroll="true"
        style={{ direction: 'ltr', textAlign: 'left', unicodeBidi: 'isolate' }}
        className="typo-code max-w-full overflow-x-auto overscroll-x-contain py-3 px-2 text-left font-mono bg-[#1E1E1E]"
      >
        <pre
          dir="ltr"
          style={{ direction: 'ltr', textAlign: 'left', unicodeBidi: 'isolate' }}
          className="typo-code m-0 p-0 font-mono text-[13px] leading-6 whitespace-pre text-left table w-full"
        >
          <code
            dir="ltr"
            style={{ direction: 'ltr', textAlign: 'left', unicodeBidi: 'isolate' }}
            className="table-row-group"
          >
            {highlightCode(code, cleanLang)}
          </code>
        </pre>
      </div>
    </div>
  );
};
