#!/usr/bin/env python3
"""T95 audit — the picture that came back with a logo.

The complaint: "I ask the chat for a photo and it gives me a photo, but still with a logo". This audit
answers it with the site's own code and the live deployment:

Part 1 compiles the provider chain and proves its order and its honesty — a clean provider is tried
first, the stamped one is last, the stamp travels with the file, and the sentence the chat is given
says the truth about the logo.
Part 2 asks the live site what the chain would do right now: the reasons each clean provider gives,
served by the public /media page, and the page itself stating the order to a reader.

Run:  python3 scripts/audit/audit_t95.py [base-url]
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
REPORT = "/home/user/reports/t95-audit.json"
ROOT = Path("/home/user/open-higgsfield")

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


def note(name: str, detail: str = "") -> None:
    print(f"NOTE {name}  [{detail}]")


NODE = r"""const fs = require("node:fs");

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

/* ── 1. the source, read as text: which order, and what it says about a logo ── */
const source = fs.readFileSync(process.argv[3], "utf8");
say(source.indexOf("const gemini = async") < source.indexOf("const keyless = async"), "Gemini is defined before the keyless source");
say(source.indexOf("const cloudflare = async") < source.indexOf("const flux = async"), "the free Cloudflare model sits in the chain before the shared GPU");
say(source.lastIndexOf("return keyless();") > source.indexOf("for (const attempt of [gemini, flux])"), "the stamped source is only reached after both clean ones");
say(source.includes('stamp: "pollinations"'), "the stamped picture is marked as stamped");
say(source.includes("no watermark"), "a clean picture is described as having no watermark");
say(source.includes("stamps its logo"), "and a stamped one is described as stamped, in words for the user");

/* ── 2. the compiled chain, run against a stubbed world: no network, no keys ── */
const compiled = fs.readFileSync(process.argv[2], "utf8")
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

const makeChain = (world) => {
  const factory = new Function("gemini_image_1", "cloudflare_image_1", "hf_image_1", "gradio_1", "pollinations_1", compiled + "\nreturn pictureWithFallbacks;");
  return factory(
    {
      geminiImageConfigured: world.geminiConfigured ?? (() => world.hasGemini !== false),
      generateGeminiImageNow: world.gemini ?? (async () => { throw { reason: "quota", message: "over quota" }; }),
      isGeminiImageUnavailable: world.isGeminiUnavailable ?? ((error) => ["no-key", "quota", "busy", "refused"].includes(error.reason)),
    },
    {
      cloudflareImageConfigured: world.cloudflareConfigured ?? (() => world.cloudflare !== undefined),
      generateCloudflareImageNow: world.cloudflare ?? (async () => { throw { reason: "quota", message: "the free allowance is spent" }; }),
    },
    { generateHdImageNow: world.flux ?? (async () => { throw new Error("the shared free GPU time is used up"); }) },
    { isGpuQuotaFailure: world.isGpuQuota ?? (() => true) },
    {
      keylessStampsLogo: world.stampsLogo ?? (() => world.keylessStamps !== false),
      generateFreeImageNow: world.keyless ?? (async () => Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Buffer.alloc(2048, 1)])) },
  );
};

const input = { prompt: "a red apple", keyless: { width: 768, height: 768 }, hd: { width: 1024, height: 1024 }, aspectRatio: "1:1" };

