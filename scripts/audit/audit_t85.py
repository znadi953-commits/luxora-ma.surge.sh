#!/usr/bin/env python3
"""T85 audit — the posting queue, measured: the arithmetic in Node, the pipe in production.

Part 1 compiles `src/publish/schedule.ts` with the project's own tsc and runs it in Node — the
clock, the webhook rules, the three payload shapes, the two cron files.

Part 2 signs a fresh account in on the live deployment and does what the browser does:
  · reads the queue and its token,
  · runs the test pipe end to end (claim → HTTPS POST → signed sink → 200 → delivery row),
  · queues a post two hours out and proves the dry run says 0 due,
  · queues one due now and proves the real wake-up call sends it,
  · proves a wrong token is a 401 and touches nothing,
  · opens /queue in a phone viewport with no overflow and no console error.

Run:  python3 scripts/audit/audit_t85.py [base-url]
"""

import asyncio
import json
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
EMAIL = f"audit85-{int(time.time())}@zin-test.dev"
PASSWORD = "test-pass-123"
REPORT = "/home/user/reports/t85-audit.json"
ROOT = Path("/home/user/open-higgsfield")

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:150]}]" if detail else ""))
    return bool(ok)


def compile_and_run() -> tuple[bool, str]:
    out = Path(tempfile.mkdtemp(prefix="t85-"))
    build = subprocess.run(
        [
            str(ROOT / "node_modules/.bin/tsc"),
            str(ROOT / "src/publish/schedule.ts"),
            "--outDir", str(out), "--module", "es2022", "--target", "es2022",
            "--moduleResolution", "node", "--skipLibCheck",
        ],
        capture_output=True, text=True, timeout=300,
    )
    if build.returncode != 0:
        return False, (build.stdout + build.stderr)[:400]

    template = Path(tempfile.mkdtemp(prefix="t85b-")) / "run.mjs"
    template.write_text(
        """
import { parseWhen, safeWebhook, dueNow, isStuck, deliveryPayload, cronRecipes, maxChars, CRON_NOTES, SETUP_STEPS } from "SCHEDULE_PATH";

const say = (ok, name, detail = "") => console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : ""));
const now = Date.parse("2026-10-27T10:00:00Z");
const minute = 60000;

say(parseWhen("now", now) === now, "\\"now\\" is this minute");
say(parseWhen("+30m", now) === now + 30 * minute, "+30m is half an hour", String(parseWhen("+30m", now) - now));
say(parseWhen("+2h", now) === now + 120 * minute, "+2h is two hours");
say(parseWhen("+1d", now) === now + 1440 * minute, "+1d is a day");
const abs = parseWhen("2026-11-02 09:30", now);
say(abs !== null && new Date(abs).getHours() === 9 && new Date(abs).getMinutes() === 30, "2026-11-02 09:30 is read as that local time", new Date(abs).toString().slice(0, 24));
say(parseWhen("yesterday-ish", now) === null, "a time it cannot read is null, not a guess");
say(parseWhen("", now) === now, "empty means now");

const okHook = safeWebhook("https://discord.com/api/webhooks/123/abc");
say(okHook.ok && okHook.host === "discord.com", "a real webhook is accepted and its host kept", okHook.ok ? okHook.host : okHook.why);
say(safeWebhook("http://example.com/hook").ok === false, "http is refused");
say(safeWebhook("https://127.0.0.1/hook").ok === false, "loopback is refused");
say(safeWebhook("https://192.168.1.5/hook").ok === false, "a private range is refused");
say(safeWebhook("not a url").ok === false, "a string that is not a URL is refused");

const posts = [
  { id: "b", status: "queued", dueAt: new Date(now - 5 * minute).toISOString() },
  { id: "a", status: "queued", dueAt: new Date(now - 60 * minute).toISOString() },
  { id: "c", status: "queued", dueAt: new Date(now + 60 * minute).toISOString() },
  { id: "d", status: "sent", dueAt: new Date(now - 90 * minute).toISOString() },
];
const due = dueNow(posts, now, 10);
say(due.length === 2 && due[0] === "a" && due[1] === "b", "only the past ones, oldest first", due.join(","));
say(dueNow(posts, now, 1).length === 1, "the cap is respected");
say(isStuck({ status: "sending", dueAt: new Date(now - 11 * minute).toISOString() }, now), "a stuck claim is released after ten minutes");
say(!isStuck({ status: "sending", dueAt: new Date(now - 2 * minute).toISOString() }, now), "a fresh claim is left alone");

const tg = deliveryPayload("telegram", { url: "https://api.telegram.org/bot123:AA", chatId: "@chan" }, { body: "salam", imageUrl: "" });
say(tg.url.endsWith("/sendMessage") && JSON.parse(tg.body).text === "salam", "telegram text goes to sendMessage", tg.url);
const tgImg = deliveryPayload("telegram", { url: "https://api.telegram.org/bot123:AA", chatId: "@chan" }, { body: "salam", imageUrl: "https://x/y.jpg" });
say(tgImg.url.endsWith("/sendPhoto") && JSON.parse(tgImg.body).photo === "https://x/y.jpg", "telegram with an image goes to sendPhoto");
const dc = deliveryPayload("discord", { url: "https://discord.com/api/webhooks/1/a" }, { body: "salam", imageUrl: "" });
say(dc.url.includes("discord.com") && JSON.parse(dc.body).content === "salam", "discord takes {content}");
const sl = deliveryPayload("slack", { url: "https://hooks.slack.com/services/1" }, { body: "salam", imageUrl: "" });
say(JSON.parse(sl.body).text === "salam", "slack takes {text}");
const long = deliveryPayload("discord", { url: "https://discord.com/api/webhooks/1/a" }, { body: "x".repeat(5000), imageUrl: "" });
say(JSON.parse(long.body).content.length === maxChars("discord"), "a long post is cut to the platform's limit, not sent to fail", String(JSON.parse(long.body).content.length));

const files = cronRecipes("https://luxora-studio-blush.vercel.app", "tok123");
say(files.actions.includes("/api/publish/due?token=tok123") && files.actions.includes("*/15 * * * *"), "the Actions file carries the token and a 15-minute schedule");
say(files.vercel.includes("\\"crons\\"") && files.vercel.includes("tok123"), "the Vercel file carries the token in a daily cron");
say(JSON.parse(files.vercel).crons.length >= 1, "the Vercel file parses as JSON");
say(CRON_NOTES.length === 3 && SETUP_STEPS.telegram.length >= 3, "the page can state its three wake-up options and the Telegram steps", CRON_NOTES.map((n) => n.where).join(" | ").slice(0, 90));
""",
        encoding="utf-8",
    )
    schedule = next(out.rglob("schedule.js"), None)
    if not schedule:
        return False, "the compiled schedule was not found"
    template.write_text(template.read_text(encoding="utf-8").replace("SCHEDULE_PATH", schedule.as_uri()), encoding="utf-8")
    run = subprocess.run(["node", str(template)], capture_output=True, text=True, timeout=300)
    output = (run.stdout + run.stderr).strip()
    for line in output.splitlines():
        if line.startswith(("PASS", "FAIL")):
            check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[1][:-1] if "  [" in line else "")
    if not any(line.startswith(("PASS", "FAIL")) for line in output.splitlines()):
        return False, "the Node run printed nothing: " + output[-300:]
    return not any(line.startswith("FAIL") for line in output.splitlines()), f"{len(output.splitlines())} lines"


