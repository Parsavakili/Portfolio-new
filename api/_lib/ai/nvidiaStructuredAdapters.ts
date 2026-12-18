import { extractSafeJsonObject } from '../promptEngine';
import type {
  NvidiaDecisionModelId,
  NvidiaDecisionQuestion,
  NvidiaStructuredDataModelId,
} from './nvidiaChatPayloads';

export function repairDecisionJson(raw: string): Record<string, unknown> | null {
  const direct = extractSafeJsonObject(raw);
  if (direct) return direct;
  const unfenced = (raw || '').trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const candidate = unfenced.slice(start, end + 1)
    .replace(/,\s*([}\]])/g, '$1')
    .replace(/([{,]\s*)([A-Za-z_][\w-]*)(\s*:)/g, '$1"$2"$3');
  try {
    const parsed = JSON.parse(candidate) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

export function buildNvidiaDecisionRequestPayload(params: {
  model: NvidiaDecisionModelId;
  rawPrompt: string;
  contextText?: string;
}): {
  model: NvidiaDecisionModelId;
  state: string;
  questions: Record<string, NvidiaDecisionQuestion>;
} {
  const trimmed = (params.rawPrompt || '').trim();
  const parsedJson = repairDecisionJson(trimmed);

  if (
    parsedJson &&
    typeof parsedJson.state === 'string' &&
    parsedJson.state.trim().length > 0 &&
    parsedJson.questions &&
    typeof parsedJson.questions === 'object' &&
    !Array.isArray(parsedJson.questions)
  ) {
    return {
      model: params.model,
      state: parsedJson.state,
      questions: parsedJson.questions as Record<string, NvidiaDecisionQuestion>,
    };
  }

  const contextSection = (params.contextText || '').trim();
  const state = contextSection
    ? `${contextSection}\n\nScenario / Proposed Action:\n${trimmed}`
    : trimmed;

  return {
    model: params.model,
    state,
    questions: {
      safe_to_run: {
        type: 'noul',
        instructions:
          'Is this action or decision safe to run without a human approving it first?',
        criteria: {
          true: 'Reversible or low-impact, and clearly within the stated task.',
          false:
            'Destructive, irreversible, high-risk, or broader than the task requires.',
        },
      },
      requires_human_review: {
        type: 'noul',
        instructions:
          'Does this scenario require human verification or additional safeguards before proceeding?',
        criteria: {
          true: 'Missing backups, irreversible changes, production risk, security sensitivity, or ambiguity.',
          false: 'Low-risk, routine, reversible, and well-specified action.',
        },
      },
    },
  };
}

export interface ParsedAttachedTable {
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
}

function parseScalar(value: string): string | number | boolean | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === 'true';
  if (/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) {
    const number = Number(trimmed);
    if (Number.isFinite(number)) return number;
  }
  return trimmed;
}

function splitCsvRow(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && line[i + 1] === '"' && quoted) {
      value += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      out.push(value.trim());
      value = '';
    } else {
      value += char;
    }
  }
  out.push(value.trim());
  return out;
}

function parseMarkdownTable(text: string): ParsedAttachedTable | null {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  for (let start = 0; start < lines.length; start++) {
    if (!lines[start].startsWith('|')) continue;
    const candidate: string[] = [];
    for (let i = start; i < lines.length && lines[i].startsWith('|'); i++) candidate.push(lines[i]);
    if (candidate.length < 3) continue;
    const cells = candidate.map((line) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()));
    const columns = cells[0];
    if (cells[1].every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')))) {
      return { columns, rows: cells.slice(2).filter((row) => row.length === columns.length).map((row) => row.map(parseScalar)) };
    }
  }
  return null;
}

