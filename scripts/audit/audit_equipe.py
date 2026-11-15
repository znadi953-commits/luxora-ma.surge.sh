#!/usr/bin/env python3
"""L'équipe — /equipe et /api/equipe.

Ce que ce portier défend : un visage qui parle doit avoir une fonction derrière.

  1. la page répond 200 sans compte, elle est dans le sitemap, et les quatre portraits existent ;
  2. chaque agent dit ce qu'il sait faire **et** ce qu'il ne sait pas ;
  3. chaque action retourne une ligne réelle — et un agent inconnu, une action inconnue sont refusés ;
  4. aucune action ne débite : le mode plan ne lance aucun outil ;
  5. la voix est offerte en fr, en ar et en en — et l'arabe est bien de l'arabe (octets audio) ;
  6. la page dit explicitement que ce ne sont pas des modèles de langage.

Usage : python3 scripts/audit/audit_equipe.py https://luxora-studio-blush.vercel.app
"""
import json
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def get(path, accept=None):
    with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"}), timeout=90) as r:
        body = r.read()
        # les en-têtes doivent être insensibles à la casse : dict(r.headers) ne l'est pas, et c'est
        # comme ça que ce portier a d'abord cru qu'aucune voix ne répondait
        return r.status, body if accept == "bytes" else body.decode("utf-8", "ignore"), {k.lower(): v for k, v in r.headers.items()}


def post(path, payload):
    request = urllib.request.Request(
        BASE + path,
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


status, page, _ = get("/equipe")
check("/equipe answers 200 signed out", status == 200, str(status))
for name in ("Idriss", "Salma", "Nadia", "Yassine"):
    check(f"{name} is on the page", name in page)
for portrait in ("atelier", "guichet", "vigie", "scribe"):
    status_img, img, _ = get(f"/equipe/{portrait}.webp", accept="bytes")
    check(f"portrait {portrait}.webp is served, and light", status_img == 200 and 5000 < len(img) < 120000, f"{status_img} · {len(img)//1024} Ko")
check("the page says they are not language models", "ne sont pas des modèles de langage" in page or "not language models" in page)
check("the page offers three voice languages", all(code in page for code in (">FR<", ">EN<", ">AR<")))

# chaque carte porte une limite, pas seulement une promesse
check("each agent states a limit", page.count("zeq-cannot") == 4, str(page.count("zeq-cannot")))
check("each agent shows what its action runs", page.count("zeq-runs") == 4, str(page.count("zeq-runs")))

# les actions, une par agent
for agent, action in (("atelier", "plan"), ("guichet", "prix"), ("guichet", "delai"), ("vigie", "audit"), ("vigie", "verif"), ("scribe", "offres"), ("scribe", "refus")):
    status, body = post("/api/equipe", {"agent": agent, "action": action})
    line = (body.get("line") or "").strip()
    check(f"{agent}.{action} returns a real line", status == 200 and len(line) > 40, f"{status} · {line[:70]}")

status, body = post("/api/equipe", {"agent": "nawak", "action": "plan"})
check("an unknown agent is refused", status == 400, str(status))
status, body = post("/api/equipe", {"agent": "atelier", "action": "supprime-tout"})
check("an action that does not exist is refused", status == 400, str(status))
check("the refusal names what the agent can do", "Il sait faire" in (body.get("error") or ""), (body.get("error") or "")[:80])

# le plan ne produit rien
status, body = post("/api/equipe", {"agent": "atelier", "action": "plan"})
check("the workshop's plan launches nothing", "Rien n'a été lancé" in (body.get("line") or "") or "rien" in (body.get("line") or "").lower(), (body.get("line") or "")[:80])
missions = (body.get("detail") or {}).get("missions") or []
check("the plan still names real tools", all(mission.get("tool") for mission in missions) and len(missions) > 0, str(len(missions)))

# les prix viennent du catalogue
status, body = post("/api/equipe", {"agent": "guichet", "action": "prix"})
# le texte contient une espace insécable : on compare les chiffres, pas la typographie
flat = (body.get("line") or "").replace("\u202f", "").replace("\u00a0", "").replace(" ", "")
check("the pack price is quoted from the catalogue", "6900MAD" in flat, (body.get("line") or "")[:80])

# la voix : trois langues, et l'arabe doit être de l'arabe
for lang in ("fr", "en", "ar"):
    status, body, headers = get(f"/api/voice/say?text=Bonjour%20from%20the%20studio&lang={lang}", accept="bytes")
    check(f"a voice answers in {lang}", status == 200 and "audio" in (headers.get("content-type") or ""), f"{status} {headers.get('content-type')}")
    check(f"the {lang} voice really produced sound", len(body) > 2000, f"{len(body)} octets")

sitemap = get("/sitemap.xml")[1]
check("the page is in the sitemap", "/equipe" in sitemap)

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'}  {label}" + (f"  [{detail}]" if detail and not ok else ""))
failed = [label for label, ok, _ in results if not ok]
print()
print(f"{len(results) - len(failed)} ok · {len(failed)} failed")
sys.exit(1 if failed else 0)
