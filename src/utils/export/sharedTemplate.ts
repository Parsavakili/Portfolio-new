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

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
      if (tail) segments.push({ kind: 'text', content: tail });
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
    const fallbackHeading =
      format === 'pptx' ? 'Presentation Deck' : format === 'docx' ? 'Word Document' : 'PDF Report';
    const title = stripInlineMarkdown(attrs.title || inferredHeading || fallbackHeading);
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
    if (!current) current = { title: fallbackTitle, bullets: [] };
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
        current = { title: block.text, bullets: [] };
      } else {
        ensureSlide(title).bullets.push(block.text);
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
      if (!s.quote) s.quote = block.text;
      else s.bullets.push(block.text);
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
        s.bullets.push(...(sentences.length > 1 ? sentences.slice(0, 5) : [block.text]));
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
      const tablePayload = { headers: block.headers, rows: block.rows.slice(0, 8) };
      if (!s.table) {
        s.table = tablePayload;
      } else {
        const tableTitle = s.title;
        pushCurrent();
        current = { title: tableTitle, bullets: [], table: tablePayload };
      }
      continue;
    }
    if (block.kind === 'code') {
      const s = ensureSlide(title);
      const codePayload = { language: block.language, code: block.code };
      if (!s.codeSnippet) {
        s.codeSnippet = codePayload;
      } else {
        const codeTitle = s.title;
        pushCurrent();
        current = { title: codeTitle, bullets: [], codeSnippet: codePayload };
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

  return slides.length === 0 ? [coverSlide] : [coverSlide, ...slides];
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
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ kind: 'divider' });
      i += 1;
      continue;
    }

    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+-]*)/);
    if (fenceMatch) {
      const language = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) i += 1;
      blocks.push({ kind: 'code', language, code: codeLines.join('\n').trimEnd() });
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const level = (rawLevel <= 1 ? 1 : rawLevel === 2 ? 2 : 3) as 1 | 2 | 3;
      const text = stripInlineMarkdown(headingMatch[2]);
      if (level === 1 && !detectedTitle) detectedTitle = text;
      blocks.push({ kind: 'heading', level, text });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(stripInlineMarkdown(lines[i].trim().replace(/^>\s?/, '')));
        i += 1;
      }
      const quoteText = quoteLines.filter(Boolean).join(' ');
      if (quoteText) {
        if (!detectedSubtitle && blocks.length <= 1) detectedSubtitle = quoteText;
        blocks.push({ kind: 'quote', text: quoteText });
      }
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length && isMarkdownTableSeparator(lines[i + 1])) {
      const headers = splitMarkdownTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        const cells = splitMarkdownTableRow(rowLine);
        if (cells.some((c) => c.length > 0)) {
          rows.push(headers.map((_, idx) => cells[idx] ?? ''));
        }
        i += 1;
      }
      if (headers.length > 0) blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    if (/^[-*+•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+•]\s+/.test(lines[i].trim())) {
        const item = stripInlineMarkdown(lines[i].trim().replace(/^[-*+•]\s+/, ''));
        if (item) items.push(item);
        i += 1;
      }
      if (items.length > 0) blocks.push({ kind: 'bullets', items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        const item = stripInlineMarkdown(lines[i].trim().replace(/^\d+[.)]\s+/, ''));
        if (item) items.push(item);
        i += 1;
      }
      if (items.length > 0) blocks.push({ kind: 'numbered', items });
      continue;
    }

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
    if (paraText) blocks.push({ kind: 'paragraph', text: paraText });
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

  return {
    title,
    subtitle,
    isRtl,
    blocks,
    slides: compileSlidesFromBlocks(title, subtitle, blocks),
  };
}
