import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApiApp } from '../index';
import {
  ADMIN_SESSION_COOKIE_NAME,
  buildAdminSessionClearCookieHeader,
  buildAdminSessionSetCookieHeader,
  DEFAULT_ADMIN_SESSION_TTL_SEC,
  isSecureCookieRequest,
  parseSignedAdminToken,
  resolveAdminSessionTtlSeconds,
  SHORT_ADMIN_SESSION_TTL_SEC,
  shouldSlideRefreshAdminToken,
  signAdminTokenWithSecret,
  verifyAdminTokenWithSecret,
} from './adminSessionCookie';

function extractCookieTokenFromSetCookie(setCookies: string[]): string | null {
  for (const header of setCookies) {
    const firstPart = header.split(';')[0] || '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    if (name === ADMIN_SESSION_COOKIE_NAME) {
      return decodeURIComponent(val);
    }
  }
  return null;
}

test('resolveAdminSessionTtlSeconds defaults to 30 days and respects valid ADMIN_SESSION_TTL_SEC', () => {
  assert.equal(resolveAdminSessionTtlSeconds({}), DEFAULT_ADMIN_SESSION_TTL_SEC);
  assert.equal(DEFAULT_ADMIN_SESSION_TTL_SEC, 2_592_000);
  assert.equal(resolveAdminSessionTtlSeconds({ ADMIN_SESSION_TTL_SEC: '86400' }), 86400);
  assert.equal(
    resolveAdminSessionTtlSeconds({ ADMIN_SESSION_TTL_SEC: 'invalid' }),
    DEFAULT_ADMIN_SESSION_TTL_SEC
  );
  assert.equal(
    resolveAdminSessionTtlSeconds({ ADMIN_SESSION_TTL_SEC: '10' }),
    DEFAULT_ADMIN_SESSION_TTL_SEC
  );
});

