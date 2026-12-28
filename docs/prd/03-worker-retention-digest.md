# Worker Retention Digest — PRD

**Status:** Draft for CTO review
**Date:** 2026-12-28
**Owner:** Takayedzwa Gavaza (CTO)
**Reviewers:** Product, Security & Privacy, Legal Counsel (pending)
**Branch:** `worker-retention-digest`
**Related docs:** `docs/growth/GROWTH_ROADMAP.md` (F6/E6), `docs/business/launch-strategy.md` (Worker Retention), `docs/business/business-success-assessment-2026-12-06.md`, `docs/legal/{ropa,dpia,retention-schedule}.md`

---

## 1. Summary

Build a worker retention loop in two layers:

1. **Instrumentation + in-app value (Phase 1, no email):** track when employers open a worker's profile, show the worker gated performance stats and a completion checklist on `/dashboard/worker`, and put retention/erasure/DSAR handling in place.
2. **Digest email (Phases 2–4):** a weekly/monthly OfferMarket-branded email with factual profile stats for all eligible workers, plus an **opt-in** profile-completion nudge block.

The email is deliberately **split by consent basis**: factual account stats are a service message (opt-out, with a digest-specific unsubscribe); the persuasive completion nudge is marketing and requires explicit opt-in. Legal counsel must confirm the service classification of the stats email before any send. If counsel rejects it, the stats email falls back to opt-in without a redesign.

The Jonder email (`completeprofie.png`) is a German competitor's re-engagement email. OfferMarket will produce its own EN/NL design and copy; it will not copy Jonder's branding or wording.

**Business-first principle:** this programme is judged on profile completion, not profile views. Views are a leading indicator and are explicitly listed as an anti-metric in `README.md:257-263`; the primary KPI is completion to the nudge threshold within 14 days.

---

## 2. Problem and evidence

| Problem | Evidence |
|---|---|
| Workers create a profile and have no recurring reason to return | `docs/growth/GROWTH_ROADMAP.md` F6: "Worker post-setup dead end — nothing pushes toward the 40% activation target" |
| No profile-view data exists to power a digest | No view/analytics model in `apps/api/prisma/schema.prisma`; `WorkersService.getPublicProfile` records nothing |
| Completeness is a single number with no "what's missing" | `calculateCompleteness` returns an `Int`; `isProfileComplete = score >= 90` |
| The worker dashboard has no visibility stat | `apps/web/src/app/[locale]/dashboard/worker/page.tsx` has four offer cards and no profile-performance card |
| Email is plain-text only, with no unsubscribe link or `List-Unsubscribe` headers | `email-renderer.ts` wraps text in `<pre>`; `EmailMessage` has no headers; Brevo `unsubscribed` events are ignored |
| The existing email categories do not fit a recurring digest | `notification` is defined as offer/message/support notifications; `marketing` requires opt-in |

The December business assessment says the pilot's success metric is **revenue dates**, and the only product investment permitted during the pilot is trust display (`docs/business/business-success-assessment-2026-12-06.md:37-39`). This PRD therefore sequences instrumentation and the in-app dashboard first; the email waits for legal sign-off and enough employer traffic to make the stats meaningful.

---

## 3. Goals and non-goals

### Goals

- Give workers a recurring, honest reason to return: their profile performance and the next best profile action.
- Increase the share of workers who reach a complete, evaluable profile (primary KPI).
- Build the measurement and consent infrastructure correctly once: pseudonymous view counting, k-anonymity, digest preference, one-click unsubscribe, retention/erasure.
- Keep employer anonymity and worker anonymity intact; never show which employer viewed a profile.

### Non-goals

- Employer-side digest (later phase).
- "Top viewers", company names, per-company/region/day breakdowns, or any viewer identity.
- Search-result impressions as a metric.
- Using profile views as a headline success metric.
- A full marketing automation platform or A/B testing framework in v1.
- Changing the platform's search-ranking completeness algorithm.

---

## 4. Locked decisions

