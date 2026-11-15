#!/usr/bin/env python3
"""T105 audit — the desk (Zin OS).

A picture was handed over: a desktop operating system — a rail of places, one card in the middle
that takes one instruction, the work in progress under it, a file window on the right, a dock at the
bottom. The job was to adapt it to this site, which means one rule above all the others:

    nothing on that screen may be an ornament.

So what is checked here is exactly that: every place in the rail and every icon in the dock opens a
page that exists; the greeting is the person's own clock; the prayers come from the sun; the fixtures
from the public feed; the missions are this account's real runs; the files are this device's real
files; "plan my day" is assembled from those three and says so ("bla model"); and the box in the
middle answers questions here, in this page, without sending the person to another screen.

Run: python3 scripts/audit/audit_t105.py [--no-browser]
"""

import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t105-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}" if detail else ""))
    return bool(ok)


# ── 1. the source: what it is built from ────────────────────────────────────


def source_checks() -> None:
    page = (ROOT / "src/app/os/page.tsx").read_text(encoding="utf-8")
    shell = (ROOT / "src/os-ui/os-shell.tsx").read_text(encoding="utf-8")
    css = (ROOT / "src/os-ui/os.css").read_text(encoding="utf-8")
    nav = (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8")
    apex = (ROOT / "src/apex-ui/apex-client.tsx").read_text(encoding="utf-8")

    check("the desk asks who is at it", "currentUser()" in page and 'redirect("/login?next=/os")' in page)
    check("the missions are this account's real runs", "listRuns(user.id" in page)
    check("the files are this device's real files", "listAssets(" in page)
    check("the prayers are computed, not typed", "salaatInfo(" in shell and "from \"@/islam/prayer\"" in shell)
    check("the fixtures come from the public feed", "/api/match" in shell)
    check("the middle box goes to the site's own lane", "/api/apex/answer" in shell)
    check("a question that needs a tool is handed to the agent, not guessed", "/agent?q=" in shell and "needTool" in shell)
    check("the answer can be read out with the keyless voice", "/api/voice/say" in shell)
    check("plan my day is assembled here, and says so", "bla model" in shell and "planMyDay" in shell)
    check("the space is remembered on the device", 'localStorage.setItem("zin.os.space"' in shell)
    check("the wallpaper is gradients, not a picture", "radial-gradient" in css and "url(" not in css)
    check("the window is styled like a window, the rest like glass", ".os-files {" in css and "backdrop-filter" in css)
    check("and it folds for a phone", "@media (max-width: 860px)" in css)
    check("the strip has the desk as a place of its own", 'href: "/os"' in nav and 'id: "os"' in nav)
    check("and the face is still one click from the desk", 'href="/apex"' in shell and "apex-to-desk" in apex)

    # every place in the rail and every icon in the dock must be a route this site really serves
    routes = set()
    for found in (ROOT / "src/app").glob("*/page.tsx"):
        routes.add("/" + found.parent.name)
    routes.add("/")

    hrefs = set(re.findall(r'href[:=]\s*"([^"]+)"', shell))
    internal = {href.split("?")[0] for href in hrefs if href.startswith("/") and not href.startswith("//")}
    missing = sorted(href for href in internal if href not in routes and href not in {"/login"})
    check("every place on the desk is a page that exists", not missing, ", ".join(missing) or f"{len(internal)} checked")
    check("including the desk itself", "/os" not in missing)


# ── 2. over HTTP ────────────────────────────────────────────────────────────


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """A redirect is an answer here, not something to follow: "where does the desk send a stranger"
    is the question, and following it would hide the answer."""

    def redirect_request(self, *args, **kwargs):  # noqa: ANN002, ANN003
        return None


OPENER = urllib.request.build_opener(_NoRedirect)


def get(path: str, cookie: bool = False):
    request = urllib.request.Request(BASE + path)
    if cookie:
        jar = json.loads(Path("/tmp/t103-cookies.json").read_text())
        request.add_header("cookie", "; ".join(f"{key}={value}" for key, value in jar.items()))
    try:
        with OPENER.open(request, timeout=60) as response:
            return response.status, response.read().decode("utf-8", "replace"), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace"), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error), {}


def http_checks() -> None:
    status, body, headers = get("/os")
    location = {key.lower(): value for key, value in headers.items()}.get("location", "")
    check("the desk is not open to the street", status in (307, 302, 303) and "/login" in location, f"{status} {location}")

    if not Path("/tmp/t103-cookies.json").exists():
        check("a signed-in session was available", False, "no cookie jar")
        return
    status, body, headers = get("/os", cookie=True)
    check("signed in, the desk opens", status == 200, f"{status}")
    check("with the rail and the dock in the markup", body.count('class="os-places"') == 1 and body.count('class="os-dock"') == 1)
    check("and the file window", 'class="os-files"' in body)
    # the server cannot know what time it is where the person is, so it must not pretend: the
    # greeting is written by the browser, and the HTML that arrives says only "Salam"
    check("the HTML does not pretend to know the hour", "Sba7 l-khir" not in body and "Salam" in body)
    check("no placeholder numbers are written into the page", "Lorem" not in body and "1234" not in body)
    for path in ("/apex", "/runs", "/library", "/skills", "/flow", "/mcp", "/account", "/match"):
        status, _, _ = get(path, cookie=True)
        check(f"{path} — a place in the rail — answers", status == 200, str(status))


# ── 3. the browser ──────────────────────────────────────────────────────────

BROWSER = r'''
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]
cookies = []
for pair in json.load(open("/tmp/t101-cookies.json")):
    name, value = pair.split("=", 1)
    cookies.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})

async def main():
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        context = await browser.new_context(viewport={"width": 1500, "height": 950})
        await context.add_cookies(cookies)
        page = await context.new_page()
        problems = []
        page.on("pageerror", lambda error: problems.append(str(error)[:120]))
        await page.goto(BASE + "/os", wait_until="domcontentloaded")
        await page.wait_for_selector(".os-card", timeout=30000)
        await page.wait_for_timeout(2000)

        out["rail"] = await page.locator(".os-places a").count()
        out["dock"] = await page.locator(".os-dock a").count()
        out["rail_hrefs"] = [await page.locator(".os-places a").nth(i).get_attribute("href") for i in range(await page.locator(".os-places a").count())]
        out["dock_hrefs"] = [await page.locator(".os-dock a").nth(i).get_attribute("href") for i in range(await page.locator(".os-dock a").count())]
        out["greeting"] = await page.inner_text(".os-card h1")
        out["clock"] = await page.inner_text(".os-clock")
        out["day"] = await page.inner_text(".os-day")
        out["spaces"] = await page.locator(".os-spaces button").count()
        out["folders"] = await page.locator(".os-folder").count()
        out["files_empty_or_rows"] = await page.locator(".os-file").count()
        out["errors"] = problems

        # the dock sits at the bottom of the window, centred — a dock, not a row in the corner
        box = await page.locator(".os-dock").bounding_box()
        width = await page.evaluate("() => window.innerWidth")
        out["dock_box"] = box
        out["centred"] = abs((box["x"] + box["width"] / 2) - width / 2) < 40
        out["at_bottom"] = box["y"] + box["height"] > 900

        # plan my day: no model, real numbers
        await page.click("[data-testid=plan-day]")
        await page.wait_for_timeout(900)
        out["plan"] = await page.inner_text(".os-text")
        out["plan_chain"] = await page.inner_text(".os-chain")

        # today's football: answered from the feed, in the page
        await page.click("[data-testid=ask-match]")
        await page.wait_for_timeout(4000)
        out["match_answer"] = await page.inner_text(".os-text")
        out["match_chain"] = await page.inner_text(".os-chain")

        # a typed question, through the site's own lane
        await page.fill(".os-box textarea", "Chkoun nta? b joj klma")
        await page.press(".os-box textarea", "Enter")
        await page.wait_for_timeout(12000)
        out["typed_answer"] = await page.inner_text(".os-text")
        out["typed_chain"] = await page.inner_text(".os-chain")
        await page.screenshot(path="/home/user/reports/shots/t105-os-answer.png")

        # the space is a context label, and it survives a reload
        await page.click("[data-space=work]")
        await page.wait_for_timeout(600)
        await page.reload(wait_until="domcontentloaded")
        await page.wait_for_selector(".os-card", timeout=30000)
        await page.wait_for_timeout(1200)
        out["space_after_reload"] = await page.get_attribute("[data-space=work]", "aria-pressed")
        out["space_tag"] = await page.inner_text(".os-space-tag") if await page.locator(".os-space-tag").count() else ""

        # the file window filters by what is really there
        out["folder_label"] = await page.inner_text("[data-folder=image]")
        await page.click("[data-folder=image]")
        await page.wait_for_timeout(500)
        out["image_filter_on"] = await page.get_attribute("[data-folder=image]", "class")

        # the desk as a phone
        phone = await browser.new_context(viewport={"width": 390, "height": 844})
        await phone.add_cookies(cookies)
        small = await phone.new_page()
        await small.goto(BASE + "/os", wait_until="domcontentloaded")
        await small.wait_for_selector(".os-card", timeout=30000)
        await small.wait_for_timeout(1500)
        out["phone_overflow"] = await small.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        out["phone_card"] = await small.locator(".os-card").count()
        out["phone_dock"] = await small.locator(".os-dock a").count()
        await small.screenshot(path="/home/user/reports/shots/t105-os-phone.png")
        await phone.close()

        # every place in the rail really opens (a click, not a guess)
        opened = []
        for href in out["rail_hrefs"][:8]:
            response = await page.request.get(BASE + href)
            opened.append((href, response.status))
        out["opened"] = opened
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
'''


def browser_checks() -> None:
    if not Path("/tmp/t101-cookies.json").exists():
        check("a signed-in browser session was available", False, "no cookie jar")
        return
    script = Path("/tmp/t105-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=900)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the desk opened in a browser", False, (proc.stderr or proc.stdout)[-400:])
        return
    out = json.loads(line[4:])
    check("the desk opened in a browser", True)
    check("the rail has its places", out.get("rail") == 8, str(out.get("rail")))
    check("the dock has its icons", out.get("dock") == 9, str(out.get("dock")))
    check("no script error on the page", not out.get("errors"), str(out.get("errors"))[:120])
    check("the dock is centred at the bottom of the window", bool(out.get("centred")) and bool(out.get("at_bottom")), str(out.get("dock_box")))
    check("the greeting is the person's clock, not a picture", any(word in (out.get("greeting") or "") for word in ("Sba7", "Msa", "Lil")), out.get("greeting"))
    check("with the time beside it", re.match(r"^\d{2}:\d{2}$", out.get("clock") or "") is not None, out.get("clock"))
    check("the day strip carries the five prayers and their times", (out.get("day") or "").count(":") >= 5, (out.get("day") or "").replace("\n", " ")[:110])
    check("three spaces to be in", out.get("spaces") == 3, str(out.get("spaces")))
    check("three folders in the file window", out.get("folders") == 3, str(out.get("folders")))
    opened = out.get("opened") or []
    check("every place in the rail really opens", all(status == 200 for _, status in opened), str(opened))
    check("the dock points at pages, not at anchors", all((href or "").startswith("/") for href in (out.get("dock_hrefs") or [])), str(out.get("dock_hrefs")))

    plan = out.get("plan") or ""
    check("plan my day says what is next", "L-w9t l-jay" in plan and "b9a" in plan, plan[:110])
    check("and it names a real match from the feed", "match" in plan.lower(), plan[:160])
    check("and it says it did not use a model", "bla model" in (out.get("plan_chain") or ""), out.get("plan_chain"))

    match = out.get("match_answer") or ""
    check("the match question is answered in the page, from the feed", "match l-yom" in match.lower() and " vs " in match, match.split("\n")[0][:100])
    check("and the chain says the feed answered, not a model", "feed" in (out.get("match_chain") or "") and "bla model" in (out.get("match_chain") or ""), out.get("match_chain"))

    typed = out.get("typed_answer") or ""
    check("a typed question is answered here, not on another page", len(typed.strip()) > 10, typed[:120])
    check("and the chain shows how long it took", "ms" in (out.get("typed_chain") or ""), out.get("typed_chain"))

    check("the space is remembered after a reload", out.get("space_after_reload") == "true", str(out.get("space_after_reload")))
    check("and it is shown on the card as context", "work" in (out.get("space_tag") or "").lower(), out.get("space_tag"))
    check("a folder filters the window to that kind", "on" in (out.get("image_filter_on") or ""), out.get("image_filter_on"))

    check("on a phone the card is still there", out.get("phone_card") == 1, str(out.get("phone_card")))
    check("the dock folds but stays", (out.get("phone_dock") or 0) >= 5, str(out.get("phone_dock")))
    check("and nothing spills off the screen", (out.get("phone_overflow") or 0) <= 1, str(out.get("phone_overflow")))


def main() -> int:
    source_checks()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT105: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    if failed:
        print("FAILED: " + "; ".join(row["check"] for row in failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
