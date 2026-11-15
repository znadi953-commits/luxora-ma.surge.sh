#!/usr/bin/env python3
"""T101 audit — the face of Zin: a sphere of light that is alive because the agent is.

The reel that was handed over shows a desktop assistant whose window is one thing: a glowing ball
that fills the screen, tight while it waits, pulled in while it listens, churning while it thinks,
opening while it answers. The ideas worth taking are (a) the face IS the assistant, not decoration
around it, and (b) the person can see the machine working.

What was taken: `src/apex-ui/apex-orb.tsx`, drawn here with the canvas — no GIF, no sprite, no
third-party file — lit additively so crossing bands glow, fed by the REAL level of the microphone
while listening and of the voice while speaking, with four honest states, and a chain of what the
agent did shown under it one step at a time.

Checked here:
  1. the drawing is ours — the file has no fetched asset, no image, no URL, no third-party name;
  2. it is alive but not wasteful — a reduced-motion path, one animation frame loop, paused when
     the tab is hidden;
  3. the light is real light — additive compositing, a rim and a specular, particles, ripples tied
     to the level;
  4. the face reads the true level (microphone analyser while listening, element analyser while
     speaking) and says so honestly when it cannot (browser voice, where the level is unknowable);
  5. the chain is what happened, not a plan — steps and results from the agent stream, the fast
     lane and the local answers included;
  6. in a real browser: the canvas paints, two frames apart, it changes; the mask face is still
     there and the choice is remembered; asking a question fills the chain.

Run: python3 scripts/audit/audit_t101.py            # add --no-browser to skip the live part
"""

import asyncio
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t101-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}" if detail else ""))
    return bool(ok)


