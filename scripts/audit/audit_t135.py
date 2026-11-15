"""T135 audit — the drawing becomes a document you can move.

The map on /learn was an SVG: a picture. A picture cannot be corrected — the box you disagree with
cannot be dragged, the note you want to add has nowhere to go, and the only way to change it is to
ask the model again and hope.

The mechanism the owner sent (a draw.io MCP server) closes that gap with compression: take the
document, deflate it raw, base64 it, and put the whole thing in a URL fragment. The link *is* the
diagram. This audit proves our version of that trick end to end:

  THE DOCUMENT     it parses as XML, every card is there, the Arabic survives, an id we do not have
                   is skipped instead of invented, and the two escaping passes are both correct
  THE LINK         what we decode out of the URL is byte-for-byte the document we put in it
  THE LIMITS       a map too big for a URL still comes back as a valid file, and the link says so
  THE WIRING       the endpoints serve it and the page offers it, without pretending the link stays
                   inside Zin
"""
import base64
import json
import shutil
import subprocess
import urllib.parse
import zlib
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TMP = Path("/tmp/t135audit")
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


drawio_src = read("src/learn/drawio.ts")
post_route = read("src/app/api/learn/map/route.ts")
get_route = read("src/app/api/learn/map/[id]/route.ts")
client = read("src/learn-ui/learn-client.tsx")

# ── compile the pure module with its own dependencies ────────────────────────────────────────────
shutil.rmtree(TMP, ignore_errors=True)
TMP.mkdir(parents=True)
(TMP / "drawio.ts").write_text(drawio_src, encoding="utf-8")
(TMP / "draw.ts").write_text(read("src/learn/draw.ts"), encoding="utf-8")
compiled = subprocess.run(
    [
        str(ROOT / "node_modules/.bin/tsc"),
        str(TMP / "drawio.ts"), str(TMP / "draw.ts"),
        "--module", "commonjs", "--target", "es2020",
        "--outDir", str(TMP / "out"), "--skipLibCheck",
    ],
    capture_output=True,
    text=True,
)
check(compiled.returncode == 0, f"the exporter compiles on its own: {compiled.stderr[:200]}")

