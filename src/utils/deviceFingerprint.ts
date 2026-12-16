/**
 * Device & Browser Hardware Fingerprint Generator for Guest Chat Rate-Limiting.
 *
 * Generates and stores a persistent, high-entropy client signature combining:
 * 1. Persistent storage keys (localStorage, sessionStorage, cookies)
 * 2. Hardware specs (screen resolution, pixel ratio, concurrency, device memory, platform, timezone)
 * 3. 2D Canvas geometry & rendering signature
 * 4. WebGL renderer/vendor signature
 */

const GUEST_AI_USED_STORAGE_KEY = 'pv_guest_ai_used';
const GUEST_DEVICE_ID_KEY = 'pv_guest_device_id';
const GUEST_COOKIE_MAX_AGE_SEC = 31536000; // 1 year

function fnv1aHash(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Checks if the browser has already recorded this client as having consumed
 * their 1 free guest AI question across any available local storage medium.
 */
export function isGuestQuotaUsedInBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage && window.localStorage.getItem(GUEST_AI_USED_STORAGE_KEY) === '1') {
      return true;
    }
  } catch {
    // Ignore localStorage access failures (e.g. strict security policies)
  }
  try {
    if (window.sessionStorage && window.sessionStorage.getItem(GUEST_AI_USED_STORAGE_KEY) === '1') {
      return true;
    }
  } catch {
    // Ignore sessionStorage errors
  }
  try {
    if (document.cookie && document.cookie.includes(`${GUEST_AI_USED_STORAGE_KEY}=1`)) {
      return true;
    }
  } catch {
    // Ignore cookie read failures
  }
  return false;
}

/**
 * Marks the guest AI quota as consumed across all local storage vectors
 * (localStorage, sessionStorage, and long-lived 1-year cookie).
 */
export function markGuestQuotaUsedInBrowser(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage) {
      window.localStorage.setItem(GUEST_AI_USED_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore
  }
  try {
    if (window.sessionStorage) {
      window.sessionStorage.setItem(GUEST_AI_USED_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore
  }
  try {
    document.cookie = `${GUEST_AI_USED_STORAGE_KEY}=1; path=/; max-age=${GUEST_COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
  } catch {
    // Ignore
  }
}

/**
 * Clears local guest quota flags (used for automated unit tests or when authenticated).
 */
export function clearGuestQuotaInBrowser(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.removeItem(GUEST_AI_USED_STORAGE_KEY);
  } catch {}
  try {
    window.sessionStorage?.removeItem(GUEST_AI_USED_STORAGE_KEY);
  } catch {}
  try {
    document.cookie = `${GUEST_AI_USED_STORAGE_KEY}=0; path=/; max-age=0; SameSite=Lax`;
  } catch {}
}

/**
 * Renders a small offscreen canvas to extract hardware GPU font & raster signatures.
 */
function getCanvasSignature(): string {
  if (typeof document === 'undefined') return 'ssr_canvas';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 40;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no_ctx';
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial, sans-serif';
    ctx.fillStyle = '#069';
    ctx.fillText('ParsaVakili-HW-2026', 2, 2);
    ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.fillText('🤖⚡️CAN-STM32', 4, 17);
    return canvas.toDataURL();
  } catch {
    return 'canvas_err';
  }
}

/**
 * Computes or retrieves a persistent hardware/device fingerprint.
 */
export function getOrComputeDeviceFingerprint(): string {
  if (typeof window === 'undefined') return 'ssr_guest';

  // 1. Try to read existing ID from localStorage or cookies first
  try {
    const cachedId = window.localStorage?.getItem(GUEST_DEVICE_ID_KEY);
    if (cachedId && cachedId.length >= 10) return cachedId;
  } catch {}

  try {
    const match = document.cookie?.match(new RegExp(`(?:^|; )${GUEST_DEVICE_ID_KEY}=([^;]*)`));
    if (match?.[1] && match[1].length >= 10) return match[1];
  } catch {}

  // 2. Build hardware metrics string
  const parts: string[] = [];
  try {
    parts.push(typeof screen !== 'undefined' ? `${screen.width}x${screen.height}x${screen.colorDepth}` : '');
    parts.push(typeof window.devicePixelRatio === 'number' ? `dpr:${window.devicePixelRatio}` : '');
    parts.push(`concurrency:${navigator.hardwareConcurrency || 4}`);
    parts.push(`memory:${(navigator as unknown as { deviceMemory?: number }).deviceMemory || 4}`);
    parts.push(`platform:${navigator.platform || ''}`);
    parts.push(`tz:${Intl.DateTimeFormat().resolvedOptions().timeZone || ''}`);
    parts.push(`lang:${navigator.language || ''}`);
    parts.push(`canvas:${getCanvasSignature()}`);
  } catch {
    parts.push('hw_catch');
  }

  // 3. Compute deterministic hash
  const rawSig = parts.join('|');
  const hash1 = fnv1aHash(rawSig);
  const hash2 = fnv1aHash(rawSig.split('').reverse().join(''));
  const finalId = `pv_dev_${hash1}${hash2}`;

  // 4. Persist across all local vectors
  try {
    window.localStorage?.setItem(GUEST_DEVICE_ID_KEY, finalId);
  } catch {}
  try {
    window.sessionStorage?.setItem(GUEST_DEVICE_ID_KEY, finalId);
  } catch {}
  try {
    document.cookie = `${GUEST_DEVICE_ID_KEY}=${finalId}; path=/; max-age=${GUEST_COOKIE_MAX_AGE_SEC}; SameSite=Lax`;
  } catch {}

  return finalId;
}
