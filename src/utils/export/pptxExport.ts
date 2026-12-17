import type { CompiledDocumentBlueprint } from './sharedTemplate';

export async function generatePowerPointPptxBlob(
  blueprint: CompiledDocumentBlueprint
): Promise<Blob> {
  const pptxModule = await import('pptxgenjs');
  const PptxGenJS = pptxModule.default;
  const pptx = new PptxGenJS();

  pptx.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 inches
  pptx.title = blueprint.title;
  pptx.author = 'AI Assistant';
  pptx.rtlMode = blueprint.isRtl;

  const isRtl = blueprint.isRtl;
  const align: 'left' | 'right' = isRtl ? 'right' : 'left';
  const fontFace = isRtl ? 'Tahoma' : 'Calibri';

  blueprint.slides.forEach((slideSpec, index) => {
    const slide = pptx.addSlide();

    if (slideSpec.isCover) {
      slide.background = { color: '0F172A' };
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: 13.33,
        h: 0.16,
        fill: { color: '06B6D4' },
        line: { color: '06B6D4' },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: isRtl ? 12.98 : 0,
        y: 0.16,
        w: 0.35,
        h: 7.34,
        fill: { color: '0284C7' },
        line: { color: '0284C7' },
      });
      slide.addText(
        isRtl ? 'ارائه هوشمند تولیدشده با هوش مصنوعی' : 'AI AGENTIC PRESENTATION',
        {
          x: 0.9,
          y: 1.75,
          w: 11.4,
          h: 0.5,
          fontSize: 13,
          bold: true,
          color: '38BDF8',
          fontFace,
          align,
          rtlMode: isRtl,
        }
      );
      slide.addText(slideSpec.title, {
        x: 0.9,
        y: 2.35,
        w: 11.4,
        h: 1.9,
        fontSize: 34,
        bold: true,
        color: 'F8FAFC',
        fontFace,
        align,
        valign: 'top',
        rtlMode: isRtl,
      });
      if (slideSpec.subtitle) {
        slide.addText(slideSpec.subtitle, {
          x: 0.9,
          y: 4.5,
          w: 11.4,
          h: 1.0,
          fontSize: 16,
          color: 'CBD5E1',
          fontFace,
          align,
          rtlMode: isRtl,
        });
      }
      return;
    }

    // Content Slide
    slide.background = { color: 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 1.08,
      fill: { color: '0F172A' },
      line: { color: '0F172A' },
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 1.08,
      w: 13.33,
      h: 0.06,
      fill: { color: '06B6D4' },
      line: { color: '06B6D4' },
    });
    slide.addText(slideSpec.title, {
      x: 0.65,
      y: 0.18,
      w: 12.0,
      h: 0.72,
      fontSize: 22,
      bold: true,
      color: 'F8FAFC',
      fontFace,
      align,
      valign: 'middle',
      rtlMode: isRtl,
    });

    let cursorY = 1.4;

    if (slideSpec.quote) {
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.65,
        y: cursorY,
        w: 12.0,
        h: 0.85,
        fill: { color: 'F0F9FF' },
        line: { color: '0284C7', width: 1 },
      });
      slide.addText(slideSpec.quote, {
        x: 0.85,
        y: cursorY + 0.08,
        w: 11.6,
        h: 0.7,
        fontSize: 14,
        italic: true,
        color: '0C4A6E',
        fontFace,
        align,
        valign: 'middle',
        rtlMode: isRtl,
      });
      cursorY += 1.05;
    }

    if (slideSpec.bullets.length > 0) {
      const bulletHeight = slideSpec.table || slideSpec.codeSnippet ? 2.2 : 5.2;
      slide.addText(
        slideSpec.bullets.slice(0, 7).map((text) => ({
          text,
          options: {
            bullet: true,
            paraSpaceAfter: 10,
            color: '1E293B',
            fontSize: 16,
            fontFace,
            rtlMode: isRtl,
          },
        })),
        {
          x: 0.75,
          y: cursorY,
          w: 11.8,
          h: Math.min(bulletHeight, 6.8 - cursorY),
          align,
          valign: 'top',
          rtlMode: isRtl,
        }
      );
      cursorY += Math.min(bulletHeight, 2.3);
    }

    if (slideSpec.table && slideSpec.table.headers.length > 0) {
      const tableRows = [
        slideSpec.table.headers.map((h) => ({
          text: h,
          options: {
            bold: true,
            color: 'FFFFFF',
            fill: { color: '0F172A' },
            fontFace,
            fontSize: 12,
            align,
          },
        })),
        ...slideSpec.table.rows.slice(0, 6).map((row, rIdx) =>
          row.map((cell) => ({
            text: cell,
            options: {
              color: '1E293B',
              fill: { color: rIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF' },
              fontFace,
              fontSize: 11.5,
              align,
            },
          }))
        ),
      ];
      slide.addTable(tableRows, {
        x: 0.7,
        y: Math.min(cursorY, 4.1),
        w: 11.9,
        border: { type: 'solid', color: 'CBD5E1', pt: 0.75 },
        autoPage: false,
      });
    } else if (slideSpec.codeSnippet) {
      const snippetText = slideSpec.codeSnippet.code
        .split('\n')
        .slice(0, 14)
        .join('\n');
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.7,
        y: Math.min(cursorY, 3.8),
        w: 11.9,
        h: Math.max(1.8, 6.7 - Math.min(cursorY, 3.8)),
        fill: { color: '0F172A' },
        line: { color: '334155', width: 1 },
      });
      slide.addText(snippetText, {
        x: 0.9,
        y: Math.min(cursorY, 3.8) + 0.15,
        w: 11.5,
        h: Math.max(1.5, 6.4 - Math.min(cursorY, 3.8)),
        fontSize: 11,
        fontFace: 'Consolas',
        color: 'E2E8F0',
        align: 'left',
        valign: 'top',
      });
    }

    // Footer slide number
    slide.addText(`${index + 1} / ${blueprint.slides.length}`, {
      x: isRtl ? 0.5 : 11.5,
      y: 7.02,
      w: 1.3,
      h: 0.3,
      fontSize: 10,
      color: '64748B',
      fontFace,
      align: isRtl ? 'left' : 'right',
    });
  });

  const arrayBuffer = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  return new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}
