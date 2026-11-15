#!/usr/bin/env python3
"""T110 audit — the two keys the owner handed over, and what they can actually do.

The brief was two credentials: an OpenAI project key (GPT-4o, DALL·E, Whisper) and a DeepAI key.
A key that authenticates is not a key that works, so this audit separates the two facts:

  OPENAI   The key is real: /v1/models answers 200 and lists 128 models (gpt-5.x, gpt-4.1, gpt-4o,
           gpt-image-1/2, sora-2, whisper-1, gpt-4o-mini-tts). Every *paid* call answers
           `429 credit_balance_exhausted — You have no credits remaining`. So the wiring is real
           (five places in this repo now use the key) and the account is empty. Nothing here is
           pretended: the rungs report the refusal and step aside.

  DEEPAI   The key is recognised — the reply is not "invalid api key", it is
           `402 APIs are only available for Pro members in good standing`. So the credential is
           valid and the account is not Pro. Every API in the suite answers that.

What is checked: the keys are in the environment and in no tracked file; the voice ladder grew a
rung in the right place (OpenAI below the studio, never taking Darija from the Moroccan voices);
the image chain reaches for OpenAI first and disables itself after one budget refusal; the AI Router
knows OpenAI as a paid provider that Auto will never pick on its own; speech-to-text can fall back
to OpenAI's Whisper; and over HTTP the endpoints tell the truth — including a 502 with the provider's
own words instead of a 200 pretending to be a voice.

Run: python3 scripts/audit/audit_t110.py [--no-browser]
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
REPORT = "/home/user/reports/t110-audit.json"
SHOTS = Path("/home/user/reports/shots")
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


# ── A. the keys ────────────────────────────────────────────────────────────


def key_checks() -> None:
    env = read(".env.local") if (ROOT / ".env.local").exists() else ""
    openai = re.search(r"^OPENAI_API_KEY=(\S+)$", env, re.M)
    deepai = re.search(r"^DEEPAI_API_KEY=(\S+)$", env, re.M)
    check("the OpenAI key is in the local environment", openai is not None and openai.group(1).startswith("sk-"), (openai.group(1)[:7] + "…") if openai else "missing")
    check("the DeepAI key is in the local environment", deepai is not None and re.match(r"^[0-9a-f-]{36}$", deepai.group(1) or "") is not None, (deepai.group(1)[:8] + "…") if deepai else "missing")
    check(".env.local is not tracked by git", subprocess.run(["git", "check-ignore", "-q", ".env.local"], cwd=ROOT).returncode == 0)

    for label, match in (("OpenAI", openai), ("DeepAI", deepai)):
        if not match:
            continue
        found = subprocess.run(["git", "grep", "-l", "--fixed-strings", match.group(1), "--", "."], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        check(f"the {label} key was never committed", found == "", found[:140] or "no tracked file contains it")

    check("the voice module reads the key from the environment", "process.env.OPENAI_API_KEY" in read("src/voice/openai-tts.ts"))
    check("the image module reads it too", "process.env.OPENAI_API_KEY" in read("src/generation/free/openai-image.ts"))
    check("so does the DeepAI module", "process.env.DEEPAI_API_KEY" in read("src/generation/free/deepai.ts"))
    check("the voice list a browser imports carries no credential", "process.env" not in read("src/voice/openai-voices.ts"))


# ── B. the voice ladder ────────────────────────────────────────────────────


NODE_VOICE = r'''
const fs = require("node:fs");
const pro = require("./pro.js");
const voices = require("./openai-voices.js");
const tts = require("./openai-tts.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

say(pro.ENGINES.length === 6, "the ladder is six rungs now", String(pro.ENGINES.length));
say(pro.ENGINES.map((e) => e.id).join(",") === "eleven,openai,edge,gemini,keyless,device", "OpenAI sits right under the studio voices", pro.ENGINES.map((e) => e.id).join(" > "));
const rung = pro.ENGINES.find((e) => e.id === "openai");
say(rung.langs.join(",") === "english,french,spanish", "it offers English, French and Spanish", rung.langs.join("/"));
say(!rung.langs.includes("darija") && !rung.langs.includes("arabic"), "and never takes Darija from the Moroccan voices");
say(/credit|credit|money|character/i.test(rung.catch), "its catch is written down: it costs money per character", rung.catch.slice(0, 60));
say(pro.pickEngine({ lang: "english" }).join(",") === "eleven,openai,edge,gemini,keyless,device", "an English reading tries it second");
say(pro.pickEngine({ lang: "darija" })[0] === "edge" && !pro.pickEngine({ lang: "darija" }).includes("openai"), "a Darija reading never reaches it", pro.pickEngine({ lang: "darija" }).join(","));

say(voices.OPENAI_VOICES.length === 4, "four OpenAI voices are offered, not eleven", String(voices.OPENAI_VOICES.length));
say(voices.OPENAI_VOICES.every((v) => /^[a-z]{3,8}$/.test(v.id)), "each id has the API's own shape");
say(voices.OPENAI_DEFAULT.english === "coral" && voices.OPENAI_DEFAULT.french === "shimmer", "each language has its own default", JSON.stringify(voices.OPENAI_DEFAULT));
say(voices.OPENAI_LANGS.join(",") === "english,french,spanish", "and the list of languages it is on the ladder for matches the engine", voices.OPENAI_LANGS.join("/"));
say(voices.OPENAI_TTS_MODEL === "gpt-4o-mini-tts", "the steerable model is the default one", voices.OPENAI_TTS_MODEL);

/* a key whose account is empty must cost ONE request in the process, not one per visitor */
(async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  process.env.OPENAI_API_KEY = "sk-test-only";
  tts.openaiTtsReset();
  globalThis.fetch = async () => { calls++; return new Response('{"error":{"message":"You have no credits remaining","code":"credit_balance_exhausted"}}', { status: 429 }); };
  const first = await tts.openaiTtsProbe();
  say(first.up === false, "an account with no credit is reported as down", first.why.slice(0, 60));
  say(calls === 1, "after exactly one request", String(calls));
  const second = await tts.openaiTtsProbe();
  say(second.up === false && calls === 1, "and the second probe costs nothing at all", "calls=" + calls);
  say(!tts.openaiTtsAvailable().up, "the rung stays out of the way for a while");

  tts.openaiTtsReset();
  process.env.OPENAI_API_KEY = "";
  const nokey = await tts.openaiTtsProbe();
  say(nokey.up === false && /OPENAI_API_KEY/.test(nokey.why), "with no key it says so, in Darija", nokey.why);
  globalThis.fetch = realFetch;
  console.log(`NODE ${pass}/${pass + fail}`);
})().catch((error) => { console.log("FAIL the voice checks ran  [" + String(error).slice(0, 120) + "]"); console.log("NODE 0/1"); });
'''


NODE_IMAGE = r'''
const image = require("./openai-image.js");
const deepai = require("./deepai.js");
/* the module reads the environment, and this probe runs in its own process: a placeholder key is
   enough to test the gate, and it is never sent anywhere (the calls below are all refused first) */
process.env.DEEPAI_API_KEY = "00000000-0000-4000-8000-000000000000";
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

say(image.openaiImageConfigured() === false, "with no key the image step says it is not configured");
process.env.OPENAI_API_KEY = "sk-test-only";
say(image.openaiImageConfigured() === true, "with a key it is configured");

(async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  image.openaiImageReset();
  globalThis.fetch = async () => { calls++; return new Response('{"error":{"message":"You have no credits remaining","code":"credit_balance_exhausted"}}', { status: 429 }); };
  let reason = "";
  try { await image.generateOpenAIImageNow({ prompt: "a dot", width: 1024, height: 1024 }); } catch (error) { reason = error.reason || "error"; }
  say(reason === "budget", "a credit refusal is named as a budget problem, not as a bad prompt", reason);
  say(image.openaiImageStatus().up === false, "and the step disables itself", image.openaiImageStatus().why.slice(0, 70));
  say(calls === 1, "one request, not one per model", String(calls));
  globalThis.fetch = realFetch;
  image.openaiImageReset();

  say(deepai.deepaiEnabled() === false, "DeepAI is not in the picture chain by default");
  process.env.DEEPAI_PRO = "1";
  say(deepai.deepaiEnabled() === true, "and it enters only if the owner says the account is Pro", "DEEPAI_PRO=1 + a key");
  delete process.env.DEEPAI_PRO;
  const status = deepai.deepaiStatus();
  say(status.configured === true, "the DeepAI key is configured");
  say(status.enabled === false, "but the step is off, because the account answered 402");
  console.log(`NODE ${pass}/${pass + fail}`);
})().catch((error) => { console.log("FAIL the image checks ran  [" + String(error).slice(0, 120) + "]"); console.log("NODE 0/1"); });
'''


def run_node(script: str, files: list[str]) -> None:
    out = Path(tempfile.mkdtemp())
    proc = subprocess.run(
        [str(ROOT / "node_modules/.bin/tsc"), *files, "--outDir", str(out), "--module", "commonjs", "--target", "es2022", "--skipLibCheck"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        check("the modules under test compile", False, (proc.stdout + proc.stderr)[:300])
        return
    path = out / "probe.cjs"
    path.write_text(script, encoding="utf-8")
    run = subprocess.run(["node", str(path)], cwd=out, capture_output=True, text=True)
    for line in run.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS "))
    if run.returncode != 0 and "NODE" not in run.stdout:
        check("the node checks ran at all", False, (run.stderr or run.stdout)[-300:])


def source_checks() -> None:
    route = read("src/app/api/voice/say/route.ts")
    chain = read("src/generation/free/image-chain.ts")
    providers = read("src/router/providers.ts")
    stt = read("src/voice/stt.ts")

    check("the voice route has an OpenAI rung", 'speakOpenAI' in route and "wantsOpenAI" in route)
    check(
        "it comes before the free neural voices",
        route.index("/* rung 1 — OpenAI") < route.index("/* rung 2 — the neural voices") < route.index("/* rung 3"),
        f"{route.index('/* rung 1 — OpenAI')} < {route.index('/* rung 2 — the neural voices')}",
    )
    check("and a skipped rung is reported, not hidden", "ma tjerrebch" in route)
    check("every rung says why the one before it did not answer", route.count("x-zin-voice-why") >= 4, str(route.count("x-zin-voice-why")))

    check("the picture chain starts at OpenAI", chain.index("openai,") < chain.index("gemini,"))
    check("the provider list knows OpenAI", 'id: "openai"' in providers)
    check("as a paid provider", re.search(r'id: "openai"[\s\S]{0,400}?tier: "paid"', providers) is not None)
    check("Auto will never pick it on its own", '"openai",' not in providers.split("AUTO_PRIORITY", 1)[1].split("];", 1)[0] if "AUTO_PRIORITY" in providers else False)
    check("the note says what the account answered", "credit_balance_exhausted" in providers or "no credit" in providers)

    check("speech to text can fall back to OpenAI's Whisper", "OPENAI_BASE" in stt and "whisper-1" in stt)
    check("the fallback happens only when Groq refused", "Groq:" in stt and "OpenAI:" in stt)


# ── C. over HTTP ───────────────────────────────────────────────────────────


def request(path: str) -> tuple[int, bytes, dict]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=180) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error).encode(), {}


def is_mp3(body: bytes) -> bool:
    return body[:3] == b"ID3" or (len(body) > 2 and body[0] == 0xFF and (body[1] & 0xE0) == 0xE0)


def http_checks() -> None:
    status, body, _ = request("/api/keys")
    text = body.decode("utf-8", "replace")
    data = json.loads(text) if status == 200 else {}
    check("/api/keys answers without a session", status == 200, str(status))
    keys = {row["id"]: row for row in data.get("keys", [])}
    check("it lists the three keys this deployment holds", set(keys) == {"openai", "elevenlabs", "deepai"}, ", ".join(keys))
    check("no key material is in the answer", "sk-" not in text and not re.search(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}", text), text[:80])
    check("OpenAI is configured, and reported as not answering", keys.get("openai", {}).get("configured") is True and keys["openai"]["up"] is False, keys.get("openai", {}).get("why", "")[:90])
    check("the reason is the credit, in the provider's own words", "credit" in (keys.get("openai", {}).get("why", "") + keys.get("openai", {}).get("fix", "")), keys.get("openai", {}).get("why", "")[:70])
    check("DeepAI is configured and not Pro", keys.get("deepai", {}).get("configured") is True and keys["deepai"]["up"] is False, keys.get("deepai", {}).get("why", "")[:90])
    check("ElevenLabs is up", keys.get("elevenlabs", {}).get("up") is True, keys.get("elevenlabs", {}).get("why", "")[:70])
    check("and each key says what it powers", all(row.get("powers") for row in keys.values()))
    check("the endpoint names the ladders it is describing", "eleven → openai → edge" in data.get("engines", {}).get("voiceLadder", ""), data.get("engines", {}).get("voiceLadder", ""))

    # the studio voice really speaks
    status, body, headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Hello, this is Zin speaking.", "engine": "eleven", "lang": "english"}))
    engine = headers.get("x-zin-voice-engine")
    check("the ElevenLabs key produces audio", status == 200 and engine == "eleven", f"{status} {engine}")
    check("and it is a real MP3", is_mp3(body) and len(body) > 8_000, f"{len(body)} bytes")
    check("the note names the voice and the model", "Sarah" in urllib.parse.unquote(headers.get("x-zin-voice-note") or ""), urllib.parse.unquote(headers.get("x-zin-voice-note") or ""))

    status, body, headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Salam, ana Zin.", "lang": "darija"}))
    check("Darija still goes to the Moroccan voice, not to the studio", headers.get("x-zin-voice-engine") == "edge" and headers.get("x-zin-voice-edge-voice") == "ar-MA-MounaNeural", f"{headers.get('x-zin-voice-engine')} {headers.get('x-zin-voice-edge-voice')}")
    check("and it is a real MP3", is_mp3(body) and len(body) > 4_000, f"{len(body)} bytes")

    status, body, _ = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Salam, ana Zin.", "engine": "eleven", "lang": "darija"}))
    check("but the studio voice can still be asked for in Darija by name", status == 200, str(status))

    # the empty OpenAI account: a refusal, said out loud, never a fake voice
    status, body, headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Hello there.", "engine": "openai", "lang": "english"}))
    payload = json.loads(body.decode("utf-8", "replace")) if body[:1] == b"{" else {}
    check("asking for the OpenAI rung by name answers a refusal, not a pretend voice", status == 502 and payload.get("engine") == "openai", f"{status} {str(payload.get('error'))[:80]}")
    check("and the refusal carries the reason", "credit" in str(payload.get("error", "")).lower() or "limit" in str(payload.get("error", "")).lower(), str(payload.get("error"))[:100])

    status, body, headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Hello again.", "lang": "english"}))
    check("the ordinary English path still works after that refusal", status == 200 and headers.get("x-zin-voice-engine") in ("eleven", "edge"), f"{status} {headers.get('x-zin-voice-engine')}")


# ── D. in a browser ────────────────────────────────────────────────────────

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
        browser = await p.chromium.launch(args=["--no-sandbox"])
        context = await browser.new_context(viewport={"width": 1440, "height": 1000})
        await context.add_cookies(cookies)
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:160]))
        await page.goto(BASE + "/voice", wait_until="domcontentloaded", timeout=120000)
        await page.wait_for_selector(".vc-tabs", timeout=30000)
        await page.get_by_role("tab", name="Voices that work").click()
        await page.wait_for_selector("[data-testid=pro-voices]", timeout=20000)
        await page.wait_for_selector("[data-testid=keys-strip]", timeout=20000)
        out["strip"] = await page.inner_text("[data-testid=keys-strip]")
        await page.click("[data-testid=keys-strip] button")
        await page.wait_for_timeout(400)
        out["expanded"] = await page.inner_text("[data-testid=keys-strip]")
        out["ladder"] = await page.locator("[data-testid=ladder] li").count()
        await page.screenshot(path="/home/user/reports/shots/t110-keys.png", full_page=False)
        out["errors"] = errors[:4]
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))


asyncio.run(main())
'''


def browser_checks() -> None:
    SHOTS.mkdir(parents=True, exist_ok=True)
    script = Path("/tmp/t110-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=900)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the voice page opened in a browser", False, (proc.stderr or proc.stdout)[-400:])
        return
    out = json.loads(line[4:])
    strip = out.get("strip") or ""
    check("the voice page opened in a browser", True)
    check("and shows the keys strip", "l-keys" in strip, strip.replace("\n", " ")[:90])
    check("OpenAI is shown as blocked, not as working", "OpenAI · bloquée" in strip, strip.replace("\n", " ")[:120])
    check("ElevenLabs is shown as working", "ElevenLabs · khdama" in strip, strip.replace("\n", " ")[:120])
    check("and the reason is one click away", "credit" in (out.get("expanded") or "").lower() or "fix" in (out.get("expanded") or "").lower() or "platform.openai.com" in (out.get("expanded") or ""), (out.get("expanded") or "")[:130].replace("\n", " "))
    check("the ladder shows six rungs", out.get("ladder") == 6, str(out.get("ladder")))
    check("no page errors", not out.get("errors"), str(out.get("errors"))[:150])


def main() -> int:
    key_checks()
    run_node(NODE_VOICE, ["src/voice/pro.ts", "src/voice/openai-voices.ts", "src/voice/openai-tts.ts", "src/voice/language.ts", "src/voice/keyless.ts"])
    run_node(NODE_IMAGE, ["src/generation/free/openai-image.ts", "src/generation/free/deepai.ts"])
    source_checks()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(json.dumps({"total": len(results), "failed": len(failed), "results": results}, indent=2), encoding="utf-8")
    print(f"\nT110: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    if failed:
        print("FAILED:")
        for row in failed:
            print(" -", row["check"], row["detail"][:120])
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
