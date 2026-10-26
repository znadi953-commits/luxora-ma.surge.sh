#!/usr/bin/env python3
"""The /learn page in a real browser, against the real deployment.

    python3 scripts/audit/audit_learn_browser.py
    python3 scripts/audit/audit_learn_browser.py --base http://127.0.0.1:3005 --shots /home/user/reports/shots
"""
import argparse
import json
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

results = []


def rec(name, ok, detail=""):
    results.append((name, bool(ok), str(detail)[:220]))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:200]) if detail else ""), flush=True)


def signup(base):
    body = json.dumps({"email": f"learn-ui-{int(time.time())}@zin-test.dev", "password": "test-pass-123", "name": "UI", "terms": True}).encode()
    request = urllib.request.Request(base + "/api/auth/signup", data=body, headers={"content-type": "application/json"})
    with urllib.request.urlopen(request, timeout=40) as answer:
        cookies = answer.headers.get_all("Set-Cookie") or []
    return "; ".join(item.split(";")[0] for item in cookies)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://luxora-studio-blush.vercel.app")
    parser.add_argument("--shots", default="")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    host = base.split("//")[1].split(":")[0]
    cookie = signup(base)
    jar = []
    for part in cookie.split(";"):
        if "=" in part:
            name, value = part.strip().split("=", 1)
            jar.append({"name": name, "value": value, "domain": host, "path": "/"})

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1280, "height": 1000})
        ctx.add_cookies(jar)
        page = ctx.new_page()
        errors, failed = [], []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not any(skip in m.text for skip in ("WebSocket", "hmr", "403", "hydrat")) else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        # a prefetch we abandon by navigating away is not a failure: only real errors count
        def on_failed(request):
            failure = (request.failure or "")
            if "ERR_ABORTED" in failure or "NS_BINDING_ABORTED" in failure:
                return
            if host in request.url:
                failed.append(f"{request.url} ({failure})")

        page.on("requestfailed", on_failed)

        page.goto(base + "/learn", wait_until="networkidle")
        rec("/learn opens for a signed-in user", page.locator("h1").first.is_visible(), page.locator("h1").first.inner_text()[:50])

        # a broad goal, typed and built
        page.fill(".zl-row input", "backend developer")
        page.get_by_role("button", name="Build my path").click()
        page.wait_for_selector(".zl-stage", timeout=90000)
        stages = page.locator(".zl-stage").count()
        steps = page.locator(".zl-stage li").count()
        rec("a typed goal builds a path", stages == 6 and steps >= 8, f"{stages} stages · {steps} steps")

        # every stage has at least one real link under it
        per_stage = [page.locator(".zl-stage").nth(index).locator("li a").count() for index in range(stages)]
        rec("no stage is empty", all(count >= 1 for count in per_stage), str(per_stage))

        # the numbers on screen agree with the steps on screen
        summary = page.locator(".zl-summary").inner_text()
        total_shown = page.locator(".zl-progress span").first.inner_text()
        rec("progress counter matches the steps", f"/{steps} done" in total_shown, total_shown)

        # clicking a real step opens the real site in a new tab
        with ctx.expect_page(timeout=45000) as new_page_info:
            page.locator(".zl-stage li a").first.click()
        opened = new_page_info.value
        opened.wait_for_load_state("domcontentloaded", timeout=45000)
        rec("a step really opens its page", opened.url.startswith("http"), opened.url[:70])
        opened.close()

        # ticking survives a reload, and the bar moves
        page.locator(".zl-tick").first.click()
        page.wait_for_timeout(250)
        bar = page.evaluate("document.querySelector('.zl-bar i').style.width")
        page.reload(wait_until="networkidle")
        page.wait_for_selector(".zl-stage", timeout=90000)
        still = page.locator('.zl-tick[data-on="true"]').count()
        rec("a tick survives a reload", still == 1, f"bar {bar} · {still} ticked after reload")

        # download produces a real markdown file with the links in it
        with page.expect_download(timeout=30000) as download_info:
            page.get_by_role("button", name="Download .md").click()
        download = download_info.value
        path = download.path()
        content = open(path, encoding="utf-8").read() if path else ""
        rec("download is a real checklist", "[ ]" in content and "https://" in content, f"{len(content)} chars · {download.suggested_filename}")

        # a niche goal shows the foundation layers, said out loud
        page.goto(base + "/learn?goal=n9ra%20blockchain", wait_until="networkidle")
        page.wait_for_selector(".zl-stage", timeout=90000)
        body = page.locator(".zl-stages").inner_text()
        rec("a niche goal fills every layer", "foundation" in body.lower(), "foundation layers shown" if "foundation" in body.lower() else "no foundation label")

        # a nonsense goal is honest
        page.goto(base + "/learn?goal=qwxzvbn", wait_until="networkidle")
        page.wait_for_selector(".zl-note, .zl-stage", timeout=90000)
        note = page.locator(".zl-note").inner_text() if page.locator(".zl-note").count() else ""
        rec("a nonsense goal says so", "matched" in note.lower(), note[:90].replace("\n", " ") or "no note")

        # phone, on the busiest state
        phone = browser.new_context(viewport={"width": 390, "height": 844})
        phone.add_cookies(jar)
        small = phone.new_page()
        small.goto(base + "/learn?goal=devops", wait_until="networkidle")
        small.wait_for_selector(".zl-stage", timeout=90000)
        fits = small.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        tap = small.locator(".zl-tick").first.bounding_box()
        rec("phone fits and the tick is tappable", fits and tap and tap["width"] >= 16, f"width {small.evaluate('document.documentElement.scrollWidth')} · tick {round(tap['width']) if tap else '?'}px")
        if args.shots:
            small.screenshot(path=f"{args.shots}/learn-prod-phone.png")

        rec("no console errors", not errors, "; ".join(errors[:2]))
        rec("no failed requests on our own host", not failed, "; ".join(failed[:2]))

        if args.shots:
            page.goto(base + "/learn?goal=n9ra%20blockchain", wait_until="networkidle")
            page.wait_for_selector(".zl-stage", timeout=90000)
            page.screenshot(path=f"{args.shots}/learn-foundation.png")
        browser.close()

    bad = [item for item in results if not item[1]]
    print(f"\nLEARN BROWSER {len(results)} · PASS {len(results)-len(bad)} · FAIL {len(bad)}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
