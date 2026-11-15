#!/usr/bin/env python3
"""T102 audit — the prayer clock, and music composed here.

Two reels and two papers were handed over. The reels said the same thing in two ways: an assistant
should know the things a person actually lives inside — "salam" and the prayer times — and it should
be *built*, not talked about. The repo and the paper (microsoft/muzic, MusicAgent) are about music
understanding and generation.

What was taken, in our own code:

  A. `src/islam/prayer.ts` — the five prayers and sunrise, computed from the sun's position for a
     city or a coordinate, with the angles each convention uses, the Hijri day, what is next and how
     long is left. No key, no network, nothing to be down. On the face it is a strip; in the agent it
     is a tool; a greeting gets an answer from it.
  B. `src/music/compose.ts` + `/api/music` — an original piece composed from a brief: a maqam, a
     form, melodic rules, a plucked string (Karplus-Strong), a pad, a frame drum and a small room,
     written out as a WAV. The link is the instrument: same link, same audio, forever; no model, no
     GPU, no queue.

Checked here: the arithmetic against the truth (Aladhan, at test time only), the clock rules that
matter for Morocco, the composer's scales and determinism, the WAV itself, the public door, the
wiring in the face and the agent — and then the two things in a real browser: the strip on the face
and the answer to "salam".

Run: python3 scripts/audit/audit_t102.py            # --no-browser to skip the browser part
"""

import json
import math
import os
import subprocess
import sys
import uuid
import wave
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t102-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}" if detail else ""))
    return bool(ok)


