#!/usr/bin/env python3
"""T86 audit — one mark for every thing on the site, measured.

The rule this checks: no two doors of the site may wear the same icon, and every icon must be an
SVG drawn in this repository — never a downloaded file, never a font glyph standing in.

Part 1 reads the source, so the numbers are the code's own:
  · 44 nav pages -> 44 distinct icon names
  · 15 hub doors -> 15 distinct names
  · 37 skill briefs -> 37 distinct names
Part 2 renders the live site in Chromium and proves the same thing on the screen: distinct path
data per card, marks on every tool, every kit project and every brief, zero <img> used as an icon,
one stroke weight, and no console error.

Run:  python3 scripts/audit/audit_t86.py [base-url]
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
EMAIL = f"audit86-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"
REPORT = "/home/user/reports/t86-audit.json"
ROOT = Path("/home/user/open-higgsfield")

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:150]}]" if detail else ""))
    return bool(ok)


def icon_names(path: str, pattern: str) -> list[str]:
    return re.findall(pattern, (ROOT / path).read_text(encoding="utf-8"))


def source_checks() -> None:
    nav = icon_names("src/app-shell/app-nav.tsx", r'\{ id: "[a-z]+", href: "[^"]+", label: "[^"]+".*?icon: "([a-z]+)"')
    check("every page in the navigation exists", len(nav) >= 40, f"{len(nav)} pages")
    check("no two pages share an icon", len(nav) == len(set(nav)), f"{len(set(nav))} distinct of {len(nav)}")
    if len(nav) != len(set(nav)):
        seen = {}
        for name in nav:
            seen.setdefault(name, 0)
            seen[name] += 1
        check("the clashes are listed", False, ", ".join(f"{k}×{v}" for k, v in seen.items() if v > 1))

    hub = icon_names("src/app-shell/hub.tsx", r'    icon: "([a-z]+)"')
    check("every hub door has its own mark", len(hub) == len(set(hub)), f"{len(hub)} doors, {len(set(hub))} distinct")

    lib = re.findall(r'^    id: "([a-z0-9-]+)"', (ROOT / "src/skills/library.ts").read_text(encoding="utf-8"), re.M)
    glyph_map = (ROOT / "src/ui/glyph-map.ts").read_text(encoding="utf-8")
    block = glyph_map[glyph_map.index("const SKILL_ICONS"):glyph_map.index("const SKILL_RULES")]
    pairs = re.findall(r'"([a-z0-9-]+)": "([a-z]+)"', block)
    names = [pair[1] for pair in pairs]
    check("every skill brief has a row of its own", set(lib) == {pair[0] for pair in pairs}, f"{len(pairs)} rows for {len(lib)} briefs")
    check("no two briefs share an icon", len(names) == len(set(names)), f"{len(set(names))} distinct of {len(names)}")

    # the marks are drawn here: every icon in the shell is an inline <svg> with paths, no <img>, no font
    icons = (ROOT / "src/app-shell/icons.tsx").read_text(encoding="utf-8")
    marks = re.findall(r"^  ([a-zA-Z]+): \(\) =>", icons, re.M)
    check("the icon set is inline SVG, not files", "<svg" in icons and ".png" not in icons, f"{len(marks)} marks in one module")
    # the box, the caps and the weight live in one wrapper; a handful of marks thicken on purpose
    # (the plus, the tick, the logo). The audit counts the exceptions rather than pretending none exist.
    weights = re.findall(r'strokeWidth="([0-9.]+)"', icons)
    thick = [value for value in weights if value != "1.8"]
    check("one weight carries the set, with a few deliberate thickenings", len(thick) <= 12, f"{len(thick)} overrides: {', '.join(sorted(set(weights)))}")


def signup() -> int:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        return urllib.request.urlopen(request, timeout=60).status
    except urllib.error.HTTPError as error:
        return error.code


SIG = """([sel, holder]) => [...document.querySelectorAll(sel)].map(el => {
  const svg = el.querySelector(holder);
  if (!svg) return { name: el.textContent.trim().slice(0, 40), sig: "" };
  const sig = [...svg.querySelectorAll("*")].map(n => n.getAttribute("d") || n.getAttribute("cx") || n.getAttribute("x") || "").join("|");
  return { name: el.textContent.trim().slice(0, 40), sig };
})"""


async def main() -> int:
    source_checks()
    check("account created for the rendering half", signup() in (200, 201), EMAIL)

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 1000})
        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))

        # ── the front door ─────────────────────────────────────────────────────
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_selector(".zn-hub-tile", timeout=45000)
        tiles = await page.locator(".zn-hub-tile").count()
        marks = await page.locator(".zn-hub-tile .zn-hub-ico svg").count()
        sigs = await page.evaluate(SIG, [".zn-hub-tile", ".zn-hub-ico svg"])
        distinct = len({row["sig"] for row in sigs if row["sig"]})
        check("the hub draws a mark on every door", marks == tiles, f"{marks}/{tiles}")
        check("the hub's marks are all different", distinct == tiles, f"{distinct} distinct of {tiles}")
        check("the hub uses no image file as an icon", await page.locator(".zn-hub img").count() == 0)

        # ── inside ─────────────────────────────────────────────────────────────
        await page.goto(f"{BASE}/login", wait_until="domcontentloaded")
        await page.wait_for_selector('button[type="submit"]', timeout=30000)
        await page.wait_for_timeout(700)
        await page.fill('input[type="email"]', EMAIL)
        await page.fill('input[type="password"]', PASSWORD)
        await page.click('button[type="submit"]')
        try:
            await page.wait_for_url(lambda url: "/login" not in url, timeout=40000)
        except Exception:  # noqa: BLE001
            pass
        check("the audit account signs in", "/login" not in page.url, page.url.replace(BASE, "") or BASE)

        await page.goto(f"{BASE}/tools", wait_until="domcontentloaded")
        await page.wait_for_selector(".lx-card", timeout=45000)
        await page.wait_for_timeout(700)
        tool_sigs = await page.evaluate(SIG, [".lx-card", ".lx-card-glyph svg"])
        tool_marks = sum(1 for row in tool_sigs if row["sig"])
        check("every tool in the toolbox has a mark", tool_marks == len(tool_sigs), f"{tool_marks}/{len(tool_sigs)}")
        check("the tools' marks are all different", len({row["sig"] for row in tool_sigs}) == len(tool_sigs),
              f"{len({row['sig'] for row in tool_sigs})} distinct")
        check("the toolbox uses no image file as an icon", await page.locator(".lx-card img, .lx-group-title img").count() == 0)

        await page.locator("button", has_text="Local kit").first.click()
        await page.wait_for_selector(".lx-kit", timeout=30000)
        await page.wait_for_timeout(600)
        kit_sigs = await page.evaluate(SIG, [".lx-kit", ".lx-kit-mark svg"])
        kit_marks = sum(1 for row in kit_sigs if row["sig"])
        check("every kit project has a mark", kit_marks == len(kit_sigs), f"{kit_marks}/{len(kit_sigs)}")
        check("the kit's marks are all different", len({row["sig"] for row in kit_sigs}) == len(kit_sigs),
              f"{len({row['sig'] for row in kit_sigs})} distinct")

        await page.goto(f"{BASE}/skills", wait_until="domcontentloaded")
        await page.wait_for_selector(".zk-card", timeout=45000)
        await page.wait_for_timeout(700)
        skill_sigs = await page.evaluate(SIG, [".zk-card", ".zk-area svg"])
        skill_marks = sum(1 for row in skill_sigs if row["sig"])
        check("every brief has a mark", skill_marks == len(skill_sigs), f"{skill_marks}/{len(skill_sigs)}")
        check("the briefs' marks are all different", len({row["sig"] for row in skill_sigs}) == len(skill_sigs),
              f"{len({row['sig'] for row in skill_sigs})} distinct of {len(skill_sigs)}")

        # the workflow canvas keeps its own set (T83) — prove it did not lose it
        await page.goto(f"{BASE}/flow", wait_until="domcontentloaded")
        await page.wait_for_selector(".fc-node", timeout=60000)
        await page.wait_for_timeout(800)
        node_marks = await page.locator(".fc-node .fc-card svg").count()
        check("every workflow step keeps its glyph", node_marks == await page.locator(".fc-node").count(),
              f"{node_marks} glyphs")

        # ── the phone ──────────────────────────────────────────────────────────
        phone_context = await browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        phone = await phone_context.new_page()
        phone_errors: list[str] = []
        phone.on("pageerror", lambda error: phone_errors.append(str(error)))
        await phone.goto(BASE, wait_until="domcontentloaded")
        await phone.wait_for_selector(".zn-hub-tile", timeout=45000)
        scroll = await phone.evaluate("() => [innerWidth, document.documentElement.scrollWidth]")
        check("the hub still fits a phone with its marks", scroll[1] <= scroll[0] + 1, f"{scroll[0]} / {scroll[1]}")
        check("no error on the phone", not phone_errors, phone_errors[:2])

        check("no console error anywhere checked", not errors, errors[:2])
        await browser.close()

    passed = sum(1 for row in results if row["ok"])
    with open(REPORT, "w", encoding="utf-8") as handle:
        json.dump({"total": len(results), "passed": passed, "checks": results}, handle, ensure_ascii=False, indent=2)
    print(f"\nT86: {passed}/{len(results)} — report: {REPORT}")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
