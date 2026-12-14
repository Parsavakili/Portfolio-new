/**
 * Pure FLAC metadata header inspector and virtual byte-range mapper.
 *
 * Why this exists:
 * Chromium's FFmpegDemuxer probes roughly the first 64-128 KB of an `audio/flac`
 * HTTP stream before giving up with `DEMUXER_ERROR_COULD_NOT_OPEN`. Real-world
 * FLAC files frequently embed high-resolution album cover art (PICTURE block,
 * 150 KB - 4 MB) before the first audio frame, causing native `<audio>` playback
 * to fail in Chrome/Edge/Android even though the audio frames are valid.
 *
 * When a FLAC file's metadata exceeds 64 KB, we expose a lossless virtual stream:
 *   - Virtual bytes [0 .. 41]  : original `fLaC` + 38-byte STREAMINFO (isLast=1)
 *   - Virtual bytes [42 .. N-1]: original audio frames starting at `audioDataStart`
 *
 * Zero re-encoding, zero disk storage, and full HTTP 206 byte-range seeking.
 */

export const FLAC_COMPACT_HEADER_BYTES = 42;
export const FLAC_PROBESIZE_THRESHOLD = 65_536;

export interface FlacVirtualLayout {
  compactHeader: Uint8Array;
  audioDataStart: number;
  rawTotalSize: number;
  virtualTotalSize: number;
}

export type FlacInspectionResult =
  | { status: 'passthrough' }
  | { status: 'compact'; layout: FlacVirtualLayout }
  | {
      status: 'need-more';
      compactHeader: Uint8Array;
      nextBlockOffset: number;
    };

export interface ParsedByteRange {
  start: number;
  end: number;
  isPartial: boolean;
}

export interface VirtualFlacSlicePlan {
  statusCode: 200 | 206;
  headerSlice: Uint8Array | null;
  upstreamRange: { start: number; end: number } | null;
  contentLength: number;
  contentRange: string | null;
}

/**
 * Reads a 4-byte FLAC metadata block header at `offset` within `buf`.
 */
export function readFlacBlockHeader(
  buf: Uint8Array,
  offset: number
): { isLast: boolean; blockType: number; length: number } | null {
  if (offset < 0 || offset + 4 > buf.length) return null;
  const first = buf[offset];
  const isLast = (first & 0x80) !== 0;
  const blockType = first & 0x7f;
  // Block type 127 is explicitly forbidden by the FLAC spec
  if (blockType === 127) return null;
  const length = (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3];
  return { isLast, blockType, length };
}

/**
 * Builds the compact 42-byte FLAC header (`fLaC` + STREAMINFO with isLast bit set).
 */
export function buildCompactFlacHeader(prefix: Uint8Array): Uint8Array | null {
  if (prefix.length < FLAC_COMPACT_HEADER_BYTES) return null;
  // Check "fLaC" magic
  if (
    prefix[0] !== 0x66 ||
    prefix[1] !== 0x4c ||
    prefix[2] !== 0x61 ||
    prefix[3] !== 0x43
  ) {
    return null;
  }
  const streamInfo = readFlacBlockHeader(prefix, 4);
  if (!streamInfo || streamInfo.blockType !== 0 || streamInfo.length !== 34) {
    return null;
  }
  const compact = new Uint8Array(FLAC_COMPACT_HEADER_BYTES);
  compact.set(prefix.subarray(0, FLAC_COMPACT_HEADER_BYTES), 0);
  compact[4] = compact[4] | 0x80; // Mark STREAMINFO as last metadata block
  return compact;
}

/**
 * Inspects the initial bytes of a FLAC file and determines whether it needs
 * compact virtual-stream header mapping for browser playback.
 */
export function inspectFlacPrefix(
  prefix: Uint8Array,
  rawTotalSize: number
): FlacInspectionResult {
  if (!Number.isFinite(rawTotalSize) || rawTotalSize <= FLAC_PROBESIZE_THRESHOLD) {
    return { status: 'passthrough' };
  }
  const compactHeader = buildCompactFlacHeader(prefix);
  if (!compactHeader) return { status: 'passthrough' };

  let offset = 4;
  for (let steps = 0; steps < 64; steps += 1) {
    if (offset + 4 > prefix.length) {
      return {
        status: 'need-more',
        compactHeader,
        nextBlockOffset: offset,
      };
    }
    const hdr = readFlacBlockHeader(prefix, offset);
    if (!hdr) return { status: 'passthrough' };
    const nextOffset = offset + 4 + hdr.length;
    if (nextOffset > rawTotalSize) return { status: 'passthrough' };
    if (hdr.isLast) {
      if (nextOffset <= FLAC_PROBESIZE_THRESHOLD) {
        return { status: 'passthrough' };
      }
      const audioBytes = rawTotalSize - nextOffset;
      if (audioBytes <= 0) return { status: 'passthrough' };
      return {
        status: 'compact',
        layout: {
          compactHeader,
          audioDataStart: nextOffset,
          rawTotalSize,
          virtualTotalSize: FLAC_COMPACT_HEADER_BYTES + audioBytes,
        },
      };
    }
    offset = nextOffset;
  }

  return { status: 'passthrough' };
}

