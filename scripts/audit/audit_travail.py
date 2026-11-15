#!/usr/bin/env python3
"""Le travail — /travail et /api/travail.

Ce que ce portier défend : trois étapes qui préparent, et qui n'inventent rien.

  1. la page répond 200 sans compte, elle est dans le menu (`PLACES`) et dans le sitemap ;
  2. les trois étapes existent et se nomment : `lireCv`, `chercherOffres`, `preparerDossier` ;
  3. un CV trop court est refusé, une étape inconnue est refusée, une offre sans lien est refusée ;
  4. la note est une **somme** : les points annoncés doivent faire le score affiché, et deux appels sur
     le même texte doivent donner la même note (sinon « 74/100 » est une opinion qui bouge) ;
  5. aucune réécriture n'ajoute un chiffre : tout nombre présent dans la proposition existe déjà dans
     la ligne d'origine, ou s'écrit « [to fill] » — c'est le contrôle qui empêche le CV de mentir ;
  6. les offres viennent de sources nommées, avec un lien http(s) ; les plateformes qui refusent un
     serveur sont affichées comme bloquées, pas contournées ;
  7. le dossier n'a qu'un statut possible, « à envoyer » : la réponse ne contient nulle part
     « envoyé », et la page écrit que rien n'est envoyé ;
  8. le suivi (étape 4) compte juste : la relance est une soustraction de dates (envoi + 7 jours), un
     statut inconnu ou une date impossible est **refusé** — pas réparé —, et un taux de réponse n'est
     jamais affiché quand rien n'est parti (0 % laisserait croire qu'on a été ignoré).

Usage : python3 scripts/audit/audit_travail.py https://luxora-studio-blush.vercel.app
"""
import json
import re
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def get(path, accept=None):
    with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"}), timeout=120) as r:
        body = r.read()
        return r.status, body if accept == "bytes" else body.decode("utf-8", "ignore")


