#!/usr/bin/env python3
"""T89 audit — the GitHub Agentic Workflow builder, checked against the format's own rules.

A file that looks right and compiles wrong is worse than no file, so this audit does not trust the
page: it takes the generated Markdown, parses the front matter as YAML in Python, and asserts the
rules the gh-aw reference states:

  · the agent is read-only: no write permission except the one the engine itself needs
    (`copilot-requests: write` for Copilot, and nothing else)
  · everything it can create is declared under `safe-outputs`, with a `max`
  · a schedule is `daily`/`weekly`, not a cron string
  · a pull request output is not declared without the ability to edit files
  · a manual trigger exists, so `gh aw run` has something to fire
  · the file name is a valid slug and the file ends with the instructions

Part 1 compiles the module and runs every rule against every recipe in Node.
Part 2 renders /agentic in Chromium, drives the form, downloads the file, and parses it with PyYAML.

Run:  python3 scripts/audit/audit_t89.py [base-url]
"""

import asyncio
import json
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright

try:
    import yaml
except ImportError:  # pragma: no cover - the sandbox ships PyYAML
    yaml = None

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
REPORT = "/home/user/reports/t89-audit.json"
ROOT = Path("/home/user/open-higgsfield")
DL = Path(tempfile.mkdtemp(prefix="t89-dl-"))
GENERATED = Path(tempfile.mkdtemp(prefix="t89-gen-"))

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


# ─────────────────────────── part 1: the module ───────────────────────────

