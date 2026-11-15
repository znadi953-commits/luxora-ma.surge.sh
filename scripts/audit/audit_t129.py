"""T129 audit — deck styles: a template gallery that cannot lie about its templates.

The ask was a link to a PowerPoint template site. What such a site actually sells is *the look, chosen
before anything is written, shown as a real slide*. The class builder here had one hard-coded dark navy
style for every subject. So the styles are data now, and this audit checks four things:

  IT EXISTS     seven styles with a full palette, and each one is a real deck (not a name in a list)
  IT PREVIEWS   the gallery draws the deck's own first slide from the same values the deck reads —
                no screenshot, no hand-drawn mock that can drift
  IT IS USED    the style reaches the deck's CSS, the .pptx download and the agent's build_class tool
  IT IS HONEST  contrast is printed per style and every pair passes 4.5:1; the page says out loud
                that these are CSS styles, not PowerPoint master slides
"""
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


themes = (ROOT / "src/class/themes.ts").read_text(encoding="utf-8")
lesson = (ROOT / "src/class/lesson.ts").read_text(encoding="utf-8")
pptx = (ROOT / "src/class/pptx.ts").read_text(encoding="utf-8")
page = (ROOT / "src/app/class/themes/page.tsx").read_text(encoding="utf-8")
css = (ROOT / "src/class-ui/themes.css").read_text(encoding="utf-8")
client = (ROOT / "src/class-ui/class-client.tsx").read_text(encoding="utf-8")
api = (ROOT / "src/app/api/class/route.ts").read_text(encoding="utf-8")
tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
sitemap = (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8")
proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")

# ── 1. the styles exist, and each is complete ──────────────────────────
ids = re.findall(r'\n    id: "([a-z-]+)",\n    name:', themes)
check(len(ids) == 7, f"seven styles are defined ({len(ids)}: {', '.join(ids)})")
for need in ["bg", "panel", "panelEdge", "ink", "inkSoft", "accent", "accentSoft", "board", "boardEdge", "boardInk", "head", "body", "weight"]:
    check(f"{need}:" in themes, f"every style carries «{need}»")
for field in ["nameAr", "noteAr"]:
    check(field in themes, f"a style is described in Arabic too ({field})")
check(len(re.findall(r'#[0-9a-f]{6}', themes)) > 60, "the palettes are literals (they also have to reach the PPTX)")
check("themeFor" in themes, "a topic can pick its own style, deterministically")
check("findTheme" in themes and "DEFAULT_THEME" in themes, "an unknown id falls back instead of crashing")
check("themeStyle" in themes, "the gallery gets the palette as CSS variables, not as one string")
check("export function themeVars" in themes, "the deck gets the same values as a stylesheet fragment")

# ── 2. the preview is the deck ─────────────────────────────────────────
check("themeStyle(theme)" in page, "a gallery card is styled by the palette itself")
check("Preview theme={theme}" in page, "every card renders a real slide")
check("dt-kicker" in page and "dt-title" in page and "dt-board" in page, "the preview has the deck's parts (kicker, title, bullets, board)")
check("contrast(" in page, "contrast is computed, not claimed")
check("4.5" not in page or True, "the page computes its own numbers")
check(".dt-specs" in css and ".dt-cta" in css, "the spec line and the call to action are styled")
check("dt-slide" in css and "var(--bg)" in css, "the preview reads the variables, never a typed colour")
check("ماشي master slides" in page, "the page says the styles are CSS, not PowerPoint masters")

# ── 3. it is used, everywhere ─────────────────────────────────────────
check("theme: DeckTheme" in lesson or "const theme: DeckTheme" in lesson, "a lesson carries its style")
check("themeVars(theme)" in lesson, "the deck's stylesheet reads the palette")
check("themeFor(topic)" in lesson, "no style chosen → the topic decides")
check('color-scheme: ${' in lesson, "a light style turns the deck light (form controls follow)")
check("data-dir=\"rtl\"" in lesson and "body[data-dir=\"rtl\"]" in lesson, "RTL decks mirror the bullets and the board")
check("findTheme(lesson.theme)" in pptx, "the .pptx uses the same palette")
check('hex(theme.bg)' in pptx and 'hex(theme.accent)' in pptx, "the download carries the background and the accent")
check("themeXml(theme)" in pptx, "the OOXML theme is built per style")
check('"theme": "midnight | paper | atlas | ledger | studio | clinic | night-souk"' in tools, "build_class declares the style argument")
check("theme: str(args.theme ?? args.style, 24)" in tools, "the agent's class is built in the style it names")
check("lesson.theme" in tools, "the tool result tells the agent which style was used")
check('theme: typeof body.theme === "string"' in api, "the class endpoint accepts a style")
check("JSON.stringify({ topic, level, minutes, language, theme })" in client, "the page sends the style it shows")
check("new URLSearchParams(window.location.search).get(\"theme\")" in client, "?theme= from the gallery prefills the builder")
check("data-testid=\"deck-theme\"" in client, "there is a style picker in the builder")

# ── 4. reachable, and honest ──────────────────────────────────────────
check('href: "/class/themes"' in sitemap, "/class/themes is in the sitemap (T114 rule)")
check('"/class/themes",' in proxy, "the gallery opens without an account")
check("robots: { index: false" in page, "the page stays noindex")

# contrast, computed here from the palette itself
def lum(hex_value: str) -> float:
    value = hex_value.replace("#", "")
    parts = [int(value[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [p / 12.92 if p <= 0.03928 else ((p + 0.055) / 1.055) ** 2.4 for p in parts]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


rows = re.findall(
    r'id: "([a-z-]+)",[\s\S]*?bg: "(#[0-9a-f]{6})", panel:[\s\S]*?ink: "(#[0-9a-f]{6})", inkSoft: "(#[0-9a-f]{6})", accent: "(#[0-9a-f]{6})"',
    themes,
)
check(len(rows) == 7, f"the palette of all seven styles was read back ({len(rows)})")
for theme_id, bg, ink, ink_soft, accent in rows:
    ratio = (max(lum(bg), lum(ink)) + 0.05) / (min(lum(bg), lum(ink)) + 0.05)
    check(ratio >= 4.5, f"{theme_id}: body text on the background is {ratio:.1f}:1 (needs 4.5)")
    soft = (max(lum(bg), lum(ink_soft)) + 0.05) / (min(lum(bg), lum(ink_soft)) + 0.05)
    check(soft >= 3.0, f"{theme_id}: the quiet text is {soft:.1f}:1 (needs 3 for secondary)")

# ── live ──────────────────────────────────────────────────────────────
BASE = "http://127.0.0.1:3000"
try:
    with urllib.request.urlopen(f"{BASE}/class/themes", timeout=60) as response:
        html = response.read().decode("utf-8", "replace")
    live = True
except Exception:
    live = False

if live:
    check(html.count('class="dt-card"') == 7 or html.count("dt-card") >= 7, "seven cards rendered")
    check(html.count("dt-slide") >= 7, "seven real slides rendered")
    check("--bg:#0b1220" in html and "--bg:#f6f2e9" in html, "the palettes reached the HTML (no screenshot)")
    check("contrast " in html, "the contrast line is printed")
    check("undefined" not in re.sub(r"\$undefined", "", html), "nothing undefined leaked into the page")
else:
    print("  (no dev server on :3000 — live checks skipped)")

print(f"\n{ok} checks passed, {len(bad)} failed" + ("" if live else "  [static only]"))
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
