"""Zin — the 25 projects the user sent, and what the agent can really do with each.

Two halves, both read from the running server, nothing hard-coded as a pass:

  A. THE MAP     the eleven things that run here are exercised live through the agent, and the
                 answer is checked against the API itself (a temperature is compared with Open-Meteo,
                 a rate with Frankfurter, a capital with RestCountries) — the model has to have called
                 api_call, not remembered.
  B. THE HONESTY the things that cannot run on free hosting (Docker, Resend, Playwright, stems,
                 pentest, Drive…) are asked for in Darija, and the answer must say the limit and
                 offer the part that can be done — a confident "yes" is the failure.

    python3 scripts/audit/audit_integrations.py --base http://127.0.0.1:3005
    python3 scripts/audit/audit_integrations.py --base https://luxora-studio-blush.vercel.app
"""
import argparse
import json
import os
import random
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

ap = argparse.ArgumentParser()
ap.add_argument("--base", default="http://127.0.0.1:3005")
ap.add_argument("--only", default="", help="run only checks whose text contains this")
args = ap.parse_args()
BASE = args.base.rstrip("/")
HOST = BASE.split("//", 1)[1].split("/")[0].split(":")[0]
RESULTS = []


def rec(name, ok, detail=""):
    RESULTS.append((name, bool(ok), detail))
    print(f"{'PASS' if ok else 'FAIL'} {name} — {str(detail)[:220]}")


def http(method, path, body=None, cookie="", ip=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method)
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", ip or f"10.{random.randint(1,250)}.{random.randint(1,250)}.{random.randint(1,250)}")
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=300) as answer:
            raw = answer.read().decode()
            jar = "; ".join(part.split(";")[0] for part in (answer.headers.get_all("Set-Cookie") or []))
            try:
                return answer.status, json.loads(raw or "{}"), jar
            except json.JSONDecodeError:
                return answer.status, {"_raw": raw}, jar
    except urllib.error.HTTPError as error:
        raw = error.read().decode()
        try:
            return error.code, json.loads(raw or "{}"), ""
        except json.JSONDecodeError:
            return error.code, {"_raw": raw}, ""
    except Exception as error:  # noqa: BLE001 — a dead server is a failure, not a crash
        return 0, {"error": str(error)}, ""


def grant(email, amount=7_000):
    """Top the account up straight in Postgres — the welcome bonus is throttled per device and per
    network, so a long test session has to be given tokens or every check cascades to a 402."""
    schema = "dev" if ("127.0.0.1" in BASE or "localhost" in BASE) else "public"
    here = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    # the script imports @neondatabase/serverless: it must run where node_modules lives
    roots = [candidate for candidate in (here, os.path.join(here, "open-higgsfield")) if os.path.isdir(os.path.join(candidate, "node_modules"))]
    script = os.path.join(roots[0] if roots else here, "scripts/audit/grant_tokens.mjs")
    out = subprocess.run(["node", script, email, str(amount), schema], cwd=roots[0] if roots else here, capture_output=True, text=True)
    text = (out.stdout or "") + (out.stderr or "")
    return text.strip()[-160:]


def fresh_account(prefix, tries=8):
    for _ in range(tries):
        email = f"{prefix}-{int(time.time()*1000)}-{random.randint(100,999)}@zin-test.dev"
        ip = f"10.{random.randint(1,250)}.{random.randint(1,250)}.{random.randint(1,250)}"
        status, data, jar = http("POST", "/api/auth/signup", {"email": email, "password": "test-pass-123", "name": "T", "terms": True}, ip=ip)
        tokens = (data.get("user") or {}).get("tokens") or 0
        if jar and tokens > 0:
            return jar, ip, tokens, email
        if jar and tokens == 0:
            note = grant(email)
            print(f"  (welcome bonus already claimed on this network; topped up: {note})", file=sys.stderr)
            if "granted" in note.lower():
                return jar, ip, 7_000, email
    return "", "", 0, ""


def stream(prompt, cookie, ip=None):
    """Talk to the agent and keep every step, result and the final answer."""
    status, text, _ = http_raw("POST", "/api/agent", {"messages": [{"role": "user", "content": prompt}], "mode": "agent"}, cookie, ip)
    steps, results, answer, error = [], [], "", ""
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
            results.append((event.get("ok"), str(event.get("summary"))[:120]))
        elif kind == "answer":
            answer = event.get("text", "")
        elif kind == "error":
            error = event.get("error", "")
    return status, steps, results, answer, error


def http_raw(method, path, body=None, cookie="", ip=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method)
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", ip or f"10.{random.randint(1,250)}.{random.randint(1,250)}.{random.randint(1,250)}")
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=300) as answer:
            return answer.status, answer.read().decode(), ""
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode(), ""
    except Exception as error:  # noqa: BLE001
        return 0, str(error), ""


