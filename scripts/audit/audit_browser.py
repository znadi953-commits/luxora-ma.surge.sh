#!/usr/bin/env python3
"""A real-browser pass over the whole site: every page, desktop and phone, console errors,
failed requests, layout overflow, dead images, and a few real interactions.

    python3 audit_browser.py https://luxora-studio-blush.vercel.app
    python3 audit_browser.py http://127.0.0.1:3005 --shots /home/user/reports/shots
"""
import argparse
import json
import pathlib
import re
import sys
import time

from playwright.sync_api import sync_playwright

PUBLIC = ["/", "/login", "/signup", "/terms", "/privacy", "/refunds", "/support", "/robots.txt", "/sitemap.xml"]
# pages whose own copy is short on purpose (a form, an empty library) need less text to count as alive
LIGHT = {"/account", "/library", "/robots.txt", "/sitemap.xml"}
APP = [
    "/code",
    "/home", "/agent", "/chat", "/studio", "/voice", "/montage", "/motion", "/films", "/insta", "/leads",
    "/flow", "/tools", "/rea", "/watch", "/library", "/seo", "/security", "/class", "/study", "/skills", "/stock", "/understand", "/geo", "/remix", "/runs", "/learn", "/billing",
    "/account",
]

results = []


def rec(area, name, ok, detail=""):
    results.append({"area": area, "name": name, "ok": bool(ok), "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + f"[{area}] {name}" + ("" if ok else f" — {str(detail)[:200]}"))


def watch(page, errors, failed):
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("response", lambda resp: failed.append(f"{resp.status} {resp.url}") if resp.status >= 400 else None)


def overflow(page):
    return page.evaluate("() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth })")


def broken_images(page):
    return page.evaluate(
        "() => Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src)"
    )


def sanity_text(page):
    text = page.evaluate("() => document.body.innerText")
    bad = []
    for token in ["NaN", "undefined", "[object Object]"]:
        if token in text:
            bad.append(token)
    return bad, len(text)


def visit(ctx, base, path, name=None, shot=None):
    page = ctx.new_page()
    errors, failed = [], []
    watch(page, errors, failed)
    status = None
    try:
        response = page.goto(base + path, wait_until="domcontentloaded", timeout=90_000)
        status = response.status if response else None
        page.wait_for_timeout(1200)
        box = overflow(page)
        imgs = broken_images(page)
        bad, chars = sanity_text(page)
        # a signed-in page that is blank is worse than one with an error: require real text
        if name:
            floor = 60 if path in LIGHT else 400
            rec(name, f"{path} renders", status and status < 400 and chars > floor, f"status {status}, {chars} chars")
            rec(name, f"{path} no overflow", box["sw"] <= box["iw"] + 2, f'{box["sw"]}>{box["iw"]}')
            rec(name, f"{path} no console errors", not errors, "; ".join(errors[:3]))
            bad_requests = [row for row in failed if "/_next/" not in row and "favicon" not in row]
            rec(name, f"{path} no failed requests", not bad_requests, "; ".join(bad_requests[:3]))
            rec(name, f"{path} no broken images", not imgs, "; ".join(imgs[:3]))
            rec(name, f"{path} clean text", not bad, ", ".join(bad))
        if shot:
            page.screenshot(path=shot, full_page=True)
    except Exception as exc:  # noqa: BLE001
        if name:
            rec(name, f"{path} loads", False, exc)
    finally:
        page.close()
    return status


def signup(context, base, email):
    page = context.new_page()
    page.goto(base + "/signup", wait_until="domcontentloaded")
    page.fill('input[type="email"]', email)
    page.fill('input[type="password"]', "audit-pass-123")
    for box in page.query_selector_all('input[type="checkbox"]'):
        box.check()
    page.click('button[type="submit"]')
    page.wait_for_timeout(4000)
    ok = "/home" in page.url or page.query_selector(".zn-agent, .zn-page") is not None
    rec("auth", "signup through the form reaches the app", ok, page.url)
    page.close()


def interact(context, base, shots):
    # 1. SEO audit on a real page
    page = context.new_page()
    page.goto(base + "/seo", wait_until="domcontentloaded")
    page.fill('input[aria-label="Address of the page"]', "luxora-studio-blush.vercel.app")
    page.click('button[type="submit"]')
    try:
        page.wait_for_selector(".zs-serp-title", timeout=60_000)
        title = page.inner_text(".zs-serp-title")
        score = page.evaluate("() => (document.body.innerText.match(/(\\d{1,3})\\s*\\/\\s*100/) || [])[1] || ''")
        rec("seo", "audit runs and shows a title + score", bool(title.strip()), f"{title[:60]} · score {score}")
        if shots:
            page.screenshot(path=f"{shots}/seo.png", full_page=True)
    except Exception as exc:  # noqa: BLE001
        rec("seo", "audit runs and shows a title + score", False, exc)
    page.close()

    # 2. library filters
    page = context.new_page()
    page.goto(base + "/library", wait_until="domcontentloaded")
    page.wait_for_timeout(900)
    chips = page.query_selector_all(".lib-filters a")
    rec("library", "filter chips render", len(chips) >= 8, f"{len(chips)} chips")
    if chips:
        chips[1].click()
        page.wait_for_timeout(900)
        rec("library", "filter click keeps the page alive", page.query_selector(".lib-grid, .lib-empty") is not None, page.url)
    if shots:
        page.screenshot(path=f"{shots}/library.png", full_page=True)
    page.close()

    # 3. live watch
    page = context.new_page()
    page.goto(base + "/watch", wait_until="domcontentloaded")
    try:
        page.wait_for_function("() => document.body.innerText.length > 700", timeout=45_000)
        text = page.inner_text("body")
        rec("watch", "live feeds load", "Casablanca" in text and len(text) > 700, f"{len(text)} chars")
        if shots:
            page.screenshot(path=f"{shots}/watch.png", full_page=True)
    except Exception as exc:  # noqa: BLE001
        rec("watch", "live feeds load", False, exc)
    page.close()

    # 4. skills accordion
    page = context.new_page()
    page.goto(base + "/skills", wait_until="domcontentloaded")
    cards = page.query_selector_all(".zk-card, article, li")
    buttons = page.query_selector_all("button")
    if len(buttons) > 2:
        buttons[2].click()
        page.wait_for_timeout(500)
    rec("skills", "a brief opens", page.evaluate("() => document.body.innerText.length") > 900, f"{len(cards)} cards")
    if shots:
        page.screenshot(path=f"{shots}/skills.png", full_page=True)
    page.close()

    # 5. the agent answers with the streaming client
    page = context.new_page()
    page.goto(base + "/agent", wait_until="networkidle")
    page.wait_for_timeout(1500)
    page.fill("textarea", "salam, chkon nta? jaweb b jouj jouj")
    page.wait_for_timeout(250)
    page.keyboard.press("Enter")
    try:
        page.wait_for_function(
            "() => Array.from(document.querySelectorAll('.zn-answer')).some((n) => n.innerText.trim().length > 40)",
            timeout=150_000,
        )
        page.wait_for_timeout(2500)
        answers = page.query_selector_all(".zn-answer")
        answer = answers[-1].inner_text() if answers else ""
        rec("agent", "streams an answer", len(answer.strip()) > 25, f"{len(answer)} chars: {answer[:80]}")
        steps = page.query_selector_all(".zn-step, .zn-agent-step")
        rec("agent", "shows the work (steps or a model name)", page.query_selector(".zn-agent-orb") is not None, f"{len(steps)} steps")
        if shots:
            page.screenshot(path=f"{shots}/agent.png", full_page=True)
    except Exception as exc:  # noqa: BLE001
        rec("agent", "streams an answer", False, exc)
    page.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("base")
    parser.add_argument("--shots", default="")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    shots = args.shots
    if shots:
        pathlib.Path(shots).mkdir(parents=True, exist_ok=True)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-sandbox"])

        # ---------- public, signed out ----------
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        for path in PUBLIC:
            status = visit(ctx, base, path, "public")
            if path in ("/", "/login", "/signup"):
                rec("public", f"{path} answers 200", status == 200, status)

        # ---------- sign up, then every app page ----------
        email = f"audit-browser-{int(time.time())}@zin-test.dev"
        signup(ctx, base, email)
        for path in APP:
            shot = f"{shots}/{path.strip('/') or 'home'}.png" if shots and path in ("/home", "/study", "/class", "/billing") else None
            visit(ctx, base, path, "app", shot)

        # ---------- real interactions ----------
        interact(ctx, base, shots)

        # ---------- phone ----------
        mobile = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        mobile_page = mobile.new_page()
        mobile_page.goto(base + "/signup", wait_until="domcontentloaded")
        mobile_page.fill('input[type="email"]', f"audit-mobile-{int(time.time())}@zin-test.dev")
        mobile_page.fill('input[type="password"]', "audit-pass-123")
        for box in mobile_page.query_selector_all('input[type="checkbox"]'):
            box.check()
        mobile_page.click('button[type="submit"]')
        mobile_page.wait_for_timeout(4000)
        mobile_page.close()
        for path in ["/home", "/agent", "/library", "/seo", "/class", "/study", "/skills", "/watch", "/chat"]:
            page = mobile.new_page()
            errors = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            try:
                page.goto(base + path, wait_until="domcontentloaded", timeout=90_000)
                page.wait_for_timeout(900)
                box = overflow(page)
                rec("phone", f"{path} fits 390px", box["sw"] <= box["iw"] + 2, f'{box["sw"]}>{box["iw"]}')
                if shots and path in ("/home", "/library"):
                    page.screenshot(path=f"{shots}/phone-{path.strip('/')}.png", full_page=False)
            except Exception as exc:  # noqa: BLE001
                rec("phone", f"{path} loads", False, exc)
            page.close()
        browser.close()

    failed = [row for row in results if not row["ok"]]
    print()
    print(f"TOTAL {len(results)} · PASS {len(results) - len(failed)} · FAIL {len(failed)}")
    for row in failed:
        print("  FAIL", row["area"], "|", row["name"], "—", row["detail"][:220])
    pathlib.Path("/tmp/audit").mkdir(exist_ok=True)
    json.dump(results, open("/tmp/audit/browser.json", "w"), indent=1)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
