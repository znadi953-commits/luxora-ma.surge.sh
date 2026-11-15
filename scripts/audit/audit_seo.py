#!/usr/bin/env python3
"""La page qu'un visiteur — et un moteur — reçoit vraiment.

Ce portier existe à cause d'un audit extérieur : « /login a un seul H2, 84 mots, 3 liens internes, et
1,1 s avant le premier octet ». Les quatre reproches sont mesurables, donc vérifiables ici :

  1. **des sections** : au moins trois `<h2>` dans le HTML servi (un titre et du vide, ce n'est pas
     une page) ;
  2. **le texte est dans le HTML**, pas seulement dessiné par JavaScript : on compte les mots du
     document tel que le serveur l'envoie, `<script>` et `<style>` retirés. Un crawler, un aperçu
     social ou un lecteur d'écran ne rejouent pas le rendu React ;
  3. **assez de contenu** : 300 mots au moins sur les pages de contenu (/login et /signup compris :
     quelqu'un qui arrive là doit savoir ce qu'il achète) ;
  4. **des liens qui portent un nom** : au moins cinq liens internes distincts, hors fichiers
     techniques (`/_next/…`, `manifest`, `favicon`) ;
  5. **un premier octet rapide** : moins de 800 ms, meilleur de trois essais. Ignoré quand on vise un
     serveur de développement local, qui compile à la demande : comparer les deux serait mentir.

Usage : python3 scripts/audit/audit_seo.py https://luxora-studio-blush.vercel.app
"""
import re
import sys
import time
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
LOCAL = any(hint in BASE for hint in ("127.0.0.1", "localhost", "0.0.0.0"))
results = []

CONTENT = ["/", "/signup", "/login", "/services", "/echelle", "/support"]
MIN_WORDS = 300
MIN_H2 = 3
MIN_LINKS = 5
TTFB_MS = 800


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def words(html: str) -> int:
    stripped = re.sub(r"(?is)<(script|style|svg|template)[^>]*>.*?</\1>", " ", html)
    return len([w for w in re.split(r"\s+", re.sub(r"(?s)<[^>]+>", " ", stripped)) if w.strip()])


def fetch(path: str) -> tuple[int, str, float]:
    request = urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0 (seo)"})
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, response.read().decode("utf-8", "replace"), (time.perf_counter() - started) * 1000
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace"), (time.perf_counter() - started) * 1000


def labelled(html: str) -> set[str]:
    """Les liens internes qui portent un nom.

    Un lien-icône n'est pas un lien vide : s'il a un `aria-label`, un `title` ou une image avec un
    `alt`, un lecteur d'écran et un moteur le comprennent. Ce portier reproche le lien **muet**, pas
    le lien dessiné."""
    named: set[str] = set()
    for match in re.finditer(r"(?is)<a\b([^>]*)>(.*?)</a>", html):
        attributes, inner = match.group(1), match.group(2)
        href = re.search(r'href="(/[^"#?]*)"', attributes)
        if not href:
            continue
        target = href.group(1)
        if target.startswith(("/_next", "/favicon", "/manifest", "/icon", "/apple-touch")):
            continue
        text = re.sub(r"(?s)<[^>]+>", " ", inner).strip()
        described = re.search(r'(?i)(aria-label|title)="[^"]+"', attributes) or re.search(r'(?i)alt="[^"]+"', inner)
        if text or described:
            named.add(target)
    return named


def internal(html: str) -> set[str]:
    found = set(re.findall(r'href="(/[^"#?]*)"', html))
    return {href for href in found if not href.startswith(("/_next", "/favicon", "/manifest", "/icon", "/apple-touch"))}


for path in CONTENT:
    code, html, first = fetch(path)
    if code != 200:
        check(f"{path} répond 200", False, str(code))
        continue
    h2 = len(re.findall(r"(?i)<h2[\s>]", html))
    links = labelled(html)
    total = words(html)
    check(f"{path} · au moins {MIN_H2} sections (h2)", h2 >= MIN_H2, f"{h2} h2")
    check(f"{path} · le texte est dans le HTML ({total} mots)", total >= MIN_WORDS, f"{total} mots")
    check(f"{path} · au moins {MIN_LINKS} liens internes nommés", len(links) >= MIN_LINKS, f"{len(links)} : {', '.join(sorted(links)[:8])}")
    # le contenu ne doit pas vivre dans un <noscript> : ce serait du texte que presque personne ne lit
    noscript = " ".join(re.findall(r"(?is)<noscript[^>]*>(.*?)</noscript>", html))
    inside = words(noscript)
    check(f"{path} · le contenu principal n'est pas dans un <noscript>", inside < total * 0.5, f"{inside} / {total} mots en noscript")

# ── le premier octet : trois essais, on garde le meilleur ──────────────────────────────────────
if LOCAL:
    check("premier octet < 800 ms", True, "non mesuré : serveur de développement local")
else:
    best = min(fetch("/login")[2] for _ in range(3))
    check("/login · premier octet < 800 ms", best < TTFB_MS, f"{best:.0f} ms")
    # et la page est mise en cache pour les autres : sans ça chaque visite repaie le rendu
    request = urllib.request.Request(BASE + "/login", headers={"user-agent": "luxora-gate/1.0 (seo)"})
    with urllib.request.urlopen(request, timeout=60) as response:
        cache = response.headers.get("cache-control", "")
        hit = response.headers.get("x-vercel-cache", "")
    check("/login · la réponse est mise en cache", "s-maxage" in cache or "max-age" in cache, cache or "aucun Cache-Control")
    check("/login · servie par le cache au deuxième appel", hit.upper() in ("HIT", "STALE", ""), hit or "en-tête absent")

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'} {label}{f' — {detail}' if detail and not ok else ''}")
print(f"\n  {sum(1 for _, ok, _ in results if ok)} ok · {sum(1 for _, ok, _ in results if not ok)} failed")
sys.exit(0 if all(ok for _, ok, _ in results) else 1)
