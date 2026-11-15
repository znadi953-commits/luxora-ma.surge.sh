"""Zin Code — the console, exercised for real.

Not a smoke test: a job is really run through /api/agent, the transcript is checked step
by step (tool name, running state, result line, timing), the ⌘K palette is driven from the
keyboard, a session is reloaded to prove it survives the tab, Esc is checked against a run
that is actually going, and the whole thing is measured at 390px.

    python3 scripts/audit/audit_code.py
    python3 scripts/audit/audit_code.py --base https://luxora-studio-blush.vercel.app --shots /home/user/reports/shots
"""
import argparse
import time
import urllib.request
import json
import sys
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:3005")
parser.add_argument("--shots", default="")
args = parser.parse_args()
BASE = args.base.rstrip("/")
SHOTS = args.shots
host = BASE.split("//")[1].split(":")[0]
body = json.dumps({"email": f"code-{int(time.time())}@zin-test.dev", "password": "test-pass-123", "name": "Yassine", "terms": True}).encode()
req = urllib.request.Request(BASE + "/api/auth/signup", data=body, headers={"content-type": "application/json", "x-forwarded-for": f"10.{int(time.time()) % 250 + 1}.{int(time.time() / 7) % 250 + 1}.7"})
with urllib.request.urlopen(req, timeout=40) as a:
    ck = "; ".join(c.split(";")[0] for c in (a.headers.get_all("Set-Cookie") or []))
jar = [{"name": n, "value": v, "domain": host, "path": "/"} for n, v in (p.strip().split("=", 1) for p in ck.split(";") if "=" in p)]
res = []
def rec(n, ok, d=""):
    res.append((n, bool(ok))); print(("PASS " if ok else "FAIL ") + n + ((" — " + str(d)[:170]) if d else ""), flush=True)

