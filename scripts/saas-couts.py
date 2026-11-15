#!/usr/bin/env python3
"""Le calcul du plan SaaS — seuil de rentabilité et coût à 10, 100, 1 000 utilisateurs.

Ce script ne contient **aucun tarif**. C'est le point : les prix des fournisseurs et le revenu par
client sont inconnus, et un chiffre inventé dans un plan financier est une faute, pas une estimation.
Tu fournis les nombres, il fait l'arithmétique — et il refuse de calculer s'il en manque un.

    # le seuil de rentabilité (phase 1)
    python3 scripts/saas-couts.py seuil --prix 199 --cout-fixe 450 --frais-pct 2.5 --frais-fixe 1.5

    # le coût d'exploitation à 10 / 100 / 1 000 utilisateurs (phase 2)
    python3 scripts/saas-couts.py echelle --gratuit 0 --cout-par-utilisateur 1.2 \\
        --cout-fixe 450 --conversion 5 --prix 199 --frais-pct 2.5 --frais-fixe 1.5

    # le pont entre les deux : combien de payants, combien de comptes au total
    python3 scripts/saas-couts.py pont --seuil 3 --conversion 5

Chaque sortie dit ce qu'elle ne sait pas : c'est la dernière ligne de chaque tableau.
"""
from __future__ import annotations

import argparse
import sys


def manquants(pairs: dict[str, float | None]) -> list[str]:
    return [nom for nom, valeur in pairs.items() if valeur is None]


def refus(noms: list[str]) -> int:
    print("  [to fill] — il manque : " + ", ".join(noms))
    print("  Je ne calcule pas avec une valeur supposée : un seuil calculé sur un prix inventé")
    print("  est plus dangereux qu'un seuil absent, parce qu'il a l'air d'un fait.")
    return 2


def euros(valeur: float) -> str:
    return f"{valeur:,.2f}".replace(",", " ").replace(".", ",")


def seuil(args: argparse.Namespace) -> int:
    manque = manquants({"prix": args.prix, "coût fixe": args.cout_fixe, "frais %": args.frais_pct, "frais fixe": args.frais_fixe})
    if manque:
        return refus(manque)

    net_par_client = args.prix - args.prix * (args.frais_pct / 100) - args.frais_fixe
    if net_par_client <= 0:
        print(f"  Le net par client est {euros(net_par_client)} MAD : chaque client coûte de l'argent.")
        print("  Aucun volume ne rend ce modèle rentable — c'est le prix ou les frais qu'il faut changer.")
        return 1

    clients = args.cout_fixe / net_par_client
    print("\n  Seuil de rentabilité")
    print("  ─────────────────────────────────────────────")
    print(f"  Prix affiché par client ........ {euros(args.prix)} MAD")
    print(f"  Frais de paiement .............. {args.frais_pct} % + {euros(args.frais_fixe)} MAD")
    print(f"  Net encaissé par client ........ {euros(net_par_client)} MAD")
    print(f"  Coût fixe mensuel .............. {euros(args.cout_fixe)} MAD")
    print(f"  → Clients payants nécessaires .. {clients:.1f}  (arrondi au-dessus : {int(clients) + (1 if clients % 1 else 0)})")
    if args.conversion:
        total = clients / (args.conversion / 100)
        print(f"  → Comptes au total à {args.conversion} % de conversion : {total:.0f}")
    print("  Ce que ce tableau ne dit pas : la TVA, l'impôt, ton temps, le taux d'échec de")
    print("  prélèvement. Ce sont des [to fill] tant qu'un comptable ne les a pas écrits.\n")
    return 0


def echelle(args: argparse.Namespace) -> int:
    manque = manquants({"coût fixe": args.cout_fixe, "coût par utilisateur": args.cout_par_utilisateur})
    if manque:
        return refus(manque)

    conversions = args.conversion or 0
    prix = args.prix or 0
    net = prix - prix * ((args.frais_pct or 0) / 100) - (args.frais_fixe or 0)

    print("\n  Coût d'exploitation à l'échelle (par mois)")
    print("  ───────────────────────────────────────────────────────────────────")
    print("  Comptes | Coût variable | Coût total | Payants | Encaissé net | Marge")
    print("  ───────────────────────────────────────────────────────────────────")
    for comptes in (10, 100, 1_000):
        variable = comptes * args.cout_par_utilisateur
        total = args.cout_fixe + variable
        payants = comptes * (conversions / 100)
        encaisse = payants * net
        marge = encaisse - total
        print(
            f"  {comptes:>7,}".replace(",", " ") + f" | {euros(variable):>13} | {euros(total):>10} | {payants:>7.0f} | "
            f"{euros(encaisse):>12} | {euros(marge):>10}"
        )
    print("  ───────────────────────────────────────────────────────────────────")
    print("  Ce que ce tableau ne dit pas : le coût du stockage au-delà des paliers gratuits,")
    print("  le prix du palier payant de chaque fournisseur, la TVA. [to fill] tant que non relevés.\n")
    return 0


def pont(args: argparse.Namespace) -> int:
    manque = manquants({"seuil": args.seuil, "conversion": args.conversion})
    if manque:
        return refus(manque)
    if args.conversion <= 0:
        print("  Une conversion de 0 % ne mène nulle part : aucun nombre de comptes ne donne un client payant.")
        return 1
    total = args.seuil / (args.conversion / 100)
    print("\n  Pont entre le seuil et le recrutement")
    print("  ─────────────────────────────────────────────")
    print(f"  Clients payants requis ......... {args.seuil:.1f}")
    print(f"  Conversion mesurée (à confirmer) {args.conversion} %")
    print(f"  → Comptes gratuits à recruter .. {total:.0f}")
    print("  Cette conversion est une hypothèse tant qu'elle n'a pas été mesurée sur les 10 premiers")
    print("  utilisateurs : c'est exactement ce que la phase 0 doit rapporter.\n")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Le calcul du plan SaaS — aucun tarif inclus, tout est fourni.")
    sub = parser.add_subparsers(dest="commande", required=True)

    s = sub.add_parser("seuil", help="phase 1 : combien de clients payants couvrent le coût fixe")
    s.add_argument("--prix", type=float)
    s.add_argument("--cout-fixe", type=float)
    s.add_argument("--frais-pct", type=float)
    s.add_argument("--frais-fixe", type=float)
    s.add_argument("--conversion", type=float, help="optionnel : pourcentage de comptes qui paient")
    s.set_defaults(run=seuil)

    e = sub.add_parser("echelle", help="phase 2 : coût et marge à 10 / 100 / 1 000 utilisateurs")
    e.add_argument("--cout-fixe", type=float)
    e.add_argument("--cout-par-utilisateur", type=float)
    e.add_argument("--conversion", type=float, help="pourcentage de comptes qui paient")
    e.add_argument("--prix", type=float, help="prix affiché (0 si tout est gratuit)")
    e.add_argument("--frais-pct", type=float, help="frais de paiement en pourcentage")
    e.add_argument("--frais-fixe", type=float, help="frais de paiement fixe par transaction")
    e.set_defaults(run=echelle)

    p = sub.add_parser("pont", help="combien de comptes gratuits pour atteindre le seuil")
    p.add_argument("--seuil", type=float)
    p.add_argument("--conversion", type=float)
    p.set_defaults(run=pont)

    args = parser.parse_args()
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())
