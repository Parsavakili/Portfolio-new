export type AgenticDocumentFormat = 'pdf' | 'docx' | 'pptx';

export interface ParsedDocumentDeliverable {
  id: string;
  format: AgenticDocumentFormat;
  title: string;
  filename: string;
  markdown: string;
  isStreaming: boolean;
}

export type DocumentMessageSegment =
  | { kind: 'text'; content: string }
  | { kind: 'document'; deliverable: ParsedDocumentDeliverable };

export type DocumentBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'numbered'; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'code'; language: string; code: string }
  | { kind: 'quote'; text: string }
  | { kind: 'divider' };

export interface CompiledSlideBlueprint {
  title: string;
  subtitle?: string;
  bullets: string[];
  table?: { headers: string[]; rows: string[][] };
  codeSnippet?: { language: string; code: string };
  quote?: string;
  isCover?: boolean;
}

export interface CompiledDocumentBlueprint {
  title: string;
  subtitle: string;
  isRtl: boolean;
  blocks: DocumentBlock[];
  slides: CompiledSlideBlueprint[];
}

export function containsRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

export function stripInlineMarkdown(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDocumentFormat(raw: string | undefined): AgenticDocumentFormat {
  const lower = (raw || '').trim().toLowerCase();
  if (lower === 'docx' || lower === 'doc' || lower === 'word') return 'docx';
  if (lower === 'pptx' || lower === 'ppt' || lower === 'powerpoint' || lower === 'slides') {
    return 'pptx';
  }
  return 'pdf';
}

export function buildSafeExportFilename(
  rawName: string | undefined,
  format: AgenticDocumentFormat,
  fallbackTitle?: string
): string {
  const ext = format === 'docx' ? 'docx' : format === 'pptx' ? 'pptx' : 'pdf';
  const candidate = (rawName || fallbackTitle || 'ai-document')
    .replace(/\.(pdf|docx?|pptx?)$/i, '')
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
  const safeBase = candidate || `ai-document-${new Date().toISOString().slice(0, 10)}`;
  return `${safeBase}.${ext}`;
}

function parseXmlAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    attrs[match[1].toLowerCase()] = (match[2] ?? match[3] ?? '').trim();
  }
  return attrs;
}

/**
 * Extracts agentic `<document type="pdf|docx|pptx" title="..." filename="...">...</document>`
 * blocks from an assistant message while keeping surrounding chat prose intact.
 */
export function extractDocumentDeliverables(
  markdown: string,
  options?: { isStreaming?: boolean; messageId?: string }
): {
  segments: DocumentMessageSegment[];
  deliverables: ParsedDocumentDeliverable[];
} {
  const isStreaming = Boolean(options?.isStreaming);
  const messageId = options?.messageId || 'msg';
  const segments: DocumentMessageSegment[] = [];
  const deliverables: ParsedDocumentDeliverable[] = [];

  if (!markdown || !/<document\b/i.test(markdown)) {
    return {
      segments: markdown ? [{ kind: 'text', content: markdown }] : [],
      deliverables: [],
    };
  }

  const openTagRegex = /<document\b([^>]*)>/gi;
  let cursor = 0;
  let docIndex = 0;

  while (cursor < markdown.length) {
    openTagRegex.lastIndex = cursor;
    const openMatch = openTagRegex.exec(markdown);
    if (!openMatch) {
      const tail = markdown.slice(cursor);
      if (tail) {
        segments.push({ kind: 'text', content: tail });
      }
      break;
    }

    const before = markdown.slice(cursor, openMatch.index);
    if (before.trim().length > 0) {
      segments.push({ kind: 'text', content: before });
    }

    const attrs = parseXmlAttributes(openMatch[1] || '');
    const contentStart = openMatch.index + openMatch[0].length;
    const closeIdx = markdown.toLowerCase().indexOf('</document>', contentStart);

    const format = normalizeDocumentFormat(attrs.type || attrs.format);
    let innerBody = '';
    let docStreaming = false;

    if (closeIdx === -1) {
      innerBody = markdown.slice(contentStart).trim();
      docStreaming = isStreaming;
      cursor = markdown.length;
    } else {
      innerBody = markdown.slice(contentStart, closeIdx).trim();
      docStreaming = false;
      cursor = closeIdx + '</document>'.length;
    }

    const inferredHeading = innerBody.match(/^#\s+(.+)$/m)?.[1];
    const title = stripInlineMarkdown(
      attrs.title ||
        inferredHeading ||
        (format === 'pptx'
          ? 'Presentation Deck'
          : format === 'docx'
            ? 'Word Document'
            : 'PDF Report')
    );
    const filename = buildSafeExportFilename(attrs.filename, format, title);

    const deliverable: ParsedDocumentDeliverable = {
      id: `${messageId}-doc-${docIndex++}`,
      format,
      title,
      filename,
      markdown: innerBody,
      isStreaming: docStreaming,
    };

    deliverables.push(deliverable);
    segments.push({ kind: 'document', deliverable });
  }

  return { segments, deliverables };
}

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => stripInlineMarkdown(cell));
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  return /^\|?(\s*:?-{2,}:?\s*\|)+(\s*:?-{2,}:?\s*)?\|?$/.test(trimmed);
}

