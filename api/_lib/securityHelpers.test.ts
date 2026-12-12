import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSecurityHeaders,
  decryptSecretDetailed,
  decryptSecretValue,
  encryptSecretValue,
  isAllowedPublicSmtpHost,
  isAllowedPublicWebhookUrl,
  isPrivateOrReservedIp,
  normalizeSmtpPort,
  normalizeSmtpSecure,
  resolveAndValidateSmtpHost,
  resolveAndValidateWebhookUrl,
  resolveSmtpTlsOptions,
  resolveTrustedClientIp,
  sanitizeEmailHeaderValue,
  sanitizeSmtpErrorDetail,
} from './securityHelpers';

test('resolveTrustedClientIp uses Express req.ip and ignores spoofed headers', () => {
  assert.equal(
    resolveTrustedClientIp({ ip: '::ffff:203.0.113.42', socket: { remoteAddress: '127.0.0.1' } }),
    '203.0.113.42'
  );
  assert.equal(resolveTrustedClientIp({ ip: '198.51.100.7' }), '198.51.100.7');
  assert.equal(resolveTrustedClientIp({ socket: { remoteAddress: '::1' } }), '::1');
  assert.equal(resolveTrustedClientIp({}), 'unknown');
});

test('isPrivateOrReservedIp blocks IPv4 and IPv6 loopback, ULA, link-local, metadata, and mapped IPs', () => {
  const blocked = [
    '127.0.0.1',
    '127.255.255.254',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '[::1]',
    '::',
    'fc00::1',
    'fd12:3456:789a::1',
    'fe80::1',
    'fe80::1%eth0',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    '::ffff:10.0.0.5',
    '::ffff:7f00:1',
    '64:ff9b::127.0.0.1',
    '2001:db8::1',
  ];
  for (const ip of blocked) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected ${ip} to be blocked`);
  }

  const allowed = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946'];
  for (const ip of allowed) {
    assert.equal(isPrivateOrReservedIp(ip), false, `Expected ${ip} to be allowed`);
  }
});

test('isAllowedPublicWebhookUrl blocks bracketed IPv6, private IPv6, HTTP, and metadata endpoints', () => {
  const rejected = [
    'http://hooks.example.com/notify',
    'https://[::1]/hook',
    'https://[fc00::1]/hook',
    'https://[fd00::1234]/hook',
    'https://[fe80::1]/hook',
    'https://[::ffff:127.0.0.1]/hook',
    'https://169.254.169.254/latest/meta-data/',
    'https://localhost/hook',
    'https://service.internal/hook',
    'https://metadata.google.internal/computeMetadata/v1/',
    'https://2130706433/hook',
    'https://user:pass@hooks.example.com/hook',
    'https://intranet/hook',
  ];
  for (const url of rejected) {
    assert.equal(isAllowedPublicWebhookUrl(url), false, `Expected ${url} to be rejected`);
  }

  assert.equal(isAllowedPublicWebhookUrl('https://hooks.slack.com/services/T00/B00/XXX'), true);
  assert.equal(isAllowedPublicWebhookUrl('https://discord.com/api/webhooks/123/abc'), true);
});

test('resolveAndValidateWebhookUrl blocks DNS rebinding to private IPv4/IPv6 addresses', async () => {
  const rebindV4 = await resolveAndValidateWebhookUrl('https://evil.example.com/hook', async () => [
    { address: '93.184.216.34', family: 4 },
    { address: '127.0.0.1', family: 4 },
  ]);
  assert.equal(rebindV4.ok, false);

  const rebindV6 = await resolveAndValidateWebhookUrl('https://evil6.example.com/hook', async () => [
    { address: 'fc00::1', family: 6 },
  ]);
  assert.equal(rebindV6.ok, false);

  const safe = await resolveAndValidateWebhookUrl('https://hooks.example.com/hook', async () => [
    { address: '93.184.216.34', family: 4 },
  ]);
  assert.equal(safe.ok, true);
});

test('AES-256-GCM secret encryption round-trips cleanly and tolerates legacy plaintext', () => {
  const key = 'test-master-secret-at-least-32-chars-long';
  const original = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';
  const encrypted = encryptSecretValue(original, key);
  assert.ok(encrypted.startsWith('enc:v1:'));
  assert.notEqual(encrypted, original);
  assert.ok(!encrypted.includes(original));

  assert.equal(decryptSecretValue(encrypted, key), original);
  // Idempotent if already encrypted
  assert.equal(encryptSecretValue(encrypted, key), encrypted);
  // Wrong key fails closed to empty string
  assert.equal(decryptSecretValue(encrypted, 'different-key-value-that-does-not-match'), '');
  // Legacy plaintext passes through until re-saved
  assert.equal(decryptSecretValue('legacy-plain-token', key), 'legacy-plain-token');
});

test('buildSecurityHeaders emits CSP, Permissions-Policy, nosniff, and conditional HSTS', () => {
  const httpHeaders = buildSecurityHeaders(false);
  assert.equal(httpHeaders['X-Content-Type-Options'], 'nosniff');
  assert.ok(httpHeaders['Content-Security-Policy'].includes("default-src 'self'"));
  assert.ok(httpHeaders['Content-Security-Policy'].includes("frame-ancestors 'self'"));
  assert.ok(httpHeaders['Permissions-Policy'].includes('camera=()'));
  assert.equal(httpHeaders['Strict-Transport-Security'], undefined);

  const httpsHeaders = buildSecurityHeaders(true);
  assert.ok(httpsHeaders['Strict-Transport-Security']?.includes('max-age=31536000'));
});

test('normalizeSmtpPort, normalizeSmtpSecure, and resolveSmtpTlsOptions handle standard and edge inputs', () => {
  assert.equal(normalizeSmtpPort(465), 465);
  assert.equal(normalizeSmtpPort('587'), 587);
  assert.equal(normalizeSmtpPort('0', 587), 587);
  assert.equal(normalizeSmtpPort(70000, 587), 587);
  assert.equal(normalizeSmtpPort('invalid', 465), 465);

  assert.equal(normalizeSmtpSecure('ssl'), 'ssl');
  assert.equal(normalizeSmtpSecure('true'), 'ssl');
  assert.equal(normalizeSmtpSecure('starttls'), 'starttls');
  assert.equal(normalizeSmtpSecure('false'), 'starttls');
  assert.equal(normalizeSmtpSecure('auto'), 'auto');
  assert.equal(normalizeSmtpSecure(undefined), 'auto');

  assert.deepEqual(resolveSmtpTlsOptions(465, 'auto'), { secure: true, requireTLS: false });
  assert.deepEqual(resolveSmtpTlsOptions(587, 'auto'), { secure: false, requireTLS: true });
  assert.deepEqual(resolveSmtpTlsOptions(2525, 'ssl'), { secure: true, requireTLS: false });
  assert.deepEqual(resolveSmtpTlsOptions(465, 'starttls'), { secure: false, requireTLS: true });
});

test('sanitizeEmailHeaderValue strips CR/LF and control chars to prevent header injection', () => {
  assert.equal(
    sanitizeEmailHeaderValue('Parsa\r\nBcc: attacker@evil.com\nX-Test: 1'),
    'Parsa Bcc: attacker@evil.com X-Test: 1'
  );
  assert.equal(sanitizeEmailHeaderValue('  Clean Name \t ', 20), 'Clean Name');
});

test('isAllowedPublicSmtpHost and resolveAndValidateSmtpHost block private/loopback/metadata hosts and DNS rebinding', async () => {
  const blocked = [
    '',
    'localhost',
    'mail.localhost',
    '127.0.0.1',
    '10.0.0.5',
    '169.254.169.254',
    '[::1]',
    'fc00::1',
    'smtp.internal',
    'metadata.google.internal',
    'intranet',
    'smtp.example.com:587',
    'https://smtp.example.com',
  ];
  for (const host of blocked) {
    assert.equal(isAllowedPublicSmtpHost(host), false, `Expected SMTP host ${host} to be rejected`);
  }

  assert.equal(isAllowedPublicSmtpHost('smtp.mailgun.org'), true);
  assert.equal(isAllowedPublicSmtpHost('smtp.gmail.com'), true);
  assert.equal(isAllowedPublicSmtpHost('mail.parsavakili.com'), true);

  const rebind = await resolveAndValidateSmtpHost('smtp.evil.example', async () => [
    { address: '127.0.0.1', family: 4 },
  ]);
  assert.equal(rebind.ok, false);

  const safe = await resolveAndValidateSmtpHost('smtp.mailgun.org', async () => [
    { address: '34.160.13.42', family: 4 },
  ]);
  assert.equal(safe.ok, true);
  assert.equal(safe.host, 'smtp.mailgun.org');
});

test('decryptSecretDetailed distinguishes decryption failure from empty or plaintext values', () => {
  const key = 'master-secret-key-for-detailed-decryption-test';
  const encrypted = encryptSecretValue('app-pass-1234', key);

  assert.deepEqual(decryptSecretDetailed(encrypted, key), {
    value: 'app-pass-1234',
    failed: false,
  });
  assert.deepEqual(decryptSecretDetailed(encrypted, 'wrong-master-key-value-99999999'), {
    value: '',
    failed: true,
  });
  assert.deepEqual(decryptSecretDetailed('enc:v1:corrupted-payload', key), {
    value: '',
    failed: true,
  });
  assert.deepEqual(decryptSecretDetailed('legacy-plaintext', key), {
    value: 'legacy-plaintext',
    failed: false,
  });
  assert.deepEqual(decryptSecretDetailed('', key), {
    value: '',
    failed: false,
  });
});

test('sanitizeSmtpErrorDetail redacts Bearer/Basic/Resend tokens and flattens control chars', () => {
  const raw =
    '535 5.7.8 Auth failed\r\nAuthorization: Bearer eyJhbGciOiJIUzI1NiJ9.secret\nBasic dXNlcjpwYXNz key re_AbCdEf1234567890';
  const sanitized = sanitizeSmtpErrorDetail(raw, 200);
  assert.ok(!sanitized.includes('eyJhbGciOiJIUzI1NiJ9'));
  assert.ok(!sanitized.includes('dXNlcjpwYXNz'));
  assert.ok(!sanitized.includes('re_AbCdEf1234567890'));
  assert.ok(!sanitized.includes('\r'));
  assert.ok(!sanitized.includes('\n'));
  assert.ok(sanitized.includes('535 5.7.8 Auth failed'));
});


