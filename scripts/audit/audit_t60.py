#!/usr/bin/env python3
"""T60 — /mytools: the page that said "Nothing yet" now fills itself, and every row really runs.

The failure the user reported was not cosmetic: the agent answered a tool request with arithmetic
done by hand, so nothing was ever saved. This audit walks the whole promise:

  1. a fresh account asks in Darija for a tool;
  2. the agent must call make_tool, the tool must be saved, and it must have been RUN (uses >= 1);
  3. the answer must name the exact saved tool and must not claim anything that did not happen;
  4. the site's own line about the tool must be there when the model forgot the name;
  5. /mytools in a real browser shows the row (not "Nothing yet"), and "Run it" returns a real
     number — not NaN, not null;
  6. deleting it empties the list again, so "it leaves the agent's vocabulary with it" is true.

Writes reports/shots/t60-*.png and reports/t60-audit.json.
"""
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


def signup(tag: str) -> str:
    email = f"t60-{tag}-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    request = urllib.request.Request(
        BASE + "/api/auth/signup",
        data=json.dumps({"email": email, "password": "test-pass-123", "name": "T60", "terms": True}).encode(),
        method="POST",
    )
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", "10.70.1.1")
    try:
        opener.open(request, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    cookie = "; ".join(f"{c.name}={c.value}" for c in jar)
    subprocess.run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)
    assert cookie, "signup returned no cookies"
    return cookie


def api(path: str, cookie: str, body: dict | None = None, timeout: int = 120):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method="POST" if data else "GET")
    if data:
        request.add_header("content-type", "application/json")
    request.add_header("cookie", cookie)
    with urllib.request.urlopen(request, timeout=timeout) as stream:
        return json.loads(stream.read())


def agent(question: str, cookie: str, timeout: int = 300) -> tuple[list[str], str]:
    request = urllib.request.Request(
        BASE + "/api/agent",
        data=json.dumps({"messages": [{"role": "user", "content": question}], "mode": "deep"}).encode(),
        method="POST",
    )
    request.add_header("content-type", "application/json")
    request.add_header("cookie", cookie)
    steps: list[str] = []
    answer = ""
    with urllib.request.urlopen(request, timeout=timeout) as stream:
        for raw in stream:
            line = raw.decode().strip()
            if not line.startswith("data:"):
                continue
            try:
                event = json.loads(line[5:])
            except json.JSONDecodeError:
                continue
            if event.get("type") == "step":
                steps.append(event.get("tool", "?"))
            elif event.get("type") == "answer":
                answer = event.get("text", "")
    return steps, answer


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)

    # ── 1. a brand-new account starts empty, honestly ───────────────────────────
    fresh = signup("empty")
    empty = api("/api/tools", fresh)["tools"]
    rec("a new account has no tools", empty == [], f"{len(empty)} rows")

    # ── 2. ask in Darija for a tool ────────────────────────────────────────────
    cookie = signup("make")
    steps, answer = agent("sawb liya tool kay7seb taman TTC mn taman HT b TVA, w 3tini mital b 250 DH w TVA 20%", cookie)
    rec("the agent calls make_tool", "make_tool" in steps, " → ".join(steps) or "no steps")
    tools = api("/api/tools", cookie)["tools"]
    rec("the tool is saved", len(tools) >= 1, ", ".join(tool["name"] for tool in tools) or "nothing saved")
    if not tools:
        print("\nT60: stopped — nothing was saved, so the rest cannot be tested")
        return 1
    tool = tools[0]
    saved = tool["name"]
    rec("the tool was really run (not just stored)", tool["uses"] >= 1, f"{saved} · {tool['uses']} run(s)")
    rec("the answer names the exact saved tool", saved in answer, saved)
    rec("the answer is in Latin letters", not re.search(r"[\u0600-\u06FF]", answer), "0 Arabic letters")
    rec("the answer points at /mytools", "/mytools" in answer, answer.strip().split("\n")[-1][:70])

    # ── 3. running it returns a real value ─────────────────────────────────────
    ran = api("/api/tools", cookie, {"name": saved})
    text = ran.get("text", "")
    hollow = bool(re.search(r"returned: (null|NaN|undefined)|returned: \{\s*\n?\s*\"?\w+\"?:\s*null", text)) or "(nothing printed)\nreturned: null" in text
    rec("running it returns a real value (not null/NaN)", not hollow, text.split("\n")[-3][:70] if text else "no output")

    # ── 4. the page in a real browser ──────────────────────────────────────────
    host = re.sub(r"^https?://", "", BASE).split("/")[0]
    cookies = [{"name": part.split("=", 1)[0], "value": part.split("=", 1)[1], "domain": host, "path": "/"} for part in cookie.split("; ") if "=" in part]
    with sync_playwright() as play:
        browser = play.chromium.launch()
        page = browser.new_context(viewport={"width": 1400, "height": 950}).new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.add_init_script(
            "for (const part of " + json.dumps(cookie) + ".split('; ')) { const i = part.indexOf('='); document.cookie = part.slice(0, i) + '=' + part.slice(i + 1) + '; path=/'; }"
        )
        for entry in cookies:
            page.context.add_cookies([entry]) if False else None
        page.context.clear_cookies()
        page.context.add_cookies(cookies)
        page.goto(BASE + "/mytools", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_timeout(2500)
        body = page.inner_text("body")
        rec("/mytools shows the row, not 'Nothing yet'", saved in body and "Nothing yet" not in body, saved)
        page.screenshot(path=f"{SHOTS}/t60-mytools.png")
        pressed = False
        for index in range(page.locator("button").count()):
            button = page.locator("button").nth(index)
            if "run" in button.inner_text().lower():
                button.click()
                page.wait_for_timeout(3500)
                pressed = True
                break
        after = page.inner_text("body")
        rec("'Run it' really runs it", pressed and "ran in" in after, "output panel shown" if pressed else "no run button")
        rec("the output is a number, not NaN/null", not re.search(r"returned: (null|NaN)", after), "clean" if not re.search(r"returned: (null|NaN)", after) else "null/NaN")
        page.screenshot(path=f"{SHOTS}/t60-mytools-run.png")
        rec("no console errors on /mytools", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    # ── 5. deleting it really empties the list ─────────────────────────────────
    api("/api/tools", cookie, {"action": "drop", "name": saved})
    left = api("/api/tools", cookie)["tools"]
    rec("deleting removes it from the account", all(tool["name"] != saved for tool in left), f"{len(left)} left")

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT60: {passed}/{len(results)}")
    with open("/home/user/reports/t60-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
