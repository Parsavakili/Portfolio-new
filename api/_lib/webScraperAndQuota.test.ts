import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySlidingHistoryWindow,
  buildArtifactSystemDirective,
  buildCurrentDateContextBlock,
  detectArtifactIntent,
  determineScrapeMode,
  evaluateStage1PreFilter,
  normalizeImageQueries,
  normalizeSearchQueries,
  shouldEnableGoogleSearch,
} from './promptEngine';
import {
  GEMINI_MODELS,
  MAIN_MODEL_CHAIN,
  MAX_TOKENS_FOOTER_FA,
  REFINER_AUDIO_MODEL,
  REFINER_TEXT_MODEL,
  STAGE1_TIMEOUT_MS,
  STAGE1_TOKEN_CONFIG,
  STAGE2_CHUNK_IDLE_TIMEOUT_MS,
  STAGE2_FIRST_CHUNK_TIMEOUT_MS,
  STAGE2_PER_ATTEMPT_FIRST_CHUNK_TIMEOUT_MS,
  STAGE2_TOKEN_CONFIG,
  STAGE2_TOTAL_FIRST_CHUNK_BUDGET_MS,
  STREAM_TIMEOUT_MS,
  discoverAvailableGeminiFlashModel,
  discoverAvailableGeminiFlashModels,
  evictWorkingModel,
  extractGeminiErrorDiagnostics,
  getCachedWorkingModel,
  isRetryableGeminiModelError,
  isThinkingConfigArgumentError,
  modelSupportsThinkingConfig,
  recordWorkingModel,
  resetWorkingModelCacheForTests,
  resolveMainFallbackChain,
  resolveStage1FallbackChain,
  selectDiscoveredGeminiFlashModel,
  selectDiscoveredGeminiFlashModels,
  shouldStripThinkingConfigOn400,
} from './modelConfig';
import {
  cleanJinaMarkdownContent,
  cleanSearchQueryForImageLookup,
  deduplicateAndFormatGroundingSources,
  detectExplicitUrlMediaRequests,
  extractDistinctiveImageAnchorQuery,
  isDisallowedFeaturedImageCandidate,
  isGoogleGroundingRedirectHost,
  isNoiseOrBoilerplateLink,
  isSafePublicScrapeUrl,
  isStrictNoiseImage,
  scoreFeaturedImageCandidate,
} from './webScraperEngine';
import {
  extractUrlsFromText,
  normalizeVideoCandidate,
  parseBingRssResults,
  parseDuckDuckGoHtmlResults,
  parseHtmlToScrapedPage,
  scrapeWebPage,
} from './webScraper';
import {
  GUEST_AI_QUESTION_LIMIT,
  GeminiStageExecutionError,
  buildStage2ModelConfig,
  commitGuestQuestionSlot,
  createGeminiClient,
  getGuestQuestionQuotaStatus,
  mapGeminiFailureResponse,
  parseChatAudioInput,
  releaseGuestQuestionSlot,
  reserveGuestQuestionSlot,
  resetGuestQuestionQuotaForTests,
  runWithAbortTimeout,
} from './geminiAssistant';

test('buildCurrentDateContextBlock includes Gregorian ISO date and Persian fa-IR date', () => {
  const block = buildCurrentDateContextBlock(new Date('2026-12-15T12:00:00.000Z'));
  assert.ok(block.includes('2026-12-15'));
  assert.ok(block.includes('Gregorian (UTC):'));
  assert.ok(block.includes('Persian (Tehran / fa-IR):'));
});

test('evaluateStage1PreFilter skips Stage 1 for casual/standalone non-search queries and runs Stage 1 for URLs, web search, and follow-ups', () => {
  assert.equal(
    evaluateStage1PreFilter({
      rawPrompt: 'سلام!',
      history: [],
      hasAttachments: false,
      webScrapeEnabled: false,
      directUrlsCount: 0,
    }).shouldRunStage1,
    false
  );

  assert.equal(
    evaluateStage1PreFilter({
      rawPrompt: 'ممنون عالی بود',
      history: [],
      hasAttachments: false,
      webScrapeEnabled: false,
      directUrlsCount: 0,
    }).shouldRunStage1,
    false
  );

  assert.equal(
    evaluateStage1PreFilter({
      rawPrompt:
        'لطفاً یک تابع کامل TypeScript بنویس که آرایه‌ای از سفارش‌ها را بر اساس تاریخ مرتب کند، مجموع مبالغ را با دقت دو رقم اعشار محاسبه کند و در نهایت خروجی را به‌صورت یک آبجکت خلاصه‌شده همراه با مثال تست برگرداند.',
      history: [],
      hasAttachments: false,
      webScrapeEnabled: false,
      directUrlsCount: 0,
    }).shouldRunStage1,
    false
  );

  const urlDecision = evaluateStage1PreFilter({
    rawPrompt: 'این صفحه را خلاصه کن https://example.com/article',
    history: [],
    hasAttachments: false,
    webScrapeEnabled: true,
    directUrlsCount: 1,
  });
  assert.equal(urlDecision.shouldRunStage1, true);
  assert.equal(urlDecision.reason, 'url_mode_classification');

  const searchDecision = evaluateStage1PreFilter({
    rawPrompt: 'Buck converter dc dx',
    history: [],
    hasAttachments: false,
    webScrapeEnabled: true,
    directUrlsCount: 0,
  });
  assert.equal(searchDecision.shouldRunStage1, true);
  assert.equal(searchDecision.reason, 'search_query_compilation');

  // Ambiguous short follow-up WITH history MUST run Stage 1
  assert.equal(
    evaluateStage1PreFilter({
      rawPrompt: 'کدش رو بده',
      history: [{ role: 'user', text: 'چطور با Three.js کره بسازم؟' }],
      hasAttachments: false,
      webScrapeEnabled: false,
      directUrlsCount: 0,
    }).shouldRunStage1,
    true
  );
});

