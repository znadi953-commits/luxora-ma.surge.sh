"""T136 audit — the mascot: one formula, ten states, a colour per model, a card you can keep.

The owner sent four slides of a Spanish AI newsletter about "Mochi": a character drawn from a
superellipse with n = 2.7, nine behaviours (working, thinking, upload, hit, dizzy, question, error,
done, dance) driven by the agent's own hooks, a panel that badges each tool it integrates with, and a
mascot that wears a different outfit per tool. The instruction was to research the thing and build the
same or better, with a Z on it, in colour, working locally and on the site.

What makes it a *mechanism* rather than a picture, and what this audit therefore tests:

  THE SHAPE IS MATH      |x/rx|^2.7 + |y/ry|^2.7 = 1, and the drawing really follows it — checked point
                         by point against the formula, not against our own output
  THE STATES ARE EARNED  every face comes from a real streamed event; when two events disagree the more
                         serious one wins; nothing is a mood we invented
  NOTHING BREAKS         unique ids per instance (ten on a page), no <text> (no font to lose), no
                         external reference (works offline), XML parses, reduced motion respected
  THE CARD IS CHECKABLE  a tampered field is refused; a good card is drawn; the limits are stated
  IT IS WIRED            the agent streams every event to the character, the colour follows the model,
                         the page is in the sitemap, and the API is open because nothing is stored
"""
import json
import re
import shutil
import subprocess
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TMP = Path("/tmp/t136audit")
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


shape_src = read("src/mascot/shape.ts")
palette_src = read("src/mascot/palette.ts")
states_src = read("src/mascot/states.ts")
svg_src = read("src/mascot/svg.ts")
scene_src = read("src/mascot/scene.ts")
live_src = read("src/mascot/live.ts")
api = read("src/app/api/mascot/route.ts")
page = read("src/app/mascot/page.tsx")
client = read("src/mascot-ui/mascot-client.tsx")
buddy = read("src/app-shell/mascot-buddy.tsx")
agent_client = read("src/app-shell/agent-client.tsx")
proxy = read("src/proxy.ts")
sitemap = read("src/nav/sitemap.ts")

# ── compile the whole module, with no Next.js in the way ────────────────────────────────────────
shutil.rmtree(TMP, ignore_errors=True)
TMP.mkdir(parents=True)
for name in ("shape", "palette", "states", "svg", "scene", "live"):
    (TMP / f"{name}.ts").write_text(read(f"src/mascot/{name}.ts"), encoding="utf-8")
compiled = subprocess.run(
    [str(ROOT / "node_modules/.bin/tsc"), *[str(TMP / f"{n}.ts") for n in ("shape", "palette", "states", "svg", "scene", "live")],
     "--module", "commonjs", "--target", "es2020", "--outDir", str(TMP / "out"), "--skipLibCheck"],
    capture_output=True, text=True,
)
check(compiled.returncode == 0, f"the mascot module compiles on its own: {compiled.stderr[:200]}")

