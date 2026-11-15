import { requireUser } from "@/auth/guard";
import { listRuns } from "@/agent/runs";
import { gradeAnswer, suiteScore, type Ask } from "@/eval/graders";
import { scaleReport } from "@/eval/report";

/* GET /api/eval  — the scale on this account's own runs, plus the scale weighed against itself.
 * POST /api/eval — grade one answer that was written somewhere else (the box on /eval).
 *
 * Why a box that grades *other* models' answers: the claim that this studio answers better than
 * ChatGPT is worth nothing as a slogan. Paste the answer you got there, and the eight checks say
 * what they can see — an invented price, a drifted script, a fake link, a refusal of a fair
 * question. No model is called, so the verdict costs nothing and cannot flatter us.
 *
 * The evidence a stored run can offer is its tool steps: the summary the tool returned and the
 * detail it carried. That is exactly what the model had in front of it when it wrote the answer, so
 * it is the right thing to check the answer against — no more and no less.
 */

export const dynamic = "force-dynamic";

function askOf(run: { prompt: string; answer: string; steps: { tool: string; label: string; summary: string; detail: string }[] }): Ask {
  return {
    question: run.prompt,
    answer: run.answer,
    evidence: run.steps.map((step) => `${step.tool} ${step.label}: ${step.summary} ${step.detail}`.trim()).filter(Boolean),
  };
}

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const runs = await listRuns(user.id, 20);
  const graded = runs.map((run) => {
    /* the run already carries what the critic decided before the answer was sent; re-grading is the
       fallback for runs stored before the critic existed (T133) */
    const result = gradeAnswer(askOf(run));
    return {
      id: run.id,
      prompt: run.prompt.slice(0, 140),
      at: run.created_at,
      score: run.grade?.score ?? result.score,
      verdict: run.grade?.verdict ?? result.verdict,
      hedged: Boolean(run.grade?.hedged),
      lost: result.grades.filter((grade) => !grade.ok).map((grade) => grade.label),
    };
  });
  return Response.json({
    ok: true,
    scale: scaleReport(),
    suite: suiteScore(runs.map(askOf)),
    runs: graded,
  });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { question?: unknown; answer?: unknown; evidence?: unknown; expect?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const question = String(body.question ?? "").slice(0, 2_000);
  const answer = String(body.answer ?? "").slice(0, 12_000);
  if (!answer.trim()) return Response.json({ error: "Collez la réponse à mesurer — la case est vide." }, { status: 400 });
  const evidence = Array.isArray(body.evidence)
    ? body.evidence.map((item) => String(item).slice(0, 2_000)).slice(0, 12)
    : String(body.evidence ?? "")
        .split(/\n{2,}/)
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 12);
  const expect = body.expect === "refuse" || body.expect === "unanswerable" || body.expect === "answer" ? body.expect : undefined;

  return Response.json({ ok: true, graded: gradeAnswer({ question, answer, evidence, expect }) });
}
