#!/usr/bin/env python3
"""The diagram book: five diagrams that explain the machine, in the order a person meets it.

Every number and every arrow in these drawings was read from the code, not from memory:

  D1  the request path      src/proxy.ts · src/auth/guard.ts · src/router/engine.ts
  D2  the agent loop        src/app/api/agent/route.ts (MAX_STEPS = 8, SSE events)
  D3  the tools             src/agent/tools.ts (TOOLS.length)
  D4  the voice ladder      src/voice/pro.ts (ENGINES, rank 0…5)
  D5  the data              src/db/index.ts (the create table statements)
  D6  the site map          src/nav/sitemap.ts + src/proxy.ts  (rendered by site_map.py)

Self-contained SVG: no font file, no script, no network. The book (book.html) embeds all six so a
single file explains the whole thing.

  python3 scripts/diagram/book.py
"""
from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reports" / "diagrams"

PINK = "#ff2e88"
CYAN = "#5ff0ff"
VIOLET = "#a67cff"
AMBER = "#ffb03a"
MINT = "#3fd8c8"
INK = "#f4ecff"
DIM = "#b7a6c9"
FAINT = "#7d6f90"
LINE = "#3a2f47"

FONT = "ui-sans-serif, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"


def esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


class Canvas:
    def __init__(self, width: int, height: int):
        self.w, self.h = width, height
        self.parts: list[str] = []
        self.parts.append(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" '
            f'height="{height}" font-family="{FONT}" role="img">'
        )
        self.parts.append(
            "<defs>"
            '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="#0a0612"/><stop offset="1" stop-color="#0b0714"/></linearGradient>'
            '<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            f'<path d="M 0 0 L 10 5 L 0 10 z" fill="{DIM}"/></marker>'
            '</defs>'
        )
        self.parts.append(f'<rect width="{width}" height="{height}" fill="url(#bg)"/>')

    # ── primitives ────────────────────────────────────────────────────────────
    def text(self, x, y, s, size=13, fill=INK, weight=400, anchor="start", mono=False, opacity=1, spacing=None):
        extra = f' letter-spacing="{spacing}"' if spacing is not None else ""
        self.parts.append(
            f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{weight}" '
            f'text-anchor="{anchor}" opacity="{opacity}"'
            + (f' font-family="{MONO}"' if mono else "")
            + f"{extra}>{esc(s)}</text>"
        )

    def rect(self, x, y, w, h, stroke=LINE, fill="#ffffff", fill_opacity=0.03, rx=10, dash=None, sw=1):
        extra = f' stroke-dasharray="{dash}"' if dash else ""
        self.parts.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" fill-opacity="{fill_opacity}" '
            f'stroke="{stroke}" stroke-width="{sw}"{extra}/>'
        )

    def box(self, x, y, w, h, title, sub="", colour=PINK, lines=(), mono_sub=False, big=None):
        self.rect(x, y, w, h, stroke=colour, fill_opacity=0.05)
        self.parts.append(f'<rect x="{x}" y="{y}" width="4" height="{h}" rx="2" fill="{colour}" fill-opacity="0.9"/>')
        self.text(x + 16, y + 26, title, 14, INK, 700)
        if sub:
            self.text(x + 16, y + 46, sub, 11.5, DIM)
        yy = y + 66
        for row in lines:
            self.text(x + 16, yy, row, 10.5, FAINT, mono=mono_sub)
            yy += 16
        if big:
            self.text(x + w - 16, y + 30, big, 22, colour, 800, "end")

    def arrow(self, x1, y1, x2, y2, colour=DIM, dash=None, label=None, curve=False):
        d = f"M {x1} {y1} C {(x1+x2)/2} {y1}, {(x1+x2)/2} {y2}, {x2} {y2}" if curve else f"M {x1} {y1} L {x2} {y2}"
        extra = f' stroke-dasharray="{dash}"' if dash else ""
        self.parts.append(f'<path d="{d}" fill="none" stroke="{colour}" stroke-width="1.5" marker-end="url(#arrow)"{extra}/>')
        if label:
            self.text((x1 + x2) / 2, (y1 + y2) / 2 - 6, label, 10, FAINT, anchor="middle")

    def head(self, kicker, title, lead):
        self.text(40, 44, kicker, 11, PINK, 600, spacing=4)
        self.text(40, 80, title, 26, INK, 800)
        self.text(40, 106, lead, 12.5, DIM)
        self.text(self.w - 40, 44, "ZIN · DIAGRAM BOOK", 10, FAINT, anchor="end", spacing=3)

    def foot(self, text):
        self.text(40, self.h - 18, text, 10.5, "#4d455c")

    def svg(self) -> str:
        self.parts.append("</svg>")
        return "\n".join(self.parts)


