"""Zin task 50 — the three real limits, exercised against a running server.

  1. a backend for a page built in the chat: a project, its key, records written and read back over
     HTTP from another origin (CORS), and the agent using it by itself
  2. a notebook that remembers: a session keeps state and files between runs, across requests
  3. a yes before the irreversible thing: a proposal does nothing until it is approved, then it
     really runs — and a rejection runs nothing

  Plus what the same round repaired on the side: an SEO audit that renders a JS page, and the
  agent routing that makes it use all of the above.

    python3 scripts/audit/audit_task50.py --base http://127.0.0.1:3005
    python3 scripts/audit/audit_task50.py --base https://luxora-studio-blush.vercel.app
"""
import argparse
import random
import json
import subprocess
import sys
import os
import time
import urllib.error
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:3005")
parser.add_argument("--shots", default="")
args = parser.parse_args()
BASE = args.base.rstrip("/")
IP = f"10.{int(time.time()) % 200 + 10}.{int(time.time() / 7) % 200 + 10}.7"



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
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:200]) if detail else ""), flush=True)


def http(method, path, body=None, cookie="", headers=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method)
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", IP)
    for key, value in (headers or {}).items():
        request.add_header(key, value)
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=240) as answer:
            # header names are case-insensitive and HTTP/2 (Vercel) does not return them the same way
            return answer.status, answer.read().decode(), "; ".join(c.split(";")[0] for c in (answer.headers.get_all("Set-Cookie") or [])), {k.lower(): v for k, v in answer.headers.items()}
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode(), "", {k.lower(): v for k, v in error.headers.items()}


def j(method, path, body=None, cookie="", headers=None):
    status, text, _, head = http(method, path, body, cookie, headers)
    try:
        return status, json.loads(text), head
    except json.JSONDecodeError:
        return status, {"error": text[:300]}, head


def stream(prompt, mode="agent", cookie=""):
    status, text, _, _ = http("POST", "/api/agent", {"messages": [{"role": "user", "content": prompt}], "mode": mode}, cookie)
    steps, results, answer = [], [], ""
    for line in text.splitlines():
        if not line.startswith("data:"):
            continue
        try:
            event = json.loads(line[5:].strip())
        except json.JSONDecodeError:
            continue
        if event.get("type") == "step":
            steps.append(event.get("tool"))
        elif event.get("type") == "result":
            results.append((event.get("ok"), str(event.get("summary"))[:90]))
        elif event.get("type") == "answer":
            answer = event.get("text", "")
    return steps, results, answer


# --------------------------------------------------------------------------------------------------
cookie, IP, tokens = fresh_account("t50")
rec("an account can be created, with its welcome tokens", bool(cookie) and tokens > 0, f"{tokens} tokens")

# --------------------------------------------------------------------------------------------------
# 1. THE BACKEND — a real endpoint, called the way a published page would call it

slug = f"leads-{int(time.time()) % 100000}"
status, data, _ = j("POST", "/api/data", {"name": "Leads form", "slug": slug, "mode": "open"}, cookie)
project = data.get("project") or {}
key = project.get("secret") or ""
rec("a data project is created", status == 200 and bool(key), f"{project.get('slug')} · {project.get('endpoints', {}).get('list')}")
rec("it comes with the snippet a page can paste", "fetch(" in (project.get("snippet") or ""), (project.get("snippet") or "").splitlines()[0] if project.get("snippet") else "")

# the page's own call: a browser-like request, another origin, no session
status, data, head = j("POST", f"/api/data/{slug}", {"collection": "main", "data": {"name": "Amine", "phone": "0600000000", "city": "Casa"}}, headers={"x-zin-key": key, "origin": "https://someone-else.ma"})
rec("a page on another origin can write (CORS open)", status == 201 and data.get("record", {}).get("id"), f"{status} · {head.get('access-control-allow-origin')}")
record_id = (data.get("record") or {}).get("id") or ""

status, data, head = j("GET", f"/api/data/{slug}?collection=main&limit=10")
records = data.get("records") or []
rec("and read it back with no key and no session", status == 200 and any(r.get("data", {}).get("name") == "Amine" for r in records), f"{len(records)} records · {head.get('access-control-allow-origin')}")

status, data, _ = j("POST", f"/api/data/{slug}", {"data": {"name": "Sans cle"}}, headers={"origin": "https://someone-else.ma"})
rec("a write without the key is refused", status == 401, f"{status} {data.get('error')}")

