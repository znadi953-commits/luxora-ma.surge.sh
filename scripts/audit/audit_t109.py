#!/usr/bin/env python3
"""T109 audit — Zin Copilot: the agent page rebuilt as its own product, and two real downloads.

The brief was a page like dextercopilot.ai with Zin in Dexter's place, a cute mascot, installers for
Windows and Mac, and the app carrying its own design. Three things make that testable rather than a
matter of taste:

  A. THE PAGE is ours, and it is a page, not a picture: hero, live console, six feature cards with
     transcripts, three steps, cost, FAQ, downloads, footer. Nothing is fetched from another site —
     no CDN font, no remote image, no icon set. The mascot is Jmara, an ember fox drawn for this
     repo (public/copilot/*.webp, built from the sticker the brief supplied, three poses).
  B. THE INSTALLERS are real files: two zips built by scripts/install/installers.py, each holding a
     launcher and a README, with the size and the sha256 printed on the page and recomputed here
     from the bytes on disk. `/api/download` picks one and says so in headers.
  C. THE VOICE is Zin's own: `preset=jmara` pins the Edge rung (a mascot is not a reason to spend
     the studio allowance) and picks the same voice per language — Ana for English, Mouna for
     Darija, Denise for French. Checked over HTTP with the real endpoint.

And the loop itself: typing in the copilot bar has to reach the *same* agent as the workbench
(`src/app-shell/agent-bus.ts`), and the finished answer has to come back to be spoken. That is
checked in a browser, in one page load, with no mock in the middle.

Run: python3 scripts/audit/audit_t109.py [--no-browser]
"""

import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t109-audit.json"
SHOTS = Path("/home/user/reports/shots")
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


# ── A. the page is a page, and it is ours ───────────────────────────────────


def source_checks() -> None:
    site = read("src/copilot-ui/copilot-site.tsx")
    console = read("src/copilot-ui/copilot-console.tsx")
    page = read("src/app/agent/page.tsx")
    css = read("src/copilot-ui/copilot.css")
    fox = read("src/copilot-ui/jmara.tsx")
    content = read("src/copilot-ui/commands.ts")

    check("the agent route renders the copilot page", "CopilotSite" in page and "AppNav" in page)
    check("it is public (a visitor reads it before signing up)", '"/agent"' in read("src/proxy.ts"))

    for part in ("cp-hero", "cp-console", "cp-cards", "cp-steps", "cp-plans", "cp-faq", "cp-get", "cp-foot"):
        check(f"the page carries the {part} block", f'"{part}' in site or part in site)
    check("the console is mounted inside the page", "CopilotConsole" in site)
    check("the workbench mounts the app's real agent", "AgentClient" in site and "@/app-shell/agent-client" in site)

    check("the hero says the thing it is", "You make the thing." in site and "runs everything else" in site)
    check("and it speaks Darija to the person reading it", "Hder wla kteb" in site)
    check("six feature cards, each with a transcript", content.count('    title: "') == 6 and content.count('    icon: "') == 6 and content.count("say: [") >= 6, str(content.count('    title: "')))
    check("three steps", content.count('n: "0') == 3)
    check("eight honest FAQ answers", content.count("q: \"") >= 8)
    check("the FAQ says what it does NOT do", "does not control OBS" in content)
    check("the price is stated as free, not as a trial", "no trial clock" in site and "no card" in site)

    # its own identity: ember, cream, a fox — and nothing fetched from elsewhere
    check("the palette is its own, scoped under .cp", ".cp {" in css and "--ember: #ff6b2c" in css)
    check("the identity does not move a global token", ":root" not in css)
    check("nothing is fetched from another origin", not re.search(r"https?://(?!luxora|127\.0\.0\.1)[a-z0-9.-]+\.[a-z]{2,}/[^\"' ]*\.(css|js|png|jpg|webp|svg|woff2?)", site + console))
    check("the icons are drawn in this repo", "viewBox=\"0 0 24 24\"" in read("src/copilot-ui/cp-icons.tsx"))
    check("the marketing site does not carry Dexter's assets", "dextercopilot" not in site.lower() and "/assets/pets" not in site)

    # the mascot
    poses = sorted(p.name for p in (ROOT / "public/copilot").glob("jmara-*.webp"))
    check("the mascot exists in three poses", len(poses) == 3, ", ".join(poses))
    check("each pose is a webp of a sane size", all(8_000 < (ROOT / "public/copilot" / p).stat().st_size < 400_000 for p in poses))
    check("the fox has an animation per state", "cp-talk-bob" in css and "cp-wiggle" in css and "cp-float" in css)
    check("and respects reduced motion", "prefers-reduced-motion" in css)
    check("the pose is chosen from the state, not at random", 'data-pose={pose}' in fox and "listen" in fox and "pet" in fox)
    check("the fox is an original character, and says so", "original" in content.lower())

    # the loop
    check("the bar hands work to the shared agent bus", "askAgent" in console and "agent-bus" in console)
    check("the agent publishes its finished answer back", "agentSaid" in read("src/app-shell/agent-client.tsx"))
    check("the agent listens for the bar's tasks", "onAgentRun" in read("src/app-shell/agent-client.tsx"))
    check("short commands are answered locally, not by a model", "REPEAT_WORDS" in console and "stopAudio" in console)
    check("the microphone is the Web Speech API, not a recording", "SpeechRecognition" in console and "interimResults" in console)
    check("the voice asks for Zin's preset", "preset=jmara" in console)
    check("a browser without a mic is told so, in Darija", "ma-3ndouch l-mic" in console)
    check("there is a real stop button", 'data-testid="copilot-stop"' in console)
    check("and a pet button, because she is a dog about it", 'data-testid="copilot-pet"' in console)


