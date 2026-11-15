#!/usr/bin/env python3
"""Le score de prospection — il trie la liste et montre les trous.

Colonne `score` interdite à la main : elle est **calculée** ici, à partir des cinq critères de la
grille (`reports/prospection.md`). Si un critère manque, la ligne n'est pas notée : elle est signalée
« incomplète » — un prospect noté sur trois critères sur cinq a l'air d'un 6/10 et n'en est pas un.

    python3 scripts/prospection.py reports/prospection.csv
    python3 scripts/prospection.py --demo
"""
from __future__ import annotations

import argparse
import csv
import sys
import tempfile
from pathlib import Path

CRITERES = ["a_site", "activite_recente", "paie_deja", "decideur", "budget"]
NOMS = {
    "a_site": "a un site (0 = aucun ← viser ici)",
    "activite_recente": "activité visible",
    "paie_deja": "paie déjà pour sa visibilité",
    "decideur": "décideur joignable",
    "budget": "budget cohérent avec le catalogue",
}

DEMO = """nom,segment,quartier,telephone,a_site,activite_recente,paie_deja,decideur,budget,statut,prochaine_action,date
Cabinet Exemple A,2 - cabinet,Maarif,+212 6XX XX XX XX,0,2,1,2,2,nouveau,appeler,2026-11-03
Traiteur Exemple B,3 - restauration,Gauthier,,2,2,0,1,2,nouveau,ecrire,2026-11-03
Boutique Exemple C,4 - instagram,Sidi Belyout,,0,2,2,2,1,nouveau,ecrire,2026-11-03
PME Exemple D,6 - industrie,Ain Sebaa,,2,1,2,2,2,nouveau,appeler,2026-11-03
Association Exemple E,8 - association,Hay Hassani,,0,0,0,1,0,froid,ne pas appeler,2026-11-03
Incomplet Exemple F,5 - école,Centre-ville,,0,,2,2,1,nouveau,a completer,2026-11-03
"""


def lire(csv_path: Path) -> tuple[list[dict], list[str]]:
    with csv_path.open(encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        return list(reader), list(reader.fieldnames or [])


def note(ligne: dict) -> tuple[int | None, list[str]]:
    """Le score, et la liste des critères qui manquent ou sortent de 0–2."""
    manquants, total = [], 0
    for critere in CRITERES:
        brut = (ligne.get(critere) or "").strip()
        if brut not in {"0", "1", "2"}:
            manquants.append(critere)
            continue
        total += int(brut)
    return (None if manquants else total), manquants


def verdict(score: int | None) -> str:
    if score is None:
        return "incomplet"
    if score >= 8:
        return "appeler aujourd'hui"
    if score >= 5:
        return "message écrit d'abord"
    return "ne pas appeler"


def rendre(lignes: list[dict]) -> int:
    if not lignes:
        print("  Aucune ligne : le fichier est vide.")
        return 1

    notees, incompletes = [], []
    for ligne in lignes:
        score, manquants = note(ligne)
        (incompletes if score is None else notees).append((ligne, score, manquants))
    notees.sort(key=lambda entry: entry[1], reverse=True)

    print("\n  Prospection — par priorité")
    print("  " + "─" * 96)
    print(f"  {'nom':30} {'segment':18} {'score':>5}  verdict")
    print("  " + "─" * 96)
    for ligne, score, _ in notees:
        nom = (ligne.get("nom") or "(sans nom)")[:30]
        segment = (ligne.get("segment") or "—")[:18]
        print(f"  {nom:30} {segment:18} {score:>3}/10  {verdict(score)}")
    print("  " + "─" * 96)

    if incompletes:
        print(f"\n  {len(incompletes)} ligne(s) incomplète(s) — non notées, et c'est voulu :")
        for ligne, _, manquants in incompletes:
            nom = (ligne.get("nom") or "(sans nom)")[:30]
            print(f"   · {nom:30} manque : {', '.join(manquants)}")

    chauds = sum(1 for _, score, _ in notees if score is not None and score >= 8)
    froids = sum(1 for _, score, _ in notees if score is not None and score <= 4)
    print(f"\n  {chauds} à appeler aujourd'hui · {len(notees) - chauds - froids} à écrire · {froids} à laisser")
    print(f"  {len(incompletes)} incomplète(s) : complète la grille avant d'appeler.\n")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Le score de prospection (grille de 5 critères, /10).")
    parser.add_argument("fichier", nargs="?", help="le CSV à trier")
    parser.add_argument("--demo", action="store_true", help="exemple avec des lignes fictives")
    args = parser.parse_args()

    if args.demo:
        # le fichier doit être refermé avant d'être relu, sinon on lit un fichier encore vide
        chemin_demo = Path(tempfile.mkdtemp()) / "demo.csv"
        chemin_demo.write_text(DEMO, encoding="utf-8")
        return rendre(lire(chemin_demo)[0])
    if not args.fichier:
        parser.error("donne un fichier, ou --demo")
    chemin = Path(args.fichier)
    if not chemin.exists():
        print(f"  {chemin} n'existe pas. Le modèle : reports/prospection.csv")
        return 1
    lignes, entetes = lire(chemin)
    attendues = {"nom", "segment", *CRITERES}
    if not attendues.issubset(set(entetes)):
        print(f"  Il manque des colonnes : {sorted(attendues - set(entetes))}")
        return 1
    return rendre(lignes)


if __name__ == "__main__":
    sys.exit(main())