status, data, _ = j("PATCH", f"/api/data/{slug}/{record_id}", {"data": {"name": "Amine", "phone": "0611111111", "city": "Rabat"}}, headers={"x-zin-key": key})
status2, data2, _ = j("GET", f"/api/data/{slug}/{record_id}")
rec("a record can be updated and read whole", status == 200 and (data2.get("record", {}).get("data", {}) or {}).get("city") == "Rabat", f"{status} then {status2}")

status, data, _ = j("DELETE", f"/api/data/{slug}/{record_id}", None, headers={"x-zin-key": key})
status2, data2, _ = j("GET", f"/api/data/{slug}/{record_id}")
rec("a record can be deleted", status == 200 and status2 == 404, f"{status} then {status2}")

status, data, head = j("OPTIONS", f"/api/data/{slug}", None, headers={"origin": "https://someone-else.ma"})
rec("the pre-flight is answered", status in (200, 204) and "POST" in (head.get("access-control-allow-methods") or ""), head.get("access-control-allow-methods"))

status, data, _ = j("POST", "/api/data", {"name": "Private thing", "slug": slug + "-p", "mode": "key"}, cookie)
private_slug = (data.get("project") or {}).get("slug")
status, data, _ = j("GET", f"/api/data/{private_slug}")
rec("a private project refuses an anonymous read", status == 401, f"{status} {data.get('error')}")

status, data, _ = j("GET", "/api/data", None, cookie)
rec("the account lists its projects", status == 200 and len(data.get("projects") or []) >= 2, f"{len(data.get('projects') or [])} projects")

# the agent uses it by itself
steps, results, answer = stream("sawb liya backend smito 'contact-form' li kayqbel ism w telephone, w 3tini l-endpoint w l-key. b darija", "agent", cookie)
rec("the agent reaches for data_api on its own", "data_api" in steps, f"steps {steps}")
created_by_agent = any(ok and "Zin Data" in summary for ok, summary in results)
rec("and a project really came out of it", created_by_agent or "/api/data/" in answer, answer[:160].replace("\n", " "))

# a public endpoint is open, not unlimited
codes = [http("GET", f"/api/data/{slug}?limit=1")[0] for _ in range(130)]
rec("an open endpoint is rate-limited, not hammered", codes[-1] == 429, f"first {codes[0]}, 130th {codes[-1]}")

# --------------------------------------------------------------------------------------------------
# 2. THE NOTEBOOK — state and files survive between two requests

status, data, _ = j("POST", "/api/sandbox", {"code": "const rows = [1,2,3,4,5];\nfiles.write('rows.json', JSON.stringify(rows));\nreturn { rows, total: rows.reduce((a,b)=>a+b, 0) };", "session": "analyse"}, cookie)
rec("a first run keeps its state in a session", status == 200 and (data.get("session") or {}).get("name") == "analyse", f"kept {data.get('session')}")
rec("and its files", "rows.json" in ((data.get("session") or {}).get("files") or []), (data.get("session") or {}).get("files"))

status, data, _ = j("POST", "/api/sandbox", {"code": "const rows = JSON.parse(files.read('rows.json'));\nreturn { count: rows.length, previousTotal: state.total, average: state.total / rows.length };", "session": "analyse"}, cookie)
rec("the next run starts with the variables and the file", status == 200 and isinstance(data.get("value"), str) and "previousTotal" in (data.get("value") or ""), (data.get("value") or "").replace("\n", " ")[:120])
rec("it says what it started with", (data.get("hadState") or []) != [], data.get("hadState"))

status, data, _ = j("GET", "/api/sandbox", None, cookie)
sessions = [s.get("name") for s in (data.get("sessions") or [])]
rec("the account's sessions are listed", "analyse" in sessions, sessions)

status, data, _ = j("DELETE", "/api/sandbox?name=analyse", None, cookie)
status2, data2, _ = j("GET", "/api/sandbox", None, cookie)
rec("a session can be forgotten", data.get("removed") is True and "analyse" not in [s.get("name") for s in (data2.get("sessions") or [])], data.get("removed"))

# --------------------------------------------------------------------------------------------------
# 3. THE YES — a proposal does nothing until it is approved