| # | Decision | Choice | Date |
|---|---|---|---|
| D1 | Consent model | **Split:** factual stats email under service/`EMAIL_NOTIFICATIONS` (opt-out, digest-specific unsubscribe) + completion nudge only for `RETENTION_DIGEST` opt-ins. Fallback to full opt-in if counsel rejects the service classification. | 2026-12-28 |
| D2 | View-count privacy | **Gate at 5 unique employers:** exact count at ≥5, "a few employers" at 1–4; **no counts** for `SELECTED_COMPANIES`. | 2026-12-28 |
| D3 | Cadence | **Auto:** weekly when there was a view or offer in the last week; monthly otherwise. User can choose weekly/monthly/off. | 2026-12-28 |
| D4 | Raw view retention | **90 days**, purged daily. | 2026-12-28 |
| D5 | Email format | **Branded HTML + plain-text alternative**, one table-based EN/NL template. | 2026-12-28 |
| D6 | Primary KPI | **Profile completion** to the nudge threshold within 14 days, treated vs holdout. | 2026-12-28 |
| D7 | Sequencing | **Phase 1 (instrumentation + dashboard + retention) now; email later.** | 2026-12-28 |

---

## 5. Users and acceptance criteria

### US-1 — Worker sees profile performance in the app

As a worker, I want to see how many employers viewed my profile and what offers I received, so I know whether my profile is working.

- Given an employer opens my profile and passes visibility/block checks, when I open `/dashboard/worker`, then the card shows my unique-employer count for the selected 7/30-day range.
- Given there are ≥5 unique employers in the period, then the card shows the exact number.
- Given there are 1–4, then the card says "A few employers viewed your profile" (no exact number).
- Given there are 0, then the card shows a calm empty state, not an error.
- Given my profile is `HIDDEN`, then the card says my profile is hidden and shows no view count.
- Given my profile is `SELECTED_COMPANIES`, then the card says "Shared with N selected companies" (N is my own list size) and shows no view count.
- Given I have no worker profile, then the endpoint returns zeros/no-profile, never a 404 that breaks the dashboard.

### US-2 — Worker gets a factual weekly/monthly summary

As a worker, I want a short email with my profile stats so I have a reason to come back.

- Given I am an eligible worker with `EMAIL_NOTIFICATIONS` not withdrawn, when the digest runs for my cadence, then I receive one email for the period.
- Given I had a view or offer in the last week, then I am in the weekly cohort; otherwise I am in the monthly cohort.
- Given the email is rendered, then it states the period explicitly and shows gated view counts, offers received, offers awaiting response, profile completeness % and visibility status.
- Given my `preferredLocale` is `nl`, then the email is Dutch; `en` renders English. No mixed-language email.
- Given the digest runs twice for the same `(userId, digestType, periodKey)`, then the second run sends nothing.
- Given I received a weekly digest in the last 30 days, then I am skipped by the monthly run.

### US-3 — Opt-in worker gets a completion nudge

As a worker who opted in to profile tips, I want to be told exactly what is missing, so I can improve my profile.

- Given I have `RETENTION_DIGEST` consent and my nudge score is below 90, then the email includes up to 3 specific non-sensitive gaps with a deep link to the relevant edit section.
- Given my nudge score is ≥90, then no nudge block is rendered.
- Given I have not opted in, then the email contains no tips, no "complete your profile" CTA and no "invisible" language.
- Given I received 4 nudge blocks without reaching 90, then the nudge stops until I complete; the stats email continues.
- Given the only missing fields are work authorization or profile visibility, then no nudge is shown and those fields are never named.
- Given my profile is `HIDDEN`, then no digest is sent at all.

### US-4 — Worker controls email and can unsubscribe in one click

As a worker, I want to stop the digest without losing offer/message emails.

- Given I click "Stop these emails" in the footer, then my digest frequency becomes `OFF`; my `EMAIL_NOTIFICATIONS` consent and offer emails are unchanged.
- Given I click "Turn off profile tips", then `RETENTION_DIGEST` is withdrawn; the factual stats email continues.
- Given I use the one-click `List-Unsubscribe` action, then the change is applied immediately and queued digest rows for me are deleted.
- Given my token is invalid or expired, then the page says so and offers a login link; it never mutates anything on GET.
- Given I unsubscribed after a digest was queued, then the dispatcher re-checks and does not send it.

### US-5 — Employer anonymity is preserved

As an employer, my browsing must not be exposed to workers.

