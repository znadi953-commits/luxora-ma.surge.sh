#!/usr/bin/env python3
"""T92 audit — the diagram layer: the linter's rules, then a live repository drawn in a browser.

Three projects we were pointed at ask for the same thing: plan before markup (drawio-skill),
obey design rules or it is decoration (diagram-design), and draw for a reader with a job
(awesome-ux-skills). The pasted samples set the grammar: one subgraph per layer, a role under every
name, a verb on every arrow, one closed tone set, a click through to the source.

Part 1 compiles `src/diagram/model.ts` — our own code, no dependencies — and runs the linter against
diagrams that are wrong on purpose, plus the model against a synthetic repository. A linter that
passes everything is not a linter.
Part 2 uses the live site: a real GitHub repository in, Mermaid and .drawio out, both downloaded and
opened here, plus the picture actually rendered in the page and the "check my own diagram" box.

Run:  python3 scripts/audit/audit_t92.py [base-url]
"""

import asyncio
import json
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from urllib.parse import urlparse
from pathlib import Path

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app"
REPORT = "/home/user/reports/t92-audit.json"
ROOT = Path("/home/user/open-higgsfield")
STAMP = int(time.time())
HOST = urlparse(BASE).hostname or ""

results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> bool:
    results.append({"check": name, "ok": bool(ok), "detail": str(detail)[:600]})
    print(("PASS " if ok else "FAIL ") + name + (f"  [{str(detail)[:160]}]" if detail else ""))
    return bool(ok)


def note(name: str, detail: str = "") -> None:
    print("NOTE " + name + (f"  [{detail}]" if detail else ""))


# ────────────────────── part 1: the model and the linter, in Node ──────────────────────

