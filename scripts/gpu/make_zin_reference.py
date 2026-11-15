"""Our mascot as a Wan-Animate reference image.

Wan Animate's LoadImage node wants the *target character*: one character, centred, on a plain
background, square or 4:3. The mascot API gives us a clean SVG, so the reference is drawn from the
same code the site uses — no screenshot, no drift between the site and the film.

    python3 make_zin_reference.py           # -> comfyui/zin-reference.png (1024x1024)

Multiples of 16 matter for the sampling side; 1024 is fine for the reference and lets the output
be 832x480 or 640x640 without resampling artefacts.
"""
from __future__ import annotations

import io
import pathlib
import urllib.request

import cairosvg
from PIL import Image, ImageDraw, ImageFilter

SIZE = 1024
API = "https://luxora-studio-blush.vercel.app/api/mascot?state={state}&colour={colour}&size=420"
OUT = pathlib.Path(__file__).with_name("comfyui") / "zin-reference.png"


def svg_for(state: str, colour: str) -> bytes:
    with urllib.request.urlopen(API.format(state=state, colour=colour), timeout=60) as response:
        return response.read()


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    background = Image.new("RGB", (SIZE, SIZE), (18, 22, 30))
    # a soft pool of light so the character has an edge to sit on
    glow = Image.new("L", (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(glow)
    draw.ellipse([SIZE * 0.18, SIZE * 0.16, SIZE * 0.82, SIZE * 0.80], fill=90)
    background = Image.composite(Image.new("RGB", (SIZE, SIZE), (30, 40, 56)), background, glow.filter(ImageFilter.GaussianBlur(80)))

    art = Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg_for("idle", "zin"), output_width=int(SIZE * 0.62)))).convert("RGBA")
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).ellipse(
        [SIZE / 2 - 150, SIZE * 0.74, SIZE / 2 + 150, SIZE * 0.74 + 54], fill=(0, 0, 0, 140)
    )
    shadow = shadow.filter(ImageFilter.GaussianBlur(26))
    background.paste(shadow, (0, 0), shadow)
    background.paste(art, ((SIZE - art.width) // 2, int(SIZE * 0.50) - art.height // 2), art)

    background.save(OUT, optimize=True)
    print(f"{OUT.name} · {SIZE}x{SIZE} · {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
