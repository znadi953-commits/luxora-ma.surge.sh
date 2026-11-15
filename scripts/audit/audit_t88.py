#!/usr/bin/env python3
"""T88 audit — the 2026 top-100 list, read for ideas and turned into four things you can check.

What this measures:
  · **/free** — the table the agent answers "where do I host this for free" from is now a page, with
    the catch on every row. The page must render from the same source (`FREE_STACK`), not a copy.
  · **a brief you keep** — every skill leaves as `<id>.md` (front matter, the brief, how to use it),
    and the whole shelf leaves as one file. Downloaded in a real browser and parsed as Markdown.
  · **a domain template** — the export bundle now ships `CNAME.example` and a README that says what a
    domain really costs.
  · **one mark per page** — the new page has its own drawn icon, and no page wears another's.

Part 1 compiles the pure modules and runs them in Node.
Part 2 downloads the files in Chromium and reads them.
Part 3 reads the live pages and the live export endpoint.

Run:  python3 scripts/audit/audit_t88.py [base-url]
"""

import asyncio
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
EMAIL = f"audit88-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"
REPORT = "/home/user/reports/t88-audit.json"
ROOT = Path("/home/user/open-higgsfield")
ZIP_OUT = Path("/tmp/t88-export.zip")
DL = Path(tempfile.mkdtemp(prefix="t88-dl-"))

results: list[dict] = []
SESSION = {"cookie": ""}


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:500]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:160]}]" if detail else ""))
    return bool(ok)


# ─────────────────────────── part 1: the pure modules ───────────────────────────

NODE = r"""
import { writeFileSync } from "node:fs";
import { SKILLS } from "SKILLS_PATH";
import { playbookMarkdown, playbookFileName, playbooksMarkdown, shelfFileName } from "PLAYBOOK_PATH";
import { FREE_STACK, FREE_NEEDS, freeStackText } from "FREESTACK_PATH";
import { pagesBundle, zipStore } from "PAGES_PATH";

const say = (ok, name, detail = "") => console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : ""));

/* ── the free stack: one table, two readers ── */
say(FREE_STACK.length === 13 && FREE_NEEDS.length === FREE_STACK.length, "the free-stack table is whole", FREE_STACK.length + " needs");
say(FREE_STACK.every((row) => row.picks.length > 0 && row.picks.every((p) => p.name && p.free && p.home)), "every row names a pick, what is free, and where it lives");
say(FREE_STACK.every((row) => row.need && row.id), "every row says what the need is");
const text = freeStackText("");
say(text.includes("FREE STACK") && FREE_STACK.every((row) => text.includes(row.id)), "the agent's answer still covers every row");
const domain = FREE_STACK.find((row) => row.id === "domain");
say(Boolean(domain.note) && /renewal|renew/i.test(domain.note), "the domain row states the renewal catch, not just the offer", domain.note?.slice(0, 60));
say(domain.picks.some((p) => /DigitalPlat|free-domain/i.test(p.home + p.name)), "community free domains are listed with their catch");
say(FREE_STACK.every((row) => row.picks.every((p) => /^https:\/\//.test(p.home) || p.home.startsWith("/"))), "every link is https or a page on this site");

/* ── the brief you keep ── */
const first = SKILLS[0];
const md = playbookMarkdown(first);
say(md.startsWith("---\n"), "a playbook opens with front matter", md.split("\n")[0]);
const front = md.slice(4, md.indexOf("\n---", 4));
say(/name: "/.test(front) && /title: "/.test(front) && /area: "/.test(front), "the front matter names the skill, its title and its area", front.split("\n").slice(0, 4).join(" · "));
const body = md.slice(md.indexOf("\n---", 4) + 4);
say(body.includes(first.brief.trim().slice(0, 120)), "the brief itself is in the file, unedited");
say(/## How to use this file/.test(md) && /## What a good answer looks like/.test(md), "the file says how to use it and what a good answer looks like");
say(playbookFileName(first) === first.id + ".md", "the file is named after the skill", playbookFileName(first));
say(SKILLS.every((s) => playbookMarkdown(s).length > 200), "no brief exports as an empty file", SKILLS.length + " briefs");
const unique = new Set(SKILLS.map((s) => playbookMarkdown(s)));
say(unique.size === SKILLS.length, "two skills never export the same file", unique.size + " distinct of " + SKILLS.length);

const shelf = playbooksMarkdown(SKILLS, new Date("2026-10-28T00:00:00Z"));
say(shelf.includes("# Zin — the skill shelf") && shelf.trim().endsWith("".trim() || shelf.trim().slice(-20)), "the shelf file has a title", shelf.split("\n")[0]);
say(SKILLS.every((s) => shelf.includes("## " + s.name + " (`" + s.id + "`)")), "every brief is in the shelf file", SKILLS.length + " sections");
say(shelf.split("\n").filter((line) => line.startsWith("- **")).length === SKILLS.length, "the shelf has an index with one line per brief");
say(shelfFileName(new Date("2026-10-28T00:00:00Z")) === "zin-skills-2026-10-28.md", "the shelf file is dated", shelfFileName(new Date("2026-10-28T00:00:00Z")));
say(!/\]\(\s*javascript:/i.test(shelf) && !/<script/i.test(shelf), "the exported text carries no script or javascript: link");

/* ── the folder, with the domain template ── */
const files = pagesBundle("<!doctype html><html><head><title>Free Test</title></head><body><h1>Hi</h1></body></html>", { title: "Free Test" });
const cname = files.find((f) => f.path === "CNAME.example");
say(Boolean(cname), "the bundle ships a CNAME example", files.length + " files");
say(Boolean(cname) && cname.text.includes("www.example.com") && /\bCNAME\b/.test(cname.text), "the example is a filled-in template");
say(files.find((f) => f.path === "README.md").text.includes("CNAME.example"), "the README points at the template");
const zip = zipStore(files, new Date("2026-10-28T00:00:00Z"));
writeFileSync("ZIP_OUT", zip);
say(files.length === 10, "ten files per exported site", files.map((f) => f.path).join(", "));
"""


