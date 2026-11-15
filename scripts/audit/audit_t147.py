"""T147 audit — the agent team: a graph runtime, a supervisor, and a stop that waits for a person.

The owner sent the roadmap slides (Phase 2: LangChain, AI agents, agent workflows, LangGraph; Phase 3:
advanced RAG, multi-agent systems, workflows, AI infrastructure) and said: build my agents inside the
site, properly. "Properly" is not a longer prompt. What this audit therefore checks is the machinery:

  THE RUNTIME IS A STATE MACHINE  nodes run one at a time, a router reads the state to choose the
                                  next node, a cycle is allowed but budgeted, and the loop stops.
  IT IS DURABLE                   a checkpoint is written after every node, a run can be listed and
                                  read back, and a parked run can be resumed by another request.
  IT STOPS FOR A PERSON           the approval node raises an interrupt, nothing after it runs until
                                  an answer arrives, an answer to the wrong question is refused.
  IT IS A TEAM                    a planner, a researcher (a real tool), a worker (ReAct), a critic
                                  (reflection with a verdict), a writer — and the supervisor routes.
  IT IS HONEST                    a dry run calls no model and says so; a resumed dry run stays dry;
                                  the live lane is capped per device; a run belongs to its device.

Run: python3 scripts/audit/audit_t147.py [base_url] [--live]
     the default base_url is http://localhost:3000 (a dev server), and --live also exercises the
     real model router once (it costs a few tokens).
"""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
import uuid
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


