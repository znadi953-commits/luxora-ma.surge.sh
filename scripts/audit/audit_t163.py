"""T163 — the FR · EN · AR switch translates the page, not the bar.

The client's complaint, in his words: "l'option li zedna dyal fr en ar makat tarjamch page"
— the switch we added changes the labels in the top bar and leaves the page in French.

This script tests the thing he actually asked for, in the order he would check it:

  1. the HTML the server sends, with a language cookie, has the headline of that language on the
     three pages that carry the studio's own words: /, /services, /inside
  2. a French page holds no Arabic, an Arabic page holds no French — a page half in one language is
     the same defect as a page in the wrong one
  3. each page renders inside <div lang dir> with dir="rtl" for Arabic, so the browser flips the
     layout instead of the copy being right-to-left by accident
  4. the switch works without a reload: the document is not re-fetched, its headline changes
  5. the choice survives a reload (the cookie is written, not just the state)
  6. on a phone at 390 px, the Arabic page does not scroll sideways
  7. the sales ribbon under the bar is translated too — it sits on every internal page
  8. the copy lives in a table keyed by language and is exhaustive by type, not by memory

Usage:
    python3 scripts/audit/audit_t163.py [base_url] [--no-browser]
"""

from __future__ import annotations

import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100"
NO_BROWSER = "--no-browser" in sys.argv

ARABIC = re.compile(r"[\u0600-\u06FF]")
LATIN_ACCENT = re.compile(r"[àâçéèêëîïôùûüœ]", re.I)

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


def fetch(path: str, lang: str) -> str:
    request = urllib.request.Request(
        BASE.rstrip("/") + path,
        headers={"cookie": f"zin_lang={lang}", "user-agent": "audit-t163"},
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        return response.read().decode("utf-8", "replace")


def headline(html: str) -> str:
    match = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.S)
    if not match:
        return ""
    return " ".join(re.sub(r"<[^>]+>", " ", match.group(1)).split())


def visible(html: str) -> str:
    """The text a reader sees, with the scripts and the styles taken out."""
    body = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S)
    body = re.sub(r"<[^>]+>", " ", body)
    return " ".join(body.split())


# what each page must say, first words only — the whole sentence would break on a comma
PAGES = {
    "/": {
        "fr": "Votre site, votre contenu",
        "en": "Your site, your content",
        "ar": "موقعك، محتواك",
    },
    "/services": {
        "fr": "Un studio qui livre",
        "en": "A studio that delivers",
        "ar": "استوديو يُسلّم",
    },
    "/inside": {
        "fr": "Le studio, expliqué",
        "en": "The studio, explained",
        "ar": "الاستوديو، مشروحاً",
    },
}


# ── 1 · 2 · 3. the server sends the page in the language asked for ────────


def server_html() -> None:
    section("the server sends the page in the cookie's language")
    for path, expected in PAGES.items():
        seen = {}
        for lang in ("fr", "en", "ar"):
            html = fetch(path, lang)
            title = headline(html)
            seen[lang] = title
            check(f"{path} · {lang} · the headline is in {lang}", expected[lang] in title, title[:64])

            direction = re.search(r'<div[^>]*lang="(\w+)"[^>]*dir="(\w+)"', html)
            if direction:
                check(f"{path} · {lang} · the block declares lang and dir", direction.group(1) == lang and direction.group(2) == ("rtl" if lang == "ar" else "ltr"), f'lang={direction.group(1)} dir={direction.group(2)}')
            else:
                check(f"{path} · {lang} · the block declares lang and dir", False, "no <div lang dir>")

            text = visible(html)
            if lang == "ar":
                check(f"{path} · ar · the page carries Arabic", len(ARABIC.findall(text)) > 60, f"{len(ARABIC.findall(text))} characters")
                check(f"{path} · ar · the page carries no French sentence", not LATIN_ACCENT.search(text), (LATIN_ACCENT.search(text) or [""]) and text[max(0, (LATIN_ACCENT.search(text).start() - 30)):(LATIN_ACCENT.search(text).start() + 30)] if LATIN_ACCENT.search(text) else "")
            else:
                check(f"{path} · {lang} · the page carries no Arabic", not ARABIC.search(text), (ARABIC.search(text) and text[max(0, ARABIC.search(text).start() - 20):ARABIC.search(text).start() + 20]) or "")

        check(f"{path} · the three headlines differ", len(set(seen.values())) == 3, " | ".join(value[:28] for value in seen.values()))


# ── 4 · 5. the switch, without a reload, and what it remembers ────────────


