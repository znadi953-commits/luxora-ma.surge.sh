#!/usr/bin/env python3
"""T70 — gamedev: 76 skills and a router, read live in Zin, and a tool the agent actually uses."""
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


def get(path: str) -> tuple[int, dict]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=90) as stream:
            return stream.status, json.loads(stream.read())
    except urllib.error.HTTPError as error:
        return error.code, {"raw": error.read()[:200].decode("utf-8", "replace")}


def route(ask: str) -> dict:
    request = urllib.request.Request(BASE + "/api/gamedev", data=json.dumps({"ask": ask}).encode(), method="POST")
    request.add_header("content-type", "application/json")
    with urllib.request.urlopen(request, timeout=60) as stream:
        return json.loads(stream.read())


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)

    # ── the catalogue, live from GitHub ───────────────────────────────────────
    status, catalogue = get("/api/gamedev")
    groups = {group["id"]: len(group["skills"]) for group in catalogue.get("groups", [])}
    rec("the catalogue is read live", status == 200 and catalogue.get("live") is True, f"{catalogue.get('total')} skills, cached six hours")
    rec("all 76 skills are there", catalogue.get("total") == 76, f"{catalogue.get('total')} skills")
    engines = {"godot", "unity", "unreal", "ebitengine", "web-engines", "other-engines"}
    craft = {"disciplines", "genres", "workflows"}
    rec("the engines and the craft are both covered", engines | craft <= set(groups), ", ".join(f"{name}:{count}" for name, count in sorted(groups.items())))
    rec("the license is stated, not implied", catalogue.get("license") == "Apache-2.0", catalogue.get("license", "—"))

    # ── the router ────────────────────────────────────────────────────────────
    cases = [
        ("platformer f Godot b double jump", "Godot", {"godot-gdscript", "platformer", "godot-2d-movement"}),
        ("unity enemy AI b behaviour tree", "Unity", {"unity-csharp-scripting", "game-ai"}),
        ("shader dyal l-ma f three.js", "three.js", {"shader-programming", "threejs-materials-lighting"}),
        ("bghit ndir game jam f weekend", None, {"game-jam", "prototype-fast"}),
        ("roguelike b procedural generation", None, {"roguelike", "procedural-gen"}),
    ]
    for ask, engine, wanted in cases:
        answer = route(ask)
        names = {pick["name"] for pick in answer.get("picks", [])}
        got_engine = (answer.get("engine") or {}).get("label")
        rec(f"route: {ask}", engine == got_engine and wanted <= names, f"{got_engine or 'agnostic'} · {', '.join(sorted(names))}")
        rec(f"route: {ask} — every pick says why", all(pick.get("why") for pick in answer.get("picks", [])), "5 reasons" if len(answer.get("picks", [])) == 5 else f"{len(answer.get('picks', []))} picks with a reason")

    # ── the skill itself, read from the repository ────────────────────────────
    status, skill = get("/api/gamedev?path=skills/godot/godot-2d-movement/SKILL.md")
    rec("a skill opens from the repository", status == 200 and "move_and_slide" in skill.get("text", ""), f"{len(skill.get('text', ''))} characters · {skill.get('title')}")
    rec("the skill carries its own headers, credit and license", skill.get("license") == "Apache-2.0" and "github.com/gamedev-skills" in skill.get("source", ""), skill.get("source", "")[:60])
    rec("the description is the whole block, not one line", len(skill.get("description", "")) > 160, skill.get("description", "")[:70])
    status, _ = get("/api/gamedev?path=../../etc/passwd")
    rec("a path that is not a skill is refused", status == 404, f"{status}")

    # ── nothing of theirs is vendored here ────────────────────────────────────
    vendored = []
    for root, _dirs, files in os.walk(os.path.join(REPO, "src")):
        for name in files:
            if name == "SKILL.md":
                vendored.append(os.path.join(root, name))
    rec("no skill file is copied into the project", not vendored, "read from GitHub at request time" if not vendored else "; ".join(vendored[:2]))

    # ── the radar keeps one row per repository ────────────────────────────────
    radar = open(os.path.join(REPO, "src/agent/repo-radar.ts"), encoding="utf-8").read()
    rec("the radar has the row, marked as added", "gamedev-skills/awesome-gamedev-agent-skills" in radar and '"added"' in radar, "one row with the credit")

    # ── the agent uses it ─────────────────────────────────────────────────────
    email = f"t70-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    signup = urllib.request.Request(BASE + "/api/auth/signup", data=json.dumps({"email": email, "password": "test-pass-123", "name": "T70", "terms": True}).encode(), method="POST")
    signup.add_header("content-type", "application/json")
    signup.add_header("x-forwarded-for", "10.4.4.4")
    try:
        opener.open(signup, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    cookie = "; ".join(f"{c.name}={c.value}" for c in jar)
    subprocess.run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)

    ask = urllib.request.Request(BASE + "/api/agent", data=json.dumps({"messages": [{"role": "user", "content": "sawb liya player controller f Godot 4 b double jump, 3tini l-code gdscript"}], "mode": "deep"}).encode(), method="POST")
    ask.add_header("content-type", "application/json")
    ask.add_header("cookie", cookie)
    steps: list[str] = []
    answer = ""
    with urllib.request.urlopen(ask, timeout=280) as stream:
        for raw in stream:
            line = raw.decode().strip()
            if not line.startswith("data:"):
                continue
            try:
                event = json.loads(line[5:])
            except Exception:
                continue
            if event.get("type") == "step":
                steps.append(event.get("tool", ""))
            if event.get("type") == "answer":
                answer = event.get("text", "")
    rec("the agent reaches for the skill", "gamedev_skill" in steps, " · ".join(steps) or "no steps")
    code = "```" in answer or re.search(r"\b(func _physics_process|extends CharacterBody2D|void Update|public class)", answer)
    rec("it writes the code, not a link", bool(code) and len(answer) > 300, f"{len(answer)} characters, code: {bool(code)}")
    rec("it credits the catalogue", "gamedev-skills" in answer or "awesome-gamedev" in answer, "credit in the answer")
    rec("it keeps Godot 4 right", "CharacterBody2D" in answer and not re.search(r"var velocity\s*[:=]", answer), "no redeclared velocity" if not re.search(r"var velocity\s*[:=]", answer) else "redeclared velocity")

    # ── in a real browser, signed out ─────────────────────────────────────────
    with sync_playwright() as play:
        browser = play.chromium.launch()
        page = browser.new_context(viewport={"width": 1440, "height": 1000}).new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE + "/gamedev", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector(".gd-ask", timeout=60_000)
        page.wait_for_timeout(1200)
        rec("the page is public", "/login" not in page.url, page.url.replace(BASE, ""))
        rec("the catalogue is browsable", page.locator(".gd-cat").count() >= 8, f"{page.locator('.gd-cat').count()} families")
        page.fill(".gd-field input", "platformer f Godot b double jump")
        page.keyboard.press("Enter")
        page.wait_for_selector(".gd-picks", timeout=60_000)
        page.wait_for_timeout(500)
        rec("the router answers in the page", page.locator(".gd-picks li").count() >= 2, f"{page.locator('.gd-picks li').count()} picks")
        page.screenshot(path=f"{SHOTS}/t70-gamedev.png")
        page.locator(".gd-picks button").nth(2).click()
        page.wait_for_selector(".gd-paper", timeout=90_000)
        page.wait_for_timeout(700)
        shown = page.inner_text(".gd-paper")
        rec("the skill opens inside Zin", len(shown) > 1_500 and page.locator(".gd-paper pre").count() >= 1, f"{len(shown)} characters, {page.locator('.gd-paper pre').count()} code blocks")
        rec("the reader says whose words these are", "Apache-2.0" in page.inner_text(".gd-reader-bar"), "read-only · Apache-2.0")
        page.screenshot(path=f"{SHOTS}/t70-skill.png")
        rec("no console errors", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT70: {passed}/{len(results)}")
    with open("/home/user/reports/t70-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