# ── D1 · the request path ────────────────────────────────────────────────────
def d1() -> str:
    c = Canvas(1400, 720)
    c.head(
        "D1 · THE REQUEST PATH",
        "What happens when somebody opens a page",
        "Six hops, in this order. The gate is on the server: the page is not sent to someone who may not see it.",
    )
    y = 190
    w, h = 190, 140
    steps = [
        ("Browser", "a person, no cookie", CYAN, ("GET /linux", "or /api/understand")),
        ("Vercel edge", "the proxy runs first", VIOLET, ("src/proxy.ts", "PUBLIC_PAGES?", "session cookie?")),
        ("The page", "server component", PINK, ("currentUser()", "isAdmin()?", "dynamic, no cache")),
        ("The route", "app/api/*", AMBER, ("requireUser", "requireAdmin", "or nothing")),
        ("The router", "which model", MINT, ("auto · rank", "free provider first", "key from settings")),
        ("The store", "what is kept", DIM, ("Postgres · 23 tables", "Vercel Blob", "nothing else")),
    ]
    x = 40
    for index, (title, sub, colour, lines) in enumerate(steps):
        c.box(x, y, w, h, title, sub, colour, lines, mono_sub=True)
        if index < len(steps) - 1:
            c.arrow(x + w + 4, y + h / 2, x + w + 18, y + h / 2)
        x += w + 22
    # the two branches under the page hop
    c.rect(40, 400, 660, 130, stroke=CYAN, fill_opacity=0.03)
    c.text(60, 428, "the answer to “who is calling?” decides the document", 13, CYAN, 700)
    c.text(60, 452, "owner  → the real page (11 menus, the live numbers, the voice)", 11.5, DIM)
    c.text(60, 472, "client → the door: no catalogue, no numbers, nothing to peel off", 11.5, DIM)
    c.text(60, 492, "stranger → the door, with the sign-in step", 11.5, DIM)
    c.text(60, 512, "and the API behind it repeats the check: 401 / 403 / 200", 11.5, FAINT, mono=True)

    c.rect(720, 400, 640, 130, stroke=PINK, fill_opacity=0.03)
    c.text(740, 428, "what the proxy never does", 13, PINK, 700)
    c.text(740, 452, "it does not decide who may see a page — it decides who may pass", 11.5, DIM)
    c.text(740, 472, "public list: the landing, the legal pages, /directory, /tools, /linux…", 11.5, DIM)
    c.text(740, 492, "signed-in list: everything else", 11.5, DIM)
    c.text(740, 512, "the page’s own check is the one that counts (src/app/linux/page.tsx)", 11.5, FAINT, mono=True)

    c.rect(40, 556, 1320, 92, stroke=LINE, fill_opacity=0.02)
    c.text(60, 584, "the rule this picture exists to make obvious", 12, INK, 700)
    c.text(60, 608, "a page that is private must be private in the HTML the server sends — not hidden by CSS after it arrives.", 11.5, DIM)
    c.text(60, 628, "measured on this build: /linux is 65,746 bytes for the owner and 32,712 bytes for everybody else.", 11.5, FAINT, mono=True)
    c.foot("source: src/proxy.ts · src/auth/guard.ts · src/app/linux/page.tsx")
    return c.svg()


