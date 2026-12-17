import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyIsolatedPdfFontReset,
  buildPrintableHtmlDocument,
  buildSafeExportFilename,
  downloadAgenticDocument,
  extractDocumentDeliverables,
  generatePdfBlob,
  generatePowerPointPptxBlob,
  generateWordDocxBlob,
  parseDocumentBlueprintFromMarkdown,
} from './agenticDocumentExport';

describe('agenticDocumentExport printable PDF typography & font isolation', () => {
  it('re-exports modular builders cleanly from the wrapper', () => {
    assert.equal(typeof buildPrintableHtmlDocument, 'function');
    assert.equal(typeof applyIsolatedPdfFontReset, 'function');
    assert.equal(typeof generatePdfBlob, 'function');
    assert.equal(typeof generateWordDocxBlob, 'function');
    assert.equal(typeof generatePowerPointPptxBlob, 'function');
    assert.equal(typeof downloadAgenticDocument, 'function');
    assert.equal(typeof extractDocumentDeliverables, 'function');
    assert.equal(buildSafeExportFilename('Report: Q4*', 'pdf'), 'Report-Q4.pdf');
  });

  it('embeds self-hosted WOFF2 fonts and excludes decorative 8-voice fonts', () => {
    const markdown = [
      '# تحلیل معماری سیستم‌های هوشمند',
      '',
      'این یک متن فارسی برای بررسی **فونت** و اتصال حروف در خروجی PDF است.',
      '',
      '- مورد اول با متن مختلط React 19',
      '- مورد دوم با اعداد ۱۴۰۴',
      '',
      '```ts',
      'const mode = "MAGMAI";',
      '```',
    ].join('\n');

    const blueprint = parseDocumentBlueprintFromMarkdown(markdown);
    assert.equal(blueprint.isRtl, true);

    const html = buildPrintableHtmlDocument(blueprint);
    assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/i);
    assert.doesNotMatch(html, /Gulzar|Lalezar|Syne|Fraunces|Bricolage Grotesque/i);
    assert.match(html, /--font-hero:/);
    assert.match(html, /--font-accent:/);
    assert.match(html, /vazirmatn-arabic-var\.woff2/);
    assert.match(html, /estedad-arabic-var\.woff2/);
    assert.match(html, /ibm-plex-sans-arabic-arabic-400\.woff2/);
    assert.match(html, /jetbrains-mono-latin-var\.woff2/);
    assert.match(html, /'Vazirmatn', 'Estedad', 'IBM Plex Sans Arabic', 'Tahoma', sans-serif/);
    assert.match(html, /'JetBrains Mono', 'Consolas', monospace/);
  });

  it('enforces letter-spacing: 0px !important, word-spacing: normal, kerning none, and ligature normalization on RTL PDFs', () => {
    const blueprint = parseDocumentBlueprintFromMarkdown(
      '# گزارش فنی\n\nتوضیحات درباره برنامه\u200cنویسی و اتصال حروف فارسی.'
    );
    const html = buildPrintableHtmlDocument(blueprint);

    assert.match(html, /<html lang="fa" dir="rtl">/);
    assert.match(html, /letter-spacing:\s*0px !important;/);
    assert.match(html, /word-spacing:\s*normal !important;/);
    assert.match(html, /font-kerning:\s*none;/);
    assert.match(html, /font-variant-ligatures:\s*normal;/);
    assert.match(html, /line-height:\s*1\.75;/);
    assert.match(html, /\.doc-kicker\s*\{[^}]*letter-spacing:\s*0px !important;[^}]*text-transform:\s*none;/s);
    assert.match(html, /word-break:\s*normal;\s*\n\s*overflow-wrap:\s*break-word;/);
  });

  it('preserves KaTeX equation isolation without overriding KaTeX font rules', () => {
    const blueprint = parseDocumentBlueprintFromMarkdown(
      '# Mathematical Analysis\n\nInline formula $E=mc^2$.'
    );
    assert.equal(blueprint.isRtl, false);

    const html = buildPrintableHtmlDocument(blueprint);
    assert.match(html, /<html lang="en" dir="ltr">/);
    assert.match(html, /'Segoe UI', 'Helvetica Neue', Arial, sans-serif/);
    assert.match(html, /line-height:\s*1\.55;/);
    assert.match(
      html,
      /\.katex,\s*\.katex-display\s*\{\s*direction:\s*ltr;\s*unicode-bidi:\s*isolate;\s*\}/s
    );
    assert.doesNotMatch(html, /\.katex[^{]*\{[^}]*font-family:/s);
  });

  it('isolates cloned PDF DOM fonts, RTL spacing, code LTR, and KaTeX math in applyIsolatedPdfFontReset', () => {
    const makeStyle = () => {
      const store: Record<string, string> = {};
      return {
        store,
        fontFamily: '',
        direction: '',
        lineHeight: '',
        textAlign: '',
        fontKerning: '',
        fontVariantLigatures: '',
        unicodeBidi: '',
        setProperty(prop: string, val: string, priority?: string) {
          store[prop] = priority ? `${val} !${priority}` : val;
        },
      };
    };

    const makeElement = (opts: { insideKatex?: boolean; isCode?: boolean } = {}) => {
      const style = makeStyle();
      const attrs: Record<string, string> = {};
      return {
        style,
        attrs,
        setAttribute(k: string, v: string) {
          attrs[k] = v;
        },
        closest(selector: string) {
          if (opts.insideKatex && selector.includes('.katex')) return {};
          if (opts.isCode && selector.includes('pre')) return {};
          return null;
        },
        querySelectorAll: () => [],
      };
    };

    const proseEl = makeElement();
    const katexInnerEl = makeElement({ insideKatex: true });
    const codeEl = makeElement({ isCode: true });
    const katexRootEl = makeElement();

    const docEl = makeElement();
    const bodyEl = makeElement();
    const sheetEl = makeElement();
    sheetEl.querySelectorAll = ((selector: string) => {
      if (selector.includes('h1')) return [proseEl, katexInnerEl];
      if (selector.includes('pre')) return [codeEl];
      if (selector.includes('.katex')) return [katexRootEl];
      return [];
    }) as typeof sheetEl.querySelectorAll;

    const clonedDoc = {
      documentElement: docEl,
      body: bodyEl,
    } as unknown as Document;

    applyIsolatedPdfFontReset(clonedDoc, sheetEl as unknown as HTMLElement, true);

    assert.equal(sheetEl.attrs.dir, 'rtl');
    assert.match(sheetEl.style.fontFamily, /Vazirmatn/);
    assert.equal(sheetEl.style.store['letter-spacing'], '0px !important');
    assert.equal(sheetEl.style.store['word-spacing'], 'normal !important');
    assert.equal(proseEl.style.store['letter-spacing'], '0px !important');
    assert.equal(katexInnerEl.style.fontFamily, '');
    assert.equal(codeEl.style.direction, 'ltr');
    assert.match(codeEl.style.fontFamily, /JetBrains Mono/);
    assert.equal(katexRootEl.style.direction, 'ltr');
    assert.equal(katexRootEl.style.unicodeBidi, 'isolate');
    assert.equal(katexRootEl.style.fontFamily, '');
  });

  it('references only font files that actually exist under public/fonts/', () => {
    const blueprint = parseDocumentBlueprintFromMarkdown('# تست فونت\n\nمتن نمونه');
    const html = buildPrintableHtmlDocument(blueprint);
    const matches = [...html.matchAll(/url\('\/fonts\/([^']+)'\)/g)].map((m) => m[1]);
    assert.ok(matches.length >= 10);

    for (const filename of new Set(matches)) {
      const fontPath = path.resolve(process.cwd(), 'public', 'fonts', filename);
      assert.equal(fs.existsSync(fontPath), true, `Missing referenced font asset: ${filename}`);
    }
  });
});
