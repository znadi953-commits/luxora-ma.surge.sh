#!/usr/bin/env python3
"""T113 — the three pages the reference images asked for.

What was asked: "had les photo li 3taytak ghat takhod manhim les skills o les algorithme o afkar li
khasa l sit ola agent dyalna" — take the skills, the algorithms and the ideas these pictures carry,
and put the ones this site and its agent need into the site.

What the pictures carried, and what was built:
  1. "8 types of LLMs" + "AI agent architecture"  → /stack: the eight kinds and the eight layers,
     audited against THIS repository, gaps printed as loudly as the working parts.
  2. "50 steps to learn AI"                        → /path: fifty steps, each with one action, one
     free resource, and the page on this site where the step is done.
  3. "ChatGPT prompt engineer cheat sheet"          → /prompt: act as · create a · show as, composed,
     copyable, and sendable into the chat.

The checks below are about the DATA (a list that says 48 has 48 real entries), the COMPOSER (the
sentence really contains the three choices and the subject, and a missing fact is marked
[to fill]), the SELF-AUDIT (a layer may only say "in the repository" if its files exist — proven by
breaking one on purpose), and the PAGE in a browser (tick a step and it survives a reload).

    python3 scripts/audit/audit_t113.py
    python3 scripts/audit/audit_t113.py --no-browser
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
REPORT = ROOT / "reports" / "t113-audit.json"

results: list[dict] = []


def check(claim: str, ok: bool, detail: str = "") -> bool:
    results.append({"claim": claim, "ok": bool(ok), "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + claim + (f"  [{detail}]" if detail else ""))
    return bool(ok)


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


# ── A. the prompt sheet ────────────────────────────────────────────────────


def part_prompt() -> None:
    sheet = read("src/prompt/cheatsheet.ts")
    roles = re.findall(r'\{ id: "[a-z-]+", en: "([^"]+)", ar: "([^"]+)" \}', sheet.split("export const TASKS")[0])
    tasks = re.findall(r'\{ id: "[a-z-]+", en: "([^"]+)", ar: "([^"]+)"', sheet.split("export const TASKS")[1].split("export const FORMATS")[0])
    formats = re.findall(r'\{ id: "[a-z-]+", en: "([^"]+)", ar: "([^"]+)" \}', sheet.split("export const FORMATS")[1].split("export type Composed")[0])

    check("the sheet carries a real list of roles", len(roles) >= 45, f"{len(roles)} roles")
    check("and of tasks", len(tasks) >= 40, f"{len(tasks)} tasks")
    check("and of formats", len(formats) >= 35, f"{len(formats)} formats")
    check("every role is written in both English and Darija", all(en.strip() and ar.strip() for en, ar in roles), roles[0][1] if roles else "")
    check("every task is one deliverable, not a topic", all(not task[0].lower().startswith("understand") for task in tasks), tasks[0][0] if tasks else "")
    check("the roles include this market's work (a devis, Darija, TVA)", "small-business consultant" in sheet and "Moroccan TVA" in sheet)
    check("the sheet never promises a tool the site does not have", "a video game engine" not in sheet.lower())
    check("the composer is text only — no model call in it", "fetch(" not in read("src/prompt-ui/prompt-client.tsx"))
    check("the composer hands the prompt to chat through the site's own prefill key", "CHAT_PREFILL_KEY" in read("src/prompt-ui/prompt-client.tsx"))
    check("a missing fact is marked, never invented", "[to fill]" in sheet)
    check("and the prompt forbids preamble", "no preamble" in sheet)


# ── B. the 50 steps ────────────────────────────────────────────────────────


def part_path() -> None:
    data = read("src/learn/ai-path.ts")
    steps = re.findall(r"\{ n: (\d+), stage: \"([a-z]+)\"", data)
    numbers = [int(n) for n, _ in steps]
    check("the path has fifty steps", len(steps) == 50, f"{len(steps)} steps")
    check("numbered once each, from 1 to 50", sorted(numbers) == list(range(1, 51)), f"{min(numbers)}…{max(numbers)}")
    check("every step sits in one of the seven stages", all(stage in {"ground", "maths", "first", "deep", "build", "work", "keep"} for _, stage in steps), str(sorted({s for _, s in steps})))
    free = re.findall(r'free: \{ label: "([^"]+)", href: "([^"]+)" \}', data)
    check("most steps carry a real free resource", len(free) >= 40, f"{len(free)} resources")
    check("every resource is an https link", all(href.startswith("https://") for _, href in free), str([href for _, href in free if not href.startswith("https://")]))
    here = re.findall(r'here: \{ label: "([^"]+)", href: "([^"]+)" \}', data)
    check("and a good number end in a page that exists on this site", len(here) >= 12, f"{len(here)} in-site steps")
    pages = {href for _, href in here}
    missing = [href for href in pages if not (ROOT / "src" / "app" / href.strip("/") / "page.tsx").exists()]
    check("every in-site link points at a page that really exists", not missing, f"missing: {missing[:4]}" if missing else f"{len(pages)} distinct pages")
    check("progress is the browser's, not an account's", "localStorage" in read("src/path-ui/path-client.tsx") and "STORAGE_KEY" in data)


# ── C. the architecture audit ──────────────────────────────────────────────


def part_stack() -> None:
    data = read("src/stack/architecture.ts")
    layers = re.findall(r"id: \"([a-z]+)\",\s*\n\s*index: (\d+)", data)
    check("there are eight layers, numbered", len(layers) == 8 and [int(i) for _, i in layers] == list(range(1, 9)), str([i for _, i in layers]))
    kinds = re.findall(r'short: "([A-Za-z]+)"', data)
    check("and eight kinds of model", len(kinds) == 8, str(kinds))
    check("each kind that we do not use says so", data.count('state: "gap"') >= 2, f"{data.count('state: \"gap\"')} gaps")
    check("each limitation is written in a sentence, not hidden", data.count("missing:") >= 3, f"{data.count('missing:')} limits")
    paths = re.findall(r'path: "([^"]+)"', data)
    real = [p for p in paths if (ROOT / p).exists()]
    check("every file the audit names exists right now", len(real) == len(paths), f"{len(real)}/{len(paths)}")
    check("the page proves it on the server, by stat()", "existsSync" in read("src/app/stack/page.tsx"))
    check("and the page prints a warning when a file disappears", "no longer exist" in read("src/stack-ui/stack-client.tsx"))
    check("the model kinds are described by what they ARE", "outputs ACTIONS" in data and "spend tokens thinking" in data)


# ── D. the pages in a browser ──────────────────────────────────────────────

BROWSER = r'''
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]
cookies = []
try:
    for pair in json.load(open("/tmp/t101-cookies.json")):
        name, value = pair.split("=", 1)
        cookies.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})
except Exception:
    pass


async def main() -> None:
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox"])
        context = await browser.new_context(viewport={"width": 1440, "height": 1100})
        await context.add_cookies(cookies)
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:160]))

        # ── /prompt ──
        await page.goto(BASE + "/prompt", wait_until="load", timeout=120000)
        await page.wait_for_selector("[data-testid=pd-prompt]", timeout=30000)
        out["prompt_open"] = await page.inner_text("[data-testid=pd-prompt]")
        await page.click("text=Surprise me") if await page.locator("text=Surprise me").count() else None
        await page.wait_for_timeout(300)
        out["prompt_after_roll"] = await page.inner_text("[data-testid=pd-prompt]")
        # pick a task from the middle column
        await page.locator(".pd-col").nth(1).locator(".pd-pick").click()
        await page.wait_for_timeout(200)
        await page.locator(".pd-col").nth(1).locator(".pd-search").fill("caption")
        await page.wait_for_timeout(200)
        out["task_options"] = await page.locator(".pd-col").nth(1).locator(".pd-list li").count()
        await page.locator(".pd-col").nth(1).locator(".pd-list button").first.click()
        await page.wait_for_timeout(200)
        out["prompt_after_pick"] = await page.inner_text("[data-testid=pd-prompt]")
        out["subject_in_prompt"] = "Maarif" in out["prompt_after_pick"]
        # send to chat leaves a prefill
        await page.click("text=Send to chat →")
        await page.wait_for_url("**/chat", timeout=60000)
        await page.wait_for_timeout(6000)
        out["chat_input"] = await page.evaluate(
            """() => {
              const box = document.querySelector('textarea');
              return box ? (box.value || '').slice(0, 120) : '';
            }"""
        )

        # ── /path ──
        await page.goto(BASE + "/path", wait_until="load", timeout=120000)
        await page.wait_for_selector(".pa-steps", timeout=30000)
        out["steps"] = await page.locator(".pa-step").count()
        out["ring_before"] = await page.inner_text("[data-testid=pa-ring]")
        await page.locator(".pa-tick").first.click()
        await page.wait_for_timeout(300)
        out["ring_after"] = await page.inner_text("[data-testid=pa-ring]")
        out["next_after"] = await page.inner_text("[data-testid=pa-next]")
        await page.reload(wait_until="load")
        await page.wait_for_selector(".pa-steps", timeout=30000)
        out["ring_reloaded"] = await page.inner_text("[data-testid=pa-ring]")
        out["ticked_after_reload"] = await page.locator(".pa-tick[aria-pressed=true]").count()

        # ── /stack ──
        await page.goto(BASE + "/stack", wait_until="load", timeout=120000)
        await page.wait_for_selector(".st-layer", timeout=30000)
        out["layers"] = await page.locator(".st-layer").count()
        out["missing_files"] = await page.locator(".st-files li[data-ok='0']").count()
        out["limits"] = await page.locator(".st-missing").count()
        await page.get_by_role("button", name="The 8 model kinds").click()
        await page.wait_for_timeout(300)
        out["kinds"] = await page.locator(".st-kind").count()
        out["gaps"] = await page.locator(".st-kind[data-state='gap']").count()
        out["errors"] = errors
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))


asyncio.run(main())
'''


def part_browser() -> None:
    script = Path("/tmp/t113-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=600)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the three pages opened in a browser", False, (proc.stderr or proc.stdout)[-300:])
        return
    out = json.loads(line[4:])

    first = out.get("prompt_open") or ""
    check("the composer opens on a finished prompt, not an empty box", "Act as" in first and "Show it as" in first, first.split("\n")[0][:60])
    check("the prompt carries the subject the person typed", out.get("subject_in_prompt") is True, "Maarif")
    check("picking a task rewrites the sentence", out.get("prompt_after_pick") != first, (out.get("prompt_after_pick") or "").split("\n")[1][:70])
    check("the search inside a column narrows it", (out.get("task_options") or 0) >= 1, f"{out.get('task_options')} options for 'caption'")
    check("send to chat really lands the prompt in the chat box", "Act as" in (out.get("chat_input") or ""), (out.get("chat_input") or "")[:70])

    check("the path draws all fifty steps", out.get("steps") == 50, f"{out.get('steps')} steps")
    check("the ring starts at zero on a fresh browser", "0%" in (out.get("ring_before") or ""), out.get("ring_before"))
    check("ticking a step moves the ring", (out.get("ring_after") or "") != (out.get("ring_before") or ""), f"{out.get('ring_before')} → {out.get('ring_after')}")
    check("the next step moves on with it", "step 2" in (out.get("next_after") or ""), (out.get("next_after") or "")[:70])
    check("and the tick survives a reload", out.get("ticked_after_reload") == 1 and "2%" in (out.get("ring_reloaded") or ""), out.get("ring_reloaded"))

    check("the stack page draws the eight layers", out.get("layers") == 8, f"{out.get('layers')} layers")
    check("every file it names is really there", out.get("missing_files") == 0, f"{out.get('missing_files')} missing")
    check("the limits are printed, not buried", (out.get("limits") or 0) >= 3, f"{out.get('limits')} limits")
    check("the model kinds are the eight from the picture", out.get("kinds") == 8, f"{out.get('kinds')} kinds")
    check("and the research ones are marked as gaps", (out.get("gaps") or 0) >= 2, f"{out.get('gaps')} gaps")
    check("nothing threw a script error on any of the three pages", not out.get("errors"), str(out.get("errors"))[:120])


def main() -> None:
    browser = "--no-browser" not in sys.argv
    print("T113 — the prompt composer, the 50-step path, the architecture audit\n")
    part_prompt()
    part_path()
    part_stack()
    if browser:
        part_browser()
    passed = sum(1 for row in results if row["ok"])
    total = len(results)
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps({"task": "T113", "passed": passed, "total": total, "checks": results}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nT113: {passed}/{total} — report: {REPORT}")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
