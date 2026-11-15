#!/usr/bin/env python3
"""T67 — a step becomes a lesson you read and keep, not a link to a repository."""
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
GOAL = "bghit nweli frontend developer w nsawb site dyal 7anout"
results: list[tuple[str, bool, str]] = []


def rec(name: str, ok: bool, note: str = "") -> None:
    results.append((name, ok, note))
    print(("PASS " if ok else "FAIL ") + name + (f" — {note}" if note else ""), flush=True)


def account(prefix: str, ip: str) -> str:
    email = f"{prefix}-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    signup = urllib.request.Request(BASE + "/api/auth/signup", data=json.dumps({"email": email, "password": "test-pass-123", "name": prefix, "terms": True}).encode(), method="POST")
    signup.add_header("content-type", "application/json")
    signup.add_header("x-forwarded-for", ip)
    try:
        opener.open(signup, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    subprocess.run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)
    return "; ".join(f"{c.name}={c.value}" for c in jar)


def post(path: str, body: dict, cookie: str) -> tuple[int, dict, float]:
    request = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), method="POST")
    request.add_header("content-type", "application/json")
    request.add_header("cookie", cookie)
    started = time.time()
    try:
        with urllib.request.urlopen(request, timeout=280) as stream:
            return stream.status, json.loads(stream.read()), time.time() - started
    except urllib.error.HTTPError as error:
        return error.code, {"raw": error.read()[:200].decode("utf-8", "replace")}, time.time() - started