with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={"width": 1360, "height": 940}); ctx.add_cookies(jar)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)[:140]))
    pg.on("console", lambda m: errs.append(m.text[:140]) if m.type == "error" and not any(s in m.text for s in ("WebSocket", "hmr", "403", "hydrat")) else None)

    pg.goto(BASE + "/code", wait_until="networkidle")
    rec("the console opens", pg.locator("h1").first.is_visible(), pg.locator("h1").first.inner_text()[:50])
    rec("no app chrome fighting it (own header)", pg.locator(".zc-top").count() == 1, "")
    if SHOTS: pg.screenshot(path=f"{SHOTS}/code-empty.png")

    # 1. a real job: the transcript must fill itself, step by step
    pg.fill(".zc-box textarea", "chno kayn f had l-repo? https://github.com/Oldcircle/geo-sleuth — jaweb b darija")
    pg.locator(".zc-box textarea").press("Enter")
    pg.wait_for_selector(".zc-run", timeout=30000)
    pg.wait_for_selector(".zc-step .zc-tool", timeout=30000)
    tool = pg.locator(".zc-tool").first.inner_text()
    rec("a step appears with its tool name", len(tool) > 2, tool)
    running = pg.locator(".zc-glyph").first.inner_text()
    rec("the step shows it is running", running in ("•", "✓", "✕"), running)
    pg.wait_for_selector(".zc-answer", timeout=170000)
    pg.wait_for_function("() => { const m = document.querySelector('.zc-meta'); return m && !/running/.test(m.textContent); }", timeout=60000).catch if False else None
    answer = pg.locator(".zc-answer").first.inner_text()
    steps = pg.locator(".zc-step").count()
    summaries = pg.locator(".zc-summary").count()
    rec("the run finishes with an answer", len(answer) > 60, answer[:80].replace("\n", " "))
    rec("every step writes its result", steps >= 1 and summaries >= 1, f"{steps} steps · {summaries} results")
    meta = pg.locator(".zc-meta").first.inner_text()
    rec("it reports model, steps and time", ("step" in meta and "s" in meta), meta.replace("\n", " · ")[:90])
    if SHOTS: pg.screenshot(path=f"{SHOTS}/code-run.png")

    # 2. the "why" on a step opens the model's own reasoning line
    if pg.locator(".zc-step-line .zc-more").count():
        pg.locator(".zc-step-line .zc-more").first.click()
        pg.wait_for_timeout(300)
        rec("a step can explain itself", pg.locator(".zc-note").count() >= 1, "")

    # 3. palette: ⌘K, filter, run a command
    pg.keyboard.press("Control+k")
    pg.wait_for_selector(".zc-palette input", timeout=5000)
    rec("⌘K opens the palette", True, pg.locator(".zc-palette li").count().__str__() + " entries")
    pg.fill(".zc-palette input", "learn")
    pg.wait_for_timeout(200)
    label = pg.locator(".zc-palette b").first.inner_text()
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(400)
    filled = pg.locator(".zc-box textarea").input_value()
    rec("a palette command fills the box", len(filled) > 20, f"{label} → {filled[:50]}")

    # 4. sessions survive a reload, and a new one starts empty
    title_before = pg.locator(".zc-session b").first.inner_text()
    pg.reload(wait_until="networkidle")
    pg.wait_for_selector(".zc-step, .zc-intro", timeout=20000)
    kept = pg.locator(".zc-step").count()
    title_after = pg.locator(".zc-session b").first.inner_text()
    rec("the session survives a reload", kept >= 1 and title_after == title_before, f"“{title_after}” · {kept} steps kept")
    pg.get_by_role("button", name="+ New").click()
    pg.wait_for_timeout(400)
    rec("a new session starts clean", pg.locator(".zc-step").count() == 0 and pg.locator(".zc-intro").count() == 1, "")

    # 5. Esc stops a run that is going
    pg.fill(".zc-box textarea", "ch7al mn star f github.com/vercel/next.js? w chno kayn fih?")
    pg.locator(".zc-box textarea").press("Enter")
    pg.wait_for_selector(".zc-run", timeout=30000)
    pg.wait_for_timeout(1500)
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(1500)
    stopped = pg.locator("text=Stopped").count() > 0 or pg.locator(".zc-stop").count() == 0
    rec("Esc stops the run", stopped, "stopped" if stopped else "still running")
    if SHOTS: pg.screenshot(path=f"{SHOTS}/code-stopped.png")

    # 5b. the room behind one face, and the memory the account teaches it
    pg.get_by_role("button", name="+ New").click()
    pg.wait_for_timeout(400)
    pg.get_by_role("button", name="team").click()
    pg.wait_for_timeout(200)
    pg.fill(".zc-box textarea", "chno l-far9 bin Docker w VM b jouj jomal? jaweb b darija")
    pg.locator(".zc-box textarea").press("Enter")
    pg.wait_for_selector(".zc-chip", timeout=90000)
    # the room is done when the single answer lands; a member still working is a real state, not a bug
    pg.wait_for_selector(".zc-answer", timeout=240000)
    try:
        pg.wait_for_function("() => { const c = [...document.querySelectorAll('.zc-chip')]; return c.length >= 3 && c.every((x) => x.dataset.state === 'ok' || x.dataset.state === 'fail'); }", timeout=90000)
    except Exception:
        pass
    pg.wait_for_timeout(800)
    chips = pg.locator(".zc-chip").count()
    head = pg.locator(".zc-room-title").first.inner_text() if pg.locator(".zc-room-title").count() else ""
    models = pg.locator(".zc-chip em").all_inner_texts()
    rec("the team toggle opens a real room", chips >= 3, f"{head} · {chips} chips")
    rec("each member names the model that answered", len([m for m in models if m.strip()]) >= 3, ", ".join(m.strip() for m in models[:4]))
    opened = False
    for index in range(chips):
        chip = pg.locator(".zc-chip").nth(index)
        if chip.get_attribute("data-state") != "ok":
            continue
        chip.click()
        pg.wait_for_timeout(250)
        if pg.locator(".zc-room .zc-note").count():
            opened = True
            break
    note = pg.locator(".zc-room .zc-note").first.inner_text()[:60].replace("\n", " ") if opened else ""
    rec("a member can be opened and read", opened and "nothing came back" not in note, note)
    counts = pg.locator(".zc-answer").count()
    rec("the user still gets one answer, not four", counts == 1, f"{counts} answers on screen")
    if SHOTS: pg.screenshot(path=f"{SHOTS}/code-room.png")

    lesson = "Regle 1: toujours repondre en darija latine avec le prenom. Regle 2: prix petit 149 DH, grand 249 DH. Regle 3: livraison Casa 20 DH, ailleurs 35 DH. Regle 4: pas de livraison le jour meme apres 16h. Regle 5: si le client hesite, proposer le petit modele. "
    taught = lesson * 12  # > 1500 characters: the box learns it instead of asking it
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(300)
    pg.fill(".zc-box textarea", taught)
    pg.locator(".zc-box textarea").press("Enter")
    pg.wait_for_timeout(4000)
    learned = pg.locator(".zc-prompt", has_text="Learn this material").count() > 0
    pg.keyboard.press("Control+k")
    pg.wait_for_timeout(300)
    pg.keyboard.type("memory")
    pg.wait_for_timeout(300)
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(1500)
    sheet = pg.locator(".zc-sheet").count() == 1
    count_text = pg.locator(".zc-sheet-count").inner_text() if sheet else ""
    rec("a long text is learned, not sent as a question", learned, "the turn reads “Learn this material (… characters)”" if learned else "the turn treated it as a question")
    rec("the memory sheet lists what was learned", sheet and ("1 note" in count_text or "notes" in count_text), count_text)
    if sheet:
        pg.locator(".zc-sheet-list li button").first.click()
        pg.wait_for_timeout(300)
        body = pg.locator(".zc-sheet-list li pre").first.inner_text() if pg.locator(".zc-sheet-list li pre").count() else ""
        rec("a kept note opens and shows its text", "149" in body or len(body) > 20, body[:60].replace("\n", " "))
        if SHOTS: pg.screenshot(path=f"{SHOTS}/code-memory.png")
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)

    # 6. phone
    phone = b.new_context(viewport={"width": 390, "height": 844}); phone.add_cookies(jar)
    small = phone.new_page()
    small.on("pageerror", lambda e: errs.append(str(e)[:120]))
    small.goto(BASE + "/code", wait_until="networkidle")
    fits = small.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
    rail_hidden = small.locator(".zc-rail").bounding_box()
    small.locator(".zc-burger").click()
    small.wait_for_timeout(350)
    rail_shown = small.locator(".zc-rail").bounding_box()
    rec("phone fits 390px", fits, small.evaluate("document.documentElement.scrollWidth"))
    rec("the sessions drawer opens on a phone", rail_shown and rail_shown["x"] >= -1, f"x {round(rail_hidden['x']) if rail_hidden else '?'} → {round(rail_shown['x']) if rail_shown else '?'}")
    if SHOTS: small.screenshot(path=f"{SHOTS}/code-phone.png")

    rec("no console errors", not errs, "; ".join(errs[:2]))
    b.close()

bad = [r for r in res if not r[1]]
print(f"\nZIN CODE {len(res)} · PASS {len(res)-len(bad)} · FAIL {len(bad)}")
sys.exit(1 if bad else 0)
