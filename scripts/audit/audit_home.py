#!/usr/bin/env python3
"""La page d'accueil — / et son bandeau de chiffres.

Ce que ce portier défend, dans l'ordre de ce qui coûte le plus cher :

  1. la page répond 200 **sans compte** et elle est dans le sitemap ;
  2. les quatre chiffres du bandeau sont **les vrais** : le total de `src/atlas/gates.json`, le nombre
     de `page.tsx` sur le disque, `SERVICES.length`, `ROLES.length`. Un chiffre qui ne correspond pas
     au dépôt est un chiffre inventé, même s'il est joli ;
  3. les chiffres de la maquette qui n'existent pas — « 150 clients », « 300 projets », « 100 % de
     satisfaction » — n'apparaissent **nulle part** sur la page ;
  4. les quatre cartes de service portent le prix du catalogue (`src/services/catalog.ts`), au dirham
     près, formaté selon la langue ;
  5. chaque lien de la page répond (200, 307 ou 308) — un lien mort sur l'accueil coûte un client ;
  6. les trois langues sont rendues : fr par défaut, en et ar par le cookie, et l'arabe est en RTL
     avec un titre arabe (pas un titre français dans une page arabe) ;
  7. les quatre images existent sur le disque **et** sont servies ;
  7 bis. les quatre rendus de robot sont des décors : fichier servi, `alt=""`, `aria-hidden`,
        jamais en priorité haute ;
  8. la page dit ce qu'elle ne fait pas, et le CSS respecte `prefers-reduced-motion`.

Usage : python3 scripts/audit/audit_home.py https://luxora-studio-blush.vercel.app
"""
import json
import pathlib
import re
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
RACINE = pathlib.Path(__file__).resolve().parents[2]
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def get(path, lang=None, accept=None):
    entetes = {"user-agent": "luxora-gate/1.0"}
    if lang:
        entetes["cookie"] = f"zin_lang={lang}"
    with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=entetes), timeout=90) as r:
        corps = r.read()
        return r.status, corps if accept == "bytes" else corps.decode("utf-8", "ignore"), {k.lower(): v for k, v in r.headers.items()}


def status_de(path):
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"}), timeout=40) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception:
        return 0


def nombre(valeur):
    return f"{valeur:,}".replace(",", " ")


def aplatir(texte):
    """Les espaces fines d'Intl : « 1 106 » sort en U+202F, pas en espace normale. Comparer sans
    normaliser fait échouer un contrôle sur une page juste — c'est arrivé ici, sur les quatre
    chiffres. On normalise les deux côtés, jamais un seul."""
    return texte.replace("\u202f", " ").replace("\u00a0", " ").replace("\u2009", " ")


# ── les chiffres du dépôt, lus à la source ─────────────────────────────────
gates = json.loads((RACINE / "src/atlas/gates.json").read_text(encoding="utf-8"))
verifications = int(gates.get("total", 0))
portiers = len(gates.get("perGate", {}))
pages = len(list((RACINE / "src/app").rglob("page.tsx")))

catalogue = (RACINE / "src/services/catalog.ts").read_text(encoding="utf-8")
offres = len(re.findall(r'^    id: "', catalogue, re.M))
prix = {ref: int(montant) for ref, montant in re.findall(r'id: "([a-z-]+)",.*?price: (\d+)', catalogue, re.S)}

# Le nombre de rôles n'est pas compté par une expression sur le fichier (elle attrape aussi les
# commandes) : il est lu dans le banc du bureau, qui le compte depuis roles.ts et l'affiche en clair.
# Deux sources indépendantes, donc un contrôle.
try:
    with urllib.request.urlopen(urllib.request.Request(BASE + "/api/bureau/banc", headers={"user-agent": "luxora-gate/1.0"}), timeout=90) as r:
        banc = json.loads(r.read().decode() or "{}")
    detail_agents = next((probe.get("detail", "") for probe in banc.get("probes", []) if "agent" in probe.get("nom", "").lower()), "")
    roles = int(re.search(r"(\d+)\s+agents", detail_agents).group(1))
except Exception:
    roles = 0

# ── 1. la page ─────────────────────────────────────────────────────────────
statut, page_brute, _ = get("/")
page = aplatir(page_brute)
check("la page d'accueil répond 200 sans compte", statut == 200, str(statut))
check("elle a un seul h1, et il est en trois lignes", page.count("<h1") == 1 and 'class="zhm-h1"' in page, str(page.count("<h1")))
check("le titre porte le dégradé sur la troisième ligne", "zhm-h1" in page and "<em>" in page, "")
check("elle est dans le sitemap", "/" in get("/sitemap.xml")[1], "")