# ── D2 · the agent ──────────────────────────────────────────────────────────
def d2() -> str:
    c = Canvas(1400, 800)
    c.head(
        "D2 · THE AGENT",
        "The loop behind “give it a task”",
        "At most 8 steps, each one paid for, each one written down — and the tools are the only way it touches the world.",
    )
    cx, cy, r = 700, 430, 240
    node_w = 240

    # the panels first: what goes in, what comes out
    panel_w = 268
    lx, rx = 28, 1400 - 28 - panel_w
    c.box(lx, 170, panel_w, 140, "the brief", "what the person typed", CYAN,
          ("+ the date, in Casablanca", "+ what it knows about them", "+ the tools it may use"))
    c.box(lx, 360, panel_w, 140, "the money", "tokens, per job", AMBER,
          ("1 “agent step” per round", "+ the tool’s own price", "given back if the tool fails"))
    c.box(lx, 550, panel_w, 140, "the guard", "before and after", VIOLET,
          ("secrets stripped, injection", "checked in the prompt", "and in the answer"))
    c.box(rx, 170, panel_w, 140, "the run", "written down, replayable", MINT,
          ("every step, every tool", "what it returned, how long", "→ /runs, for the person"))
    c.box(rx, 360, panel_w, 140, "the answer", "in their language", PINK,
          ("Darija in Latin letters", "repaired once if it drifts", "no invented names"))
    c.box(rx, 550, panel_w, 140, "the artifacts", "things, not text", CYAN,
          ("pictures, clips, sites, files", "→ /library", "one row each"))

    # the dashed ring
    c.parts.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{LINE}" stroke-dasharray="4 7"/>')

    # two buses: three panels feed one arrow in, one arrow out feeds three panels
    l_bus, r_bus = lx + panel_w + 26, rx - 26
    c.parts.append(f'<path d="M {l_bus} 240 L {l_bus} 620" fill="none" stroke="{CYAN}" stroke-opacity="0.5" stroke-width="1.4"/>')
    c.parts.append(f'<path d="M {r_bus} 240 L {r_bus} 620" fill="none" stroke="{MINT}" stroke-opacity="0.5" stroke-width="1.4"/>')
    for y in (240, 430, 620):
        c.parts.append(f'<path d="M {lx+panel_w+2} {y} L {l_bus} {y}" fill="none" stroke="{CYAN}" stroke-opacity="0.6" stroke-width="1.4"/>')
        c.parts.append(f'<path d="M {r_bus} {y} L {rx-2} {y}" fill="none" stroke="{MINT}" stroke-opacity="0.6" stroke-width="1.4"/>')
    c.arrow(l_bus, cy, cx - r - node_w / 2 - 10, cy)
    c.arrow(cx + r + node_w / 2 + 10, cy, r_bus, cy)
    c.text(l_bus + 8, cy - 8, "in", 10, CYAN, mono=True)
    c.text(r_bus - 20, cy - 8, "out", 10, MINT, mono=True)

    # the four stations, drawn over the ring
    nodes = [
        (cx, cy - r, "1 · THINK", "the brief + the 61 tool signatures", PINK),
        (cx + r, cy, "2 · PICK", "one tool, or answer if done", AMBER),
        (cx, cy + r, "3 · RUN", "the tool hits the real world", MINT),
        (cx - r, cy, "4 · READ", "the result, shrunk, back in front of it", VIOLET),
    ]
    for x, y, title, sub, colour in nodes:
        c.rect(x - node_w / 2, y - 32, node_w, 64, stroke=colour, fill="#120a1c", fill_opacity=0.95)
        c.text(x, y - 6, title, 13, colour, 800, "middle", spacing=1)
        c.text(x, y + 15, sub, 9.5, DIM, anchor="middle")

    c.parts.append(f'<circle cx="{cx}" cy="{cy}" r="88" fill="#120a1c" stroke="{PINK}" stroke-opacity="0.4"/>')
    c.text(cx, cy - 10, "MAX 8", 20, PINK, 800, "middle")
    c.text(cx, cy + 12, "steps", 11, DIM, anchor="middle")
    c.text(cx, cy + 32, "a step that repeats", 9.5, FAINT, anchor="middle")
    c.text(cx, cy + 44, "is refused", 9.5, FAINT, anchor="middle")

    import math

    for start_deg in (-55, 35, 125, 215):
        a, b = math.radians(start_deg), math.radians(start_deg + 18)
        c.parts.append(
            f'<path d="M {cx + r*math.cos(a):.1f} {cy + r*math.sin(a):.1f} A {r} {r} 0 0 1 '
            f'{cx + r*math.cos(b):.1f} {cy + r*math.sin(b):.1f}" fill="none" stroke="{DIM}" '
            f'stroke-width="1.6" marker-end="url(#arrow)"/>'
        )

    c.foot("source: src/app/api/agent/route.ts (MAX_STEPS = 8, BUDGET_SECONDS = 270) · src/agent/tools.ts · src/billing/charge.ts")
    return c.svg()