function compileSlidesFromBlocks(
  title: string,
  subtitle: string,
  blocks: DocumentBlock[]
): CompiledSlideBlueprint[] {
  const slides: CompiledSlideBlueprint[] = [];
  let current: CompiledSlideBlueprint | null = null;
  let skippedCoverSubtitle = false;

  const ensureSlide = (fallbackTitle: string) => {
    if (!current) {
      current = {
        title: fallbackTitle,
        bullets: [],
      };
    }
    return current;
  };

  const pushCurrent = () => {
    if (!current) return;
    if (
      current.bullets.length > 0 ||
      current.table ||
      current.codeSnippet ||
      current.quote ||
      current.subtitle
    ) {
      slides.push(current);
    }
    current = null;
  };

  for (const block of blocks) {
    if (block.kind === 'divider') {
      pushCurrent();
      continue;
    }
    if (block.kind === 'heading') {
      if (block.level === 1 && slides.length === 0 && !current && block.text === title) {
        continue;
      }
      if (block.level === 1 || block.level === 2) {
        pushCurrent();
        current = {
          title: block.text,
          bullets: [],
        };
      } else {
        const s = ensureSlide(title);
        s.bullets.push(block.text);
      }
      continue;
    }
    if (block.kind === 'quote') {
      // Do not turn the leading cover subtitle blockquote into a separate duplicate slide
      if (
        !skippedCoverSubtitle &&
        slides.length === 0 &&
        !current &&
        subtitle &&
        block.text === subtitle
      ) {
        skippedCoverSubtitle = true;
        continue;
      }
      const s = ensureSlide(title);
      if (!s.quote) {
        s.quote = block.text;
      } else {
        s.bullets.push(block.text);
      }
      continue;
    }
    if (block.kind === 'paragraph') {
      const s = ensureSlide(title);
      if (block.text.length <= 240) {
        s.bullets.push(block.text);
      } else {
        const sentences = block.text
          .split(/(?<=[.!؟?])\s+/)
          .map((item) => item.trim())
          .filter(Boolean);
        if (sentences.length > 1) {
          s.bullets.push(...sentences.slice(0, 5));
        } else {
          s.bullets.push(block.text);
        }
      }
      continue;
    }
    if (block.kind === 'bullets' || block.kind === 'numbered') {
      const s = ensureSlide(title);
      for (const item of block.items) {
        if (s.bullets.length >= 6) {
          const contTitle = s.title;
          pushCurrent();
          current = { title: `${contTitle} (cont.)`, bullets: [item] };
        } else {
          s.bullets.push(item);
        }
      }
      continue;
    }
    if (block.kind === 'table') {
      const s = ensureSlide(title);
      if (!s.table) {
        s.table = {
          headers: block.headers,
          rows: block.rows.slice(0, 8),
        };
      } else {
        const tableTitle = s.title;
        pushCurrent();
        current = {
          title: tableTitle,
          bullets: [],
          table: { headers: block.headers, rows: block.rows.slice(0, 8) },
        };
      }
      continue;
    }
    if (block.kind === 'code') {
      const s = ensureSlide(title);
      if (!s.codeSnippet) {
        s.codeSnippet = { language: block.language, code: block.code };
      } else {
        const codeTitle = s.title;
        pushCurrent();
        current = {
          title: codeTitle,
          bullets: [],
          codeSnippet: { language: block.language, code: block.code },
        };
      }
    }
  }

  pushCurrent();

  const coverSlide: CompiledSlideBlueprint = {
    title,
    subtitle,
    bullets: [],
    isCover: true,
  };

  if (slides.length === 0) {
    return [coverSlide];
  }

  return [coverSlide, ...slides];
}

