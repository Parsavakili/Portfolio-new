import { estimateTokenCount } from './cacheAndTokenEstimator';
import type {
  BibtexEntryInput,
  ConversationMessage,
  DeterministicExportPayload,
  JsonRepairResult,
  PruneHistoryResult,
  SimpleObjectSchema,
  SimpleSchemaFieldType,
  StructuredDocumentTemplatePayload,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
// JSON Auto-Repair & Schema Validator
// ─────────────────────────────────────────────────────────────────────────────

export function autoRepairJsonString(raw: string): string {
  let candidate = raw.trim();
  // Strip markdown code fences if present
  const fenceMatch = candidate.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    candidate = fenceMatch[1].trim();
  }
  // Extract outermost JSON object/array slice
  const firstObj = candidate.indexOf('{');
  const firstArr = candidate.indexOf('[');
  const start =
    firstObj === -1
      ? firstArr
      : firstArr === -1
        ? firstObj
        : Math.min(firstObj, firstArr);
  if (start > 0) {
    candidate = candidate.slice(start);
  }
  // Remove trailing commas before closing brackets/braces
  candidate = candidate.replace(/,\s*([}\]])/g, '$1');

  // Balance missing closing braces/brackets
  let curly = 0;
  let square = 0;
  let inStr = false;
  let escaped = false;
  for (const ch of candidate) {
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') {
      inStr = true;
    } else if (ch === '{') curly += 1;
    else if (ch === '}') curly -= 1;
    else if (ch === '[') square += 1;
    else if (ch === ']') square -= 1;
  }
  if (inStr) candidate += '"';
  while (square > 0) {
    candidate += ']';
    square -= 1;
  }
  while (curly > 0) {
    candidate += '}';
    curly -= 1;
  }
  return candidate;
}

