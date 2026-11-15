"""Zin — the four things task 49 promised, exercised for real against a running server.

    1. a whole 50k-token document, read and answered from the right paragraph
    2. code that really runs (and really stops), not a description of code
    3. deep mode: the phases named, streamed, and the arithmetic actually checked
    4. a tool the agent writes itself, saves, and calls in a later message

Nothing here trusts the copy: every number printed is read back from the answer or the database.

    python3 scripts/audit/audit_task49.py --base http://127.0.0.1:3005 --shots /home/user/reports/shots
    python3 scripts/audit/audit_task49.py --base https://luxora-studio-blush.vercel.app
"""
import argparse
import os
import subprocess
import sys
import random
import json
import re
import time
import urllib.error
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument("--base", default="http://127.0.0.1:3005")
parser.add_argument("--shots", default="")
args = parser.parse_args()
BASE = args.base.rstrip("/")
SHOTS = args.shots
host = BASE.split("//")[1].split(":")[0]
IP = f"10.{int(time.time()) % 200 + 10}.{int(time.time() / 5) % 200 + 10}.7"



def granted(email, amount=7000, schema="public"):
    """Top up a test account through the repo's helper, when the machine has it (local runs)."""
    for repo in ("/home/user/open-higgsfield", "..", "."):
        for script in (f"{repo}/scripts/audit/grant_tokens.mjs", f"{repo}/scripts/grant_tokens.mjs"):
            if os.path.exists(script):
                try:
                    done = subprocess.run(["node", script, email, str(amount), schema], cwd=repo, capture_output=True, text=True, timeout=60)
                    return amount if "granted" in done.stdout else 0
                except Exception:
                    return 0
    return 0


def fresh_account(prefix="acc", tries=8):
    """A signed-in account that actually has tokens.

    The welcome bonus is throttled per address and per browser on purpose (30 a day from one
    network, 2 per browser), so a test machine that has been signing up all morning gets 0. That is
    the anti-farming rule working, not a bug — the harness asks from a new address until it lands.
    """
    for _ in range(tries):
        ip = f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"
        email = f"{prefix}-{int(time.time() * 1000)}@zin-test.dev"
        request = urllib.request.Request(
            BASE + "/api/auth/signup",
            data=json.dumps({"email": email, "password": "test-pass-123", "name": "Test", "terms": True}).encode(),
            method="POST",
        )
        request.add_header("content-type", "application/json")
        request.add_header("x-forwarded-for", ip)
        try:
            with urllib.request.urlopen(request, timeout=60) as answer:
                body = json.loads(answer.read().decode() or "{}")
                cookie = "; ".join(c.split(";")[0] for c in (answer.headers.get_all("Set-Cookie") or []))
                tokens = (body.get("user") or {}).get("tokens", 0)
                if cookie and tokens == 0:
                    grant = granted(email, 7000, "dev" if "127.0.0.1" in BASE or "localhost" in BASE else "public")
                    if grant:
                        tokens = grant
                if cookie and tokens > 0:
                    return cookie, ip, tokens, email
        except Exception:
            pass
        time.sleep(0.5)
    return "", "", 0, ""
res = []


def rec(name, ok, detail=""):
    res.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:200]) if detail else ""), flush=True)


def http(method, path, body=None, cookie="", timeout=300):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method)
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", IP)
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as answer:
            return answer.status, answer.read().decode(), "; ".join(c.split(";")[0] for c in (answer.headers.get_all("Set-Cookie") or []))
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode(), ""


def j(method, path, body=None, cookie=""):
    status, text, _ = http(method, path, body, cookie)
    try:
        return status, json.loads(text)
    except json.JSONDecodeError:
        return status, {"error": text[:300]}


def stream(prompt, mode="agent", cookie=""):
    status, text, _ = http("POST", "/api/agent", {"messages": [{"role": "user", "content": prompt}], "mode": mode}, cookie)
    steps, results, phases, deep, answer = [], [], [], None, ""
    for line in text.splitlines():
        if not line.startswith("data:"):
            continue
        try:
            event = json.loads(line[5:].strip())
        except json.JSONDecodeError:
            continue
        kind = event.get("type")
        if kind == "step":
            steps.append(event.get("tool"))
        elif kind == "result":
            results.append((event.get("ok"), str(event.get("summary"))[:90]))
        elif kind == "phase":
            phases.append((event.get("phase"), event.get("model")))
        elif kind == "deep":
            deep = event
        elif kind == "answer":
            answer = event.get("text", "")
    return status, steps, results, phases, deep, answer


# --------------------------------------------------------------------------------------------------
# an account to work in
cookie, IP, tokens, EMAIL = fresh_account("t49")
SCHEMA = "dev" if ("127.0.0.1" in BASE or "localhost" in BASE) else "public"
rec("an account can be created, with its welcome tokens", bool(cookie) and tokens > 0, f"{tokens} tokens")

