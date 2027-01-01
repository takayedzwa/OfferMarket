#!/usr/bin/env python3
"""Render the two Verified Market drafts to standalone HTML for local review.

Reads the markdown drafts in docs/growth/content/ and writes a small static
preview into docs/growth/content/preview/. No external assets, no CMS needed.
Mirrors the real article constraints: no tables, no inline links in the body.
"""
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "docs/growth/content"
OUT = CONTENT / "preview"

ARTICLES = [
    ("arbeidsmarkt-elektriciens-rotterdam.md", "arbeidsmarkt-elektriciens-rotterdam.html"),
    ("rechtsvermoeden-uurtarief-zzp-techniek.md", "rechtsvermoeden-uurtarief-zzp-techniek.html"),
]


def esc(s: str) -> str:
    return html.escape(s, quote=False)


def inline(s: str) -> str:
    s = esc(s)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", s)
    return s


def slugify(s: str) -> str:
    s = re.sub(r"<[^>]+>", "", s)
    s = s.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "sectie"


def blocks(text: str):
    return [b.strip() for b in re.split(r"\n\s*\n", text.strip()) if b.strip()]


def render_body(text: str):
    """Return (html, toc, lead). Skips the body's own H1."""
    out, toc, lead = [], [], None
    seen_h1 = False
    for b in blocks(text):
        lines = [l.strip() for l in b.splitlines() if l.strip()]
        if not lines:
            continue
        first = lines[0]
        if first.startswith("# ") and not seen_h1:
            seen_h1 = True
            continue
        if first.startswith("### "):
            out.append(f"<h3>{inline(first[4:])}</h3>")
        elif first.startswith("## "):
            raw = first[3:]
            hid = slugify(raw)
            toc.append((hid, re.sub(r"<[^>]+>", "", inline(raw))))
            out.append(f'<h2 id="{hid}">{inline(raw)}</h2>')
        elif first.startswith("# "):
            raw = first[2:]
            hid = slugify(raw)
            toc.append((hid, re.sub(r"<[^>]+>", "", inline(raw))))
            out.append(f'<h2 id="{hid}">{inline(raw)}</h2>')
        elif all(l.startswith("- ") for l in lines):
            items = "".join(f"<li>{inline(l[2:])}</li>" for l in lines)
            out.append(f"<ul>{items}</ul>")
        elif all(re.match(r"^\d+\.\s", l) for l in lines):
            items = "".join(
                f"<li>{inline(re.sub(r'^\d+\.\s', '', l))}</li>" for l in lines
            )
            out.append(f"<ol>{items}</ol>")
        else:
            paragraph = " ".join(lines)
            if lead is None:
                lead = inline(paragraph)
            else:
                out.append(f"<p>{inline(paragraph)}</p>")
    return "\n".join(out), toc, lead


def parse_front_matter(text: str) -> dict:
    head = text.split("## Body (NL)", 1)[0]
    meta = {}
    for line in head.splitlines():
        if line.startswith("- **") and ":** " in line:
            key = line[4 : line.index(":** ")]
            value = line[line.index(":** ") + 4 :]
            meta[key.split(" (")[0].strip()] = value
    return meta


def first_code(value: str, default: str = "") -> str:
    m = re.search(r"`([^`]+)`", value or "")
    return m.group(1) if m else default


def parse_key_stats(value: str):
    codes = re.findall(r"`([^`]+)`", value or "")
    pairs = []
    for i in range(0, len(codes) - 1, 2):
        pairs.append((codes[i], codes[i + 1]))
    return pairs


