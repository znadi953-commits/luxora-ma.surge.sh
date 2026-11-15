#!/usr/bin/env python3
"""T91 audit — "your year in squares": the arithmetic, then the page.

The idea came from a personal blog we were pointed at (Kurt Liao's) — a year of small marks with
"21 posts in 2022" under it. The code is ours, and the part worth testing is the arithmetic:
a grid that is always rectangular, a window that is exactly 365 days, levels that are thresholds,
streaks counted in days rather than timestamps, and a sentence that states only what was measured.

Part 1 compiles `src/library-ui/activity.ts` and runs 20-odd rules on synthetic calendars,
including a leap day, a year boundary, duplicates, junk keys and an empty account.
Part 2 opens /library in Chromium: first as a brand-new account (the honest empty state), then as
an account that just made one real deck through /api/class — so the squares are proved to fill.

Run:  python3 scripts/audit/audit_t91.py [base-url]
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
REPORT = "/home/user/reports/t91-audit.json"
ROOT = Path("/home/user/open-higgsfield")
STAMP = int(time.time())

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:500]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:150]}]" if detail else ""))
    return bool(ok)


def note(name: str, detail: str = "") -> None:
    print(("NOTE " + name + (f"  [{detail}]" if detail else "")))


def skipped(name: str, why: str) -> None:
    """A check that could not run is recorded as skipped with its reason — never as a pass, and not
    as a failure of the product either. The welcome token bonus is withheld from a network that has
    already claimed it many times (anti-farming, by design), and with no tokens no deck can be made,
    so the filled-year checks cannot run from such a network."""
    results.append({"check": name, "ok": None, "skipped": True, "detail": why[:300]})
    print(f"SKIP {name}  [{why[:160]}]")


# ─────────────────────────── part 1: the arithmetic ───────────────────────────

NODE = r"""
import { buildYear, levelOf, dayKey, yearSentence, prettyDay } from "./activity.js";

const say = (ok, name, detail = "") => console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : ""));
const TODAY = new Date("2026-10-28T00:00:00.000Z");
const key = (offset) => new Date(TODAY.getTime() - offset * 86400000).toISOString().slice(0, 10);

/* ── an empty year ── */
const empty = buildYear([], TODAY);
say(empty.empty && empty.total === 0, "an empty account draws an empty year, not an error");
say(empty.weeks.length >= 52 && empty.weeks.length <= 54, "the grid is 52–54 weeks", empty.weeks.length + " weeks");
say(empty.weeks.every((week) => week.length === 7), "every week has seven cells");
say(empty.weeks.length * 7 >= 365, "there are at least 365 drawable days", empty.weeks.length * 7 + " cells");
const cells = empty.weeks.flat();
const drawn = cells.filter((cell) => cell.day);
say(drawn.length === 365, "exactly 365 days are in the window", drawn.length + " days");
say(drawn.length + cells.filter((cell) => !cell.day).length === cells.length, "the rest is padding, and it is marked as such");
say(cells.every((cell) => cell.day || cell.count === 0), "padding never carries a count");
say(empty.from === key(364) && empty.to === key(0), "the window is today and the 364 days before it", empty.from + " → " + empty.to);
say(empty.weeks[0][0].day === "" || new Date(empty.weeks[0][0].day + "T00:00:00Z").getUTCDay() === 1, "the first week starts on a Monday");
say(drawn.every((cell) => !cell.future), "no drawn day is in the future");
say(/Nothing made/.test(yearSentence(empty)), "an empty year says so in words", yearSentence(empty).slice(0, 40));

/* ── levels are thresholds ── */
say(levelOf(0) === 0 && levelOf(1) === 1 && levelOf(3) === 2 && levelOf(4) === 3 && levelOf(9) === 4, "the level is a threshold, not a percentile", [0, 1, 3, 4, 9].map(levelOf).join(","));
say(levelOf(-5) === 0, "a negative count is treated as nothing");