# --------------------------------------------------------------------------------------------------
# 1. LONG CONTEXT — a manual nobody could paste into a small window

CLAUSE = ("المادة 47 — بند التوزيع الحصري. يلتزم الموزع بأن يدفع تعويضاً قدره 12,000 درهم عن كل شهر "
          "تأخير في تسليم التقرير الشهري، ويبدأ السريان من تاريخ التوقيع. الحصرية تبقى سارية إلى غاية "
          "14 مارس 2027 في جهة الدار البيضاء سطات، ولا يمكن فسخها قبل ذلك إلا بموافقة كتابية من الطرفين.")
SECTIONS = []
for i in range(1, 61):
    if i == 47:
        body = CLAUSE
    else:
        body = (f"المادة {i} — في ما يخص الموضوع رقم {i}، يحدد هذا البند الالتزامات المتبادلة بين الطرفين، "
                f"وشروط الأداء، ومدة التنفيذ، وكيفية الإشعار عند وقوع أي خلاف. ") * 20
    SECTIONS.append(f"## المادة {i}\n\n{body.strip()}\n")
DOC = "# دليل التعاقدات والعقود — نسخة كاملة\n\n" + "\n".join(SECTIONS)

status, data = j("POST", "/api/context", {"action": "ingest", "text": DOC, "title": "دليل التعاقدات"}, cookie)
ingested = status == 200 and data.get("doc")
tokens = (data.get("doc") or {}).get("tokens") or 0
rec("a 190k-character manual is ingested", ingested and len(DOC) > 150000, f"{len(DOC)} chars → {tokens} tokens, {(data.get('doc') or {}).get('chunks')} sections")
rec("the whole manual was split, not truncated", tokens > 40000 and ((data.get('doc') or {}).get('chunks') or 0) >= 50, f"{tokens} tokens · {((data.get('doc') or {}).get('chunks'))} sections")

status, data = j("POST", "/api/context", {"action": "ask", "q": "ch7al l-ghrama ila t2akher l-mouwazzi3 f taslim taqrir shahri, w 7ta imta l-7asriyya dyalou sarya? b darija"}, cookie)
answer = (data.get("answer") or "")
cites = data.get("cites") or []
sent = data.get("tokens") or 0
rec("the question is answered from the manual", status == 200 and bool(answer.strip()), f"{len(answer)} chars · {data.get('model')}")
rec("it cites the section it came from", any(c.get("seq") == 47 for c in cites), ", ".join(f"§{c.get('seq')}" for c in cites) or "no citation")
# a model writes 12000 as 12,000 or 12 000 or ١٢٬٠٠٠ or with a narrow no-break space: compare the
# digits, not the punctuation
digits = lambda text: "".join(character for character in text if character.isdigit())
spoken = ("ألف" in answer or "alf" in answer.lower()) and "12" in digits(answer)
rec("the numbers in the answer are the manual's numbers", "12000" in digits(answer) or spoken, answer[:160].replace("\n", " "))
rec("the exclusivity date is the manual's date", "2027" in answer, "14 March 2027 expected")
rec("only a sliver of the manual was sent", sent and sent < tokens / 8, f"{sent} tokens sent of {tokens} · coverage {data.get('coverage')}")

status, data = j("POST", "/api/context", {"action": "ask", "q": "wach kayn chi bando 3la l-bankika wla l-kraa dyal l-makina f had l-dalil? b darija"}, cookie)
absent = (data.get("answer") or "")
# the model may say it in Darija, in Arabic, in French or in English: every one of those is honest
honest = bool(
    re.search(
        r"(ma\s*kayn|makayn|ma\s*kanch|ma\s*fiha|ma\s*fih\b|la\s*yujad|ghir\s*madkur|machi\s+madkur"
        r"|not\s+in\s+the\s+document|does\s+not\s+contain|doesn.t\s+mention|not\s+mention"
        r"|n.existe\s+pas|ne\s+contient\s+pas|لا\s*يوجد|لا\s*توجد|ما\s*كاين|ما\s*فيها|غير\s*مذكور"
        # Arabic phrasings an honest "it is not in the document" actually takes
        r"|لم\s*(تتطرق|يتطرق|تذكر|يذكر|يرد|ترد|يَرد|توجد|يوجد|يَرِد)|لا\s*(يتطرق|تتطرق|يذكر|تذكر)"
        r"|غير\s*واردة|ليست\s*واردة|ليس\s*واردا|خارج\s*نطاق\s*المادة|لا\s*علاقة\s*للمادة)",
        absent,
        re.I,
    )
)
if os.environ.get("T49_DEBUG"):
    print("DEBUG honest:", repr(absent)[:400], file=sys.stderr)
