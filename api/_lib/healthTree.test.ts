import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import nodemailer from 'nodemailer';
import { handleHealthTreeRequest, htComputeOverallScore } from './healthTree/handler';
import { htMaskSecretsDeep, htMaskSecretsString } from './healthTree/masking';
import { htRollupRenderModelCatalogStatus } from './healthTree/renderProbes';
import { htModelStatusForPing, htProbeCommsBranch } from './healthTree/vercelProbes';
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

  const withError = [
    ...healthyWithWarningsAndSlow,
    mkNode('model:kumo-relational', 'error'),
  ];
  assert.equal(htRollupRenderModelCatalogStatus(withError), 'error');
});

