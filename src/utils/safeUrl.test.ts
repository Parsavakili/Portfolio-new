import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeSafeHref, sanitizeSafeImageSrc } from './safeUrl';

test('sanitizeSafeHref allows https, http, relative paths, and optional mailto/tel', () => {
  assert.equal(sanitizeSafeHref('https://parsavakili.ir/shop'), 'https://parsavakili.ir/shop');
  assert.equal(sanitizeSafeHref('http://example.com/demo'), 'http://example.com/demo');
  assert.equal(sanitizeSafeHref('/Parsa_Vakili_Resume.pdf'), '/Parsa_Vakili_Resume.pdf');
  assert.equal(sanitizeSafeHref('#projects'), '#projects');
  assert.equal(
    sanitizeSafeHref('mailto:parsa@example.com', { allowMailto: true }),
    'mailto:parsa@example.com'
  );
  assert.equal(
    sanitizeSafeHref('tel:+989144020676', { allowTel: true }),
    'tel:+989144020676'
  );
});

test('sanitizeSafeHref blocks javascript, data, vbscript, protocol-relative, and control-char tricks', () => {
  assert.equal(sanitizeSafeHref('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeHref('  JaVaScRiPt:alert(document.cookie)'), '');
  assert.equal(sanitizeSafeHref('java\nscript:alert(1)'), '');
  assert.equal(sanitizeSafeHref('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeSafeHref('vbscript:msgbox(1)'), '');
  assert.equal(sanitizeSafeHref('//evil.example/phish'), '');
  assert.equal(sanitizeSafeHref('mailto:parsa@example.com'), '');
});

test('sanitizeSafeImageSrc allows raster data URIs, root-relative paths, and https while blocking SVG/script URIs', () => {
  assert.equal(sanitizeSafeImageSrc('/images/hero.webp'), '/images/hero.webp');
  assert.equal(
    sanitizeSafeImageSrc('https://example.com/photo.png'),
    'https://example.com/photo.png'
  );
  assert.equal(
    sanitizeSafeImageSrc('data:image/png;base64,iVBORw0KGgo='),
    'data:image/png;base64,iVBORw0KGgo='
  );
  assert.equal(
    sanitizeSafeImageSrc('data:image/svg+xml;base64,PHN2Zy8+'),
    ''
  );
  assert.equal(sanitizeSafeImageSrc('javascript:alert(1)'), '');
  assert.equal(sanitizeSafeImageSrc('//evil.example/img.png'), '');
});
