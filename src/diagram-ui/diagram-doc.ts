/* The picture frame for /diagram.
 *
 * `artifactDoc("mermaid", …)` in the artifact renderer draws the same thing, but it always shrinks
 * the SVG to the width of its box — and a diagram of a real repository is wide, so "fit" turns a
 * readable diagram into grey lace. This document is the same idea with one addition: the reader
 * chooses. `fit` shows the whole shape at a glance; `1:1` shows the labels at their real size and
 * lets the frame scroll, which is the only way to actually read a 29-box picture in a browser.
 *
 * Mermaid comes from the same pinned CDN build the artifacts use, and renders with
 * `securityLevel: "loose"` — with "strict" Mermaid drops the `click` links entirely, and every box
 * being one click from its source is the whole promise of this page. The text is still escaped
 * (labels are built from file paths and page titles, and the linter has already refused any click
 * that is not http(s) or a page path), so "loose" here means "links work", not "script runs".
 *
 * And those links must open a TAB. A diagram box points at github.com or at the live site, and both
 * refuse to be framed: navigating this frame to them shows the browser's "this content has been
 * blocked" page, which is not a link, it is a dead end. So every anchor is rewritten to
 * `target="_blank"` before it is shown, and a click is intercepted as a last resort. Nothing else
 * here is external: no fonts, no images, no analytics. */

const MERMAID = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";

const escapeForScript = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export type DiagramZoom = "fit" | "actual";

/** The `click node "https://…"` lines, as a map: the picture's own promise, read from its own text. */
function clickMap(code: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of code.split("\n")) {
    const match = /^\s*click\s+([A-Za-z0-9_]+)\s+"([^"]+)"\s*$/.exec(line);
    if (match && /^https?:\/\//i.test(match[2]!)) map[match[1]!] = match[2]!;
  }
  return map;
}

