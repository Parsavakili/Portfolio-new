import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseScrapeIntent } from './intent';

describe('scrape/intent', () => {
  it('extracts normalized URLs, detects single-page scope, and parses JSON/table/links formats', () => {
    const jsonIntent = parseScrapeIntent(
      'Extract product names and prices from https://shop.example.com/item#frag, as JSON only this page',
    );
    assert.deepEqual(jsonIntent.urls, ['https://shop.example.com/item']);
    assert.equal(jsonIntent.scope, 'single_page');
    assert.equal(jsonIntent.requestedFormat, 'json');
    assert.ok(jsonIntent.keywords.includes('product') || jsonIntent.keywords.includes('prices'));

    const faTable = parseScrapeIntent(
      'فقط همین صفحه https://example.com/specs را بخوان و مشخصات را به صورت جدول بده',
    );
    assert.equal(faTable.scope, 'single_page');
    assert.equal(faTable.requestedFormat, 'table');
    assert.ok(faTable.keywords.includes('مشخصات'));

    const linksIntent = parseScrapeIntent('List all links on https://docs.example.com');
    assert.equal(linksIntent.requestedFormat, 'links');
    assert.equal(linksIntent.wantsLinks, true);
  });

  it('detects crawl scope only when explicitly requested or via crawl command opts', () => {
    const crawlIntent = parseScrapeIntent('Crawl the entire site https://docs.example.com');
    assert.equal(crawlIntent.scope, 'crawl');

    const cmdSingle = parseScrapeIntent('https://docs.example.com', {
      strategy: 'single',
      maxDepth: 0,
      maxPages: 1,
    });
    assert.equal(cmdSingle.scope, 'single_page');

    const cmdMulti = parseScrapeIntent('https://docs.example.com', {
      strategy: 'bfs',
      maxDepth: 1,
      maxPages: 5,
    });
    assert.equal(cmdMulti.scope, 'crawl');
  });

  it('treats camelCase link keys (hasIanaLink) as an explicit link request', () => {
    const intent = parseScrapeIntent(
      'From https://example.com, return ONLY a JSON object with keys "title" and "hasIanaLink" (boolean). Nothing else.',
    );
    assert.equal(intent.wantsLinks, true);
  });
});
