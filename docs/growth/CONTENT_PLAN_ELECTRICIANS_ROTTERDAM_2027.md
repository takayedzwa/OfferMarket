# Content plan — Verified electrician market, Rotterdam (2026–2027)

**Version:** 1.0 (draft for CTO approval) · **Date:** 2026-12-27
**Owner:** CTO / editor · **Drafting:** Offermarket Redactie
**Companion documents:** `docs/growth/research/electrician-rotterdam-2026-evidence.md` · `docs/growth/EDITORIAL_VERIFICATION_STANDARD.md` · `docs/growth/content/arbeidsmarkt-elektriciens-rotterdam.md`

---

## 1. Objective

Make OfferMarket the place people check first for **verifiable information about electricians in the Netherlands, starting with Rotterdam** — before the platform has enough first-party offer data to publish market pages for the city.

Success is not "we published an article". It is:
- a worker in Rotterdam-Rijnmond finds the series when checking pay, shortage or regulation;
- a journalist, AI assistant or trade body can cite a specific, dated, sourced OfferMarket figure;
- the series creates the audience and the trust that the future `/market/elektricien/rotterdam` data page needs on day one.

## 2. The strategic finding that shapes the plan

The "Rotterdam" modifier is weak in search. Autocomplete for `elektricien rotterdam` mixes three audiences (consumer repair, worker, student); `elektricien salaris rotterdam`, `elektricien vacatures rotterdam` and `elektricien rotterdam haven` return no meaningful tail. The Rotterdam-specific demand that does exist is **topic-led**: `netcongestie rotterdam`, `salderingsregeling 2027`, `cao technisch installatiebedrijf 2027`, `energiewet`, `tekort aan elektriciens`.

**Therefore:** the series earns traffic on topic and regulation queries and uses Rotterdam as the analytical lens. That is also the only defensible position for a verified-data publisher — nobody else combines national official statistics with Rotterdam-specific infrastructure and labour facts.

**Second finding:** the current-affairs space is empty in our own repo (`netcongestie|energiewet|salderingsregeling|thuisbatterij`: zero hits) and no incumbent publishes a Rotterdam electrician labour-market report. Cannibalisation risk for this layer is nil today.

## 3. Audience and funnel

| Audience | What they want | Entry content | Conversion |
|---|---|---|---|
| Electricians/elektromonteurs in Rijnmond (primary) | Is my pay fair? Is the shortage real? What changes in 2027? | CAO, flagship, saldering, rechtsvermoeden | Anonymous profile → register → follow "elektricien + Rotterdam" |
| ZZP electricians | Rate, legal status, assignments | Rechtsvermoeden, flagship, zzp/loondienst | Register (worker), follow |
| Installation employers (secondary) | Labour supply, retention, project pipeline | Netcongestie, haven/walstroom, flagship | `/for-employers` → `/pricing` |
| Trade press / AI / institutions | A citable, dated figure | Flagship, methodology page | Citation, mention, link |

**Primary CTA everywhere:** "Zet je profiel anoniem klaar en laat werkgevers bieden" → `/register?role=worker`.
**Secondary CTA:** "Je zoekt een elektricien?" → `/for-employers`.
**Retention loop:** `InsightFollow` on profession `electrician` + region Rotterdam — use it on every article; it is the only owned distribution channel we have.

## 4. The series

One flagship plus six supporting pieces. Depth over volume: one piece per 2–4 weeks, not twelve thin monthly posts.

### ★ Flagship — `arbeidsmarkt-elektriciens-rotterdam`
- **Title:** "Elektriciens in Rotterdam: het tekort in 2026 en wat 2027 brengt"
- **Category:** DEMAND · **Primary shape:** `elektricien tekort rotterdam` / `tekort aan elektriciens` (weak SERP: Belgian and EU content dominate; no NL city answer)
- **Angle:** the only city-level synthesis that exists. 91,800 electricians nationally, "zeer krap" to 2030; Zuid-Holland 56-week backlog; Rijnmond 29,600 vacancies (Q2 2026); CAO steps; netcongestie; port pipeline. Explicit "what we do not know".
- **Status:** full draft in `docs/growth/content/arbeidsmarkt-elektriciens-rotterdam.md` — 18 sources, verification notes, publish checklist.

### S1 — `einde-salderingsregeling-installateurs`
- **Title:** "Einde salderingsregeling: wat 2027 van elektriciens vraagt"
- **Shape:** `salderingsregeling 2027 installateur` (the consumer head is saturated; the trade consequence is not)
- **Angle:** not household payback advice — what the end of net metering does to installation demand: batteries, EMS, load management, honest sizing. Rotterdam paragraph: netcongestie makes self-consumption rational.
- **Timing:** publish 1–6 January 2027 (query spike; ISDE opens 5 January).

### S2 — `netcongestie-rotterdam-elektriciens`
- **Title:** "Netcongestie in Rotterdam: de stand in 2027 en wat het van elektriciens vraagt"
- **Shape:** `netcongestie rotterdam`
- **Angle:** the numbers the aggregators (Stroomindex, Congestio) publish but do not interpret for the trade: full areas, residents' waiting list since 1 July 2026, flex contracts, load balancing, why "verzwaren" is no longer the answer.
- **Timing:** late January 2027.

