#!/usr/bin/env python3
"""T66 — the terminal on the landing page: a visitor proves it in ten seconds, no account.

Checks: the page is public and still cached, the real commands answer, three guest questions are
allowed and the fourth is refused with a way forward, the count follows the browser (not the shared
address), the answer never carries the plumbing, and a signed-in visitor still lands on the app.
"""
from __future__ import annotations

import http.cookiejar
import json
import os
import time
import urllib.error
import urllib.request

BASE = os.environ.get("BASE", "https://luxora-studio-blush.vercel.app")
SHOTS = "/home/user/reports/shots"
REPO = "/home/user/open-higgsfield"
results: list[tuple[str, bool, str]] = []


def rec(name: str, ok: bool, note: str = "") -> None:
    results.append((name, ok, note))
    print(("PASS " if ok else "FAIL ") + name + (f" — {note}" if note else ""), flush=True)


def guest(line: str, cookie: str = "") -> tuple[str, str, str]:
    request = urllib.request.Request(BASE + "/api/terminal", data=json.dumps({"line": line}).encode(), method="POST")
    request.add_header("content-type", "application/json")
    if cookie:
        request.add_header("cookie", cookie)
    with urllib.request.urlopen(request, timeout=300) as stream:
        data = json.loads(stream.read())
        set_cookie = stream.headers.get("set-cookie") or ""
    return data.get("kind", "?"), "\n".join(item["v"] for item in data.get("lines", [])), set_cookie


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)

    # ── the landing page is public and still served from the edge ──────────────
    with urllib.request.urlopen(BASE + "/", timeout=60) as page:
        html = page.read().decode("utf-8", "replace")
        cache = page.headers.get("x-vercel-cache") or page.headers.get("cache-control") or ""
    rec("the landing page is public", "Try it before you sign up" in html, "the try section is in the HTML")
    rec("the landing page is still cached", bool(cache), cache[:40])
    rec("no account is needed to see the terminal", "zterm" in html, "the terminal renders before any sign-in")

    # ── three questions, then the door ─────────────────────────────────────────
    kind, body, set_cookie = guest("chkoun nta? b darija f sotour 2")
    rec("a guest question is answered", kind == "ask" and len(body) > 120, f"{len(body)} chars")
    rec("the answer carries no plumbing", "TOOL RESULT" not in body and not body.startswith("TOOL"), "no envelope in the reply")
    rec("the browser is given an identity", "zin_guest=" in set_cookie and "HttpOnly" in set_cookie, "cookie, httpOnly")
    identity = ""
    for part in set_cookie.split(";"):
        if part.strip().startswith("zin_guest="):
            identity = part.strip()
    rec("the first answer says how many are left", "2 questions left" in body, "2 left")

    kind, body, _ = guest("3tini 3 afkar instagram l snack, b darija", identity)
    rec("the second question is answered and counted", kind == "ask" and "1 question left" in body, "1 left")
    kind, body, _ = guest("explique en 2 phrases pourquoi HTTPS compte", identity)
    rec("the third is answered and closes the window", kind == "ask" and "third question" in body, "0 left")
    kind, body, _ = guest("so2al rrab3", identity)
    rec("the fourth is refused with a way forward", kind == "limit" and "/signup" in body, "limit + /signup")

    # a second browser on the same address is not punished: the count follows the cookie
    kind, body, _ = guest("chkoun nta? b darija")
    rec("another browser on the same address still gets its three", kind == "ask" and "2 questions left" in body, "the address is not one person")

    # ── a signed-in visitor still goes to the app ──────────────────────────────
    email = f"t66-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    signup = urllib.request.Request(BASE + "/api/auth/signup", data=json.dumps({"email": email, "password": "test-pass-123", "name": "T66", "terms": True}).encode(), method="POST")
    signup.add_header("content-type", "application/json")
    signup.add_header("x-forwarded-for", "10.97.3.3")
    try:
        opener.open(signup, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    session = "; ".join(f"{c.name}={c.value}" for c in jar)
    subprocess_run = __import__("subprocess").run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)
    rec("the test account exists", subprocess_run.returncode == 0, "tokens granted")

    # ── in a real browser ──────────────────────────────────────────────────────
    with sync_playwright() as play:
        browser = play.chromium.launch()
        context = browser.new_context(viewport={"width": 1440, "height": 1100})
        page = context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE + "/", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector(".zterm-embed", timeout=60_000)
        page.wait_for_timeout(900)
        rec("the terminal is on the landing page", page.locator(".zterm-embed").count() == 1, "one embed")
        page.locator("#try").scroll_into_view_if_needed()
        field = page.locator(".zterm-embed .zterm-input-row input")

        field.fill("devis 2400 0 20 0")
        page.keyboard.press("Enter")
        page.wait_for_selector("text=Devis with TVA", timeout=30_000)
        page.wait_for_timeout(300)
        rec("a real command answers on the landing page", "2880" in page.inner_text(".zterm-embed .zterm-screen"), "2400 + 20 % = 2880")

        before = page.locator(".zterm-embed .zterm-entry").count()
        field.fill("chkoun nta? b darija f sotour 2")
        page.keyboard.press("Enter")
        page.wait_for_timeout(900)
        page.wait_for_function(
            "(n) => !document.body.innerText.includes('running on the site') && document.querySelectorAll('.zterm-embed .zterm-entry').length > n",
            arg=before,
            timeout=180_000,
        )
        last = page.locator(".zterm-embed .zterm-entry").last.inner_text()
        rec("asking in the landing page reaches the agent", len(last.strip()) > 80 and "TOOL" not in last, last.strip().splitlines()[0][:60])
        page.locator("#try").screenshot(path=f"{SHOTS}/t66-try.png")
        page.screenshot(path=f"{SHOTS}/t66-landing.png", clip={"x": 0, "y": 0, "width": 1440, "height": 1000})
        rec("no console errors", not errors, "; ".join(errors[:2]) or "0 errors")

        signed = browser.new_context(viewport={"width": 1440, "height": 1000})
        signed.add_cookies([{"name": part.split("=", 1)[0], "value": part.split("=", 1)[1], "domain": BASE.replace("https://", ""), "path": "/"} for part in session.split("; ") if "=" in part])
        signed_page = signed.new_page()
        signed_page.goto(BASE + "/", wait_until="domcontentloaded", timeout=90_000)
        signed_page.wait_for_timeout(1200)
        rec("a signed-in visitor still lands in the app", signed_page.url.rstrip("/").endswith("/home"), signed_page.url.replace(BASE, "") or "/")
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT66: {passed}/{len(results)}")
    with open("/home/user/reports/t66-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