test('shouldEnableGoogleSearch triggers ONLY on explicit toggle or time-sensitive keywords', () => {
  assert.equal(
    shouldEnableGoogleSearch({
      rawPrompt: 'تفاوت الگوریتم QuickSort و MergeSort چیست؟',
      webScrapeEnabled: false,
    }).enabled,
    false
  );

  assert.equal(
    shouldEnableGoogleSearch({
      rawPrompt: 'تفاوت الگوریتم QuickSort و MergeSort چیست؟',
      webScrapeEnabled: true,
    }).enabled,
    true
  );

  assert.equal(
    shouldEnableGoogleSearch({
      rawPrompt: 'جدیدترین قیمت کارت گرافیک RTX در سال ۱۴۰۵ چقدر است؟',
      webScrapeEnabled: false,
    }).enabled,
    true
  );
});

test('applySlidingHistoryWindow enforces turn cap and character budget cleanly', () => {
  const longHistory = Array.from({ length: 10 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    text: `Turn ${i}: ${'x'.repeat(1200)}`,
  }));

  const windowed = applySlidingHistoryWindow(longHistory, {
    maxTurns: 6,
    maxCharsPerTurn: 800,
    maxTotalChars: 2400,
  });

  assert.ok(windowed.length <= 3);
  assert.ok(windowed.every((t) => t.text.length <= 800));
  assert.ok(windowed[windowed.length - 1].text.startsWith('Turn 9:'));
});

test('extractUrlsFromText extracts unique public URLs and strips trailing punctuation', () => {
  const urls = extractUrlsFromText(
    'ببین این سایت https://example.com/news، و این یکی (https://aparat.com/v/abc123).',
    3
  );
  assert.deepEqual(urls, [
    'https://example.com/news',
    'https://aparat.com/v/abc123',
  ]);
});

test('normalizeVideoCandidate converts YouTube, Vimeo, Aparat, and direct MP4 to CSP-safe embeds and blocks unsafe URLs', () => {
  const yt = normalizeVideoCandidate(
    'https://youtu.be/dQw4w9WgXcQ?t=10',
    'Demo',
    'https://example.com'
  );
  assert.equal(yt?.kind, 'youtube');
  assert.equal(yt?.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(yt?.thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  const aparat = normalizeVideoCandidate(
    'https://www.aparat.com/v/xyZ123',
    'Aparat Clip',
    'https://example.com'
  );
  assert.equal(aparat?.kind, 'aparat');
  assert.equal(
    aparat?.embedUrl,
    'https://www.aparat.com/video/video/embed/videohash/xyZ123/vt/frame'
  );

  const direct = normalizeVideoCandidate(
    'https://cdn.example.com/demo.mp4',
    'MP4 Clip',
    'https://example.com'
  );
  assert.equal(direct?.kind, 'direct');
  assert.equal(direct?.srcUrl, 'https://cdn.example.com/demo.mp4');

  assert.equal(
    normalizeVideoCandidate('javascript:alert(1)', 'Bad', 'https://example.com'),
    null
  );
  assert.equal(
    normalizeVideoCandidate('https://untrusted-iframe.example.com/embed/1', 'Bad', 'https://example.com'),
    null
  );
});

test('parseHtmlToScrapedPage extracts clean content, JSON-LD, verified HTTPS images, videos, and links', () => {
  const sampleHtml = `
    <!doctype html>
    <html>
      <head>
        <title>Spacecraft Launch Report</title>
        <meta property="og:description" content="Live telemetry and mission overview." />
        <meta property="og:image" content="https://cdn.example.com/hero.jpg" />
        <script type="application/ld+json">
          {"@type":"NewsArticle","headline":"Starship Flight Update","datePublished":"2026-12-15","author":{"name":"Jane Doe"}}
        </script>
      </head>
      <body>
        <nav><a href="/login">Login</a></nav>
        <article>
          <h1>Starship Flight Update</h1>
          <p>Booster catch succeeded with nominal thrust across all engines.</p>
          <img src="/images/booster.png" alt="Booster landing" width="800" height="450" />
          <img src="https://tracker.example.com/pixel.gif" width="1" height="1" />
          <img src="https://cdn.example.com/icon.svg" alt="icon" />
          <iframe src="https://www.youtube.com/watch?v=dQw4w9WgXcQ" title="Launch Replay"></iframe>
          <a href="https://nasa.gov/missions">Read NASA Mission Archive</a>
          <a href="javascript:alert(1)">Malicious Link</a>
        </article>
        <script>console.log("ignore me")</script>
      </body>
    </html>
  `;

  const parsed = parseHtmlToScrapedPage(
    sampleHtml,
    'https://news.example.com/flight',
    'https://news.example.com/flight'
  );

  assert.equal(parsed.title, 'Spacecraft Launch Report');
  assert.equal(parsed.author, 'Jane Doe');
  assert.equal(parsed.publishedAt, '2026-12-15');
  assert.ok(parsed.contentMarkdown.includes('Booster catch succeeded'));
  assert.ok(!parsed.contentMarkdown.includes('ignore me'));
  assert.deepEqual(
    parsed.images.map((i) => i.url),
    ['https://cdn.example.com/hero.jpg', 'https://news.example.com/images/booster.png']
  );
  assert.equal(parsed.videos.length, 1);
  assert.equal(parsed.videos[0].embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(parsed.links.length, 1);
  assert.equal(parsed.links[0].url, 'https://nasa.gov/missions');
});

test('scrapeWebPage blocks private, loopback, and cloud metadata SSRF targets', async () => {
  const localRes = await scrapeWebPage('http://127.0.0.1:3000/secret');
  assert.ok(localRes.error);
  assert.equal(localRes.contentMarkdown, '');

  const metaRes = await scrapeWebPage('http://169.254.169.254/latest/meta-data/');
  assert.ok(metaRes.error);
  assert.equal(metaRes.contentMarkdown, '');
});

test('parseDuckDuckGoHtmlResults decodes uddg target URLs, extracts snippets, and skips ad redirects', () => {
  const sample = `
    <div class="result__body">
      <h2 class="result__title">
        <a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fdigiato.com%2Fai&amp;rut=abc">اخبار هوش مصنوعی | دیجیاتو</a>
      </h2>
      <a class="result__snippet" href="#">جدیدترین خبرهای هوش مصنوعی و فناوری.</a>
    </div>
    <div class="result__body">
      <h2 class="result__title">
        <a rel="nofollow" class="result__a" href="https://duckduckgo.com/y.js?ad=1">Sponsored Ad</a>
      </h2>
    </div>
  `;
  const hits = parseDuckDuckGoHtmlResults(sample, 5);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].url, 'https://digiato.com/ai');
  assert.equal(hits[0].domain, 'digiato.com');
  assert.ok(hits[0].snippet.includes('فناوری'));
});

test('parseBingRssResults extracts clean public URLs, titles, and snippets', () => {
  const sampleXml = `
    <rss version="2.0"><channel>
      <item>
        <title>ESP32 Getting Started</title>
        <link>https://randomnerdtutorials.com/esp32/</link>
        <description>Complete guide to ESP32 programming.</description>
      </item>
    </channel></rss>
  `;
  const hits = parseBingRssResults(sampleXml, 5);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].url, 'https://randomnerdtutorials.com/esp32/');
  assert.equal(hits[0].title, 'ESP32 Getting Started');
});

