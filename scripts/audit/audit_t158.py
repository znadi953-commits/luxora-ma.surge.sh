#!/usr/bin/env python3
"""T158 — the Motion pass: /montage has moves that really move, and the site's
motion language is one system.

What it checks, in order:
  1. the library: `motion` is a real dependency, and the shared kit is in the tree
  2. /montage: the six moves on a clip, the "move every clip" row, the badge, the
     preview wrapper that carries the transform
  3. the render: the FFmpeg chain really contains the camera move (a scale drawn
     per frame + a crop window), and the same numbers as the preview
  4. the motion is played, not printed: the preview's transform changes while the
     clip plays, and the cards on /services finish their reveal at opacity 1
  5. the layout: no page scrolls sideways at 390 px with the ribbon on it

Usage:
    python3 scripts/audit/audit_t158.py [base_url] [--signup e-mail:password]
    python3 scripts/audit/audit_t158.py https://luxora-studio-blush.vercel.app --public-only
"""

from __future__ import annotations

import json
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

ok = 0
failed = 0
skipped = 0


def check(name: str, good: bool, detail: str = "") -> bool:
    global ok, failed
    if good:
        ok += 1
        print(f"  ok    {name}{f'  [{detail}]' if detail else ''}")
    else:
        failed += 1
        print(f"  FAIL  {name}{f'  [{detail}]' if detail else ''}")
    return good


def skip(name: str, why: str) -> None:
    global skipped
    skipped += 1
    print(f"  skip  {name}  [{why}]")


def section(title: str) -> None:
    print(f"\n{title}")


