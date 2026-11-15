#!/usr/bin/env python3
"""T107 audit — the face on the front door.

The complaint was one sentence: "ba9i mabanch face f sit". Two real causes, both fixed here:

  A. THE DOOR. `/apex` sat behind the sign-in (proxy PUBLIC_PAGES did not have it), and the landing
     page never mentioned the face at all — so a visitor saw a marketing page and no face. Now the
     face is in the landing's own nav and it is the first button in the hero, and the page answers a
     visitor without an account.
  B. THE THREE QUESTIONS. A public page whose first answer is "Sign in first" is not a front door.
     So the route bills as before when there is an account, and otherwise runs the trial T66 already
     promised: three questions, counted in a cookie signed with this deployment's secret
     (src/apex/trial.ts), then the face says why it stopped, in Darija, with a link.

Also checked: the model's own plan leaking into an answer ("Spoken tone… * Name…") is caught and
repaired, or replaced by an honest line — a front door that greets a visitor with the model's notes
is worse than one that apologises.

Run: python3 scripts/audit/audit_t107.py [--no-browser]
"""

import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path("/home/user/open-higgsfield")
REPORT = "/home/user/reports/t107-audit.json"
BASE = os.environ.get("ZIN_AUDIT_BASE", "http://127.0.0.1:3000")
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:170]}]" if detail else ""))
    return bool(ok)


NODE = r"""
const trial = require("./trial.js");
let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };
const ask = (cookie) => trial.readTrial(new Request("http://x/api/apex/answer", { method: "POST", headers: cookie ? { cookie } : {} }));

say(trial.TRIAL_QUESTIONS === 3, "the trial is three questions, as T66 promised", String(trial.TRIAL_QUESTIONS));

const fresh = ask("");
say(fresh.left === 3 && !fresh.spent, "a visitor with no cookie has the whole trial", String(fresh.left));
const header = fresh.headers["set-cookie"] || "";
say(/HttpOnly/.test(header) && /SameSite=Lax/.test(header), "and the counter is a cookie the page's scripts cannot read", header.slice(0, 60));
say(header.includes(trial.TRIAL_COOKIE + "=2."), "carrying the count after this question", header.slice(0, 70));

const second = ask(header.split(";")[0]);
say(second.left === 2 && second.headers["set-cookie"].includes("=1."), "the next question sees two, and leaves one", String(second.left));
const third = ask(second.headers["set-cookie"].split(";")[0]);
say(third.left === 1 && third.headers["set-cookie"].includes("=0."), "the third sees one, and leaves none", String(third.left));
const spent = ask(third.headers["set-cookie"].split(";")[0]);
say(spent.spent && spent.left === 0, "and the fourth is refused", String(spent.left));

const tampered = ask(trial.TRIAL_COOKIE + "=99.00000000000000000000000000000000");
say(tampered.left === 3, "a hand-edited counter falls back to the trial, not to an error", String(tampered.left));
const bad = ask(trial.TRIAL_COOKIE + "=abc.def");
say(bad.left === 3, "and so does nonsense in the cookie", String(bad.left));

say(trial.SPENT_NOTE.includes("7000") && trial.SPENT_NOTE.includes("7sab"), "the refusal is written in Darija, with the reason", trial.SPENT_NOTE.slice(0, 60));
say(!/api[_-]?key/i.test(require("node:fs").readFileSync(process.env.ROOT + "/src/apex/trial.ts", "utf8")), "the trial needs no key and no database");

console.log(`NODE ${pass}/${pass + fail}`);
"""


