export type {
  AgenticDocumentFormat,
  ParsedDocumentDeliverable,
  DocumentMessageSegment,
  DocumentBlock,
  CompiledSlideBlueprint,
  CompiledDocumentBlueprint,
} from './export/sharedTemplate';

export {
  containsRtlScript,
  stripInlineMarkdown,
  normalizeDocumentFormat,
  buildSafeExportFilename,
  extractDocumentDeliverables,
  parseDocumentBlueprintFromMarkdown,
} from './export/sharedTemplate';

export {
  buildPrintableHtmlDocument,
  applyIsolatedPdfFontReset,
  generatePdfBlob,
} from './export/pdfExport';

export { generateWordDocxBlob } from './export/docxExport';
export { generatePowerPointPptxBlob } from './export/pptxExport';

import {
  buildSafeExportFilename,
  parseDocumentBlueprintFromMarkdown,
  type AgenticDocumentFormat,
} from './export/sharedTemplate';
import { generatePdfBlob } from './export/pdfExport';
import { generateWordDocxBlob } from './export/docxExport';
import { generatePowerPointPptxBlob } from './export/pptxExport';

export async function downloadAgenticDocument(options: {
  format: AgenticDocumentFormat;
  markdown: string;
  title?: string;
  filename?: string;
}): Promise<{ filename: string; slideCount: number; blockCount: number }> {
  const blueprint = parseDocumentBlueprintFromMarkdown(options.markdown, options.title);
  const filename = buildSafeExportFilename(options.filename, options.format, blueprint.title);

  let blob: Blob;
  if (options.format === 'docx') {
    blob = await generateWordDocxBlob(blueprint);
  } else if (options.format === 'pptx') {
    blob = await generatePowerPointPptxBlob(blueprint);
  } else {
    blob = await generatePdfBlob(blueprint);
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return {
    filename,
    slideCount: blueprint.slides.length,
    blockCount: blueprint.blocks.length,
  };
}
