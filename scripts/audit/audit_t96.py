#!/usr/bin/env python3
"""T96 audit — a clip, from four free sources instead of one, and an honest wall when all are dry.

The complaint: "the GPU is spent, so I get no video". What the code does now, and what the live site
shows, is what this checks:

1. The chain, compiled and run against a stubbed world (no network, no keys): which source is tried,
   in which order, what it says when it answers, and what it says when every one of them refuses.
2. The wall: the reset time is readable, the door to a real MP4 without a GPU is a button in the
   result, and the studio link arrives with the prompt already in it.
3. The live site: the quota endpoint answers with a time, /studio?clip= fills the box and opens on
   the video surface, and nothing throws.

Run: python3 scripts/audit/audit_t96.py [base-url]
"""

import asyncio
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
REPORT = "/home/user/reports/t96-audit.json"
ROOT = Path("/home/user/open-higgsfield")
ACCOUNT = {"email": "t95bonus1793153993950@example.com", "password": "T95-Audit-Passw0rd!"}

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


NODE = r"""
const fs = require("node:fs");

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

const strip = (file) => fs.readFileSync(file, "utf8")
  .split("\n")
  .filter((line) => {
    const t = line.trim();
    if (t === '"use strict";') return false;
    if (t.startsWith("Object.defineProperty(exports")) return false;
    if (t.startsWith("exports.")) return false;
    if (/^const \w+_1 = require\(/.test(t)) return false;
    return true;
  })
  .join("\n");

const chainSource = fs.readFileSync(process.argv[3], "utf8");
const chainCode = strip(process.argv[2]);

say(chainSource.indexOf("const ltx = async") < chainSource.indexOf("const wan = async"), "LTX is tried before Wan");
say(chainSource.indexOf("const wan = async") < chainSource.indexOf("const cogvideo = async"), "and CogVideoX after both");
say(chainSource.includes('input.sound ? [ltx2, ltx, wan, cogvideo]'), "a request with sound starts at the model that makes sound");
say(chainSource.includes("freeWanDimensions"), "the sizes come from the site's own catalogue, not from guesses");

const makeChain = (world) => {
  const factory = new Function(
    "free_1", "cogvideo_1", "gradio_1", "hf_video_1", "hf_sound_1", "hf_wan_1",
    chainCode + "\nreturn { clipWithFallbacks, VideoBudgetSpent, isVideoBudgetSpent };",
  );
  return factory(
    { freeWanDimensions: () => ({ width: 512, height: 288 }) },
    { generateCogVideoNow: world.cogvideo ?? (async () => { throw new Error("ZeroGPU quota exceeded"); }) },
    { isGpuQuotaFailure: world.isQuota ?? ((error) => /zerogpu quota|gpu quota|runs limit|quota exceeded/i.test(String(error && error.message || error))) },
    { generateFreeVideoNow: world.ltx ?? (async () => { throw new Error("ZeroGPU quota exceeded"); }) },
    {
      generateLtx2VideoNow: world.ltx2 ?? (async () => { throw new Error("ZeroGPU quota exceeded"); }),
      soundAspect: () => "16:9",
    },
    { generateWanVideoNow: world.wan ?? (async () => { throw new Error("ZeroGPU quota exceeded"); }) },
  );
};

const ok = (bytes) => Buffer.from(bytes || "MP4");
const input = { prompt: "a calm sea", ratio: "16:9" };

(async () => {
  /* every source dry: the wall is raised, with a reason from each one */
  const dry = makeChain({});
  let caught = null;
  try { await dry.clipWithFallbacks(input); } catch (error) { caught = error; }
  say(Boolean(caught) && dry.isVideoBudgetSpent(caught), "when every free source is dry, the tool knows it is a budget wall");
  say(caught && caught.trail.length === 3, "and it carries a reason from all three", caught && JSON.stringify(caught.trail));
  say(caught && caught.trail.every((row) => /GPU minutes/.test(row.why)), "each reason says the account's minutes are gone");

  /* the first one that works wins, and the rest are not spent */
  let wanCalls = 0, cogCalls = 0;
  const ltxWins = await makeChain({
    ltx: async () => ok("LTX"),
    wan: async () => { wanCalls += 1; return ok(); },
    cogvideo: async () => { cogCalls += 1; return ok(); },
  }).clipWithFallbacks(input);
  say(ltxWins.provider === "ltx" && wanCalls === 0 && cogCalls === 0, "the first source that answers is used, alone", ltxWins.provider);
  say(/LTX-Video/.test(ltxWins.note), "and the person is told which model drew it", ltxWins.note);

  /* LTX dry, Wan answers */
  const wanWins = await makeChain({ wan: async () => ok("WAN") }).clipWithFallbacks(input);
  say(wanWins.provider === "wan" && wanWins.trail.length === 1, "a second source is a real second chance", JSON.stringify(wanWins.trail));
  say(/Wan 2\.2/.test(wanWins.note), "with its own name in the receipt");

  /* only CogVideoX answers */
  const cogWins = await makeChain({ cogvideo: async () => ok("COG") }).clipWithFallbacks(input);
  say(cogWins.provider === "cogvideo" && cogWins.trail.length === 2, "and a third model behind a third space", cogWins.provider);

  /* sound goes to the sound model first */
  let ltxCalls = 0;
  const sound = await makeChain({
    ltx2: async () => ok("SOUND"),
    ltx: async () => { ltxCalls += 1; return ok(); },
  }).clipWithFallbacks({ ...input, sound: true });
  say(sound.provider === "ltx2" && ltxCalls === 0, "a clip with sound starts at LTX-2", sound.provider);
  say(/soundtrack/.test(sound.note), "and says the soundtrack came with it");

  /* a real failure is not disguised as a budget wall */
  let threw = false;
  try {
    await makeChain({
      ltx: async () => { throw new Error("the space returned no video"); },
      isQuota: () => false,
    }).clipWithFallbacks(input);
  } catch (error) {
    threw = !makeChain({}).isVideoBudgetSpent(error);
  }
  say(threw, "a broken answer is raised, not turned into 'the GPU is spent'");

  console.log(`TOTAL ${pass} ${fail}`);
})();
"""


