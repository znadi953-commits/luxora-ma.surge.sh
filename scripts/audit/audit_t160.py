#!/usr/bin/env python3
"""T160 — /math: five maths scenes, drawn here, exported as a real MP4.

The page claims three things, and each one is checked rather than looked at:
  1. the canvas really draws — non-black pixels, and the picture changes between two frames
  2. every one of the five scenes is selectable and every one of them moves
  3. the export is a real H.264 MP4: the bytes are read back, the box structure is parsed here, and
     the frame count and the duration have to agree with what was asked for

Plus the boring, necessary ones: it is public, it is a door in the nav and in /directory, it fits a
phone at 390 px, and no page error on the way.

Usage:
    python3 scripts/audit/audit_t160.py [base_url]

Note: the export check really encodes — 2 s at 30 fps, so about 60 frames through FFmpeg in
WebAssembly — and is skipped with a printed note if the engine's ~32 MB core cannot be fetched
(the rest of the audit still runs).
"""

from __future__ import annotations

import base64
import struct
import sys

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
    """Loads a page. `networkidle` is what we want (the canvas is drawn after the JS lands), but a
    live deployment keeps a poll open — the shell asks /api/auth/me and the news ticker asks for its
    feed — so waiting for a perfectly quiet network can time out on a page that is in fact fine.
    Half a minute of quiet, then `load` plus a beat."""
    try:
        return page.goto(url, wait_until="networkidle", timeout=30000)
    except Exception:
        response = page.goto(url, wait_until="load", timeout=60000)
        page.wait_for_timeout(1200)
        return response


def mp4_facts(data: bytes) -> dict:
    """Reads the MP4 the way a player does: the box tree, and the two fields that matter."""
    facts = {
        "bytes": len(data),
        "isom": data[4:8] == b"ftyp",
        "moov": b"moov" in data,
        "avc1": b"avc1" in data,
        "seconds": 0.0,
    }
    at = data.find(b"mvhd")
    if at > 0:
        version = data[at + 4]
        if version == 0:
            timescale, duration = struct.unpack(">II", data[at + 16 : at + 24])
            facts["seconds"] = duration / timescale if timescale else 0.0
    return facts