NODE = r"""
const path = require("path");
const D = require(path.join(process.env.T135, "out", "drawio.js"));
const out = [];
const t = (name, fn) => {
  try { const v = fn(); out.push({ name, ok: v === true, note: v === true ? "" : String(v).slice(0, 240) }); }
  catch (e) { out.push({ name, ok: false, note: String(e).slice(0, 240) }); }
};
const MAP = {
  title: "الإلكترونيات من الصفر & أكثر",
  summary: "من التستور حتى الراديو",
  groups: ["البداية", "الأساسيات", "البناء", "التطبيق"],
  nodes: [
    { id: "a", label: "التيار الكهربائي", note: "فولط، أمبير", group: 0 },
    { id: "b", label: "المقاومة", note: "قانون أوم V = R × I", group: 1 },
    { id: "c", label: "المكثف", note: "", group: 1 },
    { id: "d", label: "لوحة التجارب <breadboard>", note: "بلا لحام", group: 2 },
    { id: "e", label: "راديو بسيط", note: "AM", group: 3 },
  ],
  edges: [["a","b"],["b","c"],["c","d","تيار"],["d","e"],["e","ghost"],["a","a"]],
};
const xml = D.mapToDrawio(MAP);

t("the document has one card per node and nothing invented", () => {
  const cards = (xml.match(/<mxCell id="n\d+"/g) || []).length;
  return cards === MAP.nodes.length;
});

t("the document has one lane per group", () => {
  const lanes = (xml.match(/<mxCell id="lane\d+"/g) || []).length;
  return lanes === MAP.groups.length;
});

t("an edge to a node we do not have is skipped, not guessed", () =>
  !xml.includes("ghost") && (xml.match(/edge="1"/g) || []).length === MAP.edges.length - 2);

t("an edge from a node to itself is dropped", () => {
  const links = [...xml.matchAll(/source="(n\d+)" target="(n\d+)"/g)].map((m) => m[1] + ">" + m[2]);
  return links.length === new Set(links).size && !links.some((l) => l.split(">")[0] === l.split(">")[1]);
});

t("an edge label survives", () => xml.includes('value="تيار"'));

t("the map is laid out, not stacked on one point", () => {
  const ys = [...xml.matchAll(/<mxGeometry x="\d+" y="(\d+)"/g)].map((m) => Number(m[1]));
  return new Set(ys).size >= 3;
});

t("a lane is tall enough for the cards inside it", () => {
  const lanes = [...xml.matchAll(/<mxCell id="lane(\d+)"[^>]*><mxGeometry x="\d+" y="\d+" width="\d+" height="(\d+)"/g)];
  const cards = [...xml.matchAll(/parent="lane(\d+)"><mxGeometry x="\d+" y="(\d+)" width="\d+" height="(\d+)"/g)];
  return lanes.every(([, id, height]) =>
    cards.filter(([, lane]) => lane === id).every(([, y, h]) => Number(y) + Number(h) <= Number(height) + 40),
  );
});

t("the notes can be left out on demand, and the labels stay", () => {
  const lean = D.mapToDrawio(MAP, { withNotes: false });
  return !lean.includes("قانون أوم") && lean.includes("المقاومة");
});

t("a small map fits in a link, and the link is a draw.io link", () => {
  const link = D.drawioLink(MAP);
  return Boolean(link.url) && link.url.startsWith("https://app.diagrams.net/") && link.url.includes("#R") && link.size <= D.MAX_URL;
});

t("what comes out of the link is exactly what went in", () => {
  const link = D.drawioLink(MAP);
  return D.decodeDrawio(link.url.split("#R")[1]) === link.xml;
});

t("the document always comes back whole, trimmed or not", () => {
  const link = D.drawioLink(MAP);
  return link.xml.includes("قانون أوم") && link.xml.startsWith("<mxfile") && link.xml.endsWith("</mxfile>");
});

t("a map too big for a URL loses the link, not the file", () => {
  const big = {
    title: "Big",
    summary: "",
    groups: ["a", "b", "c", "d"],
    nodes: Array.from({ length: 600 }, (_, i) => ({ id: "n" + i, label: "خطوة رقم " + i + " فيها شرح طويل", note: "ملاحظة " + i, group: i % 4 })),
    edges: Array.from({ length: 300 }, (_, i) => ["n" + i, "n" + (i + 1)]),
  };
  const link = D.drawioLink(big);
  /* no link at all — and the file still has the last note in it */
  return link.url === null && link.size > D.MAX_URL && link.xml.includes("ملاحظة 599");
});

t("the file name is safe for a download header", () => {
  const name = D.fileName({ ...MAP, title: "Learn: Electronics / 2026" }, new Date("2026-10-29T10:00:00Z"));
  return /^[a-z0-9.-]+$/.test(name) && name.endsWith("-2026-10-29.drawio");
});

t("an empty map does not crash the exporter", () => {
  const empty = { title: "", summary: "", groups: [], nodes: [], edges: [] };
  const doc = D.mapToDrawio(empty);
  return doc.includes("<mxfile") && doc.includes("</mxfile>");
});

t("mermaid names the shape in a format a README can hold", () => {
  const text = D.mapToMermaid(MAP);
  return text.startsWith("flowchart LR") && text.includes('subgraph g1["الأساسيات"]') && text.includes("n_a --> n_b");
});

t("mermaid skips the same edges the document skips", () => {
  const text = D.mapToMermaid(MAP);
  return !text.includes("ghost") && !text.includes("n_a --> n_a");
});

t("mermaid cannot be broken by a quote in a label", () => {
  const text = D.mapToMermaid({ ...MAP, nodes: [{ id: "x", label: 'قال "لا"', note: "", group: 0 }], edges: [] });
  return text.includes("قال 'لا'") && (text.match(/"/g) || []).length % 2 === 0;
});

console.log(JSON.stringify(out));
"""

run = subprocess.run(
    ["node", "-e", NODE],
    capture_output=True,
    text=True,
    env={**__import__("os").environ, "T135": str(TMP)},
)
rows = []
if run.returncode != 0 or not run.stdout.strip():
    check(False, f"the behaviour tests ran: {run.stderr[:300]}")
else:
    rows = json.loads(run.stdout)
    for row in rows:
        check(row["ok"], f"{row['name']} — {row['note']}")

# ── the document has to be real XML, not string-joined luck ─────────────────────────────────────
sample = subprocess.run(
    ["node", "-e", 'const D=require(process.argv[1]);'
     'const m={title:"خريطة & تجريب",summary:"",groups:["١","٢"],nodes:'
     '[{id:"a",label:"بداية <start>",note:"ملاحظة",group:0},{id:"b",label:"نهاية",note:"",group:1}],'
     'edges:[["a","b","ثم"]]}; process.stdout.write(D.mapToDrawio(m));',
     str(TMP / "out" / "drawio.js")],
    capture_output=True,
    text=True,
)
check(sample.returncode == 0 and sample.stdout.startswith("<mxfile"), f"a document was produced to parse: {sample.stderr[:160]}")
doc_path = TMP / "sample.drawio"
doc_path.write_text(sample.stdout, encoding="utf-8")
try:
    root = ET.parse(doc_path).getroot()
    parsed = True
