"""Le guide express — la fiche tient-elle debout sans JavaScript, et ne promet-elle rien de faux ?

A reference sheet is the page most likely to rot: it says “click here” long after the page moved. So
this gate walks every link on the sheet and counts the five blocks:

  1. /guide is public, and the same in fr, en and ar (Arabic right-to-left);
  2. the five numbered blocks, the four ways, the five modes, the three fixes and the seven layers are
     in the served HTML — a sheet you can print has to be readable printed;
  3. every link on the sheet answers 200: a reference that points at a dead page is worse than none;
  4. the annotated mock-up has its three parts, and the explanation of each is in the HTML (not only
     in the click handler);
  5. no <img>, every icon is an inline <svg>, and the sheet has a print stylesheet.

    python3 scripts/audit/audit_guide.py https://luxora-studio-blush.vercel.app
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
    headers = {"user-agent": "audit-guide"}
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
        "title": "GUIDE EXPRESS",
        "blocks": ["Comment y accéder", "Comment parler au studio", "Connaître l'interface", "Les modes et les outils", "En cas de problème"],
        "ways": ["Écrire", "Joindre", "Demander", "Continuer"],
        "modes": ["Diagnostic", "Contenu", "Séquence", "Automatisation", "Outils"],
        "issues": ["Le site ne répond pas", "Impossible d'entrer", "La réponse ne vous va pas"],
        "parts": ["La colonne des pages", "La fenêtre du milieu", "Le panneau de droite"],
        "layer": "La porte humaine",
    },
    "en": {
        "title": "QUICK GUIDE",
        "blocks": ["How to get in", "How to talk to the studio", "Know the interface", "Modes and tools", "If something goes wrong"],
        "ways": ["Write", "Attach", "Ask", "Continue"],
        "modes": ["Diagnostic", "Content", "Sequence", "Automation", "Tools"],
        "issues": ["The site is not answering", "Cannot sign in", "The answer is not what you expected"],
        "parts": ["The column of pages", "The middle window", "The right panel"],
        "layer": "The human gate",
    },
    "ar": {
        "title": "الدليل السريع",
        "blocks": ["كيف تدخل", "كيف تتحدّث مع الاستوديو", "تعرّف على الواجهة", "الأوضاع والأدوات", "إذا حدثت مشكلة"],
        "ways": ["اكتب", "أرفق", "اطلب", "واصِل"],
        "modes": ["التشخيص", "المحتوى", "التسلسل", "الأتمتة", "الأدوات"],
        "issues": ["الموقع لا يستجيب", "لا تستطيع الدخول", "الجواب ليس ما توقّعته"],
        "parts": ["عمود الصفحات", "النافذة الوسطى", "اللوحة اليمنى"],
        "layer": "البوابة البشرية",
    },
}


def main() -> None:
    print("\nla fiche est publique, et la même dans les trois langues")
    status, first = get("/guide")
    check("/guide answers 200 signed out", status == 200, str(status))
    check("it is not a login redirect", "/login" not in first[:2000], "public")

    for lang, words in WORDS.items():
        code, page = get("/guide", lang)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · the sheet has a title", words["title"] in body, words["title"])
        check(f"{lang} · five numbered blocks", page.count('class="zc-num"') == 5, str(page.count('class="zc-num"')))
        missing = [name for name in words["blocks"] if name not in body]
        check(f"{lang} · the five blocks are named", not missing, ", ".join(missing) or "cinq présents")
        check(f"{lang} · four ways in", page.count('class="zc-way"') == 4, str(page.count('class="zc-way"')))
        missing = [name for name in words["ways"] if name not in body]
        check(f"{lang} · the four ways are named", not missing, ", ".join(missing) or "quatre nommées")
        check(f"{lang} · five modes with their tool", page.count('class="zc-mode-text"') == 5, str(page.count('class="zc-mode-text"')))
        missing = [name for name in words["modes"] if name not in body]
        check(f"{lang} · the five modes are named", not missing, ", ".join(missing) or "cinq nommés")
        check(f"{lang} · three fixes", page.count('class="zc-issue"') == 3, str(page.count('class="zc-issue"')))
        missing = [name for name in words["issues"] if name not in body]
        check(f"{lang} · the three problems are named", not missing, ", ".join(missing) or "trois nommés")
        check(f"{lang} · the seven layers are on the sheet", page.count('class="zc-key-row"') == 7 and words["layer"] in body, "sept lignes")
        missing = [name for name in words["parts"] if name not in body]
        check(f"{lang} · the mock-up's three parts are named", not missing, ", ".join(missing) or "trois parties")
        check(f"{lang} · the two tips are served", page.count('class="zc-tip"') == 2, str(page.count('class="zc-tip"')))
        if lang == "ar":
            check("ar · served right-to-left", 'dir="rtl"' in page, "rtl")

    print("\nchaque lien de la fiche mène à une page qui répond")
    _, page = get("/guide", "fr")
    links = sorted(set(re.findall(r'href="(/[a-z0-9#/-]+)"', page)))
    dead = []
    for href in links:
        code, _ = get(href.split("#")[0])
        if code != 200:
            dead.append(f"{href} → {code}")
    check("every link answers 200", not dead, ", ".join(dead) or f"{len(links)} liens")
    for target in ("/diagnostic", "/content", "/sequence", "/automatisation", "/tools"):
        check(f"the sheet links to {target}", target in links, target)

    print("\nla maquette est une maquette, pas une capture")
    check("the mock-up is HTML, not an image", page.count('class="zc-ui-window"') == 1 and page.count("<img") == 0, "DOM")
    check("its three parts are buttons", page.count('class="zc-ui-part zc-ui-') == 3, str(page.count('class="zc-ui-part zc-ui-')))
    check("the three explanations are in the HTML", all(name in text_of(page) for name in WORDS["fr"]["parts"]), "trois textes")

    print("\nla feuille se dessine en code, et s'imprime")
    check("no <img> on the sheet", page.count("<img") == 0, str(page.count("<img")))
    check("the icons are inline svg", page.count("<svg") >= 14, str(page.count("<svg")))
    css = ""
    for href in sorted(set(re.findall(r'href="([^"]+\.css)"', page))):
        _, chunk = get(href if href.startswith("http") else href)
        css += chunk
    check("the sheet styles ship", ".zc-card" in css, "zc-* présent")
    check("it has a print stylesheet", "@media print" in css, "print")
    check("the blocks are toned, not flat", ".zc-card[data-tone=" in css, "quatre tons")

    print("\nla fiche est trouvable")
    _, directory = get("/directory")
    check("/directory lists it", "/guide" in directory, "présent")
    _, sitemap = get("/sitemap.xml")
    check("/sitemap.xml lists it", "/guide" in sitemap, "présent")
    found = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, flags=re.S)
    how = None
    for blob in found:
        try:
            candidate = json.loads(blob)
        except json.JSONDecodeError:
            continue
        if candidate.get("@type") == "HowTo":
            how = candidate
    check("a HowTo is described", how is not None, "JSON-LD lisible")
    check("it holds nine steps (four ways + five modes)", bool(how) and len(how.get("step") or []) == 9, str(len((how or {}).get("step") or [])))

    print(f"\nGuide · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
