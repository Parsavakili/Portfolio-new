#!/usr/bin/env node
/**
 * Builds `api/index.ts` -- the single file Vercel ships as the serverless
 * function -- from the human-readable modules next to it.
 *
 * WHY A BUNDLE IS REQUIRED
 * ------------------------
 * This file's own header has always said the API entry point must stay
 * self-contained, and that is not a style preference:
 *
 *  - Vercel may treat every file under `api/` as its own function. Helper
 *    modules with no default export then either fail the build or crash at
 *    module load with an opaque `500 FUNCTION_INVOCATION_FAILED`.
 *  - The project is `"type": "module"`, so resolution of `./foo.ts` specifiers
 *    depends entirely on how the platform builds the function.
 *  - A crash while resolving an import happens BEFORE any of our error
 *    handling can run, so it produces no JSON body and no hint -- exactly the
 *    failure mode that was impossible to diagnose.
 *
 * Inlining removes that whole class of problem while keeping the source split
 * into small, testable modules.
 *
 * HOW
 * ---
 * The helper modules are wrapped in a single IIFE so they share one scope (the
 * adapter needs the store's types). Their imports are stripped -- they only use
 * `crypto`, `path` and `createRequire`, which api/index.ts already imports.
 * Their `export` keywords are stripped, and the runtime values index.ts needs
 * are returned from the IIFE.
 *
 * Deterministic and dependency-free: no bundler, no AST, nothing to go wrong.
 *
 * Usage:  node scripts/build-api.mjs          # write api/index.ts
 *         node scripts/build-api.mjs --check  # fail if it is out of date
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'api');
const helpersDir = path.join(apiDir, '_lib');
const entry = path.join(apiDir, 'index.ts');
const BEGIN = '// <<< generated:inlined-helpers >>>';
const END = '// <<< /generated:inlined-helpers >>>';

/** Modules inlined into the entry point, in dependency order. */
const HELPERS = [
  'securityHelpers.ts',
  'boundedMap.ts',
  'adminSessionCookie.ts',
  'chatJobStore.ts',
  'traffic/trafficPolicy.ts',
  'traffic/priorityQueue.ts',
  'traffic/rateLimiter.ts',
  'traffic/providerBreaker.ts',
  'traffic/publicCache.ts',
  'traffic/trafficAdminHelpers.ts',
  'traffic/trafficAdminHandler.ts',
  'ai/discovery/types.ts',
  'ai/discovery/constants.ts',
  'ai/discovery/providers/openaiCompat.ts',
  'ai/discovery/providers/openrouter.ts',
  'ai/discovery/providers/nvidia.ts',
  'ai/discovery/providers/gemini.ts',
  'ai/discovery/providers/cloudflare.ts',
  'ai/discovery/providers/githubModels.ts',
  'ai/discovery/providers/mistral.ts',
  'ai/discovery/providers/index.ts',
  'ai/discovery/classifier.ts',
  'ai/discovery/ranker.ts',
  'ai/discovery/cache.ts',
  'ai/discovery/failoverRunner.ts',
  'ai/discovery/routes.ts',
  'resourceGuard.ts',
  'emailTemplates.ts',
  'firestoreStore.ts',
  'firestoreAdapter.ts',
  'shopLiveHub.ts',
  'flacVirtualStream.ts',
  'modelConfig.ts',
  'ai/responseLanguage.ts',
  'ai/transformTask.ts',
  'aiPromptOptimizer.ts',
  'promptEngine.ts',
  'webScraper.ts',
  'ai/scrape/types.ts',
  'ai/scrape/intent.ts',
  'ai/scrape/extractorHelpers.ts',
  'ai/scrape/extractor.ts',
  'ai/scrape/ranker.ts',
  'ai/scrape/prompt.ts',
  'webScraperEngine/types.ts',
  'webScraperEngine/contentCleaning.ts',
  'webScraperEngine/urlFetchEngine.ts',
  'webScraperEngine/groundingAndSearch.ts',
  'webScraperEngine/imageRelevance.ts',
  'webScraperEngine/featuredImages.ts',
  'webScraperEngine.ts',
  'ai/nvidiaKeyPool.ts',
  'ai/nvidiaChatPayloads.ts',
  'ai/nvidiaStructuredAdapters.ts',
  'ai/nvidiaExecutor.ts',
  'nvidiaCuoptSkills.ts',
  'smartOrchestrator.ts',
  'orchestrator/types.ts',
  'orchestrator/symphonyPlanning.ts',
  'orchestrator/symphonyRunner.ts',
  'orchestrator/agentPlanning.ts',
  'orchestrator/agentRunner.ts',
  'orchestrator/academicWriter.ts',
  'orchestrator.ts',
  'patientAbort.ts',
  'ai/guestQuota.ts',
  'ai/geminiConfig.ts',
  'ai/attachments.ts',
  'ai/geminiClient.ts',
  'ai/geminiStreamClient.ts',
  'ai/promptRefinerSchema.ts',
  'ai/promptRefiner.ts',
  'ai/chatStage2Prep.ts',
  'ai/llmGatewayTypes.ts',
  'ai/llmGatewayStream.ts',
  'ai/chatExecution.ts',
  'ai/chatHandler.ts',
  'ai/adminHandlers.ts',
  'ai/llmGatewayCatalog.ts',
  'ai/llmGatewayPolicy.ts',
  'ai/llmGatewayChatHandler.ts',
  'aiDiagnostics.ts',
  'spiderGateway.ts',
  'healthTree/types.ts',
  'healthTree/masking.ts',
  'healthTree/vercelProbes.ts',
  'healthTree/subsystemProbes.ts',
  'healthTree/renderProbes.ts',
  'healthTree/handler.ts',
];