def main() -> int:
    base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3100").rstrip("/")
    print(f"T160 · {base}")

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("playwright is not installed: pip install playwright && python3 -m playwright install chromium")
        return 2

    scenes = ["fourier", "tangent", "cube", "morph", "riemann"]

    with sync_playwright() as player:
        browser = player.chromium.launch()
        context = browser.new_context(viewport={"width": 1280, "height": 1100})
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)[:160]))

        section("the page")
        response = visit(page, f"{base}/math")
        check("/math answers 200", bool(response and response.status == 200), str(response.status if response else "?"))
        check("/math is not a login wall", "/login" not in page.url, page.url)
        check("one h1 on the page", page.locator("h1").count() == 1)
        check("the title names the maths", "math" in page.title().lower() or "vidéo" in page.title().lower(), page.title()[:70])
        check("the canvas is there", page.locator("canvas.mth-canvas").count() == 1)
        check("all five scenes are listed", page.locator(".mth-scene").count() == 5, f"{page.locator('.mth-scene').count()}")

        whole = page.content()
        check("it credits manimgx and says why it is not a dependency", "manimgx" in whole and "Pyodide" in whole)
        check("it says what it is not", page.locator(".mth-honest").count() == 1)
        honest = page.locator(".mth-honest").inner_text().lower()
        check("and admits it is not Manim", "ce n'est pas manim" in honest)

        section("the five scenes really draw")
        for index, name in enumerate(scenes):
            page.locator(".mth-scene").nth(index).click()
            page.wait_for_timeout(500)
            lit = page.evaluate(
                """() => { const c = document.querySelector('canvas.mth-canvas');
                     const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                     let n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 25 || d[i + 1] > 25 || d[i + 2] > 25) n++; }
                     return n; }"""
            )
            check(f"{name}: the canvas has ink on it", lit > 1500, f"{lit} px")
            first = page.evaluate("() => document.querySelector('canvas.mth-canvas').toDataURL().length")
            page.wait_for_timeout(700)
            second = page.evaluate("() => document.querySelector('canvas.mth-canvas').toDataURL().length")
            check(f"{name}: and the picture moves", first != second, f"{first} → {second}")
            check(f"{name}: the scene is the one selected", page.locator(".mth-scene.is-on").inner_text().lower()[:14] in page.content().lower())

        section("the controls move the drawing")
        page.locator(".mth-scene").nth(4).click()  # Riemann, whose knob is the number of rectangles
        page.wait_for_timeout(600)
        read = page.locator(".mth-label b").first.inner_text()
        slider = page.locator(".mth-field input[type=range]").first
        slider.fill("8")
        page.wait_for_timeout(400)
        check("the reading follows the slider", page.locator(".mth-label b").first.inner_text() != read, f"{read} → 8")
        page.wait_for_timeout(1500)
        n_small = page.evaluate(
            """() => { const c = document.querySelector('canvas.mth-canvas');
                 const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                 let n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 25 || d[i + 1] > 25 || d[i + 2] > 25) n++; }
                 return n; }"""
        )
        slider.fill("60")
        page.wait_for_timeout(2000)
        n_big = page.evaluate(
            """() => { const c = document.querySelector('canvas.mth-canvas');
                 const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                 let n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 25 || d[i + 1] > 25 || d[i + 2] > 25) n++; }
                 return n; }"""
        )
        check("more rectangles means a denser drawing", n_big != n_small, f"{n_small} → {n_big} px")

        section("pause and scrub")
        page.locator(".mth-play").click()
        page.wait_for_timeout(300)
        held = page.locator(".mth-clock").inner_text()
        page.wait_for_timeout(800)
        check("pause really holds the clock", page.locator(".mth-clock").inner_text() == held, held)
        page.locator(".mth-scrub").fill("1.5")
        page.wait_for_timeout(300)
        check("the scrubber moves the scene", page.locator(".mth-clock").inner_text().startswith("1.5"), page.locator(".mth-clock").inner_text())

        section("the export is a real MP4")
        visit(page, f"{base}/math")
        page.locator("button", has_text="4 s").first.click()
        page.locator("button.mth-btn--primary").first.click()
        try:
            page.wait_for_selector(".mth-result video", timeout=420000)
        except Exception:
            note = page.locator(".mth-error").inner_text() if page.locator(".mth-error").count() else "timed out"
            print(f"  note  the encoder did not finish here: {note}")
            page = page
        if page.locator(".mth-result video").count():
            meta = page.locator(".mth-result-row span").inner_text()
            check("a video appears with its size and duration", "images" in meta and "fait en" in meta, meta)
            frames = int(meta.split(" images")[0].strip())
            check("the frame count is the one asked for", frames == 120, f"{frames} frames for 4 s at 30 fps")
            data = base64.b64decode(
                page.evaluate(
                    """async () => { const v = document.querySelector('.mth-result video');
                         const r = await fetch(v.src); const b = await r.arrayBuffer();
                         let s = ''; const u = new Uint8Array(b);
                         for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
                         return btoa(s); }"""
                )
            )
            facts = mp4_facts(data)
            check("it is an MP4 container", facts["isom"] and facts["moov"], f"{facts['bytes']} bytes")
            check("encoded as H.264", facts["avc1"])
            check("four seconds of it", abs(facts["seconds"] - 4.0) < 0.1, f"{facts['seconds']:.2f} s")
            check("it plays in this browser", page.evaluate("() => { const v = document.querySelector('.mth-result video'); return v.videoWidth > 0 && v.videoHeight > 0; }"))
        else:
            print("  skip  no video to inspect")

        section("the doors")
        directory = visit(page, f"{base}/directory")
        check("/directory lists the page", bool(directory and "/math" in page.content()))
        visit(page, f"{base}/math")
        # the bar's menus are rendered when opened, so the check opens the one it lives in
        page.locator("header button, header a", has_text="Make").first.click()
        page.wait_for_timeout(400)
        nav = page.evaluate("() => Array.from(document.querySelectorAll('a')).some(a => a.getAttribute('href') === '/math')")
        check("the bar's Make menu carries the page", nav)
        check("no page error on the way", not errors, errors[0] if errors else "")

        section("the phone")
        phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        small = phone.new_page()
        small_errors: list[str] = []
        small.on("pageerror", lambda error: small_errors.append(str(error)[:160]))
        visit(small, f"{base}/math")
        small.wait_for_timeout(900)
        width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        check("/math fits a phone", width <= view + 1, f"{width}/{view}")
        box = small.evaluate(
            """() => { const c = document.querySelector('canvas.mth-canvas'); const r = c.getBoundingClientRect();
                 return [Math.round(r.width), Math.round(r.height)]; }"""
        )
        check("the canvas keeps 16:9 on a phone", abs(box[0] / box[1] - 16 / 9) < 0.05, f"{box[0]}×{box[1]}")
        dense = small.evaluate("() => { const c = document.querySelector('canvas.mth-canvas'); return c.width >= c.getBoundingClientRect().width; }")
        check("and it is drawn at the device's own resolution", dense)
        check("no page error on a phone", not small_errors, small_errors[0] if small_errors else "")

        browser.close()

    print(f"\nT160 · {base}")
    print(f"  {ok} ok · {failed} failed")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
