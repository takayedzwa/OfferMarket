# Nurse Onboarding Readiness Report — OfferMarket Platform

**Date**: 2026-09-12
**Scope**: Readiness assessment for onboarding real nurses (verpleegkundige) as the second trade vertical, following the enablement work merged in `Enable nursing (#35)`.
**Methodology**: Static code analysis tracing the nurse enablement end-to-end through workers, certifications, admin review, notifications, badges, search, offers, seed data, i18n and tests. Cross-checked against `docs/business/vertical-playbook.md`.

---

## Verdict

**The core enablement is solid and merged, but the platform is not ready to onboard real nurses yet.** The trust/verification flow is structurally complete, but has a critical hole — there is no way for a nurse to actually submit proof documents — plus several gaps that would surface within the first weeks of real usage. Legal review (Wkkgz / zzp toetsingsmatrix / VAT) is a separate outstanding blocker for paid offers, flagged in the vertical playbook itself.

---

## 1. What is ready (confirmed working)

| # | Area | Key Files | Status |
|---|------|-----------|--------|
| 1 | Trade gate | `workers.service.ts:28-40` — `isElectricalTrade()` excludes Nurse from specialization handling; `getAvailableTrades()` includes `{ value: 'Nurse', available: true }` | ✅ |
| 2 | Specializations sanitization | `workers.service.ts:297-298` (create), `:497-500` (update) — force-cleared to `[]` for non-electrical trades; UI pickers in `profile/setup`, `profile/edit`, `workers` search hide the picker for Nurse | ✅ |
| 3 | Certification model | `prisma/schema.prisma:289-311` — `verificationStatus` (PENDING/VERIFIED/EXPIRED/REVOKED), `verifiedAt/verifiedBy/verificationMethod`, `documentUrl`, indexed on status; no migration needed | ✅ |
| 4 | Nurse credential presets | `profile/edit/page.tsx:1314-1324` — BIG-registration (CIBG), VOG (Justis), professional liability insurance preset buttons shown for `primaryTrade === "Nurse"`; hints for BIG renewal and VOG freshness | ✅ |
| 5 | Re-verification on edit | `workers.service.ts:700-712` — any change to name/number/issuingBody/validUntil/documentUrl resets VERIFIED → PENDING | ✅ |
| 6 | Admin review endpoints | `admin.controller.ts:161-181` — `GET /admin/certifications/pending`, `POST :id/verify`, `POST :id/reject`; `admin.service.ts:530-671` — atomic PENDING-only transitions, `MANUAL_REVIEW` method, AdminAction audit rows, reject reason | ✅ |
| 7 | Admin UI | `admin/verifications/page.tsx:289-330` (queue with verify/reject + reason prompt), `admin/users/[id]/page.tsx:121-345` (per-worker credentials panel); admin copy includes instruction to check bigregister.nl manually | ✅ |
| 8 | Worker notification | `admin.service.ts:675-691` `emitCredentialReviewed` on verify/reject → `notifications.service.ts:645-676` — in-app + email + push; admin notes never forwarded, reject reason is | ✅ |
| 9 | Badges & safety score | `workers.service.ts:1317-1322` — `BIG_REGISTERED`, `VOG_VERIFIED`, `VERIFIED_CREDENTIALS` in `computeBadges()`; `:1411-1429` — BIG +25, VOG +15 (VERIFIED only); localized labels in `enums.json` (both locales); shown on search results and public profile | ✅ |
| 10 | Search & filter | `workers.service.ts:137-139` exact trade match; `:187-194` `certificationNames` filter requires VERIFIED; empty specializations safe | ✅ |
| 11 | Offer form copy | `messages/{en,nl}/offers.json:258,339` — `requiredCertificationsHint` explicitly names BIG + VOG for nurses | ✅ |
| 12 | Seed data | `prisma/seed.ts:225-264` — 9 healthcare/nursing skills + nurse profession taxonomy; idempotent `upsert` with `update: {}` | ✅ |
| 13 | Documentation | `docs/business/vertical-playbook.md` — full per-trade enablement playbook; status table lists Nurse as enabled Sept 2026 | ✅ |
| 14 | Admin review tests | `admin.service.spec.ts:243-392` — listPending, verify (PENDING→VERIFIED + audit + guards), reject (PENDING→REVOKED with reason) | ✅ |