except Exception as error:  # noqa: BLE001 — the failure is the finding
    root = None
    parsed = False
    check(False, f"the document parses as XML: {error}")
if parsed:
    check(root.tag == "mxfile", "the root element is mxfile")
    cells = root.findall(".//mxCell")
    check(len(cells) >= 5, f"the cells are real cells ({len(cells)})")
    values = [cell.get("value") or "" for cell in cells]
    check(any("start" in v for v in values), "a label containing < and > survived, as markup that renders")
    check(all("<b>" not in v or v.count("<b>") == v.count("</b>") for v in values), "the bold tags are balanced inside each label")
    check(any("&amp;" in v for v in values) or any("&" in v for v in values), "an ampersand in the title is escaped, not left raw")
    check(any("١" in v or "٢" in v for v in values), "an Arabic column name is carried verbatim")
    check(all(cell.get("parent") for cell in cells if cell.get("id") not in ("0",)), "every cell hangs off a parent")
    card_ids = {cell.get("id") for cell in cells if (cell.get("style") or "").startswith("rounded")}
    dangling = [cell.get("id") for cell in cells if cell.get("edge") == "1" and (cell.get("source") not in card_ids or cell.get("target") not in card_ids)]
    check(not dangling, f"no edge points at a card that is not there: {dangling[:3]}")

# ── an independent decoder, so the round trip is not our code agreeing with itself ──────────────
pair = subprocess.run(
    ["node", "-e",
     'const D=require(process.argv[1]);'
     'const m={title:"Check",summary:"",groups:["a","b"],nodes:'
     '[{id:"a",label:"بداية",note:"ملاحظة",group:0},{id:"b",label:"نهاية",note:"",group:1}],edges:[["a","b"]]};'
     'const l=D.drawioLink(m); process.stdout.write(JSON.stringify({url:l.url, xml:l.xml}));',
     str(TMP / "out" / "drawio.js")],
    capture_output=True,
    text=True,
)
if pair.returncode != 0 or not pair.stdout.strip():
    check(False, f"a link was produced to decode elsewhere: {pair.stderr[:200]}")
else:
    built = json.loads(pair.stdout)
    fragment = built["url"].split("#R", 1)[1]
    try:
        # draw.io's own recipe: base64 → raw inflate → url-decode
        raw = base64.b64decode(fragment)
        restored = urllib.parse.unquote(zlib.decompress(raw, -15).decode("utf-8"))
    except Exception as error:  # noqa: BLE001 — the failure is the finding
        restored = ""
        check(False, f"python's zlib can read the fragment: {error}")
    check(restored == built["xml"], "an independent decoder (python zlib) gets the same document back")
    check("بداية" in restored, "the Arabic is inside the link, not stripped on the way")
    check("%3C" not in fragment, "the fragment is base64, not a URL-encoded document")

# ── the mechanism cannot leak into the browser bundle ───────────────────────────────────────────
check('from "node:zlib"' in drawio_src, "the compression is node's own zlib, not a dependency")
check('from "@/learn/drawio"' not in client, "the page never imports the exporter — zlib must not reach the browser")
check('?drawio=1' in client and '?svg=1' in client, "the page offers both the picture and the document")

# ── the endpoints ──────────────────────────────────────────────────────────────────────────────
check('import { drawioLink } from "@/learn/drawio"' in post_route, "a freshly drawn map comes back with its link")
check("drawio: drawioLink(built.map)" in post_route, "the link is built from the same map that was stored")
check('drawio=1' in get_route or 'get("drawio")' in get_route, "the stored map can be downloaded as a .drawio")
check('"application/xml' in get_route, "the download declares itself as XML, not as text")
check('content-disposition' in get_route and "attachment" in get_route, "the download is a file, not a tab of XML")
check('get("mermaid")' in get_route, "the same shape is available as text")
check("mermaid: mapToMermaid(found.map)" in get_route, "the JSON answer carries the text version too")
check("drawio: drawioLink(found.map)" in get_route, "a map drawn before this task still gets its link")

# ── honesty in the interface ───────────────────────────────────────────────────────────────────
check('target="_blank" rel="noopener noreferrer"' in client, "the draw.io link opens with rel=noopener")
check("leaves Zin" in client, "the page says the link leaves Zin — the paragraph and the map do not")
check("trimmed" in client, "when the link had to drop notes, the page says so")
check("too big to travel in a link" in client, "when there is no link, the page explains the file instead")

print(f"T135 audit: {ok} passed, {len(bad)} failed")
for label in bad:
    print("  ✗", label)
raise SystemExit(1 if bad else 0)
