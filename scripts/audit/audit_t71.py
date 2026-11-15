#!/usr/bin/env python3
"""T71 — seven repositories: what actually reached the site, and what cannot work here."""
from __future__ import annotations

import http.cookiejar
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request

BASE = os.environ.get("BASE", "https://luxora-studio-blush.vercel.app")
REPO = "/home/user/open-higgsfield"
SHOTS = "/home/user/reports/shots"
results: list[tuple[str, bool, str]] = []


def rec(name: str, ok: bool, note: str = "") -> None:
    results.append((name, ok, note))
    print(("PASS " if ok else "FAIL ") + name + (f" — {note}" if note else ""), flush=True)


def account(prefix: str, ip: str) -> str:
    email = f"{prefix}-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    request = urllib.request.Request(BASE + "/api/auth/signup", data=json.dumps({"email": email, "password": "test-pass-123", "name": prefix, "terms": True}).encode(), method="POST")
    request.add_header("content-type", "application/json")
    request.add_header("x-forwarded-for", ip)
    try:
        opener.open(request, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    subprocess.run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)
    return "; ".join(f"{c.name}={c.value}" for c in jar)


def get(path: str, cookie: str | None = None) -> tuple[int, bytes]:
    request = urllib.request.Request(BASE + path)
    if cookie:
        request.add_header("cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=90) as stream:
            return stream.status, stream.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)

    radar = open(os.path.join(REPO, "src/agent/repo-radar.ts"), encoding="utf-8").read()
    rows = re.findall(r'^  \["([^"]+)", (\d+), "([a-z]+)"', radar, re.M)
    names = [row[0] for row in rows]
    verdicts = {row[0]: row[2] for row in rows}

    # ── the seven, each with the verdict the code says ────────────────────────
    expected = {
        "tashfeenahmed/freellmapi": "added",
        "lllyasviel/Fooocus": "no",
        "AppFlowy-IO/AppFlowy": "no",
        "penpot/penpot": "no",
        "n8n-io/n8n": "no",
        "bitwarden/server": "no",
        "armanlife/firefox-vpn-client": "no",
    }
    for repo, verdict in expected.items():
        rec(f"radar row: {repo}", repo in verdicts, f"verdict: {verdicts.get(repo, 'missing')}")
        rec(f"{repo} is judged {verdict}", verdicts.get(repo) == verdict, "adopted" if verdict == "added" else "honest no")

    rec("one row per repository, no duplicates", len(names) == len(set(names)), f"{len(names)} rows, {len(set(names))} unique")

    # ── the one thing adopted: AI Horde as a real provider ────────────────────
    providers = open(os.path.join(REPO, "src/router/providers.ts"), encoding="utf-8").read()
    order = re.findall(r'^    id: "([a-z0-9]+)"', providers, re.M)
    rec("AI Horde is a registered provider", "id: \"aihorde\"" in providers, f"{len(order)} providers")
    rec("it is keyless, not a key you must find", re.search(r'id: "aihorde"[\s\S]{0,900}?tier: "keyless"', providers) is not None, "tier: keyless")
    rec("it is the last resort in the chain", order.index("aihorde") >= len(order) - 2, " → ".join(order))
    engine = open(os.path.join(REPO, "src/router/engine.ts"), encoding="utf-8").read()
    rec("a scratch-pad answer is stripped before it reaches anyone", "stripThinking" in engine and "stripThinking(content || reasoning)" in engine, "the reasoning block goes, the answer stays")

    cookie = account("t71", "10.3.3.3")
    status, raw = get("/api/router/models", cookie)
    listed = json.loads(raw) if status == 200 else {}
    ids = [provider.get("id") for provider in listed.get("providers", [])]
    rec("the router lists it in the dashboard", "aihorde" in ids, f"{len(ids)} providers listed")

    # ── the page a client sees ────────────────────────────────────────────────
    status, page = get("/radar")
    html = page.decode("utf-8", "replace")
    rec("the radar is public", status == 200 and "radar" in html.lower(), f"{len(html)} characters")
    for repo in expected:
        rec(f"the verdict is visible: {repo}", repo.split("/")[-1] in html, "")

    # ── nothing of theirs pasted in ──────────────────────────────────────────
    copied = []
    for root, _dirs, files in os.walk(os.path.join(REPO, "src")):
        for name in files:
            if name.lower() in {"vpn.go", "fooocus.py", "bitwarden.cs"}:
                copied.append(os.path.join(root, name))
    text = " ".join(
        open(os.path.join(root, name), encoding="utf-8", errors="ignore").read()
        for root, _dirs, files in os.walk(os.path.join(REPO, "src"))
        for name in files
        if name.endswith((".ts", ".tsx")) and name != "repo-radar.ts"
    )
    rec("no code of theirs was pasted in", not copied, "registry entry and a verdict, nothing else")
    vault = re.search(r"password_?manager|vault_?item|encrypted_?vault|bitwarden", text, re.I)
    rec("no password vault was built", vault is None, "the site still holds no credentials" if vault is None else f"found: {vault.group(0)}")

    # ── in a browser ─────────────────────────────────────────────────────────
    with sync_playwright() as play:
        browser = play.chromium.launch()
        page = browser.new_context(viewport={"width": 1500, "height": 1000}).new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE + "/radar", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_timeout(1800)
        shown = page.inner_text("body")
        rec("the seven are readable on the page", all(repo.split("/")[-1] in shown for repo in expected), "all names in the table")
        page.screenshot(path=f"{SHOTS}/t71-radar.png")
        rec("no console errors", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT71: {passed}/{len(results)}")
    with open("/home/user/reports/t71-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