- Given I open a profile, then the worker sees only an aggregate (or gated) count, never my company name, employer id, timestamp or "who viewed".
- Given I am blocked by the worker, then the request 404s before any view is recorded; historical rows for that worker/employer pair are deleted.
- Given I view the same profile 5 times in a day, then the worker's count increases by at most 1 for me that day.
- Given I am unverified, inactive or processing-restricted, then my view is not counted.

### US-6 — Operations can pause and audit

- Given a deliverability or complaint incident, then an admin can disable all digest enqueues without a deploy via the `retention_digest` setting.
- Given support needs to answer "why did/didn't I get this?", then the last `DigestSend` row, period, status and skip reason are retrievable.
- Given a worker or employer exercises erasure, then their view rows are deleted and the DSAR export contains aggregate stats only (never viewer identities).

---

## 6. Scope and phases

| Phase | Scope | Release gate |
|---|---|---|
| **1 — Instrumentation + in-app** | `ProfileViewDaily`, HMAC viewer keys, view recording, stats endpoint, dashboard card, nudge report, 90-day purge, erasure/DSAR/block deletion, outbox cleanup | Ship with no email; start collecting data |
| **2 — Email plumbing + preferences** | Split consent (`RETENTION_DIGEST`), digest preference, one-click unsubscribe, `List-Unsubscribe` headers, HTML/text renderer, dispatcher re-checks, outbox retention | Dark launch; no sends |
| **3 — Digest engine + canary** | Weekly/monthly cron, eligibility, calendar periods, run lock, idempotency, dry-run, canary to internal opt-ins | Dry-run metrics and legal sign-off |
| **4 — Rollout + measurement** | 10% → 50% → 100% of eligible stats recipients and nudge opt-ins; holdout; KPI review | Guardrails hold |
| **Later** | Employer digest, 90-day trends, richer HTML, A/B subject lines, market-value check-ins | Separate PRD |

---

## 7. Functional requirements

### 7.1 Profile-view capture

- Record a view in `WorkersService.getPublicProfile` **after** all of:
  - worker exists and is not deleted;
  - worker is not `HIDDEN`;
  - worker is not `SELECTED_COMPANIES` without a grant for the viewer;
  - viewer employer is not blocked by the worker.
- Record only when the viewer is a valid employer:
  - `Employer.deletedAt IS NULL`;
  - `User.status = ACTIVE` and `emailVerified = true`;
  - for `ALL_VERIFIED`, the employer is verified;
  - the employer has no `processingRestricted` flag.
- Write a daily-unique row `(workerId, viewerKey, viewDate)`; `viewerKey = HMAC-SHA256(PROFILE_VIEW_PEPPER, employerId)`. Never store the raw employer id, IP, user-agent, referrer or search filters.
- Fire-and-forget: a view-write failure is logged and never breaks the profile response.
- Add a route-level throttle to `GET /workers/:publicId`.
- Delete a worker's rows for an employer when the worker blocks that employer.
- Delete rows on worker/employer erasure and account deletion.

### 7.2 Stats and k-anonymity

- Unique employers in a window = `COUNT(DISTINCT viewerKey)`.
- Display rules:
  - `ALL_VERIFIED`, ≥5 unique employers → exact number.
  - `ALL_VERIFIED`, 1–4 → "A few employers".
  - `ALL_VERIFIED`, 0 → "No employers yet" (monthly email only; weekly is skipped if there was no activity).
  - `SELECTED_COMPANIES` → no count; "Visible to the companies you selected".
  - `HIDDEN` → no digest; dashboard shows a hidden state.
- No per-company, per-region, per-day or "top viewers" breakdown.
- The threshold is a single constant (default 5) and is documented in the DPIA.

### 7.3 Nudge score

- Keep the platform's existing `calculateCompleteness` and `profileCompletenessPct` unchanged (it feeds search ranking).
- Add a separate `buildNudgeReport(worker)` that **excludes** `workAuthorization` and `profileVisibility`, renormalises to 100, and returns:
  - `score` (0–100);
  - `complete` (`score >= 90`);
  - `gaps`: up to 3 non-sensitive items, each with a code, points and current/target counts.
- Non-sensitive gap codes: skills, certifications, projects, education, languages, preferences, summary, availability, salary, headline, specializations, driving licence/vehicle.
- Never name work authorization, immigration status or profile visibility as a gap.
- Golden tests must prove the platform score is unchanged and the nudge score behaves as specified.
- **Prerequisite:** the pre-existing path stores `workAuthorization` on create/update without checking `immigrationConsentGiven` (`workers.service.ts` ~343 and ~559). Fix it or explicitly bypass the nudge for affected profiles before launch.