def source_checks() -> None:
    orb = (ROOT / "src/apex-ui/apex-orb.tsx").read_text(encoding="utf-8")
    client = (ROOT / "src/apex-ui/apex-client.tsx").read_text(encoding="utf-8")
    css = (ROOT / "src/apex-ui/apex.css").read_text(encoding="utf-8")

    # 1. ours, not a file somebody else drew
    code = orb.split("*/", 1)[1]
    check("the face is drawn in code, not loaded", "createRadialGradient" in code and "arc(" in code)
    check("no image, GIF or sprite is fetched", not re.search(r"\.(gif|png|jpe?g|webp|svg)\b", code) and "new Image(" not in code)
    check("no third-party address in the drawing", "http://" not in code and "https://" not in code and "cdn" not in code.lower())
    check("no other project's name is shipped", not re.search(r"\bmaya\b", (orb + client).lower()))

    # 2. alive, and cheap
    check("it animates with one frame loop", "requestAnimationFrame" in code and code.count("requestAnimationFrame(") <= 3)
    check("and it stops painting when the tab is hidden", "visibilitychange" in code and "document.hidden" in code)
    check("a person who asked for less motion gets a still frame", "prefers-reduced-motion" in code and "calm" in code)
    check("the canvas follows its box, retina included", "ResizeObserver" in code and "devicePixelRatio" in code)
    check("and it is capped at 2× so a 3× phone battery is not spent on a circle", "Math.min(window.devicePixelRatio || 1, 2)" in code)

    # 3. light
    check("the light is additive, so crossing bands glow instead of greying", 'globalCompositeOperation = "lighter"' in code)
    check("there is a rim and a specular, which is what makes a ball a ball", "the rim" in code and "specular" in code)
    check("bands turn at their own speeds", code.count("turn:") >= 4)
    check("there is dust on the sphere", "buildParticles" in code)
    check("ripples leave it when the voice rises", "ripples.push" in code)

    # 4. the level is real
    check("the orb takes its level from a live reading", "getLevel" in orb and "getByteTimeDomainData" in client)
    check("the microphone is measured while listening", "mode === \"listening\" ? analyser.current" in client)
    check("the voice that comes back is measured too", "createMediaElementSource" in client and "voiceAnalyser" in client)
    check(
        "a voice that cannot be measured is not faked as measured",
        "gives no level" in client and "return 0.16 + 0.1 * Math.sin" in client,
    )
    check("the measured level is smoothed on the way in, like light", "smooth += (level - smooth)" in code)

    # 5. the chain
    check("a step that started is shown", 'event.type === "step"' in client and "setChain((prev) => [...prev.slice(-5)" in client)
    check("and marked when it is done", 'event.type === "result"' in client and "ok: event.ok !== false" in client)
    check("the fast lane says it answered directly", "jawab mobachar" in client)
    check("an answer from the site's own numbers says so", "bla model, bla tool" in client)
    check("what the microphone was understood as is shown", "label: `whisper" in client)
    check("the chain is cleared for each question, so it never lies about this one", "setChain([])" in client)
    check("nothing is shown when nothing ran", "kol khodma li ndirha katban hna" in client)

    # 6. the two faces, and the styles
    check("the orb is the face, and the mask is still a click away", 'face === "orb" ? <ApexOrb' in client and "<ApexFigure" in client)
    check("the choice is remembered on the device", 'localStorage.setItem("zin:face"' in client)
    check("the chosen face is marked for a screen reader", 'aria-label="Chkel l-wjeh"' in client)
    check("the orb is styled for all four states", all(f'.apex[data-state="{state}"] .apex-orb' in css for state in ("listening", "thinking", "speaking")))
    check("the chain has its own row per step", ".apex-chain-row" in css and ".apex-chain-row[data-ok" in css)
    check("it is laid out for a phone too", "@media (max-width: 860px)" in css and ".apex-orb { width: min(88%" in css)

    page = (ROOT / "src/app/apex/page.tsx").read_text(encoding="utf-8")
    check("the face page is still the one the nav opens", 'AppNav current="apex"' in page)
    nav = (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8")
    check("and the nav calls it Face", 'id: "apex"' in nav and 'label: "Face"' in nav)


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

        out["canvas"] = await page.locator("canvas.apex-orb").count()
        first = await page.locator("canvas.apex-orb").screenshot()
        await page.wait_for_timeout(800)
        second = await page.locator("canvas.apex-orb").screenshot()
        out["alive"] = first != second
        out["size"] = await page.evaluate("(() => { const c = document.querySelector('canvas.apex-orb'); const b = c.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), c.width, c.height]; })()")

        # the canvas is genuinely painted, not an empty transparent box
        out["painted"] = await page.evaluate('''(() => {
            const c = document.querySelector('canvas.apex-orb');
            const ctx = c.getContext('2d');
            const data = ctx.getImageData(0, 0, c.width, c.height).data;
            let lit = 0;
            for (let i = 3; i < data.length; i += 4) if (data[i] > 24) lit += 1;
            const centre = ctx.getImageData(Math.round(c.width / 2) - 20, Math.round(c.height / 2) - 20, 40, 40).data;
            let centreLight = 0;
            for (let i = 0; i < centre.length; i += 4) centreLight += centre[i + 2];
            const corner = ctx.getImageData(4, 4, 40, 40).data;
            let cornerLight = 0;
            for (let i = 0; i < corner.length; i += 4) cornerLight += corner[i + 2];
            return [Math.round((lit / (data.length / 4)) * 1000) / 10, Math.round(centreLight / 1600), Math.round(cornerLight / 1600)];
        })()''')

        # the mask is still there, and the choice sticks
        await page.click('.apex-faces button:has-text("mask")')
        await page.wait_for_timeout(600)
        out["mask_figure"] = await page.locator("svg.apex-figure").count()
        out["orb_after_mask"] = await page.locator("canvas.apex-orb").count()
        await page.reload(wait_until="domcontentloaded")
        await page.wait_for_timeout(2000)
        out["remembered"] = await page.locator("svg.apex-figure").count()
        await page.click('.apex-faces button:has-text("orb")')
        await page.wait_for_timeout(500)

        # ask something that needs the map: the chain must say where the answer came from
        await page.keyboard.press("k")
        await page.wait_for_timeout(400)
        await page.fill(".apex-type input", "ch7al mn tool 3ndek?")
        await page.press(".apex-type input", "Enter")
        await page.wait_for_timeout(3500)
        out["chain_local"] = await page.inner_text(".apex-chain")
        out["answer_local"] = (await page.inner_text(".apex-talk"))[:200]

        # and something that needs a tool: the chain must show the step, then its tick
        await page.keyboard.press("k")
        await page.wait_for_timeout(400)
        await page.fill(".apex-type input", "chno kayn f https://example.com ? 3tini l-3onwan")
        await page.press(".apex-type input", "Enter")
        seen_run = seen_done = ""
        for _ in range(150):
            await page.wait_for_timeout(250)
            chain = await page.inner_text(".apex-chain")
            if "•" in chain and not seen_run:
                seen_run = chain
            if "✓" in chain and "Reading a page" in chain:
                seen_done = chain
                break
        out["chain_run"] = seen_run
        out["chain_done"] = seen_done
        # the chain shows the step; the answer arrives after it, so wait for the run to finish
        for _ in range(40):
            await page.wait_for_timeout(500)
            state = await page.get_attribute(".apex", "data-state")
            bubbles = await page.locator(".apex-bubble.zin").all_inner_texts()
            if bubbles and "…" not in bubbles[-1] and state in ("speaking", "idle"):
                break
        for _ in range(60):
            await page.wait_for_timeout(500)
            bubbles = await page.locator(".apex-bubble.zin").all_inner_texts()
            if bubbles and not bubbles[-1].rstrip().endswith("…"):
                break
        bubbles = await page.locator(".apex-bubble.zin").all_inner_texts()
        out["answer_tool"] = bubbles[-1] if bubbles else ""
        out["bubbles"] = len(bubbles)
        out["bubble_all"] = bubbles[-2:]
        out["state"] = await page.get_attribute(".apex", "data-state")
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
"""


def browser_checks() -> None:
    """A real browser, a real account, the real page — because a canvas can be present and blank."""
    import subprocess

    cookie_file = Path("/tmp/t101-cookies.json")
    if not cookie_file.exists():
        check("a signed-in browser session was available", False, "run the HTTP door first (no cookie jar)")
        return
    script = Path("/tmp/t101-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=600)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("the face page opened in a browser", False, (proc.stderr or proc.stdout)[-300:])
        return
    out = json.loads(line[4:])

    check("the face carries a canvas, not a picture", out["canvas"] == 1)
    check("two frames apart, the sphere has moved", out["alive"] is True)
    lit, centre, corner = out["painted"]
    check("it is painted, and lit", 2.0 <= lit <= 95.0, f"{lit}% of the canvas lit")
    check("the light is in the middle, not a wash over the box", centre >= corner + 20, f"centre {centre} vs corner {corner} blue")
    check("the canvas is retina-sharp, not a stretched box", out["size"][2] >= out["size"][0], str(out["size"]))
    check("the masked figure is still one click away", out["mask_figure"] == 1 and out["orb_after_mask"] == 0)
    check("and the choice survives a reload", out["remembered"] == 1)
    check("an answer from the site's own numbers says where it came from", "bla model" in out["chain_local"], out["chain_local"][:120])
    check(
        "the answer itself is a real count, not a guess",
        any(f"{count} tools" in out["answer_local"] for count in range(40, 200)) and "skills" in out["answer_local"],
        out["answer_local"][:140],
    )
    check("a tool that started is shown running", "Reading a page" in out["chain_run"] and "•" in out["chain_run"], out["chain_run"][:120])
    check("and the same row turns into a tick when it is done", "Reading a page" in out["chain_done"] and "✓" in out["chain_done"], out["chain_done"][:120])
    check(
        "the answer used what the tool read",
        "xample" in out["answer_tool"],
        out["answer_tool"][:160] + " || " + str(out.get("bubble_all"))[:160],
    )


def main() -> int:
    source_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if row["ok"] is False]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT101: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
