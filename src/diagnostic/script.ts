/* Le script que le client garde — agent 3, deuxième livraison.
 *
 * Le rapport dit ce qui est ouvert ; ce script permet de le revérifier depuis la machine du client, à
 * la main, sans nous et sans rien installer. Bibliothèque standard seulement : urllib, ssl, re. Il ne
 * teste rien qui ne soit déjà public (les mêmes sept URL que le diagnostic), il n'écrit rien, et il
 * affiche un code de sortie non nul si une faille critique est trouvée — de quoi le mettre dans une
 * tâche planifiée.
 */

export function buildPythonScript(url: string, generatedAt: string): string {
  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Zin — controle local, lecture seule.

Genere pour ${url}
le ${generatedAt}

Ce script refait les verifications du diagnostic depuis votre machine :
il demande la page, lit les en-tetes, et regarde ce qui est laisse ouvert.
Il n'essaie aucun mot de passe, n'ecrit rien, et ne touche qu'a des
adresses publiques. Sept requetes GET au total.

Usage :
    python3 zin_check.py                 # utilise l'adresse ci-dessus
    python3 zin_check.py https://autre.ma
    python3 zin_check.py --json          # sortie machine

Code de sortie : 0 si rien de critique, 1 si une faille critique est trouvee.
"""

import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.request

TARGET = "${url}"
UA = "Zin-local-check/1.0 (lecture seule)"
TIMEOUT = 12


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Pour les fichiers prives : on veut le premier statut, pas la page de connexion au bout."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def opener_for(direct, context):
    """Un ouvreur par usage : avec ou sans suivi de redirection, toujours avec le contexte TLS."""
    handlers = [urllib.request.HTTPSHandler(context=context)]
    if direct:
        handlers.append(NoRedirect())
    return urllib.request.build_opener(*handlers)


def fetch(url, method="GET", direct=False):
    """Une requete, un statut, des en-tetes, le corps tronque. Jamais d'exception qui sorte."""
    request = urllib.request.Request(url, method=method, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
    })
    context = ssl.create_default_context()
    started = time.time()
    try:
        with opener_for(direct, context).open(request, timeout=TIMEOUT) as response:
            body = response.read(900000).decode("utf-8", "replace")
            return {
                "status": response.status,
                "headers": {k.lower(): v for k, v in response.headers.items()},
                "body": body,
                "url": response.geturl(),
                "ms": int((time.time() - started) * 1000),
            }
    except urllib.error.HTTPError as error:
        return {"status": error.code, "headers": {k.lower(): v for k, v in error.headers.items()}, "body": "", "url": url, "ms": int((time.time() - started) * 1000)}
    except Exception as error:  # reseau, TLS, DNS : on le dit, on ne devine pas
        return {"status": 0, "headers": {}, "body": "", "url": url, "ms": 0, "error": str(error)}