test('guest AI quota strictly allows 1 question per guest IP, prevents concurrent bypass, and rolls back on failure', () => {
  resetGuestQuestionQuotaForTests();
  const ip = '198.51.100.42';
  const t0 = 1_700_000_000_000;

  assert.equal(GUEST_AI_QUESTION_LIMIT, 1);

  const initial = getGuestQuestionQuotaStatus(ip, false, t0);
  assert.equal(initial.unlimited, false);
  assert.equal(initial.guestRemaining, 1);

  // Reserve slot 1; a concurrent second request before completion must be blocked
  const firstReserve = reserveGuestQuestionSlot(ip, t0);
  assert.equal(firstReserve.allowed, true);
  const concurrentSecond = reserveGuestQuestionSlot(ip, t0 + 50);
  assert.equal(concurrentSecond.allowed, false);

  // If the first request fails upstream and releases, the guest keeps their 1 free question
  releaseGuestQuestionSlot(ip);
  const afterRelease = getGuestQuestionQuotaStatus(ip, false, t0 + 100);
  assert.equal(afterRelease.guestRemaining, 1);

  // Re-reserve and commit a successful answer -> guest now has 0 remaining
  const retryReserve = reserveGuestQuestionSlot(ip, t0 + 200);
  assert.equal(retryReserve.allowed, true);
  commitGuestQuestionSlot(ip, t0 + 300);

  const afterCommit = getGuestQuestionQuotaStatus(ip, false, t0 + 400);
  assert.equal(afterCommit.guestUsed, 1);
  assert.equal(afterCommit.guestRemaining, 0);

  const secondQuestion = reserveGuestQuestionSlot(ip, t0 + 500);
  assert.equal(secondQuestion.allowed, false);

  // Authenticated users from the exact same IP remain completely unlimited
  const loggedInStatus = getGuestQuestionQuotaStatus(ip, true, t0 + 500);
  assert.equal(loggedInStatus.unlimited, true);
  assert.equal(loggedInStatus.guestRemaining, null);

  resetGuestQuestionQuotaForTests();
});

test('guest AI quota blocks bypass across IP changes via device fingerprint and cookie', () => {
  resetGuestQuestionQuotaForTests();
  const initialIp = '203.0.113.10';
  const switchedIp = '198.51.100.99';
  const fingerprint = 'pv_dev_abc123hardwarehash';
  const t0 = 1_700_000_100_000;

  // 1. Guest asks a question from initialIp with fingerprint
  const mockReq1 = {
    ip: initialIp,
    headers: { 'x-guest-fingerprint': fingerprint },
  };
  const reservation1 = reserveGuestQuestionSlot(mockReq1, { fingerprint, nowMs: t0 });
  assert.equal(reservation1.allowed, true);
  commitGuestQuestionSlot(mockReq1, { fingerprint, nowMs: t0 + 500 });

  // 2. Switched IP (e.g. cellular network change) but same device fingerprint -> must be blocked
  const mockReqSwitched = {
    ip: switchedIp,
    headers: { 'x-guest-fingerprint': fingerprint },
  };
  const statusSwitched = getGuestQuestionQuotaStatus(mockReqSwitched, false, t0 + 1000, fingerprint);
  assert.equal(statusSwitched.guestRemaining, 0);

  const reservationSwitched = reserveGuestQuestionSlot(mockReqSwitched, { fingerprint, nowMs: t0 + 1000 });
  assert.equal(reservationSwitched.allowed, false);

  // 3. Request with persistent cookie -> must be blocked even if IP and fingerprint are fresh
  const mockReqCookie = {
    ip: '192.0.2.1',
    headers: { cookie: 'pv_guest_ai_used=1' },
  };
  const statusCookie = getGuestQuestionQuotaStatus(mockReqCookie, false, t0 + 1500);
  assert.equal(statusCookie.guestRemaining, 0);

  const reservationCookie = reserveGuestQuestionSlot(mockReqCookie, { nowMs: t0 + 1500 });
  assert.equal(reservationCookie.allowed, false);

  resetGuestQuestionQuotaForTests();
});