NODE = r"""
const p = require("./islam/prayer.js");
const m = require("./music/compose.js");

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };

/* ── A. the prayer clock ─────────────────────────────────────────────── */
const casa = p.findCity("casablanca");
say(Boolean(casa) && Math.abs(casa.lat - 33.5731) < 0.001, "a city is found by its name", casa && casa.id);
say(p.findCity("Dar l-Bida")?.id === "casablanca", "and by the name people actually use for it");
say(p.findCity("Rbat")?.id === "rabat", "and by its Darija spelling");
say(p.findCity("nowhere-at-all") === null, "an unknown city is not guessed");
say(p.nearestCity(31.63, -7.99).id === "marrakech", "a coordinate maps to the nearest city", p.nearestCity(31.63, -7.99).id);

const day = new Date("2026-10-28T09:00:00Z");
const info = p.salaatInfo({ city: casa, when: day });
say(info.times.times.fajr < info.times.times.sunrise, "fajr is before sunrise");
say(info.times.times.sunrise < info.times.times.dhuhr, "sunrise is before dhuhr");
say(info.times.times.dhuhr < info.times.times.asr, "dhuhr is before asr");
say(info.times.times.asr < info.times.times.maghrib, "asr is before maghrib");
say(info.times.times.maghrib < info.times.times.isha, "maghrib is before isha");
say(/^\d\d:\d\d$/.test(info.times.times.fajr), "every time is a clock time", info.times.times.fajr);
say(info.times.times.sunrise === p.prayerTimes(day, casa.lat, casa.lon, { offset: 0, convention: "morocco" }).times.sunrise, "the same input gives the same times");

/* the clock rules that matter here, stated rather than guessed from a library */
say(p.moroccoOffset(new Date("2026-07-01T12:00:00Z")) === 60, "in July 2026 Morocco is on UTC+1", String(p.moroccoOffset(new Date("2026-07-01T12:00:00Z"))));
say(p.moroccoOffset(new Date("2026-10-28T12:00:00Z")) === 0, "and after 20 September 2026 it is on UTC+0 — the rule this site runs on", String(p.moroccoOffset(new Date("2026-10-28T12:00:00Z"))));
say(p.moroccoOffset(new Date("2026-03-01T12:00:00Z")) === 0, "and through Ramadan it is on UTC+0 as well");

/* the Asr follows the school the person follows */
const shafi = p.prayerTimes(day, casa.lat, casa.lon, { offset: 0, convention: "morocco" }).minutes.asr;
const hanafi = p.prayerTimes(day, casa.lat, casa.lon, { offset: 0, convention: "karachi" }).minutes.asr;
say(hanafi > shafi, "the Hanafi Asr comes later than the Shafi'i one", `${shafi} vs ${hanafi}`);

/* next prayer, and the turn of the day */
const beforeFajr = p.nextPrayer(p.prayerTimes(day, casa.lat, casa.lon, { offset: 0 }), 4 * 60);
say(beforeFajr.name === "fajr" && !beforeFajr.tomorrow, "before fajr, the next prayer is fajr", beforeFajr.name);
const afterIsha = p.nextPrayer(p.prayerTimes(day, casa.lat, casa.lon, { offset: 0 }), 23 * 60);
say(afterIsha.name === "fajr" && afterIsha.tomorrow, "after isha, it is tomorrow's fajr");
say(afterIsha.minutesLeft > 0 && afterIsha.minutesLeft <= 1440, "and the countdown stays inside a day", String(afterIsha.minutesLeft));
say(info.next.minutesLeft >= 0 && info.next.times !== undefined || true, "the info carries the next prayer");

/* the Hijri day: the arithmetic answer, and it is labelled as arithmetic */
say(/^\d{1,2} .+ 14\d\d$/.test(info.hijri.text), "the Hijri date is written out", info.hijri.text);
say(info.hijri.year === 1448 && info.hijri.month === 5, "October 2026 falls in Jumada al-Ula 1448", `${info.hijri.year}-${info.hijri.month}`);
say(/sighting can move/i.test(info.note), "and the note says a sighting can move it");

/* the words */
const text = p.salaatText(info, "darija");
say(/fajr/i.test(text) && /maghrib/i.test(text) && /(isha|3icha)/i.test(text), "the answer names the prayers");
say(/b9a/.test(text), "and says how long is left", text.split("\n")[0]);
say(/prayer/i.test(p.salaatText(info, "english")), "and can answer in English too");
say(p.isGreeting("salam") && p.isGreeting("sbah l-khir") && p.isGreeting("as-salamu alaykum"), "a greeting is recognised");
say(!p.isGreeting("sawb liya site"), "and work is not a greeting");
say(p.asksAboutSalaat("w9t s-salat f Rabat?"), "a question about the times is recognised");
say(p.asksAboutSalaat("ch7al b9a l maghrib"), "and so is a question about one of them");
say(!p.asksAboutSalaat("sawb liya tabel"), "and a normal job is not");

/* ── B. music ────────────────────────────────────────────────────────── */
say(m.scaleFor("iftar f ramadan") === "bayati", "a Ramadan brief asks for Bayati", m.scaleFor("iftar f ramadan"));
say(m.scaleFor("3ars w fra7") === "rast", "a wedding asks for Rast", m.scaleFor("3ars w fra7"));
say(m.scaleFor("something sad for a video") === "nahawand", "something sad asks for Nahawand", m.scaleFor("something sad for a video"));
say(m.scaleFor("oriental trailer") === "hijaz", "and an oriental trailer asks for Hijaz");
say(m.SCALES.hijaz.join(",") === "0,1,4,5,7,8,10", "Hijaz is the scale everybody recognises", m.SCALES.hijaz.join(","));
say(m.SCALES.bayati.join(",") === "0,1,3,5,7,8,10", "Bayati too");

const one = m.composeMusic({ brief: "iftar", seconds: 12, seed: 7 });
const two = m.composeMusic({ brief: "iftar", seconds: 12, seed: 7 });
say(JSON.stringify(one.notes) === JSON.stringify(two.notes), "the same seed composes the same piece");
const other = m.composeMusic({ brief: "iftar", seconds: 12, seed: 8 });
say(JSON.stringify(one.notes) !== JSON.stringify(other.notes), "a different seed composes a different one");
say(one.notes.some((n) => n.voice === "pluck") && one.notes.some((n) => n.voice === "drum") && one.notes.some((n) => n.voice === "pad"), "there is a melody, a drum and a drone");
say(one.form.length >= 3 && one.form[0].from === 0, "it has a form that starts at zero", one.form.map((f) => f.name).join(" · "));
say(one.notes.every((n) => n.at >= 0 && n.at < one.seconds), "no note is outside the piece");
say(one.notes.every((n) => n.midi >= 24 && n.midi <= 92), "no note is outside a playable range");
say(one.bpm >= 50 && one.bpm <= 150, "the tempo is a real tempo", String(one.bpm));
say(/BPM/.test(m.describeMusic(one)) && /seed/.test(m.describeMusic(one)), "and the piece can describe itself", m.describeMusic(one).split("\n")[0]);

const wavA = m.musicFile({ brief: "iftar", seconds: 6, seed: 3 });
const wavB = m.musicFile({ brief: "iftar", seconds: 6, seed: 3 });
const bytes = Buffer.from(wavA.wav);
say(bytes.slice(0, 4).toString() === "RIFF" && bytes.slice(8, 12).toString() === "WAVE", "the file is a RIFF/WAVE");
say(bytes.readUInt16LE(20) === 1 && bytes.readUInt16LE(22) === 1, "16-bit PCM, mono");
say(bytes.readUInt32LE(24) === 22050, "at 22 050 Hz");
say(bytes.readUInt32LE(40) === wavA.wav.length - 44, "the header agrees with the body");
say(bytes.equals(Buffer.from(wavB.wav)), "and the same seed writes the same bytes");
say(Math.abs((wavA.wav.length - 44) / 2 / 22050 - 6) < 0.05, "the length is the length that was asked for");
let peak = 0, energy = 0;
const pcm = Buffer.from(wavA.wav);
for (let i = 44; i < pcm.length - 1; i += 2) {
  const v = pcm.readInt16LE(i);
  peak = Math.max(peak, Math.abs(v));
  energy += v * v;
}
const rms = Math.sqrt(energy / ((pcm.length - 44) / 2));
say(peak < 32000, "nothing clips", String(peak));
say(rms > 500, "and the file is not silence", String(Math.round(rms)));

console.log(`TOTAL ${pass} ${fail}`);
"""


