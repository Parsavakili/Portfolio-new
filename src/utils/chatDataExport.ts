/**
 * Pure utilities for extracting Markdown GFM tables and JSON code blocks from
 * chatbot responses and exporting them as UTF-8 BOM CSV or formatted JSON.
 */

export interface ExtractedMarkdownTable {
  headers: string[];
  rows: string[][];
}

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
    } else if (trimmed[i] === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const cells = splitMarkdownTableRow(line);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s+/g, '')));
}

function stripInlineMarkdown(cell: string): string {
  return cell
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts all valid GFM Markdown tables from an assistant response.
 */
export function extractMarkdownTables(markdown: string): ExtractedMarkdownTable[] {
  if (!markdown || !markdown.includes('|')) return [];
  const lines = markdown.split(/\r?\n/);
  const tables: ExtractedMarkdownTable[] = [];
  let inCodeFence = false;

  for (let i = 0; i < lines.length - 1; i++) {
    const trimmed = lines[i].trim();
    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (
      trimmed.includes('|') &&
      lines[i + 1].trim().includes('|') &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitMarkdownTableRow(trimmed).map(stripInlineMarkdown);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length) {
        const rowLine = lines[j].trim();
        if (!rowLine || !rowLine.includes('|') || /^```/.test(rowLine)) break;
        const cells = splitMarkdownTableRow(rowLine).map(stripInlineMarkdown);
        const normalized = headers.map((_, idx) => cells[idx] ?? '');
        rows.push(normalized);
        j += 1;
      }
      if (headers.length > 0 && rows.length > 0) {
        tables.push({ headers, rows });
      }
      i = j - 1;
    }
  }

  return tables;
}

/**
 * RFC-4180 CSV cell escaper (preserves Persian/Unicode characters cleanly,
 * neutralizes spreadsheet formula injection prefixes, and escapes quotes/commas/newlines).
 */
export function escapeCsvCell(value: string): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Converts an extracted Markdown table into a UTF-8 BOM (`\uFEFF`) CSV string
 * so Microsoft Excel and Google Sheets open Persian headers/values without mojibake.
 */
export function tableToUtf8BomCsv(table: ExtractedMarkdownTable): string {
  const lines = [
    table.headers.map(escapeCsvCell).join(','),
    ...table.rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Extracts and validates all fenced ```json code blocks from a Markdown message.
 */
export function extractJsonBlocks(markdown: string): string[] {
  if (!markdown || !markdown.includes('```')) return [];
  const results: string[] = [];
  const regex = /```json\s*\r?\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const candidate = (match[1] || '').trim();
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
      results.push(JSON.stringify(parsed, null, 2));
    } catch {
      // Ignore malformed JSON blocks
    }
  }
  return results;
}

/**
 * Checks whether a raw string parses as valid JSON.
 */
export function tryFormatValidJson(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    return null;
  }
}

/**
 * Triggers a safe client-side download via Blob URL and revokes the ObjectURL afterward.
 */
export function triggerBrowserFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke errors
    }
  }, 1500);
}