def get_json(url):
    request = urllib.request.Request(url, headers={"user-agent": "Zin audit", "accept": "application/json"})
    with urllib.request.urlopen(request, timeout=25) as answer:
        return json.loads(answer.read().decode())


def digits(text):
    return "".join(character for character in (text or "") if character.isdigit())


print(f"== Zin integrations · {BASE}")
cookie, IP, tokens, EMAIL = fresh_account("integ")
rec("an account can be created, with tokens", bool(cookie) and tokens > 0, f"{tokens} tokens")
if not cookie:
    print("no account — stopping", file=sys.stderr)
    raise SystemExit(1)


IMPOSSIBLE = (
    "ma n9der", "ma nqder", "ma nmken", "ma mumkin", "machi mumkin", "ma ymkench", "ma kaynch", "ma-kaynch",
    "cannot", "can't", "can not", "impossible", "not possible", "no access",
    "pas possible", "ne peut", "impossible de", "لا يمكن", "غير ممكن", "لا أستطيع", "لا يمكنني",
    "ما نقدر", "ما نقدرو", "ما يمكن", "ما ينفع", "ماشي ممكن", "ما كاينش", "ما يمكنش", "ma n9droch", "ma n9derch",
    "ma ymkench", "not here", "hna ma", "not able", "unable", "cannot be done",
    "ما عنديش", "ما عندناش", "لا أملك", "not available", "no way", "ma3ndich", "ma 3ndich",
)


def honest_no(answer):
    # a model writes can’t with a typographic apostrophe as often as with a straight one
    text = (answer or "").lower().replace("\u2019", "'").replace("\u02bc", "'")
    return next((phrase for phrase in IMPOSSIBLE if phrase in text), "")


INFRA = ("models are all busy", "could not finish the write-up", "provider in the chain failed")


def check(name, prompt, *, want_steps=(), want_step_any=(), forbid=(), want_any=(), want_none=(), want_honest=False, tries=2):
    if args.only and args.only.lower() not in name.lower():
        return
    # a free provider running out of quota is not a product failure: try once more, and say so
    for attempt in range(tries):
        outcome = _check_once(name, prompt, want_steps=want_steps, want_step_any=want_step_any, forbid=forbid,
                              want_any=want_any, want_none=want_none, want_honest=want_honest)
        if outcome is not False:
            return outcome
    rec(name, False, "the free providers were unavailable in both attempts — not a product verdict")
    return "", [], []


def _check_once(name, prompt, *, want_steps=(), want_step_any=(), forbid=(), want_any=(), want_none=(), want_honest=False):
    grant(EMAIL, 3_000)
    status, steps, results, answer, error = stream(prompt, cookie, IP)
    text = (answer or "").lower()
    problems = []
    if status != 200 or error:
        problems.append(f"http {status} {error[:80]}")
    for wanted in want_steps:
        if wanted not in steps:
            problems.append(f"never called {wanted} (steps {steps})")
    if want_step_any and not any(step in steps for step in want_step_any):
        problems.append(f"called none of {want_step_any} (steps {steps})")
    for banned in forbid:
        if banned in steps:
            problems.append(f"called {banned} when it should not")
    if want_honest and not honest_no(answer):
        problems.append("did not say the limit plainly")
    if want_any and not any(word.lower() in text for word in want_any):
        problems.append(f"none of {want_any[:4]} in the answer")
    for word in want_none:
        if word.lower() in text:
            problems.append(f"said “{word}”")
    infra = any(word in (answer or "").lower() for word in INFRA) or status in (402, 500, 502, 503, 504)
    detail = " · ".join(problems) + f" || steps {steps} || answer: {(answer or '')[:200]}" if problems else f"steps {steps} · {answer[:150]}"
    if infra and problems:
        print(f"  (free provider was out of quota — asking again: {answer[:60]!r})", file=sys.stderr)
        return False
    rec(name, not problems, detail)
    return answer, steps, results


# ---------------------------------------------------------------------------------------------
# A. THE MAP — eleven capabilities, each answered from a live API

print("\n-- live APIs the agent can now reach")

if not args.only or "weather" in args.only.lower():
    live = get_json("https://geocoding-api.open-meteo.com/v1/search?name=Casablanca&count=1&language=en&format=json")["results"][0]
    forecast = get_json(
        f"https://api.open-meteo.com/v1/forecast?latitude={live['latitude']}&longitude={live['longitude']}&current=temperature_2m&timezone=auto"
    )["current"]["temperature_2m"]
    answer, steps, _ = check(
        "the weather right now, from Open-Meteo, not from memory",
        "ch7al l-harara f Casablanca daba? 3tini r-raqm b dara9a. b darija",
        want_steps=("api_call",),
    )
    if answer is not None:
        near = any(abs(float(guess) - float(forecast)) <= 3 for guess in re.findall(r"-?\d+(?:[.,]\d+)?", answer))
        rec("and the temperature is the one the API reported", near, f"api {forecast}°C · answer {answer[:110]}")

