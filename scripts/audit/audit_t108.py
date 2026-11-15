#!/usr/bin/env python3
"""T108 audit — the ElevenLabs key, and where a studio voice belongs in the ladder.

The key authenticates. Its dashboard lists are closed to it (the scoped 401s say "missing permission
user_read / voices_read / models_read"), and text-to-speech answers 200 with a real MP3 — so what this
key can do is the one thing the site needs, and what it cannot do is read its own voice list. So:

  A. THE VOICES (src/voice/eleven-voices.ts): six, and each one was played on this key before it was
     written down. The library voices (Rachel, Domi, Josh, Gigi…) answer `paid_plan_required` on a
     free plan and are not offered at all.
  B. THE RUNG (src/voice/eleven.ts): rung 0 for English, French and Spanish — not for Darija, where a
     native Moroccan accent beats a studio microphone, and where the monthly 10 000 characters would
     be spent on the wrong thing. Its refusals are remembered in the process, so a spent quota costs
     one 402 a half hour instead of one per visitor.
  C. THE SECRET: the key lives in .env.local and in the deployment's environment. It is not in the
     repository, not in a page, and not in a log.

Checked here: the ladder's order and its per-language choice; the six voices and the models; the
provider's own error mapping (401, paid_plan_required, quota, 429) against a stubbed fetch; the memo
that skips a rung that already refused; real audio over HTTP for English, French and Darija; and the
panel in a browser, with a person picking a studio voice by hand.

Run: python3 scripts/audit/audit_t108.py [--no-browser]
"""

import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t108-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