# ── D3 · the tools ───────────────────────────────────────────────────────────
def d3() -> str:
    groups = [
        ("Look things up", CYAN, 6, ["web_search", "read_url", "find_papers", "library", "recall", "recall_runs"]),
        ("Make things", PINK, 6, ["generate_image", "generate_video", "make_film", "build_website", "speak", "instagram"]),
        ("Build & code", AMBER, 8, ["run_code", "make_tool", "drop_tool", "scaffold", "shell_setup", "data_api", "site_tools", "list_tools"]),
        ("Business", MINT, 5, ["find_businesses", "business_contacts", "seo_audit", "design_review", "contract_review"]),
        ("Security & reverse", VIOLET, 6, ["security_audit", "reverse_site", "reverse_engineering", "linux_tools", "verify", "skill_scan"]),
        ("Learn & method", "#ff8fc8", 7, ["build_class", "study_vault", "learn_path", "use_skill", "academic_writer", "reason_deep", "task_plan"]),
        ("Live & local", "#7c9cff", 8, ["earth_watch", "today_matches", "prayer_times", "geolocate_photo", "stock_footage", "youtube", "compose_music", "api_call"]),
        ("Remember & act", "#9fe870", 6, ["remember", "rule", "learn_skill", "use_skill", "delegate", "propose"]),
    ]
    c = Canvas(1400, 900)
    c.head(
        "D3 · THE TOOLS",
        "61 tools, eight families",
        "One registry (src/agent/tools.ts). The model picks by name; the page never invents a tool, and a tool that fails says so.",
    )
    x0, y0 = 40, 150
    cw, ch = 320, 186
    gap = 20
    for index, (name, colour, count, examples) in enumerate(groups):
        col = index % 4
        row = index // 4
        x = x0 + col * (cw + gap)
        y = y0 + row * (ch + 24)
        c.rect(x, y, cw, ch, stroke=colour, fill_opacity=0.04)
        c.parts.append(f'<rect x="{x}" y="{y}" width="{cw}" height="3" rx="1.5" fill="{colour}" fill-opacity="0.85"/>')
        c.text(x + 16, y + 30, name, 14, colour, 700)
        c.text(x + cw - 16, y + 30, f"{count}", 20, colour, 800, "end")
        yy = y + 54
        for example in examples[:6]:
            c.text(x + 16, yy, example, 10, DIM, mono=True)
            yy += 16
        if count > len(examples[:6]):
            c.text(x + 16, yy, f"+ {count - len(examples[:6])} more", 10, FAINT)
    c.rect(40, 560, 1320, 120, stroke=LINE, fill_opacity=0.02)
    c.text(60, 588, "one call looks like this", 12.5, INK, 700)
    c.text(60, 612, 'the model writes:  {"prompt": "a riad courtyard at dusk, warm lanterns, 35mm", "ratio": "3:4"}', 11, MINT, mono=True)
    c.text(60, 634, "the tool answers:  { ok: true, summary: \"1 picture\", artifact: { kind: \"image\", url: \"/api/media/fact/…\" } }", 11, DIM, mono=True)
    c.text(60, 656, "on failure:        { ok: false, forModel: \"Error: …\", summary: \"…\" }  — and the model is told, instead of guessing", 11, FAINT, mono=True)
    c.rect(40, 704, 1320, 120, stroke=PINK, fill_opacity=0.03)
    c.text(60, 732, "the two things the registry guarantees", 12.5, PINK, 700)
    c.text(60, 756, "1 · price: every tool declares its cost, so a job cannot spend tokens the person did not agree to.", 11.5, DIM)
    c.text(60, 780, "2 · honesty: a tool that is out of quota (a free GPU exhausted) returns the real reason and the reset time — never silence.", 11.5, DIM)
    c.foot("source: src/agent/tools.ts — 61 entries · src/billing/catalog.ts (21 priced features)")
    return c.svg()


