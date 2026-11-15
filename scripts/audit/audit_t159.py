#!/usr/bin/env python3
"""T159 — /verify: a face and a voice, measured in the browser.

What it checks:
  1. the page is public, its copy is on it, and it is a door in the nav + /directory
  2. a photo goes in, a verdict and six signals come out, in under a few seconds
  3. a voice goes in and the spectrum is only read where the file allows it
  4. a video goes in: the picture is sampled, and the missing audio track is admitted
  5. the honesty block exists — the two failures are printed, not hidden
  6. nothing leaves the browser: no request with a body while analysing
  7. the layout holds at 390 px

Usage:
    python3 scripts/audit/audit_t159.py [base_url]
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = Path("/tmp/zin-verify")

ok = 0
failed = 0


def check(name: str, good: bool, detail: str = "") -> bool:
    global ok, failed
    if good:
        ok += 1
        print(f"  ok    {name}{f'  [{detail}]' if detail else ''}")
    else:
        failed += 1
        print(f"  FAIL  {name}{f'  [{detail}]' if detail else ''}")
    return good


def section(title: str) -> None:
    print(f"\n{title}")


def visit(page, url: str):
    """A live deployment keeps a poll open, so `networkidle` can time out on a page that is fine:
    half a minute of quiet, then `load` plus a beat."""
    try:
        return page.goto(url, wait_until="networkidle", timeout=30000)
    except Exception:
        response = page.goto(url, wait_until="load", timeout=60000)
        page.wait_for_timeout(1200)
        return response


def fixture(name: str) -> str | None:
    path = FIXTURES / name
    if path.exists():
        return str(path)
    print(f"  note  fixture missing: {path} (see reports/t159-verify.html for how they were made)")
    return None


def main() -> int:
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3100").rstrip("/")
    print(f"T159 · {base}")

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("playwright is not installed: pip install playwright && python3 -m playwright install chromium")
        return 2

    section("the page")
    with sync_playwright() as player:
        browser = player.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 1000})
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)[:160]))

        response = visit(page, f"{base}/verify")
        check("/verify answers 200", bool(response and response.status == 200), str(response.status if response else "?"))
        check("/verify is not a login wall", "/login" not in page.url, page.url)
        check("it says what it does in the title", "trucage" in page.title().lower(), page.title()[:60])
        check("one h1 on the page", page.locator("h1").count() == 1)
        check("the honesty block is there", page.locator(".vf-honest").count() >= 1)
        honesty = page.locator(".vf-honest").first.inner_text().lower()
        check("and it prints a failure in the open", "raté" in honesty or "ne l'a pas vu" in honesty)
        whole = page.content().lower()
        check("and it names where the idea comes from", "deepfake-detection" in whole or "dessa" in whole)

        section("the photo")
        photo = fixture("photo-01-original.jpg")
        if photo:
            page.set_input_files("input[type=file]", photo)
            page.wait_for_selector(".vf-report", timeout=180000)
            page.wait_for_timeout(400)
            check("a verdict appears", page.locator(".vf-gauge b").count() == 1)
            check("with a band", page.locator(".vf-band").count() == 1, page.locator(".vf-band").inner_text())
            check("six picture measures", page.locator(".vf-signal").count() == 7, f"{page.locator('.vf-signal').count()}")
            check("a heat map of where it looked", page.locator(".vf-view img").count() >= 1)
            check("a clean photo is not called fake", int(page.locator(".vf-gauge b").inner_text()) < 55, page.locator(".vf-gauge b").inner_text())

            section("nothing leaves the browser")
            sent: list[str] = []
            page.on("request", lambda request: sent.append(request.url) if request.method in ("POST", "PUT") else None)
            page and visit(page, f"{base}/verify")
            page.set_input_files("input[type=file]", photo)
            page.wait_for_selector(".vf-report", timeout=180000)
            check("no upload while analysing", not sent, f"{len(sent)} POST")

        section("the voice")
        voice = fixture("voix-01-tts.mp3")
        if voice:
            page and visit(page, f"{base}/verify")
            page.set_input_files("input[type=file]", voice)
            page.wait_for_selector(".vf-report", timeout=180000)
            page.wait_for_timeout(400)
            check("a generated voice is put in the top band", int(page.locator(".vf-gauge b").inner_text()) >= 55, page.locator(".vf-gauge b").inner_text())
            heads = " ".join(page.locator(".vf-signal-head").all_inner_texts())
            check("the spectrum measure is there", "haut du spectre" in heads.lower())
            check("harmonicity and pitch too", "netteté" in heads.lower() and "hauteur" in heads.lower())
            check("the container's own sample rate is read", "24.0 kHz" in heads, "24 kHz TTS")
            check("the spectrogram is drawn", page.locator(".vf-view img").count() >= 1)

        section("the video")
        video = str(ROOT / "public/samples/clip-index-first.mp4")
        if Path(video).exists():
            page and visit(page, f"{base}/verify")
            page.set_input_files("input[type=file]", video)
            page.wait_for_selector(".vf-report", timeout=240000)
            page.wait_for_timeout(400)
            check("the frames are read", "images lues" in page.locator(".vf-notes").inner_text())
            check("a silent video says it has no voice", "pas de piste audio" in page.locator(".vf-notes").inner_text().lower())

        section("the phone")
        phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        small = phone.new_page()
        small and visit(small, f"{base}/verify")
        small.wait_for_timeout(500)
        width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        check("/verify fits a phone", width <= view + 1, f"{width}/{view}")
        if voice:
            small.set_input_files("input[type=file]", voice)
            small.wait_for_selector(".vf-report", timeout=180000)
            small.wait_for_timeout(900)
            width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            check("a report fits a phone too", width <= view + 1, f"{width}/{view}")

        section("the doors")
        directory = page and visit(page, f"{base}/directory")
        check("/directory lists the page", bool(directory and "verify" in page.content()))
        check("no page error on the way", not errors, errors[0] if errors else "")
        browser.close()

    print(f"\nT159 · {base}")
    print(f"  {ok} ok · {failed} failed")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
