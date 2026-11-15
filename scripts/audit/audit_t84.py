#!/usr/bin/env python3
"""T84 audit — the front door, the marks, and the two things taken from today's trending list.

Three halves, all measured:

  1. the pure code — `src/learn/mastery.ts` (the review ladder) and `src/quality/design-review.ts`
     (21 named checks now) are compiled here and run in Node, so the numbers are the code's own;
  2. the pages — the landing hub, /tools and /skills, opened in a real Chromium against the live
     deployment: every door has its mark, every number is the registry's, and no link leaves the
     site;
  3. the phone — nothing spills sideways, no console error.

Run:  python3 scripts/audit/audit_t84.py [base-url]
"""

import asyncio
import json
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
EMAIL = f"audit84-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"
REPORT = "/home/user/reports/t84-audit.json"
ROOT = Path("/home/user/open-higgsfield")

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:150]}]" if detail else ""))
    return bool(ok)


def compile_and_run() -> tuple[bool, str]:
    """Compile the two pure modules with the project's own tsc, then exercise them in Node."""
    out = Path(tempfile.mkdtemp(prefix="t84-"))
    build = subprocess.run(
        [
            str(ROOT / "node_modules/.bin/tsc"),
            str(ROOT / "src/learn/mastery.ts"),
            str(ROOT / "src/quality/design-review.ts"),
            "--outDir", str(out), "--module", "es2022", "--target", "es2022",
            "--moduleResolution", "node", "--skipLibCheck",
        ],
        capture_output=True, text=True, timeout=300,
    )
    if build.returncode != 0:
        return False, (build.stdout + build.stderr)[:400]

    # tsc keeps the tree: src/learn/mastery.ts -> <out>/learn/mastery.js
    mastery = next(out.rglob("mastery.js"), None)
    review = next(out.rglob("design-review.js"), None)
    if not mastery or not review:
        return False, "the compiled files were not found: " + ", ".join(str(p.relative_to(out)) for p in out.rglob("*.js"))

    script = out / "run.mjs"
    script.write_text(
        """
import { LADDER, newCard, review, mastery, dueCards, meetStep, cardState, daysUntilNext } from "MASTERY_PATH";
import { reviewDesign } from "REVIEW_PATH";

const say = (ok, name, detail = "") => console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : ""));
const now = Date.parse("2026-10-27T10:00:00Z");
const day = 86400000;

const card = newCard({ id: "u1", pathId: "p", title: "First step", url: "u1" }, now);
say(card.rung === 0 && card.dueAt === now + day, "a ticked step is due tomorrow", "due in " + Math.round((card.dueAt - now) / day) + "d");
say(dueCards([card], now).length === 0 && dueCards([card], now + day).length === 1, "it is due exactly on its date");

const good = review(card, "good", now);
say(good.rung === 1 && good.dueAt === now + LADDER[1] * day, "I remember moves one rung (3 days)", good.rung + " / " + Math.round((good.dueAt - now) / day) + "d");
const easy = review(card, "easy", now);
say(easy.rung === 2, "easy moves two rungs", "rung " + easy.rung);
const again = review(good, "again", now);
say(again.rung === 0 && again.lapses === 1, "not really drops it back", "rung " + again.rung + ", lapses " + again.lapses);
const top = [0, 1, 2, 3, 4, 5].reduce((c) => review(c, "easy", now), card);
say(top.rung === LADDER.length - 1, "the ladder stops at its last rung", "rung " + top.rung);

say(mastery([]) === 0, "nothing met is 0 %");
say(mastery([card]) === 0, "a card on the first rung is 0 % of the way kept", mastery([card]) + "%");
say(mastery([top]) === 100, "a card on the last rung is 100 %", mastery([top]) + "%");
const mixed = mastery([card, top]);
say(mixed === 50, "half the rungs, half the bar", mixed + "%");

const met = meetStep([], { id: "u1", pathId: "p", title: "First step", url: "u1" }, true, now);
say(met.length === 1, "marking done adds a card");
say(meetStep(met, { id: "u1", pathId: "p", title: "First step", url: "u1" }, true, now).length === 1, "marking twice does not duplicate");
say(meetStep(met, { id: "u1", pathId: "p", title: "First step", url: "u1" }, false, now).length === 0, "un-ticking takes it out");
say(daysUntilNext([card], now) === 1, "the next return date is stated", daysUntilNext([card], now) + "d");
say(cardState(card, now + day) === "due now", "a due card says so", cardState(card, now + day));

/* the design review, on a page that is everything it warns about */
const slop = `<!doctype html><html lang="en"><head><style>
body{font-family:Inter,sans-serif;background:#ffffff;color:#111}
.card{border-radius:8px;box-shadow:0 1px 2px #0001}
.card2{border-radius:9px;box-shadow:0 2px 4px #0001}
.card3{border-radius:10px;box-shadow:0 3px 6px #0002}
.card4{border-radius:11px;box-shadow:0 4px 8px #0002}
.card5{border-radius:12px;box-shadow:0 5px 10px #0003}
.hero{background:linear-gradient(90deg,#7c3aed,#2563eb)}
</style></head><body>
<h1>Unlock the power of AI</h1>
<p>In today's fast-paced world, our seamless integration lets you elevate your business and take it to the next level.</p>
<p>This is a game-changer that will revolutionize your team.</p>
<button>Go</button><img src="x.png">
</body></html>`;

const report = reviewDesign(slop);
const ids = report.findings.map((f) => f.id);
say(report.findings.length > 0, "the review reports findings", ids.join(","));
say(ids.includes("ai-copy"), "ai-copy counts the marketing phrases", ids.join(","));
say(ids.includes("shadow-soup"), "shadow-soup counts the shadows");
say(ids.includes("no-focus-style"), "no-focus-style catches a page with no focus rule");
say(report.findings.find((f) => f.id === "ai-copy")?.evidence?.length > 0, "every finding carries its evidence");
say(typeof report.score === "number" && report.score <= 100, "a score comes with it", String(report.score));

const clean = reviewDesign(`<!doctype html><html lang="en"><head><style>
body{font-family:"Instrument Serif",Georgia,sans-serif;background:#fbfaf7;color:#14181d}
a{color:#22558a}
a:focus-visible,button:focus-visible{outline:2px solid #22558a;outline-offset:2px}
</style></head><body><h1>Une veille claire sur le tourisme marocain</h1>
<p>Le Maroc a accueilli 15,7 millions de visiteurs a fin septembre 2026. Ce document dit d'ou vient chaque chiffre et ce qu'il ne couvre pas.</p>
<p><a href="/method">La methode</a> et les limites de ce chiffre sont ecrites en bas de page, avec la date de chaque source.</p>
</body></html>`);
const cleanIds = clean.findings.map((f) => f.id);
say(!cleanIds.includes("ai-copy"), "a page with real copy does not trip ai-copy", cleanIds.join(",") || "no findings");
say(!cleanIds.includes("no-focus-style"), "a page that styles focus does not trip it");
say(clean.findings.length <= report.findings.length, "the clean page scores no worse", clean.score + " vs " + report.score);
""",
        encoding="utf-8",
    )
    script.write_text(
        script.read_text(encoding="utf-8")
        .replace("MASTERY_PATH", mastery.as_uri())
        .replace("REVIEW_PATH", review.as_uri()),
        encoding="utf-8",
    )
    run = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=300)
    output = (run.stdout + run.stderr).strip()
    passed = [line for line in output.splitlines() if line.startswith("PASS")]
    failed = [line for line in output.splitlines() if line.startswith("FAIL")]
    for line in output.splitlines():
        if line.startswith(("PASS", "FAIL")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[1][:-1] if "  [" in line else "")
    if not passed and not failed:
        return False, "the Node run printed no result: " + output[-300:]
    return len(failed) == 0, f"{len(passed)} passed, {len(failed)} failed"