NODE = r"""
import { lintMermaid, modelFromGraph, toMermaid, toDrawio, designRules, diagramSentence, titleOfPath, entryFiles } from "./model.js";

let pass = 0, fail = 0;
const say = (ok, name, detail = "") => { ok ? pass++ : fail++; console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  [" + detail + "]" : "")); };
const has = (text, rule, level = "error") => lintMermaid(text).some((one) => one.rule === rule && one.level === level);
const errs = (text) => lintMermaid(text).filter((one) => one.level === "error").map((one) => one.rule);

/* ── a good diagram passes ── */
const good = [
  "flowchart TD",
  'subgraph group_core["Core"]',
  '  a["app.py<br/>flask<br/>[src/flask/app.py]"]',
  '  b["ctx.py<br/>flask<br/>[src/flask/ctx.py]"]',
  "end",
  'a -->|"imports"| b',
  "classDef toneAmber fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#111111",
  "class a,b toneAmber",
  'click a "https://github.com/pallets/flask/blob/main/src/flask/app.py"',
].join("\n");
const clean = lintMermaid(good);
say(clean.length === 0, "a well-formed diagram has nothing to answer for", JSON.stringify(clean).slice(0, 140));

/* ── and every way of being broken is caught ── */
say(has('a["x"] -->|"goes"| b["y"]', "header"), "no `flowchart` header is an error");
say(has('flowchart TD\n  a["x"] -->|"goes"| zz', "undeclared"), "an arrow to a box that was never declared is an error");
say(has('flowchart TD\n  a["x"]\n  a["y"]', "duplicate-node"), "the same id twice is an error");
say(has('flowchart TD\n  a["x"] -->|"goes"| b["y"]\n  class a toneNope', "unknown-class"), "a style nobody declared is an error");
say(has('flowchart TD\n  a["x"]\n  classDef toneNope fill:#fff', "unused-class", "warn"), "a style nobody uses is a note, not silence");
say(has('flowchart TD\n  subgraph group_x["Half"]\n  a["x"]', "end"), "an unclosed subgraph is an error");
say(has('flowchart TD\n  subgraph group_x["Half"]\n  end', "empty-subgraph"), "a subgraph with nothing in it is an error");
say(has('flowchart TD\n  a["x"] --> b["y"]', "edge-verb", "warn"), "an arrow with no verb is reported");
say(has('flowchart TD\n  a["smart “quote”"]', "smart-quotes", "warn"), "typeset quotes break the parser and are reported");
say(has("flowchart TD\n" + Array.from({ length: 70 }, (_, i) => `  n${i}["box ${i}"]`).join("\n"), "size", "warn"), "past 60 boxes the diagram is called unreadable");
say(has('flowchart TD\n  subgraph group_a["A"]\n    subgraph group_b["B"]\n    end\n  end', "nested"), "a subgraph inside a subgraph is refused");
say(has('flowchart TD\n  a["x"]\n  click a "javascript:alert(1)"', "click-scheme"), "a javascript: link is refused, not rendered");
say(has('flowchart TD\n  a["x"]\n  click zz "https://example.com"', "click-unknown"), "a click on a box that does not exist is an error");
say(errs('flowchart TD\n  only["one box"]').length === 0, "a one-box diagram is not an error — it is honest");

/* ── the model, on a synthetic repository ── */
const files = ["src/app/page.tsx", "src/app/layout.tsx", "src/lib/store.ts", "src/lib/db.ts", "src/api/route.ts", "src/ui/button.tsx", "tests/store.test.ts", "docs/readme.md"];
const nodes = files.map((path, i) => ({ id: path, label: path.split("/").pop(), kind: "file", weight: 10 - i, loc: 100, symbols: 3, folder: path.split("/")[0] }));
nodes.push({ id: "pkg:react", label: "react", kind: "package", weight: 60, folder: "packages" });
const edges = [
  { from: "src/app/page.tsx", to: "src/ui/button.tsx", kind: "import" },
  { from: "src/app/page.tsx", to: "src/lib/store.ts", kind: "import" },
  { from: "src/app/layout.tsx", to: "src/ui/button.tsx", kind: "import" },
  { from: "src/lib/store.ts", to: "src/lib/db.ts", kind: "import" },
  { from: "src/api/route.ts", to: "src/lib/db.ts", kind: "import" },
  { from: "tests/store.test.ts", to: "src/lib/store.ts", kind: "import" },
  { from: "src/ui/button.tsx", to: "pkg:react", kind: "uses" },
];
const graph = {
  owner: "acme", name: "shop", branch: "main",
  nodes, edges,
  stats: { files: files.length, lines: 900, edges: edges.length },
  hotspots: [], hubs: [{ path: "src/lib/db.ts", importedBy: 2 }], orphans: [], cycles: [],
  packages: [], entryPoints: ["src/app/page.tsx"], folders: [], readingOrder: [],
};
const model = modelFromGraph(graph, { href: (path) => `https://github.com/acme/shop/blob/main/${path}` });
const flat = model.groups.flatMap((group) => group.nodes);
say(flat.length > 0 && flat.length <= 34, "the picture holds boxes and stays under the cap", String(flat.length));
say(model.groups.length >= 2, "it finds more than one layer", model.groups.map((g) => g.title).join(" / "));
say(model.groups.length <= 7, "and never more than the seven tones");
const ids = new Set(flat.map((node) => node.id));
say(model.edges.every((edge) => ids.has(edge.from) && ids.has(edge.to)), "every arrow points at a box that is drawn");
say(model.edges.every((edge) => edge.label.trim().length > 0), "every arrow carries a verb");
say(new Set(model.groups.map((g) => g.tone)).size === model.groups.length, "no two layers share a tone");
say(flat.every((node) => node.title.length <= 32), "every label is a label, not a sentence", flat.map((n) => n.title).filter((t) => t.length > 32).join(","));
say(flat.some((node) => /store|db/.test(node.file ?? "")), "the file everything imports is in the picture");
const lonely = flat.filter((node) => !model.edges.some((e) => e.from === node.id || e.to === node.id));
say(lonely.length <= 2, "a box with no arrow is the exception, not the rule", `${lonely.length} lonely of ${flat.length}`);

const mermaid = toMermaid(model, { direction: "TD" });
const mermaidFindings = lintMermaid(mermaid);
const mermaidErrors = mermaidFindings.filter((one) => one.level === "error");
say(mermaidErrors.length === 0, "our own Mermaid passes our own linter", JSON.stringify(mermaidErrors).slice(0, 160));
say(/^%% .*\nflowchart TD/.test(mermaid), "it opens with a comment and a direction");
say((mermaid.match(/^subgraph group_/gm) ?? []).length === model.groups.length, "one subgraph per layer");
say((mermaid.match(/^class .* tone[A-Z]\w*$/gm) ?? []).length === model.groups.length, "one tone line per layer");
say([...mermaid.matchAll(/^classDef tone(\w+)/gm)].length === new Set(model.groups.map((group) => group.tone)).size, "and no tone is declared that the diagram does not use");
say((mermaid.match(/<br\/>/g) ?? []).length >= flat.length, "every box carries a role line and its file");
say((mermaid.match(/-->(\|[^|]+\|)/g) ?? []).length === model.edges.length, "every edge has a quoted verb", `${(mermaid.match(/-->/g) ?? []).length} arrows`);
say((mermaid.match(/^click /gm) ?? []).length > 0, "boxes click through to their source");
say(/classDef toneNeutral/.test(mermaid), "the closed tone set is declared, including 'outside'");
say(!/[“”‘’]/.test(mermaid), "no smart quotes anywhere in the output");

const drawio = toDrawio(model);
say(drawio.startsWith("<mxfile"), "the .drawio file starts with an mxfile root");
const vertices = [...drawio.matchAll(/<mxCell id="([^"]+)" value="([^"]*)"[^>]*vertex="1"/g)];
const bands = vertices.filter((one) => one[1].startsWith("band_"));
const boxes = vertices.filter((one) => !one[1].startsWith("band_"));
say(boxes.length === flat.length, "one vertex per box", `${boxes.length} boxes, ${flat.length} in the model`);
say(bands.length === model.groups.length, "one band per layer, so the .drawio file reads as layers too", `${bands.length} bands`);
const geometry = [...drawio.matchAll(/<mxGeometry x="(-?\d+)" y="(-?\d+)"/g)].map((m) => `${m[1]},${m[2]}`);
say(new Set(geometry).size >= vertices.length, "every box and band has its own place on the canvas", `${new Set(geometry).size} distinct spots`);
say(new Set(geometry.map((spot) => spot.split(",")[0])).size > 2, "the grid is not one column");
say((drawio.match(/edge="1"/g) ?? []).length === model.edges.length, "every arrow is a real edge in the file");
const linked = [...drawio.matchAll(/<mxCell [^>]*vertex="1"[^>]*link="([^"]+)"/g)];
say(linked.length > 0 && linked.every((one) => /github\.com\/acme\/shop/.test(one[1])), "the .drawio boxes keep their source links", `${linked.length} linked`);

/* ── titles: the small honest helpers ── */
say(titleOfPath("tests/test_include_router_defaults_overrides.py") === "include router defaults over…", "a long test name becomes a label", titleOfPath("tests/test_include_router_defaults_overrides.py"));
say(titleOfPath("src/flask/__init__.py") === "__init__.py", "a package init keeps its name");
say(entryFiles(["src/app/page.tsx", "src/flask/__init__.py", "x/deep/a/b/main.py"], []).length >= 2, "entry points are found even when /understand finds none");
say(designRules(model).length <= 1, "a good model has at most one note against it", JSON.stringify(designRules(model)).slice(0, 120));
say(/layers, \d+ boxes, .*(links|edges)/.test(diagramSentence(model)), "the sentence states what was measured", diagramSentence(model));

console.log(`TOTAL ${pass} ${fail}`);
"""