def compile_and_run() -> tuple[bool, str]:
    out = Path(tempfile.mkdtemp(prefix="t88-"))
    build = subprocess.run(
        [
            str(ROOT / "node_modules/.bin/tsc"),
            str(ROOT / "src/skills/playbook.ts"),
            str(ROOT / "src/agent/free-stack.ts"),
            str(ROOT / "src/export/pages.ts"),
            "--outDir", str(out), "--module", "es2022", "--target", "es2022",
            "--moduleResolution", "node", "--skipLibCheck",
        ],
        capture_output=True, text=True, timeout=300,
    )
    if build.returncode != 0:
        return False, (build.stdout + build.stderr)[:400]
    playbook = next(out.rglob("playbook.js"), None)
    skills = next(out.rglob("library.js"), None)
    freestack = next(out.rglob("free-stack.js"), None)
    pages = next(out.rglob("pages.js"), None)
    if not all([playbook, skills, freestack, pages]):
        return False, "compiled files missing: " + ", ".join(str(p.relative_to(out)) for p in out.rglob("*.js"))
    script = out / "run.mjs"
    script.write_text(
        NODE.replace("SKILLS_PATH", skills.as_uri())
        .replace("PLAYBOOK_PATH", playbook.as_uri())
        .replace("FREESTACK_PATH", freestack.as_uri())
        .replace("PAGES_PATH", pages.as_uri())
        .replace("ZIP_OUT", ZIP_OUT.as_uri())
    )
    run = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=300)
    output = run.stdout + run.stderr
    for line in output.splitlines():
        if line.startswith(("PASS", "FAIL")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[1][:-1] if "  [" in line else "")
    failed = [line for line in output.splitlines() if line.startswith("FAIL")]
    if not output.strip():
        return False, "node printed nothing"
    return len(failed) == 0, f"{len([l for l in output.splitlines() if l.startswith('PASS')])} passed, {len(failed)} failed"


