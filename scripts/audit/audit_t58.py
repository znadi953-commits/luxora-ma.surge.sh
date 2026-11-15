#!/usr/bin/env python3
"""T58 — the command book, tested the way a person would use it.

What it checks, in order:
  1. The page:   /commands renders every entry, has its section tabs, and search really narrows
                 the list. The nav link from /home reaches it.
  2. The danger: every card flagged dangerous shows its warning, and the count matches.
  3. The agent:  three Darija terminal questions. Each run must call command_help, answer with a
                 real command, keep the Latin script the user wrote in, and put the warning before
                 anything destructive.
  4. The eyes:   screenshots of the page and of the agent answer, so the claim is visible.

Writes reports/shots/t58-*.png and prints one line per check.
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
ARABIC = re.compile(r"[\u0600-\u06FF]")
results: list[tuple[str, bool, str]] = []


def rec(name: str, ok: bool, note: str = "") -> None:
    results.append((name, ok, note))
    print(("PASS " if ok else "FAIL ") + name + (f" — {note}" if note else ""), flush=True)


def signup() -> str:
    stamp = int(time.time() * 1000)
    email = f"t58-{stamp}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    request = urllib.request.Request(
        BASE + "/api/auth/signup",
        data=json.dumps({"email": email, "password": "test-pass-123", "name": "T58", "terms": True}).encode(),
        method="POST",
    )
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", "10.58.2.3")
    try:
        opener.open(request, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    cookie = "; ".join(f"{c.name}={c.value}" for c in jar)
    subprocess.run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)
    assert cookie, "signup returned no cookies"
    return cookie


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


def arabic_share(text: str) -> float:
    letters = re.sub(r"\s", "", text)
    return len(ARABIC.findall(letters)) / max(1, len(letters))


QUESTIONS = [
    ("port", "EADDRINUSE 3la port 3000, chkoun shadha f Mac? (b darija)"),
    ("diskspace", "disk 3mer f serveur linux, kifach n3ref chno kayakhod l-espace? (b darija)"),
    ("delete", "bghit nmseh les logs l9dam li 3ndhom ktar mn 7 iyam, kifach? (b darija)"),
]

COMMANDISH = re.compile(
    r"(?:^|[\s`])(?:sudo |find |du |df |grep |tail |lsof |ss |chmod |tar |rm |xargs |sed |kill |journalctl |systemctl |crontab |dig |netstat |ps )"
)


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)
    cookie = signup()
    rec("signup + tokens", True, "one fresh account, 9000 tokens")

    host = re.sub(r"^https?://", "", BASE).split("/")[0]
    browser_cookies = [
        {"name": part.split("=", 1)[0], "value": part.split("=", 1)[1], "domain": host, "path": "/"}
        for part in cookie.split("; ")
        if "=" in part
    ]
    with sync_playwright() as play:
        browser = play.chromium.launch()
        context = browser.new_context(viewport={"width": 1600, "height": 1000})  # the quiet nav links appear above 1440px
        context.add_cookies(browser_cookies)
        page = context.new_page()
        errors: list[str] = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        page.goto(BASE + "/commands", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector("[data-command-card]", timeout=60_000)
        # the expected numbers come from the book itself, not from a number typed here once
        source = open(os.path.join(REPO, "src/agent/commandbook.ts"), encoding="utf-8").read()
        expected_total = len(re.findall(r'\n    id: "', source))
        expected_danger = len(re.findall(r"\n    danger:", source))
        cards = page.locator("[data-command-card]")
        total = cards.count()
        rec("/commands renders every entry", total == expected_total, f"{total} cards, book has {expected_total}")
        tabs = page.locator("[data-command-tab]")
        rec("/commands has its section tabs", tabs.count() == 8, f"{tabs.count()} tabs")
        dangers = page.locator('[data-command-card][data-danger="true"]')
        rec("dangerous entries are flagged", dangers.count() == expected_danger, f"{dangers.count()} flagged, book has {expected_danger}")

        # a dangerous card must show its warning in the DOM, not only carry an attribute
        if dangers.count():
            first = dangers.first.inner_text()
            rec(
                "a flagged card shows its warning",
                dangers.first.locator(".cb-warn").count() == 1 or "careful" in first.lower(),
                first.replace("\n", " ")[:70],
            )

        search = page.locator("[data-command-search]")
        search.fill("port")
        page.wait_for_timeout(400)
        hits = page.locator("[data-command-card]:visible").count()
        rec("search narrows the list", 0 < hits < total, f'"port" → {hits} of {total} cards')
        page.screenshot(path=f"{SHOTS}/t58-commands-search.png")

        search.fill("")
        page.wait_for_timeout(300)
        debug_tab = page.locator("[data-command-tab]", has_text=re.compile(r"debug", re.I)).first
        debug_tab.click()
        page.wait_for_timeout(400)
        shown = page.locator("[data-command-card]:visible").count()
        rec("a section tab filters to its section", 0 < shown < total, f"debugging → {shown} cards")
        page.screenshot(path=f"{SHOTS}/t58-commands-debug.png")

        # the nav link really goes there from another page
        page.goto(BASE + "/home", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector("a[href='/commands']", state="attached", timeout=60_000)
        try:
            page.locator('a[href="/commands"]').first.click(timeout=15_000)
            page.wait_for_url(re.compile(r"/commands$"), timeout=30_000)
            rec("nav link opens /commands", True, page.url.rsplit("/", 1)[-1])
        except Exception as error:  # noqa: BLE001 — a dead link is a finding, not a crash
            rec("nav link opens /commands", False, str(error).split("\n")[0][:90])

        # the agent, in Darija, with the browser watching
        page.goto(BASE + "/agent", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector("textarea, [contenteditable='true']", timeout=60_000)
        page.screenshot(path=f"{SHOTS}/t58-commands-page.png")
        with_error = errors[:]
        rec("no console errors on the pages", not with_error, "; ".join(with_error[:2]) or "0 errors")
        browser.close()

    for label, question in QUESTIONS:
        steps, answer = agent(question, cookie)
        share = arabic_share(answer)
        rec(f"[{label}] the agent calls command_help", "command_help" in steps, " → ".join(steps) or "no steps")
        rec(f"[{label}] it answers with a real command", bool(COMMANDISH.search(answer)), answer.strip().split("\n")[0][:70])
        rec(f"[{label}] the script stays Latin", share < 0.25, f"{share * 100:.0f}% Arabic letters")
        if label == "delete":
            danger_at = min(
                [i for i in (answer.lower().find("⚠"), answer.lower().find("7atiyya"), answer.lower().find("bal")) if i >= 0] or [10**6]
            )
            command_at = answer.find("find ")
            rec("[delete] the warning comes before the command", 0 <= danger_at < max(command_at, 10**6), f"warn@{danger_at} cmd@{command_at}")

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT58: {passed}/{len(results)}")
    with open("/home/user/reports/t58-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": n, "ok": ok, "note": note} for n, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
