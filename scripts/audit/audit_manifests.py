#!/usr/bin/env python3
"""Le portail des manifestes — /api/manifests.

Ce que ce portier défend : une offre ne peut pas promettre plus que ce que son manifeste déclare.
Il vérifie, sur la production :

  1. l'endpoint est public et gratuit (200 sans session) ;
  2. neuf offres, comme le catalogue ;
  3. `drift` vide : aucun outil inventé, aucun critère d'acceptation manquant, aucune offre qui ne
     refuse rien ;
  4. chaque outil nommé existe réellement dans le registre du studio (`resolved[].real`) ;
  5. les prix sont ceux du catalogue, et l'arithmétique du pack tient encore (4 900 + 1 500 = 6 400,
     + 500 = 6 900) — lue depuis l'API, pas recopiée d'un document ;
  6. les livrables non vendus sont nommés au lieu d'être cachés.

Usage : python3 scripts/audit/audit_manifests.py https://luxora-studio-blush.vercel.app
"""
import json
import sys
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "https://luxora-studio-blush.vercel.app").rstrip("/")
results = []


def check(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def get(path):
    request = urllib.request.Request(BASE + path, headers={"user-agent": "luxora-gate/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.status, json.loads(response.read().decode("utf-8") or "{}")


EXPECTED = {
    "audit": 900,
    "content": 1500,
    "site": 4900,
    "site-content": 6900,
    "app": 0,
    "video": 2500,
    "identity": 1800,
    "training": 1200,
    "campaign": 0,
}

try:
    status, body = get("/api/manifests")
except Exception as error:  # noqa: BLE001
    print(f"  FAIL  /api/manifests injoignable — {error}")
    sys.exit(1)

offers = body.get("offers") or []
by_id = {offer.get("id"): offer for offer in offers}

check("the manifest endpoint answers 200 with no session", status == 200, str(status))
check("the endpoint is not an account wall", status != 401 and status != 403, str(status))
check("nine offers, like the catalog", len(offers) == 9, str(len(offers)))
check("drift is empty", body.get("drift") == [], ", ".join(body.get("drift") or [])[:120])
check("the endpoint calls itself honest", body.get("honest") is True, str(body.get("honest")))

for offer in offers:
    oid = offer.get("id", "?")
    resolved = offer.get("resolved") or []
    check(f"{oid}: every named tool exists", all(entry.get("real") for entry in resolved), ", ".join(e["name"] for e in resolved if not e.get("real")))
    check(f"{oid}: says what it accepts", bool(offer.get("accepts")), str(len(offer.get("accepts") or [])))
    check(f"{oid}: says what it refuses", bool(offer.get("refuses")), str(len(offer.get("refuses") or [])))
    check(f"{oid}: has an acceptance criterion", bool((offer.get("acceptance") or "").strip()))

for oid, price in EXPECTED.items():
    got = (by_id.get(oid) or {}).get("price")
    check(f"{oid}: price is {price} MAD", got == price, str(got))

pack = by_id.get("site-content") or {}
parts = (by_id.get("site") or {}).get("price", 0) + (by_id.get("content") or {}).get("price", 0)
check("the pack is still 4 900 + 1 500 = 6 400", parts == 6400, str(parts))
check("the pack sells 6 900, i.e. 6 400 + 500", pack.get("price") == parts + 500, f"{pack.get('price')} vs {parts + 500}")

unsold = body.get("unsold") or []
check("unsold deliverables are named, not hidden", sorted(unsold) == ["algorithm", "plan"], ", ".join(unsold))

print()
for label, ok, detail in results:
    print(f"  {'ok  ' if ok else 'FAIL'}  {label}" + (f"  [{detail}]" if detail and not ok else ""))
failed = [label for label, ok, _ in results if not ok]
print()
print(f"{len(results) - len(failed)} ok · {len(failed)} failed")
sys.exit(1 if failed else 0)