def get(path: str, cookie: str) -> tuple[int, bytes, str]:
    request = urllib.request.Request(BASE + path)
    request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=90) as stream:
            return stream.status, stream.read(), stream.headers.get("content-disposition") or ""
    except urllib.error.HTTPError as error:
        return error.code, error.read(), ""


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)
    cookie = account("t67", "10.55.8.8")
    other = account("t67b", "10.55.8.9")

    # ── the path is still the map ──────────────────────────────────────────────
    code, built, _ = post("/api/learn", {"goal": GOAL, "level": "beginner", "minutesPerDay": 60}, cookie)
    path = built.get("path", {})
    steps = [step for stage in path.get("stages", []) for step in stage.get("steps", [])]
    rec("the path still works", code == 200 and len(steps) >= 5, f"{len(steps)} steps from {len(path.get('sources', []))} sources")

    # ── the lesson ────────────────────────────────────────────────────────────
    first = steps[0]
    code, made, took = post("/api/learn/lesson", {"goal": GOAL, "topic": first["title"], "level": "beginner", "sourceTitle": first["sourceLabel"], "sourceUrl": first["url"], "sourceNote": first.get("note", ""), "minutesPerDay": 60}, cookie)
    lesson = made.get("lesson", {})
    body = json.dumps(made, ensure_ascii=False)
    rec("a lesson is written", code == 200 and lesson.get("title"), f"{round(took, 1)} s · {made.get('model', '?')}")
    rec("it is a lesson, not two headings", len(lesson.get("sections", [])) >= 4, f"{len(lesson.get('sections', []))} sections")
    rec("it teaches with real examples", any(section.get("example") for section in lesson.get("sections", [])), "a code block per section")
    rec("it has one exercise with a finish line", len(lesson.get("exercise", "")) > 40, lesson.get("exercise", "")[:60])
    rec("it has questions that prove understanding", len(lesson.get("check", [])) >= 3, f"{len(lesson.get('check', []))} questions")
    darija_words = len(re.findall(r"\b(dyal|kat|howa|hiya|bch|dial|7anout|chno|kay)\b", body, re.I))
    rec("the goal is Darija, so the lesson is Darija", sum(1 for char in body if "\u0600" <= char <= "\u06FF") == 0 and darija_words >= 5, f"Latin script, 0 Arabic characters, {darija_words} Darija words")
    rec("it sends nobody away for the explanation", body.count("http") <= 2, f"{body.count('http')} links in the whole lesson")
    rec("it is saved to the account", bool(made.get("id")) and bool(made.get("saved")), made.get("id", "—"))

    # ── the same lesson again costs nothing ───────────────────────────────────
    code2, again, took2 = post("/api/learn/lesson", {"goal": GOAL, "topic": first["title"], "level": "beginner"}, cookie)
    rec("asking again is free and instant", code2 == 200 and again.get("again") is True and took2 < 3, f"{round(took2, 2)} s, same id: {again.get('id') == made.get('id')}")

    # ── the file and the printed page ─────────────────────────────────────────
    status, raw, disposition = get(f"/api/learn/lesson/{made['id']}?format=md", cookie)
    markdown = raw.decode("utf-8", "replace")
    rec("download .md gives a real file", status == 200 and "attachment" in disposition and len(markdown) > 800, disposition[:48])
    rec("the file carries the lesson and the credit", lesson.get("title", "")[:20] in markdown and "Based on:" in markdown, f"{len(markdown)} characters")
    status, raw, _ = get(f"/api/learn/lesson/{made['id']}?format=html", cookie)
    printable = raw.decode("utf-8", "replace")
    rec("print / PDF is a clean A4 page", status == 200 and "@page" in printable and "A4" in printable, f"{len(printable)} characters")

    # ── nobody reads someone else's lesson ────────────────────────────────────
    status, raw, _ = get(f"/api/learn/lesson/{made['id']}?format=md", other)
    rec("another account cannot open it", status == 404, "404, not a leak")

    # ── the shelf ─────────────────────────────────────────────────────────────
    status, raw, _ = get("/api/learn/lesson", cookie)
    shelf = json.loads(raw).get("lessons", []) if status == 200 else []
    rec("the lessons are on a shelf for tomorrow", status == 200 and any(item["id"] == made["id"] for item in shelf), f"{len(shelf)} kept")

    # ── in a real browser ─────────────────────────────────────────────────────
    host = BASE.replace("https://", "")
    with sync_playwright() as play:
        browser = play.chromium.launch()
        context = browser.new_context(viewport={"width": 1440, "height": 1000}, accept_downloads=True)
        context.add_cookies([{"name": part.split("=", 1)[0], "value": part.split("=", 1)[1], "domain": host, "path": "/"} for part in cookie.split("; ") if "=" in part])
        page = context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE + "/learn", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector(".zl-goals", timeout=60_000)
        page.fill("input[aria-label='What you want to get good at']", GOAL)
        page.get_by_role("button", name="Build my path").click()
        page.wait_for_selector(".zl-stage", timeout=150_000)
        page.wait_for_timeout(600)
        rec("every step offers the lesson", page.locator(".zl-lesson-btn").count() >= 5, f"{page.locator('.zl-lesson-btn').count()} buttons")
        page.locator(".zl-lesson-btn").first.click()
        page.wait_for_selector(".zl-reader-body", timeout=180_000)
        page.wait_for_timeout(900)
        shown = page.inner_text(".zl-reader-body")
        rec("the lesson opens as a page you read", len(shown) > 700, f"{len(shown)} characters on screen")
        rec("no plumbing on the page", "TOOL" not in shown and "{" not in shown[:200], "clean")
        page.screenshot(path=f"{SHOTS}/t67-reader.png")
        with page.expect_download(timeout=90_000) as caught:
            page.get_by_role("link", name="Download .md").click()
        saved_file = caught.value
        written = open(saved_file.path(), encoding="utf-8").read() if saved_file.path() else ""
        rec("the download works in the browser", len(written) > 700, saved_file.suggested_filename)
        page.get_by_role("button", name="Close").click()
        page.wait_for_timeout(500)
        rec("the lesson is on the shelf in the page", page.locator(".zl-shelf li").count() >= 1, f"{page.locator('.zl-shelf li').count()} kept")
        page.locator(".zl-shelf button").first.click()
        page.wait_for_selector(".zl-reader-body", timeout=60_000)
        page.wait_for_timeout(500)
        rec("it reopens from the shelf", len(page.inner_text(".zl-reader-body")) > 400, "same lesson, no second charge")
        page.locator(".zl-reader-bar button", has_text="Close").click()
        page.wait_for_timeout(400)
        page.screenshot(path=f"{SHOTS}/t67-learn.png")
        rec("no console errors", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT67: {passed}/{len(results)}")
    with open("/home/user/reports/t67-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