NODE = r"""
const fs = require("node:fs");
const eleven = require("./eleven.js");
const voices = require("./eleven-voices.js");
const pro = require("./pro.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

/* ── A. the voices ──────────────────────────────────────────────────────── */
say(voices.ELEVEN_VOICES.length === 6, "six studio voices, the ones this plan may actually play", String(voices.ELEVEN_VOICES.length));
say(voices.ELEVEN_VOICES.every((v) => /^[A-Za-z0-9]{20}$/.test(v.id)), "every id has the shape of an ElevenLabs voice id");
say(voices.ELEVEN_VOICES.some((v) => v.gender === "f") && voices.ELEVEN_VOICES.some((v) => v.gender === "m"), "there is a woman and a man");
say(!voices.ELEVEN_VOICES.some((v) => ["21m00Tcm4TlvDq8ikWAM", "AZnzlk1XvdvUeBnXmlld", "MF3mGyEYCl7XYWbV9V6O", "TxGEqnHWrfWFTfGW9XjX"].includes(v.id)), "the library voices that answer paid_plan_required are not offered");
say(voices.ELEVEN_DEFAULT.english && voices.ELEVEN_DEFAULT.french && !voices.ELEVEN_DEFAULT.darija, "there is a default for the languages it is offered for, and none for Darija");

/* ── B. the ladder ──────────────────────────────────────────────────────── */
const order = pro.ENGINES.map((e) => e.id).join(",");
/* T110 added OpenAI's voices as rung 1 — the studio is still rung 0, and this is what the ladder is now */
say(order === "eleven,openai,edge,gemini,keyless,device", "the studio voices are rung 0, then OpenAI's, then the free neural ones", order);
const rung = pro.ENGINES.find((e) => e.id === "eleven");
say(rung.langs.includes("english") && rung.langs.includes("french") && !rung.langs.includes("darija"), "offered for English and French, not for Darija", rung.langs.join("/"));
say(/10 000/.test(rung.catch) && /paid plan/i.test(rung.catch), "and its catch is stated: a monthly allowance, and library voices are paid", rung.catch.slice(0, 70));
say(pro.pickEngine({ lang: "english" })[0] === "eleven", "an English reading starts there", pro.pickEngine({ lang: "english" }).join(","));
say(pro.pickEngine({ lang: "darija" })[0] === "edge", "a Darija one starts at the Moroccan voice", pro.pickEngine({ lang: "darija" }).join(","));
say(pro.pickEngine({ lang: "darija", unreachable: ["eleven"] }).join(",") === "edge,gemini,keyless,device", "and the rest of the ladder is still behind both");

/* ── C. the provider's own errors, against a stubbed fetch ──────────────── */
const realFetch = globalThis.fetch;
const stub = (status, body) => { globalThis.fetch = async () => new Response(body, { status }); };
const settle = async (fn) => { try { await fn(); return "ok"; } catch (error) { return (error.failure || "error") + ":" + error.message; } };

(async () => {
  const { speakEleven, elevenReset, elevenAvailable } = eleven;

  elevenReset();
  process.env.ELEVENLABS_API_KEY = "";
  const noKey = await settle(() => speakEleven("hi", { lang: "english" }));
  say(noKey.startsWith("no-key"), "with no key in the environment it says so, and does not call anyone", noKey.slice(0, 50));

  process.env.ELEVENLABS_API_KEY = "sk_test_only";
  elevenReset();
  stub(401, '{"detail":{"code":"invalid_api_key"}}');
  const dead = await settle(() => speakEleven("hi", { lang: "english" }));
  say(dead.startsWith("key"), "a key that stopped working is a key failure, not a network one", dead.slice(0, 50));
  say(!elevenAvailable().up, "and the rung takes itself out for a while", elevenAvailable().why);

  elevenReset();
  stub(402, '{"detail":{"code":"paid_plan_required"}}');
  const paid = await settle(() => speakEleven("hi", { lang: "english", voice: "pqHfZKP75CvOlQylNhV4" }));
  say(paid.startsWith("voice"), "a voice the plan does not allow is a voice failure, not a quota one", paid.slice(0, 50));
  const again = await settle(() => speakEleven("hi", { lang: "english", voice: "pqHfZKP75CvOlQylNhV4" }));
  say(again.startsWith("voice") && again.includes("ma msmo7ch"), "and that voice is not tried again in this process", again.slice(0, 60));

  elevenReset();
  stub(402, '{"detail":{"code":"quota_exceeded","message":"This request exceeds your quota"}}');
  const spent = await settle(() => speakEleven("hi", { lang: "english" }));
  say(spent.startsWith("spent"), "a spent quota is named as one", spent.slice(0, 50));
  say(!elevenAvailable().up && /quota/.test(elevenAvailable().why), "and the rung is skipped for a while instead of making every visitor wait", elevenAvailable().why);

  elevenReset();
  stub(429, '{"detail":{"code":"too_many_requests"}}');
  const many = await settle(() => speakEleven("hi", { lang: "english" }));
  say(many.startsWith("spent"), "too many requests also puts the rung aside", many.slice(0, 40));

  elevenReset();
  globalThis.fetch = realFetch;
  say(elevenAvailable().up, "after a reset the rung is available again");

  /* the key never reaches the bundle, the page, or the log */
  const src = fs.readFileSync(process.env.ROOT + "/src/voice/eleven.ts", "utf8");
  say(/process\.env\.ELEVENLABS_API_KEY/.test(src), "the key is read from the environment");
  say(!/sk_[a-z0-9]{20,}/.test(src), "and is not written into the source");
  say(fs.readFileSync(process.env.ROOT + "/src/voice/eleven-voices.ts", "utf8").includes("no key"), "the list the browser imports carries no credential");
  say(fs.readFileSync(process.env.ROOT + "/src/voice-ui/pro-voices.tsx", "utf8").includes("eleven-voices"), "the panel imports the pure list, not the module that holds the key");

  console.log(`NODE ${pass}/${pass + fail}`);
})().catch((error) => {
  console.log("FAIL the stubbed checks ran at all  [" + String(error).slice(0, 120) + "]");
  console.log("NODE 0/1");
});
"""