/** Runtime values api/index.ts pulls out of the inlined block. */
const NEEDED = [
  'FLAC_COMPACT_HEADER_BYTES',
  'FLAC_PROBESIZE_THRESHOLD',
  'buildAdminNotificationEmail',
  'buildContactAdminAlertEmail',
  'buildContactAdminReplyEmail',
  'buildContactVisitorAutoReplyEmail',
  'buildCustomerAdminReplyEmail',
  'buildCustomerOrderPlacedEmail',
  'buildCustomerOrderStatusEmail',
  'buildCustomerPaymentProofEmail',
  'buildEmailOtpVerificationEmail',
  'buildGuestbookAdminAlertEmail',
  'buildSecurityHeaders',
  'createFirestoreAdapter',
  'createFirestoreDocStoreDetailed',
  'createShopLiveHub',
  'decryptSecretDetailed',
  'decryptSecretValue',
  'detectMediaFromBytes',
  'encryptSecretValue',
  'formatSseFrame',
  'inferStreamMediaContentType',
  'inspectFlacPrefix',
  'isAllowedPublicMediaUrl',
  'isAllowedPublicSmtpHost',
  'isAllowedPublicWebhookUrl',
  'normalizeSmtpPort',
  'normalizeSmtpSecure',
  'parseContentDispositionFilename',
  'parseHttpByteRange',
  'planVirtualFlacSlice',
  'readFlacBlockHeader',
  'readServiceAccount',
  'resolveAndValidatePublicMediaUrl',
  'resolveAndValidateSmtpHost',
  'resolveAndValidateWebhookUrl',
  'resolveMediaProbeInfo',
  'resolveSmtpTlsOptions',
  'resolveTrustedClientIp',
  'sanitizeEmailHeaderValue',
  'sanitizeSmtpErrorDetail',
  'signShopLiveTicket',
  'verifyShopLiveTicket',
  'withinDocLimit',
  'AI_DEFAULT_ADMIN_CONFIG',
  'buildOptimizedPromptPackage',
  'cleanRawUserPrompt',
  'findMatchedBlockedTopic',
  'handleGeminiAiChat',
  'handleGeminiAdminStatus',
  'handleGeminiAdminTestChat',
  'handleGeminiGuestQuota',
  'handleGeminiPromptPreview',
  'refineUserPrompt',
  'handleLlmGatewayChat',
  'handleLlmGatewayModels',
  'handleTierPolicyGet',
  'handleTierPolicyUpdate',
  'handleTierQuotaGet',
  'handleSpiderCrawlProxy',
  'appendAiRequestLog',
  'attachAiRequestRecorder',
  'getAiRequestLog',
  'listAiDiagnosticModels',
  'pingAiModel',
  'runOrchestrationDiagnosticsSmoke',
  'sanitizeAiDiagnosticError',
  'createRenderMemoryGuardMiddleware',
  'startResourceMonitor',
  'sampleResourceTelemetry',
  'handleHealthCheck',
  'handleHealthTreeRequest',
];

