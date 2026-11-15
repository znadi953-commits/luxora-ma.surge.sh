"""/delivrabilite and /caracteres — do the two tools really work, and do they lie anywhere?

Two pages, six promises, all checkable from outside:

  1. both are public, in three languages, and each says what it is without JavaScript running;
  2. the DNS tool reads real records: github.com must come back with real MX/SPF/DMARC (its records
     are public and stable), a made-up domain must come back empty rather than "everything is bad",
     and a nonsense input must be refused with a 400 instead of a lookup;
  3. the DNS tool never claims to know where a message lands — the page says so in so many words;
  4. the DKIM reader does not count a row as a key: an empty p= is a revoked key, not a signature;
  5. the character tool names its eight families in the markup, ships a sample that really contains
     the characters, and says out loud that it removes them and never plants them.

    python3 scripts/audit/audit_tools.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import html as htmllib
import json
import re
import sys
import urllib.error
import pathlib
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")
RACINE = pathlib.Path(__file__).resolve().parents[2]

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
    headers = {"user-agent": "audit-tools"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=60) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def json_of(path: str) -> tuple[int, dict]:
    status, body = get(path)
    try:
        return status, json.loads(body)
    except json.JSONDecodeError:
        return status, {}


def text_of(page: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", without))
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


TITLES = {"fr": "quatre enregistrements", "en": "four records", "ar": "أربعة سجلات"}
FAMILIES = {"fr": "Espace de largeur nulle", "en": "Zero-width space", "ar": "مسافة بعرض صفر"}


def main() -> None:
    print("\nles deux outils sont publics, en trois langues, et lisibles sans JavaScript")
    for path in ("/delivrabilite", "/caracteres"):
        status, page = get(path)
        check(f"{path} answers 200 signed out", status == 200, str(status))
        check(f"{path} is not a login redirect", "/login" not in page[:2000], "public")
    for lang in ("fr", "en", "ar"):
        status, page = get("/delivrabilite", lang)
        body = text_of(page)
        check(f"delivrabilite · {lang} · title in this language", TITLES[lang] in body.lower() or TITLES[lang] in body, TITLES[lang])
        check(f"delivrabilite · {lang} · the four checks are explained server-side", all(word in body for word in ("MX", "SPF", "DMARC", "DKIM")), "4/4")
        status, page = get("/caracteres", lang)
        check(f"caracteres · {lang} · status 200", status == 200, str(status))
        check(f"caracteres · {lang} · the eight families are in the markup", page.count('class="zi-catalog-item"') == 8, str(page.count('class="zi-catalog-item"')))
        check(f"caracteres · {lang} · the first family is named", FAMILIES[lang] in text_of(page), FAMILIES[lang])
        check(f"caracteres · {lang} · the tool works before any paste (no empty page)", 'class="zi-textarea"' in page and 'class="zi-catalog"' in page, "référence + champ")

    print("\nle lecteur DNS lit de vrais enregistrements")
    status, answer = json_of("/api/deliverability?domain=github.com")
    report = answer.get("report") or {}
    findings = {finding.get("id"): finding for finding in report.get("findings") or []}
    check("github.com is read", status == 200 and bool(report), f"{status} · {report.get('ok')}/{report.get('total')}")
    check("MX is found and is a real host", findings.get("mx", {}).get("level") == "ok" and "mail" in (findings.get("mx", {}).get("found") or ""), (findings.get("mx", {}).get("found") or "")[:60])
    check("SPF is read as a record, not as a boolean", (findings.get("spf", {}).get("found") or "").startswith("v=spf1"), (findings.get("spf", {}).get("found") or "")[:50])
    check("DMARC is read with its policy", "p=" in (findings.get("dmarc", {}).get("found") or ""), (findings.get("dmarc", {}).get("found") or "")[:50])
    check("the four checks are always four", len(report.get("findings") or []) == 4, str(len(report.get("findings") or [])))
    check("the selectors we tried are printed", len(report.get("tried") or []) >= 10, str(len(report.get("tried") or [])))

    print("\nDKIM : une ligne n'est pas une clé, et un p= vide est une révocation")
    status, answer = json_of("/api/deliverability?domain=gmail.com")
    report = answer.get("report") or {}
    dkim = next((finding for finding in report.get("findings") or [] if finding.get("id") == "dkim"), {})
    check("gmail.com answers", status == 200, str(status))
    check(
        "a selector with an empty p= is not reported as a signature",
        dkim.get("level") != "ok" or "vide" not in (dkim.get("found") or ""),
        f'{dkim.get("level")} · {(dkim.get("found") or "rien")[:40]}',
    )
    check("a domain with a real key gets an ok", findings.get("dkim", {}).get("level") == "ok", findings.get("dkim", {}).get("level", ""))

    print("\nune faute de frappe n'est pas une catastrophe, et une phrase n'est pas un domaine")
    status, answer = json_of("/api/deliverability?domain=exemple-qui-nexiste-pas-2026.ma")
    report = answer.get("report") or {}
    check("an unknown domain is read, not crashed", status == 200 and bool(report), str(status))
    check("it is flagged as empty rather than judged", bool(answer.get("empty")), str(answer.get("empty")))
    status, answer = json_of("/api/deliverability?domain=ceci%20nest%20pas%20un%20domaine")
    check("a phrase is refused with a 400", status == 400, str(status))
    check("the refusal is a sentence, not a stack trace", isinstance(answer.get("error"), str) and len(answer.get("error") or "") > 10, (answer.get("error") or "")[:50])
    status, answer = json_of("/api/deliverability?domain=https://www.GitHub.com/about")
    check("a pasted URL is cleaned into a domain", (answer.get("report") or {}).get("domain") == "github.com", str((answer.get("report") or {}).get("domain")))

    print("\nce que les pages promettent, et ce qu'elles refusent de promettre")
    _, page = get("/delivrabilite", "fr")
    body = text_of(page)
    check("the page says DNS cannot tell you the inbox", "boîte de réception" in body and "ne peut pas savoir" in body, "sentence présente")
    check("the page does not promise placement", "garantie" not in body.lower() or "aucune garantie" in body.lower(), "aucune garantie")
    _, page = get("/caracteres", "fr")
    body = text_of(page)
    check("the character tool refuses to help hide text", "ne fera jamais" in body and "cacher" in body, "refus présent")
    check("the character tool says it removes, never plants", "enlève" in body and ("ne les pose pas" in body or "ne les posons" in body or "ne les pose" in body), "formule présente")
    check("the two tools point at each other", 'href="/delivrabilite"' in get("/caracteres")[1] and 'href="/caracteres"' in get("/delivrabilite")[1], "liens croisés")

    print("\nelles sont atteignables et indexables")
    _, directory = get("/directory")
    check("/directory lists both", "/delivrabilite" in directory and "/caracteres" in directory, "présents")
    _, sitemap = get("/sitemap.xml")
    check("/sitemap.xml lists both", "/delivrabilite" in sitemap and "/caracteres" in sitemap, "présents")
    _, page = get("/delivrabilite", "fr")
    found = re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, flags=re.S)
    data = None
    for blob in found:
        try:
            candidate = json.loads(blob)
        except json.JSONDecodeError:
            continue
        if candidate.get("@type") == "WebApplication":
            data = candidate
    check("the tool declares itself as a free WebApplication", bool(data) and (data.get("offers") or {}).get("price") == "0", str((data or {}).get("@type")))

    # ── la feuille de la page ────────────────────────────────────────────────────────────────────
    # Ce contrôle existe pour une panne précise : `/tools` posait 57 classes `lx-*` et n'avait plus
    # aucune règle — la page se rendait à nu (texte au bord de l'écran, icônes SVG de la largeur du
    # viewport, une arche blanche de 1240 px au milieu). Un test qui cherche « 200 » ne voit pas ça.
    # Celui-ci compare deux fichiers, et il aurait crié le jour de la panne.
    composant = (RACINE / "src/tools-ui/tools-client.tsx").read_text(encoding="utf-8")
    feuille = (RACINE / "src/tools-ui/tools-terminal.css").read_text(encoding="utf-8")
    utilisees = sorted(set(re.findall(r"\blx-[a-z0-9-]+", composant)))
    sans_regle = [classe for classe in utilisees if f".{classe}" not in feuille]
    check(f"les {len(utilisees)} classes lx-* de la page ont une règle", not sans_regle, ", ".join(sans_regle[:8]))
    page_tools = (RACINE / "src/app/tools/page.tsx").read_text(encoding="utf-8")
    check("la page /tools charge tools-terminal.css", "tools-terminal.css" in page_tools)
    # six emplacements d'icône dans la page (onglets, groupes, carte, chemin, lien du kit, carte de
    # kit). Le seuil suit le markup : ce qui compte, c'est qu'aucun ne s'en remette au défaut.
    check("chaque emplacement d'icône du terminal reçoit une taille explicite", feuille.count("svg {") >= 6, f"{feuille.count('svg {')} règles")
    check(
        "la page prévient qu'il faut un compte avant la première frappe",
        "Running a command needs an account" in composant,
        "",
    )
    # Le vrai contrôle : on **appelle** la route sans cookie et on exige un refus. Chercher
    # « /api/tools » dans proxy.ts ne prouverait rien — la protection est le défaut, la liste publique
    # ne le nomme jamais.
    try:
        requete = urllib.request.Request(
            BASE + "/api/tools",
            data=json.dumps({"cmd": "help"}).encode(),
            headers={"content-type": "application/json", "user-agent": "luxora-gate/1.0"},
            method="POST",
        )
        with urllib.request.urlopen(requete, timeout=45) as reponse:
            code_sans_compte = reponse.status
    except urllib.error.HTTPError as erreur:
        code_sans_compte = erreur.code
    except (urllib.error.URLError, TimeoutError) as erreur:
        code_sans_compte = 0
    check(
        "sans compte, /api/tools refuse de lancer une commande (401) — c'est ce que dit la page",
        code_sans_compte == 401,
        f"reçu {code_sans_compte}",
    )

    print(f"\nOutils · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
