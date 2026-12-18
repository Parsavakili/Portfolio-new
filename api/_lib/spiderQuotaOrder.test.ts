import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import {
  getSpiderDailyQuotaCountForTests,
  handleSpiderCrawlProxy,
  resetSpiderDailyQuotaForTests,
} from './spiderGateway';
import type { GatewayActorIdentity } from './ai/llmGatewayTypes';

interface MockJsonResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: unknown;
}

function createMockRes(): { res: Response; out: MockJsonResponse } {
  const out: MockJsonResponse = { statusCode: 200, headers: {}, body: undefined };
  const res = {
    headersSent: false,
    writableEnded: false,
    setHeader(name: string, value: string) {
      out.headers[name.toLowerCase()] = String(value);
      return res;
    },
    status(code: number) {
      out.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      out.body = payload;
      res.headersSent = true;
      res.writableEnded = true;
      return res;
    },
    write() {
      res.headersSent = true;
      return true;
    },
    end() {
      res.headersSent = true;
      res.writableEnded = true;
      return res;
    },
  } as unknown as Response;
  return { res, out };
}

function createMockReq(seedUrl: string, ip: string): Request {
  return {
    body: {
      seedUrl,
      strategy: 'single',
      maxDepth: 0,
      maxPages: 1,
    },
    ip,
    headers: {},
    socket: { remoteAddress: ip },
    on() {
      return this;
    },
    off() {
      return this;
    },
  } as unknown as Request;
}

test('handleSpiderCrawlProxy rejects SSRF and invalid URLs with 400 without consuming daily crawl quota', async () => {
  resetSpiderDailyQuotaForTests();
  const actor: GatewayActorIdentity = {
    subjectId: 'user:ssrf-quota-check',
    tier: 'regular',
  };

  const blockedUrls = [
    'http://127.0.0.1/',
    'http://localhost:3000/internal',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/admin',
    'not-a-valid-url',
  ];

  for (let i = 0; i < blockedUrls.length; i += 1) {
    const req = createMockReq(blockedUrls[i], `198.51.100.${10 + i}`);
    const { res, out } = createMockRes();
    await handleSpiderCrawlProxy(req, res, () => actor);

    assert.equal(
      out.statusCode,
      400,
      `Expected HTTP 400 for blocked URL ${blockedUrls[i]}, got ${out.statusCode}`
    );
    assert.equal(
      getSpiderDailyQuotaCountForTests(actor.subjectId),
      0,
      `Daily crawl quota must remain 0 after rejected URL ${blockedUrls[i]}`
    );
  }

  resetSpiderDailyQuotaForTests();
});
