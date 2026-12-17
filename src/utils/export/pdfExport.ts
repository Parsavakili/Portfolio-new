import { escapeHtml, type CompiledDocumentBlueprint } from './sharedTemplate';

const PDF_ARABIC_UNICODE_RANGE =
  'U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, U+102E0-102FB, U+10E60-10E7E, U+10EC2-10EC7, U+10EC9-10EEE, U+10EF0-10EFF, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, U+1EEAB-1EEBB, U+1EEF0-1EEF1';

const PDF_LATIN_UNICODE_RANGE =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';

export const PDF_RTL_FONT_STACK =
  "'Vazirmatn', 'Estedad', 'IBM Plex Sans Arabic', 'Tahoma', sans-serif";
export const PDF_LTR_FONT_STACK = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
export const PDF_MONO_FONT_STACK = "'JetBrains Mono', 'Consolas', monospace";

function fontFaceBlock(
  family: string,
  weight: string | number,
  url: string,
  unicodeRange: string
): string {
  return `@font-face {
  font-family: '${family}'; font-style: normal; font-weight: ${weight}; font-display: block;
  src: url('${url}') format('woff2'); unicode-range: ${unicodeRange};
}`;
}

function buildSelfHostedPdfFontFaces(originPrefix: string): string {
  const staticWeights = [400, 500, 600, 700] as const;
  const plexArabicRules = staticWeights
    .flatMap((weight) => [
      fontFaceBlock(
        'IBM Plex Sans Arabic',
        weight,
        `${originPrefix}/fonts/ibm-plex-sans-arabic-arabic-${weight}.woff2`,
        PDF_ARABIC_UNICODE_RANGE
      ),
      fontFaceBlock(
        'IBM Plex Sans Arabic',
        weight,
        `${originPrefix}/fonts/ibm-plex-sans-arabic-latin-${weight}.woff2`,
        PDF_LATIN_UNICODE_RANGE
      ),
    ])
    .join('\n');

  return [
    fontFaceBlock('Vazirmatn', '400 700', `${originPrefix}/fonts/vazirmatn-arabic-var.woff2`, PDF_ARABIC_UNICODE_RANGE),
    fontFaceBlock('Vazirmatn', '400 700', `${originPrefix}/fonts/vazirmatn-latin-var.woff2`, PDF_LATIN_UNICODE_RANGE),
    fontFaceBlock('Estedad', '400 700', `${originPrefix}/fonts/estedad-arabic-var.woff2`, PDF_ARABIC_UNICODE_RANGE),
    fontFaceBlock('Estedad', '400 700', `${originPrefix}/fonts/estedad-latin-var.woff2`, PDF_LATIN_UNICODE_RANGE),
    plexArabicRules,
    fontFaceBlock('JetBrains Mono', '400 700', `${originPrefix}/fonts/jetbrains-mono-latin-var.woff2`, PDF_LATIN_UNICODE_RANGE),
  ].join('\n');
}

