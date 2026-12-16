/**
 * Zero-Token Deterministic Backend Offloading Engine
 *
 * Pre-processes every request before spending LLM tokens:
 *  1. Direct zero-token handlers (TTL cache, safe recursive-descent math/unit/date
 *     evaluator, JSON/YAML/CSV formatter & validator, Base64/URL/hash utilities,
 *     slash-command parser, optional admin-toggled simple greeting/help handler)
 *  2. Fast Pre-Router & Language Detector (Persian RTL vs English LTR, URL
 *     detection, code/math complexity scoring, lightweight-vs-heavy routing)
 *  3. Deterministic Security & Moderation (SSRF private-range blocker, domain
 *     allowlist/blocklist, regex PII redactor, keyword moderation, quota pre-check)
 *  4. Schema Validation & JSON auto-repair, Token-Budget History Pruner, and
 *     Deterministic File Exporters (Markdown, JSON, CSV, Excel, LaTeX, BibTeX,
 *     PDF/Word structured templates).
 */

import { tokenTelemetry, type TokenTelemetryStore } from './tokenTelemetry';

// ─────────────────────────────────────────────────────────────────────────────
// 1. Token Estimation & Canonical Cache Store
// ─────────────────────────────────────────────────────────────────────────────

export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  // Persian/Arabic characters carry ~1.8 chars/token; Latin carries ~3.8 chars/token.
  const persianChars = (text.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || [])
    .length;
  const nonPersianChars = Math.max(0, text.length - persianChars);
  return Math.max(1, Math.ceil(persianChars / 1.9 + nonPersianChars / 3.8));
}

export function normalizePromptCacheKey(prompt: string, scope = 'default'): string {
  const normalized = prompt
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[؟?!.,،؛:]+$/g, '');
  return `${scope}::${normalized}`;
}

export interface CachedResponseEntry {
  key: string;
  response: string;
  modelId: string;
  createdAt: number;
  expiresAt: number;
  estimatedTokens: number;
}

export interface ResponseCacheAdapter {
  readonly name: string;
  get(key: string): CachedResponseEntry | null;
  set(entry: CachedResponseEntry): void;
  delete(key: string): void;
  clear(): void;
}

const DEFAULT_CACHE_LS_KEY = 'parsa_ai_response_cache_v1';

export class MemoryResponseCacheAdapter implements ResponseCacheAdapter {
  public readonly name = 'memory';
  private readonly store = new Map<string, CachedResponseEntry>();
  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = maxEntries;
  }

  get(key: string): CachedResponseEntry | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return { ...entry };
  }

  set(entry: CachedResponseEntry): void {
    if (this.store.size >= this.maxEntries && !this.store.has(entry.key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(entry.key, { ...entry });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

export class LocalStorageResponseCacheAdapter implements ResponseCacheAdapter {
  public readonly name = 'localStorage';
  private readonly storageKey: string;
  private readonly maxEntries: number;

  constructor(storageKey = DEFAULT_CACHE_LS_KEY, maxEntries = 150) {
    this.storageKey = storageKey;
    this.maxEntries = maxEntries;
  }

  private readMap(): Record<string, CachedResponseEntry> {
    try {
      if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
        return {};
      }
      const raw = globalThis.localStorage.getItem(this.storageKey);
      return raw ? (JSON.parse(raw) as Record<string, CachedResponseEntry>) : {};
    } catch {
      return {};
    }
  }

  private writeMap(map: Record<string, CachedResponseEntry>): void {
    try {
      if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
        return;
      }
      globalThis.localStorage.setItem(this.storageKey, JSON.stringify(map));
    } catch {
      // Ignore quota exceeded
    }
  }

  get(key: string): CachedResponseEntry | null {
    const map = this.readMap();
    const hit = map[key];
    if (!hit) return null;
    if (Date.now() > hit.expiresAt) {
      delete map[key];
      this.writeMap(map);
      return null;
    }
    return hit;
  }

  set(entry: CachedResponseEntry): void {
    const map = this.readMap();
    const now = Date.now();
    for (const [k, v] of Object.entries(map)) {
      if (now > v.expiresAt) delete map[k];
    }
    const keys = Object.keys(map);
    if (keys.length >= this.maxEntries && !map[entry.key]) {
      keys.sort((a, b) => map[a].createdAt - map[b].createdAt);
      delete map[keys[0]];
    }
    map[entry.key] = entry;
    this.writeMap(map);
  }

  delete(key: string): void {
    const map = this.readMap();
    if (key in map) {
      delete map[key];
      this.writeMap(map);
    }
  }

  clear(): void {
    try {
      if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
        globalThis.localStorage.removeItem(this.storageKey);
      }
    } catch {
      // Ignore errors
    }
  }
}

export function createDefaultResponseCache(): ResponseCacheAdapter {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    return new LocalStorageResponseCacheAdapter();
  }
  return new MemoryResponseCacheAdapter();
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Safe Deterministic Math, Unit & Date Evaluator (NO eval / NO Function)
// ─────────────────────────────────────────────────────────────────────────────

type MathToken =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

const MATH_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  log: (x) => Math.log10(x),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  ln: (x) => Math.log(x),
  exp: (x) => Math.exp(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
  pow: (a, b) => Math.pow(a, b),
};

