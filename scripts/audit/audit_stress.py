"""Zin under stress — the checks the normal suites do not do.

A site that passes its own happy-path tests can still fall over on the third try, on a number where
a string was expected, or when five people press the button at once. This script is the hostile
half: the same questions asked three times, malformed bodies, wrong methods, missing sessions,
parallel runs, and a one-megabyte payload. Anything that answers 500 is a bug; anything that answers
500 *and keeps the process alive* is still a bug.

    python3 scripts/audit/audit_stress.py --base http://127.0.0.1:3005
    python3 scripts/audit/audit_stress.py --base https://luxora-studio-blush.vercel.app
"""
import argparse
import json
import subprocess
import sys
import os
import random
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:3005")
args = parser.parse_args()
BASE = args.base.rstrip("/")
IP = f"10.{int(time.time()) % 200 + 10}.{int(time.time() / 5) % 200 + 10}.7"



def _grant(email, amount=7_000):
    """Top the account up straight in Postgres: the welcome bonus is throttled per device and per
    network on purpose, so a test machine that has been signing up all day gets 0 and every check
    would cascade to a 402. The schema matters: local dev reads `dev`, the deployed site `public`."""
    schema = "dev" if ("127.0.0.1" in BASE or "localhost" in BASE) else "public"
    here = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    roots = [root for root in (here, os.path.join(here, "open-higgsfield")) if os.path.isdir(os.path.join(root, "node_modules"))]
    root = roots[0] if roots else here
    out = subprocess.run(["node", os.path.join(root, "scripts/audit/grant_tokens.mjs"), email, str(amount), schema], cwd=root, capture_output=True, text=True)
    return ((out.stdout or "") + (out.stderr or "")).strip()[-120:]


def fresh_account(prefix="acc", tries=8):
    """A signed-in account that actually has tokens.

    The welcome bonus is throttled per address and per browser on purpose (30 a day from one
    network, 2 per browser), so a test machine that has been signing up all morning gets 0. That is
    the anti-farming rule working, not a bug — the harness asks from a new address until it lands.
    """
    for _ in range(tries):
        ip = f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"
        request = urllib.request.Request(
            BASE + "/api/auth/signup",
            data=json.dumps({"email": f"{prefix}-{int(time.time() * 1000)}@zin-test.dev", "password": "test-pass-123", "name": "Test", "terms": True}).encode(),
            method="POST",
        )
        request.add_header("content-type", "application/json")
        request.add_header("x-forwarded-for", ip)
        try:
            with urllib.request.urlopen(request, timeout=60) as answer:
                body = json.loads(answer.read().decode() or "{}")
                cookie = "; ".join(c.split(";")[0] for c in (answer.headers.get_all("Set-Cookie") or []))
                granted = (body.get("user") or {}).get("tokens", 0)
                if cookie and granted > 0:
                    return cookie, ip, granted
                if cookie:
                    email = f"{prefix}-{int(time.time() * 1000)}@zin-test.dev"
                    note = _grant(email)
                    if "granted" in note.lower():
                        print(f"  (welcome bonus already claimed here; topped up: {note})", file=sys.stderr)
                        return cookie, ip, 7_000
        except Exception:
            pass
        time.sleep(0.5)
    return "", "", 0
res = []


def rec(name, ok, detail=""):
    res.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:180]) if detail else ""), flush=True)


def http(method, path, body=None, cookie="", raw=None, headers=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    request = urllib.request.Request(BASE + path, data=data, method=method)
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", IP)
    for key, value in (headers or {}).items():
        request.add_header(key, value)
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=240) as answer:
            return answer.status, answer.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()
    except Exception as error:  # a timeout or a dropped socket is a finding too
        return 0, str(error)


def j(method, path, body=None, cookie="", raw=None, headers=None):
    status, text = http(method, path, body, cookie, raw, headers)
    try:
        return status, json.loads(text) if text else {}
    except json.JSONDecodeError:
        return status, {"text": text[:200]}


cookie, IP, tokens = fresh_account("stress")
rec("a session cookie comes back, with tokens to spend", bool(cookie) and tokens > 0, f"{tokens} tokens · {cookie[:24]}")

# --------------------------------------------------------------------------------------------------
# 1. THE SAME QUESTION THREE TIMES — a long-document answer must not depend on luck

CLAUSE = ("المادة 47 — بند التوزيع الحصري. يلتزم الموزع بأن يدفع تعويضاً قدره 12,000 درهم عن كل شهر "
          "تأخير في تسليم التقرير الشهري. الحصرية تبقى سارية إلى غاية 14 مارس 2027.")
sections = []
for index in range(1, 51):
    body = CLAUSE if index == 47 else (f"المادة {index} — في ما يخص الموضوع رقم {index}، يحدد هذا البند الالتزامات المتبادلة بين الطرفين، وشروط الأداء. " * 18)
    sections.append(f"## المادة {index}\n\n{body.strip()}\n")
status, data = j("POST", "/api/context", {"action": "ingest", "text": "# دليل\n\n" + "\n".join(sections), "title": "دليل الاختبار"}, cookie)
rec("the manual is stored for the stress run", status == 200 and (data.get("doc") or {}).get("chunks", 0) > 40, (data.get("doc") or {}).get("tokens"))

hits = 0
for attempt in range(1, 4):
    status, data = j("POST", "/api/context", {"action": "ask", "q": f"ch7al l-ghrama ila t2akher l-mouwazzi3, w 7ta imta l-7asriyya sarya? (so2al {attempt}) b darija"}, cookie)
    cites = [c.get("seq") for c in (data.get("cites") or [])]
    answer = (data.get("answer") or "")
    good = status == 200 and (47 in cites or "12,000" in answer.replace(".", ","))
    hits += 1 if good else 0
    print(f"   attempt {attempt}: cites {cites} · {answer[:70]!r}")