**Deliberate policy in effect** (documented in the playbook): no hard gate on hiring unverified workers (supply-first); public profiles expose only VERIFIED certifications and never the certification number; verified-credential edits reset to PENDING.

---

## 2. Gaps, ranked

### P0 — blocks meaningful verification

#### G1. No document upload for workers (critical)

`Certification.documentUrl` exists in the schema and is accepted by the worker DTOs (`worker.dto.ts:380,418`), but:

- The profile-edit certification form (`profile/edit/page.tsx:1325-1361`) has **no file-upload field and never sends `documentUrl`** — fields are name/issuingBody/number/validFrom/validUntil/isLifetime only.
- The only upload endpoint is `POST /uploads/verification-document` (`uploads.controller.ts:38-63`), which is `@Roles('EMPLOYER')` and employer-scoped (object key embeds `employer.id`). **Workers cannot upload anything.**
- Net effect: admins verify against typed text only. The manual bigregister.nl check is possible via the typed BIG number, but there is no proof-of-identity or insurance-document trail at all.

#### G2. Admin queue does not display documents

`admin/verifications/page.tsx:26-41` — the `PendingCredential` interface omits `documentUrl` and the queue row (`:297-330`) doesn't render it. The API returns it (no `select` restriction in `admin.service.ts:536-556`), so this is purely a UI omission — but even if workers could upload, admins couldn't see the documents from the review queue. No presigned download/view exists for certification documents in the admin UI.

#### G3. Legal review unresolved (blocker for paid offers)

The vertical playbook flags Wkkgz platform scope, the July 2025 zzp toetsingsmatrix (replacing the DBA) offer wording, and VAT-exempt medical care rates for legal review **before launching paid offers in the trade**. `docs/legal/` (data-subject-rights, special-category-policy, ropa, retention-schedule) contains nothing on any of these. Onboarding nurses (profile creation, verification) can proceed, but paid nurse work should not, per the playbook's own checklist.

### P1 — bites within weeks of onboarding

#### G4. No expiry handling for credentials

Nothing ever sets `verificationStatus = EXPIRED` — the only EXPIRED sweeps in the codebase are for offers (`offers.service.ts:57-80`) and retention (`privacy/retention.service.ts:105`). The `EXPIRED` enum value is effectively dead. A VOG past its freshness window or a lapsed BIG registration stays VERIFIED forever, and `computeBadges()` does not check `validUntil` at all — badges persist past expiry.

#### G5. No BIG-number format validation

`worker.dto.ts:355-357` — `certificationNumber` is a plain `@IsString()`. No BIG-number (8-digit) format check, no date sanity checks. Admin UI copy tells admins to check bigregister.nl manually (a rate-limited manual lookup), so every typo costs an admin a wasted lookup.

#### G6. Credential-review notifications are English-only

`messages/{en,nl}/notifications.json` has **no `credential_reviewed` keys**. `NotificationBell.tsx:96-131` falls back to the English title/body stored on the notification row — Dutch nurses receive the review notification (in-app and email) in English. There is no dedicated email template for credential review; it renders through the generic notification framing (`apps/api/src/i18n/en/email.ts:16-23`, which itself notes fully-localized notification emails are deferred).

#### G7. Seed is not part of the production deploy path

`npm run db:seed` is manual only. `DEPLOYMENT.md` and Docker/fly configs run only `prisma migrate deploy` — a fresh production database will not have the 9 nursing skills or the profession taxonomy rows unless someone remembers to run the seed by hand.

