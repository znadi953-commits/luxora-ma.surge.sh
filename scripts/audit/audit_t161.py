#!/usr/bin/env python3
"""T161 — mocha's idea, inside /montage: the edit is tested where the clips are.

What it checks:
  1. the library: the runner and the suite are in the tree, `mocha` is NOT a dependency, and the
     page says where the idea comes from
  2. /montage draws section 5, and the suite runs by itself as soon as a clip lands (the visitor does
     not have to know to press a button)
  3. the case that measures — "opens every clip the browser is given" — passes on a real MP4, so the
     decode really happened and was not skipped
  4. "Show me a failure" turns the panel red on purpose, and the four failures are the four real
     mistakes that were planted in the copy, each with a message that says what to do
  5. the runner's own five cases pass (a case that throws, one that hangs, one with no body, hooks)
  6. "Copy the report" puts a JSON report on the clipboard
  7. the layout holds at 390 px, and no page error on the way

Usage:
    python3 scripts/audit/audit_t161.py [base_url]
"""

from __future__ import annotations

import json
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
IMAGE = ROOT / "reports/shots/.audit-clip.png"
VIDEO = ROOT / "public/samples/clip-index-first.mp4"

ok = 0
failed = 0
skipped = 0


def check(name: str, good: bool, detail: str = "") -> bool:
    global ok, failed
    if good:
        ok += 1
        print(f"  ok    {name}{f'  [{detail}]' if detail else ''}")
    else:
        failed += 1
        print(f"  FAIL  {name}{f'  [{detail}]' if detail else ''}")
    return good


def skip(name: str, why: str) -> None:
    global skipped
    skipped += 1
    print(f"  skip  {name}  [{why}]")


def section(title: str) -> None:
    print(f"\n{title}")