### 7.4 Digest and split consent

**Content modes in one email**

| User state | Email category | Content |
|---|---|---|
| `EMAIL_NOTIFICATIONS` not withdrawn, no `RETENTION_DIGEST` consent | `notification` (service) | Factual stats only: gated views, offers, awaiting response, completeness %, visibility status, "View your dashboard". No tips, no "complete your profile" CTA, no "invisible" language. |
| `EMAIL_NOTIFICATIONS` not withdrawn, `RETENTION_DIGEST` consent GIVEN | `lifecycle` (opt-in) | Factual stats **plus** the nudge block: top non-sensitive gaps, "Complete your profile" CTA. |
| `EMAIL_NOTIFICATIONS` withdrawn or `digestFrequency = OFF` | — | No email. |

- The factual stats email is a service/account update. Counsel must confirm this before launch. If counsel rejects it, require `RETENTION_DIGEST` for the stats email too (fallback; no template change).
- `RETENTION_DIGEST` is a new consent type with specific EN/NL copy and a version. Do not reuse the generic "new features and updates" marketing text.
- `digestFrequency` (`AUTO | WEEKLY | MONTHLY | OFF`, default `AUTO`) controls cadence for the stats email and is separate from `EMAIL_NOTIFICATIONS` and `marketingConsent`.
- The nudge consent is withdrawn independently; the stats email continues.
- The one-click unsubscribe sets `digestFrequency = OFF` (stops the digest), not all notification emails.

### 7.5 Eligibility and throttling

Do **not** send to:

1. Worker missing, deleted, or `Worker.deletedAt != null`.
2. `User.status != ACTIVE` or `emailVerified = false`.
3. `EMAIL_NOTIFICATIONS` withdrawn/revoked; address on `EmailSuppression`; `processingRestricted`.
4. `profileVisibility = HIDDEN`.
5. Nurse-trade profiles while `ENABLE_NURSE_VERTICAL != 'true'`.
6. `digestFrequency = OFF`.
7. Last login >60 days (separate win-back track).
8. Account/profile younger than one full tracking period (7 days weekly, 30 days monthly).
9. Already sent for the same `(userId, digestType, periodKey)`.
10. A monthly send if a weekly digest was sent in the last 30 days.

Throttling:

- One digest per user per period; digest and nudge merge into one email.
- Nudge cap: 4 sends, then stop until completion.
- No weekly email with zero views and zero offers; monthly handles quiet periods.
- Send windows: Monday 09:00 and the 1st at 09:00 Europe/Amsterdam.
- Kill switch: AdminSettings `retention_digest`; dry-run and `maxRecipients` for canary.

### 7.6 Preferences and unsubscribe

- `PATCH /auth/me/digest-frequency` for logged-in workers.
- Public `GET /email-preferences?token=…`: read-only, masked email, current frequency and nudge-consent state.
- Public `POST /email-preferences`: validates the token and applies `digestFrequency` and/or `RETENTION_DIGEST`.
- Public `POST /email-preferences/one-click`: target for `List-Unsubscribe-Post`.
- Token: HMAC-signed, user-scoped, generated at send time, never stored in `Notification.actionData`, the outbox or logs. 12-month validity with a login fallback.
- No mutation on GET; no open redirect; `Referrer-Policy: no-referrer`; rate-limited; generic responses.
- Web page `/{locale}/email-preferences` in EN/NL; redact the token from PostHog pageviews.

### 7.7 In-app dashboard

- Add a "Profile performance" card to `/dashboard/worker`:
  - unique employers for 7/30 days (gated);
  - offers received and awaiting response;
  - nudge score + top gaps + "Complete your profile" CTA;
  - hidden and selected-company states.
- Deep links to `/profile/edit?section=<skills|certifications|projects|…>`.
- The card is available to all workers regardless of email consent; it is the broad retention surface.

---

## 8. Data model