/**
 * Parses a single HTTP `Range: bytes=...` header against `totalSize`.
 */
export function parseHttpByteRange(
  rangeHeader: string | undefined,
  totalSize: number
): ParsedByteRange | null {
  if (!Number.isFinite(totalSize) || totalSize <= 0) return null;
  if (!rangeHeader || !rangeHeader.trim()) {
    return { start: 0, end: totalSize - 1, isPartial: false };
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return null;

  let start: number;
  let end: number;
  if (!startStr && endStr) {
    // Suffix range: bytes=-500
    const suffix = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(startStr, 10);
    end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0) {
      return null;
    }
    if (start >= totalSize) return null;
    end = Math.min(end, totalSize - 1);
    if (end < start) return null;
  }

  return { start, end, isPartial: true };
}

/**
 * Translates a requested virtual byte range into an optional compact header
 * slice plus an optional upstream Google Drive byte range.
 */
export function planVirtualFlacSlice(
  layout: FlacVirtualLayout,
  range: ParsedByteRange
): VirtualFlacSlicePlan {
  const headerLen = layout.compactHeader.length;
  let headerSlice: Uint8Array | null = null;
  let upstreamRange: { start: number; end: number } | null = null;

  if (range.start < headerLen) {
    const headerEndExclusive = Math.min(headerLen, range.end + 1);
    headerSlice = layout.compactHeader.subarray(range.start, headerEndExclusive);
  }

  if (range.end >= headerLen) {
    const audioStartOffset = Math.max(0, range.start - headerLen);
    const audioEndOffset = range.end - headerLen;
    upstreamRange = {
      start: layout.audioDataStart + audioStartOffset,
      end: layout.audioDataStart + audioEndOffset,
    };
  }

  const contentLength = range.end - range.start + 1;
  return {
    statusCode: range.isPartial ? 206 : 200,
    headerSlice,
    upstreamRange,
    contentLength,
    contentRange: range.isPartial
      ? `bytes ${range.start}-${range.end}/${layout.virtualTotalSize}`
      : null,
  };
}

const EXT_TO_MEDIA_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  weba: 'audio/webm',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
};

