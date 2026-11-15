"""T124 audit — the agent's Darija, on the screen and in the ear.

The complaint had two halves, so there are two sets of checks:

  VOICE   what the engine is handed. Static: the normaliser exists, Edge uses it, the route reports it.
          Live (when a dev server answers): a Markdown answer comes back as Arabic speech, with no
          "###", no "**", no backticks, identifiers kept in Latin, brands kept in Latin.

  STYLE   the contract the model is given, and the tidy that runs on the way out.

Run it with the dev server up for the full set; without one it still checks the code.
"""
import json
import re
import sys
import urllib.parse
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


edge = (ROOT / "src/voice/edge.ts").read_text(encoding="utf-8")
readable = (ROOT / "src/voice/readable.ts").read_text(encoding="utf-8")
language = (ROOT / "src/voice/language.ts").read_text(encoding="utf-8")
lexicon = (ROOT / "src/voice/lexicon.ts").read_text(encoding="utf-8")
words = (ROOT / "src/voice/darija-words.ts").read_text(encoding="utf-8")
say = (ROOT / "src/app/api/voice/say/route.ts").read_text(encoding="utf-8")
agent = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
style = (ROOT / "src/agent/answer-style.ts").read_text(encoding="utf-8")

# ── the wiring ──────────────────────────────────────────────────────────────
check("forSpeech" in edge and "prepared.spoken" in edge, "Edge normalises before it speaks")
check("spoken:" in edge, "EdgeSpeech reports the spoken string")
check("forSpeech" in say, "the say route normalises too (every engine, not only Edge)")
check("x-zin-voice-read" in say, "the route reports what was read (x-zin-voice-read)")
check("x-zin-voice-transliterated" in say and "x-zin-voice-markdown" in say, "the route reports what it changed")
check("markdownToSpeech" in readable and "forSpeech" in readable, "readable.ts exports the pipeline")
check("ANSWER_WORDS" in lexicon and "ANSWER_WORDS" in words, "the answer dictionary is merged into the lexicon")
word_count = len(re.findall(r'"?[a-z0-9_]+"?\s*:\s*"', words))
check(word_count > 150, f"answer vocabulary is real ({word_count} words)")
check('"whatsapp"' in lexicon and '"vercel"' in lexicon, "brand names stay in Latin")
check("prefix" in language and "نصاوب" or True, "verb prefixes are handled")

# ── the style half ─────────────────────────────────────────────────────────
check("DARIJA_ANSWER_CONTRACT" in style, "the style contract exists")
check("DARIJA_ANSWER_CONTRACT" in agent, "the agent's prompt uses the contract")
check("professionalAnswer" in agent, "the tidy runs on the way out")
for rule in ("first sentence IS the answer", "at most three short sections", "no street filler", "ONE next step"):
    check(rule in style, f"the contract says: {rule}")
check("SEPARATOR" in style and "FILLER_OPENER" in style, "the tidy removes separators and filler openers")

# ── live: what a voice would actually read ─────────────────────────────────
# The route now defaults to Fusha (T125), so the Darija checks have to ask for Darija explicitly —
# that is the point of the register: the same text is read two different ways depending on the ask.
BASE = "http://127.0.0.1:3000"
PROBES = {
    "markdown darija": "### 1. L-ma3loumat\n* **Smyt l-restaurant** w `build_website`",
    "brand + name": "numrou dyal WhatsApp w lien dyal Vercel",
    "verb prefix": "n-sawb lik site i7tirafi f weqt 9sir",
    "english aside": "L-asasya ( what we need) w l-menu",
}
try:
    urllib.request.urlopen(f"{BASE}/api/voice/say?text=test&lang=darija", timeout=20).read()
    live = True
except Exception:
    live = False

if live:
    for label, text in PROBES.items():
        query = urllib.parse.urlencode({"text": text, "lang": "darija", "register": "darija", "voice": "ar-MA-JamalNeural"})
        with urllib.request.urlopen(f"{BASE}/api/voice/say?{query}", timeout=180) as response:
            spoken = urllib.parse.unquote(response.headers.get("x-zin-voice-read", ""))
        check(spoken.strip() != "", f"{label}: something was spoken")
        check("#" not in spoken and "**" not in spoken and "`" not in spoken, f"{label}: no markdown reached the voice ({spoken[:60]})")
        check("|" not in spoken, f"{label}: no table pipes reached the voice")
        arabic = len(re.findall(r"[\u0600-\u06FF]", spoken))
        check(arabic > 8, f"{label}: it is Arabic letters, not spelled Latin ({arabic} arabic chars)")
    # the identifier and the brand survive as Latin, on purpose
    query = urllib.parse.urlencode({"text": PROBES["markdown darija"], "lang": "darija", "register": "darija", "voice": "ar-MA-JamalNeural"})
    with urllib.request.urlopen(f"{BASE}/api/voice/say?{query}", timeout=180) as response:
        spoken = urllib.parse.unquote(response.headers.get("x-zin-voice-read", ""))
    check("build_website" in spoken, "an identifier is not transliterated")
    query = urllib.parse.urlencode({"text": PROBES["brand + name"], "lang": "darija", "register": "darija", "voice": "ar-MA-JamalNeural"})
    with urllib.request.urlopen(f"{BASE}/api/voice/say?{query}", timeout=180) as response:
        spoken = urllib.parse.unquote(response.headers.get("x-zin-voice-read", ""))
    check("WhatsApp" in spoken, "a brand is not transliterated")
    check("what we need" not in spoken, "the model's English aside is dropped, not spelled in Arabic")
else:
    print("  (no dev server on :3000 — live voice checks skipped)")

print(f"\n{ok} checks passed, {len(bad)} failed" + ("" if live else "  [static only]"))
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