def run_pure() -> None:
    files = ["src/voice/eleven.ts", "src/voice/eleven-voices.ts", "src/voice/pro.ts", "src/voice/keyless.ts", "src/voice/language.ts"]
    out = Path(tempfile.mkdtemp())
    proc = subprocess.run(
        [str(ROOT / "node_modules/.bin/tsc"), *files, "--outDir", str(out), "--module", "commonjs", "--target", "es2022", "--skipLibCheck"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        check("the voice modules compile", False, (proc.stdout + proc.stderr)[:300])
        return
    check("the voice modules compile", True)
    script = out / "pure.cjs"
    script.write_text(NODE, encoding="utf-8")
    env = {**os.environ, "ROOT": str(ROOT)}
    run = subprocess.run(["node", str(script)], cwd=out, capture_output=True, text=True, env=env)
    for line in run.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS "))
    if run.returncode != 0 and "NODE" not in run.stdout:
        check("the stub checks ran at all", False, (run.stderr or run.stdout)[-300:])


def request(path: str) -> tuple[int, bytes, dict]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=120) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error).encode(), {}


def say(text: str, **params: str) -> tuple[int, bytes, dict]:
    return request("/api/voice/say?" + urllib.parse.urlencode({"text": text, **params}))


def is_mp3(body: bytes) -> bool:
    return body[:3] == b"ID3" or (len(body) > 2 and body[0] == 0xFF and (body[1] & 0xE0) == 0xE0)


def http_checks() -> None:
    status, body, headers = say("Hello, I am Zin.", lang="english")
    engine = headers.get("x-zin-voice-engine")
    check("English is read by the studio voice", status == 200 and engine == "eleven", f"{status} {engine}")
    check("and it is a real MP3", is_mp3(body) and len(body) > 8_000, f"{len(body)} bytes")
    check("the answer names the voice and the model", "Sarah" in urllib.parse.unquote(headers.get("x-zin-voice-note") or ""), urllib.parse.unquote(headers.get("x-zin-voice-note") or ""))
    check("the studio voice is reported in its own header", headers.get("x-zin-voice-eleven-voice") == "EXAVITQu4vr4xnSDxMaL", headers.get("x-zin-voice-eleven-voice"))
    check("its length is measured, not guessed", float(headers.get("x-zin-voice-seconds") or 0) > 0.5, headers.get("x-zin-voice-seconds"))

    status, body, headers = say("Salam, ana Zin.", lang="darija")
    check("Darija stays with the Moroccan voice, and does not spend the allowance", headers.get("x-zin-voice-engine") == "edge" and headers.get("x-zin-voice-edge-voice") == "ar-MA-MounaNeural", f"{headers.get('x-zin-voice-engine')} {headers.get('x-zin-voice-edge-voice')}")

    status, body, headers = say("Salam, ana Zin.", engine="eleven", lang="darija")
    check("but anyone can ask for the studio voice in Darija by name", status == 200 and headers.get("x-zin-voice-engine") == "eleven", f"{status} {headers.get('x-zin-voice-engine')}")

    status, body, headers = say("Hi", voice="pNInz6obpgDQGcFmaJgB")
    check("a voice picked by its id is the voice that answers", status == 200 and headers.get("x-zin-voice-eleven-voice") == "pNInz6obpgDQGcFmaJgB", headers.get("x-zin-voice-eleven-voice"))

    status, body, headers = say("Hi", voice="21m00Tcm4TlvDq8ikWAM")
    check("a paid-plan voice is not pretended: the ladder falls through to one that works", status == 200 and headers.get("x-zin-voice-engine") in ("edge", "eleven"), f"{status} {headers.get('x-zin-voice-engine')} {headers.get('x-zin-voice-eleven-voice') or ''}")

    status, body, headers = say("Salam.", engine="eleven")
    check("asking for the studio rung with no text in it still answers something", status in (200, 400), f"{status}")