NODE = r"""
import { writeFileSync, mkdirSync } from "node:fs";
import { RECIPES, ENGINES, TRIGGERS, TOOLSETS, SAFE_OUTPUTS, agenticWorkflow, agenticFileName, agenticSummary,
         problems, slugName, pushSteps } from "./agentic.js";

const say = (ok, name, detail = "") => console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : ""));
const OUT = "OUT_DIR";
mkdirSync(OUT, { recursive: true });

say(RECIPES.length === 5, "five ready-made workflows, not one", RECIPES.map((r) => r.id).join(", "));
say(ENGINES.length === 4 && ENGINES[0].id === "copilot", "every engine gh aw supports is offered", ENGINES.map((e) => e.id).join(", "));
say(TRIGGERS.length === 7, "seven triggers, each a real event", TRIGGERS.map((t) => t.id).join(", "));
say(TOOLSETS.length === 6 && SAFE_OUTPUTS.length === 5, "toolsets and safe outputs are a closed list", TOOLSETS.length + " toolsets, " + SAFE_OUTPUTS.length + " outputs");

/* every recipe is a valid file */
for (const recipe of RECIPES) {
  const faults = problems(recipe.spec);
  say(faults.length === 0, "the “" + recipe.name + "” recipe passes its own checks", faults.join("; ") || "clean");
  const file = agenticWorkflow(recipe.spec);
  writeFileSync(OUT + "/" + agenticFileName(recipe.spec), file);
  say(file.startsWith("---\n") && file.split("\n---").length >= 2, "“" + recipe.name + "” opens with front matter");
  say(/^engine: (copilot|claude|codex|gemini)$/m.test(file), "“" + recipe.name + "” names an engine", (file.match(/^engine: .*/m) || [""])[0]);
  say(!/^\s+\S+: write$/m.test(file.replace(/copilot-requests: write/g, "")) , "“" + recipe.name + "” asks for no write permission beyond the engine's", "only reads + copilot-requests");
  say(/workflow_dispatch/.test(file) || !/schedule/.test(file), "“" + recipe.name + "” can still be fired by hand when it is scheduled");
}

/* the traps, one by one */
const base = { ...RECIPES[0].spec };
const front = (spec) => agenticWorkflow(spec).split("\n---")[0];
say(/copilot-requests: write/.test(front({ ...base, engine: "copilot" })), "Copilot gets the one permission it needs");
say(!/copilot-requests/.test(front({ ...base, engine: "claude" })), "Claude does not get Copilot's permission");
say(!/\n\s+contents: write/.test(front(base)), "no recipe asks for contents: write");
say(/schedule: daily/.test(front(base)), "a schedule is the word daily, not a cron string");
say(/title-prefix: "\[status\] "/.test(front(base)), "the title prefix is quoted and keeps its space", (front(base).match(/title-prefix: .*/) || [""])[0]);
say(/max: 1/.test(front(base)), "each safe output carries a max");

const noOutputs = front({ ...base, safeOutputs: [] });
say(/create-issue: false/.test(noOutputs), "declaring no outputs says so explicitly instead of letting the compiler inject one");

const bad = problems({ ...base, name: "Bad Name!", engine: "gpt-9", trigger: "whenever", toolsets: [], safeOutputs: [], body: "short" });
say(bad.length >= 5 && bad.every((f) => typeof f === "string" && f.length > 10), "a broken spec is refused with reasons a person can act on", bad.length + " problems");
say(problems({ ...base, safeOutputs: ["create-pull-request"], edit: false }).some((f) => /pull request needs the edit tool/.test(f)), "a pull request without the edit tool is caught");
say(problems({ ...base, safeOutputs: ["create-issue", "add-comment", "add-labels", "create-discussion"], }).some((f) => /three safe outputs/.test(f)), "four outputs are too many and said so");
say(problems({ ...base, name: "two--dashes" }).some((f) => /lowercase letters/.test(f)), "a sloppy file name is refused");
say(slugName("Daily Repo Status!") === "daily-repo-status", "a title becomes a clean slug", slugName("Daily Repo Status!"));
say(slugName("!!!") === "agentic-workflow", "a name with no letters still names a file", slugName("!!!"));
say(slugName("Équipe Café — rapport") === "equipe-cafe-rapport", "accents fold instead of leaking", slugName("Équipe Café — rapport"));

const withEdit = front({ ...base, safeOutputs: ["create-pull-request"], edit: true });
say(/edit:/.test(withEdit), "a pull request workflow gets the edit tool");
say(!/bash:/.test(withEdit), "no bash allow-list unless it was asked for");
const withBash = front({ ...base, bash: ["npm test", "git log --oneline"] });
say(/bash:\n(\s+- ".*"\n?)+/.test(withBash), "an allow-list is written as a YAML list of quoted commands", "quoted, so a shell metacharacter cannot escape");

const summary = agenticSummary(base);
say(summary.length === 6 && summary.join(" ").includes("GitHub"), "the page can explain what the file means", summary.length + " lines");
say(summary.join(" ").includes("Zin never sees it"), "the summary says who holds the token");

const steps = pushSteps("daily-repo-status");
say(steps.length === 6, "six steps from a page to a run", steps.map((s) => s.title).join(" → "));
say(steps.some((s) => s.code.includes("gh extension install github/gh-aw")), "the extension install is exact");
say(steps.some((s) => s.code.includes("gh aw compile")), "the compile step is there");
say(steps.some((s) => s.code.includes(".lock.yml")), "the lock file is not forgotten");
say(steps.some((s) => s.code.includes("git push -u origin HEAD")), "the push is a real command");
"""


def compile_and_run() -> tuple[bool, str]:
    out = Path(tempfile.mkdtemp(prefix="t89-"))
    build = subprocess.run(
        [str(ROOT / "node_modules/.bin/tsc"), str(ROOT / "src/export/agentic.ts"), "--outDir", str(out),
         "--module", "es2022", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck"],
        capture_output=True, text=True, timeout=300,
    )
    if build.returncode != 0:
        return False, (build.stdout + build.stderr)[:400]
    module = next(out.rglob("agentic.js"), None)
    if not module:
        return False, "agentic.js was not produced"
    script = module.parent / "run.mjs"
    script.write_text(NODE.replace("OUT_DIR", str(GENERATED)))
    run = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=300)
    output = run.stdout + run.stderr
    for line in output.splitlines():
        if line.startswith(("PASS", "FAIL")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[1][:-1] if "  [" in line else "")
    failed = [line for line in output.splitlines() if line.startswith("FAIL")]
    if not output.strip():
        return False, "node printed nothing"
    return len(failed) == 0, f"{len([l for l in output.splitlines() if l.startswith('PASS')])} passed, {len(failed)} failed"


