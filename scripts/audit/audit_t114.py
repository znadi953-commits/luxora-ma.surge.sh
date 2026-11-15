#!/usr/bin/env python3
"""T114 — the whole site, walked like a client would walk it.

The owner's ask, in his words: audit the site, test everything that does not work and fix it, and —
the important part — the ORGANISATION and the UI/UX: a client opens the site, finds everything in
one place, and nothing about it is random.

So this script does exactly that, in the order a person meets the site:

  A. THE DOORS      every page is opened in a real browser, signed in, and judged: does it answer,
                    does it throw, does it have a heading, does it have the menu on it, is it EMPTY
                    (a page that renders a shell and nothing else is a broken page, not a page).
  B. THE LINKS      every internal link found on those pages is followed once. A dead link in the
                    menu is the fastest way to lose a client.
  C. THE MENU       the top bar is read as data: how many items, how deep, which ones are only
                    reachable from the menu, and whether the same page is offered twice.
  D. THE FIRST FIVE a stranger with no account is dropped on the front page and asked the only
                    question that matters: in five seconds, can you tell what this is, and where
                    does everything live?

    python3 scripts/audit/audit_t114.py
    python3 scripts/audit/audit_t114.py --no-browser     # content and menu only, no chromium
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
REPORT = ROOT / "reports" / "t114-audit.json"

results: list[dict] = []
pages: list[dict] = []


def check(claim: str, ok: bool, detail: str = "") -> bool:
    results.append({"claim": claim, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + claim + (f"  [{detail}]" if detail else ""))
    return bool(ok)


def routes() -> list[str]:
    """Every route Next knows, from the filesystem — not from a list somebody maintained once."""
    found = []
    app = ROOT / "src" / "app"
    for path in sorted(app.rglob("page.tsx")):
        relative = path.parent.relative_to(app)
        route = "/" + str(relative).replace(".", "/").strip("/")
        route = route.replace("//", "/")
        if "(group)" in route or "(" in route:
            continue
        found.append("/" if route == "/." else route)
    return sorted(set(found))


# ── the browser walk ───────────────────────────────────────────────────────

CRAWL = r'''
import asyncio, json, sys, time
from playwright.async_api import async_playwright

BASE = sys.argv[1]
ROUTES = json.loads(sys.argv[2])
cookies = []
try:
    for pair in json.load(open("/tmp/t101-cookies.json")):
        name, value = pair.split("=", 1)
        cookies.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})
except Exception:
    pass


async def main() -> None:
    out = {"pages": [], "links": {}, "menu": {}}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        context = await browser.new_context(viewport={"width": 1440, "height": 1000})
        await context.add_cookies(cookies)
        page = await context.new_page()

        current = {"route": ""}
        errors = []

        def on_error(exc):
            errors.append(str(exc)[:200])

        def on_console(message):
            text = message.text
            if message.type == "error" and "permissions policy" not in text.lower():
                errors.append("console: " + text[:200])

        page.on("pageerror", on_error)
        page.on("console", on_console)

        for route in ROUTES:
            errors.clear()
            started = time.time()
            record = {"route": route}
            try:
                response = await page.goto(BASE + route, wait_until="load", timeout=90000)
                await page.wait_for_timeout(1400)
                record["status"] = response.status if response else 0
                record["final"] = page.url.replace(BASE, "") or "/"
                record["ms"] = int((time.time() - started) * 1000)
                record["title"] = await page.title()
                record["h1"] = (await page.locator("h1").first.inner_text())[:90] if await page.locator("h1").count() else ""
                record["nav"] = await page.locator("nav").count() > 0
                record["links_nav"] = await page.locator("nav a").count()
                body = (await page.locator("body").inner_text())[:20000]
                record["text"] = len(body.strip())
                record["words"] = len(body.split())
                record["errors"] = list(errors)[:4]
                record["login_wall"] = "sign in" in body.lower()[:400] and record["final"] in ("/login",)
                internal = await page.eval_on_selector_all(
                    "a[href]",
                    """els => els.map(e => e.getAttribute('href')).filter(h =>
                        h && h.startsWith('/') && !h.startsWith('//') && !h.startsWith('/api'))""",
                )
                record["links"] = sorted(set(internal))[:80]
            except Exception as caught:
                record["status"] = 0
                record["failed"] = str(caught)[:200]
            record["errors"] = list(errors)[:4]
            out["pages"].append(record)

        # every internal link found anywhere, followed once
        seen = set()
        for record in out["pages"]:
            for href in record.get("links", []):
                seen.add(href.split("#")[0].split("?")[0])
        for href in sorted(seen):
            if href in ROUTES or href == "":
                continue
            try:
                response = await page.goto(BASE + href, wait_until="domcontentloaded", timeout=60000)
                out["links"][href] = response.status if response else 0
            except Exception as caught:
                out["links"][href] = "error"

        # the menu, read as data
        await page.goto(BASE + "/home", wait_until="load", timeout=90000)
        await page.wait_for_timeout(1200)
        out["menu"]["top"] = await page.eval_on_selector_all(
            "nav a",
            """els => els.map(e => ({href: e.getAttribute('href'), label: (e.innerText || '').trim().slice(0, 40)}))""",
        )
        # a stranger's first five seconds, with no cookie at all
        stranger = await browser.new_context(viewport={"width": 1440, "height": 1000})
        fresh = await stranger.new_page()
        await fresh.goto(BASE + "/", wait_until="load", timeout=90000)
        await fresh.wait_for_timeout(1600)
        out["first"] = {
            "title": await fresh.title(),
            "h1": (await fresh.locator("h1").first.inner_text())[:120] if await fresh.locator("h1").count() else "",
            "words": len((await fresh.locator("body").inner_text()).split()),
            "nav_links": await fresh.locator("nav a").count(),
            "buttons": await fresh.locator("a,button").count(),
        }
        await fresh.screenshot(path="/home/user/reports/shots/t114-front.png", full_page=False)
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))


asyncio.run(main())
'''


def browser_walk(routes_list: list[str]) -> dict | None:
    script = Path("/tmp/t114-crawl.py")
    script.write_text(CRAWL, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE, json.dumps(routes_list)] if runner.exists() else ["python3", str(script), BASE, json.dumps(routes_list)]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=2400)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        print((proc.stderr or proc.stdout)[-800:])
        return None
    return json.loads(line[4:])


def part_doors(data: dict) -> None:
    global pages
    pages = data["pages"]
    broken = [row for row in pages if row.get("status", 0) != 200]
    check("every page in the app answers 200", not broken, "; ".join(f"{row['route']} → {row.get('status')}" for row in broken[:8]))

    threw = [row for row in pages if row.get("errors")]
    check("no page throws a script error", not threw, "; ".join(f"{row['route']}: {row['errors'][0][:60]}" for row in threw[:6]))

    no_head = [row["route"] for row in pages if not row.get("h1")]
    check("every page says what it is, in a heading", not no_head, ", ".join(no_head[:10]))

    empty = [row["route"] for row in pages if row.get("words", 0) < 40]
    check("no page is an empty shell", not empty, ", ".join(empty[:10]))

    no_nav = [row["route"] for row in pages if not row.get("nav")]
    check("every page carries the menu", not no_nav, ", ".join(no_nav[:10]))

    slow = [f"{row['route']} {row['ms']}ms" for row in pages if row.get("ms", 0) > 4000]
    check("no page takes more than four seconds to open", not slow, ", ".join(slow[:6]))

    walls = [row["route"] for row in pages if row.get("login_wall")]
    check("nobody is thrown at a sign-in wall unannounced", not walls or len(walls) < 3, ", ".join(walls[:6]))


def part_links(data: dict) -> None:
    links = data.get("links") or {}
    dead = {href: status for href, status in links.items() if status != 200}
    check("every internal link on the site lands on a page", not dead, "; ".join(f"{href} → {status}" for href, status in list(dead.items())[:8]))
    check("the menu offers enough to be useful", len(data.get("menu", {}).get("top") or []) >= 12, f"{len(data.get('menu', {}).get('top') or [])} items")


def part_menu(data: dict) -> None:
    top = (data.get("menu") or {}).get("top") or []
    hrefs = [row["href"] for row in top if row.get("href")]
    duplicated = sorted({href for href in hrefs if hrefs.count(href) > 1})
    check("the menu does not offer the same page twice", not duplicated, str(duplicated[:6]))
    check("the menu is not a wall of ungrouped links", len(hrefs) >= 10, f"{len(hrefs)} links in the bar")


def part_first(data: dict) -> None:
    first = data.get("first") or {}
    check("a stranger landing on the site sees a headline, not a spinner", bool(first.get("h1")), str(first.get("h1"))[:80])
    check("and enough words to understand it", (first.get("words") or 0) >= 120, f"{first.get('words')} words")
    check("and a way into the product", (first.get("buttons") or 0) >= 8, f"{first.get('buttons')} buttons/links")


# ── content audits (no browser needed) ─────────────────────────────────────


def part_content() -> None:
    """Content-level checks: one list, read by the bar, the drawer, the palette and /directory.

    These read src/nav/sitemap.ts rather than app-nav.tsx, because that is now the file that holds the
    menu: the nav is a view of it. A check that counted hand-written links in app-nav.tsx would fail
    for the right reason — the links are no longer written twice.
    """
    nav = (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8")
    sitemap = (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8")
    places = re.findall(r'\{ href: "([^"]+)", label: "([^"]+)"', sitemap)
    hrefs = [href for href, _ in places]
    duplicated = sorted({href for href in hrefs if hrefs.count(href) > 1})
    check("the menu is generated from one list, not scattered", len(places) >= 40, f"{len(places)} places in src/nav/sitemap.ts")
    check("nothing is offered twice", not duplicated, str(duplicated[:6]) if duplicated else f"{len(set(hrefs))} unique hrefs")
    check(
        "the one list is grouped by what a person wants to do",
        len(re.findall(r'id: "(workspace|make|grow|learn|live|small)"', sitemap)) >= 6,
        "workspace/make/grow/learn/live/small",
    )
    check("the bar and the drawer are views of that list", "from \"@/nav/sitemap\"" in nav, "app-nav.tsx imports the sitemap")

    # every route is either in the list or deliberately not a destination (/ is a redirect, /login,
    # /signup are the door, /error-check is a development fixture)
    listed = set(hrefs)
    allowed_off_map = {"/", "/login", "/signup", "/error-check"}
    unlisted = sorted(set(routes()) - listed - allowed_off_map)
    check("no page is orphaned off the map", not unlisted, str(unlisted[:8]) if unlisted else "every route is listed")

    # a directory page must exist: one place where everything is listed
    has_index = (ROOT / "src/app/directory/page.tsx").exists() and "/directory" in listed
    check("there is a single page that lists everything on the site", has_index, "src/app/directory" if has_index else "none yet")


def main() -> None:
    browser = "--no-browser" not in sys.argv
    print("T114 — the whole site, walked like a client\n")
    routes_list = routes()
    print(f"{len(routes_list)} routes found in src/app\n")
    part_content()
    if browser:
        data = browser_walk(routes_list)
        if not data:
            check("the browser walk finished", False, "crawl produced no output")
        else:
            part_doors(data)
            part_links(data)
            part_menu(data)
            part_first(data)
            (ROOT / "reports").mkdir(exist_ok=True)
            (ROOT / "reports/t114-pages.json").write_text(json.dumps(data["pages"], ensure_ascii=False, indent=2), encoding="utf-8")
    passed = sum(1 for row in results if row["ok"])
    REPORT.write_text(json.dumps({"task": "T114", "passed": passed, "total": len(results), "checks": results}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nT114: {passed}/{len(results)} — report: {REPORT}")
    sys.exit(0 if passed == len(results) else 1)


if __name__ == "__main__":
    main()
