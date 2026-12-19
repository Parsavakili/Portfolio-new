import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';
import {
  handleHealthTreeRequest,
  htComputeOverallScore,
  resetHealthTreeQuickCacheForTests,
} from './healthTree/handler';
import { htMaskSecretsDeep, htMaskSecretsString } from './healthTree/masking';
import {
  htProbeRenderBranch,
  htRollupRenderModelCatalogStatus,
  htShouldDeepPingModel,
} from './healthTree/renderProbes';
import {
  htBuildBridgeAdminSyncNode,
  htBuildChatJobsNode,
  htBuildModelDiscoveryNode,
  htBuildScrapeEngineNode,
  htBuildTrafficEngineNode,
} from './healthTree/subsystemProbes';
import {
  htModelStatusForPing,
  htProbeCommsBranch,
  htWorstStatus,
} from './healthTree/vercelProbes';
import { sampleResourceTelemetry } from './resourceGuard';
import type { HealthTreeApiResponse, HealthTreeNode, HealthTreeRuntimeContext } from './healthTree/types';

function createRuntimeContext(
  overrides: Partial<HealthTreeRuntimeContext> = {}
): HealthTreeRuntimeContext {
  return {
    aiOnly: false,
    storageBackend: () => 'firestore',
    storageIsEphemeral: () => false,
    firestoreUnavailableReason: () => null,
    getStoreCounts: () => ({
      hasSiteSettings: true,
      settingsUpdatedAt: '2026-12-17T00:00:00.000Z',
      cmsItems: 18,
      shopProducts: 6,
      shopOrders: 2,
      blogPosts: 4,
      blogComments: 3,
      guestbookEntries: 5,
      contactMessages: 1,
      shopCustomers: 2,
      shopCoupons: 1,
    }),
    getAuthSummary: () => ({
      envCredentialsConfigured: true,
      hasAdminAccount: true,
      googleClientIdConfigured: false,
      sessionSecretMode: 'env',
    }),
    getNotificationSummary: () => ({
      emailPrimaryProvider: 'gmail',
      providerOrder: ['gmail', 'smtp', 'resend'],
      gmailConfigured: false,
      gmailUser: '',
      gmailAppPassword: '',
      smtpConfigured: false,
      smtpMissingPassword: false,
      smtpHost: '',
      smtpPort: 587,
      smtpSecure: 'auto',
      smtpUser: '',
      smtpPass: '',
      smtpFromEmail: '',
      smtpResendHost: false,
      smtpWebmailFromMismatch: false,
      resendConfigured: false,
      telegramConfigured: false,
      webhookConfigured: false,
      webhookUrl: '',
      notifyEmailConfigured: false,
      decryptionWarnings: {
        telegram: false,
        resend: false,
        gmail: false,
        smtp: false,
      },
    }),
    testFirestorePing: async () => ({ ok: true, latencyMs: 12 }),
    ...overrides,
  };
}

test('htMaskSecretsString & htMaskSecretsDeep scrub API keys, private keys, Bearer tokens, and env secrets', () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'custom-secret-gemini-value-999';

  try {
    const sample = {
      nvidia: 'nvapi-AbCdEfGhIjKlMnOpQrStUvWxYz1234',
      google: 'AIzaSyD1234567890abcdefghijklmnopq',
      openAi: 'sk-proj-1234567890abcdef123456',
      resend: 're_1234567890abcdef123456',
      telegram: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw',
      authHeader: 'Bearer super-secret-admin-jwt-token',
      pem: '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqh\n-----END PRIVATE KEY-----',
      password: 'my-smtp-app-password',
      leakedEnv: 'Failed with key custom-secret-gemini-value-999',
    };

    const masked = htMaskSecretsDeep(sample);
    const serialized = JSON.stringify(masked);

    assert.equal(serialized.includes('nvapi-AbCdEf'), false);
    assert.equal(serialized.includes('AIzaSyD123456'), false);
    assert.equal(serialized.includes('sk-proj-123456'), false);
    assert.equal(serialized.includes('re_1234567890'), false);
    assert.equal(serialized.includes('AAHdqTcvCH1vGW'), false);
    assert.equal(serialized.includes('super-secret-admin-jwt-token'), false);
    assert.equal(serialized.includes('MIIEvQIBADANBgkqh'), false);
    assert.equal(serialized.includes('my-smtp-app-password'), false);
    assert.equal(serialized.includes('custom-secret-gemini-value-999'), false);
    assert.equal(masked.password, '[REDACTED]');
    assert.equal(htMaskSecretsString('https://api.example.com?key=topsecret123'), 'https://api.example.com?key=[REDACTED]');
  } finally {
    if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGemini;
  }
});

