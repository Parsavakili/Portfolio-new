import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRefinedPromptSpec, parseChatAttachments } from './geminiAssistant';

test('parseChatAttachments accepts valid PNG image and text file attachments', () => {
  const sampleBase64 = Buffer.from('fake-png-bytes-for-test').toString('base64');
  const res = parseChatAttachments([
    {
      kind: 'image',
      name: '../../diagram/circuit.png',
      mimeType: 'image/png',
      data: `data:image/png;base64,${sampleBase64}`,
    },
    {
      kind: 'text',
      name: 'notes.txt',
      mimeType: 'text/plain',
      textContent: 'Voltage = 12V\r\nCurrent = 2A',
    },
  ]);

  assert.equal(res.error, undefined);
  assert.equal(res.attachments.length, 2);
  assert.equal(res.attachments[0].kind, 'image');
  if (res.attachments[0].kind === 'image') {
    assert.equal(res.attachments[0].name, '.._.._diagram_circuit.png');
    assert.equal(res.attachments[0].base64Data, sampleBase64);
  }
  assert.equal(res.attachments[1].kind, 'text');
  if (res.attachments[1].kind === 'text') {
    assert.equal(res.attachments[1].textContent, 'Voltage = 12V\nCurrent = 2A');
  }
});

test('parseChatAttachments rejects SVG images, invalid base64, and >3 attachments', () => {
  const svgRes = parseChatAttachments([
    {
      kind: 'image',
      name: 'exploit.svg',
      mimeType: 'image/svg+xml',
      data: Buffer.from('<svg></svg>').toString('base64'),
    },
  ]);
  assert.equal(svgRes.code, 'UNSUPPORTED_IMAGE_TYPE');

  const badB64 = parseChatAttachments([
    {
      kind: 'image',
      name: 'pic.png',
      mimeType: 'image/png',
      data: 'not valid base64!!!',
    },
  ]);
  assert.equal(badB64.code, 'INVALID_IMAGE_DATA');

  const tooMany = parseChatAttachments([
    { kind: 'text', name: '1.txt', textContent: 'a' },
    { kind: 'text', name: '2.txt', textContent: 'b' },
    { kind: 'text', name: '3.txt', textContent: 'c' },
    { kind: 'text', name: '4.txt', textContent: 'd' },
  ]);
  assert.equal(tooMany.code, 'TOO_MANY_ATTACHMENTS');
});

test('normalizeRefinedPromptSpec enforces clean English JSON schema and defaults', () => {
  const spec = normalizeRefinedPromptSpec(
    {
      role: 'Embedded Systems Engineer',
      objective: 'Compare STM32F4 and ESP32-S3 for real-time motor control.',
      context: 'PWM frequency 20kHz, CAN bus needed.',
      response_language: 'fa',
      depth: 'deep',
      output_format: 'Summary -> GFM comparison table -> Final pick',
      requirements: ['Compare peripherals', 'Explain real-time determinism'],
      exclusions: ['No generic intro', 'No Wi-Fi setup tutorial'],
    },
    'fa'
  );
  assert.ok(spec);
  assert.equal(spec.response_language, 'fa');
  assert.equal(spec.depth, 'deep');
  assert.equal(spec.requirements.length, 2);
  assert.equal(spec.exclusions.length, 2);

  assert.equal(normalizeRefinedPromptSpec({ role: 'Only role' }, 'en'), null);
});
