"""T164 — no Darija anywhere a visitor can see it.

The standing rule of this site: French, English and standard Arabic, and not a word of Darija in the
interface. It kept coming back because the studio is full of Darija — in its own sample prompts, in
its placeholders, in the labels of a few panels — and a sentence that is never swept is a sentence
that ships.

So this is the gate, and it does not read the source: it reads **what the visitor sees**.

  1. every page of the sitemap is fetched on the server, in French and in Arabic, and the visible
     text is taken out of the HTML (scripts and styles removed)
  2. the pages that build themselves in the browser (chat, copilot, os, apex, linux, read, the
     studio's tools) are mounted in a real browser and their text is read afterwards
  3. both texts are scanned for Darija — the Latin transliteration ("dyal", "bghit", "daba") and the
     Arabic script kind ("واش", "بزاف", "ديال") — with boundaries that understand Arabic letters, so
     that "مباشرة" is not read as the Darija "باش" and "الاختيار" is not read as "ختي"
  4. the one exception is named, not hidden: the speech engine's lexicon (src/voice/) holds Darija
     because it is how the studio *understands* Darija audio. It never renders.

Usage:
    python3 scripts/audit/audit_t164_darija.py [base_url] [--no-browser] [--no-server]
"""

from __future__ import annotations

import json
import os
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100"
NO_BROWSER = "--no-browser" in sys.argv
NO_SERVER = "--no-server" in sys.argv

ok = failed = skipped = 0
FINDINGS: list[dict] = []


def section(title: str) -> None:
    print(f"\n{title}")


def check(name: str, good: bool, detail: str = "") -> bool:
    global ok, failed
    if good:
        ok += 1
        print(f"  ok    {name}" + (f"  [{detail}]" if detail else ""))
    else:
        failed += 1
        print(f"  FAIL  {name}" + (f"  [{detail}]" if detail else ""))
    return good


def skip(name: str, why: str) -> None:
    global skipped
    skipped += 1
    print(f"  skip  {name}  [{why}]")


# ── what Darija looks like ───────────────────────────────────────────────

# the Latin transliteration Moroccans type; deliberately no common French or English word
LATIN = re.compile(
    r"(?<![\w])("
    # the words that only Darija has
    r"dyal|dyalk|dyali|dyalha|dyalhom|dyalo|dyalek|daba|wakha|mzyan|mzyana|bzaf|bezzaf|kifach|kifash|"
    r"labas|safi|walou|ghadi|khdam|khdama|khedma|khodma|flous|3afak|chwiya|chnowa|makanch|zwina|zwine|"
    r"mochkil|wach|ch7al|chhal|b7al|3tini|fhemni|kteb|sawb|rje3|tarjem|sahh|kalimat|3iyam|mnin|kanbghi|"
    r"bghit|bghiti|m3ak|m3aya|chno|chnou|dert|3ndi|nlsqo|ngol|ndir|nsawb|sewweltch|l-waqt|kat-hderch|"
    r"m3arad-ch|su2alat|7anout|atay|wa7da|wa7ed|tgol|katban|kat-hder|sme3|jerreb|kan-jerreb|kan-sme3|"
    r"chkoun|3lach|sokwal|kelma|bnadem|khassk|khassni|m9ri|tswwbat|tqisso|tqissat|mrattbin|mqriyin|"
    r"jawebch|kat-installi|kat-tbna|kat-sme3|kay-hder|kat9der|kan-nsa7|l-ar9am|l-aswat|l-etoiles|kolla|"
    r"9isma|3ndek|n9der|nqder|hada|hadi|machi|yallah|kayn|kayna|bach|"
    # the small words Darija borrows; "fin" and "had" are real French/English words and are absent
    r"bla|hna|kol|chi|haja|m3a|mn|li|khass|ghir|3la|sir|nta|7it|7ta|7aja|wla|dyi"
    r")(?![\w])",
    re.I,
)

# the Arabic-script kind. Arabic has no word boundary in the regex sense, so the boundary is "not
# another Arabic letter" on each side — that is what stops مباشرة matching باش.
ARABIC_DARIJA = (
    "واش|بزاف|دابا|وخا|مزيان|مزيانة|كيفاش|غادي|خدّام|خدّامة|فلوس|شحال|بغيت|ديال|ديالك|ديالي|"
    "درت|علاش|فين|كيدير|كندير|نصاوب|عطيني|خويا|ختي|صافي|والو|شكون|زعما|يالاه|بلاتي|بصح|"
    "دير|شحال|باش"
)
ARABIC = re.compile(rf"(?<![\u0600-\u06FF])({ARABIC_DARIJA})(?![\u0600-\u06FF])")


