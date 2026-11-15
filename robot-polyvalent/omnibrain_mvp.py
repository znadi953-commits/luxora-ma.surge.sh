#!/usr/bin/env python3
"""OmniBrain — MVP Phase 1 (simulation, aucune dépendance).

Parseur HORS-LIGNE par mots-clés (ce n'est PAS un LLM — sur le site, l'intention
vient du LLM ; ici on démontre la chaîne complète sans internet) :
  ordre -> intention -> VALIDATEUR (whitelist + limites + confirmation)
        -> simulateur de convoyeur qui exécute et journalise.

Usage :
  python3 omnibrain_mvp.py "Hd had l pieces l7amra w 7etha f l caisse l7mra"
  python3 omnibrain_mvp.py "Bda production dyal 5 piece" --confirm
"""
import re
import sys

SKILLS = ["pick_place_sort", "inspect", "monitor_alert", "production_run", "clean"]
COLORS = {
    "red": ["rouge", "l7amra", "lhamra", "red", "حمراء", "الحمراء"],
    "blue": ["bleu", "zarga", "blue", "زرقاء"],
    "green": ["vert", "khadra", "green", "خضراء"],
    "yellow": ["jaune", "safra", "yellow", "صفراء"],
}
SCENE = ["red", "blue", "red", "green", "blue", "red", "yellow", "green"]


def parse(order: str) -> dict:
    """Mots-clés uniquement — étiqueté, jamais vendu comme un LLM."""
    text = order.lower()
    intent = {"goal": order, "skill": "unknown", "color": "", "target": "", "count": 0, "threshold": 0, "safety_level": "low"}
    for color, words in COLORS.items():
        if any(w in text for w in words):
            intent["color"] = color
            break
    numbers = re.findall(r"\d+", text)
    if any(w in text for w in ["production", "produi", "bda", "ابدأ", "إنتاج"]):
        intent["skill"] = "production_run"
        if numbers:
            intent["count"] = int(numbers[0])
    elif any(w in text for w in ["défaut", "defaut", "defect", "chof wach", "inspect", "عيب"]):
        intent["skill"] = "inspect"
    elif any(w in text for w in ["température", "temperature", "3ayet", "alert", "حرارة"]):
        intent["skill"] = "monitor_alert"
        if numbers:
            intent["threshold"] = int(numbers[0])
    elif any(w in text for w in ["nadef", "nettoy", "clean", "نظف"]):
        intent["skill"] = "clean"
    elif any(w in text for w in ["hd ", "7et", "pick", "place", "caisse", "خود", "حط"]) or intent["color"]:
        intent["skill"] = "pick_place_sort"
    if any(w in text for w in ["souder", "weld", "chaud", "sakhna bzaf", "lourd"]):
        intent["safety_level"] = "high"
    return intent


def validate(intent: dict, confirmed: bool) -> tuple[bool, list[str]]:
    errors = []
    if intent["skill"] not in SKILLS:
        errors.append("REFUS : skill hors whitelist — le validateur bloque.")
    if intent["count"] > 500:
        errors.append("REFUS : quantité hors limites du profil (max 500).")
    if intent["skill"] == "production_run" and intent["count"] == 0:
        errors.append("REFUS : production sans quantité dite — on ne devine pas un nombre.")
    if intent["skill"] == "monitor_alert" and intent["threshold"] == 0:
        errors.append("REFUS : surveillance sans seuil dit.")
    if intent["safety_level"] == "high" and not confirmed:
        errors.append("CONFIRMATION REQUISE : safety_level=high — relancez avec --confirm (opérateur humain).")
    return (not errors), errors


def execute(intent: dict) -> list[str]:
    log = []
    if intent["skill"] == "pick_place_sort":
        wanted = intent["color"] or "red"
        picked = [i for i, c in enumerate(SCENE) if c == wanted]
        for i in picked:
            log.append(f"  bras: piece n°{i+1} ({wanted}) saisie -> caisse {wanted}")
        log.append(f"TERMINE : {len(picked)} piece(s) {wanted} triee(s), controle visuel OK.")
    elif intent["skill"] == "inspect":
        log.append("  camera: piece n°3 analysee -> defaut suspect (photo archivee).")
    elif intent["skill"] == "monitor_alert":
        log.append(f"  capteur: surveillance active, alerte technicien si > {intent['threshold']}.")
    elif intent["skill"] == "production_run":
        log.append(f"  production simulee : {intent['count']} pieces, notification de fin envoyee.")
    elif intent["skill"] == "clean":
        log.append("  zone nettoyee par passes, controle visuel final : propre.")
    return log


def main() -> int:
    args = [a for a in sys.argv[1:] if a != "--confirm"]
    confirmed = "--confirm" in sys.argv
    if not args:
        print(__doc__)
        return 1
    order = " ".join(args)
    intent = parse(order)
    print("Intention (mots-cles, hors-ligne) :", intent)
    ok, errors = validate(intent, confirmed)
    for e in errors:
        print(e)
    if not ok:
        return 2
    print("Validateur : plan accepte. Execution (simulation) :")
    for line in execute(intent):
        print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