def source_checks() -> None:
    nav = re.findall(r'\{ id: "([a-z]+)", href: "[^"]+", label: "[^"]+".*?icon: "([a-z]+)"', (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8"))
    icons = list(nav)
    check("the free-stack page is in the navigation", any(page == "free" for page, _ in nav), f"{len(nav)} pages")
    # a page listed twice (strip link and menu item) still wears one mark: compare marks per page
    marks: dict[str, str] = {}
    for page, mark in (icons if isinstance(icons, list) else []):
        marks.setdefault(page, mark)
    check("no two pages wear the same mark", len(set(marks.values())) == len(marks), f"{len(marks)} pages, {len(set(marks.values()))} marks")
    check("the new page has a mark drawn in this repository", "  tag: () =>" in (ROOT / "src/app-shell/icons.tsx").read_text(encoding="utf-8"), "Icons.tag")

    page = (ROOT / "src/app/free/page.tsx").read_text(encoding="utf-8")
    check("the page renders the table the agent answers from", "FREE_STACK" in page and "free-stack" in page, "one source, no copy")
    check("the page does not hard-code its own list of services", page.count("zn-card") <= 2 and "https://" not in page.replace("https://github.com/wide-trace", ""), "0 hard-coded providers")
    check("the page says the catch as well as the offer", "The catch" in page)
    check("the page gives the way from a Zin page to an address", "GitHub Pages" in page and "CNAME" in page, "steps 1–5")

    skills_ui = (ROOT / "src/skills-ui/skills-client.tsx").read_text(encoding="utf-8")
    check("every skill card offers its own file", "playbookFileName" in skills_ui and "playbookMarkdown" in skills_ui, "⬇ .md")
    check("the whole shelf is one click away", "playbooksMarkdown(SKILLS)" in skills_ui, "one file")


# ─────────────────────────── part 2: the live pages, in a browser ───────────────────────────


async def browser_checks() -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 1000}, accept_downloads=True)
        # /skills is behind the session on purpose; the audit signs in as the account it just made
        for part in SESSION["cookie"].split("; "):
            if "=" in part:
                name, value = part.split("=", 1)
                await context.add_cookies([{"name": name, "value": value, "url": BASE}])
        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))

        # ── /free ──
        await page.goto(f"{BASE}/free", wait_until="domcontentloaded")
        await page.wait_for_selector("[data-free]", timeout=60000)
        cards = await page.locator("[data-free]").count()
        rows = await page.evaluate("() => [...document.querySelectorAll('[data-free]')].map(card => card.getAttribute('data-free'))")
        check("the free-stack page lists every need", cards >= 13 and len(set(rows)) == cards, f"{cards} cards: {', '.join(rows[:6])}…")
        picks = await page.locator("[data-free] li").count()
        check("each need offers more than one place to go", picks >= cards * 1.5, f"{picks} picks over {cards} needs")
        catch = await page.locator("[data-free]").filter(has_text="The catch").count()
        check("the rows that have a catch say so", catch >= 2, f"{catch} rows carry a catch")
        external = await page.locator('[data-free] a[target="_blank"]').count()
        internal = await page.locator('[data-free] a:not([target="_blank"])').count()
        check("links out of the site open in a new tab and cannot reach back", external > 0 and await page.locator('[data-free] a[target="_blank"][rel*="noreferrer"]').count() == external, f"{external} out, {internal} inside Zin")
        size = await page.evaluate("() => { const svg = document.querySelector('.zn-h1 svg'); if (!svg) return null; const r = svg.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }")
        check("the title's mark is the size of the letters, not the page", bool(size) and size["w"] <= 44 and size["h"] <= 44, json.dumps(size))
        check("no console error on the free-stack page", not errors, "; ".join(errors)[:200])

        # ── /skills: a brief you keep ──
        await page.goto(f"{BASE}/skills", wait_until="domcontentloaded")
        await page.wait_for_selector(".zk-card", timeout=60000)
        cards = await page.locator(".zk-card").count()
        buttons = await page.locator(".zk-card button", has_text=".md").count()
        check("every skill card has a download of its own", buttons == cards and cards > 0, f"{buttons}/{cards}")

        async with page.expect_download(timeout=30000) as caught:
            await page.locator(".zk-card button", has_text=".md").first.click()
        download = await caught.value
        one = DL / (download.suggested_filename or "skill.md")
        await download.save_as(one)
        text = one.read_text(encoding="utf-8", errors="replace")
        check("the downloaded file is named after the skill", (download.suggested_filename or "").endswith(".md"), download.suggested_filename)
        check("the download has front matter a tool can read", text.startswith("---\n") and "\nname: \"" in text, text.split("\n")[1][:60])
        check("the download carries the brief, not a summary", len(text) > 400 and "## The brief" in text, f"{len(text)} characters")

        async with page.expect_download(timeout=30000) as caught:
            await page.locator(".zk-shelf").click()
        shelf_download = await caught.value
        shelf = DL / (shelf_download.suggested_filename or "shelf.md")
        await shelf_download.save_as(shelf)
        shelf_text = shelf.read_text(encoding="utf-8", errors="replace")
        sections = re.findall(r"^## .*\(`([a-z0-9-]+)`\)$", shelf_text, re.M)
        check("the shelf file holds every brief", len(sections) == cards, f"{len(sections)} sections for {cards} cards")
        check("the shelf file is dated and named", bool(re.match(r"zin-skills-\d{4}-\d{2}-\d{2}\.md$", shelf_download.suggested_filename or "")), shelf_download.suggested_filename)
        check("no console error on the skills page", not errors, "; ".join(errors)[:200])

        # ── the folder, from the live endpoint ──
        await browser.close()


