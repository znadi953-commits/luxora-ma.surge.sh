#!/usr/bin/env python3
"""T68 — the step opens inside Zin: a map we draw, not someone else's tab."""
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
GOAL = "bghit nweli security engineer"
results: list[tuple[str, bool, str]] = []


def rec(name: str, ok: bool, note: str = "") -> None:
    results.append((name, ok, note))
    print(("PASS " if ok else "FAIL ") + name + (f" — {note}" if note else ""), flush=True)


def account(prefix: str, ip: str) -> str:
    email = f"{prefix}-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    request = urllib.request.Request(BASE + "/api/auth/signup", data=json.dumps({"email": email, "password": "test-pass-123", "name": prefix, "terms": True}).encode(), method="POST")
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", ip)
    try:
        opener.open(request, timeout=60).read()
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
    cookie = account("t68", "10.33.1.1")
    other = account("t68b", "10.33.1.2")

    # ── the map, over the API ─────────────────────────────────────────────────
    _, built, _ = post("/api/learn", {"goal": GOAL, "level": "beginner", "minutesPerDay": 60}, cookie)
    steps = [step for stage in built.get("path", {}).get("stages", []) for step in stage.get("steps", [])]
    security = next((step for step in steps if "security" in step["title"].lower()), steps[0])
    flat = [one for stage in built.get("path", {}).get("stages", []) for one in stage.get("steps", [])]
    at = flat.index(security)
    code, drawn, took = post("/api/learn/map", {
        "goal": GOAL,
        "topic": security["title"],
        "level": "beginner",
        "note": security.get("note", ""),
        "stage": next(stage["title"] for stage in built["path"]["stages"] if security in stage["steps"]),
        "before": [one["title"] for one in flat[max(0, at - 2):at]],
        "after": [one["title"] for one in flat[at + 1:at + 3]],
    }, cookie)
    learning_map = drawn.get("map") or {}
    rec("a map is drawn for the step", code == 200 and len(learning_map.get("nodes", [])) >= 5, f"{len(learning_map.get('nodes', []))} nodes, {len(learning_map.get('edges', []))} arrows, {round(took, 1)} s · {drawn.get('model')} · drawn: {drawn.get('drawn')}")
    rec("it has four columns and arrows between them", len(learning_map.get("groups", [])) == 4 and len(learning_map.get("edges", [])) >= 4, " · ".join(learning_map.get("groups", [])))
    junk = [node["label"] for node in learning_map.get("nodes", []) if re.search(r"\b(line|lines|label|words|format|json|let'?s|we need)\b", node["label"], re.I)]
    rec("the boxes are subjects, not the model thinking out loud", not junk, "clean" if not junk else " · ".join(junk[:3]))
    rec("it is Zin's own, in the learner's language", drawn.get("drawn") in {"model", "list", "path"} and sum(1 for char in json.dumps(learning_map, ensure_ascii=False) if "\u0600" <= char <= "\u06FF") == 0, f"drawn by: {drawn.get('drawn')}")
    code2, again, took2 = post("/api/learn/map", {"goal": GOAL, "topic": security["title"], "level": "beginner"}, cookie)
    rec("opening it again is free", code2 == 200 and again.get("again") is True and took2 < 3, f"{round(took2, 2)} s")

    status, raw, disposition = get(f"/api/learn/map/{drawn.get('id')}?svg=1", cookie)
    svg = raw.decode("utf-8", "replace")
    rec("the drawing downloads as a file", status == 200 and svg.startswith("<svg") and "attachment" in disposition, f"{len(svg)} characters")
    status, raw, _ = get(f"/api/learn/map/{drawn.get('id')}?svg=1", other)
    rec("another account cannot open the map", status == 404, "404, not a leak")

    # ── in a real browser: nobody leaves the site ─────────────────────────────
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
        field = "input[aria-label='What you want to get good at']"
        built_any = False
        for attempt in range(1, 6):
            page.fill(field, GOAL)
            page.wait_for_timeout(700)
            if page.input_value(field) != GOAL:  # React re-rendered over the text: not hydrated yet
                page.wait_for_timeout(1200)
                continue
            try:
                page.get_by_role("button", name="Build my path").click(timeout=8_000)
            except Exception:
                continue
            try:
                page.wait_for_selector(".zl-stage", timeout=30_000)
                built_any = True
                break
            except Exception:
                if page.locator(".zl-error").count():
                    print("   (the path said: " + page.locator(".zl-error").first.inner_text()[:120] + ")")
                page.wait_for_timeout(1500)
        if not built_any:
            raise SystemExit("the path never rendered after five tries")
        page.wait_for_timeout(600)

        before_url = page.url
        pages_before = len(context.pages)
        step_button = page.locator(".zl-step-open", has_text="Cyber Security").first
        step_button.click()
        page.wait_for_selector(".zl-reader", timeout=30_000)
        page.wait_for_timeout(700)
        rec("clicking a step stays on Zin", page.url == before_url and len(context.pages) == pages_before, page.url.replace(BASE, ""))
        rec("no tab was opened at another site", all(host in tab.url for tab in context.pages), f"{len(context.pages)} tab(s)")

        page.wait_for_selector(".zl-map svg", timeout=180_000)
        page.wait_for_timeout(600)
        boxes = page.locator(".zl-map svg rect").count()
        labels = page.locator(".zl-map-list li").count()
        rec("the map is drawn on the page", boxes >= 4 and labels >= 4, f"{boxes} boxes, {labels} labels under it")
        arrows = page.locator(".zl-map svg path").count()
        badges = page.locator(".zl-map svg circle").count()
        rec("it is a flow chart, not a pile of boxes", arrows >= 5 and badges >= 3, f"{arrows} arrows, {badges} connector badges")
        stages = page.locator(".zl-map svg rect[stroke-dasharray]").count()
        rec("the four stages are drawn as containers", stages == 4, f"{stages} dashed stages")
        rec("the step is shown as Zin's map", page.get_by_role("button", name="The map").count() == 1 and page.get_by_role("button", name="The lesson").count() == 1, "two tabs: the map / the lesson")
        page.screenshot(path=f"{SHOTS}/t68-map.png")

        with page.expect_download(timeout=90_000) as caught:
            page.get_by_role("link", name="Download the drawing").click()
        rec("the drawing saves", (caught.value.suggested_filename or "").endswith(".svg"), caught.value.suggested_filename)

        page.get_by_role("button", name="The lesson").click()
        try:
            page.wait_for_selector(".zl-reader-body h2", timeout=200_000)
        except Exception:
            print("   (lesson did not render; the page says: " + page.inner_text(".zl-reader-body")[:200].replace(chr(10), " ") + ")")
        page.wait_for_timeout(600)
        lesson_text = page.inner_text(".zl-reader-body")
        rec("the lesson opens without leaving either", len(lesson_text) > 700, f"{len(lesson_text)} characters")
        rec("the source is a credit, not the door", page.locator(".zl-reader-foot a", has_text="page").count() >= 1, "the way out exists, and is labelled")
        page.screenshot(path=f"{SHOTS}/t68-lesson.png")
        page.get_by_role("button", name="Close").click()
        page.wait_for_timeout(400)
        rec("no console errors", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT68: {passed}/{len(results)}")
    with open("/home/user/reports/t68-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
