# Editorial verification standard — verified market information

**Version:** 1.0 (draft for CTO approval)
**Date:** 2026-12-27
**Owner:** CTO / editor
**Applies to:** the `Verified Market` editorial series on `offermarket.nl` (starting: electricians in Rotterdam) and, adapted, the EN mirror on `offermarket.eu`
**Status:** DRAFT — not published. Legal review of the Dutch wording and the independence disclosure is outstanding (see §9).

> This standard exists so that "verified information" is a process we can show, not a badge we claim. It is written to survive its first correction.

---

## 1. The public promise (publishable NL)

Do not publish "geverifieerde informatie" as a bare marketing phrase. "Geverifieerd" implies an official check or certification. Publish the process instead:

> **Wat wij controleren**
> Elke feitelijke uitspraak in onze artikelen over aantallen, bedragen, data, regels of gebeurtenissen is herleidbaar naar een openbare bron die wij op een vermelde datum hebben geopend. Bij elk cijfer staan bron, periode, gebied en populatie. Wat een schatting of verwachting is, staat er expliciet bij. Klopt iets niet, dan passen wij het aan en staat de wijziging in het correctielog.

EN counterpart (`.eu`): "Every factual claim is traceable to a public source we opened on a stated date. Estimates and forecasts are labelled. Corrections are logged." Avoid "verified" as a standalone English badge.

This promises **traceability and transparency**, not infallibility. That is the only version that survives an error.

## 2. Scope — what is and is not checked

State this on the methodology page and in every article's method block:

- **Wel gecontroleerd:** cijfers, definities, regels, data en gebeurtenissen uit openbare bronnen, en de vertaling van die bron naar onze tekst.
- **Niet gecontroleerd:** individuele elektriciens, bedrijven, offertes of tarieven; de kwaliteit van een specifieke installateur; de toekomst; volledigheid.
- **Ander proces, ander woord:** platformverificatie van accounts en certificaten is een apart proces met een aparte standaard. Gebruik nooit hetzelfde woord voor beide (zie §8).

A reader who sees "gecontroleerd" beside an article may infer we vetted the electricians mentioned. Say explicitly that we did not.

## 3. Claim labels (visible in every article)

| Label | Meaning | Evidence requirement |
|---|---|---|
| **FEIT** | Vastgestelde waarde, regel of gebeurtenis | Primary/official source with period, geography, population |
| **ANALYSE** | Interpretatie door de redactie | Must be visibly interpretation; introduces no new numbers |
| **SCHATTING** | Berekende of afgeleide waarde | Method, inputs and assumptions stated; not a source quote |
| **VERWACHTING** | Forecast or scenario | Named forecaster, or "onze scenario's"; horizon, assumptions, triggers |

Every number in the headline, standfirst, "In het kort" block or figures table must be FEIT or SCHATTING. Forecasts never appear in those positions.

## 4. Source grading

| Grade | Definition | Examples | Use rule |
|---|---|---|---|
| **A1** | Wet, standaard, officiële regeling | wetten.overheid.nl, NEN 1010 / NEN 3140 via NEN Connect, EU regulations | May anchor any claim; cite article/paragraph and version |
| **A2** | Officiële statistiek of registratie | CBS StatLine, UWV, ROA, KVK, RVO, Eurostat | May anchor; state table number, period, geography |
| **B1** | Sector institute with published method | Wij Techniek / KBA, Techniek Nederland, InstallQ, Bouwend Nederland, Port of Rotterdam, Stedin, Liander | May anchor; state sample and method where published |
| **B2** | Regional public body | Werkcentrum Rijnmond / Arbeidsmarkt Monitor Rijnmond, gemeente Rotterdam | May anchor regional claims; check publication date |
| **C** | Trade press / journalism, named and dated | Cobouw, Installatie.nl, Technisch Weekblad, FD, NRC, Werf& | Two independent C sources may anchor; one C is context only |
| **D** | Commercial or self-reported | vacancy sites, salary sites, agencies, comparison sites, marketing pages | Signal only; never a headline number; always labelled |
| **X** | Unusable | anonymous/undated, AI summaries without source, aggregators without reference, competitor marketing | Never cite |

Operational rules:

1. **Original over aggregator.** If only an aggregator is available: "via [aggregator]; oorspronkelijke bron [X], niet zelf gecontroleerd" and grade D or X.
2. **Never cite a citation.** Open the underlying source.
3. **Record access date and the quoted passage** for every source. A source you cannot quote is not a source.
4. **Geography is a required field.** "Rotterdam", "regio Rotterdam-Rijnmond" and "provincie Zuid-Holland" are not interchangeable. Provincial proxies for Rotterdam are labelled as proxies in the same sentence.
5. **Population is a required field.** "Elektriciens", "elektromonteurs", "installatiemonteurs" and "monteurs elektrische installaties" produce different numbers.
6. **Contradictions are presented, not averaged.** Explain whether the difference is definition, geography or period.

## 5. Required artefacts

| Artefact | Location | Contents | Owner |
|---|---|---|---|
| Methodology page | `/methodology` (NL on `.nl`, EN on `.eu`) | Definition, scope, source hierarchy, claim labels, two-person check, cadence, correction policy, funding disclosure, contact, version + effective date | Editor |
| Corrections log | `/methodology#correcties` (or `/corrections`) | Append-only: date, article, error class, correction, who | Editor |
| Author page | `/authors/{slug}` | Name, role, honest basis of expertise, `sameAs`, article list, contact; `Person` + `ProfilePage` JSON-LD | Author |
| Reviewer page (if external) | `/authors/{slug}` or methodology page section | Name, role, what was checked, affiliation disclosed | Reviewer |
| Article method block | Component on every article | Claim types used, source count by grade, last checked date, reviewer, links to method + corrections | Template |
| Sources appendix | Existing `ArticleView` Sources section, extended | Publisher, title, publication date, data date, access date, grade, exact passage | Author |
| Figures table | Structured component (see §7) | Indicator, value, period, geography, population, source, grade, last checked | Author |
| Changelog | Article footer | Version, date, what changed, why, who | Editor |
| Policy version | Methodology page footer | "Methode versie 1.0 — 27 december 2026"; bump on policy change | Editor |

The methodology page must itself carry a `dateModified`, a version number and a changelog. A policy page without a date is a blog post.

## 6. Process

### 6.1 Before publication
- Two-person check against the figures table: one writes, one verifies every number and source.
- Every URL opened on the recorded access date; every quoted passage captured.
- Signed checklist stored with the draft.

### 6.2 Review cadence

| Moment | Action | Output |
|---|---|---|
| Monthly | Scan new CBS, UWV, Wij Techniek, Techniek Nederland, InstallQ releases | Update or "no change" note |
| Quarterly | Link check, source availability, re-verify 100% of the figures table | Review log |
| 6 months | Full re-verification and re-read of the narrative | New "laatst gecontroleerd" date |
| Annually | Policy review and version bump | Policy changelog |
| After a correction | Re-check other articles that used the same source | Log entry |

Display **Gepubliceerd** and **Laatst gecontroleerd** as separate dates. A typo fix and a data refresh are not the same event.

### 6.3 Correction policy

| Class | Example | Action | Deadline | Public log |
|---|---|---|---|---|
| T1 | Wrong number, name or date | Correct + note under article | Sign-off 2 working days; live 5 | Yes |
| T2 | Source misattributed | Correct + note | 2 / 5 working days | Yes |
| T3 | Outdated after a new official release | Update + note | 30 days of release | Yes |
| T4 | Typo or clarity, no factual change | Edit | Next cycle | No |
| T5 | Forecast resolved or invalidated | Add "uitkomst" note; keep original forecast visible | 30 days of the data point | Yes |

Rules: never silently edit a number; if a correction changes the conclusion, add an editor's note at the top; replace dead citations; give named companies a right of reply.

## 7. Implementation notes specific to this repo

The CMS is a good base but three gaps block the standard as written. Until they are closed, ship the stopgaps marked **S**.

1. **Figures table.** `apps/web/src/components/insights/MarkdownContent.tsx` renders headings, emphasis, code, lists and paragraphs — **no tables and no links**. A markdown table publishes as pipe characters.
   - Preferred: a `VerifiedFigures` structured component driven by JSON, with `<caption>` and `<th scope>`, so every row carries source, period, geography, population, grade and last-checked.
   - **S:** for the first article, render figures as a plain numbered list ("1. … — bron [2], periode …"), no table, no pipe characters.
