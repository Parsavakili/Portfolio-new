import type {
  FormatValidationResult,
  ParsedSlashCommand,
} from './types';

// ─────────────────────────────────────────────────────────────────────────────
// JSON / YAML / CSV Formatter & Validator + Base64 / URL / Hash Utilities
// ─────────────────────────────────────────────────────────────────────────────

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
// Slash-Command Parser
// ─────────────────────────────────────────────────────────────────────────────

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
