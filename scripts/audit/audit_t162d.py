#!/usr/bin/env python3
"""T162d — Workflows in the studio, and the four networks that really post.

What it checks, in the order the request was made:

  1. /flow is a studio page: the studio's bar, an h1, and it is in the list of pages (so ⌘K, the
     drawer and /directory all find it) and openable without an account
  2. the four networks are nodes, not prose: facebook, telegram, x and instagram are step kinds with
     their own icon in the board's set, their own tile in the "add a step" menu, and their own panel
  3. /api/social/publish behaves: no token → it composes the exact request and sends nothing; a
     missing target, an over-long post or an Instagram post with no picture is refused with a
     sentence that says which; a fake token is a real call and the network's own error comes back
  4. a whole flow runs in the browser: input → Telegram → output, with the compose-only answer
     printed in the run log
  5. Agent team carries "The loop · grades itself, edits its own prompts"
  6. the page fits a phone, and there is no page error on the way

Usage:
    python3 scripts/audit/audit_t162d.py [base_url] [--no-browser]
"""

from __future__ import annotations

import json
import re
import secrets
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100"
NO_BROWSER = "--no-browser" in sys.argv

ok = 0
failed = 0
skipped = 0


def check(name: str, good: bool, detail: str = "") -> bool:
    global ok, failed
    if good:
        ok += 1
        print(f"  ok    {name}{f'  [{detail}]' if detail else ''}")
    else:
        failed += 1
        print(f"  FAIL  {name}{f'  [{detail}]' if detail else ''}")
    return good


def skip(name: str, why: str) -> None:
    global skipped
    skipped += 1
    print(f"  skip  {name}  [{why}]")


