"""Les huit portes, en un chiffre — celui que l'atlas imprime.

La planche annonce « N vérifications ». Ce script est ce qui rend ce N vrai : il lance les huit
audits contre une adresse, lit la dernière ligne de chacun (« 44 ok · 0 failed »), et écrit la somme
et la date dans src/atlas/gates.json. La page importe ce fichier ; l'audit de l'atlas relit le même
fichier. Un chiffre qui ne se met pas à jour tout seul est une décoration, donc il n'est jamais écrit
à la main.

    python3 scripts/gates.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import json
import pathlib
import re
import subprocess
import sys
import datetime

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")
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
    "audit_guichet.py",
    "audit_atelier.py",
    "audit_manifests.py",
    "audit_echelle.py",
    "audit_tableau.py",
    "audit_equipe.py",
    "audit_bureau.py",
    "audit_events.py",
    "audit_travail.py",
    "audit_home.py",
    "audit_montage.py",
    "audit_seo.py",
    "audit_agent.py",
]
OUT = pathlib.Path("src/atlas/gates.json")


def main() -> None:
    total = 0
    failed = 0
    per: dict[str, int] = {}
    for gate in GATES:
        process = subprocess.run(
            [sys.executable, f"scripts/audit/{gate}", BASE], capture_output=True, text=True, timeout=900
        )
        match = re.search(r"(\d+) ok · (\d+) failed", process.stdout)
        if not match:
            print(f"  !! {gate} n'a pas rendu de compte : {process.stdout[-200:]}")
            sys.exit(1)
        ok_count, fail_count = int(match.group(1)), int(match.group(2))
        per[gate] = ok_count
        total += ok_count
        failed += fail_count
        print(f"  {gate:26} {ok_count:4} ok · {fail_count} failed")

    data = {
        "total": total,
        "countedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d"),
        "perGate": per,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"\n  {total} vérifications · écrites dans {OUT}")
    # `failed` était compté puis jeté : le script sortait en 0 même avec des portiers rouges, donc
    # personne ne pouvait s'en servir comme d'un contrôle dans une chaîne. Le fichier ne somme que les
    # vérifications **au vert** (total += ok_count), il reste donc juste ; c'est le code de sortie qui
    # manquait.
    if failed:
        print(f"  ÉCHEC · {failed} vérification(s) rouge(s) — le fichier ne compte que le vert")
        sys.exit(1)


if __name__ == "__main__":
    main()