export function parseDocumentBlueprintFromMarkdown(
  rawMarkdown: string,
  fallbackTitle?: string
): CompiledDocumentBlueprint {
  const cleaned = (rawMarkdown || '')
    .replace(/<document\b[^>]*>/gi, '')
    .replace(/<\/document>/gi, '')
    .replace(/<artifact\b[^>]*>[\s\S]*?<\/artifact>/gi, '')
    .trim();

  const lines = cleaned.split(/\r?\n/);
  const blocks: DocumentBlock[] = [];

  let i = 0;
  let detectedTitle = '';
  let detectedSubtitle = '';

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ kind: 'divider' });
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+-]*)/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({
        kind: 'code',
        language,
        code: codeLines.join('\n').trimEnd(),
      });
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const level = (rawLevel <= 1 ? 1 : rawLevel === 2 ? 2 : 3) as 1 | 2 | 3;
      const text = stripInlineMarkdown(headingMatch[2]);
      if (level === 1 && !detectedTitle) {
        detectedTitle = text;
      }
      blocks.push({ kind: 'heading', level, text });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(stripInlineMarkdown(lines[i].trim().replace(/^>\s?/, '')));
        i += 1;
      }
      const quoteText = quoteLines.filter(Boolean).join(' ');
      if (quoteText) {
        if (!detectedSubtitle && blocks.length <= 1) {
          detectedSubtitle = quoteText;
        }
        blocks.push({ kind: 'quote', text: quoteText });
      }
      continue;
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1])
    ) {
      const headers = splitMarkdownTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        const cells = splitMarkdownTableRow(rowLine);
        if (cells.some((c) => c.length > 0)) {
          const normalizedRow = headers.map((_, idx) => cells[idx] ?? '');
          rows.push(normalizedRow);
        }
        i += 1;
      }
      if (headers.length > 0) {
        blocks.push({ kind: 'table', headers, rows });
      }
      continue;
    }

    // Bullet list
    if (/^[-*+•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!/^[-*+•]\s+/.test(cur)) break;
        const item = stripInlineMarkdown(cur.replace(/^[-*+•]\s+/, ''));
        if (item) items.push(item);
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ kind: 'bullets', items });
      }
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (!/^\d+[.)]\s+/.test(cur)) break;
        const item = stripInlineMarkdown(cur.replace(/^\d+[.)]\s+/, ''));
        if (item) items.push(item);
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ kind: 'numbered', items });
      }
      continue;
    }

    // Paragraph (gather contiguous text lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^#{1,6}\s+/.test(cur) ||
        /^```/.test(cur) ||
        /^>/.test(cur) ||
        /^[-*+•]\s+/.test(cur) ||
        /^\d+[.)]\s+/.test(cur) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(cur) ||
        (cur.includes('|') && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(stripInlineMarkdown(cur));
      i += 1;
    }
    const paraText = paraLines.filter(Boolean).join(' ');
    if (paraText) {
      blocks.push({ kind: 'paragraph', text: paraText });
    }
  }

  const title = stripInlineMarkdown(
    fallbackTitle || detectedTitle || (containsRtlScript(cleaned) ? 'گزارش هوشمند' : 'AI Generated Document')
  );
  const isRtl = containsRtlScript(`${title} ${cleaned}`);
  const subtitle =
    detectedSubtitle ||
    (isRtl
      ? `تولید شده توسط دستیار هوش مصنوعی — ${new Date().toLocaleDateString('fa-IR')}`
      : `Generated by AI Assistant — ${new Date().toLocaleDateString('en-US')}`);

  const slides = compileSlidesFromBlocks(title, subtitle, blocks);

  return {
    title,
    subtitle,
    isRtl,
    blocks,
    slides,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPrintableHtmlDocument(blueprint: CompiledDocumentBlueprint): string {
  const dir = blueprint.isRtl ? 'rtl' : 'ltr';
  const align = blueprint.isRtl ? 'right' : 'left';
  const fontFamily = blueprint.isRtl
    ? "'Vazirmatn', 'Tahoma', 'Segoe UI', sans-serif"
    : "'Inter', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

  const bodyHtml = blueprint.blocks
    .map((block, idx) => {
      if (idx === 0 && block.kind === 'heading' && block.level === 1 && block.text === blueprint.title) {
        return '';
      }
      switch (block.kind) {
        case 'heading': {
          const tag = block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
          return `<${tag}>${escapeHtml(block.text)}</${tag}>`;
        }
        case 'paragraph':
          return `<p>${escapeHtml(block.text)}</p>`;
        case 'bullets':
          return `<ul>${block.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>`;
        case 'numbered':
          return `<ol>${block.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ol>`;
        case 'quote':
          return `<blockquote>${escapeHtml(block.text)}</blockquote>`;
        case 'divider':
          return `<hr />`;
        case 'code':
          return `<div class="code-wrap"><div class="code-lang">${escapeHtml(
            block.language
          )}</div><pre><code>${escapeHtml(block.code)}</code></pre></div>`;
        case 'table': {
          const ths = block.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
          const trs = block.rows
            .map(
              (row) =>
                `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
            )
            .join('');
          return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
        }
      }
    })
    .join('\n');

  // Strict hex-only CSS inside isolated iframe (no oklch() so html2canvas never throws)
  return `<!DOCTYPE html>
<html lang="${blueprint.isRtl ? 'fa' : 'en'}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700;800&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background-color: #ffffff;
      color: #0f172a;
      font-family: ${fontFamily};
      direction: ${dir};
      text-align: ${align};
      line-height: 1.78;
      font-size: 14px;
    }
    .page-sheet {
      width: 794px;
      padding: 44px 48px 52px 48px;
      background-color: #ffffff;
      color: #0f172a;
    }
    .doc-header {
      border-bottom: 3px solid #0284c7;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .doc-kicker {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #0369a1;
      margin-bottom: 6px;
    }
    .doc-title {
      font-size: 26px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 8px 0;
      line-height: 1.35;
    }
    .doc-subtitle {
      font-size: 12.5px;
      color: #475569;
      margin: 0;
    }
    h1 {
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      margin: 22px 0 10px 0;
      padding-bottom: 5px;
      border-bottom: 1px solid #e2e8f0;
    }
    h2 {
      font-size: 16.5px;
      font-weight: 700;
      color: #0369a1;
      margin: 20px 0 8px 0;
    }
    h3 {
      font-size: 14.5px;
      font-weight: 700;
      color: #1e293b;
      margin: 14px 0 6px 0;
    }
    p {
      margin: 0 0 11px 0;
      color: #1e293b;
      word-break: break-word;
    }
    ul, ol {
      margin: 0 0 12px 0;
      padding-${blueprint.isRtl ? 'right' : 'left'}: 22px;
      padding-${blueprint.isRtl ? 'left' : 'right'}: 0;
    }
    li {
      margin-bottom: 5px;
      color: #1e293b;
    }
    blockquote {
      margin: 14px 0;
      padding: 10px 14px;
      background-color: #f0f9ff;
      border-${blueprint.isRtl ? 'right' : 'left'}: 4px solid #0284c7;
      color: #0c4a6e;
      border-radius: 4px;
    }
    hr {
      border: 0;
      border-top: 1px solid #cbd5e1;
      margin: 18px 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 14px 0;
      font-size: 12.5px;
    }
    th {
      background-color: #0f172a;
      color: #f8fafc;
      font-weight: 700;
      padding: 8px 10px;
      border: 1px solid #334155;
      text-align: ${align};
    }
    td {
      padding: 7px 10px;
      border: 1px solid #cbd5e1;
      color: #1e293b;
      vertical-align: top;
    }
    tbody tr:nth-child(even) td {
      background-color: #f8fafc;
    }
    .code-wrap {
      direction: ltr;
      text-align: left;
      margin: 12px 0;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
      background-color: #0f172a;
    }
    .code-lang {
      background-color: #1e293b;
      color: #38bdf8;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10.5px;
      font-weight: 700;
      padding: 4px 10px;
      text-transform: uppercase;
    }
    pre {
      margin: 0;
      padding: 10px 12px;
      color: #e2e8f0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    }
  </style>
</head>
<body>
  <article class="page-sheet">
    <header class="doc-header">
      <div class="doc-kicker">${blueprint.isRtl ? 'سند تولیدشده توسط هوش مصنوعی' : 'AI AGENTIC DOCUMENT'}</div>
      <h1 class="doc-title" style="border:0;padding:0;margin:0 0 8px 0;">${escapeHtml(blueprint.title)}</h1>
      <p class="doc-subtitle">${escapeHtml(blueprint.subtitle)}</p>
    </header>
    <main>${bodyHtml}</main>
  </article>
</body>
</html>`;
}

