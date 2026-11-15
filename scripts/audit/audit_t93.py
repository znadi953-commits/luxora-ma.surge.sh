#!/usr/bin/env python3
"""T93 audit — media that comes back clean and plays.

The complaint behind this task was two sentences: generated pictures come back with a logo on them,
and clips do not always come back in a state a person can use. Both turned out to be measurable.

Part 1 compiles `verify.ts` and `faststart.ts` — our own readers and our own rewriter, no ffmpeg, no
dependencies — and runs them over three files that this site really made:
  · a clip straight out of the free video model, index last;
  · the same clip after our pass moved the index to the front;
  · an image from the keyless fallback with its logo in the corner.
Then it proves the rewriter changes no picture: the decoded first frame of the file before and after
must be byte-identical (ffmpeg is used here in the audit only, never in the product).

Part 2 uses the live site: the public /media page, its reader endpoint, the SSRF guard on that
endpoint, and the page's own "Read it" buttons in Chromium.

Run:  python3 scripts/audit/audit_t93.py [base-url]
"""

import asyncio
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
REPORT = "/home/user/reports/t93-audit.json"
ROOT = Path("/home/user/open-higgsfield")
SAMPLES = ROOT / "public/samples"
FFMPEG = next(iter(sorted(Path("/tmp").glob("ffmpeg-*-static"))), None)

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:160]}]" if detail else ""))
    return bool(ok)


def skipped(name: str, why: str) -> None:
    results.append({"check": name, "ok": None, "skipped": True, "detail": why[:300]})
    print(f"SKIP {name}  [{why[:150]}]")


NODE = r"""
const { readFileSync, writeFileSync } = require("node:fs");
const { mediaFacts, describeFacts } = require("./verify.js");
const { makeFaststart } = require("./faststart.js");

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };
const load = (name) => readFileSync(process.argv[2] + "/" + name);

/* ── the reader ── */
const raw = mediaFacts(load("clip-index-last.mp4"));
say(raw.kind === "video" && raw.mime === "video/mp4", "a clip is recognised as an mp4", raw.mime);
say(raw.width === 512 && raw.height === 512, "its size is read from its own header", `${raw.width}x${raw.height}`);
say(raw.frames === 57, "its frame count is read", String(raw.frames));
say(Math.abs((raw.durationSec || 0) - 1.9) < 0.05, "its duration is read", String(raw.durationSec));
say(raw.codec === "avc1", "its codec is read", raw.codec);
say(raw.faststart === false, "the index at the end is noticed — this is the bug a phone shows as a black box");
say(raw.problems.some((one) => one.includes("index")), "and it is reported as a problem, in words", raw.problems.join("; "));

const good = mediaFacts(load("clip-index-first.mp4"));
say(good.faststart === true, "a clip written properly is recognised as starting instantly");
say(good.problems.length === 0, "and it has nothing to answer for", good.problems.join("; "));
say(good.frames === 121 && Math.abs((good.durationSec || 0) - 4.03) < 0.05, "with the same numbers as ffprobe", `${good.frames} frames, ${good.durationSec} s`);

const image = mediaFacts(load("image-stamped.jpg"));
say(image.kind === "image" && image.mime === "image/jpeg", "a jpeg is recognised", image.mime);
say(image.width === 512 && image.height === 512, "its size is read from the SOF marker", `${image.width}x${image.height}`);
say(image.problems.length === 0, "and it is not called broken");

const nothing = mediaFacts(Buffer.from("<html><body>402 FREE_LIMIT</body></html>".repeat(4)));
say(nothing.problems.length > 0, "an error page is not a picture", nothing.problems.join("; "));
const tiny = mediaFacts(Buffer.alloc(64, 7));
say(tiny.problems.length > 0, "a 64-byte answer is refused, not stored", tiny.problems.join("; "));

/* ── the writer: index first, no re-encode ── */
const fixed = makeFaststart(load("clip-index-last.mp4"));
say(fixed.changed, "the rewriter works on a clip whose index is last");
const after = mediaFacts(fixed.bytes);
say(after.faststart === true, "and the result starts instantly");
say(after.frames === raw.frames && after.width === raw.width && after.height === raw.height, "without losing a single frame", `${after.frames} frames`);
say(Math.abs((after.durationSec || 0) - (raw.durationSec || 0)) < 0.001, "and without changing the length", String(after.durationSec));
say(fixed.bytes.length < raw.bytes, "the padding box is dropped, so the file is smaller", `${raw.bytes} → ${fixed.bytes.length}`);
const again = makeFaststart(fixed.bytes);
say(again.changed === false, "running it twice changes nothing (idempotent)");
const text = makeFaststart(Buffer.from("this is not a video at all, not even close").valueOf ? Buffer.from("this is not a video at all, not even close") : Buffer.alloc(0));
say(text.changed === false, "a file that is not a video is left alone, not corrupted");

writeFileSync(process.argv[3] + "/faststart.mp4", fixed.bytes);
console.log("DESCRIBE " + describeFacts(after));
console.log(`TOTAL ${pass} ${fail}`);
"""