def count(text, pattern):
    return len(re.findall(pattern, text, flags=re.I))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    as_json = "--json" in sys.argv
    target = args[0] if args else TARGET
    if not re.match(r"^https?://", target):
        target = "https://" + target

    page = fetch(target)
    if page["status"] == 0:
        print("Le site n'a pas repondu : " + page.get("error", "inconnu"))
        return 1

    body = page["body"]
    headers = page["headers"]
    https = page["url"].startswith("https://")
    origin = re.match(r"^(https?://[^/]+)", page["url"]).group(1)

    findings = []

    def add(level, title, where, evidence):
        findings.append({"level": level, "title": title, "where": where, "evidence": evidence})

    # --- ce qui est ouvert -------------------------------------------------
    if not https:
        add("critique", "Pas de https", page["url"], "La page est servie en clair.")

    csp = headers.get("content-security-policy", "")
    if https and not csp:
        add("eleve", "Pas de Content-Security-Policy", "en-tete", "Aucun domaine autorise n'est declare.")
    if "frame-ancestors" not in csp and "x-frame-options" not in headers:
        add("moyen", "Page encadrable", "x-frame-options", "Un site tiers peut l'afficher dans une iframe.")
    if https and "strict-transport-security" not in headers:
        add("eleve", "Pas de HSTS", "strict-transport-security", "Rien n'impose le https a la prochaine visite.")
    if "nosniff" not in headers.get("x-content-type-options", "").lower():
        add("moyen", "Pas de nosniff", "x-content-type-options", "Le navigateur peut deviner le type des fichiers.")
    if "referrer-policy" not in headers:
        add("faible", "Pas de Referrer-Policy", "referrer-policy", "L'adresse complete part chez les tiers.")
    if "permissions-policy" not in headers:
        add("faible", "Pas de Permissions-Policy", "permissions-policy", "Camera, micro et position restent demandables.")
    if headers.get("server") or headers.get("x-powered-by"):
        add("faible", "Pile technique annoncee", "server / x-powered-by", (headers.get("server", "") + " " + headers.get("x-powered-by", "")).strip())

    mixed = count(body, r'(?:src|href)\\s*=\\s*["\\']http://') if https else 0
    if mixed:
        add("eleve", "Contenu mixte", str(mixed) + " ressource(s) en http", "La page se dit sure et charge des fichiers qui ne le sont pas.")

    blank = re.findall(r"<a\\b[^>]*target\\s*=\\s*[\\"']?_blank[^>]*>", body, flags=re.I)
    unsafe = [tag for tag in blank if not re.search(r"rel\\s*=\\s*[\\"'][^\\"']*(noopener|noreferrer)", tag, flags=re.I)]
    if unsafe:
        add("moyen", "Liens sans noopener", str(len(unsafe)) + " lien(s)", "L'onglet ouvert garde une poignee sur la page d'origine.")

    forms = re.findall(r"<form\\b[^>]*>", body, flags=re.I)
    mailto = [tag for tag in forms if re.search(r"action\\s*=\\s*[\\"']mailto:", tag, flags=re.I)]
    if mailto:
        add("moyen", "Formulaire en mailto", str(len(mailto)) + " formulaire(s)", "La demande n'existe que si le visiteur clique Envoyer.")

    images = re.findall(r"<img\\b[^>]*>", body, flags=re.I)
    no_alt = [tag for tag in images if not re.search(r"\\balt\\s*=", tag, flags=re.I)]
    if no_alt:
        add("moyen", "Images sans alt", str(len(no_alt)) + " sur " + str(len(images)), "Ni lecteur d'ecran ni moteur ne sait ce qu'elles montrent.")

    videos = count(body, r"<video\\b") + count(body, r"<iframe[^>]+(youtube|vimeo|dailymotion)")
    tracks = count(body, r"<track\\b")
    if videos and not tracks:
        add("moyen", "Videos sans sous-titres", str(videos) + " video(s)", "Une partie du public regarde sans le son.")

    h1 = count(body, r"<h1\\b")
    if h1 == 0:
        add("eleve", "Aucun h1", "structure", "La page n'annonce pas son sujet.")
    elif h1 > 1:
        add("moyen", "Plusieurs h1", str(h1) + " titres", "Le moteur choisit a votre place.")

    if not re.search(r'<meta[^>]+name\\s*=\\s*["\\']description', body, flags=re.I):
        add("faible", "Pas de meta description", "head", "Google ecrira votre resultat a votre place.")

    if count(body, r"[\\w.+-]+@[\\w-]+\\.[a-z]{2,}") > 0:
        add("faible", "Adresses e-mail en clair", "texte", "Un robot les ramasse en une seconde.")

    # --- les fichiers qui ne doivent jamais repondre 200 -------------------
    probes = ["/.env", "/.git/HEAD", "/.well-known/security.txt", "/robots.txt", "/sitemap.xml"]
    probe_results = {}
    for path in probes:
        # .env et .git/HEAD : on ne suit PAS la redirection. Un 307 vers /login n'est pas une faille,
        # un 200 direct en est une.
        private = path in ("/.env", "/.git/HEAD")
        result = fetch(origin + path, direct=private)
        probe_results[path] = result["status"]
        if private and result["status"] == 200:
            add("critique", "Fichier prive expose", path, "Il repond 200 sans redirection : les secrets sont deja dehors.")
    if probe_results.get("/.well-known/security.txt") not in (200, 0):
        add("info", "Pas de security.txt", "/.well-known/security.txt", "Personne n'est nomme pour recevoir une faille.")

    report = {
        "url": page["url"],
        "status": page["status"],
        "ttfb_ms": page["ms"],
        "https": https,
        "findings": findings,
        "probes": probe_results,
    }

    if as_json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print("")
        print("Zin - controle local de " + page["url"])
        print("statut " + str(page["status"]) + " - premier octet " + str(page["ms"]) + " ms - " + ("https" if https else "http"))
        print("-" * 62)
        if not findings:
            print("Rien de bloquant vu depuis ici. Ce n'est pas un certificat de securite.")
        for item in findings:
            print("[" + item["level"].upper() + "] " + item["title"])
            print("    ou   : " + item["where"])
            print("    vu   : " + item["evidence"])
        print("-" * 62)
        for path, status in probe_results.items():
            print("  " + path.ljust(28) + str(status))
        print("")
        print("Ce script voit ce qu'un visiteur voit. Il ne voit pas l'interieur du serveur.")

    critical = any(item["level"] == "critique" for item in findings)
    return 1 if critical else 0


if __name__ == "__main__":
    sys.exit(main())
`;
}
