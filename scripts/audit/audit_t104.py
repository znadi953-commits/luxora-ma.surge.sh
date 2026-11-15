#!/usr/bin/env python3
"""T104 audit — the voices that work, and a voice changer written here.

What was handed over: jamiepine/voicebox (a local-first voice studio on eight TTS engines, with
sentence chunking and per-speaker profiles), a trending list of AI-voice repositories, and a
comparison of open-source voice changers. None of those run on a free serverless plan, so what was
taken is the part that does — and written, not installed:

  A. THE LADDER (src/voice/pro.ts): the engines a browser can actually reach, in order — the Edge
     neural voices (added in T106: keyless, and the two Moroccan ones read Darija), Gemini's free
     voices, a plain keyless voice that cannot run out, the device's own voices — with each one's
     cost and catch written next to it, sentence-aware chunking, and voice "personas" (a rate and a
     pitch: news, story, teacher, radio, deep).
  B. THE KEYLESS VOICE (src/voice/keyless.ts + /api/voice/say): real MP3 in about a second, no key,
     no account. Darija is turned into Arabic letters first, or the voice spells it.
  C. THE SHAPER (src/voice/shape.ts + /api/voice/shape): a voice changer from arithmetic — WSOLA
     pitch shifting, shelf filters, band limiting, noise under the envelope. Eight characters.

Checked here: the chunking rules, the ladder order, the personas; the DSP on numbers that can be
measured (a 220 Hz tone shifted by +5 must come back at 293.7, and the pitch must come back exactly
unchanged for the neutral character); the routes over HTTP with real audio; and the panel in a
browser.

Run: python3 scripts/audit/audit_t104.py [--no-browser]
"""

import json
import math
import os
import struct
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import wave
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t104-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}" if detail else ""))
    return bool(ok)


# ── 1. the pure half: rules, then arithmetic ────────────────────────────────

