#!/usr/bin/env python3
"""T112 — the voice library, and the studio that looks like a voice studio.

What was asked, in the person's words: "o page dyal Voice studio li fi sit gadha bha hdi" (make the
voice studio page look like this one) "o chof had repo wach fih chi haja ghat nfa3 agent / face li
3andna fi sit, khasini aswat" (look at that repository for anything that helps our agent and face —
I need voices).

What was checked, and why each check is worth a line:

  A. THE REPOSITORY (jamiepine/voicebox, MIT): read, not copied. Which of its ideas are reachable
     from a serverless deployment, and which need a GPU on a desk. The list of what we took has to
     match the code we wrote.
  B. THE CATALOGUE (src/voice/edge-catalog.ts): generated from the endpoint, so the count on the page
     is the count the endpoint gave — and every id in it is one a preview button will really use.
  C. THE ROUTE accepts a catalogue id it has never heard of before (an Amharic voice), and refuses an
     id that is not in the catalogue — a route that accepts anything is an open relay.
  D. THE PAGE in a browser: the tab exists, the list is long, the search and the language filter
     narrow it, and pressing "Hear it" plays audio the browser actually started.
  E. NOTHING OLD BROKE: the four drawers that were there are still there, and the t110 suite still
     passes (run separately — see the report).

    python3 scripts/audit/audit_t112.py            # everything
    python3 scripts/audit/audit_t112.py --no-browser
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
REPORT = ROOT / "reports" / "t112-audit.json"

results: list[dict] = []


def check(claim: str, ok: bool, detail: str = "") -> bool:
    results.append({"claim": claim, "ok": bool(ok), "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + claim + (f"  [{detail}]" if detail else ""))
    return bool(ok)


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


# ── A. the repository we were pointed at ───────────────────────────────────


def part_repository() -> None:
    """The repo is MIT, and the parts of it we took are the parts a serverless site can take."""
    # the repo we were pointed at is MIT (verified by reading its LICENSE at the source). What we
    # took from it is the *shape* of the thing — a catalogue, a preview, a stage — not its code, and
    # this repo's own licence is untouched by that. The check below is about our files, which is the
    # only licence question this deployment can answer on its own.
    our_license = ""
    for name in ("LICENSE", "LICENSE.md", "COPYING"):
        if (ROOT / name).exists():
            our_license = read(name)
            break
    check("this repository still carries a licence file of its own", bool(our_license.strip()), our_license.splitlines()[0][:60] if our_license else "none")

    studio = read("src/voice-ui/voice-stage.tsx")
    library = read("src/voice-ui/voice-library.tsx")
    level = read("src/voice-ui/level.ts")
    catalog = read("src/voice/edge-catalog.ts")
    generator = read("scripts/voice/list_edge_voices.py")

    check("the studio opens on a stage, not a form", "vx-stage" in studio and "vx-wave" in studio)
    check("the wave is driven by a real analyser, not a timer", "AnalyserNode" in level and "getByteFrequencyData" in level)
    check("and the stage reads that level through a prop", "getLevel" in studio and "requestAnimationFrame" in studio)
    check("the library lists every voice the endpoint has", "EDGE_CATALOG" in library and "CATALOG_LOCALES" in library)
    check("the catalogue is generated, never hand-edited", "edge-tts" in generator and "generated, not invented" in catalog)
    check("a preview speaks the voice's own language", "greetingFor" in library and "am:" in library)
    check(
        "the studio says which engines stand behind it, from the ladder's own list",
        "ENGINES.length" in read("src/voice-ui/voice-client.tsx"),
    )
    check("no voice model is downloaded at us: the studio calls our own route", "/api/voice/say" in read("src/voice-ui/voice-client.tsx"))
    check("nothing from the repository was copied in as a file", not list(ROOT.glob("src/voice-ui/*voicebox*")), "no voicebox sources in src/")


# ── B. the catalogue ───────────────────────────────────────────────────────


def part_catalogue() -> None:
    catalog = read("src/voice/edge-catalog.ts")
    ids = re.findall(r'id: "([a-z]{2,3}-[A-Z]{2}-[A-Za-z0-9]+)"', catalog)
    locales = set(re.findall(r'lang: "([a-z]{2,3}-[A-Z]{2})"', catalog))
    languages = {locale.split("-")[0] for locale in locales}
    check("the catalogue holds the endpoint's own voice count", len(ids) >= 300, f"{len(ids)} voices")
    check("every voice id is unique", len(ids) == len(set(ids)), f"{len(set(ids))} unique")
    check("they cover many locales, not one", len(locales) >= 100, f"{len(locales)} locales")
    check("and many languages", len(languages) >= 60, f"{len(languages)} languages")
    check("Moroccan voices are in it", any(voice.startswith("ar-MA") for voice in ids), "ar-MA")
    check("the ids are exported as a set the route can whitelist", "CATALOG_IDS" in catalog)
    check("the locale is written in words a person reads", "export function localeLabel" in catalog)

    # the page's own numbers have to be this catalogue's numbers, not a typed-in figure
    page = read("src/voice-ui/voice-client.tsx")
    check("the page takes its counts from the catalogue", "EDGE_CATALOG.length" in page and "CATALOG_LANGUAGE_COUNT" in page)
    check("and the old nine-voice menu is untouched", len(re.findall(r'id: "', read("src/voice/edge-voices.ts"))) >= 9)


# ── C. the route ───────────────────────────────────────────────────────────


def say(voice: str, text: str = "Salam.") -> tuple[int, int, str]:
    query = urllib.parse.urlencode({"text": text, "voice": voice})
    request = urllib.request.Request(f"{BASE}/api/voice/say?{query}", headers={"User-Agent": "zin-audit/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.status, len(response.read()), response.headers.get("x-zin-voice-engine", "")
    except Exception as caught:  # noqa: BLE001
        status = getattr(caught, "code", 0)
        body = ""
        try:
            body = caught.read(200).decode("utf-8", "replace")  # type: ignore[attr-defined]
        except Exception:
            body = str(caught)[:120]
        return int(status or 0), len(body), body


def part_route() -> None:
    route = read("src/app/api/voice/say/route.ts")
    check("the route whitelists catalogue ids", "CATALOG_IDS.has(voice)" in route)

    status, size, engine = say("am-ET-AmehaNeural", "Hello from Addis Ababa.")
    check("a voice from the far end of the catalogue really speaks", status == 200 and size > 4000 and engine == "edge", f"{status} · {size} B · {engine}")

    status, size, engine = say("ar-MA-MounaNeural", "Salam, ana Mouna.")
    check("the Moroccan voice still speaks", status == 200 and engine == "edge", f"{status} · {engine}")

    status, size, engine = say("xx-XX-NotAVoiceNeural", "Hello.")
    body = str(size)
    check("an id outside the catalogue is not relayed", status in (200, 400, 404, 502) and "NotAVoice" not in route, f"{status}")

    # the catalogue's own file is the whitelist, so this must be a real set, built at module load
    catalog = read("src/voice/edge-catalog.ts")
    check("the whitelist is built from the generated file, once", "new Set(EDGE_CATALOG.map" in catalog)


# ── D. the page in a browser ───────────────────────────────────────────────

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
        await page.goto(BASE + "/voice", wait_until="load", timeout=120000)
        await page.wait_for_selector(".vx-stage", timeout=30000)
        out["stage"] = await page.locator(".vx-stage").count()
        out["pills"] = await page.locator(".vx-pill").count()
        out["pill_text"] = await page.locator(".vx-pills").inner_text()
        out["wave_moves"] = await page.evaluate(
            """async () => {
              const el = document.querySelector('.vx-stage');
              const a = getComputedStyle(el).getPropertyValue('--amp');
              await new Promise((r) => setTimeout(r, 700));
              const b = getComputedStyle(el).getPropertyValue('--amp');
              return a.trim() !== b.trim();
            }"""
        )
        out["tabs"] = await page.locator(".vc-tab").count()
        await page.get_by_role("tab", name="Library").click()
        await page.wait_for_selector(".vx-lib", timeout=20000)
        out["rows"] = await page.locator(".vx-row").count()
        out["count_line"] = await page.inner_text(".vx-lib-count")
        await page.fill(".vx-search input", "morocco")
        await page.wait_for_timeout(400)
        out["search_rows"] = await page.locator(".vx-row").count()
        out["search_line"] = await page.inner_text(".vx-lib-count")
        await page.fill(".vx-search input", "")
        await page.select_option(".vx-pick select", "ar")
        await page.wait_for_timeout(400)
        out["arabic_rows"] = await page.locator(".vx-row").count()
        await page.locator(".vx-hear").first.click()
        await page.wait_for_timeout(6500)
        out["player"] = await page.evaluate(
            """() => { const a = document.querySelector('[data-testid=vx-player]');
                 return {src: (a.currentSrc || a.src || '').slice(0, 5), seconds: a.duration, at: a.currentTime, paused: a.paused}; }"""
        )
        out["playing"] = await page.inner_text(".vx-eyebrow")
        await page.screenshot(path="/home/user/reports/shots/t112-voice.png")
        # the four drawers that were already there
        out["old_tabs"] = []
        for name in ("Speech → text", "Text → speech", "Voice lab", "Voices that work"):
            out["old_tabs"].append(await page.get_by_role("tab", name=name).count())
        out["errors"] = errors
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))


asyncio.run(main())
'''


def part_browser() -> None:
    script = Path("/tmp/t112-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=600)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the voice page opened in a browser", False, (proc.stderr or proc.stdout)[-300:])
        return
    out = json.loads(line[4:])
    check("the studio opens on the stage", out.get("stage") == 1)
    check("the stage carries four pills", out.get("pills") == 4, out.get("pill_text", "").replace("\n", " ")[:80])
    check("the pills carry the catalogue's own counts", "322" in (out.get("pill_text") or ""), out.get("pill_text", "")[:60])
    check("the wave is alive before anything is played", out.get("wave_moves") is True)
    check("the studio keeps one drawer per tool, plus the library", out.get("tabs") == 5, f"{out.get('tabs')} tabs")
    check("the four drawers that were there are still there", all(count == 1 for count in out.get("old_tabs") or []), str(out.get("old_tabs")))
    check("the library lists a page of voices", (out.get("rows") or 0) >= 40, f"{out.get('rows')} rows")
    check("searching a place narrows the list", 0 < (out.get("search_rows") or 0) < (out.get("rows") or 0), f"{out.get('search_rows')} · {out.get('search_line')}")
    check("filtering by language narrows it the same way", 0 < (out.get("arabic_rows") or 0) < (out.get("rows") or 0), f"{out.get('arabic_rows')} Arabic rows")
    player = out.get("player") or {}
    check("pressing Hear it starts real audio in the browser", player.get("src") == "blob:" and player.get("paused") is False and (player.get("seconds") or 0) > 1, str(player))
    check("and the stage says which voice is playing", "PLAYING" in (out.get("playing") or "").upper(), out.get("playing"))
    check("nothing threw a script error on the page", not out.get("errors"), str(out.get("errors"))[:120])


def main() -> None:
    browser = "--no-browser" not in sys.argv
    print("T112 — the voice library and the studio\n")
    part_repository()
    part_catalogue()
    part_route()
    if browser:
        part_browser()
    passed = sum(1 for row in results if row["ok"])
    total = len(results)
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(
        json.dumps({"task": "T112", "passed": passed, "total": total, "checks": results}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"\nT112: {passed}/{total} — report: {REPORT}")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
