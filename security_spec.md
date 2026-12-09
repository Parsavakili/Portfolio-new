# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Single Settings Document**: Only `/siteSettings/main` may be read or written. Arbitrary document IDs in `/siteSettings/{docId}` are rejected via `docId == 'main'` and `isValidId(docId)`.
2. **Public Portfolio Display vs. Admin Write Gate**: `/siteSettings/main` stores only public portfolio display settings (no private credentials or user PII) and supports `get` only (no `list` scraping). All mutations (`create`, `update`, `delete`) require a verified administrator (`request.auth.token.email_verified == true` and bootstrapped admin email `parsa.vakili84@gmail.com` or matching `/admins/{uid}` record).
3. **Strict Schema & Full Element-Level Bounds**: Every string and numeric field in `SiteSettings` (including `glowIntensity`, `showGuestbook`, `sectionOrder`, shipping rates, payment instructions, SEO metadata, `cvFilename`, and `projectCategories`) has an explicit bound matching `firebase-blueprint.json`. Every element of every bounded list (`hiddenProjectIds`, `bulletsEn`, `bulletsFa`, `tags`, `projectCategories`, `sectionOrder`) is individually type- and length-validated (not just `arr[0]`).
4. **No Shadow Fields**: `data.keys().hasAll(...) && data.keys().hasOnly(...)` on create/update and `affectedKeys().hasOnly(...)` on update block all undocumented ghost keys.
5. **Temporal & Identity Integrity**: `updatedAt == request.time` and `updatedBy == request.auth.uid` on every write.
6. **Zero Client Privilege Escalation**: `/admins/{adminId}` denies all client writes (`create`, `update`, `delete`) and `list` queries; only a signed-in user checking their own UID (`request.auth.uid == adminId`) or bootstrapped admin may `get` an admin record.
7. **Default Deny Catch-All**: All unmatched paths (including `/test/connection` and server-managed private collections such as `portfolio_*`) default to deny for client SDK access.

## 2. Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Anonymous visitor attempts `setDoc(/siteSettings/main, validPayload)`.
2. **Non-Admin Authenticated Write**: Regular Google user (`attacker@example.com`, verified) attempts `updateDoc(/siteSettings/main, validPayload)`.
3. **Unverified Admin Email Spoof**: User with `email: 'parsa.vakili84@gmail.com'` and `email_verified: false` attempts write.
4. **Shadow / Ghost Field Injection**: Verified admin attempts write with extra key `{ isSuperAdmin: true }`.
5. **Arbitrary Doc ID Poisoning**: Verified admin attempts `setDoc(/siteSettings/otherDoc, validPayload)` or a 200-char ID.
6. **List Scraping on Settings**: Visitor attempts `getDocs(collection(db, 'siteSettings'))`.
7. **Self-Assigned Admin Escalation**: Regular user attempts `setDoc(/admins/{uid}, { role: 'admin', createdAt: serverTimestamp() })`.
8. **Admin List Scraping**: Signed-in user attempts `getDocs(collection(db, 'admins'))`.
9. **Oversized String Payload (Denial of Wallet)**: Admin attempts `summaryEn` of 5,000 characters (`> 1600`).
10. **Invalid Enum / Value Poisoning**: Admin attempts `defaultLanguage: 'fr'` or `glowIntensity: 99` or negative shipping fee.
11. **Forged Timestamp / Spoofed `updatedBy`**: Admin sends client timestamp or `updatedBy: 'other-uid'`.
12. **Second-Element / Nested List Poisoning**: Admin sends `hiddenProjectIds: ['valid', 123]`, `tags: ['ok', 'x'.repeat(200)]`, `sectionOrder: ['projects', 'injected']`, or `projectCategories` with an invalid map entry at index 1.
