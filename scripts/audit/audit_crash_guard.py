"""The crash guard that sits above React.

A translator or an extension can take a node away from React, and the throw sometimes
happens in a timer or a promise, where no error boundary ever sees it — the page just
stops working. This checks that such a crash reloads the page exactly once, and that an
ordinary error is left alone (a reload there would throw the user's work away).

    python3 scripts/audit/audit_crash_guard.py
    python3 scripts/audit/audit_crash_guard.py --base https://luxora-studio-blush.vercel.app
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
body = json.dumps({"email": f"g-{int(time.time())}@zin-test.dev", "password": "test-pass-123", "name": "G", "terms": True}).encode()
req = urllib.request.Request(BASE + "/api/auth/signup", data=body, headers={"content-type": "application/json"})
with urllib.request.urlopen(req, timeout=40) as a:
    ck = "; ".join(c.split(";")[0] for c in (a.headers.get_all("Set-Cookie") or []))
host = BASE.split("//")[1].split(":")[0]
jar = [{"name": n, "value": v, "domain": host, "path": "/"} for n, v in (p.strip().split("=", 1) for p in ck.split(";") if "=" in p)]
res = []
def rec(n, ok, d=""):
    res.append((n, bool(ok))); print(("PASS " if ok else "FAIL ") + n + ((" — " + str(d)[:150]) if d else ""), flush=True)

with sync_playwright() as pw:
    b = pw.chromium.launch(); c = b.new_context(viewport={"width": 1280, "height": 950}); c.add_cookies(jar)
    pg = c.new_page()
    navs = []
    pg.on("framenavigated", lambda f: navs.append(f.url) if f == pg.main_frame else None)

    # 1. the DOM crash, thrown from a timer where no React boundary can see it
    pg.goto(BASE + "/home", wait_until="networkidle")
    pg.evaluate("sessionStorage.clear()")
    pg.evaluate("""() => setTimeout(() => {
      throw new DOMException("Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.", "NotFoundError");
    }, 100)""")
    pg.wait_for_timeout(3500)
    rec("a crash outside React still reloads the page", len(navs) >= 2, f"{len(navs)} navigations")
    settled = len(navs)
    pg.wait_for_timeout(3000)
    rec("the heal does not loop", len(navs) == settled, f"{settled} → {len(navs)}")
    rec("the guard records the moment", bool(pg.evaluate("sessionStorage.getItem('zn.heal.last')")), pg.evaluate("sessionStorage.getItem('zn.heal.last')"))

    # 2. an ordinary error must NOT reload: that would throw work away
    navs.clear()
    pg.evaluate("() => setTimeout(() => { throw new Error('a normal failure, not a DOM crash'); }, 100)")
    pg.wait_for_timeout(2500)
    rec("an ordinary error does not reload", len(navs) <= 1, f"{len(navs)} navigations")

    # 3. a rejected promise with the DOM sentence is caught too (fresh minute, cleared guard)
    pg.evaluate("sessionStorage.clear()")
    navs.clear()
    pg.evaluate("() => { void Promise.reject(new DOMException('removeChild on a missing node', 'NotFoundError')); }")
    pg.wait_for_timeout(3500)
    rec("a rejected promise with the DOM sentence heals", len(navs) >= 2, f"{len(navs)} navigations")
    b.close()

import sys as _sys
print(f"\nCRASH GUARD {len(res)} · PASS {sum(1 for _, o in res if o)} · FAIL {sum(1 for _, o in res if not o)}")
_sys.exit(0 if all(o for _, o in res) else 1)
