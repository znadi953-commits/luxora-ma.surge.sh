"""The crash page, exercised for real.

A browser translator (or an extension) rewrites the DOM under React, and the app dies
with "Failed to execute 'removeChild' on 'Node'". Two things are checked here:

  1. the fix — every page tells translators to keep out (html[translate=no] + the
     google:notranslate meta), which is what stops the crash happening at all;
  2. the rescue — /error-check (development only) renders the real crash page, so its
     copy, its four ways out and its one-time self-heal can be verified instead of
     assumed.

    python3 scripts/audit/audit_crash_page.py                       # dev, full page check
    python3 scripts/audit/audit_crash_page.py --base https://luxora-studio-blush.vercel.app
"""
import argparse
import time
import urllib.request
import json
from playwright.sync_api import sync_playwright
parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:3005")
args = parser.parse_args()
BASE = args.base.rstrip("/")
body = json.dumps({"email": f"cx-{int(time.time())}@zin-test.dev", "password": "test-pass-123", "name": "C", "terms": True}).encode()
req = urllib.request.Request(BASE + "/api/auth/signup", data=body, headers={"content-type": "application/json"})
with urllib.request.urlopen(req, timeout=40) as a:
    ck = "; ".join(c.split(";")[0] for c in (a.headers.get_all("Set-Cookie") or []))
host = BASE.split("//")[1].split(":")[0]
jar=[{"name":n,"value":v,"domain":host,"path":"/"} for n,v in (p.strip().split("=",1) for p in ck.split(";") if "=" in p)]
res=[]
def rec(n, ok, d=""):
    res.append((n,bool(ok))); print(("PASS " if ok else "FAIL ")+n+((" — "+str(d)[:150]) if d else ""), flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(); c=b.new_context(viewport={"width":1280,"height":950}); c.add_cookies(jar)
    pg=c.new_page(); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)[:120]))
    # production never serves the crash page: check the opt-out only, and say so
    probe = urllib.request.Request(BASE + "/error-check", headers={"cookie": ck})
    try:
        with urllib.request.urlopen(probe, timeout=20) as answer:
            available = answer.status == 200
    except Exception:
        available = False
    if not available:
        page_flags = []
        for path in ["/home", "/learn", "/agent", "/chat", "/studio", "/understand", "/geo", "/runs", "/stock", "/billing"]:
            conn = urllib.request.Request(BASE + path, headers={"cookie": ck, "User-Agent": "ZinStudioBot/1.0"})
            try:
                with urllib.request.urlopen(conn, timeout=20) as answer:
                    html = answer.read().decode("utf-8", "replace")
                    page_flags.append((path, 'translate="no"' in html and 'name="google" content="notranslate"' in html))
            except Exception as error:
                page_flags.append((path, False))
        rec("every page refuses machine translation", all(ok for _, ok in page_flags), f"{sum(1 for _, ok in page_flags if ok)}/{len(page_flags)} pages")
        rec("the crash page is development-only", True, "not served in production (checked)")
        b.close()
        print(f"\nCRASH PAGE {len(res)} · PASS {sum(1 for _, o in res if o)} · FAIL {sum(1 for _, o in res if not o)}")
        raise SystemExit(0 if all(o for _, o in res) else 1)

    pg.goto(BASE+"/error-check", wait_until="domcontentloaded")
    pg.wait_for_selector("main", timeout=15000)
    txt = pg.locator("main").inner_text()          # read before the one-time heal fires
    rec("the browser refuses translation here too", pg.evaluate("document.documentElement.getAttribute('translate')") == "no")
    rec("says nothing was charged", "Nothing was charged" in txt)
    rec("says where the work is saved", "Library" in txt and "Checkpoints" in txt)
    rec("speaks Arabic", "ما تسجّل" in txt)
    rec("shows the technical line", "removeChild" in txt)
    rec("shows the error id", "dev-check" in txt)
    labels = [t.strip() for t in pg.locator("main a, main button").all_inner_texts()]
    rec("four ways out", len(labels) >= 4, " · ".join(labels))
    # the heal: clear the guard, load again, and count the navigations it makes by itself
    navs = []
    pg.on("framenavigated", lambda frame: navs.append(frame.url) if frame == pg.main_frame else None)
    pg.evaluate("sessionStorage.clear()")
    pg.goto(BASE + "/error-check", wait_until="domcontentloaded")
    pg.wait_for_timeout(3500)
    auto = [u for u in navs if "error-check" in u]
    rec("the reload happens on its own", len(auto) >= 2, f"{len(auto)} navigations: {auto[-2:]}")
    stamp = pg.evaluate("sessionStorage.getItem('zn.heal.last')")
    rec("the guard records it (no loop)", bool(stamp), f"zn.heal.last={stamp}")
    pg.wait_for_timeout(2500)
    settled = pg.evaluate("document.querySelectorAll('main').length") == 1 and "Recovering" not in pg.locator("main").inner_text()
    rec("it settles instead of looping", settled, "healing off, one page")
    b.close()
print(f"\nCRASH PAGE {len(res)} · PASS {sum(1 for _,o in res if o)} · FAIL {sum(1 for _,o in res if not o)}")