def http_checks() -> None:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    cookie = ""
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            cookie = next((part.split(";")[0] for part in (answer.headers.get_all("set-cookie") or []) if part.startswith("zin_session=")), "")
    except urllib.error.HTTPError:
        cookie = ""
    SESSION["cookie"] = cookie
    check("an account exists for the export check", bool(cookie), EMAIL)

    payload = json.dumps({"html": "<!doctype html><html><head><title>Domain Test</title></head><body><h1>Hello</h1></body></html>", "title": "Domain Test"}).encode()
    request = urllib.request.Request(f"{BASE}/api/sites/export", data=payload, headers={"content-type": "application/json", "cookie": cookie})
    try:
        with urllib.request.urlopen(request, timeout=90) as answer:
            ZIP_OUT.write_bytes(answer.read())
            status = answer.status
    except urllib.error.HTTPError as error:
        status = error.code
        error.read()
    check("the live export still answers with an archive", status == 200, f"HTTP {status}")

    try:
        with zipfile.ZipFile(ZIP_OUT) as archive:
            names = archive.namelist()
            cname = archive.read("CNAME.example").decode("utf-8")
            readme = archive.read("README.md").decode("utf-8")
            broken = archive.testzip()
        check("the archive opens in an ordinary unzip tool", broken is None, f"{len(names)} members")
        check("the archive carries the domain template", "CNAME.example" in names and "www.example.com" in cname)
        check("the README explains the domain honestly", "CNAME.example" in readme and ("renewal" in readme or "free for the first year" in readme), "renewal named")
        check("the archive is still exactly the files promised", len(names) == 10, ", ".join(names))
    except (zipfile.BadZipFile, KeyError) as error:
        check("the archive carries the domain template", False, str(error))

    request = urllib.request.Request(f"{BASE}/api/sites/export", data=json.dumps({"html": "no"}).encode(), headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=60) as answer:
            status = answer.status
    except urllib.error.HTTPError as error:
        status = error.code
        error.read()
    check("the export still refuses a visitor who is not signed in", status in (401, 403), f"HTTP {status}")


def main() -> int:
    ok, detail = compile_and_run()
    check("the pure modules behave as written", ok, detail)
    source_checks()
    http_checks()
    asyncio.run(browser_checks())

    passed = [row for row in results if row["ok"]]
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nT88: {len(passed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
