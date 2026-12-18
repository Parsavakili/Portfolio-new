import crypto from 'node:crypto';
import dns from 'node:dns';
import net from 'node:net';

/**
 * Security utilities for the API layer (inlined into api/index.ts by
 * scripts/build-api.mjs and unit-tested directly in api/securityHelpers.test.ts).
 */

/**
 * Resolves the client IP using Express's `trust proxy` calculation (`req.ip`)
 * instead of blindly trusting the first entry in `X-Forwarded-For`, which any
 * caller can spoof to bypass rate limiting.
 */
export function resolveTrustedClientIp(req: {
  ip?: string | null;
  socket?: { remoteAddress?: string | null } | null;
}): string {
  const raw =
    (typeof req.ip === 'string' && req.ip.trim()) ||
    (typeof req.socket?.remoteAddress === 'string' &&
      req.socket.remoteAddress.trim()) ||
    'unknown';
  // Normalize IPv4-mapped IPv6 addresses (e.g. ::ffff:203.0.113.5 -> 203.0.113.5)
  const stripped = raw.replace(/^::ffff:/i, '');
  return stripped.slice(0, 96) || 'unknown';
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isPrivateIpv4Octets(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 (IETF protocol)
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved + broadcast
  return false;
}

function expandIpv6Groups(raw: string): number[] | null {
  let addr = raw.toLowerCase().trim();
  const zoneIdx = addr.indexOf('%');
  if (zoneIdx !== -1) addr = addr.slice(0, zoneIdx);

  // Convert embedded dotted-quad IPv4 tail (e.g. ::ffff:127.0.0.1) into two 16-bit groups
  const lastColon = addr.lastIndexOf(':');
  if (lastColon !== -1 && addr.slice(lastColon + 1).includes('.')) {
    const v4 = parseIpv4Octets(addr.slice(lastColon + 1));
    if (!v4) return null;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    addr = `${addr.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = addr.split('::');
  if (halves.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const parts = side.split(':');
    const out: number[] = [];
    for (const p of parts) {
      if (!/^[0-9a-f]{1,4}$/.test(p)) return null;
      out.push(Number.parseInt(p, 16));
    }
    return out;
  };

  const left = parseSide(halves[0]);
  if (!left) return null;

  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }

  const right = parseSide(halves[1]);
  if (!right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

/**
 * Returns true if the given IPv4 or IPv6 literal (with or without URL brackets)
 * belongs to loopback, link-local, private/ULA, multicast, CGNAT, or reserved
 * space and must never be targeted by server-side outbound webhook requests.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const clean = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  if (!clean) return true;

  const v4 = parseIpv4Octets(clean);
  if (v4) {
    return isPrivateIpv4Octets(v4);
  }

  const groups = expandIpv6Groups(clean);
  if (!groups) return true; // Malformed IP literal -> fail closed

  const allZero = groups.every((g) => g === 0);
  if (allZero) return true; // :: unspecified

  const isLoopback =
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0 &&
    groups[6] === 0 &&
    groups[7] === 1;
  if (isLoopback) return true; // ::1

  // IPv4-mapped (::ffff:0:0/96) or IPv4-compatible (::/96)
  const isV4Mapped =
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    (groups[5] === 0xffff || groups[5] === 0);
  if (isV4Mapped) {
    const mappedV4: [number, number, number, number] = [
      (groups[6] >> 8) & 0xff,
      groups[6] & 0xff,
      (groups[7] >> 8) & 0xff,
      groups[7] & 0xff,
    ];
    return isPrivateIpv4Octets(mappedV4);
  }

  // NAT64 well-known prefix 64:ff9b::/96
  if (
    groups[0] === 0x0064 &&
    groups[1] === 0xff9b &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0
  ) {
    const natV4: [number, number, number, number] = [
      (groups[6] >> 8) & 0xff,
      groups[6] & 0xff,
      (groups[7] >> 8) & 0xff,
      groups[7] & 0xff,
    ];
    return isPrivateIpv4Octets(natV4);
  }

  // Unique Local Addresses: fc00::/7 (fc00..fdff)
  if ((groups[0] & 0xfe00) === 0xfc00) return true;
  // Link-Local Unicast: fe80::/10 (fe80..febf)
  if ((groups[0] & 0xffc0) === 0xfe80) return true;
  // Deprecated Site-Local: fec0::/10
  if ((groups[0] & 0xffc0) === 0xfec0) return true;
  // Multicast: ff00::/8
  if ((groups[0] & 0xff00) === 0xff00) return true;
  // Documentation: 2001:db8::/32
  if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true;

  return false;
}

/**
 * Synchronous static validation for webhook URLs (HTTPS only, public host,
 * strips IPv6 brackets, rejects loopback/private/metadata/local hosts).
 */
export function isAllowedPublicWebhookUrl(rawUrl: string): boolean {
  const clean = rawUrl.trim();
  if (!clean || clean.length > 500) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;

    const rawHost = parsed.hostname.toLowerCase();
    const unbracketed = rawHost.replace(/^\[|\]$/g, '');
    if (!unbracketed) return false;

    if (
      unbracketed === 'localhost' ||
      unbracketed.endsWith('.localhost') ||
      unbracketed.endsWith('.local') ||
      unbracketed.endsWith('.internal') ||
      unbracketed.endsWith('.localdomain') ||
      unbracketed === 'metadata' ||
      unbracketed === 'metadata.google.internal'
    ) {
      return false;
    }

    // Block numeric-only / integer / octal / hex IPv4 aliases (e.g. 2130706433, 0x7f000001)
    if (/^(0x[0-9a-f]+|\d+)$/i.test(unbracketed)) {
      return false;
    }

    // If host is an IP literal (IPv4 or IPv6), check private/reserved ranges directly
    if (net.isIP(unbracketed) !== 0 || rawHost.startsWith('[') || unbracketed.includes(':')) {
      return !isPrivateOrReservedIp(unbracketed);
    }

    // Must contain at least one dot for a public FQDN
    if (!unbracketed.includes('.')) return false;
    return true;
  } catch {
    return false;
  }
}

export type DnsLookupAllFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

const defaultDnsLookupAll: DnsLookupAllFn = async (hostname: string) => {
  const records = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => ({ address: r.address, family: r.family }));
};

/**
 * Full SSRF & DNS-rebinding check executed right before outbound webhook fetch:
 * validates the URL statically, resolves DNS A/AAAA records, and confirms EVERY
 * resolved address is public before allowing the outbound request.
 */
export async function resolveAndValidateWebhookUrl(
  rawUrl: string,
  lookupFn: DnsLookupAllFn = defaultDnsLookupAll
): Promise<{ ok: true; url: URL } | { ok: false; reason: string }> {
  if (!isAllowedPublicWebhookUrl(rawUrl)) {
    return { ok: false, reason: 'Webhook URL must be a valid public HTTPS endpoint.' };
  }
  const parsed = new URL(rawUrl.trim());
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, reason: 'Webhook IP address is private or reserved.' };
    }
    return { ok: true, url: parsed };
  }

  try {
    const records = await lookupFn(host);
    if (!records || records.length === 0) {
      return { ok: false, reason: 'Webhook hostname could not be resolved.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          reason: 'Webhook hostname resolves to a private or reserved IP address.',
        };
      }
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, reason: 'Webhook DNS lookup failed.' };
  }
}

/**
 * Static validation for external media stream URLs proxied for blog audio/video.
 * Allows http/https public endpoints up to 2000 chars while strictly blocking
 * credentials, localhost/internal hosts, numeric IP aliases, and private IPs.
 */
export function isAllowedPublicMediaUrl(rawUrl: string): boolean {
  const clean = rawUrl.trim();
  if (!clean || clean.length > 2000) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;

    const rawHost = parsed.hostname.toLowerCase();
    const unbracketed = rawHost.replace(/^\[|\]$/g, '');
    if (!unbracketed) return false;

    if (
      unbracketed === 'localhost' ||
      unbracketed.endsWith('.localhost') ||
      unbracketed.endsWith('.local') ||
      unbracketed.endsWith('.internal') ||
      unbracketed.endsWith('.localdomain') ||
      unbracketed === 'metadata' ||
      unbracketed === 'metadata.google.internal'
    ) {
      return false;
    }

    if (/^(0x[0-9a-f]+|\d+)$/i.test(unbracketed)) {
      return false;
    }

    if (net.isIP(unbracketed) !== 0 || rawHost.startsWith('[') || unbracketed.includes(':')) {
      return !isPrivateOrReservedIp(unbracketed);
    }

    if (!unbracketed.includes('.')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Full SSRF & DNS-rebinding validation executed before proxying external blog media.
 */
export async function resolveAndValidatePublicMediaUrl(
  rawUrl: string,
  lookupFn: DnsLookupAllFn = defaultDnsLookupAll
): Promise<{ ok: true; url: URL } | { ok: false; reason: string }> {
  if (!isAllowedPublicMediaUrl(rawUrl)) {
    return { ok: false, reason: 'Media URL must be a valid public HTTP(S) address.' };
  }
  const parsed = new URL(rawUrl.trim());
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, reason: 'Media IP address is private or reserved.' };
    }
    return { ok: true, url: parsed };
  }

  try {
    const records = await lookupFn(host);
    if (!records || records.length === 0) {
      return { ok: false, reason: 'Media hostname could not be resolved.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          reason: 'Media hostname resolves to a private or reserved IP address.',
        };
      }
    }
    return { ok: true, url: parsed };
  } catch {
    return { ok: false, reason: 'Media DNS lookup failed.' };
  }
}

// ---------------------------------------------------------------------------
// Custom SMTP Host Validation & Email Header Sanitization
// ---------------------------------------------------------------------------

export type SmtpSecureMode = 'auto' | 'ssl' | 'starttls';

export function normalizeSmtpPort(raw: unknown, fallback = 587): number {
  const num =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && raw.trim()
        ? Number.parseInt(raw.trim(), 10)
        : Number.NaN;
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    return fallback;
  }
  return num;
}

export function normalizeSmtpSecure(raw: unknown): SmtpSecureMode {
  if (raw === true) return 'ssl';
  if (raw === false) return 'starttls';
  if (typeof raw !== 'string') return 'auto';
  const v = raw.trim().toLowerCase();
  if (v === 'ssl' || v === 'tls' || v === 'smtps' || v === 'true' || v === '1') {
    return 'ssl';
  }
  if (v === 'starttls' || v === 'false' || v === '0') {
    return 'starttls';
  }
  return 'auto';
}

export function resolveSmtpTlsOptions(
  port: number,
  mode: SmtpSecureMode
): { secure: boolean; requireTLS: boolean } {
  if (mode === 'ssl') return { secure: true, requireTLS: false };
  if (mode === 'starttls') return { secure: false, requireTLS: true };
  if (port === 465) return { secure: true, requireTLS: false };
  return { secure: false, requireTLS: port === 587 };
}

/**
 * Strips CR, LF, NUL, and control characters from email header values
 * (Subject, From display name, etc.) to block SMTP header injection.
 */
export function sanitizeEmailHeaderValue(raw: unknown, maxLen = 180): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\0\u0001-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Synchronous validation for custom SMTP hostnames: blocks local, private,
 * link-local, cloud-metadata, numeric-alias, and malformed host strings.
 */
export function isAllowedPublicSmtpHost(rawHost: string): boolean {
  const clean = rawHost.trim().toLowerCase();
  if (!clean || clean.length > 253) return false;
  if (/[\s/:@?#\\]/.test(clean)) return false;

  const unbracketed = clean.replace(/^\[|\]$/g, '');
  if (!unbracketed) return false;

  if (
    unbracketed === 'localhost' ||
    unbracketed.endsWith('.localhost') ||
    unbracketed.endsWith('.local') ||
    unbracketed.endsWith('.internal') ||
    unbracketed.endsWith('.localdomain') ||
    unbracketed === 'metadata' ||
    unbracketed === 'metadata.google.internal'
  ) {
    return false;
  }

  if (/^(0x[0-9a-f]+|\d+)$/i.test(unbracketed)) {
    return false;
  }

  if (net.isIP(unbracketed) !== 0 || clean.startsWith('[') || unbracketed.includes(':')) {
    return !isPrivateOrReservedIp(unbracketed);
  }

  if (!unbracketed.includes('.')) return false;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(unbracketed)) {
    return false;
  }
  return true;
}

/**
 * Full SSRF & DNS-rebinding check for outbound SMTP hosts before connecting:
 * validates the hostname statically, resolves DNS records, and verifies every
 * resolved IP address is public.
 */
export async function resolveAndValidateSmtpHost(
  rawHost: string,
  lookupFn: DnsLookupAllFn = defaultDnsLookupAll
): Promise<{ ok: true; host: string } | { ok: false; reason: string }> {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!isAllowedPublicSmtpHost(host)) {
    return {
      ok: false,
      reason: 'SMTP host must be a valid public domain or public IP address.',
    };
  }
  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, reason: 'SMTP IP address is private or reserved.' };
    }
    return { ok: true, host };
  }
  try {
    const records = await lookupFn(host);
    if (!records || records.length === 0) {
      return { ok: false, reason: 'SMTP hostname could not be resolved.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return {
          ok: false,
          reason: 'SMTP hostname resolves to a private or reserved IP address.',
        };
      }
    }
    return { ok: true, host };
  } catch {
    return { ok: false, reason: 'SMTP hostname DNS lookup failed.' };
  }
}

// ---------------------------------------------------------------------------
// Secret Encryption At Rest (AES-256-GCM)
// ---------------------------------------------------------------------------

const ENC_PREFIX = 'enc:v1:';

function deriveEncryptionKey(masterSecret: string): Buffer {
  return crypto
    .createHmac('sha256', 'pv-notification-secret-key-v1')
    .update(masterSecret, 'utf8')
    .digest();
}

/**
 * Encrypts sensitive integration credentials (Telegram token, Resend API key,
 * Gmail App Password) before persisting to SQLite or Firestore.
 */
export function encryptSecretValue(plaintext: string, masterSecret: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith(ENC_PREFIX)) return trimmed;

  const key = deriveEncryptionKey(masterSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypts a value produced by `encryptSecretValue`. Transparently returns
 * legacy unencrypted values unchanged so pre-existing configs keep working
 * until the admin next saves.
 */
export function decryptSecretDetailed(
  stored: string | undefined | null,
  masterSecret: string
): { value: string; failed: boolean } {
  if (!stored || typeof stored !== 'string') return { value: '', failed: false };
  const trimmed = stored.trim();
  if (!trimmed) return { value: '', failed: false };
  if (!trimmed.startsWith(ENC_PREFIX)) return { value: trimmed, failed: false };

  const rest = trimmed.slice(ENC_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 3) return { value: '', failed: true };
  try {
    const [ivB64, tagB64, cipherB64] = parts;
    const key = deriveEncryptionKey(masterSecret);
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(cipherB64, 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return { value: '', failed: true };
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return { value: plain.toString('utf8'), failed: false };
  } catch {
    return { value: '', failed: true };
  }
}

export function decryptSecretValue(stored: string | undefined | null, masterSecret: string): string {
  return decryptSecretDetailed(stored, masterSecret).value;
}

/**
 * Strips credentials, control characters, and excessive length from an SMTP
 * or mail provider error message so it can be safely shown in admin diagnostics.
 */
export function sanitizeSmtpErrorDetail(raw: unknown, maxLen = 180): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\0\u0001-\u001f\u007f]+/g, ' ')
    .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]')
    .replace(/\bre_[A-Za-z0-9_]{8,}\b/g, 're_[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

// ---------------------------------------------------------------------------
// Security HTTP Headers
// ---------------------------------------------------------------------------

export function buildSecurityHeaders(isSecureRequest: boolean): Record<string, string> {
  const isViteDev = process.env.VITE_DEV_SERVER === '1';
  const extraConnectOrigins: string[] = ['https://*.onrender.com'];
  const longAiUrl = (process.env.VITE_LONG_AI_API_URL || process.env.LONG_AI_API_URL)?.trim();
  if (longAiUrl) {
    try {
      const parsed = new URL(longAiUrl);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !extraConnectOrigins.includes(parsed.origin)
      ) {
        extraConnectOrigins.push(parsed.origin);
      }
    } catch {
      // Ignore malformed env origin in CSP builder
    }
  }
  const extraConnectClause = extraConnectOrigins.join(' ');
  const connectSrc = isViteDev
    ? `connect-src 'self' ws: wss: ${extraConnectClause} https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com`
    : `connect-src 'self' ${extraConnectClause} https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com wss://*.firebaseio.com`;

  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
    "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    connectSrc,
    "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://drive.google.com https://docs.google.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.aparat.com https://w.soundcloud.com https://open.spotify.com https://onedrive.live.com https://*.sharepoint.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app",
  ].join('; ');

  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-XSS-Protection': '0',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Content-Security-Policy': csp,
  };

  if (isSecureRequest) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }

  return headers;
}
