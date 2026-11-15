"""Campagne e-mail — does it really refuse, really stop, and really send nothing it cannot send?

Four promises are checked against a running site:
  1. the plan is honest: invalid rows listed, duplicates collapsed, the cap announced, nothing dropped
     silently (the same rules the screen shows, computed by the same code);
  2. a preview sends NOTHING and returns the exact HTTP request that would leave;
  3. no key → nothing leaves, and the reason says so; the answer is 200 with sent = 0, not a lie;
  4. a wrong key is refused BY THE PROVIDER, and the batch stops after the first refusal instead of
     repeating the same error a hundred times. That last one needs a real call to the provider with a
     deliberately fake key — one call, no message, and the provider's own status is what is asserted.

    python3 scripts/audit/audit_campaign.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import json
import sys
import time
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")

ok = 0
failed = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global ok, failed
    if condition:
        ok += 1
        print(f"  ok    {label}" + (f"  [{detail}]" if detail else ""))
    else:
        failed += 1
        print(f"  FAIL  {label}" + (f"  [{detail}]" if detail else ""))


def call(path: str, body: dict | None = None, tries: int = 2) -> tuple[int, dict]:
    """A serverless route can be cold on the first call after a deploy: a timeout is retried once, and
    the retry is written down — a gate that fails on a cold start teaches people to ignore the gate."""
    status, data = _call(path, body)
    if status == 0 and tries > 1:
        time.sleep(4)
        return call(path, body, tries - 1)
    return status, data


def _call(path: str, body: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(body).encode() if body is not None else None
    headers = {"user-agent": "audit-campaign"}
    if data:
        headers["content-type"] = "application/json"
    request = urllib.request.Request(BASE + path, data=data, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.status, json.loads(response.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as error:
        raw = error.read().decode("utf-8", "replace")
        try:
            return error.code, json.loads(raw)
        except Exception:  # noqa: BLE001
            return error.code, {"raw": raw[:300]}
    except Exception as error:  # noqa: BLE001
        return 0, {"error": str(error)[:200]}


MESSAGE = {
    "from": "contact@exemple.ma",
    "fromName": "Studio Exemple",
    "subject": "{{entreprise}} : une page plus rapide",
    "body": "Bonjour {{prenom}}, votre site chez {{entreprise}} met huit secondes à s'afficher sur un téléphone. Voulez-vous voir ce que ça donnerait en une page ?",
    "list": "amina@exemple.ma,Amina,Exemple SARL\namina@exemple.ma,Amina,Exemple SARL\nyoussef@exemple.ma,Youssef,Atlas\npas-une-adresse\ninfo@exemple.ma,,",
}


def main() -> None:
    print(f"Campagne · {BASE}")
    # warm the route before asserting anything: the first call after a deploy pays for the start-up
    call("/api/campaign")

    print("\nthe endpoint")
    status, meta = call("/api/campaign")
    check("it answers without an account", status == 200 and meta.get("ok") is True, f"{status}")
    check("it caps the batch at 100", meta.get("max") == 100, str(meta.get("max")))
    check("it names the two providers and their free tier", len(meta.get("providers") or []) == 2, ", ".join(p["id"] for p in meta.get("providers") or []))

    print("\nthe plan, checked in code")
    status, proof = call("/api/campaign?selftest=1")
    check("the self-test runs", status == 200 and (proof.get("total") or 0) >= 14, f'{proof.get("passed")}/{proof.get("total")}')
    for entry in proof.get("checks") or []:
        check(entry["id"], entry["ok"], entry.get("detail", "")[:80])

    print("\na preview sends nothing")
    status, preview = call("/api/campaign", {"action": "preview", **MESSAGE})
    check("the preview answers", status == 200 and preview.get("ok") is True, f"{status}")
    check("it says nothing was sent", preview.get("sent") == 0 and "Rien n'a été envoyé" in str(preview.get("note")), str(preview.get("note"))[:60])
    plan = preview.get("plan") or {}
    check("the duplicate is collapsed", plan.get("valid") == 3, f'{plan.get("valid")} valides')
    check("the invalid row is counted, not hidden", plan.get("invalid") == 1, f'{plan.get("invalid")} refusée(s)')
    check("the invalid row is listed with its reason", bool(preview.get("invalid")) and bool(preview["invalid"][0].get("problem")), str(preview.get("invalid"))[:80])
    check("the generic mailbox is flagged", plan.get("role") == 1, f'{plan.get("role")}')
    check("three rendered messages come back", len(preview.get("samples") or []) == 3, str(len(preview.get("samples") or [])))
    check("the placeholder is really replaced per person", all("{{" not in sample["subject"] and "{{" not in sample["body"] for sample in preview.get("samples") or []))
    check("every rendered message carries an opt-out", all("stop" in sample["body"].lower() for sample in preview.get("samples") or []))
    request = preview.get("request") or {}
    check("the exact provider request is shown", request.get("method") == "POST" and "resend.com" in str(request.get("url")), str(request.get("url")))

    print("\nno key, nothing leaves")
    status, silent = call("/api/campaign", {"action": "send", **MESSAGE})
    check("a send without a key is not an error page", status == 200, f"{status}")
    check("and it says zero left", silent.get("sent") == 0, str(silent.get("sent")))
    check("and it explains why, naming the provider", bool(silent.get("needsKey")) and "clé" in str(silent.get("error")), str(silent.get("error"))[:70])

    print("\na bad campaign is refused before the network")
    check("an empty list is refused", call("/api/campaign", {"action": "send", **{**MESSAGE, "list": ""}})[0] == 400)
    check("an empty subject is refused", call("/api/campaign", {"action": "send", **{**MESSAGE, "subject": ""}})[0] == 400)
    check("an address that is not an address is refused", call("/api/campaign", {"action": "send", **{**MESSAGE, "from": "exemple.ma"}})[0] == 400)
    big = "\n".join(f"personne{index}@exemple.ma" for index in range(140))
    _, over = call("/api/campaign", {"action": "preview", **{**MESSAGE, "list": big}})
    check("140 addresses are announced as 40 too many", (over.get("plan") or {}).get("over") == 40, str((over.get("plan") or {}).get("over")))

    print("\na wrong key is refused BY THE PROVIDER, and the batch stops")
    # the route meters itself (20 campaigns a minute); the gate must not mistake its own throttle for
    # the provider's answer, so it waits and asks again instead of reporting a fake refusal
    payload = {"action": "send", "key": "re_definitely_not_a_key", "provider": "resend", **{**MESSAGE, "list": "a@exemple.ma\nb@exemple.ma"}}
    status, refused = call("/api/campaign", payload)
    if status == 429:
        print("  note  la route s'est auto-limitée (20/min) : pause de 20 s puis nouvelle tentative")
        time.sleep(20)
        status, refused = call("/api/campaign", payload)
    results = refused.get("results") or []
    check("the provider answered", status == 200 and bool(results), f"{status} · {len(results)} résultat(s)")
    check("the refusal is the provider's own status (401 or 403)", bool(results) and results[0].get("status") in (401, 403), str(results[0].get("status") if results else None))
    check("nothing was accepted", refused.get("sent") == 0, str(refused.get("sent")))
    check("the batch stopped at the first refusal", len(results) <= 2 and bool(refused.get("stopped") or len(results) == 1), f'{len(results)} tentative(s) · {str(refused.get("stopped"))[:60]}')
    check("the key never comes back in the answer", "re_definitely_not_a_key" not in json.dumps(refused), "clé absente de la réponse")

    print(f"\nCampagne · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
