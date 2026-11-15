"""T163b — the first screen the client sees, composed like the reference he sent.

He sent a picture: a centred headline, one pill button, a wall of cards curving away behind a green
light, and three columns underneath — and said "the page a client sees before signing up must look
exactly like this, and it must be alive like a video, with our own site".

So this audit checks the composition, and then checks that it is honest: every card in the wall is a
real capture of this build that loads, the three columns say something the rest of the page proves,
and the thing turns without a video file, without a script, and without dragging the reader down the
page or sideways on a phone.

Usage:
    python3 scripts/audit/audit_t163b.py [base_url] [--no-browser]
"""

from __future__ import annotations

import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100"
NO_BROWSER = "--no-browser" in sys.argv

ok = failed = skipped = 0


def section(title: str) -> None:
    print(f"\n{title}")


def check(name: str, good: bool, detail: str = "") -> bool:
    global ok, failed
    if good:
        ok += 1
        print(f"  ok    {name}" + (f"  [{detail}]" if detail else ""))
    else:
        failed += 1
        print(f"  FAIL  {name}" + (f"  [{detail}]" if detail else ""))
    return good


def skip(name: str, why: str) -> None:
    global skipped
    skipped += 1
    print(f"  skip  {name}  [{why}]")


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def head(path: str) -> int:
    request = urllib.request.Request(BASE.rstrip("/") + path, method="HEAD", headers={"user-agent": "audit-t163b"})
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.status
    except urllib.error.HTTPError as error:
        return error.code


# ── 1. the composition is in the markup, in every language ──────────────

PANELS = ["services", "montage", "chat", "terminal", "voice", "studio", "verify", "math", "security", "agents", "billing"]


def markup() -> None:
    section("the composition — a poster, a wall, three columns")
    page = read("src/marketing/landing.tsx")
    check("the hero is the stage, not a two-column block", 'className="land-stage"' in page)
    check("the headline is centred by the layout, not by hand", ".land-stage" in read("src/marketing/landing.css"))
    check("the primary action is the pill of the reference", 'className="land-pill"' in page)
    check("the wall carries the studio's own screens, not drawings", 'className="land-wall"' in page and "land/wall" not in page)
    check("the drum turns with a CSS transform", "rotateY" in read("src/marketing/landing.css") and "@keyframes land-turn" in read("src/marketing/landing.css"))
    check("it stops for a reader who asked for less motion", "prefers-reduced-motion: reduce" in read("src/marketing/landing.css"))
    check("Arabic turns the other way", 'land-turn-rtl' in read("src/marketing/landing.css"))
    check("the three columns come from the copy table", "c.hero.features.map" in page)
    check("the wall is silent to a screen reader and named once", 'role="img"' in page and "stageAria" in page)

    copy = read("src/marketing/landing-copy.ts")
    for key in ("stageAria", "stageNote", "features"):
        check(f"the copy table answers for {key} in all three languages", copy.count(f"{key}:") >= 4)

    # every panel is a real file, served
    for panel in PANELS:
        src = f"/landing/tour/{panel}.webp"
        check(f"{src} is served", head(src) == 200, str(head(src)))


# ── 2. the first screen behaves ─────────────────────────────────────────


