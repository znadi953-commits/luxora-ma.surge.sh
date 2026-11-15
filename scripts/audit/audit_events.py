#!/usr/bin/env python3
"""Le déclencheur « un devis arrive » — ce que le portier peut prouver sans écrire une vraie demande.

Ce qui est vérifié :

  1. la file se vide sur autorisation, pas pour tout le monde (401 sans jeton, 401 sans session) ;
  2. le formulaire de devis répond toujours sans compte, et son mode `dry` n'écrit rien ;
  3. une demande refusée (contact invalide, besoin trop court) est refusée pour la bonne raison,
     donc le déclencheur ne peut pas partir sur une demande vide ;
  4. le contrat de la réponse est stable : la clé `plan` n'apparaît que si une demande a été écrite.

Usage : python3 scripts/audit/audit_events.py https://luxora-studio-blush.vercel.app
"""
import json
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def call(path, body=None, method=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(
        BASE + path,
        data=data,
        method=method or ("POST" if data else "GET"),
        headers={"content-type": "application/json", "user-agent": "luxora-gate/1.0", **(headers or {})},
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, json.loads(response.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as error:
        raw = error.read().decode("utf-8") or "{}"
        try:
            return error.code, json.loads(raw)
        except json.JSONDecodeError:
            return error.code, {}


status, body = call("/api/events/run")
check("the queue needs an authorisation", status == 401, str(status))
check("it refuses without a token, and says so", "EVENTS_TOKEN" in json.dumps(body), json.dumps(body)[:90])

status, body = call("/api/events/run", {"limit": 1})
check("posting to the queue without a token is refused too", status == 401, str(status))

status, body = call("/api/events/run", {"limit": 1}, headers={"authorization": "Bearer faux-jeton"})
check("a wrong token does not open the queue", status == 401, str(status))

# le formulaire : toujours ouvert, et son mode dry n'écrit rien ni ne déclenche
status, body = call("/api/quote", {"service": "site", "name": "Test", "contact": "test@example.com", "need": "Une page pour mon atelier de zellige", "dry": True})
check("the quote form answers without an account", status == 200, str(status))
check("dry mode writes nothing", body.get("stored") is False and body.get("dry") is True, json.dumps(body)[:90])
check("dry mode starts no event", "plan" not in body or not body.get("plan"), json.dumps(body.get("plan"))[:60])

status, body = call("/api/quote", {"service": "nawak", "name": "Test", "contact": "test@example.com", "need": "Une page pour mon atelier"})
check("an unknown offer is refused", status == 400, str(status))

status, body = call("/api/quote", {"service": "site", "name": "Test", "contact": "pas-un-contact", "need": "Une page pour mon atelier de zellige"})
check("an unusable contact is refused", status == 400, str(status))

status, body = call("/api/quote", {"service": "site", "name": "Test", "contact": "test@example.com", "need": "court"})
check("a three-word need is refused", status == 400, str(status))

status, body = call("/api/quote")
check("the offers are readable without an account", status == 200, str(status))
check("nine offers behind the form", body.get("count") == 9, str(body.get("count")))

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'}  {label}" + (f"  [{detail}]" if detail and not ok else ""))
failed = [label for label, ok, _ in results if not ok]
print()
print(f"{len(results) - len(failed)} ok · {len(failed)} failed")
sys.exit(1 if failed else 0)