```prisma
enum DigestFrequency {
  AUTO
  WEEKLY
  MONTHLY
  OFF
}

model ProfileViewDaily {
  id            String   @id @default(uuid())
  workerId      String
  viewerKey     String   // HMAC-SHA256(pepper, employerId)
  viewDate      DateTime @db.Date
  firstViewedAt DateTime @default(now())
  lastViewedAt  DateTime @default(now())
  worker        Worker   @relation(fields: [workerId], references: [id], onDelete: Cascade)
  @@unique([workerId, viewerKey, viewDate])
  @@index([workerId, viewDate])
  @@index([viewDate])
}

model DigestSend {
  id             String   @id @default(uuid())
  userId         String
  digestType     String   // 'weekly' | 'monthly'
  periodKey      String   // '2026-W52' | '2026-11'
  status         String   // 'claimed' | 'sent' | 'failed'
  reason         String?  // sanitized skip/failure reason
  nudgeSent      Boolean  @default(false)
  stats          Json?    // counts + gap codes, no PII
  notificationId String?
  createdAt      DateTime @default(now())
  sentAt         DateTime?
  user           User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([userId, digestType, periodKey])
}

model DigestRun {
  id         String   @id @default(uuid())
  digestType String
  periodKey  String
  status     String   // 'running' | 'completed' | 'failed'
  summary    Json?
  startedAt  DateTime @default(now())
  finishedAt DateTime?
  @@unique([digestType, periodKey])
}
```

Also:

- `User.digestFrequency DigestFrequency @default(AUTO)`.
- `ConsentType.RETENTION_DIGEST` (opt-in; default absent).
- `EmailCategory` gains `'lifecycle'`.
- `EmailMessage` gains `headers?: Record<string, string>`.
- `EmailOutbox` retention: purge `sent`/`failed` rows after 30–90 days; delete/anonymise on account deletion.
- `ProfileViewDaily` retention: 90 days, purged daily.
- `DigestSend`/`DigestRun` retention: 1 year.

---

## 9. API contracts

### `GET /api/v1/workers/me/stats?days=7|30`

Auth: JWT + `WORKER`. `userId` derived from the JWT.

```json
{
  "range": "7d",
  "uniqueViewers": 7,
  "viewersGated": false,
  "offersReceived": 2,
  "offersAwaitingResponse": 1,
  "nudgeScore": 65,
  "nudgeComplete": false,
  "nudgeGaps": [
    { "code": "skills", "points": 10, "current": 3, "target": 5 },
    { "code": "certifications", "points": 15, "current": 0, "target": 2 }
  ],
  "profileVisibility": "ALL_VERIFIED"
}
```

Gated responses use `uniqueViewers: null`, `viewersGated: true`, and a `gatedReason` of `BELOW_THRESHOLD`, `SELECTED_COMPANIES` or `HIDDEN`.

### `PATCH /api/v1/auth/me/digest-frequency`

Auth: JWT. Body: `{ "digestFrequency": "AUTO|WEEKLY|MONTHLY|OFF" }`.

### `GET /api/v1/email-preferences?token=…`

Public, read-only. Returns masked email, `digestFrequency`, `nudgeConsent`.

### `POST /api/v1/email-preferences`

Public. Body: `{ "token": "…", "digestFrequency": "…", "nudgeConsent": true|false }`. Mutates only after token validation.

### `POST /api/v1/email-preferences/one-click`

Public, token in the query/body. Sets `digestFrequency = OFF`, deletes queued digest rows, returns 200 for valid tokens.

### `POST /api/v1/admin/retention-digest/run`

Auth: JWT + `ADMIN`. Body: `{ "digestType": "weekly|monthly", "dryRun": true|false }`. Runs the current period on demand. A dry run is allowed while the engine is disabled; a real run obeys `RETENTION_DIGEST_ENABLED` and the per-period run lock. `dryRun:false` **cannot** override a configured dry-run — ops must change `RETENTION_DIGEST_DRY_RUN` (or the AdminSettings key) first. Manual runs persist the admin's user id on `DigestRun.triggeredBy`. Throttled to 5/min.

### `GET /api/v1/admin/retention-digest/report?digestType=weekly&periodKey=2026-W52`

Auth: JWT + `ADMIN`. Read-only KPI report for one period:

```json
{
  "digestType": "weekly",
  "periodKey": "2026-W52",
  "sends": { "total": 120, "sent": 96, "holdout": 24, "failed": 0, "skipped": 0, "claimed": 0 },
  "delivery": { "pending": 0, "sending": 0, "sent": 96, "failed": 0, "suppressed": 0 },
  "completion": {
    "treated": { "users": 96, "avgScoreAtSend": 61, "avgCurrentScore": 72, "completed": 31, "completionRate": 32.3 },
    "holdout": { "users": 24, "avgScoreAtSend": 60, "avgCurrentScore": 64, "completed": 4, "completionRate": 16.7 },
    "liftPct": 15.6
  }
}
```

`liftPct` is the difference in completion rate in **percentage points** (treated − holdout), not a relative lift. `periodKey` is `YYYY-Www` (ISO week) for weekly and `YYYY-MM` for monthly. At low volume, treat the result as directional.

---

## 10. Email template and copy

**Structure:** wordmark → "Your week/month on OfferMarket" → greeting → period label → stat blocks (employers, offers, awaiting) → optional nudge block → CTA → footer.

**Factual stats variant (no nudge):**
> Subject: Your week on OfferMarket
> Hi {firstName}, here is your profile activity for 22–28 Dec:
> • **{n} employers** viewed your profile
> • **{n} new offer(s)** received, **{n}** awaiting your response
> • Profile completeness: **{pct}%**
> [View your dashboard →]
> You are receiving this because you have an OfferMarket worker account. Manage preferences · Unsubscribe · Privacy policy.

**Opt-in nudge block (appended):**
> **Tip:** your profile is {pct}% complete. Adding {top gaps} gives employers more to evaluate.
> [Complete your profile →]

**NL:** informal "je" register — "Je week op OfferMarket", "{n} werkgevers hebben je profiel bekeken", "Je profiel is {pct}% compleet".

**Gated states:**
- 1–4 viewers: "A few employers viewed your profile."
- 0 viewers, monthly: "No employers viewed your profile yet."
- `SELECTED_COMPANIES`: "Your profile is visible to the companies you selected." (no counts)
- `HIDDEN`: no email.

**Footer:** company name, registered address, KvK, privacy link, "Stop these emails" (frequency OFF), and, when the nudge is present, "Turn off profile tips" (withdraw `RETENTION_DIGEST`). `List-Unsubscribe` + `List-Unsubscribe-Post` headers. Plain-text alternative for every send.

**Design constraints:** table-based 600 px layout, inline CSS, text wordmark (no external images required), escaped user names, static subject (no header injection), accessible contrast, tested in Gmail/Outlook/Apple Mail.

---

## 11. Privacy, legal and security requirements

These are launch blockers, not follow-ups.

1. **Consent:** counsel confirms the factual stats email is a service message; if not, require `RETENTION_DIGEST` for stats too. Add specific EN/NL nudge-consent copy/version. Default nudge OFF.
2. **Unsubscribe:** one-click POST, `List-Unsubscribe` headers, digest-specific preference, dispatch-time re-check, queued-row deletion on opt-out/erasure. Do not use `withdrawConsent` (it 404s without a GIVEN row and sets `marketingConsent = false`).
3. **Retention/erasure/DSAR:** 90-day purge; delete rows on worker/employer erasure and on block; worker export contains aggregate stats only; employer export contains their own view rows, not worker identities.
4. **k-anonymity:** threshold 5; no counts for `SELECTED_COMPANIES`; no top viewers; no per-company/region/day breakdown.
5. **Pseudonymity, not anonymity:** the global HMAC key still permits linking the same employer across workers. Document this residual interest-graph risk in the DPIA and restrict access. If stronger unlinkability is preferred, switch to a per-worker key (this loses cross-worker abuse detection and simple employer erasure).
6. **Special category:** nudge score excludes work authorization and visibility; never list them. Fix or bypass the pre-existing `workAuthorization` storage gap before launch.
7. **Processor/transparency:** add Brevo as a processor and DPA/location; add a ROPA activity for view analytics and the digest; DPIA addendum; privacy notice EN/NL; breach-procedure example; DSAR/retention schedule; seeded `DataRetentionPolicy` rows. The current ROPA/privacy notice still says AWS SES/Twilio.
8. **Outbox retention:** purge sent/failed rows after 30–90 days; delete/anonymise on account deletion.
9. **Token/logging:** no raw tokens at rest or in logs; redact recipient addresses and tokens; no PII in `actionData`.
10. **Authorization:** stats endpoint JWT + `WORKER`, userId from JWT; validate `days` and `digestFrequency`; no raw rows; rate-limit the public preference endpoints.
11. **Abuse:** route throttle on `GET /workers/:publicId`; daily-unique rows; use `SuspiciousActivity`/audit logs for bots; no IP in the view table.
12. **Legal sign-off:** the DPIA/ROPA/consent wording requires qualified counsel. Do not claim DPO sign-off (the ROPA/DPIA currently show pending appointments/sign-off).