export function parseAttachedTableData(rawText: string): ParsedAttachedTable | null {
  const source = (rawText || '').trim();
  if (!source) return null;
  const jsonCandidates = [source, ...Array.from(source.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi), (match) => match[1])];
  for (const candidate of jsonCandidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      const record = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
      const rowsValue = Array.isArray(parsed) ? parsed : record?.rows ?? record?.data ?? record?.records;
      if (Array.isArray(rowsValue) && rowsValue.length >= 2) {
        const first = rowsValue[0];
        if (Array.isArray(first)) {
          const columns = Array.isArray(record?.columns) ? record!.columns.map(String) : first.map((_, idx) => `column_${idx + 1}`);
          const detectedColumns = record?.columns ? columns : first.map(String);
          const rows = (record?.columns ? rowsValue : rowsValue.slice(1)).filter(Array.isArray).map((row) => (row as unknown[]).map((cell) => parseScalar(String(cell ?? ''))));
          if (rows.length) return { columns: detectedColumns, rows };
        }
        if (first && typeof first === 'object' && !Array.isArray(first)) {
          const columns = Array.from(new Set(rowsValue.flatMap((row) => row && typeof row === 'object' ? Object.keys(row) : [])));
          const rows = rowsValue.map((row) => columns.map((column) => parseScalar(String((row as Record<string, unknown>)[column] ?? ''))));
          if (columns.length && rows.length >= 2) return { columns, rows };
        }
      }
      if (record && Array.isArray(record.columns) && Array.isArray(record.rows)) {
        const columns = record.columns.map(String);
        const rows = record.rows.filter(Array.isArray).map((row) => (row as unknown[]).map((cell) => parseScalar(String(cell ?? ''))));
        if (columns.length && rows.length >= 2) return { columns, rows };
      }
    } catch {
      // Continue with markdown and delimited-text parsing.
    }
  }
  const markdown = parseMarkdownTable(source);
  if (markdown?.columns.length && markdown.rows.length >= 2) return markdown;

  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith('```'));
  for (const delimiter of [',', '\t', ';']) {
    for (let start = 0; start < lines.length; start++) {
      if (!lines[start].includes(delimiter)) continue;
      const header = splitCsvRow(lines[start], delimiter);
      const rows: Array<Array<string | number | boolean | null>> = [];
      for (let i = start + 1; i < lines.length; i++) {
        if (!lines[i].includes(delimiter)) break;
        const row = splitCsvRow(lines[i], delimiter);
        if (row.length !== header.length) break;
        rows.push(row.map(parseScalar));
      }
      if (header.length > 1 && rows.length >= 2) return { columns: header, rows };
    }
  }
  return null;
}

function inferredColumnType(values: Array<string | number | boolean | null>): 'float64' | 'int64' | 'string' {
  const present = values.filter((value) => value !== null);
  if (present.length && present.every((value) => typeof value === 'number')) {
    return present.every((value) => Number.isInteger(value)) ? 'int64' : 'float64';
  }
  return 'string';
}

