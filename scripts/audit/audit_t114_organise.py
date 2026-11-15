"""T114 — the organisation checks a person actually does with their hands.

1. /directory: does it list everything, and does typing a Darija word narrow it?
2. ⌘K / Ctrl+K: does the palette open on a normal page, search, and navigate?
3. The drawer (☰): does it hold every page, once?
4. The bar: how many items, and is the old duplicate (/diagram) gone?
5. /flow: does the page now name itself?
"""
import asyncio, json, pathlib
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:3000"
COOKIES = json.loads(pathlib.Path("/tmp/t101-cookies.json").read_text())
jar = []
for entry in COOKIES:
    if isinstance(entry, str) and "=" in entry:
        n, _, v = entry.partition("=")
        jar.append({"name": n, "value": v, "domain": "127.0.0.1", "path": "/"})

out = {}


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 950})
        await ctx.add_cookies(jar)
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:160]))
        page.on("console", lambda m: errors.append(m.text[:160]) if m.type == "error" else None)

        # 1 — the map page
        await page.goto(BASE + "/directory", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_timeout(2500)
        out["directory_cards"] = await page.eval_on_selector_all(".dr-card", "els => els.length")
        out["directory_sections"] = await page.eval_on_selector_all(".dr-section", "els => els.length")
        out["directory_h1"] = (await page.eval_on_selector_all("h1", "e => e.map(x => x.innerText)"))[:2]
        await page.fill(".dr-search input", "sawt")
        await page.wait_for_timeout(600)
        out["search_sawt"] = await page.eval_on_selector_all(".dr-card-body strong", "els => els.map(e => e.innerText)")
        await page.fill(".dr-search input", "flous")
        await page.wait_for_timeout(600)
        out["search_flous"] = await page.eval_on_selector_all(".dr-card-body strong", "els => els.map(e => e.innerText)")
        await page.fill(".dr-search input", "clients")
        await page.wait_for_timeout(600)
        out["search_clients"] = await page.eval_on_selector_all(".dr-card-body strong", "els => els.map(e => e.innerText)")
        await page.screenshot(path="/home/user/reports/shots/t114-directory.png", full_page=False)

        # 2 — the palette on a normal page
        await page.goto(BASE + "/home", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_timeout(2500)
        await page.keyboard.press("Control+k")
        await page.wait_for_timeout(700)
        out["palette_open"] = await page.eval_on_selector_all(".zn-palette", "e => e.length")
        await page.fill(".zn-palette-input input", "voix")
        await page.wait_for_timeout(500)
        out["palette_voix"] = await page.eval_on_selector_all(".zn-palette-label", "els => els.map(e => e.innerText)")
        await page.fill(".zn-palette-input input", "video")
        await page.wait_for_timeout(500)
        out["palette_video"] = await page.eval_on_selector_all(".zn-palette-label", "els => els.map(e => e.innerText)")
        await page.screenshot(path="/home/user/reports/shots/t114-palette.png")
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(2500)
        out["palette_enter_went_to"] = page.url.replace(BASE, "")
        out["palette_closed_after_enter"] = await page.eval_on_selector_all(".zn-palette", "e => e.length")

        # 3 — the drawer
        await page.goto(BASE + "/home", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_timeout(1500)
        await page.set_viewport_size({"width": 420, "height": 900})
        await page.wait_for_timeout(400)
        await page.click(".zn-burger")
        await page.wait_for_timeout(600)
        out["drawer_items"] = await page.eval_on_selector_all(".zn-drawer .zn-menu-item", "els => els.length")
        hrefs = await page.eval_on_selector_all(".zn-drawer .zn-menu-item", "els => els.map(e => e.getAttribute('href'))")
        out["drawer_unique_hrefs"] = len(set(hrefs))
        out["drawer_groups"] = await page.eval_on_selector_all(".zn-drawer-label", "els => els.map(e => e.innerText.split('\\n')[0])")
        await page.screenshot(path="/home/user/reports/shots/t114-drawer.png")

        # 4 — the bar
        await page.goto(BASE + "/home", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_timeout(1500)
        out["bar_links"] = await page.eval_on_selector_all(".zn-nav-link", "els => els.map(e => e.innerText)")
        out["bar_groups"] = await page.eval_on_selector_all(".zn-nav-group > button", "els => els.map(e => e.innerText)")
        out["bar_palette_btn"] = await page.eval_on_selector_all(".zn-palette-btn", "e => e.length")
        out["bar_all_btn"] = await page.eval_on_selector_all(".zn-all-btn", "e => e.length")
        await page.screenshot(path="/home/user/reports/shots/t114-bar.png", clip={"x": 0, "y": 0, "width": 1440, "height": 90})

        # 5 — /flow names itself now
        await page.goto(BASE + "/flow", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_timeout(2500)
        out["flow_h1"] = await page.eval_on_selector_all("h1", "e => e.map(x => x.innerText)")
        out["flow_words"] = await page.evaluate("document.body.innerText.trim().split(/\\s+/).length")

        out["console_errors"] = errors[:8]
        await browser.close()


asyncio.run(main())
print(json.dumps(out, ensure_ascii=False, indent=1))
pathlib.Path("/home/user/reports/t114-organisation.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