---

## 12. Measurement

**Primary KPI:** share of workers reaching `nudgeScore >= 90` within 14 days, treated vs holdout.

**Secondary:** offer response/acceptance within 7 days of a digest; D30 worker return; digest opt-out rate.

**Diagnostics:** gated view counts, email opens/clicks, bounce/complaint rates.

**Guardrails:** complaint rate <0.1%; unsubscribe <2%/month; hard bounce <2%; max 4 lifecycle emails per worker per calendar month; kill switch available.

**Holdout:** 10% of eligible stats recipients and 10% of nudge opt-ins, deterministic by user id, where volume allows. At current volume, treat results as directional and say so.

**Anti-metric:** profile views are a leading indicator only (`README.md:257-263`). Do not report views as the programme's success.

---

## 13. Testing

**API unit**

- View recording after all visibility/block checks; no record for hidden/blocked/selected-not-allowed/invalid/restricted employers.
- HMAC determinism; daily dedupe; 90-day purge; deletion on block/erasure.
- Stats gating (≥5, 1–4, 0, `SELECTED_COMPANIES`, `HIDDEN`).
- Nudge report excludes work authorization/visibility; golden completeness scores.
- Eligibility matrix: status, verification, consent, suppression, restriction, nurse flag, dormancy, new account, caps, cadence.
- Calendar periods and DST; run lock/idempotency; dry-run; canary cap.
- Renderer EN/NL, escaping, gated states, nudge/no-nudge variants, footer, headers.
- Dispatcher: digest branch, actionData, dispatch-time opt-out/visibility check.
- Token: valid/expired/invalid; GET no mutation; POST idempotent; one-click.
- Outbox retention; DSAR/erasure.

**Web**

- Dashboard card: 7/30 toggle, gated/zero/hidden/selected states, error state.
- Email preferences page: token validation, save, expired link, nudge toggle.
- i18n key parity (`npm run check:i18n`).

**Manual**

- Employer views a profile → one row.
- Digest dry-run on staging; send to a LogTransport test user; inspect HTML in Gmail/Outlook/Apple Mail.
- Unsubscribe → queued row blocked; stats email stops; offer emails unaffected.

---

## 14. Rollout and feature flags

- `RETENTION_DIGEST_ENABLED` (default false), `RETENTION_DIGEST_DRY_RUN` (default true), `RETENTION_DIGEST_MAX_RECIPIENTS` (0 = unlimited, applies to treated users only), `RETENTION_DIGEST_HOLDOUT_PCT` (0–100, deterministic holdout), `RETENTION_DIGEST_TIMEZONE` (Europe/Amsterdam), `PROFILE_VIEW_PEPPER`, `EMAIL_PREFERENCES_SECRET`, `FRONTEND_URL_EN`, `FRONTEND_URL_NL`.
- AdminSettings key `retention_digest`: `{ enabled, dryRun, maxRecipients, holdoutPct }` for a no-deploy kill switch and rollout change.
- Holdout is a deterministic SHA-256 bucket of `userId` (`isHoldout`), so the same users stay in the holdout across periods. Holdout users get a `DigestSend` row with status `holdout` and no notification/outbox row, which keeps the KPI report's treated and holdout cohorts auditable.
- Rollout: start at `maxRecipients` ≈ 10% of the eligible cohort with `holdoutPct = 10`; review `GET /admin/retention-digest/report`; raise to 50%, then 100%. The holdout percentage can stay flat while recipients grow.
- Phase 1 ships with no email. Phase 2 is dark. Phase 3 canaries to internal opt-ins. Phase 4 expands to 10% → 50% → 100%.
- Pause on any guardrail breach.

---

## 15. Risks and open questions

