import type { CompiledDocumentBlueprint } from './sharedTemplate';

export async function generateWordDocxBlob(blueprint: CompiledDocumentBlueprint): Promise<Blob> {
  const docx = await import('docx');
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = docx;

  const isRtl = blueprint.isRtl;
  const bodyAlign = isRtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const fontName = isRtl ? 'Tahoma' : 'Calibri';

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [
    new Paragraph({
      bidirectional: isRtl,
      alignment: bodyAlign,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: blueprint.title,
          bold: true,
          size: 36,
          color: '0F172A',
          font: fontName,
          rightToLeft: isRtl,
        }),
      ],
    }),
    new Paragraph({
      bidirectional: isRtl,
      alignment: bodyAlign,
      spacing: { after: 280 },
      border: {
        bottom: {
          color: '0284C7',
          space: 8,
          style: BorderStyle.SINGLE,
          size: 12,
        },
      },
      children: [
        new TextRun({
          text: blueprint.subtitle,
          italics: true,
          size: 20,
          color: '475569',
          font: fontName,
          rightToLeft: isRtl,
        }),
      ],
    }),
  ];

  blueprint.blocks.forEach((block, idx) => {
    if (idx === 0 && block.kind === 'heading' && block.level === 1 && block.text === blueprint.title) {
      return;
    }

    switch (block.kind) {
      case 'heading': {
        const headingLevel =
          block.level === 1
            ? HeadingLevel.HEADING_1
            : block.level === 2
              ? HeadingLevel.HEADING_2
              : HeadingLevel.HEADING_3;
        const size = block.level === 1 ? 30 : block.level === 2 ? 26 : 23;
        children.push(
          new Paragraph({
            heading: headingLevel,
            bidirectional: isRtl,
            alignment: bodyAlign,
            spacing: { before: 240, after: 120 },
            children: [
              new TextRun({
                text: block.text,
                bold: true,
                size,
                color: block.level === 2 ? '0369A1' : '0F172A',
                font: fontName,
                rightToLeft: isRtl,
              }),
            ],
          })
        );
        break;
      }
      case 'paragraph':
        children.push(
          new Paragraph({
            bidirectional: isRtl,
            alignment: bodyAlign,
            spacing: { after: 140, line: 320 },
            children: [
              new TextRun({
                text: block.text,
                size: 22,
                color: '1E293B',
                font: fontName,
                rightToLeft: isRtl,
              }),
            ],
          })
        );
        break;
      case 'bullets':
        for (const item of block.items) {
          children.push(
            new Paragraph({
              bidirectional: isRtl,
              alignment: bodyAlign,
              bullet: { level: 0 },
              spacing: { after: 80, line: 300 },
              children: [
                new TextRun({
                  text: item,
                  size: 22,
                  color: '1E293B',
                  font: fontName,
                  rightToLeft: isRtl,
                }),
              ],
            })
          );
        }
        break;
      case 'numbered':
        block.items.forEach((item, numIdx) => {
          children.push(
            new Paragraph({
              bidirectional: isRtl,
              alignment: bodyAlign,
              spacing: { after: 80, line: 300 },
              children: [
                new TextRun({
                  text: `${numIdx + 1}. `,
                  bold: true,
                  size: 22,
                  color: '0369A1',
                  font: fontName,
                  rightToLeft: isRtl,
                }),
                new TextRun({
                  text: item,
                  size: 22,
                  color: '1E293B',
                  font: fontName,
                  rightToLeft: isRtl,
                }),
              ],
            })
          );
        });
        break;
      case 'quote':
        children.push(
          new Paragraph({
            bidirectional: isRtl,
            alignment: bodyAlign,
            spacing: { before: 120, after: 140 },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F0F9FF' },
            border: isRtl
              ? { right: { color: '0284C7', space: 10, style: BorderStyle.SINGLE, size: 18 } }
              : { left: { color: '0284C7', space: 10, style: BorderStyle.SINGLE, size: 18 } },
            children: [
              new TextRun({
                text: block.text,
                italics: true,
                size: 22,
                color: '0C4A6E',
                font: fontName,
                rightToLeft: isRtl,
              }),
            ],
          })
        );
        break;
      case 'code': {
        const codeLines = block.code.split('\n');
        children.push(
          new Paragraph({
            bidirectional: false,
            alignment: AlignmentType.LEFT,
            spacing: { before: 120, after: 40 },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: '1E293B' },
            children: [
              new TextRun({
                text: ` ${block.language.toUpperCase()} `,
                bold: true,
                size: 18,
                color: '38BDF8',
                font: 'Consolas',
              }),
            ],
          })
        );
        for (const cl of codeLines) {
          children.push(
            new Paragraph({
              bidirectional: false,
              alignment: AlignmentType.LEFT,
              spacing: { after: 20 },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: '0F172A' },
              children: [
                new TextRun({
                  text: cl || ' ',
                  size: 18,
                  color: 'E2E8F0',
                  font: 'Consolas',
                }),
              ],
            })
          );
        }
        break;
      }
      case 'table': {
        const headerRow = new TableRow({
          tableHeader: true,
          children: block.headers.map(
            (header) =>
              new TableCell({
                shading: { type: ShadingType.CLEAR, color: 'auto', fill: '0F172A' },
                children: [
                  new Paragraph({
                    bidirectional: isRtl,
                    alignment: bodyAlign,
                    children: [
                      new TextRun({
                        text: header,
                        bold: true,
                        size: 20,
                        color: 'FFFFFF',
                        font: fontName,
                        rightToLeft: isRtl,
                      }),
                    ],
                  }),
                ],
              })
          ),
        });
        const dataRows = block.rows.map(
          (row, rIdx) =>
            new TableRow({
              children: row.map(
                (cell) =>
                  new TableCell({
                    shading:
                      rIdx % 2 === 1
                        ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' }
                        : undefined,
                    children: [
                      new Paragraph({
                        bidirectional: isRtl,
                        alignment: bodyAlign,
                        children: [
                          new TextRun({
                            text: cell,
                            size: 20,
                            color: '1E293B',
                            font: fontName,
                            rightToLeft: isRtl,
                          }),
                        ],
                      }),
                    ],
                  })
              ),
            })
        );
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            visuallyRightToLeft: isRtl,
            rows: [headerRow, ...dataRows],
          })
        );
        break;
      }
      case 'divider':
        children.push(
          new Paragraph({
            spacing: { before: 120, after: 120 },
            border: {
              bottom: { color: 'CBD5E1', space: 4, style: BorderStyle.SINGLE, size: 6 },
            },
            children: [],
          })
        );
        break;
    }
  });

  const doc = new Document({
    title: blueprint.title,
    creator: 'AI Assistant',
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}
