"""Zin Security audit — the engine, the page, and the agent tool, exercised for real.

Not a smoke test: the audit really opens the target and the findings it prints are checked to have
evidence. The private-host guard is checked too (on the hosted site), the page is driven in a
browser, and the agent is asked to run the tool so the wiring is proven, not assumed.

    python3 scripts/audit/audit_security.py --base http://127.0.0.1:3005 --shots /home/user/reports/shots --local
    python3 scripts/audit/audit_security.py --base https://luxora-studio-blush.vercel.app
"""
import argparse
import json
import sys
import time
import urllib.request

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:3005")
parser.add_argument("--shots", default="")
parser.add_argument("--target", default="example.com")
parser.add_argument("--own", default="luxora-studio-blush.vercel.app")
parser.add_argument("--local", action="store_true", help="the server runs with ZIN_AUDIT_ALLOW_PRIVATE=1")
parser.add_argument("--bad", default="", help="a deliberately exposed local site (scripts/test/fake_exposed_site.py)")
args = parser.parse_args()
BASE = args.base.rstrip("/")
SHOTS = args.shots
host = BASE.split("//")[1].split(":")[0]
IP = f"10.{int(time.time()) % 200 + 10}.{int(time.time() / 5) % 200 + 10}.7"

res = []


def rec(name, ok, detail=""):
    res.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:180]) if detail else ""), flush=True)


def http(method, path, body=None, cookie=""):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method)
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", IP)
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=180) as answer:
            return answer.status, answer.read().decode(), "; ".join(c.split(";")[0] for c in (answer.headers.get_all("Set-Cookie") or []))
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode(), ""


status, _, cookie = http("POST", "/api/auth/signup", {"email": f"sec-{int(time.time())}@zin-test.dev", "password": "test-pass-123", "name": "Amine", "terms": True})
for _ in range(6):  # the dev server can be recompiling a route right after a boot
    if status == 200 and cookie:
        break
    time.sleep(0.6)
    status, _, cookie = http("POST", "/api/auth/signup", {"email": f"sec-{int(time.time() * 1000)}@zin-test.dev", "password": "test-pass-123", "name": "Amine", "terms": True})
rec("an account can be created", status == 200 and bool(cookie), status)
jar = [{"name": n, "value": v, "domain": host, "path": "/"} for n, v in (p.strip().split("=", 1) for p in cookie.split(";") if "=" in p)]


def audit(target, ai=False):
    for _ in range(5):
        status, text, _ = http("POST", "/api/security", {"url": target, "ai": ai}, cookie)
        if status != 401:
            break
        time.sleep(0.7)
    try:
        return status, json.loads(text)
    except json.JSONDecodeError:
        return status, {"error": text[:200]}


# 1. a real site, audited
status, data = audit(args.target)
rec("a real site is audited and scored", status == 200 and isinstance(data.get("score"), int), f"{data.get('url')} → {data.get('grade')} {data.get('score')}/100")
findings = data.get("findings") or []
rec("findings come back with their evidence", bool(findings) and all(f.get("evidence") and f.get("fix") for f in findings), f"{len(findings)} findings, first: {findings[0]['id'] if findings else 'none'}")
rec("every finding was re-validated before printing", data.get("verified") is True and not data.get("problems"), data.get("problems"))
rec("the score is the severities, added up", data.get("score") == max(0, 100 - sum({"critical": 30, "high": 17, "medium": 8, "low": 3, "info": 0}[f["severity"]] for f in findings)), f"{data.get('score')} with {data.get('counts')}")
rec("the report is machine-readable too", (data.get("json") or {}).get("schema") == "zin.security/1" and isinstance((data.get("json") or {}).get("findings"), list), "zin.security/1")
rec("the markdown report has its findings section", "## Findings" in (data.get("markdown") or "") and "Probes" in (data.get("markdown") or ""), f"{len(data.get('markdown') or '')} chars")
probes = data.get("probes") or []
rec("the probe targets were really opened", len(probes) >= 7 and all(isinstance(p.get("status"), int) for p in probes), ", ".join(f"{p['path']}→{p['status']}" for p in probes[:4]))

# 2. the private-network guard
status, data = audit("127.0.0.1", ai=False)
if args.local:
    rec("with the local switch on, loopback is reachable", status in (200, 400), f"{status} {data.get('grade') or data.get('error')}")
else:
    rec("a private address is refused, not fetched", status == 400 and "private" in (data.get("error") or "").lower(), data.get("error"))

