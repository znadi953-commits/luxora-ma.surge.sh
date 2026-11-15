"""Zin — complete audit, part 1: every page and API, signed out and signed in.

Uses http.client directly: the session cookie is Secure (production build), and urllib would
refuse to send it over http://127.0.0.1. Redirects are NOT followed, so the gate can be checked.
"""
import json, re, http.client

HOST, PORT = "127.0.0.1", 3005
BASE = f"http://{HOST}:{PORT}"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36"
results = []


def rec(area, check, ok, detail=""):
    results.append({"area": area, "check": check, "ok": ok, "detail": detail})
    print(("PASS " if ok else "FAIL ") + f"[{area}] {check}" + (f" — {detail}" if detail and not ok else ""))


class Client:
    def __init__(self):
        self.cookies = {}

    def req(self, path, body=None, method=None, raw=None, headers=None):
        data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        head = {"User-Agent": UA, "Accept": "*/*", "Host": f"{HOST}:{PORT}"}
        if data is not None:
            head["Content-Type"] = "application/json"
        if self.cookies:
            head["Cookie"] = "; ".join(f"{k}={v}" for k, v in self.cookies.items())
        head.update(headers or {})
        connection = http.client.HTTPConnection(HOST, PORT, timeout=240)
        try:
            connection.request(method or ("POST" if data is not None else "GET"), path, body=data, headers=head)
            response = connection.getresponse()
            text = response.read().decode("utf-8", "replace")
            extra = {}
            for name, value in response.getheaders():
                if name.lower() == "set-cookie":
                    pair = value.split(";")[0]
                    key, _, val = pair.partition("=")
                    if val in ("", "deleted"):
                        self.cookies.pop(key, None)
                    else:
                        self.cookies[key] = val
                else:
                    extra[name.lower()] = value
            extra["set-cookie"] = response.getheader("set-cookie") or ""
            return response.status, text, extra
        finally:
            connection.close()


anon, admin, client = Client(), Client(), Client()
BROKEN = re.compile(r"Application error|Internal Server Error|Unhandled Runtime Error|__NEXT_ERROR", re.I)

print("=" * 72)
print("A. PUBLIC PAGES (signed out)")
print("=" * 72)
for path in ["/", "/login", "/signup", "/terms", "/privacy", "/refunds", "/robots.txt", "/sitemap.xml", "/manifest.webmanifest"]:
    status, body, _ = anon.req(path)
    rec("public", f"GET {path}", status == 200 and len(body) > 50 and not BROKEN.search(body), f"status {status} len {len(body)}")

for path in ["/home", "/agent", "/chat", "/studio", "/voice", "/montage", "/motion", "/films", "/insta", "/leads", "/flow", "/tools", "/billing", "/account", "/admin", "/router", "/watch", "/library", "/seo", "/class", "/study", "/skills"]:
    status, body, headers = anon.req(path)
    location = headers.get("location", "")
    rec("gate", f"signed-out {path} → /login", status == 307 and location.startswith("/login"), f"status {status} → {location}")

status, body, _ = anon.req("/p/doesnotexist")
rec("public", "unknown published page → 404", status == 404, f"status {status}")

print("=" * 72)
print("B. AUTH")
print("=" * 72)
status, body, _ = anon.req("/api/auth/login", {"email": "nobody@nowhere.dev", "password": "wrong-pass-1"})
rec("auth", "login unknown user → 401", status == 401, f"status {status} {body[:80]}")
status, body, _ = client.req("/api/auth/login", {"email": "client-test@zin.dev", "password": "totally-wrong"})
rec("auth", "login wrong password → 401", status == 401, f"status {status} {body[:80]}")
status, body, _ = client.req("/api/auth/login", {"email": "client-test@zin.dev", "password": "client-pass-1"})
ok = status == 200 and json.loads(body).get("ok") is True and "zin_session" in client.cookies
rec("auth", "client login + session cookie", ok, f"status {status} cookies={list(client.cookies)}")
status, body, _ = admin.req("/api/auth/login", {"email": "owner-test@zin.dev", "password": "test-pass-123"})
rec("auth", "admin login", status == 200 and json.loads(body)["user"]["role"] == "admin", f"status {status}")
status, body, _ = anon.req("/api/auth/signup", {"email": "bad-email", "password": "x", "terms": False})
rec("auth", "signup rejects bad input → 400", status == 400, f"status {status} {body[:100]}")
throwaway = Client()
status, body, _ = throwaway.req("/api/auth/signup", raw=json.dumps({"email": "audit-xss-1@zin-test.dev", "password": "abcd1234", "terms": True}).encode(), headers={"Content-Type": "text/plain"})
rec("auth", "signup wrong content-type is refused (CSRF surface)", status in (400, 415), f"status {status} {body[:90]}")
status, body, _ = anon.req("/api/auth/login", raw=b"{not json", headers={"Content-Type": "application/json"})
rec("auth", "login bad JSON → 400, not 500", status == 400, f"status {status} {body[:80]}")

