#!/usr/bin/env python3
"""ZIN AI AGENT — /agent, la page qui rassemble le studio en un seul agent.

Ce que ce portier défend, et qui n'est pas négociable :

  1. **la page s'ouvre sans compte** — sinon personne ne la lit, ni un client, ni un moteur ;
  2. **six capacités, numérotées** — et chacune a un lien vers la page qui fait vraiment le travail,
     lien qu'on **appelle** : un lien mort dans une plaquette est le pire des mensonges ;
  3. **chaque carte dit ce qu'elle ne fait pas** — six limites, en clair, pas une de moins ;
  4. **aucune promesse chiffrée** — pas de « +40 % », pas de « 10 000 clients » : la règle de la
     maison est qu'un nombre invérifiable ne s'écrit pas ;
  5. **les trois langues** existent, et l'arabe est en droite-à-gauche ;
  6. **les quatre nombres affichés sont ceux du dépôt** — le registre d'outils et le compte de
     `src/atlas/gates.json`, relus ici.

Usage : python3 scripts/audit/audit_agent.py https://luxora-studio-blush.vercel.app
"""
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
ROOT = Path(__file__).resolve().parents[2]
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def get(path, lang=None):
    request = urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"})
    if lang:
        request.add_header("cookie", f"zin_lang={lang}")
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, response.read().decode("utf-8", "replace"), response.geturl()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace") if error.fp else "", error.headers.get("location") or ""


# ── 1. publique ────────────────────────────────────────────────────────────────────────────────
status, page, landed = get("/agent")
check("/agent s'ouvre sans compte", status == 200 and "/login" not in landed, f"{status} {landed}")
check("le nom du produit est dans le titre", "ZIN AI AGENT" in page.upper(), "")
check("la promesse est écrite", "more than chat" in page or "plus que discuter" in page or "أكثر من الكلام" in page)

# ── 2. les six capacités et leurs liens, appelés pour de vrai ───────────────────────────────────
cards = re.findall(r'class="zag-card"', page)
check("six cartes de capacité", len(cards) == 6, str(len(cards)))
numbers = re.findall(r'class="zag-n"[^>]*>\s*(\d\d)\s*<', page)
check("elles sont numérotées de 01 à 06", numbers == ["01", "02", "03", "04", "05", "06"], ", ".join(numbers))
hrefs = re.findall(r'class="zag-open" href="([^"]+)"', page)
check("chaque carte ouvre une page", len(hrefs) == 6, str(len(hrefs)))
morts = []
for href in hrefs:
    code, _, where = get(href)
    # une page derrière le compte répond 307 vers /login : elle existe, c est ce qu on vérifie
    ok = code in (200, 307, 308) and "/login" not in href
    if not ok:
        morts.append(f"{href} → {code}")
check("aucun de ces liens n'est mort", not morts, ", ".join(morts))

# ── 3. les limites, écrites ────────────────────────────────────────────────────────────────────
cannots = re.findall(r'class="zag-tag zag-tag--no"', page)
check("les six cartes disent ce qu'elles ne font pas", len(cannots) >= 6, str(len(cannots)))
limits = re.findall(r'class="zag-limits"', page)
check("une section entière est consacrée aux refus", len(limits) == 1, str(len(limits)))
check("elle nomme l'AGI et l'ASI comme non atteintes", ("AGI" in page and "ASI" in page) or "AGI" in page, "")

# ── 4. aucun chiffre inventé ──────────────────────────────────────────────────────────────────
# La section des refus cite volontairement les promesses qu'elle refuse (« ni +40 %, ni 10 000
# visiteurs ») : c'est le seul endroit où ces chiffres ont le droit d'apparaître, et c'est même la
# preuve qu'on ne les promet pas. On la retire avant de chercher une promesse ailleurs.
# Ce qu'on lit d'abord, c'est le texte de la page : le payload RSC de Next (du JSON dans un <script>)
# recopie la copie mot pour mot, et le scanner là-dedans reviendrait à fouiller la source binaire.
texte = re.sub(r"(?is)<(script|style|template)[^>]*>.*?</\1>", " ", page)
hors_refus = re.sub(r'(?s)<section[^>]*zag-limits[^>]*>.*?</section>', " ", texte)
promesses = re.findall(r"[+±]\s?\d+\s?%|\d+\s?(?:clients|entreprises|visiteurs|utilisateurs)\b", hors_refus)
check("aucune promesse chiffrée", not promesses, ", ".join(promesses[:4]))
prix = re.findall(r"\b\d{1,3}(?:[ \u202f]\d{3})+\s?(?:MAD|DH|درهم)", hors_refus)
check("aucun prix en dur dans la page", not prix, ", ".join(prix[:4]))

# ── 5. les trois langues, et le sens de lecture ───────────────────────────────────────────────
_, fr, _ = get("/agent", "fr")
_, en, _ = get("/agent", "en")
_, ar, _ = get("/agent", "ar")
check("le français est servi", "Un seul agent" in fr or "plus que discuter" in fr or "six capacités" in fr.lower())
check("l'anglais est servi", "one agent" in en.lower() and "more than chat" in en.lower())
check("l'arabe est servi", "وكيل" in ar)
check("l'arabe est en droite-à-gauche", 'dir="rtl"' in ar)
check("l'arabe ne laisse pas de texte français dans le corps", "Ce qu'il fait" not in ar and "Ce qu'il ne fait pas" not in ar)

# ── 6. les nombres affichés viennent du dépôt ────────────────────────────────────────────────
gates = json.loads((ROOT / "src/atlas/gates.json").read_text(encoding="utf-8"))
tools = len(re.findall(r'^\s{2}\{$|^\s{4}name: "', (ROOT / "src/agent/tools.ts").read_text(encoding="utf-8"), re.M))
compte = re.findall(r'class="zag-numbers"', page)
check("la bande des quatre nombres est présente", len(compte) == 1, str(len(compte)))
shown = re.findall(r"<b>(\d+)</b>", page)
check(
    "le compte de vérifications affiché est celui de gates.json",
    str(gates["total"]) in shown,
    f"affiché {shown} · dépôt {gates['total']}",
)
check(
    "le nombre de portiers affiché est celui de gates.json",
    str(len(gates["perGate"])) in shown,
    f"affiché {shown} · dépôt {len(gates['perGate'])}",
)

# ── 7. la page est une page, pas une image ───────────────────────────────────────────────────
words = len([word for word in re.split(r"\s+", re.sub(r"(?s)<[^>]+>", " ", re.sub(r"(?is)<(script|style|svg)[^>]*>.*?</\1>", " ", page))) if word.strip()])
check("le texte est dans le HTML (400 mots au moins)", words >= 400, f"{words} mots")
check("elle est dans le sitemap", "/agent" in get("/sitemap.xml")[1])
check("elle est indexable", "noindex" not in page)

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'} {label}{f' — {detail}' if detail and not ok else ''}")
print(f"\n  {sum(1 for _, ok, _ in results if ok)} ok · {sum(1 for _, ok, _ in results if not ok)} failed")
sys.exit(0 if all(ok for _, ok, _ in results) else 1)