test('htProbeCommsBranch deep verification uses transporter.verify() and NEVER invokes sendMail()', async () => {
  let verifyCalls = 0;
  let sendMailCalls = 0;
  const origCreateTransport = nodemailer.createTransport;

  (nodemailer as unknown as { createTransport: unknown }).createTransport = () => ({
    verify: async () => {
      verifyCalls += 1;
      return true;
    },
    sendMail: async () => {
      sendMailCalls += 1;
      throw new Error('sendMail must NEVER be called by health probes');
    },
    close: () => {},
  });

  try {
    const ctx = createRuntimeContext({
      getNotificationSummary: () => ({
        emailPrimaryProvider: 'gmail',
        providerOrder: ['gmail'],
        gmailConfigured: true,
        gmailUser: 'parsa@gmail.com',
        gmailAppPassword: 'abcd efgh ijkl mnop',
        smtpConfigured: false,
        smtpMissingPassword: false,
        smtpHost: '',
        smtpPort: 587,
        smtpSecure: 'auto',
        smtpUser: '',
        smtpPass: '',
        smtpFromEmail: '',
        smtpResendHost: false,
        smtpWebmailFromMismatch: false,
        resendConfigured: false,
        telegramConfigured: false,
        webhookConfigured: false,
        webhookUrl: '',
        notifyEmailConfigured: true,
        decryptionWarnings: {
          telegram: false,
          resend: false,
          gmail: false,
          smtp: false,
        },
      }),
    });

    // Quick mode skips network verify()
    const quickNode = await htProbeCommsBranch('quick', ctx);
    assert.equal(verifyCalls, 0);
    assert.equal(sendMailCalls, 0);
    assert.equal(quickNode.status, 'healthy');

    // Deep mode runs verify() cleanly without ever touching sendMail()
    const deepNode = await htProbeCommsBranch('deep', ctx);
    assert.equal(verifyCalls, 1);
    assert.equal(sendMailCalls, 0);
    const smtpLeaf = deepNode.children?.find((c) => c.id === 'comms-smtp-gmail');
    assert.equal(smtpLeaf?.status, 'healthy');
    assert.equal(smtpLeaf?.metrics?.verifiedWithoutSending, true);
  } finally {
    (nodemailer as unknown as { createTransport: unknown }).createTransport = origCreateTransport;
  }
});

test('handleHealthTreeRequest returns scoped trees, telemetry in render scope, and masked payloads', async () => {
  let payload: HealthTreeApiResponse | null = null;
  const req = {
    query: { scope: 'vercel', mode: 'quick' },
    body: {},
  } as unknown as Request;
  const res = {
    json(data: HealthTreeApiResponse) {
      payload = data;
      return this;
    },
  } as unknown as Response;

  await handleHealthTreeRequest(req, res, createRuntimeContext());
  assert.ok(payload);
  const data = payload as HealthTreeApiResponse;
  assert.equal(data.scope, 'vercel');
  assert.equal(data.mode, 'quick');
  assert.ok(data.nodes.some((n) => n.id === 'vercel-branch'));
  assert.ok(data.nodes.some((n) => n.id === 'database-branch'));
  assert.ok(data.nodes.some((n) => n.id === 'comms-branch'));
  assert.equal(data.renderTelemetry, undefined);

  // Compute overall score sanity check
  assert.equal(
    htComputeOverallScore({
      healthy: 10,
      degraded: 0,
      warning: 0,
      error: 0,
      unconfigured: 0,
      total: 10,
    }),
    100
  );
  assert.ok(
    htComputeOverallScore({
      healthy: 5,
      degraded: 0,
      warning: 0,
      error: 5,
      unconfigured: 0,
      total: 10,
    }) < 60
  );
});