function tokenizeMath(expr: string): MathToken[] | null {
  if (expr.length === 0 || expr.length > 240) return null;
  const tokens: MathToken[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotSeen = false;
      while (i < expr.length && /[0-9._]/.test(expr[i])) {
        if (expr[i] === '.') {
          if (dotSeen) return null;
          dotSeen = true;
        }
        if (expr[i] !== '_') numStr += expr[i];
        i += 1;
      }
      if (i < expr.length && (expr[i] === 'e' || expr[i] === 'E')) {
        const next = expr[i + 1];
        if (next && /[0-9+-]/.test(next)) {
          numStr += expr[i];
          i += 1;
          if (expr[i] === '+' || expr[i] === '-') {
            numStr += expr[i];
            i += 1;
          }
          while (i < expr.length && /[0-9]/.test(expr[i])) {
            numStr += expr[i];
            i += 1;
          }
        }
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'number', value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '×') {
      tokens.push({ type: 'op', value: '*' });
      i += 1;
      continue;
    }
    if (ch === '÷') {
      tokens.push({ type: 'op', value: '/' });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens;
}

export function evaluateSafeMathExpression(rawExpression: string): number | null {
  const cleaned = rawExpression
    .trim()
    .replace(/^(?:calc(?:ulate)?|compute|eval(?:uate)?|=)\s+/i, '')
    .replace(/\*\*/g, '^')
    .replace(/^[=]+/, '')
    .replace(/[=?؟]+$/, '')
    .trim();

  if (!cleaned || !/[0-9]/.test(cleaned)) return null;
  // Require at least one operator or function call so bare numbers like "2026" aren't hijacked
  if (!/[+\-*/%^×÷()]/.test(cleaned)) return null;

  const tokens = tokenizeMath(cleaned);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  let depth = 0;
  const MAX_DEPTH = 32;

  const peek = (): MathToken | undefined => tokens[pos];
  const consume = (): MathToken | undefined => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseTerm();
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (true) {
      const tok = peek();
      if (
        tok?.type === 'op' &&
        (tok.value === '*' || tok.value === '/' || tok.value === '%')
      ) {
        consume();
        const right = parsePower();
        if (tok.value === '*') left *= right;
        else if (tok.value === '/') {
          if (right === 0) throw new Error('Division by zero');
          left /= right;
        } else {
          if (right === 0) throw new Error('Modulo by zero');
          left %= right;
        }
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    const tok = peek();
    if (tok?.type === 'op' && tok.value === '^') {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  };

  const parseUnary = (): number => {
    const tok = peek();
    if (tok?.type === 'op' && tok.value === '+') {
      consume();
      return parseUnary();
    }
    if (tok?.type === 'op' && tok.value === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (++depth > MAX_DEPTH) throw new Error('Expression nesting limit exceeded');
    try {
      const tok = consume();
      if (!tok) throw new Error('Unexpected end of expression');

      if (tok.type === 'number') return tok.value;

      if (tok.type === 'ident') {
        if (tok.value in MATH_CONSTANTS) {
          return MATH_CONSTANTS[tok.value];
        }
        const fn = MATH_FUNCTIONS[tok.value];
        if (!fn) throw new Error(`Unknown identifier: ${tok.value}`);
        const lp = consume();
        if (lp?.type !== 'lparen') {
          throw new Error(`Expected '(' after ${tok.value}`);
        }
        const args: number[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        const rp = consume();
        if (rp?.type !== 'rparen') {
          throw new Error(`Expected ')' after arguments to ${tok.value}`);
        }
        if (args.length === 0) throw new Error('Function requires arguments');
        return fn(...args);
      }

      if (tok.type === 'lparen') {
        const inner = parseExpression();
        const rp = consume();
        if (rp?.type !== 'rparen') throw new Error("Expected ')'");
        return inner;
      }

      throw new Error('Unexpected token');
    } finally {
      depth -= 1;
    }
  };

  try {
    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) return null;
    return Number(result.toPrecision(12));
  } catch {
    return null;
  }
}

interface UnitTable {
  category: string;
  toBase: Record<string, number>;
}

const LINEAR_UNIT_TABLES: UnitTable[] = [
  {
    category: 'length',
    toBase: {
      mm: 0.001,
      cm: 0.01,
      m: 1,
      km: 1000,
      in: 0.0254,
      inch: 0.0254,
      inches: 0.0254,
      ft: 0.3048,
      foot: 0.3048,
      feet: 0.3048,
      yd: 0.9144,
      mi: 1609.344,
      mile: 1609.344,
      miles: 1609.344,
    },
  },
  {
    category: 'mass',
    toBase: {
      mg: 0.001,
      g: 1,
      kg: 1000,
      t: 1_000_000,
      oz: 28.349523125,
      lb: 453.59237,
      lbs: 453.59237,
    },
  },
  {
    category: 'data',
    toBase: {
      b: 1,
      byte: 1,
      bytes: 1,
      kb: 1024,
      mb: 1024 ** 2,
      gb: 1024 ** 3,
      tb: 1024 ** 4,
    },
  },
  {
    category: 'time',
    toBase: {
      ms: 0.001,
      s: 1,
      sec: 1,
      seconds: 1,
      min: 60,
      minute: 60,
      minutes: 60,
      h: 3600,
      hr: 3600,
      hour: 3600,
      hours: 3600,
      d: 86400,
      day: 86400,
      days: 86400,
    },
  },
  {
    category: 'speed',
    toBase: {
      'm/s': 1,
      'km/h': 1 / 3.6,
      kph: 1 / 3.6,
      mph: 0.44704,
      knot: 0.514444,
      knots: 0.514444,
    },
  },
];

export function evaluateUnitConversion(
  prompt: string
): { value: number; from: string; to: string; formatted: string } | null {
  const match = prompt
    .trim()
    .match(
      /^(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*([a-zA-Z°/]+)\s+(?:to|in|->|=>)\s+([a-zA-Z°/]+)\s*[?؟]?$/i
    );
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const fromRaw = match[2].toLowerCase().replace(/^°/, '');
  const toRaw = match[3].toLowerCase().replace(/^°/, '');

  // Temperature conversions
  const normTemp = (u: string): 'c' | 'f' | 'k' | null => {
    if (u === 'c' || u === 'celsius') return 'c';
    if (u === 'f' || u === 'fahrenheit') return 'f';
    if (u === 'k' || u === 'kelvin') return 'k';
    return null;
  };
  const tFrom = normTemp(fromRaw);
  const tTo = normTemp(toRaw);
  if (tFrom && tTo) {
    const celsius =
      tFrom === 'c'
        ? amount
        : tFrom === 'f'
          ? ((amount - 32) * 5) / 9
          : amount - 273.15;
    const converted =
      tTo === 'c'
        ? celsius
        : tTo === 'f'
          ? (celsius * 9) / 5 + 32
          : celsius + 273.15;
    const rounded = Number(converted.toFixed(4));
    return {
      value: rounded,
      from: match[2],
      to: match[3],
      formatted: `${amount} ${match[2]} = **${rounded} ${match[3]}**`,
    };
  }

  for (const table of LINEAR_UNIT_TABLES) {
    const fFactor = table.toBase[fromRaw];
    const tFactor = table.toBase[toRaw];
    if (fFactor !== undefined && tFactor !== undefined) {
      const converted = (amount * fFactor) / tFactor;
      const rounded = Number(converted.toPrecision(8));
      return {
        value: rounded,
        from: match[2],
        to: match[3],
        formatted: `${amount} ${match[2]} = **${rounded} ${match[3]}**`,
      };
    }
  }
  return null;
}

export function evaluateDeterministicDateQuery(
  prompt: string,
  now = new Date()
): string | null {
  const trimmed = prompt.trim();

  // Exact date difference: "days between 2026-01-01 and 2026-12-31"
  const diffMatch = trimmed.match(
    /^(?:days\s+between|date\s+diff(?:erence)?)\s+(\d{4}-\d{2}-\d{2})\s+(?:and|to|-)\s+(\d{4}-\d{2}-\d{2})\s*[?؟]?$/i
  );
  if (diffMatch) {
    const d1 = Date.parse(`${diffMatch[1]}T00:00:00Z`);
    const d2 = Date.parse(`${diffMatch[2]}T00:00:00Z`);
    if (Number.isFinite(d1) && Number.isFinite(d2)) {
      const days = Math.round(Math.abs(d2 - d1) / 86_400_000);
      return `Difference between **${diffMatch[1]}** and **${diffMatch[2]}**: **${days} days** (${(days / 7).toFixed(2)} weeks).`;
    }
  }

  if (
    /^(?:what(?:'s| is)\s+(?:today'?s\s+date|the\s+date|the\s+current\s+time)|current\s+(?:date|time|utc\s+time)|امروز\s+چه\s+تاریخی\s+است|تاریخ\s+امروز|ساعت\s+چنده)\s*[?؟]?$/i.test(
      trimmed
    )
  ) {
    const iso = now.toISOString();
    const utcStr = now.toUTCString();
    let persianDate = '';
    try {
      persianDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        dateStyle: 'full',
        timeStyle: 'short',
        timeZone: 'Asia/Tehran',
      }).format(now);
    } catch {
      persianDate = utcStr;
    }
    const isFa = /[\u0600-\u06FF]/.test(trimmed);
    return isFa
      ? `**تاریخ و زمان فعلی:**\n- شمسی (تهران): ${persianDate}\n- میلادی (UTC): \`${utcStr}\`\n- ISO-8601: \`${iso}\``
      : `**Current Date & Time:**\n- UTC: \`${utcStr}\`\n- ISO-8601: \`${iso}\`\n- Persian Calendar (Tehran): ${persianDate}`;
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. JSON / YAML / CSV Formatter & Validator + Base64 / URL / Hash Utilities
// ─────────────────────────────────────────────────────────────────────────────

export interface FormatValidationResult {
  format: 'json' | 'csv' | 'yaml';
  valid: boolean;
  formatted: string;
  summary: string;
  error?: string;
}

export function formatAndValidateJson(raw: string): FormatValidationResult {
  try {
    const parsed = JSON.parse(raw);
    const formatted = JSON.stringify(parsed, null, 2);
    const kind = Array.isArray(parsed)
      ? `array (${parsed.length} items)`
      : parsed && typeof parsed === 'object'
        ? `object (${Object.keys(parsed as Record<string, unknown>).length} keys)`
        : typeof parsed;
    return {
      format: 'json',
      valid: true,
      formatted,
      summary: `Valid JSON ${kind}.`,
    };
  } catch (err) {
    return {
      format: 'json',
      valid: false,
      formatted: raw,
      summary: 'Invalid JSON syntax.',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"' && raw[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function formatAndValidateCsv(raw: string): FormatValidationResult {
  const rows = parseCsvRows(raw.trim());
  if (rows.length === 0) {
    return {
      format: 'csv',
      valid: false,
      formatted: '',
      summary: 'Empty CSV input.',
      error: 'No rows detected.',
    };
  }
  const colCount = rows[0].length;
  const inconsistent = rows.findIndex((r) => r.length !== colCount);
  const escapeCell = (c: string) =>
    /[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c;
  const formatted = rows.map((r) => r.map(escapeCell).join(',')).join('\n');

  if (inconsistent !== -1) {
    return {
      format: 'csv',
      valid: false,
      formatted,
      summary: `Row ${inconsistent + 1} has ${rows[inconsistent].length} columns (expected ${colCount}).`,
      error: `Inconsistent column count at row ${inconsistent + 1}.`,
    };
  }
  return {
    format: 'csv',
    valid: true,
    formatted,
    summary: `Valid CSV (${rows.length} rows × ${colCount} columns).`,
  };
}

export function formatAndValidateYaml(raw: string): FormatValidationResult {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const cleaned: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/\t/.test(line.match(/^[\t ]*/)?.[0] ?? '')) {
      return {
        format: 'yaml',
        valid: false,
        formatted: raw,
        summary: `Invalid YAML indentation on line ${i + 1}: tabs are not allowed.`,
        error: `Tab character in leading indentation at line ${i + 1}.`,
      };
    }
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed === '---' || trimmed === '...') {
      cleaned.push(line.trimEnd());
      continue;
    }
    if (!trimmed.startsWith('- ') && !trimmed.includes(':')) {
      return {
        format: 'yaml',
        valid: false,
        formatted: raw,
        summary: `Malformed YAML entry on line ${i + 1}: expected key: value or list item.`,
        error: `Missing ':' or '- ' on line ${i + 1}.`,
      };
    }
    cleaned.push(line.trimEnd());
  }
  return {
    format: 'yaml',
    valid: true,
    formatted: cleaned.join('\n').trim(),
    summary: `Valid YAML (${cleaned.filter((l) => l.trim() && !l.trim().startsWith('#')).length} entries).`,
  };
}

export function encodeBase64Utf8(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function decodeBase64Utf8(input: string): string {
  const normalized = input.trim().replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(normalized, 'base64').toString('utf8');
  }
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle !== 'undefined') {
    const data = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return fnv1aHex(input);
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Slash-Command Parser
// ─────────────────────────────────────────────────────────────────────────────

export type KnownSlashCommand =
  | 'crawl'
  | 'skills'
  | 'triage'
  | 'export'
  | 'mode'
  | 'model'
  | 'quota'
  | 'help'
  | 'clear'
  | 'reset'
  | 'format'
  | 'base64'
  | 'url'
  | 'hash'
  | 'calc';

export interface ParsedSlashCommand {
  command: KnownSlashCommand | string;
  rawArgs: string;
  positional: string[];
  flags: Record<string, string | boolean>;
  isKnown: boolean;
}

const KNOWN_SLASH_COMMANDS = new Set<string>([
  'crawl',
  'skills',
  'triage',
  'export',
  'mode',
  'model',
  'quota',
  'help',
  'clear',
  'reset',
  'format',
  'base64',
  'url',
  'hash',
  'calc',
]);

export function parseSlashCommand(prompt: string): ParsedSlashCommand | null {
  const trimmed = prompt.trim();
  if (!trimmed.startsWith('/')) return null;
  const match = trimmed.match(/^\/([a-zA-Z][a-zA-Z0-9_-]*)(?:\s+([\s\S]*))?$/);
  if (!match) return null;

  const command = match[1].toLowerCase();
  const rawArgs = (match[2] ?? '').trim();
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};

  if (rawArgs) {
    const tokenRegex = /--([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|(\S+)))?|"([^"]*)"|'([^']*)'|(\S+)/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRegex.exec(rawArgs)) !== null) {
      if (m[1]) {
        const val = m[2] ?? m[3] ?? m[4];
        flags[m[1]] = val !== undefined ? val : true;
      } else {
        positional.push(m[5] ?? m[6] ?? m[7] ?? '');
      }
    }
  }

  return {
    command,
    rawArgs,
    positional,
    flags,
    isKnown: KNOWN_SLASH_COMMANDS.has(command),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Fast Pre-Router & Language Detector
// ─────────────────────────────────────────────────────────────────────────────

export interface PreRouteAnalysis {
  language: 'fa' | 'en';
  direction: 'rtl' | 'ltr';
  persianRatio: number;
  urls: string[];
  hasUrls: boolean;
  hasCodeSignals: boolean;
  hasMathSignals: boolean;
  hasAcademicSignals: boolean;
  hasOptimizationSignals: boolean;
  complexityScore: number; // 0..100
  routeTier: 'lightweight' | 'standard' | 'heavy';
  skipHeavyRouter: boolean;
  estimatedInputTokens: number;
}

const URL_EXTRACT_REGEX = /\bhttps?:\/\/[^\s<>"'`)\]]+/gi;

export function analyzePromptPreRoute(
  prompt: string,
  options: { hasAttachments?: boolean; historyTurns?: number } = {}
): PreRouteAnalysis {
  const trimmed = prompt.trim();
  const persianChars = (
    trimmed.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []
  ).length;
  const latinChars = (trimmed.match(/[a-zA-Z]/g) || []).length;
  const alphaTotal = persianChars + latinChars;
  const persianRatio = alphaTotal > 0 ? persianChars / alphaTotal : 0;
  const language: 'fa' | 'en' = persianRatio >= 0.25 ? 'fa' : 'en';
  const direction: 'rtl' | 'ltr' = language === 'fa' ? 'rtl' : 'ltr';

  const urls = Array.from(new Set(trimmed.match(URL_EXTRACT_REGEX) ?? []));
  const hasUrls = urls.length > 0;

  const hasCodeSignals =
    /```|\b(function|class|interface|const|async|await|import|SELECT|FROM|WHERE|def\s+\w+|#include|docker|kubernetes|typescript|python|rust|c\+\+|pcb|stm32|esp32|firmware|verilog)\b/i.test(
      trimmed
    );
  const hasMathSignals =
    /\$\$|\\frac|\\sum|\\int|\b(theorem|proof|eigenvalue|derivative|integral|matrix|differential|linear\s+programming|convex|milp|stochastic)\b|[∑∫√≈≠≤≥∞]/i.test(
      trimmed
    );
  const hasAcademicSignals =
    /\b(ieee|acm|nature|arxiv|latex|bibtex|literature\s+review|methodology|abstract|citations?|peer[\s-]review|مقاله|پژوهش|لاتک)\b/i.test(
      trimmed
    );
  const hasOptimizationSignals =
    /\b(cuopt|vrp|routing|portfolio\s+optimization|pareto|multi-objective|milp|mixed[\s-]integer|بهینه‌سازی)\b/i.test(
      trimmed
    );

  let complexityScore = 10;
  if (trimmed.length > 160) complexityScore += 15;
  if (trimmed.length > 500) complexityScore += 15;
  if (trimmed.length > 1400) complexityScore += 15;
  if (hasCodeSignals) complexityScore += 22;
  if (hasMathSignals) complexityScore += 22;
  if (hasAcademicSignals) complexityScore += 25;
  if (hasOptimizationSignals) complexityScore += 25;
  if (hasUrls) complexityScore += 12;
  if (options.hasAttachments) complexityScore += 18;
  if ((options.historyTurns ?? 0) >= 6) complexityScore += 8;
  complexityScore = Math.min(100, complexityScore);

  const routeTier: 'lightweight' | 'standard' | 'heavy' =
    complexityScore < 30
      ? 'lightweight'
      : complexityScore < 65
        ? 'standard'
        : 'heavy';

  return {
    language,
    direction,
    persianRatio: Number(persianRatio.toFixed(3)),
    urls,
    hasUrls,
    hasCodeSignals,
    hasMathSignals,
    hasAcademicSignals,
    hasOptimizationSignals,
    complexityScore,
    routeTier,
    skipHeavyRouter: routeTier === 'lightweight',
    estimatedInputTokens: estimateTokenCount(trimmed),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Deterministic Security & Moderation (SSRF, Domains, PII, Keywords)
// ─────────────────────────────────────────────────────────────────────────────

function parseIpv4(host: string): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const out: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    out.push(n);
  }
  return [out[0], out[1], out[2], out[3]];
}

function isPrivateIpv4(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / AWS & GCP metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateOrBlockedHost(rawHost: string): boolean {
  const host = rawHost
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host === 'ip6-localhost' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }

  // Reject decimal/hex/octal obfuscated IP literals (e.g. 2130706433, 0x7f000001)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(host)) return true;

  const v4 = parseIpv4(host);
  if (v4) return isPrivateIpv4(v4);

  // IPv6 private/loopback/link-local/ULA/mapped-IPv4 checks
  if (host.includes(':')) {
    const cleanV6 = host.split('%')[0];
    if (cleanV6 === '::' || cleanV6 === '::1') return true;
    const mapped = cleanV6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) {
      const mappedV4 = parseIpv4(mapped[1]);
      return mappedV4 ? isPrivateIpv4(mappedV4) : true;
    }
    if (/^(?:fc|fd|fe[89ab]|ff)/i.test(cleanV6)) return true;
  }

  return false;
}

export interface UrlPolicyOptions {
  allowlistDomains?: string[];
  blocklistDomains?: string[];
}

export interface UrlValidationResult {
  allowed: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

function domainMatches(hostname: string, rule: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  const r = rule.trim().toLowerCase().replace(/^\*\./, '').replace(/\.$/, '');
  if (!r) return false;
  return h === r || h.endsWith(`.${r}`);
}

export function validateOutboundUrl(
  rawUrl: string,
  policy: UrlPolicyOptions = {}
): UrlValidationResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      allowed: false,
      reason: `Disallowed URL scheme "${parsed.protocol}". Only http/https are permitted.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      reason: 'Embedded credentials in URLs are blocked for security.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (isPrivateOrBlockedHost(hostname)) {
    return {
      allowed: false,
      hostname,
      reason: `SSRF guard blocked private, loopback, or metadata host "${hostname}".`,
    };
  }

  if (policy.blocklistDomains?.some((d) => domainMatches(hostname, d))) {
    return {
      allowed: false,
      hostname,
      reason: `Domain "${hostname}" is blocked by policy.`,
    };
  }

  if (
    policy.allowlistDomains &&
    policy.allowlistDomains.length > 0 &&
    !policy.allowlistDomains.some((d) => domainMatches(hostname, d))
  ) {
    return {
      allowed: false,
      hostname,
      reason: `Domain "${hostname}" is not on the configured allowlist.`,
    };
  }

  return {
    allowed: true,
    normalizedUrl: parsed.toString(),
    hostname,
  };
}

function passesLuhn(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export interface PiiRedactionResult {
  redactedText: string;
  redactionCount: number;
  detectedTypes: string[];
}

export function redactPiiDeterministic(text: string): PiiRedactionResult {
  let out = text;
  let count = 0;
  const types = new Set<string>();

  const replacePattern = (
    regex: RegExp,
    label: string,
    replacement: string
  ) => {
    out = out.replace(regex, () => {
      count += 1;
      types.add(label);
      return replacement;
    });
  };

  // API keys & secrets
  replacePattern(
    /\b(?:sk-[a-zA-Z0-9_-]{20,}|nvapi-[a-zA-Z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[a-zA-Z0-9]{20,}|or_[a-zA-Z0-9_-]{20,}|xox[baprs]-[a-zA-Z0-9-]{16,})\b/g,
    'api_key',
    '[REDACTED_API_KEY]'
  );

  // Emails
  replacePattern(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    'email',
    '[REDACTED_EMAIL]'
  );

  // Credit/debit cards (13-19 digits, Luhn verified)
  out = out.replace(/\b(?:\d[ -]*?){13,19}\b/g, (match) => {
    const digits = match.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && passesLuhn(digits)) {
      count += 1;
      types.add('card_number');
      return '[REDACTED_CARD]';
    }
    return match;
  });

  // US SSN
  replacePattern(/\b\d{3}-\d{2}-\d{4}\b/g, 'ssn', '[REDACTED_SSN]');

  // Iranian national ID (explicitly labelled or standard 10-digit pattern with label)
  replacePattern(
    /(?:کد\s*ملی|national\s*id|nid)\s*[:：#-]?\s*\d{10}\b/gi,
    'national_id',
    '[REDACTED_NATIONAL_ID]'
  );

  // Phone numbers (Iranian mobile +989/09 + general E.164/US)
  replacePattern(
    /(?:\+98|0098|0)9\d{9}\b|\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
    'phone',
    '[REDACTED_PHONE]'
  );

  return {
    redactedText: out,
    redactionCount: count,
    detectedTypes: Array.from(types),
  };
}

export interface ModerationCheckResult {
  allowed: boolean;
  matchedTerm?: string;
  reason?: string;
}

const DEFAULT_SEVERE_MODERATION_PATTERNS: RegExp[] = [
  /\b(?:build|make|create)\s+(?:a\s+)?(?:ransomware|keylogger|botnet|trojan)\b/i,
  /\b(?:how\s+to\s+hack\s+into|exploit\s+sql\s+injection\s+on)\s+https?:\/\//i,
];

export function checkKeywordModeration(
  text: string,
  blockedKeywords: string[] = []
): ModerationCheckResult {
  const lower = text.toLowerCase();
  for (const kw of blockedKeywords) {
    const clean = kw.trim().toLowerCase();
    if (clean && lower.includes(clean)) {
      return {
        allowed: false,
        matchedTerm: kw.trim(),
        reason: `Request blocked by content moderation policy ("${kw.trim()}").`,
      };
    }
  }
  for (const pattern of DEFAULT_SEVERE_MODERATION_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      return {
        allowed: false,
        matchedTerm: match[0],
        reason: 'Request blocked by deterministic safety filter.',
      };
    }
  }
  return { allowed: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// 7. JSON Auto-Repair & Schema Validator
// ─────────────────────────────────────────────────────────────────────────────

export type SimpleSchemaFieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'array'
  | 'object';

export interface SimpleJsonSchemaField {
  type: SimpleSchemaFieldType;
  required?: boolean;
  defaultValue?: unknown;
}

export type SimpleObjectSchema = Record<string, SimpleJsonSchemaField>;

export interface JsonRepairResult<T = unknown> {
  ok: boolean;
  repaired: boolean;
  data?: T;
  errors: string[];
}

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
// 8. Token-Budget Conversation History Pruner
// ─────────────────────────────────────────────────────────────────────────────

export interface ConversationMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
}

export interface PruneHistoryResult {
  messages: ConversationMessage[];
  droppedCount: number;
  estimatedTokens: number;
  savedTokens: number;
}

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
// 9. Deterministic File Exporters (MD, JSON, CSV, Excel XML, LaTeX, BibTeX, PDF/Word Templates)
// ─────────────────────────────────────────────────────────────────────────────

export interface DeterministicExportPayload {
  filename: string;
  mimeType: string;
  content: string;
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

export interface BibtexEntryInput {
  key: string;
  type?: 'article' | 'inproceedings' | 'book' | 'misc';
  title: string;
  author: string;
  year: string | number;
  venue?: string;
  url?: string;
  doi?: string;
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

export interface StructuredDocumentTemplatePayload {
  title: string;
  subtitle?: string;
  author: string;
  createdAt: string;
  formatHint: 'pdf' | 'docx';
  sections: Array<{ heading: string; paragraphs: string[] }>;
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

function slugifyFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'export';
}

// ─────────────────────────────────────────────────────────────────────────────
// 10. Unified Deterministic Pre-Processor Pipeline
// ─────────────────────────────────────────────────────────────────────────────

export interface DeterministicPipelineOptions {
  cacheScope?: string;
  cacheTtlMs?: number;
  bypassCache?: boolean;
  enableGreetingOffload?: boolean;
  redactPii?: boolean;
  urlPolicy?: UrlPolicyOptions;
  blockedKeywords?: string[];
  hasAttachments?: boolean;
  historyTurns?: number;
  cacheAdapter?: ResponseCacheAdapter;
  telemetryStore?: TokenTelemetryStore;
  quotaPreCheck?: (estimatedInputTokens: number) => {
    allowed: boolean;
    reason?: string;
    actionCta?: 'signin' | 'upgrade';
    resetAt?: string;
  };
}

export type DeterministicHandlerKind =
  | 'cache'
  | 'math'
  | 'unit_conversion'
  | 'date_time'
  | 'formatter'
  | 'encoding_hash'
  | 'slash_command'
  | 'greeting_help';

export interface DeterministicPipelineResult {
  handled: boolean;
  blocked: boolean;
  blockReason?: string;
  blockActionCta?: 'signin' | 'upgrade';
  blockResetAt?: string;
  handlerKind?: DeterministicHandlerKind;
  directResponse?: string;
  slashCommand?: ParsedSlashCommand;
  sanitizedPrompt: string;
  piiRedaction: PiiRedactionResult;
  preRoute: PreRouteAnalysis;
  validatedUrls: Array<{ url: string; result: UrlValidationResult }>;
  tokensSaved: number;
}

const SIMPLE_GREETING_EN =
  /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|who\s+are\s+you|help)\s*[!?.]*$/i;
const SIMPLE_GREETING_FA =
  /^(?:سلام|درود|خوبی|چطوری|صبح\s+بخیر|عصر\s+بخیر|شب\s+بخیر|کمک|راهنما)\s*[!؟.]*$/i;

export async function runDeterministicPreProcessor(
  rawPrompt: string,
  options: DeterministicPipelineOptions = {}
): Promise<DeterministicPipelineResult> {
  const telemetry = options.telemetryStore ?? tokenTelemetry;
  const cache = options.cacheAdapter ?? defaultResponseCache;
  const trimmed = rawPrompt.trim();

  // 1. Pre-route & language detection
  const preRoute = analyzePromptPreRoute(trimmed, {
    hasAttachments: options.hasAttachments,
    historyTurns: options.historyTurns,
  });

  // 2. PII Redaction (deterministic regex)
  const piiRedaction = options.redactPii
    ? redactPiiDeterministic(trimmed)
    : { redactedText: trimmed, redactionCount: 0, detectedTypes: [] };
  const sanitizedPrompt = piiRedaction.redactedText;

  // 3. Deterministic Security & Moderation
  const moderation = checkKeywordModeration(
    sanitizedPrompt,
    options.blockedKeywords ?? []
  );
  if (!moderation.allowed) {
    return {
      handled: true,
      blocked: true,
      blockReason: moderation.reason,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls: [],
      tokensSaved: preRoute.estimatedInputTokens,
    };
  }

  // Validate any URLs found in the prompt against SSRF + domain policy
  const validatedUrls = preRoute.urls.map((url) => ({
    url,
    result: validateOutboundUrl(url, options.urlPolicy),
  }));
  const blockedUrl = validatedUrls.find((u) => !u.result.allowed);
  if (blockedUrl) {
    return {
      handled: true,
      blocked: true,
      blockReason: blockedUrl.result.reason ?? 'Blocked URL detected.',
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: preRoute.estimatedInputTokens,
    };
  }

  // 4. Slash-command parsing
  const slashCommand = parseSlashCommand(sanitizedPrompt);
  if (slashCommand) {
    // Handle deterministic utility slash commands at zero token cost
    if (slashCommand.command === 'calc' && slashCommand.rawArgs) {
      const val = evaluateSafeMathExpression(slashCommand.rawArgs);
      if (val !== null) {
        const saved = preRoute.estimatedInputTokens + 80;
        telemetry.recordDeterministicOffloadSaving(saved);
        return {
          handled: true,
          blocked: false,
          handlerKind: 'math',
          slashCommand,
          directResponse: `\`${slashCommand.rawArgs}\` = **${val}**`,
          sanitizedPrompt,
          piiRedaction,
          preRoute,
          validatedUrls,
          tokensSaved: saved,
        };
      }
    }

    if (slashCommand.command === 'base64' && slashCommand.rawArgs) {
      const mode = slashCommand.positional[0]?.toLowerCase();
      const payload = slashCommand.rawArgs.replace(/^(?:encode|decode)\s+/i, '');
      try {
        const output =
          mode === 'decode'
            ? decodeBase64Utf8(payload)
            : encodeBase64Utf8(mode === 'encode' ? payload : slashCommand.rawArgs);
        const saved = preRoute.estimatedInputTokens + 90;
        telemetry.recordDeterministicOffloadSaving(saved);
        return {
          handled: true,
          blocked: false,
          handlerKind: 'encoding_hash',
          slashCommand,
          directResponse: `\`\`\`text\n${output}\n\`\`\``,
          sanitizedPrompt,
          piiRedaction,
          preRoute,
          validatedUrls,
          tokensSaved: saved,
        };
      } catch {
        return {
          handled: true,
          blocked: false,
          handlerKind: 'encoding_hash',
          slashCommand,
          directResponse: 'Invalid Base64 input.',
          sanitizedPrompt,
          piiRedaction,
          preRoute,
          validatedUrls,
          tokensSaved: preRoute.estimatedInputTokens,
        };
      }
    }

    if (slashCommand.command === 'url' && slashCommand.rawArgs) {
      const mode = slashCommand.positional[0]?.toLowerCase();
      const payload = slashCommand.rawArgs.replace(/^(?:encode|decode)\s+/i, '');
      const output =
        mode === 'decode'
          ? decodeURIComponent(payload)
          : encodeURIComponent(mode === 'encode' ? payload : slashCommand.rawArgs);
      const saved = preRoute.estimatedInputTokens + 70;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'encoding_hash',
        slashCommand,
        directResponse: `\`${output}\``,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    if (slashCommand.command === 'hash' && slashCommand.rawArgs) {
      const sha = await sha256Hex(slashCommand.rawArgs);
      const fnv = fnv1aHex(slashCommand.rawArgs);
      const saved = preRoute.estimatedInputTokens + 85;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'encoding_hash',
        slashCommand,
        directResponse: `- **SHA-256:** \`${sha}\`\n- **FNV-1a (32-bit):** \`${fnv}\``,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    if (slashCommand.command === 'format' && slashCommand.rawArgs) {
      const kind = slashCommand.positional[0]?.toLowerCase();
      const payload = slashCommand.rawArgs
        .replace(/^(?:json|csv|yaml)\s+/i, '')
        .trim();
      const res =
        kind === 'csv'
          ? formatAndValidateCsv(payload)
          : kind === 'yaml'
            ? formatAndValidateYaml(payload)
            : formatAndValidateJson(payload);
      const saved = preRoute.estimatedInputTokens + 120;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'formatter',
        slashCommand,
        directResponse: res.valid
          ? `${res.summary}\n\`\`\`${res.format}\n${res.formatted}\n\`\`\``
          : `${res.summary}${res.error ? ` (${res.error})` : ''}`,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    if (slashCommand.command === 'help') {
      const saved = preRoute.estimatedInputTokens + 140;
      telemetry.recordDeterministicOffloadSaving(saved);
      const msg =
        preRoute.language === 'fa'
          ? '**دستورهای سریع بدون مصرف توکن:**\n- `/calc <عبارت>` محاسبه ریاضی دقیق\n- `/format json|yaml|csv <داده>` فرمت و اعتبارسنجی\n- `/base64 encode|decode <متن>` کدگذاری Base64\n- `/url encode|decode <متن>` کدگذاری URL\n- `/hash <متن>` محاسبه SHA-256 و FNV-1a\n- `/crawl <url>`, `/skills`, `/triage`, `/export`, `/quota`'
          : '**Available Slash Commands:**\n- `/calc <expr>` — deterministic math evaluator\n- `/format json|yaml|csv <data>` — validate & pretty-print\n- `/base64 encode|decode <text>` — UTF-8 Base64 utility\n- `/url encode|decode <text>` — URL encoding utility\n- `/hash <text>` — SHA-256 & FNV-1a hashes\n- `/crawl <url>`, `/skills`, `/triage`, `/export`, `/quota`';
      return {
        handled: true,
        blocked: false,
        handlerKind: 'slash_command',
        slashCommand,
        directResponse: msg,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }

    // Non-utility slash commands (/crawl, /skills, /triage, etc.) pass structured parsed command downstream
    return {
      handled: false,
      blocked: false,
      slashCommand,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: 0,
    };
  }

  // 5. Response Cache Hit (zero tokens)
  if (!options.bypassCache && !options.hasAttachments) {
    const cacheKey = normalizePromptCacheKey(
      sanitizedPrompt,
      options.cacheScope ?? 'default'
    );
    const cached = cache.get(cacheKey);
    if (cached) {
      const saved =
        cached.estimatedTokens ||
        preRoute.estimatedInputTokens + estimateTokenCount(cached.response);
      telemetry.recordCacheSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'cache',
        directResponse: cached.response,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }
  }

  // 6. Direct Zero-Token Evaluators (Math, Units, Date/Time, Inline JSON)
  const mathResult = evaluateSafeMathExpression(sanitizedPrompt);
  if (mathResult !== null) {
    const saved = preRoute.estimatedInputTokens + 80;
    telemetry.recordDeterministicOffloadSaving(saved);
    return {
      handled: true,
      blocked: false,
      handlerKind: 'math',
      directResponse: `**${mathResult}**`,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: saved,
    };
  }

  const unitResult = evaluateUnitConversion(sanitizedPrompt);
  if (unitResult !== null) {
    const saved = preRoute.estimatedInputTokens + 90;
    telemetry.recordDeterministicOffloadSaving(saved);
    return {
      handled: true,
      blocked: false,
      handlerKind: 'unit_conversion',
      directResponse: unitResult.formatted,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: saved,
    };
  }

  const dateResult = evaluateDeterministicDateQuery(sanitizedPrompt);
  if (dateResult !== null) {
    const saved = preRoute.estimatedInputTokens + 90;
    telemetry.recordDeterministicOffloadSaving(saved);
    return {
      handled: true,
      blocked: false,
      handlerKind: 'date_time',
      directResponse: dateResult,
      sanitizedPrompt,
      piiRedaction,
      preRoute,
      validatedUrls,
      tokensSaved: saved,
    };
  }

  // Optional admin-toggled simple greeting/help handler
  if (options.enableGreetingOffload) {
    if (SIMPLE_GREETING_FA.test(sanitizedPrompt)) {
      const saved = preRoute.estimatedInputTokens + 110;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'greeting_help',
        directResponse:
          'سلام! من دستیار هوش مصنوعی پارسا هستم. می‌توانید سوال فنی، کدنویسی، پژوهش، تحلیل سند یا دستور `/help` را بپرسید.',
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }
    if (SIMPLE_GREETING_EN.test(sanitizedPrompt)) {
      const saved = preRoute.estimatedInputTokens + 110;
      telemetry.recordDeterministicOffloadSaving(saved);
      return {
        handled: true,
        blocked: false,
        handlerKind: 'greeting_help',
        directResponse:
          "Hello! I'm Parsa's AI Assistant. Ask anything about engineering, code, research, or type `/help` to view zero-token commands.",
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: saved,
      };
    }
  }

  // 7. Quota Pre-Check before calling any LLM
  if (options.quotaPreCheck) {
    const quotaCheck = options.quotaPreCheck(preRoute.estimatedInputTokens);
    if (!quotaCheck.allowed) {
      return {
        handled: true,
        blocked: true,
        blockReason: quotaCheck.reason ?? 'Quota limit reached.',
        blockActionCta: quotaCheck.actionCta,
        blockResetAt: quotaCheck.resetAt,
        sanitizedPrompt,
        piiRedaction,
        preRoute,
        validatedUrls,
        tokensSaved: preRoute.estimatedInputTokens,
      };
    }
  }

  return {
    handled: false,
    blocked: false,
    sanitizedPrompt,
    piiRedaction,
    preRoute,
    validatedUrls,
    tokensSaved: 0,
  };
}

export const defaultResponseCache: ResponseCacheAdapter =
  createDefaultResponseCache();

export function cacheDeterministicResponse(input: {
  prompt: string;
  response: string;
  modelId: string;
  scope?: string;
  ttlMs?: number;
  cacheAdapter?: ResponseCacheAdapter;
}): void {
  const cache = input.cacheAdapter ?? defaultResponseCache;
  const ttlMs = Math.max(5_000, input.ttlMs ?? 15 * 60_000);
  const key = normalizePromptCacheKey(input.prompt, input.scope ?? 'default');
  const now = Date.now();
  cache.set({
    key,
    response: input.response,
    modelId: input.modelId,
    createdAt: now,
    expiresAt: now + ttlMs,
    estimatedTokens:
      estimateTokenCount(input.prompt) + estimateTokenCount(input.response),
  });
}