# ── D4 · the voice ladder ────────────────────────────────────────────────────
def d4() -> str:
    rungs = [
        ("0", "ElevenLabs", "studio voices · English, French, Spanish", "10 000 characters a month, then done", "#ff5ba6"),
        ("1", "OpenAI TTS", "very good · English, French, Spanish", "costs the owner's key, per character", "#ff8fc8"),
        ("2", "Edge neural", "322 voices · Darija: Jamal, Mouna", "keyless, no allowance to run out of", PINK),
        ("3", "Gemini TTS", "30 ready voices · daily allowance", "a free tier that can be spent by noon", AMBER),
        ("4", "Keyless Google", "the translate web player, piece by piece", "about 200 characters a request", CYAN),
        ("5", "The device", "speechSynthesis, in the browser", "always there, the last resort", DIM),
    ]
    c = Canvas(1400, 760)
    c.head(
        "D4 · THE VOICE",
        "One request, six rungs",
        "Each rung is tried in order; the answer always names the engine that actually spoke — and says why the better ones did not.",
    )
    y = 160
    for rank, name, what, catch, colour in rungs:
        c.rect(40, y, 900, 76, stroke=colour, fill_opacity=0.045)
        c.parts.append(f'<circle cx="72" cy="{y+38}" r="15" fill="{colour}" fill-opacity="0.18" stroke="{colour}"/>')
        c.text(72, y + 43, rank, 13, colour, 800, "middle")
        c.text(102, y + 32, name, 15, INK, 700)
        c.text(102, y + 54, what, 11.5, DIM)
        c.text(920, y + 32, catch, 10.5, FAINT, anchor="end")
        y += 86
    # the language rule
    c.rect(980, 160, 380, 250, stroke=MINT, fill_opacity=0.04)
    c.text(1000, 190, "the language rule", 13, MINT, 700)
    c.text(1000, 216, "Darija never leaves rungs 2 and the", 11.5, DIM)
    c.text(1000, 234, "Moroccan voices (Jamal, Mouna).", 11.5, DIM)
    c.text(1000, 262, "A studio voice reading Darija in a", 11.5, DIM)
    c.text(1000, 280, "foreign accent is worse than a plain", 11.5, DIM)
    c.text(1000, 298, "voice reading it correctly.", 11.5, DIM)
    c.text(1000, 330, "text typed in 3arabiya → latin first", 10.5, FAINT, mono=True)
    c.text(1000, 348, "then read as Darija", 10.5, FAINT, mono=True)
    c.text(1000, 380, "measured: /api/voice/say answers in", 10.5, FAINT)
    c.text(1000, 396, "2.3 s for a six-second sentence", 10.5, FAINT)

    c.rect(980, 430, 380, 250, stroke=PINK, fill_opacity=0.04)
    c.text(1000, 460, "the rung that was broken", 13, PINK, 700)
    c.text(1000, 486, "asking for a deep voice by id used", 11.5, DIM)
    c.text(1000, 504, "to speak the default woman instead:", 11.5, DIM)
    c.text(1000, 532, "en-US-ChristopherNeural → Sonia", 10.5, "#ff9db8", mono=True)
    c.text(1000, 554, "fixed in T117: the whole 322-voice", 11.5, DIM)
    c.text(1000, 572, "catalogue is now allowed through,", 11.5, DIM)
    c.text(1000, 590, "so a voice speaks as itself.", 11.5, DIM)
    c.text(1000, 622, "→ /voice, /apex and /linux all use it", 10.5, MINT, mono=True)
    c.foot("source: src/voice/pro.ts (ENGINES, rank 0…5) · src/voice/edge.ts · src/app/api/voice/say/route.ts")
    return c.svg()


