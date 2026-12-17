import type {
  AiThinkingLevelSetting,
  GeminiContentMessage,
} from './aiPromptOptimizer';
import { type NvidiaModelId } from './modelConfig';
import { extractSafeJsonObject } from './promptEngine';

export const NVIDIA_API_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const NVIDIA_STRUCTURED_DATA_BASE_URL =
  'https://ai.api.nvidia.com/v1/structured-data/nvidia';

export type NvidiaApiKeySlotLabel = 'primary' | 'chatbothelper';

export interface NvidiaApiKeySlot {
  label: NvidiaApiKeySlotLabel;
  key: string;
}

const NVIDIA_KEY_COOLDOWN_MS = 90_000;
const nvidiaKeyCooldownUntil = new Map<string, number>();

export interface NvidiaModelUsage {
  internalModelId: NvidiaModelId;
  provider: 'nvidia';
  apiKeySlot: `nvidia:${NvidiaApiKeySlotLabel}`;
  requests: number;
  inputTokensEstimated: number;
  outputTokensEstimated: number;
  updatedAt: number;
}

const nvidiaModelUsage = new Map<string, NvidiaModelUsage>();

export function getNvidiaModelUsageSnapshot(): NvidiaModelUsage[] {
  return [...nvidiaModelUsage.values()].map((entry) => ({ ...entry }));
}

export function resetNvidiaModelUsageForTests(): void {
  nvidiaModelUsage.clear();
}

function estimateNvidiaTokens(text: string): number {
  const persianChars = (text.match(/[\\u0600-\\u06FF]/g) || []).length;
  return Math.max(1, Math.ceil(persianChars / 2 + (text.length - persianChars) / 4));
}

function nvidiaCooldownKey(label: NvidiaApiKeySlotLabel, modelId = '*'): string {
  return `${modelId}:${label}`;
}

export function resolveChatbothelperApiKey(
  env: Record<string, string | undefined> = process.env
): string {
  const candidates = [
    env.CHATBOTHELPER_API_KEY,
    env.CHATBOTHELPER_API,
    env.Chatbothelper,
    env.CHATBOTHELPER,
    env.NVIDIA_CHATBOTHELPER_API_KEY,
  ];
  for (const val of candidates) {
    const trimmed = (val ?? '').trim();
    if (trimmed) return trimmed;
  }
  return '';
}

export function isChatbothelperKeyConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(resolveChatbothelperApiKey(env));
}

export function resolveNvidiaApiKeyPool(
  env: Record<string, string | undefined> = process.env,
  explicitPrimaryKey?: string
): NvidiaApiKeySlot[] {
  const primaryKey = (explicitPrimaryKey ?? env.NVIDIA_API_KEY ?? '').trim();
  const helperKey = resolveChatbothelperApiKey(env);
  const pool: NvidiaApiKeySlot[] = [];
  if (primaryKey) {
    pool.push({ label: 'primary', key: primaryKey });
  }
  if (helperKey && helperKey !== primaryKey) {
    pool.push({ label: 'chatbothelper', key: helperKey });
  }
  return pool;
}

export function markNvidiaKeyRateLimited(
  label: NvidiaApiKeySlotLabel,
  nowMs = Date.now(),
  modelId = '*'
): void {
  nvidiaKeyCooldownUntil.set(nvidiaCooldownKey(label, modelId), nowMs + NVIDIA_KEY_COOLDOWN_MS);
}

export function resetNvidiaKeyCooldownsForTests(): void {
  nvidiaKeyCooldownUntil.clear();
}

export function orderNvidiaKeyPoolByHealth(
  pool: NvidiaApiKeySlot[],
  nowMs = Date.now(),
  modelId = '*'
): NvidiaApiKeySlot[] {
  if (pool.length <= 1) return [...pool];
  const healthy: NvidiaApiKeySlot[] = [];
  const cooling: NvidiaApiKeySlot[] = [];
  for (const slot of pool) {
    const until = Math.max(
      nvidiaKeyCooldownUntil.get(nvidiaCooldownKey(slot.label, modelId)) ?? 0,
      nvidiaKeyCooldownUntil.get(nvidiaCooldownKey(slot.label)) ?? 0
    );
    if (until > nowMs) {
      cooling.push(slot);
    } else {
      healthy.push(slot);
    }
  }
  return [...healthy, ...cooling];
}