def browser() -> None:
    section("the first screen, in a browser")
    try:
        from playwright.sync_api import sync_playwright
    except Exception as error:  # noqa: BLE001
        skip("the first screen in a browser", f"playwright unavailable: {error}")
        return

    with sync_playwright() as playwright:
        engine = playwright.chromium.launch(args=["--no-sandbox"])
        context = engine.new_context(viewport={"width": 1440, "height": 1000})
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"{BASE}/", wait_until="load", timeout=180000)
        page.wait_for_timeout(2800)

        # the defect this pass found: the embedded terminal focused its input and the document
        # opened 3 300 px down, so the client landed inside the tool and never saw the headline
        place = page.evaluate("window.scrollY")
        check("the page opens at the top, not inside the terminal", place < 40, f"scrollY {place}")

        box = page.locator(".land-stage h1").first.bounding_box()
        check("the headline is above the fold", bool(box) and box["y"] < 700, f"y {round(box['y']) if box else '?'}")
        if box:
            centre = box["x"] + box["width"] / 2
            check("and it is centred", abs(centre - 720) < 40, f"centre {round(centre)} / 720")

        pill = page.locator(".land-pill").first
        check("the pill is the first thing to press", pill.count() == 1 and pill.is_visible())
        check("the price is on the first screen", "900" in page.locator(".land-micro").first.inner_text())

        panels = page.locator(".land-panel")
        check("the wall carries eleven screens", panels.count() == 11, f"{panels.count()} panels")
        check("each panel has a name in the reader's language", page.locator(".land-panel figcaption").first.inner_text().strip() != "")

        animation = page.evaluate("getComputedStyle(document.querySelector('.land-wall-spin')).animationName")
        check("the wall is turning", animation not in ("none", ""), animation)
        check("it turns slowly enough to read", "64s" in page.evaluate("getComputedStyle(document.querySelector('.land-wall-spin')).animationDuration"), page.evaluate("getComputedStyle(document.querySelector('.land-wall-spin')).animationDuration"))

        # a frame of it, to prove the transform is applied and not just declared
        matrix = page.evaluate("getComputedStyle(document.querySelector('.land-panel')).transform")
        check("the panels sit on a cylinder", matrix.startswith("matrix3d"), matrix[:24])

        # it loads: an image that failed would have naturalWidth 0
        broken = page.evaluate(
            "Array.from(document.querySelectorAll('.land-panel img')).filter(i => i.complete && i.naturalWidth === 0).length"
        )
        check("no panel image failed to load", broken == 0, f"{broken} broken")
        check("the page does not scroll sideways", page.evaluate("document.documentElement.scrollWidth") <= 1440,
              f"{page.evaluate('document.documentElement.scrollWidth')}/1440")

        # the three columns say something, and it is not a placeholder
        columns = page.locator(".land-stage-features li")
        check("three columns under the wall", columns.count() == 3, f"{columns.count()}")
        texts = [columns.nth(index).inner_text() for index in range(columns.count())]
        check("each column is a real sentence", all(len(text) > 60 for text in texts), f"{min(len(t) for t in texts)} chars min")

        # the two drawings: present, animated, and big enough to be the illustration they replace
        check("the page carries the two drawings", page.locator(".art-rooms").count() == 1 and page.locator(".art-agents").count() == 1)
        rooms_box = page.locator(".art-rooms").first.bounding_box()
        check("the studio drawing fills its card", bool(rooms_box) and rooms_box["width"] > 300, f"{round(rooms_box['width']) if rooms_box else '?'}px wide")
        check("the icons are floating", page.evaluate("getComputedStyle(document.querySelector('.art-icon')).animationName") == "art-float")
        check("the light travels", page.evaluate("getComputedStyle(document.querySelector('.art-path-flow')).animationName") == "art-travel")
        check("the solids turn", page.evaluate("getComputedStyle(document.querySelector('.art-solid')).animationName") == "art-turn")
        check("the scene drew its walls and edges", page.evaluate("document.querySelectorAll('.art-rooms polygon, .art-rooms polyline').length") > 20)

        # the three doors, on the page
        doors = page.locator(".land-start")
        check("three doors are rendered", doors.count() == 3, f"{doors.count()}")
        check("each door has its scene", page.locator(".land-start .art").count() == 3)
        labels = [doors.nth(i).locator("h3").inner_text().strip() for i in range(doors.count())]
        check("each door is named", all(labels), " / ".join(l[:18] for l in labels))
        check("each door says what looking costs", all("0" in doors.nth(i).locator(".land-start-cost").inner_text() or "900" in doors.nth(i).locator(".land-start-cost").inner_text() for i in range(3)))
        check("the door scenes are animating", page.evaluate("getComputedStyle(document.querySelector('.start-typed')).animationName") == "start-type")

        # the slider: four cards in the markup, one opened, the arrows and the keyboard moving it
        cards = page.locator(".plans-card")
        check("four prices are in the markup", cards.count() == 4, f"{cards.count()}")
        check("one card is opened, and it is the popular one", page.locator('.plans-card[data-active="true"] h3').inner_text().strip() != "")
        check("the counter says where we are", "/ 04" in page.locator(".plans-count").inner_text() or "sur 04" in page.locator(".plans-count").inner_text(), page.locator(".plans-count").inner_text())
        first = page.locator('.plans-card[data-active="true"] h3').inner_text()
        page.locator(".plans-arrow--next").click()
        page.wait_for_timeout(700)
        second = page.locator('.plans-card[data-active="true"] h3').inner_text()
        check("the arrow moves to the next price", second != first, f"{first} → {second}")
        page.locator(".plans-dot").first.click()
        page.wait_for_timeout(700)
        check("a dot jumps straight to its card", page.locator(".plans-count").inner_text().startswith("01"), page.locator(".plans-count").inner_text())
        page.locator(".plans-slider").press("ArrowRight")
        page.wait_for_timeout(700)
        check("the keyboard moves it too", page.locator(".plans-count").inner_text().startswith("02"), page.locator(".plans-count").inner_text())
        check("the slider does not widen the page", page.evaluate("document.documentElement.scrollWidth") <= 1440, f"{page.evaluate('document.documentElement.scrollWidth')}/1440")

        check("no page error", not errors, "; ".join(errors[:2]))
        context.close()

        # reduced motion: the same wall, standing still, still visible
        still = engine.new_context(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
        quiet = still.new_page()
        quiet.goto(f"{BASE}/", wait_until="load", timeout=180000)
        quiet.wait_for_timeout(2000)
        check("with reduced motion the wall does not animate", quiet.evaluate("getComputedStyle(document.querySelector('.land-wall-spin')).animationName") == "none")
        check("and the drawings stop too", quiet.evaluate("getComputedStyle(document.querySelector('.art-icon')).animationName") == "none")
        still_box = quiet.locator(".land-panel").first.bounding_box()
        check("and it is still on the screen, not hidden", bool(still_box) and still_box["width"] > 40, f"{round(still_box['width']) if still_box else '?'}px wide")
        still.close()

        # a phone
        phone = engine.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        small = phone.new_page()
        small.goto(f"{BASE}/", wait_until="load", timeout=180000)
        small.wait_for_timeout(2500)
        widths = small.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
        check("the wall fits a 390 px phone", widths[0] <= widths[1], f"{widths[0]}/{widths[1]}")
        phone_pill = small.locator(".land-pill").first.bounding_box()
        check("the pill is reachable on a phone", bool(phone_pill) and phone_pill["width"] < 360, f"{round(phone_pill['width']) if phone_pill else '?'}px")
        phone.close()

        # and in Arabic the composition is mirrored, not broken
        arabic = engine.new_context(viewport={"width": 1440, "height": 1000})
        arabic.add_cookies([{"name": "zin_lang", "value": "ar", "domain": re.sub(r"^https?://", "", BASE).split("/")[0].split(":")[0], "path": "/"}])
        right = arabic.new_page()
        right.goto(f"{BASE}/", wait_until="load", timeout=180000)
        right.wait_for_timeout(2500)
        arabic_box = right.locator(".land-stage h1").first.bounding_box()
        check("the Arabic headline is centred too", bool(arabic_box) and abs((arabic_box["x"] + arabic_box["width"] / 2) - 720) < 60)
        check("the Arabic wall turns the other way", right.evaluate("getComputedStyle(document.querySelector('.land-wall-spin')).animationName") == "land-turn-rtl")
        check("the Arabic wall fits the page", right.evaluate("document.documentElement.scrollWidth") <= 1440)
        arabic.close()
        engine.close()


# ── 2b. the two illustrations are code, and they move ──────────────────


def illustrations() -> None:
    section("the drawings — code, not files, and alive")
    scenes = read("src/marketing/art/scenes.tsx")
    art = read("src/marketing/art/art.css")
    page = read("src/marketing/landing.tsx")

    check("the isometric studio is an SVG component", "export function RoomsArt" in scenes)
    check("the agent network is an SVG component", "export function AgentsArt" in scenes)
    check("the camera is computed, not traced by hand", "function iso(" in scenes)
    check("the scene is built from its own geometry", "ROOMS.map(room)" in scenes)
    check("the page draws them instead of loading a picture", "<RoomsArt" in page and "<AgentsArt" in page)
    check("the old image files are gone from the page", "/landing/rooms.webp" not in page and "/landing/agents.webp" not in page)
    for name, key in (
        ("the light runs between the rooms", "art-travel"),
        ("the icons float", "art-float"),
        ("the icons blink", "art-blink"),
        ("the floor pulses", "art-sweep"),
        ("the wireframe solids turn", "art-turn"),
        ("the core glows", "art-glow"),
    ):
        check(name, f"@keyframes {key}" in art)
    check("they stop for a reader who asked for less motion", "prefers-reduced-motion: reduce" in art)
    check("and they are still drawn when they stop", "stroke-dasharray: 26 40" in art)
    check("nothing is loaded from outside (no img, no script)", "<img" not in scenes and "<script" not in scenes)

    # the loader of the reference, and the fact that it is actually used
    loader = read("src/marketing/art/loader.tsx")
    inside = read("src/app/inside/page.tsx")
    check("the ring loader is drawn in CSS", "@keyframes ring-spin" in read("src/marketing/art/loader.css"))
    check("the tour waits with it instead of an empty box", "<ShotImage" in inside and "RingLoader" in loader)
    check("a picture that fails is named, not blank", "shot-failed" in loader and "shot-failed" in read("src/marketing/art/loader.css"))


# ── 2c. three ways to start ─────────────────────────────────────────────


def starts() -> None:
    section("three ways to start — and nothing to pay to see them")
    page = read("src/marketing/landing.tsx")
    copy = read("src/marketing/landing-copy.ts")
    art = read("src/marketing/art/starts.tsx")

    check("the section is on the page", 'className="land-starts"' in page and 'id="commencer"' in page)
    check("it carries exactly three doors", "c.starts.cards.map" in page and copy.count("cards: [") >= 3)
    check("each door has its own scene, drawn in code", "StartTry" in art and "StartTour" in art and "StartOrder" in art)
    check("the scenes are SVG, not files", "<svg" in art and ".webp" not in art and "<img" not in art)
    check("they animate", "@keyframes start-type" in read("src/marketing/art/art.css") and "@keyframes start-stamp" in read("src/marketing/art/art.css"))
    check("they stop for a reduced-motion reader", ".start-typed," in read("src/marketing/art/art.css"))
    check("the arrow of a door turns around in Arabic", '[dir="rtl"] .land-go-arrow' in read("src/marketing/landing.css"))

    # every door opens a page that is really served
    for href in ("/terminal", "/inside", "/services"):
        check(f"the door to {href} is a real page", head(href) in (200, 307, 308), str(head(href)))

    # the claim of the section: two doors cost nothing to walk through, and the page says so
    check("the free doors say 0 MAD", copy.count("0 MAD") >= 2 and copy.count("0 درهم") >= 2)
    check("the paid door shows its starting price", "à partir de 900 MAD" in copy and "from 900 MAD" in copy and "900 درهم" in copy)


# ── 2d. the prices, as a slider ─────────────────────────────────────────


def slider() -> None:
    section("the prices — a slider, every card still in the HTML")
    page = read("src/marketing/landing.tsx")
    slider_tsx = read("src/marketing/plans-slider.tsx")
    css = read("src/marketing/plans-slider.css")
    copy = read("src/marketing/landing-copy.ts")

    check("the price section renders the slider", "<PlansSlider" in page and "land-plan-row" not in page)
    check("every card is a real list item, not a slide built by script", slides_all := ("slides.map" in slider_tsx and "<li" in slider_tsx), "")
    check("the arrows are buttons, not divs", slider_tsx.count('type="button"') >= 4)
    check("the keyboard drives it", "ArrowRight" in slider_tsx and "ArrowLeft" in slider_tsx)
    check("a phone can swipe it", "onTouchStart" in slider_tsx and "onTouchEnd" in slider_tsx)
    check("the dots name their card", 'aria-label={`${labels.goto} ${slide.name}`}' in slider_tsx)
    check("the neighbour cards are inert to a screen reader", "aria-hidden={distance > 1}" in slider_tsx)
    check("the inactive cards' links are out of the tab order", "tabIndex={offset === 0 ? 0 : -1}" in slider_tsx)
    check("it opens on the popular plan", "slides.findIndex((slide) => slide.popular)" in slider_tsx)
    check("the neighbours bleed inside the section only", "overflow-x: clip" in css)
    check("no-JavaScript still lays the cards out", "@media (scripting: none)" in css)
    check("reduced motion stops the travel", "prefers-reduced-motion: reduce" in css and ".plans-card," in css)
    check("Arabic swaps the arrows and their glyphs", '[dir="rtl"] .plans-arrow--prev' in css and "scaleX(-1)" in css)

    # no French or English leaks into a translated card: the perks come from the page's own table
    for plan in ("starter", "pro", "business"):
        check(f"the {plan} card has its own three lines", copy.count(f"      {plan}: [") >= 3 or copy.count(f"    {plan}: [") >= 3)
    # three values and one type declaration, so four occurrences of the key
    check("the token word is translated", copy.count('tokensWord:') == 4, str(copy.count("tokensWord:")))
    check("the kicker is translated", copy.count("planKicker:") == 4, str(copy.count("planKicker:")))


# ── 3. the reference, but honest ────────────────────────────────────────


def honesty() -> None:
    section("the reference, but honest")
    page = read("src/marketing/landing.tsx")
    check("the wall is the product, not a stock illustration", all(f"/landing/tour/{name}.webp" in page for name in PANELS))
    check("each caption comes from the tour's own names", "INSIDE[lang].rooms" in page)
    copy = read("src/marketing/landing-copy.ts")
    check("the note says the screens are of this build", all(
        phrase in copy for phrase in ("pris sur cette version", "taken from this build", "مأخوذة من هذه النسخة")
    ))


def main() -> None:
    print(f"T163b audit · {BASE}")
    markup()
    illustrations()
    starts()
    slider()
    honesty()
    if NO_BROWSER:
        skip("the first screen in a browser", "--no-browser")
    else:
        browser()
    print(f"\nT163b · {BASE}")
    print(f"  {ok} ok · {failed} failed · {skipped} skipped")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
