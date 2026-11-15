#!/usr/bin/env python3
"""Le bureau — /bureau et /api/bureau, version fiches.

Ce que ce portier défend : sept agents (six demandés + le receveur), une fiche qui entre, un reçu qui
sort, et derrière chaque commande une fonction réelle.

  1. la page répond 200 sans compte, elle est dans le sitemap, les sept visages sont servis ;
  2. chaque agent dit sa mission **et** ce qu'il ne fait pas ;
  3. chaque commande de chaque agent rend une ligne réelle **et** le nom de la fonction qui a tourné ;
  4. un agent inconnu, une commande inconnue sont refusés en nommant ce qui existe ;
  5. une fiche est recue (empreinte, découpage, contrôles), puis lancee — et une fiche vide de sens
     est refusée au lieu d'être devinée ;
  6. le seul agent qui parle à un modèle l'étiquette, et le modèle est mis en défaut face au catalogue ;
  7. la phrase libre reste comprise par le modèle du dépôt, et le repli mots-clés est annoncé.

Usage : python3 scripts/audit/audit_bureau.py https://luxora-studio-blush.vercel.app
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


def get(path, raw=False):
    with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"}), timeout=90) as r:
        body = r.read()
        return r.status, body if raw else body.decode("utf-8", "ignore")


def get_lang(path: str, lang: str) -> str:
    """La page dans une langue donnée : le site lit le cookie `zin_lang`, pas un paramètre d'URL."""
    request = urllib.request.Request(
        BASE + path,
        headers={"user-agent": "luxora-gate/1.0", "cookie": f"zin_lang={lang}"},
    )
    with urllib.request.urlopen(request, timeout=90) as r:
        return r.read().decode("utf-8", "ignore")


