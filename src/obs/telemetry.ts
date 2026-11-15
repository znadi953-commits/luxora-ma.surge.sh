/* Asking your own telemetry a question.
 *
 * The second diagram in the AWS deck is the interesting one: observability is not four dashboards, it
 * is a **loop** — collect logs/traces/metrics, then put a model on top of them so a person can ask
 * "why was yesterday slow" in a sentence instead of writing a query. They wire a RAG lambda to
 * Bedrock; here the answer comes from the runs we already keep, and the matching is deterministic.
 *
 * Why not a model: the questions are few and the arithmetic must be right. "How much did the agent
 * spend this week" answered by a language model is a guess with a confident face. This file matches
 * the intent, counts over the real rows, and shows the numbers it counted with. When it does not
 * recognise the question it says so and lists what it can answer — the same rule the rest of this
 * site follows.
 */

import type { RunRecord } from "@/agent/runs";

export type TelemetryAnswer = {
  intent: string;
  /** the sentence a person reads */
  answer: string;
  /** the figures the sentence was built from, so it can be checked */
  figures: { label: string; value: string }[];
  /** the rows used (ids), for the waterfall links */
  runs: string[];
};

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/* The order matters and the weights matter: a question is usually one specific intent plus the
   filler word «شحال». If «شحال» alone scored as high as «كلف» then "how much did it cost" would be
   answered as "how many runs" — so the counting words carry a low weight and the specific ones win
   every tie. A question with no keyword at all is honestly `unknown`, not a count. */
const INTENTS: { id: string; words: string[]; weight: number }[] = [
  { id: "verdict", weight: 1, words: ["verdict", "judged", "good answer", "wrong answer", "حكم", "جواب صحيح", "جواب غلط", "غلط", "ماشي صحيح"] },
  { id: "fail", weight: 1, words: ["fail", "failed", "error", "broke", "khsara", "khaser", "خطأ", "فشل", "مشكل", "ما خدامش", "طباح"] },
  { id: "slow", weight: 1, words: ["slow", "slower", "took", "latency", "بطيء", "بطيئ", "بطء", "شحال خدام", "تأخر", "bta2"] },
  { id: "cost", weight: 1, words: ["cost", "spend", "spent", "tokens", "budget", "ثمن", "كلفة", "كلف", "صرف", "توكنز", "فلوس", "kallaf"] },
  { id: "tools", weight: 1, words: ["tool", "tools", "which tool", "most used", "أدوات", "أداة", "شنو كتستعمل", "adawat"] },
  { id: "count", weight: 0.4, words: ["how many", "count", "runs", "شحال من", "شحال تشغيل", "كام من", "عدد", "تشغيلات", "كم تشغيل"] },
];

function intentOf(question: string): string {
  const text = ` ${question.toLowerCase()} `;
  let best = { id: "none", score: 0 };
  for (const intent of INTENTS) {
    let score = 0;
    for (const word of intent.words) if (text.includes(word)) score += intent.weight;
    if (score > best.score) best = { id: intent.id, score };
  }
  return best.id;
}

/** Every step of every run, flattened — the unit the questions are about. */
function steps(runs: RunRecord[]) {
  return runs.flatMap((run) =>
    run.steps.map((step) => ({ ...step, runId: run.id, prompt: run.prompt, runAt: run.created_at, model: run.model ?? "" })),
  );
}

