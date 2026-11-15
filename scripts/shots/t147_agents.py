"""T147 screenshots — the agent team, in the site, taken from the real site.

Playwright needed nine shared libraries the container does not ship and root is not available, so
they are extracted from Debian packages into /tmp/libs and pointed at with LD_LIBRARY_PATH (see the
run line in scripts/shots/run.sh). No sudo, no apt install, nothing added to the system.

The shots are the point of this file: a dry run driven through the real UI — the node strip lights
up, the trace fills, the approval card appears — and the same team inside the Workflows page.
"""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3000")
OUT = Path(__file__).resolve().parents[2] / "reports" / "shots"
OUT.mkdir(parents=True, exist_ok=True)
EMAIL = f"zin-shot-{os.urandom(3).hex()}@zin-test.dev"
PASSWORD = "Zin-Studio-2026"


def main() -> int:
    taken = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        page = context.new_page()

        # an account, so the Workflows page is reachable (it is not a public page)
        response = context.request.post(
            f"{BASE}/api/auth/signup",
            data={"email": EMAIL, "password": PASSWORD, "name": "Shot", "accept": True, "terms": True},
        )
        print("signup:", response.status)

        # ── 1. the team page, after a real dry run that parked on the approval ──
        page.goto(f"{BASE}/agents", wait_until="networkidle")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / "t147-agents-page.png"))
        taken.append("t147-agents-page.png")

        page.get_by_text("Dry run (no model, no tokens)").click()
        page.get_by_role("button", name="Run the team").click()
        page.wait_for_selector(".agx-interrupt", timeout=90_000)
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "t147-agents-run-interrupt.png"))
        taken.append("t147-agents-run-interrupt.png")

        # answer it, so the second shot shows a finished run with an answer
        page.get_by_role("button", name="ship", exact=True).click()
        page.wait_for_selector(".agx-answer", timeout=90_000)
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "t147-agents-answer.png"), full_page=True)
        taken.append("t147-agents-answer.png")

        # ── 2. the same team inside the Workflows page ──
        page.goto(f"{BASE}/flow", wait_until="networkidle")
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "t147-flow-board.png"))
        taken.append("t147-flow-board.png")

        page.get_by_role("button", name="Agent team").first.click()
        page.wait_for_timeout(700)
        page.get_by_role("button", name="Run the team").click()
        page.wait_for_selector(".agt-interrupt", timeout=90_000)
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "t147-flow-agents-tab.png"), full_page=True)
        taken.append("t147-flow-agents-tab.png")

        browser.close()

    for name in taken:
        path = OUT / name
        print(f"{name} · {path.stat().st_size / 1024:.0f} KB")
    print(json.dumps({"shots": taken}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