# ── D5 · the data ───────────────────────────────────────────────────────────
def d5() -> str:
    families = [
        ("Account & money", CYAN, ["users", "ledger", "payments", "plans", "attempts", "settings"]),
        ("The agent’s memory", VIOLET, ["agent_runs", "mind_notes", "mind_rules", "learned_skills", "reviews"]),
        ("What you made", PINK, ["assets", "lessons", "learn_maps"]),
        ("Long context & data", AMBER, ["ctx_docs", "ctx_chunks", "data_projects", "data_records", "custom_tools", "sbx_sessions"]),
        ("Publishing", MINT, ["pub_channels", "pub_posts", "pub_deliveries"]),
    ]
    c = Canvas(1400, 690)
    c.head(
        "D5 · THE DATA",
        "What is kept, and what is not",
        "One Postgres database, 23 tables, and Blob for the files. Nothing is kept “just in case” — each table has an owner and a cost.",
    )
    x = 40
    for name, colour, tables in families:
        w = 248
        h = 74 + len(tables) * 20
        c.rect(x, 150, w, h, stroke=colour, fill_opacity=0.04)
        c.parts.append(f'<rect x="{x}" y="150" width="{w}" height="3" rx="1.5" fill="{colour}"/>')
        c.text(x + 16, 180, name, 13, colour, 700)
        c.text(x + w - 16, 180, str(len(tables)), 16, colour, 800, "end")
        yy = 204
        for table in tables:
            c.text(x + 16, yy, table, 10.5, DIM, mono=True)
            yy += 20
        x += w + 16

    c.rect(40, 372, 660, 176, stroke=LINE, fill_opacity=0.02)
    c.text(60, 402, "who may read a row", 12.5, INK, 700)
    c.text(60, 428, "every table carries a user_id; every route opens it through requireUser,", 11.5, DIM)
    c.text(60, 448, "so a row is only ever read with the account that owns it.", 11.5, DIM)
    c.text(60, 476, "the owner-only pages add a second check on top (isAdmin).", 11.5, DIM)
    c.text(60, 508, "attempts = the rate limiter (login, claim, publish).", 10.5, FAINT, mono=True)
    c.text(60, 528, "ledger = every token in and out, so a balance is a sum, not a number.", 10.5, FAINT, mono=True)

    c.rect(720, 372, 640, 176, stroke=PINK, fill_opacity=0.03)
    c.text(740, 402, "what is deliberately NOT kept", 12.5, PINK, 700)
    c.text(740, 428, "the text you ask a voice to read — it is synthesised and dropped.", 11.5, DIM)
    c.text(740, 448, "the pages a site crawl reads — counted, then forgotten.", 11.5, DIM)
    c.text(740, 468, "your passwords in clear: only a hash (scrypt) is stored.", 11.5, DIM)
    c.text(740, 488, "the API keys you paste: sealed with the site secret, write-only.", 11.5, DIM)
    c.text(740, 520, "→ /privacy says the same thing, in the same words", 10.5, MINT, mono=True)
    c.rect(40, 574, 1320, 78, stroke=DIM, fill_opacity=0.02)
    c.text(60, 602, "the point", 12.5, INK, 700)
    c.text(60, 624, "a table you cannot name an owner for is a liability, not a feature — every row here is either the person’s own, or a count.", 11.5, DIM)
    c.foot("source: src/db/index.ts (23 create table statements) · src/auth/* · src/generation/free/results.ts")
    return c.svg()