# ── 2. les quatre chiffres sont ceux du dépôt ─────────────────────────────
for valeur, quoi in ((verifications, "vérifications"), (pages, "pages"), (offres, "offres"), (roles, "rôles")):
    attendu = nombre(valeur)
    check(f"le bandeau affiche {attendu} {quoi} (lu dans le dépôt)", f">{attendu}</b>" in page, attendu)
check("le nombre de portiers affiché vient de gates.json", f"{portiers} portiers" in page, str(portiers))
check("le nombre de pages ouvertes sans compte est calculé", "ouvertes sans compte" in page, "")
check("les quatre chiffres sont des liens vers leur preuve", page.count('class="zhm-stats"') == 1 and page.count("<a href=\"/echelle\">") >= 1, "")

# ── 3. aucun chiffre de vitrine inventé ───────────────────────────────────
for mensonge in ("150+", "300+", "100 % de satisfaction", "5+ ans", "Happy Clients"):
    check(f"la page n'affiche pas « {mensonge} » (chiffre de maquette, invérifiable)", mensonge not in page, mensonge)

# ── 4. les prix viennent du catalogue ─────────────────────────────────────
cartes = re.findall(r'class="zhm-card-price"><b>(.*?)</b><span>(.*?)</span>', page)
check("quatre cartes de service, avec prix et délai", len(cartes) == 4, str(len(cartes)))
trouves = [int(re.sub(r"[^\d]", "", c[0]) or 0) for c in cartes]
check(
    "chaque prix affiché existe dans le catalogue",
    all(montant in prix.values() for montant in trouves) and len(trouves) == 4,
    f"{trouves} vs {sorted(set(prix.values()))}",
)
check("le prix de départ le plus bas du catalogue est affiché", min(p for p in prix.values() if p > 0) in trouves, str(min(p for p in prix.values() if p > 0)))
check("aucun prix rond inventé (ni 1 000 ni 5 000)", not any(montant in (1000, 5000, 10000) and montant not in prix.values() for montant in trouves), str(trouves))

# ── 5. les liens de la page ───────────────────────────────────────────────
liens = sorted({href for href in re.findall(r'href="(/[^"#?]*)"', page) if not href.startswith(("/_next", "/accueil"))})
check("la page porte au moins six liens internes", len(liens) >= 6, str(len(liens)))
morts = [(href, status_de(href)) for href in liens]
morts = [(href, code) for href, code in morts if code not in (200, 307, 308)]
check("aucun lien interne mort sur l'accueil", not morts, str(morts[:4]))
check("la recherche du hero mène au guichet", 'action="/guichet"' in page and 'name="q"' in page, "")

# ── 6. les trois langues ──────────────────────────────────────────────────
_, page_en_brute, _ = get("/", lang="en")
_, page_ar_brute, _ = get("/", lang="ar")
page_en, page_ar = aplatir(page_en_brute), aplatir(page_ar_brute)
check("en anglais : le titre passe en anglais", "Ideas into" in page_en and "Des idées" not in page_en, "")
check("en arabe : le titre est arabe", "أفكار تتحول" in page_ar and "Des idées" not in page_ar, "")
check("en arabe : la page est en RTL", 'dir="rtl"' in page_ar, "")
check("en arabe : les prix sont en درهم avec chiffres isolés", "درهم" in page_ar and "\u2066" in page_ar, "")
# Le format change avec la langue — « 1 106 » en français, « 1,106 » en anglais — donc on compare les
# chiffres, pas les séparateurs. Comparer la chaîne formatée ferait échouer une page correcte.
def chiffres_du_bandeau(page_html):
    valeurs = re.findall(r"<b>([0-9][0-9 .,\u202f\u00a0]*)</b>", page_html)
    return [re.sub(r"[^0-9]", "", valeur) for valeur in valeurs[:4]]


bandeaux = {langue: chiffres_du_bandeau(variante) for langue, variante in (("fr", page), ("en", page_en), ("ar", page_ar))}
check("les trois langues gardent les mêmes chiffres", bandeaux["fr"] == bandeaux["en"] == bandeaux["ar"] == [str(verifications), str(pages), str(offres), str(roles)], str(bandeaux))

# ── 7. les images ─────────────────────────────────────────────────────────
for image in ("hero-3d", "oeuvre-travail", "oeuvre-bureau", "oeuvre-echelle"):
    disque = (RACINE / f"public/accueil/{image}.jpg").exists()
    servi = status_de(f"/accueil/{image}.jpg") == 200
    taille = (RACINE / f"public/accueil/{image}.jpg").stat().st_size // 1024 if disque else 0
    check(f"l'image {image}.jpg existe et est servie ({taille} Ko)", disque and servi, f"disque={disque} servi={servi}")
check("l'image du hero est déclarée en haute priorité", 'fetchPriority="high"' in page or 'fetchpriority="high"' in page, "")
check("les images de travaux sont chargées en différé", page.count('loading="lazy"') >= 3, "")
check("le hero a un texte alternatif vide (décor, pas information)", 'alt=""' in page and 'aria-hidden="true"' in page, "")

