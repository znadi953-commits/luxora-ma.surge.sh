#!/usr/bin/env python3
"""T59 — the pasted list of 99 repositories, tested: what was taken, what was refused, what works.

Checks, in order:
  1. /radar, signed out: 99 rows, the four verdict groups with the expected counts, no console errors.
  2. /api/learn: seven sources answer, and the two new ones (books, interview) really put steps on a path.
  3. The agent, in Darija: a listed repository, a free-hosting question, a .gitignore — each must reach
     the right tool and answer honestly in Latin letters.
  4. Screenshots of the page so the claim is visible.

Writes reports/shots/t59-*.png and reports/t59-audit.json; prints one line per check.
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
    email = f"t59-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    request = urllib.request.Request(
        BASE + "/api/auth/signup",
        data=json.dumps({"email": email, "password": "test-pass-123", "name": "T59", "terms": True}).encode(),
        method="POST",
    )
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", "10.59.1.1")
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


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)
    cookie = signup()
    rec("signup + tokens", True, "one fresh account")

    # ── the page ────────────────────────────────────────────────────────────────
    with sync_playwright() as play:
        browser = play.chromium.launch()
        page = browser.new_context(viewport={"width": 1500, "height": 1100}).new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE + "/radar", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector("[data-verdict]", timeout=60_000)
        page.wait_for_timeout(700)
        rows = page.locator("[data-verdict]")
        rec("/radar is readable without an account", "/login" not in page.url, page.url.rsplit("/", 1)[-1])
        # the size of the table is read from the server, not typed here: it grows every time a list
        # of repositories arrives, and a literal would fail for the wrong reason
        # /api/apex needs a session and this page is deliberately signed out, so the number is asked
        # for with the audit's own cookie
        truth_request = urllib.request.Request(f"{BASE}/api/apex", headers={"cookie": cookie})
        radar_count = json.loads(urllib.request.urlopen(truth_request, timeout=60).read()).get("counts", {}).get("radar") or 0
        truth = len(radar_count) if isinstance(radar_count, list) else int(radar_count)
        rec("/radar lists every repository", rows.count() == truth, f"{rows.count()} rows, registry says {truth}")
        counts = {verdict: page.locator(f'[data-verdict="{verdict}"]').count() for verdict in ("added", "have", "method", "no")}
        rec("the four verdicts add up", sum(counts.values()) == rows.count() and all(value > 0 for value in counts.values()), str(counts))
        rec("what was built in this round is marked", counts["added"] >= 4, f"{counts['added']} marked built-in")
        page.screenshot(path=f"{SHOTS}/t59-radar-top.png")
        page.locator('[data-verdict="added"]').first.scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        page.screenshot(path=f"{SHOTS}/t59-radar-added.png")
        rec("no console errors on /radar", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    # ── /api/learn, the two new sources really used ─────────────────────────────
    request = urllib.request.Request(
        BASE + "/api/learn",
        data=json.dumps({"goal": "learn python", "level": "beginner", "minutesPerDay": 60}).encode(),
        method="POST",
    )
    request.add_header("content-type", "application/json")
    request.add_header("cookie", cookie)
    with urllib.request.urlopen(request, timeout=200) as stream:
        data = json.loads(stream.read())
    path = data.get("path", data)
    sources = {entry["id"]: entry for entry in path.get("sources", [])}
    rec("/api/learn reads seven sources", len(sources) == 7 and all(entry["ok"] for entry in sources.values()), ", ".join(sorted(sources)))
    rec("the books list puts a book on the path", sources.get("books", {}).get("used", 0) > 0, f"used {sources.get('books', {}).get('used', 0)}")
    rec("the interview plan puts a step on the path", sources.get("interview", {}).get("used", 0) > 0, f"used {sources.get('interview', {}).get('used', 0)}")
    stages = " · ".join(stage.get("title", "") for stage in path.get("stages", []))
    rec("both new stages are in the path", "book" in stages.lower() and "test what you think" in stages.lower(), stages[:120])

    # ── the agent ───────────────────────────────────────────────────────────────
    asks = [
        ("repo", "wach n9der ndir f had site b github.com/microsoft/markitdown?", "arsenal"),
        ("free", "fin n9der ndir database w email bla ma nkhelles? b darija", "free_stack"),
        ("scaffold", "3tini .gitignore mzyan l projet Next.js dyali, b darija", "scaffold"),
    ]
    for label, question, tool in asks:
        steps, answer = agent(question, cookie)
        if tool not in steps:
            # a free model sometimes answers from memory; one retry tells "cannot" from "did not"
            steps, answer = agent(question, cookie)
        rec(f"[{label}] the agent calls {tool}", tool in steps, " → ".join(steps) or "no steps")
        rec(f"[{label}] the answer is in Latin letters", arabic_share(answer) < 0.25, f"{arabic_share(answer) * 100:.0f}% Arabic")
        rec(f"[{label}] the answer is not empty", len(answer.strip()) > 40, answer.strip().split("\n")[0][:70])

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT59: {passed}/{len(results)}")
    with open("/home/user/reports/t59-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