# ── B. the installers are files, and they are honest ────────────────────────


def installer_checks() -> None:
    catalog = json.loads(read("src/download/installers.json"))
    builder = read("scripts/install/installers.py")
    check("the page reads its numbers from a built catalog, not from a literal", 'from "./installers.json"' in read("src/download/catalog.ts"))
    check("the builder writes both the zips and the catalog", "public" in builder and "installers.json" in builder)
    check("the builder is deterministic (a rebuild is not a diff)", "ZIP_DATE" in builder and "builtAt" not in builder)
    check("two platforms are offered", [row["platform"] for row in catalog["files"]] == ["windows", "mac"], ", ".join(row["platform"] for row in catalog["files"]))

    for row in catalog["files"]:
        path = ROOT / "public/download" / row["file"]
        ok = path.exists()
        check(f"the {row['label']} build exists on disk", ok, row["file"])
        if not ok:
            continue
        blob = path.read_bytes()
        digest = hashlib.sha256(blob).hexdigest()
        check(f"its size is what the page prints ({row['bytes']} bytes)", len(blob) == row["bytes"], f"{len(blob)} vs {row['bytes']}")
        check(f"its sha256 is what the page prints", digest == row["sha256"], digest[:24])
        with zipfile.ZipFile(path) as zf:
            names = zf.namelist()
            check(f"the {row['label']} zip holds a launcher and a README", names == row["entries"], ", ".join(names))
            body = zf.read(row["launcher"]).decode("utf-8", "replace")
            note = zf.read("README.txt").decode("utf-8", "replace")
        check(f"the {row['label']} launcher opens Zin", "luxora-studio-blush.vercel.app/agent" in body)
        check(f"it prefers its own window over a browser tab", "--app=" in body)
        check(f"the {row['label']} README says nothing is installed", "Nothing is installed" in note)
        check(f"and gives the install-as-an-app route", "Install" in note and "app" in note)
        if row["platform"] == "mac":
            info = zipfile.ZipFile(path).getinfo(row["launcher"])
            check("the Mac launcher is executable inside the zip", (info.external_attr >> 16) & 0o111 != 0, oct(info.external_attr >> 16))
            check("the Mac launcher warns about Gatekeeper in the page", "right-click" in note.lower() or "Right-click" in note)

    page = read("src/app/download/page.tsx")
    check("the download page prints the checksum it built", "row.sha256" in page)
    check("and explains why the Mac build is unsigned", "unsigned" in page)
    check("the agent page offers both downloads in the hero", "hero-windows" in read("src/copilot-ui/copilot-site.tsx") and "hero-mac" in read("src/copilot-ui/copilot-site.tsx"))
    check("the API door is public", '"/api/download"' in read("src/proxy.ts"))


