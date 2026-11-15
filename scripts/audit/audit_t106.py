#!/usr/bin/env python3
"""T106 audit — the five links, and which one of them actually gives Zin a better voice.

What was handed over: Fish Audio, DeepL, an ElevenLabs API key (a link to the API-keys page),
travisvn/openai-edge-tts, and DarkFlippers/unleashed-firmware (plus its org). Four of the five are
keys we do not have, or a package that only re-exposes something we can reach ourselves. The fifth —
the read-aloud endpoint behind Edge — is free, keyless, and has the two Moroccan neural voices.

So what is checked here is the thing that was built from it:

  A. THE TOKEN (src/voice/edge-token.ts): the v2 Sec-MS-GEC recipe, ported to TypeScript, held
     against three vectors taken from the reference implementation. If these three match, the port
     is right; there is nothing to interpret.
  B. THE SOCKET (src/voice/ws.ts): a WebSocket client written here rather than installed — client
     frames masked, no permessage-deflate asked for, and nothing handed to the caller before the
     handshake has landed (that last one was a real bug: frames written early reached the service
     ahead of the request line and it answered 400).
  C. THE VOICES (src/voice/edge-voices.ts): a short list, not 322 — the two Moroccan ones first,
     one default per language, and the SSML escaped so nobody can smuggle markup into it.
  D. THE LADDER (src/voice/pro.ts + /api/voice/say): the neural rung is rung 0, and the answer says
     in a header which voice really spoke — measured on real audio over HTTP, not on intent.

Run: python3 scripts/audit/audit_t106.py [--no-browser]
"""

import base64
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t106-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


# ── 1. the token, held against the reference ────────────────────────────────

# generated with edge_tts.drm.generate_sec_ms_gec_v2, the reference implementation
VECTORS = {
    1700000000: "2CD23A2CA0B2595A-F3C846C370E05F9CC83ACC5F995C5F5D87A4D0F14CE8936A0F902E64099E38A2",
    1761000000: "9875C7D8BB340E51-4AC084DC23E2DEA93DF952AE15BE8A23A325A2F010C0C277FBC15644D5A006C9",
    1800000000: "99E54519B490BE5C-E162DB0977FBDCB9B86DD8148BF1BCDC3C0303176CE39852A42B415935C20654",
}