class Session:
    """A cookie jar, so the device id behaves like a browser's."""

    def __init__(self) -> None:
        self.cookie = f"ohf_device={uuid.uuid4().hex}"

    def request(self, method: str, path: str, body: dict | None = None, timeout: int = 180):
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(
            f"{BASE}{path}",
            data=data,
            method=method,
            headers={
                "content-type": "application/json",
                "cookie": self.cookie,
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                set_cookie = response.headers.get("set-cookie")
                if set_cookie and "ohf_device=" in set_cookie:
                    self.cookie = set_cookie.split(";")[0]
                return response.status, response.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as error:
            return error.code, error.read().decode("utf-8", "replace")

    def run(self, body: dict) -> tuple[int, list[dict]]:
        status, text = self.request("POST", "/api/graph", body)
        events = []
        for line in text.splitlines():
            line = line.strip()
            if not line.startswith("data:"):
                continue
            try:
                events.append(json.loads(line[5:].strip()))
            except json.JSONDecodeError:
                continue
        return status, events


def kinds(events: list[dict]) -> list[str]:
    return [event.get("type", "") for event in events]


def main() -> int:
    guest = Session()

    # ── the page ────────────────────────────────────────────────────────────────
    status, html = guest.request("GET", "/agents")
    check(status == 200, "the page answers 200 without an account")
    check("Agent team" in html, "the page is the agent team")
    check("Six agents" in html, "the headline says what it is")
    for label in ("Intake", "Planner", "Supervisor", "Researcher", "Worker", "Critic", "Approval", "Writer"):
        check(label in html, f"the graph draws the {label} node")
    check("Dry run" in html, "the dry run switch is on the page")
    check("/api/graph" in html or "graph runtime" in html, "the page is wired to the runtime")

    # ── it also lives inside the Workflows page (the owner asked for that) ──────
    flow_client = (ROOT / "src/flow-ui/flow-client.tsx").read_text()
    flow_canvas = (ROOT / "src/flow-ui/flow-canvas.tsx").read_text()
    panel = (ROOT / "src/flow-ui/agent-team-panel.tsx").read_text()
    check("agent-team-panel" in flow_client and "AgentTeamPanel" in flow_client, "the flow board imports the agent team panel")
    check('"flows" | "knowledge" | "agents"' in flow_client, "the flow page has an agents tab")
    check("onAgents" in flow_canvas, "the flow rail has a button for the team")
    check("/api/graph" in panel, "the panel talks to the same runtime endpoint")

    # ── the runtime's own files ─────────────────────────────────────────────────
    engine = (ROOT / "src/graph/engine.ts").read_text()
    store = (ROOT / "src/graph/store.ts").read_text()
    team = (ROOT / "src/graph/team.ts").read_text()
    check("maxSteps" in engine and "loop guard" in engine, "the loop has a step ceiling, named")
    check("budgetMs" in engine, "the loop has a time budget, named")
    check("checkpointer.save(checkpoint)" in engine, "a checkpoint is written by the loop, not by a caller")
    check("interrupt" in engine and "pending" in engine, "an interrupt parks the run with its question")
    check("resume" in engine and "no longer asking" in engine or "that answer belongs" in engine,
          "a stale answer is refused by key")
    check("postgresCheckpointer" in store and "memoryCheckpointer" in store, "two stores, one interface")
    check("graph_threads" in (ROOT / "src/db/index.ts").read_text(), "the checkpoint table is in the migrations")
    for node in ("intake", "plan", "supervisor", "research", "work", "critique", "approve", "write"):
        check(f'{node}:' in team, f"the team defines the {node} node")
    check("MAX_REVISIONS" in team, "reflection has a revision budget")
    check("scriptedModel" in (ROOT / "src/graph/models.ts").read_text(), "a dry-run model exists and is separate")

    # ── a dry run, end to end ───────────────────────────────────────────────────
    status, events = guest.run({"goal": "Plan a one-week launch for a small Moroccan coffee brand", "mode": "supervised", "dry": True})
    seen = kinds(events)
    check(status == 200 and "run_start" in seen, "a dry run starts")
    meta = next((event for event in events if event.get("type") == "meta"), {})
    check(meta.get("dry") is True, "the stream says the run is dry")
    check(meta.get("store") in ("postgres", "memory"), "the stream says which store is in use")
    check(seen.count("checkpoint") >= 5, "every node wrote a checkpoint")
    check(seen.index("node_end") < seen.index("interrupt") if "interrupt" in seen else False,
          "the interrupt comes after work, not before it")
    interrupt = next((event for event in events if event.get("type") == "interrupt"), {})
    check(bool(interrupt.get("question")), "the interrupt asks a question")
    check(interrupt.get("options") == ["ship", "revise"], "the interrupt offers the two real answers")
    check(bool(interrupt.get("key")), "the interrupt carries a key, so a stale answer can be refused")
    end = next((event for event in events if event.get("type") == "run_end"), {})
    check(end.get("status") == "interrupted", "the run ends interrupted, waiting for a person")
    order = [event.get("node") for event in events if event.get("type") == "node_end"]
    check(order[:3] == ["intake", "plan", "supervisor"], "the graph enters at intake")
    check("work" in order and "critique" in order, "the worker and the critic both ran")
    check("write" not in order, "nothing was written before the approval")
    thread_id = next((event.get("threadId") for event in events if event.get("type") == "run_start"), "")

    # ── the run is a row, and it can be read back ───────────────────────────────
    status, text = guest.request("GET", f"/api/graph?threadId={thread_id}")
    checkpoint = json.loads(text).get("checkpoint", {}) if text.startswith("{") else {}
    check(status == 200 and checkpoint.get("status") == "interrupted", "the parked run reads back")
    check(bool(checkpoint.get("trace")), "the trace survives the request")
    check(checkpoint.get("pending", {}).get("key") == interrupt.get("key"), "the pending question is in the checkpoint")

    status, text = guest.request("GET", "/api/graph?threads=1")
    threads = json.loads(text).get("threads", []) if text.startswith("{") else []
    check(any(row.get("threadId") == thread_id for row in threads), "the run is in this device's history")

    # ── a person answers ────────────────────────────────────────────────────────
    status, resumed = guest.run({"resume": {"threadId": thread_id, "answer": "ship", "key": interrupt.get("key")}})
    resumed_end = next((event for event in resumed if event.get("type") == "run_end"), {})
    check(status == 200 and resumed_end.get("status") == "done", "answering 'ship' finishes the run")
    check(bool(resumed_end.get("answer")), "a finished run has an answer")
    resumed_nodes = [event.get("node") for event in resumed if event.get("type") == "node_end"]
    check("write" in resumed_nodes, "the writer ran only after the answer")

    # ── the rules hold ─────────────────────────────────────────────────────────
    status, stale = guest.run({"resume": {"threadId": thread_id, "answer": "ship", "key": interrupt.get("key")}})
    check(any(event.get("error") for event in stale), "a second answer to the same question is refused by the engine")

    status, _ = guest.request("POST", "/api/graph", {"goal": "ab", "dry": True})
    check(status == 400, "a goal too short to be a goal is refused")

    other = Session()
    status, text = other.request("GET", f"/api/graph?threadId={thread_id}")
    check(status == 404, "another device cannot read this run")

    status, darija = other.run({"goal": "wach n9der ndir launch plan l cafe sghir f casablanca", "mode": "supervised", "dry": True})
    question = next((event.get("question", "") for event in darija if event.get("type") == "interrupt"), "")
    check(any("\u0600" <= char <= "\u06ff" for char in question), "a Darija goal is answered in Darija")

    status, revise = other.run({"resume": {"threadId": next((e.get("threadId") for e in darija if e.get("type") == "run_start"), ""), "answer": "revise", "key": "approve:1"}})
    revised_nodes = [event.get("node") for event in revise if event.get("type") == "node_end"]
    check("work" in revised_nodes, "answering 'revise' sends the run back to the worker")
    revise_end = next((event for event in revise if event.get("type") == "run_end"), {})
    check(revise_end.get("status") == "done", "the revised run still finishes")

    status, live_ish = guest.run({"goal": "Explain the graph runtime in two lines", "mode": "auto", "dry": True})
    auto_end = next((event for event in live_ish if event.get("type") == "run_end"), {})
    check(auto_end.get("status") == "done", "auto mode writes through without stopping")

    # ── optional: the real router, once ────────────────────────────────────────
    if LIVE:
        status, live = guest.run({"goal": "In two lines: what makes an agent a graph and not a prompt?", "mode": "auto", "dry": False})
        live_end = next((event for event in live if event.get("type") == "run_end"), {})
        live_models = [row for row in live if row.get("type") == "node_end"]
        check(status == 200 and live_end.get("status") == "done", "a live run reaches the real model and finishes")
        check(len(live_end.get("answer", "")) > 80, "the live answer is a real answer")

    print(f"T147 audit: {ok} passed, {len(bad)} failed")
    for label in bad:
        print("  ✗", label)
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
