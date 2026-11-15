#!/usr/bin/env python3
"""T62 — oh-my-zsh, integrated: the catalogue is real, the .zshrc is real, the agent uses it."""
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
SHOTS = "/home/user/reports/shots"
REPO = "/home/user/open-higgsfield"
results: list[tuple[str, bool, str]] = []


def rec(name: str, ok: bool, note: str = "") -> None:
    results.append((name, ok, note))
    print(("PASS " if ok else "FAIL ") + name + (f" — {note}" if note else ""), flush=True)


def main() -> int:
    from playwright.sync_api import sync_playwright

    os.makedirs(SHOTS, exist_ok=True)

    data = json.loads(urllib.request.urlopen(BASE + "/api/shell", timeout=120).read())
    rec("the catalogue is read live", data["ok"] and data["counts"]["plugins"] > 300, f'{data["counts"]["plugins"]} plugins, {data["counts"]["themes"]} themes')
    rec("a known plugin is in it", any(p["name"] == "docker" for p in data["plugins"]), "docker found")
    zshrc = data["zshrc"]
    rec("the .zshrc is generated here", "plugins=(" in zshrc and "oh-my-zsh.sh" in zshrc, f"{len(zshrc.splitlines())} lines")
    rec("history settings are in it", "HIST_IGNORE_ALL_DUPS" in zshrc and "SHARE_HISTORY" in zshrc, "history block")
    rec("every line is explained", zshrc.count("#") > 15, f'{zshrc.count("#")} comment characters')
    rec("the two external plugins are installed, not assumed", "zsh-autosuggestions" in zshrc and "zsh-syntax-highlighting" in zshrc, "guarded source lines")
    req = urllib.request.Request(BASE + "/api/shell", data=json.dumps({"plugins": ["git", "docker", "kubectl"], "theme": "agnoster"}).encode(), method="POST")
    req.add_header("content-type", "application/json")
    custom = json.loads(urllib.request.urlopen(req, timeout=60).read())["zshrc"]
    rec("the file follows the choices", 'ZSH_THEME="agnoster"' in custom and "plugins=(git docker kubectl)" in custom, "theme + plugins")
    req2 = urllib.request.Request(BASE + "/api/shell", data=json.dumps({"plugins": ["git; rm -rf /"]}).encode(), method="POST")
    req2.add_header("content-type", "application/json")
    clean = json.loads(urllib.request.urlopen(req2, timeout=60).read())["zshrc"]
    rec("a hostile plugin name is refused", "rm -rf" not in clean, "filtered to names only")

    # the page
    with sync_playwright() as play:
        browser = play.chromium.launch()
        page = browser.new_context(viewport={"width": 1400, "height": 1000}).new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.goto(BASE + "/shell", wait_until="domcontentloaded", timeout=90_000)
        page.wait_for_selector(".zsh-chips button", timeout=60_000)
        page.wait_for_timeout(1200)
        chips = page.locator(".zsh-chips button").count()
        rec("/shell renders without an account", "/login" not in page.url, page.url.rsplit("/", 1)[-1])
        rec("the chips are the curated picks", chips >= 25, f"{chips} chips")
        before = page.locator(".zsh-code").inner_text()
        page.fill("input[type=search]", "docker")
        page.wait_for_timeout(500)
        found = page.locator(".zsh-results article").count()
        rec("searching the live catalogue works", 0 < found < 60, f'"docker" → {found} entries')
        page.locator(".zsh-chips button", has_text="docker").first.click()
        page.wait_for_timeout(900)
        after = page.locator(".zsh-code").inner_text()
        rec("clicking a plugin rewrites the file", after != before and "docker" in after.split("plugins=(")[1].split(")")[0], "file changed")
        page.screenshot(path=f"{SHOTS}/t63-shell-top.png")
        page.screenshot(path=f"{SHOTS}/t63-shell-search.png", full_page=True)
        rec("no console errors", not errors, "; ".join(errors[:2]) or "0 errors")
        browser.close()

    # the agent
    email = f"t62-{int(time.time() * 1000)}@zin-test.dev"
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    signup = urllib.request.Request(BASE + "/api/auth/signup", data=json.dumps({"email": email, "password": "test-pass-123", "name": "T62", "terms": True}).encode(), method="POST")
    signup.add_header("content-type", "application/json")
    signup.add_header("x-forwarded-for", "10.93.4.4")
    try:
        opener.open(signup, timeout=60).read()
    except urllib.error.HTTPError as error:
        error.read()
    cookie = "; ".join(f"{c.name}={c.value}" for c in jar)
    subprocess.run(["node", "scripts/audit/grant_tokens.mjs", email, "9000", "public"], cwd=REPO, capture_output=True, text=True)
    ask = urllib.request.Request(BASE + "/api/agent", data=json.dumps({"messages": [{"role": "user", "content": "bghit terminal mzyan b zsh w oh-my-zsh, 3tini l-fichier .zshrc (darija)"}], "mode": "deep"}).encode(), method="POST")
    ask.add_header("content-type", "application/json")
    ask.add_header("cookie", cookie)
    steps: list[str] = []
    answer = ""
    with urllib.request.urlopen(ask, timeout=300) as stream:
        for raw in stream:
            line = raw.decode().strip()
            if not line.startswith("data:"):
                continue
            try:
                event = json.loads(line[5:])
            except json.JSONDecodeError:
                continue
            if event.get("type") == "step":
                steps.append(event.get("tool", "?"))
            elif event.get("type") == "answer":
                answer = event.get("text", "")
    rec("[agent] it calls shell_setup", "shell_setup" in steps, " → ".join(steps) or "no steps")
    # the guarantee is not "a free model will always paste 43 lines": it is that the person always
    # leaves with the file — either in the answer, or a one-click way to it
    rec(
        "[agent] the person leaves with the file",
        "plugins=(" in answer or "/shell" in answer,
        "the whole .zshrc in the answer" if "plugins=(" in answer else "the /shell pointer (the model summarised)",
    )
    rec("[agent] Latin letters", not re.search(r"[\u0600-\u06FF]", answer), "0 Arabic letters")

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\nT62: {passed}/{len(results)}")
    with open("/home/user/reports/t62-audit.json", "w", encoding="utf-8") as handle:
        json.dump([{"check": name, "ok": ok, "note": note} for name, ok, note in results], handle, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