def yaml_checks() -> None:
    """Parse what the module wrote as YAML, and hold it to the format's rules."""
    if yaml is None:
        check("the generated files parse as YAML", False, "PyYAML is not available")
        return
    files = sorted(GENERATED.glob("*.md"))
    check("the module wrote one file per recipe", len(files) == 5, ", ".join(f.name for f in files))
    for path in files:
        text = path.read_text(encoding="utf-8")
        body = text.split("\n---", 1)
        try:
            front = yaml.safe_load(body[0].lstrip("-\n"))
        except yaml.YAMLError as error:
            check(f"{path.name} parses as YAML", False, str(error)[:160])
            continue
        # PyYAML reads YAML 1.1, where a bare `on:` is the boolean True. GitHub reads it as the key.
        on_key = "on" if "on" in front else True
        check(f"{path.name} parses as YAML", isinstance(front, dict), f"{len(front)} keys: {', '.join(str(k) for k in front.keys())}")
        perms = front.get("permissions") or {}
        writes = {key: value for key, value in perms.items() if str(value) != "read"}
        check(
            f"{path.name} is read-only for the agent",
            set(writes) <= {"copilot-requests"} and all(str(v) == "write" for v in writes.values()),
            f"writes: {writes or 'none'}",
        )
        outputs = front.get("safe-outputs")
        check(f"{path.name} declares what it may write", isinstance(outputs, dict) and bool(outputs), list(outputs) if isinstance(outputs, dict) else outputs)
        if isinstance(outputs, dict):
            check(
                f"{path.name} limits every output",
                all(isinstance(v, dict) and "max" in v for v in outputs.values() if isinstance(v, dict)) or all(v is False for v in outputs.values()),
                json.dumps({k: (v.get("max") if isinstance(v, dict) else v) for k, v in outputs.items()}),
            )
        on = front.get(on_key)
        check(f"{path.name} has a trigger", isinstance(on, (dict, str, list)), str(on)[:80])
        if isinstance(on, dict) and "schedule" in on:
            check(f"{path.name} schedules with a word, not a cron", str(on["schedule"]) in ("daily", "weekly", "hourly"), str(on["schedule"]))
        check(f"{path.name} ends with instructions, not front matter", body[1].strip().startswith("#"), body[1].strip().split("\n")[0][:60])


# ─────────────────────────── part 2: the live page ───────────────────────────


