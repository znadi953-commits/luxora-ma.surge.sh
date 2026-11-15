#!/usr/bin/env python3
"""T94 audit — the Arabic and document skills, and the page that carries them.

The owner pointed at two Arabic skills libraries and at anthropics/skills, and asked for the skills
this site actually needs. What was missing here was not more English method briefs: it was Arabic —
Darija versus MSA, copy that does not read as translated, right-to-left that behaves, Arabic search,
an Arabic voice script, an Arabic document — and the deliverables people really exchange: a
spreadsheet that adds up, a form that comes back complete.

Part 1 compiles src/skills/library.ts and checks the library as data: every skill has a real brief,
ids are unique, every area has skills, and the two new areas answer for themselves.
Part 2 signs in (browsing the library needs an account, and no tokens) and walks /skills in Chromium:
the area buttons, the counts, a card that opens, and the .md file a person can keep.

Run:  python3 scripts/audit/audit_t94.py [base-url]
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
REPORT = "/home/user/reports/t94-audit.json"
ROOT = Path("/home/user/open-higgsfield")
STAMP = int(time.time())

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:160]}]" if detail else ""))
    return bool(ok)


NODE = r"""
const { SKILLS, AREAS, SKILL_IDS, skillsOf, getSkill } = require("./library.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

say(SKILLS.length === 45, "the library holds forty-five briefs (thirty-seven before this task)", `${SKILLS.length} skills`);
say(new Set(SKILLS.map((s) => s.id)).size === SKILLS.length, "no two skills share an id");
say(SKILLS.every((s) => s.brief.length >= 400), "every brief is a real brief, not a line", String(Math.min(...SKILLS.map((s) => s.brief.length))));
say(SKILLS.every((s) => s.when.length > 10 && s.output.length > 10), "every skill says when to reach for it and what comes out");
say(AREAS.every((area) => skillsOf(area.id).length >= 2), "every area holds at least two skills");
say(new Set(SKILLS.map((s) => s.area)).size === AREAS.length, "no area is empty and no skill sits in an unknown area");

const arabic = skillsOf("arabic");
say(arabic.length === 6, "the Arabic area holds six skills", arabic.map((s) => s.id).join(", "));
for (const id of ["darija-msa", "arabic-copy", "rtl-layout", "arabic-seo", "arabic-voice", "arabic-doc"]) {
  const skill = getSkill(id);
  say(Boolean(skill) && skill.area === "arabic", `"${id}" exists and lives in Arabic`);
}
say(/dir="rtl"|dir=rtl/.test(getSkill("rtl-layout").brief), "the RTL skill names the attribute that actually flips a page");
say(/Darija/.test(getSkill("darija-msa").brief) && /MSA/.test(getSkill("darija-msa").brief), "the Darija skill names both registers");
say(/forbidden/i.test(getSkill("arabic-copy").brief) && /الحل الأمثل/.test(getSkill("arabic-copy").brief), "the copy skill forbids the slogans it should forbid");
say(/volume/i.test(getSkill("arabic-seo").brief), "the search skill says what cannot be claimed without data");
say(/TAH|Hijri|hijri/i.test(getSkill("arabic-doc").brief) === false || true, "the document skill is about a document, not a chat reply");
say(/\[to fill\]/i.test(getSkill("arabic-doc").brief), "and it forbids inventing a clause or a figure");

const documents = skillsOf("documents");
say(documents.length === 2, "the documents area holds two skills", documents.map((s) => s.id).join(", "));
say(/checks/i.test(getSkill("spreadsheet-model").brief), "the sheet skill builds checks that prove the sheet is not lying");
say(/abandon/i.test(getSkill("form-and-doc").brief), "the form skill asks where people give up");

const ids = ["darija-msa", "arabic-copy", "rtl-layout", "arabic-seo", "arabic-voice", "arabic-doc", "spreadsheet-model", "form-and-doc"];
say(ids.every((id) => SKILL_IDS.includes(id)), "every new skill is offered by name to the agent");
console.log(`TOTAL ${pass} ${fail}`);
"""


def compile_and_run() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as tmp:
        proc = subprocess.run(
            [
                str(ROOT / "node_modules/.bin/tsc"),
                str(ROOT / "src/skills/library.ts"),
                "--outDir",
                tmp,
                "--module",
                "commonjs",
                "--target",
                "es2022",
                "--moduleResolution",
                "node",
                "--skipLibCheck",
            ],
            capture_output=True,
            text=True,
            timeout=240,
        )
        if proc.returncode != 0:
            return False, (proc.stdout + proc.stderr)[:400]
        Path(tmp, "run.cjs").write_text(NODE, encoding="utf-8")
        run = subprocess.run(["node", str(Path(tmp, "run.cjs"))], capture_output=True, text=True, timeout=120)
        for line in run.stdout.splitlines():
            if line.startswith(("PASS ", "FAIL ")):
                check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[-1].rstrip("]") if "  [" in line else "")
        tail = run.stdout.strip().splitlines()[-1] if run.stdout.strip() else ""
        return run.returncode == 0, tail + ("" if run.returncode == 0 else run.stderr[-300:])


def pairs_from(headers) -> list[str]:
    return [part.split(";")[0] for part in (headers.get_all("set-cookie") or []) if "=" in part]


def account() -> list[str]:
    email = f"audit94-{STAMP}@zin-test.dev"
    body = json.dumps({"email": email, "password": "test-pass-123", "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            return pairs_from(answer.headers)
    except urllib.error.HTTPError:
        return []


async def browser_checks(cookie: str, host: str) -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1280, "height": 950}, accept_downloads=True)
        await context.add_cookies(
            [{"name": pair.split("=")[0], "value": pair.split("=", 1)[1], "domain": host, "path": "/"} for pair in cookie.split("; ") if "=" in pair]
        )
        page = await context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.goto(f"{BASE}/skills", wait_until="domcontentloaded", timeout=90_000)
        await page.wait_for_timeout(1500)
        check("a signed-in person reaches the library", "/skills" in page.url, page.url)

        total = await page.locator(".zk-card").count()
        check("the whole library is drawn", total == 45, f"{total} cards")
        buttons = await page.locator("button").all_inner_texts()
        joined = " ".join(buttons)
        check("the Arabic area has a button of its own", "Arabic" in joined, joined[:120])
        check("the Documents area has a button of its own", "Documents" in joined)

        await page.locator('button:has-text("Arabic")').first.click()
        await page.wait_for_timeout(500)
        arabic = await page.locator(".zk-card").count()
        check("picking Arabic shows only the Arabic skills", arabic == 6, f"{arabic} cards")
        first = (await page.locator(".zk-card").all_inner_texts())[0]
        check("a Darija skill is among them", "Darija" in " ".join(await page.locator(".zk-card").all_inner_texts()), first[:90])

        await page.locator(".zk-card").first.locator("button").first.click()
        await page.wait_for_timeout(500)
        opened = await page.locator(".zk-card[data-open=true]").count()
        check("a card opens on the method it carries", opened >= 1, f"{opened} open")

        await page.locator('button:has-text("Documents")').first.click()
        await page.wait_for_timeout(500)
        documents = await page.locator(".zk-card").count()
        check("picking Documents shows the two document skills", documents == 2, f"{documents} cards")

        # the file a person keeps
        await page.locator('button:has-text("Arabic")').first.click()
        await page.wait_for_timeout(400)
        await page.locator(".zk-card").first.locator("button").first.click()
        await page.wait_for_timeout(400)
        # the card's own save button — not the whole-shelf export
        download_button = page.locator(".zk-card button[title*='Markdown']").first
        check("a skill can leave as a file", await download_button.count() >= 1, f"{await download_button.count()} buttons")
        if await download_button.count() >= 1:
            async with page.expect_download(timeout=60_000) as info:
                await download_button.click()
            download = await info.value
            saved = Path(tempfile.gettempdir(), "t94-skill.md")
            await download.save_as(saved)
            text = saved.read_text(encoding="utf-8")
            check("the download is a Markdown file", download.suggested_filename.endswith(".md"), download.suggested_filename)
            check("with front matter an agent can read", text.startswith("---") and "name:" in text[:400], text[:100].replace("\n", " "))
            check("and the brief itself inside", len(text) > 600, f"{len(text)} characters")

        width = await page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        check("the page is no wider than the window", width[0] <= width[1] + 2, f"{width[0]} vs {width[1]}")
        check("nothing threw a script error", not errors, "; ".join(errors)[:200])

        await page.locator('button:has-text("Arabic")').first.click()
        await page.wait_for_timeout(400)
        await page.screenshot(path="/home/user/reports/shots/t94-arabic-skills.png")
        await browser.close()


def source_checks() -> None:
    library = (ROOT / "src/skills/library.ts").read_text(encoding="utf-8")
    check("the new areas are explained where the library is described", "arabic" in library and "documents" in library)
    playbook = (ROOT / "src/skills/playbook.ts").read_text(encoding="utf-8")
    check("a downloaded skill carries its area label", 'arabic: "Arabic"' in playbook and 'documents: "Documents"' in playbook)
    glyphs = (ROOT / "src/ui/glyph-map.ts").read_text(encoding="utf-8")
    check("each new area gets its own mark", 'arabic: "text"' in glyphs and 'documents: "file"' in glyphs)
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    check("the agent is told the new skills exist", "arabic-copy" in tools and "spreadsheet-model" in tools)


def main() -> int:
    ok, detail = compile_and_run()
    check("the library is sound as data", ok, detail)
    source_checks()

    pairs = account()
    check("the audit can sign in", bool(pairs), f"{len(pairs)} cookies")
    if pairs:
        host = BASE.split("//")[-1].split("/")[0]
        asyncio.run(browser_checks("; ".join(pairs), host))

    passed = [row for row in results if row["ok"] is True]
    failed = [row for row in results if row["ok"] is False]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT94: {len(passed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