/**
 * Converts a module into plain statements that work inside a shared IIFE.
 * Strips local imports (satisfied by the entry point's own imports) and the
 * `export` keyword, but leaves everything else exactly as written.
 */
function inlineModule(file) {
  const source = fs.readFileSync(path.join(helpersDir, file), 'utf8');
  const stripped = source
    // Drop the import block(s) entirely; the entry point supplies these.
    .replace(/^import[\s\S]*?from\s+'[^']*';\s*$/gm, '')
    // A bare `import 'x';` has no `from` clause.
    .replace(/^import\s+'[^']*';\s*$/gm, '')
    // Drop barrel re-export statements (submodules are inlined directly).
    .replace(/^export\s+(?:type\s+)?\{[\s\S]*?\}\s+from\s+'[^']*';\s*$/gm, '')
    .replace(/^export\s+\*\s+from\s+'[^']*';\s*$/gm, '')
    // Exports become module-local declarations inside the IIFE.
    .replace(/^export\s+(?=(?:interface|type|const|let|class|function|async|abstract))/gm, '')
    // `export { a, b }` / `export type { ... }` lists are not needed in place.
    .replace(/^export\s+(?:type\s+)?\{[\s\S]*?\};?\s*$/gm, '')
    .replace(/^\s*$/gm, (m) => m)
    .trim();

  for (const name of NEEDED) {
    if (!new RegExp(`(function|const|class)\\s+${name}\\b`).test(stripped)) {
      // Not every needed export lives in every module; only argue about the
      // module that actually declares it.
      continue;
    }
  }

  return `  // ---- inlined from api/_lib/${file} --------------------------------------
${stripped
  .split('\n')
  .map((line) => (line.trim() === '' ? '' : `  ${line}`))
  .join('\n')}`;
}

function build() {
  const entrySource = fs.readFileSync(entry, 'utf8');

  if (!entrySource.includes(BEGIN) || !entrySource.includes(END)) {
    throw new Error(
      `api/index.ts is missing the generated markers. Add:\n${BEGIN}\n${END}\nwhere the helpers should be inlined.`
    );
  }

  const body = HELPERS.map(inlineModule).join('\n\n');
  const returns = NEEDED.join(',\n    ');
  const generated = [
    BEGIN,
    '// GENERATED by scripts/build-api.mjs -- edit the helper modules, not this',
    '// block, then re-run the script. Keeping the helpers inlined is what makes',
    '// the deployed function self-contained (see the script for why).',
    'const {',
    `  ${returns.replace(/\n {4}/g, '\n  ')},`,
    '} = (() => {',
    body,
    '',
    '  return {',
    ...NEEDED.map((name) => `    ${name},`),
    '  };',
    '})();',
    END,
  ].join('\n');

  const start = entrySource.indexOf(BEGIN);
  const end = entrySource.indexOf(END) + END.length;
  const next =
    entrySource.slice(0, start) + generated + entrySource.slice(end);

  return { next, previous: entrySource };
}

const { next, previous } = build();

