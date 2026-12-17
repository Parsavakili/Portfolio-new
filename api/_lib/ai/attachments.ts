const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_TEXT_MIME_TYPES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/html',
  'text/css',
  'text/xml',
  'text/javascript',
  'text/x-python',
  'text/x-c',
  'text/x-c++',
  'application/json',
  'application/xml',
  'application/javascript',
  'application/x-javascript',
  'application/typescript',
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
]);

const MAX_CHAT_ATTACHMENTS = 3;
const MAX_SINGLE_IMAGE_BYTES = 2.2 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 2.8 * 1024 * 1024;
const MAX_SINGLE_TEXT_CHARS = 24_000;
const MAX_TOTAL_TEXT_CHARS = 36_000;
const MAX_VOICE_AUDIO_BYTES = 1.6 * 1024 * 1024;
const MAX_VOICE_DURATION_SEC = 65;

export interface ParsedVoiceAudioInput {
  base64Data: string;
  mimeType: string;
  durationSec: number;
  byteLength: number;
}

export function parseChatAudioInput(raw: unknown): {
  audioInput?: ParsedVoiceAudioInput;
  error?: string;
  code?: string;
} {
  if (raw === undefined || raw === null) {
    return {};
  }
  if (typeof raw !== 'object') {
    return { error: 'Invalid audio payload.', code: 'INVALID_AUDIO' };
  }
  const rec = raw as Record<string, unknown>;
  const rawMime = typeof rec.mimeType === 'string' ? rec.mimeType.trim() : 'audio/webm';
  const baseMime = rawMime.split(';')[0].trim().toLowerCase() || 'audio/webm';
  if (!ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
    return {
      error: 'Unsupported audio format. Allowed: WEBM, MP4, OGG, MP3, WAV, AAC.',
      code: 'UNSUPPORTED_AUDIO_TYPE',
    };
  }
  const rawData = typeof rec.base64Data === 'string' ? rec.base64Data.trim() : '';
  const stripped = rawData
    .replace(/^data:audio\/[a-z0-9.+-]+(?:;[^;,]+)*;base64,/i, '')
    .replace(/\s+/g, '');
  if (!stripped || stripped.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    return { error: 'Invalid base64 audio payload.', code: 'INVALID_AUDIO_DATA' };
  }
  const padding = stripped.endsWith('==') ? 2 : stripped.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((stripped.length * 3) / 4) - padding;
  if (byteLength <= 0 || byteLength > MAX_VOICE_AUDIO_BYTES) {
    return {
      error: 'Voice message exceeds the 1.6 MB / 60-second upload limit.',
      code: 'AUDIO_TOO_LARGE',
    };
  }
  const rawDuration =
    typeof rec.durationSec === 'number' && Number.isFinite(rec.durationSec)
      ? Math.max(0, Math.min(MAX_VOICE_DURATION_SEC, Math.round(rec.durationSec)))
      : 0;
  return {
    audioInput: {
      base64Data: stripped,
      mimeType: baseMime,
      durationSec: rawDuration,
      byteLength,
    },
  };
}

export interface ParsedImageAttachment {
  kind: 'image';
  name: string;
  mimeType: string;
  base64Data: string;
  byteLength: number;
}

export interface ParsedTextAttachment {
  kind: 'text';
  name: string;
  mimeType: string;
  textContent: string;
  truncated: boolean;
}

export type ParsedChatAttachment = ParsedImageAttachment | ParsedTextAttachment;

