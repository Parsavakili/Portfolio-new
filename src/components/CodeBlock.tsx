import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  code: string;
  language?: string;
}

function highlightCode(code: string): React.ReactNode[] {
  const lines = code.split('\n');

  return lines.map((line, lineIdx) => {
    return (
      <span key={`line-${lineIdx}`} className="table-row">
        <span
          className="table-cell select-none pr-4 pl-2 text-right text-[#6E7681] text-xs font-mono"
          style={{ userSelect: 'none' }}
        >
          {lineIdx + 1}
        </span>
        <span className="table-cell whitespace-pre text-[#D4D4D4] font-mono">
          {tokenizeLine(line)}
        </span>
      </span>
    );
  });
}

function tokenizeLine(line: string): React.ReactNode {
  if (!line) return <span>{'\n'}</span>;

  // Simple token matching parser
  // We can scan and colorize segments
  // 1. Comments
  if (line.trim().startsWith('//') || line.trim().startsWith('#') || line.trim().startsWith('/*')) {
    return <span className="text-[#6A9955] italic">{line}</span>;
  }

  // Split by tokens or highlight using helper
  const parts: Array<{ type: string; text: string }> = [];
  // Let's do a robust tokenizer scanner
  let i = 0;
  while (i < line.length) {
    // Check comments inline //
    const commentIdx = line.indexOf('//', i);
    if (commentIdx !== -1 && (commentIdx === 0 || line[commentIdx - 1] !== '\\')) {
      if (commentIdx > i) {
        parts.push(...tokenizeCodeSegment(line.slice(i, commentIdx)));
      }
      parts.push({ type: 'comment', text: line.slice(commentIdx) });
      i = line.length;
      break;
    }

    // Check strings "..." or '...' or `...`
    const char = line[i];
    if (char === '"' || char === "'" || char === '`') {
      let end = i + 1;
      while (end < line.length) {
        if (line[end] === char && line[end - 1] !== '\\') {
          end++;
          break;
        }
        end++;
      }
      parts.push({ type: 'string', text: line.slice(i, end) });
      i = end;
      continue;
    }

    // Check identifiers/words or numbers or symbols
    const wordMatch = line.slice(i).match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
    if (wordMatch) {
      const word = wordMatch[0];
      // Check if followed by (
      const nextCharIdx = i + word.length;
      let isFunc = false;
      let j = nextCharIdx;
      while (j < line.length && line[j] === ' ') j++;
      if (j < line.length && line[j] === '(') {
        isFunc = true;
      }

      if (['if', 'else', 'for', 'while', 'switch', 'case', 'return', 'break', 'continue', 'try', 'catch', 'import', 'from', 'export', 'as', 'async', 'await', 'def', 'class', 'function', 'struct', 'typedef', 'template', 'namespace', 'using', 'public', 'private', 'protected', 'virtual', 'override', 'this', 'new', 'delete', 'include', 'define'].includes(word)) {
        parts.push({ type: 'keywordControl', text: word });
      } else if (['const', 'let', 'var', 'int', 'float', 'double', 'char', 'bool', 'void', 'unsigned', 'long', 'short', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'enum', 'static', 'true', 'false', 'null', 'nullptr', 'None', 'True', 'False', 'String', 'boolean', 'byte'].includes(word)) {
        parts.push({ type: 'keywordStorage', text: word });
      } else if (/^[A-Z0-9_]+$/.test(word) && word.length > 1) {
        parts.push({ type: 'constant', text: word });
      } else if (isFunc) {
        parts.push({ type: 'function', text: word });
      } else {
        parts.push({ type: 'default', text: word });
      }
      i += word.length;
      continue;
    }

    // Check numbers
    const numMatch = line.slice(i).match(/^(0x[0-9a-fA-F]+|0b[01]+|\d+(?:\.\d+)?)/);
    if (numMatch && (i === 0 || !/[a-zA-Z0-9_]/.test(line[i - 1]))) {
      parts.push({ type: 'number', text: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }

    // Single character (punctuation, operators, spaces)
    parts.push({ type: 'punctuation', text: char });
    i++;
  }

  return (
    <>
      {parts.map((p, idx) => {
        let cls = 'text-[#D4D4D4]';
        if (p.type === 'comment') cls = 'text-[#6A9955] italic';
        else if (p.type === 'string') cls = 'text-[#CE9178]';
        else if (p.type === 'keywordControl') cls = 'text-[#C586C0] font-medium';
        else if (p.type === 'keywordStorage') cls = 'text-[#569CD6] font-medium';
        else if (p.type === 'constant') cls = 'text-[#4FC1FF]';
        else if (p.type === 'function') cls = 'text-[#DCDCAA]';
        else if (p.type === 'number') cls = 'text-[#B5CEA8]';
        return (
          <span key={`tok-${idx}`} className={cls}>
            {p.text}
          </span>
        );
      })}
    </>
  );
}

function tokenizeCodeSegment(segment: string): Array<{ type: string; text: string }> {
  return [{ type: 'default', text: segment }];
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);
  const langDisplay = language ? language.replace(/^language-/, '').toUpperCase() : 'CODE';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      dir="ltr"
      style={{ direction: 'ltr', textAlign: 'left', unicodeBidi: 'isolate' }}
      className="my-3.5 rounded-xl overflow-hidden border border-[#3E4451] bg-[#1E1E1E] shadow-lg text-left"
    >
      {/* Top Header Bar */}
      <div className="bg-[#252526] border-b border-[#3E4451]/90 px-3.5 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] inline-block"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] inline-block"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F] inline-block"></span>
          </div>
          <span className="text-[#9CDCFE] text-xs font-mono uppercase tracking-wide font-semibold">
            {langDisplay}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded bg-[#333333] hover:bg-[#3C3C3C] px-2.5 py-1 text-xs text-[#CCCCCC] transition-colors font-mono"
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

      {/* Code Body */}
      <div
        dir="ltr"
        style={{ direction: 'ltr', textAlign: 'left', unicodeBidi: 'isolate' }}
        className="overflow-x-auto py-3 px-1 text-left font-mono bg-[#1E1E1E]"
      >
        <pre className="m-0 p-0 font-mono text-[13px] leading-6 whitespace-pre text-left table">
          {highlightCode(code)}
        </pre>
      </div>
    </div>
  );
};
