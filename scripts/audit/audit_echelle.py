#!/usr/bin/env python3
"""L'échelle — /echelle, la page qui dit où le studio s'arrête.

Ce que ce portier défend : la page ne peut pas devenir plus optimiste que le dépôt.

  1. elle répond 200 à un visiteur sans compte, et elle est dans le sitemap ;
  2. elle porte les sept barreaux, et les quatre états, dans le bon ordre ;
  3. les chiffres affichés sont ceux du dépôt (65 outils sont recomptés dans src/agent/tools.ts) ;
  4. les deux derniers barreaux sont écrits « hors de portée » et « spéculation » — jamais « atteint » ;
  5. la page nomme ce qui ne se vendra pas (AGI, ASI) aussi clairement que ce qui se vend ;
  6. canonical, JSON-LD et les trois liens de sortie existent.

Usage : python3 scripts/audit/audit_echelle.py https://luxora-studio-blush.vercel.app
"""
import json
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
    with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"}), timeout=60) as r:
        return r.status, r.read().decode("utf-8", "ignore")


status, page = get("/echelle")
check("/echelle answers 200 signed out", status == 200, str(status))
check("the page names the ladder in its title", "échelle" in page.lower() or "ladder" in page.lower())
check("seven rungs are printed", len(re.findall(r'class="zec-rung"', page)) == 7, str(len(re.findall(r'class="zec-rung"', page))))

states = re.findall(r'class="zec-rung" data-state="([a-z-]+)"', page)
check("the four states are used", sorted(set(states)) == ["atteint", "hors-de-portee", "partiel", "speculation"], ", ".join(states))
check("two rungs are reached (the model, the tool)", states.count("atteint") == 2, str(states.count("atteint")))
check("three rungs are partial (agent, team, orchestration)", states.count("partiel") == 3, str(states.count("partiel")))
check("AGI is out of reach, and says so", states[-2] == "hors-de-portee", states[-2] if len(states) > 1 else "")
check("ASI is a speculation, and says so", states[-1] == "speculation", states[-1] if states else "")

# les chiffres affichés doivent exister dans le dépôt
tools_file = ROOT / "src" / "agent" / "tools.ts"
tool_names = set(re.findall(r'^\s{4}\{?\s*name: "([a-z_0-9]+)"', tools_file.read_text(encoding="utf-8"), re.M)) if tools_file.exists() else set()
check("the tool count printed is the real one", f"<b>{len(tool_names)}</b>" in page, f"{len(tool_names)} outils dans le registre")

gates_file = ROOT / "src" / "atlas" / "gates.json"
total = 0
try:
    total = int(json.loads(gates_file.read_text(encoding="utf-8")).get("total") or 0)
except (OSError, json.JSONDecodeError, ValueError):
    total = 0
check("the gate count printed is the file's", total > 0 and f"<b>{total}</b>" in page, f"{total} dans gates.json")

check("the page says what will never be sold", "ne se vendra pas" in page or "never be sold" in page)
check("the page names AGI and ASI", "AGI" in page and "ASI" in page)
check("canonical points at /echelle", 'rel="canonical" href="https://' in page and "/echelle" in page.split('rel="canonical"')[1][:120], "")
check("structured data is on the page", "application/ld+json" in page)
for href in ("/services", "/atelier", "/perimetre"):
    check(f"a way out to {href}", f'href="{href}"' in page)

sitemap = urllib.request.urlopen(urllib.request.Request(BASE + "/sitemap.xml", headers={"user-agent": "luxora-gate/1.0"}), timeout=60).read().decode()
check("the page is in the sitemap", "/echelle" in sitemap)

# les trois langues existent dans le code, pas seulement dans le français
copy = (ROOT / "src" / "echelle" / "copy.ts").read_text(encoding="utf-8") if (ROOT / "src" / "echelle" / "copy.ts").exists() else ""
check("the copy exists in three languages", all(f"const {name}: EchelleCopy" in copy for name in ("fr", "en", "ar")))
check("the Arabic words are really Arabic", bool(re.search(r"[\u0600-\u06FF]{6,}", copy)))

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'}  {label}" + (f"  [{detail}]" if detail and not ok else ""))
failed = [label for label, ok, _ in results if not ok]
print()
print(f"{len(results) - len(failed)} ok · {len(failed)} failed")
sys.exit(1 if failed else 0)