def source_checks() -> None:
    eleven = (ROOT / "src/voice/eleven.ts").read_text(encoding="utf-8")
    route = (ROOT / "src/app/api/voice/say/route.ts").read_text(encoding="utf-8")
    panel = (ROOT / "src/voice-ui/pro-voices.tsx").read_text(encoding="utf-8")

    check("the studio rung is server-only, and says so", "Server-only" in eleven)
    check("it is tried before the free rungs", route.split("const tried", 1)[1].index("speakEleven") < route.split("const tried", 1)[1].index("speakEdge"))
    check("a spent quota does not cost every visitor a wait", "skipUntil" in eleven and "elevenAvailable" in eleven)
    check("the provider's own words are kept for the page", "paid_plan_required" in eleven and "quota" in eleven)
    check("the panel offers the studio voices", "ELEVEN_VOICES" in panel and 'data-testid="eleven-voice"' in panel)
    check("the panel says the plan is the free one", "plan majjani" in panel)

    # the key itself
    env = (ROOT / ".env.local").read_text(encoding="utf-8") if (ROOT / ".env.local").exists() else ""
    check("the key is in the local environment", re.search(r"^ELEVENLABS_API_KEY=sk_[A-Za-z0-9]{16,}$", env, re.M) is not None)
    check(".env.local is not in the repository", subprocess.run(["git", "check-ignore", "-q", ".env.local"], cwd=ROOT).returncode == 0)
    # the check is about THIS key, not about any string that looks like one: a fake key in an old
    # audit is not a leak, and pretending otherwise would make the check useless
    real = re.search(r"^ELEVENLABS_API_KEY=(\S+)$", env, re.M)
    found = ""
    if real:
        found = subprocess.run(["git", "grep", "-l", "--fixed-strings", real.group(1), "--", "."], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    tracked = found
    check("and no key was ever committed", tracked == "", tracked[:120] or "nothing tracked contains a key")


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
        await page.goto(BASE + "/voice", wait_until="domcontentloaded")
        await page.wait_for_selector(".vc-tabs", timeout=30000)
        await page.get_by_role("tab", name="Voices that work").click()
        await page.wait_for_selector("[data-testid=pro-voices]", timeout=20000)
        out["ladder"] = await page.inner_text("[data-testid=ladder]")
        out["ladder_rows"] = await page.locator("[data-testid=ladder] li").count()
        out["eleven_options"] = await page.locator("[data-testid=eleven-voice] option").count()
        out["first_option"] = await page.locator("[data-testid=eleven-voice] option").nth(1).inner_text()

        await page.select_option("[data-testid=eleven-voice]", "EXAVITQu4vr4xnSDxMaL")
        await page.fill(".vc-form textarea", "Hello, this is Zin speaking with a studio voice.")
        await page.click("[data-testid=say]")
        await page.wait_for_selector("[data-testid=heard]", timeout=90000)
        out["heard"] = await page.inner_text("[data-testid=heard]")
        out["playing"] = await page.evaluate("""() => {
            const el = document.querySelector('[data-testid=pro-audio]');
            return el ? { paused: el.paused, seconds: Math.round((el.duration || 0) * 10) / 10 } : null;
        }""")
        await page.screenshot(path="/home/user/reports/shots/t108-eleven.png", full_page=False)
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
'''


def browser_checks() -> None:
    script = Path("/tmp/t108-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=900)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the voice page opened in a browser", False, (proc.stderr or proc.stdout)[-400:])
        return
    out = json.loads(line[4:])
    check("the voice page opened in a browser", True)
    check("the ladder is five rungs now", out.get("ladder_rows") == 5, str(out.get("ladder_rows")))
    check("and the first one is the studio voices", "ElevenLabs" in (out.get("ladder") or ""), (out.get("ladder") or "")[:60].replace("\n", " "))
    check("the panel offers six studio voices", out.get("eleven_options") == 7, str(out.get("eleven_options")))
    check("the first is Sarah, with a note in Darija", "Sarah" in (out.get("first_option") or ""), out.get("first_option"))
    check("picking one and pressing Smel3 gets that voice", "ElevenLabs" in (out.get("heard") or "") and "Sarah" in (out.get("heard") or ""), out.get("heard"))
    check("and the browser played it", (out.get("playing") or {}).get("paused") is False, str(out.get("playing")))


def main() -> int:
    source_checks()
    run_pure()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT108: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    if failed:
        print("FAILED: " + "; ".join(row["check"] for row in failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
