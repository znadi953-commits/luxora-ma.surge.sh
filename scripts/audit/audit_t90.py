#!/usr/bin/env python3
"""T90 audit — the top bar, at every width, by clicking it.

The owner's report was exact: "GROW O CREATE MAKHDAMINCH". They were not missing. Inside the
header the three menus sat at the END of a strip that scrolled sideways, so on a 1024–1180 px
window (a 1366 laptop at 125 % scaling is 1093 px) Grow and Learn were scrolled out of sight with
no scrollbar to hint at it — visible in the DOM, unreachable by a thumb.

This audit is the regression: for ten widths, with a real account, it clicks the bar and follows
what happens.

  · nothing may make the document wider than the screen (that was the 1600 px overflow)
  · every menu must be on screen and openable, its first AND last item included
  · on a phone the ☰ drawer must open, list all four sections, and navigate
  · the source must keep the menus outside the scrolling strip

Run:  python3 scripts/audit/audit_t90.py [base-url]
"""

import asyncio
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
REPORT = "/home/user/reports/t90-audit.json"
ROOT = Path("/home/user/open-higgsfield")
EMAIL = f"audit90-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"

DESKTOP = [1181, 1280, 1366, 1440, 1600, 1920]
NARROW = [1024, 1100, 1180]
PHONE = [390, 768]

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:150]}]" if detail else ""))
    return bool(ok)


def signup() -> str:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            return next((part.split(";")[0] for part in (answer.headers.get_all("set-cookie") or []) if part.startswith("zin_session=")), "")
    except urllib.error.HTTPError:
        return ""


async def cookies_for(context, cookie: str) -> None:
    for part in cookie.split("; "):
        if "=" in part:
            name, value = part.split("=", 1)
            await context.add_cookies([{"name": name, "value": value, "url": BASE}])


MEASURE = """() => {
  const vw = document.documentElement.clientWidth;
  const groups = [...document.querySelectorAll('.zn-nav-group')].filter((g) => !g.classList.contains('zn-account'));
  const seen = groups.map((g) => {
    const r = g.getBoundingClientRect();
    return {
      label: g.innerText.trim().split('\\n')[0],
      onScreen: r.width > 0 && r.left >= 0 && r.right <= vw + 1,
      left: Math.round(r.left),
      right: Math.round(r.right),
    };
  });
  const burger = document.querySelector('.zn-burger');
  const tokens = document.querySelector('.zn-tokens');
  const strip = document.querySelector('.zn-nav-strip');
  return {
    vw,
    overflow: document.documentElement.scrollWidth - vw,
    groups: seen,
    burger: Boolean(burger) && getComputedStyle(burger).display !== 'none',
    tokensLeft: tokens ? Math.round(tokens.getBoundingClientRect().left) : null,
    strip: Boolean(strip) && getComputedStyle(strip).display !== 'none',
  };
}"""


async def desktop_width(browser, cookie: str, width: int) -> None:
    context = await browser.new_context(viewport={"width": width, "height": 900})
    await cookies_for(context, cookie)
    page = await context.new_page()
    errors: list[str] = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    await page.goto(f"{BASE}/home", wait_until="domcontentloaded")
    await page.wait_for_timeout(900)

    info = await page.evaluate(MEASURE)
    check(f"{width}px: the bar does not widen the page", info["overflow"] <= 1, f"overflow {info['overflow']}px")
    on_screen = [group for group in info["groups"] if group["onScreen"]]
    check(f"{width}px: all {len(info['groups'])} menus are on screen", len(on_screen) == len(info["groups"]), ", ".join(f"{g['label']}@{g['left']}–{g['right']}" for g in info["groups"]))
    check(
        f"{width}px: the menus stop before the balance",
        all(group["right"] < (info["tokensLeft"] or 10**6) for group in info["groups"]),
        f"last menu right {max(g['right'] for g in info['groups'])} < balance {info['tokensLeft']}",
    )

    for label in [group["label"] for group in info["groups"]]:
        button = page.locator(".zn-nav-group").filter(has_text=label).first.locator("button").first
        try:
            await button.click(timeout=6000)
        except Exception as error:  # noqa: BLE001 - a click that fails IS the finding
            check(f"{width}px: “{label}” opens", False, str(error).split("\n")[0][:120])
            continue
        await page.wait_for_timeout(250)
        menu = page.locator(".zn-menu").first
        opened = await menu.count() > 0 and await menu.is_visible()
        check(f"{width}px: “{label}” opens", opened)
        if not opened:
            await page.keyboard.press("Escape")
            continue

        items = page.locator(".zn-menu .zn-menu-item")
        total = await items.count()
        # is the last item really the topmost thing at its own centre? (a clipped menu fails here)
        last = items.nth(total - 1)
        try:
            await last.scroll_into_view_if_needed(timeout=4000)
        except Exception:
            pass
        box = await last.bounding_box()
        hit = None
        if box:
            hit = await page.evaluate(
                "([x, y]) => { const el = document.elementFromPoint(x, y); return el ? (el.closest('.zn-menu-item') ? 'item' : el.className.toString().slice(0, 40)) : 'none'; }",
                [box["x"] + 10, box["y"] + box["height"] / 2],
            )
        check(f"{width}px: “{label}”'s last of {total} items is clickable, not covered", hit == "item", str(hit))

        href = await last.get_attribute("href")
        try:
            await last.click(timeout=6000)
            await page.wait_for_timeout(900)
            landed = page.url.replace(BASE, "") or "/"
            check(f"{width}px: “{label}” → {href} actually navigates", landed.startswith(href or "!"), landed)
        except Exception as error:  # noqa: BLE001
            check(f"{width}px: “{label}” → {href} actually navigates", False, str(error).split("\n")[0][:120])
        await page.goto(f"{BASE}/home", wait_until="domcontentloaded")
        await page.wait_for_timeout(500)

    check(f"{width}px: no script error while using the bar", not errors, "; ".join(errors)[:160])
    await context.close()