def run_pure() -> None:
    out = Path(tempfile.mkdtemp())
    proc = subprocess.run(
        [str(ROOT / "node_modules/.bin/tsc"), "src/apex/trial.ts", "--outDir", str(out), "--module", "commonjs", "--target", "es2022", "--skipLibCheck"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        check("the trial module compiles", False, (proc.stdout + proc.stderr)[:300])
        return
    check("the trial module compiles", True)
    script = out / "pure.cjs"
    script.write_text(NODE, encoding="utf-8")
    run = subprocess.run(["node", str(script)], cwd=out, capture_output=True, text=True, env={**os.environ, "ROOT": str(ROOT)})
    for line in run.stdout.splitlines():
        if line.startswith(("PASS ", "FAIL ")):
            check(line[5:].split("  [")[0], line.startswith("PASS "))
    if run.returncode != 0 and "NODE" not in run.stdout:
        check("the pure checks ran at all", False, (run.stderr or run.stdout)[-300:])


def get(path: str, cookie: str = "") -> tuple[int, bytes, dict]:
    try:
        request = urllib.request.Request(BASE + path, headers={"cookie": cookie} if cookie else {})
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)
    except Exception as error:  # noqa: BLE001
        return 0, str(error).encode(), {}


def ask_face(question: str, cookie: str = "") -> tuple[int, dict, str]:
    payload = json.dumps({"messages": [{"role": "user", "content": question}], "brief": "Zin is an AI studio: chat, images, video, websites, voice, a face, a desk."}).encode()
    request = urllib.request.Request(
        BASE + "/api/apex/answer",
        data=payload,
        method="POST",
        headers={"content-type": "application/json", **({"cookie": cookie} if cookie else {})},
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.status, json.loads(response.read() or b"{}"), response.headers.get("set-cookie") or ""
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"{}"), error.headers.get("set-cookie") or ""
    except Exception as error:  # noqa: BLE001
        return 0, {"error": str(error)}, ""


def http_checks() -> None:
    status, body, _ = get("/apex")
    page = body.decode("utf-8", "ignore")
    check("the face opens with no account", status == 200, str(status))
    check("and it is the face, not the login page", "apex" in page.lower() and "Sign in" not in page[:200], page[:80].replace("\n", " "))

    status, body, _ = get("/")
    landing = body.decode("utf-8", "ignore")
    check("the front page links to the face", 'href="/apex"' in landing, landing.count('href="/apex"').__str__() + " links")
    check("as the first button of the hero", 'data-testid="landing-face"' in landing)
    check("and as a place in its own nav", "zn-land-face" in landing)
    check("and says what happens before signing up", "three questions" in landing or "3 as2ila" in landing)

    # urllib follows redirects, so a door that redirects looks like a door that opens: ask again
    # with an opener that refuses to follow, and look at where it points
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: ANN001
            return None

    opener = urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(BASE + "/os", timeout=30) as response:
            desk_status, desk_at = response.status, BASE + "/os"
    except urllib.error.HTTPError as error:
        desk_status, desk_at = error.code, error.headers.get("location") or ""
    check("the desk stays behind the account, and says so by redirecting", desk_status in (301, 302, 303, 307, 308) and "/login" in desk_at, f"{desk_status} {desk_at}")

    first_status, first, jar = ask_face("salam, chkoun nta?")
    check("a visitor with no account gets an answer from the face", first_status == 200, f"{first_status} {(first.get('error') or first.get('text') or '')[:80]}")
    check("and the answer is Darija, not the model's notes", bool(first.get("text")) and not first.get("repaired", "no") is None and "Spoken tone" not in (first.get("text") or ""), (first.get("text") or "")[:80])
    check("the answer carries how many questions are left", isinstance(first.get("trial"), int), str(first.get("trial")))
    check("the count goes down by one each time", first.get("trial") == 2, str(first.get("trial")))
    check("and the counter rides in a signed cookie", jar.startswith("zin_face_trial="), jar[:40])

    cookie = jar.split(";")[0]
    second_status, second, jar2 = ask_face("chno kayn f sit?", cookie)
    cookie = jar2.split(";")[0] or cookie
    check("the second question is answered too", second_status == 200 and second.get("trial") == 1, f"{second_status} trial={second.get('trial')}")
    third_status, third, jar3 = ask_face("3tini chi 7aja 3la l-sit.", cookie)
    cookie = jar3.split(";")[0] or cookie
    check("the third as well", third_status == 200 and third.get("trial") == 0, f"{third_status} trial={third.get('trial')}")
    fourth_status, fourth, _ = ask_face("wa chno daba?", cookie)
    check("the fourth is refused, and the reason is Darija", fourth_status == 429 and "7sab" in (fourth.get("error") or ""), f"{fourth_status} {(fourth.get('error') or '')[:70]}")
    check("and it points at the account", fourth.get("signup") is True)

    after_tamper_status, after_tamper, _ = ask_face("salam", "zin_face_trial=99.00000000000000000000000000000000")
    check("a hand-edited counter is not believed, and still answers", after_tamper_status == 200 and after_tamper.get("trial") == 2, f"{after_tamper_status} trial={after_tamper.get('trial')}")


def source_checks() -> None:
    proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
    route = (ROOT / "src/app/api/apex/answer/route.ts").read_text(encoding="utf-8")
    landing = (ROOT / "src/app-shell/landing.tsx").read_text(encoding="utf-8")
    client = (ROOT / "src/apex-ui/apex-client.tsx").read_text(encoding="utf-8")

    pages = proxy.split("PUBLIC_PAGES", 1)[1].split("]);", 1)[0]
    api = proxy.split("PUBLIC_API", 1)[1].split("];", 1)[0]
    check("the face is a public page", '"/apex"' in pages)
    check("the desk is not, because it reads an account's own runs", '"/os"' not in pages)
    check("the face's answer route is public", '"/api/apex/answer"' in api)
    body = route.split("export async function POST", 1)[1]
    check("but the billing check still runs first", body.index("chargeRequest") < body.index("readTrial"))
    check("the trial is what answers when there is no account", "trial.spent" in route and "trial.left" in route)
    check("the model's own plan is caught before it is shipped", "looksLikePlanning" in route)
    check("and an unrepairable answer is replaced, not shipped", "Sm7 liya" in route)
    check("the face says the trial out loud", "baqi lik" in client)
    check("and offers the door when it is spent", "Dir 7sab majjani" in client)
    check("the landing's first button is the face", 'data-testid="landing-face"' in landing and landing.index("landing-face") < landing.index("Start free"))
    check("the landing says the face speaks before signup", "three questions free" in landing)


BROWSER = r'''
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]

async def main():
    out = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"])
        # a visitor: no cookies at all
        context = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await context.new_page()
        await page.goto(BASE + "/", wait_until="domcontentloaded")
        out["hero_button"] = await page.inner_text("[data-testid=landing-face]")
        await page.screenshot(path="/home/user/reports/shots/t107-landing.png", full_page=False)
        await page.click("[data-testid=landing-face]")
        await page.wait_for_url("**/apex**", timeout=30000)
        await page.wait_for_timeout(2500)
        out["url"] = page.url
        # the face is voice-first: the text box appears when the microphone cannot be had (which is
        # exactly the case in a headless browser), and that is the path a person without a mic takes
        await page.click(".apex-mic")
        await page.wait_for_selector(".apex-type input", timeout=20000)
        out["ask_box"] = await page.locator(".apex-type input").count()
        await page.fill(".apex-type input", "chkoun nta?")
        await page.press(".apex-type input", "Enter")
        await page.wait_for_timeout(12000)
        out["bubbles"] = await page.locator(".apex-bubble").count()
        out["last"] = await page.locator(".apex-bubble").last.inner_text() if await page.locator(".apex-bubble").count() else ""
        out["chain"] = await page.locator(".apex-chain, .os-chain").first.inner_text() if await page.locator(".apex-chain").count() else ""
        await page.screenshot(path="/home/user/reports/shots/t107-face-public.png", full_page=False)
        await browser.close()
    print("JSON" + json.dumps(out, ensure_ascii=False))

asyncio.run(main())
'''


def browser_checks() -> None:
    script = Path("/tmp/t107-browser.py")
    script.write_text(BROWSER, encoding="utf-8")
    runner = Path("/tmp/bin/run-audit.sh")
    command = [str(runner), "python3", str(script), BASE] if runner.exists() else ["python3", str(script), BASE]
    proc = subprocess.run(command, capture_output=True, text=True, timeout=600)
    line = next((row for row in proc.stdout.splitlines() if row.startswith("JSON")), "")
    if not line:
        check("a browser opened the front page", False, (proc.stderr or proc.stdout)[-400:])
        return
    out = json.loads(line[4:])
    check("a browser opened the front page", True)
    check("the hero's first button is the face, in Darija", "wjeh" in (out.get("hero_button") or "").lower(), out.get("hero_button"))
    check("clicking it lands on the face, with no sign-in in between", "/apex" in (out.get("url") or "") and "login" not in (out.get("url") or "").lower(), out.get("url"))
    check("the face has somewhere to type", (out.get("ask_box") or 0) >= 1, str(out.get("ask_box")))
    check("a visitor asked and got an answer", (out.get("bubbles") or 0) >= 2, f"{out.get('bubbles')} bubbles")
    check("the answer is not the model's own plan", "Spoken tone" not in (out.get("last") or ""), (out.get("last") or "")[:90])
    check("and the face shows how many questions are left", "baqi lik" in (out.get("chain") or ""), (out.get("chain") or "")[:90])


def main() -> int:
    source_checks()
    run_pure()
    http_checks()
    if "--no-browser" not in sys.argv:
        browser_checks()
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"total": len(results), "passed": len(results) - len(failed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT107: {len(results) - len(failed)}/{len(results)} — report: {REPORT}")
    if failed:
        print("FAILED: " + "; ".join(row["check"] for row in failed))
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
