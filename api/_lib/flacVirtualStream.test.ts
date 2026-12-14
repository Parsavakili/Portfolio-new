import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAC_COMPACT_HEADER_BYTES,
  detectMediaFromBytes,
  inferStreamMediaContentType,
  inspectFlacPrefix,
  parseContentDispositionFilename,
  parseHttpByteRange,
  planVirtualFlacSlice,
  readFlacBlockHeader,
  resolveMediaProbeInfo,
} from './flacVirtualStream.ts';

function makeBlockHeader(isLast: boolean, type: number, len: number): Uint8Array {
  return new Uint8Array([
    (isLast ? 0x80 : 0x00) | (type & 0x7f),
    (len >> 16) & 0xff,
    (len >> 8) & 0xff,
    len & 0xff,
  ]);
}

function makeFakeFlacPrefix(blocks: Array<{ type: number; len: number }>): Uint8Array {
  const totalLen =
    4 + blocks.reduce((acc, b) => acc + 4 + b.len, 0);
  const buf = new Uint8Array(totalLen);
  buf.set([0x66, 0x4c, 0x61, 0x43], 0); // fLaC
  let off = 4;
  blocks.forEach((b, i) => {
    const isLast = i === blocks.length - 1;
    buf.set(makeBlockHeader(isLast, b.type, b.len), off);
    off += 4 + b.len;
  });
  return buf;
}

test('inspectFlacPrefix passes through small-header FLAC files unchanged', () => {
  const prefix = makeFakeFlacPrefix([
    { type: 0, len: 34 }, // STREAMINFO
    { type: 4, len: 1200 }, // VORBIS_COMMENT
  ]);
  const res = inspectFlacPrefix(prefix, 20_000_000);
  assert.equal(res.status, 'passthrough');
});

test('inspectFlacPrefix compacts FLAC with large embedded cover art (194,340 byte offset)', () => {
  // Mirrors real track: STREAMINFO(34) + VORBIS(1501) + PICTURE(167153) + PADDING(25632) = 194340
  const prefix = makeFakeFlacPrefix([
    { type: 0, len: 34 },
    { type: 4, len: 1501 },
    { type: 6, len: 167_153 },
    { type: 1, len: 25_632 },
  ]);
  assert.equal(prefix.length, 194_340);

  const res = inspectFlacPrefix(prefix, 24_818_272);
  assert.equal(res.status, 'compact');
  assert.equal(res.layout.compactHeader.length, FLAC_COMPACT_HEADER_BYTES);
  assert.equal(res.layout.compactHeader[4] & 0x80, 0x80, 'STREAMINFO must be marked isLast');
  assert.equal(res.layout.audioDataStart, 194_340);
  assert.equal(res.layout.virtualTotalSize, 42 + (24_818_272 - 194_340));
});

test('inspectFlacPrefix returns need-more with exact nextBlockOffset when cover exceeds prefix', () => {
  // Prefix only has first 4 KB, while PICTURE block is 500 KB long
  const buf = new Uint8Array(4096);
  buf.set([0x66, 0x4c, 0x61, 0x43], 0);
  buf.set(makeBlockHeader(false, 0, 34), 4);
  buf.set(makeBlockHeader(false, 6, 500_000), 42);

  const res = inspectFlacPrefix(buf, 30_000_000);
  assert.equal(res.status, 'need-more');
  assert.equal(res.nextBlockOffset, 42 + 4 + 500_000);
  assert.equal(res.compactHeader[4] & 0x80, 0x80);
});

test('readFlacBlockHeader rejects forbidden block type 127', () => {
  assert.equal(readFlacBlockHeader(new Uint8Array([0xff, 0, 0, 10]), 0), null);
});

test('parseHttpByteRange handles full, open-ended, bounded, suffix, and invalid ranges', () => {
  assert.deepEqual(parseHttpByteRange(undefined, 1000), {
    start: 0,
    end: 999,
    isPartial: false,
  });
  assert.deepEqual(parseHttpByteRange('bytes=0-', 1000), {
    start: 0,
    end: 999,
    isPartial: true,
  });
  assert.deepEqual(parseHttpByteRange('bytes=0-1023', 1000), {
    start: 0,
    end: 999,
    isPartial: true,
  });
  assert.deepEqual(parseHttpByteRange('bytes=100-200', 1000), {
    start: 100,
    end: 200,
    isPartial: true,
  });
  assert.deepEqual(parseHttpByteRange('bytes=-250', 1000), {
    start: 750,
    end: 999,
    isPartial: true,
  });
  assert.equal(parseHttpByteRange('bytes=1500-2000', 1000), null);
  assert.equal(parseHttpByteRange('items=0-10', 1000), null);
});

