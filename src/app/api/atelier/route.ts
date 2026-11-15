import { NextResponse } from "next/server";

import { getTool } from "@/agent/tools";
import { userFromRequest } from "@/auth/current";
import { jsonError } from "@/auth/respond";
import { chargeRequest } from "@/billing/charge";
import type { Feature } from "@/billing/catalog";
import { getLang } from "@/i18n/server";

import { courseStorable, loadCourse, remaining, saveCourse } from "@/atelier/checkpoint";
import { receiptFor, receiptMarkdown } from "@/atelier/receipt";
import { runAtelier, type Ports, type ToolReply } from "@/atelier/run";
import { webSources } from "@/atelier/research";
import { KINDS, type AtelierRun, type Brief, type Kind } from "@/atelier/types";

/* /api/atelier — le workflow en une requête.
 *
 * Deux modes, et la différence est une question d'argent, pas de goût :
 *
 *   plan (défaut)  recherche + tri + choix + missions. Aucun modèle, aucune clé, aucune facture :
 *                  les sources viennent du fil d'actualité public et de Wikipédia, le tri est de
 *                  l'arithmétique. Un visiteur non connecté y a droit, avec une limite par adresse.
 *
 *   execute        les missions d'outil sont lancées pour de vrai (image, vidéo, site, squelette,
 *                  code). Chaque outil facture ses jetons : il faut un compte, et on débite avant
 *                  de lancer, une fois, au prix annoncé par les outils eux-mêmes.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/* une limite par adresse pour le mode gratuit : dix plans par heure, pas plus */
const PLANS = new Map<string, { count: number; reset: number }>();
const PLAN_LIMIT = 10;
const PLAN_WINDOW = 60 * 60 * 1000;

function planAllowed(ip: string): boolean {
  const now = Date.now();
  const entry = PLANS.get(ip);
  if (!entry || entry.reset < now) {
    PLANS.set(ip, { count: 1, reset: now + PLAN_WINDOW });
    if (PLANS.size > 5_000) for (const [key, value] of PLANS) if (value.reset < now) PLANS.delete(key);
    return true;
  }
  if (entry.count >= PLAN_LIMIT) return false;
  entry.count += 1;
  return true;
}

function address(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return (forwarded.split(",")[0] || request.headers.get("x-real-ip") || "local").trim();
}

function asBrief(body: unknown, lang: Brief["lang"]): Brief | null {
  const data = (body ?? {}) as Record<string, unknown>;
  const topic = typeof data.topic === "string" ? data.topic.trim().slice(0, 300) : "";
  if (topic.length < 3) return null;
  const goal = typeof data.goal === "string" ? data.goal.trim().slice(0, 400) : "";
  const asked = Array.isArray(data.kinds) ? data.kinds.filter((kind): kind is Kind => KINDS.includes(kind as Kind)) : [];
  const kinds = asked.length ? asked.slice(0, 6) : (["text", "site"] as Kind[]);
  const minutes = Number(data.minutes);
  return {
    topic,
    goal: goal || undefined,
    lang,
    kinds,
    minutes: Number.isFinite(minutes) ? Math.min(30, Math.max(1, Math.round(minutes))) : 5,
  };
}

