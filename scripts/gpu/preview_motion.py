"""A motion test for the mascot — rendered on the CPU, no GPU, no AI video model.

Why this exists: the Wan / LTX route needs a rented card (see reports/t145-wan-animate.html).
That does not mean we cannot see the character move. The mascot's art already lives in our own
SVG API, so the body, the face and the orbit ring can be lifted out of the SVG, split into
layers, and animated by hand at 30 fps: breathing, blinking, anticipation, a jump with squash and
stretch, a hop or two, a head tilt. Everything below is timeline maths on top of the real artwork,
so what you see is exactly the character the site ships.

This is NOT generated video. When a GPU turns up, one of these shots gets replaced by a real
Wan render and the rest of the pipeline (make_film.py) does not change.

    python3 preview_motion.py                      # -> film/zin-motion-test.mp4
    python3 preview_motion.py --width 1280 --seconds 8
"""
from __future__ import annotations

import argparse
import io
import math
import pathlib
import re
import subprocess
import urllib.request
import wave

import cairosvg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

API = "https://luxora-studio-blush.vercel.app/api/mascot?state={state}&colour=zin&size=512"
HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "film" / "zin-motion-test.mp4"   # not out/: that folder is wiped between sessions
CACHE = HERE / ".motion-cache"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
LIME = (163, 230, 53)
ART_PX = 900  # source render size of the character


# ---------------------------------------------------------------- the artwork

def svg_text(state: str) -> str:
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"{state}.svg"
    if not path.exists():
        with urllib.request.urlopen(API.format(state=state), timeout=60) as response:
            path.write_bytes(response.read())
    return path.read_text()


def split_layers(state: str) -> tuple[str, str, str]:
    """Return (art, ring, head) SVG documents.

    `art` is everything that is the character — body, face, eyes — with the orbit ring, the glow
    and the contact shadow taken out, because each of those moves independently in the animation.
    """
    svg = svg_text(state)
    head = svg[: svg.index("</style>") + len("</style>")] + "\n"
    head = head.replace(f'.{state}', ".m")  # never relied on; kept harmless
    # the orbit ring is stroked only; the body also carries stroke="#50711a" (a rim light),
    # so the match has to insist on fill="none" or it eats the character itself
    rings = re.findall(r'<path[^>]*fill="none"[^>]*stroke="#50711a"[^>]*/>', svg)
    art = svg
    for tag in rings:
        art = art.replace(tag, "")
    art = re.sub(r'<ellipse[^>]*url\(#[\w-]+-glow\)[^>]*/>', "", art)
    art = re.sub(r'<ellipse cx="100" cy="174"[^>]*/>', "", art)
    ring = head + "\n".join(t.replace('stroke="#50711a"', 'stroke="#a3e635"') for t in rings) + "\n</svg>"
    return art, ring, head


def render(svg: str, width: int = ART_PX, crop: bool = True) -> Image.Image:
    png = cairosvg.svg2png(bytestring=svg.encode(), output_width=width, output_height=width)
    img = Image.open(io.BytesIO(png)).convert("RGBA")
    if crop:
        box = img.getchannel("A").getbbox()
        if box:
            img = img.crop(box)
    return img


def closed_eyes(svg: str) -> str:
    """Same art with the eyes shut: keep the dark lids, drop the specular dot, flatten ry."""
    def shut(match: re.Match[str]) -> str:
        group = match.group(0)
        dark = re.search(r'<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)" fill="#141a22"/>', group)
        if not dark:
            return group
        cx, cy, rx, ry = dark.groups()
        lid = f'<ellipse cx="{cx}" cy="{float(cy) + float(ry) * 0.42:.2f}" rx="{rx}" ry="{float(ry) * 0.16:.2f}" fill="#141a22"/>'
        return re.sub(r'<ellipse[^>]*/>', "", group).replace("</g>", lid + "</g>")

    return re.sub(r'<g class="eye".*?</g>', shut, svg, flags=re.S)


# ---------------------------------------------------------------- the timeline

def ease(t: float) -> float:
    return t * t * (3 - 2 * t)


def seg(t: float, a: float, b: float) -> float:
    return max(0.0, min(1.0, (t - a) / (b - a)))