#### G8. Trade labels are hardcoded English

Trade labels come from the API in English (`workers.service.ts:34-46`) and are rendered raw in `profile/setup/page.tsx:376-383`, `workers/page.tsx:550-556`, and `profile/edit`. Dutch users see "Nurse", not "Verpleegkundige". There is no `trade` key in `enums.json`, and all three web pages hardcode English fallback trade lists (including "Nurse") for the API-failure case. Offer create/edit pages also default `requiredCertifications` to the hardcoded English string `"Relevant trade certification"` (`offers/create/page.tsx:211`, `offers/[id]/edit/page.tsx:183`).

### P2 — polish / trust UX

#### G9. Setup flow has no credential step

`profile/setup/page.tsx` contains no certifications section at all — a nurse completing initial profile setup never encounters the credential presets or hints; they must later discover them in profile/edit. Nothing in the UI explains *where* or *how* to submit proof (compounding G1).

#### G10. No BIG/VOG search shortcuts or badge filter

The search certification shortcut chips are NEN 3140 / VCA only (`workers/page.tsx:781-797`), and the search API (`workers.controller.ts:41-60`) has no `badges` query param. Employers cannot filter for BIG_REGISTERED/VOG_VERIFIED nurses directly — only via free-text `certificationNames`.

#### G11. No hiring guardrail or certification matching

The offers module has zero checks on worker certification status — the only `verificationStatus` check is employer-side (`offers.service.ts:117-118`). An employer can hire a nurse with REVOKED credentials with no warning, and an offer's `requiredCertifications` are never matched against the worker's actual certifications (they are informational only). Even under the deliberate no-hard-gate policy, a warning or badge visibility at offer time is missing.

#### G12. Insurance preset is weaker than the others

`profile/edit/page.tsx:1322` — the insurance preset sets only `name` (no `issuingBody`), and there is no `credentialHintInsurance` (hints exist only for BIG and VOG, `:1351-1355`). Minor: the preset comparison uses the i18n string (`newCert.name === t("credentialPresetBig")`), so a locale switch mid-edit breaks hint display.

#### G13. Zero nurse test coverage

No test mentions "Nurse" anywhere in `apps/api` or `apps/web`. Missing: `getAvailableTrades()`, `isElectricalTrade()` sanitization on create/update, `computeBadges()` BIG/VOG, `calculateSafetyScore()` BIG/VOG points, the `CREDENTIAL_REVIEWED` notification handler (`notifications.service.ts:645-676`), and web tests for the nurse preset buttons and the admin credentials queue.

#### G14. Minor

- `isElectricalTrade()` matches any trade name containing "electric" — brittle if a future trade name contains it incidentally.
- `listPendingCertifications` returns certifications for workers of *all* trades; fine today, but admins must know which are trade-critical.
- Nurse clients sending specializations have them silently dropped server-side (by design, via sanitization) with no API-level error surfacing this.

---

## 3. Recommended sequence before onboarding

| # | Action | Addresses |
|---|--------|-----------|
| 1 | Worker document upload (extend the uploads module for workers) + render documents in the admin review queue | G1, G2 |
| 2 | BIG-number format validation (client + server) and an expiry sweep (cron, or badge computation checks `validUntil` at read time) | G4, G5 |
| 3 | `credential_reviewed` i18n keys + Dutch review; add a certifications section to `profile/setup` | G6, G9 |
| 4 | Wire `db:seed` into the release command; localize trade labels via `enums.json` | G7, G8 |
| 5 | Legal review of Wkkgz platform scope, zzp offer wording, VAT rates — before enabling paid nurse offers | G3 |
| 6 | Add nurse test coverage: presets, sanitization, badges, notification handler | G13 |

Item 1 is the only true blocker for starting verification; item 5 blocks paid work. Onboarding nurses for profile creation and manual verification can begin once item 1 lands.