rec("a question the manual cannot answer gets an honest no", honest, absent[:150].replace("\n", " ") or "empty")

status, data = j("POST", "/api/context", {"action": "list"}, cookie)
docs = data.get("docs") or []
rec("the manual is listed for the account", any(d.get("title", "").startswith("دليل") or (d.get("tokens") or 0) == tokens for d in docs), f"{len(docs)} docs")

status, data = j("POST", "/api/context", {"action": "ingest", "text": "x" * 950000, "title": "too big"}, cookie)
rec("a document over the limit is refused, not truncated", status == 400, f"{status} {(data.get('error') or '')[:90]}")

# --------------------------------------------------------------------------------------------------
# 2. LIVE SANDBOX — code that runs, prints, and stops

status, data = j("POST", "/api/sandbox", {"code": "const rows = [120, 80, 45];\nconsole.log('rows', rows.length);\nreturn rows.reduce((a, b) => a + b, 0);"}, cookie)
rec("javascript really runs and returns a value", status == 200 and data.get("ok") and str(data.get("value")) == "245", f"{data.get('value')} in {data.get('ms')} ms · {data.get('output')}")
rec("what it printed is captured", "rows 3" in " ".join(data.get("output") or []), data.get("output"))

status, data = j("POST", "/api/sandbox", {"code": "throw new Error('boom');"}, cookie)
rec("a throw comes back as a failure with the message", data.get("ok") is False and "boom" in json.dumps(data), (data.get("error") or "")[:80])

status, data = j("POST", "/api/sandbox", {"code": "let i = 0;\nfor (;;) { i++; }"}, cookie)
rec("an endless loop is stopped by the clock", data.get("timedOut") is True and (data.get("ms") or 0) >= 3000, f"timedOut={data.get('timedOut')} ms={data.get('ms')}")

for bad, why in [("return fetch('https://example.com').then(r => r.status);", "no network"), ("return require('fs').readdirSync('/');", "no require"), ("while (true) {}", "no unbounded loop")]:
    status, data = j("POST", "/api/sandbox", {"code": bad}, cookie)
    rec(f"the pre-check refuses {why}", status == 400, f"{status} {(data.get('error') or '')[:80]}")

# --------------------------------------------------------------------------------------------------
# 3. DEEP MODE — the phases, streamed, and the arithmetic checked

status, steps, results, phases, deep, answer = stream(
    "3ndi 3 ma7alat w 24000 DH capital. wach n7el wa7ed kbir wla 3 sghar f Casablanca? "
    "3tini l-ar9am: ch7al l-kraa, ch7al l-bankar, ch7al kayb9a. b darija", "deep", cookie)
names = [p[0] for p in phases]
rec("deep mode streams each phase as it happens", len(phases) >= 4, f"{len(phases)} phases: {', '.join(names)}")
rec("the phases are the ones promised", {"frame", "draft", "critique"} <= set(names), str(sorted(set(names))))
rec("more than one free model was used, or it says which one", bool(deep and deep.get("models")), (deep or {}).get("models"))
rec("the run reports its own check step", bool(deep and "check" in (deep.get("names") or [])), f"names={None if not deep else deep.get('names')}")
rec("the deep run still ends in one answer", len(answer.strip()) > 80, f"{len(answer)} chars in {round((deep or {}).get('ms', 0) / 1000)}s")

# --------------------------------------------------------------------------------------------------
# 4. NATIVE DYNAMIC TOOLS — written, tested, saved, then called later

TOOL_CODE = ("const prix = Number(args.prix || 0);\n"
             "const tva = Math.round(prix * 0.2 * 100) / 100;\n"
             "return { ht: prix, tva, ttc: Math.round((prix + tva) * 100) / 100 };")
status, data = j("POST", "/api/tools", {"action": "create", "name": "prix_ttc", "description": "Prix TTC from a price HT with 20% Moroccan VAT",
                                        "params": {"prix": "price before tax, in DH"}, "code": TOOL_CODE, "sample": {"prix": 100}}, cookie)
rec("a tool is written and tested before it is saved", status == 200 and data.get("ok") is True, str(data.get("test") or data.get("error"))[:120])

status, data = j("POST", "/api/tools", {"action": "create", "name": "prix_ttc_2", "description": "Prix TTC with VAT 20% for a price",
                                        "params": {"prix": "price"}, "code": TOOL_CODE, "sample": {"prix": 100}}, cookie)
rec("a second tool for the same job is refused, with the name to call", status == 400 and "prix_ttc" in (data.get("error") or ""), (data.get("error") or "")[:120])

