"""D9 — the animation agent, drawn: preset → prompt → render → clip.

Same rule as the rest of the book: the drawing carries the explanation, and every number in it comes
from src/motion-lab/presets.ts (18 presets, 5 kinds, 2–6 s, 768 × 448) or from the free video catalog
(src/generation/catalog/free.ts).
"""

from book import AMBER, CYAN, DIM, FAINT, INK, LINE, MINT, PINK, VIOLET, Canvas

KINDS = [
    ("camera moves", "12", "push in · pull back · orbit · dolly zoom · crash · whip · crane · FPV · locked · tilt"),
    ("reference remake", "2", "remake beats · aura edit — read /remix, re-shoot beat by beat"),
    ("explainers", "2", "stickman · editorial motion graphics"),
    ("product", "1", "one object, one arc, label-safe"),
    ("social", "1", "9:16, hook on frame one"),
]


def d9() -> str:
    c = Canvas(1440, 1032)
    c.head(
        "D9 · THE ANIMATION AGENT",
        "From a still to a clip, and who does what at each step",
        "One catalogue, two consumers: the person copies the prompt, or the agent runs it. Same string both ways.",
    )

    # ── 1 · the catalogue ────────────────────────────────────────────────────
    c.text(40, 158, "1 · THE CATALOGUE — 18 presets, five kinds, one file", 12, PINK, 700, spacing=2)
    c.text(40, 180, "src/motion-lab/presets.ts — data, not a video model we cannot afford", 10.5, FAINT, mono=True)
    y = 198
    for index, (name, count, examples) in enumerate(KINDS):
        colour = [CYAN, MINT, AMBER, VIOLET, PINK][index]
        c.rect(40, y, 660, 54, stroke=LINE, fill_opacity=0.03)
        c.parts.append(f'<rect x="40" y="{y}" width="4" height="54" rx="2" fill="{colour}" fill-opacity="0.85"/>')
        c.text(60, y + 23, name, 13, INK, 700)
        c.text(60, y + 41, examples, 10, DIM)
        c.text(684, y + 32, count, 20, colour, 800, "end")
        y += 62

    # ── 2 · the prompt, which is the whole product ───────────────────────────
    px, py, pw = 736, 148, 664
    c.text(px, 158, "2 · THE PROMPT — the part that carries the quality", 12, PINK, 700, spacing=2)
    parts = [
        ("subject", "what must stay", "a ceramic teapot on walnut, warm window light", CYAN),
        ("camera", "the move, with numbers", "pushes in, wide→medium, constant speed", AMBER),
        ("keep", "what may not change", "position in frame, light, colour", MINT),
        ("avoid", "what free models get wrong", "the label warping, feet sliding", PINK),
        ("duration", "how long the move needs", "3–6 s, one continuous shot", VIOLET),
    ]
    yy = 176
    for name, note, body, colour in parts:
        c.rect(px, yy, pw, 44, stroke=colour, fill_opacity=0.04)
        c.text(px + 14, yy + 19, name, 11.5, colour, 700, mono=True)
        c.text(px + 96, yy + 19, note, 9.5, FAINT)
        c.text(px + 14, yy + 35, body, 10.5, DIM, mono=True)
        yy += 50
    c.text(px, yy + 16, "buildPrompt() glues them; agentTask() says the same five lines in Darija.", 10.5, DIM)
    c.text(px, yy + 34, "Adjectives without numbers are ignored by every video model — so the numbers are in the data.", 10.5, FAINT)

    # ── 3 · the two consumers ────────────────────────────────────────────────
    y3 = 552
    c.text(40, y3 - 12, "3 · TWO CONSUMERS, ONE STRING", 12, PINK, 700, spacing=2)
    c.box(
        40, y3 + 6, 660, 152,
        "the person, on /animate",
        "copy the prompt, paste it anywhere",
        CYAN,
        (
            "18 cards · a preview drawn in SVG and animated in CSS — no video file on the page",
            "the subject field rewrites every card's prompt as you type",
            "copy → the exact string a model obeys, ours or theirs",
            "handoff → sessionStorage, then /agent with the task already written",
        ),
    )
    c.box(
        736, y3 + 6, 664, 152,
        "the agent, on /agent",
        "it owns the tool, so the card ends in a clip",
        AMBER,
        (
            "step 1  pick generate_video (image-to-video when there is a photo)",
            "step 2  model: Wan 2.2 i2v → LTX → Pollinations image first if no photo",
            "step 3  write the clip to /library, name it after the preset",
            "step 4  if it is wrong, say why and retry with another seed",
        ),
    )

    # ── 4 · the render, and the honest ceiling ───────────────────────────────
    y4 = 762
    c.text(40, y4 - 12, "4 · THE RENDER — what the free stack gives, and what it does not", 12, PINK, 700, spacing=2)
    good = [
        ("2–6 seconds", "one shot, no cuts"),
        ("768 × 448", "or 448 × 768 vertical"),
        ("image → video", "your photo is the first frame"),
        ("no sound", "voice is added in /voice"),
        ("free", "open models, no key, no credits"),
    ]
    x = 40
    for label, note in good:
        c.rect(x, y4, 258, 64, stroke=MINT, fill_opacity=0.05)
        c.text(x + 14, y4 + 26, label, 13, INK, 700)
        c.text(x + 14, y4 + 45, note, 10, DIM)
        x += 270
    c.rect(40, y4 + 78, 632, 96, stroke=PINK, fill_opacity=0.04)
    c.text(56, y4 + 102, "what it cannot do — say it before a client finds out", 11.5, PINK, 700)
    for index, line in enumerate(
        (
            "copy a motion vector out of an arbitrary reference clip — that needs Genjutsu-class compute",
            "hold a face for 10 seconds at 1080p: those are paid GPUs, Sora / Veo / Kling",
            "add music or a voice track: the clip comes back silent, by design",
        )
    ):
        c.text(56, y4 + 124 + index * 17, line, 10.5, FAINT)
    c.rect(688, y4 + 78, 712, 96, stroke=CYAN, fill_opacity=0.04)
    c.text(704, y4 + 102, "the honest version of the reference-remake, in three steps", 11.5, CYAN, 700)
    for index, line in enumerate(
        (
            "1  /remix reads the reference: beats, hooks, shot list, timings",
            "2  the shot list is re-shot preset by preset with your subject as frame one",
            "3  /montage joins the beats and puts the captions back on the beat",
        )
    ):
        c.text(704, y4 + 124 + index * 17, line, 10.5, FAINT)

    c.foot(
        "source: src/motion-lab/presets.ts (18 presets, 5 kinds) · src/motion-lab/animate.css (18 previews) · "
        "src/generation/catalog/free.ts (Wan 2.2 i2v, LTX) · src/app/animate/page.tsx"
    )
    return c.svg()


if __name__ == "__main__":
    from pathlib import Path

    out = Path(__file__).resolve().parents[2] / "reports" / "diagrams" / "d9-animation-agent.svg"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(d9(), encoding="utf-8")
    print(f"{out} — {out.stat().st_size:,} bytes")
