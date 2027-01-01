# Publish package — Verified Market series (2027-01-01)

Everything needed to put the two finished Verified Market drafts live on
`offermarket.nl`. Prepared 1 January 2027 from branch
`content/verified-electrician-rotterdam`.

**Read §1 and §2 before touching production.** Two of the blockers in §5 are
editorial/legal, not technical, and I cannot clear them for you.

---

## 1. What is ready

| File | What it is |
|---|---|
| `content/arbeidsmarkt-elektriciens-rotterdam.md` | CMS-ready body — flagship (18 sources) |
| `content/rechtsvermoeden-uurtarief-zzp-techniek.md` | CMS-ready body — rechtsvermoeden (6 sources) |
| `sources.json` | 22 `InsightSource` records, URLs confirmed |
| `articles.json` | Both articles' metadata, keyStats, methodology, ordered source keys |
| `publish.py` | Dry-run-first publisher against the admin API |
| `../content/preview/*.html` | Standalone visual previews (regenerate with `scripts/render-content-preview.py`) |

## 2. Preconditions that are still yours

The dry run passes every technical check except the region id. The following
are **not** machine-checkable. Status after the 1 January wording revision:

- [x] **S4 no longer asserts an unperformed check.** The sentence "De tekst is
      nagekeken door een tweede lezer" is gone, and the method sentence now
      describes what was actually done. S4 can publish without the second read.
- [ ] **Flagship still does.** Its body still says the figures were checked by
      a second person. Do the check, or take the same rewording.
- [x] **S4 no longer points at `/methodology`.** Reworked to name the section
      inside the article and the changelog at the bottom — both render.
- [ ] **Flagship still points at `/methodology` twice.** Same 404 problem.
- [ ] **Legal read of "nagekeken" / "gecontroleerd"** and the independence
      disclosure. S4 already carries the "geen juridisch advies" disclaimer.
- [ ] **Rotterdam `regionId`** — flagship only. `Region` has no `slug` column,
      so the id can only come from `GET /api/v1/regions?type=CITY`. S4 needs
      none (national law).
- [ ] **Search Console "generative AI" = Include** for both properties.

## 3. Before you publish: the calendar conflict

`CONTENT_PLAN_ELECTRICIANS_ROTTERDAM_2027.md` §5 schedules:

- **28–31 Dec 2026** — S4 rechtsvermoeden (`publishAt 2026-12-30T08:00+01:00`)
- **1–6 Jan 2027** — S1 saldering ← today's slot
- **8–15 Jan 2027** — ★ flagship

Only two pieces exist as drafts: the flagship and S4. **S1 saldering is not
written.** So publishing "today" means one of:

1. publish the flagship early (it was planned for 8–15 Jan), and/or
2. publish S4 late (it was planned for 30 Dec, before the law took effect on
   31 Dec).

Both are defensible: S4 is still current (the norm starts today), and the
flagship's "Peildatum: 27 december 2026" is five days old. I have not changed
either decision — say which you want and I will set it up.

## 4. How to publish

### Path A — script (deterministic source ordering)

```bash
python3 docs/growth/publish/publish.py            # dry run, no network
OM_API_URL=https://<api-host>/api/v1 \
OM_ADMIN_TOKEN=<admin accessToken> \
  python3 docs/growth/publish/publish.py --apply            # create/update as DRAFT
OM_API_URL=... OM_ADMIN_TOKEN=... \
  python3 docs/growth/publish/publish.py --apply --publish  # then publish
```

It never deletes anything, matches sources on `(name, url)` so re-running is
safe, and updates an article in place when the slug already exists.

### Path B — admin UI

1. `/admin/insights/sources` — create the 22 sources from `sources.json`.
   Paste `notes` as the JSON built from `grade` / `checkedAt` / `quote`.
2. `/admin/insights/new` — one article at a time; paste `content/*.md` and the
   metadata from `articles.json`.
3. **Tick the source checkboxes in citation order** — see the warning in §6.

## 5. Blockers closed today

The research dossier had no URL for nine sources. All nine were located and
confirmed against the live pages; `urlVerified` is now true for all 22, with
`urlCheckedAt: 2027-01-01`.

Independently re-confirmed while doing it:

- **ISDE 2027** — opens 5 Jan 2027 12:00; air-water €225 → **€120/kW**;
  A+++ label bonus €200 → **€250**; new **€200** smart-control bonus
  (EEBUS/S2/Matter). Matches the article exactly.
- **UWV Regio in Beeld Rijnmond 2026–2027** — ~29,600 vacancies Q2 2026, as
  cited.
- **Eerste Kamer 36.783** — Tweede Kamer 21 April 2026, Eerste Kamer 16 June
  2026. The article's dates are correct. (One search summary said "23 April"
  for the Tweede Kamer vote; the Eerste Kamer dossier page confirms the 21st.)
- **Installatie.nl** — ~3,300 solar installers (2023) → under 2,600 (Oct 2026),
  as cited.
- **Gemeente Rotterdam** — the 1 July 2026 waiting list for kleinverbruikers is
  confirmed on the netcongestie page.

## 6. Editorial changes made to the drafts

The source `.md` drafts are untouched. `content/` holds the CMS-ready versions:

1. **H1 and standfirst removed from the body.** `ArticleView` renders
   `article.title` as the H1 and `article.summary` as the standfirst above the
   content. Leaving them in would print the title twice.
2. **`summary` written** for each — the DTO caps it at 280 characters; the
   drafts' opening paragraph is longer and belongs in `summary`, not in the body.
3. **"## Bronnen" removed from the body.** Sources render from the structured
   records with publisher, dates and a live link. Keeping the list too would
   duplicate it.
4. **"## Methodologie" moved** into the `methodology` field, which is where
   `TransparencyBox` reads it.
5. **Flagship "Verder in deze reeks" fixed** — it listed the flagship itself
   ("Het tekort aan elektriciens in Rotterdam-Rijnmond: wat de cijfers wel en
   niet zeggen"). Replaced with the four pieces that actually follow.
6. **"Wijzigingen" reset to "v1.0 — 27 december 2026. Eerste opzet."** Add the
   publication line on the day, after the second-reader check.

## 7. Two traps in the CMS

**Citation numbering is positional.** `replaceSources` writes
`order = array index`, and the page renders `[1]…[n]` in that order. In the
admin UI the source list is sorted **by name, not by citation number**, and
each checkbox you tick appends — so you must tick in exactly the order the body
cites. Get it wrong and every `[n]` in the article points at the wrong source.
The script avoids this completely. This is the main reason to prefer Path A.

**`profession` prints raw.** The article page renders `{article.profession}` as
a badge, and `FollowPrompt` sends that same string as the follow value. The
taxonomy lives in the `Profession` table, which is admin-managed runtime data —
it is not seeded in the repo, so I could not confirm the electrician slug.
`articles.json` currently uses `electrician`; check
`/admin/insights/professions` and adjust. Whatever you choose, readers will see
the raw string ("electrician") on a Dutch page. Not a blocker; worth a label
lookup later.

**`methodology` never reaches the page for these articles.**
`TransparencyBox` renders its labelled rows — including `Methodiek` — only in
the `!isEditorial` branch. For `dataClass: "EDITORIAL"`, which is both of these
articles, it renders only "Dit is redactionele analyse — er worden geen
datclaims gedaan." The `methodology` field is stored and returned by the API
but **never displayed**. That defeats the standard's documented stopgap
(§7.3, "put reviewer and check date in the methodology text block"), and it is
why S4's method sentence now points at the in-body section instead.

This is a real bug worth a ticket: either render `methodology` for EDITORIAL
too, or drop the field from the editorial workflow so nobody relies on it.
Note also that `lastUpdatedAt` is `@updatedAt`, so it bumps on every save —
the standard's "date inflation" concern is live until `dateModified` is
separated out.

## 8. Not done, deliberately

- No article published, scheduled or written to any database.
- No migration, no schema change, no new route. `/methodology` and
  `/authors/[slug]` are proposed in the plan but are new public routes and need
  URL-architecture sign-off before I build them.
- No EN twin: these are `.nl` only, self-canonical, no hreflang.
- The stale `content/verified-electrician-rotterdam` branch was **not** merged.
  It predates the retention-digest work on `main` and its diff would revert
  ~8,000 lines of code. Only `docs/growth/**` and
  `scripts/render-content-preview.py` were carried across.
