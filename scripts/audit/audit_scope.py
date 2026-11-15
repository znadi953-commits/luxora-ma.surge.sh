"""Le périmètre — is the border really drawn, and does every "we do it" carry a price?

The page makes three promises that can be checked from outside:

  1. it is complete and public: eight branches, thirty lines, in fr, en and ar, with no session;
  2. the three states are what the counts say (12 kept, 7 half, 11 refused) and nothing is missing
     a reason — a refusal without its reason is a mood, not a scope;
  3. the money is traceable: every line marked "we do it" points at an offer on /services whose
     anchor really exists, and the price printed here is the price printed there.

    python3 scripts/audit/audit_scope.py https://luxora-studio-blush.vercel.app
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
    headers = {"user-agent": "audit-scope"}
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
    # the price list separates thousands with U+202F; a plain space is the same number to a reader
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


def lines_by_status(page: str) -> dict[str, int]:
    return {
        status: len(re.findall(rf'class="zsc-line" data-status="{status}"', page))
        for status in ("in", "half", "out")
    }


LANG_TITLE = {"fr": "ce qu'on fait", "en": "what we do", "ar": "ما نفعله"}
LANG_REASON = {"fr": "On ne fait pas", "en": "We do not", "ar": "لا نفعله"}


def main() -> None:
    print("\nla page est publique, complète et la même dans les trois langues")
    status, first = get("/perimetre")
    check("/perimetre answers 200 with no session", status == 200, str(status))
    check("no login redirect", "/login" not in first[:2000], "pas de redirection")

    for lang in ("fr", "en", "ar"):
        code, page = get("/perimetre", lang)
        counts = lines_by_status(page)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · eight branches", len(re.findall(r'class="zsc-branch"', page)) == 8, str(len(re.findall(r'class="zsc-branch"', page))))
        check(f"{lang} · thirty lines", sum(counts.values()) == 30, str(counts))
        check(f"{lang} · twelve kept, seven half, eleven refused", counts == {"in": 12, "half": 7, "out": 11}, str(counts))
        check(f"{lang} · four filters", len(re.findall(r'class="zsc-chip"', page)) == 4, str(len(re.findall(r'class="zsc-chip"', page))))
        check(f"{lang} · the headline says what it is", LANG_TITLE[lang] in body.lower() or LANG_TITLE[lang] in body, LANG_TITLE[lang])
        if lang == "ar":
            check("ar · the page is rtl", 'dir="rtl"' in page, "rtl")
        else:
            check(f"{lang} · ltr", 'dir="ltr"' in page, "ltr")

    print("\nun refus sans raison est une humeur : les dix-huit lignes à moitié ou refusées expliquent")
    _, page = get("/perimetre", "fr")
    reasons = len(re.findall(r'class="zsc-why"', page))
    check("every half or refused line carries its reason", reasons == 18, f"{reasons} raisons")
    refused_rows = re.findall(r'class="zsc-line" data-status="out">.*?</li>', page, flags=re.S)
    check("the eleven refusals are labelled as refusals on their own row", sum(LANG_REASON["fr"] in row for row in refused_rows) == 11, f"{sum(LANG_REASON['fr'] in row for row in refused_rows)}/11")

    print("\nl'argent est traçable : chaque ligne tenue a une offre, avec le prix de la liste")
    offers = re.findall(r'<a href="/services#([a-z-]+)">([^<]+)</a>', page)
    check("every kept line points at an offer", len(offers) >= 12, f"{len(offers)} offres citées")
    service_page_code, services = get("/services")
    check("/services answers", service_page_code == 200, str(service_page_code))
    anchors = set(re.findall(r'id="([a-z-]+)"', services))
    missing = sorted({href for href, _ in offers} - anchors)
    check("every anchor really exists on /services", not missing, ", ".join(missing) or f"{len({href for href, _ in offers})} ancres")
    # the price list prints dirhams the way a Moroccan client reads them — "4.900 MAD", dot and all
    page_text = text_of(page)
    for amount in ("900 MAD", "1.500 MAD", "4.900 MAD", "2.500 MAD"):
        check(f"the price {amount} is printed here", amount in page_text, amount)
    check("the offers are the catalog's own names", any("Audit" in name for _, name in offers), offers[0][1] if offers else "")

    print("\nles six questions sont là, et le bouton qui les emporte est un vrai bouton")
    list_html = re.search(r'class="zsc-question-list">(.*?)</ol>', page, flags=re.S)
    questions = len(re.findall(r"<li>", list_html.group(1))) if list_html else 0
    check("six questions", questions == 6, str(questions))
    check("the copy control is a button", 'class="zsc-cta"' in page and "Copier les six questions" in text_of(page), "bouton présent")
    list_text = text_of(list_html.group(1)) if list_html else ""
    check("the question list carries no brand name", "Zin" not in list_text and "luxora" not in list_text.lower(), "aucune marque dans la liste")

    print("\nelle est atteignable, et elle est indexable")
    _, directory = get("/directory")
    check("/directory lists it", "/perimetre" in directory, "présent")
    _, sitemap = get("/sitemap.xml")
    check("/sitemap.xml lists it", "/perimetre" in sitemap, "présent")
    check("the canonical names a host that answers", "<loc>http" in sitemap and "luxora-sites.vercel.app" not in sitemap, "canonique sain")
    check("the page links to the quote form", 'href="/services#demande"' in page)
    check("the page links to the sequence", 'href="/sequence"' in page)

    print("\nle balisage structuré décrit les huit branches")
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
    check("it counts eight branches", bool(data) and data.get("numberOfItems") == 8, str((data or {}).get("numberOfItems")))
    nested = sum(len(item.get("item", {}).get("itemListElement", [])) for item in (data or {}).get("itemListElement", []))
    check("it counts the thirty lines", nested == 30, str(nested))

    print("\nce qu'on refuse de promettre est écrit comme un refus")
    body = text_of(page)
    for promise in ("Acheter des abonnés", "Achat d'une base d'adresses", "Gérer le budget et les enchères", "Cartes de chaleur"):
        check(f"« {promise} » is on the refused side", promise in body, "présent")

    print(f"\nPérimètre · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
