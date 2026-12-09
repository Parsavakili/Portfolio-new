# Security Summary

- **Leaked database removed and ignored**: Deleted `data/portfolio.db`, `data/portfolio.db-shm`, and `data/portfolio.db-wal` from the workspace and added `.gitignore` rules covering `data/`, SQLite files, `.env*`, and service-account JSON files. *(Action required on the remote repository: purge `data/` from Git history using `git filter-repo` or BFG Repo-Cleaner, and rotate the admin password.)*
- **Trusted client IP & rate limiting**: Replaced raw `X-Forwarded-For` parsing in `api/securityHelpers.ts` and `api/index.ts` with Express's trusted `req.ip` resolution so attackers cannot spoof random `X-Forwarded-For` headers to bypass login, order, tracking, or guestbook rate limits.
- **Customer privacy on order updates**: Removed the full `order` record (street address, postal code, email, full phone number, and internal notes) from `POST /api/shop/orders/payment-proof` and `POST /api/shop/orders/message`; both routes now return only the redacted `summary` object (`toTrackedOrderSummary`).
- **Admin-only diagnostics & clean error handling**: Restricted `GET /api/diagnostics` to authenticated admins, removed service-account emails, project IDs, Node versions, and env-var hints from responses and `AdminAuthGate.tsx`, and replaced raw `err.message` strings in 500/502 responses with generic messages.
- **Hardened webhook validation & encrypted secrets**: Updated outbound webhook validation to strip IPv6 brackets, block IPv6 loopback/ULA/link-local/IPv4-mapped ranges, resolve DNS before connecting (mitigating DNS rebinding), and reject redirects (`redirect: 'error'`). Encrypted stored Telegram bot tokens, Resend API keys, and Gmail app passwords at rest with AES-256-GCM.
- **Security headers & updated Firestore rules**: Added `Content-Security-Policy` (with iframe-safe `frame-ancestors`), `Strict-Transport-Security` (over HTTPS), `Permissions-Policy`, `X-Content-Type-Options`, and `Referrer-Policy` in Express and `vercel.json`. Updated and deployed `firestore.rules` so every element of bounded lists is validated (not just index 0) and all current `SiteSettings` fields match `firebase-blueprint.json`.

## PoC Verification

### 1. Rate-limit IP spoofing blocked
- **Before**: Sending `X-Forwarded-For: 1.2.3.4` on every request produced a fresh rate-limit key in `getClientIp`.
- **After**: `resolveTrustedClientIp` reads Express's `req.ip` (governed by `trust proxy = 1`) and ignores arbitrary spoofed headers. Verified by unit test (`api/securityHelpers.test.ts`: `resolveTrustedClientIp uses Express req.ip and ignores spoofed headers`).

### 2. Customer PII stripped from order proof & message endpoints
- **Before**: `POST /api/shop/orders/payment-proof` and `POST /api/shop/orders/message` returned `{ ok: true, order, summary }`, exposing full shipping address, postal code, email, and phone.
- **After**: Both routes return `{ ok: true, summary }` only, and the storefront client (`src/store/useShopStore.ts`) reads strictly from `summary`.

### 3. Unauthenticated diagnostics & internal error leak closed
- **Before**: `GET /api/diagnostics` returned `200 OK` publicly with service account email, project ID, Node version, and `hasStoredAdminAccount`.
- **After**: Verified live against `http://localhost:3000/api/diagnostics` — returns `401 Unauthorized` without a valid admin Bearer token, and public UI (`AdminAuthGate.tsx`) no longer links to `/api/diagnostics` or internal credential filenames.

### 4. SSRF & secret-at-rest protection
- **Before**: `https://[::1]/`, `https://[fc00::1]/`, and domains resolving to private IPs bypassed `isAllowedPublicWebhookUrl`; notification tokens were stored as plaintext JSON.
- **After**: Verified by unit tests (`api/securityHelpers.test.ts`) that bracketed IPv6 loopback/ULA/link-local/IPv4-mapped addresses and private DNS resolution results are rejected, and AES-256-GCM encryption/decryption round-trips cleanly while keeping backward compatibility with legacy records.

### 5. Firestore rules & schema alignment
- **Before**: `isBoundedStringList` only validated `arr[0]`, and `siteSettingsKeys()` omitted newer fields such as `glowIntensity`, `showGuestbook`, `sectionOrder`, shipping rates, SEO metadata, and `projectCategories`.
- **After**: `firestore.rules` validates every index (`0..24` for string lists, `0..11` for `projectCategories`, `hasOnly` for `sectionOrder`), passed `npx eslint firestore.rules` with zero errors/warnings, and deployed cleanly to Firestore.