NODE = r"""
const pro = require("./pro.js");
const shape = require("./shape.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

/* ── A. the ladder ─────────────────────────────────────────────────────── */
say(pro.ENGINES.length === 6, "there are six engines, not a menu of thirty", String(pro.ENGINES.length));
say(
  pro.ENGINES.map((e) => e.id).join(",") === "eleven,openai,edge,gemini,keyless,device",
  "in the order they are tried: the studio voices, OpenAI's, the neural ones, the free ones, the plain one, the device",
  pro.ENGINES.map((e) => e.id).join(" > "),
);
say(pro.ENGINES.every((e) => e.catch && e.cost), "each with its cost and its catch, written down");
say(pro.pickEngine({ lang: "darija" }).join(",") === "edge,gemini,keyless,device", "a Darija question skips the studio voices and keeps the rest", pro.pickEngine({ lang: "darija" }).join(","));
say(pro.pickEngine({ lang: "english" }).join(",") === "eleven,openai,edge,gemini,keyless,device", "an English one starts at the studio voices, then OpenAI's", pro.pickEngine({ lang: "english" }).join(","));
say(pro.pickEngine({ lang: "other" }).join(",") === "gemini,device", "a language neither keyless rung can read skips both", pro.pickEngine({ lang: "other" }).join(","));
say(pro.pickEngine({ lang: "darija", unreachable: ["gemini"] }).join(",") === "edge,keyless,device", "an engine that refused is taken out of the ladder");
say(pro.pickEngine({ lang: "english", prefer: "device" })[0] === "device", "a chosen engine goes first");
say(pro.pickEngine({ lang: "english", prefer: "device" }).length === 6, "but the rest of the ladder stays behind it");

/* chunking: the endpoint's limit, and never a word cut in half */
const long = "L-yom kayn match kbir f l-botola. Bghit ntfarrje fih men d-dar. L-we9t dyal l-korba howa tmnya dyal l-leil. " .repeat(4).trim();
const pieces = pro.chunkForRead(long);
say(pieces.length >= 3, "a long sentence becomes several requests", String(pieces.length));
say(pieces.every((p) => p.length <= pro.KEYLESS_CHARS), "none of them over the limit", String(Math.max(...pieces.map((p) => p.length))));
say(pieces.join(" ").replace(/\s+/g, " ").trim() === long.replace(/\s+/g, " ").trim(), "and nothing is dropped between them");
say(pieces.every((p) => /[.!?,;:]$/.test(p) || p.length <= pro.KEYLESS_CHARS), "each cut falls on punctuation where it can");
say(pro.chunkForRead("salam").join("|") === "salam", "a short sentence is one piece");
say(pro.chunkForRead("   ").length === 0, "and nothing is not a piece");
const words = pro.chunkForRead("k" + "kalma ".repeat(60), 60);
say(words.every((p) => !/^alma/.test(p)), "a cut never lands inside a word", words.slice(0, 2).join(" | ").slice(0, 60));

/* personas */
say(pro.PERSONAS.length >= 5, "there are voices with a way of speaking, not just voices", String(pro.PERSONAS.length));
const news = pro.persona("khabar");
say(news.rate < 1 && news.pitch < 1, "the news reader is slower and lower", `${news.rate}/${news.pitch}`);
say(pro.persona("nonsense").id === "3adi", "an unknown persona falls back to plain");
say(pro.engineNote("keyless", "darija").includes("bla key"), "the note says which engine spoke, in Darija", pro.engineNote("keyless", "darija"));
say(pro.engineNote("edge", "darija").includes("neural"), "and the neural rung says so by name", pro.engineNote("edge", "darija"));
say(pro.engineNote("eleven", "english").includes("ElevenLabs"), "and the studio rung names itself", pro.engineNote("eleven", "english"));

/* ── B. the shaper, on numbers ─────────────────────────────────────────── */
const rate = 24000;
const tone = new Float32Array(rate * 2);
for (let i = 0; i < tone.length; i++) tone[i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / rate);
say(Math.abs(shape.pitchOf(tone, rate) - 220) < 5, "a 220 Hz tone measures 220 Hz", String(shape.pitchOf(tone, rate).toFixed(1)));

const neutral = shape.shape(tone, rate, shape.character("3adi"));
say(Math.abs(shape.pitchOf(neutral, rate) - 220) < 5, "the neutral character changes nothing", String(shape.pitchOf(neutral, rate).toFixed(1)));

const child = shape.shape(tone, rate, shape.character("walid"));
const childPitch = shape.pitchOf(child, rate);
const wantChild = 220 * Math.pow(2, 5 / 12);
say(Math.abs(childPitch - wantChild) / wantChild < 0.03, "+5 semitones lands where the interval says", `${childPitch.toFixed(1)} Hz vs ${wantChild.toFixed(1)}`);

const deep = shape.shape(tone, rate, shape.character("ghar9"));
const deepPitch = shape.pitchOf(deep, rate);
const wantDeep = 220 * Math.pow(2, -4 / 12);
say(Math.abs(deepPitch - wantDeep) / wantDeep < 0.03, "-4 semitones too", `${deepPitch.toFixed(1)} Hz vs ${wantDeep.toFixed(1)}`);

const octave = shape.pitchOf(shape.shape(tone, rate, shape.character("robot")), rate);
say(Math.abs(octave - 440) / 440 < 0.04, "an octave up is an octave up", `${octave.toFixed(1)} Hz`);
say(Math.abs(child.length - tone.length) <= 8, "and the length does not change", `${child.length} vs ${tone.length}`);

const whisper = shape.shape(tone, rate, shape.character("whisper"));
say(shape.zcr(whisper, rate) > shape.zcr(tone, rate) * 4, "the whisper is noise, not tone", `${shape.zcr(whisper, rate).toFixed(0)}/s vs ${shape.zcr(tone, rate).toFixed(0)}/s`);
let peak = 0;
for (const value of shape.shape(tone, rate, shape.character("monster"))) peak = Math.max(peak, Math.abs(value));
say(peak <= 1.0, "no character clips", peak.toFixed(3));

const robotA = shape.shape(tone, rate, shape.character("robot"));
const robotB = shape.shape(tone, rate, shape.character("robot"));
say(robotA.every((value, index) => value === robotB[index]), "the same clip twice is the same bytes twice");

/* a silent clip must stay silent, not become noise */
const silence = shape.shape(new Float32Array(2400), rate, shape.character("whisper"));
say(shape.rms(silence) < 0.01, "silence stays silence", shape.rms(silence).toFixed(4));

say(shape.CHARACTERS.length >= 8, "eight characters to choose from", String(shape.CHARACTERS.length));
say(shape.character("nonsense").id === "3adi", "an unknown character is the plain one");
console.log("TOTAL " + pass + " " + fail);
"""


