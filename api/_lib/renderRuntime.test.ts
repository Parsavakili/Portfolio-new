import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import {
  configureZeroTimeoutUndici,
  createRenderCorsMiddleware,
  parseAllowedOrigins,
} from './renderRuntime';
import { readServiceAccount } from './firestoreStore';
import { buildSecurityHeaders } from './securityHelpers';
import { createApiApp } from '../index';

test('parseAllowedOrigins normalizes origins and strictly rejects wildcards and invalid schemes', () => {
  const allowed = parseAllowedOrigins(
    ' https://parsavakili.ir/ , https://portfolio.vercel.app, *, javascript:alert(1), http://localhost:3000/ '
  );
  assert.equal(allowed.has('https://parsavakili.ir'), true);
  assert.equal(allowed.has('https://portfolio.vercel.app'), true);
  assert.equal(allowed.has('http://localhost:3000'), true);
  assert.equal(allowed.has('*'), false);
  assert.equal(allowed.size, 3);
});

test('createRenderCorsMiddleware echoes exact allowed origins with credentials and blocks unknown preflights', async () => {
  const app = express();
  app.use(createRenderCorsMiddleware('https://parsavakili.ir, https://preview.vercel.app'));
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const allowedPreflight = await fetch(`${baseUrl}/api/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://parsavakili.ir',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Authorization, Content-Type',
      },
    });
    assert.equal(allowedPreflight.status, 204);
    assert.equal(
      allowedPreflight.headers.get('access-control-allow-origin'),
      'https://parsavakili.ir'
    );
    assert.equal(allowedPreflight.headers.get('access-control-allow-credentials'), 'true');
    assert.match(
      allowedPreflight.headers.get('access-control-allow-headers') || '',
      /Authorization/i
    );

    const blockedPreflight = await fetch(`${baseUrl}/api/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.example.com',
        'Access-Control-Request-Method': 'POST',
      },
    });
    assert.equal(blockedPreflight.status, 403);
    assert.equal(blockedPreflight.headers.get('access-control-allow-origin'), null);

    const allowedGet = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://preview.vercel.app' },
    });
    assert.equal(allowedGet.status, 200);
    assert.equal(
      allowedGet.headers.get('access-control-allow-origin'),
      'https://preview.vercel.app'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('configureZeroTimeoutUndici zeroes headersTimeout and bodyTimeout on Node undici dispatcher', () => {
  const result = configureZeroTimeoutUndici();
  assert.equal(result.dispatcherFound, true);
  assert.ok(result.agentsPatched >= 1);
});

test('createApiApp() without options exposes GET /api/health with vercel-serverless mode and telemetry', async () => {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.match(healthRes.headers.get('cache-control') || '', /no-store/);

    const body = (await healthRes.json()) as {
      ok: boolean;
      mode: string;
      uptimeSec: number;
      telemetry: Record<string, unknown>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.mode, 'vercel-serverless');
    assert.equal(typeof body.uptimeSec, 'number');
    assert.ok(body.telemetry);
    assert.equal(typeof body.telemetry.rssMb, 'number');
    assert.equal(typeof body.telemetry.rssLimitMb, 'number');
    assert.equal(typeof body.telemetry.rssPercent, 'number');
    assert.equal(typeof body.telemetry.heapUsedMb, 'number');
    assert.equal(typeof body.telemetry.eventLoopLagMs, 'number');
    assert.ok(['healthy', 'warning', 'shedding'].includes(String(body.telemetry.state)));
    assert.equal(typeof body.telemetry.activeAiStreams, 'number');
    assert.equal(typeof body.telemetry.maxAiStreams, 'number');
    assert.equal(typeof body.telemetry.activeCrawls, 'number');
    assert.equal(typeof body.telemetry.maxCrawls, 'number');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('createApiApp({ aiOnly: true }) exposes health + AI/LLM/Scraper routes, handles apex/www CORS, and omits Shop/Blog/Auth routes', async () => {
  const app = createApiApp({
    aiOnly: true,
    corsMiddleware: createRenderCorsMiddleware(
      'https://parsavakili.ir,https://www.parsavakili.ir'
    ),
  });
  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: 'Route not enabled on AI-only backend.' });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://parsavakili.ir' },
    });
    assert.equal(healthRes.status, 200);
    assert.match(healthRes.headers.get('cache-control') || '', /no-store/);
    assert.equal(healthRes.headers.get('access-control-allow-origin'), 'https://parsavakili.ir');
    const healthJson = (await healthRes.json()) as {
      ok: boolean;
      mode: string;
      uptimeSec: number;
      telemetry: Record<string, unknown>;
    };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.mode, 'render-ai-only');
    assert.equal(typeof healthJson.uptimeSec, 'number');
    assert.ok(healthJson.telemetry);
    assert.equal(typeof healthJson.telemetry.rssMb, 'number');
    assert.equal(typeof healthJson.telemetry.rssLimitMb, 'number');
    assert.equal(typeof healthJson.telemetry.activeAiStreams, 'number');

    for (const origin of ['https://parsavakili.ir', 'https://www.parsavakili.ir']) {
      const preflight = await fetch(`${baseUrl}/api/ai/chat`, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Authorization, Content-Type, X-Guest-Fingerprint',
        },
      });
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
      assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');
    }

    const llmModelsRes = await fetch(`${baseUrl}/api/llm/models`);
    assert.equal(llmModelsRes.status, 200);

    const adminDiagRes = await fetch(`${baseUrl}/api/admin/ai-diagnostics/models`, {
      headers: { Origin: 'https://www.parsavakili.ir' },
    });
    assert.equal(adminDiagRes.status, 401);
    assert.equal(
      adminDiagRes.headers.get('access-control-allow-origin'),
      'https://www.parsavakili.ir'
    );

    const shopRes = await fetch(`${baseUrl}/api/shop/products`);
    assert.equal(shopRes.status, 404);

    const blogRes = await fetch(`${baseUrl}/api/blog/posts`);
    assert.equal(blogRes.status, 404);

    const authStatusRes = await fetch(`${baseUrl}/api/auth/status`);
    assert.equal(authStatusRes.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('readServiceAccount accepts raw JSON, quoted JSON, padded Base64, and unpadded Base64 in FIREBASE_SERVICE_ACCOUNT_JSON_BASE64', () => {
  const prevJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const prevB64 = process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64;
  const prevGac = process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;

  const syntheticAccount = {
    type: 'service_account',
    project_id: 'demo-test-project',
    private_key: '-----BEGIN PRIVATE KEY-----\\nTEST_ONLY_SYNTHETIC_KEY\\n-----END PRIVATE KEY-----\\n',
    client_email: 'demo@demo-test-project.iam.gserviceaccount.com',
  };
  const rawJson = JSON.stringify(syntheticAccount);
  const paddedB64 = Buffer.from(rawJson, 'utf8').toString('base64');
  const unpaddedB64 = paddedB64.replace(/=+$/, '');

  try {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;

    for (const candidate of [rawJson, `'${rawJson}'`, paddedB64, unpaddedB64]) {
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 = candidate;
      const parsed = readServiceAccount();
      assert.ok(parsed, 'Expected service account to parse cleanly');
      assert.equal(parsed.project_id, 'demo-test-project');
      assert.equal(
        parsed.private_key,
        '-----BEGIN PRIVATE KEY-----\nTEST_ONLY_SYNTHETIC_KEY\n-----END PRIVATE KEY-----\n'
      );
    }
  } finally {
    if (prevJson === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevJson;
    if (prevB64 === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON_BASE64 = prevB64;
    if (prevGac === undefined) delete process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
    else process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON = prevGac;
  }
});

test('buildSecurityHeaders allows Render backend origin in CSP connect-src', () => {
  const headers = buildSecurityHeaders(true);
  const csp = headers['Content-Security-Policy'] || '';
  assert.match(csp, /connect-src[^;]*https:\/\/\*\.onrender\.com/);
});

test('createApiApp() handles chat OPTIONS preflights (204 + exposed job headers), admin 401 before 405, and bundled SSRF 400s', async () => {
  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    for (const p of ['/api/ai/chat', '/api/chat']) {
      const preflight = await fetch(`${baseUrl}${p}`, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://www.parsavakili.ir',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Authorization, Content-Type, X-Chat-Job-Id, X-Chat-Resume-Token',
        },
      });
      assert.equal(preflight.status, 204, `Expected 204 for OPTIONS ${p}`);
      const expose = preflight.headers.get('access-control-expose-headers') || '';
      assert.match(expose, /X-Chat-Job-Id/i);
      assert.match(expose, /X-Chat-Resume-Token/i);
    }

    for (const [method, p] of [
      ['GET', '/api/admin/traffic/overview'],
      ['GET', '/api/admin/traffic/policy'],
      ['GET', '/api/admin/models/sync'],
      ['GET', '/api/admin/models/overrides'],
      ['POST', '/api/admin/models/sync'],
      ['PUT', '/api/admin/models/overrides'],
    ] as const) {
      const res = await fetch(`${baseUrl}${p}`, { method });
      assert.equal(res.status, 401, `Expected 401 for ${method} ${p}, got ${res.status}`);
      assert.match(res.headers.get('cache-control') || '', /no-store/i);
    }

    for (const seedUrl of [
      'http://127.0.0.1',
      'http://localhost:3000',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.1/admin',
    ]) {
      const res = await fetch(`${baseUrl}/api/scraper/crawl`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seedUrl, strategy: 'single', maxDepth: 0, maxPages: 1 }),
      });
      assert.equal(res.status, 400, `Expected 400 for SSRF ${seedUrl}, got ${res.status}`);
      const txt = await res.text();
      assert.doesNotMatch(txt, /CRAWL_DAILY_CAP/i);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