test('evaluateStage1PreFilter always runs Stage 1 when audioInput is present', () => {
  const res = evaluateStage1PreFilter({
    rawPrompt: '',
    history: [],
    hasAttachments: false,
    webScrapeEnabled: true,
    directUrlsCount: 1,
    audioInput: {
      base64Data: Buffer.from('fake-opus-audio').toString('base64'),
      mimeType: 'audio/webm',
      durationSec: 5,
    },
  });
  assert.equal(res.shouldRunStage1, true);
  assert.equal(res.reason, 'audio_transcription_required');
});

test('parseChatAudioInput validates MIME allowlist, base64 integrity, duration clamping, and size cap', () => {
  const validBase64 = Buffer.from('hello-voice-payload').toString('base64');

  const opusOk = parseChatAudioInput({
    base64Data: `data:audio/webm;codecs=opus;base64,${validBase64}`,
    mimeType: 'audio/webm;codecs=opus',
    durationSec: 12.6,
  });
  assert.equal(opusOk.error, undefined);
  assert.equal(opusOk.audioInput?.mimeType, 'audio/webm');
  assert.equal(opusOk.audioInput?.base64Data, validBase64);
  assert.equal(opusOk.audioInput?.durationSec, 13);

  const mp4Ok = parseChatAudioInput({
    base64Data: validBase64,
    mimeType: 'audio/mp4',
    durationSec: 120,
  });
  assert.equal(mp4Ok.error, undefined);
  assert.equal(mp4Ok.audioInput?.mimeType, 'audio/mp4');
  assert.equal(mp4Ok.audioInput?.durationSec, 65);

  const badMime = parseChatAudioInput({
    base64Data: validBase64,
    mimeType: 'application/javascript',
    durationSec: 4,
  });
  assert.equal(badMime.code, 'UNSUPPORTED_AUDIO_TYPE');

  const badBase64 = parseChatAudioInput({
    base64Data: '!!!not-valid-base64!!!',
    mimeType: 'audio/ogg',
    durationSec: 4,
  });
  assert.equal(badBase64.code, 'INVALID_AUDIO_DATA');

  const oversized = parseChatAudioInput({
    base64Data: Buffer.alloc(1_700_000, 1).toString('base64'),
    mimeType: 'audio/webm',
    durationSec: 60,
  });
  assert.equal(oversized.code, 'AUDIO_TOO_LARGE');
});