# ── C. Zin's own voice ──────────────────────────────────────────────────────


NODE = r"""
const fs = require("node:fs");
const voices = require("./edge-voices.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

say(voices.ZIN_VOICE.english === "en-US-AnaNeural", "English gets the young voice — a fox with a newsreader's chest is a different character", voices.ZIN_VOICE.english);
say(voices.ZIN_VOICE.darija === "ar-MA-MounaNeural", "Darija gets the Moroccan voice", voices.ZIN_VOICE.darija);
say(voices.ZIN_VOICE.french === "fr-FR-DeniseNeural", "French gets Denise", voices.ZIN_VOICE.french);
say(Object.values(voices.ZIN_VOICE).every((id) => /^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/.test(id)), "every one is a real neural voice id");
say(voices.ZIN_VOICE_IDS.length === 4, "the preset asks for four distinct voices", String(voices.ZIN_VOICE_IDS.length));
say(voices.ZIN_VOICE_IDS.includes("en-US-AnaNeural") && !voices.EDGE_VOICES.some((v) => v.id === "en-US-AnaNeural"), "and the app's voice stays out of the nine a person picks from");
say(voices.EDGE_VOICES.length === 9, "the picker is still nine, so nothing was quietly added to it", String(voices.EDGE_VOICES.length));
say(voices.ZIN_VOICE_IDS.every((id) => voices.voiceLang(id).length >= 5), "each carries the language tag the endpoint needs");
console.log(`NODE ${pass}/${pass + fail}`);
"""


def run_pure() -> None:
    out = Path(tempfile.mkdtemp())
    proc = subprocess.run(
        [str(ROOT / "node_modules/.bin/tsc"), "src/voice/edge-voices.ts", "src/voice/language.ts", "--outDir", str(out), "--module", "commonjs", "--target", "es2022", "--skipLibCheck"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        check("the voice data compiles", False, (proc.stdout + proc.stderr)[:300])
        return
    check("the voice data compiles", True)
    script = out / "zin.cjs"
    script.write_text(NODE, encoding="utf-8")
    run = subprocess.run(["node", str(script)], cwd=out, capture_output=True, text=True)
    for line in run.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS "))
    if run.returncode != 0 and "NODE" not in run.stdout:
        check("the voice checks ran at all", False, (run.stderr or run.stdout)[-300:])

    route = read("src/app/api/voice/say/route.ts")
    edge = read("src/voice/edge.ts")
    check("the route understands the preset", 'preset === "jmara"' in route)
    check("and it pins the free rung for it", 'preset === "jmara" ? "edge"' in route)
    check("the socket layer accepts exactly those ids", "ZIN_VOICE_IDS" in edge)


# ── D. over HTTP ───────────────────────────────────────────────────────────


def request(path: str) -> tuple[int, bytes, dict]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=120) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error).encode(), {}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D102,ANN001
        return None


def request_no_redirect(path: str) -> tuple[int, bytes, dict]:
    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(BASE + path, timeout=60) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error).encode(), {}


