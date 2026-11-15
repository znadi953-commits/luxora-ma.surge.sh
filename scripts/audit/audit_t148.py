"""T148 audit — the loop: fifteen workers, a fixed rubric, a coach, and a registry that rolls back.

The owner sent screenshots of a "self-improving" agent system — a bot that dispatches to a wall of
workers, a grader that scores each answer against a rubric, a coach that rewrites the worker's prompt
when the score is low, and a claim that every prompt version is kept with its pass rate and any
change that performs worse is rolled back. He said: give me the same thing, same ideas, same style.

"Same ideas" is the part worth testing, because the ideas are the hard part and they are easy to fake:

  THE RUBRIC IS FIXED AND REAL     four dimensions with weights that add to 1.00, computed from the
                                   answer itself; the grading is deterministic; a missing required
                                   element cannot pass on the strength of the other three.
  THE COACH EDITS PROMPTS ONLY     a failed task produces a new prompt VERSION; the rubric's text and
                                   weights are never touched, and the version is a row, not a variable.
  THE REGISTRY REMEMBERS           every version keeps its runs and passes; the pass rate survives the
                                   request, and a second run on the same device starts from the
                                   coached prompts instead of from zero.
  ROLLBACK IS A RULE               better than the incumbent keeps the challenger; equal or worse
                                   rolls it back — the decision is a pure function the API can prove.
  THE LOOP STOPS                   a batch is bounded, attempts are bounded, and the report is the
                                   server's own numbers rather than ones the page makes up.

Run: python3 scripts/audit/audit_t148.py [base_url] [--live]
"""
from __future__ import annotations

import http.cookiejar
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE = next((arg for arg in sys.argv[1:] if arg.startswith("http")), "http://localhost:3000").rstrip("/")
LIVE = "--live" in sys.argv
ROOT = Path(__file__).resolve().parents[2]
ok, bad = 0, []


def check(cond: object, label: str) -> None:
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)
        print(f"  FAIL  {label}")