export async function generateWordDocxBlob(blueprint: CompiledDocumentBlueprint): Promise<Blob> {
  const docx = await import('docx');
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = docx;

  const isRtl = blueprint.isRtl;
  const bodyAlign = isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const fontName = isRtl ? 'Tahoma' : 'Calibri';

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [
    new Paragraph({
      bidirectional: isRtl,
      alignment: bodyAlign,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: blueprint.title,
          bold: true,
          size: 36,
          color: '0F172A',
          font: fontName,
          rightToLeft: isRtl,
        }),
      ],
    }),
    new Paragraph({
      bidirectional: isRtl,
      alignment: bodyAlign,
      spacing: { after: 280 },
      border: {
        bottom: {
          color: '0284C7',
          space: 8,
          style: BorderStyle.SINGLE,
          size: 12,
        },
      },
      children: [
        new TextRun({
          text: blueprint.subtitle,
          italics: true,
          size: 20,
          color: '475569',
          font: fontName,
          rightToLeft: isRtl,
        }),
      ],
    }),
  ];

  blueprint.blocks.forEach((block, idx) => {
    if (idx === 0 && block.kind === 'heading' && block.level === 1 && block.text === blueprint.title) {
      return;
    }

    switch (block.kind) {
      case 'heading': {
        const headingLevel =
          block.level === 1
            ? HeadingLevel.HEADING_1
            : block.level === 2
              ? HeadingLevel.HEADING_2
              : HeadingLevel.HEADING_3;
        const size = block.level === 1 ? 30 : block.level === 2 ? 26 : 23;
        children.push(
          new Paragraph({
            heading: headingLevel,
            bidirectional: isRtl,
            alignment: bodyAlign,
            spacing: { before: 240, after: 120 },
            children: [
              new TextRun({
                text: block.text,
                bold: true,
                size,
                color: block.level === 2 ? '0369A1' : '0F172A',
                font: fontName,
                rightToLeft: isRtl,
              }),
            ],
          })
        );
        break;
      }
      case 'paragraph':
        children.push(
          new Paragraph({
            bidirectional: isRtl,
            alignment: bodyAlign,
            spacing: { after: 140, line: 320 },
            children: [
              new TextRun({
                text: block.text,
                size: 22,
                color: '1E293B',
                font: fontName,
                rightToLeft: isRtl,
              }),
            ],
          })
        );
        break;
      case 'bullets':
        for (const item of block.items) {
          children.push(
            new Paragraph({
              bidirectional: isRtl,
              alignment: bodyAlign,
              bullet: { level: 0 },
              spacing: { after: 80, line: 300 },
              children: [
                new TextRun({
                  text: item,
                  size: 22,
                  color: '1E293B',
                  font: fontName,
                  rightToLeft: isRtl,
                }),
              ],
            })
          );
        }
        break;
      case 'numbered':
        block.items.forEach((item, numIdx) => {
          children.push(
            new Paragraph({
              bidirectional: isRtl,
              alignment: bodyAlign,
              spacing: { after: 80, line: 300 },
              children: [
                new TextRun({
                  text: `${numIdx + 1}. `,
                  bold: true,
                  size: 22,
                  color: '0369A1',
                  font: fontName,
                  rightToLeft: isRtl,
                }),
                new TextRun({
                  text: item,
                  size: 22,
                  color: '1E293B',
                  font: fontName,
                  rightToLeft: isRtl,
                }),
              ],
            })
          );
        });
        break;
      case 'quote':
        children.push(
          new Paragraph({
            bidirectional: isRtl,
            alignment: bodyAlign,
            spacing: { before: 120, after: 140 },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F0F9FF' },
            border: isRtl
              ? { right: { color: '0284C7', space: 10, style: BorderStyle.SINGLE, size: 18 } }
              : { left: { color: '0284C7', space: 10, style: BorderStyle.SINGLE, size: 18 } },
            children: [
              new TextRun({
                text: block.text,
                italics: true,
                size: 22,
                color: '0C4A6E',
                font: fontName,
                rightToLeft: isRtl,
              }),
            ],
          })
        );
        break;
      case 'code': {
        const codeLines = block.code.split('\n');
        children.push(
          new Paragraph({
            bidirectional: false,
            alignment: AlignmentType.LEFT,
            spacing: { before: 120, after: 40 },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: '1E293B' },
            children: [
              new TextRun({
                text: ` ${block.language.toUpperCase()} `,
                bold: true,
                size: 18,
                color: '38BDF8',
                font: 'Consolas',
              }),
            ],
          })
        );
        for (const cl of codeLines) {
          children.push(
            new Paragraph({
              bidirectional: false,
              alignment: AlignmentType.LEFT,
              spacing: { after: 20 },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: '0F172A' },
              children: [
                new TextRun({
                  text: cl || ' ',
                  size: 18,
                  color: 'E2E8F0',
                  font: 'Consolas',
                }),
              ],
            })
          );
        }
        break;
      }
      case 'table': {
        const headerRow = new TableRow({
          tableHeader: true,
          children: block.headers.map(
            (header) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: '0F172A' },
                children: [
                  new Paragraph({
                    bidirectional: isRtl,
                    alignment: bodyAlign,
                    children: [
                      new TextRun({
                        text: header,
                        bold: true,
                        size: 20,
                        color: 'FFFFFF',
                        font: fontName,
                        rightToLeft: isRtl,
                      }),
                    ],
                  }),
                ],
              })
          ),
        });
        const dataRows = block.rows.map(
          (row, rIdx) =>
            new TableRow({
              children: row.map(
                (cell) =>
                  new TableCell({
                    shading:
                      rIdx % 2 === 1
                        ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' }
                        : undefined,
                    children: [
                      new Paragraph({
                        bidirectional: isRtl,
                        alignment: bodyAlign,
                        children: [
                          new TextRun({
                            text: cell,
                            size: 20,
                            color: '1E293B',
                            font: fontName,
                            rightToLeft: isRtl,
                          }),
                        ],
                      }),
                    ],
                  })
              ),
            })
        );
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: isRtl,
            rows: [headerRow, ...dataRows],
          })
        );
        break;
      }
      case 'divider':
        children.push(
          new Paragraph({
            spacing: { before: 120, after: 120 },
            border: {
              bottom: { color: 'CBD5E1', space: 4, style: BorderStyle.SINGLE, size: 6 },
            },
            children: [],
          })
        );
        break;
    }
  });

  const doc = new Document({
    title: blueprint.title,
    creator: 'AI Assistant',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export async function generatePowerPointPptxBlob(
  blueprint: CompiledDocumentBlueprint
): Promise<Blob> {
  const pptxModule = await import('pptxgenjs');
  const PptxGenJS = pptxModule.default;
  const pptx = new PptxGenJS();

  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 inches
  pptx.title = blueprint.title;
  pptx.author = 'AI Assistant';
  pptx.rtlMode = blueprint.isRtl;

  const isRtl = blueprint.isRtl;
  const align: 'left' | 'right' = isRtl ? 'right' : 'left';
  const fontFace = isRtl ? 'Tahoma' : 'Calibri';

  blueprint.slides.forEach((slideSpec, index) => {
    const slide = pptx.addSlide();

    if (slideSpec.isCover) {
      slide.background = { color: '0F172A' };
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 13.33,
        h: 0.16,
        fill: { color: '06B6D4' },
        line: { color: '06B6D4' },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: isRtl ? 12.98 : 0,
        y: 0.16,
        w: 0.35,
        h: 7.34,
        fill: { color: '0284C7' },
        line: { color: '0284C7' },
      });
      slide.addText(
        isRtl ? 'ارائه هوشمند تولیدشده با هوش مصنوعی' : 'AI AGENTIC PRESENTATION',
        {
          x: 0.9,
          y: 1.75,
          w: 11.4,
          h: 0.5,
          fontSize: 13,
          bold: true,
          color: '38BDF8',
          fontFace,
          align,
          rtlMode: isRtl,
        }
      );
      slide.addText(slideSpec.title, {
        x: 0.9,
        y: 2.35,
        w: 11.4,
        h: 1.9,
        fontSize: 34,
        bold: true,
        color: 'F8FAFC',
        fontFace,
        align,
        valign: 'top',
        rtlMode: isRtl,
      });
      if (slideSpec.subtitle) {
        slide.addText(slideSpec.subtitle, {
          x: 0.9,
          y: 4.5,
          w: 11.4,
          h: 1.0,
          fontSize: 16,
          color: 'CBD5E1',
          fontFace,
          align,
          rtlMode: isRtl,
        });
      }
      return;
    }

    // Content Slide
    slide.background = { color: 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 1.08,
      fill: { color: '0F172A' },
      line: { color: '0F172A' },
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 1.08,
      w: 13.33,
      h: 0.06,
      fill: { color: '06B6D4' },
      line: { color: '06B6D4' },
    });
    slide.addText(slideSpec.title, {
      x: 0.65,
      y: 0.18,
      w: 12.0,
      h: 0.72,
      fontSize: 22,
      bold: true,
      color: 'F8FAFC',
      fontFace,
      align,
      valign: 'middle',
      rtlMode: isRtl,
    });

    let cursorY = 1.4;

    if (slideSpec.quote) {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.65,
        y: cursorY,
        w: 12.0,
        h: 0.85,
        fill: { color: 'F0F9FF' },
        line: { color: '0284C7', width: 1 },
      });
      slide.addText(slideSpec.quote, {
        x: 0.85,
        y: cursorY + 0.08,
        w: 11.6,
        h: 0.7,
        fontSize: 14,
        italic: true,
        color: '0C4A6E',
        fontFace,
        align,
        valign: 'middle',
        rtlMode: isRtl,
      });
      cursorY += 1.05;
    }

    if (slideSpec.bullets.length > 0) {
      const bulletHeight = slideSpec.table || slideSpec.codeSnippet ? 2.2 : 5.2;
      slide.addText(
        slideSpec.bullets.slice(0, 7).map((text) => ({
          text,
          options: {
            bullet: true,
            paraSpaceAfter: 10,
            color: '1E293B',
            fontSize: 16,
            fontFace,
            rtlMode: isRtl,
          },
        })),
        {
          x: 0.75,
          y: cursorY,
          w: 11.8,
          h: Math.min(bulletHeight, 6.8 - cursorY),
          align,
          valign: 'top',
          rtlMode: isRtl,
        }
      );
      cursorY += Math.min(bulletHeight, 2.3);
    }

    if (slideSpec.table && slideSpec.table.headers.length > 0) {
      const tableRows = [
        slideSpec.table.headers.map((h) => ({
          text: h,
          options: {
            bold: true,
            color: 'FFFFFF',
            fill: { color: '0F172A' },
            fontFace,
            fontSize: 12,
            align,
          },
        })),
        ...slideSpec.table.rows.slice(0, 6).map((row, rIdx) =>
          row.map((cell) => ({
            text: cell,
            options: {
              color: '1E293B',
              fill: { color: rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF' },
              fontFace,
              fontSize: 11.5,
              align,
            },
          }))
        ),
      ];
      slide.addTable(tableRows, {
        x: 0.7,
        y: Math.min(cursorY, 4.1),
        w: 11.9,
        border: { type: 'solid', color: 'CBD5E1', pt: 0.75 },
        autoPage: false,
      });
    } else if (slideSpec.codeSnippet) {
      const snippetText = slideSpec.codeSnippet.code
        .split('\n')
        .slice(0, 14)
        .join('\n');
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.7,
        y: Math.min(cursorY, 3.8),
        w: 11.9,
        h: Math.max(1.8, 6.7 - Math.min(cursorY, 3.8)),
        fill: { color: '0F172A' },
        line: { color: '334155', width: 1 },
      });
      slide.addText(snippetText, {
        x: 0.9,
        y: Math.min(cursorY, 3.8) + 0.15,
        w: 11.5,
        h: Math.max(1.5, 6.4 - Math.min(cursorY, 3.8)),
        fontSize: 11,
        fontFace: 'Consolas',
        color: 'E2E8F0',
        align: 'left',
        valign: 'top',
      });
    }

    // Footer slide number
    slide.addText(`${index + 1} / ${blueprint.slides.length}`, {
      x: isRtl ? 0.5 : 11.5,
      y: 7.02,
      w: 1.3,
      h: 0.3,
      fontSize: 10,
      color: '64748B',
      fontFace,
      align: isRtl ? 'left' : 'right',
    });
  });

  const arrayBuffer = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  return new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

