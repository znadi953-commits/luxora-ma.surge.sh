#!/usr/bin/env python3
"""Builds the Films page data from Lemo-Opuscar (https://github.com/lemomo-ai/lemo-opuscar,
code and docs MIT, demo films and stills CC BY 4.0 — credit LemoLab):

    git clone --depth 1 https://github.com/lemomo-ai/lemo-opuscar.git /tmp/lemo
    python3 scripts/gen-film-styles.py /tmp/lemo

Writes, under public/films/:
  library.json         the 59 library styles (name, category, demo film, uses, the look in one line)
  opuscar98.json       the 98 OPUSCAR 98 styles (one per Best Picture winner) with their style prompts
  styles/<slug>.txt    each library style's STYLE.md, without the parts that only make sense in the
                       original toolkit (sound mixing, its engine files, sourcing real footage)
  frames/<slug>.webp   one still per library style (from docs/frames)
  o98/<NN>.webp        one still per OPUSCAR 98 style (from the gallery site)

Needs Pillow; the OPUSCAR 98 stills are downloaded from lemomo-ai.github.io.
"""

import io
import json
import os
import re
import sys
import urllib.request

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public", "films")
PAGES = "https://lemomo-ai.github.io/lemo-opuscar"

# Sections of STYLE.md kept for a film drawn in one HTML page. The others are about the
# original toolkit: its sound mix (our recorder captures the picture), its engine files, its
# pitfalls, and where real footage, sources and facts come from.
DROP = re.compile(
    r"^(sound|engine|pitfalls?|footage|facts|material$|material:|materials, sources|sources|formats|package parts)",
    re.I,
)


def condense(text: str) -> tuple[str, list[str]]:
    """STYLE.md without the dropped sections and the trailing link to DEMO.md."""
    text = text.replace("\r\n", "\n")
    text = re.split(r"\n---\n\s*\nHow our demo was made", text)[0]
    parts = re.split(r"(?m)^(?=## )", text)
    kept, headings = [parts[0].rstrip()], []
    for part in parts[1:]:
        heading = part.splitlines()[0][3:].strip()
        name = re.sub(r"^\d+\.\s*", "", heading)
        if DROP.match(name):
            continue
        headings.append(name)
        kept.append(part.rstrip())
    out = "\n\n".join(kept).strip() + "\n"
    out = re.sub(r"\[([^\]]+)\]\((?:DEMO\.md|demo/[^)]*|\.\./[^)]*)\)", r"\1", out)
    return out, headings


def look_line(text: str) -> str:
    for line in text.splitlines():
        if line.startswith("> ") and not line.startswith("> References"):
            return re.sub(r"\*\*?([^*]+)\*\*?", r"\1", line[2:].strip())
    return ""


def webp(data: bytes, path: str, width: int) -> int:
    image = Image.open(io.BytesIO(data)).convert("RGB")
    if image.width > width:
        image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
    image.save(path, "WEBP", quality=74, method=6)
    return os.path.getsize(path)


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "zin-films-builder"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("usage: python3 scripts/gen-film-styles.py <path/to/lemo-opuscar>")
    lemo = sys.argv[1]
    for sub in ("styles", "frames", "o98"):
        os.makedirs(os.path.join(OUT, sub), exist_ok=True)

    catalog = json.load(open(os.path.join(lemo, "styleboard", "catalog.json"), encoding="utf-8"))
    library, total_text, total_img = [], 0, 0
    for entry in catalog:
        slug = entry["slug"]
        style_md = open(os.path.join(lemo, "styles", slug, "STYLE.md"), encoding="utf-8").read()
        meta = json.load(open(os.path.join(lemo, "styles", slug, "style.json"), encoding="utf-8"))
        text, headings = condense(style_md)
        with open(os.path.join(OUT, "styles", slug + ".txt"), "w", encoding="utf-8") as handle:
            handle.write(text)
        total_text += len(text.encode())
        total_img += webp(open(os.path.join(lemo, "docs", "frames", slug + ".jpg"), "rb").read(), os.path.join(OUT, "frames", slug + ".webp"), 640)
        library.append(
            {
                "slug": slug,
                "num": entry.get("num", ""),
                "name": entry["en"],
                "category": entry["cat_en"],
                "film": entry.get("film", ""),
                "line": entry.get("line", ""),
                "uses": entry.get("uses", []),
                "dur": round(float(entry.get("dur") or meta.get("dur") or 0), 1),
                "look": look_line(style_md),
                "real": 1 if entry["cat_en"] in ("Edit & Documentary", "Evidence Films") else 0,
            }
        )
        print(f"{slug:22} {len(text):6} chars  kept: {', '.join(headings)}")

    o98 = json.load(open(os.path.join(lemo, "styleboard", "opuscar98_styles.json"), encoding="utf-8"))
    styles = []
    for film in o98["films"]:
        number = int(film["no"])
        path = os.path.join(OUT, "o98", f"{number:02d}.webp")
        if not os.path.exists(path):
            total_img += webp(fetch(f"{PAGES}/img/opuscar98/{number:02d}.jpg"), path, 640)
        else:
            total_img += os.path.getsize(path)
        dim = film.get("dim", "")
        tone = dim.split("·", 1)[1].strip() if "·" in dim else ("B&W" if "B&W" in dim else "")
        styles.append(
            {
                "no": number,
                "year": film["year"],
                "title": film["title"],
                "chapter": film["chapter"],
                "style": film["style_en"],
                "render": film.get("render", ""),
                "tone": tone,
                "blend": film.get("blend_en", []),
                "desc": film.get("desc_en", ""),
                "prompt": film["prompt_en"],
                "t0": round(float(film["t0"]), 2),
                "dur": round(float(film["dur"]), 2),
            }
        )
    chapters = [{"id": c["id"], "name": c["en"], "years": c["years"]} for c in o98["chapters"]]

    json.dump(library, open(os.path.join(OUT, "library.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    json.dump(
        {"film": f"{PAGES}/films/opuscar98.mp4", "chapters": chapters, "styles": styles},
        open(os.path.join(OUT, "opuscar98.json"), "w", encoding="utf-8"),
        ensure_ascii=False,
        separators=(",", ":"),
    )
    print(f"\n{len(library)} library styles ({total_text // 1024} KB of style text), {len(styles)} OPUSCAR 98 styles, {total_img // 1024} KB of stills → public/films/")


if __name__ == "__main__":
    main()