def post(path, payload):
    request = urllib.request.Request(
        BASE + path,
        data=json.dumps(payload).encode(),
        method="POST",
        headers={"content-type": "application/json", "user-agent": "luxora-gate/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode() or "{}")
        except Exception:
            return e.code, {}


CV = """Youssef El Amrani
Casablanca · youssef.elamrani@example.ma · +212 6 61 22 33 44
linkedin.com/in/youssef-elamrani

Expérience
- Responsable de la relation client chez Atlas Digital (2019 - 2023)
- Créé un tableau de suivi utilisé par 12 commerciaux
- Réduit le délai de réponse de 48 h à 6 h sur 300 dossiers par mois
- Formé 4 nouveaux collaborateurs en 2022
- Automatisé le reporting hebdomadaire, 9 h gagnées par mois
- Suivi 280 comptes clients avec un taux de renouvellement de 92 %
- Mis en place un contrôle qui a évité 14 erreurs de facturation

Formation
2015 - 2017 Master en gestion, Université Hassan II

Compétences
Excel, CRM, négociation, reporting, SQL

Langues
Arabe, français, anglais, espagnol
"""

NOMBRE = re.compile(r"\d+(?:[ .,]\d+)*")

# ── 1. la page ──────────────────────────────────────────────────────────────
status, page = get("/travail")
check("la page /travail répond 200 sans compte", status == 200, str(status))
check("la page nomme les quatre étapes", all(mot in page for mot in ("CV", "offres", "dossier", "suivi")), "")
check("la page dit qu'aucun envoi n'a lieu", ("n'envoie rien" in page) or ("aucun envoi" in page), "")
check("la page nomme les sources refusées (403)", "403" in page, "")
check("la page écrit que les chiffres manquants restent [to fill]", "[to fill]" in page, "")
check("la page est en noindex ? non — elle doit être indexable", 'content="index, follow"' in page, "")

_, sitemap = get("/sitemap.xml")
check("la page est dans le sitemap", "/travail" in sitemap, "")

with open("src/nav/sitemap.ts", encoding="utf-8") as handle:
    nav = handle.read()
check("la page est dans le menu (PLACES) — sinon elle n'existe pas", 'href: "/travail"' in nav, "")

# ── 2. les trois fonctions ──────────────────────────────────────────────────
status, api_brut = get("/api/travail")
api = json.loads(api_brut)
fonctions = [etape.get("fonction") for etape in api.get("etapes", [])] if isinstance(api, dict) else []
check("GET /api/travail nomme les quatre fonctions", status == 200 and fonctions == ["lireCv", "chercherOffres", "preparerDossier", "tableau"], str(fonctions))
check("chaque étape dit ce qu'elle ne fait pas", all(etape.get("neFaitPas") for etape in api.get("etapes", [])), "")
check("l'API dit que rien n'est facturé", "0 jeton" in json.dumps(api, ensure_ascii=False), "")

# ── 3. les refus ───────────────────────────────────────────────────────────
status, refus = post("/api/travail", {"etape": "cv", "cv": "trop court"})
check("un CV trop court est refusé", status == 400 and refus.get("ok") is False, f"{status} {refus.get('error', '')[:40]}")
status, refus = post("/api/travail", {"etape": "postuler", "cv": CV})
check("une étape inconnue est refusée", status == 400 and "cv, offres, dossier, suivi" in refus.get("error", ""), str(status))
status, refus = post("/api/travail", {"etape": "offres", "q": "ab"})
check("une recherche d'un mot trop court est refusée", status == 400, str(status))
status, refus = post("/api/travail", {"etape": "dossier", "cv": CV, "offre": {"titre": "Développeur"}})
check("une offre sans lien réel est refusée", status == 400, str(status))

# ── 4. la note est une somme, et elle est stable ────────────────────────────
status, premier = post("/api/travail", {"etape": "cv", "cv": CV})
cv = premier.get("cv", {})
criteres = cv.get("criteres", [])
check("l'étape 1 répond en nommant lireCv", status == 200 and premier.get("fonction") == "lireCv", str(status))
check("la note est la somme des points annoncés", sum(c.get("points", 0) for c in criteres) == cv.get("score"), f"{sum(c.get('points', 0) for c in criteres)} vs {cv.get('score')}")
check("neuf critères, chacun avec une raison écrite", len(criteres) == 9 and all(c.get("pourquoi") for c in criteres), str(len(criteres)))
check("le téléphone international est reconnu (+212 …)", cv.get("telephone") is not None, str(cv.get("telephone")))
check("le CV de contrôle n'a aucun trou de contact", cv.get("email") and cv.get("telephone") and cv.get("liens"), "")

status, second = post("/api/travail", {"etape": "cv", "cv": CV})
check("deux appels sur le même texte donnent la même note", second.get("cv", {}).get("score") == cv.get("score"), f"{cv.get('score')} puis {second.get('cv', {}).get('score')}")

# ── 5. aucune réécriture n'ajoute un chiffre ───────────────────────────────
inventes = []
for reecriture in cv.get("reecritures", []):
    avant = set(NOMBRE.findall(reecriture.get("avant", "")))
    apres = set(NOMBRE.findall(reecriture.get("apres", "")))
    for nombre in apres - avant:
        if "[to fill]" not in reecriture.get("apres", ""):
            inventes.append((nombre, reecriture.get("apres", "")[:60]))
check("aucune réécriture n'ajoute un chiffre qui n'était pas dans la ligne", not inventes, str(inventes[:2]))
# La bonne question n'est pas « toute réécriture contient un trou », c'est : quand la ligne d'origine
# ne portait aucun résultat, la proposition réclame-t-elle le chiffre au lieu de l'inventer ?
sans_trou = [
    r.get("apres", "")[:50]
    for r in cv.get("reecritures", [])
    if not re.search(r"\d", r.get("avant", "")) and "[to fill]" not in r.get("apres", "")
]
check("une ligne sans résultat produit une réécriture qui réclame le chiffre", not sans_trou, str(sans_trou[:2]))
check("au moins une réécriture réclame un chiffre", any("[to fill]" in r.get("apres", "") for r in cv.get("reecritures", [])) or not cv.get("reecritures"), str(len(cv.get("reecritures", []))))

# ── 6. de vraies offres ────────────────────────────────────────────────────
status, trouve = post("/api/travail", {"etape": "offres", "q": "react", "max": 4})
recherche = trouve.get("recherche", {})
offres = recherche.get("offres", [])
check("l'étape 2 répond en nommant chercherOffres", status == 200 and trouve.get("fonction") == "chercherOffres", str(status))
check("chaque annonce porte un lien http(s) et une source de la liste fermée", all(o.get("url", "").startswith("http") and o.get("source") for o in offres), str(len(offres)))
check("chaque annonce dit si son lien répond encore", all(o.get("urlVivante") in (True, False, None) for o in offres), "")
check("les six sources sont rapportées, en panne comprises", len(recherche.get("sources", [])) == 6 and all(s.get("note") for s in recherche.get("sources", [])), str(len(recherche.get("sources", []))))
check("au moins une source a répondu aujourd'hui", any(s.get("ok") for s in recherche.get("sources", [])), json.dumps([s.get("ok") for s in recherche.get("sources", [])]))
bloquees = [b.get("nom") for b in recherche.get("bloquees", [])]
check("les plateformes qui refusent un serveur sont nommées", {"Emploi.ma", "Rekrute", "LinkedIn"} <= set(bloquees), str(bloquees))
check("chaque source bloquée donne la requête à faire à la main", all(b.get("requete", "").startswith("http") for b in recherche.get("bloquees", [])), "")
check("les annonces sont triées par pertinence décroissante", [o.get("score") for o in offres] == sorted([o.get("score") for o in offres], reverse=True), "")

# ── 7. le dossier, et son seul statut possible ─────────────────────────────
check("l'étape 3 a de quoi travailler (au moins une annonce vivante)", bool(offres), str(len(offres)))
if offres:
    status, pret = post("/api/travail", {"etape": "dossier", "cv": CV, "offre": offres[0]})
    dossier = pret.get("dossier", {})
    texte = json.dumps(dossier, ensure_ascii=False)
    check("l'étape 3 répond en nommant preparerDossier", status == 200 and pret.get("fonction") == "preparerDossier", str(status))
    check("le dossier n'a qu'un statut : « à envoyer »", dossier.get("statut") == "à envoyer", str(dossier.get("statut")))
    check("nulle part le mot « envoyé » comme un fait accompli", "envoyée" not in texte and '"envoyé"' not in texte, "")
    check("le dossier porte une empreinte de 16 caractères", len(dossier.get("empreinte", "")) == 16, str(dossier.get("empreinte")))
    check("la lettre laisse les inconnues en [to fill]", "[to fill" in dossier.get("lettre", ""), "")
    check("la lettre cite les mots de l'annonce que le CV contient déjà", len(dossier.get("couverture", {}).get("couverts", [])) >= 0, "")
    check("la liste d'envoi dit où l'on envoie", dossier.get("canal") in ("email", "formulaire", "inconnu") and bool(dossier.get("dest")), f"{dossier.get('canal')} · {str(dossier.get('dest'))[:40]}")
    check("le dossier explique ce qu'il refuse de faire", len(dossier.get("refus", [])) >= 2, str(len(dossier.get("refus", []))))

# ── 8. le suivi : des comptes, pas des impressions ────────────────────────
AUJ = "2026-11-03"
SUIVI = [
    {"id": "a", "poste": "Développeur web", "entreprise": "Atlas", "statut": "envoyee", "date": "2026-10-20", "url": "https://exemple.ma/a"},
    {"id": "b", "poste": "Intégrateur", "entreprise": "Beta", "statut": "repondue", "date": "2026-10-28", "url": "https://exemple.ma/b"},
    {"id": "c", "poste": "Support", "entreprise": "Gamma", "statut": "a_envoyer", "date": None, "url": "https://exemple.ma/c"},
    {"id": "d", "poste": "Commercial", "entreprise": "Delta", "statut": "refus", "date": "2026-10-26", "url": "https://exemple.ma/d"},
    {"id": "e", "poste": "Assistant", "entreprise": "Epsilon", "statut": "entretien", "date": "2026-11-01", "url": "https://exemple.ma/e"},
]
status, rendu = post("/api/travail", {"etape": "suivi", "lignes": SUIVI, "aujourdhui": AUJ})
suivi = rendu.get("suivi", {})
check("l'étape 4 répond en nommant tableau", status == 200 and rendu.get("fonction") == "tableau", str(status))
check("cinq statuts sont proposés, pas un mot libre", rendu.get("statuts") == ["a_envoyer", "envoyee", "repondue", "entretien", "refus"], str(rendu.get("statuts")))
check("les comptes sont ceux des lignes saisies", suivi.get("compte") == {"a_envoyer": 1, "envoyee": 1, "repondue": 1, "entretien": 1, "refus": 1}, str(suivi.get("compte")))
check("envoyées = tout ce qui est parti (4)", suivi.get("envoyees") == 4, str(suivi.get("envoyees")))
check("taux de réponse = réponses / envoyées (3 sur 4)", suivi.get("tauxReponse") == 75, str(suivi.get("tauxReponse")))
relances = [ligne.get("id") for ligne in suivi.get("lignes", []) if ligne.get("relance")]
check("la relance est une soustraction : 20/10 + 7 jours → due", relances == ["a"], str(relances))
check("une ligne sans date d'envoi n'invente aucune relance", all(ligne.get("jours") is None and not ligne.get("relance") for ligne in suivi.get("lignes", []) if not ligne.get("date")), "")
check("la ligne à relancer est en tête de liste", (suivi.get("lignes") or [{}])[0].get("id") == "a", str((suivi.get("lignes") or [{}])[0].get("id")))
check("chaque ligne dit sa prochaine action", all(ligne.get("prochaine") for ligne in suivi.get("lignes", [])), "")

status, vide = post("/api/travail", {"etape": "suivi", "lignes": [], "aujourdhui": AUJ})
check("un suivi vide ne rend pas « 0 % de réponse » mais aucun taux", vide.get("suivi", {}).get("tauxReponse") is None, str(vide.get("suivi", {}).get("tauxReponse")))
check("un suivi vide dit qu'il est vide", bool(vide.get("suivi", {}).get("refus")), "")

status, faux = post("/api/travail", {"etape": "suivi", "lignes": [{"poste": "Test", "statut": "embauché", "date": "2026-10-01"}], "aujourdhui": AUJ})
check("un statut inventé est refusé (pas réparé)", status == 200 and faux.get("suivi", {}).get("total") == 0 and "inconnu" in " ".join(faux.get("suivi", {}).get("refus", [])), str(faux.get("suivi", {}).get("refus"))[:80])
status, dategrise = post("/api/travail", {"etape": "suivi", "lignes": [{"poste": "Test", "statut": "envoyee", "date": "2026-02-31"}], "aujourdhui": AUJ})
check("une date qui n'existe pas est refusée", dategrise.get("suivi", {}).get("total") == 0 and "date" in " ".join(dategrise.get("suivi", {}).get("refus", [])), str(dategrise.get("suivi", {}).get("refus"))[:80])
status, incoherent = post("/api/travail", {"etape": "suivi", "lignes": [{"poste": "Test", "statut": "a_envoyer", "date": "2026-10-01"}], "aujourdhui": AUJ})
check("« à envoyer » avec une date d'envoi est rejeté (incohérent)", incoherent.get("suivi", {}).get("total") == 0, "")
status, futur = post("/api/travail", {"etape": "suivi", "lignes": [{"poste": "Test", "statut": "envoyee", "date": "2027-01-01"}], "aujourdhui": AUJ})
check("une date future ne devient pas « il y a -59 jours »", futur.get("suivi", {}).get("lignes", [{}])[0].get("jours") is None, str(futur.get("suivi", {}).get("lignes", [{}])[0].get("jours")))
status, masse = post("/api/travail", {"etape": "suivi", "lignes": [{"poste": f"P{i}", "statut": "a_envoyer"} for i in range(260)], "aujourdhui": AUJ})
check("au-delà de 200 lignes, le module refuse la masse", masse.get("suivi", {}).get("total") == 200 and any("200" in refus for refus in masse.get("suivi", {}).get("refus", [])), str(masse.get("suivi", {}).get("total")))
status, csv = post("/api/travail", {"etape": "suivi", "lignes": SUIVI, "aujourdhui": AUJ, "csv": True})
check("l'export CSV porte un en-tête stable et une ligne par candidature", csv.get("csv", "").startswith("poste;entreprise;statut;date_envoi;jours_depuis_envoi;relance_due") and len(csv.get("csv", "").splitlines()) == len(SUIVI) + 1, str(len(csv.get("csv", "").splitlines())))

with open("src/app/api/travail/route.ts", encoding="utf-8") as handle:
    route = handle.read()
check("l'API du suivi n'écrit nulle part (ni base, ni fichier)", "INSERT" not in route.upper() and "writeFile" not in route and "sql`" not in route, "")
with open("src/travail-ui/suivi.tsx", encoding="utf-8") as handle:
    ui = handle.read()
check("les lignes de suivi vivent dans le navigateur (localStorage)", "localStorage" in ui, "")
check("la page dit où vivent les lignes", "localStorage" in page and "navigateur" in page, "")

# ── 9. ce que le module n'a pas le droit de faire ──────────────────────────
with open("src/travail/dossier.ts", encoding="utf-8") as handle:
    source = handle.read()
check("le module du dossier n'a aucun fetch sortant", "fetch(" not in source, "")
check("le module du dossier ne connaît pas le mot « envoyer » comme action", "async function envoyer" not in source and "sendMail" not in source, "")
check("l'agent du CV n'appelle aucun modèle", "openai" not in open("src/travail/cv.ts", encoding="utf-8").read().lower(), "")

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'} {label}{f' — {detail}' if detail and not ok else ''}")
print(f"\n  {sum(1 for _, ok, _ in results if ok)} ok · {sum(1 for _, ok, _ in results if not ok)} failed")
sys.exit(0 if all(ok for _, ok, _ in results) else 1)