NODE = r"""
const token = require("./edge-token.js");
const voices = require("./edge-voices.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

/* ── A. the token ───────────────────────────────────────────────────────── */
const vectors = JSON.parse(process.env.VECTORS);
for (const [seconds, want] of Object.entries(vectors)) {
  const got = token.secMsGec(Number(seconds));
  say(got === want, "the v2 token matches the reference at " + seconds, got.slice(0, 24) + "…");
}
const fixed = 1761000000;
say(token.secMsGec(fixed) === token.secMsGec(fixed + 120), "the token is stable inside its five-minute window");
say(token.secMsGec(fixed) !== token.secMsGec(fixed + 600), "and changes in the next one");
say(/^[0-9A-F]{16}-[0-9A-F]{64}$/.test(token.secMsGec(fixed)), "it has the shape the service expects: eight bytes, a dash, thirty-two", token.secMsGec(fixed).length + " chars");
say(token.EDGE_CHROMIUM === "143.0.3650.75" && token.EDGE_TOKEN.length === 32, "the version string and the trusted client token are the ones the endpoint is on", token.EDGE_CHROMIUM);
say(token.secMsGec() === token.secMsGec(Math.floor(Date.now() / 1000)), "calling it with no argument uses the clock");

/* ── B. the URL the socket is asked on ──────────────────────────────────── */
const edge = require("./edge.js");
const url = new URL(edge.edgeUrl(new Date(1761000000 * 1000), "a".repeat(32)));
say(url.protocol === "wss:" && url.hostname === "speech.platform.bing.com", "the socket is the read-aloud endpoint", url.hostname);
say((url.searchParams.get("TrustedClientToken") || "").length === 32, "carrying the trusted client token");
say(url.searchParams.get("ConnectionId") === "a".repeat(32), "and a connection id of its own", url.searchParams.get("ConnectionId"));
say(url.searchParams.get("Sec-MS-GEC") === token.secMsGec(1761000000), "and the v2 token in the query, not in a header — that was the whole bug");
say(url.searchParams.get("Sec-MS-GEC-Version") === "2-" + token.EDGE_CHROMIUM, "with the version beside it", url.searchParams.get("Sec-MS-GEC-Version"));
say(/^[0-9a-f]{32}$/.test(edge.randomId()), "a fresh connection id each time");

/* ── C. the voices ──────────────────────────────────────────────────────── */
say(voices.EDGE_VOICES.length === 9, "nine voices to pick from, not 322", String(voices.EDGE_VOICES.length));
say(voices.EDGE_VOICES[0].id === "ar-MA-MounaNeural" && voices.EDGE_VOICES[1].id === "ar-MA-JamalNeural", "the two Moroccan ones first", voices.EDGE_VOICES.slice(0, 2).map((v) => v.label).join(", "));
say(voices.EDGE_VOICES.filter((v) => v.gender === "f").length >= 4 && voices.EDGE_VOICES.filter((v) => v.gender === "m").length >= 3, "both a woman and a man for the languages we speak");
say(voices.EDGE_VOICES.every((v) => /^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/.test(v.id)), "every id is a real neural voice id in the endpoint's own shape");
say(voices.EDGE_VOICES.every((v) => v.note && v.accent && v.label), "each with a name, a note in Darija and an accent in words");
say(voices.EDGE_DEFAULT.darija === "ar-MA-MounaNeural", "Darija starts on Mouna, the Moroccan voice", voices.EDGE_DEFAULT.darija);
say(voices.EDGE_DEFAULT.french === "fr-FR-DeniseNeural" && voices.EDGE_DEFAULT.english === "en-GB-SoniaNeural", "French and English start on a voice that reads them");
say(voices.voiceLang("ar-MA-JamalNeural") === "ar-MA", "the language tag is read from the id, so it cannot drift", voices.voiceLang("ar-MA-JamalNeural"));

const escaped = voices.ssmlEscape('a & b <c> "d" \'e\'');
say(!/[<>&]/.test(escaped.replace(/&amp;|&lt;|&gt;|&quot;|&apos;/g, "")), "markup cannot be smuggled into the SSML", escaped);
const ssml = voices.ssmlFor("salam", "ar-MA-MounaNeural", { rate: 0.96, pitch: 0.92 });
say(ssml.includes("<voice name='ar-MA-MounaNeural'>") && ssml.includes("xml:lang='ar-MA'"), "the turn names the voice and the language");
say(ssml.includes("rate='-4%'") && ssml.includes("pitch='-4Hz'"), "a persona's rate and pitch arrive as signed numbers", ssml.slice(ssml.indexOf("<prosody"), ssml.indexOf("<prosody") + 60));
say(voices.EDGE_VOICE_COUNT === 322, "the count the endpoint's own list answered with is written down", String(voices.EDGE_VOICE_COUNT));

/* ── D. the wire, from the source: nothing borrowed, nothing deflated ───── */
const fs = require("node:fs");
const ws = fs.readFileSync(process.env.ROOT + "/src/voice/ws.ts", "utf8");
say(ws.includes("0x80 | opcode") && ws.includes("mask"), "the client masks its frames, as a client must");
say(!ws.includes("permessage-deflate"), "and never asks for compression it would then have to undo");
say(ws.includes("secureConnect") && ws.includes("markOpen"), "and it waits for the handshake before handing the socket over");
say(!/from "ws"|require\("ws"\)/.test(ws) && !/from "axios"/.test(ws), "with no package behind it");

const edgeSrc = fs.readFileSync(process.env.ROOT + "/src/voice/edge.ts", "utf8");
say(!/api[_-]?key/i.test(edgeSrc), "the neural voices need no key of any kind — there is not one in the file");
say(edgeSrc.includes("mp3Seconds") && edgeSrc.includes("chunkForRead"), "long text is chunked with the splitter the rest of the voice code uses");
say(edgeSrc.includes("Path:audio") && edgeSrc.includes("turn.end"), "the audio and the end of the turn are recognised, not guessed at");

console.log(`NODE ${pass}/${pass + fail}`);
"""