export function buildPrintableHtmlDocument(blueprint: CompiledDocumentBlueprint): string {
  const dir = blueprint.isRtl ? 'rtl' : 'ltr';
  const align = blueprint.isRtl ? 'right' : 'left';
  const originPrefix =
    typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null'
      ? window.location.origin.replace(/\/+$/, '')
      : '';
  const baseTag = originPrefix ? `\n  <base href="${escapeHtml(originPrefix)}/" />` : '';
  const fontFamily = blueprint.isRtl ? PDF_RTL_FONT_STACK : PDF_LTR_FONT_STACK;
  const lineHeight = blueprint.isRtl ? '1.75' : '1.55';
  const rtlShapingRules = blueprint.isRtl
    ? `letter-spacing: 0px !important;
      word-spacing: normal !important;
      font-kerning: none;
      font-variant-ligatures: normal;`
    : `letter-spacing: 0;`;
  const fontFaceCss = buildSelfHostedPdfFontFaces(originPrefix);

  const bodyHtml = blueprint.blocks
    .map((block, idx) => {
      if (idx === 0 && block.kind === 'heading' && block.level === 1 && block.text === blueprint.title) {
        return '';
      }
      switch (block.kind) {
        case 'heading': {
          const tag = block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
          return `<${tag}>${escapeHtml(block.text)}</${tag}>`;
        }
        case 'paragraph':
          return `<p>${escapeHtml(block.text)}</p>`;
        case 'bullets':
          return `<ul>${block.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ul>`;
        case 'numbered':
          return `<ol>${block.items.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</ol>`;
        case 'quote':
          return `<blockquote>${escapeHtml(block.text)}</blockquote>`;
        case 'divider':
          return `<hr />`;
        case 'code':
          return `<div class="code-wrap"><div class="code-lang">${escapeHtml(
            block.language
          )}</div><pre><code>${escapeHtml(block.code)}</code></pre></div>`;
        case 'table': {
          const ths = block.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
          const trs = block.rows
            .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
            .join('');
          return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
        }
      }
    })
    .join('\n');

  // Strict hex-only CSS inside isolated iframe (no oklch() so html2canvas never throws)
  return `<!DOCTYPE html>
<html lang="${blueprint.isRtl ? 'fa' : 'en'}" dir="${dir}">
<head>
  <meta charset="utf-8" />${baseTag}
  <style>
${fontFaceCss}
    :root, html, body, .page-sheet {
      --font-hero: ${fontFamily};
      --font-heading: ${fontFamily};
      --font-ui: ${fontFamily};
      --font-chat: ${fontFamily};
      --font-editorial: ${fontFamily};
      --font-accent: ${fontFamily};
      --font-hud: ${PDF_MONO_FONT_STACK};
      --font-code: ${PDF_MONO_FONT_STACK};
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; background-color: #ffffff; color: #0f172a;
      font-family: ${fontFamily}; direction: ${dir}; text-align: ${align};
      line-height: ${lineHeight}; font-size: 14px;
      ${rtlShapingRules}
    }
    .page-sheet {
      width: 794px; padding: 48px 48px 58px 48px; background-color: #ffffff; color: #0f172a;
      font-family: ${fontFamily}; direction: ${dir}; line-height: ${lineHeight};
      ${rtlShapingRules}
    }
    .doc-header { border-bottom: 3px solid #0284c7; padding-bottom: 16px; margin-bottom: 24px; }
    .doc-kicker {
      font-size: 11px; font-weight: 700;
      ${blueprint.isRtl ? rtlShapingRules : 'letter-spacing: 0.08em;'}
      text-transform: ${blueprint.isRtl ? 'none' : 'uppercase'};
      color: #0369a1; margin-bottom: 6px;
    }
    .doc-title {
      font-size: 25px; font-weight: 700; color: #0f172a; margin: 0 0 8px 0;
      line-height: ${blueprint.isRtl ? '1.45' : '1.35'};
      ${rtlShapingRules}
    }
    .doc-subtitle { font-size: 12.5px; color: #475569; margin: 0; ${rtlShapingRules} }
    h1 {
      font-size: 20px; font-weight: 700; color: #0f172a; margin: 22px 0 10px 0;
      padding-bottom: 6px; border-bottom: 1px solid #e2e8f0;
      line-height: ${blueprint.isRtl ? '1.5' : '1.35'}; ${rtlShapingRules}
    }
    h2 {
      font-size: 16.5px; font-weight: 700; color: #0369a1; margin: 20px 0 8px 0;
      line-height: ${blueprint.isRtl ? '1.5' : '1.35'}; ${rtlShapingRules}
    }
    h3 {
      font-size: 14.5px; font-weight: 600; color: #1e293b; margin: 14px 0 6px 0;
      line-height: ${blueprint.isRtl ? '1.55' : '1.4'}; ${rtlShapingRules}
    }
    p {
      margin: 0 0 11px 0; color: #1e293b;
      word-break: normal;
      overflow-wrap: break-word;
      ${rtlShapingRules}
    }
    ul, ol {
      margin: 0 0 12px 0;
      padding-${blueprint.isRtl ? 'right' : 'left'}: 22px;
      padding-${blueprint.isRtl ? 'left' : 'right'}: 0;
    }
    li {
      margin-bottom: 5px; color: #1e293b;
      word-break: normal;
      overflow-wrap: break-word;
      ${rtlShapingRules}
    }
    blockquote {
      margin: 14px 0; padding: 10px 14px; background-color: #f0f9ff;
      border-${blueprint.isRtl ? 'right' : 'left'}: 4px solid #0284c7;
      color: #0c4a6e; border-radius: 4px;
      word-break: normal;
      overflow-wrap: break-word;
      ${rtlShapingRules}
    }
    hr { border: 0; border-top: 1px solid #cbd5e1; margin: 18px 0; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 12.5px; }
    th {
      background-color: #0f172a; color: #f8fafc; font-weight: 700; padding: 8px 10px;
      border: 1px solid #334155; text-align: ${align}; ${rtlShapingRules}
    }
    td {
      padding: 7px 10px; border: 1px solid #cbd5e1; color: #1e293b; vertical-align: top;
      word-break: normal;
      overflow-wrap: break-word;
      ${rtlShapingRules}
    }
    tbody tr:nth-child(even) td { background-color: #f8fafc; }
    .code-wrap {
      direction: ltr; unicode-bidi: isolate; text-align: left; margin: 12px 0;
      border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; background-color: #0f172a;
    }
    .code-lang {
      background-color: #1e293b; color: #38bdf8; font-family: ${PDF_MONO_FONT_STACK};
      font-size: 10.5px; font-weight: 700; padding: 4px 10px;
      text-transform: uppercase; letter-spacing: 0.04em;
    }
    pre, code {
      font-family: ${PDF_MONO_FONT_STACK}; direction: ltr; text-align: left; letter-spacing: 0;
    }
    pre {
      margin: 0; padding: 10px 12px; color: #e2e8f0; font-size: 11.5px; line-height: 1.5;
      white-space: pre-wrap; word-break: normal; overflow-wrap: break-word;
    }
    .katex, .katex-display {
      direction: ltr;
      unicode-bidi: isolate;
    }
  </style>
</head>
<body>
  <article class="page-sheet">
    <header class="doc-header">
      <div class="doc-kicker">${blueprint.isRtl ? 'سند تولیدشده توسط هوش مصنوعی' : 'AI AGENTIC DOCUMENT'}</div>
      <h1 class="doc-title" style="border:0;padding:0;margin:0 0 8px 0;">${escapeHtml(blueprint.title)}</h1>
      <p class="doc-subtitle">${escapeHtml(blueprint.subtitle)}</p>
    </header>
    <main>${bodyHtml}</main>
  </article>
</body>
</html>`;
}