export async function generatePdfBlob(blueprint: CompiledDocumentBlueprint): Promise<Blob> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('PDF generation requires a browser DOM environment.');
  }

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '820px';
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      throw new Error('Could not initialize isolated PDF render frame.');
    }

    iframeDoc.open();
    iframeDoc.write(buildPrintableHtmlDocument(blueprint));
    iframeDoc.close();

    // Wait briefly for web fonts (Vazirmatn) and layout to settle
    await new Promise<void>((resolve) => {
      const done = () => window.setTimeout(resolve, 120);
      if (iframeDoc.fonts && typeof iframeDoc.fonts.ready?.then === 'function') {
        Promise.race([
          iframeDoc.fonts.ready,
          new Promise<void>((r) => window.setTimeout(r, 1500)),
        ]).then(done, done);
      } else {
        done();
      }
    });

    const sheetEl = iframeDoc.querySelector('.page-sheet') as HTMLElement | null;
    if (!sheetEl) {
      throw new Error('Printable PDF sheet element missing.');
    }

    const totalHeight = Math.max(sheetEl.scrollHeight, 1122);
    iframe.style.height = `${totalHeight + 40}px`;

    const canvas = await html2canvas(sheetEl, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 820,
      windowHeight: totalHeight + 40,
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const imgWidthMm = pageWidthMm;
    const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    let heightLeft = imgHeightMm;
    let positionY = 0;

    pdf.addImage(imgData, 'PNG', 0, positionY, imgWidthMm, imgHeightMm, undefined, 'FAST');
    heightLeft -= pageHeightMm;

    while (heightLeft > 1) {
      positionY -= pageHeightMm;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, positionY, imgWidthMm, imgHeightMm, undefined, 'FAST');
      heightLeft -= pageHeightMm;
    }

    return pdf.output('blob');
  } finally {
    iframe.remove();
  }
}

export async function downloadAgenticDocument(options: {
  format: AgenticDocumentFormat;
  markdown: string;
  title?: string;
  filename?: string;
}): Promise<{ filename: string; slideCount: number; blockCount: number }> {
  const blueprint = parseDocumentBlueprintFromMarkdown(options.markdown, options.title);
  const filename = buildSafeExportFilename(options.filename, options.format, blueprint.title);

  let blob: Blob;
  if (options.format === 'docx') {
    blob = await generateWordDocxBlob(blueprint);
  } else if (options.format === 'pptx') {
    blob = await generatePowerPointPptxBlob(blueprint);
  } else {
    blob = await generatePdfBlob(blueprint);
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return {
    filename,
    slideCount: blueprint.slides.length,
    blockCount: blueprint.blocks.length,
  };
}
