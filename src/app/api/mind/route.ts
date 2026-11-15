import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { currentDeviceId } from "@/gallery";
import { approveRule, listRules, proposeRule, retireRule } from "@/mind/rules";
import { reviewImport } from "@/skills/import";
import { improveSkill, learnSkill, listLearned, retireSkill } from "@/skills/learn";
import { briefing, forget, recall, remember, stats } from "@/mind/store";

/* POST /api/mind { action: "learn" | "recall" | "forget" | "list", … }

   The account's own material, the thing that makes the agent *theirs*: a formation
   pasted in the chat, the rules of their shop, the words their customers use. Free,
   per account, and never shared between accounts. */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const [summary, hits, rules, learned] = await Promise.all([
    stats(user.id),
    recall(user.id, new URL(request.url).searchParams.get("q") ?? "", 8),
    listRules(user.id),
    listLearned(user.id),
  ]);
  return NextResponse.json({ ...summary, notes: hits, rules, learned });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: {
    action?: string;
    title?: string;
    text?: string;
    tags?: string[];
    id?: string;
    q?: string;
    rule?: string;
    steps?: string;
    traps?: string;
    use_when?: string;
    useWhen?: string;
    lesson?: string;
    worked?: boolean;
    dryRun?: boolean;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }

  const action = body.action ?? "learn";
  try {
    if (action === "learn") {
      const text = (body.text ?? "").trim();
      if (text.length < 8) return NextResponse.json({ error: "Paste what the agent should learn (a few lines at least)." }, { status: 400 });
      const deviceId = await currentDeviceId().catch(() => null);
      const result = await remember({ userId: user.id, deviceId, title: body.title ?? "", body: text, source: "chat", tags: body.tags });
      const summary = await stats(user.id);
      return NextResponse.json({
        saved: result.saved.map((note) => ({ id: note.id, title: note.title, chars: note.body.length })),
        skipped: result.skipped,
        count: summary.count,
      });
    }
    if (action === "recall") {
      const hits = await recall(user.id, body.q ?? "", 8);
      return NextResponse.json({ notes: hits, briefing: await briefing(user.id, body.q ?? "", 5) });
    }
    if (action === "forget") {
      return NextResponse.json({ removed: await forget(user.id, body.id) });
    }
    if (action === "list") {
      return NextResponse.json({ ...(await stats(user.id)), rules: await listRules(user.id), learned: await listLearned(user.id) });
    }
    /* the learning loop's own shelf: the procedures the agent wrote down, and the owner's own
       hands on them. The agent's tool writes through the same functions, so nothing here can
       drift from what the chat sees. */
    if (action === "skill-create") {
      const result = await learnSkill({
        userId: user.id,
        title: body.title ?? "",
        useWhen: body.use_when ?? body.useWhen ?? "",
        steps: body.steps ?? body.text ?? "",
        traps: body.traps ?? "",
        tags: body.tags,
        source: "account",
      });
      if (!result.skill) return NextResponse.json({ error: result.why ?? "Not a usable skill." }, { status: 400 });
      return NextResponse.json({ skill: result.skill, existed: result.existed });
    }
    if (action === "skill-improve") {
      const skill = await improveSkill({
        userId: user.id,
        idOrTitle: body.id ?? body.title ?? "",
        lesson: body.lesson ?? body.text ?? "",
        worked: body.worked !== false,
      });
      return skill ? NextResponse.json({ skill }) : NextResponse.json({ error: "No skill matched that." }, { status: 404 });
    }
    if (action === "skill-retire") {
      const target = (body.id ?? body.title ?? "").trim();
      if (!target) return NextResponse.json({ error: "Say which skill to retire (its id or its name)." }, { status: 400 });
      const skill = await retireSkill(user.id, target);
      return skill ? NextResponse.json({ skill }) : NextResponse.json({ error: "No skill matched that." }, { status: 404 });
    }
    if (action === "skill-list") {
      return NextResponse.json({ learned: await listLearned(user.id) });
    }
    /* importing a skill file: `review` reads it and answers with exactly what would be created
       (and what was taken out) without writing anything; `commit` installs, one skill at a time,
       and reports any that were already known. Same two steps as any honest import. */
    if (action === "skill-import-review") {
      const review = reviewImport(body.text ?? "");
      return NextResponse.json({ review, lines: reviewImport(body.text ?? "").skills.map((skill) => skill.title) });
    }
    if (action === "skill-import") {
      const review = reviewImport(body.text ?? "");
      if (review.refused) return NextResponse.json({ error: review.problems.join(" "), review }, { status: 400 });
      if (body.dryRun === true) return NextResponse.json({ review, installed: 0 });
      const installed: { title: string; id: string; existed: boolean }[] = [];
      for (const skill of review.skills.slice(0, 20)) {
        const saved = await learnSkill({
          userId: user.id,
          title: skill.title,
          useWhen: skill.useWhen,
          steps: skill.body,
          tags: [skill.area || "imported", "imported"].filter(Boolean),
          source: "import",
        });
        if (saved.skill) installed.push({ title: saved.skill.title, id: saved.skill.id, existed: saved.existed });
      }
      return NextResponse.json({ installed: installed.filter((row) => !row.existed).length, known: installed.filter((row) => row.existed).length, review });
    }
    /* standing rules: the model may propose, but only this signed-in owner's call makes one
       active — the narrow, validated write, not the agent writing to its own lawbook. */
    if (action === "rule-propose") {
      const result = await proposeRule({ userId: user.id, text: body.text ?? body.rule ?? "", source: "account" });
      if (!result.rule) return NextResponse.json({ error: result.reason ?? "Not a usable rule." }, { status: 400 });
      return NextResponse.json({ rule: result.rule, existed: result.existed });
    }
    if (action === "rule-approve") {
      const rule = await approveRule(user.id, body.id ?? body.text ?? body.rule ?? "");
      return rule ? NextResponse.json({ rule }) : NextResponse.json({ error: "No rule matched that." }, { status: 404 });
    }
    if (action === "rule-retire") {
      /* turning a rule off needs to name it: "retire whatever is newest" is how the wrong rule
         gets retired silently */
      const target = (body.id ?? body.text ?? body.rule ?? "").trim();
      if (!target) return NextResponse.json({ error: "Say which rule to retire (its id or its words)." }, { status: 400 });
      const rule = await retireRule(user.id, target);
      return rule ? NextResponse.json({ rule }) : NextResponse.json({ error: "No rule matched that." }, { status: 404 });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The mind could not be reached." }, { status: 500 });
  }
}