test('modelConfig exports stable GA model chains without thinkingConfig, initializes v1beta client, and supports models.list() auto-discovery', async () => {
  assert.deepEqual([...MAIN_MODEL_CHAIN], [
    'gemini-3.5-flash',
    'gemini-3.5-flash-preview',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
  ]);
  assert.equal(REFINER_TEXT_MODEL, 'gemini-2.5-flash-lite');
  assert.equal(REFINER_AUDIO_MODEL, 'gemini-2.5-flash');

  assert.equal(GEMINI_MODELS.MAIN_ANSWER_ENGINE, 'gemini-3.5-flash');
  assert.equal(GEMINI_MODELS.MAIN_ANSWER_FALLBACK, 'gemini-3.5-flash-preview');
  assert.equal(GEMINI_MODELS.PROMPT_REFINER_TEXT, 'gemini-2.5-flash-lite');
  assert.equal(GEMINI_MODELS.PROMPT_REFINER_AUDIO, 'gemini-2.5-flash');

  assert.equal(STAGE1_TOKEN_CONFIG.maxOutputTokens, 650);
  assert.equal('thinkingBudget' in STAGE1_TOKEN_CONFIG, false);
  assert.equal('thinkingConfig' in STAGE1_TOKEN_CONFIG, false);
  assert.equal(STAGE2_TOKEN_CONFIG.maxOutputTokens, 8192);
  assert.equal(STAGE2_TOKEN_CONFIG.thinkingBudget, 0);
  assert.equal(STAGE1_TIMEOUT_MS, 8_000);
  assert.equal(STAGE2_FIRST_CHUNK_TIMEOUT_MS, 45_000);
  assert.equal(STAGE2_CHUNK_IDLE_TIMEOUT_MS, 20_000);
  assert.equal(STREAM_TIMEOUT_MS, 45_000);
  assert.ok(MAX_TOKENS_FOOTER_FA.includes('ادامه بده'));

  const cfgFast = buildStage2ModelConfig({
    systemInstruction: 'sys',
    useSearchTool: false,
  });
  assert.deepEqual(cfgFast.thinkingConfig, { thinkingBudget: 0 });
  assert.equal('tools' in cfgFast, false);

  const cfgSearch = buildStage2ModelConfig({
    systemInstruction: 'sys',
    useSearchTool: true,
    includeThinkingBudget: false,
  });
  assert.equal('thinkingConfig' in cfgSearch, false);
  assert.deepEqual(cfgSearch.tools, [{ googleSearch: {} }]);

  assert.equal(
    isThinkingConfigArgumentError(new Error('400 INVALID_ARGUMENT: thinkingConfig is not supported')),
    true
  );
  assert.equal(
    isThinkingConfigArgumentError(new Error('400 INVALID_ARGUMENT: missing user prompt')),
    false
  );

  let signalAborted = false;
  await assert.rejects(
    () =>
      runWithAbortTimeout(
        (signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              signalAborted = true;
              reject(new Error('aborted'));
            });
          }),
        25,
        'STAGE1_TIMEOUT_EXCEEDED'
      ),
    /STAGE1_TIMEOUT_EXCEEDED/
  );
  assert.equal(signalAborted, true);
  assert.equal(
    await runWithAbortTimeout(async () => 'fast-ok', 500, 'STAGE1_TIMEOUT_EXCEEDED'),
    'fast-ok'
  );

  assert.deepEqual(resolveMainFallbackChain(), [
    'gemini-3.5-flash',
    'gemini-3.5-flash-preview',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
  ]);
  assert.deepEqual(resolveMainFallbackChain('gemini-2.5-flash-lite'), [
    'gemini-3.5-flash',
    'gemini-3.5-flash-preview',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
  ]);
  assert.deepEqual(resolveMainFallbackChain('gemini-2.5-flash'), [
    'gemini-3.5-flash',
    'gemini-3.5-flash-preview',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
  ]);
  assert.deepEqual(resolveMainFallbackChain('gemini-3.5-flash'), [
    'gemini-3.5-flash',
    'gemini-3.5-flash-preview',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
  ]);
  assert.deepEqual(resolveStage1FallbackChain(false), [
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash',
  ]);
  assert.deepEqual(resolveStage1FallbackChain(true), [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ]);

  // Verify GoogleGenAI client uses v1beta (required for googleSearch grounding and modern models)
  const client = createGeminiClient('test-api-key') as unknown as {
    apiClient?: { getApiVersion?: () => string };
  };
  assert.equal(client.apiClient?.getApiVersion?.(), 'v1beta');

  // Verify models.list() candidate selection excludes embedding/imagen/veo/tts and already-failed models
  assert.equal(
    selectDiscoveredGeminiFlashModel(
      [
        { name: 'models/gemini-embedding-001', supportedActions: ['embedContent'] },
        { name: 'models/imagen-3.0-flash', supportedActions: ['predict'] },
        { name: 'models/veo-2.0-flash', supportedActions: ['predictLongRunning'] },
        { name: 'models/gemini-2.5-flash-preview-tts', supportedActions: ['generateContent'] },
        { name: 'models/gemini-2.5-flash', supportedActions: ['generateContent'] },
        { name: 'models/gemini-2.5-flash-001', supportedActions: ['generateContent'] },
      ],
      ['gemini-2.5-flash', 'gemini-2.5-flash-lite']
    ),
    'gemini-2.5-flash-001'
  );

  const discovered = await discoverAvailableGeminiFlashModel(
    {
      models: {
        list: async () => ({
          async *[Symbol.asyncIterator]() {
            yield { name: 'models/gemini-2.5-flash-tts', supportedActions: ['generateContent'] };
            yield { name: 'models/gemini-2.5-pro', supportedActions: ['generateContent'] };
            yield { name: 'models/gemini-flash-latest', supportedActions: ['generateContent'] };
          },
        }),
      },
    },
    ['gemini-2.5-flash', 'gemini-2.5-flash-lite']
  );
  assert.equal(discovered, 'gemini-flash-latest');

  assert.equal(isRetryableGeminiModelError(new Error('400 INVALID_ARGUMENT: thinking not supported')), true);
  assert.equal(isRetryableGeminiModelError(new Error('404 NOT_FOUND: model unavailable')), true);
  assert.equal(isRetryableGeminiModelError(new Error('503 UNAVAILABLE: overloaded')), true);
  assert.equal(isRetryableGeminiModelError(new Error('401 API_KEY_INVALID: bad key')), false);
  assert.equal(isRetryableGeminiModelError(new Error('403 PERMISSION_DENIED: blocked')), false);

  const diag = extractGeminiErrorDiagnostics(
    new Error(
      '400 {"error":{"code":400,"message":"Invalid argument for key=AIzaSyDummySecretValue1234567890abcdef","status":"INVALID_ARGUMENT"}}'
    )
  );
  assert.equal(diag.httpStatus, 400);
  assert.equal(diag.apiCode, 'INVALID_ARGUMENT');
  assert.equal(diag.reason.includes('AIzaSyDummy'), false);
  assert.ok(diag.reason.includes('[redacted'));

  const mapped404 = mapGeminiFailureResponse(
    new GeminiStageExecutionError(
      'gemini-2.5-flash-lite',
      ['gemini-2.5-flash', 'gemini-2.5-flash-lite'],
      new Error('404 NOT_FOUND: models/gemini-2.5-flash-lite is not found')
    ),
    'en',
    'gemini-2.5-flash'
  );
  assert.equal(mapped404.code, 'GEMINI_MODEL_NOT_FOUND');
  assert.equal(mapped404.modelUsed, 'gemini-2.5-flash-lite');
  assert.deepEqual(mapped404.attemptedModels, ['gemini-2.5-flash', 'gemini-2.5-flash-lite']);
  assert.equal(
    mapped404.error.includes('The configured Gemini model is temporarily unavailable.'),
    false
  );
  assert.ok(mapped404.error.includes('code: 404'));
  assert.ok(mapped404.error.includes('gemini-2.5-flash-lite'));
});