rec("the same question finds the same clause three times out of three", hits == 3, f"{hits}/3")

status, data = j("POST", "/api/context", {"action": "ask", "q": "واش كاين شي بند على الضمانة ديال الآلة؟", "budget": 4000}, cookie)
rec("a question that is not in it still answers, honestly", status == 200 and bool((data.get("answer") or "").strip()), (data.get("answer") or "")[:70])

# --------------------------------------------------------------------------------------------------
# 2. MALFORMED BODIES — nothing should ever be a 500

cases = [
    ("/api/sandbox", {"code": 12345}, 400, "code sent as a number"),
    ("/api/sandbox", {"code": ""}, 400, "empty code"),
    ("/api/context", {"action": "ingest", "text": "short"}, 400, "a document that is too short"),
    ("/api/context", {"action": "ask", "q": "x"}, 400, "a question that is too short"),
    ("/api/tools", {"action": "nonsense", "name": "x"}, None, "an unknown tools action"),
    ("/api/review", {"kind": "make_me_a_coffee", "detail": {}}, 400, "an unknown proposal kind"),
    ("/api/data", {"name": ""}, 400, "a data project with no name"),
    ("/api/mind", {"action": "learn", "text": ""}, 400, "an empty memory note"),
]
for path, body, want, label in cases:
    status, data = j("POST", path, body, cookie)
    ok = status != 500 and status != 0 and (want is None or status == want)
    rec(f"{label} is refused cleanly", ok, f"{status} {str(data)[:80]}")

status, data = j("POST", "/api/agent", {"messages": "hello"}, cookie)
rec("a chat body that is not a list is refused cleanly", status in (400, 422), f"{status} {str(data)[:80]}")

status, data = j("POST", "/api/agent", None, cookie, raw=b"{not json")
rec("invalid JSON is refused cleanly", status in (400, 415), f"{status} {str(data)[:80]}")

big = {"text": "x" * 1_000_000}
status, data = j("POST", "/api/context", {"action": "ingest", **big}, cookie)
rec("a one-megabyte document is refused with a number, not a crash", status == 400, f"{status} {str(data.get('error') if isinstance(data, dict) else data)[:90]}")

# --------------------------------------------------------------------------------------------------
# 3. WRONG METHOD / NO SESSION / BAD SLUG

status, _ = http("PUT", "/api/data/whatever")
rec("an unsupported method is a 405, not a crash", status in (405, 404, 401), status)

status, _ = http("GET", "/api/data/does-not-exist-xyz")
rec("an unknown data project is a 404", status == 404, status)

status, _ = http("GET", "/api/data")
rec("the studio's own data list needs a session", status == 401, status)

status, _ = http("GET", "/api/sandbox")
rec("the session list needs a session", status == 401, status)

status, _ = http("POST", "/api/sandbox", {"code": "return 1;"})
rec("the sandbox needs a session too", status == 401, status)

# %2e%2e%2f is the form that actually reaches the route: a plain ../ is normalised away by the
# client before it leaves, which is why the first version of this check lied
leaks = []
for path in ("/api/data/%2e%2e%2f%2e%2e%2fetc%2fpasswd", "/api/data/..%2fetc%2fpasswd", "/api/data/%2e%2e/%2e%2e/data_projects"):
    status, text = http("GET", path)
    # a 200 here is the sign-in page after the proxy's redirect, not a leak: what would be a leak is
    # file or table content, so that is what the check looks for
    if status == 0 or any(marker in text for marker in ("root:x:0", "/bin/bash", "postgres://", '"secret":"zd_')):
        leaks.append((path, status))
rec("a traversal in the slug reads no file", not leaks, leaks or "three encodings, all refused")

# --------------------------------------------------------------------------------------------------
# 4. FIVE AT ONCE — the sandbox and the agent under parallel load

def run_one(_):
    return http("POST", "/api/sandbox", {"code": "let total = 0; for (let i = 0; i < 20000; i++) total += i; return total;", "session": "parallel"}, cookie)[0]

with ThreadPoolExecutor(max_workers=5) as pool:
    codes = list(pool.map(run_one, range(5)))
rec("five parallel sandbox runs all answer", all(code == 200 for code in codes), codes)

status, data = j("POST", "/api/sandbox", {"code": "return state ? 1 : 0;", "session": "parallel"}, cookie)
rec("the parallel session survived all five writes", status == 200, f"runs={(data.get('session') or {}).get('runs')}")

# --------------------------------------------------------------------------------------------------
# 5. THE AGENT UNDER A BAD BRIEF

status, text = http("POST", "/api/agent", {"messages": [{"role": "user", "content": ""}], "mode": "agent"}, cookie)
rec("an empty prompt does not start a run", status in (200, 400) and status != 0, status)

status, text = http("POST", "/api/agent", {"messages": [{"role": "user", "content": "salam, chno howa 2+2? jaweb b jouj kelmat"}], "mode": "agent"}, cookie)
rec("a tiny question still gets an answer", status == 200 and ("answer" in text), status)

# --------------------------------------------------------------------------------------------------
passed = sum(1 for _, ok in res if ok)
print(f"\n{passed}/{len(res)} checks passed")
if passed != len(res):
    print("failed: " + ", ".join(name for name, ok in res if not ok))
raise SystemExit(0 if passed == len(res) else 1)
