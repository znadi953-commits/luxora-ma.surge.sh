import json, time, http.client, re
HOST="luxora-studio-blush.vercel.app"
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36"
def req(path, body=None, cookie=None, method=None):
    c=http.client.HTTPSConnection(HOST, timeout=240)
    h={"User-Agent":UA,"Host":HOST}
    data=None
    if body is not None:
        data=json.dumps(body).encode(); h["Content-Type"]="application/json"
    if cookie: h["Cookie"]=cookie
    c.request(method or ("POST" if data is not None else "GET"), path, body=data, headers=h)
    r=c.getresponse(); t=r.read().decode("utf-8","replace"); ck=r.getheader("set-cookie"); loc=r.getheader("location"); c.close()
    return r.status, t, ck, loc

fails=[]
def check(name, ok, detail=""):
    print(("PASS " if ok else "FAIL ")+name+(f" — {detail}" if not ok else ""))
    if not ok: fails.append((name,detail))

# anon gate
for p in ["/home","/chat","/agent","/studio","/voice","/montage","/motion","/films","/insta","/leads","/flow","/tools","/billing","/admin"]:
    s,t,ck,loc=req(p)
    check(f"anon {p} → login", s==307 and (loc or "").startswith("/login"), f"{s} {loc}")
# public
for p in ["/","/login","/signup","/terms","/privacy","/refunds","/support","/robots.txt","/sitemap.xml"]:
    s,t,_,_=req(p)
    check(f"public {p}", s==200 and len(t)>100, f"{s} {len(t)}")
# api auth
s,t,_,_=req("/api/tools", {"cmd":"ls"}); check("anon /api/tools 401", s==401, str(s))
s,t,_,_=req("/api/health"); check("health db ok", s==200 and '"ok":true' in t, t[:80])
s,t,_,_=req("/api/v1/models"); check("v1 without key 401", s==401, str(s))

# fresh account
email=f"live-audit-{int(time.time())}@zin-test.dev"
s,t,ck,loc=req("/api/auth/signup", {"email":email,"password":"audit-pass-123","name":"Live Audit","terms":True})
check("signup", s==200 and ck, f"{s} {t[:80]}")
cookie=ck.split(";")[0] if ck else None
for p in ["/home","/chat","/agent","/studio","/voice","/montage","/motion","/films","/insta","/leads","/flow","/tools","/billing","/account"]:
    s,t,_,_=req(p, cookie=cookie)
    check(f"user {p}", s==200 and "Application error" not in t, f"{s} {len(t)}")
s,t,_,_=req("/no-such-page", cookie=cookie)
check("user 404 branded", s==404 and "This page does not exist" in t, str(s))
for cmd in ["sherlock nadihot","domain vercel.com","crawl https://news.ycombinator.com","http https://github.com","media https://www.youtube.com/watch?v=aqz-KE-bpKQ","host example.com","kit nmap","ls"]:
    s,t,_,_=req("/api/tools", {"cmd":cmd}, cookie=cookie)
    ok = s==200 and '"err"' not in t
    check(f"tools {cmd[:22]}", ok, f"{s} {t[:80]}")
s,t,_,_=req("/api/tools", {"cmd":"http http://127.0.0.1:8080/"}, cookie=cookie)
check("tools SSRF blocked", "not public" in t, t[:80])
s,t,_,_=req("/api/router/chat", {"model":"auto","messages":[{"role":"user","content":"Say OK in three words."}]}, cookie=cookie)
check("chat answers", s==200 and '"delta"' in t, f"{s} {t[:100]}")
s,t,_,_=req("/api/auth/logout", {}, cookie=cookie)
check("logout", s==200, str(s))
print("\nFAILS:", fails)
print("EMAIL", email)
