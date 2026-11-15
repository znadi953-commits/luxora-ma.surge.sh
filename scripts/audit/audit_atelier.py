"""L'atelier — le workflow tient-il debout, ou seulement sur la capture d'écran ?

Un workflow est la page la plus facile à simuler : sept belles étapes, et rien derrière. Ce gate ne
croit pas la page, il la fait tourner :

  1. /atelier répond 200 en fr, en et ar, et l'arabe est en RTL ;
  2. les sept étapes, les huit livrables et les noms d'outils sont dans le HTML servi ;
  3. le bloc « ce que l'atelier ne fait pas » est présent, et il nomme l'APK ;
  4. `POST /api/atelier` en mode plan rend une course réelle : au moins une source lue, une note,
     une idée, et des missions qui nomment des outils du dépôt — le tout sans cookie ni compte ;
  4b. le même appel en arabe doit retenir une preuve sur l'eau au Maroc, jamais les pages sans rapport
     du brief de régression (« رضاعة جنسية », « صراحة », « المعتصم بالله ») ;
  5. chaque mission à outil cite un outil qui existe (liste fermée, recopiée de src/agent/tools.ts) ;
  6. aucune mission ne promet d'exécution en mode plan : tout est `planifiee` ;
  7. le mode exécuter refuse un visiteur non connecté (401) au lieu de lancer des outils payants, et
     une tentative de reprise depuis un visiteur est refusée de la même façon ;
  8. le rapport markdown est rendu, avec ses sept étapes, et aucune ligne ne dit « livré » quand rien
     ne l'a été ;
  9. /atelier est dans le sitemap et dans la carte du site ;
 10. pas de `tel:` ni de `mailto:` (le studio ne publie ni numéro ni adresse).

    python3 scripts/audit/audit_atelier.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import html as htmllib
import json
import re
import sys
import urllib.error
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


def get(path: str, lang: str | None = None) -> tuple[int, str]:
    headers = {"user-agent": "audit-atelier"}
    if lang:
        headers["cookie"] = f"zin_lang={lang}"
    try:
        with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=120) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def post(path: str, body: dict, lang: str = "fr") -> tuple[int, dict]:
    data = json.dumps(body).encode("utf-8")
    request = urllib.request.Request(
        BASE + path,
        data=data,
        headers={"content-type": "application/json", "user-agent": "audit-atelier", "cookie": f"zin_lang={lang}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=180) as response:
            return response.status, json.loads(response.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as error:
        raw = error.read().decode("utf-8", "replace")
        try:
            return error.code, json.loads(raw)
        except json.JSONDecodeError:
            return error.code, {"raw": raw}


def text_of(page: str) -> str:
    without = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    text = htmllib.unescape(re.sub(r"<[^>]+>", " ", without))
    return re.sub(r"\s+", " ", text.replace("\u202f", " ").replace("\u00a0", " "))


# src/agent/tools.ts — the closed list of tools an atelier mission is allowed to name.
REAL_TOOLS = {
    "generate_image",
    "generate_video",
    "build_website",
    "make_film",
    "scaffold",
    "run_code",
    "design_review",
    "verify",
    "seo_audit",
    "web_search",
    "read_deep",
    "study_vault",
    "brain_search",
}

STAGES = {
    "fr": ["Recherche", "Tri", "Choix", "Missions", "Production", "Audit", "Paquet"],
    "en": ["Research", "Ranking", "Choice", "Missions", "Production", "Audit", "Package"],
    "ar": ["البحث", "الترتيب", "الاختيار", "المهام", "الإنتاج", "التدقيق", "الحزمة"],
}

KINDS = {
    "fr": ["texte", "image", "vidéo", "film court", "site", "app / APK", "algorithme", "plan"],
    "en": ["text", "image", "video", "short film", "site", "app / APK", "algorithm", "plan"],
    "ar": ["نص", "صورة", "فيديو", "فيلم قصير", "موقع", "تطبيق / APK", "خوارزمية", "خطة"],
}

HONEST = {"fr": "Ce que l'atelier ne fait pas", "en": "What the atelier does not do", "ar": "ما لا تفعله الورشة"}


def main() -> None:
    pages: dict[str, str] = {}
    for lang in ("fr", "en", "ar"):
        status, page = get("/atelier", lang)
        check(f"/atelier answers 200 in {lang}", status == 200, str(status))
        pages[lang] = page

    check("the Arabic page is served right to left", 'dir="rtl"' in pages["ar"])
    check("the page declares its language", 'lang="ar"' in pages["ar"] and 'lang="fr"' in pages["fr"])

    for lang, page in pages.items():
        text = text_of(page)
        for stage in STAGES[lang]:
            check(f"[{lang}] stage « {stage} » is printed", stage in text)
        for kind in KINDS[lang]:
            check(f"[{lang}] deliverable « {kind} » is offered", kind in text)
        check(f"[{lang}] the honest block is on the page", HONEST[lang] in text)
        check(f"[{lang}] the honest block names the APK", "APK" in text)

    check("the page shows the tools it will run", "generate_image" in pages["fr"] and "build_website" in pages["fr"])
    check("no tel: link", "tel:" not in pages["fr"])
    check("no mailto: link", "mailto:" not in pages["fr"])

    # 4 · a real plan run, without an account
    status, body = post("/api/atelier", {"topic": "énergie solaire au Maroc", "kinds": ["text", "image"], "minutes": 5})
    plan_body = body
    check("plan mode answers 200 without a session", status == 200, str(status))
    run = body.get("run") or {}
    check("the run carries seven stages", len(run.get("stages") or []) == 7, str(len(run.get("stages") or [])))
    sources = run.get("sources") or []
    check("research read at least one source", len(sources) >= 1, str(len(sources)))
    check("every source has a title and a link", all(source.get("title") and source.get("url") for source in sources))
    scored = run.get("scored") or []
    check("the ranking kept at least one source", len(scored) >= 1, str(len(scored)))
    check("the ranking drops sources that share no word with the subject", all(entry["why"]["term"] > 0 for entry in scored))
    check("the best note is a percentage", all(0 <= entry["score"] <= 100 for entry in scored))
    picked = run.get("picked")
    check("one idea is picked", bool(picked and picked.get("title")))

    # 4b · semantic regression: a successful HTTP response is not enough for the Arabic brief.
    arabic_topic = "كيف يمكن للمغرب أن يؤمن الماء للمدن والفلاحة والصناعة في ظل الجفاف، دون أن تتحمل الأسر محدودة الدخل كلفة غير عادلة؟"
    arabic_goal = "قارن بين ترشيد الاستهلاك، إصلاح التسربات، إعادة استعمال المياه، والتحلية بالطاقة المتجددة. لكل حل، بيّن الفوائد والحدود والمخاطر والفئات المتأثرة. اعتمد على مصادر حقيقية، ولا تخترع أي رقم؛ وإذا لم تجد دليلاً فقل ذلك صراحة."
    arabic_status, arabic_body = post(
        "/api/atelier",
        {"topic": arabic_topic, "goal": arabic_goal, "kinds": ["text", "plan"], "minutes": 10},
        lang="ar",
    )
    check("the Arabic regression plan answers 200", arabic_status == 200, str(arabic_status))
    arabic_run = arabic_body.get("run") or {}
    arabic_scored = arabic_run.get("scored") or []
    unrelated = {"المعتصم بالله", "صراحة", "رضاعة جنسية"}
    check(
        "the Arabic ranking vetoes the three unrelated pages",
        all((entry.get("source") or {}).get("title") not in unrelated for entry in arabic_scored),
    )
    arabic_picked = arabic_run.get("picked") or {}
    picked_urls = set(arabic_picked.get("sources") or [])
    picked_text = " ".join(
        str((entry.get("source") or {}).get("title", "")) + " " + str((entry.get("source") or {}).get("line", ""))
        for entry in arabic_scored
        if (entry.get("source") or {}).get("url") in picked_urls
    )
    check(
        "the Arabic choice is evidence about water in Morocco",
        bool(arabic_picked)
        and "مغرب" in picked_text
        and any(word in picked_text for word in ("ماء", "مياه", "مائية", "الجفاف", "تحلية")),
        arabic_picked.get("title", "aucune idée"),
    )

    # 5 · the missions name real tools
    missions = run.get("missions") or []
    check("the brief produced missions", len(missions) >= 2, str(len(missions)))
    tool_missions = [mission for mission in missions if mission.get("mode") == "tool"]
    check("at least one mission is a real tool call", len(tool_missions) >= 1)
    for mission in tool_missions:
        check(f"mission « {mission['id']} » names a tool that exists", mission.get("tool") in REAL_TOOLS, mission.get("tool", ""))
    for mission in missions:
        if mission.get("mode") == "handoff":
            check(
                f"handoff « {mission['id']} » carries a written brief",
                bool(str((mission.get("args") or {}).get("brief", "")).strip()),
            )

    # 6 · plan mode produces nothing
    check("plan mode marks every mission as planned", all(mission.get("state") == "planifiee" for mission in missions))
    stages_state = {stage["id"]: stage["state"] for stage in run.get("stages") or []}
    check("plan mode skips production", stages_state.get("production") == "saute", stages_state.get("production", ""))
    check("plan mode skips the audit", stages_state.get("audit") == "saute", stages_state.get("audit", ""))

    # 7 · the costly half refuses a stranger
    status, body = post("/api/atelier", {"topic": "énergie solaire au Maroc", "kinds": ["image"], "execute": True})
    check("execute mode refuses a visitor with no account", status == 401, f"{status} {body.get('error', '')[:60]}")

    # 7b · the resumable course: a saved course is never readable without an account, and a resume
    #      attempt from a visitor is refused before the database is even asked
    status, body = post("/api/atelier", {"resume": "atelier-inconnu", "execute": True, "confirm": True})
    check("a resume from a visitor is refused", status == 401, str(status))
    check("the refusal does not leak whether the course exists", "introuvable" not in (body.get("error") or ""))
    status, body = post("/api/atelier", {"resume": "atelier-inconnu"})
    check("a resume without execute still needs an account", status == 401, str(status))

    # 8 · the report
    report = run.get("report") or ""
    check("the markdown report is rendered", report.startswith("# Atelier"), report[:40])
    check("the report lists the seven stages", report.count("**") >= 14, str(report.count("**")))
    check("no deliverable is claimed when none was produced", "livrée" not in report.split("## L'audit")[-1] or "0 livrée" in report)

    # 8b · the execution receipt: every mission on a line, with what it bills, and the real debit
    receipt = plan_body.get("receipt") or {}
    check("the receipt lists every mission", len(receipt.get("rows") or []) == len(plan_body["run"]["missions"]), str(len(receipt.get("rows") or [])))
    check("the receipt totals the announced seconds", receipt.get("seconds") == sum(row["seconds"] for row in receipt.get("rows") or []))
    check("the receipt counts each billed feature", all(entry["count"] >= 1 for entry in receipt.get("features") or []))
    check("the report prints the receipt", "## Le reçu" in report)
    check("the receipt says nothing was charged in plan mode", "Débit réel** : aucun" in report)

    # 8c · la piste : chaque livrable laisse une ligne, avec une empreinte et l'aveu quand rien n'a été relu
    trail = plan_body["run"].get("trail") or ""
    rows = [line for line in trail.splitlines() if line.startswith("| ") and not line.startswith("| livrable") and not line.startswith("|---")]
    check("the trail lists every mission", len(rows) == len(plan_body["run"]["missions"]), str(len(rows)))
    check("every trail line carries a 12-character fingerprint", all(__import__("re").search(r"`[0-9a-f]{12}`", row) for row in rows))
    check("the report prints the trail", "## La piste" in report)
    check("the trail says plainly when nothing was reviewed", "aucun — rien n'a été relu" in trail, trail[:80])
    check(
        "the trail names the code it ran on, or says it has none",
        any(mark in trail for mark in ("Course exécutée sur le commit", "Course exécutée sur le déploiement", "hors d'un déploiement")),
        trail.splitlines()[2][:90] if len(trail.splitlines()) > 2 else "",
    )

    # 9 · the page is listed
    status, sitemap = get("/sitemap.xml")
    check("the sitemap answers 200", status == 200, str(status))
    check("/atelier is in the sitemap", "/atelier" in sitemap)

    print(f"\n{ok} ok · {failed} failed")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
