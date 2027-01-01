#!/usr/bin/env python3
"""Publish the Verified Market articles to the OfferMarket insights CMS.

Two modes:

  python3 docs/growth/publish/publish.py                 # dry run (default)
  python3 docs/growth/publish/publish.py --apply         # actually write

The dry run performs every validation the API would reject, plus the
editorial preconditions from docs/growth/EDITORIAL_VERIFICATION_STANDARD.md
that the API does not know about. It touches no network.

--apply needs, in the environment:

  OM_API_URL     e.g. https://api.offermarket.eu/api/v1
  OM_ADMIN_TOKEN the admin user's accessToken (localStorage.accessToken
                 in the admin UI, logged in as an ADMIN user)

Only the sources and articles in sources.json / articles.json are touched.
Sources are matched on (name, url) so re-running is safe. Articles are
created when the slug is free and updated in place when it already exists.
Nothing is deleted.

Publishing is a separate, explicit step: --apply creates/updates the article
as DRAFT and only publishes it when --publish is also passed.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONTENT = HERE / "content"

# Limits copied from apps/api/src/modules/insights/dto/insight-article.dto.ts.
LIMITS = {
    "source.name": 200,
    "source.url": 500,
    "source.publisher": 200,
    "source.citation": 500,
    "source.notes": 2000,
    "article.title": 160,
    "article.seoTitle": 70,
    "article.metaDescription": 170,
    "article.summary_min": 10,
    "article.summary": 280,
    "article.methodology": 20000,
    "article.content_min": 20,
}

VALID_SOURCE_TYPES = {
    "CBS", "UWV", "RVO", "DUTCH_GOVERNMENT", "EUROSTAT",
    "EUROPEAN_COMMISSION", "INDUSTRY_REPORT", "ACADEMIC", "INTERNAL",
}
VALID_CATEGORIES = {"SALARY", "DEMAND", "EMPLOYER", "INDUSTRY", "CAREER"}
VALID_DATA_CLASSES = {"OFFERMARKT", "OFFICIAL", "THIRD_PARTY", "EDITORIAL"}


class Fail(Exception):
    pass


def load(name: str) -> dict:
    with open(HERE / name, encoding="utf-8") as fh:
        return json.load(fh)


def notes_for(source: dict) -> str:
    """Standard §7.4 stopgap: grade / checkedAt / quote live in `notes` as JSON."""
    payload = {
        "grade": source.get("grade"),
        "checkedAt": source.get("checkedAt"),
        "quote": source.get("quote"),
    }
    return json.dumps(payload, ensure_ascii=False)


def check_source(src: dict, blockers: list[str]) -> None:
    key = src.get("key", "<no key>")
    if not src.get("name"):
        blockers.append(f"{key}: ontbrekende name")
    elif len(src["name"]) > LIMITS["source.name"]:
        blockers.append(f"{key}: name > {LIMITS['source.name']} tekens")

    if not src.get("url"):
        blockers.append(f"{key}: geen URL — {src.get('blocker', 'URL vastleggen')}")
    elif len(src["url"]) > LIMITS["source.url"]:
        blockers.append(f"{key}: url > {LIMITS['source.url']} tekens")
    elif not src.get("urlVerified"):
        blockers.append(
            f"{key}: URL niet geopend/bevestigd — {src.get('blocker', 'bron openen en URL controleren')}"
        )

    if not src.get("publisher"):
        blockers.append(f"{key}: ontbrekende publisher")
    if src.get("sourceType") not in VALID_SOURCE_TYPES:
        blockers.append(f"{key}: ongeldige sourceType {src.get('sourceType')!r}")
    if src.get("citation") and len(src["citation"]) > LIMITS["source.citation"]:
        blockers.append(
            f"{key}: citation {len(src['citation'])} tekens > {LIMITS['source.citation']}"
        )
    if len(notes_for(src)) > LIMITS["source.notes"]:
        blockers.append(f"{key}: notes > {LIMITS['source.notes']} tekens")


def check_article(article: dict, by_key: dict, seen_content: set[int]) -> tuple[str, list[str]]:
    slug = article.get("slug", "<no slug>")
    blockers: list[str] = []

    if article.get("category") not in VALID_CATEGORIES:
        blockers.append(f"{slug}: ongeldige category {article.get('category')!r}")
    if article.get("dataClass") not in VALID_DATA_CLASSES:
        blockers.append(f"{slug}: ongeldige dataClass {article.get('dataClass')!r}")

    for field, limit_key in (
        ("title", "article.title"),
        ("seoTitle", "article.seoTitle"),
        ("metaDescription", "article.metaDescription"),
        ("methodology", "article.methodology"),
    ):
        value = article.get(field) or ""
        if len(value) > LIMITS[limit_key]:
            blockers.append(f"{slug}: {field} {len(value)} tekens > {LIMITS[limit_key]}")

    summary = article.get("summary") or ""
    if len(summary) < LIMITS["article.summary_min"] or len(summary) > LIMITS["article.summary"]:
        blockers.append(
            f"{slug}: summary {len(summary)} tekens, moet {LIMITS['article.summary_min']}–"
            f"{LIMITS['article.summary']} zijn"
        )

    content_path = CONTENT / Path(article.get("contentFile", "")).name
    if not content_path.exists():
        blockers.append(f"{slug}: contentbestand ontbreekt: {content_path}")
    else:
        content = content_path.read_text(encoding="utf-8")
        if len(content) < LIMITS["article.content_min"]:
            blockers.append(f"{slug}: content te kort")
        if content.lstrip().startswith("# "):
            blockers.append(
                f"{slug}: content begint met een H1 — de titel komt uit het title-veld, "
                "haal de H1 uit de body"
            )
        if "|" in content and "\n|" in content:
            blockers.append(f"{slug}: content bevat een tabel; de renderer ondersteunt die niet")
        seen_content.add(hash(content))
        if not article.get("sourceIds") and len(article.get("sourceKeys", [])) > 0:
            missing = [k for k in article["sourceKeys"] if k not in by_key]
            if missing:
                blockers.append(f"{slug}: onbekende sourceKeys {missing}")

    if not article.get("sourceKeys"):
        blockers.append(f"{slug}: geen bronnen gekoppeld")
    # Region is only expected where the article is region-scoped. A national
    # article (rechtsvermoeden) deliberately carries no region.
    if article.get("regionSlugHint") and not article.get("regionId"):
        blockers.append(
            f"{slug}: regionId leeg terwijl regionSlugHint="
            f"{article['regionSlugHint']!r} — haal de Region-id uit GET /regions"
        )

    return slug, blockers


def http(method: str, path: str, base: str, token: str, body: dict | None = None):
    url = f"{base.rstrip('/')}{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as err:
        detail = err.read().decode(errors="replace")
        raise Fail(f"{method} {path} → {err.code}: {detail[:500]}") from None


def apply_sources(sources: list[dict], base: str, token: str) -> dict[str, str]:
    """Create the sources that do not exist yet; return key → source id."""
    existing = http("GET", "/admin/insights/sources", base, token) or []
    by_pair = {(s["name"], s["url"]): s["id"] for s in existing}
    ids: dict[str, str] = {}
    for src in sources:
        pair = (src["name"], src["url"])
        if pair in by_pair:
            ids[src["key"]] = by_pair[pair]
            print(f"  = bron bestaat al: {src['name'][:60]}")
            continue
        payload = {
            "name": src["name"],
            "url": src["url"],
            "publisher": src["publisher"],
            "sourceType": src["sourceType"],
            "citation": src.get("citation") or None,
            "notes": notes_for(src),
        }
        if src.get("publicationDate"):
            payload["publicationDate"] = src["publicationDate"]
        if src.get("dataDate"):
            payload["dataDate"] = src["dataDate"]
        created = http("POST", "/admin/insights/sources", base, token, payload)
        ids[src["key"]] = created["id"]
        print(f"  + bron aangemaakt: {src['name'][:60]}")
    return ids


def apply_articles(articles: list[dict], source_ids: dict[str, str], base: str, token: str,
                   publish: bool) -> None:
    listing = http("GET", "/admin/insights/articles?limit=100", base, token) or {}
    items = listing.get("data", listing) if isinstance(listing, dict) else listing
    by_slug = {a["slug"]: a["id"] for a in items if isinstance(a, dict) and "slug" in a}

    for article in articles:
        slug = article["slug"]
        content = (CONTENT / Path(article["contentFile"]).name).read_text(encoding="utf-8")
        payload = {
            "title": article["title"],
            "slug": slug,
            "category": article["category"],
            "summary": article["summary"],
            "content": content,
            "dataClass": article["dataClass"],
            "methodology": article["methodology"],
            "keyStats": article["keyStats"],
            "seoTitle": article["seoTitle"],
            "metaDescription": article["metaDescription"],
            "authorName": article["authorName"],
            "dataPeriodStart": article["dataPeriodStart"],
            "dataPeriodEnd": article["dataPeriodEnd"],
            "sourceIds": [source_ids[k] for k in article["sourceKeys"]],
        }
        if article.get("profession"):
            payload["profession"] = article["profession"]
        if article.get("regionId"):
            payload["regionId"] = article["regionId"]

        if slug in by_slug:
            article_id = by_slug[slug]
            http("PATCH", f"/admin/insights/articles/{article_id}", base, token, payload)
            print(f"  ~ bijgewerkt: {slug}")
        else:
            created = http("POST", "/admin/insights/articles", base, token, payload)
            article_id = created["id"]
            print(f"  + aangemaakt: {slug}")

        if publish:
            http("POST", f"/admin/insights/articles/{article_id}/publish", base, token)
            print(f"  ★ gepubliceerd: {slug}")
        else:
            print(f"    (concept gelaten: {slug})")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="actually write to the CMS")
    parser.add_argument("--publish", action="store_true",
                        help="with --apply: publish after create/update")
    parser.add_argument("--slug", action="append", default=None,
                        help="only handle this article slug (repeatable). Sources are "
                             "narrowed to those the selected articles cite.")
    args = parser.parse_args()

    sources_doc = load("sources.json")
    articles_doc = load("articles.json")
    sources = sources_doc["sources"]
    articles = articles_doc["articles"]

    if args.slug:
        wanted = set(args.slug)
        unknown = wanted - {a["slug"] for a in articles}
        if unknown:
            print(f"Onbekende slug(s): {sorted(unknown)}", file=sys.stderr)
            return 2
        articles = [a for a in articles if a["slug"] in wanted]
        keep = {k for a in articles for k in a["sourceKeys"]}
        sources = [s for s in sources if s["key"] in keep]
        print(f"Gefilterd op: {', '.join(sorted(wanted))}")

    by_key = {s["key"]: s for s in sources}

    blockers: list[str] = []
    for src in sources:
        check_source(src, blockers)

    seen_content: set[int] = set()
    for article in articles:
        _, art_blockers = check_article(article, by_key, seen_content)
        blockers.extend(art_blockers)

    if not any(a.get("regionId") for a in articles):
        print(
            "Let op: geen enkel artikel heeft een regionId. Dat is alleen correct als "
            "alle artikelen nationale wetgeving zijn.",
            file=sys.stderr,
        )

    used = {k for a in articles for k in a["sourceKeys"]}
    unused = sorted(set(by_key) - used)
    if unused:
        blockers.append(f"bronnen niet gebruikt door een artikel: {unused}")

    if blockers:
        print("NIET KLAAR OM TE PUBLICEREN — blokkades:\n", file=sys.stderr)
        for item in blockers:
            print(f"  ✗ {item}", file=sys.stderr)
        print(f"\n{len(blockers)} blokkade(s). Droogloop gestopt.", file=sys.stderr)
        return 1

    print(f"Preflight OK: {len(sources)} bronnen, {len(articles)} artikelen.")
    for article in articles:
        content = (CONTENT / Path(article["contentFile"]).name).read_text(encoding="utf-8")
        print(f"  · {article['slug']}: {len(content)} tekens content, "
              f"{len(article['sourceKeys'])} bronnen, summary {len(article['summary'])} tekens")

    if not args.apply:
        print("\nDroogloop — er is niets geschreven. Gebruik --apply om te publiceren.")
        return 0

    base = os.environ.get("OM_API_URL")
    token = os.environ.get("OM_ADMIN_TOKEN")
    if not base or not token:
        print("OM_API_URL en OM_ADMIN_TOKEN zijn verplicht bij --apply.", file=sys.stderr)
        return 2

    try:
        print("\nBronnen:")
        source_ids = apply_sources(sources, base, token)
        print("\nArtikelen:")
        apply_articles(articles, source_ids, base, token, args.publish)
    except Fail as err:
        print(f"\nMislukt: {err}", file=sys.stderr)
        return 3

    print("\nKlaar.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
