"""T147 screen recording — the agent team running, filmed from the browser.

Not a slideshow: Playwright records the page while a person-sized interaction happens. The team is
started with a goal, the graph lights up node by node, the run parks on the approval question, the
question is answered, the answer appears — and then the same team is opened inside the Workflows
page, where the owner asked for it.

    sh scripts/shots/record.sh          # -> reports/shots/t147-agent-team.webm + .mp4
"""
import os
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3000")
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reports" / "shots"
RAW = Path("/tmp/t147-video")
OUT.mkdir(parents=True, exist_ok=True)
EMAIL = f"zin-rec-{os.urandom(3).hex()}@zin-test.dev"
PASSWORD = "Zin-Studio-2026"


def main() -> int:
    shutil.rmtree(RAW, ignore_errors=True)
    RAW.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        context = browser.new_context(
            viewport={"width": 1280, "height": 760},
            record_video_dir=str(RAW),
            record_video_size={"width": 1280, "height": 760},
        )
        context.request.post(
            f"{BASE}/api/auth/signup",
            data={"email": EMAIL, "password": PASSWORD, "name": "Rec", "accept": True, "terms": True},
        )
        page = context.new_page()

        # 1. the page, at rest
        page.goto(f"{BASE}/agents", wait_until="networkidle")
        page.wait_for_timeout(1800)

        # 2. switch to the free lane and run the team
        page.get_by_text("Dry run (no model, no tokens)").click()
        page.wait_for_timeout(700)
        page.get_by_role("button", name="Run the team").click()

        # 3. the graph runs: hold on each node so the eye can follow it
        page.wait_for_selector(".agx-interrupt", timeout=120_000)
        page.wait_for_timeout(2600)

        # 4. a person answers
        page.get_by_role("button", name="ship", exact=True).click()
        page.wait_for_selector(".agx-answer", timeout=120_000)
        page.wait_for_timeout(2600)

        # 5. the trace, scrolled to the end
        page.mouse.wheel(0, 520)
        page.wait_for_timeout(2200)

        # 6. the same team inside the Workflows page
        page.goto(f"{BASE}/flow", wait_until="networkidle")
        page.wait_for_timeout(2200)
        page.get_by_role("button", name="Agent team").first.click()
        page.wait_for_timeout(1500)
        page.get_by_role("button", name="Run the team").click()
        page.wait_for_selector(".agt-interrupt", timeout=120_000)
        page.wait_for_timeout(2200)
        page.get_by_role("button", name="ship", exact=True).click()
        page.wait_for_timeout(3000)

        page.close()
        context.close()
        browser.close()

    videos = sorted(RAW.glob("*.webm"), key=lambda path: path.stat().st_size, reverse=True)
    if not videos:
        print("no recording produced")
        return 1
    target = OUT / "t147-agent-team.webm"
    shutil.copy(videos[0], target)
    print(f"{target} · {target.stat().st_size / 1e6:.1f} MB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