async def browser_checks() -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 1000}, accept_downloads=True)
        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))

        status = await page.goto(f"{BASE}/agentic", wait_until="domcontentloaded")
        check("the builder opens without an account", status is not None and status.status == 200 and "/login" not in page.url, f"HTTP {status.status if status else '?'} · {page.url.replace(BASE, '')}")
        await page.wait_for_selector('[data-testid="agentic-source"]', timeout=60000)
        await page.wait_for_selector(".ag-recipe", timeout=30000)
        recipes = await page.locator(".ag-recipe").count()
        check("five recipes are offered on the page", recipes == 5, f"{recipes} recipes")

        source = await page.locator('[data-testid="agentic-source"]').inner_text()
        check("the default file is shown before anything is clicked", source.startswith("---") and "engine: copilot" in source, source.split("\n")[1][:60])

        await page.locator(".ag-recipe").filter(has_text="Daily status issue").click()
        await page.wait_for_timeout(250)
        source = await page.locator('[data-testid="agentic-source"]').inner_text()
        check("choosing a recipe fills the file in", "daily-repo-status" in (await page.locator(".ag-out-head strong").inner_text()), await page.locator(".ag-out-head strong").inner_text())
        check("the recipe's own words are in the file", "Daily repository status" in source)

        async with page.expect_download(timeout=30000) as caught:
            await page.locator("button", has_text="Download the file").click()
        download = await caught.value
        path = DL / (download.suggested_filename or "workflow.md")
        await download.save_as(path)
        text = path.read_text(encoding="utf-8")
        check("the download is named after the workflow", (download.suggested_filename or "").endswith("-repo-status.md"), download.suggested_filename)
        check("the download carries the front matter and the instructions", text.startswith("---") and "## " in text or "# Daily" in text, f"{len(text)} characters")
        if yaml is not None:
            try:
                parsed = yaml.safe_load(text.split("\n---", 1)[0].lstrip("-\n"))
                check("the downloaded file parses as YAML", isinstance(parsed, dict) and parsed.get("engine") == "copilot", f"engine={parsed.get('engine') if isinstance(parsed, dict) else '?'}")
            except yaml.YAMLError as error:
                check("the downloaded file parses as YAML", False, str(error)[:160])

        # the rules that must stop a download, driven from the form
        toggle = lambda fieldset_text, index: page.locator("fieldset", has_text=fieldset_text).locator('input[type="checkbox"]').nth(index)

        await toggle("What it may write", 2).check()  # create-pull-request, with edit off
        await page.wait_for_timeout(250)
        message = await page.locator(".ag-faults li").all_inner_texts()
        blocked = await page.locator("button", has_text="Download the file").is_disabled()
        check(
            "a pull request without “let it change files” is refused, with words",
            blocked and any("edit tool" in line for line in message),
            f"disabled={blocked} · {' | '.join(message)[:120]}",
        )

        await toggle("Files and commands", 0).check()  # let it change files
        await page.wait_for_timeout(250)
        check("ticking that box clears the fault", await page.locator(".ag-faults").count() == 0, "no faults left")

        reads = page.locator("fieldset", has_text="What it may read").locator('input[type="checkbox"]')
        for index in range(await reads.count()):
            if await reads.nth(index).is_checked():
                await reads.nth(index).uncheck()
        await page.wait_for_timeout(250)
        message = await page.locator(".ag-faults li").all_inner_texts()
        blocked = await page.locator("button", has_text="Download the file").is_disabled()
        check("a file with no toolsets is refused, not downloadable", blocked and any("toolset" in line for line in message), f"disabled={blocked} · {' | '.join(message)[:120]}")

        await page.locator(".ag-recipe").filter(has_text="Issue triage").click()
        await page.wait_for_timeout(250)
        check("loading another recipe repairs the form", await page.locator(".ag-faults").count() == 0 and "issue-triage" in (await page.locator(".ag-out-head strong").inner_text()))

        await page.locator("button", has_text="How it gets into the repository").click()
        await page.wait_for_timeout(200)
        steps = await page.locator(".ag-steps li").count()
        check("the push steps are on the page, with real commands", steps == 6, f"{steps} steps")
        check("no console error on the builder", not errors, "; ".join(errors)[:200])
        await browser.close()


def http_checks() -> None:
    for path in ("/agentic", "/free"):
        try:
            with urllib.request.urlopen(f"{BASE}{path}", timeout=60) as answer:
                check(f"{path} is served to a visitor with no session", answer.status == 200, f"HTTP {answer.status}")
        except urllib.error.HTTPError as error:
            check(f"{path} is served to a visitor with no session", False, f"HTTP {error.code}")


def source_checks() -> None:
    nav = (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8")
    rows = re.findall(r'\{ id: "([a-z]+)", href: "[^"]+", label: "[^"]+".*?icon: "([a-z]+)"', nav)
    icons = list(rows)
    check("the builder is in the navigation", any(page == "agentic" for page, _ in rows), f"{len(rows)} pages")
    # a page listed twice (strip link and menu item) still wears one mark: compare marks per page
    marks: dict[str, str] = {}
    for page, mark in (icons if isinstance(icons, list) else []):
        marks.setdefault(page, mark)
    check("no two pages wear the same mark", len(set(marks.values())) == len(marks), f"{len(marks)} pages, {len(set(marks.values()))} marks")
    check("its mark is drawn in this repository", "  robot: () =>" in (ROOT / "src/app-shell/icons.tsx").read_text(encoding="utf-8"), "Icons.robot")

    client = (ROOT / "src/agentic-ui/agentic-client.tsx").read_text(encoding="utf-8")
    check("the page builds the file in the browser, not on a server", "fetch(" not in client and "agenticWorkflow" in client, "no fetch at all")
    check("the file is downloaded with a blob", "createObjectURL" in client and "download" in client)
    check("the page states who holds the token", "Zin never sees it" in client)
    proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
    check("the route is public on purpose, and says so", '"/agentic",' in proxy and "no account" in proxy)


def main() -> int:
    ok, detail = compile_and_run()
    check("the generator behaves as the format requires", ok, detail)
    yaml_checks()
    source_checks()
    http_checks()
    asyncio.run(browser_checks())

    passed = [row for row in results if row["ok"]]
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nT89: {len(passed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