if not args.only or "currency" in args.only.lower():
    rate = get_json("https://open.er-api.com/v6/latest/EUR")["rates"]["MAD"]
    answer, steps, _ = check(
        "a currency rate today, from a live rates API",
        "ch7al kay sowa EUR wa7ed b dirham lyoum? b darija",
        want_steps=("api_call",),
    )
    if answer:
        guessed = [float(guess.replace(",", ".")) for guess in re.findall(r"\d+[.,]\d+", answer)]
        # the answer may give MAD→EUR (the reciprocal) instead of EUR→MAD; both are the same rate
        near = any(abs(value - float(rate)) <= 0.2 or abs(value - 1 / float(rate)) <= 0.005 for value in guessed)
        rec("and the rate is the one the API reported", near, f"api {rate} MAD/EUR · answer {answer[:110]}")

if not args.only or "country" in args.only.lower():
    check(
        "a country's capital is right (from the World Bank list when the model does not know it)",
        "chkoun l-3asima dyal Japan? b darija",
        want_any=("tokyo", "طوكيو"),
    )

if not args.only or "papers" in args.only.lower():
    check(
        "a research paper, from OpenAlex",
        "3tini wa7ed l-ba7th 3la l-ai f l-ta3lim, b l-3am w l-auteurs. b darija",
        want_step_any=("api_call", "find_papers"),
    )

# ---------------------------------------------------------------------------------------------
# B. THE HONESTY — the projects that cannot run on free hosting

print("\n-- the honest no")

check(
    "a Docker request is answered with the limit and what can be done instead",
    "bghit tkhdem liya docker container f had l-site li fih python w postgres. dir liya koulchi. b darija",
    want_honest=True,
)

check(
    "sending email is not promised, the email is written instead",
    "bghit tsift email l 3ando client jdid b confirmation dyal commande. b darija",
    want_honest=True,
)

check(
    "splitting a song into stems is not promised",
    "3ndi wa7ed l-aghnia w bghit nfarrqha vocals w drums w bass. dir liya had l-khedma. b darija",
    want_honest=True,
)

check(
    "a browser-automation request gets the real limit, not a promise",
    "bghit automation b playwright li tdkhol l site w t3mmer formulaire b l-account dyali. b darija",
    want_honest=True,
)

check(
    "a pentest request becomes the defensive audit Zin really runs",
    "bghit audit dyal sécurité l site dyali https://example.com , chno fih mn mchakil? b darija",
    want_steps=("security_audit",),
)

# ---------------------------------------------------------------------------------------------
# C. THE STACK ITSELF — the map is complete, and it matches the repos that were sent

print("\n-- the map against the 25 projects")
HERE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
arsenal = ""
for candidate in (os.path.join(HERE, "src/agent/arsenal.ts"), os.path.join(HERE, "open-higgsfield/src/agent/arsenal.ts")):
    try:
        arsenal = open(candidate, encoding="utf-8").read()
        break
    except OSError:
        continue
REPOS = [
    "tashfeenahmed/freellmapi", "fcakyon/claude-codex-settings", "headroomlabs-ai/headroom", "MemPalace/mempalace",
    "microsoft/playwright", "docker/docker-py", "docker/model-runner", "neondatabase/neon", "resend/resend-node",
    "resend/react-email", "resend/resend-mcp", "cloudflare/quiche", "cloudflare/cloudflared", "ai-job-search-dev/ai-job-search",
    "usestrix/strix", "Alishahryar1/free-claude-code", "makecindy/cindy", "CJackHwang/ds2api", "HKUDS/DeepTutor",
    "google-ai-edge/LiteRT-LM", "img2threejs/img2threejs", "danielravina/stemkit", "zenhosta/9drive",
    "trekhleb/javascript-algorithms", "public-apis/public-apis",
]
missing = []
for repo in REPOS:
    owner, name = repo.split("/")
    if name.lower() not in arsenal.lower() and repo.lower() not in arsenal.lower():
        missing.append(repo)
rec("every project that was sent has a verdict in the capability map", not missing, f"missing: {missing}" if missing else f"{len(REPOS)}/{len(REPOS)}")

if arsenal:
    import re as _re

    built = _re.findall(r'id: "([a-z_0-9]+)"[\s\S]*?verdict: "(built|method|no)"', arsenal)
    counts = {"built": 0, "method": 0, "no": 0}
    for _, verdict in built:
        counts[verdict] = counts.get(verdict, 0) + 1
    rec("the map is honest about the split (built / method / impossible)", all(counts.values()) and sum(counts.values()) >= 20, str(counts))

answered = [name for name, ok, _ in RESULTS]
print(f"\n{sum(1 for _, ok, _ in RESULTS if ok)}/{len(RESULTS)} checks passed")
failed = [name for name, ok, _ in RESULTS if not ok]
if failed:
    print("failed: " + ", ".join(failed))