export function isNvidiaRateLimitOrQuotaError(errOrStatus: unknown): boolean {
  if (typeof errOrStatus === 'number') {
    return (
      errOrStatus === 429 ||
      errOrStatus === 402 ||
      errOrStatus === 503 ||
      errOrStatus === 403
    );
  }
  const msg =
    errOrStatus instanceof Error
      ? errOrStatus.message
      : String(errOrStatus ?? '');
  return (
    /\bHTTP_(?:429|402|503)\b/i.test(msg) ||
    /\b(?:429|402)\b/.test(msg) ||
    /rate[- ]?limit|too many requests|quota|credit|limit exceeded|resource_exhausted|overloaded|temporarily unavailable/i.test(
      msg
    )
  );
}

export type NvidiaOpenAiMessageContent =
  | string
  | Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    >;

export interface NvidiaOpenAiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: NvidiaOpenAiMessageContent;
}

export interface NvidiaDecisionQuestion {
  type: 'noul';
  instructions: string;
  criteria: {
    true: string;
    false: string;
  };
}

export type NvidiaDecisionModelId =
  | 'perplexity-ai/pplx-decider-v1.3'
  | 'nvidia/nemotron-3.5-decision-8b';

export type NvidiaStructuredDataModelId = 'kumo-tabular' | 'kumo-relational';

export type NvidiaChatModelId = Exclude<
  NvidiaModelId,
  NvidiaDecisionModelId | NvidiaStructuredDataModelId
>;

const NVIDIA_VISION_MODELS = new Set<string>([
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'moonshotai/kimi-k3.1-pro',
  'minimaxai/minimax-m3.1-flash',
]);

export function nvidiaModelSupportsVision(model?: string | null): boolean {
  return Boolean(model && NVIDIA_VISION_MODELS.has(model.trim()));
}

export function isNvidiaDecisionModel(
  model?: string | null
): model is NvidiaDecisionModelId {
  const m = (model || '').trim();
  return (
    m === 'perplexity-ai/pplx-decider-v1.3' ||
    m === 'nvidia/nemotron-3.5-decision-8b'
  );
}

export function isNvidiaStructuredDataModel(
  model?: string | null
): model is NvidiaStructuredDataModelId {
  const m = (model || '').trim();
  return m === 'kumo-tabular' || m === 'kumo-relational';
}

export function getNvidiaEndpointForModel(model: NvidiaModelId): string {
  if (model === 'perplexity-ai/pplx-decider-v1.3') {
    return `${NVIDIA_API_BASE_URL}/decisions`;
  }
  if (model === 'nvidia/nemotron-3.5-decision-8b') {
    return `${NVIDIA_API_BASE_URL}/systemone`;
  }
  if (model === 'kumo-tabular') {
    return `${NVIDIA_STRUCTURED_DATA_BASE_URL}/kumo-tabular/predictions`;
  }
  if (model === 'kumo-relational') {
    return `${NVIDIA_STRUCTURED_DATA_BASE_URL}/kumo-relational/predictions`;
  }
  return `${NVIDIA_API_BASE_URL}/chat/completions`;
}

export function mapThinkingLevelToReasoningEffort(
  level?: AiThinkingLevelSetting
): 'low' | 'medium' | 'high' {
  if (level === 'high') return 'high';
  if (level === 'medium') return 'medium';
  return 'low';
}

export function convertGeminiContentsToOpenAiMessages(params: {
  systemInstruction: string;
  contents: GeminiContentMessage[];
  supportsVision: boolean;
}): NvidiaOpenAiChatMessage[] {
  const messages: NvidiaOpenAiChatMessage[] = [];
  const sys = (params.systemInstruction || '').trim();
  if (sys) {
    messages.push({ role: 'system', content: sys });
  }

  for (const turn of params.contents) {
    const role: 'user' | 'assistant' = turn.role === 'model' ? 'assistant' : 'user';
    const textChunks: string[] = [];
    const imageUrls: string[] = [];

    for (const part of turn.parts) {
      if ('text' in part && typeof part.text === 'string' && part.text.trim()) {
        textChunks.push(part.text);
      } else if (
        params.supportsVision &&
        'inlineData' in part &&
        part.inlineData &&
        typeof part.inlineData.data === 'string' &&
        part.inlineData.data.trim()
      ) {
        const mime = (part.inlineData.mimeType || 'image/png').trim();
        if (mime.startsWith('image/')) {
          imageUrls.push(`data:${mime};base64,${part.inlineData.data.trim()}`);
        }
      }
    }

    const combinedText = textChunks.join('\n\n').trim();
    if (imageUrls.length > 0 && role === 'user') {
      const contentParts: Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      > = [
        {
          type: 'text',
          text: combinedText || 'Please inspect and describe the attached image.',
        },
        ...imageUrls.map((url) => ({
          type: 'image_url' as const,
          image_url: { url },
        })),
      ];
      messages.push({ role, content: contentParts });
    } else if (combinedText) {
      messages.push({ role, content: combinedText });
    }
  }

  return messages;
}

