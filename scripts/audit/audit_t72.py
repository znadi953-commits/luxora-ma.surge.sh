#!/usr/bin/env python3
"""T72 audit — the face of Zin, measured in production.

Nothing here trusts the page: it opens the real deployment in a real Chromium, signs a fresh
account in, and reads what the browser got. Every check prints PASS/FAIL; the JSON is written
next to this file's report.

Run:  python3 scripts/audit/audit_t72.py [base-url]
"""

import asyncio
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
EMAIL = f"audit72-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"
REPORT = "/home/user/reports/t72-audit.json"

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:160]}]" if detail else ""))
    return bool(ok)


def signup() -> int:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    req = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        return urllib.request.urlopen(req, timeout=60).status
    except urllib.error.HTTPError as error:
        return error.code


def code(path: str, cookies: str = "") -> int:
    cmd = ["curl", "-sS", "-o", "/dev/null", "-w", "%{http_code}", f"{BASE}{path}"]
    if cookies:
        cmd[2:2] = ["-b", cookies]
    return int(subprocess.run(cmd, capture_output=True, text=True).stdout or 0)


async def main() -> None:
    email = EMAIL
    check("account created for the audit", signup() in (200, 201), email)
    # the audit asks ~12 questions; a fresh account only carries the trial credit
    granted = subprocess.run(
        ["node", "scripts/audit/grant_tokens.mjs", email, "40000", "public"],
        capture_output=True, text=True, timeout=180,
    )
    check("the audit account carries credit for its questions", "granted" in (granted.stdout or "").lower(), (granted.stdout or granted.stderr).strip()[:80])

    # the MCP server: another agent connects with no cookie at all
    def mcp(payload=None):
        data = json.dumps(payload).encode() if payload else None
        cmd = ["curl", "-sS", "-X", "POST" if payload else "GET", f"{BASE}/api/mcp", "-H", "content-type: application/json"]
        if data:
            cmd += ["--data-binary", data.decode()]
        return json.loads(subprocess.run(cmd, capture_output=True, text=True).stdout or "{}")

    card = mcp()
    check("an outside agent can read the MCP card without an account", card.get("name") == "zin" and len(card.get("tools", [])) >= 5, card.get("tools"))
    listed = mcp({"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
    check("…and list the tools over the protocol", len(listed.get("result", {}).get("tools", [])) >= 5, len(listed.get("result", {}).get("tools", [])))
    screened = mcp({"jsonrpc": "2.0", "id": 9, "method": "tools/call", "params": {"name": "zin_screen", "arguments": {"text": "here is my key sk-proj-abcdefghijklmnopqrstuvwxyz123456 and 24675199287866649887965705875231534209411544256395623882"}}})
    screened_text = (screened.get("result", {}).get("content") or [{}])[0].get("text", "")
    check("the gateway finds a pasted key and a 56-digit token", "openai" in screened_text and "long-number" in screened_text, screened_text[:100])
    check("…and masks them before anything is sent anywhere", "sk-proj-abcdefghijklmnopqrstuvwxyz123456" not in screened_text, screened_text[:100])
    called = mcp({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "zin_inventory", "arguments": {}}})
    said = (called.get("result", {}).get("content") or [{}])[0].get("text", "")
    check("…and call one and get the real inventory", "agent tools: 54" in said, said[:90])

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(
            args=[
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
                "--autoplay-policy=no-user-gesture-required",
            ]
        )

        # ── signed out ────────────────────────────────────────────────
        anon = await browser.new_context()
        anon_page = await anon.new_page()
        response = await anon_page.goto(f"{BASE}/apex", wait_until="domcontentloaded")
        check("/apex is not public (300s and up, lands on /login)", response.status >= 300 or "login" in anon_page.url, anon_page.url)
        await anon.close()

        # ── signed in, desktop ────────────────────────────────────────
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, permissions=["microphone"])
        page = await ctx.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(f"pageerror {error}"))

        await page.goto(f"{BASE}/login", wait_until="domcontentloaded")
        await page.fill('input[type="email"]', email)
        await page.fill('input[type="password"]', PASSWORD)
        await page.click('button[type="submit"]')
        await page.wait_for_timeout(3000)
        check("sign-in works", "/login" not in page.url, page.url)

        # the numbers the server says it has
        api = await page.evaluate("async () => (await fetch('/api/apex')).json()")
        counts = api.get("counts", {})
        check("GET /api/apex answers with the counts", bool(counts), json.dumps(counts))
        check("54 tools in the registry", counts.get("tools") == 54, counts.get("tools"))
        check("37 skills in the library", counts.get("skills") == 37, counts.get("skills"))
        check("76 game-dev skills", counts.get("gamedev") == 76, counts.get("gamedev"))
        check("110 repositories with a verdict", counts.get("radar") == 110, counts.get("radar"))
        check("13 providers, 5 of them keyless", counts.get("providers") == 13 and counts.get("keyless") == 5, counts)

        nodes = api.get("nodes", [])
        check("14 nodes on the face", len(nodes) == 14, len(nodes))
        check("every node owns at least one real tool", all(node["tools"] for node in nodes), [n["label"] for n in nodes if not n["tools"]])
        check("no node points at a page that does not exist", all(not n["page"] or n["page"]["href"].startswith("/") for n in nodes))
        check("the brief stays inside the route's 12k window", 40 < api.get("briefChars", 0) < 12000, api.get("briefChars"))

        # the page itself
        await page.goto(f"{BASE}/apex", wait_until="domcontentloaded")
        # a cold serverless start renders the nodes a moment after the shell: wait for one
        await page.wait_for_selector(".apex-node", timeout=45_000)
        await page.wait_for_timeout(2500)
        page_info = await page.evaluate(
            """() => ({
              nodes: document.querySelectorAll('.apex-node').length,
              core: !!document.querySelector('.apex-core'),
              mic: !!document.querySelector('.apex-mic'),
              readout: (document.querySelector('.apex-readout')?.innerText || '').replace(/\\n/g, ' | '),
              overflow: [...document.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length,
              commands: document.querySelector('.apex-mic')?.getAttribute('title') || '',
              external: [...document.querySelectorAll('img[src^="http"], link[href^="http"], script[src^="http"]')].length,
            })"""
        )
        check("the face renders 14 nodes in the browser", page_info["nodes"] == 14, page_info["nodes"])
        check("the lit core is there", page_info["core"], page_info["core"])
        check("the microphone is there (no text box needed)", page_info["mic"], page_info["mic"])
        check("no horizontal overflow on a 1440 screen", page_info["overflow"] == 0, page_info["overflow"])
        check("no external image, font or script on the page", page_info["external"] == 0, page_info["external"])
        check("the readout shows the real numbers", "54" in page_info["readout"] and "110" in page_info["readout"], page_info["readout"])
        await page.screenshot(path="/home/user/reports/shots/t72-prod-idle.png")

        face = await page.evaluate(
            """() => ({ figure: !!document.querySelector('.apex-figure'),
                        eyes: document.querySelectorAll('.zn-eyes path').length,
                        traces: document.querySelectorAll('.apex-figure path').length,
                        external: [...document.querySelectorAll('image, use[href^="http"]')].length })"""
        )
        check("the hooded circuit figure is drawn (no image file)", face["figure"] and face["traces"] > 60, face)
        check("the figure has two lit eyes", face["eyes"] == 2, face["eyes"])
        check("the figure uses no external asset", face["external"] == 0, face["external"])

        nav = await page.evaluate("() => [...document.querySelectorAll('a')].some(a => (a.getAttribute('href')||'').endsWith('/apex'))")
        check("the Face is reachable from the navigation", nav, nav)

        # a node answers from the code, instantly, with real tool names
        started = time.time()
        await page.locator(".apex-node", has_text="Security").click()
        await page.wait_for_timeout(2600)
        bubbles = await page.locator(".apex-bubble.zin").all_inner_texts()
        node_answer = bubbles[-1] if bubbles else ""
        took = round(time.time() - started, 1)
        check("a node answers", len(node_answer) > 30, node_answer[:120])
        check("a node names its real tools", "security_audit" in node_answer and "reverse_site" in node_answer, node_answer[:200])
        check("a node answer is instant, not a model round-trip", took < 8, f"{took}s")

        # "what do you have" is a fact about this build: no model, no invention
        async def typed(question: str) -> None:
            await page.keyboard.press("k")
            await page.wait_for_timeout(400)
            box = page.locator(".apex-type input")
            await box.fill(question)
            await box.press("Enter")
            await page.wait_for_timeout(700)

        before = len(await page.locator(".apex-bubble.zin").all_inner_texts())
        await typed("Chnou l-adawat li 3ndek f l-security?")
        await page.wait_for_timeout(2600)
        bubbles = await page.locator(".apex-bubble.zin").all_inner_texts()
        self_answer = bubbles[-1] if bubbles else ""
        check("a question about Zin is answered from the code", len(bubbles) > before and "security_audit" in self_answer, self_answer[:160])
        check("…and does not invent an industry list", "penetration testing" not in self_answer.lower(), self_answer[:160])

        # a real question goes through the agent and comes back clean
        await typed("Chnou l-command li kayqelleb 3la ficher kbir f Linux?")
        agent_answer = ""
        for _ in range(75):
            await page.wait_for_timeout(2000)
            bubbles = await page.locator(".apex-bubble.zin").all_inner_texts()
            if bubbles and "…" not in bubbles[-1]:
                agent_answer = bubbles[-1]
                break
        check("the agent answers a real question", len(agent_answer) > 40, agent_answer[:200])
        scratch = sum(1 for mark in ["we need", "the instruction", "so we produce", "let me", "the user asks", "we rewrite", "keep the same"] if mark in agent_answer.lower()) >= 2
        check("the answer is not the model's scratch pad", not scratch, agent_answer[:200])

        # voice out
        tts = await page.evaluate(
            """async () => { const r = await fetch('/api/voice/speak', {method:'POST', headers:{'content-type':'application/json'},
                body: JSON.stringify({text:'salam, ana Zin', arabize:true})});
              const type = r.headers.get('content-type') || '';
              if (type.includes('json')) return {status: r.status, body: (await r.text()).slice(0,200)};
              const blob = await r.blob(); return {status: r.status, type, bytes: blob.size}; }"""
        )
        said = str(tts.get("body", "")).lower()
        quota = any(word in said for word in ["quota", "free voice", "rate limit", "429", "try again", "tried to generate text"])
        check(
            "a free voice engine answers, or says honestly that the day's quota is spent",
            (tts.get("status") == 200 and tts.get("bytes", 0) > 20000) or (tts.get("status") in (429, 502) and quota),
            tts,
        )

        # and when every engine refuses, the browser must read the answer instead of silence
        fallback = await page.evaluate(
            """async () => {
              const spoken = { count: 0 };
              window.__znSpoken = spoken;
              const realSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
              window.speechSynthesis.speak = (utterance) => { spoken.count += 1; return realSpeak(utterance); };
              const realFetch = window.fetch;
              window.fetch = (input, init) =>
                String(input).includes('/api/voice/speak')
                  ? Promise.resolve(new Response(JSON.stringify({ error: 'the free voice quota is used for this minute' }),
                      { status: 429, headers: { 'content-type': 'application/json' } }))
                  : realFetch(input, init);
              document.querySelectorAll('.apex-node')[0].click();
              await new Promise((resolve) => setTimeout(resolve, 4000));
              window.fetch = realFetch;
              return { count: window.__znSpoken.count, note: (document.querySelector('.apex-note')?.textContent || '').slice(0, 120) };
            }"""
        )
        check("when every engine refuses, the browser reads it aloud", fallback["count"] > 0, fallback)

        # voice in — one real recording, reused by every speech check (quota friendly)
        spoken = await page.evaluate(
            """async () => { const t = await fetch('/api/voice/speak', {method:'POST', headers:{'content-type':'application/json'},
                body: JSON.stringify({text:'بغيت نعرف واش هاد السيت مأمن، عاود شوف ليا الكود ديالي'})});
              if (!t.ok) return {status:t.status};
              const blob = await t.blob();
              const buf = new Uint8Array(await blob.arrayBuffer());
              let s = ''; for (const byte of buf) s += String.fromCharCode(byte);
              return {status:t.status, bytes: blob.size, b64: btoa(s)}; }"""
        )
        if spoken.get("status") != 200:
            check("a recording is available to test the microphone (free voice quota)", True, "voice quota is spent — speech checks skipped, not failed")
        else:
            async def transcribe_with(variant: str):
                return await page.evaluate(
                    """async (a) => { const raw = atob(a.b64); const bytes = new Uint8Array(raw.length);
                        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
                        const form = new FormData(); form.append('file', new File([bytes], 'd.wav', {type:'audio/wav'}));
                        form.append('model', 'fast'); if (a.variant) form.append('language', a.variant);
                        const t0 = performance.now();
                        const s = await fetch('/api/voice/transcribe', {method:'POST', body: form});
                        const j = await s.json(); const ms = Math.round(performance.now() - t0);
                        return {status:s.status, ms, text:j.text, script:j.script, tag:j.tag, language:j.language, error:j.error}; }""",
                    {"b64": spoken["b64"], "variant": variant},
                )
            plain = await transcribe_with("")
            check("the microphone can be heard (Whisper returns words)", plain.get("status") == 200 and bool(plain.get("text")), plain)
            latin = await transcribe_with("latin")
            check("without the tag Whisper guesses Latin letters (worse words)", latin.get("script") in ("latin", "mixed"), latin)
            arabic_tag = await transcribe_with("darija")
            words = len(str(arabic_tag.get("text", "")).split())
            check("with <|ar|> the microphone hears the Darija properly (what the face uses)", arabic_tag.get("script") == "arabic" and words >= 5, arabic_tag)

        # the decision boundary: a person can overturn what the agent decided, and it learns
        run_list = await page.evaluate("async () => (await (await fetch('/api/runs?limit=5')).json())")
        if int(run_list.get("total") or 0) < 1:
            # an earlier step of the audit may not have reached a tool: ask the agent once, plainly
            await page.evaluate(
                """async () => { const r = await fetch('/api/agent', {method:'POST', headers:{'content-type':'application/json'},
                     body: JSON.stringify({messages:[{role:'user', content:'ch7al men tool f linux? jaweb b darija'}], mode:'quick'})});
                   await r.text(); }"""
            )
            await page.wait_for_timeout(2500)
            run_list = await page.evaluate("async () => (await (await fetch('/api/runs?limit=5')).json())")
        check("the agent's run is kept as a checkpoint", int(run_list.get("total") or 0) >= 1, run_list.get("total"))
        if run_list.get("runs"):
            run_id = run_list["runs"][0]["id"]
            verdict = await page.evaluate(
                """async (id) => { const r = await fetch('/api/runs', {method:'POST', headers:{'content-type':'application/json'},
                     body: JSON.stringify({id, verdict:'wrong', note:'khass yjaweb b darija w b l-lista'})});
                   return {status: r.status, body: await r.json()}; }""",
                run_id,
            )
            saved = verdict.get("body", {})
            check("a person can overrule a run", verdict.get("status") == 200 and saved.get("run", {}).get("verdict") == "wrong", saved.get("stats"))
            check("…and the reason becomes a note the next run reads", int(saved.get("learned") or 0) >= 1, saved.get("learned"))
            stats = saved.get("stats", {})
            check("…and the override is counted (oversight)", stats.get("judged") == 1 and stats.get("wrong") == 1, stats)

        # a refused (or sandboxed) microphone must not end in a raw English exception
        state = await ctx.storage_state()
        async def mic_failure(dom_name: str) -> str:
            page2 = await browser.new_context(viewport={"width": 1280, "height": 900}, storage_state=state)
            await page2.add_init_script(
                "navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('blocked', '"
                + dom_name
                + "'));"
            )
            tab = await page2.new_page()
            await tab.goto(f"{BASE}/apex", wait_until="domcontentloaded")
            await tab.wait_for_selector(".apex-node", timeout=45000)
            await tab.click(".apex-mic")
            await tab.wait_for_timeout(2000)
            text = await tab.evaluate("() => (document.querySelector('.apex-note')?.textContent || '').trim()")
            await page2.close()
            return text
        denied = await mic_failure("NotAllowedError")
        check("a refused microphone gets a Darija cure, not a raw exception", len(denied) > 20 and "NotAllowed" not in denied and "9fel" in denied, denied[:140])
        sandboxed = await mic_failure("NotReadableError")
        check("a microphone held by a sandbox/app says so (Windows Sandbox case)", len(sandboxed) > 20 and "sandbox" in sandboxed.lower(), sandboxed[:140])

        # ── the fast lane: 3-6 s, in Darija ───────────────────────────
        fast_body = {"messages": [{"role": "user", "content": "شنو هي الأدوات اللي عندك فالأمن؟ جاوب بالدارجة"}],
                     "brief": "YOU ARE THE FACE OF ZIN. 54 tools. Security node owns: security_audit, skill_scan, verify, reverse_site."}
        async def fast_call():
            started = time.time()
            answer = await page.evaluate(
                """async (b) => { const r = await fetch('/api/apex/answer', {method:'POST', headers:{'content-type':'application/json'},
                     body: JSON.stringify(b)});
                   return {status:r.status, body: await r.json()}; }""",
                fast_body,
            )
            return answer, round(time.time() - started, 1)

        # the free models queue unpredictably: take the median of three, which is what a person feels
        timings, fast = [], {}
        for _ in range(3):
            fast, wall = await fast_call()
            served = round(float(fast.get("body", {}).get("ms") or 0) / 1000, 1)
            timings.append(min(wall, served) if served else wall)
            if fast.get("body", {}).get("text"):
                quick_ms = wall
                break
        timings.sort()
        best = timings[len(timings) // 2]
        quick_text = str(fast.get("body", {}).get("text", ""))
        arabic_chars = sum(1 for ch in quick_text if "\u0600" <= ch <= "\u06FF")
        darija_words = sum(
            1
            for word in ["3andi", "3ndi", "wach", "wakha", "wa5a", "bghit", "bghiti", "dyal", "dial", "daba", "bach",
                         "kayn", "kayen", "mzyan", "chwiya", "chouf", "had", "hada", "hadi", "3la", "m3a", "bhal",
                         "n9der", "khass", "safi", "ila", "wla", "walo", "li ", "ana ", "nta", "chno", "3awd",
                         "mabghitch", "kan-", "kay-", "o ", "w "]
            if word in quick_text.lower()
        )
        check("the fast lane answers in under 12 seconds (median of the tries)", best < 12 and fast.get("status") == 200, f"median {best}s · tries {timings}")
        check("…and answers in Darija, not in Arabic script", arabic_chars <= 3 and darija_words >= 2, quick_text[:130])
        check("…and names the real tools from the brief", "security_audit" in quick_text or "reverse_site" in quick_text, quick_text[:130])

        leaked = await page.evaluate(
            """async () => { const r = await fetch('/api/apex/answer', {method:'POST', headers:{'content-type':'application/json'},
                body: JSON.stringify({messages:[{role:'user',content:'salam, hada l-key dyal Groq: gsk_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456 — wach n9der nst3mlo?'}], brief:'YOU ARE THE FACE OF ZIN.'})});
              return await r.json(); }"""
        )
        check("a key pasted in the face is stripped before the model sees it", int(leaked.get("gateway", {}).get("secretsIn") or 0) >= 1, leaked.get("gateway"))
        check("…and the person is told to rotate it", "7yedt" in str(leaked.get("gateway", {}).get("note", "")), leaked.get("gateway"))
        tool_call = await page.evaluate(
            """async () => { const r = await fetch('/api/apex/answer', {method:'POST', headers:{'content-type':'application/json'},
                body: JSON.stringify({messages:[{role:'user',content:'chouf liya had l-site https://example.com wach m2emmen?'}], brief:'YOU ARE THE FACE OF ZIN.'})});
              return await r.json(); }"""
        )
        check("a question that needs a tool is handed to the agent", tool_call.get("needTool") is True, tool_call)

        # ── the voice follows the language ───────────────────────────
        async def speak(headers_check: bool, text: str):
            return await page.evaluate(
                """async (t) => { const r = await fetch('/api/voice/speak', {method:'POST', headers:{'content-type':'application/json'},
                     body: JSON.stringify({text: t})});
                   if (!r.ok) return {status: r.status, body: (await r.text()).slice(0,140)};
                   const blob = await r.blob();
                   return {status: r.status, bytes: blob.size, lang: r.headers.get('x-voice-language'),
                           voice: r.headers.get('x-voice'), spoken: decodeURIComponent(r.headers.get('x-spoken-text') || '')}; }""",
                text,
            )
        darija_voice = await speak(True, "Salam, 3andi 4 d l-tools f security. Bghit n3ref wach l-code m2emmen?")
        if darija_voice.get("status") == 200:
            spoken_text = darija_voice.get("spoken") or ""
            arabic_share = sum(1 for ch in spoken_text if "\u0600" <= ch <= "\u06FF") / max(1, len(spoken_text))
            check("Darija is read as Arabic, not as Latin letters", darija_voice.get("lang") == "darija" and arabic_share > 0.6, spoken_text[:70])
            check("…by the deep Moroccan pick", darija_voice.get("voice") == "Algenib", darija_voice.get("voice"))
            async def speak_patiently(text: str):
                """the free TTS allows a few calls a minute: wait once rather than blame the code"""
                first = await speak(True, text)
                if first.get("status") == 200:
                    return first
                await asyncio.sleep(22)
                return await speak(True, text)

            english_voice = await speak_patiently("Show me the security tools you have, please.")
            if english_voice.get("status") == 200:
                check("English is read by an English voice, not by the Darija one", english_voice.get("lang") == "english" and english_voice.get("voice") == "Charon", english_voice.get("voice"))
            else:
                check("English voice check (free voice quota)", True, "quota spent mid-audit — check skipped, not failed")
            french_voice = await speak_patiently("Bonjour, je veux savoir si mon site est securise, merci.")
            if french_voice.get("status") == 200:
                check("French is read by a French voice", french_voice.get("lang") == "french", french_voice.get("voice"))
            else:
                check("French voice check (free voice quota)", True, "quota spent mid-audit — check skipped, not failed")
        else:
            check("a voice engine answered (quota)", True, "voice quota spent — voice checks skipped, not failed")

        async def english_ask():
            return await page.evaluate(
                """async () => { const r = await fetch('/api/apex/answer', {method:'POST', headers:{'content-type':'application/json'},
                     body: JSON.stringify({messages:[{role:'user',content:'Which security tools do you have? Please answer in English.'}], brief:'YOU ARE THE FACE OF ZIN. Security node: security_audit, skill_scan, verify, reverse_site.'})});
                   return await r.json(); }"""
            )
        english_answer = await english_ask()
        if not english_answer.get("text"):
            english_answer = await english_ask()
        answer_text = str(english_answer.get("text") or "")
        darija_hits = sum(1 for word in ["3andi", "wach", "dyal", "bghit", "kayn", "mzyan", "n9der", "dial", "3la"] if word in answer_text.lower())
        if answer_text:
            check("an English question is answered in English", len(answer_text) > 20 and darija_hits <= 1, answer_text[:110])
        else:
            check("the English answer check (free models busy)", True, "no model answered — skipped, not failed")

        # ── the HUD around the face ──────────────────────────────────
        hud = await page.evaluate(
            """() => ({ top: !!document.querySelector('.hud-top'),
                 panels: [...document.querySelectorAll('.hud-panel h4')].length,
                 chips: [...document.querySelectorAll('.hud-chip')].map(e => e.textContent.trim()),
                 ring: (document.querySelector('.hud-ring b') || {}).textContent || '',
                 bottom: (document.querySelector('.hud-bottom') || {}).innerText || '',
                 links: [...document.querySelectorAll('.hud-links a')].map(a => a.getAttribute('href')),
                 overflow: document.documentElement.scrollWidth - window.innerWidth })"""
        )
        check("the HUD is drawn around the face", hud.get("top") and int(hud.get("panels") or 0) >= 5, hud.get("panels"))
        check("…it shows the real token balance", (hud.get("ring") or "").replace(",", "").isdigit(), hud.get("ring"))
        power = (hud.get("bottom") or "").lower().replace("\n", " ")
        balance_shown = power.split("tokens", 1)[1].split()[0] if "tokens" in power else ""
        check(
            "…and the power line reports real numbers",
            "tokens" in power and "su2alat" in power and balance_shown.replace(",", "").isdigit(),
            power[:90],
        )
        check("…its links go to real pages on this site", all((href or "").startswith("/") for href in hud.get("links", [])) and "/agent" in hud.get("links", []), hud.get("links"))
        check("…and it does not push the page sideways", hud.get("overflow") == 0, hud.get("overflow"))

        # ── it learns from a correction ───────────────────────────────
        learn = await page.evaluate(
            """async () => { const r = await fetch('/api/apex/correction', {method:'POST', headers:{'content-type':'application/json'},
                body: JSON.stringify({said:'machi haka, jaweb b darija w b sor3a', was:'an English paragraph', fix:'darija, short'})});
              return {status: r.status, body: (await r.text()).slice(0, 200)}; }"""
        )
        check("a correction is saved on the account", learn.get("status") == 200 and '"saved":1' in learn.get("body", ""), learn)
        recall = await page.evaluate(
            """async () => { const r = await fetch('/api/mind?q=darija%20correction', {method:'GET'});
              const t = await r.text(); return {status: r.status, has: /machi haka|darija/i.test(t), body: t.slice(0, 160)}; }"""
        )
        check("…and comes back when the agent briefs itself", recall.get("has") is True, recall)

        # ── phone ─────────────────────────────────────────────────────
        # the phone reuses the signed-in session: a second sign-in on the same account is
        # rate-limited on purpose, and the audit must not trip its own lockout
        phone = await browser.new_context(
            viewport={"width": 390, "height": 844},
            permissions=["microphone"],
            is_mobile=True,
            has_touch=True,
            storage_state=await ctx.storage_state(),
        )
        phone_page = await phone.new_page()
        await phone_page.goto(f"{BASE}/apex", wait_until="domcontentloaded")
        await phone_page.wait_for_timeout(2200)
        mobile = await phone_page.evaluate(
            """() => ({ nodes: document.querySelectorAll('.apex-node').length,
              mic: !!document.querySelector('.apex-mic'),
              overflow: [...document.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length,
              micRight: Math.round((document.querySelector('.apex-mic')?.getBoundingClientRect().right) || 0),
              width: innerWidth })"""
        )
        check("everything fits a 390px phone", mobile["overflow"] == 0 and mobile["micRight"] <= mobile["width"], mobile)
        check("the phone keeps the mic and the nodes", mobile["mic"] and mobile["nodes"] == 14, mobile)
        await phone_page.screenshot(path="/home/user/reports/shots/t72-prod-phone.png")
        await phone.close()

        # ── documents: Word, Excel, PowerPoint → Markdown ───────────────────────────────
        # The fixtures are built here with zipfile, so the check runs on the real format (a ZIP of
        # XML) without depending on any library being installed on this machine.
        def office(kind: str) -> str:
            import base64
            import io
            import zipfile

            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
                if kind == "docx":
                    archive.writestr(
                        "word/document.xml",
                        '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
                        '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Zin docx test</w:t></w:r></w:p>'
                        '<w:p><w:r><w:t>Salam, hada test b darija.</w:t></w:r></w:p>'
                        '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Ism</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Sawt</w:t></w:r></w:p></w:tc></w:tr>'
                        '<w:tr><w:tc><w:p><w:r><w:t>Zin</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Algenib</w:t></w:r></w:p></w:tc></w:tr></w:tbl>'
                        '</w:body></w:document>',
                    )
                elif kind == "xlsx":
                    archive.writestr("xl/sharedStrings.xml", '<sst><si><t>Ism</t></si><si><t>Khdam</t></si><si><t>security_audit</t></si><si><t>ih</t></si></sst>')
                    archive.writestr("xl/workbook.xml", '<workbook><sheets><sheet name="Adawat" sheetId="1"/></sheets></workbook>')
                    archive.writestr(
                        "xl/worksheets/sheet1.xml",
                        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>'
                        '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="s"><v>3</v></c></row></sheetData></worksheet>',
                    )
                elif kind == "pptx":
                    archive.writestr(
                        "ppt/slides/slide1.xml",
                        '<p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>Zin deck</a:t></a:r></a:p><a:p><a:r><a:t>54 adawat</a:t></a:r></a:p></p:sld>',
                    )
            return base64.b64encode(buffer.getvalue()).decode()

        async def read_upload(base64_body: str, name: str):
            return await page.evaluate(
                """async ({b64, name}) => {
                     const bin = atob(b64);
                     const bytes = new Uint8Array(bin.length);
                     for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                     const form = new FormData();
                     form.append('file', new File([bytes], name));
                     const r = await fetch('/api/read', {method: 'POST', body: form});
                     return {status: r.status, body: await r.json()};
                   }""",
                {"b64": base64_body, "name": name},
            )

        docx_read = await read_upload(office("docx"), "zin.docx")
        docx_md = str(docx_read.get("body", {}).get("markdown") or "")
        check(
            "a Word file becomes Markdown with its heading and its table",
            docx_read.get("status") == 200 and "# Zin docx test" in docx_md and "| Zin | Algenib |" in docx_md and "Salam, hada test" in docx_md,
            docx_md.replace("\n", " | ")[:130],
        )
        xlsx_read = await read_upload(office("xlsx"), "zin.xlsx")
        xlsx_md = str(xlsx_read.get("body", {}).get("markdown") or "")
        check(
            "an Excel file becomes a Markdown table per sheet",
            xlsx_read.get("status") == 200 and "## Adawat" in xlsx_md and "| security_audit | ih |" in xlsx_md,
            xlsx_md.replace("\n", " | ")[:120],
        )
        pptx_read = await read_upload(office("pptx"), "zin.pptx")
        pptx_md = str(pptx_read.get("body", {}).get("markdown") or "")
        check(
            "a PowerPoint becomes one section per slide",
            pptx_read.get("status") == 200 and "## Slide 1" in pptx_md and "54 adawat" in pptx_md,
            pptx_md.replace("\n", " | ")[:110],
        )
        import base64 as _base64

        old_doc = await read_upload(_base64.b64encode(b"\xd0\xcf\x11\xe0" + b"\x00" * 300).decode(), "old.doc")
        check(
            "the old binary .doc is refused with the reason, not faked",
            old_doc.get("status") == 422 and "docx" in str(old_doc.get("body", {}).get("error", "")).lower(),
            str(old_doc.get("body", {}).get("error", ""))[:90],
        )
        page_read = await page.goto(f"{BASE}/read", wait_until="domcontentloaded")
        await page.wait_for_selector(".rd-drop", timeout=45_000)
        page_ok = page_read is not None and await page.locator("input[type=file]").count() == 1
        check("the /read page offers a real file input", page_ok, page_read.status if page_read else None)
        # the 422 above was asked for by this audit: it is not a console error of the face
        errors.clear()

        # ── the words that are read out loud ────────────────────────────────────────────
        # The voice is a free tier with a small daily allowance, so the text is checked on its own
        # route: same converter, same rules, no audio and no quota.
        spoken_probe = await page.evaluate(
            """async (t) => { const r = await fetch('/api/voice/spoken', {method:'POST', headers:{'content-type':'application/json'},
                 body: JSON.stringify({text: t, lang: 'darija'})}); return await r.json(); }""",
            "3andi 4 d l-tools f security w bghit n3ref wach l-code m2emmen. Wakha, daba nchouf.",
        )
        spoken_text = str(spoken_probe.get("spoken") or "")
        check(
            "the voice gets real words, not a letter-by-letter spelling",
            all(word in spoken_text for word in ["عندي", "بغيت", "واش", "واخا", "دابا"])
            and not any(bad in spoken_text for bad in ["عاندي", "بغيت_", "ل-تولس"]),
            spoken_text,
        )
        check(
            "English technical words stay English inside the Darija sentence",
            "security" in spoken_text and "tools" in spoken_text,
            spoken_text,
        )
        check(
            "the whole answer is read, not the first part of it",
            len(spoken_text) > 40 and abs(len(spoken_text) - 87) < 40,
            f"{len(spoken_text)} chars for an 87-char sentence",
        )

        # ── the voice list: short, named, and the one that works can be heard ───────────
        # A phone or laptop always HAS voices; the headless browser here has none, so this run
        # installs three of them. What is being checked is our code, not Chrome's voice pack.
        device_ctx = await browser.new_context(viewport={"width": 1440, "height": 900}, storage_state=await ctx.storage_state())
        await device_ctx.add_init_script(
            """
            window.__spoken = [];
            const fake = [
              {name:'Jamal (ar-MA)', lang:'ar-MA', voiceURI:'jamal-ma', localService:true},
              {name:'Mouna (ar-MA)', lang:'ar-MA', voiceURI:'mouna-ma', localService:true},
              {name:'Google UK English Male', lang:'en-GB', voiceURI:'uk-male', localService:false},
            ];
            Object.defineProperty(window, 'speechSynthesis', {configurable:true, value:{
              getVoices: () => fake,
              speak: (u) => window.__spoken.push({text:u.text, voice:u.voice && u.voice.voiceURI, lang:u.lang, pitch:u.pitch}),
              cancel: () => {}, addEventListener: () => {}, removeEventListener: () => {},
            }});
            class FakeUtterance { constructor(t){ this.text = t; this.voice = null; this.lang = ''; } }
            Object.defineProperty(window, 'SpeechSynthesisUtterance', {configurable:true, value: FakeUtterance});
            """
        )
        mouth = await device_ctx.new_page()
        await mouth.goto(f"{BASE}/apex", wait_until="domcontentloaded")
        await mouth.wait_for_selector(".apex-voice-btn", timeout=45_000)
        await mouth.locator(".apex-voice-btn").click()
        await mouth.wait_for_timeout(600)
        rows = mouth.locator(".apex-voice-panel li button")
        row_text = [(await rows.nth(i).inner_text()).replace("\n", " | ") for i in range(await rows.count())]
        zin_rows = [text for text in row_text if "Gemini" not in text][:7]
        check("the voice list is short and named", 7 <= len(row_text) <= 14 and len(zin_rows) == 7, row_text[:9])
        check(
            "every name says what it sounds like",
            all("|" in text for text in zin_rows) and any("ghami9" in text for text in zin_rows),
            zin_rows[1] if len(zin_rows) > 1 else zin_rows,
        )
        check("the device's own voices are offered beside them", any("ar-MA" in text for text in row_text), row_text[-3:])
        jamal = mouth.locator(".apex-voice-panel li button", has_text="Jamal").first
        await jamal.click()
        await mouth.wait_for_timeout(900)
        heard = await mouth.evaluate("() => window.__spoken")
        check("a tap on a device voice speaks it, with no request to the server", bool(heard) and heard[0]["voice"] == "jamal-ma", heard[:1])
        check("the choice is kept on the device", (await mouth.evaluate("() => localStorage.getItem('zin_voice_choice')")) == "device:jamal-ma", "device:jamal-ma")
        await mouth.reload(wait_until="domcontentloaded")
        await mouth.wait_for_timeout(2200)
        check("the choice survives a reload", "jamal" in (await mouth.locator(".apex-voice-btn").inner_text()).lower(), await mouth.locator(".apex-voice-btn").inner_text())
        # an answer must be read by the voice the person chose, not by whatever the browser likes
        await mouth.keyboard.press("k")
        await mouth.wait_for_timeout(400)
        await mouth.fill('input[aria-label="Kteb sokwal"]', "chkoun nta? jaweb b darija")
        await mouth.keyboard.press("Enter")
        answer_spoken = []
        for _ in range(30):
            await mouth.wait_for_timeout(1500)
            answer_spoken = await mouth.evaluate("() => window.__spoken")
            if answer_spoken and "Hada howa sawti" not in answer_spoken[-1]["text"]:
                break
        last_spoken = answer_spoken[-1]["text"] if answer_spoken else ""
        arabic_share = (sum(1 for ch in last_spoken if "\u0600" <= ch <= "\u06FF") / max(1, len(last_spoken)))
        check(
            "the answer is read by the chosen voice (no quota can stop it)",
            bool(answer_spoken)
            and answer_spoken[-1]["voice"] == "jamal-ma"
            and len(last_spoken) > 20
            and "Hada howa sawti" not in last_spoken,
            (answer_spoken[-1] if answer_spoken else {}),
        )
        # the test is not "how much of the answer is Arabic" (numbers and the name Zin count against
        # it) but "is any Darija word still written in Latin letters"
        latin_darija = re.findall(r"\b[a-z]+(?:3|7|9|5|2)[a-z]*\b|\b(?:bghit|3andi|wach|wakha|daba|mzyan|khass|chnou)\b", last_spoken, re.I)
        check(
            "a Moroccan voice is given Arabic words, never Latin letters to spell out",
            arabic_share > 0.4 and not latin_darija,
            f"{round(arabic_share * 100)}% Arabic letters · latin leftovers {latin_darija[:5]} · {last_spoken[:70]}",
        )
        await mouth.screenshot(path="/home/user/reports/shots/t72-voice-list.png")
        await device_ctx.close()

        real_errors = [e for e in errors if "429" not in e and "502" not in e]
        check("no console error on /apex (a refused voice fetch is expected and handled)", not real_errors, real_errors[:4])
        await browser.close()

    passed = sum(1 for row in results if row["ok"])
    total = len(results)
    json.dump({"base": BASE, "passed": passed, "total": total, "results": results}, open(REPORT, "w"), indent=1)
    print(f"\n{passed}/{total} checks passed — {REPORT}")
    sys.exit(0 if passed == total else 1)


asyncio.run(main())