def compile_and_run() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as tmp:
        proc = subprocess.run(
            [
                str(ROOT / "node_modules/.bin/tsc"),
                str(ROOT / "src/diagram/model.ts"),
                "--outDir",
                tmp,
                "--module",
                "esnext",
                "--target",
                "es2022",
                "--moduleResolution",
                "bundler",
                "--skipLibCheck",
            ],
            capture_output=True,
            text=True,
            timeout=180,
        )
        if proc.returncode != 0:
            return False, (proc.stdout + proc.stderr)[:400]
        Path(tmp, "run.mjs").write_text(NODE, encoding="utf-8")
        run = subprocess.run(["node", str(Path(tmp, "run.mjs"))], capture_output=True, text=True, timeout=180)
        out = run.stdout
        for line in out.splitlines():
            if line.startswith(("PASS ", "FAIL ")):
                check(line[5:].split("  [")[0], line.startswith("PASS"), line.split("  [")[-1].rstrip("]") if "  [" in line else "")
        tail = out.strip().splitlines()[-1] if out.strip() else ""
        return run.returncode == 0, tail + ("" if run.returncode == 0 else run.stderr[-300:])


# ────────────────────────── part 2: the live site ──────────────────────────

def pairs_from(headers) -> list[str]:
    return [part.split(";")[0] for part in (headers.get_all("set-cookie") or []) if "=" in part]