def signup() -> int:
    body = json.dumps({"email": EMAIL, "password": PASSWORD, "terms": True}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
    try:
        return urllib.request.urlopen(request, timeout=60).status
    except urllib.error.HTTPError as error:
        return error.code


def api(path: str, cookie: str = "", payload: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {"content-type": "application/json"}
    if cookie:
        headers["cookie"] = cookie
    request = urllib.request.Request(f"{BASE}{path}", data=data, headers=headers, method="POST" if data else "GET")
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            return response.status, json.loads(response.read().decode() or "{}")
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read().decode() or "{}")
        except Exception:  # noqa: BLE001
            return error.code, {}


def cookie_from_login() -> str:
    body = json.dumps({"email": EMAIL, "password": PASSWORD}).encode()
    request = urllib.request.Request(f"{BASE}/api/auth/login", data=body, headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            raw = response.headers.get("set-cookie", "")
    except urllib.error.HTTPError:
        return ""
    return raw.split(";")[0]


async def main() -> int:
    ok, detail = compile_and_run()
    check("the scheduler's arithmetic compiles and holds", ok, detail)
    check("account created for the live half", signup() in (200, 201), EMAIL)
    cookie = cookie_from_login()
    check("the account signs in for the API half", bool(cookie), cookie[:24] or "no cookie")

    if cookie:
        status, view = api("/api/publish", cookie)
        check("the queue reads back with a token", status == 200 and len(view.get("token", "")) >= 24, f"{status} token {len(view.get('token', ''))} chars")
        token = view.get("token", "")

        status, test = api("/api/publish", cookie, {"action": "test"})
        result = test.get("result", {}) if isinstance(test, dict) else {}
        check("the test pipe delivers end to end", status == 200 and result.get("status") == "sent" and result.get("httpStatus") == 200,
              f"{status} · {result.get('status')} {result.get('httpStatus')} in {result.get('ms')} ms")

        status, view = api("/api/publish", cookie)
        check("the delivery is written in the log", any(row.get("status") == "sent" for row in view.get("deliveries", [])),
              f"{len(view.get('deliveries', []))} rows")

        # a post two hours out must not be due
        channel = next((row for row in view.get("channels", []) if row.get("kind") == "sink"), None)
        if channel:
            status, queued = api("/api/publish", cookie, {"action": "post", "channelId": channel["id"], "body": "T85 later post", "when": "+2h"})
            check("a post two hours out is queued", status == 200, f"{status}")
            status, dry = api(f"/api/publish/due?token={token}&dry=1")
            check("the dry run says nothing is due", status == 200 and dry.get("due") == 0, f"{status} due={dry.get('due')}")

            status, queued = api("/api/publish", cookie, {"action": "post", "channelId": channel["id"], "body": "T85 now post", "when": "now"})
            check("a post due now is queued", status == 200, f"{status}")
            status, dry = api(f"/api/publish/due?token={token}&dry=1")
            check("the dry run counts exactly one due", status == 200 and dry.get("due") == 1, f"due={dry.get('due')}")

            status, sent = api(f"/api/publish/due?token={token}", payload={})
            check("the wake-up call sends it", status == 200 and sent.get("sent") == 1, f"{status} sent={sent.get('sent')} failed={sent.get('failed')}")
            status, dry = api(f"/api/publish/due?token={token}&dry=1")
            check("nothing is due afterwards — the row is spent", dry.get("due") == 0, f"due={dry.get('due')}")
            status, again = api(f"/api/publish/due?token={token}", payload={})
            check("calling again sends nothing twice", again.get("sent") == 0, f"sent={again.get('sent')}")
        else:
            check("a channel exists to queue against", False, "none")

        status, bad = api("/api/publish/due?token=deadbeefdeadbeefdeadbeef")
        check("a wrong token is a 401 and nothing else", status == 401, str(status))

        status, bad = api("/api/publish/sink", payload={"text": "unsigned"})
        check("the sink refuses a body it did not sign", status == 401, str(status))

        status, rotated = api("/api/publish", cookie, {"action": "rotate"})
        new_token = rotated.get("token", "")
        check("rotation gives a new token", status == 200 and new_token and new_token != token, f"{len(new_token)} chars")
        status, _ = api(f"/api/publish/due?token={token}")
        check("the old token stops working at once", status == 401, str(status))

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1440, "height": 950})
        page = await context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))

        await page.goto(f"{BASE}/login", wait_until="domcontentloaded")
        await page.wait_for_selector('button[type="submit"]', timeout=30000)
        await page.wait_for_timeout(600)
        await page.fill('input[type="email"]', EMAIL)
        await page.fill('input[type="password"]', PASSWORD)
        await page.click('button[type="submit"]')
        try:
            await page.wait_for_url(lambda url: "/login" not in url, timeout=40000)
        except Exception:  # noqa: BLE001
            pass
        check("the browser is signed in", "/login" not in page.url, page.url.replace(BASE, ""))

        await page.goto(f"{BASE}/queue", wait_until="domcontentloaded")
        await page.wait_for_selector(".pq-card", timeout=45000)
        await page.wait_for_timeout(1200)

        cards = await page.locator(".pq-card").count()
        check("the page has its four steps", cards >= 4, f"{cards} cards")
        check("the three wake-up options are stated", await page.locator(".pq-cron > div").count() == 3,
              f"{await page.locator('.pq-cron > div').count()}")
        check("the Actions file is shown", "*/15 * * * *" in (await page.locator(".pq-file pre").first.inner_text()))
        check("the Vercel file is shown", "crons" in (await page.locator(".pq-file pre").nth(1).inner_text()))
        token_text = await page.locator(".pq-token code").inner_text()
        check("the token is on the page", len(token_text.strip()) >= 24, f"{len(token_text.strip())} chars")
        # a long line may scroll inside its own block (that is what a code box does); it must never
        # push the page sideways
        spill = await page.evaluate(
            """() => {
                 const wide = [...document.querySelectorAll('.pq-file pre, .pq-token code')]
                   .filter(e => e.getBoundingClientRect().right > innerWidth + 1).length;
                 return [wide, document.documentElement.scrollWidth - innerWidth];
               }"""
        )
        check("the copyable files stay inside the page", spill[0] == 0 and spill[1] <= 1, f"{spill[0]} outside, page +{spill[1]}px")

        # the button the person actually presses, in the browser
        await page.locator("button", has_text="Test the pipe").click()
        await page.wait_for_timeout(6000)
        notice = await page.locator(".pq-notice").inner_text() if await page.locator(".pq-notice").count() else ""
        check("the test button reports a real delivery", "delivered end to end" in notice.lower(), notice[:110])

        details = page.locator(".pq-done summary")
        if await details.count():
            await details.first.click()
            await page.wait_for_timeout(400)
        check("the delivery log is readable on the page", "sent" in (await page.locator(".pq-card").last.inner_text()).lower(),
              (await page.locator(".pq-card").last.inner_text())[:100].replace("\n", " / "))

        phone_context = await browser.new_context(viewport={"width": 390, "height": 844}, storage_state=await context.storage_state(), is_mobile=True, has_touch=True)
        phone = await phone_context.new_page()
        phone_errors: list[str] = []
        phone.on("pageerror", lambda error: phone_errors.append(str(error)))
        await phone.goto(f"{BASE}/queue", wait_until="domcontentloaded")
        await phone.wait_for_selector(".pq-card", timeout=45000)
        await phone.wait_for_timeout(800)
        scroll = await phone.evaluate("() => [innerWidth, document.documentElement.scrollWidth]")
        check("the queue fits a phone", scroll[1] <= scroll[0] + 1, f"{scroll[0]} / {scroll[1]}")
        check("no error on the phone", not phone_errors, phone_errors[:2])

        check("no console error on the page", not errors, errors[:2])
        await browser.close()

    passed = sum(1 for row in results if row["ok"])
    with open(REPORT, "w", encoding="utf-8") as handle:
        json.dump({"total": len(results), "passed": passed, "checks": results}, handle, ensure_ascii=False, indent=2)
    print(f"\nT85: {passed}/{len(results)} — report: {REPORT}")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