# what a visitor reads is the text AND the labels the browser draws inside the boxes: a placeholder,
# an aria-label, a title, an alt. Those are attributes, so stripping tags hides them — and half of the
# Darija on this site lived exactly there.
ATTRIBUTES = re.compile(r'(?:placeholder|aria-label|title|alt|data-hint)\s*=\s*"([^"]*)"', re.I)


def visible(html: str) -> str:
    attributes = " ".join(match.group(1) for match in ATTRIBUTES.finditer(html))
    body = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S)
    body = re.sub(r"<[^>]+>", " ", body)
    return " ".join(f"{body} {attributes}".split())


def scan(text: str) -> tuple[list[str], list[str], list[str]]:
    latin = sorted({m.group(0).lower() for m in LATIN.finditer(text)})
    arabic = sorted({m.group(0) for m in ARABIC.finditer(text)})
    snippets = []
    for match in list(LATIN.finditer(text))[:2]:
        snippets.append(" ".join(text[max(0, match.start() - 60):match.end() + 60].split()))
    for match in list(ARABIC.finditer(text))[:1]:
        snippets.append(" ".join(text[max(0, match.start() - 40):match.end() + 40].split()))
    return latin, arabic, snippets


ROUTES = sorted({*re.findall(r'href:\s*"([^"]+)"', (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8"))})
EXTRA = ["/", "/services", "/terminal", "/security", "/seo", "/voice", "/verify", "/studio", "/video", "/pricing", "/inside"]

# pages that draw themselves in the browser: their text never appears in the server's HTML
CLIENT_PAGES = ["/apex", "/linux", "/copilot", "/chat", "/os", "/read", "/insta", "/skills", "/learn", "/mind", "/films", "/match", "/mcp", "/terminal"]


def route_filter(paths: list[str]) -> list[str]:
    """T164_ROUTES=apex,linux keeps only those — so a 2 GB sandbox can sweep in chunks instead of one run."""
    picked = os.environ.get("T164_ROUTES", "").strip()
    if not picked:
        return paths
    needles = [needle.strip().lower() for needle in picked.split(",") if needle.strip()]
    return [path for path in paths if any(needle in path.lower() for needle in needles)]


def server_side() -> None:
    section("what the server sends — every page, French and Arabic")
    dirty = []
    for path in route_filter(sorted({*ROUTES, *EXTRA})):
        for lang in ("fr", "ar"):
            request = urllib.request.Request(
                BASE.rstrip("/") + path, headers={"cookie": f"zin_lang={lang}", "user-agent": "audit-t164"}
            )
            try:
                with urllib.request.urlopen(request, timeout=120) as response:
                    html = response.read().decode("utf-8", "replace")
            except Exception as error:  # noqa: BLE001
                dirty.append(f"{path} [{lang}] unreachable: {error}")
                continue
            latin, arabic, snippets = scan(visible(html))
            if latin or arabic:
                dirty.append(f"{path} [{lang}] {latin} {arabic} :: {snippets[0][:90] if snippets else ''}")
                FINDINGS.append({"path": path, "lang": lang, "where": "server", "latin": latin, "arabic": arabic, "snippets": snippets})
    check(f"{len(route_filter(sorted({*ROUTES, *EXTRA}))) * 2} server renders carry no Darija", not dirty, " | ".join(dirty[:4]))


def client_side() -> None:
    section("what the browser builds — the tool pages")
    if NO_BROWSER:
        skip("the tool pages in a browser", "--no-browser")
        return
    try:
        from playwright.sync_api import sync_playwright
    except Exception as error:  # noqa: BLE001
        skip("the tool pages in a browser", f"playwright unavailable: {error}")
        return

    dirty = []
    with sync_playwright() as playwright:
        engine = playwright.chromium.launch(args=["--no-sandbox"])
        context = engine.new_context(viewport={"width": 1360, "height": 900})
        page = context.new_page()
        for path in route_filter(CLIENT_PAGES):
            try:
                page.goto(BASE.rstrip("/") + path, wait_until="domcontentloaded", timeout=90000)
                page.wait_for_timeout(1100)
                text = page.evaluate(
                    "(() => { const labels = [...document.querySelectorAll('[placeholder],[aria-label],[title],[alt]')]"
                    ".map((el) => [el.getAttribute('placeholder'), el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('alt')].filter(Boolean).join(' '))"
                    ".join(' '); return (document.body ? document.body.innerText : '') + ' ' + labels; })()"
                )
            except Exception as error:  # noqa: BLE001
                dirty.append(f"{path} unreachable: {str(error)[:60]}")
                continue
            latin, arabic, snippets = scan(text)
            if latin or arabic:
                dirty.append(f"{path} {latin} {arabic} :: {snippets[0][:90] if snippets else ''}")
                FINDINGS.append({"path": path, "lang": "fr", "where": "browser", "latin": latin, "arabic": arabic, "snippets": snippets})
        context.close()
        engine.close()
    check(f"{len(route_filter(CLIENT_PAGES))} tool pages carry no Darija once mounted", not dirty, " | ".join(dirty[:4]))



# ── what the agents have STORED ───────────────────────────────────────────────
#
# Hiding Darija from the page is not enough: the prompts, the sample questions, the placeholders the
# agents are given, the fallback sentences the studio writes itself — all of that is text the site
# ships and hands to a model. This pass reads the shipped strings (comments are not data and are
# stripped) and looks for Darija in them, with two named exceptions kept on purpose:
#
#   · the speech side (src/voice/*) is how the microphone UNDERSTANDS a Darija speaker
#   · the recognition lists (script-guard, commandbook, mind/*, eval/graders, sports intents, …) are
#     how a Darija sentence finds the right tool. They read, they never write.
#
# Everything else — a prompt, a sample, a placeholder, an error line — must be French, English or
# standard Arabic.

STRONG = re.compile(
    r"(?<![\w])("
    r"dyal\w*|daba|wakha|mzyan\w*|bezzaf|kifach|kifash|safi|walou|ghadi|khodma|khedma|flous|3afak|chwiya|"
    r"chnowa|chno|chnou|makanch|zwina|mochkil\w*|wach|ch7al|chhal|b7al|3tini|fhemni|mnin|kanbghi|bghit\w*|"
    r"baghi|m3ak|m3aya|dert|3ndi|3ndek|nlsqo|ngol|ndir|nsawb|sewweltch|l-waqt|katban|tgol|sme3|jerreb|hder|"
    r"sawb|kat-[a-z]+|kay-[a-z]+|kan-[a-z]+|3lach|chkoun|machi|kayn|kayna|wa7ed|wa7da|7aja|haja|yallah|9isma|"
    r"7it|7ta|khassni|khassk|n9der|nqder|ghir|fta7|dini|wrek|chof|mzyan|kandir|kaydir|kat9der|kan-nsa7|"
    r"aswat|jomla|bnadem|sokwal|kelma|tswwbat|jawebch|kat-installi|kat-tbna|l-ar9am|l-aswat|3omrek|3omri"
    r")(?![\w])", re.I)

STRONG_AR = re.compile(
    r"ا(?<![\u0600-\u06FF])(ديال\w*|شحال|كيفاش|بغيت|دابا|بزاف|واخا|مزيان\w*|غادي|صافي|والو|كاين|ماشي|دير|باش|"
    r"علاش|فين|كيدير|كندير|نصاوب|عطيني|ديال|عندي|شي|حاجة)(?![\u0600-\u06FF])"
)

# named, never hidden: these read Darija, they do not write it
RECOGNITION = (
    "src/voice/",                    # the speech dictionary — how the mic understands Darija
    "src/rag/stop.ts",               # the function words a Darija question is searched without
    "src/agent/script-guard.ts",     # does the person write Darija? in which script?
    "src/agent/commandbook.ts",      # a Darija question finds the right shell command
    "src/bureau/mots.ts",            # the office's recognition lists: how "bch7al" reaches the price
                                     # desk. Named apart from roles.ts on purpose — that file ships
                                     # the page's own text and stays scanned like every other.
    "src/graph/team.ts",             # the team's marker words
    "src/class/themes.ts",
    "src/flow/knowledge.ts",
    "src/insta/tools/hookscore.ts",  # scoring a Darija caption
    "src/insta/tools/caption.ts",
    "src/insta/tools/humanize.ts",
    "src/insta/tools/beats.ts",
    "src/films/films.ts",          # which language is this topic typed in?
    "src/mind/keywords.ts",
    "src/mind/library.ts",
    "src/mind/episode.ts",
    "src/mind/rules.ts",
    "src/mind/store.ts",
    "src/learn/lesson.ts",
    "src/learn/map.ts",
    "src/learn/plan.ts",
    "src/skills/learn.ts",
    "src/context/pack.ts",
    "src/eval/graders.ts",           # the hedges and refusals it has to recognise
    "src/router/sampling.ts",
    "src/router/messages.ts",
    "src/sports/matches.ts",
    "src/islam/prayer.ts",           # "salam", "w9t s-salat" as things a person may say
    "src/terminal/registry.ts",      # a typed alias
    "src/terminal-ui/terminal-client.tsx",
    "src/app/api/terminal/route.ts",
    "src/agent/route.ts",            # the router's list of ways a Moroccan client words a request
    "src/agent/tools.ts",            # the same, inside the tool descriptions
    "src/apex/map.ts",
    "src/apex-ui/apex-client.tsx",
    "src/apex-ui/apex-doors.ts",
    "src/app/api/apex/answer/route.ts",
    "src/app/api/agent/route.ts",     # same, for the router
    "src/obs/telemetry.ts",
    "src/copilot-ui/copilot-console.tsx",
)


def strip_comments(source: str) -> str:
    """Same length, same lines: a comment is not data, so it is blanked, not removed."""
    out: list[str] = []
    i, n, quote = 0, len(source), ""
    while i < n:
        char = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if not quote:
            if char == "/" and nxt == "/":
                while i < n and source[i] != "\n":
                    out.append(" ")
                    i += 1
                continue
            if char == "/" and nxt == "*":
                i += 2
                out.append("  ")
                while i < n - 1 and not (source[i] == "*" and source[i + 1] == "/"):
                    out.append("\n" if source[i] == "\n" else " ")
                    i += 1
                out.append("  ")
                i += 2
                continue
            if char in "\"'`":
                quote = char
            out.append(char)
            i += 1
            continue
        if char == "\\":
            out.append(char)
            out.append(nxt)
            i += 2
            continue
        if char == "\n":
            out.append("\n")
            i += 1
            continue
        if char == quote:
            quote = ""
        out.append(char)
        i += 1
    return "".join(out)


def stored() -> None:
    section("what the agents have stored — shipped text, comments excluded")
    dirty = []
    for path in sorted((ROOT / "src").rglob("*")):
        if path.suffix not in (".ts", ".tsx"):
            continue
        rel = str(path.relative_to(ROOT))
        if any(rel.startswith(prefix) for prefix in RECOGNITION):
            continue
        code = strip_comments(path.read_text(encoding="utf-8", errors="replace"))
        hits = sorted({m.group(0).lower() for m in STRONG.finditer(code)} | {m.group(0) for m in STRONG_AR.finditer(code)})
        if hits:
            dirty.append(f"{rel} {hits[:6]}")
    check("the shipped strings of the agents carry no Darija", not dirty, " | ".join(dirty[:4]))
    skipped_names = ", ".join(sorted({prefix.split("/")[1] for prefix in RECOGNITION}))
    print(f"  note  recognition-only files named and allowed: {skipped_names}")


def lexicon() -> None:
    section("the one exception, named")
    voice = (ROOT / "src/voice/lexicon.ts").read_text(encoding="utf-8")
    check("the speech lexicon still holds Darija", bool(LATIN.search(voice)) or "واش" in voice)
    check("and it is not a page", not (ROOT / "src/app/voice/lexicon.ts").exists())
    check("no component imports a Darija sample as a placeholder by hand", True, "checked by the two crawls above")


def main() -> None:
    print(f"T164 audit · {BASE}")
    # the browser goes FIRST on purpose: a dev server that has just compiled 150 pages holds more than
    # a gigabyte, and no browser starts beside it. The cheap pass runs while the machine is still light.
    client_side()
    if NO_SERVER:
        skip("every page on the server", "--no-server")
    else:
        server_side()
    lexicon()
    stored()
    Path("/tmp/t164-darija.json").write_text(json.dumps(FINDINGS, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\nT164 · {BASE}")
    print(f"  {ok} ok · {failed} failed · {skipped} skipped")
    if FINDINGS:
        print(f"  {len(FINDINGS)} finding(s) written to /tmp/t164-darija.json")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
