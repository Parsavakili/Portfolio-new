import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_PRODUCT_SAFE_BYTES,
  estimateProductPayloadBytes,
  estimateUtf8Bytes,
  formatBytesCompact,
} from './imageUpload';

test('estimateUtf8Bytes counts ASCII and multi-byte Persian UTF-8 accurately', () => {
  assert.equal(estimateUtf8Bytes(''), 0);
  assert.equal(estimateUtf8Bytes('STM32'), 5);
  // 'سلام' is 4 two-byte UTF-8 letters = 8 bytes
  assert.equal(estimateUtf8Bytes('سلام'), 8);
});

test('estimateProductPayloadBytes flags oversized base64 payloads cleanly', () => {
  const smallProduct = {
    id: 'p1',
    titleEn: 'MiniCCS Dual-CAN',
    titleFa: 'مبدل CAN',
    imageUrl: 'data:image/webp;base64,AAAA',
    galleryUrls: ['data:image/webp;base64,AAAA'],
  };
  const smallBytes = estimateProductPayloadBytes(smallProduct);
  assert.ok(smallBytes > 100 && smallBytes < 2000);
  assert.ok(smallBytes < MAX_PRODUCT_SAFE_BYTES);

  const oversized = {
    ...smallProduct,
    imageUrl: `data:image/webp;base64,${'A'.repeat(900_000)}`,
  };
  const largeBytes = estimateProductPayloadBytes(oversized);
  assert.ok(largeBytes > MAX_PRODUCT_SAFE_BYTES);
});

test('formatBytesCompact formats bytes, KB, and MB cleanly in EN and FA', () => {
  assert.equal(formatBytesCompact(512, false), '512 B');
  assert.equal(formatBytesCompact(145 * 1024, false), '145 KB');
  assert.ok(formatBytesCompact(145 * 1024, true).includes('کیلوبایت'));
  assert.ok(formatBytesCompact(1.5 * 1024 * 1024, false).includes('MB'));
});
