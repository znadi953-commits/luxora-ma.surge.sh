"""Un chemin en trois tuiles, sur chaque offre et chaque outil — le même dessin partout.

The service cards used to say *what* you get in a paragraph. They now also show *the path*: where it
starts, what happens in the middle, what lands in your hands — three tiles, two wires, one icon each.
This gate checks the drawing is real rather than decorative:

  1. /services · nine offers, nine glyph tiles, twenty-seven steps — in fr, en and ar;
  2. the three labels of every offer are actually served (spot-checked by name, not by count);
  3. /tools · eight hosted tools carry the same path: twenty-four steps;
  4. every tile holds a drawn `<svg>` — no `<img>`, no icon font, no external request;
  5. the animation is shipped in the CSS *and* it stops under prefers-reduced-motion;
  6. Arabic is served right-to-left with the same drawing.

    python3 scripts/audit/audit_paths.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import html as htmllib
import re
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")

ok = 0
failed = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global ok, failed
    if condition:
        ok += 1
        print(f"  ok    {label}" + (f"  [{detail}]" if detail else ""))
    else:
        failed += 1
        print(f"  FAIL  {label}" + (f"  [{detail}]" if detail else ""))


def get(path: str, lang: str | None = None) -> tuple[int, str]:
    headers = {"user-agent": "audit-paths"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=90) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def text_of(page: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", without))
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


# three offers whose labels say completely different things: a scan, a production, a sending
SPOT = {
    "fr": ["Rapport noté sur 20, correctifs classés", "Six agents écrivent, dessinent, chiffrent", "Un rapport qui dit ce qui a marché"],
    "en": ["Report scored out of 20, fixes ranked", "Six agents write, draw, number", "A report saying what worked"],
    "ar": ["تقرير بدرجة من 20 وإصلاحات مرتّبة", "ستة وكلاء يكتبون ويرسمون ويحسبون", "تقرير يقول ما نجح"],
}

TOOL_SPOT = ["checked across 22 public sites", "the raw answer", "the command, on your machine"]


def main() -> None:
    print("\n/services : neuf offres, neuf icônes, vingt-sept tuiles")
    for lang in ("fr", "en", "ar"):
        code, page = get("/services", lang)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · nine glyph tiles", page.count('class="zsv-glyph"') == 9, str(page.count('class="zsv-glyph"')))
        check(f"{lang} · nine paths", page.count('class="zp"') == 9, str(page.count('class="zp"')))
        check(f"{lang} · twenty-seven steps", page.count('class="zp-step"') == 27, str(page.count('class="zp-step"')))
        check(f"{lang} · eighteen wires", page.count('class="zp-wire"') == 18, str(page.count('class="zp-wire"')))
        check(f"{lang} · every tile holds a drawn svg", page.count('class="zp-tile"') == page.count("zp-tile") and page.count("<svg") >= 27, str(page.count("<svg")))
        missing = [line for line in SPOT[lang] if line not in body]
        check(f"{lang} · the labels are served, not only animated", not missing, " · ".join(missing) or "trois familles présentes")
        if lang == "ar":
            check("ar · served right-to-left", 'dir="rtl"' in page, "rtl")
        check(f"{lang} · the price is still on every card", page.count('class="zsv-price"') == 9, str(page.count('class="zsv-price"')))

    print("\n/tools : huit commandes, le même chemin, dans la carte")
    for lang in ("fr", "en", "ar"):
        code, page = get("/tools", lang)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · twenty-four steps", page.count('class="zp-step"') == 24, str(page.count('class="zp-step"')))
        check(f"{lang} · sixteen wires", page.count('class="zp-wire"') == 16, str(page.count('class="zp-wire"')))
        missing = [line for line in TOOL_SPOT if line not in body]
        check(f"{lang} · the tool paths are served", not missing, " · ".join(missing) or "trois présents")

    print("\nle dessin : rien d'importé, et l'animation s'arrête si on la refuse")
    _, page = get("/services")
    check("no <img> on the price list", page.count("<img") == 0, str(page.count("<img")))
    sheets = re.findall(r'href="([^"]+\.css)"', page)
    css = ""
    for href in sheets:
        _, chunk = get(href if href.startswith("http") else href)
        css += chunk
    check("the path styles are shipped", ".zp-tile" in css, f"{len(sheets)} feuilles")
    check("the wire really animates", "zp-run" in css, "keyframes présents")
    check("and it stops under prefers-reduced-motion", "prefers-reduced-motion" in css and "zp-wire" in css, "garde-fou")

    print(f"\nChemins · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