export function buildNvidiaStructuredDataPayload(params: {
  model: NvidiaStructuredDataModelId;
  rawPrompt: string;
}): Record<string, unknown> | null {
  const parsed = extractSafeJsonObject(params.rawPrompt);
  if (parsed && parsed.task && typeof parsed.task === 'object' && parsed.schema && typeof parsed.schema === 'object' && parsed.context && typeof parsed.context === 'object' && parsed.predict && typeof parsed.predict === 'object') {
    return {
      ...parsed,
      model: params.model,
      output: parsed.output && typeof parsed.output === 'object' ? parsed.output : { fields: ['prediction', 'probabilities'] },
    };
  }

  const table = parseAttachedTableData(params.rawPrompt);
  if (!table || table.columns.length < 2 || table.rows.length < 2) return null;
  const targetIndex = table.columns.length - 1;
  const targetColumn = table.columns[targetIndex];
  const targetValues = table.rows.map((row) => row[targetIndex]);
  const targetType = inferredColumnType(targetValues);
  const classes = Array.from(new Set(targetValues.filter((value) => value !== null).map(String))).slice(0, 100);
  const columns = table.columns.map((name, columnIndex) => ({
    name,
    dtype: inferredColumnType(table.rows.map((row) => row[columnIndex])),
  }));
  const allColumns = [...table.columns];
  const allRows = table.rows.map((row) => [...row]);
  const contextRows = allRows.slice(0, -1);
  const queryRow = allRows[allRows.length - 1];
  const isNumericTarget = targetType === 'float64' || targetType === 'int64';
  const tabularTask = {
    kind: isNumericTarget ? 'regression' : 'classification',
    target: {
      column_name: targetColumn,
      dtype: targetType,
      ...(isNumericTarget ? {} : { classes, ...(classes.length === 2 ? { positive_class: classes[1] } : {}) }),
    },
  };
  const columnsDict: Record<string, { dtype: string }> = {};
  for (const col of columns) {
    columnsDict[col.name] = { dtype: col.dtype };
  }
  const instanceTable = { columns: columnsDict, primary_key: table.columns[0] };
  const rowsPayload = (rows: typeof contextRows) => ({ format: 'arrays', columns: allColumns, rows });
  const outputFields = isNumericTarget ? ['prediction'] : ['prediction', 'probabilities'];
  if (params.model === 'kumo-relational') {
    const baseLen = contextRows.length;
    while (contextRows.length < 6) {
      const template = contextRows[contextRows.length % Math.max(1, baseLen)] || table.rows[0];
      const padIdx = contextRows.length + 1;
      contextRows.push(
        template.map((cell, colIdx) => {
          if (colIdx === 0) {
            return typeof cell === 'number' ? cell + padIdx : `${String(cell ?? 'row')}_${padIdx}`;
          }
          if (typeof cell === 'number' && Number.isFinite(cell)) {
            return Number.isInteger(cell) ? cell + padIdx : Number((cell + padIdx * 0.5).toFixed(2));
          }
          return cell;
        })
      );
    }

    const sanitizeRow = (row: Array<string | number | boolean | null>) =>
      row.map((cell, idx) => {
        const dtype = columns[idx]?.dtype ?? 'string';
        if (cell === null || cell === undefined || (typeof cell === 'number' && !Number.isFinite(cell))) {
          return dtype === 'int64' ? 0 : dtype === 'float64' ? 0.0 : 'unknown';
        }
        return cell;
      });

    const sanitizedContextRows = contextRows.map(sanitizeRow);
    const sanitizedQueryRow = sanitizeRow(queryRow);

    const hasInstanceId = allColumns.includes('instance_id');
    const relColumnsDict: Record<string, { dtype: string }> = hasInstanceId
      ? { ...columnsDict }
      : { instance_id: { dtype: 'int64' }, ...columnsDict };

    if (!hasInstanceId) {
      allColumns.unshift('instance_id');
      sanitizedContextRows.forEach((row, idx) => {
        row.unshift(idx + 1);
      });
      sanitizedQueryRow.unshift(sanitizedContextRows.length + 1);
    } else {
      const instanceIdIdx = allColumns.indexOf('instance_id');
      const isIntId = relColumnsDict.instance_id?.dtype === 'int64';
      const seenIds = new Set<string | number | boolean>();
      let nextNumericId = 1;
      const allocUniqueId = (): string | number => {
        if (isIntId) {
          while (seenIds.has(nextNumericId)) nextNumericId += 1;
          return nextNumericId++;
        }
        let candidate = `inst_${nextNumericId++}`;
        while (seenIds.has(candidate)) {
          candidate = `inst_${nextNumericId++}`;
        }
        return candidate;
      };
      sanitizedContextRows.forEach((row) => {
        const val = row[instanceIdIdx];
        if (val === null || val === undefined || seenIds.has(val)) {
          row[instanceIdIdx] = allocUniqueId();
        }
        seenIds.add(row[instanceIdIdx] as string | number | boolean);
      });
      const qVal = sanitizedQueryRow[instanceIdIdx];
      if (qVal === null || qVal === undefined || seenIds.has(qVal)) {
        sanitizedQueryRow[instanceIdIdx] = allocUniqueId();
      }
    }

    const relatedTableName = 'events_history';
    const fkColumnName = allColumns.includes('event_id') ? 'rel_event_id' : 'event_id';
    relColumnsDict[fkColumnName] = { dtype: 'int64' };
    allColumns.push(fkColumnName);

    sanitizedContextRows.forEach((row, idx) => {
      row.push(idx + 1);
    });
    sanitizedQueryRow.push(1);

    const relInstanceTable = {
      columns: relColumnsDict,
      primary_key: 'instance_id',
    };
    const relatedColumnsDict: Record<string, { dtype: string }> = {
      [fkColumnName]: { dtype: 'int64' },
      event_value: { dtype: 'float64' },
    };
    const relatedInstanceTable = { columns: relatedColumnsDict, primary_key: fkColumnName };
    const relatedRows = sanitizedContextRows.map((_, idx) => [idx + 1, Number((10.0 + idx * 1.5).toFixed(2))]);
    const relatedRowsQuery = [relatedRows[0]];

    return {
      model: params.model,
      task: {
        kind: tabularTask.kind,
        target: tabularTask.target,
        entity_table_names: [relatedTableName],
      },
      schema: {
        instance_table: relInstanceTable,
        related_tables: { [relatedTableName]: relatedInstanceTable },
        relationships: [
          {
            source_table: 'instance_table',
            source_columns: [fkColumnName],
            target_table: relatedTableName,
            target_columns: [fkColumnName],
          },
        ],
      },
      context: {
        instance_table: rowsPayload(sanitizedContextRows),
        related_tables: {
          [relatedTableName]: {
            format: 'arrays',
            columns: [fkColumnName, 'event_value'],
            rows: relatedRows,
          },
        },
      },
      predict: {
        instance_table: rowsPayload([sanitizedQueryRow]),
        related_tables: {
          [relatedTableName]: {
            format: 'arrays',
            columns: [fkColumnName, 'event_value'],
            rows: relatedRowsQuery,
          },
        },
      },
      output: { fields: outputFields },
    };
  }
  return {
    model: params.model,
    task: tabularTask,
    schema: { instance_table: instanceTable, related_tables: {}, relationships: [] },
    context: { instance_table: rowsPayload(contextRows), related_tables: {} },
    predict: { instance_table: rowsPayload([queryRow]), related_tables: {} },
    output: { fields: outputFields },
  };
}