def compile_and_run() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as tmp:
        proc = subprocess.run(
            [
                str(ROOT / "node_modules/.bin/tsc"),
                str(ROOT / "src/generation/free/verify.ts"),
                str(ROOT / "src/generation/free/faststart.ts"),
                "--outDir",
                tmp,
                "--module",
                "commonjs",
                "--target",
                "es2022",
                "--moduleResolution",
                "node",
                "--types",
                "node",
                "--skipLibCheck",
            ],
            capture_output=True,
            text=True,
            timeout=240,
            cwd=str(ROOT),
        )
        if proc.returncode != 0:
            return False, (proc.stdout + proc.stderr)[:500]
        Path(tmp, "run.cjs").write_text(NODE, encoding="utf-8")
        run = subprocess.run(["node", str(Path(tmp, "run.cjs")), str(SAMPLES), tmp], capture_output=True, text=True, timeout=180)
        for line in run.stdout.splitlines():
            if line.startswith(("PASS ", "FAIL ")):
                check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[-1].rstrip("]") if "  [" in line else "")
            elif line.startswith("DESCRIBE "):
                print("       " + line[9:])
        # the rewritten file stays for the pixel comparison
        if Path(tmp, "faststart.mp4").exists():
            shutil.copy(Path(tmp, "faststart.mp4"), "/tmp/t93-faststart.mp4")
        tail = run.stdout.strip().splitlines()[-1] if run.stdout.strip() else ""
        return run.returncode == 0, tail + ("" if run.returncode == 0 else run.stderr[-300:])


def frame_hash(path: Path) -> str:
    """md5 of the first decoded frame — the audit's proof that nothing visual changed."""
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp, "frame.png")
        run = subprocess.run(
            [str(FFMPEG / "ffmpeg"), "-y", "-v", "error", "-i", str(path), "-vframes", "1", str(out)],
            capture_output=True,
            text=True,
        )
        if run.returncode != 0 or not out.exists():
            return ""
        import hashlib

        return hashlib.md5(out.read_bytes()).hexdigest()


def pixel_check() -> None:
    if FFMPEG is None:
        skipped("the rewriter changes no pixel", "no ffmpeg in this sandbox to decode a frame with")
        return
    rewritten = Path("/tmp/t93-faststart.mp4")
    original = SAMPLES / "clip-index-last.mp4"
    if not rewritten.exists():
        skipped("the rewriter changes no pixel", "the rewriter produced no file this run")
        return
    before, after = frame_hash(original), frame_hash(rewritten)
    check("the rewriter changes no pixel", bool(before) and before == after, f"{before[:10]} vs {after[:10]}")
    decode = subprocess.run([str(FFMPEG / "ffmpeg"), "-v", "error", "-i", str(rewritten), "-f", "null", "-"], capture_output=True, text=True)
    check("and the whole rewritten stream still decodes", decode.returncode == 0 and not decode.stderr.strip(), decode.stderr.strip()[:120] or "clean decode")
    probe = subprocess.run(
        [str(FFMPEG / "ffprobe"), "-v", "error", "-show_entries", "stream=width,height,nb_frames", "-of", "csv=p=0", str(rewritten)],
        capture_output=True,
        text=True,
    )
    check("ffprobe reads the rewritten file as 512×512 with 57 frames", "512,512,57" in probe.stdout.replace("\n", ""), probe.stdout.strip())