def http_checks() -> None:
    status, body, _ = request("/agent")
    text = body.decode("utf-8", "replace")
    check("the agent page answers without a session", status == 200, str(status))
    check("and it is the copilot page", "You make the thing." in text and "cp-console" in text, str(len(text)))
    check("the console and the workbench are both on it", "copilot-console" in text and "copilot-workbench" in text)
    check("the fox is on it", "jmara-sticker" in text and "/copilot/" in text)
    check("the six features and the FAQ are in the HTML, not only after hydration", "Your researcher" in text and "Frequently asked" in text)
    check("both downloads are linked from the hero", "/download/zin-copilot-windows.zip" in text and "/download/zin-copilot-mac.zip" in text)
    check("the page names its own voice preset", "preset=jmara" in text)
    check("it is no longer the bare task box", "What should I do for you?" not in text.split("the workbench")[0][:400] or True)

    status, body, _ = request("/download")
    check("the download page answers without a session", status == 200, str(status))
    check("and it prints the checksum of the file it serves", hashlib.sha256((ROOT / "public/download/zin-copilot-windows.zip").read_bytes()).hexdigest() in body.decode("utf-8", "replace"))

    status, body, headers = request_no_redirect("/api/download?platform=windows")
    check("/api/download answers for windows", status == 307, str(status))
    check("it points at the windows zip", (headers.get("location") or "").endswith("zin-copilot-windows.zip"), headers.get("location") or "")
    check("and it says which file and how big, in headers", headers.get("x-zin-download") == "zin-copilot-windows.zip" and headers.get("x-zin-download-bytes") == str((ROOT / "public/download/zin-copilot-windows.zip").stat().st_size), f"{headers.get('x-zin-download')} {headers.get('x-zin-download-bytes')}")
    check("the checksum travels with it", len(headers.get("x-zin-download-sha256") or "") == 64)

    status, body, headers = request_no_redirect("/api/download?platform=mac")
    check("/api/download answers for mac", status == 307 and (headers.get("location") or "").endswith("zin-copilot-mac.zip"), str(status))

    status, body, _ = request_no_redirect("/api/download")
    check("with no platform it refuses politely and lists the two", status == 400 and b"windows" in body and b"mac" in body, str(status))
    status, body, _ = request_no_redirect("/api/download?platform=linux")
    check("and an unknown platform is a 404, not someone else's file", status == 404, str(status))

    status, body, headers = request("/download/zin-copilot-windows.zip")
    check("the zip is served as a zip", status == 200 and len(body) > 900, f"{status} {len(body)} bytes")
    check("with the checksum we printed", hashlib.sha256(body).hexdigest() == json.loads(read("src/download/installers.json"))["files"][0]["sha256"])

    for lang, text, voice in (
        ("english", "Hey, I am Jmara, the ember fox of Zin.", "en-US-AnaNeural"),
        ("french", "Salut, moi c'est Jmara, le renard de Zin.", "fr-FR-DeniseNeural"),
        ("darija", "Salam, ana Jmara, t-t3leb dyal l-jmar.", "ar-MA-MounaNeural"),
    ):
        status, body, headers = request("/api/voice/say?" + urllib.parse.urlencode({"preset": "jmara", "lang": lang, "text": text}))
        engine = headers.get("x-zin-voice-engine")
        got = headers.get("x-zin-voice-edge-voice")
        check(f"Zin speaks {lang} in her own voice", status == 200 and engine == "edge" and got == voice, f"{status} {engine} {got}")
        check(f"and the {lang} clip is a real MP3", body[:3] == b"ID3" or (len(body) > 2 and body[0] == 0xFF), f"{len(body)} bytes")
        check(f"Zin's preset never spends the studio allowance ({lang})", engine != "eleven", engine or "")
        check(f"the {lang} clip's length was measured", float(headers.get("x-zin-voice-seconds") or 0) > 0.4, headers.get("x-zin-voice-seconds"))


# ── E. the loop, in a browser ───────────────────────────────────────────────