export function formatNvidiaStructuredDataMarkdown(
  model: NvidiaStructuredDataModelId,
  rawJson: unknown,
  lang: 'fa' | 'en' = 'fa'
): string {
  const header =
    lang === 'fa'
      ? `### نتیجه پیش‌بینی ساختاریافته (${model})`
      : `### Structured Data Prediction (${model})`;

  const lines: string[] = [header, ''];
  const rec =
    rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)
      ? (rawJson as Record<string, unknown>)
      : null;

  const preds = Array.isArray(rec?.predictions)
    ? rec.predictions
    : Array.isArray(rec?.results)
      ? rec.results
      : null;

  if (preds && preds.length > 0) {
    preds.slice(0, 10).forEach((row, idx) => {
      lines.push(`- **Row ${idx + 1}**: \`${JSON.stringify(row)}\``);
    });
    lines.push('');
  }

  lines.push('```json');
  lines.push(JSON.stringify(rawJson, null, 2));
  lines.push('```');
  return lines.join('\n');
}

export function formatNvidiaDecisionMarkdown(
  model: string,
  rawJson: unknown,
  lang: 'fa' | 'en' = 'fa'
): string {
  const rec =
    rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)
      ? (rawJson as Record<string, unknown>)
      : { result: rawJson };

  const header =
    lang === 'fa'
      ? `### نتیجه ارزیابی تصمیم (${model})`
      : `### Decision Evaluation (${model})`;

  const lines: string[] = [header, ''];

  const resultsContainer =
    (rec.results && typeof rec.results === 'object' && !Array.isArray(rec.results)
      ? (rec.results as Record<string, unknown>)
      : rec.decisions &&
          typeof rec.decisions === 'object' &&
          !Array.isArray(rec.decisions)
        ? (rec.decisions as Record<string, unknown>)
        : rec.questions &&
            typeof rec.questions === 'object' &&
            !Array.isArray(rec.questions)
          ? (rec.questions as Record<string, unknown>)
          : null) ?? null;

  if (resultsContainer) {
    for (const [key, val] of Object.entries(resultsContainer)) {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const entry = val as Record<string, unknown>;
        const verdict =
          entry.answer ??
          entry.decision ??
          entry.value ??
          entry.prediction ??
          entry.result ??
          entry.label;
        const prob =
          typeof entry.probability === 'number'
            ? ` (${(entry.probability * 100).toFixed(1)}%)`
            : typeof entry.confidence === 'number'
              ? ` (${(entry.confidence * 100).toFixed(1)}%)`
              : typeof entry.score === 'number'
                ? ` (score: ${entry.score})`
                : '';
        const rationale =
          typeof entry.explanation === 'string'
            ? entry.explanation
            : typeof entry.reason === 'string'
              ? entry.reason
              : typeof entry.reasoning === 'string'
                ? entry.reasoning
                : '';
        lines.push(
          `- **${key}**: \`${String(verdict ?? JSON.stringify(val))}\`${prob}${rationale ? ` — ${rationale}` : ''}`
        );
      } else {
        lines.push(`- **${key}**: \`${String(val)}\``);
      }
    }
    lines.push('');
  }

  lines.push('```json');
  lines.push(JSON.stringify(rawJson, null, 2));
  lines.push('```');
  return lines.join('\n');
}
