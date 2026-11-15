"""Zin — the management check: is the live site healthy, fast and hard to break?

Run it any time, from anywhere:

    python3 scripts/audit/audit_health.py --base https://luxora-studio-blush.vercel.app
    python3 scripts/audit/audit_health.py --base http://127.0.0.1:3005 --report reports/health.md

It answers four questions with evidence, never with an opinion:

  1. UP      — every public page, the health endpoint, the database, the sign-in wall
  2. FAST    — time to first byte per page, HTML transfer size, compression, edge caching
  3. HARD    — the security headers, the TLS in use, the cookies, CORS, the files that must
               not be served, what errors leak, whether sign-in can be brute-forced
  4. FINDABLE— robots.txt, sitemap.xml and security.txt point at the host that actually answers

Exit code is 1 when anything is a FAIL, so a cron job or a CI step can use it as a gate.
"""
import argparse
import json
import re
import statistics
import ssl
import socket
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

ap = argparse.ArgumentParser()
ap.add_argument("--base", default="https://luxora-studio-blush.vercel.app")
ap.add_argument("--report", default="", help="write a markdown report here too")
ap.add_argument("--samples", type=int, default=3, help="timing samples per page")
args = ap.parse_args()
BASE = args.base.rstrip("/")
HOST = BASE.split("//", 1)[1].split("/")[0].split(":")[0]
RESULT: list[tuple[str, str, str, str]] = []  # (area, verdict, name, detail)