def run_pure(tmp: Path) -> None:
    files = [
        "src/voice/edge-token.ts",
        "src/voice/edge-voices.ts",
        "src/voice/edge.ts",
        "src/voice/ws.ts",
        "src/voice/pro.ts",
        "src/voice/keyless.ts",
        "src/voice/language.ts",
    ]
    out = Path(tempfile.mkdtemp())
    proc = subprocess.run(
        [str(ROOT / "node_modules/.bin/tsc"), *files, "--outDir", str(out), "--module", "commonjs", "--target", "es2022", "--skipLibCheck"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        check("the voice modules compile", False, (proc.stdout + proc.stderr)[:400])
        return
    check("the voice modules compile", True)
    script = out / "pure.cjs"
    script.write_text(NODE, encoding="utf-8")
    env = {**os.environ, "VECTORS": json.dumps(VECTORS), "ROOT": str(ROOT)}
    run = subprocess.run(["node", str(script)], cwd=out, capture_output=True, text=True, env=env)
    for line in run.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS "))
    if run.returncode != 0 and "NODE" not in run.stdout:
        check("the pure checks ran at all", False, (run.stderr or run.stdout)[-400:])


# ── 2. over HTTP, on real audio ─────────────────────────────────────────────


def request(path: str) -> tuple[int, bytes, dict]:
    try:
        with urllib.request.urlopen(BASE + path, timeout=120) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error).encode(), {}


def mp3_seconds(body: bytes) -> float:
    """Duration by counting frames — the same arithmetic the site reports, done again here."""
    offset, seconds, rate = 0, 0.0, 24_000
    while offset + 4 <= len(body):
        if body[offset] != 0xFF or (body[offset + 1] & 0xE0) != 0xE0:
            offset += 1
            continue
        version = (body[offset + 1] >> 3) & 0x03
        bitrate_index = (body[offset + 2] >> 4) & 0x0F
        rate_index = (body[offset + 2] >> 2) & 0x03
        padding = (body[offset + 2] >> 1) & 0x01
        rates = {3: [44_100, 48_000, 32_000], 2: [22_050, 24_000, 16_000], 0: [11_025, 12_000, 8_000]}
        bitrates = {
            3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
            2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
            0: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
        }
        sample_rate = rates.get(version, rates[2])[rate_index]
        bitrate = bitrates.get(version, bitrates[2])[bitrate_index] * 1000
        if not bitrate:
            offset += 1
            continue
        rate = sample_rate
        samples = 384 if version == 3 else 576
        seconds += samples / sample_rate
        offset += int((samples // 8) * bitrate / sample_rate) + padding
    return round(seconds, 1)


def http_checks() -> None:
    started = time.time()
    status, body, headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Salam, ana Zin. Hada sawt jdid.", "lang": "darija"}))
    elapsed = time.time() - started

    check("/api/voice/say answers with a voice", status == 200 and headers.get("content-type", "").startswith("audio/"), f"{status} {headers.get('content-type')}")
    check("the neural rung is the one that spoke", headers.get("x-zin-voice-engine") == "edge", headers.get("x-zin-voice-engine"))
    check("Darija got the Moroccan voice", headers.get("x-zin-voice-edge-voice") == "ar-MA-MounaNeural", headers.get("x-zin-voice-edge-voice"))
    check("it is a real MP3 the browser can play", body[:3] == b"ID3" or (body[0] == 0xFF and (body[1] & 0xE0) == 0xE0), body[:3].hex())
    measured = mp3_seconds(body)
    claimed = float(headers.get("x-zin-voice-seconds") or 0)
    check("the reported length is the audio's real length", abs(measured - claimed) <= 0.4, f"{claimed} s reported, {measured} s counted")
    check("a short line comes back in seconds, not in a minute", elapsed < 20, f"{elapsed:.1f} s")
    note = urllib.parse.unquote(headers.get("x-zin-voice-note") or "")
    check("the note says it is keyless, in Darija", "bla key" in note, note)

    status, jamal, jamal_headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Salam, ana Zin. Hada sawt rjal.", "voice": "ar-MA-JamalNeural"}))
    check("a voice picked by hand is the voice that answers", jamal_headers.get("x-zin-voice-edge-voice") == "ar-MA-JamalNeural" and status == 200, jamal_headers.get("x-zin-voice-edge-voice"))
    check("and it is a different reading, not the same file renamed", jamal != body and len(jamal) > 8000, f"{len(jamal)} bytes")

    status, french, french_headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Bonjour, je suis Zin.", "lang": "french"}))
    # since T108 the studio voices come first for French, so the Edge French voice is the fallback —
    # either is honest, as long as the header says which one really spoke
    french_engine = french_headers.get("x-zin-voice-engine")
    french_voice = french_headers.get("x-zin-voice-edge-voice") or french_headers.get("x-zin-voice-eleven-voice")
    check(
        "French is read by a voice that speaks French",
        status == 200 and (french_engine == "eleven" or french_voice == "fr-FR-DeniseNeural"),
        f"{french_engine} · {french_voice}",
    )

    status, escaped, escaped_headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "A & B <test> salam", "lang": "darija"}))
    check("markup in the text is escaped, not obeyed", status == 200 and len(escaped) > 4000, f"{status} · {len(escaped)} bytes")

    long_text = "L-yom kayn match kbir f l-botola. Bghit ntfarrje fih men d-dar. " * 20
    status, big, big_headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": long_text, "lang": "darija"}))
    pieces = int(big_headers.get("x-zin-voice-pieces") or 0)
    check("a long answer is read in pieces, not refused", status == 200 and pieces >= 2, f"{status} · {pieces} pieces")
    check("and the pieces arrive as one file", len(big) > 100_000, f"{len(big)} bytes")

    status, direct, direct_headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Salam daba.", "engine": "edge"}))
    check("asking for the neural rung by name works too", status == 200 and direct_headers.get("x-zin-voice-engine") == "edge", f"{status} {direct_headers.get('x-zin-voice-engine')}")

    status, plain, plain_headers = request("/api/voice/say?" + urllib.parse.urlencode({"text": "Salam daba.", "engine": "keyless"}))
    check("the old keyless rung is still there and still keyless", status == 200 and plain_headers.get("x-zin-voice-engine") == "keyless", f"{status} {plain_headers.get('x-zin-voice-engine')}")

    status, body, _ = request("/api/voice/say?text=")
    check("nothing to say is a 400 with a reason in Darija", status == 400 and b"ktb" in body, f"{status} {body[:80]!r}")