/**
 * Hard guarantee: the shipped entry point must contain no relative imports and
 * no cross-file references. Vercel compiles api/index.ts to api/index.js and
 * uploads ONLY that file, so any `import './helper.ts'` resolves to a path that
 * does not exist in the function bundle and crashes at module load with
 * `ERR_MODULE_NOT_FOUND` -> an opaque 500 with no body.
 */
function assertSelfContained(source) {
  const problems = [];
  const relativeImport = /^\s*(?:import|export)[^\n]*from\s+['"]\.{1,2}\//gm;
  for (const match of source.matchAll(relativeImport)) {
    problems.push(`relative import: ${match[0].trim()}`);
  }
  if (problems.length > 0) {
    console.error('api/index.ts is NOT self-contained:');
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error(
      '\nInline the helper (see scripts/build-api.mjs) instead of importing it.'
    );
    process.exit(1);
  }
}

function assertAllHelperImportsInlined() {
  const helperSet = new Set(HELPERS);
  const problems = [];
  const resolveLocal = (fromFile, spec) => {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
    if (base.endsWith('.ts') && fs.existsSync(path.join(helpersDir, base))) return base;
    if (fs.existsSync(path.join(helpersDir, `${base}.ts`))) return `${base}.ts`;
    if (fs.existsSync(path.join(helpersDir, base, 'index.ts'))) return `${base}/index.ts`;
    return null;
  };
  const isPureBarrel = (src) =>
    !/^\s*(?:export\s+)?(?:async\s+)?(?:function|const|let|class|interface|type)\s+[A-Za-z0-9_]/m.test(src);

  const visitedBarrels = new Set();
  const checkTarget = (fromFile, target, viaBarrel) => {
    if (helperSet.has(target)) {
      if (!viaBarrel && HELPERS.indexOf(target) > HELPERS.indexOf(fromFile)) {
        problems.push(`order issue: ${fromFile} imports later helper ${target}`);
      }
      return;
    }
    const targetSrc = fs.readFileSync(path.join(helpersDir, target), 'utf8');
    if (isPureBarrel(targetSrc) && !visitedBarrels.has(target)) {
      visitedBarrels.add(target);
      for (const m of targetSrc.matchAll(/export\s+(?!type\b)(?:\{[\s\S]*?\}|\*)\s+from\s+'(\.\.?\/[^']+)'/g)) {
        const sub = resolveLocal(target, m[1]);
        if (sub) checkTarget(fromFile, sub, true);
      }
      return;
    }
    if (!isPureBarrel(targetSrc)) {
      problems.push(`missing helper in HELPERS: ${fromFile} -> ${target}`);
    }
  };

  for (const file of HELPERS) {
    const source = fs.readFileSync(path.join(helpersDir, file), 'utf8');
    const importRe = /^(?:import|export)\s+(?!type\b)[\s\S]*?from\s+'(\.\.?\/[^']+)'/gm;
    for (const match of source.matchAll(importRe)) {
      const resolved = resolveLocal(file, match[1]);
      if (!resolved) {
        problems.push(`unresolved import: ${file} -> ${match[1]}`);
        continue;
      }
      checkTarget(file, resolved, false);
    }
  }

  if (problems.length > 0) {
    console.error('scripts/build-api.mjs HELPERS check failed:');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
}

const check = process.argv.includes('--check');

if (check) {
  assertAllHelperImportsInlined();
  assertSelfContained(previous);
  if (next !== previous) {
    console.error(
      'api/index.ts is out of date. Run: node scripts/build-api.mjs'
    );
    process.exit(1);
  }
  console.log('api/index.ts is up to date and self-contained.');
  process.exit(0);
}

assertAllHelperImportsInlined();
if (next === previous) {
  console.log('api/index.ts already up to date.');
  process.exit(0);
}

assertSelfContained(next);
fs.writeFileSync(entry, next, 'utf8');
console.log(`api/index.ts rebuilt (${previous.length} -> ${next.length} bytes).`);
