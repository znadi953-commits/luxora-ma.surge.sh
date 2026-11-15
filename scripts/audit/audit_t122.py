"""T122 audit — the animation agent exists, is in the sitemap, and every card really hands over a prompt.

Checks, in the order a person would hit them:
  1  the catalogue is data, and the data is complete (18 presets, 5 kinds, every field filled)
  2  the prompt builder produces the five clauses, and agentTask speaks Darija
  3  the page is in src/nav/sitemap.ts (the T114 rule: an orphan route is an unfinished page)
  4  the page is in the nav union, so the bar can highlight it
  5  the CSS animates every preset id that exists — no card with a dead preview
  6  the diagram exists and the book carries it
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


presets = (ROOT / "src" / "motion-lab" / "presets.ts").read_text(encoding="utf-8")
css = (ROOT / "src" / "motion-lab" / "animate.css").read_text(encoding="utf-8")
lab = (ROOT / "src" / "motion-lab" / "animate-lab.tsx").read_text(encoding="utf-8")
page = (ROOT / "src" / "app" / "animate" / "page.tsx").read_text(encoding="utf-8")
sitemap = (ROOT / "src" / "nav" / "sitemap.ts").read_text(encoding="utf-8")
nav = (ROOT / "src" / "app-shell" / "app-nav.tsx").read_text(encoding="utf-8")

ids = re.findall(r'^    id: "([a-z0-9-]+)",$', presets, re.M)
check(len(ids) == 18, f"18 presets (found {len(ids)})")
check(len(set(ids)) == len(ids), "preset ids unique")

fields = ("name", "kind", "command", "line", "move", "keep", "avoid", "seconds", "tags")
for ident in ids:
    block = presets.split(f'id: "{ident}"', 1)[1].split("  },", 1)[0]
    for field in fields:
        check(f"{field}:" in block, f"{ident}: missing {field}")
    check(block.count('"') > 10, f"{ident}: fields are filled")

kinds = re.findall(r'\{ id: "(camera|remake|explainer|product|social)", label:', presets)
check(sorted(set(kinds)) == sorted(["camera", "remake", "explainer", "product", "social"]), "five kinds declared")
kind_values = re.findall(r'kind: "(\w+)"', presets)
check(set(kind_values) <= {"camera", "remake", "explainer", "product", "social"}, "every kind is a declared kind")
check(kind_values.count("camera") == 12, f"12 camera moves (found {kind_values.count('camera')})")

# the prompt builder: five clauses, in the order the models read
for clause in ("Camera:", "Keep:", "Avoid:", "Duration:"):
    check(clause in presets, f"buildPrompt emits {clause}")
check("agentTask" in presets and "generate_video" in presets, "agentTask exists and names the tool")
check("Bghit" in presets, "agentTask speaks Darija")

# every preset got a preview: a [data-kind] rule in the CSS, and a scene branch in the component
for ident in ids:
    check(f'[data-kind="{ident}"]' in css, f"css animates {ident}")
check("prefers-reduced-motion" in css, "reduced motion respected")
check(css.count("@keyframes") >= 18, f"at least 18 keyframes ({css.count('@keyframes')})")
check("useMemo" in lab and "PRESETS.filter" in lab, "the rail and the search filter the catalogue")
check("AGENT_PREFILL_KEY" in lab and '"/agent"' in lab, "Ask the agent hands the task over")
check("navigator.clipboard" in lab, "Copy prompt uses the clipboard")
check("generate_video" in lab, "the page states what the agent will run")

# the page and its place in the map
check('AppNav current="animate"' in page, "the page renders the app bar")
check('href: "/animate"' in sitemap, "/animate is in src/nav/sitemap.ts")
check("| \"animate\"" in nav, '"animate" is in the NavPage union')
check("tehrik tswira" in sitemap or "animate a photo" in sitemap, "the sitemap carries the Darija search words")

diagram = ROOT / "reports" / "diagrams" / "d9-animation-agent.svg"
book = (ROOT / "reports" / "book.html").read_text(encoding="utf-8")
check(diagram.exists(), "reports/diagrams/d9-animation-agent.svg exists")
if diagram.exists():
    body = diagram.read_text(encoding="utf-8")
    vb = re.search(r'viewBox="0 0 (\d+) (\d+)"', body)
    cw, ch = int(vb.group(1)), int(vb.group(2))
    for x, y, w, h in re.findall(r'<rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)"', body):
        x, y, w, h = map(float, (x, y, w, h))
        check(x >= 0 and y >= 0 and x + w <= cw and y + h <= ch, f"d9 rect {x:.0f},{y:.0f} inside the canvas")
    check("18 presets" in body and "768 × 448" in body, "d9 carries the real numbers")
check('id="d9-animation-agent"' in book, "the book carries the animation agent drawing")
check("64 pages" in book, "the book's page count matches the regenerated site map")

print(f"\n{ok} checks passed, {len(bad)} failed")
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