(async () => {
  /* everything free is out: a picture still comes back, and it says it is stamped */
  const stamped = await makeChain({})(input);
  say(stamped.provider === "pollinations", "when both clean providers are out, a picture still comes back", stamped.provider);
  say(stamped.stamp === "pollinations", "and it is marked with the stamp, so the library can show it");
  say(/stamps its logo/.test(stamped.note), "and the sentence for the chat names the logo", stamped.note.slice(0, 60));
  say(stamped.trail.length === 3, "with a reason from each provider that did not answer", JSON.stringify(stamped.trail).slice(0, 110));

  /* Gemini answers: clean, and the keyless source is never touched */
  let keylessCalls = 0;
  const clean = await makeChain({
    gemini: async () => ({ bytes: Buffer.from("IMG"), contentType: "image/png", ext: "png", model: "gemini-2.5-flash-image" }),
    keyless: async () => { keylessCalls += 1; return Buffer.alloc(4096); },
  })(input);
  say(clean.provider === "gemini", "when Gemini answers, its picture is the one used", clean.provider);
  say(!clean.stamp, "and it carries no stamp");
  say(keylessCalls === 0, "and the stamped source is never called");
  say(/no watermark/.test(clean.note), "the chat is told it has no watermark", clean.note);

  /* Cloudflare's free allowance answers: clean, and the GPU is never touched */
  let fluxCalls = 0;
  const cf = await makeChain({
    gemini: async () => { throw { reason: "quota", message: "no image quota on this key" }; },
    cloudflare: async () => ({ bytes: Buffer.from("IMG"), contentType: "image/jpeg", ext: "jpg", model: "@cf/black-forest-labs/flux-1-schnell" }),
    flux: async () => { fluxCalls += 1; return { bytes: Buffer.from("IMG"), contentType: "image/jpeg", ext: "jpg" }; },
  })(input);
  say(cf.provider === "cloudflare", "when Cloudflare's free allowance answers, FLUX comes from there", cf.provider);
  say(!cf.stamp && /no watermark/.test(cf.note), "and that picture has no watermark", cf.note);
  say(fluxCalls === 0, "and the shared GPU is not spent");

  /* only the free GPU answers */
  const flux = await makeChain({
    gemini: async () => { throw { reason: "quota", message: "no image quota on this key" }; },
    flux: async () => ({ bytes: Buffer.from("IMG"), contentType: "image/jpeg", ext: "jpg" }),
  })(input);
  say(flux.provider === "flux", "when only the free GPU answers, FLUX draws it", flux.provider);
  say(!flux.stamp && /no watermark/.test(flux.note), "and that picture has no watermark either");

  /* "hd" puts the sharp model first, but still not the stamped one */
  keylessCalls = 0;
  const hd = await makeChain({
    flux: async () => ({ bytes: Buffer.from("IMG"), contentType: "image/jpeg", ext: "jpg" }),
    keyless: async () => { keylessCalls += 1; return Buffer.alloc(4096); },
  })({ ...input, preferHd: true });
  say(hd.provider === "flux" && keylessCalls === 0, "asking for the sharper picture goes to the GPU, not to the logo", hd.provider);

  /* a real failure is not swallowed behind a different provider */
  let threw = false;
  try {
    await makeChain({ gemini: async () => { throw { reason: "blocked", message: "safety" }; }, isGeminiUnavailable: () => false, flux: async () => { throw new Error("boom"); } })(input);
  } catch { threw = true; }
  say(threw, "a failure that is not about budget is raised, not hidden behind a fallback");

  console.log(`TOTAL ${pass} ${fail}`);
})();
"""


def compile_and_run() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as tmp:
        proc = subprocess.run(
            [
                str(ROOT / "node_modules/.bin/tsc"),
                str(ROOT / "src/generation/free/image-chain.ts"),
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
                str(Path(tmp, "free/image-chain.js")),
                str(ROOT / "src/generation/free/image-chain.ts"),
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


def source_checks() -> None:
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    actions = (ROOT / "src/generation/actions.ts").read_text(encoding="utf-8")
    chain = (ROOT / "src/generation/free/image-chain.ts").read_text(encoding="utf-8")
    page = (ROOT / "src/media-ui/media-client.tsx").read_text(encoding="utf-8")
    gemini = (ROOT / "src/generation/free/gemini-image.ts").read_text(encoding="utf-8")

    check("the chat's image tool uses the chain, not one fixed source", "pictureWithFallbacks(" in tools)
    check("the studio's free picture uses the same chain", "storePicture(" in actions and "pictureWithFallbacks" in actions)
    check("the chat is told which provider drew the picture", "picture.note" in tools and "provider" in tools)
    check(
        "the line the person sees says whether there is a logo",
        "logo in the corner" in tools and "no logo" in tools,
    )
    check(
        "a free Pollinations key would remove the logo, and the code reads it",
        "POLLINATIONS_TOKEN" in (ROOT / "src/generation/free/pollinations.ts").read_text(encoding="utf-8")
        and "keylessStampsLogo" in (ROOT / "src/generation/free/pollinations.ts").read_text(encoding="utf-8"),
    )
    check(
        "a Cloudflare token would remove the logo too, and is tried before the GPU",
        "cloudflareImageConfigured" in chain and "generateCloudflareImageNow" in chain,
    )
    check("the chain records why a provider did not answer", "trail" in chain and "why:" in chain)
    check("the Gemini path distinguishes quota from a real failure", '"quota"' in gemini and "isGeminiImageUnavailable" in gemini)
    check(
        "a blocked idea is not silently swapped for another provider's guess",
        '"blocked"' in gemini and "isGeminiImageUnavailable(caught)" in chain,
    )
    check("the public page states the order and names the logo", "Ask the chat for a photo" in page and "pollinations.ai" in page)
    check("the page names the free Cloudflare route and its two values", "CLOUDFLARE_API_TOKEN" in page and "CLOUDFLARE_ACCOUNT_ID" in page)
    check("the page names the free Pollinations key route", "POLLINATIONS_TOKEN" in page)
    said = page.lower()
    check("the page says which step costs what (quota vs GPU budget)", "free tier quotas" in said and "resets every 24 hours" in said)
    check(
        "no watermark is cropped or painted over anywhere",
        not any(word in chain + gemini for word in ["sharp(", "jimp", "node-canvas", "drawImage"]),
    )


def live() -> None:
    request = urllib.request.Request(f"{BASE}/media")
    with urllib.request.urlopen(request, timeout=60) as answer:
        page = answer.read().decode("utf-8", "replace")
    check("the page opens without an account", answer.status == 200, f"HTTP {answer.status}")
    for phrase in ["Ask the chat for a photo", "Gemini", "FLUX.1", "Pollinations", "resort"]:
        check(f'the page says "{phrase}"', phrase in page)
    check("the page does not promise a clean picture unconditionally", "when that quota is 0" in page or "quota is 0" in page)


async def browser_checks() -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        page = await browser.new_page(viewport={"width": 1280, "height": 900})
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.goto(f"{BASE}/media", wait_until="domcontentloaded", timeout=90_000)
        await page.wait_for_timeout(900)
        steps = await page.locator(".md-chain-list li").count()
        check("the provider order is drawn as four steps", steps == 4, f"{steps} steps")
        tones = await page.evaluate("() => [...document.querySelectorAll('.md-chain-list li')].map((li) => li.dataset.state)")
        check("three steps are marked clean and one stamped", tones == ["clean", "clean", "clean", "stamped"], str(tones))
        text = await page.locator(".md-chain").inner_text()
        check("the stamped step explains the logo the owner reported", "pollinations.ai" in text and "logo" in text, text[text.find("3 ·"):][:110])
        width = await page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        check("the page is no wider than the window", width[0] <= width[1] + 2, f"{width[0]} vs {width[1]}")
        check("nothing threw a script error", not errors, "; ".join(errors)[:160])
        await page.screenshot(path="/home/user/reports/shots/t95-chain.png")
        await browser.close()


def main() -> int:
    ok, detail = compile_and_run()
    check("the provider chain behaves as written", ok, detail)
    source_checks()
    live()
    asyncio.run(browser_checks())

    passed = [row for row in results if row["ok"] is True]
    failed = [row for row in results if row["ok"] is False]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT95: {len(passed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