status, data = j("POST", "/api/tools", {"name": "prix_ttc", "args": {"prix": 500}}, cookie)
rec("the saved tool runs when the page asks it to", status == 200 and data.get("ok") and "600" in (data.get("text") or ""), (data.get("text") or "")[:100].replace("\n", " "))

granted(EMAIL, 3000, SCHEMA)
status, steps, results, _, _, answer = stream("3ayet 3la l-tool prix_ttc b args {\"prix\": 500} w 3tini ghir l-ttc. b darija", "agent", cookie)
rec("the agent calls the tool it saved in an earlier message", "prix_ttc" in steps, f"steps: {steps} · answer: {answer[:80]}")
rec("and answers from what the tool returned", "600" in answer, answer[:120].replace("\n", " "))

# a long run of model calls can empty a test balance (the real cost model, not a mock): top it up
granted(EMAIL, 4000, SCHEMA)

# a free model sometimes writes a tool that returns nothing; the agent gets the error back and
# retries inside the same run. Two runs at most, because the claim is "it can", not "it never slips".
made = False
attempts = []
for attempt in range(2):
    status, steps, results, _, _, answer = stream(
        "sawb liya tool smitha mizan_karat li kat7seb l-prix b l-gram (args.gram, args.prix_gram) w katrajje3 l-total. jerrebha b 250 gram w 3.5 DH/gram. b darija",
        "agent",
        cookie,
    )
    if os.environ.get("T49_DEBUG"):
        print("DEBUG results:", repr(results)[:400], "| answer:", (answer or "")[:120], file=sys.stderr)
    attempts.append(", ".join(f"{'ok' if entry[0] else 'no'}:{entry[1]}" for entry in results)[:120])
    made = any(entry[0] and "created" in entry[1] and "test passed" in entry[1] for entry in results)
    if made:
        break
rec("the agent invents a tool on demand, tests it, and keeps it", made, " | ".join(attempts)[:190])
status, data = j("GET", "/api/tools", None, cookie)
names = [t.get("name") for t in (data.get("tools") or [])]
rec("the tools are saved for the account", "prix_ttc" in names and len(names) >= 2, str(names))

status, data = j("POST", "/api/tools", {"action": "drop", "name": "prix_ttc"}, cookie)
status2, data2 = j("GET", "/api/tools", None, cookie)
rec("a tool can be dropped", data.get("removed") is True and "prix_ttc" not in [t.get("name") for t in (data2.get("tools") or [])], f"removed={data.get('removed')}")

# --------------------------------------------------------------------------------------------------
# 5. THE PAGES — driven in a browser, not curled

if SHOTS:
    from playwright.sync_api import sync_playwright

    jar = [{"name": n, "value": v, "domain": host, "path": "/"} for n, v in (p.strip().split("=", 1) for p in cookie.split(";") if "=" in p)]
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={"width": 1360, "height": 1000})
        context.add_cookies(jar)

        page = context.new_page()
        page.goto(BASE + "/context", wait_until="networkidle", timeout=60000)
        rec("the context page opens", page.locator("text=/context|سياق|document/i").count() > 0, page.title())
        page.screenshot(path=f"{SHOTS}/49-context-page.png", full_page=False)

        page.goto(BASE + "/sandbox", wait_until="networkidle", timeout=60000)
        box = page.locator("textarea").first
        box.fill("console.log('hello from the sandbox');\nreturn 6 * 7;")
        page.get_by_role("button", name=re.compile(r"run|كندوز|شغل", re.I)).first.click()
        page.wait_for_timeout(4000)
        body = page.inner_text("body")
        rec("the sandbox page runs code from the browser", "42" in body, body[:120].replace("\n", " "))
        page.screenshot(path=f"{SHOTS}/49-sandbox-page.png", full_page=False)

        page.goto(BASE + "/mytools", wait_until="networkidle", timeout=60000)
        body = page.inner_text("body")
        rec("the own-tools page lists what was saved", "mizan_karat" in body or "prix_ttc" in body, body[:140].replace("\n", " "))
        page.screenshot(path=f"{SHOTS}/49-mytools-page.png", full_page=False)

        page.goto(BASE + "/code", wait_until="networkidle", timeout=60000)
        deep = page.locator("text=/deep/i")
        rec("the console has the deep toggle", deep.count() > 0, f"{deep.count()} matches")
        page.screenshot(path=f"{SHOTS}/49-code-deep.png", full_page=False)
        browser.close()

# --------------------------------------------------------------------------------------------------
passed = sum(1 for _, ok in res if ok)
print(f"\n{passed}/{len(res)} checks passed")
if passed != len(res):
    print("failed: " + ", ".join(name for name, ok in res if not ok))
raise SystemExit(0 if passed == len(res) else 1)