def section(title: str) -> None:
    print(f"\n{title}")


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def post(path: str, body: dict) -> tuple[int, dict]:
    data = json.dumps(body).encode()
    request = urllib.request.Request(BASE.rstrip("/") + path, data=data, headers={"content-type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, json.loads(response.read() or b"{}")
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"{}")
    except Exception as error:  # noqa: BLE001
        return 0, {"error": str(error)}


def signup() -> tuple[str, str] | None:
    email = f"t162d-{secrets.token_hex(4)}@zin.local"
    data = json.dumps({"email": email, "password": "Audit-2026-t162d", "name": "T162d audit", "terms": True}).encode()
    request = urllib.request.Request(BASE.rstrip("/") + "/api/auth/signup", data=data, headers={"content-type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            cookies = response.headers.get_all("set-cookie") or []
    except Exception:  # noqa: BLE001
        return None
    for cookie in cookies:
        match = re.match(r"(\w+)=([^;]+)", cookie)
        if match and "session" in match.group(1):
            return match.group(1), match.group(2)
    return None


# ── 1. the page ──────────────────────────────────────────────────────

def page() -> None:
    section("/flow — a studio page, listed where a client looks")
    source = read("src/app/flow/page.tsx")
    check("it wears the studio's bar", "AppNav" in source and 'current="flow"' in source)
    check("it has a title a person can read", "<h1>" in source)
    check("the board is still the board", "FlowClient" in source)
    check("it is in the list of pages", 'href: "/flow"' in read("src/nav/sitemap.ts"))
    check("it is openable without an account", '"/flow"' in read("src/proxy.ts"))
    check("the nav knows the page", '"flow"' in read("src/app-shell/app-nav.tsx"))


# ── 2. the four networks are nodes ───────────────────────────────────

NETWORKS = ["facebook", "telegram", "x", "instagram"]


def nodes() -> None:
    section("the four networks — nodes with their own icon")
    kinds = read("src/flow/types.ts")
    glyphs = read("src/flow-ui/glyphs.tsx")
    canvas = read("src/flow-ui/flow-canvas.tsx")
    client = read("src/flow-ui/flow-client.tsx")
    for network in NETWORKS:
        social = kinds.split("export type SocialKind")[1].split(";")[0]
        step_kind = kinds.split("export type StepKind")[1].split(";")[0]
        check(f"{network} is a step kind", f'"{network}"' in social and "SocialKind" in step_kind)
        check(f"{network} has a mark in the icon set", f'case "{network}":' in glyphs)
        check(f"{network} is offered in the add menu", f'"{network}"' in canvas.split("const ADDABLE")[1].split(";")[0])
        check(f"{network} has its own settings panel", "SocialForm" in client and f"{network}:" in client)
    check("each kind maps to its icon", all(f'{network}: "{network}"' in glyphs for network in NETWORKS))
    check("the board gives each one its own colour", all(f'data-kind="{network}"' in read("src/flow-ui/flow-canvas.css") for network in NETWORKS))
    check("a token field is a password field", 'type="password"' in client)
    check("the panel says where the key lives", "in this browser only" in client)


# ── 3. the route behaves ─────────────────────────────────────────────

def route() -> None:
    section("/api/social/publish — composes, refuses, and calls for real")

    status, body = post("/api/social/publish", {"provider": "telegram", "text": "Bonjour from the audit", "target": "@mychannel"})
    check("no token → 200, and nothing is sent", status == 200 and body.get("sent") is False, str(status))
    check("it composes the exact request", "api.telegram.org" in json.dumps(body.get("request", {})), body.get("detail", "")[:40])
    check("and says why nothing left", "no token" in (body.get("detail") or ""))

    status, body = post("/api/social/publish", {"provider": "telegram", "text": "test", "target": "@mychannel", "token": "123456:FAKE-TOKEN-FROM-AUDIT"})
    check("a fake token is a real call to Telegram", status == 200 and body.get("sent") is False, str(body.get("detail"))[:60])
    check("and Telegram's own answer comes back", any(word in (body.get("detail") or "") for word in ("401", "Unauthorized", "404", "Not Found")), body.get("detail", "")[:60])

    status, body = post("/api/social/publish", {"provider": "x", "text": "a" * 300})
    check("an over-long post is refused before the network", status == 400 and "280" in json.dumps(body), body.get("detail", "")[:60])

    status, body = post("/api/social/publish", {"provider": "instagram", "text": "hi", "target": "17841400000000000"})
    check("Instagram without a picture is refused", status == 400 and "image" in json.dumps(body).lower(), body.get("detail", "")[:60])

    status, body = post("/api/social/publish", {"provider": "telegram", "text": "hi", "target": ""})
    check("a missing chat id is refused", status == 400 and "target" in json.dumps(body), body.get("detail", "")[:60])

    status, body = post("/api/social/publish", {"provider": "myspace", "text": "hi"})
    check("an unknown network is refused by name", status == 400 and "Unknown network" in json.dumps(body))

    status, body = post("/api/social/publish", {"provider": "x", "text": "bonjour"})
    check("X with no token composes and stops too", status == 200 and body.get("sent") is False and "api.x.com" in json.dumps(body.get("request", {})))


# ── 4. the whole flow, in the browser ────────────────────────────────

FLOW = {
    "id": "faudit",
    "name": "Audit — Telegram",
    "emoji": "✈",
    "description": "input → telegram → output",
    "updatedAt": 1,
    "steps": [
        {"id": "input", "kind": "input", "name": "Texte", "fields": [{"key": "msg", "label": "Message", "value": "Bonjour depuis l'audit T162d"}]},
        {"id": "telegram1", "kind": "telegram", "name": "Telegram", "text": "{{input.msg}}", "target": "@mychannel", "token": "", "imageUrl": ""},
        {"id": "output2", "kind": "output", "name": "Sortie", "text": "{{telegram1}}"},
    ],
}


def browser(account: tuple[str, str] | None) -> None:
    section("the browser")
    try:
        from playwright.sync_api import sync_playwright
    except Exception as error:  # noqa: BLE001
        skip("browser checks", f"playwright unavailable: {error}")
        return
    if not account:
        skip("browser checks", "no account could be created")
        return

    with sync_playwright() as playwright:
        launch = playwright.chromium.launch(args=["--no-sandbox"])
        context = launch.new_context(viewport={"width": 1440, "height": 1000})
        name, value = account
        host = re.sub(r"^https?://", "", BASE).split("/")[0].split(":")[0]
        context.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)[:160]))

        page.goto(f"{BASE}/flow", wait_until="domcontentloaded", timeout=180000)
        page.wait_for_selector(".hub-page, .wf-board, .fc-node", timeout=120000)
        page.wait_for_timeout(4000)
        title = " ".join(page.locator("h1").first.inner_text().split())
        check("the board opens with the studio's title", "tableau" in title.lower(), title[:50])
        check("the studio's bar is above it", page.locator(".zn-land, .zn-nav, header").count() > 0)

        # the add-step menu really offers the four
        page.locator("button[aria-label='Add a step at the end']").first.click()
        page.wait_for_timeout(700)
        menu = page.locator(".fc-addmenu").inner_text()
        for label in ("Facebook", "Telegram", "X · post", "Instagram"):
            check(f"the menu offers {label}", label in menu)
        box = page.locator(".fc-addmenu").bounding_box()
        width = page.evaluate("document.documentElement.clientWidth")
        check("the menu stays inside the page", box is not None and box["x"] + box["width"] <= width - 4, f"{box and round(box['x'] + box['width'])}/{width}")
        page.locator(".fc-addmenu button", has_text="Telegram").first.click()
        page.wait_for_timeout(1200)
        page.locator(".fc-node").last.click()
        page.wait_for_timeout(900)
        panel = page.locator(".fl-form, .fl-panel").first.inner_text()
        check("the Telegram panel asks for the chat id", "chat id" in panel.lower())
        check("and for the token, masked", page.locator("input[type=password]").count() >= 1)
        check("and it says where the key stays", "browser" in panel.lower())

        # a whole flow: input → telegram → output
        page.evaluate(
            "([flow]) => { localStorage.setItem('flow.flows.v1', JSON.stringify([flow])); localStorage.setItem('flow.current.v1', flow.id); }",
            [FLOW],
        )
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector(".fc-node", timeout=120000)
        page.wait_for_timeout(3500)
        page.locator("button", has_text="Execute").first.click()
        page.wait_for_timeout(7000)
        run = page.locator("body").inner_text()
        check("the run reaches the Telegram node", "api.telegram.org" in run, "")
        check("the log says nothing was sent", "not sent" in run.lower())
        check("and prints the request it composed", "sendMessage" in run)

        # the phone
        phone = launch.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        phone.add_cookies([{"name": name, "value": value, "domain": host, "path": "/"}])
        small = phone.new_page()
        small.goto(f"{BASE}/flow", wait_until="domcontentloaded", timeout=180000)
        small.wait_for_selector(".fc-node", timeout=120000)
        small.wait_for_timeout(3000)
        sw, cw = small.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        check("/flow fits a phone", sw <= cw + 1, f"{sw}/{cw}")
        phone.close()

        check("no page error on the way", not errors, errors[0] if errors else "")
        launch.close()


# ── 5. the loop, named ───────────────────────────────────────────────

def loop() -> None:
    section("the loop")
    views = read("src/graph-ui/agents-views.tsx")
    check('the tab carries "grades itself, edits its own prompts"', "grades itself, edits its own prompts" in views)
    check("the team tab is still there", "Agent team" in views)
    check("the loop is the same runtime, one store", "checkpointStoreKind" in read("src/app/agents/page.tsx"))
    check("the loop builds its own prompts", "prompt" in read("src/graph-ui/loop-client.tsx").lower())


def main() -> int:
    print(f"T162d audit · {BASE}")
    page()
    nodes()
    loop()
    route()
    if NO_BROWSER:
        skip("browser checks", "--no-browser")
    else:
        browser(signup())
    print(f"\nT162d · {BASE}")
    print(f"  {ok} ok · {failed} failed · {skipped} skipped")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