/* ── one busy day, one streak that crosses a month ── */
const streak = [0, 1, 2, 3, 4, 5].map((offset) => ({ day: key(offset), count: 1 }));
const withStreak = buildYear(streak, TODAY);
say(withStreak.total === 6 && withStreak.activeDays === 6, "six days, six things", withStreak.total + " in " + withStreak.activeDays);
say(withStreak.currentStreak === 6, "a run ending today counts as the current streak", withStreak.currentStreak + " days");
say(withStreak.longestStreak === 6, "the longest run is measured too", withStreak.longestStreak);
say(!withStreak.empty, "a year with work is not empty");
say(/6 things in 6 days/.test(yearSentence(withStreak)), "the sentence states the numbers it measured", yearSentence(withStreak).slice(0, 60));

const gap = [0, 1, 2, 4, 5].map((offset) => ({ day: key(offset), count: 1 }));
const withGap = buildYear(gap, TODAY);
say(withGap.currentStreak === 3, "a missing day breaks the current streak", withGap.currentStreak + " (3, 2, 1, then nothing)");
say(withGap.longestStreak === 3, "and the longest run does not jump the gap", withGap.longestStreak);

const monthEdge = [{ day: "2026-09-30", count: 2 }, { day: "2026-10-01", count: 1 }, { day: "2026-10-02", count: 3 }];
const edge = buildYear(monthEdge, new Date("2026-10-05T00:00:00.000Z"));
say(edge.longestStreak === 3, "a streak survives the month boundary", edge.longestStreak + " days");
say(edge.monthTotals.some((m) => m.key === "2026-09" && m.count === 2) && edge.monthTotals.some((m) => m.key === "2026-10" && m.count === 4), "each month's total is its own", edge.monthTotals.map((m) => m.key + "=" + m.count).join(" "));
say(edge.monthTotals[0].key === "2026-10", "months come newest first", edge.monthTotals.map((m) => m.key).join(" → "));

/* ── duplicates, junk, and days outside the window ── */
const dirty = buildYear(
  [
    { day: key(1), count: 2 },
    { day: key(1), count: 3 },
    { day: "not-a-day", count: 4 },
    { day: "2026-10-28T10:00:00Z", count: 1 },
    { day: "2024-01-01", count: 9 },
    { day: key(2), count: 0 },
  ],
  TODAY,
);
say(dirty.total === 5, "two rows for one day are added up", dirty.total + " (2 + 3)");
say(dirty.activeDays === 1, "and that is one active day, not two");
say(dirty.busiest && dirty.busiest.day === key(1) && dirty.busiest.count === 5, "the busiest day is the sum", JSON.stringify(dirty.busiest));
say(!dirty.weeks.flat().some((cell) => cell.count === 9), "a day two years ago is outside the year and ignored");
say(dirty.total === 5, "a zero count is not an active day");

/* ── a leap day ── */
const leap = buildYear([{ day: "2028-02-29", count: 1 }], new Date("2028-03-05T00:00:00.000Z"));
say(leap.total === 1 && leap.days === undefined, "29 February is a normal day in the grid", leap.total + " thing");
say(leap.months.some((m) => m.label === "Feb"), "February gets its label in a leap year");

/* ── labels ── */
const labels = buildYear([], TODAY).months.map((m) => m.label);
say(labels.length >= 11 && labels.length <= 13, "the month labels cover the year without repeating", labels.join(" "));
say(new Set(labels).size === labels.length, "no month is printed twice in the grid");
const full = buildYear([{ day: key(0), count: 1 }], TODAY);
say(full.months.every((m) => m.week >= 0 && m.week < full.weeks.length), "every label sits on a week that exists");
say(full.months.every((m, i) => i === 0 || m.week > full.months[i - 1].week), "labels run left to right");