test('determineScrapeMode and normalizeSearchQueries enforce Case A / Case B routing and 3-query dedup cap', () => {
  assert.equal(
    determineScrapeMode({
      directUrlsCount: 0,
      webScrapeEnabled: false,
      needsWebSearch: false,
      rawPrompt: 'قانون اهم را توضیح بده',
    }),
    'none'
  );

  assert.equal(
    determineScrapeMode({
      directUrlsCount: 0,
      webScrapeEnabled: true,
      needsWebSearch: true,
      rawPrompt: 'Buck converter dc dx',
    }),
    'google_search_only'
  );

  assert.equal(
    determineScrapeMode({
      directUrlsCount: 1,
      webScrapeEnabled: false,
      needsWebSearch: false,
      rawPrompt: 'این صفحه را خلاصه کن https://ti.com/lit/ds/symlink/lm2596.pdf',
    }),
    'url_extract_only'
  );

  assert.equal(
    determineScrapeMode({
      directUrlsCount: 1,
      webScrapeEnabled: true,
      needsWebSearch: true,
      rawPrompt: 'این لینک را با رقبایش مقایسه کن https://example.com/product',
    }),
    'url_plus_search'
  );

  const normalized = normalizeSearchQueries([
    '  "Buck converter DC-DC step-down power electronics circuit" ',
    'buck converter dc-dc step-down power electronics circuit',
    'LM2596 buck converter datasheet efficiency',
    'DC-DC buck converter inductor calculation',
    'Extra query beyond cap of three',
  ]);
  assert.equal(normalized.length, 3);
  assert.equal(normalized[0], 'Buck converter DC-DC step-down power electronics circuit');
});

test('webScraperEngine SSRF validation, boilerplate cleaning, strict image/link filtering, and grounding deduplication', () => {
  assert.equal(isSafePublicScrapeUrl('http://localhost:3000/secret').ok, false);
  assert.equal(isSafePublicScrapeUrl('http://127.0.0.1/admin').ok, false);
  assert.equal(isSafePublicScrapeUrl('http://192.168.1.5/router').ok, false);
  assert.equal(isSafePublicScrapeUrl('http://10.0.0.1/internal').ok, false);
  assert.equal(isSafePublicScrapeUrl('file:///etc/passwd').ok, false);
  assert.equal(isSafePublicScrapeUrl('https://ti.com/lit/ds/symlink/lm2596.pdf').ok, true);

  assert.deepEqual(detectExplicitUrlMediaRequests('این مقاله را خلاصه کن https://example.com'), {
    wantsImages: false,
    wantsLinks: false,
  });
  assert.deepEqual(
    detectExplicitUrlMediaRequests('تصاویر و لینک‌های این صفحه را استخراج کن https://example.com'),
    { wantsImages: true, wantsLinks: true }
  );

  assert.equal(isStrictNoiseImage('https://cdn.example.com/logo.svg', 'Logo'), true);
  assert.equal(isStrictNoiseImage('https://cdn.example.com/favicon.ico', 'Favicon'), true);
  assert.equal(isStrictNoiseImage('https://upload.wikimedia.org/64px-icon.png', 'Thumb'), true);
  assert.equal(
    isStrictNoiseImage('https://cdn.example.com/thumb.jpg', 'Small', { width: '120', height: '90' }),
    true
  );
  assert.equal(
    isStrictNoiseImage('https://cdn.example.com/buck-schematic.png', 'Buck converter schematic', {
      width: '800',
      height: '450',
    }),
    false
  );

  assert.equal(
    isNoiseOrBoilerplateLink('https://en.wikipedia.org/wiki/Special:RecentChanges', 'Recent changes'),
    true
  );
  assert.equal(
    isNoiseOrBoilerplateLink(
      'https://de.wikipedia.org/wiki/Abw%C3%A4rtswandler',
      'Deutsch',
      'https://en.wikipedia.org/wiki/Buck_converter'
    ),
    true
  );
  assert.equal(
    isNoiseOrBoilerplateLink(
      'https://ceb.wikipedia.org/wiki/Buck_converter',
      'Cebuano',
      'https://en.wikipedia.org/wiki/Buck_converter'
    ),
    true
  );
  assert.equal(
    isNoiseOrBoilerplateLink(
      'https://en.wikipedia.org/wiki/Boost_converter',
      'Boost converter topology',
      'https://en.wikipedia.org/wiki/Buck_converter'
    ),
    false
  );

  const messyMarkdown = [
    'URL Source: https://en.wikipedia.org/wiki/Buck_converter',
    'We use cookies to improve your experience',
    'Accept all cookies',
    '# Buck Converter Specs',
    '* [Deutsch](https://de.wikipedia.org/wiki/Abwaertswandler)',
    '* [Čeština](https://cs.wikipedia.org/wiki/Sni%C5%BEovac%C3%AD_m%C4%9Bni%C4%8D)',
    '| Parameter | Value |',
    '| --- | --- |',
    '| Efficiency | 92% |',
    'A buck converter steps down DC voltage efficiently.',
    'Long spec tail: ' + 'X'.repeat(16_000),
  ].join('\n');

  const cleaned = cleanJinaMarkdownContent(messyMarkdown);
  assert.ok(!cleaned.includes('Accept all cookies'));
  assert.ok(!cleaned.includes('Deutsch'));
  assert.ok(!cleaned.includes('Čeština'));
  assert.ok(cleaned.includes('# Buck Converter Specs'));
  assert.ok(cleaned.includes('| Efficiency | 92% |'));
  assert.ok(cleaned.length <= 15_000);

  assert.equal(
    isGoogleGroundingRedirectHost('https://vertexaisearch.cloud.google.com/grounding-api-redirect/xyz'),
    true
  );

  const formattedSources = deduplicateAndFormatGroundingSources({
    candidates: [
      {
        groundingMetadata: {
          groundingChunks: [
            {
              web: {
                uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc1',
                title: 'Texas Instruments LM2596 Datasheet',
              },
            },
            {
              web: {
                uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc2',
                title: 'Texas Instruments LM2596 Datasheet', // duplicate title -> skipped
              },
            },
            {
              web: {
                uri: 'https://electronics-tutorials.ws/power/buck-converter.html',
                title: 'Buck Converter Tutorial',
              },
            },
            {
              web: {
                uri: 'https://electronics-tutorials.ws/power/buck-converter.html/', // duplicate URI -> skipped
                title: 'Buck Converter Tutorial Mirror',
              },
            },
          ],
        },
      },
    ],
  });

  assert.equal(formattedSources.length, 2);
  assert.equal(
    formattedSources[0].url,
    'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc1'
  );
  assert.equal(formattedSources[0].domain, '');
  assert.equal(formattedSources[1].domain, 'electronics-tutorials.ws');
});

