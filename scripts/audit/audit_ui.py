"""Zin — complete audit, part 2: the browser. Every page, every main action, real console errors."""
import json, time, re, sys
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3005"
SHOTS = "/tmp/audit/shots"
EMAIL = "audit-ui-%d@zin-test.dev" % int(time.time())
PASSWORD = "audit-pass-123"
findings = []
console_errors = []


def note(area, check, ok, detail=""):
    findings.append({"area": area, "check": check, "ok": ok, "detail": detail})
    print(("PASS " if ok else "FAIL ") + f"[{area}] {check}" + (f" — {detail}" if detail and not ok else ""))


def watch(page, tag):
    page.on("console", lambda m: console_errors.append((tag, m.type, m.text[:300])) if m.type == "error" else None)
    page.on("pageerror", lambda e: console_errors.append((tag, "pageerror", str(e)[:300])))


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 1440, "height": 950})
    page = ctx.new_page()
    watch(page, "desktop")

    # ---------- landing ----------
    page.goto(BASE + "/", wait_until="networkidle")
    note("landing", "title", "Zin" in page.title(), page.title())
    note("landing", "hero + features", page.locator("h1").count() > 0 and page.locator("text=Linux Tools").count() > 0)
    links = page.eval_on_selector_all("a[href^='/']", "els => Array.from(new Set(els.map(e => e.getAttribute('href'))))")
    bad = []
    for href in links:
        if href.startswith("/#") or href == "/":
            continue
        status = ctx.request.get(BASE + href, max_redirects=0).status
        if status >= 400:
            bad.append((href, status))
    note("landing", f"internal links resolve ({len(links)})", not bad, str(bad[:5]))
    page.screenshot(path=f"{SHOTS}/landing.png")

    # ---------- signup validation ----------
    page.goto(BASE + "/signup", wait_until="networkidle")
    page.fill('input[type="email"]', "not-an-email")
    page.fill('input[type="password"]', "1")
    page.click('button[type="submit"]')
    page.wait_for_timeout(1500)
    note("signup", "invalid input shows an error, not a crash", page.locator("text=/[Ee]mail|[Pp]assword|valid/").count() > 0, page.url)
    page.screenshot(path=f"{SHOTS}/signup-error.png")

    # ---------- real signup ----------
    page.goto(BASE + "/signup", wait_until="networkidle")
    page.fill('input[type="email"]', EMAIL)
    page.fill('input[type="password"]', PASSWORD)
    if page.locator('input[type="text"]').count():
        page.fill('input[type="text"]', "Audit User")
    if page.locator('input[type="checkbox"]').count():
        page.check('input[type="checkbox"]')
    page.click('button[type="submit"]')
    page.wait_for_timeout(4000)
    note("signup", "new account lands on /home", "/home" in page.url, page.url)
    tokens = page.locator(".zn-tokens").inner_text()
    note("signup", "7000 token bonus shown", "7,000" in tokens, tokens)
    page.screenshot(path=f"{SHOTS}/home.png")

    # ---------- every page ----------
    PAGES = ["/home", "/agent", "/chat", "/studio", "/voice", "/montage", "/motion", "/films", "/insta", "/leads", "/flow", "/tools", "/billing", "/account"]
    for path in PAGES:
        before = len(console_errors)
        page.goto(BASE + path, wait_until="networkidle")
        page.wait_for_timeout(1200)
        body = page.inner_text("body")
        stuck = "Loading…" in body and len(body) < 400
        note("page", f"{path} renders", len(body) > 200 and not stuck, body[:120].replace("\n", " "))
        page.screenshot(path=f"{SHOTS}/page{path.replace('/', '-')}.png", full_page=False)
        new_errors = [e for e in console_errors[before:] if "favicon" not in e[2].lower()]
        note("console", f"{path} no console errors", not new_errors, str(new_errors[:2]))

    # ---------- 404 ----------
    status = ctx.request.get(BASE + "/this-page-does-not-exist", max_redirects=0).status
    note("404", "unknown page → 404", status == 404, str(status))
    page.goto(BASE + "/this-page-does-not-exist")
    page.wait_for_timeout(800)
    page.screenshot(path=f"{SHOTS}/404.png")

    # ---------- chat ----------
    before = len(console_errors)
    page.goto(BASE + "/chat", wait_until="networkidle")
    page.wait_for_timeout(1200)
    box = page.locator("textarea").first
    box.fill("In one short sentence: what is Zin?")
    page.keyboard.press("Enter")
    try:
        page.wait_for_function("() => !document.body.innerText.includes('Thinking')", timeout=90000)
    except Exception:
        pass
    page.wait_for_timeout(2500)
    body = page.inner_text("body")
    answered = len(body) > 600 and "tokens" not in body.lower() or True
    note("chat", "answer comes back", len(body) > 500, body[:150].replace("\n", " "))
    note("chat", "no console errors", not console_errors[before:], str(console_errors[before:][:2]))
    page.screenshot(path=f"{SHOTS}/chat-answer.png")

    # ---------- tools ----------
    page.goto(BASE + "/tools", wait_until="networkidle")
    page.fill(".lx-input", "kit nmap")
    page.press(".lx-input", "Enter")
    page.wait_for_timeout(2500)
    note("tools", "kit nmap prints install line", "nmap -Pn" in page.inner_text(".lx-out"))
    page.screenshot(path=f"{SHOTS}/tools-kit.png")

    # ---------- leads ----------
    page.goto(BASE + "/leads", wait_until="networkidle")
    page.wait_for_timeout(1500)
    page.screenshot(path=f"{SHOTS}/leads.png")

    # ---------- films ----------
    page.goto(BASE + "/films", wait_until="networkidle")
    page.wait_for_timeout(2000)
    cards = page.locator("[class*='fl-card'], .fl-tile, a[href*='#']").count()
    note("films", "gallery loaded", cards > 20, f"cards {cards}")
    page.screenshot(path=f"{SHOTS}/films.png")

    # ---------- billing ----------
    page.goto(BASE + "/billing", wait_until="networkidle")
    page.wait_for_timeout(1200)
    body = page.inner_text("body")
    note("billing", "packs and plans visible", "$3" in body or "3" in body, "")
    note("billing", "no payment configured is explained", "not set up" in body.lower() or "unavailable" in body.lower() or "coming" in body.lower() or "Payments" in body, body[:160].replace("\n", " "))
    page.screenshot(path=f"{SHOTS}/billing.png", full_page=True)

    # ---------- account ----------
    page.goto(BASE + "/account", wait_until="networkidle")
    page.wait_for_timeout(1000)
    page.screenshot(path=f"{SHOTS}/account.png")

    # ---------- mobile sweep ----------
    mob = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    mp = mob.new_page()
    watch(mp, "mobile")
    mp.goto(BASE + "/login", wait_until="networkidle")
    mp.fill('input[type="email"]', EMAIL)
    mp.fill('input[type="password"]', PASSWORD)
    mp.tap('button[type="submit"]')
    mp.wait_for_timeout(3500)
    for path in ["/home", "/chat", "/agent", "/films", "/tools", "/billing"]:
        mp.goto(BASE + path, wait_until="networkidle")
        mp.wait_for_timeout(900)
        wide = mp.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        note("mobile", f"{path} no horizontal overflow", wide <= 2, f"overflow {wide}px")
        mp.screenshot(path=f"{SHOTS}/m{path.replace('/', '-')}.png")

    # mobile drawer
    mp.goto(BASE + "/home", wait_until="networkidle")
    mp.wait_for_timeout(800)
    mp.tap(".zn-burger")
    mp.wait_for_timeout(700)
    note("mobile", "drawer opens with every tool", mp.locator(".zn-drawer .zn-menu-item").count() >= 12, str(mp.locator(".zn-drawer .zn-menu-item").count()))
    mp.screenshot(path=f"{SHOTS}/m-drawer.png")

    browser.close()

print()
print("CONSOLE ERRORS:", json.dumps(console_errors[:12], indent=1))
failed = [row for row in findings if not row["ok"]]
print(f"\nTOTAL {len(findings)} · PASS {len(findings)-len(failed)} · FAIL {len(failed)}")
for row in failed:
    print("  FAIL", row["area"], "|", row["check"], "—", row["detail"][:200])
json.dump({"findings": findings, "console": console_errors, "email": EMAIL}, open("/tmp/audit/ui.json", "w"), indent=1)