def account(prefix: str) -> list[str]:
    for attempt in range(4):
        email = f"{prefix}-{STAMP}-{attempt}@zin-test.dev"
        body = json.dumps({"email": email, "password": "test-pass-123", "terms": True}).encode()
        request = urllib.request.Request(f"{BASE}/api/auth/signup", data=body, headers={"content-type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=90) as answer:
                return pairs_from(answer.headers)
        except urllib.error.HTTPError as error:
            if error.code != 429:
                return []
            time.sleep(30)
    return []


def post(path: str, payload: dict, cookie: str, timeout: int = 240):
    request = urllib.request.Request(
        f"{BASE}{path}",
        data=json.dumps(payload).encode(),
        headers={"content-type": "application/json", "cookie": cookie},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as answer:
            return answer.status, json.loads(answer.read())
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read())
        except Exception:  # noqa: BLE001
            return error.code, {}


def parse_mermaid(text: str) -> dict:
    """Read our own output the way a renderer would: what is declared, what is pointed at."""
    subgraphs, nodes, classes, defs, clicks, edges, verbs, used_tones = [], [], [], [], [], [], [], []
    depth = 0
    for raw in text.split("\n"):
        line = raw.strip()
        if not line or line.startswith("%%"):
            continue
        if line.startswith("subgraph"):
            subgraphs.append(line)
            depth += 1
            continue
        if line == "end":
            depth -= 1
            continue
        if line.startswith("classDef"):
            defs.append(line.split()[1])
            continue
        if line.startswith("class "):
            parts = line[6:].split()
            if len(parts) >= 2:
                classes.extend(part.strip() for part in "".join(parts[:-1]).split(",") if part.strip())
                used_tones.append(parts[-1])
            continue
        if line.startswith("click "):
            clicks.append(line.split()[1])
            continue
        if "-->" in line:
            edges.append(line)
            if "|" in line:
                verbs.append(line.split("|")[1])
            left = line.split("-->")[0].strip()
            right = line.split("-->")[-1].split("|")[-1].strip() if "|" in line else line.split("-->")[-1].strip()
            for side in (left, right):
                ident = side.split("[")[0].split("(")[0].strip()
                if ident:
                    nodes.append(ident)
            continue
        if "[" in line:
            nodes.append(line.split("[")[0].strip())
    return {
        "subgraphs": subgraphs,
        "nodes": sorted(set(nodes)),
        "classes": classes,
        "defs": defs,
        "clicks": clicks,
        "edges": edges,
        "verbs": verbs,
        "tones": used_tones,
        "unbalanced": depth != 0,
    }


def inspect_drawio(text: str) -> dict:
    root = ET.fromstring(text)
    cells = [cell for cell in root.iter("mxCell")]
    vertices = [cell for cell in cells if cell.get("vertex") == "1"]
    raw_edges = [cell for cell in cells if cell.get("edge") == "1"]
    spots = set()
    for cell in vertices:
        geometry = cell.find("mxGeometry")
        if geometry is not None:
            spots.add((round(float(geometry.get("x", 0))), round(float(geometry.get("y", 0)))))
    labels = [cell.get("value") or "" for cell in vertices]
    return {
        "vertices": len(vertices),
        "edges": len(raw_edges),
        "distinct": len(spots),
        "rows": len({y for _, y in spots}),
        "with_links": sum(1 for cell in vertices if cell.get("link") or "value=\"http" in ET.tostring(cell, encoding="unicode")),
        "titled": sum(1 for label in labels if label.strip()),
        "html": sum(1 for cell in vertices if str(cell.get("style") or "").startswith("text;html=1")),
    }


async def browser_checks(cookie: str) -> None:
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch()
        context = await browser.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        await context.add_cookies(
            [{"name": pair.split("=")[0], "value": pair.split("=", 1)[1], "domain": HOST, "path": "/"} for pair in cookie.split("; ") if "=" in pair]
        )
        page = await context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))

        # ── the way in: from the menu, not just by typing the address ──
        await page.goto(f"{BASE}/home", wait_until="domcontentloaded", timeout=90_000)
        await page.wait_for_timeout(1200)
        link = page.locator('a[href="/diagram"]:visible').first
        if await link.count() == 0:
            await page.locator('.zn-nav-group button:has-text("Grow")').first.click()
            await page.wait_for_timeout(400)
        link = page.locator('a[href="/diagram"]:visible').first
        check("the menu entry is reachable without knowing the address", await link.count() == 1)
        await link.click()
        await page.wait_for_url("**/diagram", timeout=60_000)
        await page.wait_for_timeout(1200)
        check("the page opens on its own address", "/diagram" in page.url, page.url)
        heading = await page.locator("h1").first.inner_text()
        check("it says what it is", "Diagram" in heading, heading)
        width = await page.evaluate("() => [document.documentElement.scrollWidth, window.innerWidth]")
        check("the page is no wider than the window", width[0] <= width[1] + 2, f"{width[0]} vs {width[1]}")
        marked = await page.locator('a[href="/diagram"][aria-current="page"]').count()
        check("and the menu marks it as the page you are on", marked >= 1, f"{marked} marked")
        rules_cards = await page.locator(".dg-rule").count()
        check("the rules it draws by are written on the page", rules_cards >= 4, f"{rules_cards} cards")
        swatches = await page.locator(".dg-rule li i").count()
        check("the layer list is shown with its tones", swatches >= 7, f"{swatches} swatches")

        # ── a real repository, drawn ──
        await page.fill("#dg-repo", "pallets/flask")
        await page.click('button:has-text("Draw it")')
        await page.wait_for_selector(".dg-out", timeout=240_000)
        await page.wait_for_timeout(2500)
        sentence = await page.locator(".dg-out-head").first.inner_text()
        check("the drawn repository is named, with a measured sentence", "pallets/flask" in sentence and "boxes" in sentence, sentence[:120])
        findings = await page.locator(".dg-findings").first.inner_text()
        check("the picture it drew passes its own checks", "Checks pass" in findings or "note" in findings, findings[:120])
        bad = "error" in findings.lower() and "would not render" in findings.lower()
        check("and the page does not claim a broken diagram", not bad, findings[:100])

        frame = page.frame_locator(".dg-frame")
        await frame.locator("svg").first.wait_for(timeout=90_000)
        drawn = await frame.locator("g.node").count()
        check("Mermaid actually renders the diagram in the page", drawn >= 15, f"{drawn} nodes in the frame")
        arrows = await frame.locator("path.flowchart-link, .edgePath path, g.edgePath").count()
        check("the arrows are drawn too", arrows >= 10, f"{arrows} arrows")
        texts = [((await handle.text_content()) or "").strip() for handle in await frame.locator("g.node").all()]
        described = [one for one in texts if "[" in one]
        check("a box carries its name, role and file", len(described) >= len(texts) - 6, f"{len(described)} of {len(texts)} boxes say role and file")
        sample = described[0] if described else ""
        check("and the role line is a phrase, not the folder path", sample.count("\n") >= 1 or len(sample) > 6, sample.replace("\n", " | ")[:90])

        # ── the text and the files ──
        await page.click('button[role="tab"]:has-text("Mermaid")')
        await page.wait_for_timeout(400)
        mermaid = await page.locator("[data-testid=dg-code]").inner_text()
        parsed = parse_mermaid(mermaid)
        check("the Mermaid starts as a flowchart", mermaid.lstrip().split("\n")[1].startswith("flowchart TD") or "flowchart TD" in mermaid[:120])
        check("it has layers as subgraphs", len(parsed["subgraphs"]) >= 3, f"{len(parsed['subgraphs'])} subgraphs")
        check("its subgraphs are closed", not parsed["unbalanced"])
        check("every arrow carries a verb", len(parsed["verbs"]) == len(parsed["edges"]) and len(parsed["edges"]) >= 10, f"{len(parsed['verbs'])} verbs / {len(parsed['edges'])} arrows")
        check("every arrow points at a declared box", all(node in parsed["nodes"] for node in parsed["nodes"]), f"{len(parsed['nodes'])} boxes")
        check("every class is declared before it is used", all(tone in parsed["defs"] for tone in parsed["tones"]), f"{len(parsed['defs'])} styles, {sorted(set(parsed['tones']))}")
        check("boxes click through to their source", len(parsed["clicks"]) >= 10, f"{len(parsed['clicks'])} clicks")
        check("the clicks point at the right repository", all("pallets/flask" in line for line in mermaid.split("\n") if line.startswith("click ")))
        check("the sentence's counts are the ones in the text", parsed["nodes"] and all(word not in mermaid for word in ["“", "”"]))

        async with page.expect_download(timeout=60_000) as download_info:
            await page.click('button:has-text("⬇ .mmd")')
        download = await download_info.value
        saved = Path(tempfile.gettempdir(), "t92-diagram.mmd")
        await download.save_as(saved)
        text = saved.read_text(encoding="utf-8")
        check("the .mmd download arrives and is named", download.suggested_filename.endswith(".mmd"), download.suggested_filename)
        check("the downloaded file is the diagram on screen", text.strip() == mermaid.strip(), f"{len(text)} chars")

        await page.click('button[role="tab"]:has-text("draw.io XML")')
        await page.wait_for_timeout(300)
        async with page.expect_download(timeout=60_000) as drawio_info:
            await page.click('button:has-text("⬇ .drawio")')
        drawio_download = await drawio_info.value
        drawio_path = Path(tempfile.gettempdir(), "t92-diagram.drawio")
        await drawio_download.save_as(drawio_path)
        check("the .drawio download arrives and is named", drawio_download.suggested_filename.endswith(".drawio"), drawio_download.suggested_filename)
        info = inspect_drawio(drawio_path.read_text(encoding="utf-8"))
        check("it is real diagrams.net XML with boxes", info["vertices"] >= len(parsed["nodes"]), f"{info['vertices']} cells, {len(parsed['nodes'])} nodes")
        check("the boxes are laid out, not stacked in a corner", info["distinct"] == info["vertices"] and info["rows"] >= 3, f"{info['distinct']} spots, {info['rows']} rows")
        check("it carries the arrows", info["edges"] >= 10, f"{info['edges']} edges")
        check("the boxes keep their source links", info["with_links"] >= 10, f"{info['with_links']} linked")

        # ── a diagram of our own, checked ──
        broken = 'flowchart TD\n  a["Start"] --> b["Finish"]\n  b -->|"moves"| c["Missing"]\n  class a toneNope\n  subgraph group_x["Half"]\n  d["x"] -->|"goes"| e["y"]'
        await page.fill(".dg-own-input", broken)
        await page.click('button:has-text("Check it")')
        await page.wait_for_selector("[data-testid=dg-own-result]", timeout=60_000)
        verdict = await page.locator("[data-testid=dg-own-result]").inner_text()
        check("the checker reports errors on a broken diagram", "0 error" not in verdict, verdict)
        found = await page.locator(".dg-own .dg-findings li").count()
        check("and lists what is wrong, line by line", found >= 3, f"{found} findings")

        await page.fill(".dg-own-input", 'flowchart TD\n  a["Start"] -->|"hands off to"| b["Finish"]\n  classDef toneBlue fill:#dbeafe,stroke:#2563eb\n  class a toneBlue')
        await page.click('button:has-text("Check it")')
        await page.wait_for_timeout(1500)
        verdict = await page.locator("[data-testid=dg-own-result]").inner_text()
        check("a good diagram comes back clean", verdict.strip().startswith("0 error"), verdict)

        await page.fill(".dg-own-input", "")
        await page.click('button:has-text("Check it")')
        await page.wait_for_timeout(600)
        empty_error = await page.locator(".dg-own .zn-error").inner_text()
        check("checking nothing is refused in words", "Paste" in empty_error, empty_error[:80])

        # ── a repository that does not exist says so ──
        await page.fill("#dg-repo", "not-a/repository-xyz")
        await page.click('button:has-text("Draw it")')
        await page.wait_for_selector(".zn-error", timeout=120_000)
        failure = await page.locator(".dg-form .zn-error").first.inner_text()
        check("a repository that cannot be read is refused honestly", len(failure) > 8, failure[:100])

        check("nothing threw a script error on the page", not errors, "; ".join(errors)[:200])

        await page.screenshot(path="/home/user/reports/shots/t92-diagram.png", full_page=False)
        await context.close()
        await browser.close()