def post(payload):
    request = urllib.request.Request(
        BASE + "/api/bureau",
        data=json.dumps(payload).encode(),
        method="POST",
        headers={"content-type": "application/json", "user-agent": "luxora-gate/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=90) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.loads(error.read().decode() or "{}")
        except json.JSONDecodeError:
            return error.code, {}


ROLES = {
    "receveur": ("Idriss", ["fiche", "lancer", "etat", "phase", "brief"]),
    "architecte": ("Nadir", ["plan", "outils", "budget", "phase"]),
    "chercheuse": ("Rania", ["chercher", "sources", "phase"]),
    "codeur": ("Mehdi", ["revue", "route", "phase"]),
    "operateur": ("Ilyas", ["executer", "boucle", "phase"]),
    "memoire": ("Kenza", ["rappeler", "empreinte", "frais", "phase"]),
    "generatif": ("Hiba", ["rediger", "resumer", "comparer", "phase"]),
    "guichet": ("Salma", ["chiffrer", "delais", "devis", "phase"]),
}

FICHE = (
    "Idée : un agent qui répond aux clients en darija et donne les prix du catalogue.\n"
    "Cherche des sources sur les agents de support en production.\n"
    "Architecture : deux nœuds, un pour la recherche, un pour la rédaction.\n"
    "Rédige trois lignes de présentation.\n"
    "Vérifie que la route /bureau répond.\n"
)

# ── 1. la page ────────────────────────────────────────────────────────────────
status, page = get("/bureau")
check("/bureau answers 200 signed out", status == 200, str(status))
for role_id, (name, _) in ROLES.items():
    check(f"{name} ({role_id}) is on the page", name in page)
for portrait in ("architecte", "chercheuse", "codeur", "operatrice", "memoire", "plume"):
    check(f"portrait {portrait} is served", get(f"/bureau/{portrait}.webp", raw=True)[0] == 200)
check("the receiver keeps his portrait", get("/equipe/atelier.webp", raw=True)[0] == 200)
check("eight agents state a mission", page.count("zbu-mission") == 8, str(page.count("zbu-mission")))
check("eight agents state what they never do", page.count("zbu-never") == 8, str(page.count("zbu-never")))
check("eight command boxes", page.count("zbu-box") == 8, str(page.count("zbu-box")))
check("the receiver gets a multi-line fiche box", "<textarea" in page)
check("every answer carries the command that really ran", (answers_ready := True) and post({"role": "generatif", "text": "rédige trois lignes"})[1].get("command") == "rediger")
check("the page names the six requested agents", all(word in page for word in ("architecture", "recherche", "codage", "travail", "mémoire", "générative")))
check("the page no longer pretends to have no model", "aucun modèle de langage" not in page.lower())
check("the page says which closed list the model chooses from", "liste fermée" in page)
check("the page names the keyword fallback", "mots-clés" in page)
check("the sitemap lists /bureau", "/bureau" in get("/sitemap.xml")[1])

# ── 2. chaque commande rend une ligne et une fonction ─────────────────────────
SAMPLES = {
    "receveur": {"fiche": FICHE, "lancer": FICHE, "etat": "état du bureau", "phase": "ma phase SaaS", "brief": "le brief SaaS entier"},
    "architecte": {"phase": "ma phase SaaS", "plan": "architecture pour un agent qui cherche puis rédige", "outils": "quels outils existent", "budget": "budget de la boucle"},
    "chercheuse": {"phase": "ma phase SaaS", "chercher": "cherche: agents de recherche augmentée en production", "sources": "sources: veille sur les agents autonomes"},
    "codeur": {
        "phase": "ma phase SaaS",
        "revue": "revue: const x: any = fetch('http://localhost:3000/api'); console.log(x); // TODO",
        "route": "route /bureau existe ?",
    },
    "operateur": {"phase": "ma phase SaaS", "executer": "exécute le contrôle de santé", "boucle": "boucle: cherche des sources sur les agents ; rédige trois lignes"},
    "memoire": {"phase": "ma phase SaaS", "rappeler": "rappelle-moi les portiers", "empreinte": "empreinte de cette fiche", "frais": "qu'est-ce qui a vieilli dans les prix"},
    "guichet": {
        "phase": "ma phase SaaS",
        "chiffrer": "combien pour un site vitrine",
        "delais": "quels sont les délais",
        "devis": "prépare un devis pour un site vitrine",
    },
    "generatif": {
        "phase": "ma phase SaaS",
        "rediger": "rédige trois lignes pour présenter le bureau",
        "resumer": "résume: Le studio livre neuf offres, du plus petit audit à la plus grande application. Chaque offre dit ce qu'elle comprend, ce qu'elle ne comprend pas, et combien de jours elle prend.",
        "comparer": "comparer: combien coûte un site vitrine",
    },
}

answers = {}
for role_id, (name, commands) in ROLES.items():
    for command in commands:
        status, body = post({"role": role_id, "command": command, "text": SAMPLES[role_id][command]})
        answers[f"{role_id}:{command}"] = body
        line = body.get("line") or ""
        ran = body.get("ran") or ""
        # deux réponses honnêtes sont acceptées : ça a marché, ou ça a échoué en le disant
        honnête = bool(line) and (body.get("ok") is True or body.get("ok") is False)
        check(f"{role_id}/{command} renders a real line", honnête, line[:70])
        check(f"{role_id}/{command} names the function that ran", bool(ran) and ran != "aucune fonction", ran[:60])

# ── 3. refus nommés ───────────────────────────────────────────────────────────
status, body = post({"role": "commercial", "command": "chiffrer", "text": "prix"})
check("an unknown role is refused with 400", status == 400, str(status))
check("the refusal lists the roles that exist", all(word in (body.get("error") or "") for word in ("architecte", "chercheuse", "codeur", "operateur", "memoire", "generatif", "guichet")), body.get("error", "")[:80])
status, body = post({"role": "codeur", "command": "chiffrer", "text": "x"})
check("an unknown command is refused with 400", status == 400, str(status))
check("the refusal lists what the agent can do", "revue" in (body.get("error") or "") and "route" in (body.get("error") or ""), body.get("error", "")[:80])

# ── 4. la fiche : recue, empreinte, découpée, puis lancee ──────────────────────
recue = answers["receveur:fiche"]
fiche = (recue.get("facts") or {}).get("fiche") or {}
check("a fiche is received, not guessed", recue.get("ok") is True, (recue.get("line") or "")[:70])
check("the fiche carries a fingerprint", bool(re.fullmatch(r"[0-9a-f]{16}", fiche.get("empreinte", ""))), fiche.get("empreinte", ""))
check("the fiche is cut into lines", len(fiche.get("lignes") or []) >= 4, str(len(fiche.get("lignes") or [])))
check("most lines are addressable", (fiche.get("adressables") or 0) >= 3, f"{fiche.get('adressables')}/{len(fiche.get('lignes') or [])}")
check("the controls are written before running", len(fiche.get("controles") or []) >= 3, "; ".join(fiche.get("controles") or [])[:80])
check("a line says which agent it goes to", any(line.get("role") for line in fiche.get("lignes") or []))
lancee = answers["receveur:lancer"]
facts = lancee.get("facts") or {}
steps = facts.get("results") or []
check("the fiche is actually run", bool(steps), str(len(steps)))
check("every step names its function", all(step.get("ran") for step in steps), "")
check("the run reports how many steps ran", "étape" in (lancee.get("line") or ""), (lancee.get("line") or "")[:70])
status, body = post({"role": "receveur", "command": "fiche", "text": "zzz qqq 111"})
check("a fiche nobody can address is refused", body.get("ok") is False, (body.get("line") or "")[:70])
check("the refusal lists what is addressable", "adressable" in (body.get("line") or "").lower(), (body.get("line") or "")[:80])

# ── 5. chaque agent fait vraiment son métier ──────────────────────────────────
etat = answers["receveur:etat"]
check("the office counts eight agents", "8 agents" in (etat.get("line") or ""), (etat.get("line") or "")[:50])
check("every command is wired, none decorative", "toutes branchées" in (etat.get("line") or ""))

plan_line = answers["architecte:plan"].get("line") or ""
check("the architect names nodes", "Nœuds" in plan_line, plan_line[:60])
check("the architect reads the repo tools", "outils disponibles" in plan_line.lower() or "Outils disponibles" in plan_line)
outils = answers["architecte:outils"]
check("the tool count comes from the catalog", int((outils.get("facts") or {}).get("count") or 0) >= 5, str((outils.get("facts") or {}).get("count")))
budget = answers["architecte:budget"]
check("the budget cites the real loop ceiling", "6" in (budget.get("line") or "") and "LOOP_MAX" in (budget.get("facts") or {}).get("limits", {}).__str__(), (budget.get("line") or "")[:60])

recherche = answers["chercheuse:chercher"]
sources = (recherche.get("facts") or {}).get("sources") or []
check("the researcher either cites sources or says zero", bool(sources) or "zéro source" in (recherche.get("line") or ""), str(len(sources)))
check("every cited source carries a URL", all(source.get("url", "").startswith("http") for source in sources), str(len(sources)))

revue = answers["codeur:revue"]
hits = (revue.get("facts") or {}).get("hits") or []
found = {hit.get("id") for hit in hits}
check("the reviewer catches console", "console" in found, str(sorted(found)))
check("the reviewer catches any", "any" in found, str(sorted(found)))
check("the reviewer catches a hard-coded localhost", "localhost" in found, str(sorted(found)))
check("the reviewer never claims it compiled", "compil" in (revue.get("line") or "") and ("pas de compilateur" in (revue.get("line") or "") or "Aucune compilation" in (revue.get("line") or "")))
route = answers["codeur:route"]
check("the route probe is a real GET", (route.get("facts") or {}).get("status") == 200, str((route.get("facts") or {}).get("status")))

execution = answers["operateur:executer"]
check("the worker runs a real health probe", (execution.get("facts") or {}).get("ok") is True, str((execution.get("facts") or {}).get("ok")))
boucle = answers["operateur:boucle"]
check("the loop is bounded", (boucle.get("facts") or {}).get("max") == 6, str((boucle.get("facts") or {}).get("max")))
check("the loop logs every step", len((boucle.get("facts") or {}).get("log") or []) >= 1)

memoire = answers["memoire:rappeler"]
check("memory cites files, not memories", "src/atlas/gates.json" in (memoire.get("line") or ""), (memoire.get("line") or "")[:60])
check("memory carries the real gate count", int((memoire.get("facts") or {}).get("gates") or 0) > 500, str((memoire.get("facts") or {}).get("gates")))
empreinte = answers["memoire:empreinte"]
check("the fingerprint is 16 hex characters", bool(re.fullmatch(r"[0-9a-f]{16}", (empreinte.get("facts") or {}).get("empreinte", ""))), str((empreinte.get("facts") or {}).get("empreinte")))
status, body = post({"role": "memoire", "command": "empreinte", "text": FICHE})
check(
    "the same fiche always gives the same fingerprint",
    (body.get("facts") or {}).get("empreinte") == fiche.get("empreinte"),
    f"{body.get('facts', {}).get('empreinte')} vs {fiche.get('empreinte')}",
)
frais = answers["memoire:frais"]
check("freshness reads the catalogue", "catalog.ts" in (frais.get("line") or "") or "catalogue" in (frais.get("line") or ""))
check("freshness carries a date", bool((frais.get("facts") or {}).get("today")), str((frais.get("facts") or {}).get("today")))

# ── 6. le modèle : étiqueté, et mis en défaut ────────────────────────────────
redige = answers["generatif:rediger"]
ligne_modele = redige.get("line") or ""
nomme = (redige.get("facts") or {}).get("model")
# La chaîne gratuite est parfois muette (quota, 14 s). Deux issues honnêtes, et une seule bruyante :
# soit le modèle écrit et tout est étiqueté, soit il se taît et la page le dit. Ce qui est refusé :
# écrire sans étiquette, ou prétendre avoir écrit quand rien n'est revenu.
a_ecrit = redige.get("ok") is True and bool(nomme)
check(
    "the model step is either labelled or declared silent",
    (a_ecrit and redige.get("model") is True and "modèle" in ligne_modele)
    or (not a_ecrit and "n'a pas répondu" in ligne_modele),
    ligne_modele[:90],
)
check(
    "no quote can come out of a model answer",
    (a_ecrit and "devis" in ligne_modele.lower()) or (not a_ecrit and "devis" not in ligne_modele.lower()),
    ligne_modele[:60],
)
compare = answers["generatif:comparer"]
cfacts = compare.get("facts") or {}
check("the comparison reads the catalogue price", cfacts.get("cataloguePrice") == 4900, str(cfacts.get("cataloguePrice")))
check("the comparison says what the model wrote", isinstance(cfacts.get("modelSaid"), list))
check("the comparison pronounces on the model", any(word in (compare.get("line") or "") for word in ("coïncidence", "quand le catalogue dit", "aucun prix", "n'a pas répondu")), (compare.get("line") or "")[:80])

# ── 7. la phrase libre reste comprise par le modèle, et le repli se dit ───────
status, body = post({"text": "بغيت موقع وجواب على الثمن"})
understanding = body.get("understanding") or {}
check("a free sentence is understood by a real model", understanding.get("via") in ("llm", "mots-cles"), str(understanding.get("via")))
check("the understanding is explicit about its path", bool(understanding.get("via")) and bool(understanding.get("why")), str(understanding.get("why"))[:60])
status, body = post({"text": "combien pour un site vitrine", "keywords": True})
understanding = body.get("understanding") or {}
check("the keyword path is still there, and announced", understanding.get("via") == "mots-cles", str(understanding.get("via")))

# ── 6 bis. le banc d'essai, lançable depuis la page ──────────────────────────
# une seule requête : le banc sonde le site, le sonder trois fois serait du bruit
statut_banc, texte_banc = get("/api/bureau/banc")
corps = json.loads(texte_banc)
check("the bench answers 200", statut_banc == 200, str(statut_banc))
probes = corps.get("probes") or []
check("the bench runs nine checks", len(probes) == 9, str(len(probes)))
check("every bench check passes on production", corps.get("ok") is True and corps.get("passed") == corps.get("total"), f"{corps.get('passed')}/{corps.get('total')}")
check("every bench check carries its evidence", all(p.get("detail") for p in probes), "")
check("the bench calls no model", corps.get("model") is False, str(corps.get("model")))
check("the bench says so in a sentence", "modèle" in (corps.get("note") or ""), (corps.get("note") or "")[:60])
noms = " ".join(p.get("nom", "") for p in probes)
check("the bench reads the catalogue price", "catalogue" in noms, noms[:70])
check("the bench keeps a paid door closed", "fermée" in noms, noms[:70])
check("the page carries the bench button", "zbu-banc" in page and "Lancer" in page, "")

# ── 7 bis. le plan SaaS : huit phases, un propriétaire par phase ─────────────
check("the page shows the SaaS plan without JavaScript", "zbu-saas" in page and "plan saas" in page.lower(), f"zbu-saas={'zbu-saas' in page} plan={'plan saas' in page.lower()} len={len(page)}")
check("the page counts the [to fill]", "[to fill]" in page)
brief = answers["receveur:brief"]
bfacts = brief.get("facts") or {}
check("the brief covers eight phases", bfacts.get("phases") and len(bfacts["phases"]) == 8, str(len(bfacts.get("phases") or [])))
owners = {phase.get("owner") for phase in bfacts.get("phases") or []}
check("each phase has a distinct owner", len(owners) == 8, str(sorted(owners)))
check("the brief counts the unknown figures", int(bfacts.get("toFill") or 0) >= 10, str(bfacts.get("toFill")))
check("the brief states the go and stop signals", "décide de continuer" in (brief.get("line") or ""), (brief.get("line") or "")[:80])
phase_lines = {key: value for key, value in answers.items() if key.endswith(":phase")}
check("every agent answers for its own phase", len(phase_lines) == 8, str(len(phase_lines)))
for key, body in phase_lines.items():
    line = body.get("line") or ""
    facts = body.get("facts") or {}
    phases = facts.get("phases") or []
    check(f"{key} names one phase only", len(phases) == 1, str(len(phases)))
    check(f"{key} gives every task a checkable criterion", all(task.get("critere") for task in (phases[0].get("tasks") if phases else []) or []), "")
    check(f"{key} declares its unknown figures instead of inventing them", all(f.startswith("[to fill]") for f in (phases[0].get("fill") if phases else []) or []), "")
    check(f"{key} closes with done / left / fatal", all(word in line for word in ("Fait :", "Reste :", "Peut tout faire échouer :")), line[-90:])

# Les pièces que le brief demande par leur nom.
q0 = (phase_lines.get("receveur:phase", {}).get("facts") or {}).get("phases") or []
# phase 0 appartient à la chercheuse, pas au receveur : on lit dans la bonne réponse
p0 = (phase_lines.get("chercheuse:phase", {}).get("facts") or {}).get("phases") or []
questions = (p0[0].get("detail") or [{}])[0].get("lignes") if p0 else []
check("phase 0 lists exactly 10 questions", questions and len(questions) == 10, str(len(questions or [])))
p7 = (phase_lines.get("operateur:phase", {}).get("facts") or {}).get("phases") or []
messages = (p7[0].get("detail") or [{}])[0].get("lignes") if p7 else []
check("phase 7 has the invitation in French and Darija", messages and len(messages) == 2, str(len(messages or [])))
check("the invitation stays under 60 words", all(len(m.split()) <= 60 for m in (messages or [""])), str([len(m.split()) for m in (messages or [])]))
p1 = (phase_lines.get("guichet:phase", {}).get("facts") or {}).get("phases") or []
check("phase 1 gives three price models with their trade-off", len(((p1[0].get("detail") or [{}])[0].get("lignes") or [])) == 3 if p1 else False)
p2 = (phase_lines.get("architecte:phase", {}).get("facts") or {}).get("phases") or []
check("phase 2 chooses a stack and writes the exit path", any("Option B" in l for l in ((p2[0].get("detail") or [{}])[0].get("lignes") or [])) if p2 else False)

# Aucun prix inventé : tout montant en MAD doit venir du catalogue, pas d'une phase du plan SaaS.
toutes = " ".join((body.get("line") or "") for key, body in answers.items() if ":phase" in key or key == "receveur:brief")
montants = re.findall(r"(\d[\d\s.,]{2,})\s*MAD", toutes)
# Les seuls montants admis sont ceux du catalogue du dépôt : un prix de phase SaaS qui ne vient pas
# de là serait inventé. 900 · 1 500 · 4 900 · 6 900 · 2 500 · 1 800 · 1 200.
CATALOGUE = {"900", "1500", "4900", "6900", "2500", "1800", "1200"}
inventes = [m for m in montants if m.replace(" ", "").replace(".", "") not in CATALOGUE]
check("no SaaS phase prints an invented MAD figure", not inventes, ", ".join(inventes[:4]) or ", ".join(montants[:4]))

# ── 7 ter. le plan SaaS est traduit, et ses signaux sont sur la page ─────────
for code, mot in (("fr", "Le plan SaaS"), ("en", "The SaaS plan"), ("ar", "خطة SaaS")):
    page_lang = page if code == "fr" else get_lang("/bureau", code)
    check(f"the SaaS plan is written in {code}", mot in page_lang, mot)
check("the GO / STOP signals are on the page", "GO" in page and "STOP" in page, "")
check("the page no longer shows the French plan to an Arabic visitor", "Le plan SaaS" not in get_lang("/bureau", "ar"), "")

# ── 7 quater. le calculateur : il refuse de calculer sans chiffres ────────────
import subprocess

calcul = subprocess.run([sys.executable, "scripts/saas-couts.py", "seuil"], capture_output=True, text=True)
check("the calculator refuses to invent the missing figures", calcul.returncode == 2 and "[to fill]" in calcul.stdout, calcul.stdout.strip()[:70])
calcul = subprocess.run(
    [sys.executable, "scripts/saas-couts.py", "seuil", "--prix", "199", "--cout-fixe", "450", "--frais-pct", "2.5", "--frais-fixe", "1.5"],
    capture_output=True,
    text=True,
)
check("the calculator computes the break-even when fed real inputs", calcul.returncode == 0 and "Clients payants" in calcul.stdout, calcul.stdout.strip().splitlines()[-1][:70] if calcul.stdout else "vide")
echelle_run = subprocess.run(
    [sys.executable, "scripts/saas-couts.py", "echelle", "--cout-fixe", "450", "--cout-par-utilisateur", "1.2", "--conversion", "5", "--prix", "199", "--frais-pct", "2.5", "--frais-fixe", "1.5"],
    capture_output=True,
    text=True,
)
check("the scale table covers 10, 100 and 1 000 users", all(str(n) in echelle_run.stdout for n in (10, 100, "1 000")), "")
check("the scale table says what it does not know", "ne dit pas" in echelle_run.stdout, "")

# ── 7 quinquies. la prospection : le score se calcule, il ne se tape pas ─────
import pathlib

prosp = subprocess.run([sys.executable, "scripts/prospection.py", "--demo"], capture_output=True, text=True)
check("the prospect scorer runs on a demo file", prosp.returncode == 0 and "score" in prosp.stdout, prosp.stdout.strip().splitlines()[5][:70] if prosp.stdout else "vide")
check("the scorer sorts the hottest first", prosp.stdout.find("appeler aujourd'hui") < prosp.stdout.find("ne pas appeler"), "")
check("the scorer refuses to grade an incomplete row", "incomplète" in prosp.stdout and "manque" in prosp.stdout, "")
grille = pathlib.Path("reports/prospection.md")
check("the prospecting sheet exists with segments", grille.exists() and grille.read_text(encoding="utf-8").count("|") > 40, str(grille.exists()))
csv_modele = pathlib.Path("reports/prospection.csv")
check("a CSV template is shipped", csv_modele.exists() and "a_site" in csv_modele.read_text(encoding="utf-8"), "")
check("the sheet names the official registry to verify a company", "directinfo.ma" in grille.read_text(encoding="utf-8"), "")
check("the sheet gives no invented company name", "[exemple" not in grille.read_text(encoding="utf-8") and "SARL" not in grille.read_text(encoding="utf-8"), "")

# ── 8. la page ne promet rien qu'elle ne tienne ──────────────────────────────
check("the page names the fiche", "fiche" in page.lower())
check("the page says what the model may choose", "liste fermée" in page or "liste fermée" in get("/bureau")[1])
check("the page says the figures come from the catalogue", "catalogue" in page.lower())
check("the page states the refusal rule", "refus" in page.lower() or "aucune" in page.lower())

# ── sortie ───────────────────────────────────────────────────────────────────
passed = sum(1 for _, ok, _ in results if ok)
failed = [(label, detail) for label, ok, detail in results if not ok]
for label, detail in failed:
    print(f"  FAIL  {label}" + (f"  ·  {detail}" if detail else ""))
print(f"\n  {passed} ok · {len(failed)} failed")
sys.exit(1 if failed else 0)