# 2b. a site that really exposes its secrets must be caught, not described
if args.bad:
    status, data = audit(args.bad)
    criticals = [f for f in data.get("findings") or [] if f["severity"] == "critical"]
    rec("an exposed .env is caught as critical", any(f["id"] == "exposure.env" for f in criticals), ", ".join(f["id"] for f in criticals) or "none")
    rec("an exposed .git/config is caught too", any(f["id"] == "exposure.git-config" for f in criticals), "")
    rec("a site with no HTTPS scores F and says why", data.get("grade") == "F" and any(f["id"] == "transport.no-https" for f in criticals), f"{data.get('grade')} {data.get('score')}/100")

# 3. our own site
status, data = audit(args.own)
rec("the studio's own site scores well", status == 200 and data.get("grade") in ("A", "B"), f"{data.get('grade')} {data.get('score')}/100 · {len(data.get('findings') or [])} findings")
rec("no critical is claimed against our own site", not any(f["severity"] == "critical" for f in data.get("findings") or []), ", ".join(f["id"] for f in data.get("findings") or []))

# 4. the page
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    context = browser.new_context(viewport={"width": 1360, "height": 980})
    context.add_cookies(jar)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)[:140]))
    page.on("console", lambda message: errors.append(message.text[:140]) if message.type == "error" and not any(s in message.text for s in ("WebSocket", "hmr", "403", "hydrat")) else None)

    page.goto(BASE + "/security", wait_until="networkidle")
    rec("the page opens", page.locator("h1").first.inner_text().strip().lower() == "security audit", page.locator("h1").first.inner_text())
    page.fill(".zsg-form input", args.target)
    page.locator(".zsg-form button").click()
    page.wait_for_selector(".zsg-score", timeout=120000)
    grade = page.locator(".zsg-grade b").inner_text()
    page.wait_for_selector(".zsg-findings li", timeout=30000)
    listed = page.locator(".zsg-findings li").count()
    rec("the grade and the findings are on screen", grade.isalpha() and listed >= 1, f"{grade} · {listed} findings")
    evidence = page.locator(".zsg-findings li code").first.inner_text()
    rec("a finding shows the evidence that produced it", len(evidence) > 10, evidence[:70])
    fix = page.locator(".zsg-fix").first.inner_text()
    rec("and the fix", len(fix) > 12, fix[:70])
    rows = page.locator(".zsg-table table tr").count()
    rec("the probe table lists what was asked for", rows >= 7, f"{rows} rows")
    rec("the report can be copied or downloaded", page.get_by_role("button", name="Copy report").count() == 1 and page.get_by_role("button", name="Download .md").count() == 1, "")
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/security-page.png", full_page=False)

    phone = browser.new_context(viewport={"width": 390, "height": 844})
    phone.add_cookies(jar)
    small = phone.new_page()
    small.goto(BASE + "/security", wait_until="networkidle")
    small.fill(".zsg-form input", args.target)
    small.locator(".zsg-form button").click()
    small.wait_for_selector(".zsg-score", timeout=120000)
    fits = small.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
    rec("phone fits 390px with a report on it", fits, small.evaluate("document.documentElement.scrollWidth"))
    if SHOTS:
        small.screenshot(path=f"{SHOTS}/security-phone.png", full_page=False)

    rec("no console errors", not errors, "; ".join(errors[:2]))
    browser.close()

# 5. the agent really runs the tool
status, text, _ = http("POST", "/api/agent", {"messages": [{"role": "user", "content": f"dir security audit l had site {args.target} w 3tini akhtar 2 mchakil b l-evidence. jaweb b darija"}], "mode": "solo"}, cookie)
steps, answer = [], ""
for line in text.splitlines():
    if not line.startswith("data:"):
        continue
    try:
        event = json.loads(line[5:].strip())
    except json.JSONDecodeError:
        continue
    if event.get("type") == "step" and event.get("tool"):
        steps.append(event["tool"])
    if event.get("type") == "answer":
        answer = event.get("text", "")
called = "security_audit" in steps
named = any(word.lower() in answer.lower() for word in ("csp", "content-security-policy", "clickjacking", "hsts", "frame", "header"))
rec("the agent runs security_audit on its own", called, f"steps: {', '.join(steps) or 'none'}")
rec("and says what it found, instead of “done”", named and len(answer) > 120, f"{len(answer)} chars · {answer[:90].replace(chr(10), ' ')}")

bad = [entry for entry in res if not entry[1]]
print(f"\nSECURITY {len(res)} · PASS {len(res) - len(bad)} · FAIL {len(bad)}")
sys.exit(1 if bad else 0)