2. **Inline citations.** Markdown links are disabled (deliberate). Add a narrow `[n]` → `#bron-n` marker only; do not enable arbitrary links.
3. **Reviewer and review date.** `InsightArticle` has `lastUpdatedAt @updatedAt` (bumps on every save) and no reviewer fields. Add `reviewerName`, `reviewerUrl`, `lastReviewedAt`, `contentVersion`; compute `dateModified` from substantive change only.
   - **S:** until migrated, put reviewer and check date in the `methodology` text block, and do not bump the article for typo fixes.
4. **Source grade, access date, quote.** `InsightSource` has `sourceType` but no grade/checkedAt/quote.
   - **S:** store a validated JSON block in `notes`: `{ "grade": "A2", "checkedAt": "2026-12-27", "quote": "…" }`.
5. **Article schema.** `apps/web/src/lib/structured-data.ts` emits `Organization`/`WebSite` without `@id`, `publishingPrinciples` or `sameAs`, and always emits `author` as `Organization`.
   - Add `@id`, `publishingPrinciples` → `/methodology`, `knowsAbout`; emit `Person` when `authorName` is a person; add `reviewedBy`, `citation`, `isPartOf` (`CreativeWorkSeries`), `inLanguage: "nl-NL"`; `headline` must equal the visible H1 (`article.title`, not `seoTitle`).
   - Do **not** add `FAQPage` (rich result removed 2026-05-07), `Dataset` without a real file, or `estimatedSalary`.
6. **New routes.** `/methodology` and `/authors/[slug]` do not exist. They are new public pages and need the URL-architecture owner's sign-off before build.

## 8. Two different "verified" concepts

| Term | Meaning | Applies to |
|---|---|---|
| **Redactionele controle** | We checked that a published claim matches a public source | This editorial series |
| **Platformverificatie** | We checked a user's identity or certificate document | The marketplace product |

Never use one word for both. If individual electricians are later platform-verified, that standard gets its own page, wording and evidence rules. Conflating "verified market information" with "verified electricians" is the fastest way to lose trust — and a legal risk under Dutch advertising rules.

## 9. Minimum publish bar (checklist)

- [ ] Every number has source, period, geography, population and access date
- [ ] Every source opened; URL, access date and quoted passage recorded
- [ ] Figures table has no empty source cell
- [ ] Two named people checked the claim table; reviewer recorded
- [ ] Author page and methodology page live and linked
- [ ] Correction contact and correction log live (even if empty)
- [ ] Forecasts labelled with assumptions and triggers
- [ ] No claim about OfferMarket's own data, inventory or verification of individuals unless true
- [ ] No official logos or implied endorsement (CBS, UWV, Techniek Nederland, InstallQ)
- [ ] No "salaris/uurloon/tarief/vacature" in title, H1 or slug (URL-architecture ownership rules)
- [ ] Self-canonical on `.nl`; no hreflang unless an EN twin exists
- [ ] Indexed, snippet-eligible, Search Console gen-AI control = Include
- [ ] JSON-LD validates; `headline` matches visible H1
- [ ] Internal links to `/methodology`, `/for-workers`, `/for-employers`, `/insights`
- [ ] Sitemap includes the article; `lastModified` reflects substantive change
- [ ] Changelog initialised at v1.0
- [ ] Legal review of Dutch "gecontroleerd/geverifieerd" wording and independence disclosure completed

## 10. Known risks

- **"Geverifieerd" as an advertising claim** needs substantiation under Dutch advertising rules. This standard is the substantiation; keep it public and dated.
- **Independence.** OfferMarket earns from employers. "Onafhankelijk" requires a disclosure and separation of editorial and sales; until then, do not claim independence.
- **Named companies** need a right of reply and factual accuracy; no implied endorsement.
- **Interviews.** If we quantify conversations, state `n` and method; never generalise from a handful.
- **Forecasts** that turn out wrong are not verification failures if labelled; forecasts presented as facts are.
- **Date inflation.** Do not change dates without substantive change.
