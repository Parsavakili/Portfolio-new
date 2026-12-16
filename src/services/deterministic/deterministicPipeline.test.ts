import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSafeMathExpression,
  evaluateUnitConversion,
  formatAndValidateJson,
  formatAndValidateCsv,
  formatAndValidateYaml,
  parseSlashCommand,
  analyzePromptPreRoute,
  validateOutboundUrl,
  redactPiiDeterministic,
  checkKeywordModeration,
  validateAndRepairJsonSchema,
  pruneConversationHistory,
  exportAsMarkdown,
  exportAsCsv,
  exportAsExcelSpreadsheetXml,
  exportAsLatexDocument,
  exportAsBibtex,
  runDeterministicPreProcessor,
  cacheDeterministicResponse,
  MemoryResponseCacheAdapter,
  TokenTelemetryStore,
  MemoryTelemetryAdapter,
} from './index';

describe('Phase 1 Deterministic Engine (Zero-Token Offloading)', () => {
  it('evaluates math & unit conversions safely without eval', () => {
    assert.equal(evaluateSafeMathExpression('(12 + 8) * 3 - 4^2'), 44);
    assert.equal(evaluateSafeMathExpression('sqrt(144) + log10(1000)'), 15);
    assert.equal(evaluateSafeMathExpression('process.exit(1)'), null);
    assert.equal(evaluateSafeMathExpression('1 / 0'), null);

    const temp = evaluateUnitConversion('100 C to F');
    assert.ok(temp && temp.value === 212);

    const dist = evaluateUnitConversion('5 km to m');
    assert.ok(dist && dist.value === 5000);
  });

  it('validates and formats JSON, CSV, and YAML deterministically', () => {
    const jsonOk = formatAndValidateJson('{"a":1,"b":[2,3]}');
    assert.equal(jsonOk.valid, true);
    assert.match(jsonOk.formatted, /"a": 1/);

    const csvOk = formatAndValidateCsv('name,score\nParsa,99\nAli,95');
    assert.equal(csvOk.valid, true);
    assert.match(csvOk.summary, /3 rows × 2 columns/);

    const yamlBad = formatAndValidateYaml('\tkey: value');
    assert.equal(yamlBad.valid, false);
  });

  it('parses slash commands with positional args and flags', () => {
    const cmd = parseSlashCommand('/crawl https://example.com --depth=2 --js');
    assert.ok(cmd);
    assert.equal(cmd.command, 'crawl');
    assert.equal(cmd.isKnown, true);
    assert.deepEqual(cmd.positional, ['https://example.com']);
    assert.equal(cmd.flags.depth, '2');
    assert.equal(cmd.flags.js, true);
  });

  it('detects Persian RTL vs English LTR and routes lightweight queries around heavy routers', () => {
    const fa = analyzePromptPreRoute('سلام، وضعیت پروژه چطوره؟');
    assert.equal(fa.language, 'fa');
    assert.equal(fa.direction, 'rtl');
    assert.equal(fa.skipHeavyRouter, true);

    const heavy = analyzePromptPreRoute(
      'Write a full IEEE LaTeX paper comparing MILP cuOpt routing and stochastic differential equations with TypeScript code ```ts\nconst x = 1;\n```'
    );
    assert.equal(heavy.language, 'en');
    assert.equal(heavy.routeTier, 'heavy');
    assert.equal(heavy.skipHeavyRouter, false);
  });

  it('enforces SSRF protection, domain allowlist/blocklist, PII redaction, and keyword moderation', () => {
    assert.equal(validateOutboundUrl('http://127.0.0.1:8080/admin').allowed, false);
    assert.equal(validateOutboundUrl('http://169.254.169.254/latest/meta-data').allowed, false);
    assert.equal(validateOutboundUrl('http://[::1]/secret').allowed, false);
    assert.equal(validateOutboundUrl('file:///etc/passwd').allowed, false);
    assert.equal(
      validateOutboundUrl('https://docs.nvidia.com/cuopt', {
        allowlistDomains: ['nvidia.com'],
      }).allowed,
      true
    );
    assert.equal(
      validateOutboundUrl('https://evil.example.com', {
        blocklistDomains: ['example.com'],
      }).allowed,
      false
    );

    const pii = redactPiiDeterministic(
      'Email me at test@example.com, phone +989121234567, key sk-1234567890abcdefghijklmno'
    );
    assert.equal(pii.redactionCount, 3);
    assert.match(pii.redactedText, /\[REDACTED_EMAIL\]/);
    assert.match(pii.redactedText, /\[REDACTED_PHONE\]/);
    assert.match(pii.redactedText, /\[REDACTED_API_KEY\]/);

    const mod = checkKeywordModeration('forbidden_secret_word test', [
      'forbidden_secret_word',
    ]);
    assert.equal(mod.allowed, false);
  });

  it('repairs malformed JSON schemas, prunes conversation history, and exports files deterministically', () => {
    const repaired = validateAndRepairJsonSchema<{ name: string; count: number }>(
      '```json\n{"name": "Orca", "count": "42",}\n```',
      {
        name: { type: 'string', required: true },
        count: { type: 'number', required: true },
      }
    );
    assert.equal(repaired.ok, true);
    assert.equal(repaired.repaired, true);
    assert.equal(repaired.data?.count, 42);

    const pruned = pruneConversationHistory(
      [
        { role: 'system', content: 'You are helpful.' },
        ...Array.from({ length: 12 }, (_, idx) => ({
          role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
          content: `Turn ${idx} ` + 'x'.repeat(200),
        })),
      ],
      { maxTokenBudget: 400, maxTurns: 3 }
    );
    assert.equal(pruned.messages[0].role, 'system');
    assert.ok(pruned.droppedCount > 0);
    assert.ok(pruned.savedTokens > 0);

    assert.match(
      exportAsMarkdown('Report', [{ heading: 'Intro', body: 'Hello' }]).content,
      /# Report/
    );
    assert.ok(
      exportAsCsv('Metrics', ['A', 'B'], [[1, 'x']]).content.startsWith('\uFEFF')
    );
    assert.match(
      exportAsExcelSpreadsheetXml('Sheet', ['Col'], [[42]]).content,
      /<Workbook/
    );
    assert.match(
      exportAsLatexDocument({
        title: 'Test Paper',
        authors: ['Parsa Vakili'],
        abstract: 'Summary',
        sections: [{ heading: 'Method', body: 'Details' }],
      }).content,
      /\\documentclass\[conference\]\{IEEEtran\}/
    );
    assert.match(
      exportAsBibtex('refs', [
        { key: 'vakili2026', title: 'Test', author: 'Vakili, P.', year: 2026 },
      ]).content,
      /@article\{vakili2026/
    );
  });

  it('handles zero-token math, cache hits, and telemetry tracking end-to-end', async () => {
    const cache = new MemoryResponseCacheAdapter();
    const telemetry = new TokenTelemetryStore(new MemoryTelemetryAdapter());

    const mathHit = await runDeterministicPreProcessor('25 * 4 + 10', {
      cacheAdapter: cache,
      telemetryStore: telemetry,
    });
    assert.equal(mathHit.handled, true);
    assert.equal(mathHit.handlerKind, 'math');
    assert.equal(mathHit.directResponse, '**110**');
    assert.ok(telemetry.getSnapshot().tokensSavedByDeterministicOffload > 0);

    cacheDeterministicResponse({
      prompt: 'What is MiniCCS?',
      response: 'MiniCCS is an automotive embedded telemetry controller.',
      modelId: 'orcarouter/free',
      scope: 'test',
      cacheAdapter: cache,
    });

    const cacheHit = await runDeterministicPreProcessor('  what is miniccs?  ', {
      cacheScope: 'test',
      cacheAdapter: cache,
      telemetryStore: telemetry,
    });
    assert.equal(cacheHit.handled, true);
    assert.equal(cacheHit.handlerKind, 'cache');
    assert.ok(telemetry.getSnapshot().tokensSavedByCache > 0);

    telemetry.recordCrawlCompressionSaving(10_000, 2_500);
    assert.equal(telemetry.getSnapshot().tokensSavedByCrawlCompression, 7_500);
  });
});