export async function POST(request: Request) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return jsonError("Corps JSON attendu : { topic, goal?, kinds?, minutes?, execute?, confirm?, resume?, code? }");
  }
  const data = (body ?? {}) as Record<string, unknown>;
  const lang = await getLang();
  const asked = asBrief(body, lang);
  const execute = data.execute === true;
  const resumeId = typeof data.resume === "string" ? data.resume.trim().slice(0, 80) : "";
  const code = typeof data.code === "string" ? data.code.slice(0, 8_000) : undefined;
  const origin = new URL(request.url).origin;

  const ports: Ports = {
    search: (query, language) => webSources(query, language),
    call: async (tool, args): Promise<ToolReply> => {
      const found = getTool(tool);
      if (!found) return { ok: false, summary: `outil inconnu : ${tool}` };
      const result = await found.run(args, {
        origin,
        images: [],
        secondsLeft: () => (request.signal ? 240 : 240),
      });
      return { ok: result.ok, summary: result.summary, artifact: result.artifact };
    },
    now: () => Date.now(),
  };

  /* ── mode plan : gratuit, donc à portée d'un visiteur sans compte ─────── */
  if (!execute && !resumeId) {
    if (!asked) return jsonError("Le sujet est trop court : donnez au moins trois caractères.");
    if (!planAllowed(address(request))) {
      return NextResponse.json(
        { error: `Dix plans par heure et par adresse. Réessayez dans un moment.` },
        { status: 429 },
      );
    }
    const run = await runAtelier(asked, ports, { execute: false, code });
    run.receipt = receiptMarkdown(run).join("\n");
    return NextResponse.json({
      mode: "plan",
      run,
      estimate: estimateOf(run),
      receipt: receiptFor(run),
    });
  }

  /* ── mode exécuter : un compte, et le prix annoncé avant de lancer ────── */
  const user = await userFromRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "L'exécution lance des outils qui coûtent des jetons : connectez-vous d'abord." },
      { status: 401 },
    );
  }

  /* ── reprise : on relit la course sur disque, jamais recalculée ───────── */
  let previous: AtelierRun | null = null;
  if (resumeId) {
    const stored = await loadCourse(resumeId, user.id);
    if (!stored) {
      return NextResponse.json(
        { error: `Course « ${resumeId} » introuvable pour ce compte — identifiant inconnu, expiré, ou appartenant à quelqu'un d'autre.` },
        { status: 404 },
      );
    }
    previous = stored.run;
    if (!remaining(previous).length) {
      return NextResponse.json({
        mode: "execute",
        run: previous,
        finished: true,
        message: "Cette course est déjà terminée : toutes ses missions ont une issue. Rien n'a été relancé, rien n'a été facturé.",
        receipt: receiptFor(previous),
      });
    }
  }

  const brief = asked ?? previous?.brief ?? null;
  if (!brief) return jsonError("Le sujet est trop court : donnez au moins trois caractères.");

  /* a resume never re-runs the research: the stored run already has its sources, its idea and its
     missions, and recomputing them would change the brief's price mid-course. */
  const planned = previous ?? (await runAtelier(brief, ports, { execute: false, code }));
  planned.receipt = receiptMarkdown(planned).join("\n");
  const waiting = previous ? remaining(planned) : planned.missions;
  const price = estimateOf({ ...planned, missions: waiting });
  if (!planned.missions.some((mission) => mission.mode === "tool")) {
    return NextResponse.json({ mode: "plan", run: planned, estimate: price });
  }

  /* Human-in-the-loop, the pause the article says frameworks forget to build: the first call with
   * `execute: true` does NOT spend. It returns the forecast and waits for a second call carrying
   * `confirm: true`. The person sees the price of every mission before a token leaves the account. */
  if (data.confirm !== true) {
    return NextResponse.json({
      mode: "plan",
      needsConfirmation: true,
      run: planned,
      estimate: price,
      receipt: receiptFor(planned),
      resuming: previous ? { id: previous.id, waiting: waiting.map((mission) => mission.id) } : null,
      message: previous
        ? `Reprise de ${previous.id} : ${waiting.length} mission(s) restante(s), ${price.seconds} s, ${price.tokens || "aucun jeton"}. Renvoyez avec "confirm": true — le déjà-livré n'est ni relancé ni refacturé.`
        : `Ce brief lance ${price.parts.length} appel(s) d'outil, ${price.seconds} s annoncées, ${price.tokens || "aucun jeton"}. Renvoyez la même requête avec "confirm": true pour lancer.`,
    });
  }

  /* Budget enforcement: the brief's own minute budget is a hard ceiling on the forecast, not a wish. */
  if (price.seconds > brief.minutes * 60) {
    return NextResponse.json(
      {
        error: `Ce brief coûte ${price.seconds} s d'outils et vous avez accepté ${brief.minutes} min (${brief.minutes * 60} s). Augmentez « minutes » ou retirez un livrable.`,
        estimate: price,
        needsConfirmation: true,
      },
      { status: 422 },
    );
  }

  /* only what is still waiting is charged — the already-delivered missions are not billed twice */
  const charge = await chargeRequest(request, price.parts, "atelier");
  if (charge instanceof Response) return charge;

  const spent = (previous ? (await loadCourse(previous.id, user.id))?.charged ?? 0 : 0) + charge.amount;

  /* the checkpoint: after every mission the whole course is written back, so a function killed by
   * maxDuration leaves a course that a second call can pick up where it stopped. */
  let checkpointed = false;
  const run = await runAtelier(brief, ports, {
    execute: true,
    code,
    deadline: () => Date.now() + 240_000,
    resumeFrom: previous ?? undefined,
    checkpoint: async (state) => {
      checkpointed =
        (await saveCourse({ id: state.id, owner: user.id, run: state, charged: spent, done: false })) || checkpointed;
    },
  });

  const left = remaining(run);
  await saveCourse({ id: run.id, owner: user.id, run, charged: spent, done: !left.length });

  /* the real debit, printed on the receipt: what the account actually paid, not what we forecast.
     `charge.amount` is the number the billing layer took, and it is the number the client reads. */
  const chargedLine =
    charge.amount > 0
      ? `${charge.amount} jeton(s)${charge.balance === null ? " (compte admin)" : ` — solde restant : ${charge.balance}`}`
      : "aucun (rien n'a été facturé)";
  const resumeLine = left.length
    ? `\n\n**Reprise** : ${left.length} mission(s) n'ont pas eu le temps de tourner (${left.map((mission) => mission.id).join(", ")}). Rien n'est perdu : renvoyez \`{"execute": true, "confirm": true, "resume": "${run.id}"}\` — le déjà-livré n'est ni relancé ni refacturé.`
    : "";
  run.report = `${run.report}

**Débit réel de cette course : ${chargedLine}.**${resumeLine}`;
  run.receipt = receiptMarkdown(run, chargedLine).join("\n");

  return NextResponse.json({
    mode: "execute",
    run,
    estimate: price,
    charged: charge,
    receipt: receiptFor(run, chargedLine),
    resumable: left.length ? { id: run.id, waiting: left.map((mission) => mission.id) } : null,
    checkpointed: checkpointed || courseStorable(),
  });
}

/** what the missions will bill, read from each tool's own cost() */
function estimateOf(run: Awaited<ReturnType<typeof runAtelier>>): {
  seconds: number;
  parts: { feature: Feature; units?: number }[];
  tokens: string;
} {
  const parts: { feature: Feature; units?: number }[] = [];
  let seconds = 0;
  for (const mission of run.missions) {
    seconds += mission.needs;
    const tool = mission.tool ? getTool(mission.tool) : undefined;
    if (!tool) continue;
    for (const part of tool.cost(mission.args)) parts.push(part);
  }
  /* one line per feature, so the page can print the price the way the tool stated it */
  const merged = new Map<string, { feature: Feature; units?: number; count: number }>();
  for (const part of parts) {
    const key = `${part.feature}:${part.units ?? 1}`;
    const seen = merged.get(key);
    if (seen) seen.count += 1;
    else merged.set(key, { ...part, count: 1 });
  }
  const tokens = [...merged.values()].map((part) => `${part.count}× ${part.feature}`).join(" · ");
  return { seconds, parts, tokens };
}