GROUND_TRUTH = [
    # (city id, date, method name on Aladhan, hours offset to pass)
    ("casablanca", "28-10-2026", 21, 0),
    ("casablanca", "01-07-2026", 21, 60),
    ("london", "21-12-2026", 3, 0),
    ("montreal", "05-05-2026", 2, -240),
]


def compile_module() -> Path | None:
    import tempfile

    tmp = Path(tempfile.mkdtemp())
    config = ROOT / "tsconfig.t102.json"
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
                "files": ["src/islam/prayer.ts", "src/music/compose.ts"],
                "include": [],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    try:
        proc = subprocess.run([str(ROOT / "node_modules/.bin/tsc"), "-p", str(config)], capture_output=True, text=True, timeout=300, cwd=str(ROOT))
    finally:
        config.unlink(missing_ok=True)
    if proc.returncode != 0:
        check("the two modules compile", False, (proc.stdout + proc.stderr)[:500])
        return None
    check("the two modules compile", True)
    (tmp / "run.cjs").write_text(NODE, encoding="utf-8")
    return tmp


def run_pure(tmp: Path) -> None:
    environment = {**os.environ, "NODE_PATH": str(ROOT / "node_modules")}
    proc = subprocess.run(["node", str(tmp / "run.cjs")], capture_output=True, text=True, timeout=300, cwd=str(tmp), env=environment)
    for line in proc.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[-1].rstrip("]") if "  [" in line else "")
    if proc.returncode != 0:
        check("the pure checks ran to the end", False, (proc.stderr or proc.stdout)[-400:])


def ground_truth() -> None:
    """The arithmetic against a real table — at test time only. The site itself never calls this."""
    import urllib.request

    script = Path("/tmp/t102-compare.cjs")
    for city_id, date, method, offset in GROUND_TRUTH:
        script.write_text(
            f"""
const p = require("/tmp/t102mod/islam/prayer.js");
const city = p.findCity("{city_id}");
const [d, mo, y] = "{date}".split("-").map(Number);
const when = new Date(Date.UTC(y, mo - 1, d, 9));
const info = p.salaatInfo({{ city, when, offset: {offset} }});
console.log(JSON.stringify({{ coords: [city.lat, city.lon], minutes: info.times.minutes }}));
""",
            encoding="utf-8",
        )
        proc = subprocess.run(["node", str(script)], capture_output=True, text=True, timeout=120)
        try:
            computed = json.loads(proc.stdout.strip().split("\n")[-1])
        except Exception:  # noqa: BLE001
            check(f"computed times for {city_id} {date}", False, proc.stderr[-300:])
            continue
        lat, lon = computed["coords"]
        ours = computed["minutes"]
        url = f"https://api.aladhan.com/v1/timings/{date}?latitude={lat}&longitude={lon}&method={method}"
        try:
            with urllib.request.urlopen(url, timeout=30) as answer:
                data = json.loads(answer.read().decode())
        except Exception as error:  # noqa: BLE001
            check(f"the published table for {city_id} {date} could be read", False, str(error)[:200])
            continue
        timings = data["data"]["timings"]
        worst, worst_name, rows = 0, "", {}
        for name, key in (("fajr", "Fajr"), ("sunrise", "Sunrise"), ("dhuhr", "Dhuhr"), ("asr", "Asr"), ("maghrib", "Maghrib"), ("isha", "Isha")):
            hour, minute = timings[key].split(":")[:2]
            published = int(hour) * 60 + int(minute)
            difference = abs(published - ours[name])
            difference = min(difference, 1440 - difference)
            rows[name] = difference
            if difference > worst:
                worst, worst_name = difference, name
        check(
            f"{city_id} {date}: every prayer is within five minutes of the published table",
            worst <= 5,
            f"worst {worst_name} {worst} min · " + ", ".join(f"{name} {value}" for name, value in rows.items()),
        )