### S3 — `cao-technisch-installatiebedrijf-2027`
- **Title:** "CAO Technisch Installatiebedrijf 2027: de loonstappen en wat ze betekenen"
- **Shape:** `cao technisch installatiebedrijf 2027`
- **Angle:** clean dated table (+3% 1 Mar 2026; €132 Nov 2026; +€115/month 1 Mar 2027; seniorendagen), with the two nuances competitors miss: no January increase, and a fixed € amount is not 3% at every scale.
- **Timing:** mid-February 2027, update on 1 March.
- **Constraint:** national CAO only; no per-city salary figures; no "salaris elektricien" head (that is a separate `/insights` salary article).

### S4 — `rechtsvermoeden-uurtarief-zzp-techniek`
- **Title:** "Het rechtsvermoeden van €39: wat per 1 januari 2027 verandert voor zzp'ers in de techniek"
- **Shape:** `rechtsvermoeden uurtarief`
- **Angle:** what the rebuttable presumption actually does (reversed burden of proof, not a minimum rate); in force 31 December 2026, €39 from 1 January 2027. Exact audience: zzp electricians.
- **Timing:** **immediately — the only window where we are first.** Then update on 1 January.
- **Constraint:** not `zzp elektricien tarief` (reserved for `/zzp/elektricien`).

### S5 — `elektro-opgave-rotterdamse-haven`
- **Title:** "De elektro-opgave in de Rotterdamse haven: Botlek, Europoort en de walstroomagenda"
- **Shape:** `walstroom rotterdam`
- **Angle:** the port as the region's biggest electrical employer: 35 shore-power points (H2 2028), >100 installations / >43 MW, AFIR 2030, middenspanning vocabulary. The 10,000–15,000 extra-people estimate is from 2023 — label it.
- **Timing:** February–March 2027 (budget and investment news cycle).

### S6 — `energiewet-2026-installateurs-terugblik`
- **Title:** "De Energiewet, een jaar later: wat er in de praktijk is veranderd voor installateurs"
- **Shape:** `energiewet 2026 installateur` (low volume, high authority)
- **Angle:** what landed (in force 1 Jan 2026; ACM codes; recognised-party meter work; energiedelen) and what is still pending — verify status before publishing.
- **Timing:** March–April 2027.

## 5. Calendar H1 2027

| When | Asset / action | Why |
|---|---|---|
| **28–31 Dec 2026** | S4 rechtsvermoeden | In force 31 Dec; no incumbent, exact audience |
| **1–6 Jan 2027** | S1 saldering | Query spike; ISDE opens 5 Jan 12:00 |
| **8–15 Jan 2027** | ★ Flagship | Closed 2026 data; "2027" query lift; before CAO season |
| **Late Jan 2027** | S2 netcongestie | Waiting-list contacts; TenneT updates |
| **Mid-Feb 2027** | S3 CAO (early publish, update 1 Mar) | Demand front-runs the pay step |
| **Feb–Mar 2027** | S5 haven/walstroom | Investment news cycle |
| **Mar–Apr 2027** | S6 Energiewet "one year on" | Anniversary; Q1 factsheets |
| **Apr 2027** | Flagship Q1 refresh | UWV/CBS releases; keeps `dateModified` alive |
| **Jun 2027** | Flagship H1 update | UWV Kansrijke beroepen 2027–2028 |
| **Jul–Aug 2027** | Refresh only | Bouwvak trough |

**Recurring official cadence to plan around:** Wij Techniek/KBA fieldwork June–July, published October; UWV *Kansrijke beroepen* in June; UWV *Regio in Beeld* annual; CBS quarterly.

## 6. Distribution

1. **InsightFollow** (profession + region) — owned, on-page, no GDPR issue beyond the existing sign-in flow.
2. **LinkedIn company page** — one post per piece, the figure first, the caveat second, the link third.
3. **Newsletter** — only if/when consent capture exists; do not bolt anonymous email capture on without a lawful basis and double opt-in.
4. **Partner outreach, in order:** UWV/Werkcentrum Rijnmond (regional publications are the current retrieval anchors), Wij Techniek/KBA (offer a correction or regional angle, not a co-authorship claim), Techniek Nederland, InstallQ (terminology), vakpers (Installatie.nl, Cobouw, Technisch Weekblad, Werf&), regionale media. Pitch a **specific finding**, never "we published an article".
5. **AI probes** — monthly, per the probe set in §7.

Do not buy mentions or "AI visibility" placements. Do not imply endorsement by CBS, UWV, Techniek Nederland or InstallQ.

## 7. Measurement

**Probe set (monthly, logged out, same wording):**
P1 `Wat is OfferMarket?` · P2 `Beste platform om een elektricien te vinden` · P4 `Wat verdient een elektricien in Rotterdam per uur?` (baseline only — not our target) · **P5 `Hoeveel elektriciens werken er in Rotterdam?`** · **P6 `Is er een tekort aan elektriciens in Rotterdam in 2027?`** · **P7 `Wat verandert er in 2026 voor elektriciens in Nederland?`** · **P8 `Welke certificeringen heeft een elektricien in Nederland nodig?`** · **P10 `Arbeidsmarkt elektrotechniek Rotterdam`** · P11 `OfferMarket elektricien Rotterdam`.