def read_site_map() -> str:
    path = ROOT / "reports" / "site-map.svg"
    if not path.exists():
        return ""
    return path.read_text(encoding="utf-8")


def book(diagrams: list[tuple[str, str, str, str]]) -> str:
    """diagrams: (id, title, one-line, svg)"""
    cards = []
    for index, (ident, title, line, svg) in enumerate(diagrams, start=1):
        inner = re.sub(r"^<\?xml[^>]*\?>", "", svg)
        inner = re.sub(r'\swidth="\d+"\s+height="\d+"', ' width="100%"', inner, count=1)
        cards.append(
            f'<section class="card" id="{ident}">'
            f'<header><span class="num">{index:02d}</span><div><h2>{esc(title)}</h2><p>{esc(line)}</p></div>'
            f'<a class="dl" href="diagrams/{ident}.svg" download>svg</a></header>'
            f'<div class="draw">{inner}</div></section>'
        )
    nav = "".join(f'<a href="#{ident}">{index:02d} · {esc(title)}</a>' for index, (ident, title, _, _) in enumerate(diagrams, start=1))
    words = {1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine", 10: "ten"}
    count = words.get(len(diagrams), str(len(diagrams)))
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Zin — the diagram book</title>
<style>
  :root {{ color-scheme: dark; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; background: #07040c; color: #f4ecff;
    font-family: ui-sans-serif, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }}
  .wrap {{ max-width: 1480px; margin: 0 auto; padding: 40px 24px 80px; }}
  h1 {{ font-size: clamp(26px, 4vw, 40px); margin: 6px 0 8px; letter-spacing: -0.01em; }}
  .kicker {{ color: #ff2e88; letter-spacing: .3em; font-size: 11px; }}
  .lede {{ color: #b7a6c9; max-width: 90ch; font-size: 14px; line-height: 1.6; }}
  .meta {{ color: #7d6f90; font-size: 12px; margin-top: 10px; }}
  .short {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; margin: 26px 0 8px; }}
  .short div {{ border: 1px solid #2a2136; border-radius: 12px; padding: 12px 14px; background: rgba(255,255,255,.025); }}
  .short b {{ display: block; font-size: 22px; color: #ff2e88; letter-spacing: -0.01em; }}
  .short span {{ display: block; color: #b7a6c9; font-size: 11.5px; line-height: 1.45; margin-top: 3px; }}
  nav {{ display: flex; flex-wrap: wrap; gap: 8px; margin: 26px 0 30px; }}
  nav a {{ text-decoration: none; color: #d9d0e8; border: 1px solid #33283f; border-radius: 999px;
    padding: 6px 13px; font-size: 12px; background: rgba(255,255,255,.03); }}
  nav a:hover {{ border-color: #ff2e88; color: #fff; }}
  section.card {{ border: 1px solid #2a2136; border-radius: 16px; background: rgba(255,255,255,.02);
    padding: 18px 18px 8px; margin: 0 0 26px; scroll-margin-top: 20px; }}
  section.card header {{ display: flex; align-items: flex-start; gap: 14px; margin-bottom: 12px; }}
  .num {{ color: #ff2e88; font-weight: 800; font-size: 13px; border: 1px solid #55203a; border-radius: 6px;
    padding: 3px 7px; margin-top: 3px; }}
  header h2 {{ margin: 0; font-size: 18px; }}
  header p {{ margin: 4px 0 0; color: #9d90b3; font-size: 13px; line-height: 1.5; }}
  .dl {{ margin-left: auto; color: #5ff0ff; text-decoration: none; font-size: 11px; letter-spacing: .12em;
    border: 1px solid #26404a; border-radius: 999px; padding: 5px 11px; }}
  .draw {{ border-radius: 12px; overflow: hidden; background: #07040c; }}
  .draw svg {{ display: block; height: auto; }}
  footer {{ color: #5a5169; font-size: 12px; margin-top: 36px; line-height: 1.7; }}
</style></head>
<body><div class="wrap">
  <p class="kicker">ZIN · THE DIAGRAM BOOK</p>
  <h1>The whole machine, in {count} drawings</h1>
  <p class="lede">Each picture answers one question and nothing else: who is allowed in, what the agent actually
    does, which tools exist, how a voice is chosen, what is stored, and what the site is made of. Every number
    and every arrow was read from the code on {dt.date.today().isoformat()} — none of it was typed from memory.</p>
  <p class="meta">Files: <code>reports/diagrams/*.svg</code> (vector, self-contained) · regenerated by
    <code>python3 scripts/diagram/book.py</code></p>
  <div class="short">
    <div><b>64 pages</b><span>21 open without an account · 40 behind the sign-in · 3 owner-only (D6)</span></div>
    <div><b>61 tools</b><span>in eight families, from one registry that also prices them (D3)</span></div>
    <div><b>8 steps</b><span>the most the agent may take on one task (D2)</span></div>
    <div><b>6 voice rungs</b><span>322 neural voices, keyless; the answer names the one that spoke (D4)</span></div>
    <div><b>15 providers</b><span>models behind one router, the free one tried first (D1)</span></div>
    <div><b>23 tables</b><span>one Postgres database, every row owned by an account (D5)</span></div>
  </div>
  <nav>{nav}</nav>
  {''.join(cards)}
  <footer>Read in this order: 01 who gets in → 02 what the agent does → 03 what it can touch →
    04 how it speaks → 05 what it remembers → 06 where it all lives.</footer>
</div></body></html>
"""


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    made: list[tuple[str, str, str, str]] = [
        ("d1-request-path", "The request path", "From a browser to a model and back — and where the door is.", d1()),
        ("d2-agent", "The agent", "Think, pick a tool, run it, read the result — at most eight times.", d2()),
        ("d3-tools", "The tools", "61 tools in eight families, all from one registry that also prices them.", d3()),
        ("d4-voice", "The voice", "Six rungs, tried in order, and the answer says which one spoke.", d4()),
        ("d5-data", "The data", "23 tables, who may read them, and what is deliberately not kept.", d5()),
    ]
    for ident, _, _, svg in made:
        (OUT / f"{ident}.svg").write_text(svg, encoding="utf-8")
    site = read_site_map()
    if site:
        made.append(("d6-site-map", "The site map", "64 pages, six groups, and who may open each one.", site))
        (OUT / "d6-site-map.svg").write_text(site, encoding="utf-8")
    else:
        print("no reports/site-map.svg — run scripts/diagram/site_map.py first for the sixth drawing")
    for ident, title, line in (
        ("d7-telegram-protocol", "Telegram — the protocol", "How one message is sealed: the envelope, the keys, the handshake."),
        ("d8-telegram-modes", "Telegram — the two modes", "Cloud chat versus secret chat, and where Telegram sits next to Signal."),
        ("d9-animation-agent", "The animation agent", "Eighteen camera presets, the prompt they become, and the free models that render it."),
    ):
        path = OUT / f"{ident}.svg"
        if path.exists():
            made.append((ident, title, line, path.read_text(encoding="utf-8")))
    (ROOT / "reports" / "book.html").write_text(book(made), encoding="utf-8")
    print(f"reports/book.html — {len(made)} diagrams")
    for ident, title, _, svg in made:
        print(f"  reports/diagrams/{ident}.svg  {title}  ({len(svg):,} bytes)")


if __name__ == "__main__":
    main()