test('htModelStatusForPing classifies aborts, timeouts, and null httpStatus strictly as warning', () => {
  assert.equal(htModelStatusForPing('failed', 'This operation was aborted', null, false), 'warning');
  assert.equal(htModelStatusForPing('failed', 'The operation was aborted', null, false), 'warning');
  assert.equal(htModelStatusForPing('failed', 'Model ping timeout (18000ms)', null, true), 'warning');
  assert.equal(htModelStatusForPing('failed', 'Probe exceeded limit', 504, true), 'warning');
  assert.equal(htModelStatusForPing('failed', 'ETIMEDOUT', null, false), 'warning');
  assert.equal(htModelStatusForPing('failed', 'ECONNRESET', null, false), 'warning');
  assert.equal(htModelStatusForPing('failed', 'Some error', 503, false), 'warning');
  assert.equal(htModelStatusForPing('failed', 'Some error', 429, false), 'warning');
  assert.equal(htModelStatusForPing('failed', 'Some error', 402, false), 'warning');
  assert.equal(htModelStatusForPing('failed', 'Some error', 500, false), 'error');
});

test('htRollupRenderModelCatalogStatus returns healthy when 0 errors and primary Gemini + Nemotron models are healthy', () => {
  const mkNode = (id: string, status: HealthTreeNode['status']): HealthTreeNode => ({
    id,
    labelEn: id,
    labelFa: id,
    branch: 'render',
    status,
    latencyMs: 100,
    summaryEn: '',
    summaryFa: '',
  });

  const healthyWithWarningsAndSlow = [
    mkNode('model:gemini-3.5-flash-lite', 'healthy'),
    mkNode('model:nvidia/nemotron-3.5-bolt-e4b', 'healthy'),
    mkNode('model:kumo-tabular', 'healthy'),
    mkNode('model:kumo-relational', 'healthy'),
    mkNode('model:perplexity-ai/pplx-decider-v1.3', 'degraded'),
    mkNode('model:moonshotai/kimi-k3.1-pro', 'warning'),
    mkNode('model:z-ai/glm-5.3-flash-free', 'warning'),
  ];
  assert.equal(htRollupRenderModelCatalogStatus(healthyWithWarningsAndSlow), 'healthy');

  const slowPrimaryOnly = [
    mkNode('model:gemini-3.5-flash-lite', 'degraded'),
    mkNode('model:gemini-3.5-flash', 'degraded'),
    mkNode('model:z-ai/glm-5.3-flash-free', 'warning'),
  ];
  assert.equal(htRollupRenderModelCatalogStatus(slowPrimaryOnly), 'healthy');

  const withError = [
    ...healthyWithWarningsAndSlow,
    mkNode('model:kumo-relational', 'error'),
  ];
  assert.equal(htRollupRenderModelCatalogStatus(withError), 'error');
});

test('htShouldDeepPingModel selects fast core model per provider plus pinned IDs', () => {
  assert.equal(htShouldDeepPingModel('gemini-3.5-flash-lite'), true);
  assert.equal(htShouldDeepPingModel('nvidia/nemotron-3-super-120b-a12b'), true);
  assert.equal(htShouldDeepPingModel('gemini-3.5-flash'), false);
  assert.equal(htShouldDeepPingModel('nvidia/nemotron-3.5-bolt-e4b'), false);
  assert.equal(htShouldDeepPingModel('gemini-3.5-flash', new Set(['gemini-3.5-flash'])), true);
  assert.equal(
    htShouldDeepPingModel('nvidia/nemotron-3.5-bolt-e4b', new Set(['nvidia/nemotron-3.5-bolt-e4b'])),
    true
  );
});

test('htWorstStatus ignores optional unconfigured providers unless every input is unconfigured', () => {
  assert.equal(htWorstStatus(['healthy', 'unconfigured']), 'healthy');
  assert.equal(htWorstStatus(['unconfigured', 'healthy', 'unconfigured']), 'healthy');
  assert.equal(htWorstStatus(['unconfigured', 'unconfigured']), 'unconfigured');
  assert.equal(htWorstStatus([]), 'unconfigured');
  assert.equal(htWorstStatus(['healthy', 'unconfigured', 'warning']), 'warning');
  assert.equal(htWorstStatus(['healthy', 'unconfigured', 'error']), 'error');
});