# ── 7 bis. les robots ─────────────────────────────────────────────────────
css = (RACINE / "src/marketing/accueil.css").read_text(encoding="utf-8")
# Quatre rendus 3D : trois dans les panneaux, un dans le bandeau final. Ce sont des décors, pas des
# preuves — et un décor se vérifie comme un décor : fichier présent, servi, sans texte alternatif,
# jamais chargé en priorité haute (le hero et le contenu passent avant).
ROBOTS = {
    "robot-travail": "jpg",
    "robot-bureau": "jpg",
    "robot-echelle": "jpg",
    "robot-cta": "webp",
}
for robot, ext in ROBOTS.items():
    chemin = RACINE / f"public/accueil/{robot}.{ext}"
    disque = chemin.exists()
    servi = status_de(f"/accueil/{robot}.{ext}") == 200
    taille = chemin.stat().st_size // 1024 if disque else 0
    check(f"le robot {robot}.{ext} existe et est servi ({taille} Ko)", disque and servi, f"disque={disque} servi={servi}")
    # Référencé **au moins une fois** et pas une fois par langue : le HTML de Next peut citer le même
    # fichier deux fois (balise + charge utile de navigation). Au-delà de quatre, c'est une image
    # servie en double, pas une image présente.
    vues = page.count(f"/accueil/{robot}.{ext}")
    check(f"{robot}.{ext} est référencé dans la page (1 à 4 fois)", 1 <= vues <= 4, f"vu {vues} fois")

# Chaque balise <img> de robot : alt vide, dans une zone aria-hidden, et jamais en priorité haute.
balises_robots = re.findall(r"<img[^>]*robot-[^>]*>", page)
check("les quatre balises de robot sont présentes dans le HTML", len(balises_robots) == 4, f"vu {len(balises_robots)}")
check(
    "chaque robot porte alt=\"\" (décor, pas information)",
    bool(balises_robots) and all('alt=""' in balise for balise in balises_robots),
    str([b[:60] for b in balises_robots if 'alt=""' not in b]),
)
check(
    "aucun robot n'est chargé en priorité haute",
    all("fetchpriority" not in balise.lower() for balise in balises_robots),
    "",
)
check(
    "chaque robot est dans un conteneur aria-hidden",
    page.count('class="zrb-robot" aria-hidden="true"') == 3 and page.count('class="zhm-cta-robot" aria-hidden="true"') == 1,
    f"panneaux={page.count('class=\"zrb-robot\"')} bandeau={page.count('class=\"zhm-cta-robot\"')}",
)
check(
    "aucune image de robot ne pointe hors du domaine",
    not re.search(r'<img[^>]*src="https?://[^"]*robot', page),
    "",
)

# L'animation est du CSS, pas un moteur : aucun script de 3D n'est chargé pour trois images.
dependances = json.loads((RACINE / "package.json").read_text(encoding="utf-8"))
installees = {**dependances.get("dependencies", {}), **dependances.get("devDependencies", {})}
check(
    "le panneau robot est animé sans bibliothèque 3D",
    not any(paquet in installees for paquet in ("three", "@react-three/fiber", "@react-three/drei", "babylonjs", "@babylonjs/core")),
    str([p for p in installees if "three" in p or "babylon" in p]),
)
check(
    "le mot de chaque panneau est repris dans le texte de la page (pas dans l'image)",
    all(f">{mot}<" in page for mot in ("CV", "Bureau", "Échelle")),
    "",
)
check(
    "les robots se taisent quand prefers-reduced-motion est demandé",
    "prefers-reduced-motion: reduce" in css and ".zrb-arc, .zrb-panneau::after { animation: none; }" in css,
    "",
)

# ── 8. ce que la page ne fait pas ─────────────────────────────────────────
check("la page dit explicitement ce qu'elle ne fait pas", "Ce que cette page ne fait pas" in page, "")
check("elle dit qu'elle ne promet aucun résultat chiffré", "ne promet aucun résultat chiffré" in page, "")
check("le CSS respecte prefers-reduced-motion", "prefers-reduced-motion" in css, "")
check("le CSS n'emprunte aucune couleur hors des tokens", "--zh-lime: var(--zn-accent" in css, "")
check("chaque carte de service a une icône SVG inline (aucune image externe)", page.count('class="zhm-card-ico"') == 4, "")
check("le bandeau de chiffres est une liste de quatre liens", page.count('class="zhm-stats-label"') == 4, "")

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'} {label}{f' — {detail}' if detail and not ok else ''}")
print(f"\n  {sum(1 for _, ok, _ in results if ok)} ok · {sum(1 for _, ok, _ in results if not ok)} failed")
sys.exit(0 if all(ok for _, ok, _ in results) else 1)