function sanitizeAttachmentFilename(raw: unknown, fallback: string): string {
  const base = typeof raw === 'string' ? raw : '';
  const cleaned = base
    .replace(/[/\\<>:"|?*\u0000-\u001F\u007F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned || fallback;
}

export function parseChatAttachments(raw: unknown): {
  attachments: ParsedChatAttachment[];
  error?: string;
  code?: string;
} {
  if (raw === undefined || raw === null) {
    return { attachments: [] };
  }
  if (!Array.isArray(raw)) {
    return {
      attachments: [],
      error: 'Invalid attachments payload.',
      code: 'INVALID_ATTACHMENT',
    };
  }
  if (raw.length > MAX_CHAT_ATTACHMENTS) {
    return {
      attachments: [],
      error: `At most ${MAX_CHAT_ATTACHMENTS} attachments are allowed per message.`,
      code: 'TOO_MANY_ATTACHMENTS',
    };
  }

  const out: ParsedChatAttachment[] = [];
  let totalImageBytes = 0;
  let totalTextChars = 0;

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') {
      return {
        attachments: [],
        error: 'Malformed attachment object.',
        code: 'INVALID_ATTACHMENT',
      };
    }
    const rec = item as Record<string, unknown>;
    const kind = rec.kind === 'image' ? 'image' : rec.kind === 'text' ? 'text' : null;
    if (!kind) {
      return {
        attachments: [],
        error: 'Unsupported attachment type. Only images and text files are allowed.',
        code: 'INVALID_ATTACHMENT',
      };
    }

    if (kind === 'image') {
      const mimeType = typeof rec.mimeType === 'string' ? rec.mimeType.trim().toLowerCase() : '';
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
        return {
          attachments: [],
          error: 'Unsupported image format. Allowed: PNG, JPEG, WEBP, GIF.',
          code: 'UNSUPPORTED_IMAGE_TYPE',
        };
      }
      const rawData = typeof rec.data === 'string' ? rec.data.trim() : '';
      const stripped = rawData.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').replace(/\s+/g, '');
      if (!stripped || stripped.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
        return {
          attachments: [],
          error: 'Invalid base64 image payload.',
          code: 'INVALID_IMAGE_DATA',
        };
      }
      const padding = stripped.endsWith('==') ? 2 : stripped.endsWith('=') ? 1 : 0;
      const byteLength = Math.floor((stripped.length * 3) / 4) - padding;
      if (byteLength <= 0 || byteLength > MAX_SINGLE_IMAGE_BYTES) {
        return {
          attachments: [],
          error: 'Image exceeds the 2.2 MB upload size limit.',
          code: 'ATTACHMENT_TOO_LARGE',
        };
      }
      totalImageBytes += byteLength;
      if (totalImageBytes > MAX_TOTAL_IMAGE_BYTES) {
        return {
          attachments: [],
          error: 'Combined image uploads exceed the 2.8 MB request limit.',
          code: 'ATTACHMENT_TOO_LARGE',
        };
      }
      out.push({
        kind: 'image',
        name: sanitizeAttachmentFilename(rec.name, `image-${i + 1}`),
        mimeType,
        base64Data: stripped,
        byteLength,
      });
    } else {
      const rawMime = typeof rec.mimeType === 'string' ? rec.mimeType.trim().toLowerCase() : 'text/plain';
      const mimeType =
        rawMime.startsWith('text/') || ALLOWED_TEXT_MIME_TYPES.has(rawMime)
          ? rawMime
          : 'text/plain';
      if (typeof rec.textContent !== 'string') {
        return {
          attachments: [],
          error: 'Text attachment content must be a valid string.',
          code: 'INVALID_TEXT_ATTACHMENT',
        };
      }
      const cleanedText = rec.textContent
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .replace(/\r\n?/g, '\n');
      if (!cleanedText.trim()) {
        return {
          attachments: [],
          error: 'Attached text file is empty.',
          code: 'EMPTY_TEXT_ATTACHMENT',
        };
      }
      const remainingChars = Math.max(0, MAX_TOTAL_TEXT_CHARS - totalTextChars);
      const limit = Math.min(MAX_SINGLE_TEXT_CHARS, remainingChars);
      if (limit <= 0) {
        return {
          attachments: [],
          error: 'Combined text file content exceeds the size limit.',
          code: 'ATTACHMENT_TOO_LARGE',
        };
      }
      const truncated = cleanedText.length > limit;
      const sliced = truncated ? cleanedText.slice(0, limit) : cleanedText;
      totalTextChars += sliced.length;
      out.push({
        kind: 'text',
        name: sanitizeAttachmentFilename(rec.name, `document-${i + 1}.txt`),
        mimeType,
        textContent: sliced,
        truncated,
      });
    }
  }

  return { attachments: out };
}

export function buildAttachmentContextSummary(attachments: ParsedChatAttachment[]): string {
  if (attachments.length === 0) return '';
  return attachments
    .map((att) => {
      if (att.kind === 'image') {
        return `- Attached Image: "${att.name}" (${att.mimeType}, ${Math.round(att.byteLength / 1024)} KB)`;
      }
      const snippet = att.textContent.slice(0, 260).replace(/\s+/g, ' ').trim();
      return `- Attached Text File: "${att.name}" (${att.textContent.length} chars) — preview: "${snippet}${att.textContent.length > 260 ? '…' : ''}"`;
    })
    .join('\n');
}