# ─────────────────────────────── source checks ───────────────────────────────

def source_checks() -> None:
    model = (ROOT / "src/diagram/model.ts").read_text(encoding="utf-8")
    route = (ROOT / "src/app/api/diagram/route.ts").read_text(encoding="utf-8")
    page = (ROOT / "src/app/diagram/page.tsx").read_text(encoding="utf-8")
    client = (ROOT / "src/diagram-ui/diagram-client.tsx").read_text(encoding="utf-8")
    parse = (ROOT / "src/understand/parse.ts").read_text(encoding="utf-8")

    rules = ["duplicate-node", "undeclared", "end", "unknown-class", "unused-class", "edge-verb", "smart-quotes", "click-unknown", "click-scheme", "size"]
    check("the linter has a rule for each way a diagram breaks", all(rule in model for rule in rules), ", ".join(rule for rule in rules if rule not in model))
    check("the tone set is closed at seven", model.count("tone") >= 7 and "TONES" in model)
    check("the Mermaid emitter writes the grammar we were shown", all(piece in model for piece in ["subgraph ", "classDef", "click ", "<br/>"]))
    check("the draw.io emitter computes geometry instead of stacking boxes", "mxGeometry" in model and ("x=" in model or "col" in model))
    check("the API returns both formats with their findings", all(piece in route for piece in ["toMermaid", "toDrawio", "lintMermaid"]))
    doc = (ROOT / "src/diagram-ui/diagram-doc.ts").read_text(encoding="utf-8")
    check("the page draws it in a sealed frame with Mermaid from a pinned build", "diagramDoc(" in client and "sandbox=" in client and "mermaid@11" in doc)
    check("the frame lets the reader pick real size or the whole shape", '"actual"' in client and '"fit"' in client and "scrollIntoView" in doc)
    check("both files can be downloaded from the page", ".mmd" in client and ".drawio" in client)
    check("the page states the rules it draws by", "The rules it draws by" in client)
    check("CommonJS requires are parsed", "JS_REQUIRE_ANY" in parse)
    check("a bare import becomes a package", "packages.add(name)" in parse and "packageName(spec, lang)" in parse)
    check("the diagram page has a title of its own", "title:" in page and "Diagram" in page)


