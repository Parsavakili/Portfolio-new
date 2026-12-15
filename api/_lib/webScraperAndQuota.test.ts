import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySlidingHistoryWindow,
  buildCurrentDateContextBlock,
  evaluateStage1PreFilter,
  shouldEnableGoogleSearch,
} from './promptEngine';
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
  commitGuestQuestionSlot,
  getGuestQuestionQuotaStatus,
  releaseGuestQuestionSlot,
  reserveGuestQuestionSlot,
  resetGuestQuestionQuotaForTests,
} from './geminiAssistant';

test('buildCurrentDateContextBlock includes Gregorian ISO date and Persian fa-IR date', () => {
  const block = buildCurrentDateContextBlock(new Date('2026-12-15T12:00:00.000Z'));
  assert.ok(block.includes('2026-12-15'));
  assert.ok(block.includes('Gregorian (UTC):'));
  assert.ok(block.includes('Persian (Tehran / fa-IR):'));
});

test('evaluateStage1PreFilter skips Stage 1 for casual, short standalone, detailed, and direct-URL scraping', () => {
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
        'لطفاً یک تابع کامل TypeScript بنویس که آرایه‌ای از سفارش‌ها را بر اساس تاریخ مرتب کند، مجموع قیمت‌ها را با دقت دو رقم اعشار محاسبه کند و در نهایت خروجی را به‌صورت یک آبجکت خلاصه‌شده همراه با مثال تست برگرداند.',
      history: [],
      hasAttachments: false,
      webScrapeEnabled: false,
      directUrlsCount: 0,
    }).shouldRunStage1,
    false
  );

  assert.equal(
    evaluateStage1PreFilter({
      rawPrompt: 'این صفحه را خلاصه کن https://example.com/article',
      history: [],
      hasAttachments: false,
      webScrapeEnabled: true,
      directUrlsCount: 1,
    }).shouldRunStage1,
    false
  );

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