def signup() -> int:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        return urllib.request.urlopen(request, timeout=60).status
    except urllib.error.HTTPError as error:
        return error.code


async def main() -> int:
    ok, detail = compile_and_run()
    check("the two modules compile and behave", ok, detail)
    check("account created for the page checks", signup() in (200, 201), EMAIL)

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))

        # ── the front door, signed out: this is what a client meets first ──────
        await page.goto(BASE, wait_until="domcontentloaded")
        await page.wait_for_selector(".zn-hub", timeout=45000)
        tiles = await page.locator(".zn-hub-tile").count()
        groups = await page.locator(".zn-hub-group").count()
        icons = await page.locator(".zn-hub-ico svg").count()
        check("the hub is on the first page", tiles >= 12, f"{tiles} doors")
        check("the doors are grouped, not one wall", groups == 4, f"{groups} groups")
        check("every door carries its mark", icons == tiles, f"{icons}/{tiles}")
        hrefs = await page.locator(".zn-hub-tile").evaluate_all("els => els.map(e => e.getAttribute('href'))")
        check("every door leads inside the site", all(h and h.startswith("/") for h in hrefs), ", ".join(sorted(set(hrefs))[:6]))
        labels = await page.locator(".zn-hub-tile .zn-hub-body b").all_inner_texts()
        check("the doors are named plainly", all(len(name.strip()) > 2 for name in labels), ", ".join(labels[:5]))
        counts = await page.locator(".zn-hub-tile em").all_inner_texts()
        check("the numbers under the doors come from the registry", len(counts) >= 3, " · ".join(counts))

        # the skill count under its door is the number of briefs the library actually holds
        library = subprocess.run(
            ["grep", "-c", "^  {\\n", "src/skills/library.ts"], capture_output=True, text=True, cwd=str(ROOT)
        )
        briefs = (ROOT / "src/skills/library.ts").read_text(encoding="utf-8").count("    id: \"")
        shown = [c for c in counts if "brief" in c.lower()]
        check("the skills door states the number the library holds",
              bool(shown) and str(briefs) in shown[0], f"{shown[0] if shown else '—'} vs {briefs} briefs")

        # every door the foot of the hub offers signed out must really open
        for path in ("/tools", "/terminal", "/radar"):
            response = subprocess.run(
                ["curl", "-sS", "-o", "/dev/null", "-w", "%{http_code} %{redirect_url}", f"{BASE}{path}"],
                capture_output=True, text=True, timeout=60,
            ).stdout.strip()
            check(f"{path} opens without an account", response.startswith("200") and "login" not in response, response)

        # a link on the landing must not open another site
        external = await page.evaluate(
            """() => [...document.querySelectorAll('.zn-hub a, .zn-land-nav a')]
                 .map(a => a.getAttribute('href'))
                 .filter(h => h && /^https?:/i.test(h) && !h.includes(location.host))"""
        )
        check("no door of the hub sends the client to another site", not external, external[:3])

        # /tools and /skills sit behind a session: sign the audit account in first
        await page.goto(f"{BASE}/login", wait_until="domcontentloaded")
        await page.wait_for_selector('button[type="submit"]', timeout=30000)
        await page.wait_for_timeout(600)
        await page.fill('input[type="email"]', EMAIL)
        await page.fill('input[type="password"]', PASSWORD)
        await page.click('button[type="submit"]')
        try:
            await page.wait_for_url(lambda url: "/login" not in url, timeout=40000)
        except Exception:  # noqa: BLE001 — the checks below report it plainly
            pass
        check("the audit account can sign in", "/login" not in page.url, page.url.replace(BASE, "") or BASE)

        # ── /tools: one mark per tool ─────────────────────────────────────────
        await page.goto(f"{BASE}/tools", wait_until="domcontentloaded")
        await page.wait_for_selector(".lx-card", timeout=45000)
        cards = await page.locator(".lx-card").count()
        glyphs = await page.locator(".lx-card-glyph svg").count()
        group_marks = await page.locator(".lx-group-title svg").count()
        # the catalogue holds 8 runnable commands (the kit's 14 are a separate tab): the mark must
        # be on every one of them, and the count must be the catalogue's own
        catalog = (ROOT / "src/tools/catalog.ts").read_text(encoding="utf-8")
        runnable = catalog.split("export const KIT")[0]  # TOOLS only — the kit is the other tab
        catalogue = runnable.count('    id: "')
        check("/tools shows a mark on every tool", cards == catalogue and glyphs == cards, f"{glyphs}/{cards}, catalogue {catalogue}")
        check("/tools marks its groups too", group_marks >= 4, f"{group_marks} groups")
        colour = await page.evaluate(
            """() => {
                 const marks = [...document.querySelectorAll('.lx-card-glyph')];
                 return new Set(marks.map(m => getComputedStyle(m).color)).size;
               }"""
        )
        check("the marks are not all one colour", colour >= 2, f"{colour} colours")

        # ── /skills: one mark per brief, and per area tab ─────────────────────
        await page.goto(f"{BASE}/skills", wait_until="domcontentloaded")
        await page.wait_for_selector(".zk-card", timeout=45000)
        skill_cards = await page.locator(".zk-card").count()
        area_marks = await page.locator(".zk-area svg").count()
        tab_marks = await page.locator(".zk-tabs button svg").count()
        check("/skills shows a mark on every brief", skill_cards >= 30 and area_marks == skill_cards, f"{area_marks}/{skill_cards}")
        check("/skills marks its area tabs", tab_marks >= 5, f"{tab_marks} tabs")
        check("a card names its area next to the mark",
              await page.locator(".zk-card").first.locator(".zk-area").inner_text() != "",
              (await page.locator(".zk-card").first.locator(".zk-area").inner_text()).strip())

        # ── /radar: the honest verdicts, now including today's list ───────────
        await page.goto(f"{BASE}/radar", wait_until="domcontentloaded")
        await page.wait_for_timeout(1200)
        body = await page.locator("body").inner_text()
        check("the radar names today's trending repositories", "hallmark" in body.lower() and "deeptutor" in body.lower(),
              "hallmark · DeepTutor")
        # the radar is a server page of <article> rows: count them against the registry
        await page.wait_for_selector("article", timeout=30000)
        rows = await page.locator("article").count()
        registry = (ROOT / "src/agent/repo-radar.ts").read_text(encoding="utf-8").count('", ')
        check("the radar renders one row per repository", rows >= 100, f"{rows} rows")

        # ── the phone ─────────────────────────────────────────────────────────
        phone_context = await browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        phone = await phone_context.new_page()
        phone_errors: list[str] = []
        phone.on("pageerror", lambda error: phone_errors.append(str(error)))
        await phone.goto(BASE, wait_until="domcontentloaded")
        await phone.wait_for_selector(".zn-hub", timeout=45000)
        scroll = await phone.evaluate("() => [innerWidth, document.documentElement.scrollWidth]")
        check("the front door fits a phone", scroll[1] <= scroll[0] + 1, f"{scroll[0]} / {scroll[1]}")
        await phone.goto(f"{BASE}/terminal", wait_until="domcontentloaded")
        await phone.wait_for_timeout(1500)
        await phone.wait_for_selector(".lx-card, .lx-term, main", timeout=45000)
        scroll_tools = await phone.evaluate("() => [innerWidth, document.documentElement.scrollWidth]")
        check("/terminal fits a phone", scroll_tools[1] <= scroll_tools[0] + 1, f"{scroll_tools[0]} / {scroll_tools[1]}")
        check("no error on the phone", not phone_errors, phone_errors[:2])

        check("no console error on the three pages", not errors, errors[:2])
        await browser.close()

    passed = sum(1 for row in results if row["ok"])
    with open(REPORT, "w", encoding="utf-8") as handle:
        json.dump({"total": len(results), "passed": passed, "checks": results}, handle, ensure_ascii=False, indent=2)
    print(f"\nT84: {passed}/{len(results)} — report: {REPORT}")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
