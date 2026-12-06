# Djassi SBR Review — Founder's Analysis

**Source:** `[VLAB] Startup Baseline Review (SBR)_OfferMarket.pdf` (repo root), Djassi Ventures Investment Committee Review, dated 3 December 2026, Version 1.0.
**Analysis date:** 6 December 2026.
**Note:** This is an honest strategic read, written to be kept. It cross-references the review's claims against the actual repository history.

---

## 1. The verdict in one line

The committee scored OfferMarket **2.4/10 → "Not Yet"** for investor readiness. Harsh in tone, but substantively correct — and the repo's git history is the evidence.

| Dimension | Score |
|---|---|
| Startup Name | 2.0 |
| The Problem | 2.0 |
| Target Customer / ICP | 2.5 |
| The Solution | 2.5 |
| Product Features | 3.0 |
| The Business Model | 2.5 |
| The Last 3 Months | 2.5 |
| **Investor readiness** | **"Not Yet"** |

The through-line of every section is one sentence: **zero customer research, zero users, zero revenue — and a live product that nobody was pointed at.**

## 2. Where the review is right — and the repo proves it

**"The last 3 months were product development, not business development."**
Git log since September confirms it: `#34` Insights, `#35` Enable nursing, `#36–37` mobile/admin UI, `#38` logo, `#39–40` AI acquisition API. Every commit is product or acquisition infrastructure. Nothing is customer-facing execution.

**"You claimed nurse credential verification is operational, but it isn't complete."**
The internal readiness audit in `docs/qa-reports/nurse-onboarding-readiness-report.md` documents that nurse document upload does not exist, there is no BIG-number validation, no expiry sweep, and seed data is manual. The Section 5 "the product is live" claim is softer than reported.

**"Your Section 1 brand argument contradicts your own Section 7 audit."**
A larger US company operates under a similar name, and the visibility audit says OfferMarket is invisible in web/AI search — while the stated acquisition strategy *is* SEO/AI search. Naming the company something generic and collision-prone, then pinning growth on search discoverability, is a genuine strategic error.

**"Zero structured customer research."**
Correct. Keyword research and competitor salary pages were presented as demand evidence. They are desk research. No electrician, installer, or hiring manager has been interviewed.

## 3. What the review under-weights

**The payment design problem.** The €499 introduction fee charges the employer at the point of maximum uncertainty — *before* they learn anything about the worker. The model's anonymity (its headline feature) is exactly what makes the paid moment nearly impossible to evaluate rationally. And the price was benchmarked against agency *placement* fees, a completely different outcome (a completed hire vs. an opaque introduction). Rational employers will refuse at precisely the moment the model requires them to say yes.

**The quality-signal gap.** An anonymous profile only works if it carries a strong trust signal (certifications, seniority, verification badges). Three months went into the plumbing of trust (verification gates); none of it went into the display of trust on a profile.

**The competitor is free demand validation.** A near-identical anonymous-profile, employer-initiated model is already operating in the Netherlands (identified by our own audit, per Section 7). Their traction — or lack of it — is direct evidence on both existential assumptions. Studying why they are not winning matters more than any feature shipped this quarter.

**One tempering note.** Parts of the review are Djassi rubric boilerplate (the PRA/CPI/CBMI acronym chain, and every dimension compressed into the same 2–3 band). Don't internalize the ritual recommendations or buy the follow-on framework exercises. Do internalize the substantive message, which is consistent across all seven sections.

## 4. What is actually real

- **The macro thesis survives.** Structural electrician shortage in NL, thousands of open vacancies, energy-transition demand, agencies charging a full placement fee. A market this short genuinely wants lower-friction matching.
- **The technical execution is real.** Live two-sided platform, payments, i18n, a second vertical's infrastructure, documented ops history. The committee concedes this explicitly: "the founder has demonstrated the ability to develop technology."
- **The transparency is worth something.** Reporting zero users honestly, in a document investors will read, is a better look than inflating.

## 5. Bottom line

An **asset** (a working platform) is attached to a **hypothesis** (workers will post anonymous profiles; employers will pay €499 for an opaque introduction) that has never been tested against a single human being. Three months ago, the correct next step was 20 phone calls and 10 real profiles; instead we built translation, an email outbox, and an AI-search API. "Not Yet" is not a prediction of failure — it is an accurate statement that nothing distinguishes this business from a well-executed assumption. And the rename/trademark decision gets cheaper by being made now, pre-revenue, rather than after a permanent search-tax is incurred.

## 6. The action list (in order, nothing else)

1. **Freeze all feature work.** No i18n, no nurse vertical, no AI search.
2. **50 conversations** — 30 electricians, 20 employers. See the companion document: [Customer Research Interview Framework](customer-research-interview-framework.md).
3. **Study the Dutch competitor's traction like a demand study.** Validation or warning?
4. **Manual marketplace first:** personally match 5 electrical employers with 20–50 real electricians by hand, for money. Charge one employer €499 for a real introduction and see if it survives contact with their finance department — before deciding the name, the vertical, or any next feature.
5. **Decide rename/trademark now**, while the cost is near zero.
