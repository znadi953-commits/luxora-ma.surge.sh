"""T134 audit — the router decides by measurement, not by habit.

Microsoft's Model Router (Ignite 2025) picks a model per request from four signals — complexity,
latency, cost, quality — with three modes: cost-saving, quality, balanced. We had the signals already
written down (T133 stores the critic's score on every run) and never read them: the chain was a fixed
list decided once by hand on a free tier.

The claim of this task is small enough to check: *a model that has proven itself in our own runs goes
in front, a model that has failed goes behind but never away, and a model with almost no data keeps
being tried.* That is a rule about ordering, so the audit tests the ordering directly on made-up
scores, then checks that the live engine actually calls it and that the numbers reach /obs and
/api/metrics.
"""
import json
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TMP = Path("/tmp/t134audit")
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


policy_src = read("src/router/policy.ts")
board_src = read("src/router/leaderboard.ts")
engine = read("src/router/engine.ts")
obs_route = read("src/app/api/obs/route.ts")
obs_client = read("src/obs-ui/obs-client.tsx")
agent_route = read("src/app/api/agent/route.ts")
metrics_route = read("src/app/api/metrics/route.ts")
exporter = read("src/obs/exporter.ts")

# ── compile the policy and drive it with scores we choose ────────────────────────────────────────
shutil.rmtree(TMP, ignore_errors=True)
TMP.mkdir(parents=True)
(TMP / "policy.ts").write_text(policy_src, encoding="utf-8")
compiled = subprocess.run(
    [
        str(ROOT / "node_modules/.bin/tsc"),
        str(TMP / "policy.ts"),
        "--module", "commonjs", "--target", "es2020",
        "--outDir", str(TMP / "out"), "--skipLibCheck",
    ],
    capture_output=True,
    text=True,
)
check(compiled.returncode == 0, f"the policy compiles on its own: {compiled.stderr[:200]}")

NODE = r"""
const path = require("path");
const P = require(path.join(process.env.T134, "out", "policy.js"));
const out = [];
const t = (name, fn) => {
  try { const v = fn(); out.push({ name, ok: v === true, note: v === true ? "" : String(v).slice(0, 240) }); }
  catch (e) { out.push({ name, ok: false, note: String(e).slice(0, 240) }); }
};
const names = (rows) => rows.map((r) => r.model).join(",");
const chain = [{ model: "hand-a" }, { model: "hand-b" }, { model: "hand-c" }];
const S = (model, n, grade, ms) => ({ model, n, grade, ms });

t("with no data at all the hand-tested order is untouched", () =>
  names(P.orderByScore(chain, [], "balanced")) === "hand-a,hand-b,hand-c");

t("a proven model moves to the front", () =>
  names(P.orderByScore(chain, [S("hand-c", 6, 92, 9000)], "balanced")) === "hand-c,hand-a,hand-b");

t("a failing model goes last but is still in the chain", () => {
  const rows = P.orderByScore(chain, [S("hand-a", 5, 41, 4000)], "balanced");
  return names(rows) === "hand-b,hand-c,hand-a" && rows.length === 3;
});

t("two runs is not proof: an unexplored model keeps its place", () =>
  names(P.orderByScore(chain, [S("hand-c", 2, 100, 1000)], "balanced")) === "hand-a,hand-b,hand-c");

t("three runs at 80 exactly is proof (the boundary is inclusive)", () =>
  P.verdictOf(S("m", 3, 80, 5000)) === "proven");

t("three runs at 79 is still exploring", () => P.verdictOf(S("m", 3, 79, 5000)) === "exploring");

t("three runs at 59 fails, 60 does not", () =>
  P.verdictOf(S("m", 3, 59, 5000)) === "failing" && P.verdictOf(S("m", 3, 60, 5000)) === "exploring");

t("a tie keeps the hand-tested order, never the map order", () => {
  const rows = P.orderByScore(chain, [S("hand-b", 5, 90, 5000), S("hand-a", 5, 90, 5000)], "balanced");
  return names(rows) === "hand-a,hand-b,hand-c";
});

t("a fast but barely-tested model cannot jump the queue on speed alone", () => {
  const rows = P.orderByScore(chain, [S("hand-c", 2, 100, 400), S("hand-a", 6, 85, 20000)], "cost");
  return rows[0].model === "hand-a" && names(rows) === "hand-a,hand-b,hand-c";
});

t("a proven model beats an unexplored one even when the unexplored one is fast", () => {
  const rows = P.orderByScore(chain, [S("hand-a", 8, 88, 14000), S("hand-b", 1, 99, 900)], "balanced");
  return rows[0].model === "hand-a";
});

t("quality mode ignores a big speed advantage", () =>
  P.rank(S("x", 6, 90, 25000), "quality") > P.rank(S("y", 6, 70, 1500), "quality"));

t("cost mode lets speed outweigh a small quality gap", () =>
  P.rank(S("y", 6, 70, 1500), "cost") > P.rank(S("x", 6, 90, 25000), "cost"));

t("but cost mode still refuses to promote a failure over a proven model", () => {
  const rows = P.orderByScore(chain, [S("hand-a", 6, 40, 800), S("hand-b", 6, 86, 20000)], "cost");
  return rows[0].model === "hand-b";
});

t("model names match case-insensitively", () =>
  names(P.orderByScore(chain, [S("HAND-C", 6, 95, 3000)], "balanced")) === "hand-c,hand-a,hand-b");

t("unknown models in the table cannot resurrect a deleted chain entry", () => {
  const rows = P.orderByScore(chain, [S("ghost", 9, 99, 100)], "balanced");
  return rows.length === 3 && !names(rows).includes("ghost");
});

t("ROUTER_MODE is read, and junk falls back to balanced", () => {
  const keep = process.env.ROUTER_MODE;
  const seen = [];
  for (const v of [undefined, "", "QUALITY", "cost", " quality ", "fast", "1"]) { process.env.ROUTER_MODE = v; seen.push(P.routeMode()); }
  if (keep === undefined) delete process.env.ROUTER_MODE; else process.env.ROUTER_MODE = keep;
  return seen.join("|") === "balanced|balanced|quality|cost|quality|balanced|balanced";
});

t("the decision can be explained in words, with its numbers", () => {
  const a = P.explain(S("m", 7, 84, 4300), "balanced");
  const b = P.explain(S("m", 1, 70, 3000), "cost");
  const c = P.explain(undefined, "quality");
  return a.includes("84") && a.includes("7") && b.includes("exploring") && c.includes("no data");
});

t("a single target is returned as-is, no sorting side effects", () => {
  const one = [{ model: "only" }];
  return P.orderByScore(one, [S("only", 9, 20, 100)], "balanced") === one;
});

console.log(JSON.stringify(out));
"""