async function ensureDocumentPdfFontsReady(targetDoc: Document, isRtl: boolean): Promise<void> {
  const fontSet = targetDoc.fonts;
  if (!fontSet) return;

  const fontSpecs: Array<[string, string]> = isRtl
    ? [
        ['400 14px "Vazirmatn"', 'سند آزمایشی Abc 123'],
        ['700 20px "Vazirmatn"', 'سند آزمایشی Abc 123'],
        ['400 14px "Estedad"', 'سند آزمایشی Abc 123'],
        ['700 20px "Estedad"', 'سند آزمایشی Abc 123'],
        ['400 14px "IBM Plex Sans Arabic"', 'سند آزمایشی Abc 123'],
        ['700 20px "IBM Plex Sans Arabic"', 'سند آزمایشی Abc 123'],
        ['400 12px "JetBrains Mono"', 'const x = 1;'],
        ['700 11px "JetBrains Mono"', 'CODE'],
      ]
    : [
        ['400 14px "Segoe UI"', 'Document sample 123'],
        ['700 20px "Segoe UI"', 'Document Title'],
        ['400 14px "Vazirmatn"', 'نمونه'],
        ['400 12px "JetBrains Mono"', 'const x = 1;'],
        ['700 11px "JetBrains Mono"', 'CODE'],
      ];

  const loadTasks: Array<Promise<unknown>> = [];
  if (typeof fontSet.load === 'function') {
    for (const [spec, sample] of fontSpecs) {
      loadTasks.push(fontSet.load(spec, sample));
    }
  }
  if (fontSet.ready && typeof fontSet.ready.then === 'function') {
    loadTasks.push(fontSet.ready);
  }

  if (loadTasks.length > 0) {
    await Promise.race([
      Promise.allSettled(loadTasks),
      new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
    ]);
  }
}