def timeline(t: float) -> dict:
    """Everything the frame needs, as a function of time in seconds.

    0.0–2.0  settle, breathe, blink
    2.0–2.7  anticipation squash
    2.7–3.6  jump, party art at the apex, land
    3.6–5.2  two hops
    5.2–6.4  head tilt, think art
    6.4–8.0  back to idle
    """
    breathe = math.sin(t * 2 * math.pi / 3.8)
    dy, sx, sy, rot = 0.0, 1.0, 1.0, 0.0
    state, ring_speed, ring_tilt = "idle", 42.0, 0.0
    confetti = 0.0

    # anticipation and jump
    squat = seg(t, 2.0, 2.55) * (1 - seg(t, 2.55, 2.75))
    dy += squat * 26
    sx += squat * 0.10
    sy -= squat * 0.12

    if 2.75 <= t < 3.6:
        p = (t - 2.75) / 0.85
        air = math.sin(min(1.0, p / 0.78) * math.pi)
        dy -= air * 150
        stretch = min(1.0, air * 1.6)
        sy += stretch * 0.16
        sx -= stretch * 0.10
        ring_speed = 42 + air * 260
        confetti = air
        state = "party" if p > 0.35 else "idle"
    if 3.6 <= t < 3.95:  # landing squash
        p = 1 - seg(t, 3.6, 3.95)
        sy -= p * 0.18
        sx += p * 0.14

    # two hops
    for start, height in ((3.95, 62.0), (4.65, 44.0)):
        if start <= t < start + 0.5:
            p = (t - start) / 0.5
            air = math.sin(p * math.pi)
            dy -= air * height
            sy += air * 0.09
            sx -= air * 0.05
            state = "party"
    if 3.6 <= t < 5.2:
        state = "party"

    # head tilt / thinking
    if 5.2 <= t < 6.5:
        k = ease(seg(t, 5.2, 5.6)) * (1 - ease(seg(t, 6.1, 6.5)))
        rot -= 9 * k
        dy -= 6 * k
        state = "think"
        ring_speed = 22

    # a dash off the right edge and back in from the left, so the test has real translation in it
    dx, dash = 0.0, 0.0
    if 6.5 <= t < 8.3:
        if t < 7.05:
            p_ = seg(t, 6.5, 7.05) ** 2
            dx, dash = p_ * 900, p_
        elif t < 7.25:
            dx, dash = 900.0, 0.0
        elif t < 7.9:
            p_ = 1 - seg(t, 7.25, 7.9) ** 1.6
            dx, dash = -820 * p_, p_
        else:
            p_ = 1 - ease(seg(t, 7.9, 8.3))
            dx, dash = -820 * 0.0 + 0.0 * p_, 0.0
        if dash > 0.02:
            dx_scale = 1 + dash * 0.18
            sx *= dx_scale
            sy *= 1 - dash * 0.10
            dy -= dash * 18
            state = "party"

    # the character's own breathing, scaled down when it is airborne
    bob = breathe * (5.0 if state != "party" else 3.0)
    dy += bob
    sy += breathe * 0.016
    sx -= breathe * 0.012

    blink = 0.0
    for b in (1.25, 4.35, 7.1):
        blink = max(blink, math.exp(-(((t - b) / 0.07) ** 2)))

    return dict(dy=dy, sx=sx, sy=sy, rot=rot, state=state, ring=t * ring_speed, dx=dx, dash=dash,
                ring_tilt=ring_tilt, blink=blink, confetti=confetti, breathe=breathe)


# ---------------------------------------------------------------- drawing

def background(size: tuple[int, int]) -> Image.Image:
    w, h = size
    top, bottom = np.array([13, 19, 26]), np.array([5, 7, 10])
    ramp = np.linspace(0, 1, h)[:, None, None]
    arr = (top * (1 - ramp) + bottom * ramp).astype(np.uint8)
    img = Image.fromarray(np.repeat(arr, w, axis=1), "RGB")

    glow = Image.new("L", (w, h), 0)
    ImageDraw.Draw(glow).ellipse([w * 0.5 - 360, h * 0.50 - 300, w * 0.5 + 360, h * 0.50 + 300], fill=105)
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.composite(Image.new("RGB", (w, h), (34, 52, 18)), img, glow.point(lambda v: int(v * 0.85)))
    return img


def tinted(img: Image.Image, colour: tuple[int, int, int], strength: float) -> Image.Image:
    layer = Image.new("RGBA", img.size, colour + (255,))
    layer.putalpha(img.getchannel("A").point(lambda v: int(v * strength)))
    return layer


