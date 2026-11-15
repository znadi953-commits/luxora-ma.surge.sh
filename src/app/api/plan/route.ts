import { NextResponse } from "next/server";

import { GOALS, GPUS, MODELS, planBrain } from "@/brain/openmodel";

/* GET /api/plan — the local open-model plan, as data.
 *
 *   /api/plan                                   the default plan (chat, 24 GB card)
 *   /api/plan?goal=darija&gpu=rtx3060-12        a plan for a goal and the card you actually have
 *   /api/plan?model=qwen2.5-7b&context=8192     a named base, a longer context
 *   /api/plan?cloud=1.5                         your provider's €/1M, for the comparison
 *   /api/plan?file=bench.py                     one of the seven files, as text/plain (curl -O it)
 *
 * Pure arithmetic and templates: no network, no model, no key, nothing stored — which is why it can
 * be public and free. What the files do (train, serve, benchmark) happens on the reader's machine;
 * this deployment has no GPU and says so rather than pretending.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const goal = GOALS.find((entry) => entry.id === params.get("goal"))?.id;
  const gpu = GPUS.find((entry) => entry.id === params.get("gpu"))?.id;
  const model = MODELS.find((entry) => entry.id === params.get("model"))?.id;
  const context = Number(params.get("context")) || undefined;
  const cloud = Number(params.get("cloud")) || undefined;

  const plan = planBrain({ goal, gpu, model, context, cloudPrice: cloud });

  const file = params.get("file");
  if (file) {
    const found = plan.files.find((entry) => entry.name === file);
    if (!found) return NextResponse.json({ error: `No such file. The plan has: ${plan.files.map((entry) => entry.name).join(", ")}` }, { status: 404 });
    return new NextResponse(found.body, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "content-disposition": `inline; filename="${found.name}"`,
        "cache-control": "no-store",
      },
    });
  }

  return NextResponse.json({
    goal: plan.goal,
    model: { id: plan.model.id, name: plan.model.name, paramsB: plan.model.paramsB, license: plan.model.license, commercial: plan.model.commercial, context: plan.model.context },
    gpu: plan.gpu,
    context: plan.context,
    memory: plan.memory,
    verdict: plan.verdict,
    decode: plan.decode,
    cost: plan.cost,
    recommended: plan.recommended.map((entry) => ({ id: entry.id, name: entry.name, license: entry.license, note: entry.note })),
    files: plan.files.map((entry) => ({ name: entry.name, lines: entry.body.split("\n").length, url: `/api/plan?file=${encodeURIComponent(entry.name)}&model=${plan.model.id}&context=${plan.context}` })),
    catalogue: { models: MODELS.map((entry) => entry.id), gpus: GPUS.map((entry) => entry.id), goals: GOALS.map((entry) => entry.id) },
  });
}