test('buildAdminSessionSetCookieHeader sets persistent and session cookie attributes properly', () => {
  const fixedNow = Date.UTC(2026, 0, 1, 0, 0, 0);
  const persistent = buildAdminSessionSetCookieHeader('tok.sig', {
    persistent: true,
    ttlSec: DEFAULT_ADMIN_SESSION_TTL_SEC,
    secure: true,
    nowMs: fixedNow,
  });
  assert.match(persistent, /^pv_admin_session=tok\.sig;/);
  assert.match(persistent, /HttpOnly/);
  assert.match(persistent, /Path=\//);
  assert.match(persistent, /SameSite=Lax/);
  assert.match(persistent, /Secure/);
  assert.match(persistent, /Max-Age=2592000/);
  assert.match(persistent, /Expires=Sat, 31 Jan 2026 00:00:00 GMT/);

  const sessionOnly = buildAdminSessionSetCookieHeader('tok.sig', {
    persistent: false,
    ttlSec: SHORT_ADMIN_SESSION_TTL_SEC,
    secure: false,
    nowMs: fixedNow,
  });
  assert.match(sessionOnly, /HttpOnly/);
  assert.match(sessionOnly, /Path=\//);
  assert.match(sessionOnly, /SameSite=Lax/);
  assert.doesNotMatch(sessionOnly, /Secure/);
  assert.doesNotMatch(sessionOnly, /Max-Age=/);
  assert.doesNotMatch(sessionOnly, /Expires=/);
});

test('buildAdminSessionClearCookieHeader expires cookie immediately with matching attributes', () => {
  const clearedProd = buildAdminSessionClearCookieHeader({ secure: true });
  assert.equal(
    clearedProd,
    'pv_admin_session=; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  );

  const clearedDev = buildAdminSessionClearCookieHeader({ secure: false });
  assert.equal(
    clearedDev,
    'pv_admin_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  );
});

test('shouldSlideRefreshAdminToken triggers only when < 50% TTL remains on persistent sessions', () => {
  const nowSec = 1_700_000_000;
  const ttlSec = DEFAULT_ADMIN_SESSION_TTL_SEC; // 30 days

  // 20 days remaining -> no refresh
  assert.equal(
    shouldSlideRefreshAdminToken({ exp: nowSec + 20 * 86400, rm: true }, ttlSec, nowSec),
    false
  );
  // 14 days remaining (< 15 days) -> refresh
  assert.equal(
    shouldSlideRefreshAdminToken({ exp: nowSec + 14 * 86400, rm: true }, ttlSec, nowSec),
    true
  );
  // Session-only (rm: false) -> never slide
  assert.equal(
    shouldSlideRefreshAdminToken({ exp: nowSec + 600, rm: false }, ttlSec, nowSec),
    false
  );
  // Already expired -> never slide
  assert.equal(
    shouldSlideRefreshAdminToken({ exp: nowSec - 10, rm: true }, ttlSec, nowSec),
    false
  );
});

test('isSecureCookieRequest detects production, Vercel, TLS, and forwarded HTTPS', () => {
  assert.equal(isSecureCookieRequest({}, { VERCEL: '1' }), true);
  assert.equal(isSecureCookieRequest({}, { NODE_ENV: 'production' }), true);
  assert.equal(isSecureCookieRequest({ secure: true }, {}), true);
  assert.equal(
    isSecureCookieRequest({ headers: { 'x-forwarded-proto': 'https, http' } }, {}),
    true
  );
  assert.equal(isSecureCookieRequest({ headers: {} }, { NODE_ENV: 'development' }), false);
});

test('end-to-end admin auth cookie persistence, sliding refresh, CSRF guard, and logout clear', async () => {
  const prevEnv = {
    ADMIN_USERNAME: process.env.ADMIN_USERNAME,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    SESSION_SECRET: process.env.SESSION_SECRET,
    NODE_ENV: process.env.NODE_ENV,
    VERCEL: process.env.VERCEL,
    ADMIN_SESSION_TTL_SEC: process.env.ADMIN_SESSION_TTL_SEC,
  };

  const testSecret = 'unit-test-admin-session-secret-0123456789abcdef';
  process.env.ADMIN_USERNAME = 'testadmin';
  process.env.ADMIN_PASSWORD = 'TestAdmin!Pass2026#Strong';
  process.env.SESSION_SECRET = testSecret;
  process.env.NODE_ENV = 'test';
  delete process.env.VERCEL;
  delete process.env.ADMIN_SESSION_TTL_SEC;

  const app = createApiApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Login with default rememberMe (true) -> 30-day persistent HttpOnly cookie + matching exp
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'testadmin',
        password: 'TestAdmin!Pass2026#Strong',
      }),
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.headers.get('cache-control'), 'no-store');
    const loginSetCookies = loginRes.headers.getSetCookie();
    assert.ok(loginSetCookies.length >= 1, 'Expected Set-Cookie header on login');
    const sessionCookieHeader = loginSetCookies.find((c) =>
      c.startsWith(`${ADMIN_SESSION_COOKIE_NAME}=`)
    );
    assert.ok(sessionCookieHeader, 'Expected pv_admin_session Set-Cookie');
    assert.match(sessionCookieHeader, /HttpOnly/);
    assert.match(sessionCookieHeader, /Path=\//);
    assert.match(sessionCookieHeader, /SameSite=Lax/);
    assert.match(sessionCookieHeader, /Max-Age=2592000/);
    assert.match(sessionCookieHeader, /Expires=/);

    const loginJson = (await loginRes.json()) as {
      identity?: string;
      token?: string;
    };
    assert.equal(loginJson.identity, 'testadmin');
    assert.ok(typeof loginJson.token === 'string' && loginJson.token.length > 10);

    const cookieToken = extractCookieTokenFromSetCookie(loginSetCookies);
    assert.equal(cookieToken, loginJson.token);
    const verifiedLogin = verifyAdminTokenWithSecret(cookieToken!, testSecret);
    assert.ok(verifiedLogin);
    assert.equal(
      (verifiedLogin.exp ?? 0) - (verifiedLogin.iat ?? 0),
      DEFAULT_ADMIN_SESSION_TTL_SEC
    );

    // 2. Simulate reopening tab/PWA: GET /api/auth/status with ONLY the HttpOnly cookie (no Authorization header)
    const statusRes = await fetch(`${baseUrl}/api/auth/status`, {
      method: 'GET',
      headers: {
        Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(cookieToken!)}`,
      },
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.headers.get('cache-control'), 'no-store');
    const statusJson = (await statusRes.json()) as {
      authenticated?: boolean;
      token?: string;
    };
    assert.equal(statusJson.authenticated, true);
    assert.equal(statusJson.token, cookieToken);
    // Remaining TTL is ~30 days (> 50%), so no redundant Set-Cookie refresh
    assert.equal(statusRes.headers.getSetCookie().length, 0);

    // 3. Sliding refresh when remaining TTL < 50% (e.g. 5 days left out of 30 days)
    const nowSec = Math.floor(Date.now() / 1000);
    const nearHalfToken = signAdminTokenWithSecret(
      {
        ...verifiedLogin,
        iat: nowSec - 25 * 86400,
        exp: nowSec + 5 * 86400,
        rm: true,
      },
      testSecret
    );
    const slideRes = await fetch(`${baseUrl}/api/auth/status`, {
      method: 'GET',
      headers: {
        Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(nearHalfToken)}`,
      },
    });
    assert.equal(slideRes.status, 200);
    const slideJson = (await slideRes.json()) as {
      authenticated?: boolean;
      token?: string;
    };
    assert.equal(slideJson.authenticated, true);
    const slideCookies = slideRes.headers.getSetCookie();
    assert.ok(slideCookies.length >= 1, 'Expected sliding refresh Set-Cookie header');
    assert.match(slideCookies[0], /Max-Age=2592000/);
    const refreshedToken = extractCookieTokenFromSetCookie(slideCookies);
    assert.ok(refreshedToken && refreshedToken !== nearHalfToken);
    assert.equal(slideJson.token, refreshedToken);
    const parsedRefreshed = parseSignedAdminToken(refreshedToken);
    assert.ok(parsedRefreshed && (parsedRefreshed.payload.exp ?? 0) > nowSec + 29 * 86400);

    // 4. Login with rememberMe: false -> session cookie without Max-Age/Expires and 12h exp
    const shortLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'testadmin',
        password: 'TestAdmin!Pass2026#Strong',
        rememberMe: false,
      }),
    });
    assert.equal(shortLoginRes.status, 200);
    const shortCookies = shortLoginRes.headers.getSetCookie();
    assert.ok(shortCookies.length >= 1);
    assert.match(shortCookies[0], /HttpOnly/);
    assert.doesNotMatch(shortCookies[0], /Max-Age=/);
    assert.doesNotMatch(shortCookies[0], /Expires=/);
    const shortToken = extractCookieTokenFromSetCookie(shortCookies);
    const parsedShort = parseSignedAdminToken(shortToken!);
    assert.ok(parsedShort);
    assert.equal(
      (parsedShort.payload.exp ?? 0) - (parsedShort.payload.iat ?? 0),
      SHORT_ADMIN_SESSION_TTL_SEC
    );

    // 5. Cross-origin CSRF POST /api/auth/logout with only Cookie is blocked (403) and does NOT clear cookie
    const csrfLogoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(refreshedToken!)}`,
      },
    });
    assert.equal(csrfLogoutRes.status, 403);
    assert.equal(csrfLogoutRes.headers.get('cache-control'), 'no-store');
    assert.equal(csrfLogoutRes.headers.getSetCookie().length, 0);
    const csrfLogoutJson = (await csrfLogoutRes.json()) as { code?: string };
    assert.equal(csrfLogoutJson.code, 'CSRF_ORIGIN_REQUIRED');

    // 5b. Cookie-authenticated POST missing Origin, Referer, and Sec-Fetch-Site is blocked (403)
    const missingOriginPostRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(refreshedToken!)}`,
      },
    });
    assert.equal(missingOriginPostRes.status, 403);
    assert.equal(missingOriginPostRes.headers.getSetCookie().length, 0);
    const missingOriginPostJson = (await missingOriginPostRes.json()) as { code?: string };
    assert.equal(missingOriginPostJson.code, 'CSRF_ORIGIN_REQUIRED');

    // 5c. Cookie-authenticated GET missing Origin/Referer/Sec-Fetch-Site remains allowed
    const missingOriginGetRes = await fetch(`${baseUrl}/api/auth/status`, {
      method: 'GET',
      headers: {
        Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(refreshedToken!)}`,
      },
    });
    assert.equal(missingOriginGetRes.status, 200);
    const missingOriginGetJson = (await missingOriginGetRes.json()) as { authenticated?: boolean };
    assert.equal(missingOriginGetJson.authenticated, true);

    // 5d. Cookie-authenticated POST without Origin/Referer but with Sec-Fetch-Site: same-origin is allowed
    const sameOriginFetchSitePostRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        'Sec-Fetch-Site': 'same-origin',
        Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(shortToken!)}`,
      },
    });
    assert.equal(sameOriginFetchSitePostRes.status, 200);
    assert.ok(sameOriginFetchSitePostRes.headers.getSetCookie().length >= 1);

    // 6. Legitimate same-origin POST /api/auth/logout (Origin header) clears cookie with Max-Age=0 and epoch Expires
    const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'testadmin',
        password: 'TestAdmin!Pass2026#Strong',
      }),
    });
    assert.equal(reloginRes.status, 200);
    const reloginToken = extractCookieTokenFromSetCookie(reloginRes.headers.getSetCookie());
    assert.ok(reloginToken);

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        Cookie: `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(reloginToken)}`,
      },
    });
    assert.equal(logoutRes.status, 200);
    const logoutCookies = logoutRes.headers.getSetCookie();
    assert.ok(logoutCookies.length >= 1, 'Expected clear Set-Cookie header on logout');
    assert.match(logoutCookies[0], /^pv_admin_session=;/);
    assert.match(logoutCookies[0], /HttpOnly/);
    assert.match(logoutCookies[0], /Path=\//);
    assert.match(logoutCookies[0], /SameSite=Lax/);
    assert.match(logoutCookies[0], /Max-Age=0/);
    assert.match(logoutCookies[0], /Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = v;
      }
    }
  }
});