test('planVirtualFlacSlice maps header-only, spanning, and mid-track seek ranges accurately', () => {
  const compactHeader = new Uint8Array(42);
  compactHeader.set([0x66, 0x4c, 0x61, 0x43, 0x80], 0);
  const layout = {
    compactHeader,
    audioDataStart: 194_340,
    rawTotalSize: 24_818_272,
    virtualTotalSize: 42 + (24_818_272 - 194_340),
  };

  // Spanning header + audio
  const span = planVirtualFlacSlice(layout, { start: 0, end: 1023, isPartial: true });
  assert.equal(span.statusCode, 206);
  assert.equal(span.headerSlice?.length, 42);
  assert.deepEqual(span.upstreamRange, {
    start: 194_340,
    end: 194_340 + (1023 - 42),
  });
  assert.equal(span.contentLength, 1024);

  // Header-only range
  const hdrOnly = planVirtualFlacSlice(layout, { start: 0, end: 20, isPartial: true });
  assert.equal(hdrOnly.headerSlice?.length, 21);
  assert.equal(hdrOnly.upstreamRange, null);
  assert.equal(hdrOnly.contentLength, 21);

  // Mid-track seek
  const seek = planVirtualFlacSlice(layout, {
    start: 500_000,
    end: 600_000,
    isPartial: true,
  });
  assert.equal(seek.headerSlice, null);
  assert.deepEqual(seek.upstreamRange, {
    start: 194_340 + (500_000 - 42),
    end: 194_340 + (600_000 - 42),
  });
  assert.equal(seek.contentLength, 100_001);
});

import {
  isAllowedPublicMediaUrl,
  resolveAndValidatePublicMediaUrl,
} from './securityHelpers.ts';

test('inferStreamMediaContentType upgrades PHP download.php octet-stream MP3 to audio/mpeg and blocks HTML/SVG', () => {
  assert.equal(
    inferStreamMediaContentType({
      upstreamContentType: 'application/octet-stream',
      contentDisposition: 'attachment; filename="Back To Black Amy Winehouse.mp3"',
      url: 'https://www.ritmahang.com/sabk/download.php?file=../file-sabk/mp3/Back+To+Black+Amy+Winehouse.mp3',
    }),
    'audio/mpeg'
  );
  assert.equal(
    inferStreamMediaContentType({
      upstreamContentType: 'application/force-download',
      contentDisposition: null,
      url: 'https://www.ritmahang.com/sabk/download.php?file=../file-sabk/mp3/Back+To+Black+Amy+Winehouse.mp3',
    }),
    'audio/mpeg'
  );
  assert.equal(
    inferStreamMediaContentType({
      upstreamContentType: 'audio/flac; charset=binary',
      contentDisposition: null,
      url: 'https://cdn.example.com/track',
    }),
    'audio/flac'
  );
  assert.equal(
    inferStreamMediaContentType({
      upstreamContentType: 'text/html; charset=utf-8',
      contentDisposition: null,
      url: 'https://example.com/login.mp3',
    }),
    null
  );
  assert.equal(
    inferStreamMediaContentType({
      upstreamContentType: 'image/svg+xml',
      contentDisposition: null,
      url: 'https://example.com/vector.svg',
    }),
    null
  );
});

test('isAllowedPublicMediaUrl and resolveAndValidatePublicMediaUrl allow public HTTP/HTTPS media and block SSRF targets', async () => {
  assert.equal(
    isAllowedPublicMediaUrl(
      'https://www.ritmahang.com/sabk/download.php?file=../file-sabk/mp3/Back+To+Black+Amy+Winehouse.mp3'
    ),
    true
  );
  assert.equal(isAllowedPublicMediaUrl('http://cdn.example.com/track.mp3'), true);
  assert.equal(isAllowedPublicMediaUrl('http://127.0.0.1:3000/api/settings'), false);
  assert.equal(isAllowedPublicMediaUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isAllowedPublicMediaUrl('https://localhost/secret.mp3'), false);
  assert.equal(isAllowedPublicMediaUrl('https://user:pass@example.com/song.mp3'), false);
  assert.equal(isAllowedPublicMediaUrl('file:///etc/passwd'), false);

  const blockedDns = await resolveAndValidatePublicMediaUrl(
    'https://rebind.example.com/audio.mp3',
    async () => [{ address: '10.0.0.5', family: 4 }]
  );
  assert.equal(blockedDns.ok, false);

  const okDns = await resolveAndValidatePublicMediaUrl(
    'https://www.ritmahang.com/sabk/download.php?file=../file-sabk/mp3/Back+To+Black+Amy+Winehouse.mp3',
    async () => [{ address: '93.184.216.34', family: 4 }]
  );
  assert.equal(okDns.ok, true);
});

test('detectMediaFromBytes and resolveMediaProbeInfo identify extensionless Google Drive octet-stream MP3/FLAC/MP4 files', () => {
  assert.equal(
    parseContentDispositionFilename("attachment; filename*=UTF-8''Amy%20-%20Track.mp3"),
    'Amy - Track.mp3'
  );
  assert.deepEqual(
    detectMediaFromBytes(new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00])),
    { kind: 'audio', mimeType: 'audio/mpeg' }
  );
  assert.deepEqual(
    detectMediaFromBytes(new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0x00])),
    { kind: 'audio', mimeType: 'audio/flac' }
  );
  assert.deepEqual(
    detectMediaFromBytes(new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32])),
    { kind: 'video', mimeType: 'video/mp4' }
  );

  // Google Drive returns octet-stream with ID3 header and no extension in URL
  const probedDrive = resolveMediaProbeInfo({
    upstreamContentType: 'application/octet-stream',
    contentDisposition: null,
    url: 'https://drive.usercontent.google.com/download?id=1AbCdEfGhIjKlMnOp&export=download&confirm=t',
    bytes: new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00]),
  });
  assert.equal(probedDrive.kind, 'audio');
  assert.equal(probedDrive.mimeType, 'audio/mpeg');
});