async def narrow_width(browser, cookie: str, width: int) -> None:
    context = await browser.new_context(viewport={"width": width, "height": 800})
    await cookies_for(context, cookie)
    page = await context.new_page()
    await page.goto(f"{BASE}/home", wait_until="domcontentloaded")
    await page.wait_for_timeout(800)
    info = await page.evaluate(MEASURE)
    check(f"{width}px: the page does not scroll sideways", info["overflow"] <= 1, f"overflow {info['overflow']}px")
    check(f"{width}px: the three menus stay in the bar", all(group["onScreen"] for group in info["groups"]), ", ".join(g["label"] for g in info["groups"]))
    check(f"{width}px: the ☰ drawer is offered for everything else", info["burger"], "burger visible")
    check(f"{width}px: no scrolling strip competing with the menus", not info["strip"], "strip hidden")

    button = page.locator(".zn-nav-group").filter(has_text="Grow").first.locator("button").first
    await button.click(timeout=6000)
    await page.wait_for_timeout(250)
    items = page.locator(".zn-menu .zn-menu-item")
    count = await items.count()
    check(f"{width}px: Grow opens with all {count} items", count >= 10, f"{count} items")
    href = await items.first.get_attribute("href")
    await items.first.click(timeout=6000)
    await page.wait_for_timeout(900)
    check(f"{width}px: the first Grow item navigates", page.url.replace(BASE, "").startswith(href or "!"), page.url.replace(BASE, ""))
    await context.close()


async def phone_width(browser, cookie: str, width: int) -> None:
    context = await browser.new_context(viewport={"width": width, "height": 844}, is_mobile=width < 500, has_touch=True)
    await cookies_for(context, cookie)
    page = await context.new_page()
    await page.goto(f"{BASE}/home", wait_until="domcontentloaded")
    await page.wait_for_timeout(900)
    info = await page.evaluate(MEASURE)
    check(f"{width}px phone: no sideways scroll", info["overflow"] <= 1, f"overflow {info['overflow']}px")
    check(f"{width}px phone: the ☰ is the way in", info["burger"], "burger visible")
    check(f"{width}px phone: the menus are in the drawer, not the bar", not any(g["onScreen"] for g in info["groups"]), "bar menu buttons hidden")

    await page.locator(".zn-burger").click()
    await page.wait_for_timeout(450)
    labels = await page.locator(".zn-drawer-label").all_inner_texts()
    check(f"{width}px phone: the drawer lists all four sections", labels == ["CREATE", "GROW", "LEARN", "ACCOUNT"], ", ".join(labels))
    links = page.locator(".zn-drawer a")
    check(f"{width}px phone: every page is reachable in the drawer", await links.count() >= 40, f"{await links.count()} links")
    target = page.locator(".zn-drawer a", has_text="SEO audit").first
    await target.click(timeout=6000)
    await page.wait_for_timeout(900)
    check(f"{width}px phone: a Grow item in the drawer navigates", page.url.replace(BASE, "").startswith("/seo"), page.url.replace(BASE, ""))
    await context.close()


def source_checks() -> None:
    nav = (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8")
    header = nav[nav.index('className="zn-nav-links"'):]
    check("the three menus are rendered before the scrolling links", header.index("{GROUPS.map") < header.index("{PRIMARY.map"), "GROUPS first in the bar")
    check("the plain links are wrapped in their own strip", 'className="zn-nav-strip"' in header and header.index('className="zn-nav-strip"') < header.index("{PRIMARY.map"), "strip holds only the plain links")
    css = (ROOT / "src/app-shell/shell.css").read_text(encoding="utf-8")
    check("the strip is the only thing that scrolls sideways", ".zn-nav-strip {" in css and "overflow-x: auto" in css[css.index(".zn-nav-strip {"):css.index(".zn-nav-strip {") + 600])
    check("the bar itself never clips its own dropdowns", re.search(r"\.zn-nav \{[^}]*overflow: visible", css) is not None or "overflow: hidden" not in css[css.index(".zn-nav {"):css.index(".zn-nav {") + 500], "no overflow:hidden on .zn-nav")
    check("below 1181px the strip leaves the bar", "@media (max-width: 1180px)" in css and ".zn-nav-strip { display: none; }" in css, "drawer instead of scroll")
    icons = re.findall(r'\{ id: "([a-z]+)", href: "[^"]+", label: "[^"]+".*?icon: "([a-z]+)"', nav)
    # a page can be listed twice (a strip link and a menu item); it still wears one mark */
    marks: dict[str, set[str]] = {}
    for page, mark in icons:
        marks.setdefault(page, set()).add(mark)
    check("each page wears exactly one mark", all(len(set_of) == 1 for set_of in marks.values()), ", ".join(page for page, set_of in marks.items() if len(set_of) > 1))
    check("no two pages wear the same mark (still)", len({next(iter(set_of)) for set_of in marks.values()}) == len(marks), f"{len(marks)} pages, {len({next(iter(set_of)) for set_of in marks.values()})} marks")


def main() -> int:
    source_checks()
    cookie = signup()
    check("an account exists to click the bar with", bool(cookie), EMAIL)

    async def run() -> None:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch()
            for width in DESKTOP:
                await desktop_width(browser, cookie, width)
            for width in NARROW:
                await narrow_width(browser, cookie, width)
            for width in PHONE:
                await phone_width(browser, cookie, width)
            await browser.close()

    asyncio.run(run())

    passed = [row for row in results if row["ok"]]
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nT90: {len(passed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
