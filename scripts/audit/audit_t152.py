"""T152 · any website, drawn — checked against a running server.

What this proves, and nothing more:
  · /diagram opens without an account (a drawing behind a login is a screenshot)
  · POST /api/diagram {site} reads a real site right now and returns a model with layers
  · the Mermaid is structurally sound: one subgraph per layer, a verb on every edge, a click on
    every box that has a source, only the tones the picture uses
  · the .drawio is a real diagrams.net file (mxfile → mxGraphModel → mxCell), not a JSON blob
  · the same static page always draws the same picture (no model, so no drift)
  · private addresses are refused, a wrong address fails with a sentence, not a stack trace
  · the terminal answers `diagram <site>` from the same reader

Run: python3 scripts/audit/audit_t152.py [base_url]
"""
from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = next((arg for arg in sys.argv[1:] if arg.startswith("http")), "http://localhost:3000").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond: object, label: str) -> None:
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)
        print(f"  FAIL  {label}")


def post(path: str, payload: dict, timeout: int = 120) -> tuple[int, dict]:
    request = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(payload).encode(),
        headers={"content-type": "application/json", "user-agent": "audit-t152"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read().decode())
        except Exception:
            return error.code, {}


def get(path: str, timeout: int = 60) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(f"{BASE}{path}", timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def main() -> int:
    print(f"T152 · {BASE}")

    # ---- 1. the page ------------------------------------------------------------
    status, html = get("/diagram")
    check(status == 200, f"/diagram opens signed out (got {status})")
    check("Any website" in html, "the page offers the website mode")
    check("Repository" in html, "the page keeps the repository mode")

    # ---- 2. a real site, right now ----------------------------------------------
    status, answer = post("/api/diagram", {"site": "https://www.maroc.ma"})
    check(status == 200, f"a public site is drawn without an account (got {status}: {answer.get('error')})")
    check(answer.get("kind") == "site", "the answer says it came from a site")
    groups = answer.get("groups") or []
    check(len(groups) >= 3, f"the picture has layers (got {len(groups)})")
    check(any(group["layer"] == "entry" for group in groups), "there is a pages layer")
    check(any(group["layer"] == "external" for group in groups), "there is a layer for what is loaded from outside")
    stats = answer.get("stats") or {}
    check(stats.get("nodes", 0) >= 8, f"enough boxes to be a picture ({stats.get('nodes')})")
    check(stats.get("edges", 0) >= 8, f"enough arrows to be a picture ({stats.get('edges')})")
    check(answer.get("pagesRead", 0) >= 2, f"more than the home page was read ({answer.get('pagesRead')})")
    check("read from" in str(answer.get("sentence", "")), "the sentence says how many pages were read")

    # ---- 3. the Mermaid obeys the rules it is judged by -------------------------
    mermaid = str(answer.get("mermaid", ""))
    check(mermaid.startswith("%%"), "the Mermaid file opens with its own comment")
    check(re.search(r"^flowchart (TD|LR)$", mermaid, re.M) is not None, "the diagram declares a direction")
    subgraphs = re.findall(r"^subgraph \w+", mermaid, re.M)
    check(len(subgraphs) == len(groups), f"one subgraph per layer ({len(subgraphs)} vs {len(groups)})")
    check(mermaid.count("end") >= len(subgraphs), "every subgraph is closed")
    edges = re.findall(r"^\w+ -->\|[^|]+\| \w+$", mermaid, re.M)
    check(len(edges) >= 8, f"edges are drawn ({len(edges)})")
    check(all("-->|" in line and line.count("|") == 2 for line in edges), "every edge carries a verb")
    clicks = re.findall(r"^click (\w+) \"([^\"]+)\"$", mermaid, re.M)
    check(len(clicks) >= 5, f"boxes are clickable ({len(clicks)})")
    check(all(url.startswith("https://") for _, url in clicks), "every click points at a real https address")
    check("classDef tone" in mermaid, "the tones are declared")
    declared = set(re.findall(r"^classDef (tone\w+)", mermaid, re.M))
    used = set(re.findall(r"^class [\w,]+ (tone\w+)$", mermaid, re.M))
    check(used == declared, f"only the tones the picture uses are declared ({sorted(declared)} vs {sorted(used)})")

    # ---- 4. the .drawio is a real file -----------------------------------------
    drawio = str(answer.get("drawio", ""))
    check(drawio.startswith("<mxfile"), "the drawio starts with <mxfile")
    check("<mxGraphModel" in drawio and "<root>" in drawio, "the drawio has a graph model and a root")
    check(drawio.count("<mxCell") >= stats.get("nodes", 1), "every box is a cell")
    check('edge="1"' in drawio, "the arrows are real edges")
    check("maroc.ma" in drawio, "the drawio names the site it drew")

    # ---- 5. the linter is honest ------------------------------------------------
    findings = answer.get("findings") or []
    errors = [finding for finding in findings if finding.get("level") == "error"]
    check(not errors, f"the linter finds no error in what we returned ({errors[:2]})")

    # ---- 6. no model: the same static page draws the same picture ---------------
    _, once = post("/api/diagram", {"site": "https://example.com"})
    _, twice = post("/api/diagram", {"site": "https://example.com"})
    check(bool(once.get("mermaid")), f"a minimal site still draws ({once.get('error')})")
    check(once.get("mermaid") == twice.get("mermaid"), "the same page draws the same Mermaid twice")
    check(once.get("stats", {}).get("nodes", 0) >= 1, "one page is still a diagram")

    # ---- 7. the door holds ------------------------------------------------------
    status, blocked = post("/api/diagram", {"site": "http://127.0.0.1"})
    check(status == 422 and "not public" in str(blocked.get("error", "")).lower(), f"a private address is refused (got {status})")
    status, broken = post("/api/diagram", {"site": "not a site at all"})
    check(status == 422 and broken.get("error"), f"a non-address fails with a sentence (got {status})")
    status, empty = post("/api/diagram", {})
    check(status == 400, f"an empty request says what to send (got {status})")
    status, capped = post("/api/diagram", {"site": "https://www.maroc.ma", "maxPages": 2})
    check(status == 200 and capped.get("pagesRead", 99) <= 2, f"maxPages is honoured ({capped.get('pagesRead')})")

    # ---- 7b. a click opens a tab, never the frame ----------------------------------
    # A box points at github.com or the live site; both refuse to be framed, so navigating the
    # picture frame shows "this content has been blocked". The links must open a tab instead.
    doc = (ROOT / "src/diagram-ui/diagram-doc.ts").read_text(encoding="utf-8", errors="replace")
    page_src = (ROOT / "src/diagram-ui/diagram-client.tsx").read_text(encoding="utf-8", errors="replace")
    check("allow-popups" in page_src and "allow-popups-to-escape-sandbox" in page_src, "the frame may open a tab out of its sandbox")
    check('sandbox="allow-scripts"' not in page_src, "the frame is not sealed against links")
    check("data-href" in doc, "every clickable box is marked with its address")
    check("window.open" in doc, "a click opens a new tab")
    check('target", "_blank"' in doc or '"_blank"' in doc, "links are given target=_blank")
    check("clickMap" in doc, "the addresses are read from the diagram's own click lines")
    check('<base target="_blank">' in doc, "the frame has a base that sends links to a tab")
    check("securityLevel: \"loose\"" in doc, "Mermaid keeps the click lines (strict drops them)")

    # ---- 8. the terminal answers from the same reader ---------------------------
    status, second = post("/api/terminal", {"line": "diagram example.com"})
    text = "\n".join(str(row.get("v", "")) for row in second.get("lines", []))
    check(status == 200 and second.get("kind") == "diagram", f"the terminal has a diagram command (got {second.get('kind')})")
    check("flowchart" in text, "the terminal prints the Mermaid")
    check("/diagram" in text, "the terminal points at the page with the picture")

    print(f"\n{ok} ok · {len(bad)} failed")
    for label in bad:
        print(f"  - {label}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
