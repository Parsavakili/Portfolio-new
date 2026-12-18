import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractStructuredPage } from './extractor';
import { parseScrapeIntent } from './intent';
import { selectRelevantSections } from './ranker';

describe('scrape/ranker', () => {
  it('retains a late-page pricing table matching user keywords instead of blindly slicing from top', () => {
    const filler = Array.from(
      { length: 12 },
      (_, i) => `<h2>Background Chapter ${i + 1}</h2><p>${'General filler text about history. '.repeat(25)}</p>`,
    ).join('\n');
    const html = `
      <html>
        <head><title>Long Hardware Guide</title></head>
        <body>
          <p>Overview of microcontroller boards.</p>
          ${filler}
          <h2>Pricing Table</h2>
          <table>
            <tr><th>Model</th><th>Price</th></tr>
            <tr><td>STM32F407</td><td>$9.50</td></tr>
          </table>
        </body>
      </html>
    `;

    const page = extractStructuredPage({ html, url: 'https://docs.example.com/guide' });
    const intent = parseScrapeIntent('Extract the pricing table for STM32F407 as a table from https://docs.example.com/guide');
    const ranked = selectRelevantSections(page, intent, 1200);

    assert.ok(ranked.selectedMarkdown.includes('STM32F407'));
    assert.ok(ranked.selectedMarkdown.includes('$9.50'));
    assert.equal(ranked.diagnostics.truncated, true);
    assert.ok(ranked.diagnostics.includedChars <= 1200);
    assert.ok(ranked.diagnostics.originalChars > ranked.diagnostics.includedChars);
  });
});