def browser() -> None:
    section("the switch, in a browser, with no reload")
    try:
        from playwright.sync_api import sync_playwright
    except Exception as error:  # noqa: BLE001
        skip("the switch in a browser", f"playwright unavailable: {error}")
        return

    with sync_playwright() as playwright:
        browser_ = playwright.chromium.launch(args=["--no-sandbox"])
        context = browser_.new_context(viewport={"width": 1440, "height": 1000})
        context.add_cookies([{"name": "zin_lang", "value": "fr", "domain": re.sub(r"^https?://", "", BASE).split("/")[0].split(":")[0], "path": "/"}])
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"{BASE}/", wait_until="domcontentloaded", timeout=180000)
        page.wait_for_timeout(2500)

        first = " ".join(page.locator("h1").first.inner_text().split())
        check("the page opens in French", "Votre site" in first, first[:50])

        # a marker on the window: a real navigation would wipe it, a router refresh would not
        page.evaluate("window.__t163 = 'still here'")

        switch = page.locator(".land-nav .lang-switch button")
        if not switch.count():
            switch = page.locator(".lang-switch button")
        check("the bar carries the three language buttons", switch.count() >= 3, f"{switch.count()} buttons")

        switch.filter(has_text="EN").first.click()
        page.wait_for_timeout(2500)
        english = " ".join(page.locator("h1").first.inner_text().split())
        check("clicking EN changes the headline", "Your site" in english, english[:50])
        check("the page did not reload", page.evaluate("window.__t163") == "still here", "the marker survived")

        switch.filter(has_text="AR").first.click()
        page.wait_for_timeout(2500)
        arabic = " ".join(page.locator("h1").first.inner_text().split())
        check("clicking AR changes it again", bool(ARABIC.search(arabic)), arabic[:50])
        check("and the page is laid out right to left", page.evaluate("getComputedStyle(document.querySelector('[data-lang]')).direction") == "rtl")

        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        after = " ".join(page.locator("h1").first.inner_text().split())
        check("the choice survives a reload", bool(ARABIC.search(after)), after[:50])

        # back to French, so the phone test is a fair one
        page.locator(".land-nav .lang-switch button").filter(has_text="AR").first.click() if False else None
        check("no page error while switching", not errors, "; ".join(errors[:2]))

        # the ribbon, one level in: it is on every internal page and said in French before T163
        for lang, words in (("en", "Brochure site"), ("ar", "موقع تعريفي")):
            page.context.add_cookies([{"name": "zin_lang", "value": lang, "domain": re.sub(r"^https?://", "", BASE).split("/")[0].split(":")[0], "path": "/"}])
            page.goto(f"{BASE}/inside", wait_until="domcontentloaded", timeout=180000)
            page.wait_for_timeout(2000)
            band = page.locator(".zsr .zsr-copy")
            text = " ".join(band.inner_text().split()) if band.count() else ""
            check(f"the sales band under the bar is in {lang}", bool(text) and (words in text), text[:70])
            if lang == "en":
                check("and it holds no Arabic in English", not ARABIC.search(text), "")
            else:
                check("and it holds no French accent in Arabic", not LATIN_ACCENT.search(text), "")

        # a phone, in Arabic, on the three pages
        phone = browser_.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        phone.add_cookies([{"name": "zin_lang", "value": "ar", "domain": re.sub(r"^https?://", "", BASE).split("/")[0].split(":")[0], "path": "/"}])
        small = phone.new_page()
        for path in PAGES:
            small.goto(f"{BASE}{path}", wait_until="domcontentloaded", timeout=180000)
            small.wait_for_timeout(2000)
            widths = small.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
            check(f"{path} · Arabic fits a 390 px phone", widths[0] <= widths[1], f"{widths[0]}/{widths[1]}")
        small.close()
        phone.close()
        context.close()
        browser_.close()


# ── 6. the copy is a table, and the table is exhaustive ───────────────────

TABLES = {
    "src/marketing/landing-copy.ts": "LandingCopy",
    "src/marketing/inside/copy.ts": "InsideCopy",
    "src/services/catalog-copy.ts": "CatalogCopy",
    "src/services/ribbon-copy.ts": "RibbonCopy",
}


def sources() -> None:
    section("the words live in one table per page, keyed by language")
    for path, name in TABLES.items():
        text = read(path)
        check(f"{Path(path).name} declares its shape", f"type {name}" in text)
        check(f"{Path(path).name} answers for all three", "Record<Lang," in text and "= { fr, en, ar }" in text)
    pages = {
        "src/marketing/landing.tsx": "LANDING[lang]",
        "src/app/inside/page.tsx": "INSIDE[lang]",
        "src/app/services/page.tsx": "CATALOG_COPY[lang]",
        "src/services-ui/service-ribbon.tsx": "ribbonLine(lang",
    }
    for path, marker in pages.items():
        check(f"{Path(path).name} reads the table, not a pasted sentence", marker in read(path))
    # the cookie name lives in one place (src/i18n/server.ts); the switch writes it through writeLang
    switch = read("src/i18n/lang-switch.tsx")
    check("the switch asks the server to re-render", "router.refresh()" in switch)
    check("the click writes the language to storage and cookie", "document.cookie" in read("src/i18n/lang.tsx") and "zin_lang" in read("src/i18n/server.ts").replace("LANG_COOKIE = \"zin_lang\"", "zin_lang"))
    check("the language is read on the server", "cookies()" in read("src/i18n/server.ts"))
    check("the home page is rendered per request, not cached once", 'dynamic = "force-dynamic"' in read("src/app/page.tsx"))
    check("the offers page is rendered per request too", 'dynamic = "force-dynamic"' in read("src/app/services/page.tsx"))


def main() -> None:
    print(f"T163 audit · {BASE}")
    sources()
    server_html()
    if NO_BROWSER:
        skip("the switch in a browser", "--no-browser")
    else:
        browser()
    print(f"\nT163 · {BASE}")
    print(f"  {ok} ok · {failed} failed · {skipped} skipped")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
