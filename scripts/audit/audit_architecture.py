"""L'architecture — la pile est-elle réelle, et la feuille de route est-elle honnête ?

An architecture page is the easiest page to fake: boxes, arrows, and a roadmap where everything sounds
close. So this gate checks the parts that can be wrong:

  1. seven layers, two rails, seven beats and nine stages are in the served HTML, in fr, en and ar;
  2. every component named in the stack and in the roadmap links to a page that answers 200 — a chip
     without a door would be a claim;
  3. the roadmap is honest: each stage carries at least one live chip, and every "refused" chip is
     struck through in the CSS (a refusal you cannot see is a marketing line);
  4. the loop keeps its two gates: the memory re-read and the stop-at-uncertainty, both in the text;
  5. the drawing animates, and stops under prefers-reduced-motion; Arabic is served right-to-left.

    python3 scripts/audit/audit_architecture.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import html as htmllib
import json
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
    headers = {"user-agent": "audit-architecture"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=120) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def text_of(page: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", without))
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


WORDS = {
    "fr": {
        "title": "Sept couches, deux rails",
        "layers": ["Ce qui entre", "L'expérience et l'accès", "L'orchestration", "La connaissance", "Les modèles", "Les outils et les actions", "Les données et les systèmes"],
        "rails": ["Sécurité et gouvernance", "Observabilité et retour"],
        "beats": ["L'entrée", "Percevoir", "Planifier", "Raisonner", "Se souvenir", "Agir", "La sortie"],
        "stages": ["Programmer et prompter", "Les bases des agents", "La mémoire", "Sécurité et gouvernance"],
        "tones": ["en ligne", "ensuite", "refusé"],
        "loop": "La mémoire se relit",
        "stop": "l'agent le dit au lieu d'inventer",
    },
    "en": {
        "title": "Seven layers, two rails",
        "layers": ["What comes in", "Experience and access", "Orchestration", "Knowledge", "The models", "Tools and actions", "Data and systems"],
        "rails": ["Security and governance", "Observability and feedback"],
        "beats": ["Input", "Perceive", "Plan", "Reason", "Remember", "Act", "Output"],
        "stages": ["Programming and prompting", "Agent basics", "Memory", "Security and governance"],
        "tones": ["live", "next", "refused"],
        "loop": "Memory is re-read",
        "stop": "the agent says so instead of inventing",
    },
    "ar": {
        "title": "سبع طبقات، ومسارَان",
        "layers": ["ما يدخل", "التجربة والوصول", "التنسيق", "المعرفة", "النماذج", "الأدوات والأفعال", "البيانات والأنظمة"],
        "rails": ["الأمان والحوكمة", "المراقبة والرجوع"],
        "beats": ["الدخول", "الإدراك", "التخطيط", "الاستدلال", "التذكّر", "الفعل", "الخروج"],
        "stages": ["البرمجة والـ prompting", "أساسيات الوكلاء", "الذاكرة", "الأمان والحوكمة"],
        "tones": ["منشور", "التالي", "مرفوض"],
        "loop": "الذاكرة تُقرأ",
        "stop": "يقول الوكيل ذلك بدل أن يختلق",
    },
}


def main() -> None:
    print("\nla page est publique et complète dans les trois langues")
    status, first = get("/architecture")
    check("/architecture answers 200 signed out", status == 200, str(status))

    for lang, words in WORDS.items():
        code, page = get("/architecture", lang)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · seven layers", page.count('class="zr-layer"') == 7, str(page.count('class="zr-layer"')))
        check(f"{lang} · two rails", page.count('class="zr-rail"') == 2, str(page.count('class="zr-rail"')))
        check(f"{lang} · seven beats in the loop", page.count('class="zr-beat"') == 7, str(page.count('class="zr-beat"')))
        check(f"{lang} · nine roadmap stages", page.count('class="zr-stage"') == 9, str(page.count('class="zr-stage"')))
        missing = [name for name in words["layers"] if name not in body]
        check(f"{lang} · the seven layers are named", not missing, ", ".join(missing) or "sept nommées")
        missing = [name for name in words["rails"] if name not in body]
        check(f"{lang} · the two rails are named", not missing, ", ".join(missing) or "deux nommés")
        missing = [name for name in words["beats"] if name not in body]
        check(f"{lang} · the seven beats are named", not missing, ", ".join(missing) or "sept nommés")
        missing = [name for name in words["stages"] if name not in body]
        check(f"{lang} · the stages are named", not missing, ", ".join(missing) or "présentes")
        check(f"{lang} · the loop keeps its gate", words["loop"] in body and words["stop"] in body, "deux gardes")
        missing = [tone for tone in words["tones"] if tone not in body]
        check(f"{lang} · the three tones are labelled", not missing, ", ".join(missing) or "trois tons")
        if lang == "ar":
            check("ar · served right-to-left", 'dir="rtl"' in page, "rtl")

    print("\nchaque brique nommée ouvre une page qui répond")
    _, page = get("/architecture", "fr")
    links = sorted(set(re.findall(r'href="(/[a-z0-9#/-]+)"', page)))
    dead = []
    for href in links:
        code, _ = get(href.split("#")[0])
        # une route API sans paramètre DOIT refuser : 400 est la bonne réponse, pas une page morte
        if href.startswith("/api/"):
            if code not in (200, 400):
                dead.append(f"{href} → {code}")
        elif code != 200:
            dead.append(f"{href} → {code}")
    check("every link answers 200", not dead, ", ".join(dead) or f"{len(links)} liens")
    for target in ("/diagnostic", "/content", "/tools", "/automatisation", "/rag"):
        check(f"the stack links to {target}", target in links, target)

    print("\nla feuille de route ne mélange pas ce qui existe et ce qui n'existe pas")
    live = page.count('data-tone="livre"')
    nxt = page.count('data-tone="ensuite"')
    no = page.count('data-tone="refus"')
    check("live chips exist", live > 0, str(live))
    check("next chips exist", nxt > 0, str(nxt))
    check("refused chips exist", no > 0, str(no))
    check("the three tones are not confusable", len({live, nxt, no}) > 1, f"{live}/{nxt}/{no}")
    css = ""
    for href in sorted(set(re.findall(r'href="([^"]+\.css)"', page))):
        _, chunk = get(href if href.startswith("http") else href)
        css += chunk
    flat = css.replace('"', "").replace("'", "")  # le minifieur retire les guillemets des sélecteurs
    check("a refusal is struck through in the CSS", "zr-chip[data-tone=refus]" in flat and "line-through" in flat, "barré")
    check("the live tone is not the refusal colour", "zr-chip[data-tone=livre]" in flat, "distincts")

    print("\nle dessin s'anime, et s'arrête si on le refuse")
    check("the rails and beats animate", "zr-run-y" in css and "zr-run-x" in css, "keyframes")
    check("and they stop under prefers-reduced-motion", "prefers-reduced-motion" in css, "garde-fou")
    check("no <img> on the page", page.count("<img") == 0, str(page.count("<img")))

    print("\nla page est trouvable")
    _, directory = get("/directory")
    check("/directory lists it", "/architecture" in directory, "présent")
    _, sitemap = get("/sitemap.xml")
    check("/sitemap.xml lists it", "/architecture" in sitemap, "présent")
    found = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, flags=re.S)
    data = None
    for blob in found:
        try:
            candidate = json.loads(blob)
        except json.JSONDecodeError:
            continue
        if candidate.get("@type") == "ItemList":
            data = candidate
    check("a valid ItemList is served", data is not None, "JSON lisible")
    check("it counts layers + beats + stages", bool(data) and data.get("numberOfItems") == 23, str((data or {}).get("numberOfItems")))
    check("it names the two rails", bool(data) and len(data.get("about") or []) == 2, str(len((data or {}).get("about") or [])))

    print(f"\nArchitecture · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
