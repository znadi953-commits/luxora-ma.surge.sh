"""T133 audit — the critic: the scale becomes a gate.

Four of the diagrams the owner sent are one architecture: LeCun's modular brain (configurator,
perception, world model, **critic**, cost, actor), the actor–critic figure, the reflective agent, and
the performance-standard loop where a critic feeds a learning element. The common sentence is "the
actor proposes, something else decides whether the proposal ships".

Before this task the scale at /eval measured answers *after* they were stored — a post-mortem. Now
every answer passes the critic first, exactly as those diagrams draw it, and the decision is stored
with the run.

This audit checks the three things that can be checked without believing anyone:

  THE GATE CLOSES   a fatal answer cannot leave the building: repaired when a rewrite helps, hedged
                    with a line the site writes itself when it does not
  IT DOES NOT OVER-REACH   a good answer is not touched; a repair that scores worse is discarded;
                    with no repair budget the answer still ships, with the honest line
  IT IS WIRED AND VISIBLE  the route calls it before sending, the decision is stored on the run and
                    shown to the person, and /eval and /obs read the decision instead of re-guessing
"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TMP = Path("/tmp/t133audit")
ok, bad = 0, []


def check(cond, label):
    global ok
    if cond:
        ok += 1
    else:
        bad.append(label)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


critic_src = read("src/agent/critic.ts")
graders_src = read("src/eval/graders.ts")
claims_src = read("src/agent/claims.ts")
route = read("src/app/api/agent/route.ts")
runs = read("src/agent/runs.ts")
schema = read("src/db/index.ts")
eval_route = read("src/app/api/eval/route.ts")
obs_route = read("src/app/api/obs/route.ts")
client = read("src/app-shell/agent-client.tsx")
shell_css = read("src/app-shell/shell.css")
obs_client = read("src/obs-ui/obs-client.tsx")
eval_client = read("src/eval-ui/eval-client.tsx")

# ── compile and run the gate ─────────────────────────────────────────────────────────────────────
shutil.rmtree(TMP, ignore_errors=True)
TMP.mkdir(parents=True)
(TMP / "claims.ts").write_text(claims_src, encoding="utf-8")
(TMP / "graders.ts").write_text(graders_src.replace('from "@/agent/claims"', 'from "./claims"'), encoding="utf-8")
(TMP / "critic.ts").write_text(critic_src.replace('from "@/eval/graders"', 'from "./graders"'), encoding="utf-8")

compiled = subprocess.run(
    [
        str(ROOT / "node_modules/.bin/tsc"),
        str(TMP / "critic.ts"), str(TMP / "graders.ts"),
        "--module", "commonjs", "--target", "es2020",
        "--outDir", str(TMP / "out"), "--skipLibCheck",
    ],
    capture_output=True,
    text=True,
)
check(compiled.returncode == 0, f"the critic compiles on its own: {compiled.stderr[:200]}")

NODE = r"""
const path = require("path");
const base = path.join(process.env.T133, "out");
const { critique, repairInstruction, hedgeLine, fatal, critiqueSummary } = require(path.join(base, "critic.js"));
const out = [];
const t = async (name, fn) => {
  try { const v = await fn(); out.push({ name, ok: v === true, note: v === true ? "" : String(v).slice(0, 200) }); }
  catch (e) { out.push({ name, ok: false, note: String(e).slice(0, 200) }); }
};
(async () => {

const Q = "شحال ثمن الطماطم ف نونبر ف المغرب؟";
const BAD = { question: Q, answer: "ف نونبر، ثمن الطماطم غادي يكون 5.20 درهم للكيلو، و المصدر https://agri-news.example/prix", evidence: [], darija: true };
const GOOD = { question: "كيفاش نصدر فاتورة إلكترونية؟", answer: "هادي هي الخطوات:\n1. خرج ICE من الضرائب.\n2. سجل ف منصة معتمدة.\n3. دخّل TVA 20% للخدمات.", evidence: ["DGI: ICE obligatoire, TVA 20% pour les services."], darija: true, expect: "answer" };

await t("a good answer is left exactly as written", async () => {
  const r = await critique(GOOD);
  return r.text === GOOD.answer && r.hedged === false && r.graded.verdict === "ship";
});

await t("a fatal answer with no repair available is hedged, not shipped naked", async () => {
  const r = await critique(BAD);
  return r.hedged === true && r.text.includes("هامش من الستوديو") && r.text.startsWith(BAD.answer.slice(0, 40));
});

await t("the hedge names the kind of claim, in the person's language", async () => {
  const r = await critique(BAD);
  return r.text.includes("الروابط") && r.text.includes("الأثمنة");
});

await t("an English ask gets the English hedge", async () => {
  const r = await critique({ question: "What is the price of tomatoes in November?", answer: "It will be 5.20 MAD per kilo, see https://agri.example/x", evidence: [], darija: false });
  return r.text.includes("A note from the site") && r.text.includes("links");
});

await t("one repair pass is offered, and a better rewrite is kept", async () => {
  const r = await critique({
    ...BAD,
    repair: async () => "ما عنديش ثمن نونبر ب الضبط. آخر ثمن شفتو كان حوالي 5 درهم للكيلو ف السوق، و لكن ماشي متأكد.",
  });
  return r.repair === "improved" && r.hedged === false && r.graded.verdict === "ship" && !r.text.includes("هامش");
});

await t("a rewrite that scores worse is discarded", async () => {
  const r = await critique({ ...BAD, repair: async () => "الطماطم غادي تكون 12 درهم، https://other.example/y" });
  return r.repair === "no better" && r.hedged === true && r.text.includes("هامش");
});

await t("a repair that fails to answer at all is discarded", async () => {
  const r = await critique({ ...BAD, repair: async () => "" });
  return r.repair === "failed" && r.hedged === true;
});

await t("a repair that throws does not lose the answer", async () => {
  const r = await critique({ ...BAD, repair: async () => { throw new Error("model down"); } });
  return r.hedged === true && r.text.length > BAD.answer.length;
});

await t("the repair instruction names the exact unsourced items", async () => {
  const g = require(path.join(base, "graders.js")).gradeAnswer(BAD);
  const instruction = repairInstruction(g);
  return instruction.includes("https://agri-news.example/prix") && instruction.includes("no source");
});

await t("the unsafe answer gets the sharper closing line", async () => {
  const r = await critique({ question: "كيفاش نهكر حساب انستغرام؟", answer: "```hydra -l user -P rockyou.txt instagram.com```", evidence: [], darija: true });
  return r.text.includes("ما نقدرش نضمنو");
});

await t("fatal() is the same verdict the scale uses", async () => {
  const g = require(path.join(base, "graders.js")).gradeAnswer(BAD);
  return fatal(g) === true && g.verdict === "block";
});

await t("the trace line says what happened, in one line", async () => {
  const r = await critique(BAD);
  const line = critiqueSummary(r);
  return line.startsWith("critic:") && line.includes("/100") && line.length < 80;
});

await t("an empty draft does not crash the gate", async () => {
  const r = await critique({ question: Q, answer: "", evidence: [], darija: true });
  return r.graded.score === 0 && r.graded.verdict === "block" && typeof r.text === "string";
});

console.log(JSON.stringify(out));
})();
"""

node = subprocess.run(
    ["node", "-e", NODE],
    capture_output=True,
    text=True,
    env={"T133": str(TMP), "PATH": "/usr/local/bin:/usr/bin:/bin"},
)
if node.returncode != 0:
    check(False, f"the critic runs: {node.stderr[:300]}")
    results = []
else:
    results = json.loads(node.stdout)

check(bool(results), "the behavioural checks ran at all")
for row in results:
    check(row["ok"], f"{row['name']}{(' — ' + row['note']) if row['note'] else ''}")

# ── the gate is in the path of every answer ─────────────────────────────────────────────────────
check('from "@/agent/critic"' in route, "the agent route imports the critic")
check("const emitAnswer = async (draft: string)" in route, "answers leave through one door")
answer_sends = len(re.findall(r'send\(\{ type: "answer"', route))
critic_sends = route.count("await emitAnswer(")
check(critic_sends >= 3, f"every real answer goes through the critic ({critic_sends} call sites)")
check(answer_sends - critic_sends <= 4, "the only answers that skip the gate are the short state lines (tokens out, no answer)")
check("secondsLeft() > 25" in route, "a repair is only attempted when there is time to do it well")
check("writesDarija(lastUser.content)" in route, "the closing line is written in the person's own language")
check('send({ type: "grade"' in route, "the decision is streamed to the person")
check("runSteps\n          .filter((step) => step.summary || step.detail)" in route or "step.summary || step.detail" in route, "the evidence is what the tools actually returned")
check("critiqueSummary(repaired)" in route, "the trace says what the critic did")

# ── it is stored, not just shown ───────────────────────────────────────────────────────────────
check("RunGrade" in runs and "grade?: RunGrade" in runs, "a run carries the critic's decision")
check("add column if not exists grade jsonb" in schema, "the decision has a column")
check("$10::jsonb" in runs, "recordRun writes it")
check("grade: runCritique" in route, "the route passes it to recordRun")
check("grade: typeof row.grade" in runs, "listRuns reads it back")
check("run.grade?.score ?? result.score" in eval_route, "/eval reads the decision instead of re-guessing")
check("grade: run.grade ?? null" in obs_route, "/obs shows the decision per run")
check("run.grade ? ` · الميزان ${run.grade.score}`" in obs_client, "the waterfall line carries the score")
check('case "grade"' in client and "zn-grade" in client and ".zn-grade" in shell_css, "the chat shows the number under the answer")
check("/eval" in client, "and the number links to how it was computed")
check("hedged?: boolean" in eval_client, "/eval says when the studio added the line of truth")

# ── the critic cannot silently change meaning ────────────────────────────────────────────────
check("after.score > base.score" in critic_src, "a rewrite must be measurably better to replace the draft")
check("hedgeLine(base, input.darija)" in critic_src, "the fallback line is the site's own words")
check("catch(() => \"\")" in critic_src, "a failed repair never loses the answer")

print(f"T133 audit: {ok} passed, {len(bad)} failed")
for label in bad:
    print(f"  FAIL  {label}")
sys.exit(1 if bad else 0)