export function buildNvidiaChatRequestPayload(params: {
  model: NvidiaChatModelId;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  stream: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  enableThinking?: boolean;
  maxTokensOverride?: number;
  temperatureOverride?: number;
}): Record<string, unknown> {
  const messages = convertGeminiContentsToOpenAiMessages({
    systemInstruction: params.systemInstruction,
    contents: params.contents,
    supportsVision: nvidiaModelSupportsVision(params.model),
  });

  switch (params.model) {
    case 'nvidia/nemotron-3.5-super-vl-120b-a12b':
      return {
        model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 16384,
        parallel_tool_calls: true,
        seed: 42,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        stream: Boolean(params.stream),
      };

    case 'nvidia/nemotron-3-ultra-550b-a55b':
      return {
        model: 'nvidia/nemotron-3-ultra-550b-a55b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 16384,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        stream: Boolean(params.stream),
      };

    case 'nvidia/nemotron-3.5-lightning-30b-a3b':
      return {
        model: 'nvidia/nemotron-3.5-lightning-30b-a3b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 16384,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        reasoning_budget: params.maxTokensOverride ?? 16384,
        stream: Boolean(params.stream),
      };

    case 'nvidia/nemotron-3.5-bolt-e4b':
      return {
        model: 'nvidia/nemotron-3.5-bolt-e4b',
        messages,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        max_tokens: params.maxTokensOverride ?? 1024,
        seed: 42,
        parallel_tool_calls: true,
        chat_template_kwargs: {
          enable_thinking: params.enableThinking ?? true,
        },
        stream: Boolean(params.stream),
      };

    case 'minimaxai/minimax-m3.1-flash':
      return {
        model: 'minimaxai/minimax-m3.1-flash',
        messages,
        max_tokens: params.maxTokensOverride ?? 16384,
        seed: 0,
        temperature: params.temperatureOverride ?? 1,
        top_p: 0.95,
        stream: Boolean(params.stream),
      };

    case 'z-ai/glm-5.3-flash':
      return {
        model: 'z-ai/glm-5.3-flash',
        messages,
        max_tokens: params.maxTokensOverride ?? 1024,
        temperature: params.temperatureOverride ?? 0.5,
        top_p: 1,
        frequency_penalty: 0,
        presence_penalty: 0,
        seed: 0,
        stream: Boolean(params.stream),
      };

    case 'moonshotai/kimi-k3.1-pro':
    default:
      return {
        model: 'moonshotai/kimi-k3.1-pro',
        messages,
        max_tokens: params.maxTokensOverride ?? 16384,
        ...(typeof params.temperatureOverride === 'number'
          ? { temperature: params.temperatureOverride }
          : {}),
        seed: 0,
        stream: Boolean(params.stream),
        reasoning_effort: mapThinkingLevelToReasoningEffort(params.thinkingLevel),
      };
  }
}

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
          const dataRows = record?.columns ? rowsValue : rowsValue.slice(1);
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