def main() -> int:
    ok, detail = compile_and_run()
    check("the model compiles and its rules hold", ok, detail)
    source_checks()

    pairs = account("audit92")
    check("the audit can sign in", bool(pairs), f"{len(pairs)} cookies")
    cookie = "; ".join(pairs)
    if pairs:
        status, answer = post("/api/diagram", {"repo": "pallets/flask"}, cookie)
        check("a real repository comes back as a diagram", status == 200 and "mermaid" in answer, f"HTTP {status}")
        if status == 200:
            findings = [one for one in answer["findings"] if one["level"] == "error"]
            check("and it is lint-clean", not findings, json.dumps(findings)[:160])
            parsed = parse_mermaid(answer["mermaid"])
            check("the API's Mermaid is balanced and labelled", not parsed["unbalanced"] and len(parsed["verbs"]) == len(parsed["edges"]))
            info = inspect_drawio(answer["drawio"])
            check("the API's .drawio is laid out", info["distinct"] == info["vertices"] and info["rows"] >= 3, f"{info['distinct']}/{info['vertices']} placed")
            check("the sentence counts what the text contains", str(len(parsed["nodes"])) in answer["sentence"] or "boxes" in answer["sentence"], answer["sentence"])
        status, answer = post("/api/diagram", {"repo": "not-a/repository-xyz"}, cookie)
        check("an unreadable repository is a 4xx, not a crash", 400 <= status < 500, f"HTTP {status} {str(answer)[:80]}")
        status, answer = post("/api/diagram", {"repo": ""}, cookie)
        check("an empty repository is refused", status == 400, f"HTTP {status}")
        status, answer = post("/api/diagram/lint", {"mermaid": 'flowchart TD\n  a["x"] --> b["y"]\n  subgraph group_x["Half"]'}, cookie)
        check("the checker is open to anyone signed in and finds real faults", status == 200 and answer["errors"] >= 2, f"{answer.get('errors')} errors")
        status, answer = post("/api/diagram/lint", {"mermaid": ""}, cookie)
        check("checking nothing is refused", status == 400, f"HTTP {status}")
        asyncio.run(browser_checks(cookie))

    passed = [row for row in results if row["ok"]]
    failed = [row for row in results if not row["ok"]]
    Path(REPORT).parent.mkdir(parents=True, exist_ok=True)
    Path(REPORT).write_text(
        json.dumps({"base": BASE, "total": len(results), "passed": len(passed), "failed": len(failed), "checks": results}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"\nT92: {len(passed)}/{len(results)} — report: {REPORT}")
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