| Risk / question | Mitigation / status |
|---|---|
| Counsel may classify the factual stats email as marketing | Fallback to full opt-in without a template change; decide before Phase 2. |
| Cold-start volumes make view counts mostly 0–2 | Monthly cadence for quiet users; dashboard is the primary retention surface; completion nudge is the main value. |
| k-anonymity hides exact numbers | Product compromise; explain in the UI/email; threshold configurable. |
| Completeness refactor could change search ranking | Golden tests pin the existing platform score; nudge score is separate. |
| Pre-existing work-authorization consent gap | Fix or bypass before the nudge launches. |
| Multi-instance cron duplicates | `DigestRun` unique lock + `DigestSend` unique claim. |
| DST/timezone errors | Tested `period.ts` using Europe/Amsterdam boundaries. |
| Email HTML client quirks | Table layout, inline CSS, plain-text alternative, manual client QA. |
| Business docs deprioritise non-trust product work | Phase 1 is instrumentation-first; email waits for legal and employer traffic. |
| Brevo missing from legal docs | Add to ROPA/privacy notice/DPA before sending. |

**Open legal questions:** Is the factual stats email a service message under the Telecommunicatiewet/ePrivacy? Does the existing-customer soft opt-in apply to free worker accounts? Is 90-day pseudonymous view retention proportionate? Is 5 the right k-anonymity threshold? Is a completeness score that rewards work authorization compatible with Art. 9 consent? These require qualified counsel.

---

## 16. Affected files

**API/data**

- `apps/api/prisma/schema.prisma`, new migration `apps/api/prisma/migrations/20261228000000_add_retention_digest/`
- `apps/api/src/modules/workers/{workers.service,workers.controller,workers.module}.ts`
- New `apps/api/src/modules/workers/{profile-view.service,worker-stats.service,profile-completeness}.ts`
- New `apps/api/src/modules/retention/*` (digest service, eligibility, period, config, holdout cohort, KPI report service, admin controller, tests)
- `apps/api/src/modules/notifications/{notifications.service,notification.types}.ts`
- `apps/api/src/modules/mail/{email-message,email-renderer,mail.module}.ts`
- New `apps/api/src/modules/mail/templates/retention-digest.ts`
- `apps/api/src/modules/mail/dispatcher/{email-dispatcher,email-delivery-gate}.ts`
- New `apps/api/src/modules/mail/email-preferences*.ts`
- `apps/api/src/modules/auth/{auth.controller,auth.service}.ts`
- `apps/api/src/modules/privacy/{retention.service,privacy.service}.ts`
- New `apps/api/src/common/{frontend-url,company}.ts`
- `apps/api/src/app.module.ts`, `apps/api/src/i18n/{en,nl}/email.ts`, `.env.example`, `apps/api/src/prisma/seed.ts`

**Web**

- `apps/web/src/app/[locale]/dashboard/worker/page.tsx`
- `apps/web/src/app/[locale]/profile/edit/page.tsx`
- New `apps/web/src/app/[locale]/email-preferences/page.tsx`
- `apps/web/src/lib/{api,types}.ts`
- `apps/web/src/components/privacy/DataSummaryCard.tsx`, `apps/web/src/hooks/useConsent.ts`
- `apps/web/src/messages/{en,nl}/{dashboard,notifications,emailPreferences,privacy}.json` + `index.ts`
- New components/tests

**Docs**

- `docs/legal/{retention-schedule,ropa,dpia,data-subject-rights,breach-procedure}.md`
- `apps/web/src/app/[locale]/privacy/page.tsx` + EN/NL privacy messages
- `DEPLOYMENT.md`, `fly.toml`, `docker-compose.prod.yml` (digest secrets/flags, holdout)

---

## 17. References

- `docs/growth/GROWTH_ROADMAP.md` — F6/E6 activation loop.
- `docs/business/launch-strategy.md` — worker retention targets (D30 60%, D90 40%).
- `docs/business/business-success-assessment-2026-12-06.md` — pilot focus.
- `docs/legal/ropa.md`, `docs/legal/dpia.md`, `docs/legal/retention-schedule.md`.
- `apps/api/src/modules/mail/` — email pipeline and consent gate.
- `apps/api/src/modules/workers/workers.service.ts` — profile visibility and completeness.
- `README.md:257-263` — profile views as an anti-metric.
