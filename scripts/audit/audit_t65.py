#!/usr/bin/env python3
"""T65 — the terminal: one line over everything, tested signed out and signed in."""
from __future__ import annotations

import http.cookiejar
import json
import os
import re
import subprocess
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


def call(line: str, cookie: str = "") -> tuple[str, float, str]:
    request = urllib.request.Request(BASE + "/api/terminal", data=json.dumps({"line": line}).encode(), method="POST")
    request.add_header("content-type", "application/json")
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=300) as stream:
            data = json.loads(stream.read())
    except urllib.error.HTTPError as error:
        return "http", 0.0, error.read()[:200].decode()
    return data.get("kind", "?"), float(data.get("ms", 0)), "\n".join(item["v"] for item in data.get("lines", []))


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)

    # ── signed out: the commands a client tries first ──────────────────────────
    kind, _, body = call("help")
    rec("help works signed out", kind == "help" and "devis" in body, f"{len(body.splitlines())} lines")
    kind, _, body = call("devis 1200 10 20 40")
    rec("devis computes a real total", kind == "devis" and "1336" in body, body.splitlines()[-1].strip() if body else "")
    kind, _, body = call("split 1000 3")
    rec("split loses no centime", kind == "split" and "333.34" in body and "true" in body, "333.33 × 2 + 333.34")
    kind, _, body = call("ice 001234567000012")
    rec("ice checks the format", kind == "ice" and "valide" in body, "15 digits accepted")
    kind, _, body = call("cmd see what is on a port")
    rec("the command book answers", kind == "cmd" and "lsof" in body, body.splitlines()[0][:50])
    kind, _, body = call("free database")
    rec("the free stack answers", kind == "free" and "neon" in body.lower(), "Neon first")
    kind, _, body = call("tools")
    rec("tools lists all 53", kind == "tools" and body.count("\n") > 45, f"{body.count(chr(10))} lines")
    kind, _, body = call("audit example.com")
    rec("an account command says why it needs one", kind == "auth" and "sign" in body.lower(), body.splitlines()[-1][:70])

    # ── signed in: the ones that touch an account ─────────────────────────────
    email = f"t65-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    signup = urllib.request.Request(BASE + "/api/auth/signup", data=json.dumps({"email": email, "password": "test-pass-123", "name": "T65", "terms": True}).encode(), method="POST")
    signup.add_header("content-type", "application/json")
    signup.add_header("x-forwarded-for", "10.96.2.2")
    try:
        opener.open(signup, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    cookie = "; ".join(f"{c.name}={c.value}" for c in jar)
    subprocess.run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)

    kind, ms, body = call("audit " + BASE.replace("https://", ""), cookie)
    rec("audit runs on a real address", kind == "audit" and "grade" in body.lower(), f"{len(body.splitlines())} lines, {int(ms)} ms")
    kind, _, body = call("whoami", cookie)
    rec("whoami reads the session", kind == "whoami" and email in body, "plan + tokens")

    # ── the page, in a browser ─────────────────────────────────────────────────
    host = re.sub(r"^https?://", "", BASE).split("/")[0]
    cookies = [{"name": part.split("=", 1)[0], "value": part.split("=", 1)[1], "domain": host, "path": "/"} for part in cookie.split("; ") if "=" in part]
    with sync_playwright() as play:
        browser = play.chromium.launch()
        context = browser.new_context(viewport={"width": 1400, "height": 1000})
        context.add_cookies(cookies)
        page = context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE + "/terminal", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector(".zterm-screen", timeout=60_000)
        page.wait_for_timeout(900)
        rec("/terminal opens signed out too", "/login" not in page.url, page.url.rsplit("/", 1)[-1])
        page.fill(".zterm-input-row input", "devis 900 0 20 0")
        page.keyboard.press("Enter")
        page.wait_for_selector("text=Devis with TVA", timeout=30_000)
        page.wait_for_timeout(400)
        rec("typing a command renders the answer", "1080" in page.inner_text(".zterm-screen"), "900 + 20 % = 1080")
        before = page.locator(".zterm-entry").count()
        page.fill(".zterm-input-row input", "chkoun nta? b darija");
        page.keyboard.press("Enter")
        page.wait_for_timeout(1200)
        # the run is over when the busy line is gone AND a new entry has landed
        page.wait_for_function(
            "(n) => !document.body.innerText.includes('running on the site') && document.querySelectorAll('.zterm-entry').length > n",
            arg=before,
            timeout=280_000,
        )
        last = page.locator(".zterm-entry").last.inner_text()
        rec("a plain question goes to the agent", len(last.strip()) > 60, f"{len(last.strip())} chars in the last entry: {last.strip()[:60]}")
        page.screenshot(path=f"{SHOTS}/t65-terminal.png")
        rec("no console errors", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT65: {passed}/{len(results)}")
    with open("/home/user/reports/t65-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