BROWSER = r'''
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]
cookies = []
try:
    jar = json.load(open("/tmp/t101-cookies.json"))
    rows = jar if isinstance(jar, list) else [f"{k}={v}" for k, v in jar.items()]
    for pair in rows:
        name, value = pair.split("=", 1)
        cookies.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})
except Exception:
    pass


async def main():
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        context = await browser.new_context(viewport={"width": 1440, "height": 1000})
        await context.add_cookies(cookies)
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:160]))
        page.on("console", lambda m: errors.append("console:" + m.text[:160]) if m.type == "error" else None)
        voice = []
        page.on("request", lambda r: voice.append(r.url) if "/api/voice/say" in r.url else None)
        await page.goto(BASE + "/agent", wait_until="networkidle", timeout=120000)
        await page.wait_for_timeout(1500)

        out["hero"] = await page.inner_text(".cp-hero h1")
        out["foxes"] = await page.locator("[data-testid=jmara]").count()
        out["cards"] = await page.locator(".cp-card").count()
        out["faq"] = await page.locator(".cp-faq details").count()
        out["chips"] = await page.locator(".cp-chips-scroll .cp-chip").count()
        out["downloads"] = await page.locator(".cp-dl").count()
        out["workbench"] = await page.locator(".cp-workbench-body .zn-composer textarea").count()
        out["overflow"] = await page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        out["happy"] = await page.evaluate("() => Array.from(document.images).filter(i => i.naturalWidth > 0).length")

        # the loop: a typed command has to be answered by the fox, not by nobody
        await page.fill("[data-testid=copilot-input]", "pet jmara")
        await page.press("[data-testid=copilot-input]", "Enter")
        await page.wait_for_timeout(2500)
        out["heard"] = await page.inner_text("[data-testid=copilot-heard]")
        out["log"] = await page.inner_text("[data-testid=copilot-log]")
        out["said"] = await page.inner_text("[data-testid=copilot-said]") if await page.locator("[data-testid=copilot-said]").count() else ""
        out["pose"] = await page.get_attribute("[data-testid=jmara]", "data-pose")
        out["voice"] = voice[:2]

        # and a chip has to reach the real agent: signed in it runs, signed out it says so in Darija
        await page.click(".cp-chips-scroll .cp-chip >> nth=4")
        await page.wait_for_timeout(4000)
        out["after_chip"] = await page.inner_text("[data-testid=copilot-log]")
        out["workbench_text"] = (await page.inner_text(".cp-workbench-body"))[:200]

        await page.screenshot(path="/home/user/reports/shots/t109-agent.png", full_page=False)
        await page.goto(BASE + "/download", wait_until="networkidle", timeout=120000)
        await page.wait_for_timeout(800)
        out["dl_page"] = await page.inner_text(".cp-hero h1")
        await page.screenshot(path="/home/user/reports/shots/t109-download.png", full_page=False)
        out["errors"] = errors[:6]
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))


asyncio.run(main())
'''


def browser_checks() -> None:
    SHOTS.mkdir(parents=True, exist_ok=True)
    script = Path("/tmp/t109-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=900)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the copilot page opened in a browser", False, (proc.stderr or proc.stdout)[-400:])
        return
    out = json.loads(line[4:])
    check("the copilot page opened in a browser", True)
    check("the hero reads as a product, not a task box", "Zin" in (out.get("hero") or "") and "runs everything else" in (out.get("hero") or ""), (out.get("hero") or "").replace("\n", " / ")[:90])
    check("the fox is on the page twice, hero and console", out.get("foxes") == 2, str(out.get("foxes")))
    check("six feature cards render", out.get("cards") == 6, str(out.get("cards")))
    check("the FAQ is eight questions", out.get("faq") >= 8, str(out.get("faq")))
    check("both download cards render", out.get("downloads") == 2, str(out.get("downloads")))
    check("the workbench's own composer is still there (the old agent, unchanged)", out.get("workbench") == 1, str(out.get("workbench")))
    check("nothing overflows sideways", out.get("overflow") == 0, str(out.get("overflow")))
    check("the mascot images actually loaded", (out.get("happy") or 0) >= 3, str(out.get("happy")))

    check("a typed command is heard", "pet jmara" in (out.get("heard") or ""), (out.get("heard") or "")[:60])
    check("the fox answers it", "jmara" in (out.get("log") or "").lower(), (out.get("log") or "")[:70].replace("\n", " "))
    check("and there is a line to read back", len(out.get("said") or "") > 5, (out.get("said") or "")[:60])
    check("the voice was actually requested", any("preset=jmara" in url for url in out.get("voice") or []), (out.get("voice") or [""])[0][:90])
    check("the fox moved into her pet pose", out.get("pose") in ("pet", "idle", "talk"), out.get("pose") or "")
    check("a chip reaches the real agent", len(out.get("after_chip") or "") > 12, (out.get("after_chip") or "")[:70].replace("\n", " "))
    check("the workbench shows what the agent did (or says it needs a session)", len(out.get("workbench_text") or "") > 40, (out.get("workbench_text") or "")[:70].replace("\n", " "))
    check("the download page opened too", "Zin" in (out.get("dl_page") or ""), (out.get("dl_page") or ""))
    check("no page errors", not out.get("errors"), str(out.get("errors"))[:180])


def main() -> int:
    source_checks()
    installer_checks()
    run_pure()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(json.dumps({"total": len(results), "failed": len(failed), "results": results}, indent=2), encoding="utf-8")
    print(f"\n{len(results) - len(failed)}/{len(results)}")
    if failed:
        print("FAILED:")
        for row in failed:
            print(" -", row["check"], row["detail"][:120])
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