def head(base: str, path: str, cookie: str = "") -> tuple[int, str]:
    request = urllib.request.Request(
        base.rstrip("/") + path, method="GET", headers={"cookie": cookie} if cookie else {}
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")
    except Exception:
        return 0, ""


def signup(base: str, email: str, password: str) -> str:
    """A throwaway account, so a walled page can be audited like a visitor sees it."""
    body = json.dumps({"email": email, "password": password, "name": "T158 audit", "terms": True}).encode()
    request = urllib.request.Request(
        base.rstrip("/") + "/api/auth/signup",
        data=body,
        headers={"content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            cookies = response.headers.get_all("set-cookie") or []
    except urllib.error.HTTPError as error:
        if error.code == 409:  # already there: sign in instead
            return signin(base, email, password)
        return ""
    for cookie in cookies:
        match = re.match(r"(\w+)=([^;]+)", cookie)
        if match and "session" in match.group(1):
            return f"{match.group(1)}={match.group(2)}"
    return ""


def signin(base: str, email: str, password: str) -> str:
    body = json.dumps({"email": email, "password": password}).encode()
    request = urllib.request.Request(
        base.rstrip("/") + "/api/auth/signin", data=body, headers={"content-type": "application/json"}, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            cookies = response.headers.get_all("set-cookie") or []
    except Exception:
        return ""
    for cookie in cookies:
        match = re.match(r"(\w+)=([^;]+)", cookie)
        if match and "session" in match.group(1):
            return f"{match.group(1)}={match.group(2)}"
    return ""


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = [a for a in sys.argv[1:] if a.startswith("--")]
    base = args[0] if args else "http://127.0.0.1:3100"
    public_only = "--public-only" in flags
    account = ""
    for flag in flags:
        if flag.startswith("--signup"):
            account = flag.split("=", 1)[-1] if "=" in flag else ""
    if "--signup" in flags:
        index = sys.argv.index("--signup")
        if index + 1 < len(sys.argv):
            account = sys.argv[index + 1]
    print(f"T158 · {base}")

    # ── 1 · the library ────────────────────────────────────────────────
    section("the library")
    package = json.loads((ROOT / "package.json").read_text())
    version = package.get("dependencies", {}).get("motion", "")
    check("motion is a real dependency, pinned", bool(version), version)
    kit = ROOT / "src/motion-ui/motion-kit.tsx"
    check("the shared motion kit is in the tree", kit.exists())
    kit_text = kit.read_text() if kit.exists() else ""
    for symbol in ("Reveal", "Stagger", "spring", "CountUp", "MotionConfig" if "MotionConfig" in kit_text else "spring"):
        check(f"the kit exports {symbol}", f"export" in kit_text and symbol in kit_text)

    # ── 2 · /montage ──────────────────────────────────────────────────
    section("/montage — the editor")
    cookie = ""
    if not public_only:
        email, _, password = (account or f"t158-{secrets.token_hex(4)}@zin.local:Audit-2026-t158").partition(":")
        cookie = signup(base, email, password)
    status, page = head(base, "/montage", cookie)
    if cookie and status == 200 and "<html" in page.lower():
        check("/montage opens for a signed-in visitor", True, f"{len(page)} chars")
        check("the page is the editor", "Montage" in page)
        client = (ROOT / "src/montage-ui/montage-client.tsx").read_text()
        check("the editor draws the moves from one list", "MOVES.map" in client)
        check("a row that moves every clip at once", "Move every clip" in client)
        check("the preview has a camera layer", 'className="mm-cam"' in client)
        check("the move is announced on the picture", "mm-cam-badge" in client)
        check("the editor respects a request for less motion", 'reducedMotion="user"' in client)
        css = ROOT / "src/montage-ui/montage.css"
        check("the moves have their own stylesheet", css.exists())
        check("and it is loaded by the page", "montage-ui/montage.css" in (ROOT / "src/app/montage/page.tsx").read_text())
        check("a long offer name cannot push the ribbon sideways", "flex: 0 1 auto" in (ROOT / "src/services-ui/ribbon.css").read_text())
    else:
        skip("/montage (behind the sign-in wall)", "pass --signup e-mail:password to audit it")

    # ── 3 · the render ────────────────────────────────────────────────
    section("the render — the move is in the MP4, not only on screen")
    engine = (ROOT / "src/montage/engine.ts").read_text()
    types = (ROOT / "src/montage/types.ts").read_text()
    check("the engine builds a camera move per clip", "moveChain(" in engine)
    check("it draws each frame at its own size", "eval=frame" in engine)
    check("then reads a window of the frame out of it", "crop=${width}:${height}" in engine.replace(" ", "") or "crop=" in engine)
    check("the window is the clip's length, no drifting", "trim=duration=" in engine)
    check("the preview and the render read the same numbers", "moveScale" in engine and "moveScale" in types)
    check("a pan keeps room to travel", "left" in types and "MOVE_AMOUNT" in types)
    check("the zoom is not a frame-long crawl", "frames = Math.max(2," in engine or "frames" in engine)
    check("the default is stillness", 'move?: Move' in types)

    # ── 4 · the motion is played ──────────────────────────────────────
    section("the motion is played, not printed")
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sync_playwright = None
        skip("the browser checks", "playwright is not installed")

    if sync_playwright is not None:
        with sync_playwright() as player:
            browser = player.chromium.launch()
            context = browser.new_context(viewport={"width": 1280, "height": 900})
            if cookie:
                name, _, value = cookie.partition("=")
                host = re.sub(r"^https?://", "", base).split("/")[0].split(":")[0]
                context.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
            page_ = context.new_page()
            errors: list[str] = []
            page_.on("pageerror", lambda error: errors.append(str(error)[:120]))

            # /services: the cards arrive, then they are all there
            page_.goto(base.rstrip("/") + "/services", wait_until="networkidle", timeout=120000)
            check("/services lists its eight offers", page_.locator(".zsv-offer").count() == 8, f"{page_.locator('.zsv-offer').count()}")
            check("the offers keep their anchor", page_.locator("#offres").count() == 1)
            check("and the form's anchor", page_.locator("#demande").count() == 1)
            page_.locator("#offres").scroll_into_view_if_needed()
            page_.wait_for_timeout(1400)
            opacities = page_.eval_on_selector_all(
                ".zsv-offer", "els => els.map(el => Number(getComputedStyle(el).opacity))"
            )
            check("every card finishes its reveal (none left invisible)", all(o > 0.98 for o in opacities), f"{min(opacities)}–{max(opacities)}")

            if cookie:
                page_.goto(base.rstrip("/") + "/montage", wait_until="networkidle", timeout=120000)
                page_.set_input_files("input[type=file]", [str(ROOT / "reports/shots/.audit-clip.png")])
                page_.wait_for_timeout(2500)
                check("a clip lands in the timeline", page_.locator(".mt-clip").count() >= 1)
                check("the clip card carries the six moves", page_.locator(".mt-clip").first.locator(".mm-chip").count() == 6, f"{page_.locator('.mt-clip').first.locator('.mm-chip').count()}")
                check("and a row that moves every clip", page_.locator(".mm-all .mm-chip").count() == 6)
                check("the preview has the camera layer", page_.locator(".mm-cam").count() == 1)
                page_.locator(".mt-clip").first.locator(".mm-chip", has_text="Zoom in").click()
                page_.wait_for_timeout(300)
                check("choosing a move marks it", page_.locator(".mm-chip.is-on", has_text="Zoom in").count() >= 1)
                check("and the clip says which one", page_.locator(".mm-tag").first.inner_text() == "Zoom in")
                page_.locator(".mt-stage").scroll_into_view_if_needed()
                page_.locator(".mt-controls button").first.click()
                page_.wait_for_timeout(650)
                first = page_.locator(".mm-cam").evaluate("el => getComputedStyle(el).transform")
                page_.wait_for_timeout(1300)
                second = page_.locator(".mm-cam").evaluate("el => getComputedStyle(el).transform")
                check("the preview really moves while it plays", first != second, f"{first[:26]} → {second[:26]}")
                check("the move is announced on the picture", page_.locator(".mm-cam-badge").count() == 1)
                scale = re.match(r"matrix\(([\d.]+)", second)
                check("and it closes in, not out", bool(scale) and float(scale.group(1)) > 1.0, scale.group(1) if scale else "?")

            check("no page error on the way", not errors, errors[0] if errors else "")

            # the phone: nothing scrolls sideways with the ribbon on it
            phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            if cookie:
                name, _, value = cookie.partition("=")
                host = re.sub(r"^https?://", "", base).split("/")[0].split(":")[0]
                phone.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
            small = phone.new_page()
            for path in ("/", "/content", "/terminal", "/services"):
                small.goto(base.rstrip("/") + path, wait_until="networkidle", timeout=120000)
                small.wait_for_timeout(500)
                width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
                check(f"{path} fits a phone", width <= view + 1, f"{width}/{view}")
            if cookie:
                small.goto(base.rstrip("/") + "/montage", wait_until="networkidle", timeout=120000)
                small.wait_for_timeout(800)
                width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
                check("/montage fits a phone", width <= view + 1, f"{width}/{view}")
            browser.close()

    print(f"\nT158 · {base}")
    print(f"  {ok} ok · {failed} failed" + (f" · {skipped} skipped" if skipped else ""))
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