export function validateAndRepairJsonSchema<T = Record<string, unknown>>(
  raw: string,
  schema?: SimpleObjectSchema
): JsonRepairResult<T> {
  let parsed: unknown;
  let repaired = false;

  try {
    parsed = JSON.parse(raw);
  } catch {
    const fixed = autoRepairJsonString(raw);
    try {
      parsed = JSON.parse(fixed);
      repaired = true;
    } catch (err) {
      return {
        ok: false,
        repaired: false,
        errors: [
          `Unable to parse JSON even after auto-repair: ${
            err instanceof Error ? err.message : String(err)
          }`,
        ],
      };
    }
  }

  if (!schema) {
    return { ok: true, repaired, data: parsed as T, errors: [] };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      repaired,
      errors: ['Expected top-level JSON object matching schema.'],
    };
  }

  const record = { ...(parsed as Record<string, unknown>) };
  const errors: string[] = [];

  for (const [key, spec] of Object.entries(schema)) {
    const val = record[key];
    if (val === undefined || val === null) {
      if (spec.defaultValue !== undefined) {
        record[key] = spec.defaultValue;
        repaired = true;
        continue;
      }
      if (spec.required) {
        errors.push(`Missing required field "${key}".`);
      }
      continue;
    }

    const actualType: SimpleSchemaFieldType | 'other' = Array.isArray(val)
      ? 'array'
      : typeof val === 'string' ||
          typeof val === 'number' ||
          typeof val === 'boolean' ||
          typeof val === 'object'
        ? (typeof val as SimpleSchemaFieldType)
        : 'other';

    if (actualType !== spec.type) {
      // Safe coercion when obvious
      if (spec.type === 'number' && typeof val === 'string' && !Number.isNaN(Number(val))) {
        record[key] = Number(val);
        repaired = true;
      } else if (spec.type === 'string' && typeof val === 'number') {
        record[key] = String(val);
        repaired = true;
      } else {
        errors.push(
          `Field "${key}" expected ${spec.type} but received ${actualType}.`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    repaired,
    data: record as T,
    errors,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Token-Budget Conversation History Pruner
// ─────────────────────────────────────────────────────────────────────────────

export function pruneConversationHistory(
  messages: readonly ConversationMessage[],
  options: { maxTokenBudget: number; maxTurns?: number }
): PruneHistoryResult {
  const systemMsgs = messages.filter((m) => m.role === 'system');
  const nonSystem = messages.filter((m) => m.role !== 'system');
  const maxMessages =
    options.maxTurns !== undefined
      ? Math.max(1, options.maxTurns * 2)
      : nonSystem.length;

  const originalTokens = messages.reduce(
    (sum, m) => sum + estimateTokenCount(m.content) + 4,
    0
  );

  let budget = Math.max(128, options.maxTokenBudget);
  const keptSystem: ConversationMessage[] = [];
  for (const s of systemMsgs) {
    const cost = estimateTokenCount(s.content) + 4;
    keptSystem.push(s);
    budget = Math.max(0, budget - cost);
  }

  const keptTail: ConversationMessage[] = [];
  let used = 0;
  for (let i = nonSystem.length - 1; i >= 0; i -= 1) {
    if (keptTail.length >= maxMessages) break;
    const msg = nonSystem[i];
    const cost = estimateTokenCount(msg.content) + 4;
    if (keptTail.length > 0 && used + cost > budget) break;
    keptTail.unshift(msg);
    used += cost;
  }

  const finalMessages = [...keptSystem, ...keptTail];
  const finalTokens = finalMessages.reduce(
    (sum, m) => sum + estimateTokenCount(m.content) + 4,
    0
  );
  return {
    messages: finalMessages,
    droppedCount: Math.max(0, messages.length - finalMessages.length),
    estimatedTokens: finalTokens,
    savedTokens: Math.max(0, originalTokens - finalTokens),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Deterministic File Exporters
// ─────────────────────────────────────────────────────────────────────────────

function slugifyFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'export';
}

export function exportAsMarkdown(
  title: string,
  sections: ReadonlyArray<{ heading: string; body: string }>
): DeterministicExportPayload {
  const body = [
    `# ${title}`,
    '',
    ...sections.flatMap((s) => [`## ${s.heading}`, '', s.body.trim(), '']),
  ].join('\n');
  return {
    filename: `${slugifyFilename(title)}.md`,
    mimeType: 'text/markdown; charset=utf-8',
    content: body.trim() + '\n',
  };
}

export function exportAsJson(
  title: string,
  data: unknown
): DeterministicExportPayload {
  return {
    filename: `${slugifyFilename(title)}.json`,
    mimeType: 'application/json; charset=utf-8',
    content: JSON.stringify(data, null, 2) + '\n',
  };
}

export function exportAsCsv(
  title: string,
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>
): DeterministicExportPayload {
  const escape = (cell: string | number | boolean | null | undefined) => {
    const str = cell === null || cell === undefined ? '' : String(cell);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  // UTF-8 BOM ensures Excel renders Persian/Unicode cleanly
  return {
    filename: `${slugifyFilename(title)}.csv`,
    mimeType: 'text/csv; charset=utf-8',
    content: '\uFEFF' + lines.join('\r\n') + '\r\n',
  };
}

export function exportAsExcelSpreadsheetXml(
  title: string,
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | boolean | null | undefined>>
): DeterministicExportPayload {
  const xmlEsc = (val: string) =>
    val
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const renderRow = (cells: ReadonlyArray<string | number | boolean | null | undefined>) =>
    `<Row>${cells
      .map((cell) => {
        const isNum = typeof cell === 'number' && Number.isFinite(cell);
        const type = isNum ? 'Number' : 'String';
        return `<Cell><Data ss:Type="${type}">${xmlEsc(
          cell === null || cell === undefined ? '' : String(cell)
        )}</Data></Cell>`;
      })
      .join('')}</Row>`;

  const content = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="${xmlEsc(title.slice(0, 31) || 'Sheet1')}">
    <Table>
      ${renderRow(headers)}
      ${rows.map(renderRow).join('\n      ')}
    </Table>
  </Worksheet>
</Workbook>`;
  return {
    filename: `${slugifyFilename(title)}.xls`,
    mimeType: 'application/vnd.ms-excel; charset=utf-8',
    content,
  };
}

export function exportAsLatexDocument(input: {
  title: string;
  authors: string[];
  abstract: string;
  sections: ReadonlyArray<{ heading: string; body: string }>;
  documentClass?: 'IEEEtran' | 'article';
}): DeterministicExportPayload {
  const esc = (s: string) =>
    s
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([%&#_{}$])/g, '\\$1');
  const cls = input.documentClass ?? 'IEEEtran';
  const content = [
    `\\documentclass[conference]{${cls}}`,
    '\\usepackage{amsmath,amssymb,graphicx,hyperref}',
    `\\title{${esc(input.title)}}`,
    `\\author{${input.authors.map(esc).join(' \\and ')}}`,
    '\\begin{document}',
    '\\maketitle',
    '\\begin{abstract}',
    input.abstract.trim(),
    '\\end{abstract}',
    ...input.sections.flatMap((sec) => [
      `\\section{${esc(sec.heading)}}`,
      sec.body.trim(),
      '',
    ]),
    '\\end{document}',
  ].join('\n');
  return {
    filename: `${slugifyFilename(input.title)}.tex`,
    mimeType: 'application/x-tex; charset=utf-8',
    content,
  };
}

export function exportAsBibtex(
  title: string,
  entries: readonly BibtexEntryInput[]
): DeterministicExportPayload {
  const blocks = entries.map((e) => {
    const fields = [
      `  author = {${e.author}}`,
      `  title = {${e.title}}`,
      `  year = {${e.year}}`,
      ...(e.venue
        ? [
            `  ${e.type === 'inproceedings' ? 'booktitle' : 'journal'} = {${e.venue}}`,
          ]
        : []),
      ...(e.doi ? [`  doi = {${e.doi}}`] : []),
      ...(e.url ? [`  url = {${e.url}}`] : []),
    ];
    return `@${e.type ?? 'article'}{${e.key},\n${fields.join(',\n')}\n}`;
  });
  return {
    filename: `${slugifyFilename(title)}.bib`,
    mimeType: 'application/x-bibtex; charset=utf-8',
    content: blocks.join('\n\n') + '\n',
  };
}

export function buildPdfWordTemplatePayload(input: {
  title: string;
  subtitle?: string;
  author?: string;
  formatHint: 'pdf' | 'docx';
  sections: ReadonlyArray<{ heading: string; body: string }>;
}): StructuredDocumentTemplatePayload {
  return {
    title: input.title,
    subtitle: input.subtitle,
    author: input.author ?? "Parsa's AI Assistant",
    createdAt: new Date().toISOString(),
    formatHint: input.formatHint,
    sections: input.sections.map((s) => ({
      heading: s.heading,
      paragraphs: s.body
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean),
    })),
  };
}
