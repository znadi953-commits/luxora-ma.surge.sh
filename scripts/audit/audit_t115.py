"""T115 — Hacker News and the free-API catalogue, tested the way a person uses them.

1. /news opens signed out, shows a heading, the top stories, switches feed, searches, opens comments.
2. /apis opens signed out, calls every API, prints a status for each, and "Try" returns a real answer.
3. Neither page throws in the console, and /api/news is one request instead of thirty-one.
"""
import asyncio, json, pathlib, time
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:3000"
OUT = {}


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = await browser.new_context(viewport={"width": 1440, "height": 1000})
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:160]))
        page.on("console", lambda m: errors.append(m.text[:160]) if m.type == "error" else None)

        # ── /news, signed out ────────────────────────────────────────────────
        requests = []
        page.on("request", lambda r: requests.append(r.url))
        started = time.time()
        await page.goto(BASE + "/news", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_selector(".nw-list li", timeout=60000)
        await page.wait_for_timeout(1500)
        OUT["news_ms"] = int((time.time() - started) * 1000)
        OUT["news_h1"] = (await page.eval_on_selector_all("h1", "e => e.map(x => x.innerText)"))[:1]
        OUT["news_rows_initial"] = await page.eval_on_selector_all(".nw-list > li", "e => e.length")
        OUT["news_titles"] = (await page.eval_on_selector_all(".nw-title", "e => e.map(x => x.innerText)"))[:3]
        OUT["news_went_to_hn_direct"] = [u for u in requests if "firebaseio" in u or "hn.algolia" in u]

        # a different feed
        await page.click(".nw-tabs button:nth-child(3)")   # New
        await page.wait_for_timeout(4500)
        OUT["news_after_new_tab"] = await page.eval_on_selector_all(".nw-list > li", "e => e.length")
        OUT["news_line_after_tab"] = (await page.eval_on_selector_all(".nw-line", "e => e.map(x => x.innerText)"))[:1]

        # search
        await page.fill(".nw-search input", "sqlite")
        await page.wait_for_timeout(6000)
        OUT["news_search_rows"] = await page.eval_on_selector_all(".nw-list > li", "e => e.length")
        OUT["news_search_first"] = (await page.eval_on_selector_all(".nw-title", "e => e.map(x => x.innerText)"))[:2]

        # comments
        await page.click(".nw-list > li:first-child .nw-comments")
        await page.wait_for_timeout(6000)
        OUT["news_comments_open"] = await page.eval_on_selector_all(".nw-thread", "e => e.length")
        OUT["news_comment_rows"] = await page.eval_on_selector_all(".nw-comment", "e => e.length")
        await page.screenshot(path="/home/user/reports/shots/t115-news.png")

        # ── /apis, signed out ───────────────────────────────────────────────
        await page.goto(BASE + "/apis", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_selector(".ap-card", timeout=60000)
        await page.wait_for_timeout(1500)
        await page.wait_for_function("document.querySelectorAll('.ap-card[data-state=\"up\"], .ap-card[data-state=\"down\"]').length >= 20", timeout=90000)
        OUT["apis_h1"] = (await page.eval_on_selector_all("h1", "e => e.map(x => x.innerText)"))[:1]
        OUT["apis_cards"] = await page.eval_on_selector_all(".ap-card", "e => e.length")
        OUT["apis_up"] = await page.eval_on_selector_all(".ap-card[data-state='up']", "e => e.length")
        OUT["apis_down"] = await page.eval_on_selector_all(".ap-card[data-state='down']", "e => e.length")
        OUT["apis_stamp"] = (await page.eval_on_selector_all(".ap-stamp", "e => e.map(x => x.innerText)"))[:1]
        OUT["apis_gone_rows"] = await page.eval_on_selector_all(".ap-gone li", "e => e.length")

        # Try one: Wikipedia with a typed word
        card = page.locator(".ap-card", has_text="Wikipedia REST").first
        await card.locator("input").fill("Marrakech")
        await card.locator("button", has_text="Try").click()
        await page.wait_for_timeout(5000)
        OUT["apis_try_output"] = (await card.locator(".ap-out").inner_text())[:160]
        await page.screenshot(path="/home/user/reports/shots/t115-apis.png", full_page=False)

        OUT["console_errors"] = errors[:6]
        await browser.close()


asyncio.run(main())
print(json.dumps(OUT, ensure_ascii=False, indent=1))
pathlib.Path("/home/user/reports/t115-news-apis.json").write_text(json.dumps(OUT, ensure_ascii=False, indent=1))