function mimeFromFilenameOrUrl(input: string | null | undefined): string | null {
  if (!input) return null;
  let decoded = input;
  try {
    decoded = decodeURIComponent(input.replace(/\+/g, ' '));
  } catch {
    decoded = input;
  }
  const matches = decoded.matchAll(/\.([a-z0-9]{2,5})(?=["';&\s?#]|$)/gi);
  let matchedMime: string | null = null;
  for (const m of matches) {
    const ext = m[1]?.toLowerCase();
    if (ext && EXT_TO_MEDIA_MIME[ext]) {
      matchedMime = EXT_TO_MEDIA_MIME[ext];
    }
  }
  return matchedMime;
}

/**
 * Resolves a browser-playable audio/video Content-Type when an upstream download
 * endpoint (such as a PHP download script) responds with `application/octet-stream`
 * or `binary/octet-stream` and `Content-Disposition: attachment`.
 * Returns `null` if the response is HTML, script, or non-media.
 */
export function inferStreamMediaContentType(input: {
  upstreamContentType: string | null | undefined;
  contentDisposition?: string | null;
  url?: string | null;
}): string | null {
  const raw = (input.upstreamContentType || '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  if (
    raw === 'text/html' ||
    raw === 'application/xhtml+xml' ||
    raw === 'application/json' ||
    raw === 'text/javascript' ||
    raw === 'application/javascript' ||
    raw === 'image/svg+xml'
  ) {
    return null;
  }

  if (raw.startsWith('audio/') || raw.startsWith('video/')) {
    return raw;
  }
  if (raw === 'application/ogg') {
    return 'audio/ogg';
  }

  if (
    !raw ||
    raw === 'application/octet-stream' ||
    raw === 'binary/octet-stream' ||
    raw === 'application/force-download' ||
    raw === 'application/download'
  ) {
    const fromDisp = mimeFromFilenameOrUrl(input.contentDisposition);
    if (fromDisp) return fromDisp;
    const fromUrl = mimeFromFilenameOrUrl(input.url);
    if (fromUrl) return fromUrl;
    return 'application/octet-stream';
  }

  return null;
}

export function parseContentDispositionFilename(
  header: string | null | undefined
): string | null {
  if (!header) return null;
  const starMatch = /filename\*\s*=\s*(?:utf-8''|UTF-8'')([^;\r\n]+)/i.exec(header);
  if (starMatch?.[1]) {
    try {
      return decodeURIComponent(starMatch[1].replace(/^["']|["']$/g, '').trim()).slice(0, 180) || null;
    } catch {
      return starMatch[1].trim().slice(0, 180) || null;
    }
  }
  const plainMatch = /filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;\r\n]+)/i.exec(header);
  const rawName = (plainMatch?.[1] || plainMatch?.[2] || '').trim().replace(/^["']|["']$/g, '');
  if (!rawName) return null;
  try {
    return decodeURIComponent(rawName).slice(0, 180) || null;
  } catch {
    return rawName.slice(0, 180) || null;
  }
}

export function detectMediaFromBytes(
  bytes: Uint8Array
): { kind: 'audio' | 'video' | 'image' | 'document'; mimeType: string } | null {
  if (!bytes || bytes.length < 4) return null;

  // ID3v2 tag (MP3) or raw MPEG frame sync (FF FB / FF F3 / FF F2 / FF E3)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x06) !== 0x00)
  ) {
    return { kind: 'audio', mimeType: 'audio/mpeg' };
  }
  // FLAC: "fLaC"
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
    return { kind: 'audio', mimeType: 'audio/flac' };
  }
  // Ogg: "OggS"
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return { kind: 'audio', mimeType: 'audio/ogg' };
  }
  // RIFF WAVE vs WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46
  ) {
    const tag = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (tag === 'WAVE') return { kind: 'audio', mimeType: 'audio/wav' };
    if (tag === 'WEBP') return { kind: 'image', mimeType: 'image/webp' };
  }
  // ISO BMFF (MP4 / M4A / MOV) -> "ftyp" at offset 4
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    if (brand.startsWith('m4a') || brand === 'm4b ') {
      return { kind: 'audio', mimeType: 'audio/mp4' };
    }
    return { kind: 'video', mimeType: 'video/mp4' };
  }
  // WebM / Matroska EBML header
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { kind: 'video', mimeType: 'video/webm' };
  }
  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { kind: 'image', mimeType: 'image/png' };
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { kind: 'image', mimeType: 'image/jpeg' };
  }
  // GIF
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { kind: 'image', mimeType: 'image/gif' };
  }
  // PDF
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return { kind: 'document', mimeType: 'application/pdf' };
  }
  return null;
}

export function resolveMediaProbeInfo(input: {
  upstreamContentType?: string | null;
  contentDisposition?: string | null;
  url?: string | null;
  bytes?: Uint8Array | null;
}): {
  kind: 'audio' | 'video' | 'image' | 'document' | 'link';
  mimeType: string;
  filename: string | null;
} {
  const filename = parseContentDispositionFilename(input.contentDisposition);
  const rawCt = (input.upstreamContentType || '').split(';')[0].trim().toLowerCase();
  const isHtml = rawCt === 'text/html' || rawCt === 'application/xhtml+xml';
  if (isHtml) {
    return { kind: 'link', mimeType: rawCt, filename };
  }

  const fromHeader = inferStreamMediaContentType({
    upstreamContentType: rawCt,
    contentDisposition: input.contentDisposition,
    url: input.url,
  });

  if (fromHeader && fromHeader !== 'application/octet-stream') {
    const kind = fromHeader.startsWith('audio/')
      ? 'audio'
      : fromHeader.startsWith('video/')
        ? 'video'
        : fromHeader.startsWith('image/')
          ? 'image'
          : 'document';
    return { kind, mimeType: fromHeader, filename };
  }

  if (rawCt.startsWith('image/')) {
    return { kind: 'image', mimeType: rawCt, filename };
  }
  if (rawCt === 'application/pdf') {
    return { kind: 'document', mimeType: rawCt, filename };
  }

  if (input.bytes && input.bytes.length >= 4) {
    const sniffed = detectMediaFromBytes(input.bytes);
    if (sniffed) {
      return { kind: sniffed.kind, mimeType: sniffed.mimeType, filename };
    }
  }

  if (filename) {
    const inferredMime = mimeFromFilenameOrUrl(filename);
    if (inferredMime) {
      const kind = inferredMime.startsWith('audio/')
        ? 'audio'
        : inferredMime.startsWith('video/')
          ? 'video'
          : 'document';
      return { kind, mimeType: inferredMime, filename };
    }
  }

  return {
    kind: rawCt.includes('pdf') || rawCt.includes('document') ? 'document' : 'link',
    mimeType: rawCt || 'application/octet-stream',
    filename,
  };
}