export function diagramDoc(code: string, zoom: DiagramZoom = "fit"): string {
  const sizing =
    zoom === "fit"
      ? "#out{padding:14px;display:flex;justify-content:center;align-items:flex-start}#out svg{max-width:100%;height:auto}"
      : "#out{padding:14px;display:inline-block}#out svg{max-width:none;height:auto}body{overflow:auto}";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<base target="_blank">
<title>Diagram</title><style>
html,body{margin:0;background:#fff;color:#111;font-family:ui-sans-serif,system-ui,sans-serif}
${sizing}
#err{display:none;margin:14px;padding:12px 14px;border-radius:10px;background:#fff1f1;color:#a40000;font:13px/1.5 ui-monospace,Menlo,monospace;white-space:pre-wrap}
#hint{position:fixed;right:10px;bottom:8px;font:11px/1.4 ui-sans-serif,system-ui,sans-serif;color:#64748b;background:rgba(255,255,255,.92);padding:3px 7px;border-radius:6px;border:1px solid #e2e8f0}
</style></head>
<body><div id="out"></div><div id="err"></div><div id="hint">${zoom === "fit" ? "fit to width" : "actual size — scroll to read · click a box opens a tab"}</div>
<script type="module">
const out = document.getElementById("out");
const err = document.getElementById("err");
const fail = (message) => { err.style.display = "block"; err.textContent = String(message || "The diagram could not be rendered."); document.getElementById("hint").style.display = "none"; };
window.addEventListener("error", (event) => fail((event.error && event.error.message) || event.message));
try {
  const { default: mermaid } = await import(${escapeForScript(MERMAID)});
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "loose",
    theme: "default",
    htmlLabels: false,
    flowchart: { htmlLabels: false, curve: "basis", nodeSpacing: 26, rankSpacing: 42, padding: 8 },
    fontFamily: "ui-sans-serif, system-ui, sans-serif",
  });
  const drawn = await mermaid.render("d" + Math.random().toString(36).slice(2), ${escapeForScript(code)});
  const svg = drawn.svg;
  out.innerHTML = svg;
  /* Every box that has a source is a link, and every link must open a TAB — never this frame.
     A box points at github.com or at the live site, and both refuse to be framed: navigating here
     shows the browser's "this content has been blocked" page, which is not a link, it is a dead end.
     Two belts: rewrite what Mermaid emitted, and capture the click ourselves for the ones it kept. */
  const isWeb = (href) => typeof href === "string" && (href.startsWith("http://") || href.startsWith("https://"));
  const open = (href) => { try { window.open(href, "_blank", "noopener,noreferrer"); } catch (error) { /* a popup blocker: the anchor below is still there */ } };
  const adopt = (anchor) => {
    const href = anchor.getAttribute && anchor.getAttribute("href");
    if (!isWeb(href)) return;
    anchor.setAttribute("target", "_blank");
    anchor.setAttribute("rel", "noopener noreferrer");
  };
  for (const anchor of out.querySelectorAll("a")) adopt(anchor);
  out.addEventListener("click", (event) => {
    const node = event.target && event.target.closest ? event.target.closest("a") : null;
    if (!node) return;
    const href = node.getAttribute("href") || "";
    if (!isWeb(href)) return;
    event.preventDefault();
    event.stopPropagation();
    open(href);
  }, true);

  /* Mermaid does not always emit an anchor: in some versions the click is a handler it binds
     itself, and in others nothing is bound at all because we set the SVG ourselves. So the URLs are
     read from the diagram's own "click" lines and attached here, node by node — a box that looks
     clickable is clickable. */
  const LINKS = ${escapeForScript(clickMap(code))};
  const boxes = [...out.querySelectorAll("g.node, g.cluster")];
  for (const id of Object.keys(LINKS)) {
    const url = LINKS[id];
    /* Mermaid prefixes every id with the render's own id, so the diagram's node_ar appears as
       d4gt2e-flowchart-node_ar-0. Match on the tail, which is the part the author wrote. */
    const mine = boxes.filter((box) => (box.id || "").includes("flowchart-" + id + "-"));
    for (const box of mine) {
      box.style.cursor = "pointer";
      box.setAttribute("data-href", url);
      box.setAttribute("role", "link");
      box.setAttribute("tabindex", "0");
      box.setAttribute("title", url);
      /* make the <a> Mermaid wrapped it in a real link too, so right-click → copy link works */
      const anchor = box.querySelector("a") || box.closest("a");
      if (anchor && !anchor.getAttribute("href")) anchor.setAttribute("href", url);
      const go = (event) => { event.preventDefault(); event.stopPropagation(); open(url); };
      box.addEventListener("click", go);
      box.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") go(event); });
    }
  }
  /* Mermaid writes width="100%" and a viewBox, so the browser scales the drawing to the box no
     matter what the CSS says. At 1:1 the drawing is given its own pixel size back, which is what
     makes the labels legible. */
  if (${zoom === "actual" ? "true" : "false"}) {
    const picture = out.querySelector("svg");
    const box = picture && picture.viewBox && picture.viewBox.baseVal;
    if (picture && box && box.width > 0) {
      picture.setAttribute("width", String(Math.ceil(box.width)));
      picture.setAttribute("height", String(Math.ceil(box.height)));
      picture.style.maxWidth = "none";
      /* the drawing is centred in a canvas much wider than the frame, so the top-left corner of
         the file is often empty. Open on the first layer instead of on white space. */
      /* the reader's first job is "where does this start?" — so the frame opens on the entry
         layer when the diagram has one, and on the topmost layer when it does not */
      const clusters = [...out.querySelectorAll(".cluster")];
      const firstMark = clusters.find((one) => /entry point/i.test(one.textContent || "")) || clusters[0] || out.querySelector("g.node");
      if (firstMark) requestAnimationFrame(() => firstMark.scrollIntoView({ block: "start", inline: "start" }));
    }
  }
} catch (error) {
  fail("Mermaid refused this diagram — " + ((error && error.message) || error) + ". The Mermaid tab has the text; the linter above says what it dislikes.");
}
</script></body></html>`;
}
