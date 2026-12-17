import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import {
  configureZeroTimeoutUndici,
  createRenderCorsMiddleware,
  parseAllowedOrigins,
} from './renderRuntime';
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

test('createApiApp({ aiOnly: true }) exposes health + AI/LLM/Scraper routes and omits Shop/Blog/Auth routes', async () => {
  const app = createApiApp({
    aiOnly: true,
    corsMiddleware: createRenderCorsMiddleware('https://parsavakili.ir'),
    healthHandler: (_req, res) => {
      res.status(200).json({
        ok: true,
        mode: 'render-ai-only',
        uptimeSec: Math.floor(process.uptime()),
      });
    },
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
    assert.equal(healthRes.headers.get('access-control-allow-origin'), 'https://parsavakili.ir');
    const healthJson = (await healthRes.json()) as {
      ok: boolean;
      mode: string;
      uptimeSec: number;
    };
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.mode, 'render-ai-only');
    assert.equal(typeof healthJson.uptimeSec, 'number');

    const llmModelsRes = await fetch(`${baseUrl}/api/llm/models`);
    assert.equal(llmModelsRes.status, 200);

    const adminDiagRes = await fetch(`${baseUrl}/api/admin/ai-diagnostics/models`);
    assert.equal(adminDiagRes.status, 401);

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
