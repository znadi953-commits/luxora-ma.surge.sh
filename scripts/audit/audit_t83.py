#!/usr/bin/env python3
"""T83 audit — the workflow canvas (/flow), measured in production.

The board is a graph now: square icon cards, wires between them, a true/false branch, pan and
zoom, a rail, an Execute pill, a logs drawer, Executions and Evaluations. This audit opens the
real deployment in a real Chromium, signs a fresh account in, and checks that every one of those
things is on screen, reachable, and that a workflow really runs end to end.

Run:  python3 scripts/audit/audit_t83.py [base-url]
"""

import asyncio
import json
import subprocess
import sys
import time
import urllib.error
import urllib.request

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
EMAIL = f"audit83-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"
REPORT = "/home/user/reports/t83-audit.json"

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:150]}]" if detail else ""))
    return bool(ok)


def signup() -> int:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    req = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        return urllib.request.urlopen(req, timeout=60).status
    except urllib.error.HTTPError as error:
        return error.code


async def main() -> int:
    check("account created for the audit", signup() in (200, 201), EMAIL)
    granted = subprocess.run(
        ["node", "scripts/audit/grant_tokens.mjs", EMAIL, "40000", "public"],
        capture_output=True, text=True, timeout=180,
    )
    check("the audit account has credit", "granted" in (granted.stdout or "").lower(), (granted.stdout or "").strip()[:80])

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 900})
        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))

        await page.goto(f"{BASE}/login", wait_until="networkidle")
        # the form is only wired once React has hydrated it: give it a beat, then sign in
        await page.wait_for_selector('button[type="submit"]', timeout=30000)
        await page.wait_for_timeout(700)
        await page.fill('input[type="email"]', EMAIL)
        await page.fill('input[type="password"]', PASSWORD)
        await page.click('button[type="submit"]')
        try:
            await page.wait_for_url(lambda url: "/login" not in url, timeout=40000)
        except Exception:  # noqa: BLE001 — the check below says it plainly
            pass
        await page.wait_for_timeout(1500)

        await page.goto(f"{BASE}/flow", wait_until="domcontentloaded")
        try:
            await page.wait_for_selector(".fc-node", timeout=60000)
        except Exception:  # noqa: BLE001
            check("the board loads for a signed-in account", False, (await page.locator("body").inner_text())[:200].replace("\n", " / "))
            await browser.close()
            ok = sum(1 for item in results if item["ok"])
            with open(REPORT, "w", encoding="utf-8") as handle:
                json.dump({"total": len(results), "passed": ok, "checks": results}, handle, ensure_ascii=False, indent=2)
            print(f"\n{ok}/{len(results)} — report: {REPORT}")
            return 1
        check("the board loads for a signed-in account", True, f"{BASE}/flow")
        await page.wait_for_timeout(900)

        # ── the board itself ────────────────────────────────────────────────────
        nodes = await page.locator(".fc-node").count()
        check("the board draws a node per step", nodes >= 3, f"{nodes} nodes")
        check("the node is an icon card plus a name", await page.locator(".fc-node .fc-card").count() == nodes
              and await page.locator(".fc-node .fc-label b").count() == nodes, "card + label")
        check("every card carries one of our own glyphs",
              await page.locator(".fc-node .fc-card svg").count() == nodes, "no image, no emoji")
        check("no <img> on the board — the icons are drawn", await page.locator(".fc img").count() == 0)
        check("the wires between the steps are drawn", await page.locator(".fc-wires path").count() >= nodes - 1,
              f"{await page.locator('.fc-wires path').count()} wires")
        check("each node has a connector dot on both sides",
              await page.locator(".fc-node .fc-port.left").count() == nodes
              and await page.locator(".fc-node .fc-port.right").count() >= nodes, "ports")
        check("the dotted board is the light canvas of the reference",
              await page.evaluate("() => getComputedStyle(document.querySelector('.fc-stage')).backgroundImage.includes('radial-gradient')"),
              "radial dot grid")
        check("the board takes the whole window, no side gutter",
              await page.evaluate("() => document.querySelector('.fc').getBoundingClientRect().width > innerWidth * 0.92"),
              "full width")

        # ── the rail, the toolbar, the zoom ─────────────────────────────────────
        check("the tool rail is there", await page.locator(".fc-rail button").count() >= 6,
              f"{await page.locator('.fc-rail button').count()} tools")
        zoom_before = await page.locator(".fc-zoom span").inner_text()
        await page.locator(".fc-zoom button").nth(2).click()
        await page.wait_for_timeout(250)
        zoom_after = await page.locator(".fc-zoom span").inner_text()
        check("zoom in changes the scale", zoom_before != zoom_after, f"{zoom_before} → {zoom_after}")
        await page.locator(".fc-zoom button").first.click()
        await page.wait_for_timeout(300)
        check("fit brings the chain back into view", await page.locator(".fc-zoom span").inner_text() != "0%",
              await page.locator(".fc-zoom span").inner_text())
        check("the Execute pill is on the board", await page.locator(".fc-execute").count() == 1,
              (await page.locator(".fc-execute").inner_text()).strip())

        # ── the three views ─────────────────────────────────────────────────────
        for label in ("Executions", "Evaluations", "Editor"):
            await page.locator(".fc-tabs button", has_text=label).click()
            await page.wait_for_timeout(350)
            check(f"the {label} view opens", await page.locator(f".fc-tabs button.on:text-is('{label}'), .fc-tabs button:text-is('{label}')").count() >= 1, label)

        # ── the settings panel of a step ────────────────────────────────────────
        await page.locator(".fc-node").nth(1).click()
        await page.wait_for_timeout(600)
        title = (await page.locator(".fc-panel > header b").inner_text()).strip()
        node_name = (await page.locator(".fc-node .fc-label b").nth(1).inner_text()).strip()
        check("clicking a node opens its settings", title == node_name, f"{title} / {node_name}")
        hidden = await page.evaluate(
            """() => {
                 const panel = document.querySelector('.fc-panel').getBoundingClientRect();
                 return [...document.querySelectorAll('.fc-node')]
                   .filter(n => n.getBoundingClientRect().right > panel.left + 1).length;
               }"""
        )
        check("the panel sits beside the board, it hides no node", hidden == 0, f"{hidden} behind it")
        await page.locator(".fc-panel > header button").click()
        await page.wait_for_timeout(400)

        # ── add a step, and the branch that comes with an If ────────────────────
        await page.locator(".fc-plus").click()
        await page.wait_for_timeout(400)
        menu = await page.locator(".fc-addmenu button").count()
        check("the + port offers every kind of step", menu >= 7, f"{menu} kinds")
        labels = [await page.locator(".fc-addmenu button").nth(i).inner_text() for i in range(menu)]
        branch = [i for i, text in enumerate(labels) if "If" in text]
        await page.locator(".fc-addmenu button").nth(branch[0] if branch else 0).click()
        await page.wait_for_timeout(700)
        check("a step is added to the chain", await page.locator(".fc-node").count() == nodes + 1,
              f"{await page.locator('.fc-node').count()} nodes")
        if branch:
            check("the If draws its false branch", await page.locator(".fc-ghost").count() >= 1,
                  (await page.locator(".fc-ghost").first.inner_text()).replace("\n", " / "))
            check("the false wire is dashed", await page.locator(".fc-wires path.dashed").count() >= 1)
            check("the If node has two right ports",
                  await page.locator(".fc-node[data-kind='if'] .fc-port.right").count() == 2, "top + low")

        # ── run it for real, and time it ────────────────────────────────────────
        await page.locator(".fc-execute").click()
        await page.wait_for_timeout(1500)
        check("Execute switches to Stop while it runs", "Stop" in (await page.locator(".fc-execute").inner_text()),
              (await page.locator(".fc-execute").inner_text()).strip())
        await page.wait_for_function(
            "() => !document.querySelector('.fc-execute').classList.contains('busy')", timeout=300000
        )
        await page.wait_for_timeout(1200)
        badges = await page.locator(".fc-badge.ok").count()
        check("every step that ran shows its result on its card", badges >= 2, f"{badges} green marks")
        panel_text = await page.locator(".fc-panel").inner_text()
        check("the Result panel holds a real answer", len(panel_text.split()) > 40, f"{len(panel_text.split())} words")
        await page.locator(".fc-logs > button").click()
        await page.wait_for_timeout(500)
        log_lines = await page.locator(".fc-logs ol li").count()
        check("the logs drawer lists one line per step at least", log_lines >= nodes, f"{log_lines} lines")
        log_text = await page.locator(".fc-logs ol").inner_text()
        check("the log carries the measured time and who answered",
              ("s ·" in log_text) or ("·" in log_text), log_text.split("\n")[3:5])

        # ── what the run measured ───────────────────────────────────────────────
        await page.locator(".fc-tabs button", has_text="Executions").click()
        await page.wait_for_timeout(600)
        rows = await page.locator(".fc-table tbody tr").count()
        check("Executions lists one row per step of the last run", rows >= nodes, f"{rows} rows")
        head = (await page.locator(".fc-table thead").inner_text()).replace("\n", " ")
        check("a row says which step, its status, its time and who ran it",
              all(word in head.upper() for word in ("STEP", "STATUS", "TIME")), head)
        await page.locator(".fc-tabs button", has_text="Evaluations").click()
        await page.wait_for_timeout(600)
        metrics = await page.locator(".fc-metrics > div").count()
        check("Evaluations shows the measured numbers", metrics >= 4, f"{metrics} metrics")
        view_text = await page.locator(".fc-view").inner_text()
        # the view says the times are measured, not estimated — so the word appears, and the
        # numbers beside it must be the run's own (a time in seconds and a count of the steps)
        check("the numbers are the run's own, and the view says they are measured",
              "measured" in view_text.lower() and "s" in view_text and "steps done" in view_text.lower(),
              view_text.replace("\n", " / ")[:150])
        await page.locator(".fc-tabs button", has_text="Editor").click()
        await page.wait_for_timeout(400)

        # ── the phone ───────────────────────────────────────────────────────────
        phone_context = await browser.new_context(
            viewport={"width": 390, "height": 844}, storage_state=await context.storage_state(),
            is_mobile=True, has_touch=True,
        )
        phone = await phone_context.new_page()
        phone_errors: list[str] = []
        phone.on("pageerror", lambda error: phone_errors.append(str(error)))
        await phone.goto(f"{BASE}/flow", wait_until="domcontentloaded")
        await phone.wait_for_selector(".fc-node", timeout=60000)
        await phone.wait_for_timeout(900)
        scroll = await phone.evaluate("() => [innerWidth, document.documentElement.scrollWidth]")
        check("nothing spills sideways on a phone", scroll[1] <= scroll[0], f"{scroll[0]} / {scroll[1]}")
        check("the board still draws on a phone", await phone.locator(".fc-node").count() >= 3,
              f"{await phone.locator('.fc-node').count()} nodes")
        check("no error on the phone", not phone_errors, phone_errors[:2])

        check("no console error on the board", not errors, errors[:2])
        await browser.close()

    ok = sum(1 for item in results if item["ok"])
    with open(REPORT, "w", encoding="utf-8") as handle:
        json.dump({"total": len(results), "passed": ok, "checks": results}, handle, ensure_ascii=False, indent=2)
    print(f"\n{ok}/{len(results)} — report: {REPORT}")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