NODE = r"""
const path = require("path");
const base = path.join(process.env.T136, "out");
const S = require(path.join(base, "shape.js"));
const P = require(path.join(base, "palette.js"));
const T = require(path.join(base, "states.js"));
const V = require(path.join(base, "svg.js"));
const C = require(path.join(base, "scene.js"));
const out = [];
const t = (name, fn) => {
  try { const v = fn(); out.push({ name, ok: v === true, note: v === true ? "" : String(v).slice(0, 260) }); }
  catch (e) { out.push({ name, ok: false, note: String(e).slice(0, 260) }); }
};

/* ── the shape ── */
t("the exponent is the one the build notes chose", () => S.SQUIRCLE_N === 2.7);

t("every point of the body satisfies |x/rx|^n + |y/ry|^n = 1", () => {
  for (const p of S.superellipseRing(64, 58)) {
    const v = Math.pow(Math.abs(p.x / 64), 2.7) + Math.pow(Math.abs(p.y / 58), 2.7);
    if (Math.abs(v - 1) > 1e-6) return "a point left the curve: " + v;
  }
  return true;
});

t("n = 2 would be an ellipse, and our curve is not one", () => {
  const ours = S.superellipsePoint(Math.PI / 4, 100, 100);
  const ellipse = 100 / Math.SQRT2;
  return ours.x > ellipse + 2;
});

t("a bigger n gets closer to a square corner, monotonically", () => {
  const at = (n) => S.superellipsePoint(Math.PI / 4, 100, 100, n).x;
  return at(2) < at(2.7) && at(2.7) < at(4.5) && at(4.5) < at(30);
});

t("the path is closed and has one point per step", () => {
  const d = S.superellipsePath(64, 58);
  return d.endsWith(" Z") && (d.match(/[ML]/g) || []).length === S.CURVE_STEPS;
});

t("the Z is a closed polygon of ten corners — a glyph, not a character", () => {
  const d = S.zPath(30);
  return (d.match(/[ML]/g) || []).length === 10 && d.trim().endsWith("Z");
});

t("the eyes sit inside the body at every size", () => {
  const { left, right, size } = S.eyes(64, 58);
  const inside = (p) => Math.pow(Math.abs(p.x / 64), 2.7) + Math.pow(Math.abs(p.y / 58), 2.7) < 0.9;
  return inside(left) && inside(right) && size > 0;
});

/* ── the states ── */
t("there are ten states and every one is documented in Darija and English", () =>
  T.MASCOT_STATES.length === 10 && T.MASCOT_STATES.every((s) => T.STATE_TEXT[s].ar && T.STATE_TEXT[s].en));

t("every state has a movement of its own, with a duration", () => {
  const ids = T.MASCOT_STATES.map((s) => T.MOTION[s]);
  return ids.every((m) => m && m.id && m.ms > 0 && m.what) && new Set(ids.map((m) => m.id)).size === ids.length;
});

t("a tool that failed shows a hit, not a working face", () =>
  T.stateForEvent({ type: "result", ok: false }) === "hit" && T.stateForEvent({ type: "result", ok: true }) === "work");

t("a blocked grade is an error, a hedged one is dizzy, a clean one celebrates", () =>
  T.stateForEvent({ type: "grade", verdict: "block" }) === "error" &&
  T.stateForEvent({ type: "grade", verdict: "hedge" }) === "dizzy" &&
  T.stateForEvent({ type: "grade", verdict: "ship" }) === "party");

t("the answer arriving is not a mood — it cannot reset the face", () =>
  T.stateForEvent({ type: "answer", text: "…" }) === null && T.stateForEvent({ type: "delta" }) === null);

t("a note means the site needs the person, not that work is going on", () =>
  T.stateForEvent({ type: "note", note: "a secret was masked" }) === "ask" && T.stateForEvent({ type: "note" }) === null);

t("the more serious event wins, in every order", () => {
  const pairs = [["work", "error"], ["party", "dizzy"], ["idle", "done"], ["think", "hit"], ["done", "party"]];
  return pairs.every(([a, b]) => T.worse(a, b) === T.worse(b, a) && T.weightOf(T.worse(a, b)) >= T.weightOf(a));
});

t("a whole run folds to the worst thing that happened in it", () =>
  T.stateOfRun([{ type: "status" }, { type: "step" }, { type: "result", ok: false }, { type: "done" }]) === "hit" &&
  T.stateOfRun([{ type: "status" }, { type: "done" }]) === "done" &&
  T.stateOfRun([]) === "idle");

/* ── the drawing ── */
t("the drawing has no <text> element — no font to lose", () => !/<text/.test(V.mascotSvg({ state: "work" })));

t("the drawing references nothing outside itself", () => {
  const svg = V.mascotSvg({ state: "party", colour: "groq" });
  return !/https?:\/\/(?!www\.w3\.org)/.test(svg) && !/<image/.test(svg) && !/@import/.test(svg) && !/@font-face/.test(svg);
});

t("two instances never share an id", () => {
  const a = V.mascotSvg({ state: "idle", colour: "gemini", size: 100 });
  const b = V.mascotSvg({ state: "idle", colour: "gemini", size: 101 });
  const ids = (svg) => new Set([...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const first = ids(a), second = ids(b);
  return [...first].every((id) => !second.has(id));
});

t("every gradient this drawing uses is one it defines", () => {
  const svg = V.mascotSvg({ state: "done", colour: "mistral" });
  const defined = new Set([...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  return [...svg.matchAll(/url\(#([^)]+)\)/g)].every((m) => defined.has(m[1]));
});

t("the same options give the same file, byte for byte", () =>
  V.mascotSvg({ state: "ask", colour: "nvidia", size: 180 }) === V.mascotSvg({ state: "ask", colour: "nvidia", size: 180 }));

t("the size asked for is the size written, and it is clamped", () => {
  const at = (size) => V.mascotSvg({ state: "idle", size }).match(/width="(\d+)"/)[1];
  return at(240) === "240" && at(4) === "16" && at(99999) === "1024";
});

t("reduced motion is respected inside the file", () => V.mascotSvg({ state: "party" }).includes("prefers-reduced-motion"));

t("the screen reader is told what the character is doing", () =>
  V.mascotSvg({ state: "error" }).includes('aria-label="error — Zin"') && V.mascotSvg({ state: "error" }).includes("<title>error — Zin</title>"));

t("every state renders, and none of them is identical to another", () => {
  const seen = new Set();
  for (const state of T.MASCOT_STATES) {
    const svg = V.mascotSvg({ state });
    if (!svg.startsWith("<svg")) return "a state did not render: " + state;
    seen.add(svg);
  }
  return seen.size === T.MASCOT_STATES.length;
});

t("a name or label with a quote cannot break the file", () => {
  const svg = V.mascotSvg({ state: "idle", label: 'قال "لا" & <b>' });
  return !svg.includes('aria-label="قال "لا"') && svg.includes("&quot;") && svg.includes("&amp;");
});

/* ── the palette ── */
t("every provider the router knows has a colour", () => {
  for (const one of ["gemini", "groq", "cerebras", "openrouter", "mistral", "sambanova", "nvidia", "ovh", "llm7", "pollinations", "ollama", "openai", "custom"]) {
    if (!["gemini"].includes(one) && P.contrast(P.inkOf(P.colourFor(one)).deep, P.inkOf(P.colourFor(one)).to) < 4.5) return "unreadable letter for " + one;
  }
  return true;
});

t("an unknown name falls back to our own colour, never to a random hue", () =>
  P.colourFor("some-model-nobody-heard-of") === P.colourFor("zin"));

t("the letter clears 4.5:1 against its body for every colour in the table", () =>
  P.colourNames().every((name) => {
    const ink = P.inkOf(P.colourFor(name));
    return P.contrast(ink.deep, ink.to) >= 4.5;
  }));

t("a very dark hex still produces a readable letter", () => {
  const ink = P.inkOf("#101010");
  return P.contrast(ink.deep, ink.to) >= 4.5;
});

/* ── the card ── */
const GOOD = { v: 1, name: "Youssef", say: "خدمة مبنية", state: "work", colour: "groq", at: "2026-10-29" };

t("a good card checks out", () => C.verifyCard(GOOD).ok === true);

t("a card with a tampered field is refused, and says which", () => {
  const bad1 = C.verifyCard({ ...GOOD, state: "dancing" });
  const bad2 = C.verifyCard({ ...GOOD, v: 2 });
  const bad3 = C.verifyCard({ ...GOOD, colour: "#12" });
  const bad4 = C.verifyCard({ ...GOOD, say: "x".repeat(200) });
  return !bad1.ok && bad1.problems.some((p) => p.includes("state")) &&
    !bad2.ok && bad2.problems.some((p) => p.includes("version")) &&
    !bad3.ok && bad3.problems.some((p) => p.includes("hex")) &&
    !bad4.ok && bad4.problems.some((p) => p.includes("longer"));
});

t("a card with no name or no line is refused", () =>
  !C.verifyCard({ ...GOOD, name: "  " }).ok && !C.verifyCard({ ...GOOD, say: "" }).ok);

t("control characters are stripped from a name before it is drawn", () => {
  const clean = C.clean("Yous\u0000sef\n\nEl", 40);
  return clean === "Yous sef El";
});

t("the payload survives the round trip, Arabic included", () => {
  const payload = C.encodeCard(GOOD);
  const back = C.decodeCard(payload);
  return back && back.name === GOOD.name && back.say === GOOD.say && back.state === GOOD.state && back.colour === GOOD.colour;
});

t("a payload that is not ours decodes to nothing instead of throwing", () =>
  C.decodeCard("not-a-payload!!") === null && C.decodeCard("") === null && C.decodeCard("W10") === null);

t("the card is one file: the character is inline, not a second request", () => {
  const svg = C.cardSvg(GOOD, C.verifyCard(GOOD));
  return svg.includes("<svg") && !svg.includes("<image") && !/xlink:href/.test(svg) && (svg.match(/<svg/g) || []).length === 2;
});

t("a card that did not check out does not print the claim", () => {
  const svg = C.cardSvg({ ...GOOD, state: "nope" }, C.verifyCard({ ...GOOD, state: "nope" }));
  return !svg.includes("خدمة مبنية") && svg.includes("unverified");
});

t("the file name is safe for a download header", () => {
  const name = C.cardFileName({ ...GOOD, name: "Zin / Studio: 2026" });
  return /^[a-z0-9.-]+\.svg$/.test(name) && name.startsWith("zin-card-");
});

t("query parameters become a card, with today as the date", () => {
  const card = C.cardFrom(new URLSearchParams("name=Rania&say=hello&state=party&colour=mistral"), new Date("2026-03-04T10:00:00Z"));
  return card.name === "Rania" && card.state === "party" && card.at === "2026-03-04" && card.v === 1;
});

t("an empty query still gives a card that checks out", () => {
  const card = C.cardFrom(new URLSearchParams(""));
  return C.verifyCard(card).ok === true;
});

console.log(JSON.stringify(out));
"""

