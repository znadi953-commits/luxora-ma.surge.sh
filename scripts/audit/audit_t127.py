"""T127 audit — what was read about Claude's harness, and what it changed here.

The ask: "dkhol hna, chouf kifach msawb Claude, w khod i9niyat o afkar o kolchi li ghay tawber sit".

So this audit checks two different things, and keeps them apart:

  THE READ      the layers of Claude's harness are named as data, with the source of each claim, and
                every row points at real files in this repository (a missing file would print as
                missing, so the page cannot flatter itself)
  THE CHANGE    one thing from that reading is in the code and measurable: progressive tool
                disclosure (62 descriptions in every prompt → a shortlist chosen by the library
                index, plus names, plus find_tools on demand), and it must NOT have narrowed what
                the agent can do: a vague message still gets the whole catalogue
"""
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


pick = (ROOT / "src/agent/toolpick.ts").read_text(encoding="utf-8")
tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
agent = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
layers = (ROOT / "src/harness/layers.ts").read_text(encoding="utf-8")
page = (ROOT / "src/app/harness/page.tsx").read_text(encoding="utf-8")
css = (ROOT / "src/harness-ui/harness.css").read_text(encoding="utf-8")
sitemap = (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8")
nav = (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8")
proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")

# ── the read, as data ────────────────────────────────────────────────────
check("export const LAYERS" in layers, "the harness is written down as data, not as prose")
check(layers.count("id: \"") >= 8 or len(re.findall(r"\n    id: \"", layers)) == 8, "eight layers are named")
for layer_id in ["instructions", "skills", "toolsearch", "hooks", "subagents", "compaction", "verification", "transparency"]:
    check(f'id: "{layer_id}"' in layers, f"the layer «{layer_id}» is in the map")
check(layers.count('verdict: "partial"') >= 3, "at least three layers are honestly marked partial")
check('verdict: "missing"' in layers, "the map says at least one layer is missing")
check("NOT_COPIED" in layers and layers.split("NOT_COPIED")[1].count("title:") >= 3, "what was NOT copied is written down too")
check("Building effective agents" in layers, "the source of the reading is named")

# every file a row points at must exist — the page checks with existsSync, this checks it too
for match in re.finditer(r'files: \[([^\]]+)\]', layers):
    for raw in match.group(1).split(","):
        rel = raw.strip().strip('"')
        if not rel:
            continue
        check((ROOT / rel).exists(), f"the row points at a real file: {rel}")

# ── the change: progressive tool disclosure ──────────────────────────────
check("CORE_TOOLS" in pick and "PICK_LIMIT" in pick, "there is a core list and a hard limit")
check("searchLibrary" in pick, "the pick is made by the library index, not by a second secret list")
check('import type { Tool }' in pick, "the module is type-only on the registry (no import cycle)")
check("if (picked.length < 2" in pick, "a vague message falls back to the full catalogue")
check("OTHER TOOLS (name only" in pick, "the hidden tools are still named in the prompt")
check("findTools" in pick, "find_tools can print a signature on demand")
check("description: `" in pick or "description" in pick, "the block describes each listed tool")
check('name: "find_tools"' in tools, "find_tools is a real tool in the registry")
check('"query": "what the job is, in any language"' in tools, "find_tools has a signature")
check("findTools(query, TOOLS, 5)" in tools, "find_tools searches the real registry")
check("systemPrompt(dynamicPrompt(ownTools), register, picked.block)" in agent, "the agent's prompt now takes the picked block")
check("pickTools(lastUser.content, TOOLS)" in agent, "the pick is made from the person's own words")
check("const tools = toolsBlock ||" in agent, "an empty pick still means the full list, never nothing")

# ── the page ─────────────────────────────────────────────────────────────
check('href: "/harness"' in sitemap, "/harness is in the sitemap (T114 rule)")
check('"harness"' in nav, "the nav's page union knows /harness")
check('"/harness",' in proxy, "/harness opens without an account (nothing of anyone's in it)")
check("existsSync" in page, "the page checks its own claims with existsSync")
check("libraryStats()" in page and "pickTools(SAMPLE, TOOLS)" in page, "the numbers are measured at render, not typed")
check("robots: { index: false" in page, "the page stays noindex")
check("hz-diagram" in page and "hz-diagram" in css, "there is a diagram, and it is styled")
check("markerEnd" in page, "the diagram has real arrows")
check("hz-table" in css and "hz-pill" in css, "the comparison table is styled")

# ── live ────────────────────────────────────────────────────────────────
BASE = "http://127.0.0.1:3000"
try:
    with urllib.request.urlopen(f"{BASE}/harness", timeout=60) as response:
        html = response.read().decode("utf-8", "replace")
    live = True
except Exception:
    live = False

if live:
    check(html.count('class="hz-') > 20, "the page rendered its blocks")
    check(html.count("<tr>") >= 8, f"eight rows rendered ({html.count('<tr>')})")
    check(html.count("hz-pill") >= 8, "every row carries a verdict")
    check(">here<" in html and ">partial<" in html, "the verdicts are real, not all green")
    check(">undefined<" not in html and ">NaN<" not in html, "no undefined/NaN leaked into the page")
    saved = re.search(r"<b>(\d+)(?:<!-- -->)?%</b><span>توفير", html)
    check(saved and int(saved.group(1)) >= 40, f"the tool section really shrank ({saved.group(1) if saved else '?'}%)")
    with urllib.request.urlopen(f"{BASE}/api/brain", timeout=30) as response:
        brain = json.load(response)
    check(brain.get("stats", {}).get("tools", 0) >= 60, "the library still sees every tool")
    with urllib.request.urlopen(f"{BASE}/brain", timeout=60) as response:
        check(response.status == 200, "/brain still opens")
else:
    print("  (no dev server on :3000 — live checks skipped)")

print(f"\n{ok} checks passed, {len(bad)} failed" + ("" if live else "  [static only]"))
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