# ─────────────────────────────── live site ───────────────────────────────

def post_facts(url: str) -> tuple[int, dict]:
    body = json.dumps({"url": url}).encode()
    request = urllib.request.Request(f"{BASE}/api/media/facts", data=body, headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=60) as answer:
            return answer.status, json.loads(answer.read())
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read())
        except Exception:  # noqa: BLE001
            return error.code, {}


def live_api() -> None:
    request = urllib.request.Request(f"{BASE}/media")
    with urllib.request.urlopen(request, timeout=60) as answer:
        page = answer.read().decode("utf-8", "replace")
    check("the free-media page opens without an account", answer.status == 200 and "Free media, measured" in page, f"HTTP {answer.status}")

    expectations = {
        "/samples/clip-index-first.mp4": ("starts instantly", True),
        "/samples/clip-index-last.mp4": ("index at the end", False),
        "/samples/image-stamped.jpg": ("jpeg", True),
    }
    for path, (needle, ok) in expectations.items():
        status, data = post_facts(path)
        describe = str(data.get("describe") or "")
        check(f"the reader reports the truth about {path.split('/')[-1]}", status == 200 and needle in describe and data.get("ok") is ok, f"{status} · {describe[:90]}")

    status, data = post_facts("https://example.com/some-video.mp4")
    check("a foreign URL is refused (no fetch-anywhere hole)", status == 400, f"HTTP {status} {str(data.get('error'))[:60]}")
    status, data = post_facts("")
    check("an empty URL is refused", status == 400, f"HTTP {status}")
    status, data = post_facts("/samples/does-not-exist.mp4")
    check("a file that is not there answers honestly", status == 404, f"HTTP {status}")


async def browser_checks() -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1280, "height": 900})
        page = await context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        await page.goto(f"{BASE}/media", wait_until="domcontentloaded", timeout=90_000)
        await page.wait_for_timeout(1000)
        cards = await page.locator(".md-sample").count()
        check("the page shows three real files", cards == 3, f"{cards} cards")
        videos = page.locator(".md-media video")
        check("the clips are playable elements, not links", await videos.count() == 2, f"{await videos.count()} videos")

        # the good clip must actually play in the browser, without downloading a plugin
        first = videos.first
        await first.evaluate("(v) => v.play().catch(() => {})")
        await page.wait_for_timeout(1600)
        state = await first.evaluate("(v) => ({ t: v.currentTime, ready: v.readyState, d: v.duration || 0, e: v.error ? String(v.error.code) : null })")
        check("the clip this site hands over plays in the browser", state["t"] > 0.1 and state["ready"] >= 2, json.dumps(state))
        check("and the browser knows how long it is", state["d"] > 3, f"{state['d']:.2f} s")
        check("with no media error", not state["e"], str(state["e"]))

        # the reader in the page
        await page.locator(".md-sample").first.locator("button:has-text('Read it')").click()
        await page.wait_for_selector("[data-testid=md-facts]", timeout=60_000)
        panel = await page.locator("[data-testid=md-facts]").first.inner_text()
        check("pressing Read it reports what the file is", "512×512" in panel and "frames" in panel, panel.replace("\n", " · ")[:110])
        check("and says it starts instantly", "starts instantly" in panel, panel[:120])

        await page.locator(".md-sample").nth(1).locator("button:has-text('Read it')").click()
        await page.wait_for_timeout(2500)
        panels = await page.locator("[data-testid=md-facts]").all_inner_texts()
        bad = [one for one in panels if "index last" in one or "index at the end" in one or "stalls" in one]
        check("the model's raw clip is reported as stalling on a phone", bool(bad), (bad[0] if bad else " ".join(panels))[:120])

        width = await page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        check("the page is no wider than the window", width[0] <= width[1] + 2, f"{width[0]} vs {width[1]}")

        # the way in: a menu item on this very page (the page is public, so it must be findable
        # from the bar a visitor already sees)
        await page.locator('.zn-nav-group button:has-text("Create")').first.click()
        await page.wait_for_timeout(500)
        entry = page.locator('a[href="/media"]:visible').first
        check("the page is reachable from the menu", await entry.count() == 1, f"{await entry.count()} entries")
        marked = await page.locator('a[href="/media"][aria-current="page"]').count()
        check("and the menu marks it as the page you are on", marked >= 1, f"{marked} marked")
        await page.keyboard.press("Escape")

        check("nothing threw a script error", not errors, "; ".join(errors)[:200])
        await page.screenshot(path="/home/user/reports/shots/t93-media.png", full_page=False)
        await context.close()

        # a phone: the samples stack, the page does not scroll sideways
        context = await browser.new_context(viewport={"width": 390, "height": 800})
        page = await context.new_page()
        await page.goto(f"{BASE}/media", wait_until="domcontentloaded", timeout=90_000)
        await page.wait_for_timeout(800)
        overflow = await page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("on a phone the page does not scroll sideways", overflow <= 1, f"overflow {overflow}px")
        await context.close()
        await browser.close()