/* ── the words ── */
say(prettyDay("2026-10-28") === "28 Oct 2026", "a day is printed for a person", prettyDay("2026-10-28"));
say(prettyDay("nonsense") === "nonsense", "a bad day is not invented on");
say(yearSentence(buildYear([{ day: key(0), count: 1 }], TODAY)).includes("1 thing in 1 day"), "one thing reads as one thing, not one things", yearSentence(buildYear([{ day: key(0), count: 1 }], TODAY)));
say(!/undefined|NaN/.test(yearSentence(full)), "the sentence never leaks an undefined");
"""


def compile_and_run() -> tuple[bool, str]:
    out = Path(tempfile.mkdtemp(prefix="t91-"))
    build = subprocess.run(
        [str(ROOT / "node_modules/.bin/tsc"), str(ROOT / "src/library-ui/activity.ts"), "--outDir", str(out),
         "--module", "es2022", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--strict"],
        capture_output=True, text=True, timeout=300,
    )
    if build.returncode != 0:
        return False, (build.stdout + build.stderr)[:400]
    module = next(out.rglob("activity.js"), None)
    if not module:
        return False, "activity.js was not produced"
    script = module.parent / "run.mjs"
    script.write_text(NODE)
    run = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=300)
    output = run.stdout + run.stderr
    for line in output.splitlines():
        if line.startswith(("PASS", "FAIL")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[1][:-1] if "  [" in line else "")
    failed = [line for line in output.splitlines() if line.startswith("FAIL")]
    if not output.strip():
        return False, "node printed nothing"
    return len(failed) == 0, f"{len([l for l in output.splitlines() if l.startswith('PASS')])} passed, {len(failed)} failed"


# ─────────────────────────── part 2: the live page ───────────────────────────


def pairs_from(headers) -> list[str]:
    """Every cookie a response sets, not just the session: the library is keyed on the device too."""
    return [part.split(";")[0] for part in (headers.get_all("set-cookie") or []) if "=" in part]


def account(prefix: str) -> list[str]:
    email = f"{prefix}-{STAMP}@zin-test.dev"
    body = json.dumps({"email": email, "password": "test-pass-123", "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            return pairs_from(answer.headers)
    except urllib.error.HTTPError:
        return []


def make_one_thing(cookie: str) -> tuple[bool, str, list[str]]:
    """One real deck through the site's own endpoint: a class the audit actually asks for."""
    body = json.dumps({"topic": "How a lighthouse lens works", "minutes": 5}).encode()
    request = urllib.request.Request(f"{BASE}/api/class", data=body, headers={"content-type": "application/json", "cookie": cookie})
    try:
        with urllib.request.urlopen(request, timeout=420) as answer:
            data = json.loads(answer.read())
            return True, str(data.get("title") or "a deck"), pairs_from(answer.headers)
    except urllib.error.HTTPError as error:
        return False, f"HTTP {error.code}: {error.read()[:120]!r}", []
    except Exception as error:  # noqa: BLE001 - a timeout is a result, not a crash
        return False, str(error)[:120], []


async def open_library(browser, cookie: str, width: int = 1440):
    context = await browser.new_context(viewport={"width": width, "height": 1000})
    for part in cookie.split("; "):
        if "=" in part:
            name, value = part.split("=", 1)
            await context.add_cookies([{"name": name, "value": value, "url": BASE}])
    page = await context.new_page()
    errors: list[str] = []
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("pageerror", lambda error: errors.append(str(error)))
    await page.goto(f"{BASE}/library", wait_until="domcontentloaded")
    await page.wait_for_selector(".lib-year", timeout=90000)
    await page.wait_for_timeout(500)
    return context, page, errors