function inferredColumnType(values: Array<string | number | boolean | null>): 'number' | 'boolean' | 'string' {
  const present = values.filter((value) => value !== null);
  if (present.length && present.every((value) => typeof value === 'number')) return 'number';
  if (present.length && present.every((value) => typeof value === 'boolean')) return 'boolean';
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
  const featureColumns = table.columns.slice(0, targetIndex);
  const featureRows = table.rows.slice(0, -1).map((row) => row.slice(0, targetIndex));
  const queryRow = table.rows[table.rows.length - 1].slice(0, targetIndex);
  const tableName = 'attached_data';
  const tabularTask = {
    kind: targetType === 'number' ? 'regression' : 'classification',
    target: {
      column_name: targetColumn,
      dtype: targetType,
      ...(targetType === 'number' ? {} : { classes, ...(classes.length === 2 ? { positive_class: classes[1] } : {}) }),
    },
  };
  const instanceTable = { name: tableName, columns, primary_key: table.columns[0] };
  const rowsPayload = (rows: typeof featureRows) => ({ format: 'arrays', columns: featureColumns, rows });
  if (params.model === 'kumo-relational') {
    return {
      model: params.model,
      task: {
        kind: tabularTask.kind,
        target: targetColumn,
        entity_table_names: [tableName],
        anchor_time_column: table.columns.find((name) => /time|date|timestamp/i.test(name)) ?? table.columns[0],
      },
      schema: { instance_table: instanceTable, related_tables: {}, relationships: [] },
      context: { instance_table: rowsPayload(table.rows.slice(0, -1).map((row) => row.slice(0, targetIndex))), related_tables: {} },
      predict: { instance_table: rowsPayload([queryRow]), related_tables: {} },
      output: { fields: ['prediction', 'probabilities'] },
    };
  }
  return {
    model: params.model,
    task: tabularTask,
    schema: { instance_table: instanceTable, related_tables: {}, relationships: [] },
    context: { instance_table: rowsPayload(featureRows), related_tables: {} },
    predict: { instance_table: rowsPayload([queryRow]), related_tables: {} },
    output: { fields: ['prediction', 'probabilities'] },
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

export function sanitizeNvidiaErrorReason(raw: string): string {
  return (raw || '')
    .replace(/nvapi-[A-Za-z0-9_-]{8,}/gi, '[redacted-nvidia-key]')
    .replace(/(?:bearer|authorization|api[_-]?key)[:=\s]+[^\s,;]+/gi, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

export function parseNvidiaSseLine(line: string): {
  done: boolean;
  deltaText: string;
  reasoningDelta: string;
  finishReason?: string;
} | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith('data:')) return null;
  const dataStr = trimmed.slice(5).trim();
  if (!dataStr) return null;
  if (dataStr === '[DONE]') {
    return { done: true, deltaText: '', reasoningDelta: '' };
  }

  try {
    const parsed = JSON.parse(dataStr) as {
      choices?: Array<{
        finish_reason?: string | null;
        delta?: {
          content?: string | null;
          reasoning_content?: string | null;
        };
      }>;
    };
    const choice = parsed.choices?.[0];
    const deltaText =
      typeof choice?.delta?.content === 'string' ? choice.delta.content : '';
    const reasoningDelta =
      typeof choice?.delta?.reasoning_content === 'string'
        ? choice.delta.reasoning_content
        : '';
    const finishReason =
      typeof choice?.finish_reason === 'string' && choice.finish_reason.trim()
        ? choice.finish_reason.trim()
        : undefined;

    return {
      done: false,
      deltaText,
      reasoningDelta,
      ...(finishReason ? { finishReason } : {}),
    };
  } catch {
    return null;
  }
}

export interface NvidiaNimExecutionResult {
  text: string;
  reasoningContent?: string;
  latencyMs: number;
  modelUsed: NvidiaModelId;
  attemptedModels: string[];
  keyProviderUsed?: NvidiaApiKeySlotLabel;
  failoverTriggered?: boolean;
  finishReason?: string;
}

async function executeNvidiaNimRequestSingleKey(params: {
  apiKey: string;
  keyLabel: NvidiaApiKeySlotLabel;
  model: NvidiaModelId;
  rawPrompt: string;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  stream: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage?: 'fa' | 'en';
  contextTextForDecision?: string;
  /** Compatibility only; no wall-clock deadline is applied to provider streams. */
  timeoutMs?: number;
  maxTokensOverride?: number;
  temperatureOverride?: number;
  enableThinking?: boolean;
  abortSignal?: AbortSignal;
  onDelta?: (chunkText: string) => void;
}): Promise<NvidiaNimExecutionResult & { emittedAnyDelta: boolean }> {
  if (params.abortSignal?.aborted) {
    throw new Error('ABORTED_BY_USER: Request aborted by user');
  }
  const startedAt = Date.now();
  const endpoint = getNvidiaEndpointForModel(params.model);
  const controller = new AbortController();
  let abortedByExternalSignal = false;
  const onExternalAbort = () => {
    abortedByExternalSignal = true;
    controller.abort();
  };
  if (params.abortSignal) {
    params.abortSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const useDecisionApi = isNvidiaDecisionModel(params.model);
  const useStructuredApi = isNvidiaStructuredDataModel(params.model);
  let emittedAnyDelta = false;

  let payload: Record<string, unknown>;
  if (useDecisionApi) {
    payload = buildNvidiaDecisionRequestPayload({
      model: params.model,
      rawPrompt: params.rawPrompt,
      contextText: params.contextTextForDecision,
    });
  } else if (useStructuredApi) {
    let structuredPayload = buildNvidiaStructuredDataPayload({
      model: params.model,
      rawPrompt: params.rawPrompt,
    });
    if (!structuredPayload) {
      const guide =
        params.targetLanguage === 'en'
          ? `**${params.model}** requires structured tabular/relational data (context rows + predict row + schema). Paste your JSON payload with \`task\`, \`schema\`, \`context\`, and \`predict\`, or provide a clear table of examples and the target row to predict.`
          : `مدل **${params.model}** برای پیش‌بینی روی داده‌های ساختاریافته (جدولی/رابطه‌ای) است. لطفاً JSON شامل کلیدهای \`task\`، \`schema\`، \`context\` و \`predict\` را ارسال کنید یا جدول داده‌های نمونه و ردیف هدف برای پیش‌بینی را مشخص بنویسید.`;
      if (params.stream && params.onDelta) {
        emittedAnyDelta = true;
        params.onDelta(guide);
      }
      return {
        text: guide,
        latencyMs: Math.max(1, Date.now() - startedAt),
        modelUsed: params.model,
        attemptedModels: [params.model],
        keyProviderUsed: params.keyLabel,
        finishReason: 'stop',
        emittedAnyDelta,
      };
    }
    payload = structuredPayload;
  } else {
    payload = buildNvidiaChatRequestPayload({
      model: params.model,
      systemInstruction: params.systemInstruction,
      contents: params.contents,
      stream: params.stream,
      thinkingLevel: params.thinkingLevel,
      enableThinking: params.enableThinking ?? true,
      maxTokensOverride: params.maxTokensOverride,
      temperatureOverride: params.temperatureOverride,
    });
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.apiKey.trim()}`,
        'Content-Type': 'application/json',
        Accept:
          !useDecisionApi && !useStructuredApi && params.stream
            ? 'text/event-stream'
            : 'application/json',
        'User-Agent': 'aistudio-build',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      const cleanReason = sanitizeNvidiaErrorReason(
        errBody || response.statusText || 'NVIDIA NIM request failed'
      );
      throw new Error(
        `HTTP_${response.status} (${params.model}): ${cleanReason}`
      );
    }

    if (useDecisionApi || useStructuredApi) {
      const json = (await response.json()) as unknown;
      const formatted = useStructuredApi
        ? formatNvidiaStructuredDataMarkdown(
            params.model,
            json,
            params.targetLanguage ?? 'fa'
          )
        : formatNvidiaDecisionMarkdown(
            params.model,
            json,
            params.targetLanguage ?? 'fa'
          );
      if (params.stream && params.onDelta) {
        params.onDelta(formatted);
      }
      return {
        text: formatted,
        latencyMs: Math.max(1, Date.now() - startedAt),
        modelUsed: params.model,
        attemptedModels: [params.model],
        finishReason: 'stop',
      };
    }

    if (params.stream && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';
      let reasoningText = '';
      let finishReason: string | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const parsed = parseNvidiaSseLine(line);
          if (!parsed) continue;
          if (parsed.finishReason) {
            finishReason = parsed.finishReason;
          }
          if (parsed.reasoningDelta) {
            reasoningText += parsed.reasoningDelta;
          }
          if (parsed.deltaText) {
            fullText += parsed.deltaText;
            emittedAnyDelta = true;
            params.onDelta?.(parsed.deltaText);
          }
          if (parsed.done) break;
        }
      }

      if (buffer.trim()) {
        const tail = parseNvidiaSseLine(buffer);
        if (tail) {
          if (tail.finishReason) finishReason = tail.finishReason;
          if (tail.reasoningDelta) reasoningText += tail.reasoningDelta;
          if (tail.deltaText) {
            fullText += tail.deltaText;
            emittedAnyDelta = true;
            params.onDelta?.(tail.deltaText);
          }
        }
      }

      const trimmedText = fullText.trim();
      const trimmedReasoning = reasoningText.trim();
      if (!trimmedText && trimmedReasoning) {
        emittedAnyDelta = true;
        params.onDelta?.(trimmedReasoning);
        return {
          text: trimmedReasoning,
          reasoningContent: trimmedReasoning,
          latencyMs: Math.max(1, Date.now() - startedAt),
          modelUsed: params.model,
          attemptedModels: [params.model],
          keyProviderUsed: params.keyLabel,
          finishReason,
          emittedAnyDelta,
        };
      }

      if (!trimmedText) {
        throw new Error(
          `HTTP_502 (${params.model}): Empty streaming response from NVIDIA NIM`
        );
      }

      return {
        text: trimmedText,
        ...(trimmedReasoning ? { reasoningContent: trimmedReasoning } : {}),
        latencyMs: Math.max(1, Date.now() - startedAt),
        modelUsed: params.model,
        attemptedModels: [params.model],
        keyProviderUsed: params.keyLabel,
        finishReason,
        emittedAnyDelta,
      };
    }

    const json = (await response.json()) as {
      choices?: Array<{
        finish_reason?: string | null;
        message?: {
          content?: string | null;
          reasoning_content?: string | null;
        };
      }>;
    };
    const choice = json.choices?.[0];
    const messageText = (choice?.message?.content ?? '').trim();
    const reasoningText = (choice?.message?.reasoning_content ?? '').trim();
    const finalText = messageText || reasoningText;
    if (!finalText) {
      throw new Error(
        `HTTP_502 (${params.model}): Empty response from NVIDIA NIM`
      );
    }
    if (params.stream && params.onDelta) {
      emittedAnyDelta = true;
      params.onDelta(finalText);
    }
    return {
      text: finalText,
      ...(reasoningText ? { reasoningContent: reasoningText } : {}),
      latencyMs: Math.max(1, Date.now() - startedAt),
      modelUsed: params.model,
      attemptedModels: [params.model],
      keyProviderUsed: params.keyLabel,
      ...(choice?.finish_reason ? { finishReason: choice.finish_reason } : {}),
      emittedAnyDelta,
    };
  } catch (err: unknown) {
    if (abortedByExternalSignal || params.abortSignal?.aborted) {
      const abortErr = new Error(
        `ABORTED_BY_USER (${params.model}): Request aborted by user`
      ) as Error & { emittedAnyDelta?: boolean };
      abortErr.emittedAnyDelta = emittedAnyDelta;
      throw abortErr;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      const connectionErr = new Error(
        `CONNECTION_CLOSED (${params.model}): NVIDIA NIM connection closed`
      ) as Error & { emittedAnyDelta?: boolean };
      connectionErr.emittedAnyDelta = emittedAnyDelta;
      throw connectionErr;
    }
    if (err instanceof Error) {
      (err as Error & { emittedAnyDelta?: boolean }).emittedAnyDelta =
        emittedAnyDelta;
    }
    throw err;
  } finally {
    if (params.abortSignal) {
      params.abortSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function executeNvidiaNimRequest(params: {
  apiKey: string;
  fallbackKeyPool?: NvidiaApiKeySlot[];
  model: NvidiaModelId;
  rawPrompt: string;
  systemInstruction: string;
  contents: GeminiContentMessage[];
  stream: boolean;
  thinkingLevel?: AiThinkingLevelSetting;
  targetLanguage?: 'fa' | 'en';
  contextTextForDecision?: string;
  timeoutMs?: number;
  maxTokensOverride?: number;
  temperatureOverride?: number;
  enableThinking?: boolean;
  abortSignal?: AbortSignal;
  onDelta?: (chunkText: string) => void;
}): Promise<NvidiaNimExecutionResult> {
  if (params.abortSignal?.aborted) {
    throw new Error('ABORTED_BY_USER: Request aborted by user');
  }
  const basePool =
    params.fallbackKeyPool && params.fallbackKeyPool.length > 0
      ? params.fallbackKeyPool
      : resolveNvidiaApiKeyPool(process.env, params.apiKey);

  const startedAt = Date.now();
  const orderedPool = orderNvidiaKeyPoolByHealth(basePool, Date.now(), params.model);
  if (orderedPool.length === 0) {
    throw new Error('NVIDIA_KEY_MISSING: No NVIDIA or Chatbothelper API key configured.');
  }

  let lastErr: unknown = null;
  let failoverTriggered = false;
  let lastSlotLabel: NvidiaApiKeySlotLabel = orderedPool[0].label;

  for (let i = 0; i < orderedPool.length; i++) {
    if (params.abortSignal?.aborted) {
      throw new Error('ABORTED_BY_USER: Request aborted by user');
    }
    const slot = orderedPool[i];
    lastSlotLabel = slot.label;
    const isFailoverAttempt = i > 0 || (slot.label === 'chatbothelper' && basePool.length > 1);

    let keyAttempt = 0;
    while (true) {
      try {
        const res = await executeNvidiaNimRequestSingleKey({
          ...params,
          apiKey: slot.key,
          keyLabel: slot.label,
        });
        const attempted = [...res.attemptedModels];
        if (slot.label === 'chatbothelper') attempted.push('chatbothelper-api');
        const apiKeySlot = `nvidia:${slot.label}` as const;
        const usageKey = `${params.model}:${apiKeySlot}`;
        const usage = nvidiaModelUsage.get(usageKey) ?? {
          internalModelId: params.model,
          provider: 'nvidia' as const,
          apiKeySlot,
          requests: 0,
          inputTokensEstimated: 0,
          outputTokensEstimated: 0,
          updatedAt: 0,
        };
        usage.requests += 1;
        usage.inputTokensEstimated += estimateNvidiaTokens(params.rawPrompt);
        usage.outputTokensEstimated += estimateNvidiaTokens(res.text);
        usage.updatedAt = Date.now();
        nvidiaModelUsage.set(usageKey, usage);
        return {
          text: res.text,
          ...(res.reasoningContent ? { reasoningContent: res.reasoningContent } : {}),
          latencyMs: res.latencyMs,
          modelUsed: res.modelUsed,
          attemptedModels: attempted,
          keyProviderUsed: slot.label,
          failoverTriggered: failoverTriggered || isFailoverAttempt,
          ...(res.finishReason ? { finishReason: res.finishReason } : {}),
        };
      } catch (err: unknown) {
        lastErr = err;
        if (params.abortSignal?.aborted || /ABORTED_BY_USER/i.test(String(err))) throw err;
        const emitted = Boolean((err as { emittedAnyDelta?: boolean } | null)?.emittedAnyDelta);
        const status = (err as { status?: number } | null)?.status ??
          Number(String(err).match(/\bHTTP[_ ](\d{3})\b/i)?.[1] ?? 0);
        const message = err instanceof Error ? err.message : String(err ?? '');
        const quotaExhausted = /quota|resource_exhausted|credit exhausted/i.test(message);
        const rateLimited = status === 429;
        const hardServerFailure = status >= 500 && status <= 599;
        const hardTerminal = rateLimited || hardServerFailure || quotaExhausted;
        if (rateLimited || quotaExhausted) {
          markNvidiaKeyRateLimited(slot.label, Date.now(), params.model);
        }
        // Patient retry for 429s; no retry or failover is triggered by lack of tokens.
        if (rateLimited && !emitted && keyAttempt < 2) {
          keyAttempt += 1;
          await new Promise((resolve) => setTimeout(resolve, 300 * keyAttempt));
          if (params.abortSignal?.aborted) throw new Error('ABORTED_BY_USER: Request aborted by user');
          continue;
        }
        const hasNextSlot = i + 1 < orderedPool.length;
        if (hasNextSlot && !emitted && hardTerminal) {
          failoverTriggered = true;
          break;
        }
        throw err;
      }
    }
  }

  const errorMessage = lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'NVIDIA NIM execution failed');
  const status = Number(errorMessage.match(/\\bHTTP[_ ](\\d{3})\\b/i)?.[1] ?? 0);
  console.error('[nvidia-nim] provider failure', JSON.stringify({
    internalModelId: params.model,
    provider: 'nvidia',
    apiKeySlot: `nvidia:${lastSlotLabel}`,
    endpoint: getNvidiaEndpointForModel(params.model),
    stage: 'provider-request',
    failingLayer: 'upstream',
    httpStatus: status || null,
    elapsedSeconds: Math.max(0, (Date.now() - startedAt) / 1000),
    upstreamError: sanitizeNvidiaErrorReason(errorMessage),
    fallbackUsed: failoverTriggered,
  }));
  throw lastErr ?? new Error('NVIDIA NIM execution failed');
}
