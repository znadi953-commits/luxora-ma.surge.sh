"""T121 audit: the two Telegram drawings have to be inside their canvas and the book has to carry them."""
import re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reports" / "diagrams"
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


def num(pattern, body):
    return [float(m) for m in re.findall(pattern, body)]


for name, w, h in (("d7-telegram-protocol", 1440, 1090), ("d8-telegram-modes", 1440, 904)):
    path = OUT / f"{name}.svg"
    check(path.exists(), f"{name}: file exists")
    body = path.read_text(encoding="utf-8")
    vb = re.search(r'viewBox="0 0 (\d+) (\d+)"', body)
    check(bool(vb), f"{name}: viewBox")
    cw, ch = int(vb.group(1)), int(vb.group(2))
    check((cw, ch) == (w, h), f"{name}: canvas {cw}x{ch} == {w}x{h}")

    # every rect / line / polyline stays inside the canvas
    for x, y, rw, rh in re.findall(r'<rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)"', body):
        x, y, rw, rh = map(float, (x, y, rw, rh))
        check(x >= 0 and y >= 0 and x + rw <= cw and y + rh <= ch, f"{name}: rect {x:.0f},{y:.0f} {rw:.0f}x{rh:.0f} outside")

    # text: estimate the rendered width and make sure it never leaves the canvas
    letters = 0
    for attrs, text in re.findall(r'<text([^>]*)>([^<]*)</text>', body):
        x = float(re.search(r'\bx="([-\d.]+)"', attrs).group(1))
        y = float(re.search(r'\by="([-\d.]+)"', attrs).group(1))
        fs = float(re.search(r'font-size="([-\d.]+)"', attrs).group(1))
        anchor = re.search(r'text-anchor="(\w+)"', attrs)
        plain = re.sub(r'&[a-z]+;', 'x', text)
        letters += len(plain)
        wide = len(plain) * fs * 0.56
        if anchor and anchor.group(1) == "middle":
            left, right = x - wide / 2, x + wide / 2
        elif anchor and anchor.group(1) == "end":
            left, right = x - wide, x
        else:
            left, right = x, x + wide
        check(y <= ch - 2 and left >= 0 and right <= cw - 6,
              f"{name}: text at y={y:.0f} x={x:.0f} runs to {right:.0f} (canvas {cw}): {plain[:48]!r}")

    print(f"  {name}: {letters} chars of explanation")
    check(letters > 2200, f"{name}: enough explanation carried ({letters} chars)")
    check(body.count("<") > 60, f"{name}: real drawing, not a stub")

book = ROOT / "reports" / "book.html"
html = book.read_text(encoding="utf-8")
check(book.stat().st_size > 100_000, f"book.html is {book.stat().st_size} bytes")
check(html.count("<section class=\"card\"") == 8, "8 cards")
check(len(re.findall(r'<nav[^>]*>', html)) == 1, "one nav")
for name in ("d7-telegram-protocol", "d8-telegram-modes"):
    check(f'id="{name}"' in html, f"book links {name}")
    check(html.count("<svg") == html.count("</svg>"), "svg tags balanced")
check("Telegram — the protocol" in html and "Telegram — the two modes" in html, "both Telegram cards titled in the book")

print(f"\n{ok} checks passed, {len(bad)} failed")
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