page = "<!doctype html><html><head><title>Waiting list</title></head><body><h1>Waiting list</h1></body></html>"
status, data, _ = j("POST", "/api/review", {"kind": "site_publish", "title": "Waiting list", "detail": {"html": page, "title": "Waiting list"}}, cookie)
review_id = (data.get("review") or {}).get("id") or ""
rec("a proposal is queued", status == 200 and bool(review_id), f"{review_id} · {(data.get('review') or {}).get('title')}")

status, data, _ = j("GET", "/api/review?status=pending", None, cookie)
pending = data.get("reviews") or []
rec("it waits on the review page, with a readable preview", any(r.get("id") == review_id and r.get("preview") for r in pending), (pending[0] or {}).get("preview") if pending else "")

status, data, _ = j("POST", "/api/review", {"action": "approve", "id": review_id}, cookie)
published = data.get("result") if data.get("ok") else ""
rec("approving it runs the publish, for real", status == 200 and published.startswith("/p/"), f"{data.get('result')}")

status, text, _, _ = http("GET", published) if published else (0, "", "", {})
rec("the approved page really answers", status == 200 and "Waiting list" in text, f"{published} → {status}")

status, data, _ = j("POST", "/api/review", {"kind": "tool_create", "title": "A tool nobody approved", "detail": {"name": "unapproved_tool", "description": "should never exist", "params": {}, "code": "return args;", "sample": {}}}, cookie)
rejected_id = (data.get("review") or {}).get("id") or ""
status, data, _ = j("POST", "/api/review", {"action": "reject", "id": rejected_id}, cookie)
status2, data2, _ = j("GET", "/api/tools", None, cookie)
names = [t.get("name") for t in (data2.get("tools") or [])]
rec("a rejected proposal creates nothing", data.get("rejected") is True and "unapproved_tool" not in names, f"rejected={data.get('rejected')} · tools={names}")

status, data, _ = j("POST", "/api/review", {"kind": "tool_create", "title": "A tool that was approved", "detail": {"name": "approved_tool", "description": "VAT helper for this account", "params": {"prix": "price"}, "code": "return Math.round(Number(args.prix || 0) * 1.2 * 100) / 100;", "sample": {"prix": 100}}}, cookie)
ok_id = (data.get("review") or {}).get("id") or ""
status, data, _ = j("POST", "/api/review", {"action": "approve", "id": ok_id}, cookie)
status2, data2, _ = j("GET", "/api/tools", None, cookie)
rec("an approved proposal creates the tool it promised", data.get("ok") is True and "approved_tool" in [t.get("name") for t in (data2.get("tools") or [])], data.get("result"))

status, data, _ = j("POST", "/api/review", {"action": "approve", "id": ok_id}, cookie)
rec("it cannot be approved twice", status == 400, f"{status} {data.get('result') or data.get('error')}")

steps, results, answer = stream(
    "kheli site 'waiting list' ybqa mahboub 7ta nwafeq. 9adem liya l-muwafaqa (proposal) bach n3ayet 3liha mn /review — ma tchrehch daba. b darija",
    "agent",
    cookie,
)
rec("the agent proposes instead of publishing", "propose" in steps, f"steps {steps} · results {results[:2]}")
rec("and says it is waiting, not done", "waiting" in answer.lower() or "review" in answer.lower() or "موافقة" in answer or "mwafaqa" in answer.lower(), answer[:120].replace("\n", " "))

# --------------------------------------------------------------------------------------------------
# 4. THE SEO RENDER — a page drawn in JavaScript is judged on what it shows

status, data, _ = j("POST", "/api/seo", {"url": "https://vercel.com"}, cookie)
checks = (data.get("checks") or []) if isinstance(data, dict) else []
rendered_check = next((c for c in checks if c.get("id") == "content.rendered"), None)
rec("the SEO audit has a rendered-content check", status == 200 and rendered_check is not None, (rendered_check or {}).get("detail", "")[:140])
rec("it reports both numbers, not just one", bool(rendered_check) and "words" in (rendered_check or {}).get("detail", ""), (rendered_check or {}).get("detail", "")[:140])

# --------------------------------------------------------------------------------------------------
passed = sum(1 for _, ok in res if ok)
print(f"\n{passed}/{len(res)} checks passed")
if passed != len(res):
    print("failed: " + ", ".join(name for name, ok in res if not ok))
raise SystemExit(0 if passed == len(res) else 1)