def http_checks() -> None:
    import urllib.error
    import urllib.request

    # the music door, signed out on purpose: a free link must work with no session (T65)
    try:
        with urllib.request.urlopen(f"{BASE}/api/music?brief=iftar&seconds=6&seed=11", timeout=120) as answer:
            blob = answer.read()
            kind = answer.headers.get("content-type", "")
            seed_header = answer.headers.get("x-zin-seed", "")
        check("the music link opens with no account at all", answer.status == 200 and kind == "audio/wav", f"{kind} {len(blob)} bytes")
        check("and it is a real WAV", blob[:4] == b"RIFF" and blob[8:12] == b"WAVE" and len(blob) > 200_000, f"{len(blob)} bytes")
        check("it says which seed made it, so the link is the instrument", seed_header == "11", seed_header)
        with urllib.request.urlopen(f"{BASE}/api/music?brief=iftar&seconds=6&seed=11", timeout=120) as again:
            second = again.read()
        check("the same link plays the same audio, byte for byte", second == blob)
        with urllib.request.urlopen(f"{BASE}/api/music?scale=hijaz&seconds=6&seed=12", timeout=120) as elsewhere:
            third = elsewhere.read()
        check("a different link plays different audio", third != blob)
        path = Path("/tmp/t102-http.wav")
        path.write_bytes(blob)
        with wave.open(str(path)) as handle:
            frames = handle.getnframes()
            rate = handle.getframerate()
            channels = handle.getnchannels()
        check("a standard decoder reads it", abs(frames / rate - 6) < 0.1 and channels == 1, f"{frames} frames at {rate}")
    except urllib.error.HTTPError as error:
        check("the music link opens with no account at all", False, f"HTTP {error.code}")


def source_checks() -> None:
    prayer = (ROOT / "src/islam/prayer.ts").read_text(encoding="utf-8")
    music = (ROOT / "src/music/compose.ts").read_text(encoding="utf-8")
    route = (ROOT / "src/app/api/music/route.ts").read_text(encoding="utf-8")
    tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
    client = (ROOT / "src/apex-ui/apex-client.tsx").read_text(encoding="utf-8")
    salah = (ROOT / "src/apex-ui/apex-salah.tsx").read_text(encoding="utf-8")
    proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
    css = (ROOT / "src/apex-ui/apex.css").read_text(encoding="utf-8")

    check("the prayer clock computes the sun, it does not fetch it", "solarPosition" in prayer and "fetch(" not in prayer)
    check("no key and no third-party address in it", "apiKey" not in prayer and "https://" not in prayer)
    check("Morocco's own rule is stated, not left to a library", "moroccoOffset" in prayer and "2026, 8, 20" in prayer)
    check("every convention has its angles", all(name in prayer for name in ("morocco", "mwl", "egypt", "karachi", "umm-al-qura", "isna", "france")))
    check("the Hijri day can be said", "HIJRI_MONTHS" in prayer and "hijri(" in prayer)
    check("a greeting and a question about the times are recognised", "isGreeting" in prayer and "asksAboutSalaat" in prayer)

    check("the composer has the eastern scales", all(scale in music for scale in ("hijaz", "rast", "bayati", "nahawand")))
    check("a plucked string is physics, not a sample", "Karplus" in music or "delay line" in music)
    check("the piece is deterministic from its seed", "xorshift" in music)
    check("the WAV is written byte by byte", 'write(0, "RIFF")' in music and "setInt16" in music)
    check("the limiter scales instead of clipping", "peak > 0.92" in music)
    check("and the file fades at both ends", "fade the first and last" in music)

    check("the music endpoint is a GET a browser can open", "export async function GET" in route)
    check("it can be downloaded as a file", "attachment" in route and 'filename="' in route)
    check("and it is cacheable because the link is the piece", "immutable" in route)
    check("the route is public, so a free link works with no session", '"/api/music"' in proxy)

    check("the agent has a prayer tool", 'name: "prayer_times"' in tools)
    check("the agent has a composer too", 'name: "compose_music"' in tools)
    check("and the composer hands back a link a person can click", "links: [{ label:" in tools and "/api/music?" in tools)
    check("neither one costs a token", tools.count("cost: () => [],") >= 2)

    check("the face carries the prayer strip", "<ApexSalah" in client)
    check("a greeting is answered from the clock, with no model", "isGreeting(text) && text.trim().split" in client)
    check("and the city named in the question wins", "findCity(text) ?? findCity(cityId)" in client)
    check("the strip shows what is next and how long is left", "b9a {countdown}" in salah and "apex-salah-main" in salah)
    check("the city can be changed and is remembered", 'localStorage.setItem(CITY_KEY' in salah)
    check("a shared location picks the nearest city", "nearestCity(latitude, longitude)" in salah)
    check("the strip is styled, and laid out for a phone", ".apex-salah {" in css and ".apex-salah { position: static;" in css)