export function applyIsolatedPdfFontReset(
  clonedDoc: Document,
  clonedSheet: HTMLElement,
  isRtl: boolean
): void {
  const safeFontFamily = isRtl ? PDF_RTL_FONT_STACK : PDF_LTR_FONT_STACK;
  const safeLineHeight = isRtl ? '1.75' : '1.55';
  const dir = isRtl ? 'rtl' : 'ltr';

  const applyFontVars = (target: CSSStyleDeclaration) => {
    for (const token of [
      '--font-hero',
      '--font-heading',
      '--font-ui',
      '--font-chat',
      '--font-editorial',
      '--font-accent',
    ]) {
      target.setProperty(token, safeFontFamily);
    }
    target.setProperty('--font-hud', PDF_MONO_FONT_STACK);
    target.setProperty('--font-code', PDF_MONO_FONT_STACK);
  };

  applyFontVars(clonedDoc.documentElement.style);
  applyFontVars(clonedSheet.style);

  clonedDoc.documentElement.setAttribute('dir', dir);
  clonedDoc.body.setAttribute('dir', dir);
  clonedDoc.body.style.fontFamily = safeFontFamily;
  clonedSheet.setAttribute('dir', dir);
  clonedSheet.style.fontFamily = safeFontFamily;
  clonedSheet.style.direction = dir;
  clonedSheet.style.lineHeight = safeLineHeight;

  if (isRtl) {
    clonedSheet.style.setProperty('letter-spacing', '0px', 'important');
    clonedSheet.style.setProperty('word-spacing', 'normal', 'important');
    clonedSheet.style.fontKerning = 'none';
    clonedSheet.style.fontVariantLigatures = 'normal';
  }

  const textElements = clonedSheet.querySelectorAll<HTMLElement>(
    'h1, h2, h3, p, li, ul, ol, blockquote, th, td, strong, em, span, a, .doc-kicker, .doc-title, .doc-subtitle'
  );
  textElements.forEach((el) => {
    if (el.closest?.('.katex, .katex-display, pre, code, .code-lang')) return;
    el.style.fontFamily = safeFontFamily;
    if (isRtl) {
      el.style.setProperty('letter-spacing', '0px', 'important');
      el.style.setProperty('word-spacing', 'normal', 'important');
      el.style.fontKerning = 'none';
      el.style.fontVariantLigatures = 'normal';
    }
  });

  const codeElements = clonedSheet.querySelectorAll<HTMLElement>('pre, code, .code-lang');
  codeElements.forEach((el) => {
    el.style.fontFamily = PDF_MONO_FONT_STACK;
    el.style.direction = 'ltr';
    el.style.textAlign = 'left';
  });

  // Preserve .katex, .katex *, and .katex-display native fonts with strict LTR math isolation
  const katexElements = clonedSheet.querySelectorAll<HTMLElement>('.katex, .katex-display');
  katexElements.forEach((el) => {
    el.style.direction = 'ltr';
    el.style.unicodeBidi = 'isolate';
  });
}

export async function generatePdfBlob(blueprint: CompiledDocumentBlueprint): Promise<Blob> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    throw new Error('PDF generation requires a browser DOM environment.');
  }

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '820px';
  iframe.style.height = '1200px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      throw new Error('Could not initialize isolated PDF render frame.');
    }

    iframeDoc.open();
    iframeDoc.write(buildPrintableHtmlDocument(blueprint));
    iframeDoc.close();

    // Wait for both parent document (Canvas2D painter in html2canvas) and render iframe fonts.
    await Promise.all([
      ensureDocumentPdfFontsReady(document, blueprint.isRtl),
      ensureDocumentPdfFontsReady(iframeDoc, blueprint.isRtl),
    ]);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 80));

    const sheetEl = iframeDoc.querySelector('.page-sheet') as HTMLElement | null;
    if (!sheetEl) {
      throw new Error('Printable PDF sheet element missing.');
    }

    void sheetEl.offsetHeight;
    const totalHeight = Math.max(sheetEl.scrollHeight, 1122);
    iframe.style.height = `${totalHeight + 40}px`;

    const html2canvasOptions = {
      scale: 2,
      useCORS: true,
      letterRendering: false,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 820,
      windowHeight: totalHeight + 40,
      onclone: (clonedDoc: Document, clonedEl: HTMLElement) => {
        applyIsolatedPdfFontReset(clonedDoc, clonedEl, blueprint.isRtl);
      },
    } as Parameters<typeof html2canvas>[1];

    const canvas = await html2canvas(sheetEl, html2canvasOptions);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const imgWidthMm = pageWidthMm;
    const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    let heightLeft = imgHeightMm;
    let positionY = 0;

    pdf.addImage(imgData, 'PNG', 0, positionY, imgWidthMm, imgHeightMm, undefined, 'FAST');
    heightLeft -= pageHeightMm;

    while (heightLeft > 1) {
      positionY -= pageHeightMm;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, positionY, imgWidthMm, imgHeightMm, undefined, 'FAST');
      heightLeft -= pageHeightMm;
    }

    return pdf.output('blob');
  } finally {
    iframe.remove();
  }
}
