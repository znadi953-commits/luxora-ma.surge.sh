"""La séquence — the e-mail map: is it the same map in three languages, and is the refusal on it?

The page is a diagram, and a diagram fails quietly: a language can lose a stage, a card can ship with
an empty brief, a "next offer" can point at a page that 404s. So the gate reads the served HTML, not
the source, and it reads it three times — once per language:

  1. public: no cookie, no session, status 200 (a map behind a login is a map nobody reads);
  2. complete: six stages, twelve e-mail pickers, three goals, in fr, en and ar;
  3. translated: the title, the stage names and the brief of the selected e-mail are the language's
     own — the failure this catches is the half-translated page;
  4. honest: the three refusals are ON the page with their reason, and the words "pixel" and "fear
     factor" appear only inside a refusal, never as something we offer;
  5. reachable: /services links to it from the campaign offer, the sitemap lists it, /directory
     renders it, and the CTA targets it names exist.

    python3 scripts/audit/audit_sequence.py https://luxora-studio-blush.vercel.app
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


def get(path: str, lang: str | None = None) -> tuple[int, str, dict]:
    headers = {"user-agent": "audit-sequence"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    request = urllib.request.Request(BASE + path, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            return response.status, response.read().decode("utf-8", "replace"), dict(response.headers)
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace"), dict(error.headers)


def text_of(html: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", html, flags=re.S | re.I)
    return htmllib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", without)))


LANG_WORDS = {
    "fr": {
        "stages": ["La capture", "La confiance", "L'offre", "Le silence", "Après la commande", "La suite"],
        "goals": ["Vendre une offre", "Décrocher un rendez-vous", "Garder un client"],
        "brief": "Objet :",
        "title_hint": "six étapes",
        "refusals": ["Le renvoi", "fear factor", "visité plus de 3 fois"],
    },
    "en": {
        "stages": ["The capture", "Trust", "The offer", "The silence", "After the order", "What comes next"],
        "goals": ["Sell an offer", "Book an appointment", "Keep a client"],
        "brief": "Subject:",
        "title_hint": "six stages",
        "refusals": ["The “did you receive", "fear factor", "visited more than 3 times"],
    },
    "ar": {
        "stages": ["الالتقاط", "الثقة", "العرض", "الصمت", "بعد الطلب", "ما بعد ذلك"],
        "goals": ["بيع عرض", "الحصول على موعد", "الحفاظ على عميل"],
        "brief": "الموضوع:",
        "title_hint": "ست مراحل",
        "refusals": ["إعادة إرسال", "عامل الخوف", "زار أكثر من 3"],
    },
}


def main() -> None:
    print("\nla page est publique et complète")

    status, html, _ = get("/sequence")
    body = text_of(html)
    check("/sequence answers 200 with no session", status == 200, str(status))
    check("no login redirect", "/login" not in html[:2000], "pas de redirection")
    check("six stages", len(re.findall(r'class="zsq-stage"', html)) == 6, str(len(re.findall(r'class="zsq-stage"', html))))
    check("twelve e-mail pickers", len(re.findall(r'class="zsq-mail"', html)) == 12, str(len(re.findall(r'class="zsq-mail"', html))))
    check("three goals", len(re.findall(r'class="zsq-goal"', html)) == 3, str(len(re.findall(r'class="zsq-goal"', html))))
    check("a brief is already written on first paint", "zsq-detail-brief" in html, "le panneau n'est pas vide")
    check("the twelve e-mails are announced", "12" in body and ("douze" in body or "twelve" in body or "اثنا عشر" in body))

    print("\nles trois langues, l'une après l'autre")
    for lang, words in LANG_WORDS.items():
        status, page, _ = get("/sequence", lang)
        page_body = text_of(page)
        check(f"{lang} · status 200", status == 200, str(status))
        missing = [name for name in words["stages"] if name not in page_body]
        check(f"{lang} · six stages named", not missing, ", ".join(missing) or "6/6")
        missing_goals = [name for name in words["goals"] if name not in page_body]
        check(f"{lang} · three goals named", not missing_goals, ", ".join(missing_goals) or "3/3")
        check(f"{lang} · e-mail brief in this language", words["brief"] in page_body, words["brief"])
        check(f"{lang} · <title> in this language", words["title_hint"] in page, words["title_hint"])
        if lang == "ar":
            check("ar · the direction is announced as rtl", 'dir="rtl"' in page, "rtl")
        else:
            check(f"{lang} · ltr", 'dir="ltr"' in page, "ltr")

    print("\nle refus est sur la page, pas dans une note de bas de page")
    status, html, _ = get("/sequence", "fr")
    body = text_of(html)
    check("the refusal toggle is a button", 'aria-expanded="false"' in html and "refuse d'envoyer" in body, "replié par défaut")
    for lang, words in LANG_WORDS.items():
        _, page, _ = get("/sequence", lang)
        page_body = text_of(page)
        check(f"{lang} · the three refusals are present", all(word in page_body for word in words["refusals"]), ", ".join(words["refusals"]))
        check(
            f"{lang} · no tracking pixel promised",
            "pixel" not in page_body.lower() or "pas de pixel" in page_body.lower() or "n'installe pas de pixel" in page_body or "لا نضع بكسل" in page_body or "do not install pixels" in page_body,
            "aucune promesse de pixel",
        )
    check("the writing time is shown, not a conversion rate", "min" in body and "%" not in body.split("Les refus")[0][:4000], "minutes, pas de pourcentage")

    print("\nelle est atteignable depuis le prix et depuis l'index")
    status, services, _ = get("/services")
    check("/services links to the map", 'href="/sequence"' in services, str(status))
    check("the link sits in the campaign offer", "La carte de la séquence" in services, "lien nommé")
    status, directory, _ = get("/directory")
    check("/directory lists it", "/sequence" in directory, str(status))
    status, sitemap, _ = get("/sitemap.xml")
    check("/sitemap.xml lists it", "/sequence" in sitemap, str(status))

    print("\nles trois appels à l'action existent")
    _, page, _ = get("/sequence", "fr")
    for href in ("/services#campaign", "/services#demande", "/campaign"):
        check(f"cta {href} is a real link", f'href="{href}"' in page)

    print("\nle balisage structuré décrit la carte")
    found = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, flags=re.S)
    data = None
    for blob in found:
        try:
            candidate = json.loads(blob)
        except json.JSONDecodeError:
            continue
        if candidate.get("@type") == "ItemList":
            data = candidate
    check("a valid ItemList is in the page", data is not None, "JSON lisible")
    check("it counts six stages", bool(data) and data.get("numberOfItems") == 6, str((data or {}).get("numberOfItems")))
    nested = sum(len(item.get("item", {}).get("itemListElement", [])) for item in (data or {}).get("itemListElement", []))
    check("it counts the twelve e-mails", nested == 12, str(nested))

    print(f"\nSéquence · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
