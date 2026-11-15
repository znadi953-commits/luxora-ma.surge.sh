"""Zin — complete audit, part 3: network 404s, the admin panel, and the real actions."""
import json, time, re
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3005"
SHOTS = "/tmp/audit/shots"
EMAIL = "audit-owner-%d@zin-test.dev" % int(time.time())
PASSWORD = "audit-pass-123"
findings, bad_requests, console_errors = [], [], []


def note(area, check, ok, detail=""):
    findings.append({"area": area, "check": check, "ok": ok, "detail": detail})
    print(("PASS " if ok else "FAIL ") + f"[{area}] {check}" + (f" — {detail}" if detail and not ok else ""))


def watch(page, tag):
    page.on("console", lambda m: console_errors.append((tag, m.type, m.text[:300])) if m.type == "error" else None)
    page.on("pageerror", lambda e: console_errors.append((tag, "pageerror", str(e)[:300])))
    page.on("response", lambda r: bad_requests.append((tag, r.status, r.url[:180])) if r.status >= 400 else None)


with sync_playwright() as p:
    browser = p.chromium.launch()

    # ───────── normal user: what does /admin show? ─────────
    ctx = browser.new_context(viewport={"width": 1440, "height": 950})
    page = ctx.new_page()
    watch(page, "user")
    page.goto(BASE + "/signup", wait_until="networkidle")
    page.fill('input[type="email"]', EMAIL)
    page.fill('input[type="password"]', PASSWORD)
    if page.locator('input[type="text"]').count():
        page.fill('input[type="text"]', "Audit Owner")
    if page.locator('input[type="checkbox"]').count():
        page.check('input[type="checkbox"]')
    page.click('button[type="submit"]')
    page.wait_for_timeout(4000)
    note("signup", "account created", "/home" in page.url, page.url)
    page.screenshot(path=f"{SHOTS}/a-home.png", full_page=True)

    for path in ["/admin", "/router"]:
        page.goto(BASE + path, wait_until="networkidle")
        page.wait_for_timeout(1800)
        body = page.inner_text("body")
        stuck = body.strip().endswith("Loading…")
        note("gate", f"non-admin {path} shows a clear message", not stuck, body[:200].replace("\n", " | "))
        page.screenshot(path=f"{SHOTS}/a-nonadmin{path.replace('/','-')}.png")

    # ───────── actions a normal user can do ─────────
    # 1. tools
    page.goto(BASE + "/tools", wait_until="networkidle")
    page.fill(".lx-input", "kit nmap")
    page.press(".lx-input", "Enter")
    page.wait_for_timeout(2500)
    out = page.inner_text(".lx-out")
    note("tools", "kit nmap shows its install line", "apt install nmap" in out, out[-160:].replace("\n", " "))

    # 2. leads search (real search, free)
    page.goto(BASE + "/leads", wait_until="networkidle")
    page.wait_for_timeout(1200)
    inputs = page.locator("input[type='text'], input:not([type])")
    note("leads", "form present", inputs.count() >= 1, str(inputs.count()))
    if inputs.count() >= 2:
        inputs.nth(0).fill("dentists")
        inputs.nth(1).fill("Rabat")
        page.keyboard.press("Enter")
        page.wait_for_timeout(20000)
        body = page.inner_text("body")
        note("leads", "search returns rows or a clear message", ("dentist" in body.lower() or "found" in body.lower() or "nothing" in body.lower()), body[:160].replace("\n", " "))
        page.screenshot(path=f"{SHOTS}/a-leads.png", full_page=True)

    # 3. billing: buttons without payments configured
    page.goto(BASE + "/billing", wait_until="networkidle")
    page.wait_for_timeout(1500)
    body = page.inner_text("body")
    note("billing", "page explains the payments state", "Payments" in body or "not available" in body.lower() or "not set up" in body.lower(), body[:200].replace("\n", " | "))
    buy = page.locator("button:has-text('Buy'), button:has-text('Top up'), a:has-text('Buy')")
    note("billing", f"buy buttons present ({buy.count()})", buy.count() > 0, "")
    if buy.count():
        buy.first.click()
        page.wait_for_timeout(3000)
        note("billing", "clicking buy without payments shows a message, not a crash", page.locator("text=/not|unavailable|Payments|admin/i").count() > 0, page.inner_text("body")[:200].replace("\n", " "))
        page.screenshot(path=f"{SHOTS}/a-billing-buy.png")

    # 4. account: password form
    page.goto(BASE + "/account", wait_until="networkidle")
    page.wait_for_timeout(1000)
    note("account", "password change form present", page.locator("input[type='password']").count() >= 2, str(page.locator("input[type='password']").count()))
    page.screenshot(path=f"{SHOTS}/a-account.png", full_page=True)

    # 5. chat: a picture can be attached (file input present)
    page.goto(BASE + "/chat", wait_until="networkidle")
    page.wait_for_timeout(1500)
    note("chat", "file input for pictures", page.locator("input[type='file']").count() >= 1, str(page.locator("input[type='file']").count()))

    # 6. films: open a style, the dialog works
    page.goto(BASE + "/films", wait_until="networkidle")
    page.wait_for_timeout(2000)
    card = page.locator("button[class*='fl-'], a[class*='fl-']").first
    if card.count():
        card.click()
        page.wait_for_timeout(1500)
        note("films", "style dialog opens", page.locator("text=/Make|film|Style/").count() > 0, "")
        page.screenshot(path=f"{SHOTS}/a-films-dialog.png")
        page.keyboard.press("Escape")
    else:
        note("films", "style cards are clickable", False, "no cards found")

    # 7. sign out
    page.goto(BASE + "/home", wait_until="networkidle")
    page.wait_for_timeout(800)
    page.click(".zn-avatar")
    page.wait_for_timeout(500)
    page.click("text=Sign out")
    page.wait_for_timeout(2500)
    note("auth", "sign out returns to the landing page", page.url.rstrip("/") == BASE, page.url)

    print("USER 4xx/5xx:", json.dumps(bad_requests[:12], indent=1))

    # ───────── admin: promote the audit user, then walk the panel ─────────
    admin_ctx = browser.new_context(viewport={"width": 1440, "height": 950})
    ap = admin_ctx.new_page()
    watch(ap, "admin")
    ap.goto(BASE + "/login", wait_until="networkidle")
    ap.fill('input[type="email"]', "owner-test@zin.dev")
    ap.fill('input[type="password"]', "test-pass-123")
    ap.click('button[type="submit"]')
    ap.wait_for_timeout(3500)
    note("admin", "admin signed in", "/home" in ap.url, ap.url)
    for path in ["/admin", "/router"]:
        ap.goto(BASE + path, wait_until="networkidle")
        ap.wait_for_timeout(1800)
        body = ap.inner_text("body")
        note("admin", f"{path} loads content", len(body) > 500 and "Loading…" not in body.strip()[-40:], body[:160].replace("\n", " | "))
        ap.screenshot(path=f"{SHOTS}/a-admin{path.replace('/','-')}.png", full_page=True)
    ap.goto(BASE + "/admin", wait_until="networkidle")
    ap.wait_for_timeout(1500)
    # tabs
    tabs = ap.locator("[role='tab'], .ad-tab, button[data-tab]")
    note("admin", f"admin tabs ({tabs.count()})", tabs.count() >= 2, str(tabs.count()))
    for index in range(min(tabs.count(), 6)):
        tabs.nth(index).click()
        ap.wait_for_timeout(900)
        ap.screenshot(path=f"{SHOTS}/a-admin-tab{index}.png", full_page=True)
    body = ap.inner_text("body")
    note("admin", "users list shows e-mails", "@zin.dev" in body, body[:160].replace("\n", " | "))

    print("ADMIN 4xx/5xx:", json.dumps([r for r in bad_requests if r[0] == "admin"][:12], indent=1))
    browser.close()

print()
print("CONSOLE:", json.dumps(console_errors[:15], indent=1))
failed = [row for row in findings if not row["ok"]]
print(f"\nTOTAL {len(findings)} · PASS {len(findings)-len(failed)} · FAIL {len(failed)}")
for row in failed:
    print("  FAIL", row["area"], "|", row["check"], "—", row["detail"][:220])
json.dump({"findings": findings, "console": console_errors, "requests": bad_requests, "email": EMAIL}, open("/tmp/audit/ui2.json", "w"), indent=1)