test('handleHealthTreeRequest caches Quick Scan for 10s and bypasses cache with refresh=1', async () => {
  resetHealthTreeQuickCacheForTests();
  let pingCalls = 0;
  const ctx = createRuntimeContext({
    testFirestorePing: async () => {
      pingCalls += 1;
      return { ok: true, latencyMs: 5 };
    },
  });

  const invoke = async (query: Record<string, string>) => {
    let out: HealthTreeApiResponse | null = null;
    await handleHealthTreeRequest(
      { query, body: {} } as unknown as Request,
      {
        json(data: HealthTreeApiResponse) {
          out = data;
          return this;
        },
      } as unknown as Response,
      ctx
    );
    assert.ok(out);
    return out as HealthTreeApiResponse;
  };

  const first = await invoke({ scope: 'vercel', mode: 'quick' });
  assert.equal(first.cached, false);
  assert.equal(typeof first.scanDurationMs, 'number');
  assert.equal(pingCalls, 1);

  const second = await invoke({ scope: 'vercel', mode: 'quick' });
  assert.equal(second.cached, true);
  assert.equal(pingCalls, 1);

  const refreshed = await invoke({ scope: 'vercel', mode: 'quick', refresh: '1' });
  assert.equal(refreshed.cached, false);
  assert.equal(pingCalls, 2);
});

test('handleHealthTreeRequest isolates a slow branch timeout without hanging healthy branches', async () => {
  resetHealthTreeQuickCacheForTests();
  const ctx = createRuntimeContext({
    testFirestorePing: () => new Promise(() => {}),
  });
  let out: HealthTreeApiResponse | null = null;
  await handleHealthTreeRequest(
    { query: { scope: 'vercel', mode: 'quick', refresh: '1' }, body: {} } as unknown as Request,
    {
      json(data: HealthTreeApiResponse) {
        out = data;
        return this;
      },
    } as unknown as Response,
    ctx
  );
  assert.ok(out);
  const data = out as HealthTreeApiResponse;
  const db = data.nodes.find((n) => n.id === 'database-branch');
  const vercel = data.nodes.find((n) => n.id === 'vercel-branch');
  assert.equal(db?.status, 'warning');
  assert.match(db?.summaryEn ?? '', /timed out/i);
  assert.ok(vercel);
});