def signup(base: str, email: str, password: str) -> tuple[str, str] | None:
    body = json.dumps({"email": email, "password": password, "name": "T161 audit", "terms": True}).encode()
    for path, payload in (("/api/auth/signup", body), ("/api/auth/signin", json.dumps({"email": email, "password": password}).encode())):
        request = urllib.request.Request(base.rstrip("/") + path, data=payload, headers={"content-type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                cookies = response.headers.get_all("set-cookie") or []
        except Exception:
            continue
        for cookie in cookies:
            match = re.match(r"(\w+)=([^;]+)", cookie)
            if match and "session" in match.group(1):
                return match.group(1), match.group(2)
    return None


def summary(page) -> dict:
    """reads mocha's last line: `16 passing · 4 failing · 1 pending (140ms)`"""
    text = page.locator(".msq-sum").inner_text()
    numbers = {name: int(value) for value, name in re.findall(r"(\d+) (passing|failing|pending)", text)}
    return {**numbers, "line": text}


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    base = args[0] if args else "http://127.0.0.1:3100"
    print(f"T161 · {base}")

    section("the library")
    runner = ROOT / "src/montage-check/runner.ts"
    suite = ROOT / "src/montage-check/suite.ts"
    panel = ROOT / "src/montage-ui/montage-suite.tsx"
    check("the runner is in the tree", runner.exists())
    check("the suite is in the tree", suite.exists())
    check("the panel is in the tree", panel.exists())
    runner_text = runner.read_text() if runner.exists() else ""
    for word in ("describe", "beforeEach", "afterEach", "Timeout of", "TimeoutError"):
        check(f"the runner really implements {word}", word in runner_text)
    package = json.loads((ROOT / "package.json").read_text())
    check("mocha itself is not a dependency (a Node tool does not run in a tab)", "mocha" not in package.get("dependencies", {}))
    suite_text = suite.read_text() if suite.exists() else ""
    check("the case that opens the media is there", "probeClip" in suite_text and "lumaOf" in suite_text)
    client = (ROOT / "src/montage-ui/montage-client.tsx").read_text()
    check("the editor mounts the panel", "MontageSuite" in client)
    css = (ROOT / "src/montage-ui/montage.css").read_text()
    check("the reporter has its own styles", ".msq-console" in css and ".msq-line--failed" in css)

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("playwright is not installed: pip install playwright && python3 -m playwright install chromium")
        return 2

    with sync_playwright() as player:
        browser = player.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 1000})
        context.grant_permissions(["clipboard-read", "clipboard-write"])
        errors: list[str] = []
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)[:160]))

        account = signup(base, f"t161-{secrets.token_hex(4)}@zin.local", "Audit-2026-t161")
        if account:
            name, value = account
            host = re.sub(r"^https?://", "", base).split("/")[0].split(":")[0]
            context.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])

        section("/montage — the suite is on the page")
        response = page.goto(f"{base}/montage", wait_until="domcontentloaded", timeout=120000)
        if not account or "/login" in page.url:
            skip("/montage", "the editor is behind a sign-in wall and no account could be made")
        else:
            check("/montage answers 200 for a signed-in visitor", bool(response and response.status == 200), str(response.status if response else "?"))
            check("section 5 is the suite", "The suite — the edit, tested" in page.content())
            check("it credits mocha and says the runner is ours", "mochajs/mocha" in page.content() and "runner of our own" in page.content())
            check("the honest block is there", "They do not check the exported MP4" in page.content())
            check("nothing runs before there is a clip", page.locator(".msq-sum").count() == 0)

            section("the suite runs by itself on a real edit")
            files = [str(path) for path in (IMAGE, VIDEO) if path.exists()]
            if not files:
                skip("the media", "no fixture clip found")
            else:
                # let React hydrate before handing it a file: an input that exists but is not yet
                # wired swallows the change event, and the suite then has nothing to test
                page.wait_for_selector("input[type=file]", state="attached", timeout=60000)
                page.wait_for_timeout(2000)
                page.set_input_files("input[type=file]", files)
                page.wait_for_selector(".mt-clip", timeout=60000)
                page.wait_for_timeout(2500)
                page.locator(".msq").scroll_into_view_if_needed()
                page.wait_for_selector(".msq-sum", timeout=60000)
                page.wait_for_timeout(1200)
                first = summary(page)
                check("it ran without being asked", first.get("passing", 0) >= 10, first["line"])
                check("a sound edit has no failing case", first.get("failing") == 0, first["line"])
                titles = page.locator(".msq-title").all_inner_texts()
                for group in ("the timeline", "the picture", "the sound", "the subtitles", "the output", "the runner itself"):
                    check(f"the suite covers “{group}”", any(group in text for text in page.locator(".msq-suite").all_inner_texts()), group)
                opening = [line for line in page.locator(".msq-line").all_inner_texts() if "opens every clip" in line]
                check("the clip was really opened by the browser", bool(opening) and "✓" in opening[0], opening[0].replace("\n", " ") if opening else "missing")
                check("and its frame was read, not assumed", any("reads a frame that is not black" in text for text in titles))
                check("a cut past the end of its file is not flagged on a clean edit", all("past its end" not in t for t in [t for t in titles if "✗" in t]))

                section("the runner's own cases")
                runner_lines = [
                    line for line in page.locator(".msq-line").all_inner_texts()
                    if any(word in line for word in ("does not throw", "with its own words", "own timeout", "no body pending", "beforeEach"))
                ]
                check("the runner tests itself, five ways", len(runner_lines) == 5, f"{len(runner_lines)}")
                check("and all five pass", all("✓" in line for line in runner_lines), ", ".join(line.split('\n')[1] for line in runner_lines))

                section("show me a failure — the panel turns red on purpose")
                page.locator(".msq-danger").click()
                page.wait_for_timeout(1500)
                page.wait_for_function("() => document.querySelector('.msq-console')?.classList.contains('msq-console--broken')", timeout=60000)
                page.wait_for_timeout(3000)
                hurt = summary(page)
                check("the broken run reports failures", hurt.get("failing", 0) >= 3, hurt["line"])
                page_text = page.locator(".msq-console").inner_text()
                check("a cut past the end of its file is caught", "would freeze" in page_text or "past its end" in page_text)
                check("a subtitle outliving the picture is caught", "is over the limit of" in page_text)
                check("two cues on screen at once is caught", "still up until" in page_text)
                check("the failure names the file and the numbers", "clip-index" in page_text or ".png" in page_text)
                check("the header says the copy is broken on purpose", "a broken copy (on purpose)" in page_text)

                section("the report")
                page.locator(".rt-btn", has_text="Copy the report").click()
                page.wait_for_timeout(800)
                clipboard = page.evaluate("() => navigator.clipboard.readText()")
                try:
                    report = json.loads(clipboard)
                except Exception:
                    report = {}
                check("a JSON report lands on the clipboard", bool(report), f"{len(clipboard)} chars")
                check("with what it ran against", report.get("against") == "a broken copy of the edit", str(report.get("against")))
                check("with a state per case", isinstance(report.get("results"), list) and len(report.get("results", [])) >= 10, f"{len(report.get('results', []))} cases")
                check("and the failure message in it", any(item.get("message") for item in report.get("results", []) if item.get("state") == "failed"))

                section("the phone")
                phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
                if account:
                    name, value = account
                    host = re.sub(r"^https?://", "", base).split("/")[0].split(":")[0]
                    phone.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
                small = phone.new_page()
                small_errors: list[str] = []
                small.on("pageerror", lambda error: small_errors.append(str(error)[:160]))
                small.goto(f"{base}/montage", wait_until="domcontentloaded", timeout=120000)
                small.wait_for_selector("input[type=file]", state="attached", timeout=60000)
                small.wait_for_timeout(2000)
                small.set_input_files("input[type=file]", files)
                small.wait_for_selector(".mt-clip", timeout=60000)
                small.wait_for_timeout(2500)
                small.locator(".msq").scroll_into_view_if_needed()
                small.wait_for_selector(".msq-sum", timeout=60000)
                small.wait_for_timeout(800)
                width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
                check("the suite fits a phone", width <= view + 1, f"{width}/{view}")
                check("and it still ran there", summary(small).get("passing", 0) >= 10, summary(small)["line"])
                check("no page error on a phone", not small_errors, small_errors[0] if small_errors else "")

        check("no page error on the way", not errors, errors[0] if errors else "")
        browser.close()

    print(f"\nT161 · {base}")
    print(f"  {ok} ok · {failed} failed · {skipped} skipped")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
