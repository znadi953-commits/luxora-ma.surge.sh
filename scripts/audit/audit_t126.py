"""T126 audit — the library: a knowledge base the studio reads before it answers.

The ask, in the owner's words: the agent must have a library it learns and reads from before it
answers, keyed in Arabic and English, so it becomes an agent like no other — "باكاغر" and "دماغ ديال
إنسان", not a model guessing from its own memory.

So four things have to be true, and each check below belongs to one of them:

  IT EXISTS     a corpus built from this repository's own methods, tools and pages — not a promise
  IT IS READABLE one index, four languages: an Arabic or Darija question finds the English document
  IT IS READ    the agent gets the passages before it writes (retrieval in the route, not a hope that
                a free model calls the tool), and a matched method is followed, not summarised
  IT IS HONEST  it is public and searchable at /brain, counted from the corpus, and it says when it has
                nothing instead of inventing a source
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


library = (ROOT / "src/mind/library.ts").read_text(encoding="utf-8")
keywords = (ROOT / "src/mind/keywords.ts").read_text(encoding="utf-8")
tools = (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8")
agent = (ROOT / "src/app/api/agent/route.ts").read_text(encoding="utf-8")
route = (ROOT / "src/app/api/brain/route.ts").read_text(encoding="utf-8")
page = (ROOT / "src/app/brain/page.tsx").read_text(encoding="utf-8")
client = (ROOT / "src/brain-ui/brain-client.tsx").read_text(encoding="utf-8")
css = (ROOT / "src/brain-ui/brain.css").read_text(encoding="utf-8")
sitemap = (ROOT / "src/nav/sitemap.ts").read_text(encoding="utf-8")
nav = (ROOT / "src/app-shell/app-nav.tsx").read_text(encoding="utf-8")
proxy = (ROOT / "src/proxy.ts").read_text(encoding="utf-8")
skills = (ROOT / "src/skills/library.ts").read_text(encoding="utf-8")
voices = (ROOT / "src/voice/edge-voices.ts").read_text(encoding="utf-8")
lexicon = (ROOT / "src/voice/lexicon.ts").read_text(encoding="utf-8")

# ── 1. it exists, and it is built from the repository itself ────────────────
check('import { TOOLS } from "@/agent/tools"' in library, "the tools come from the real registry")
check('import { PLACES } from "@/nav/sitemap"' in library, "the pages come from the real sitemap")
check('import { SKILLS } from "@/skills/library"' in library, "the methods come from the real briefs")
check("buildCorpus" in library, "there is a corpus builder")
check('id: `method:${skill.id}`' in library and 'id: `tool:${tool.name}`' in library and 'id: `page:${place.href}`' in library,
      "every document has a stable, typed id")
check("score" in library and "why" in library, "a hit carries its score and why it matched")
check("k1" in library and "idf" in library, "BM25-ish ranking, not a substring scan")

# the build must be LAZY: a top-level build inside the tools→library→tools cycle killed the build
check("export const LIBRARY: Doc[] = buildCorpus();" not in library, "the corpus is not built at import time (TDZ guard)")
check("export function LIBRARY()" in library and "if (!corpus) corpus = buildCorpus();" in library, "the corpus is built on first use, once")
check("if (!indexCache) indexCache = buildIndex(LIBRARY());" in library, "the index is built on first use, once")

# brain_search is the door, not a document: leaving it in made it the top hit for everything
check('if (tool.name === "brain_search") continue;' in library, "brain_search is excluded from its own corpus")

# ── 2. it is readable in four languages ────────────────────────────────────
for folding, label in [("[أإآٱ]", "hamza forms"), ("ى/g", "alef maqsura"), ("ة/g", "ta marbuta"), ("AR_DIACRITICS", "tashkeel")]:
    check(folding in library, f"the tokeniser folds {label}")
check("AR_GLOSSARY" in keywords and "EN_GLOSSARY" in keywords, "both directions of the bridge exist")
rows = len(re.findall(r'^  "[^"]+": \[', keywords, re.M))
check(rows > 120, f"the glossary has real coverage ({rows} rows)")
for word in ["لوغو", "منافس", "تسويق", "شحال", "افحص", "امن", "شعار", "زبون"]:
    check(f'"{word}"' in keywords, f"the glossary carries «{word}»")
check("expandToken" in library and "0.55" in library, "a bridged word counts for less than a literal match")

# ── 3. the agent reads it ────────────────────────────────────────────────
check("searchLibrary(lastUser.content" in agent, "the question is searched before the first token")
check("libraryBrief(" in agent, "the passages go into the prompt, not just the ids")
check("hit.score >= 4" in agent, "a weak match is not injected as if it were knowledge")
check("topMethod" in agent and "FOLLOW THE METHOD" in agent, "a matched method is followed, with its own output shape")
check("brain_search" in tools, "the tool still exists for a deeper look")
check("Searches Zin's own library" in tools, "the tool says what it searches")
check("registerTail(register)" in agent, "the register is repeated last (the library block arrives after the prompt)")
check("READ" in agent.upper() and "libraryBlock" in agent, "the block is wired into the messages")

# ── 4. it is honest and reachable ────────────────────────────────────────
check('"/brain",' in proxy, "/brain is public (nothing of anyone's in it)")
check('"/api/brain",' in proxy, "/api/brain is public, or the page cannot work")
check('href: "/brain"' in sitemap, "/brain is in the sitemap (T114 rule)")
check("brain" in nav, "the nav's page union knows /brain")
check("libraryStats()" in page and "BrainClient stats" in page, "the page counts the corpus on the server")
check("robots: { index: false" in page, "the page stays noindex")
check("stats.methods" in client and "stats.words" in client, "the numbers on the page come from the corpus")
check("matched on" in client, "a result shows why it matched")
check("لا شيء في المكتبة يطابق" in client, "an empty search says so instead of inventing a source")
check(".br-card" in css and ".br-field input" in css, "the page is styled by its own sheet")
check("stats" in route and "hint" in route, "an empty query returns the stats and a hint")

# the three briefs this task added, because a real question had no document to land on
for brief, why in [("logo-brief", "«دير لي شعار»"), ("competitor-analysis", "«تحليل منافس»"), ("qa-testing", "«playwright test»")]:
    check(f'id: "{brief}"' in skills, f"the library gained a {brief} brief ({why} had no document)")

# ── 5. the Darija voice and the words it is handed (T126b) ──────────────
# The owner heard the Darija read and said the speaker was bad. Two causes, both fixed here: the
# voice, and the text it was given. Both are pinned so a later edit cannot quietly undo the choice.
check('darija: "ar-DZ-AminaNeural"' in voices, "Darija defaults to the voice the owner chose (Amina)")
check('darija: "ar-DZ-AminaNeural"' in voices.split("ZIN_VOICE")[1], "Zin's own voice uses it too")
check('{ id: "ar-DZ-AminaNeural"' in voices, "it is first in the list a person picks from")
for alt in ["ar-DZ-IsmaelNeural", "ar-TN-HediNeural", "ar-TN-ReemNeural"]:
    check(f'"{alt}"' in voices, f"the alternative {alt} stays available")
check("ANSWER_NOUNS" in lexicon, "the Darija dictionary gained the nouns of a real answer")
for latin, arabic in [("khata", "خطوة"), ("smiya", "سمية"), ("makla", "ماكلة"), ("athmina", "أثمنة"), ("y9edro", "يقدرو")]:
    check(f'"{latin}": "{arabic}"' in lexicon, f"«{latin}» is read as {arabic}")
check('"whatsapp":' not in lexicon and '"whatsapp"' in lexicon, "a brand is still left in Latin (the T124 rule)")

# ── live ────────────────────────────────────────────────────────────────
BASE = "http://127.0.0.1:3000"
try:
    with urllib.request.urlopen(f"{BASE}/api/brain", timeout=20) as response:
        empty = json.load(response)
    live = True
except Exception:
    live = False

if live:
    stats = empty.get("stats", {})
    check(empty.get("ok") is True and not empty.get("results"), "an empty query returns stats, no results")
    check(stats.get("methods", 0) >= 45, f"the live library has its methods ({stats.get('methods')})")
    check(stats.get("tools", 0) >= 55, f"the live library has its tools ({stats.get('tools')})")
    check(stats.get("pages", 0) >= 60, f"the live library has its pages ({stats.get('pages')})")
    check(stats.get("words", 0) > 8_000, f"the live library has real words ({stats.get('words')})")
    check(stats.get("total") == stats.get("methods", 0) + stats.get("tools", 0) + stats.get("pages", 0),
          "the total is the sum of its parts (nobody typed a number)")

    # a question in each language, and the document a good employee would open first
    EXPECT = [
        ("كيف أبني موقع لمطعم", "tool:build_website", "Arabic → the site builder"),
        ("بغيت نعرف كيفاش ندير شعار", "method:logo-brief", "Darija → the logo brief"),
        ("تحليل منافس", "method:competitor-analysis", "Arabic → the competitor brief"),
        ("audit my site security", "page:/security", "English → the security page"),
        ("voice darija", "page:/voice", "English → the voice page"),
        ("seo audit", "page:/seo", "English → the SEO page"),
        ("شحال نبيع الخدمة", "method:pricing", "Darija → the pricing brief"),
        ("playwright test", "method:qa-testing", "English → the QA brief"),
    ]
    for query, want, why in EXPECT:
        url = f"{BASE}/api/brain?q={urllib.parse.quote(query)}&k=3"
        with urllib.request.urlopen(url, timeout=40) as response:
            hits = json.load(response).get("results", [])
        top = hits[0]["id"] if hits else "none"
        check(top == want, f"{why}: «{query}» → {want} (got {top})")
        check(all(hit["kind"] in ("method", "tool", "page") for hit in hits), f"«{query}» returns only real kinds")
        check(all(hit["why"] for hit in hits), f"«{query}» says why each hit matched")

    # the page a person can open
    with urllib.request.urlopen(f"{BASE}/brain", timeout=60) as response:
        html = response.read().decode("utf-8", "replace")
    check("المكتبة" in html or "الدماغ" in html, "the page renders its Arabic heading")
    check("br-field" in html, "the page ships its search box")
    check(f'{stats.get("methods")}' in html, "the page prints the real method count")

    # the Darija voice, heard through the same route the page uses
    darija = "Salam, hadi khata basita bach tsawb site l restaurant dyalek."
    query = urllib.parse.urlencode({"text": darija, "register": "darija"})
    with urllib.request.urlopen(f"{BASE}/api/voice/say?{query}", timeout=180) as response:
        used = response.headers.get("x-zin-voice-edge-voice", "")
        said = urllib.parse.unquote(response.headers.get("x-zin-voice-read", ""))
    check(used == "ar-DZ-AminaNeural", f"the Darija read uses Amina (got {used})")
    check("خطوة" in said, f"«khata» is read as خطوة ({said[:40]})")
    check("سيت" in said, "«site» is read as an Arabic word, not left in Latin")
    check(len(re.findall(r"[\u0600-\u06FF]", said)) > len(re.findall(r"[A-Za-z]", said)),
          "the read is mostly Arabic letters")
else:
    print("  (no dev server on :3000 — live checks skipped)")

print(f"\n{ok} checks passed, {len(bad)} failed" + ("" if live else "  [static only]"))
for line in bad:
    print("  FAIL", line)
sys.exit(1 if bad else 0)