def sparkle(draw: ImageDraw.ImageDraw, t: float, size: tuple[int, int], amount: float) -> None:
    """Tiny dust motes so the empty space is not dead."""
    if amount <= 0:
        return
    w, h = size
    for i in range(26):
        seed = i * 12.9898
        x = (math.sin(seed) * 0.5 + 0.5) * w
        phase = (t * 0.55 + i * 0.137) % 1.0
        y = h - phase * h
        r = 1.2 + (i % 3) * 0.7
        a = int(amount * 190 * math.sin(phase * math.pi))
        draw.ellipse([x - r, y - r, x + r, y + r], fill=(163, 230, 53, max(0, a)))


def frame_art(layers: dict, t: float, size: tuple[int, int]) -> Image.Image:
    w, h = size
    m = timeline(t)
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    cx, ground = w * 0.5 + m["dx"], h * 0.825

    art_a = layers[m["state"]]["art"]
    art_b = layers[m["state"]]["closed"]
    art = Image.blend(art_a, art_b, m["blink"]) if m["blink"] > 0.01 else art_a

    # the character keeps one screen height whatever the state, then squash & stretch on top
    base_h = h * 0.545
    k = base_h / art.height
    art = art.resize((max(1, int(art.width * k * m["sx"])), max(1, int(art.height * k * m["sy"]))), Image.LANCZOS)
    if abs(m["rot"]) > 0.2:
        art = art.rotate(m["rot"], resample=Image.BICUBIC, expand=True)
    aw, ah = art.size

    # contact shadow: flatter and softer the higher the character is
    lift = max(0.0, -m["dy"]) / 220.0
    sw, sh = int(aw * (0.78 - lift * 0.34)), max(8, int(ah * 0.05 * (1 - lift * 0.45)))
    pad = 60
    shadow = Image.new("L", (sw + pad * 2, sh + pad * 2), 0)
    ImageDraw.Draw(shadow).ellipse([pad, pad, sw + pad, sh + pad], fill=int(165 * (1 - lift * 0.65)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(16))
    canvas.paste(Image.new("RGBA", shadow.size, (0, 0, 0, 255)),
                 (int(cx - shadow.width / 2), int(ground - shadow.height * 0.62)), shadow)

    # orbit ring: turning in place reads as a squash on its own
    ring = layers[m["state"]]["ring"].copy()
    rw = int(aw * 1.42)
    ring = ring.resize((rw, max(1, int(ring.height * rw / ring.width))), Image.LANCZOS)
    turn = math.cos(math.radians(m["ring"] * 0.5))
    ring = ring.resize((ring.width, max(6, int(ring.height * (0.74 + 0.26 * abs(turn))))), Image.LANCZOS)
    ring = ring.rotate(m["rot"] * 0.35, resample=Image.BICUBIC, expand=True)
    ring = tinted(ring, LIME, 0.45)
    canvas.alpha_composite(ring, (int(cx - ring.width / 2), int(ground - ring.height * 0.42)))

    canvas.alpha_composite(art, (int(cx - aw / 2), int(ground + m["dy"] - ah)))

    if m["dash"] > 0.05:
        streaks = Image.new("RGBA", size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(streaks)
        for i in range(7):
            y = h * (0.34 + i * 0.055)
            length = (60 + 30 * i % 90) * m["dash"]
            x0 = cx - aw * 0.9 - length
            draw.line([x0, y, x0 + length, y], fill=(163, 230, 53, int(150 * m["dash"] * (0.4 + 0.1 * i))),
                      width=max(1, int(h * 0.004)))
        canvas.alpha_composite(streaks)

    if m["confetti"] > 0.05:
        conf = Image.new("RGBA", size, (0, 0, 0, 0))
        sparkle(ImageDraw.Draw(conf), t * 2.1, size, m["confetti"])
        canvas.alpha_composite(conf)
    return canvas


# ---------------------------------------------------------------- audio

def write_bed(path: pathlib.Path, seconds: float, rate: int = 44100) -> None:
    """A quiet pad plus a soft thump on every hop — enough so the clip does not feel dead."""
    n = int(seconds * rate)
    t = np.arange(n) / rate
    pad = np.zeros(n)
    for freq, amp in ((98.0, 0.30), (146.83, 0.24), (220.0, 0.17), (293.66, 0.10)):
        lfo = 0.72 + 0.28 * np.sin(2 * math.pi * 0.13 * t + freq)
        pad += amp * np.sin(2 * math.pi * freq * t) * lfo
    pad *= np.minimum(1.0, t / 0.7) * np.minimum(1.0, (seconds - t) / 0.9)

    thump = np.zeros(n)
    for start in (2.75, 3.6, 3.95, 4.65, 5.15, 6.5, 7.9):
        i0 = int(start * rate)
        length = int(0.22 * rate)
        if i0 + length >= n:
            continue
        tt = np.arange(length) / rate
        env = np.exp(-tt * 22) * 0.5
        sweep = np.sin(2 * math.pi * (150 - 90 * tt / 0.22) * tt)
        thump[i0:i0 + length] += env * sweep

    mix = pad * 0.5 + thump * 0.55
    mix = np.tanh(mix * 1.1)
    data = (mix / max(1e-9, np.abs(mix).max()) * 0.82 * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as fh:
        fh.setnchannels(1)
        fh.setsampwidth(2)
        fh.setframerate(rate)
        fh.writeframes(data.tobytes())


# ---------------------------------------------------------------- main

def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--width", type=int, default=1280)
    ap.add_argument("--seconds", type=float, default=9.4)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--out", type=pathlib.Path, default=OUT)
    args = ap.parse_args()

    height = int(args.width * 9 / 16) // 2 * 2
    size = (args.width, height)

    layers = {}
    for state in ("idle", "party", "think"):
        art_svg, ring_svg, _ = split_layers(state)
        layers[state] = {
            "art": render(art_svg),
            "closed": render(closed_eyes(art_svg)),
            "ring": render(ring_svg),
        }
    print(f"artwork ready · states {', '.join(layers)}")

    bg = background(size).convert("RGBA")
    title_font = ImageFont.truetype(FONT_BOLD, int(height * 0.062))
    sub_font = ImageFont.truetype(FONT, int(height * 0.026))
    mono_font = ImageFont.truetype(FONT_MONO, int(height * 0.022))

    frames_dir = pathlib.Path("/tmp/motion-frames")
    frames_dir.mkdir(exist_ok=True)
    for old in frames_dir.glob("f*.png"):
        old.unlink()

    total = int(args.seconds * args.fps)
    for i in range(total):
        t = i / args.fps
        frame = bg.copy()
        frame.alpha_composite(frame_art(layers, t, size))
        draw = ImageDraw.Draw(frame, "RGBA")

        fade = ease(seg(t, args.seconds - 1.3, args.seconds - 0.2))
        if fade > 0:
            x, y = int(width_pad := args.width * 0.055), int(height * 0.80)
            draw.text((x, y), "ZIN", font=title_font, fill=(255, 255, 255, int(240 * fade)))
            draw.text((x + 3, y + title_font.size + 8),
                      "motion test · drawn on the CPU, no GPU", font=sub_font,
                      fill=(147, 160, 177, int(225 * fade)))
        m = timeline(t)
        draw.text((args.width * 0.945 - 90, height * 0.075), f"state {m['state']}",
                  font=mono_font, fill=(110, 125, 140, 190))
        draw.text((args.width * 0.945 - 90, height * 0.075 + mono_font.size + 4),
                  f"{t:05.2f}s", font=mono_font, fill=(110, 125, 140, 120))

        frame.convert("RGB").save(frames_dir / f"f{i:04d}.png")

    bed = pathlib.Path("/tmp/motion-bed.wav")
    write_bed(bed, args.seconds)
    print(f"frames {total} · encoding")

    import imageio_ffmpeg

    ff = imageio_ffmpeg.get_ffmpeg_exe()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [ff, "-y", "-framerate", str(args.fps), "-i", str(frames_dir / "f%04d.png"),
         "-i", str(bed), "-c:v", "libx264", "-preset", "slow", "-crf", "20",
         "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart",
         "-shortest", str(args.out)],
        check=True, capture_output=True,
    )
    mb = args.out.stat().st_size / 1e6
    print(f"{args.out.name} · {args.seconds:.1f}s · {size[0]}x{size[1]} · {args.fps} fps · {mb:.2f} MB")


if __name__ == "__main__":
    main()
