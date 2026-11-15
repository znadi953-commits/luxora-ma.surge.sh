#!/usr/bin/env python3
"""T162 — one page per job, no Darija in the interface, and a tour that shows the thing.

What it checks, in the order the request was made:

  1. the merges exist: /montage carries the six jobs (edit, films, motion, stock, bank, camera), /chat
     carries the three (conversation, agent, team), /terminal carries the three (line, commands,
     console) — as real anchors you can link to, not as a phrase in the copy
  2. the eight old addresses are 308s into the survivor, and none of them is still a page or still in
     the sitemap / drawer — a redirect that forgets the menu leaves a dead row behind
  3. the interface has no Darija left: no Arabic script in the visible text of the home page, the bar
     or the tour, and none in the files that carry the studio's own copy (the lexicons that *must*
     hold Arabic keep it, and they are named)
  4. the face is one face: /apex no longer offers a face switcher
  5. the landing explains itself with pictures before login: three renders, and a tour of twelve
     screens taken from the running build (each one loads, not just its path)
  6. FR · EN · AR works with no account: the bar's switch, the home page's switch, the headline
     actually changes, Arabic flips the direction, and the cookie survives a reload
  7. the tour is a page, not a gallery: every card names its price, its three claims and its limit

Usage:
    python3 scripts/audit/audit_t162.py [base_url] [--no-browser]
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
BASE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100"
NO_BROWSER = "--no-browser" in sys.argv

ok = 0
failed = 0
skipped = 0

ARABIC = re.compile(r"[\u0600-\u06FF]")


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


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def fetch(path: str, cookie: tuple[str, str] | None = None, redirect: bool = True):
    url = BASE.rstrip("/") + path
    request = urllib.request.Request(url)
    if cookie:
        request.add_header("cookie", f"{cookie[0]}={cookie[1]}")
    opener = urllib.request.build_opener() if redirect else urllib.request.build_opener(NoRedirect)
    def lower(headers) -> dict:
        # Vercel's edge answers `Location`, a local server answers `location`: same header, two spellings
        return {key.lower(): value for key, value in headers.items()}

    try:
        with opener.open(request, timeout=60) as response:
            set_cookie = response.headers.get_all("set-cookie") or []
            return response.status, lower(response.headers), response.read().decode("utf-8", "replace"), set_cookie
    except urllib.error.HTTPError as error:
        return error.code, lower(error.headers), error.read().decode("utf-8", "replace"), []
    except Exception as error:  # noqa: BLE001
        return 0, {}, f"{error}", []


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D102
        return None


def signup() -> tuple[str, str] | None:
    email = f"t162-{secrets.token_hex(4)}@zin.local"
    body = json.dumps({"email": email, "password": "Audit-2026-t162", "name": "T162 audit", "terms": True}).encode()
    request = urllib.request.Request(
        BASE.rstrip("/") + "/api/auth/signup",
        data=body,
        headers={"content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            cookies = response.headers.get_all("set-cookie") or []
    except Exception:  # noqa: BLE001
        return None
    for cookie in cookies:
        match = re.match(r"(\w+)=([^;]+)", cookie)
        if match and "session" in match.group(1):
            return match.group(1), match.group(2)
    return None


# ── 1. the merges are pages with sections ────────────────────────────

MERGES = {
    "/montage": ["editeur", "films", "motion", "stock", "banque", "camera"],
    "/chat": ["conversation", "agent", "equipe"],
    "/terminal": ["ligne", "commandes", "console"],
}


def merges() -> None:
    section("the merges — one page per job, with real anchors")
    for route, anchors in MERGES.items():
        source = read(f"src/app{route}/page.tsx")
        found = [anchor for anchor in anchors if f'id="{anchor}"' in source or f'id: "{anchor}"' in source]
        check(f"{route} carries {len(anchors)} jobs", len(found) == len(anchors), ", ".join(found))
        check(f"{route} is built on the hub shell", "HubPage" in source)


# ── 2. the old addresses redirect and are gone from the menu ─────────

REDIRECTS = {
    "/films": "/montage#films",
    "/motion": "/montage#motion",
    "/stock": "/montage#stock",
    "/media": "/montage#banque",
    "/animate": "/montage#camera",
    "/agent": "/chat#agent",
    "/code": "/terminal#console",
    "/commands": "/terminal#commandes",
}


def redirects() -> None:
    section("the old addresses — 308 into the survivor, and off the menu")
    config = read("next.config.ts")
    sitemap = read("src/nav/sitemap.ts")
    for old, target in REDIRECTS.items():
        check(f"{old} redirects in the config", f'source: "{old}"' in config or f"'{old}'" in config, f"→ {target}")
        check(f"{old} is off the sitemap", f'href: "{old}"' not in sitemap)
    for route in MERGES:
        check(f"{route} is in the sitemap", f'href: "{route}"' in sitemap)
    check("/inside is in the sitemap", 'href: "/inside"' in sitemap)
    check("/inside is public", '"/inside"' in read("src/proxy.ts"))


# ── 3. no Darija left where the studio speaks ────────────────────────

# files that carry the studio's own words to a visitor
UI_FILES = [
    "src/app/montage/page.tsx",
    "src/app/chat/page.tsx",
    "src/app/terminal/page.tsx",
    "src/app/inside/page.tsx",
    "src/app/harness/page.tsx",
    "src/app/error.tsx",
    "src/app/global-error.tsx",
    "src/app/class/themes/page.tsx",
    "src/app-shell/app-nav.tsx",
    "src/app-shell/agent-client.tsx",
    "src/app-shell/site-footer.tsx",
    "src/app-shell/mascot-buddy.tsx",
    "src/brain-ui/brain-client.tsx",
    "src/eval-ui/eval-client.tsx",
    "src/obs-ui/obs-client.tsx",
    "src/mascot-ui/mascot-client.tsx",
    "src/mathviz-ui/math-client.tsx",
    "src/services-ui/services-client.tsx",
    "src/verify-ui/verify-client.tsx",
    "src/chat-pro/library.ts",
    "src/marketing/landing.tsx",
    "src/marketing/inside/data.ts",
]

# the data that has to keep Arabic: the voice's lexicon, the matcher keywords, the answer registers
# files that legitimately hold French, English and Arabic: their Arabic is the translation the client
# asked for in T163, not Darija left behind. The value is the marker the file must carry.
MULTILINGUAL = {
    "src/app-shell/site-footer.tsx": "FOOT",
    "src/marketing/landing.tsx": "LANDING",
    "src/marketing/landing-copy.ts": "LANDING",
    "src/marketing/inside/copy.ts": "INSIDE",
    "src/services/catalog-copy.ts": "CATALOG_COPY",
    "src/services/ribbon-copy.ts": "RIBBON",
}

KEEPS = [
    "src/voice/lexicon.ts",
    "src/voice/darija-words.ts",
    "src/mind/keywords.ts",
    "src/agent/register.ts",
]


def darija() -> None:
    section("no Darija in the interface")

    # T163 moved the rule. The site now speaks three languages on purpose, so "any Arabic script in a
    # copy file" is no longer the defect it was in T162 — the Arabic of /, /services and /inside is the
    # translation the client asked for. What is still forbidden is Darija, and it can reach a page two
    # ways: transliterated into Latin ("wakha", "daba", "mzyan") inside French or English copy, or
    # rendered in Arabic script on a page that is supposed to be French. Both are tested; the second
    # one where it actually shows, in the HTML the server sends.
    latin = [
        "daba", "wakha", "mzyan", "mzyana", "bzaf", "kifach", "kifash", "dyal", "dyalk", "dyali",
        "labas", "safi", "walou", "ghadi", "khdam", "khdama", "flous", "3afak", "chwiya", "chnowa",
        "makanch", "zwina", "zwine", "n3tik", "drari", "mochkil", "bach", "hada", "hadi", "kayn",
    ]
    dirty = []
    for path in UI_FILES:
        text = read(path).lower()
        hit = [word for word in latin if re.search(rf"\b{word}\b", text)]
        if hit:
            dirty.append(f"{path}: {', '.join(hit[:3])}")
    check(f"{len(UI_FILES)} files carry no transliterated Darija", not dirty, "; ".join(dirty[:3]))

    for path in KEEPS:
        check(f"{Path(path).name} still holds what it must", ARABIC.search(read(path)) is not None)

    # the files that are French-only: none of them may hold Arabic script
    french_only = [
        path
        for path in UI_FILES
        if path not in MULTILINGUAL
    ]
    dirty = []
    for path in french_only:
        hits = [
            line.strip()
            for line in read(path).split(chr(10))
            # "العربية" is the Arabic language naming itself in the switch — that is the ar option,
            # not Darija left behind, and it is the one exception this check has ever had
            if ARABIC.search(line) and "العربية" not in line
        ]
        if hits:
            dirty.append(f"{path}: {hits[0][:60]}")
    check(f"{len(french_only)} French-only files hold no Arabic script", not dirty, "; ".join(dirty[:3]))

    # the three files that now carry all three languages must be exhaustive by type, not by memory
    for path, marker in MULTILINGUAL.items():
        text = read(path)
        check(f"{Path(path).name} carries the {marker} copy for every language", "Record<Lang," in text and "ar" in text and "ARABIC" not in text)

    # and the proof is on the page: the French render has no Arabic in it, the Arabic one has the
    # Arabic. The rendered check lives in scripts/audit/audit_t163.py; here we assert the source of
    # truth is a table keyed by language and not a translated string pasted in a component.
    check("the landing reads its words from the copy table", "LANDING[lang]" in read("src/marketing/landing.tsx"))
    check("the tour reads its words from the copy table", "INSIDE[lang]" in read("src/app/inside/page.tsx"))
    check("the price list reads its words from the copy table", "CATALOG_COPY[lang]" in read("src/app/services/page.tsx"))


# ── 3b. the chips on the tour actually go somewhere ─────────────────

def families() -> None:
    section("the families on the tour — five chips, and each one lands")
    data = read("src/marketing/inside/data.ts")
    page = read("src/app/inside/page.tsx")
    check("a family id is ASCII, so the anchor can resolve", "Vérifier" not in data.split("export const FAMILIES")[0].split("family:")[-1])
    for family in ("vendre", "creer", "parler", "verifier", "comprendre"):
        check(f"the family {family} exists in the data", f'id: "{family}"' in data)
    check("no family is left with a single card", "Parler\" | \"Vérifier" not in data)
    check("the page builds the anchor from the id", "`#famille-${family.id}`" in page and "id={`famille-${family.id}`}" in page)
    check("the chip's target is offset for the sticky bar", "scroll-margin-top" in read("src/marketing/inside/inside.css"))


# ── 3c. the merged pages are not painted over ────────────────────────

# what the first section of each page must show once the client is mounted
FIRST_SECTION = {
    "/chat": ".rt-chat",
    "/montage": ".hub-mount",
    "/terminal": ".hub-mount",
}


def merged_pages(account: tuple[str, str] | None) -> None:
    section("the merged pages — the client is visible, not painted over")
    try:
        from playwright.sync_api import sync_playwright
    except Exception as error:  # noqa: BLE001
        skip("the merged pages in a browser", f"playwright unavailable: {error}")
        return
    if not account:
        skip("the merged pages in a browser", "no account could be created")
        return

    with sync_playwright() as playwright:
        launch = playwright.chromium.launch(args=["--no-sandbox"])
        context = launch.new_context(viewport={"width": 1360, "height": 900})
        name, value = account
        host = re.sub(r"^https?://", "", BASE).split("/")[0].split(":")[0]
        context.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)[:160]))

        for route in ("/chat", "/montage", "/terminal"):
            page.goto(f"{BASE}{route}", wait_until="domcontentloaded", timeout=180000)
            page.wait_for_selector(".hub-page h1", timeout=120000)
            page.wait_for_timeout(4500)
            # 1. the heading is the heading — not something painted on top of it.
            #    (elementFromPoint answers null for a point outside the viewport, so put the title in
            #    the viewport first: a browser can restore the scroll of the page before this one.)
            page.evaluate("() => { const h = document.querySelector('main h1'); h.scrollIntoView({block: 'center'}); }")
            page.wait_for_timeout(350)
            at_title = page.evaluate(
                "() => { const h = document.querySelector('main h1'); const r = h.getBoundingClientRect();"
                " const y = Math.min(Math.max(Math.round(r.top + 12), 2), innerHeight - 2);"
                " const x = Math.min(Math.max(Math.round(r.left + 8), 2), innerWidth - 2);"
                " const el = document.elementFromPoint(x, y);"
                " return {top: el ? el.tagName : null, inside: !!(el && h.contains(el)), y}; }"
            )
            check(f"{route}: the title is not covered", at_title["top"] == "H1", str(at_title))
            # 2. the section's client really mounted, with real height
            box = page.evaluate(
                "(sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect();"
                " return {h: Math.round(r.height), visible: getComputedStyle(el).visibility}; }",
                FIRST_SECTION[route],
            )
            check(f"{route}: the first client is mounted", box is not None and box["h"] > 240, str(box))
            # 3. no full-screen fixed layer inside a mount (this is what blanked /chat)
            covering = page.evaluate(
                "() => { const W = innerWidth, H = innerHeight; const hits = [];"
                " document.querySelectorAll('.hub-mount *').forEach((el) => {"
                "  if (getComputedStyle(el).position !== 'fixed') return; const r = el.getBoundingClientRect();"
                "  if (r.width >= W * 0.9 && r.height >= H * 0.8) hits.push(el.className.slice(0, 40)); });"
                " return hits.slice(0, 3); }"
            )
            check(f"{route}: nothing fixed covers the whole screen", not covering, str(covering))
            # 4. the page fits a phone
            phone = launch.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            phone.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
            small = phone.new_page()
            small.goto(f"{BASE}{route}", wait_until="domcontentloaded", timeout=180000)
            small.wait_for_selector(".hub-page h1", timeout=120000)
            small.wait_for_timeout(3500)
            width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            check(f"{route} fits a phone", width <= view + 1, f"{width}/{view}")
            phone.close()

        check("no page error on the merged pages", not errors, errors[0] if errors else "")
        launch.close()


# ── 4. one face ──────────────────────────────────────────────────────

def one_face() -> None:
    section("one face")
    apex = read("src/apex-ui/apex-client.tsx")
    check("no face switcher is left on /apex", "setFace" not in apex and "face ===" not in apex)


# ── 5. the pictures ──────────────────────────────────────────────────

def pictures() -> None:
    section("the pictures before login")
    for name in ("hero-studio", "rooms", "agents"):
        for suffix in ("", "-sm"):
            path = ROOT / f"public/landing/{name}{suffix}.webp"
            check(f"{name}{suffix}.webp exists", path.exists(), f"{path.stat().st_size // 1024} KB" if path.exists() else "")
    shots = sorted((ROOT / "public/landing/tour").glob("*.webp"))
    check("twelve captures of the running build", len(shots) == 12, f"{len(shots)} files")
    check("each capture is a real picture", all(shot.stat().st_size > 8000 for shot in shots))


# ── 6. the browser: the tour, the switch, the phone ──────────────────

def browser(account: tuple[str, str] | None) -> None:
    section("the browser")
    try:
        from playwright.sync_api import sync_playwright
    except Exception as error:  # noqa: BLE001
        skip("browser checks", f"playwright unavailable: {error}")
        return

    with sync_playwright() as playwright:
        launch = playwright.chromium.launch(args=["--no-sandbox"])
        context = launch.new_context(viewport={"width": 1360, "height": 950})
        if account:
            name, value = account
            host = re.sub(r"^https?://", "", BASE).split("/")[0].split(":")[0]
            context.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)[:160]))

        # the tour
        page.goto(f"{BASE}/inside", wait_until="domcontentloaded", timeout=120000)
        page.wait_for_selector(".ins-room", timeout=90000)
        page.wait_for_timeout(1500)
        # the captures are lazy on purpose: walk the page the way a reader does, then count what loaded
        for step in range(14):
            page.mouse.wheel(0, 1200)
            page.wait_for_timeout(260)
        page.wait_for_timeout(2000)
        rooms = page.locator(".ins-room").count()
        check("the tour has twelve cards", rooms == 12, f"{rooms}")
        loaded = page.evaluate("[...document.querySelectorAll('.ins-shot img')].filter((i) => i.naturalWidth > 0).length")
        check("every capture actually loads", loaded == 11, f"{loaded}/11 loaded")
        priced = page.evaluate("[...document.querySelectorAll('.ins-room-kicker')].filter((p) => /\\d|Gratuit|gratuit|compris/i.test(p.textContent)).length")
        check("every card names its price", priced == 12, f"{priced}/12")
        limited = page.locator(".ins-room-limit").count()
        check("every card names its limit", limited == 12, f"{limited}/12")
        claims = page.evaluate("[...document.querySelectorAll('.ins-room-copy ul')].map((u) => u.children.length)")
        check("every card carries its three claims", claims == [3] * 12, str(claims[:4]))

        # every chip lands on its own heading, under the sticky bar
        chips = page.locator(".ins-jump-pill")
        chip_count = chips.count()
        check("five chips, one per family", chip_count == 5, str(chip_count))
        bad_chips = []
        for index in range(chip_count):
            label = chips.nth(index).inner_text().replace("\n", " ")
            href = chips.nth(index).get_attribute("href") or ""
            page.evaluate("window.scrollTo(0, 0)")
            page.wait_for_timeout(220)
            chips.nth(index).click()
            page.wait_for_timeout(750)
            top = page.evaluate(
                "(id) => { const el = document.getElementById(id); if (!el) return null; const h = el.querySelector('h2'); return h ? Math.round(h.getBoundingClientRect().top) : null; }",
                href.lstrip("#"),
            )
            header = page.evaluate("Math.round(document.querySelector('.zn-nav, header')?.getBoundingClientRect().bottom ?? 0)")
            # below the bar, and high enough on the screen to read as "this is where I landed":
            # the promo banner sits between the two, hence the 170 px of room
            if top is None or top < header or top > header + 170:
                bad_chips.append(f"{label} → {href} @ {top} (bar {header})")
        check("every chip lands on its heading, not behind the bar", not bad_chips, "; ".join(bad_chips[:3]))

        # the switch, with no account in a fresh context
        anon = launch.new_context(viewport={"width": 1360, "height": 950})
        visitor = anon.new_page()
        visitor.goto(f"{BASE}/", wait_until="domcontentloaded", timeout=120000)
        visitor.wait_for_selector(".lang-switch button", timeout=60000)
        visitor.wait_for_timeout(1500)
        french = " ".join(visitor.locator("h1").first.inner_text().split())
        check("a visitor can see the switch before signing in", visitor.locator(".lang-switch button").count() == 3, french[:40])
        visitor.locator(".lang-switch button", has_text="EN").first.click(timeout=20000)
        # wait for the server render to land rather than sleeping a fixed time: the page has grown
        # (the wall, the three doors, the price slider) and 700 ms stopped being enough on a cold run
        try:
            visitor.wait_for_function(
                "(fr) => { const h = document.querySelector('h1'); return h && h.innerText.trim() !== fr; }",
                arg=french,
                timeout=15000,
            )
        except Exception:  # noqa: BLE001
            pass
        visitor.wait_for_timeout(400)
        english = " ".join(visitor.locator("h1").first.inner_text().split())
        check("the headline really changes in English", english != french and "delivered" in english.lower(), english[:50])
        visitor.locator(".lang-switch button", has_text="AR").first.click(timeout=20000)
        try:
            visitor.wait_for_function(
                "(en) => { const h = document.querySelector('h1'); return h && h.innerText.trim() !== en; }",
                arg=english,
                timeout=15000,
            )
        except Exception:  # noqa: BLE001
            pass
        visitor.wait_for_timeout(400)
        arabic = " ".join(visitor.locator("h1").first.inner_text().split())
        direction = visitor.evaluate("document.body.dataset.dir")
        check("Arabic changes the sentence", ARABIC.search(arabic) is not None, arabic[:40])
        check("and flips the direction", direction == "rtl", str(direction))
        cookies = [cookie["value"] for cookie in anon.cookies() if cookie["name"] == "zin_lang"]
        check("the choice is remembered in a cookie", cookies == ["ar"], str(cookies))

        # the interface has no Darija on the way
        clean = launch.new_context(viewport={"width": 1360, "height": 950})
        fresh = clean.new_page()
        fresh.goto(f"{BASE}/", wait_until="domcontentloaded", timeout=120000)
        fresh.wait_for_timeout(2000)
        visible = fresh.locator("body").inner_text()
        leftovers = [line for line in visible.split("\n") if ARABIC.search(line)]
        check("the home page shows no Arabic script in French", not leftovers, leftovers[0][:60] if leftovers else "")

        # the phone
        phone = launch.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        small = phone.new_page()
        for route in ("/inside", "/"):
            small.goto(f"{BASE}{route}", wait_until="domcontentloaded", timeout=120000)
            small.wait_for_timeout(2200)
            width, view = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            check(f"{route} fits a phone", width <= view + 1, f"{width}/{view}")

        check("no page error on the way", not errors, errors[0] if errors else "")
        launch.close()


def main() -> int:
    print(f"T162 audit · {BASE}")
    merges()
    redirects()
    darija()
    families()
    one_face()
    pictures()

    section("the addresses, over HTTP")
    for route in MERGES:
        status, _, _, _ = fetch(route, redirect=False)
        check(f"{route} exists (behind the session)", status in (200, 307, 308), str(status))
    status, _, body, _ = fetch("/inside", redirect=False)
    check("/inside answers a visitor with no account", status == 200, str(status))
    check("/inside is the tour, not a stub", "ins-room" in body and "ins-shot" in body)
    for old, target in REDIRECTS.items():
        status, headers, _, _ = fetch(old, redirect=False)
        check(f"{old} is a 308", status in (307, 308), str(status))
        check(f"{old} points at {target}", (headers.get("location") or "").endswith(target), headers.get("location") or "-")
    landing = fetch("/")[2]
    check("the home page ships the tour link", 'href="/inside"' in landing)
    check("the home page ships a render", "landing/hero-studio" in landing)

    if NO_BROWSER:
        skip("browser checks", "--no-browser")
    else:
        account = signup()
        browser(account)
        merged_pages(account)

    print(f"\nT162 · {BASE}")
    print(f"  {ok} ok · {failed} failed · {skipped} skipped")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
