import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatVoiceDuration,
  normalizeAudioMimeTypeForApi,
} from './voiceRecorder';
import {
  formatRelativeTimeEn,
  formatRelativeTimeFa,
  sanitizeMessagesForStorage,
  type ChatMessageSession,
} from './chatHistoryStorage';

test('formatVoiceDuration formats mm:ss and m:ss cleanly and clamps invalid numbers', () => {
  assert.equal(formatVoiceDuration(0, true), '00:00');
  assert.equal(formatVoiceDuration(8, false), '0:08');
  assert.equal(formatVoiceDuration(59, true), '00:59');
  assert.equal(formatVoiceDuration(60, true), '01:00');
  assert.equal(formatVoiceDuration(-5, true), '00:00');
  assert.equal(formatVoiceDuration(Number.NaN, false), '0:00');
});

test('normalizeAudioMimeTypeForApi strips codec suffix and defaults safely', () => {
  assert.equal(normalizeAudioMimeTypeForApi('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeAudioMimeTypeForApi('audio/mp4'), 'audio/mp4');
  assert.equal(normalizeAudioMimeTypeForApi('audio/ogg; codecs=opus'), 'audio/ogg');
  assert.equal(normalizeAudioMimeTypeForApi(''), 'audio/webm');
});

test('sanitizeMessagesForStorage keeps clean voice transcript metadata while stripping volatile audioUrl and refinedPrompt', () => {
  const volatileMsg = {
    id: 'm1',
    role: 'user' as const,
    text: 'فرق access line و data line چیه؟',
    isVoiceMessage: true,
    transcribedText: 'فرق access line و data line چیه؟',
    voiceDurationSec: 8.4,
    audioUrl: 'blob:http://localhost:3000/fake-audio-id',
    refinedPrompt: 'INTERNAL_SHOULD_STRIP',
  } as ChatMessageSession & { audioUrl: string };

  const sanitized = sanitizeMessagesForStorage([volatileMsg]);
  assert.equal(sanitized.length, 1);
  assert.equal(sanitized[0].isVoiceMessage, true);
  assert.equal(sanitized[0].transcribedText, 'فرق access line و data line چیه؟');
  assert.equal(sanitized[0].voiceDurationSec, 8);
  assert.equal('audioUrl' in sanitized[0], false);
  assert.equal('refinedPrompt' in sanitized[0], false);
});

test('formatRelativeTimeEn and formatRelativeTimeFa localize relative timestamps cleanly', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTimeEn(now - 10_000, now), 'Just now');
  assert.equal(formatRelativeTimeEn(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatRelativeTimeEn(now - 2 * 3600_000, now), '2h ago');
  assert.equal(formatRelativeTimeEn(now - 26 * 3600_000, now), 'Yesterday');

  assert.equal(formatRelativeTimeFa(now - 10_000, now), 'هم‌اکنون');
  assert.equal(formatRelativeTimeFa(now - 26 * 3600_000, now), 'دیروز');
});

import {
  extractJsonBlocks,
  extractMarkdownTables,
  tableToUtf8BomCsv,
} from './chatDataExport';

test('chatDataExport extracts Markdown tables into UTF-8 BOM CSV and validates JSON blocks', () => {
  const sample = [
    '| پارامتر | مقدار |',
    '| --- | --- |',
    '| ولتاژ ورودی | 12V |',
    '| کارایی | =SUM(A1) |',
    '',
    '```json',
    '{"topology":"buck","efficiency":0.92}',
    '```',
  ].join('\n');

  const tables = extractMarkdownTables(sample);
  assert.equal(tables.length, 1);
  assert.deepEqual(tables[0].headers, ['پارامتر', 'مقدار']);

  const csv = tableToUtf8BomCsv(tables[0]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('پارامتر,مقدار'));
  assert.ok(csv.includes("'=SUM(A1)"));

  const jsons = extractJsonBlocks(sample);
  assert.equal(jsons.length, 1);
  assert.equal(JSON.parse(jsons[0]).topology, 'buck');
});