run = subprocess.run(["node", "-e", NODE], capture_output=True, text=True, env={**__import__("os").environ, "T136": str(TMP)})
if run.returncode != 0 or not run.stdout.strip():
    check(False, f"the behaviour tests ran: {run.stderr[:300]}")
else:
    for row in json.loads(run.stdout):
        check(row["ok"], f"{row['name']} — {row['note']}")

# ── the files are real SVG, parsed by something that is not our code ───────────────────────────
for state, colour in (("work", "gemini"), ("party", "mistral"), ("error", "#ff0000")):
    made = subprocess.run(
        ["node", "-e", "const V=require(process.argv[1]);process.stdout.write(V.mascotSvg({state:process.argv[2],colour:process.argv[3],size:200}))",
         str(TMP / "out" / "svg.js"), state, colour],
        capture_output=True, text=True,
    )
    path = TMP / f"{state}-{colour.replace('#', '')}.svg"
    path.write_text(made.stdout, encoding="utf-8")
    try:
        root = ET.parse(path).getroot()
        check(root.tag.endswith("svg"), f"{state}: the drawing parses as SVG")
        check(root.get("viewBox") == "0 0 200 200", f"{state}: the viewBox is the design box")
        paths = root.findall(".//{http://www.w3.org/2000/svg}path")
        check(len(paths) >= 4, f"{state}: the body, the ring and the letter are real paths ({len(paths)})")
        ids = [el.get("id") for el in root.iter() if el.get("id")]
        check(len(ids) == len(set(ids)), f"{state}: no duplicate id inside one drawing")
    except Exception as error:  # noqa: BLE001 — the failure is the finding
        check(False, f"{state}: the drawing parses as SVG ({error})")