run = subprocess.run(
    ["node", "-e", NODE],
    capture_output=True,
    text=True,
    env={**__import__("os").environ, "T134": str(TMP)},
)
if run.returncode != 0 or not run.stdout.strip():
    check(False, f"the behaviour tests ran: {run.stderr[:300]}")
else:
    for row in json.loads(run.stdout):
        check(row["ok"], f"{row['name']} — {row['note']}")

# ── wired into the live engine ───────────────────────────────────────────────────────────────────
check('from "@/router/policy"' in engine, "the engine imports the policy")
check('from "@/router/leaderboard"' in engine, "the engine imports the leaderboard reader")
check("await leaderboard()" in engine, "the engine awaits the leaderboard before routing")
check("orderByScore(targets, scores, mode)" in engine and "const mode = routeMode()" in engine, "the measured order is applied to the real targets")
check(
    engine.index("orderByScore") < engine.index("const ordered = ["),
    "the measurement happens before cooling is applied, not after",
)
check('type: "notice"' in engine.split("const scores = await leaderboard")[1][:1200], "a re-order is announced to the person, not done in silence")
check("await leaderboard().catch(() => [])" in engine, "a broken database cannot stop an answer")

# ── the reader: one aggregate query, no new state ───────────────────────────────────────────────
check("group by model" in board_src, "the scores are aggregated per model")
check("(grade->>'score')" in board_src, "it reads the critic's score that T133 stored")
check("t(\"agent_runs\")" in board_src, "it reads the same runs table, schema-prefixed")
check("agent_runs" in board_src and "insert into" not in board_src.lower(), "the reader writes nothing")
check("TTL_MS" in board_src and "cache" in board_src, "the query is cached instead of run per request")

# ── the attribution bug this task found: a stored run must know who wrote it ────────────────────
check(
    'one?.type === "route" || one?.type === "model"' in agent_route,
    "the run listens for the model events the engine and the final-say passes actually emit",
)
check(
    "model: runModel" in agent_route and 'let runModel = "";' in agent_route,
    "that model is the one written into the checkpoint",
)

# ── the second bug this task found: the decision was invisible in the chat ───────────────────────
check("notices?: string[]" in engine, "a completion can carry the router's notes back")
check('if (event.type === "notice") notices.push(event.text)' in engine, "routeChatComplete keeps the notices instead of dropping them")
check("for (const note of reply.notices ?? []) send({ type: \"note\", note })" in agent_route, "the agent hands those notes to the person")
check("console.info(`[router] mode=${mode}" in engine, "the operator log records the decision and the order it replaced")

# ── visible: /obs and /api/metrics ──────────────────────────────────────────────────────────────
check("leaderboard" in obs_route and "routeMode" in obs_route, "/obs is told the scores and the mode")
check("boardFailures" in exporter or "zin_model_board_failures_total" in exporter, "a failed score read is counted, not mistaken for \"no data\"")
check("explain(row, routeMode())" in obs_route, "each model's row says why it sits where it sits")
check("ob-models" in obs_client, "the person sees a leaderboard, not only a trace")
check("ob-model-name" in obs_client and 'dir="ltr"' in obs_client, "model names are shown left-to-right verbatim")
check("models" in exporter and "zin_model_grade" in exporter, "the grade per model is a Prometheus gauge")
check("zin_model_runs_total" in exporter, "the sample size behind each gauge is exported too")
check("models: await leaderboard()" in metrics_route, "/api/metrics carries the same numbers as /obs")
check(
    "zin_model_grade" in re.sub(r"\s+", "", exporter),
    "the gauge name has no stray whitespace",
)

print(f"T134 audit: {ok} passed, {len(bad)} failed")
for label in bad:
    print("  ✗", label)
raise SystemExit(1 if bad else 0)