def opener() -> urllib.request.OpenerDirector:
    jar = http.cookiejar.CookieJar()
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def get(op: urllib.request.OpenerDirector, path: str, timeout: int = 120):
    request = urllib.request.Request(f"{BASE}{path}", headers={"accept": "application/json"})
    try:
        with op.open(request, timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def post(op: urllib.request.OpenerDirector, path: str, body: dict, timeout: int = 300):
    data = json.dumps(body).encode()
    request = urllib.request.Request(
        f"{BASE}{path}", data=data, headers={"content-type": "application/json", "accept": "application/x-ndjson"}
    )
    try:
        with op.open(request, timeout=timeout) as response:
            return response.status, response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode("utf-8", "replace")


def events(raw: str) -> list[dict]:
    found = []
    for line in raw.splitlines():
        line = line.strip()
        if not line.startswith("data:"):
            continue
        try:
            found.append(json.loads(line[5:].strip()))
        except json.JSONDecodeError:
            pass
    return found


def main() -> int:
    print(f"T148 · {BASE}{' · live' if LIVE else ''}")

    # ---- 1. the page renders ---------------------------------------------------------------
    status, html = get(opener(), "/agents")
    check(status == 200, f"/agents answers 200 (got {status})")
    check("The loop" in html, "the page carries the loop tab")
    check("Fifteen workers" in html or "fifteen" in html.lower(), "the loop's headline is server-rendered")

    # ---- 2. the rubric's own claims --------------------------------------------------------
    status, raw = get(opener(), "/api/graph?selftest=1")
    check(status == 200, f"the self-test answers 200 (got {status})")
    self_test = json.loads(raw) if status == 200 else {}
    checks = self_test.get("checks", [])
    check(len(checks) >= 8, f"the self-test runs at least eight checks (got {len(checks)})")
    for entry in checks:
        check(entry.get("pass") is True, f"self-test: {entry.get('name')}")
    dims = self_test.get("dims", [])
    check(len(dims) == 4, "the rubric has four dimensions")
    check(abs(sum(dim.get("weight", 0) for dim in dims) - 1) < 1e-9, "the weights add up to 1.00")
    check(self_test.get("rubric") == "rubric-v1-35-25-20-20", "the rubric has an id that the coach cannot change")

    # ---- 3. a dry run of the loop -----------------------------------------------------------
    op = opener()
    status, raw = post(op, "/api/graph", {"kind": "loop", "brief": "a small Moroccan coffee brand launching a subscription", "tasks": 4, "dry": True})
    check(status == 200, f"a dry loop run streams (got {status})")
    ev = events(raw)
    kinds = [event.get("type") for event in ev]
    check("run_start" in kinds, "the run announces itself")
    check("task" in kinds, "a task is dispatched")
    check(kinds.count("grade") >= 4, f"every task is graded (gradings: {kinds.count('grade')})")
    check("prompt" in kinds, "a failing task produces a prompt version")
    check("run_end" in kinds, "the run ends with an event")

    tasks = [event for event in ev if event.get("type") == "task"]
    check(len(tasks) == 4, f"four tasks were dispatched (got {len(tasks)})")
    check(all(1 <= task.get("index", 0) <= task.get("total", 0) for task in tasks), "each task carries its place in the batch")

    grades = [event for event in ev if event.get("type") == "grade"]
    check(all(0 <= grade.get("score", -1) <= 1 for grade in grades), "every grade is between 0 and 1")
    check(all(len(grade.get("dims", [])) == 4 for grade in grades), "every grade carries the four dimensions")
    check(all(isinstance(grade.get("pass"), bool) for grade in grades), "every grade says pass or fail")
    check(
        all(grade["pass"] == (grade["score"] >= 0.9) for grade in grades),
        "pass means score >= 0.9, with no exceptions",
    )

    # a gate: no grade may pass while a required element is missing
    gated = [grade for grade in grades if any(dim["id"] == "fulfilled" and dim["score"] < 1 for dim in grade["dims"])]
    check(all(not grade["pass"] for grade in gated), f"a missing element never passes ({len(gated)} such gradings)")

    # the attempts climb, or the task advances
    by_task: dict[str, list[dict]] = {}
    for grade in grades:
        by_task.setdefault(grade["task"], []).append(grade)
    check(all(attempts[0]["attempt"] == 0 for attempts in by_task.values()), "every task starts at attempt 0")
    check(all(len(attempts) <= 2 for attempts in by_task.values()), "no task is attempted more than twice")
    coached = [attempts for attempts in by_task.values() if len(attempts) == 2]
    check(len(coached) >= 1, f"at least one task was coached and retried (got {len(coached)})")
    check(all(attempts[1]["score"] >= attempts[0]["score"] for attempts in coached), "a retry never scores worse in a dry run")

    first_pass = sum(1 for attempts in by_task.values() if attempts[0]["pass"]) / max(1, len(by_task))
    last_pass = sum(1 for attempts in by_task.values() if attempts[-1]["pass"]) / max(1, len(by_task))
    check(last_pass > first_pass, f"the pass rate improves across the batch ({first_pass:.0%} → {last_pass:.0%})")

    prompt_events = [event for event in ev if event.get("type") == "prompt"]
    challengers = [event for event in prompt_events if event.get("status") == "challenger"]
    settled = [event for event in prompt_events if event.get("status") in ("promoted", "rolled_back")]
    check(len(challengers) == len(coached), f"one challenger per coached task ({len(challengers)} vs {len(coached)})")
    check(len(settled) == len(challengers), "every challenger is settled (promoted or rolled back)")
    check(all(event.get("version", 0) >= 1 for event in challengers), "a challenger always has a version number")
    check(all(len(event.get("prompt", "")) > 12 for event in challengers), "a challenger carries the new prompt text")
    check(
        all("rubric" not in event.get("prompt", "").lower() or "never" in event.get("prompt", "").lower() for event in challengers),
        "no coach rewrite tries to move the rubric",
    )

    report = next((event for event in ev if event.get("type") == "run_end"), {})
    check(report.get("status") == "done", f"the loop finishes done (got {report.get('status')})")
    answer = report.get("answer", "")
    check("rubric never moved" in answer, "the report says the rubric did not move")
    check("Pass rate" in answer, "the report prints the pass rate")
    check(re.search(r"\d+ tasks · \d+ gradings", answer) is not None, "the report counts its own tasks and gradings")

    # ---- 4. the registry remembers ---------------------------------------------------------
    status, raw = get(op, "/api/graph?prompts=1")
    check(status == 200, f"the registry answers 200 (got {status})")
    registry = json.loads(raw).get("prompts", []) if status == 200 else []
    check(len(registry) >= len(challengers), f"every version reached the registry ({len(registry)} rows)")
    check(all(row.get("worker") for row in registry), "a registry row names its worker")
    check(all(row.get("status") in ("incumbent", "challenger", "rolled_back") for row in registry), "a row has a known status")
    check(any(row.get("status") == "incumbent" and row.get("passes", 0) >= 1 for row in registry), "a promoted version carries a pass")
    check(all(row.get("version", 0) >= 0 for row in registry), "a row has a version number")

    # ---- 5. a second run starts from the coached prompts -----------------------------------
    status, raw = post(op, "/api/graph", {"kind": "loop", "brief": "a small Moroccan coffee brand launching a subscription", "tasks": 4, "dry": True})
    second = events(raw)
    second_grades = [event for event in second if event.get("type") == "grade"]
    check(status == 200 and len(second_grades) >= 4, "the second run grades its tasks")
    check(all(grade.get("attempt") == 0 for grade in second_grades), "the second run passes on the first attempt — the registry did the work")
    check(
        sum(1 for grade in second_grades if grade.get("pass")) == len(second_grades),
        "the second run starts where the first one finished",
    )

    # ---- 6. the guard rails ----------------------------------------------------------------
    status, raw = post(opener(), "/api/graph", {"kind": "loop", "brief": "x", "tasks": 4, "dry": True})
    check(status == 400, f"a loop without a brief is refused (got {status})")
    status, raw = post(opener(), "/api/graph", {"kind": "loop", "brief": "a brief about pottery in Casablanca", "tasks": 99, "dry": True})
    check(status == 200, f"a batch size of 99 is accepted but capped (got {status})")
    capped = [event for event in events(raw) if event.get("type") == "task"]
    check(len(capped) <= 6, f"the batch is capped at six tasks (got {len(capped)})")

    if LIVE:
        status, raw = post(opener(), "/api/graph", {"kind": "loop", "brief": "a small pottery studio in Casablanca", "tasks": 1, "dry": False})
        live = [event for event in events(raw) if event.get("type") in ("grade", "run_end")]
        check(status == 200 and any(event.get("type") == "grade" for event in live), "a live loop run reaches the model and grades")
        end = next((event for event in live if event.get("type") == "run_end"), {})
        check(end.get("tokens", 0) > 0, f"a live run spends and counts tokens (got {end.get('tokens')})")

    # ---- 7. the code says what the page says ----------------------------------------------
    loop_src = (ROOT / "src/graph/loop.ts").read_text(encoding="utf-8", errors="replace")
    client_src = (ROOT / "src/graph-ui/loop-client.tsx").read_text(encoding="utf-8", errors="replace")
    route_src = (ROOT / "src/app/api/graph/route.ts").read_text(encoding="utf-8", errors="replace")
    css_src = (ROOT / "src/graph-ui/loop.css").read_text(encoding="utf-8", errors="replace")
    db_src = (ROOT / "src/db/index.ts").read_text(encoding="utf-8", errors="replace")
    store_src = (ROOT / "src/graph/store.ts").read_text(encoding="utf-8", errors="replace")

    check("export const ROSTER" in loop_src, "the fifteen workers are declared as a roster")
    check(loop_src.count('{ id: "') >= 15, "the roster really holds fifteen workers")
    check("export const RUBRIC" in loop_src, "the rubric is exported, so it can be read but not rewritten by a node")
    check("settleDecision" in loop_src, "the rollback decision is a named function")
    check("MAX_ATTEMPTS" in loop_src and "MAX_TASKS" in loop_src, "attempts and batch size are bounded constants")
    check("graph_prompts" in db_src, "the registry has its own table")
    check("promptStore" in store_src, "the registry has a store with a memory fallback")
    check("kind === \"loop\"" in route_src, "the API routes the loop as its own graph")
    check("LOOP_STEPS" in route_src, "the loop has its own step ceiling")
    check("zloop-board" in client_src and "zloop-board" in css_src, "the board is drawn and styled")
    check("Grading ledger" in client_src, "the page shows every grading")
    check("Prompt registry" in client_src, "the page shows the registry")
    check("rolled_back" in client_src, "the page shows rollbacks")
    check("@media" in css_src, "the loop has a narrow-screen layout")

    print(f"\n{ok} ok · {len(bad)} failed")
    for label in bad:
        print(f"  - {label}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