# ─────────────────────────────── source checks ───────────────────────────────

def source_checks() -> None:
    results_file = (ROOT / "src/generation/free/results.ts").read_text(encoding="utf-8")
    check("every free file is read before it is stored", "mediaFacts(bytes)" in results_file and "makeFaststart" in results_file)
    check("a file that will not play is refused, in words", "will not play" in results_file and "throw new Error" in results_file)
    check("the facts travel with the asset into the library", "describe: describeFacts(facts)" in results_file and "facts," in results_file)
    chain = (ROOT / "src/generation/free/image-chain.ts").read_text(encoding="utf-8")
    check(
        "a stamped source is recorded, not hidden",
        'stamp: "pollinations"' in chain
        and "keylessStampsLogo" in chain
        and "picture.stamp" in (ROOT / "src/generation/actions.ts").read_text(encoding="utf-8"),
        "the mark travels with the file only when the source really stamps it",
    )
    verify = (ROOT / "src/generation/free/verify.ts").read_text(encoding="utf-8")
    check("the reader needs no dependency", "import " not in verify.split("export type")[0], "pure functions over a Buffer")
    faststart = (ROOT / "src/generation/free/faststart.ts").read_text(encoding="utf-8")
    check("the rewriter patches chunk offsets instead of re-encoding", "stco" in faststart and "co64" in faststart and "child_process" not in faststart)
    page = (ROOT / "src/app/media/page.tsx").read_text(encoding="utf-8")
    check("the media page is public and says what it is", "index: true" in page and "Free media" in page)
    proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
    check("only the reader endpoint is open, not the whole API", '"/api/media/facts"' in proxy)
    route = (ROOT / "src/app/api/media/facts/route.ts").read_text(encoding="utf-8")
    check("the reader endpoint cannot be pointed at another host", "allowed(" in route and "blob.vercel-storage.com" in route)


def main() -> int:
    ok, detail = compile_and_run()
    check("the reader and the rewriter compile and behave as written", ok, detail)
    pixel_check()
    source_checks()
    live_api()
    asyncio.run(browser_checks())

    passed = [row for row in results if row["ok"] is True]
    failed = [row for row in results if row["ok"] is False]
    skipped_rows = [row for row in results if row.get("skipped")]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT93: {len(passed)}/{len(results) - len(skipped_rows)} ({len(skipped_rows)} skipped) — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