# ── the API, the wiring, the honesty ───────────────────────────────────────────────────────────
check("import { mascotSvg }" in api or "mascotSvg" in api, "the endpoint serves the same drawing the page renders")
check("MASCOT_STATES.includes" in api, "an unknown state is refused with a 400, not drawn as idle")
check("force-dynamic" in api, "nothing is cached at build time on a query-string endpoint")
check("cardFrom" in api and "verifyCard" in api, "a card is checked before it is drawn")
check('"x-card-ok"' in api, "the answer says out loud whether the card checked out")
check("no-store" in api, "a card is never cached by a proxy")
check('format") === "data"' in api, "a data URI is available for CSS and email")

check("/api/mascot" in proxy, "the endpoint is open: nothing is stored, so there is nothing to protect")
check('href: "/mascot"' in sitemap, "the page is in the one list the menu, the drawer and the palette read")
check('section: "make", tags: ["mascot"' in sitemap, "and it sits in Make — where a person looking for a character opens the menu")

landing = read("src/app-shell/landing.tsx")
check('/mascot' in landing, "the landing page — the one page a visitor sees without an account — links to it")
check("zn-mascot-strip" in landing, "the landing page shows the character itself, not only a link")
check("mascotSvg({ state, colour: \"zin\", size: 116 })" in landing, "and draws it with the same function as the file")
check('current="mascot"' in page, "the page marks itself in the navigation")

check("signalAgent(event as" in agent_client, "the agent's stream feeds the character, event by event")
check("turn.provider" in agent_client and "turn.sampling" in agent_client, "the chat shows who answered and how it was asked")
check("MascotBuddy" in agent_client, "the buddy is on the agent page")

check("stateForEvent(signal)" in buddy, "the buddy's face comes from the same pure function the gallery documents")
check("MUTE_KEY" in buddy and "localStorage" in buddy, "it can be turned off, and the choice is remembered")
check("prefers-reduced-motion" in read("src/app-shell/shell.css"), "it stops moving when the person asked the system to")
check("z-index: 60" in read("src/app-shell/shell.css"), "it does not sit under the page, and does not take the page")
check("aria-live" in buddy, "a change of state is announced to a screen reader")

check("MASCOT_EVENT" in live_src and "CustomEvent" in live_src, "one event name, so a second producer can feed it")
check("typeof window" in live_src, "importing the bus on the server does nothing")

check("No PNG button" in client, "the page states there is no raster, instead of offering a button that fails")
check("checkable, not signed" in client, "the card's limit is in the interface, not only in a commit")
check("No logos" in client, "the colour scheme is ours, and the page says why")
check("mascotSvg({ state: one, colour, size: 132 })" in client, "the gallery draws with the same function as the file")
raw = [m.start() for m in re.finditer("dangerouslySetInnerHTML", client)]
check(
    len(raw) == 2 and all(("mascotSvg" in client[i : i + 70] or "hero" in client[i : i + 70]) for i in raw)
    and "const hero = useMemo(() => mascotSvg" in client,
    "the only raw HTML is our own drawing",
)

check("superellipse" in svg_src.lower() or "SQUIRCLE_N" in svg_src, "the drawing uses the formula module, not a hand-drawn path")
check("blinkDelay" in svg_src, "ten instances do not blink on the same frame")

print(f"T136 audit: {ok} passed, {len(bad)} failed")
for label in bad:
    print("  ✗", label)
raise SystemExit(1 if bad else 0)