def parse_article(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    meta = parse_front_matter(text)

    body_raw = text.split("## Body (NL)", 1)[1]
    body_raw = body_raw.split("\n## Methodologie", 1)[0]
    body_raw = re.sub(r"^\s*---\s*", "", body_raw, count=1)

    # Bronnen and Wijzigingen render as structured boxes below; keep the
    # editorial closing sections in the body flow.
    body_main = body_raw.split("\n## Bronnen", 1)[0]
    closing = ""
    if "\n## Volgende stap" in body_raw:
        closing = "## Volgende stap" + body_raw.split("\n## Volgende stap", 1)[1]
        closing = re.sub(r"\s*---\s*$", "", closing)
    body_raw = body_main + ("\n\n" + closing if closing else "")

    h1 = re.search(r"^#\s+(.+)$", body_raw, re.M)
    title = h1.group(1).strip() if h1 else first_code(meta.get("title", ""))

    meth_raw = text.split("## Methodologie", 1)[1]
    meth_raw = meth_raw.split("\n---", 1)[0]
    meth_raw = re.sub(r"^\s*\([^)]*\)\s*", "", meth_raw, count=1)
    methodology = " ".join(
        l.strip() for l in meth_raw.splitlines() if l.strip() and l.strip() != "---"
    )

    src_raw = text.split("\n## Bronnen", 1)[1].split("\n## ", 1)[0]
    sources = [
        re.sub(r"^\d+\.\s*", "", l.strip())
        for l in src_raw.splitlines()
        if re.match(r"^\d+\.\s", l.strip())
    ]

    chg_raw = text.split("\n## Wijzigingen", 1)[1].split("\n## ", 1)[0]
    changelog = [
        l.strip()[2:] for l in chg_raw.splitlines() if l.strip().startswith("- ")
    ]

    body_html, toc, lead = render_body(body_raw)

    reviewer = first_code(meta.get("reviewerName / reviewerUrl / lastReviewedAt", ""))
    date_m = re.search(r"(\d{4}-\d{2}-\d{2})", meta.get("reviewerName / reviewerUrl / lastReviewedAt", ""))
    reviewed = date_m.group(1) if date_m else ""

    status_raw = meta.get("status", "")
    status = "DRAFT" if status_raw.strip().upper().startswith("DRAFT") else first_code(status_raw)

    return {
        "title": title,
        "seo_title": first_code(meta.get("seoTitle", "")),
        "meta_description": first_code(meta.get("metaDescription", "")),
        "category": first_code(meta.get("category", "")),
        "data_class": first_code(meta.get("dataClass", "")),
        "author": first_code(meta.get("authorName", "")) or "Offermarket Redactie",
        "reviewer": reviewer,
        "reviewed": reviewed,
        "publish": first_code(meta.get("publishAt", "")),
        "status": status,
        "stats": parse_key_stats(meta.get("keyStats", "")),
        "body": body_html,
        "toc": toc,
        "lead": lead or "",
        "methodology": methodology,
        "sources": sources,
        "changelog": changelog,
        "slug": first_code(meta.get("slug", "")) or path.stem,
    }


CSS = """
:root{--bg:#ffffff;--fg:#111827;--body:#374151;--muted:#6b7280;--line:#e5e7eb;--card:#ffffff;--soft:#f9fafb;--accent:#1d4ed8;--warnfg:#92400e;--warnbg:#fffbeb;--warnline:#fcd34d}
@media (prefers-color-scheme: dark){:root{--bg:#0b1020;--fg:#f3f4f6;--body:#d1d5db;--muted:#9ca3af;--line:#1f2937;--card:#111827;--soft:#0f172a;--accent:#93c5fd;--warnfg:#fcd34d;--warnbg:#1c1917;--warnline:#78350f}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--body);font:16px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.wrap{max-width:820px;margin:0 auto;padding:28px 20px 72px}
.top{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:28px;font-size:13px}
.top a{color:var(--accent);text-decoration:none}
.banner{border:1px solid var(--warnline);background:var(--warnbg);color:var(--warnfg);border-radius:10px;padding:12px 14px;font-size:13px;margin-bottom:22px}
.banner strong{letter-spacing:.02em}
h1{color:var(--fg);font-size:clamp(1.7rem,4vw,2.4rem);line-height:1.2;margin:0 0 14px;letter-spacing:-.01em}
.meta{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;color:var(--muted);font-size:13px;margin-bottom:18px}
.badge{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:2px 9px;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--body);background:var(--soft)}
.badge.draft{border-color:var(--warnline);color:var(--warnfg);background:var(--warnbg)}
.lead{font-size:1.14rem;color:var(--fg);margin:0 0 26px;line-height:1.65}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin:0 0 28px}
.stat{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:14px}
.stat b{display:block;color:var(--fg);font-size:1.25rem;line-height:1.3;margin-bottom:4px}
.stat span{font-size:12px;color:var(--muted)}
.toc{border:1px solid var(--line);border-radius:12px;background:var(--soft);padding:14px 18px;margin:0 0 30px}
.toc p{margin:0 0 8px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.toc ol{margin:0;padding-left:20px}
.toc li{margin:3px 0;font-size:14px}
.toc a{color:var(--accent);text-decoration:none}
h2{color:var(--fg);font-size:1.35rem;line-height:1.3;margin:2.4rem 0 .8rem;scroll-margin-top:20px}
h3{color:var(--fg);font-size:1.08rem;margin:1.8rem 0 .6rem}
p{margin:0 0 1.05rem}
ul,ol{margin:0 0 1.2rem;padding-left:24px}
li{margin:.35rem 0}
code{background:var(--soft);border:1px solid var(--line);border-radius:5px;padding:1px 5px;font-size:.9em}
strong{color:var(--fg)}
.box{border:1px solid var(--line);border-radius:12px;background:var(--soft);padding:16px 18px;margin:30px 0}
.box h2{margin:0 0 10px;font-size:.95rem;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.box p{font-size:14px;margin:0 0 .7rem}
.box p:last-child{margin:0}
.sources{list-style:none;padding:0;margin:0;counter-reset:src}
.sources li{counter-increment:src;border:1px solid var(--line);border-radius:10px;background:var(--card);padding:12px 14px;margin:0 0 10px;font-size:14px}
.sources li::before{content:"[" counter(src) "] ";color:var(--muted);font-weight:600}
.changelog{font-size:13px;color:var(--muted)}
.foot{margin-top:40px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted);font-size:12px}
@media print{body{background:#fff}.top,.toc{display:none}.box{break-inside:avoid}}
"""


def page(a: dict) -> str:
    stats = "".join(
        f'<div class="stat"><b>{esc(v)}</b><span>{esc(l)}</span></div>'
        for v, l in a["stats"]
    )
    toc = ""
    if a["toc"]:
        items = "".join(f'<li><a href="#{h}">{esc(t)}</a></li>' for h, t in a["toc"])
        toc = f'<nav class="toc"><p>Inhoud</p><ol>{items}</ol></nav>'
    sources = ""
    if a["sources"]:
        lis = "".join(f"<li>{inline(s)}</li>" for s in a["sources"])
        sources = f'<div class="box"><h2>Bronnen</h2><ol class="sources">{lis}</ol></div>'
    changelog = ""
    if a["changelog"]:
        lis = "".join(f"<li>{inline(c)}</li>" for c in a["changelog"])
        changelog = f'<div class="box"><h2>Wijzigingen</h2><ul class="changelog">{lis}</ul></div>'
    reviewed = f" · nagekeken {esc(a['reviewed'])}" if a["reviewed"] else ""
    return f"""<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(a['title'])} — lokale preview</title>
<meta name="robots" content="noindex,nofollow">
<style>{CSS}</style>
</head>
<body>
<main class="wrap">
<div class="top"><a href="index.html">← preview-overzicht</a><span>Lokale preview · niet gepubliceerd</span></div>
<div class="banner"><strong>DRAFT.</strong> Gegenereerd uit de markdown-bron op 27 december 2026. Niet gepubliceerd en niet geïndexeerd. De body gebruikt geen tabellen of links, net als de CMS-renderer.</div>
<h1>{esc(a['title'])}</h1>
<div class="meta">
<span class="badge draft">{esc(a['status'] or 'DRAFT')}</span>
<span class="badge">{esc(a['category'])}</span>
<span class="badge">{esc(a['data_class'])}</span>
<span>Door {esc(a['author'])}{reviewed}</span>
<span>Publicatie: {esc(a['publish'])}</span>
</div>
<p class="lead">{a['lead']}</p>
<div class="stats">{stats}</div>
{toc}
{a['body']}
<div class="box"><h2>Methodologie</h2><p>{inline(a['methodology'])}</p></div>
{sources}
{changelog}
<div class="foot">Previewbestand, gegenereerd uit <code>docs/growth/content/{esc(a['slug'])}.md</code>. De echte pagina rendert bronnen, methodiek en datumperiodes uit de CMS-velden; deze preview bootst die opbouw na.</div>
</main>
</body>
</html>
"""


INDEX = """<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Verified Market — previews</title>
<meta name="robots" content="noindex,nofollow">
<style>{css}
.cards{{display:grid;gap:16px;margin-top:24px}}
.card{{display:block;border:1px solid var(--line);border-radius:14px;background:var(--card);padding:20px;text-decoration:none;color:inherit}}
.card:hover{{border-color:var(--accent)}}
.card h2{{margin:0 0 8px;font-size:1.15rem;color:var(--fg)}}
.card p{{margin:0 0 10px;font-size:14px;color:var(--body)}}
.card .meta{{margin:0}}
</style>
</head>
<body>
<main class="wrap">
<div class="banner"><strong>LOKALE PREVIEW.</strong> Twee concepten uit de Verified Market-reeks. Niets hiervan is gepubliceerd.</div>
<h1>Verified Market — previews</h1>
<p class="lead">Klik een artikel open. Elk bestand is zelfstandig: geen server, geen CMS, geen externe bestanden.</p>
<div class="cards">
{cards}
</div>
<div class="foot">Gegenereerd op 27 december 2026 uit <code>docs/growth/content/</code>. Zie ook het contentplan en de verificatiestandaard in <code>docs/growth/</code>.</div>
</main>
</body>
</html>
"""


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    rendered = []
    for src_name, out_name in ARTICLES:
        src = CONTENT / src_name
        if not src.exists():
            print(f"missing: {src}", file=sys.stderr)
            return 1
        a = parse_article(src)
        (OUT / out_name).write_text(page(a), encoding="utf-8")
        rendered.append((out_name, a))
        print(f"wrote {OUT / out_name} ({len(a['sources'])} sources, {len(a['toc'])} sections)")

    cards = "".join(
        f'<a class="card" href="{esc(name)}"><h2>{esc(a["title"])}</h2>'
        f'<p>{esc(a["meta_description"])}</p>'
        f'<div class="meta"><span class="badge draft">{esc(a["status"] or "DRAFT")}</span> '
        f'<span class="badge">{esc(a["category"])}</span> '
        f'<span>Publicatie {esc(a["publish"])} · nagekeken {esc(a["reviewed"])}</span></div></a>'
        for name, a in rendered
    )
    (OUT / "index.html").write_text(INDEX.format(css=CSS, cards=cards), encoding="utf-8")
    print(f"wrote {OUT / 'index.html'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
