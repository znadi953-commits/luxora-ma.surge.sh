"""L'automatisation — is the demo/production difference real, and does the page keep its refusals?

The page's only argument is that a screenshot shows two layers and a system needs seven. So the gate
counts them, in the served HTML, in three languages:

  1. seven layers, three cases, six questions, three refusals — the same in fr, en and ar;
  2. the switch exists and starts in production, so a reader with no JavaScript still gets the seven
     (the demo state is the thing you press, not the thing you get);
  3. the five layers the demo lacks are really the production ones — checked by name, not by count;
  4. the money is honest: the page links to the custom-tool offer and the quote form, and does not
     print a price it cannot back;
  5. the three refusals are named, and Indexing API correction is on the page (the mistake every
     template makes).

    python3 scripts/audit/audit_automation.py https://luxora-studio-blush.vercel.app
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
    headers = {"user-agent": "audit-automation"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=90) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def text_of(page: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", without))
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


LANG = {
    "fr": {
        "title": "sept couches",
        "layers": ["Le déclencheur", "Les actions", "La poignée d'erreur", "Le retry", "L'alerte", "La trace et le coût", "La porte humaine"],
        "prod": "La production",
        "demo": "La démo",
        "refusals": ["Le scraping de prospects", "La publication automatique sur cinq comptes", "L'agent qui envoie et publie sans approbation"],
        "indexing": "JobPosting",
        "tools": ["WhatsApp", "Google Drive", "Lecture d'image", "Google Sheets", "File humaine", "Réponse"],
        "rails": ["Branche d'erreur", "Retry + clé", "Alerte + chien de garde", "Trace + coût"],
        "tally": "nœuds",
        "build": "Ajouter les pièces au workflow",
    },
    "en": {
        "title": "seven layers",
        "layers": ["The trigger", "The actions", "The error branch", "Retry", "The alert", "The trace and the cost", "The human gate"],
        "prod": "Production",
        "demo": "The demo",
        "refusals": ["Scraping prospects", "Automatic posting to five accounts", "The agent that sends and posts without approval"],
        "indexing": "JobPosting",
        "tools": ["WhatsApp", "Google Drive", "Image read", "Google Sheets", "Human queue", "Reply"],
        "rails": ["Error branch", "Retry + key", "Alert + watchdog", "Trace + cost"],
        "tally": "nodes",
        "build": "Add the pieces to the workflow",
    },
    "ar": {
        "title": "سبع طبقات",
        "layers": ["المُشغّل", "الأفعال", "فرع الخطأ", "إعادة المحاولة", "التنبيه", "الأثر والتكلفة", "البوابة البشرية"],
        "prod": "الإنتاج",
        "demo": "العرض التجريبي",
        "refusals": ["سحب بيانات العملاء المحتملين", "النشر التلقائي على خمسة حسابات", "الوكيل الذي يرسل وينشر بلا موافقة"],
        "indexing": "JobPosting",
        "tools": ["واتساب", "Google Drive", "قراءة الصورة", "Google Sheets", "طابور بشري", "الردّ"],
        "rails": ["فرع الخطأ", "إعادة المحاولة + المفتاح", "تنبيه + حارس الصمت", "الأثر والتكلفة"],
        "tally": "عقدة",
        "build": "أضف القطع إلى سير العمل",
    },
}


def main() -> None:
    print("\nla page est publique, complète, et la même dans les trois langues")
    status, first = get("/automatisation")
    check("/automatisation answers 200 signed out", status == 200, str(status))
    check("it is not a login redirect", "/login" not in first[:2000], "public")

    for lang, words in LANG.items():
        code, page = get("/automatisation", lang)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · seven layers", page.count('class="za-layer"') == 7, str(page.count('class="za-layer"')))
        check(f"{lang} · three cases", page.count('class="za-case"') == 3, str(page.count('class="za-case"')))
        check(f"{lang} · three refusals", page.count('class="za-why"') == 3, str(page.count('class="za-why"')))
        list_html = re.search(r'class="za-question-list">(.*?)</ol>', page, flags=re.S)
        check(f"{lang} · six questions", len(re.findall(r"<li>", list_html.group(1))) == 6 if list_html else False, "6")
        check(f"{lang} · the title says seven", words["title"] in body.lower() or words["title"] in body, words["title"])
        missing = [name for name in words["layers"] if name not in body]
        check(f"{lang} · every layer is named", not missing, ", ".join(missing) or "7/7")
        if lang == "ar":
            check("ar · the page is rtl", 'dir="rtl"' in page, "rtl")

    print("\nle commutateur existe, et il arrive en production")
    _, page = get("/automatisation", "fr")
    check("two modes are buttons", page.count('class="za-mode"') == 2, str(page.count('class="za-mode"')))
    prod_on = re.search(r'class="za-mode" data-on="true"[^>]*>\s*La production', page)
    demo_off = re.search(r'class="za-mode" data-on="false"[^>]*>\s*La démo', page)
    check("production is the state the page is served in", bool(prod_on), "production pressée")
    check("the demo is the state you press", bool(demo_off), "démo au repos")
    check("both states announce themselves to a screen reader", page.count('aria-pressed="true"') >= 1 and page.count('aria-pressed="false"') >= 1, "aria-pressed")
    check("the tally counts the layers", "7 couches sur 7" in text_of(page), "7 sur 7")

    print("\nles cinq couches que la démo n'a pas sont bien celles de la production")
    for name in ("La poignée d'erreur", "Le retry", "L'alerte", "La trace et le coût", "La porte humaine"):
        check(f"« {name} » is drawn on the page", name in text_of(page), name)
    check("the page says what a missing layer breaks", "Ce qui casse sans elle" in text_of(page), "colonne présente")

    print("\nl'argent est traçable, et rien n'est promis")
    body = text_of(page)
    check("it links to the custom-tool offer", 'href="/services#app"' in page, "offre app")
    check("it links to the quote form", 'href="/services#demande"' in page, "devis")
    check("it does not print an invented price for a workflow", "MAD" not in body.split("Trois cas")[0], "aucun prix inventé")
    check("the price rule is stated", "systèmes à brancher" in body or "systems must be connected" in body or "عدد الأنظمة" in body, "règle de prix")
    check("the page says none of it is a promise of result", "promesse de résultat" in body or "promise of a result" in body or "وعدٌ بالنتيجة" in body, "honnêteté")

    print("\nla correction technique qui distingue la page d'un template")
    for lang, words in LANG.items():
        _, page = get("/automatisation", lang)
        check(f"{lang} · the Indexing API limit is stated", words["indexing"] in text_of(page) and "BroadcastEvent" in text_of(page), "correction présente")
        check(f"{lang} · the idempotency key is explained", ("idempotence" in text_of(page, ) or "idempotency" in text_of(page) or "عدم التكرار" in text_of(page)), "clé nommée")

    print("\nle workflow se monte pièce par pièce, chaque outil avec son icône")
    for lang, words in LANG.items():
        _, page = get("/automatisation", lang)
        body = text_of(page)
        check(f"{lang} · six tools in the chain", page.count('class="zf-node"') == 6, str(page.count('class="zf-node"')))
        check(f"{lang} · four production rails", page.count('class="zf-rail"') == 4, str(page.count('class="zf-rail"')))
        check(f"{lang} · every tile carries a drawn icon", page.count('class="zf-icon"') >= 10, str(page.count('class="zf-icon"')))
        missing_tools = [name for name in words["tools"] if name not in body]
        check(f"{lang} · the six tools are named", not missing_tools, ", ".join(missing_tools) or "tous nommés")
        missing_rails = [name for name in words["rails"] if name not in body]
        check(f"{lang} · the four rails are named", not missing_rails, ", ".join(missing_rails) or "tous nommés")
        check(f"{lang} · the tally is in the served HTML", words["tally"] in body, "compteur servi")
        check(f"{lang} · all ten pieces are served, not animated in only", page.count('data-in="true"') == 10, str(page.count('data-in="true"')))
        check(f"{lang} · the missing piece is announced even in production", page.count('class="zf-absent"') == 10, str(page.count('class="zf-absent"')))
        check(f"{lang} · the build control exists", words["build"] in body or "Rejouer" in body or "Play the build again" in body or "أعِد تشغيل" in body, "bouton présent")
        check(f"{lang} · the icons are declared as drawn in code", "code" in body or "الكود" in body, "note d'icônes")

    print("\nles trois refus sont sur la page")
    _, page = get("/automatisation", "fr")
    for name in LANG["fr"]["refusals"]:
        check(f"« {name} » is refused", name in text_of(page), "présent")

    print("\nelle est atteignable et indexable")
    _, directory = get("/directory")
    check("/directory lists it", "/automatisation" in directory, "présent")
    _, sitemap = get("/sitemap.xml")
    check("/sitemap.xml lists it", "/automatisation" in sitemap, "présent")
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
    check("it counts the seven layers", bool(data) and data.get("numberOfItems") == 7, str((data or {}).get("numberOfItems")))

    print(f"\nAutomatisation · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