test('ranked Flash discovery excludes non-text variants, skips thinkingConfig on -lite, handles generic 400s, and caches healthy models', async () => {
  assert.ok(STAGE2_TOTAL_FIRST_CHUNK_BUDGET_MS < STAGE2_FIRST_CHUNK_TIMEOUT_MS);
  assert.ok(STAGE2_PER_ATTEMPT_FIRST_CHUNK_TIMEOUT_MS < STAGE2_TOTAL_FIRST_CHUNK_BUDGET_MS);

  assert.equal(modelSupportsThinkingConfig('gemini-3-flash-preview'), true);
  assert.equal(modelSupportsThinkingConfig('gemini-3.5-flash-lite'), false);
  assert.equal(modelSupportsThinkingConfig('gemini-flash-lite-latest'), false);

  const liteCfg = buildStage2ModelConfig({
    systemInstruction: 'sys',
    useSearchTool: false,
    model: 'gemini-3.5-flash-lite',
  });
  assert.equal('thinkingConfig' in liteCfg, false);

  assert.equal(
    shouldStripThinkingConfigOn400(new Error('400 INVALID_ARGUMENT: Request contains an invalid argument.')),
    true
  );
  assert.equal(
    shouldStripThinkingConfigOn400(new Error('400 INVALID_ARGUMENT: missing user prompt')),
    false
  );

  const ranked = selectDiscoveredGeminiFlashModels(
    [
      { name: 'models/gemini-2.5-flash-image', supportedActions: ['generateContent'] },
      { name: 'models/gemini-omni-flash-preview', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3.1-flash-live-preview', supportedActions: ['bidiGenerateContent'] },
      { name: 'models/gemini-2.5-flash', supportedActions: ['generateContent'] },
      { name: 'models/gemini-flash-latest', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3.5-flash-lite', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3-flash-preview', supportedActions: ['generateContent'] },
      { name: 'models/gemini-3.5-flash', supportedActions: ['generateContent'] },
    ],
    ['gemini-2.5-flash-lite']
  );

  assert.deepEqual(ranked, [
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-2.5-flash',
    'gemini-flash-latest',
  ]);

  const multiDiscovered = await discoverAvailableGeminiFlashModels(
    {
      models: {
        list: async () => ({
          async *[Symbol.asyncIterator]() {
            yield { name: 'models/gemini-2.5-flash-image', supportedActions: ['generateContent'] };
            yield { name: 'models/gemini-flash-latest', supportedActions: ['generateContent'] };
            yield { name: 'models/gemini-3.5-flash-lite', supportedActions: ['generateContent'] };
          },
        }),
      },
    },
    [],
    { preferLite: true }
  );
  assert.deepEqual(multiDiscovered, ['gemini-3.5-flash-lite', 'gemini-flash-latest']);

  resetWorkingModelCacheForTests();
  recordWorkingModel('test-key-alpha', 'stage2', 'gemini-3-flash-preview', 1000);
  assert.equal(getCachedWorkingModel('test-key-alpha', 'stage2', 2000), 'gemini-3-flash-preview');
  evictWorkingModel('test-key-alpha', 'stage2', 'gemini-3-flash-preview');
  assert.equal(getCachedWorkingModel('test-key-alpha', 'stage2', 2000), null);
});

test('featured search image helpers strip temporal filler and reject icons/flags/maps', () => {
  assert.equal(cleanSearchQueryForImageLookup('قیمت امروز بیت کوین چقدره؟'), 'بیت کوین');
  assert.equal(cleanSearchQueryForImageLookup('latest ESP32-S3 specs 2026'), 'ESP32-S3');

  assert.equal(
    isDisallowedFeaturedImageCandidate(
      'https://upload.wikimedia.org/wikipedia/commons/3/33/Espressif_ESP-WROOM-32.jpg',
      'ESP32',
      800,
      800
    ),
    false
  );
  assert.equal(
    isDisallowedFeaturedImageCandidate(
      'https://upload.wikimedia.org/wikipedia/commons/c/c1/Bsv-icon-small.png',
      'Bitcoin Satoshi Vision',
      400,
      400
    ),
    true
  );
  assert.equal(
    isDisallowedFeaturedImageCandidate(
      'https://upload.wikimedia.org/wikipedia/commons/a/a4/Flag_of_the_United_States.svg',
      'USA',
      800,
      400
    ),
    true
  );
});

test('featured image anchor and relevance scorer reject off-topic entities (e.g. AC/DC rock band for DC-DC buck)', () => {
  assert.equal(extractDistinctiveImageAnchorQuery('مبدل dc dc buck'), 'buck converter');
  assert.equal(extractDistinctiveImageAnchorQuery('میکروکنترلر ESP32-S3 چیست؟'), 'ESP32-S3 microcontroller');
  assert.deepEqual(
    normalizeImageQueries(['dc', 'Buck converter', 'ac', 'buck converter', 'LM2596']),
    ['Buck converter', 'LM2596']
  );

  const buckContext = {
    imageQueries: ['Buck converter'],
    searchQueries: ['DC-DC buck converter step-down power electronics'],
    userPrompt: 'مبدل dc dc buck',
    compiledPrompt: 'Explain how a step-down DC-DC buck converter works.',
    domain: 'power electronics',
  };

  // Must strictly reject AC/DC rock band
  assert.equal(
    scoreFeaturedImageCandidate(
      {
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/ACDC_In_Tacoma_2009.jpg',
        alt: 'AC/DC',
        sourceUrl: 'https://en.wikipedia.org/wiki/AC/DC',
        sourceTitle: 'AC/DC - Wikipedia',
        provider: 'wp_en',
        title: 'AC/DC',
        description: 'Australian rock band',
        extract: 'AC/DC are an Australian rock band formed in Sydney in 1973.',
      },
      buckContext
    ),
    -1
  );

  // Must reject generic Direct current when Buck converter is specifically asked
  assert.equal(
    scoreFeaturedImageCandidate(
      {
        url: 'https://upload.wikimedia.org/wikipedia/commons/3/38/Types_of_current.svg.png',
        alt: 'Direct current',
        sourceUrl: 'https://en.wikipedia.org/wiki/Direct_current',
        sourceTitle: 'Direct current - Wikipedia',
        provider: 'wp_en',
        title: 'Direct current',
        description: 'Unidirectional flow of electric charge',
        extract: 'Direct current (DC) is one-directional flow of electric charge.',
      },
      buckContext
    ),
    -1
  );

  // Must strongly accept Buck converter & Persian مبدل باک
  assert.ok(
    scoreFeaturedImageCandidate(
      {
        url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Commutation_cell_in_converters.svg/960px-Commutation_cell_in_converters.svg.png',
        alt: 'Buck converter',
        sourceUrl: 'https://en.wikipedia.org/wiki/Buck_converter',
        sourceTitle: 'Buck converter - Wikipedia',
        provider: 'wp_en',
        title: 'Buck converter',
        description: 'Voltage step-down DC-to-DC converter',
        extract: 'A buck converter or step-down converter is a DC-to-DC power converter.',
      },
      buckContext
    ) >= 15
  );

  assert.ok(
    scoreFeaturedImageCandidate(
      {
        url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Buck_conventions.svg/960px-Buck_conventions.svg.png',
        alt: 'مبدل باک',
        sourceUrl: 'https://fa.wikipedia.org/wiki/%D9%85%D8%A8%D8%AF%D9%84_%D8%A8%D8%A7%DA%A9',
        sourceTitle: 'مبدل باک - Wikipedia',
        provider: 'wp_fa',
        title: 'مبدل باک',
        description: 'مبدل کاهنده ولتاژ مستقیم',
        extract: 'مبدل باک یک مبدل DC به DC کاهنده ولتاژ است.',
      },
      buckContext
    ) >= 15
  );

  // Must reject snake photos when asking about Python programming
  assert.equal(
    scoreFeaturedImageCandidate(
      {
        url: 'https://upload.wikimedia.org/wikipedia/commons/b/b2/Python_reticulatus.jpg',
        alt: 'Python (genus)',
        sourceUrl: 'https://en.wikipedia.org/wiki/Python_(genus)',
        sourceTitle: 'Python (genus) - Wikipedia',
        provider: 'wp_en',
        title: 'Python (genus)',
        description: 'Genus of non-venomous snakes',
        extract: 'Python is a genus of constricting snakes in the Pythonidae family.',
      },
      {
        imageQueries: ['Python (programming language)'],
        searchQueries: ['Python decorators programming tutorial'],
        userPrompt: 'دکوراتور در پایتون چطور کار میکنه؟',
        compiledPrompt: 'Explain decorators in Python programming language.',
        domain: 'programming',
      }
    ),
    -1
  );
});

test('detectArtifactIntent and buildArtifactSystemDirective route charts, schematics, and flowcharts accurately', () => {
  const plotDecision = detectArtifactIntent('یک نمودار تعاملی ولتاژ خروجی مبدل Buck رسم کن', false);
  assert.equal(plotDecision.enabled, true);
  assert.equal(plotDecision.recommendedType, 'html');

  const schematicDecision = detectArtifactIntent('شماتیک مدار Buck converter رو بکش', false);
  assert.equal(schematicDecision.enabled, true);
  assert.equal(schematicDecision.recommendedType, 'svg');

  const flowDecision = detectArtifactIntent('فلوچارت الگوریتم PID رو نمایش بده', false);
  assert.equal(flowDecision.enabled, true);
  assert.equal(flowDecision.recommendedType, 'mermaid');

  const forcedDecision = detectArtifactIntent('سلام', true);
  assert.equal(forcedDecision.enabled, true);

  const directive = buildArtifactSystemDirective({
    enabled: true,
    recommendedType: 'html',
    targetLanguage: 'fa',
  });
  assert.ok(directive.includes('<artifact'));
  assert.ok(directive.includes('STRICT ZERO EXTERNAL SCRIPTS'));
});