export function askTelemetry(question: string, runs: RunRecord[]): TelemetryAnswer {
  if (!runs.length) {
    return {
      intent: "empty",
      answer: "لا يوجد أي تشغيل محفوظ بعد. جرّب مهمة على /agent، ثم اسألني من جديد — الأرقام هنا من التشغيلات الحقيقية فقط.",
      figures: [],
      runs: [],
    };
  }
  const all = steps(runs);
  const failed = all.filter((step) => !step.ok);
  const intent = intentOf(question);

  if (intent === "fail") {
    const byTool = new Map<string, number>();
    for (const step of failed) byTool.set(step.tool, (byTool.get(step.tool) ?? 0) + 1);
    const worst = [...byTool.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      intent,
      answer: failed.length
        ? `من ${all.length} خطوة، ${failed.length} فشلت (${pct(failed.length, all.length)}%). الأكثر فشلاً: ${worst ? `${worst[0]} (${worst[1]} مرة)` : "لا شيء"}. الأسباب مكتوبة تحت كل خطوة ف الـ waterfall.`
        : `Toutes les étapes ont réussi : 0 échec sur ${all.length}. Si le problème est une mauvaise réponse et non un outil, enregistrez le verdict sur /runs et dites-moi « la réponse est fausse ».`,
      figures: [
        { label: "خطوات", value: String(all.length) },
        { label: "فشل", value: String(failed.length) },
        { label: "أكثر أداة فشلت", value: worst ? `${worst[0]} ×${worst[1]}` : "—" },
      ],
      runs: [...new Set(failed.map((step) => step.runId))].slice(0, 6),
    };
  }

  if (intent === "slow") {
    const slowestRun = [...runs].sort((a, b) => b.ms - a.ms)[0]!;
    const slowestStep = [...all].sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0))[0];
    const total = runs.reduce((sum, run) => sum + run.ms, 0);
    return {
      intent,
      answer: `أبطأ تشغيل: ${secs(slowestRun.ms)} («${slowestRun.prompt.slice(0, 60)}»). أبطأ خطوة: ${slowestStep ? `${slowestStep.tool} ${secs(slowestStep.ms ?? 0)}` : "—"}. المعدل: ${secs(total / runs.length)} للتشغيل.`,
      figures: [
        { label: "تشغيلات", value: String(runs.length) },
        { label: "أبطأ تشغيل", value: secs(slowestRun.ms) },
        { label: "أبطأ خطوة", value: slowestStep ? `${slowestStep.tool} · ${secs(slowestStep.ms ?? 0)}` : "—" },
        { label: "المعدل", value: secs(total / runs.length) },
      ],
      runs: [slowestRun.id],
    };
  }

  if (intent === "cost") {
    const perTool = new Map<string, number>();
    let charged = 0;
    for (const step of all) {
      const cost = step.cost ?? 0;
      charged += cost;
      if (cost) perTool.set(step.tool, (perTool.get(step.tool) ?? 0) + cost);
    }
    const top = [...perTool.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    return {
      intent,
      answer: charged
        ? `التشغيلات المحفوظة كلّفت ${charged} نقطة. أغلى أداة: ${top[0] ? `${top[0][0]} (${top[0][1]})` : "—"}. المعدل: ${Math.round(charged / runs.length)} ف التشغيل.`
        : `التشغيلات المحفوظة كلها بأدوات مجانية أو ما تسجلتش التكلفة ف هاد الصفوف — 0 نقطة مسجلة على ${runs.length} تشغيل.`,
      figures: [
        { label: "نقط", value: String(charged) },
        { label: "تشغيلات", value: String(runs.length) },
        ...top.map(([tool, value]) => ({ label: tool, value: String(value) })),
      ],
      runs: [...new Set(all.filter((step) => (step.cost ?? 0) > 0).map((step) => step.runId))].slice(0, 6),
    };
  }

  if (intent === "tools") {
    const byTool = new Map<string, { n: number; ok: number; ms: number }>();
    for (const step of all) {
      const row = byTool.get(step.tool) ?? { n: 0, ok: 0, ms: 0 };
      row.n += 1;
      if (step.ok) row.ok += 1;
      row.ms += step.ms ?? 0;
      byTool.set(step.tool, row);
    }
    const top = [...byTool.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5);
    return {
      intent,
      answer: top.length
        ? `الأدوات الأكثر استعمالاً: ${top.map(([tool, row]) => `${tool} ×${row.n} (${pct(row.ok, row.n)}% نجاح، ${secs(row.ms / row.n)} معدل)`).join(" · ")}.`
        : "ما كاينة حتى أداة ف التشغيلات المحفوظة — هاد التشغيلات كانت جواب بلا أدوات.",
      figures: top.map(([tool, row]) => ({ label: tool, value: `${row.n}× · ${pct(row.ok, row.n)}%` })),
      runs: runs.slice(0, 5).map((run) => run.id),
    };
  }

  if (intent === "verdict") {
    const judged = runs.filter((run) => run.verdict);
    const wrong = judged.filter((run) => run.verdict === "wrong");
    return {
      intent,
      answer: judged.length
        ? `${judged.length} تشغيل تحكم عليه: ${judged.length - wrong.length} صحيح، ${wrong.length} غلط (${pct(wrong.length, judged.length)}%).`
        : `ما تحكم على حتى تشغيل بعد. ف /runs كل تشغيل فيه زر «صحيح» و«غلط» — بلا حكم ما كاينش تعلّم.`,
      figures: [
        { label: "محكوم", value: String(judged.length) },
        { label: "غلط", value: String(wrong.length) },
      ],
      runs: judged.slice(0, 6).map((run) => run.id),
    };
  }

  if (intent === "count") {
    const now = Date.now();
    const day = runs.filter((run) => now - new Date(run.created_at).getTime() < 86_400_000);
    const week = runs.filter((run) => now - new Date(run.created_at).getTime() < 7 * 86_400_000);
    return {
      intent,
      answer: `${runs.length} تشغيل محفوظ: ${day.length} ف 24 ساعة الأخيرة، ${week.length} ف هاد الأسبوع. ${all.length} خطوة بمعدل ${(all.length / runs.length).toFixed(1)} لكل تشغيل.`,
      figures: [
        { label: "الكل", value: String(runs.length) },
        { label: "24 ساعة", value: String(day.length) },
        { label: "أسبوع", value: String(week.length) },
        { label: "خطوات", value: String(all.length) },
      ],
      runs: day.slice(0, 5).map((run) => run.id),
    };
  }

  return {
    intent: "unknown",
    answer:
      "Je n’ai pas compris la question. Je sais répondre à : « qu’est-ce qui a échoué ? » · « qu’est-ce qui est lent ? » · « combien ça a coûté ? » · « quels outils sont utilisés ? » · « combien d’exécutions ? » · « combien de mauvaises réponses ? ». Tous les chiffres viennent des exécutions enregistrées, sans deviner.",
    /* no figures here on purpose: a box that prints "2 runs · 4 steps" under "I did not understand"
       looks like it answered something. The totals are one question away. */
    figures: [],
    runs: [],
  };
}
