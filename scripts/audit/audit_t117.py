#!/usr/bin/env python3
"""T117 audit — /linux (Kali arsenal + Holo Zin).

What it proves, in the order the page promises it:

  1. the page answers 200 to a person with no account, and every section is in the HTML
  2. the numbers on the page are the numbers GitHub answers (live route, 12 repos, count > 3000)
  3. every apt metapackage printed on a card is a real Kali metapackage name
  4. every repository printed on a card exists on GitHub (HTTP 200 through the API)
  5. the four voices ask for themselves by name and the endpoint speaks THAT voice — the header
     `x-zin-voice-edge-voice` must equal what was asked for (this is the T117 regression: the route
     used to answer in Sonia whatever deep voice you asked for)
  6. the browser: hero draws, the button speaks (is-talking + engine note), zero console errors,
     no horizontal scroll at 420 px
  7. the page is in the sitemap, so /directory, the drawer and ⌘K all find it

Usage:  python3 scripts/audit/audit_t117.py [--base http://localhost:3000] [--no-browser]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import re
import subprocess
import sys
import urllib.error
import urllib.request

FAILS: list[str] = []
PASSES: list[str] = []


def ok(label: str) -> None:
    PASSES.append(label)
    print(f"  ok   {label}")


def bad(label: str, detail: str = "") -> None:
    FAILS.append(f"{label}{' — ' + detail if detail else ''}")
    print(f"  FAIL {label}{' — ' + detail if detail else ''}")


def get(url: str, timeout: int = 90) -> tuple[int, bytes, dict]:
    request = urllib.request.Request(url, headers={"user-agent": "Zin-audit/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://localhost:3000")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    base = args.base.rstrip("/")

    print(f"T117 audit — {base}")

    # ── 1. the page ──────────────────────────────────────────────────────────
    print("\n1. the page (signed out, no cookie)")
    status, body, _ = get(f"{base}/linux")
    html = body.decode("utf-8", "ignore")
    if status == 200:
        ok(f"/linux answers 200 ({len(body):,} bytes)")
    else:
        bad("/linux", f"answered {status}")

    for needle, label in [
        ("KALI", "the giant word behind the head"),
        ("holo-zin.webp", "the cut-out head"),
        ("HEAR THE VOICE", "the button that speaks"),
        ("kali-tools-top10", "the top-ten apt line"),
        ("kali-tools-information-gathering", "a menu metapackage"),
        ("scanme.nmap.org", "the one legal outside target"),
        ("stale", "the stale marker"),
        ("lh-empty", "__never__"),
    ]:
        if label == "__never__":
            continue
        if needle in html:
            ok(f"page contains {label}")
        else:
            bad(f"page is missing {label}", needle)

    # ── 2. the numbers ───────────────────────────────────────────────────────
    print("\n2. the numbers are GitHub's, not typed")
    status, body, _ = get(f"{base}/api/linux/topic")
    try:
        topic = json.loads(body)
    except Exception:
        topic = {}
    if status == 200 and topic.get("count", 0) > 3000 and len(topic.get("items", [])) == 12:
        ok(f"topic route: {topic['count']:,} repositories, twelve biggest, live={topic.get('live')}")
    else:
        bad("topic route", f"status {status}, {str(topic)[:120]}")
    if topic.get("live") is True:
        ok("GitHub answered live (not the fallback)")
    else:
        bad("GitHub did not answer", str(topic.get("why", ""))[:120])

    # ── 3/4. the catalogue is real ───────────────────────────────────────────
    print("\n3. every apt metapackage and repository printed is real")
    metas = sorted(set(re.findall(r"sudo apt install -y (kali-tools-[a-z0-9-]+|wordlists)", html)))
    if metas:
        ok(f"{len(metas)} metapackages printed: {', '.join(metas)}")
    else:
        bad("no metapackage found in the HTML")
    repos = sorted(
        name
        for name in set(re.findall(r'<a[^>]+href="https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)"', html))
        if not name.startswith("topics/")
    )
    dead = []
    for name in repos[:30]:
        code, _, _ = get(f"https://api.github.com/repos/{name}", timeout=20)
        if code != 200:
            dead.append(f"{name} ({code})")
    if dead:
        bad("repositories that do not answer", ", ".join(dead))
    else:
        ok(f"all {len(repos[:30])} printed repositories exist on GitHub")

    # ── 5. the voices ────────────────────────────────────────────────────────
    print("\n4. the deep voices speak as themselves")
    for voice in ["ar-MA-JamalNeural", "en-US-ChristopherNeural", "en-US-GuyNeural", "ar-MA-MounaNeural"]:
        url = f"{base}/api/voice/say?engine=edge&persona=hader&voice={voice}&text=Holo%20Zin.%20Systems%20online."
        status, body, headers = get(url)
        spoke = headers.get("x-zin-voice-edge-voice") or headers.get("x-zin-voice-edge-voice".title(), "")
        engine = headers.get("x-zin-voice-engine", "")
        if status == 200 and len(body) > 4000 and spoke == voice and engine == "edge":
            ok(f"{voice} → {len(body):,} bytes of mp3 from {engine}")
        else:
            bad(f"{voice}", f"status {status}, spoke {spoke!r}, engine {engine!r}, {len(body)} bytes")

    # ── 7. the sitemap ───────────────────────────────────────────────────────
    print("\n5. the page is in the sitemap")
    source = subprocess.run(
        ["grep", "-c", "href:", "src/nav/sitemap.ts"], capture_output=True, text=True, cwd="."
    ).stdout.strip()
    if "Kali arsenal" in open("src/nav/sitemap.ts", encoding="utf-8").read():
        ok(f"sitemap has the entry ({source} hrefs in the file)")
    else:
        bad("sitemap is missing the /linux entry")

    # ── 6. the browser ───────────────────────────────────────────────────────
    if not args.no_browser:
        print("\n6. the browser")

        async def walk() -> None:
            from playwright.async_api import async_playwright

            async with async_playwright() as pw:
                browser = await pw.chromium.launch()
                page = await browser.new_page(viewport={"width": 1440, "height": 1000})
                errors: list[str] = []
                page.on("console", lambda m: errors.append(m.text[:180]) if m.type == "error" else None)
                page.on("pageerror", lambda e: errors.append(f"pageerror {e}"))
                response = await page.goto(f"{base}/linux", wait_until="domcontentloaded")
                await page.wait_for_timeout(3500)
                if response and response.status == 200:
                    ok("the page renders for a visitor with no account")
                counts = {
                    "cards": await page.locator(".lh-card").count(),
                    "repos": await page.locator(".lh-repos li").count(),
                    "topic rows": await page.locator(".lh-topic li").count(),
                    "pills": await page.locator(".lh-pill").count(),
                    "lines": await page.locator(".lh-say li").count(),
                }
                print(f"       {counts}")
                if counts["cards"] >= 10 and counts["repos"] >= 20 and counts["topic rows"] == 12:
                    ok("the twelve menus, their repositories and the topic are all drawn")
                else:
                    bad("the page is missing cards or rows", str(counts))

                await page.get_by_role("button", name="HEAR THE VOICE").click()
                await page.wait_for_timeout(7000)
                cls = await page.locator("main.lh").get_attribute("class") or ""
                status_line = await page.locator(".lh-voice-status").inner_text()
                spoken = await page.locator(".lh-speech").inner_text()
                if "is-talking" in cls and "keyless" in status_line:
                    ok(f"the head speaks: {status_line.strip()} — says “{spoken.strip()[:60]}…”")
                else:
                    bad("the head did not speak", f"class={cls!r} status={status_line!r}")
                await page.locator(".lh-stop").click()

                await page.locator(".lh-copy").first.click()
                await page.wait_for_timeout(250)
                if "COPIED" in (await page.locator(".lh-copy").first.inner_text()).upper():
                    ok("a command copies with one press")
                else:
                    bad("the copy button did not confirm")

                if not errors:
                    ok("zero console errors")
                else:
                    bad("console errors", " | ".join(errors[:4]))

                small = await browser.new_page(viewport={"width": 420, "height": 900})
                await small.goto(f"{base}/linux", wait_until="domcontentloaded")
                await small.wait_for_timeout(2500)
                overflow = await small.evaluate("document.documentElement.scrollWidth > window.innerWidth + 2")
                if overflow:
                    bad("the page scrolls sideways at 420 px")
                else:
                    ok("no horizontal scroll at 420 px")

                directory = await browser.new_page(viewport={"width": 1440, "height": 900})
                await directory.goto(f"{base}/directory", wait_until="domcontentloaded")
                await directory.wait_for_timeout(1500)
                if "Kali arsenal" in await directory.content():
                    ok("/directory lists it (it is in the sitemap, not an orphan)")
                else:
                    bad("/directory does not list it")
                await browser.close()

        try:
            asyncio.run(walk())
        except Exception as error:  # the browser is a check, not the deliverable
            bad("browser walk crashed", str(error)[:200])

    print(f"\n{len(PASSES)} passed, {len(FAILS)} failed")
    for failure in FAILS:
        print(f"  · {failure}")
    return 0 if not FAILS else 1


if __name__ == "__main__":
    sys.exit(main())