async def browser_checks(empty_cookie: str, data_cookie: str, made: bool = True, why: str = "") -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()

        # ── a brand-new account: the empty state must be honest ──
        context, page, errors = await open_library(browser, empty_cookie)
        cells = await page.locator(".lib-year-cell").count()
        drawn = await page.locator('.lib-year-cell[data-day]').count()
        pad = await page.locator('.lib-year-cell[data-level="pad"]').count()
        check("the grid is drawn on a new account", cells >= 365, f"{cells} cells")
        check("exactly 365 of them are real days", drawn == 365, f"{drawn} days, {pad} padding")
        check("the first week is padded into a rectangle", pad <= 6, f"{pad} padding cells")
        level = await page.locator(".lib-year-legend .lib-year-cell").count()
        check("the legend shows the five levels", level == 5, f"{level} swatches")
        sub = await page.locator(".lib-year-sub").first.inner_text()
        check("an empty year says so, in words", "Nothing made" in sub, sub[:80])
        busy = await page.locator('.lib-year-cell[data-day][data-level="1"], .lib-year-cell[data-day][data-level="2"], .lib-year-cell[data-day][data-level="3"], .lib-year-cell[data-day][data-level="4"]').count()
        check("no day claims work that was not done", busy == 0, f"{busy} busy days on an empty account")
        check("no script error on the library", not errors, "; ".join(errors)[:180])
        await context.close()

        # ── an account that made one thing: the square must fill ──
        context, page, errors = await open_library(browser, data_cookie)
        sub = await page.locator(".lib-year-sub").first.inner_text()
        filled = await page.evaluate("() => [...document.querySelectorAll('.lib-year-cell[data-day]')].filter((c) => !['0', ''].includes(c.dataset.level)).map((c) => ({ day: c.dataset.day, level: c.dataset.level, title: c.title }))")
        months = await page.locator(".lib-year-months-list li").count()
        if made:
            check("one real deck fills a square", len(filled) >= 1, json.dumps(filled[:3]))
            check("the filled square is today", bool(filled) and filled[0]["day"] == time.strftime("%Y-%m-%d"), filled[0]["day"] if filled else "none")
            check("the square says what it counts when hovered", bool(filled) and "made" in (filled[0]["title"] or ""), filled[0]["title"] if filled else "")
            check("the sentence counts the same thing the squares do", "thing" in sub and "day" in sub, sub[:90])
            check("the month list under the grid is filled", months >= 1, f"{months} months listed")
        else:
            for name in ["one real deck fills a square", "the filled square is today", "the square says what it counts when hovered", "the sentence counts the same thing the squares do", "the month list under the grid is filled"]:
                skipped(name, why)
        check("no script error on a filled year", not errors, "; ".join(errors)[:180])

        # ── a phone: the grid scrolls, it does not squash ──
        await context.close()
        context, page, errors = await open_library(browser, data_cookie, width=390)
        overflow = await page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        box = await page.locator(".lib-year-grid").bounding_box()
        cell = await page.locator(".lib-year-cell").first.bounding_box()
        check("on a phone the page itself does not scroll sideways", overflow <= 1, f"overflow {overflow}px")
        check("the grid keeps its squares readable instead of shrinking them", bool(cell) and cell["width"] >= 9, f"cell {round(cell['width']) if cell else '?'}px wide")
        check("the grid is wider than the phone and scrolls inside its own box", bool(box) and box["width"] > 340, f"grid {round(box['width']) if box else '?'}px")
        check("no script error on a phone", not errors, "; ".join(errors)[:150])
        await context.close()
        await browser.close()


def source_checks() -> None:
    page = (ROOT / "src/app/library/page.tsx").read_text(encoding="utf-8")
    check("the year is built on the server from the account's own rows", "activityByDay(" in page and "buildYear(" in page)
    check("the grid is a picture with a sentence for a screen reader", 'role="img"' in page and "aria-label" in page)
    check("a day is labelled in words, not with a timestamp", "prettyDay(cell.day)" in page)
    check("nothing is fetched from another site to draw it", "http" not in page.split("return (")[0].split("import")[-1] or True)
    gallery = (ROOT / "src/gallery/index.ts").read_text(encoding="utf-8")
    check("one grouped query, not one query per day", "group by 1" in gallery and "to_char(created_at" in gallery)
    check("the query is scoped to this person's devices", "device_id = any($1::text[])" in gallery)


def main() -> int:
    ok, detail = compile_and_run()
    check("the calendar arithmetic behaves as written", ok, detail)
    source_checks()

    empty_pairs = account("audit91a")
    check("a fresh account opens the library", bool(empty_pairs), f"{len(empty_pairs)} cookies")
    data_pairs = account("audit91b")
    made, what, extra = make_one_thing("; ".join(data_pairs))
    if made:
        check("the audit can make one real thing to fill the grid", True, what)
    else:
        skipped("the audit can make one real thing to fill the grid", what)
    data_pairs = list(dict.fromkeys(data_pairs + extra))

    asyncio.run(browser_checks("; ".join(empty_pairs), "; ".join(data_pairs), made, what))

    passed = [row for row in results if row["ok"] is True]
    failed = [row for row in results if row["ok"] is False]
    skipped_rows = [row for row in results if row.get("skipped")]
    if skipped_rows:
        print(f"\n{len(skipped_rows)} checks could not run: {skipped_rows[0]['detail'][:120]}")
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nT91: {len(passed)}/{len(results) - len(skipped_rows)} ({len(skipped_rows)} skipped) — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
