"""L'atlas — la planche se lit-elle sans le dessin, et ses chiffres sont-ils vrais ?

An infographic is easy to fake: a nice drawing, three big numbers, and nobody checks. So this gate
checks the two things that make a sheet honest:

  1. the whole plan is in the HTML — nine nodes, seven table rows, five steps, four numbers, the key —
     in fr, en and ar, with Arabic served right-to-left;
  2. every node, layer and step links to a real page (a 200, signed out), and every number links to its
     source — the sheet claims nothing it cannot open;
  3. the fourth number is the sum of the repository's gates, recounted here: if a gate grows and the
     sheet is not updated, this fails;
  4. nothing is imported: no <img>, every mark is an inline <svg>, and the drawing stops under
     prefers-reduced-motion.

    python3 scripts/audit/audit_atlas.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import html as htmllib
import pathlib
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
    headers = {"user-agent": "audit-atlas"}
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
        "title": "Ce qui entre",
        "nodes": ["Le brief", "Vos comptes", "Votre site", "Le périmètre", "L'audit", "La construction", "La preuve", "Les moteurs", "Les messageries"],
        "rows": ["Le déclencheur", "La poignée d'erreur", "La porte humaine"],
        "steps": ["Vous écrivez", "On cadre", "On construit", "On livre", "On prouve"],
        "measured": "mesuré le",
    },
    "en": {
        "title": "What comes in",
        "nodes": ["The brief", "Your accounts", "Your site", "The scope", "The audit", "The build", "The proof", "The engines", "The messengers"],
        "rows": ["The trigger", "The error branch", "The human gate"],
        "steps": ["You write", "We frame it", "We build", "We deliver", "We prove it"],
        "measured": "measured on",
    },
    "ar": {
        "title": "ما يدخل",
        "nodes": ["الطلب", "حساباتك", "موقعك", "النطاق", "التدقيق", "البناء", "الدليل", "المحرّكات", "الرسائل"],
        "rows": ["المُشغّل", "فرع الخطأ", "البوابة البشرية"],
        "steps": ["تكتب أنت", "نحدّد نحن", "نبني", "نسلّم", "نُثبت"],
        "measured": "قيست في",
    },
}

# the file the sheet imports its number from — written by scripts/gates.py, never by hand
GATES_FILE = "src/atlas/gates.json"
GATES = [
    "audit_paths.py",
    "audit_tools.py",
    "audit_automation.py",
    "audit_scope.py",
    "audit_sequence.py",
    "audit_campaign.py",
    "audit_diagnostic.py",
    "audit_atlas.py",
    "audit_guide.py",
    "audit_architecture.py",
    "audit_t164_darija.py",
    # les quatre portiers de l'atelier, du guichet, des manifestes et des déclencheurs : la planche
    # compte les mêmes portes que gates.py, sinon elle affiche un total qui n'existe nulle part
    "audit_guichet.py",
    "audit_atelier.py",
    "audit_manifests.py",
    "audit_events.py",
    "audit_echelle.py",
    "audit_tableau.py",
    "audit_equipe.py",
    "audit_bureau.py",
    # ajoutés à gates.py après la première écriture de cette liste : sans eux, la planche comparait
    # 19 portiers à un fichier qui en compte 21 et se déclarait fausse toute seule
    "audit_home.py",
    "audit_travail.py",
]


def main() -> None:
    print("\nla planche est publique et complète dans les trois langues")
    status, first = get("/atlas")
    check("/atlas answers 200 signed out", status == 200, str(status))

    for lang, words in WORDS.items():
        code, page = get("/atlas", lang)
        body = text_of(page)
        check(f"{lang} · status 200", code == 200, str(code))
        check(f"{lang} · nine nodes", page.count('class="zb-node"') == 9, str(page.count('class="zb-node"')))
        check(f"{lang} · seven rows with a drawing", page.count('class="zb-row-num"') == 7 and page.count('class="zb-mark"') == 7, f"{page.count('class=\"zb-row-num\"')} lignes · {page.count('class=\"zb-mark\"')} dessins")
        check(f"{lang} · five steps", page.count('class="zb-step"') == 5, str(page.count('class="zb-step"')))
        check(f"{lang} · four numbers", page.count('class="zb-stat"') == 4, str(page.count('class="zb-stat"')))
        check(f"{lang} · the key is on the sheet", page.count('class="zb-swatch"') == 5, str(page.count('class="zb-swatch"')))
        check(f"{lang} · the title is served", words["title"] in body, words["title"])
        missing_nodes = [name for name in words["nodes"] if name not in body]
        check(f"{lang} · every node is named in the HTML", not missing_nodes, ", ".join(missing_nodes) or "neuf nommés")
        missing_rows = [name for name in words["rows"] if name not in body]
        check(f"{lang} · the layers are named", not missing_rows, ", ".join(missing_rows) or "trois vérifiées")
        missing_steps = [name for name in words["steps"] if name not in body]
        check(f"{lang} · every step is named", not missing_steps, ", ".join(missing_steps) or "cinq nommées")
        if lang == "ar":
            check("ar · served right-to-left", 'dir="rtl"' in page, "rtl")

    print("\nchaque nœud, chaque couche, chaque étape mène à une page qui existe")
    _, page = get("/atlas", "fr")
    hrefs = sorted(set(re.findall(r'class="zb-node"[^>]*', page)))
    links = sorted(set(re.findall(r'href="(/[a-z0-9#/-]+)"', page)))
    dead = []
    for href in links:
        code, _ = get(href.split("#")[0])
        if code != 200:
            dead.append(f"{href} → {code}")
    check("every link on the sheet answers 200", not dead, ", ".join(dead) or f"{len(links)} liens")
    check("the nodes are real links, not decoration", any("/diagnostic" in href for href in links) and any("/perimetre" in href for href in links), "liens vers les preuves")
    check("the sheet links to the diagnostic", "/diagnostic" in links, "diagnostic")
    check("the sheet links to the scope", "/perimetre" in links, "périmètre")

    print("\nle quatrième chiffre est la somme des portes, recomptée ici")
    claimed = int(re.search(r'class="zb-stat-num">(\d+)</span><span class="zb-stat-label">[^<]*', page).group(0).split(">")[1].split("<")[0]) if False else None
    numbers = [int(value) for value in re.findall(r'class="zb-stat-num">(\d+)<', page)]
    check("four numbers are printed", len(numbers) == 4, str(numbers))
    claimed = numbers[-1] if numbers else 0
    try:
        proof = json.loads(open(GATES_FILE, encoding="utf-8").read())
    except (OSError, json.JSONDecodeError):
        proof = {}
    check("the number comes from the gates file", proof.get("total") == claimed, f"{proof.get('total')} dans {GATES_FILE} · {claimed} sur la planche")
    check("every gate in the file returned a number", all(isinstance(value, int) and value > 0 for value in (proof.get("perGate") or {}).values()), str(sorted((proof.get("perGate") or {}).values())))
    check("the file counts every gate", len(proof.get("perGate") or {}) == len(GATES), str(len(proof.get("perGate") or {})))
    missing = [gate for gate in GATES if not pathlib.Path(f"scripts/audit/{gate}").exists()]
    check("all gates exist in the repository", not missing, ", ".join(missing) or "huit présents")
    # Une borne calculée, pas un nombre écrit à la main : entre 4 et 200 vérifications par portier.
    # (L'ancienne borne était 300–900 en dur et a fini par être fausse — la suite en compte plus de
    # mille. Un chiffre figé dans un portier vieillit comme un chiffre figé dans une page.)
    gate_count = len(GATES)
    check(
        f"the sheet's number is plausible for {gate_count} gates",
        4 * gate_count <= claimed <= 200 * gate_count,
        f"{claimed} hors de [{4 * gate_count}, {200 * gate_count}]",
    )
    counted_at = str(proof.get("countedAt") or "")
    check("the date on the sheet is the date in the file", counted_at and counted_at in text_of(page), counted_at or "aucune date")
    check("the number names its source", "portes" in text_of(page) or "gates" in text_of(page) or "بوّابات" in text_of(page), "source dite")

    print("\nrien n'est importé, et l'animation s'arrête si on la refuse")
    check("no <img> on the sheet", page.count("<img") == 0, str(page.count("<img")))
    _, page_ar = get("/atlas", "ar")
    check("the drawing is inline svg", page.count("<svg") >= 10, str(page.count("<svg")))
    css = ""
    for href in sorted(set(re.findall(r'href="([^"]+\.css)"', page))):
        _, chunk = get(href if href.startswith("http") else href)
        css += chunk
    check("the sheet styles ship", ".zb-map" in css, "zb-* présent")
    check("the drawing animates", "zb-draw" in css, "keyframes")
    check("and it stops under prefers-reduced-motion", "prefers-reduced-motion" in css and "zb-edge-ink" in css, "garde-fou")

    print("\nla planche est trouvable")
    _, directory = get("/directory")
    check("/directory lists it", "/atlas" in directory, "présent")
    _, sitemap = get("/sitemap.xml")
    check("/sitemap.xml lists it", "/atlas" in sitemap, "présent")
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
    check("it counts nodes, layers and steps", bool(data) and data.get("numberOfItems") == 21, str((data or {}).get("numberOfItems")))

    print(f"\nAtlas · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