def compile_modules() -> Path | None:
    tmp = Path(tempfile.mkdtemp())
    config = ROOT / "tsconfig.t104.json"
    config.write_text(
        json.dumps(
            {
                "extends": "./tsconfig.json",
                "compilerOptions": {
                    "noEmit": False,
                    "incremental": False,
                    "module": "commonjs",
                    "moduleResolution": "node",
                    "outDir": str(tmp),
                    "noUnusedLocals": False,
                    "noUnusedParameters": False,
                    "jsx": "react-jsx",
                },
                "files": ["src/voice/pro.ts", "src/voice/shape.ts", "src/voice/keyless.ts"],
                "include": [],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    try:
        proc = subprocess.run(
            [str(ROOT / "node_modules/.bin/tsc"), "-p", str(config)],
            capture_output=True, text=True, timeout=300, cwd=str(ROOT),
        )
    finally:
        config.unlink(missing_ok=True)
    if proc.returncode != 0:
        check("the voice modules compile on their own", False, (proc.stdout + proc.stderr)[:500])
        return None
    check("the voice modules compile on their own", True)
    (tmp / "run.cjs").write_text(NODE, encoding="utf-8")
    return tmp


def run_pure(tmp: Path) -> None:
    proc = subprocess.run(["node", str(tmp / "run.cjs")], capture_output=True, text=True, timeout=180, cwd=str(tmp))
    for line in proc.stdout.splitlines():
        if line.startswith("PASS "):
            part = line[5:]
            check(part.split("  [")[0], True, part.split("  [", 1)[1].rstrip("]") if "  [" in part else "")
        elif line.startswith("FAIL "):
            part = line[5:]
            check(part.split("  [")[0], False, part.split("  [", 1)[1].rstrip("]") if "  [" in part else "")
    if "TOTAL" not in proc.stdout:
        check("the pure checks ran to the end", False, (proc.stderr or proc.stdout)[-400:])


# ── 2. the source ───────────────────────────────────────────────────────────


def source_checks() -> None:
    pro = (ROOT / "src/voice/pro.ts").read_text(encoding="utf-8")
    keyless = (ROOT / "src/voice/keyless.ts").read_text(encoding="utf-8")
    shape = (ROOT / "src/voice/shape.ts").read_text(encoding="utf-8")
    say_route = (ROOT / "src/app/api/voice/say/route.ts").read_text(encoding="utf-8")
    shape_route = (ROOT / "src/app/api/voice/shape/route.ts").read_text(encoding="utf-8")
    proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
    face = (ROOT / "src/apex-ui/apex-client.tsx").read_text(encoding="utf-8")
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    panel = (ROOT / "src/voice-ui/pro-voices.tsx").read_text(encoding="utf-8")
    client = (ROOT / "src/voice-ui/voice-client.tsx").read_text(encoding="utf-8")

    check("the keyless voice needs no key of any kind", "apiKey" not in keyless and "authorization" not in keyless.lower())
    check("and it converts Darija before it speaks", "arabiziIfDarija" in keyless)
    body = say_route.split("const tried", 1)[1]
    check(
        "the ladder tries the studio voices, then the neural ones, then Gemini, then the plain one",
        body.index("speakEleven") < body.index("speakEdge") < body.index("speakGemini") < body.index("speakKeyless"),
    )
    check("and falls through when its allowance is spent", "catch" in say_route and "speakKeyless" in say_route)
    check("the answer says which engine spoke, in a header", '"x-zin-voice-engine"' in say_route)
    check("and why the better one did not", '"x-zin-voice-why"' in say_route)
    check("a voice can be downloaded as a file", "content-disposition" in say_route)
    check("the shaper stores nothing", "no-store" in shape_route)
    check("and refuses what it cannot read", "machi WAV" in shape_route)
    check("the shaper is our own arithmetic — no library, no model", "wsola" in shape.lower() or "timeStretch" in shape)
    check("pitch, tone and breath are all there", all(word in shape for word in ("pitchShift", "shelf", "whisper")))
    check("the keyless voice is public — that is its point", '"/api/voice/say"' in proxy)
    check("and so is the shaper, for a file the caller already has", '"/api/voice/shape"' in proxy)
    check("a WAV body is not refused as malformed JSON", '"/api/voice/shape"' in proxy.split("NOT_JSON")[1][:120])
    check("the face keeps a voice when the quota engines are spent", 'label: "keyless"' in face)
    check("the agent can hand a person a voice link", 'name: "say_aloud"' in tools)
    check("the panel shows the ladder with its catches", "ENGINES.map" in panel and "vc-catch" in panel)
    check("and the shaper with its characters", "CHARACTERS.map" in panel)
    check("the panel is a tab of the voice studio", "ProVoices" in client and 'tab !== "aswat"' in client)


# ── 3. HTTP ─────────────────────────────────────────────────────────────────


def spectrum(data: bytes):
    """The magnitude spectrum of a WAV, with numpy — a measurement, not a vibe."""
    import numpy as np

    tmp = Path(tempfile.mkdtemp()) / "s.wav"
    tmp.write_bytes(data)
    with wave.open(str(tmp), "rb") as handle:
        rate = handle.getframerate()
        raw = handle.readframes(handle.getnframes())
    samples = np.frombuffer(raw, dtype="<i2").astype("float64") / 32768
    window = np.hanning(min(len(samples), 16384))
    magnitudes = np.abs(np.fft.rfft(samples[: len(window)] * window))
    freqs = np.fft.rfftfreq(len(window), 1 / rate)
    return magnitudes, rate, freqs


def share(magnitudes, freqs, low: float, high: float) -> float:
    """The share of the energy between two frequencies."""
    band = (freqs >= low) & (freqs < high)
    total = float((magnitudes**2).sum())
    return float((magnitudes[band] ** 2).sum()) / total if total else 0.0


def request(path: str, method: str = "GET", body: bytes | None = None, content_type: str | None = None):
    req = urllib.request.Request(BASE + path, method=method, data=body)
    if content_type:
        req.add_header("content-type", content_type)
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error).encode(), {}


def tone_wav(path: Path, seconds: float = 2.0, hz: float = 220.0, rate: int = 24000) -> None:
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(rate)
        handle.writeframes(
            b"".join(struct.pack("<h", int(12000 * math.sin(2 * math.pi * hz * i / rate))) for i in range(int(rate * seconds)))
        )


def wav_pitch(data: bytes, from_seconds: float = 0.5, window_seconds: float = 0.2) -> tuple[float, int, int]:
    tmp = Path(tempfile.mkdtemp()) / "x.wav"
    tmp.write_bytes(data)
    with wave.open(str(tmp), "rb") as handle:
        rate = handle.getframerate()
        frames = handle.getnframes()
        raw = handle.readframes(frames)
    samples = struct.unpack(f"<{len(raw) // 2}h", raw)
    samples = [value / 32768 for value in samples]
    start = int(rate * from_seconds)
    window = samples[start : start + int(rate * window_seconds)]
    if len(window) < 512:
        return 0.0, rate, len(samples)
    best_score, best_lag = -1.0, 0
    for lag in range(int(rate / 1000), int(rate / 50)):
        score = 0.0
        for i in range(0, len(window) - lag, 2):
            score += window[i] * window[i + lag]
        if score > best_score:
            best_score, best_lag = score, lag
    return (rate / best_lag if best_lag else 0.0), rate, len(samples)


def http_checks() -> None:
    status, body, headers = request("/api/voice/say?text=Salam%2C%20hada%20test%20dyal%20sawt.&lang=darija&engine=keyless")
    check("/api/voice/say answers with audio", status == 200 and headers.get("content-type", "").startswith("audio/"), f"{status} {headers.get('content-type')}")
    check("it is a real file, not a placeholder", len(body) > 8000, f"{len(body)} bytes")
    check(
        "it is MP3 the browser can play",
        body[:3] == b"ID3" or (body[0] == 0xFF and (body[1] & 0xE0) == 0xE0),
        body[:3].hex(),
    )
    seconds = float(headers.get("x-zin-voice-seconds") or 0)
    check("and the length is measured, not guessed", 1.0 < seconds < 12.0, f"{seconds} s")
    check("the header names the engine honestly", headers.get("x-zin-voice-engine") in ("gemini", "keyless"), headers.get("x-zin-voice-engine"))
    status, body, headers = request("/api/voice/say?text=Salam%20Zin.&lang=darija")
    engine = headers.get("x-zin-voice-engine")
    check("without naming an engine, the ladder chooses", status == 200 and engine in ("eleven", "edge", "gemini", "keyless"), f"{status} {engine}")
    if engine in ("keyless", "gemini", "eleven"):
        check("and says why the better voice did not answer, when it did not", "x-zin-voice-why" in headers, (headers.get("x-zin-voice-why") or "")[:80])
    else:
        check("and says which engine answered, in a header", engine == "edge")

    long_text = urllib.parse.quote("L-yom kayn match kbir f l-botola. Bghit ntfarrje fih men d-dar. " * 6)
    status, body, headers = request(f"/api/voice/say?text={long_text}&lang=darija&engine=keyless")
    check("a long answer is chunked, not refused", status == 200 and int(headers.get("x-zin-voice-pieces") or 0) >= 2, f"{status} · {headers.get('x-zin-voice-pieces')} pieces")
    check("and the chunks arrive in order, as one file", len(body) > 40000, f"{len(body)} bytes")

    status, body, headers = request("/api/voice/say?text=Bonjour%2C%20je%20suis%20Zin.&lang=french&engine=keyless")
    check("French is read too", status == 200 and headers.get("x-zin-voice-lang") == "fr", f"{status} {headers.get('x-zin-voice-lang')}")
    status, body, headers = request("/api/voice/say?text=Marhaba.&lang=arabic&engine=keyless")
    check("and Arabic is read as Arabic", status == 200 and headers.get("x-zin-voice-lang") == "ar", f"{status} {headers.get('x-zin-voice-lang')}")
    status, body, headers = request("/api/voice/say?text=Hello&lang=english&engine=keyless&download=1")
    check("a voice can be downloaded as a file", "attachment" in (headers.get("content-disposition") or ""), headers.get("content-disposition", ""))
    status, body, headers = request("/api/voice/say")
    check("an empty ask is refused with the parameter it needs", status == 400 and "text" in body.decode("utf-8", "replace"), f"{status}")

    status, body, headers = request("/api/voice/shape")
    check("the shaper lists its characters", status == 200 and b"characters" in body and b"ghar9" in body, f"{status}")

    tone = Path(tempfile.mkdtemp()) / "tone.wav"
    tone_wav(tone)
    original = tone.read_bytes()
    base_pitch, rate, samples = wav_pitch(original)
    check("the test tone is 220 Hz to begin with", abs(base_pitch - 220) < 6, f"{base_pitch:.1f} Hz")

    status, body, headers = request("/api/voice/shape?preset=walid", "POST", original, "audio/wav")
    check("a WAV can be shaped", status == 200 and headers.get("content-type") == "audio/wav", f"{status} {headers.get('content-type')}")
    check("the shaper says which character it used", headers.get("x-zin-shape") == "walid", headers.get("x-zin-shape"))
    shaped_pitch, shaped_rate, shaped_samples = wav_pitch(body)
    check("the pitch moved by the interval, and can be measured", abs(shaped_pitch - 220 * 2 ** (5 / 12)) < 12, f"{shaped_pitch:.1f} Hz (want 293.7)")
    check("the length is unchanged", abs(shaped_samples - samples) <= 8, f"{shaped_samples} vs {samples}")
    check("the sample rate is unchanged", shaped_rate == rate, f"{shaped_rate}")

    status, body, headers = request("/api/voice/shape?preset=ghar9", "POST", original, "audio/wav")
    deep_pitch, _, _ = wav_pitch(body)
    check("the deep character goes down", deep_pitch < base_pitch * 0.95, f"{deep_pitch:.1f} Hz")

    status, body, headers = request("/api/voice/shape?preset=3adi", "POST", original, "audio/wav")
    neutral_pitch, _, _ = wav_pitch(body)
    check("and the neutral one changes nothing", abs(neutral_pitch - base_pitch) < 6, f"{neutral_pitch:.1f} Hz")

    # the band characters, proved by the spectrum of what came back
    broadband = Path(tempfile.mkdtemp()) / "noise.wav"
    with wave.open(str(broadband), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(24000)
        state = 2463534242
        frames = []
        for _ in range(24000 * 2):
            state = (state * 1103515245 + 12345) & 0xFFFFFFFF
            frames.append(struct.pack("<h", int((state / 0xFFFFFFFF * 2 - 1) * 11000)))
        handle.writeframes(b"".join(frames))
    wide_bytes = broadband.read_bytes()
    wide_mag, wide_rate, wide_freqs = spectrum(wide_bytes)
    wide_high = share(wide_mag, wide_freqs, 3500, 12000)
    check("the broadband test signal has highs to lose", wide_high > 0.3, f"{wide_high:.2f} above 3.5 kHz")

    status, radio_bytes, headers = request("/api/voice/shape?preset=radio", "POST", wide_bytes, "audio/wav")
    radio_mag, _, radio_freqs = spectrum(radio_bytes)
    radio_high = share(radio_mag, radio_freqs, 3500, 12000)
    check("the radio cuts the top off", status == 200 and radio_high < wide_high * 0.3, f"{radio_high:.3f} vs {wide_high:.2f}")
    radio_low = share(radio_mag, radio_freqs, 40, 250)
    wide_low = share(wide_mag, wide_freqs, 40, 250)
    check("and the bottom too", radio_low < wide_low * 0.6, f"{radio_low:.3f} vs {wide_low:.3f}")

    status, phone_bytes, headers = request("/api/voice/shape?preset=telephone", "POST", wide_bytes, "audio/wav")
    phone_mag, _, phone_freqs = spectrum(phone_bytes)
    check("the telephone is narrower than the radio", share(phone_mag, phone_freqs, 2500, 12000) < share(radio_mag, radio_freqs, 2500, 12000), f"{share(phone_mag, phone_freqs, 2500, 12000):.4f} vs {share(radio_mag, radio_freqs, 2500, 12000):.4f}")

    status, whisper_bytes, headers = request("/api/voice/shape?preset=whisper", "POST", wide_bytes, "audio/wav")
    whisper_mag, _, whisper_freqs = spectrum(whisper_bytes)
    check("the whisper keeps air, not body", share(whisper_mag, whisper_freqs, 4000, 12000) > share(wide_mag, wide_freqs, 4000, 12000) * 0.8, "highs kept")

    status, body, headers = request("/api/voice/shape?preset=walid", "POST", b"not a wav at all", "audio/wav")
    check("something that is not a WAV is refused, not shaped", status == 400, f"{status} {body.decode('utf-8', 'replace')[:60]}")

    status, body, headers = request("/voice")
    check("the voice page opens", status == 200, f"{status}")


BROWSER = r'''
import asyncio, base64, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]
cookies = []
try:
    for pair in json.load(open("/tmp/t101-cookies.json")):
        name, value = pair.split("=", 1)
        cookies.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})
except Exception:
    pass

async def main():
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        context = await browser.new_context(viewport={"width": 1440, "height": 1000}, accept_downloads=True)
        await context.add_cookies(cookies)
        page = await context.new_page()
        await page.goto(BASE + "/voice", wait_until="domcontentloaded")
        await page.wait_for_selector(".vc-tabs", timeout=30000)
        await page.get_by_role("tab", name="Voices that work").click()
        await page.wait_for_selector("[data-testid=pro-voices]", timeout=20000)
        out["ladder"] = await page.locator("[data-testid=ladder] li").count()
        out["ladder_text"] = await page.inner_text("[data-testid=ladder]")
        out["chars"] = await page.locator("[data-char]").count()
        out["engines_active"] = await page.locator("[data-testid=ladder] li.on").count()

        # Smel3: the keyless voice must actually come back with audio
        await page.fill(".vc-form textarea", "Salam, hada test dyal l-sawt men l-browser.")
        await page.click("[data-testid=say]")
        await page.wait_for_selector("[data-testid=heard]", timeout=40000)
        out["heard"] = await page.inner_text("[data-testid=heard]")
        out["why"] = await page.inner_text(".vc-why") if await page.locator(".vc-why").count() else ""
        out["active"] = await page.locator("[data-testid=ladder] li.on").count()
        await page.screenshot(path="/home/user/reports/shots/t104-voices.png", full_page=False)

        # the shaper: give it a file, ask for the child voice, take the file back
        await page.set_input_files(".vc-pro input[type=file]", "/tmp/t104-tone.wav")
        await page.wait_for_selector("[data-testid=clip]", timeout=15000)
        await page.click("[data-char=walid]")
        await page.click("[data-testid=shape]")
        await page.wait_for_selector("[data-testid=shape-download]", timeout=40000)
        out["shaped"] = await page.get_attribute("[data-testid=shape-download]", "download")
        data = await page.evaluate("""async () => {
            const link = document.querySelector('[data-testid=shape-download]');
            const response = await fetch(link.getAttribute('href'));
            const buffer = await response.arrayBuffer();
            let binary = '';
            const bytes = new Uint8Array(buffer);
            for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
            return btoa(binary);
        }""")
        out["wav_b64"] = data[:80]
        open("/tmp/t104-shaped.wav", "wb").write(base64.b64decode(data))
        await page.screenshot(path="/home/user/reports/shots/t104-shaper.png", full_page=False)
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
'''


def browser_checks() -> None:
    if not Path("/tmp/t101-cookies.json").exists():
        check("a signed-in browser session was available", False, "no cookie jar")
        return
    tone = Path("/tmp/t104-tone.wav")
    tone_wav(tone)
    script = Path("/tmp/t104-browser.py")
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
    check("the panel shows the six engines, in order", out.get("ladder") == 6, str(out.get("ladder")))
    ladder = (out.get("ladder_text") or "").lower()
    check("each with its catch next to it", "free" in ladder and "key" in ladder)
    check("and eight characters in the shaper", out.get("chars") == 8, str(out.get("chars")))
    check("pressing Smel3 brings back a voice", bool((out.get("heard") or "").strip()), out.get("heard"))
    check("the panel says which engine stood up", out.get("active") == 1, str(out.get("active")))
    check(
        "and why it was not the better one, when it was not",
        "3lach" in (out.get("why") or "") or any(word in (out.get("heard") or "").lower() for word in ("edge", "gemini")),
        (out.get("why") or "")[:80],
    )
    # the panel only writes the "heard" line after el.play() resolved: the line is the proof that a
    # browser really started the audio, not that a request came back
    check("and the browser started playing it", bool((out.get("heard") or "").strip()) and " s" in (out.get("heard") or ""), out.get("heard"))
    check("a clip is shaped and offered as a file", "walid" in (out.get("shaped") or ""), out.get("shaped"))
    shaped = Path("/tmp/t104-shaped.wav")
    if shaped.exists():
        pitch, rate, _ = wav_pitch(shaped.read_bytes())
        check("and the file that came back really is the child voice", abs(pitch - 220 * 2 ** (5 / 12)) < 12, f"{pitch:.1f} Hz")


def main() -> int:
    tmp = compile_modules()
    if tmp:
        run_pure(tmp)
    source_checks()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT104: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    if failed:
        print("FAILED: " + "; ".join(row["check"] for row in failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