test('htMaskSecretsDeep scrubs Cloudflare account paths, cfToken, accountId, and extended provider env secrets', () => {
  const prevCf = process.env.CLOUDFLARE_API_TOKEN;
  const prevAcc = process.env.CLOUDFLARE_ACCOUNT_ID;
  const prevGh = process.env.GITHUB_MODELS_TOKEN;
  process.env.CLOUDFLARE_API_TOKEN = 'cf-super-secret-token-xyz123';
  process.env.CLOUDFLARE_ACCOUNT_ID = 'acct9876543210abcdef';
  process.env.GITHUB_MODELS_TOKEN = 'ghp_TestSecretModelsToken12345';
  try {
    const masked = htMaskSecretsDeep({
      url: 'https://api.cloudflare.com/client/v4/accounts/acct9876543210abcdef/ai/run/test',
      cfToken: 'raw-cf-token',
      accountId: 'raw-account-id',
      detail: 'leaked cf-super-secret-token-xyz123 and ghp_TestSecretModelsToken12345',
    });
    const text = JSON.stringify(masked);
    assert.equal(text.includes('cf-super-secret-token-xyz123'), false);
    assert.equal(text.includes('acct9876543210abcdef'), false);
    assert.equal(text.includes('ghp_TestSecretModelsToken12345'), false);
    assert.equal(masked.cfToken, '[REDACTED]');
    assert.equal(masked.accountId, '[REDACTED]');
    assert.match(masked.url, /\/accounts\/\[REDACTED_ACCOUNT\]\//);
  } finally {
    if (prevCf === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = prevCf;
    if (prevAcc === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = prevAcc;
    if (prevGh === undefined) delete process.env.GITHUB_MODELS_TOKEN;
    else process.env.GITHUB_MODELS_TOKEN = prevGh;
  }
});

test('all 5 new zero-token subsystem probes report structured diagnostics and verify SSRF guard', () => {
  const telemetry = sampleResourceTelemetry(180, 12);
  const discovery = htBuildModelDiscoveryNode();
  const traffic = htBuildTrafficEngineNode(telemetry);
  const chatJobs = htBuildChatJobsNode();
  const scrape = htBuildScrapeEngineNode(telemetry);
  const bridge = htBuildBridgeAdminSyncNode({ remoteReachable: true, remoteLatencyMs: 42 });

  assert.equal(discovery.id, 'render-model-discovery');
  assert.equal(traffic.id, 'render-traffic-engine');
  assert.equal(chatJobs.id, 'render-chat-jobs');
  assert.equal(chatJobs.metrics?.ttlMinutes, 10);
  assert.equal(scrape.id, 'render-scrape-engine');
  assert.equal(scrape.metrics?.ssrfGuardActive, true);
  assert.equal(scrape.metrics?.ssrfLoopbackBlocked, true);
  assert.equal(scrape.metrics?.ssrfMetadataBlocked, true);
  assert.equal(bridge.id, 'bridge-admin-sync');
  assert.equal(bridge.metrics?.remoteReachable, true);
  assert.equal(bridge.metrics?.persistentAdminDays, 30);
});

test('htBuildChatJobsNode reports real counts with no undefined/NaN and marks degraded at >= 90% capacity', () => {
  const normal = htBuildChatJobsNode();
  assert.equal(normal.status, 'healthy');
  assert.ok(!normal.summaryEn.includes('undefined'), `Got: ${normal.summaryEn}`);
  assert.ok(!normal.summaryFa.includes('undefined'), `Got: ${normal.summaryFa}`);
  assert.ok(!normal.summaryEn.includes('NaN'), `Got: ${normal.summaryEn}`);
  assert.equal(Number.isFinite(normal.metrics?.utilization), true);
  assert.match(normal.summaryEn, /^\d+\/40 jobs \(\d+ running, \d+ queued\), TTL 10m\.$/);

  const highLoad = htBuildChatJobsNode({
    total: 36,
    running: 4,
    queued: 3,
    maxEntries: 40,
    ttlMs: 10 * 60 * 1000,
  });
  assert.equal(highLoad.status, 'degraded');
  assert.equal(highLoad.metrics?.utilization, 0.9);
  assert.equal(highLoad.summaryEn, '36/40 jobs (4 running, 3 queued), TTL 10m.');
  assert.equal(highLoad.metrics?.storedJobs, 36);
  assert.equal(highLoad.metrics?.runningJobs, 4);
  assert.equal(highLoad.metrics?.queuedJobs, 3);
});

test('handleHealthTreeRequest and htProbeRenderBranch populate render children when ctx.aiOnly is true without RENDER_AI_ONLY env', async () => {
  const prevEnv = process.env.RENDER_AI_ONLY;
  delete process.env.RENDER_AI_ONLY;
  resetHealthTreeQuickCacheForTests();
  try {
    const direct = await htProbeRenderBranch('quick', undefined, true);
    assert.ok((direct.branchNode.children?.length ?? 0) > 0);
    const chatJobsChild = direct.branchNode.children?.find((c) => c.id === 'render-chat-jobs');
    assert.ok(chatJobsChild);
    assert.ok(!chatJobsChild.summaryEn.includes('undefined'));

    let payload: HealthTreeApiResponse | null = null;
    await handleHealthTreeRequest(
      { query: { scope: 'render', mode: 'quick', refresh: '1' }, body: {} } as unknown as Request,
      {
        json(data: HealthTreeApiResponse) {
          payload = data;
          return this;
        },
      } as unknown as Response,
      createRuntimeContext({ aiOnly: true })
    );
    assert.ok(payload);
    const data = payload as HealthTreeApiResponse;
    const renderBranch = data.nodes.find((n) => n.id === 'render-branch');
    assert.ok(renderBranch);
    assert.ok((renderBranch.children?.length ?? 0) >= 8);
    assert.notEqual(renderBranch.status, 'unconfigured');
  } finally {
    if (prevEnv === undefined) delete process.env.RENDER_AI_ONLY;
    else process.env.RENDER_AI_ONLY = prevEnv;
  }
});