def rec(area, verdict, name, detail=""):
    RESULT.append((area, verdict, name, str(detail)[:220]))
    print(f"{ {'PASS': '✅', 'WARN': '⚠️ ', 'FAIL': '❌'}[verdict] } {name} — {str(detail)[:200]}")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """A gate that answers 307 is the finding — following the redirect and reading the sign-in
    page would report the opposite of what happened."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401, ANN001
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def fetch(path, method="GET", headers=None, timeout=30, body=None, follow=True):
    request = urllib.request.Request(BASE + path, data=body, method=method)
    for key, value in (headers or {}).items():
        request.add_header(key, value)
    started = time.time()
    opener = urllib.request.urlopen if follow else _opener.open
    try:
        with opener(request, timeout=timeout) as answer:
            raw = answer.read()
            return answer.status, {key.lower(): value for key, value in answer.headers.items()}, raw, time.time() - started
    except urllib.error.HTTPError as error:
        return error.code, {key.lower(): value for key, value in error.headers.items()}, error.read(), time.time() - started
    except Exception as error:  # noqa: BLE001 — an unreachable site is a finding, not a crash
        return 0, {}, str(error).encode(), time.time() - started


print(f"\n=== Zin health · {BASE} · {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}\n")

# ---------------------------------------------------------------------------------------------
# 1. UP

print("-- up")
PUBLIC = ["/", "/login", "/signup", "/terms", "/privacy", "/refunds"]
for path in PUBLIC:
    status, headers, body, seconds = fetch(path)
    ok = status == 200 and len(body) > 500
    rec("up", "PASS" if ok else "FAIL", f"the page {path} answers", f"{status} · {len(body)} bytes · {seconds*1000:.0f} ms")

status, headers, body, seconds = fetch("/api/health")
health = {}
try:
    health = json.loads(body.decode())
except Exception:  # noqa: BLE001
    pass
db = next((check for check in health.get("checks", []) if check.get("name") == "database"), {})
rec("up", "PASS" if status == 200 and health.get("ok") else "FAIL", "the health endpoint says the app and the database are alive",
    f"{status} · db {db.get('ms')} ms · version {health.get('version')}")
rec("up", "PASS" if db.get("ms", 9999) < 800 else "WARN", "the database answers quickly", f"{db.get('ms')} ms")

PRIVATE = ["/chat", "/agent", "/studio", "/data", "/review", "/billing", "/library", "/context", "/sandbox", "/runs"]
gated = []
for path in PRIVATE:
    status, headers, body, seconds = fetch(path, follow=False)
    location = headers.get("location", "")
    gated.append(status in (307, 302, 308) and "/login" in location)
rec("up", "PASS" if all(gated) else "FAIL", "every signed-in page sends a stranger to the sign-in",
    f"{sum(gated)}/{len(PRIVATE)} redirect to /login")

status, headers, body, _ = fetch("/api/context", method="POST", headers={"content-type": "application/json"}, body=b'{"action":"list"}')
rec("up", "PASS" if status == 401 else "FAIL", "a private API refuses a stranger", f"{status}")

# ---------------------------------------------------------------------------------------------
# 2. FAST

print("\n-- fast")
timings = []
for _ in range(args.samples):
    status, headers, body, seconds = fetch("/")
    timings.append(seconds * 1000)
median = statistics.median(timings)
rec("fast", "PASS" if median < 800 else "WARN" if median < 2000 else "FAIL", "the home page reaches the first byte quickly",
    f"median {median:.0f} ms over {len(timings)} samples")

# urllib negotiates like nobody's browser; curl is on every machine that would run this
import shutil
import subprocess

encoding = ""
if shutil.which("curl"):
    out = subprocess.run(
        ["curl", "-sS", "-o", "/dev/null", "-D", "-", "-m", "25", "-H", "accept-encoding: gzip, br", BASE + "/"],
        capture_output=True, text=True,
    ).stdout.lower()
    match = re.search(r"content-encoding:\s*(\S+)", out)
    encoding = match.group(1) if match else "none"
else:
    _, headers, _, _ = fetch("/", headers={"accept-encoding": "gzip, br"})
    encoding = (headers.get("content-encoding") or "none").lower()
rec("fast", "PASS" if encoding in ("br", "gzip", "zstd", "deflate") else "WARN", "the HTML is compressed on the way out",
    f"content-encoding: {encoding}")

# a static asset from the build: it must be cacheable for a year and never re-fetched
status, headers, body, _ = fetch("/")
assets = re.findall(r'/_next/static/[^"\']+\.(?:js|css)', body.decode(errors="ignore"))
if assets:
    status, headers, asset, _ = fetch(assets[0])
    cache = (headers.get("cache-control") or "").lower()
    rec("fast", "PASS" if ("immutable" in cache or "max-age=31536000" in cache) else "WARN", "built assets are cached for a year",
        f"{assets[0].split('/')[-1][:40]} · cache-control: {cache[:60] or 'missing'}")
else:
    rec("fast", "WARN", "built assets are cached for a year", "no /_next/static asset found on the home page")

status, headers, body, _ = fetch("/api/health")
cache = (headers.get("cache-control") or "").lower()
rec("fast", "PASS" if "no-store" in cache else "FAIL", "a live API answer is never stored by a proxy", f"cache-control: {cache or 'missing'}")

# ---------------------------------------------------------------------------------------------
# 3. HARD

print("\n-- hard")
status, headers, body, _ = fetch("/")
h = {key.lower(): value for key, value in headers.items()}

hsts = h.get("strict-transport-security", "")
rec("hard", "PASS" if re.search(r"max-age=(\d{7,})", hsts) else "FAIL", "a browser is told to stay on HTTPS",
    hsts or "missing Strict-Transport-Security")

csp = h.get("content-security-policy", "")
needed = ["default-src", "frame-ancestors", "object-src", "base-uri", "form-action"]
missing = [part for part in needed if part not in csp]
rec("hard", "PASS" if csp and not missing else "FAIL", "a content policy limits what a page may load and frame",
    "present · " + ", ".join(needed) if csp and not missing else ("missing: " + ", ".join(missing) if csp else "no Content-Security-Policy"))

rec("hard", "PASS" if h.get("x-content-type-options") == "nosniff" else "FAIL", "the browser may not guess a file's type",
    h.get("x-content-type-options", "missing"))
rec("hard", "PASS" if (h.get("x-frame-options", "").upper() == "SAMEORIGIN" or "frame-ancestors" in csp) else "FAIL",
    "another site cannot frame the app", h.get("x-frame-options", "missing"))
rec("hard", "PASS" if h.get("referrer-policy") else "WARN", "the referrer is trimmed when leaving", h.get("referrer-policy", "missing"))
rec("hard", "PASS" if h.get("permissions-policy") else "WARN", "camera, microphone and location are limited", h.get("permissions-policy", "missing"))
rec("hard", "PASS" if not h.get("x-powered-by") and "next" not in (h.get("server", "").lower()) else "WARN",
    "the answer does not advertise the framework version", f"x-powered-by: {h.get('x-powered-by', 'absent')} · server: {h.get('server', '?')}")
rec("hard", "PASS" if h.get("cross-origin-opener-policy") else "WARN", "a window opened from the app gets no handle back",
    h.get("cross-origin-opener-policy", "missing"))

# the public pages set no cookie at all on purpose (a cookie would make every copy of a cached page
# one visitor's), so the cookie is inspected where it is minted: the first visit to the studio
cookie = ""
if h.get("set-cookie"):
    rec("hard", "WARN", "a public page sets no cookie", "the landing page set one — the edge cannot cache it then")
else:
    status, headers, body, _ = fetch("/signup")
    signin = (headers.get("set-cookie") or "").lower()
    flags = [flag for flag in ("secure", "httponly", "samesite") if flag in signin]
    # the device cookie is minted on the first studio page, not here; what matters is that any
    # cookie this app sets carries all three flags, and the session cookie is checked at sign-in
    payload = json.dumps({"email": f"cookie-{int(time.time())}@zin-test.dev", "password": "test-pass-123", "name": "T", "terms": True}).encode()
    status, headers, body, _ = fetch("/api/auth/signup", method="POST", headers={"content-type": "application/json", "x-forwarded-for": "203.0.113.91"}, body=payload)
    cookie = headers.get("set-cookie", "")
    flags = [flag for flag in ("Secure", "HttpOnly", "SameSite") if flag.lower() in cookie.lower()]
    rec("hard", "PASS" if len(flags) == 3 else "FAIL", "the session cookie is Secure, HttpOnly and SameSite",
        f"{len(flags)}/3 · {cookie.split(';', 1)[0][:32]}")
    if signin and len(flags) < 3:
        rec("hard", "WARN", "the sign-up page sets no cookie either", signin.split(";", 1)[0][:40])

# TLS actually negotiated
try:
    context = ssl.create_default_context()
    with socket.create_connection((HOST, 443), timeout=15) as raw:
        with context.wrap_socket(raw, server_hostname=HOST) as tls:
            certificate = tls.getpeercert()
            expires = datetime.strptime(certificate["notAfter"], "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
            days = (expires - datetime.now(timezone.utc)).days
            issuer = dict(item[0] for item in certificate["issuer"]).get("organizationName", "?")
            rec("hard", "PASS" if days > 14 else "WARN" if days > 3 else "FAIL", "the certificate is valid and not about to expire",
                f"{days} days left · {issuer} · {tls.version()}")
except Exception as error:  # noqa: BLE001
    rec("hard", "FAIL", "the certificate is valid and not about to expire", f"TLS check failed: {error}")

# files that must never be served
LEAKS = ["/.env", "/.git/config", "/.DS_Store", "/backup.zip", "/package.json", "/server-status", "/.env.local", "/tsconfig.json"]
served = []
for path in LEAKS:
    status, headers, body, _ = fetch(path)
    text = body.decode(errors="ignore")
    if status == 200 and ("DATABASE_URL" in text or "[core]" in text or '"dependencies"' in text or "Server at" in text):
        served.append(path)
rec("hard", "PASS" if not served else "FAIL", "no secret or source file is served", "clean" if not served else f"served: {served}")

# CORS: a private API must not invite every origin
status, headers, body, _ = fetch("/api/context", method="POST", headers={"content-type": "application/json", "origin": "https://evil.example"}, body=b'{"action":"list"}')
allow = (headers.get("access-control-allow-origin") or headers.get("Access-Control-Allow-Origin") or "").strip()
credentials = (headers.get("access-control-allow-credentials") or "").lower()
rec("hard", "PASS" if not (allow == "*" and credentials == "true") else "FAIL",
    "a private API never pairs a wildcard origin with credentials", f"{status} · allow-origin {allow or 'none'} · credentials {credentials or 'no'}")

# errors do not leak a stack or a connection string
status, headers, body, _ = fetch("/definitely-not-a-page-9x")
text = body.decode(errors="ignore")
leaky = [word for word in ("DATABASE_URL", "postgres://", "at Object.", "node_modules", "ghp_", "sk_live") if word in text]
rec("hard", "PASS" if not leaky else "FAIL", "an error page leaks nothing about the inside", "clean" if not leaky else f"found: {leaky}")

# can sign-in be brute-forced?
codes = []
for index in range(12):
    status, _, _, _ = fetch(
        "/api/auth/login",
        method="POST",
        headers={"content-type": "application/json", "x-forwarded-for": "203.0.113.77"},
        body=json.dumps({"email": "bruteforce@zin-test.dev", "password": f"wrong-{index}"}).encode(),
    )
    codes.append(status)
limited = 429 in codes or 423 in codes
rec("hard", "PASS" if limited else "FAIL", "repeated wrong passwords are throttled",
    f"{len(codes)} attempts from one address → {sorted(set(codes))}")

# ---------------------------------------------------------------------------------------------
# 4. FINDABLE

print("\n-- findable")
status, headers, body, _ = fetch("/robots.txt")
robots = body.decode(errors="ignore")
hosts = set(re.findall(r"https?://([a-z0-9.-]+)", robots))
rec("findable", "PASS" if HOST in robots else "FAIL", "robots.txt points at the host that answers", f"hosts named: {sorted(hosts) or 'none'}")

status, headers, body, _ = fetch("/sitemap.xml")
sitemap = body.decode(errors="ignore")
locations = set(re.findall(r"<loc>https?://([a-z0-9.-]+)", sitemap))
wrong = {host for host in locations if host != HOST}
rec("findable", "PASS" if locations and not wrong else "FAIL", "every sitemap address is on this host",
    f"{len(locations)} host(s): {sorted(locations)}" + (f" · wrong: {sorted(wrong)}" if wrong else ""))

status, headers, body, _ = fetch("/.well-known/security.txt")
rec("findable", "PASS" if status == 200 and b"Contact:" in body else "WARN", "there is an address to report a security problem",
    f"{status} · {len(body)} bytes")

status, headers, body, _ = fetch("/manifest.webmanifest")
rec("findable", "PASS" if status == 200 else "WARN", "the app can be installed", f"{status}")

# ---------------------------------------------------------------------------------------------
# the scorecard

counts = {"PASS": 0, "WARN": 0, "FAIL": 0}
for _, verdict, _, _ in RESULT:
    counts[verdict] += 1
score = round(100 * (counts["PASS"] + counts["WARN"] * 0.5) / max(1, len(RESULT)))
grade = "A" if score >= 90 else "B" if score >= 80 else "C" if score >= 70 else "D" if score >= 60 else "E"

print(f"\n{counts['PASS']} pass · {counts['WARN']} warn · {counts['FAIL']} fail — score {score}/100 ({grade})")
failures = [name for _, verdict, name, _ in RESULT if verdict == "FAIL"]
if failures:
    print("to fix: " + "; ".join(failures))

if args.report:
    lines = [
        f"# Zin · site health — {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
        "",
        f"`{BASE}` · **{score}/100 ({grade})** · {counts['PASS']} pass · {counts['WARN']} warn · {counts['FAIL']} fail",
        "",
        "| area | verdict | check | evidence |",
        "|---|---|---|---|",
    ]
    for area, verdict, name, detail in RESULT:
        lines.append(f"| {area} | {verdict} | {name} | {detail.replace('|', '/')} |")
    open(args.report, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print(f"report written to {args.report}")

sys.exit(1 if counts["FAIL"] else 0)
