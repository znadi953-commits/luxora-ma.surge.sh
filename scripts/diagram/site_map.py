#!/usr/bin/env python3
"""The diagram of the site: one page, drawn as a real map.

Not a screenshot of /understand — this reads the site's own source of truth
(src/nav/sitemap.ts, one list of every page) and the proxy's list of pages a stranger may open,
then draws:

  · the six groups by what a person wants to DO, in the order the nav uses them
  · every page in its group, coloured by who can open it: open without an account, behind the
    sign-in, or the owner alone
  · the numbers the live crawler measured the same day (pages, links, words, external hosts, forms,
    the framework, what is missing)

Self-contained SVG: no font, no external file, no script. It opens in any browser and in the
preview pane.

  python3 scripts/diagram/site_map.py --out reports/site-map.svg
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

SECTIONS = [
    ("workspace", "Your desk", "where you are, what you made, what it cost", "#7c9cff"),
    ("make", "Make", "text, pictures, video, voice, code", "#ff2e88"),
    ("grow", "Grow", "clients, posts, search, security", "#ffb03a"),
    ("learn", "Learn", "a path, a lesson, a source, the skill", "#3fd8c8"),
    ("live", "Live & data", "what is happening now, what the machine knows", "#a67cff"),
    ("small", "Small print", "the app, the rules, the help", "#8e93a8"),
]

PUBLIC_COLOR = "#5ff0ff"
SIGNIN_COLOR = "#9a7bd0"
OWNER_COLOR = "#ff2e88"


def read_sitemap() -> list[dict]:
    source = (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8")
    rows = []
    for href, label, desc, section, rest in re.findall(
        r'\{\s*href:\s*"([^"]+)",\s*label:\s*"([^"]+)",\s*desc:\s*"([^"]*)"[^}]*?section:\s*"([^"]+)"([^}]*)\}',
        source,
    ):
        rows.append(
            {
                "href": href,
                "label": label,
                "desc": desc,
                "section": section,
                "admin": "admin: true" in rest,
                "prime": "prime: true" in rest,
            }
        )
    return rows


def read_public() -> set[str]:
    source = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
    block = re.search(r"const PUBLIC_PAGES = new Set\(\[(.*?)\]\);", source, re.S)
    return set(re.findall(r'"([^"]+)"', block.group(1))) if block else set()


def esc(text: str) -> str:
    return (
        text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    )


def build(places: list[dict], public: set[str], crawl: dict | None) -> str:
    width, height = 1840, 1210
    col_w = 268
    gap = 20
    left = 44
    top = 300
    out: list[str] = []
    add = out.append

    def access(place: dict) -> str:
        if place["admin"]:
            return "owner"
        return "open" if place["href"] in public else "signin"

    counts = {"open": 0, "signin": 0, "owner": 0}
    for place in places:
        counts[access(place)] += 1

    add(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}" '
        f'font-family="ui-sans-serif, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif">'
    )
    add("<defs>")
    add(
        '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#0a0612"/><stop offset="0.55" stop-color="#080512"/><stop offset="1" stop-color="#0b0714"/>'
        "</linearGradient>"
    )
    add(
        '<radialGradient id="halo" cx="0.5" cy="0.5" r="0.5">'
        '<stop offset="0" stop-color="#ff2e88" stop-opacity="0.5"/><stop offset="0.6" stop-color="#7a1350" stop-opacity="0.16"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0"/></radialGradient>'
    )
    add('<filter id="soft"><feGaussianBlur stdDeviation="10"/></filter>')
    add(
        '<pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse">'
        '<rect width="4" height="4" fill="none"/><rect width="4" height="1" fill="#ffffff" opacity="0.03"/></pattern>'
    )
    add("</defs>")

    add(f'<rect width="{width}" height="{height}" fill="url(#bg)"/>')
    add(f'<rect width="{width}" height="{height}" fill="url(#scan)"/>')
    add(f'<ellipse cx="{width/2}" cy="150" rx="620" ry="240" fill="url(#halo)" filter="url(#soft)"/>')

    # ── title ────────────────────────────────────────────────────────────
    add(f'<text x="{left}" y="66" fill="#ff2e88" font-size="13" letter-spacing="6">ZIN · SITE MAP</text>')
    add(
        f'<text x="{left}" y="116" fill="#f4ecff" font-size="40" font-weight="800" letter-spacing="-0.5">'
        "luxora-studio-blush.vercel.app</text>"
    )
    add(
        f'<text x="{left}" y="148" fill="#b7a6c9" font-size="15">'
        f"{len(places)} pages · {len(SECTIONS)} groups · {counts['open']} open without an account · "
        f"{counts['signin']} behind the sign-in · {counts['owner']} owner-only</text>"
    )
    add(
        f'<text x="{width-left}" y="70" fill="#7d6f90" font-size="12" letter-spacing="3" text-anchor="end">DRAWN '
        f'{dt.date.today().isoformat()}</text>'
    )
    add(
        f'<text x="{width-left}" y="94" fill="#7d6f90" font-size="12" text-anchor="end">'
        "from src/nav/sitemap.ts (one list) + src/proxy.ts (who may open what)</text>"
    )

    # ── legend ───────────────────────────────────────────────────────────
    lx = left
    for colour, label in [
        (PUBLIC_COLOR, "opens without an account"),
        (SIGNIN_COLOR, "asks you to sign in"),
        (OWNER_COLOR, "the owner only"),
    ]:
        add(f'<circle cx="{lx}" cy="196" r="5.5" fill="{colour}"/>')
        add(f'<text x="{lx+14}" y="200" fill="#b7a6c9" font-size="13">{label}</text>')
        lx += 14 + 8 * len(label) + 34
    add(f'<text x="{lx}" y="200" fill="#5b5169" font-size="12">★ = in the top bar</text>')

    # ── the hub ──────────────────────────────────────────────────────────
    hub_x, hub_y = width / 2, 250
    add(f'<circle cx="{hub_x}" cy="{hub_y}" r="46" fill="none" stroke="#ff2e88" stroke-opacity="0.55"/>')
    add(f'<circle cx="{hub_x}" cy="{hub_y}" r="30" fill="#170a1c" stroke="#ff2e88"/>')
    add(
        f'<text x="{hub_x}" y="{hub_y+6}" fill="#ff2e88" font-size="17" font-weight="800" '
        f'text-anchor="middle" letter-spacing="2">ZIN</text>'
    )

    # ── columns ──────────────────────────────────────────────────────────
    for index, (sid, label, note, colour) in enumerate(SECTIONS):
        rows = [p for p in places if p["section"] == sid]
        x = left + index * (col_w + gap)
        body_h = 58 + len(rows) * 33 + 12
        cx = x + col_w / 2

        # the spoke from the hub
        add(
            f'<path d="M {hub_x} {hub_y+46} C {hub_x} {hub_y+150}, {cx} {top-90}, {cx} {top-16}" '
            f'fill="none" stroke="{colour}" stroke-opacity="0.42" stroke-width="1.4"/>'
        )
        add(
            f'<rect x="{x}" y="{top}" width="{col_w}" height="{body_h}" rx="12" fill="#ffffff" fill-opacity="0.028" '
            f'stroke="{colour}" stroke-opacity="0.32"/>'
        )
        add(f'<rect x="{x}" y="{top}" width="{col_w}" height="4" rx="2" fill="{colour}" fill-opacity="0.85"/>')
        add(f'<text x="{x+16}" y="{top+32}" fill="{colour}" font-size="16" font-weight="700">{esc(label)}</text>')
        add(
            f'<text x="{x+col_w-16}" y="{top+32}" fill="#7d6f90" font-size="12" text-anchor="end">'
            f"{len(rows)} pages</text>"
        )
        add(f'<text x="{x+16}" y="{top+48}" fill="#6d6480" font-size="10.5">{esc(note)}</text>')

        for row_index, place in enumerate(sorted(rows, key=lambda p: (p["href"] != "/home", p["href"]))):
            ry = top + 78 + row_index * 33
            kind = access(place)
            colour_dot = {"open": PUBLIC_COLOR, "signin": SIGNIN_COLOR, "owner": OWNER_COLOR}[kind]
            add(f'<circle cx="{x+22}" cy="{ry-4}" r="4.5" fill="{colour_dot}"/>')
            star = " ★" if place["prime"] else ""
            add(
                f'<text x="{x+36}" y="{ry}" fill="#e9e2f5" font-size="12.5" font-weight="600">'
                f'{esc(place["label"])}{star}</text>'
            )
            add(f'<text x="{x+36}" y="{ry+14}" fill="#6d6480" font-size="9.5">{esc(place["href"])}</text>')
            if kind == "owner":
                add(
                    f'<text x="{x+col_w-16}" y="{ry+4}" fill="{OWNER_COLOR}" font-size="9" '
                    f'text-anchor="end" letter-spacing="1">OWNER</text>'
                )

    # ── the live crawl strip ─────────────────────────────────────────────
    strip_y = 930
    add(
        f'<rect x="{left}" y="{strip_y}" width="{width-left*2}" height="200" rx="14" fill="#ffffff" '
        f'fill-opacity="0.03" stroke="#ff2e88" stroke-opacity="0.22"/>'
    )
    add(f'<text x="{left+22}" y="{strip_y+30}" fill="#ff2e88" font-size="11" letter-spacing="4">WHAT THE CRAWLER MEASURED — LIVE, TODAY</text>')

    if crawl:
        site = crawl["site"]
        stats = crawl["stats"]
        tiles = [
            ("pages read", f"{len(site['pages'])}"),
            ("links between them", f"{stats['edges']}"),
            ("words", f"{stats['lines']:,}"),
            ("external hosts", f"{stats['packages']}"),
            ("forms", f"{site['forms']}"),
            ("framework", ", ".join(site["tech"]) or "—"),
            ("missing basics", str(len(site["missing"]))),
        ]
        tx = left + 22
        for name, value in tiles:
            add(f'<text x="{tx}" y="{strip_y+78}" fill="#f4ecff" font-size="24" font-weight="800">{esc(value)}</text>')
            add(f'<text x="{tx}" y="{strip_y+98}" fill="#8d82a0" font-size="11">{esc(name)}</text>')
            tx += 190
        add(f'<text x="{left+22}" y="{strip_y+134}" fill="#8d82a0" font-size="11.5">the pages it read:</text>')
        px = left + 150
        for page in site["pages"][:12]:
            add(f'<text x="{px}" y="{strip_y+134}" fill="#5f9ecf" font-size="11.5" font-family="ui-monospace, Menlo, monospace">{esc(page["path"])}</text>')
            px += 12 + 6.6 * len(page["path"]) + 10
        hosts = ", ".join(row["host"] for row in site["external"][:9])
        add(f'<text x="{left+22}" y="{strip_y+160}" fill="#8d82a0" font-size="11.5">depends on:</text>')
        add(f'<text x="{left+120}" y="{strip_y+160}" fill="#b7a6c9" font-size="11.5">{esc(hosts)}…</text>')
        add(
            f'<text x="{left+22}" y="{strip_y+182}" fill="#6d6480" font-size="11">'
            f"the crawler reads {len(site['pages'])} pages of a site (its cap), so this strip is a sample of the "
            f"{len(places)} pages above — not the whole site.</text>"
        )
    add(
        f'<text x="{left}" y="{height-26}" fill="#4d455c" font-size="11">'
        "every page on this map is in one list in the code; a page that is not in it fails the site audit</text>"
    )
    add("</svg>")
    return "\n".join(out)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="reports/site-map.svg")
    parser.add_argument("--crawl", default="/tmp/graph.json", help="the /api/understand answer, for the live strip")
    args = parser.parse_args()

    places = read_sitemap()
    public = read_public()
    crawl = None
    try:
        raw = json.loads(Path(args.crawl).read_text(encoding="utf-8"))
        crawl = raw.get("graph") if isinstance(raw, dict) else None
    except FileNotFoundError:
        print(f"no crawl at {args.crawl}: drawing the map without the live strip")

    svg = build(places, public, crawl)
    out = ROOT / args.out
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(svg, encoding="utf-8")
    print(f"{out} — {len(places)} pages, {len(svg):,} bytes")


if __name__ == "__main__":
    main()
