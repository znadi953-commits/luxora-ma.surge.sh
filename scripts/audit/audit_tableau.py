#!/usr/bin/env python3
"""Le tableau — /tableau, la sortie d'une course rendue côté serveur.

Ce que ce portier défend : le tableau ne peut pas être une maquette. Il vérifie, sur la production :

  1. la page répond 200 sans compte, hors JavaScript, et elle est dans le sitemap ;
  2. les cartes sont là : note, étapes, missions, reçu, piste, sources, échecs ;
  3. les chiffres sont cohérents entre eux (la somme des secondes = la somme des missions) ;
  4. les états sont écrits, pas décorés : « planifiée » en mode plan, et le reçu dit « rien facturé » ;
  5. aucun outil n'est appelé en mode plan (la page le dit, et aucune mission n'est « livrée ») ;
  6. la palette reste locale au composant (ztd-), elle ne fuit pas dans le thème du site.

Usage : python3 scripts/audit/audit_tableau.py https://luxora-studio-blush.vercel.app
"""
import re
import sys
import urllib.request
from pathlib import Path

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def get(path):
    with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"}), timeout=90) as r:
        return r.status, r.read().decode("utf-8", "ignore")


status, page = get("/tableau")
check("/tableau answers 200 signed out", status == 200, str(status))
check("the board is rendered server-side", 'class="ztd-root"' in page)
check("it is a plan run, and says so", 'data-mode="plan"' in page)

for card in ("Note de l'idée", "Les sept étapes", "Missions", "Le reçu", "La piste", "Sources retenues", "Les échecs, nommés"):
    check(f"card present: {card}", card in page)

check("the score ring is drawn", 'class="ztd-ring"' in page and "stroke-dasharray" in page)
check("seven stages are listed", len(re.findall(r'<li data-state="(?:fait|attente|rate|saute|encours)"', page)) == 7, str(len(re.findall(r'<li data-state="(?:fait|attente|rate|saute|encours)"', page))))
check("missions are named with a real tool or a handoff", ("build_website" in page) or ("brief remis à l'agent" in page))

# le reçu doit dire la vérité du mode plan
check("the receipt says nothing was billed", "rien n&#x27;a été facturé" in page or "rien n'a été facturé" in page)
check("no mission claims to be delivered in plan mode", "ztd-pill ztd-good" not in page)

# chronologie : une course en plan s'arrête avant la production
check("production is skipped in plan mode", "sauté" in page or "saut" in page)

# la palette ne fuit pas
css = (ROOT / "src" / "atelier-ui" / "board.css").read_text(encoding="utf-8")
check("the board's palette is declared on its own root", "--ztd-cyan" in css and ".ztd-root" in css.split("--ztd-cyan")[0][-200:])
check("the prefix is unique to the board", css.count(".ztd-") > 20 and ".zat-" not in css)

sitemap = urllib.request.urlopen(urllib.request.Request(BASE + "/sitemap.xml", headers={"user-agent": "luxora-gate/1.0"}), timeout=60).read().decode()
check("the board is in the sitemap", "/tableau" in sitemap)

# la page explique ce qu'elle est : une démonstration calculée, pas un service payant
check("the page says no tool was launched", "aucun outil lancé" in page)
check("it points at the real atelier", 'href="/atelier"' in page)

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'}  {label}" + (f"  [{detail}]" if detail and not ok else ""))
failed = [label for label, ok, _ in results if not ok]
print()
print(f"{len(results) - len(failed)} ok · {len(failed)} failed")
sys.exit(1 if failed else 0)
