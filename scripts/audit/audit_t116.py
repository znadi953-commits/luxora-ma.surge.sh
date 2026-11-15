"""T116 — /understand now takes any website, and it is tested on real ones.

For each site: does the crawl come back, how many pages, how many links, does it name what the site is
built with, does it list what is missing — and does the page draw it (in a browser, signed in)?
Also: the address guard, because "fetch any URL" is how a server gets used as a proxy.
"""
import asyncio, json, pathlib, time
import urllib.request

BASE = "http://127.0.0.1:3000"
COOKIE = "; ".join(json.loads(pathlib.Path("/tmp/t101-cookies.json").read_text()))
SITES = ["luxora-studio-blush.vercel.app", "openstreetmap.org", "news.ycombinator.com"]
OUT = {}


def post(payload: dict) -> dict:
    request = urllib.request.Request(
        BASE + "/api/understand",
        data=json.dumps(payload).encode(),
        headers={"content-type": "application/json", "cookie": COOKIE},
    )
    with urllib.request.urlopen(request, timeout=120) as response:
        return json.loads(response.read().decode())


def check_sites() -> None:
    for site in SITES:
        started = time.time()
        try:
            body = post({"site": site})
        except Exception as error:  # noqa: BLE001
            OUT[site] = {"error": str(error)[:120]}
            continue
        if "graph" not in body:
            OUT[site] = {"error": body.get("error", "no graph")}
            continue
        graph, info = body["graph"], body["graph"]["site"]
        OUT[site] = {
            "ms": int((time.time() - started) * 1000),
            "title": info["title"][:70],
            "pages": len(info["pages"]),
            "links": graph["stats"]["edges"],
            "external_hosts": graph["stats"]["packages"],
            "tech": info["tech"],
            "missing": info["missing"],
            "orphans": graph["orphans"],
            "has_reading_order": bool(graph["readingOrder"]),
            "text_lines": len(body.get("text", "").split("\n")),
        }


def check_guard() -> None:
    bad = ["http://127.0.0.1:3000", "http://192.168.1.1", "http://169.254.169.254/latest/meta-data", "http://10.0.0.5"]
    OUT["guard"] = {}
    for address in bad:
        try:
            body = post({"site": address})
            OUT["guard"][address] = body.get("error", "NO REFUSAL — it tried to fetch it")
        except Exception as error:  # noqa: BLE001
            OUT["guard"][address] = f"refused ({str(error)[:40]})"


async def check_browser() -> None:
    from playwright.async_api import async_playwright

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        context = await browser.new_context(viewport={"width": 1440, "height": 1100})
        jar = []
        for entry in json.loads(pathlib.Path("/tmp/t101-cookies.json").read_text()):
            name, _, value = entry.partition("=")
            jar.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})
        await context.add_cookies(jar)
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:140]))
        page.on("console", lambda m: errors.append(m.text[:140]) if m.type == "error" else None)
        await page.goto(BASE + "/understand", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_timeout(2000)
        await page.click(".zu-modes button:nth-child(1)")
        await page.fill(".zu-form input", "luxora-studio-blush.vercel.app")
        await page.click(".zu-form button[type=submit]")
        await page.wait_for_selector(".zu-canvas svg", timeout=120000)
        await page.wait_for_timeout(2500)
        OUT["browser"] = {
            "h1": await page.evaluate("document.querySelector('h1').innerText"),
            "nodes": await page.eval_on_selector_all(".zu-canvas .zu-node", "e => e.length"),
            "labels": (await page.eval_on_selector_all(".zu-canvas text", "e => e.map(x => x.textContent)"))[:6],
            "stats": await page.eval_on_selector_all(".zu-stats div", "e => e.map(x => x.innerText.replace('\\n', ' '))"),
            "table_rows": await page.eval_on_selector_all(".zu-table tbody tr", "e => e.length"),
            "console_errors": errors[:4],
        }
        await page.screenshot(path="/home/user/reports/shots/t116-audit.png")
        await browser.close()


check_sites()
check_guard()
asyncio.run(check_browser())
print(json.dumps(OUT, ensure_ascii=False, indent=1))
pathlib.Path("/home/user/reports/t116-site-map.json").write_text(json.dumps(OUT, ensure_ascii=False, indent=1))