def compile_and_run() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as tmp:
        proc = subprocess.run(
            [
                str(ROOT / "node_modules/.bin/tsc"),
                str(ROOT / "src/generation/free/video-chain.ts"),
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
                "--esModuleInterop",
                "--skipLibCheck",
            ],
            capture_output=True,
            text=True,
            timeout=240,
            cwd=str(ROOT),
        )
        if proc.returncode != 0:
            return False, (proc.stdout + proc.stderr)[:400]
        Path(tmp, "run.cjs").write_text(NODE, encoding="utf-8")
        run = subprocess.run(
            [
                "node",
                str(Path(tmp, "run.cjs")),
                str(Path(tmp, "free/video-chain.js")),
                str(ROOT / "src/generation/free/video-chain.ts"),
            ],
            capture_output=True,
            text=True,
            timeout=120,
        )
        for line in run.stdout.splitlines():
            if line.startswith(("PASS ", "FAIL ")):
                check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[-1].rstrip("]") if "  [" in line else "")
        tail = run.stdout.strip().splitlines()[-1] if run.stdout.strip() else ""
        return run.returncode == 0, tail + ("" if run.returncode == 0 else run.stderr[-400:])


def code_checks() -> None:
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    quota = (ROOT / "src/generation/free/gpu-quota.ts").read_text(encoding="utf-8")
    app = (ROOT / "src/openhiggsfield/openhiggsfield-app.tsx").read_text(encoding="utf-8")
    client = (ROOT / "src/app-shell/agent-client.tsx").read_text(encoding="utf-8")
    route = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
    cog = (ROOT / "src/generation/free/cogvideo.ts").read_text(encoding="utf-8")

    check("the chat's video tool uses the chain, not one space", "clipWithFallbacks(" in tools)
    check("a spent budget is answered with a time, not a shrug", "readGpuQuota" in tools and "whenBack(" in tools)
    check("the reset time is read from Hugging Face's own quota endpoint", "zero-gpu/quota" in quota)
    check("the quota read can never break a generation", "catch {" in quota and "return cache.body" in quota)
    check("the door to a GPU-free clip is a button in the result", 'label: "Make a clip without the GPU"' in tools)
    check("the button carries the prompt, so nothing has to be retyped", "/studio?clip=" in tools and "encodeURIComponent" in tools)
    check("the model is told not to invent an address", "invented address" in tools and "dead link" in route)
    check("the chat renders tool links as anchors", "<a key={link.url} href={link.url}" in client)
    check("the studio reads ?clip= and fills the video box", "get(\"clip\")" in app and "useVideoPrompt.getState().setText" in app)
    check("the GPU-free button appears before a failure, not after", "useGpuQuota()" in app and "gpuSpent" in app)
    check("CogVideoX is a third model behind its own space", "cogvideox" in cog.lower() and "runGradio" in cog)


def cookies() -> list[dict]:
    body = json.dumps(ACCOUNT).encode()
    request = urllib.request.Request(
        f"{BASE}/api/auth/login",
        data=body,
        headers={"content-type": "application/json", "user-agent": "Mozilla/5.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as answer:
        jar = []
        for line in answer.headers.get_all("set-cookie") or []:
            name, value = line.split(";")[0].split("=", 1)
            jar.append({"name": name, "value": value, "domain": BASE.split("//")[1], "path": "/"})
    return jar


def live_quota(jar: list[dict]) -> None:
    header = "; ".join(f"{cookie['name']}={cookie['value']}" for cookie in jar)
    request = urllib.request.Request(f"{BASE}/api/gpu-quota", headers={"cookie": header, "user-agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=60) as answer:
        quota = json.loads(answer.read().decode())
    check("the live site can say how much GPU is left", quota.get("ok") is True, json.dumps(quota)[:160])
    check("and when it comes back", bool(quota.get("resetsAt")), str(quota.get("resetsAt")))


async def browser_checks(jar: list[dict]) -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1280, "height": 900})
        await context.add_cookies(jar)
        page = await context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.goto(f"{BASE}/studio?clip=a%20calm%20sea%20at%20sunset%20over%20Morocco", wait_until="domcontentloaded", timeout=90_000)
        await page.wait_for_timeout(2500)
        box = page.locator("textarea.ohf-prompt").first
        text = (await box.input_value()).strip() if await page.locator("textarea.ohf-prompt").count() else ""
        check("the studio link arrives with the prompt already in it", text.startswith("a calm sea"), text[:60])
        body = await page.inner_text("body")
        check("and on the video surface, not the image one", "Video" in body)
        width = await page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        check("nothing scrolls sideways", width[0] <= width[1] + 2, f"{width[0]} vs {width[1]}")
        check("nothing threw a script error", not errors, "; ".join(errors)[:160])
        await page.screenshot(path="/home/user/reports/shots/t96-studio-prefill.png")
        await browser.close()


def main() -> int:
    ok, detail = compile_and_run()
    check("the chain behaves as written", ok, detail)
    code_checks()
    jar = cookies()
    live_quota(jar)
    asyncio.run(browser_checks(jar))

    failed = [row for row in results if row["ok"] is False]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps(
            {"base": BASE, "total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results},
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print(f"\nT96: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