print("=" * 72)
print("C. SIGNED-IN PAGES (client)")
print("=" * 72)
for path in ["/home", "/agent", "/chat", "/studio", "/voice", "/montage", "/motion", "/films", "/insta", "/leads", "/flow", "/tools", "/billing", "/account", "/watch", "/library", "/seo", "/class", "/study", "/skills"]:
    status, body, _ = client.req(path)
    rec("pages", f"client GET {path}", status == 200 and len(body) > 5000 and not BROKEN.search(body), f"status {status} len {len(body)}")

for path in ["/admin", "/router"]:
    status, body, headers = client.req(path)
    leaks = re.search(r"@zin\.dev|@gmail\.com|owner-test|sk-or-|gsk_", body)
    rec("admin", f"non-admin {path} leaks nothing", not leaks and status in (200, 307, 403), f"status {status} leak={leaks.group(0) if leaks else ''}")

print("=" * 72)
print("D. SIGNED-IN PAGES (admin)")
print("=" * 72)
for path in ["/home", "/admin", "/router", "/billing", "/account", "/agent", "/tools", "/films", "/leads"]:
    status, body, _ = admin.req(path)
    rec("admin", f"admin GET {path}", status == 200 and len(body) > 5000 and not BROKEN.search(body), f"status {status} len {len(body)}")

print("=" * 72)
print("E. APIs — gate, validation, errors")
print("=" * 72)
for method, path, body, expect in [
    ("POST", "/api/tools", {"cmd": "ls"}, 401),
    ("POST", "/api/leads/search", {"what": "dentists", "where": "Rabat"}, 401),
    ("GET", "/api/account/activity", None, 401),
    ("POST", "/api/agent", {"messages": [{"role": "user", "content": "hi"}]}, 401),
    ("GET", "/api/admin/users", None, 401),
    ("GET", "/api/v1/models", None, 401),
    ("POST", "/api/watch", {"place": "Rabat"}, 401),
    ("POST", "/api/seo", {"url": "example.com"}, 401),
    ("POST", "/api/class", {"topic": "anything at all"}, 401),
    ("POST", "/api/study", {"url": "https://example.com"}, 401),
    ("POST", "/api/class/pptx", {"slides": []}, 401),
    ("POST", "/api/study/pdf", {"pdf": "x"}, 401),
]:
    status, text, _ = anon.req(path, body, method=method)
    rec("api", f"anon {method} {path} → {expect}", status == expect, f"status {status} {text[:90]}")

status, text, _ = client.req("/api/nope")
rec("api", "unknown API path (signed in) → 404", status == 404, f"status {status} {text[:60]}")
status, text, _ = client.req("/api/tools", {"cmd": ""})
rec("api", "tools empty cmd → 400", status == 400, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/tools", raw=b"{bad json", headers={"Content-Type": "application/json"})
rec("api", "tools bad JSON → 400, not 500", status == 400, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/leads/search", {"what": "", "where": ""})
rec("api", "leads empty → 400", status == 400, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/admin/users")
rec("api", "non-admin /api/admin/users → 403", status == 403, f"status {status} {text[:80]}")
status, text, _ = admin.req("/api/admin/users")
rec("api", "admin /api/admin/users → 200", status == 200, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/account/activity")
rec("api", "activity → 200", status == 200, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/seo", {"url": ""})
rec("api", "seo empty url → 400", status == 400, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/class", {"topic": ""})
rec("api", "class empty topic → 400", status == 400, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/study", {})
rec("api", "study with no source → 400", status == 400, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/seo", {"url": "luxora-studio-blush.vercel.app"})
seo_ok = False
try:
    seo_ok = status == 200 and 0 <= json.loads(text).get("score", -1) <= 100 and len(json.loads(text).get("checks", [])) >= 15
except Exception:
    seo_ok = False
rec("api", "seo real crawl → score + checks", seo_ok, f"status {status} {text[:90]}")
status, text, _ = client.req("/api/class/pptx", {"slides": []})
rec("api", "class pptx with no lesson → 400", status == 400, f"status {status} {text[:80]}")
status, text, _ = client.req("/api/study/pdf", {"pdf": "not-a-pdf"})
rec("api", "study pdf with junk → 400", status == 400, f"status {status} {text[:80]}")

print("=" * 72)
print("F. LOGOUT")
print("=" * 72)
status, text, _ = client.req("/api/auth/logout", {})
rec("auth", "logout → 200", status == 200, f"status {status}")
status, text, headers = client.req("/home")
rec("auth", "after logout /home → /login", status == 307, f"status {status}")
client.req("/api/auth/login", {"email": "client-test@zin.dev", "password": "client-pass-1"})

failed = [row for row in results if not row["ok"]]
print()
print(f"TOTAL {len(results)} · PASS {len(results) - len(failed)} · FAIL {len(failed)}")
for row in failed:
    print("  FAIL", row["area"], "|", row["check"], "—", row["detail"][:200])
json.dump(results, open("/tmp/audit/http.json", "w"), indent=1)