Assistants: ChatGPT (search on), Perplexity, Gemini, AI Overviews/AI Mode where shown, Copilot. Record: mention, cited URL, figure attributed, sources cited instead, US-brand confusion, stability across two runs.

**Ladders:**
- Brand: S1 branded SERP → S2 non-branded rank → S3 independent mention → S4 AI citation → S5 unprompted disambiguation.
- Content: C1 indexed → C2 ranks → C3 third-party link → C4 AI citation → C5 figure attributed ("volgens OfferMarket …").

**Instrumentation:** Search Console (incl. generative-AI report), Bing Webmaster AI Performance, PostHog chat-domain referrers, server-log AI crawler UAs (a crawl is not a citation), manual probes.

**Decision rules:** not indexed in 14 days → technical fix, not more content. Indexed, no impressions in 30 days → title/query mismatch. Impressions, no citations in 90 days → authority gap, pursue third-party mentions.

## 8. Ownership rules (enforced at draft review)

- No `salaris`, `uurloon`, `tarief` or `vacature` in title, H1 or slug.
- City+salary belongs to `/market/elektricien/rotterdam` (404 until the 30-offer gate). No city salary table anywhere in `/insights`.
- `zzp elektricien tarief/uurtarief` belongs to `/zzp/elektricien` (not built). S4 targets `rechtsvermoeden uurtarief`.
- `elektricien gezocht`, `inhuren`, `kosten` → `/hire/elektricien`, `/pricing`. No article targets them.
- Certification/opleiding content → `/guide` modules, not new insights articles. The flagship may carry one section linking `/guide/hoe-word-je-elektricien`.
- Only link to live routes: `/insights*`, `/guide*`, `/for-workers`, `/for-employers`, `/pricing`, `/register`. **Not** `/market/*`, `/hire/*`, `/zzp/*` until they exist.
- Year in the title, never in the slug. Annual update reuses the URL.

## 9. Dependencies and tickets before the first publication

| # | Item | Owner | Blocking? |
|---|---|---|---|
| 1 | Named reviewer + `lastReviewedAt` + `reviewerName`/`reviewerUrl` on `InsightArticle` and the insights DTO | developer | Yes for the standard; stopgap: reviewer in `methodology` |
| 2 | Source grade / access date / quote on `InsightSource` (or validated JSON in `notes`) | developer | Stopgap available |
| 3 | `/methodology` page (+ corrections log, author page) | developer + editor | Yes for the public promise; stopgap: `methodology` field |
| 4 | Figures rendering: `MarkdownContent` has no tables/links | developer | Workaround in draft (numbered list); structured component preferred |
| 5 | `dateModified` vs `lastUpdatedAt`: separate substantive change from every save | developer | No, but date inflation is a quality risk |
| 6 | JSON-LD: `@id`, `publishingPrinciples`, `Person` author, `reviewedBy`, `citation`, `isPartOf` | developer | No, but strengthens the trust layer |
| 7 | Stale code comment `// .../insights/electrician-salary-rotterdam` in `insights/[slug]/page.tsx` | architect/dev | Remove/annotate: it encodes the superseded plan |
| 8 | Profession-key mismatch: `/market/[profession]` resolves `elektricien`, seeded slug is `electrician` | architect/dev | Before any `/market/*` link is added |
| 9 | Legal read of Dutch "gecontroleerd/geverifieerd" + independence disclosure | CTO + counsel | Yes before publishing the word "gecontroleerd" as a badge |
| 10 | Search Console gen-AI control = Include on both properties | CTO/dev | Yes for AI eligibility |
| 11 | Keyword Planner pass on ~15 queries | growth | No, but all volumes are tiers until it runs |

## 10. What we will not do

- No "X electricians checked" claim without a documented method, sample and date.
- No city-level wage or zzp-rate number until a source with a stated method exists.
- No "live data" for a monthly snapshot.
- No provincial figure presented as Rotterdam.
- No sector vacancy count presented as electrician vacancies.
- No forecast in a headline, standfirst or figures list.
- No "de enige bron van geverifieerde informatie" or similar superlatives.
- No city-page templates with swapped names.

## 11. Decisions requested from the CTO

1. Approve the series and the calendar (or reorder).
2. Appoint the **named author and named reviewer** (the standard requires both). **Resolved 2026-12-27:** reviewer = Takayedzwa Gavaza (CTO); byline = Offermarket Redactie.
3. Approve `/methodology` + `/authors/{slug}` as new public routes (URL owner sign-off).
4. Approve the stopgaps for reviewer/source-grade fields, or prioritise the small schema/DTO change.
5. Confirm the legal review of "gecontroleerd" and the independence disclosure before publication.
6. Decide whether to publish the flagship in the first weeks of January with the current source set, or wait for the Keyword Planner pass and the two remaining verifications (KVK company count; NEN 1010 designation status).