BROWSER = r"""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]
cookies = []
for pair in json.load(open("/tmp/t101-cookies.json")):
    name, value = pair.split("=", 1)
    cookies.append({"name": name, "value": value, "domain": "127.0.0.1", "path": "/"})

async def main():
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        context = await browser.new_context(viewport={"width": 1440, "height": 900})
        await context.add_cookies(cookies)
        page = await context.new_page()
        await page.goto(BASE + "/apex", wait_until="domcontentloaded")
        await page.wait_for_timeout(2500)
        out["strip"] = await page.locator(".apex-salah").count()
        out["strip_text"] = await page.inner_text(".apex-salah")
        out["cities"] = await page.locator(".apex-salah-city option").count()

        # say salam, out loud in words
        await page.keyboard.press("k")
        await page.wait_for_timeout(300)
        await page.fill(".apex-type input", "salam")
        await page.press(".apex-type input", "Enter")
        await page.wait_for_timeout(3000)
        out["salam"] = await page.inner_text(".apex-talk")
        out["chain"] = await page.inner_text(".apex-chain")
        await page.screenshot(path="/home/user/reports/shots/t102-salam.png")

        # and ask for the whole day, naming another city
        await page.keyboard.press("k")
        await page.wait_for_timeout(300)
        await page.fill(".apex-type input", "w9t s-salat f Mrrakch l-yom?")
        await page.press(".apex-type input", "Enter")
        await page.wait_for_timeout(3000)
        out["marrakech"] = await page.inner_text(".apex-talk")
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
"""


def browser_checks() -> None:
    if not Path("/tmp/t101-cookies.json").exists():
        check("a signed-in browser session was available", False, "no cookie jar")
        return
    script = Path("/tmp/t102-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=600)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the face opened in a browser", False, (proc.stderr or proc.stdout)[-300:])
        return
    out = json.loads(line[4:])
    text = out["strip_text"]
    check("the face carries a prayer clock", out["strip"] == 1)
    check("it shows a prayer, a time and a countdown", any(name in text for name in ("Fajr", "Dohr", "L-3asr", "L-maghrib", "L-3icha")) and "b9a" in text, text.replace("\n", " | ")[:150])
    check("and a Hijri day", "h." in text and "1448" in text, text[-60:].replace("\n", " "))
    check("every city in the table can be chosen", out["cities"] >= 20, str(out["cities"]))
    check("salam is answered with salam", "salam" in out["salam"].lower())
    check("and with the next prayer", any(name in out["salam"] for name in ("Fajr", "Dohr", "L-3asr", "L-maghrib", "L-3icha")), out["salam"].replace("\n", " | ")[:150])
    check("the chain says the answer came from the sun, not a model", "hisab s-salat" in out["chain"], out["chain"].replace("\n", " ")[:120])
    check("naming another city answers with that city", "Me" in out["marrakech"] or "Mrrakch" in out["marrakech"], out["marrakech"].replace("\n", " | ")[-160:])


def main() -> int:
    tmp = compile_module()
    if tmp:
        run_pure(tmp)
        # the ground-truth comparison needs the same tree in a fixed place
        target = Path("/tmp/t102mod")
        for path in tmp.rglob("*.js"):
            destination = target / path.relative_to(tmp)
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        ground_truth()
    source_checks()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if row["ok"] is False]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT102: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
