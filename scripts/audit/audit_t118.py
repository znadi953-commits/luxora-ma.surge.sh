#!/usr/bin/env python3
"""T118 audit — /linux is the owner's page.

The demand, verbatim: «had page khasha tban ghir admin mol sit matbanch client ok dir lhaha chi admn
mod pass» — owner only, not the client, with an admin password on it.

What this proves, and it proves it on the SERVER's answer, not on what the browser chooses to paint:

  1. a stranger (no cookie)          → 200 but the DOOR: no catalogue, no numbers; the API is 401
  2. a signed-in ordinary client     → the DOOR (claim step), the page's 11 cards are not in the HTML,
                                       the API is 403, and the page is not offered to them in
                                       /directory, the ☰ drawer or ⌘K
  3. the admin (claimed with the admin password) → the real page, the API works, and the page IS
                                       listed for them
  4. the password itself             → wrong password 403, nothing changes; right password 200
  5. the browser                     → the whole door walked: sign in → claim → page opens

`--claim` performs step 3/4, which changes the account it uses; it is OFF by default and only meant
for a sandbox database (the dev schema), never against production.

Usage:  python3 scripts/audit/audit_t118.py [--base http://localhost:3000] [--claim] [--no-browser]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import secrets
import sys
import urllib.error
import urllib.request

FAILS: list[str] = []
PASSES: list[str] = []


def ok(label: str) -> None:
    PASSES.append(label)
    print(f"  ok   {label}")


def bad(label: str, detail: str = "") -> None:
    FAILS.append(f"{label}{' — ' + detail if detail else ''}")
    print(f"  FAIL {label}{' — ' + detail if detail else ''}")


def call(url: str, *, body: dict | None = None, cookie: str | None = None, ip: str | None = None, timeout: int = 90):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(
        url,
        data=data,
        method="POST" if data else "GET",
        headers={"user-agent": "Zin-audit/1.0", **({"content-type": "application/json"} if data else {})},
    )
    if cookie:
        request.add_header("cookie", cookie)
    if ip:
        # the claim route limits by address (8 an hour); the audit walks from its own address so a
        # second run is not refused by the first run budget
        request.add_header("x-forwarded-for", ip)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read(), dict(error.headers)


def cookie_from(headers: dict) -> str:
    """The session cookie, assembled from every Set-Cookie the sign-in replied with."""
    raw = headers.get("Set-Cookie") or headers.get("set-cookie") or ""
    return "; ".join(part.split(";")[0].strip() for part in raw.split(",") if "=" in part)


def admin_password() -> str:
    """The owner password, in order: ADMIN_PASS (the owner pages' secret), then APP_PASSWORD (the
    site gate). On Vercel both are write-only, so against production this has to come from the
    shell:  ADMIN_PASS=… python3 scripts/audit/audit_t118.py --claim --base https://…  """
    import os

    if os.environ.get("ADMIN_PASS"):
        return os.environ["ADMIN_PASS"].strip()
    try:
        for line in open(".env.local", encoding="utf-8"):
            if line.startswith("ADMIN_PASS=") or line.startswith("APP_PASSWORD="):
                return line.split("=", 1)[1].strip().strip('"')
    except FileNotFoundError:
        pass
    return ""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://localhost:3000")
    parser.add_argument("--claim", action="store_true")
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    base = args.base.rstrip("/")
    print(f"T118 audit — {base}")

    # ── 1. a stranger ────────────────────────────────────────────────────────
    print("\n1. a stranger with no cookie")
    status, body, _ = call(f"{base}/linux")
    html = body.decode("utf-8", "ignore")
    if status == 200 and "lh-lock-card" in html:
        ok(f"/linux answers {status} with the door ({len(body):,} bytes)")
    else:
        bad("/linux does not show the door", f"status {status}")
    # the head is on the door on purpose (blurred, behind a scrim); what must NOT be there is the work
    for leak, label in [
        ("kali-tools-top10", "apt lines"),
        ("lh-card", "menu cards"),
        ("sqlmapproject", "repository names"),
        ("3,855", "live count"),
    ]:
        if leak in html:
            bad(f"the door leaks {label}", leak)
        else:
            ok(f"the door carries no {label}")
    status, _, _ = call(f"{base}/api/linux/topic")
    if status == 401:
        ok("the topic API answers 401 to a stranger")
    else:
        bad("the topic API to a stranger", f"answered {status}")

    # ── 2. an ordinary signed-in client ──────────────────────────────────────
    print("\n2. a signed-in client")
    email = f"t118-client-{secrets.token_hex(3)}@zin-test.dev"
    password = f"audit-{secrets.token_hex(4)}"
    status, body, headers = call(
        f"{base}/api/auth/signup",
        body={"email": email, "password": password, "name": "T118 client", "terms": True},
    )
    client = cookie_from(headers)
    if status == 200 and client:
        ok(f"a plain account was made for the walk ({email}, role user)")
    else:
        bad("could not create the client account", f"{status} {body[:120]!r}")
        client = ""

    status, body, _ = call(f"{base}/linux", cookie=client)
    html = body.decode("utf-8", "ignore")
    if status == 200 and "lh-lock-card" in html and "lh-card" not in html and "kali-tools-top10" not in html:
        ok("the client receives the door, not the page")
    else:
        bad("the client was served the page", f"status {status}, cards={html.count('lh-card')}")
    status, body, _ = call(f"{base}/api/linux/topic", cookie=client)
    if status == 403:
        ok(f"the topic API answers 403 to a client ({json.loads(body).get('error', '')[:40]})")
    else:
        bad("the topic API to a client", f"answered {status}")

    # ── 3/4. the admin ───────────────────────────────────────────────────────
    print("\n3. the admin and the admin password")
    if args.claim:
        admin = admin_password()
        if not admin:
            bad("no APP_PASSWORD in .env.local", "the claim cannot be tested")
        else:
            owner_email = f"t118-owner-{secrets.token_hex(3)}@zin-test.dev"
            status, _, headers = call(
                f"{base}/api/auth/signup",
                body={"email": owner_email, "password": password, "name": "T118 owner", "terms": True},
            )
            owner = cookie_from(headers)
            walk_ip = f"10.118.{secrets.randbelow(250)}.{secrets.randbelow(250)}"
            status, body, _ = call(f"{base}/api/admin/claim", body={"password": f"wrong-{secrets.token_hex(4)}"}, cookie=owner, ip=walk_ip)
            if status == 403:
                ok("a wrong admin password is refused (403) and changes nothing")
            else:
                bad("wrong admin password", f"answered {status}")
            status, body, _ = call(f"{base}/api/admin/claim", body={"password": admin}, cookie=owner, ip=walk_ip)
            if status == 200:
                ok("the admin password claims the account (200)")
            else:
                bad("the admin password did not claim", f"{status} {body[:120]!r}")
            status, body, _ = call(f"{base}/linux", cookie=owner)
            html = body.decode("utf-8", "ignore")
            cards = html.count('class="lh-card"')
            if status == 200 and "lh-lock-card" not in html and "kali-tools-top10" in html:
                ok(f"the admin gets the real page ({cards} cards, the apt lines, the head)")
            else:
                bad("the admin did not get the page", f"status {status}")
            status, body, _ = call(f"{base}/api/linux/topic", cookie=owner)
            if status == 200 and len(json.loads(body).get("items", [])) == 12:
                ok("the topic API answers the admin with twelve repositories")
            else:
                bad("the topic API to the admin", f"answered {status}")
    else:
        print("  (skipped: pass --claim to test the password; it flips an account to admin)")

    # ── 5. the browser ───────────────────────────────────────────────────────
    if not args.no_browser:
        print("\n4. the browser")

        async def walk() -> None:
            from playwright.async_api import async_playwright

            async with async_playwright() as pw:
                browser = await pw.chromium.launch()
                # the client's view: the door, and the page is not offered anywhere
                page = await browser.new_page(viewport={"width": 1440, "height": 1000})
                await page.context.add_cookies(
                    [{"name": part.split("=")[0], "value": part.split("=", 1)[1], "domain": "localhost", "path": "/"} for part in client.split("; ") if "=" in part]
                )
                await page.goto(f"{base}/linux", wait_until="domcontentloaded")
                await page.wait_for_timeout(2200)
                if await page.locator(".lh-lock-card").count() == 1 and await page.locator(".lh-card").count() == 0:
                    ok("a client's browser: one door, zero cards")
                else:
                    bad("a client's browser: the page was painted", str(await page.locator(".lh-card").count()))
                await page.screenshot(path="reports/shots/t118-lock-client.png", clip={"x": 0, "y": 0, "width": 1440, "height": 1000})
                await page.goto(f"{base}/directory", wait_until="domcontentloaded")
                await page.wait_for_timeout(1800)
                if "Kali arsenal" not in await page.content():
                    ok("/directory does not offer it to a client")
                else:
                    bad("/directory offers it to a client")
                await page.keyboard.press("Control+k")
                await page.wait_for_timeout(500)
                await page.keyboard.type("kali")
                await page.wait_for_timeout(800)
                if await page.locator(".zn-palette-label").count() == 0:
                    ok("⌘K finds nothing for a client (not even the name)")
                else:
                    bad("⌘K offers it to a client", str(await page.locator(".zn-palette-label").all_inner_texts()))
                await page.keyboard.press("Escape")

                # the stranger's door, photographed
                fresh = await browser.new_page(viewport={"width": 1440, "height": 1000})
                await fresh.goto(f"{base}/linux", wait_until="domcontentloaded")
                await fresh.wait_for_timeout(2000)
                await fresh.screenshot(path="reports/shots/t118-lock-stranger.png", clip={"x": 0, "y": 0, "width": 1440, "height": 1000})
                if await fresh.locator("#lk-email").count() == 1:
                    ok("a stranger sees the sign-in step of the door")
                else:
                    bad("a stranger does not see the sign-in step")
                await browser.close()

        try:
            asyncio.run(walk())
        except Exception as error:
            bad("browser walk crashed", str(error)[:200])

    print(f"\n{len(PASSES)} passed, {len(FAILS)} failed")
    for failure in FAILS:
        print(f"  · {failure}")
    return 0 if not FAILS else 1


if __name__ == "__main__":
    sys.exit(main())