# ── 3. the source, read as text ─────────────────────────────────────────────


def source_checks() -> None:
    route = (ROOT / "src/app/api/voice/say/route.ts").read_text(encoding="utf-8")
    pro = (ROOT / "src/voice/pro.ts").read_text(encoding="utf-8")
    panel = (ROOT / "src/voice-ui/pro-voices.tsx").read_text(encoding="utf-8")
    proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")

    check("the route gives a long reading room to finish", "maxDuration = 60" in route)
    body = route.split("const tried", 1)[1] if "const tried" in route else route
    check("the neural rung runs before the quota ones", body.index("speakEdge") < body.index("speakGemini") < body.index("speakKeyless"))
    check("the ladder in src/voice/pro.ts is where the order is written down", 'id: "edge"' in pro and pro.index('id: "edge"') < pro.index('id: "gemini"'))
    check("and its catch is stated, not hidden", "not a studio" in pro)
    check("the panel offers the pro voices", "EDGE_VOICES" in panel and 'data-testid="edge-voice"' in panel)
    check("the panel's list is the pure module, so the browser never pulls in a socket", "@/voice/edge-voices" in panel)
    check("a voice link needs no account — that is the point of it", '"/api/voice/say"' in proxy)
    check("the neural module is server-only, and says so", "Server-only" in (ROOT / "src/voice/edge.ts").read_text(encoding="utf-8"))


# ── 4. the panel in a browser, with a real press ────────────────────────────

BROWSER = r'''
import asyncio, base64, json, sys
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

        out["options"] = await page.locator("[data-testid=edge-voice] option").count()
        out["first_two"] = await page.locator("[data-testid=edge-voice] option").nth(1).inner_text()
        out["ladder"] = await page.inner_text("[data-testid=ladder]")

        # pick Jamal by hand, then press Smel3
        await page.select_option("[data-testid=edge-voice]", "ar-MA-JamalNeural")
        await page.fill(".vc-form textarea", "Salam, ana Jamal. Hada test men l-browser.")
        await page.click("[data-testid=say]")
        await page.wait_for_selector("[data-testid=heard]", timeout=60000)
        out["heard"] = await page.inner_text("[data-testid=heard]")
        out["active"] = await page.locator("[data-testid=ladder] li.on").count()
        out["playing"] = await page.evaluate("""() => {
            const el = document.querySelector('[data-testid=pro-audio]');
            return el ? { paused: el.paused, seconds: Math.round((el.duration || 0) * 10) / 10, src: (el.src || "").slice(0, 5) } : null;
        }""")
        await page.screenshot(path="/home/user/reports/shots/t106-voices.png", full_page=False)

        # and the file the route hands back decodes in the browser, not just in a header
        out["decoded"] = await page.evaluate("""async () => {
            const r = await fetch('/api/voice/say?text=' + encodeURIComponent('Salam men l-browser.') + '&lang=darija');
            const bytes = await r.arrayBuffer();
            const context = new AudioContext();
            const buffer = await context.decodeAudioData(bytes.slice(0));
            await context.close();
            return Math.round(buffer.duration * 10) / 10;
        }""")
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
'''


def browser_checks() -> None:
    if not Path("/tmp/t101-cookies.json").exists():
        check("a browser session was available", False, "no cookie jar")
        return
    script = Path("/tmp/t106-browser.py")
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
    check("the panel offers the pro voices, with the Moroccan one first", out.get("options") == 10 and "Mouna" in (out.get("first_two") or ""), f"{out.get('options')} · {out.get('first_two')}")
    check("the ladder now starts at the neural rung", "neural" in (out.get("ladder") or "").lower())
    check("a voice picked by hand is the one that answers", "Jamal" in (out.get("heard") or ""), out.get("heard"))
    check("the browser really played it", bool((out.get("playing") or {}).get("paused") is False), str(out.get("playing")))
    check("and the panel marked the rung that stood up", out.get("active") == 1, str(out.get("active")))
    checked = out.get("decoded") or 0
    check("the MP3 decodes in the browser and has length", checked > 1, f"{checked} s")
    _ = base64  # kept for the screenshot helper above


def main() -> int:
    source_checks()
    run_pure(Path(tempfile.mkdtemp()))
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT106: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    if failed:
        print("FAILED: " + "; ".join(row["check"] for row in failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
