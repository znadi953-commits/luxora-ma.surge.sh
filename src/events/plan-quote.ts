import { getTool } from "@/agent/tools";
import { runAtelier } from "@/atelier/run";
import { webSources } from "@/atelier/research";
import type { Brief, Kind } from "@/atelier/types";
import type { ServiceId } from "@/services/catalog";
import { MANIFESTS } from "@/services/manifest-data";

import { claim, emit, finish } from "./bus";

/* « Un devis arrive » → le studio prépare la recherche avant d'avoir répondu.
 *
 * C'est le déclencheur événementiel de l'article, appliqué à la seule chose que ce studio fait tous
 * les jours : une demande d'un client. Le geste automatique ne produit rien de payant — il lance le
 * **plan** de l'atelier (recherche publique, tri arithmétique, une idée, des missions). Zéro modèle,
 * zéro jeton, zéro outil appelé. Ce qui est gagné, c'est l'heure que quelqu'un aurait passée à
 * chercher avant de répondre.
 *
 * Trois garde-fous, parce qu'un déclencheur qui part tout seul est un déclencheur qui part deux fois :
 *   1. l'identifiant de l'événement est `quote.received:<référence>` — la référence est unique, donc
 *      le même devis ne peut pas produire deux plans ;
 *   2. le budget de temps est dur : au-delà, l'événement reste dû et se rejoue, il ne bloque pas la
 *      réponse au client ;
 *   3. un échec ne fait jamais échouer le formulaire : le client a sa référence quoi qu'il arrive.
 */

/** the deliverables a quote asks for, read from the offer's own manifest — never guessed */
export function kindsForService(service: ServiceId): Kind[] {
  return MANIFESTS[service]?.kinds ?? [];
}

/** the brief the atelier receives, built from what the client actually wrote */
export function briefForQuote(input: { service: ServiceId; need: string; lang: Brief["lang"] }): Brief {
  const kinds = kindsForService(input.service);
  return {
    topic: input.need.trim().slice(0, 300),
    goal: `préparer la réponse à une demande d'offre « ${input.service} »`,
    lang: input.lang,
    /* no deliverable kind behind the offer (audit, formation) → the plan is written, nothing runs */
    kinds: kinds.length ? kinds : ["plan"],
    minutes: 10,
  };
}

export type PreparedPlan = {
  ready: boolean;
  why?: string;
  /** what the studio can read before answering */
  report?: string;
  picked?: { title: string; score: number } | null;
  missions?: { id: string; tool: string; state: string }[];
  sources?: number;
};

/** runs one quote's plan, with a hard time budget, and writes the result on the event row */
export async function prepareQuoteEvent(input: {
  ref: string;
  service: ServiceId;
  need: string;
  lang: Brief["lang"];
  budgetMs?: number;
}): Promise<PreparedPlan> {
  const id = `quote.received:${input.ref}`;
  await emit(id, "quote.received", {
    ref: input.ref,
    service: input.service,
    /* the client's sentence is kept, but trimmed: the event table is not a copy of the CRM */
    need: input.need.slice(0, 300),
    lang: input.lang,
  });

  const event = await claim("quote.received");
  if (!event) return { ready: false, why: "aucun événement dû : la file est vide ou la base n'est pas connectée" };
  if (event.id !== id) {
    /* another quote was first in line: ours stays pending, and that is the backpressure working */
    await finish(event.id, "failed", null, "pris par un autre appel — remis en file");
    return { ready: false, why: `la file a servi ${event.id} d'abord : ${id} repart au prochain passage` };
  }

  const brief = briefForQuote(input);
  const budget = input.budgetMs ?? 4_000;

  try {
    const plan = await Promise.race([
      runAtelier(brief, {
        search: (query, language) => webSources(query, language),
        /* plan mode never calls a tool — and if it ever did, this is what it would get instead of
           an invented success */
        call: async () => ({ ok: false, summary: "mode plan : aucun outil n'est appelé" }),
        now: () => Date.now(),
      }, { execute: false }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`budget de ${budget} ms dépassé`)), budget)),
    ]);

    const prepared: PreparedPlan = {
      ready: true,
      report: plan.report,
      picked: plan.picked ? { title: plan.picked.title, score: plan.picked.score } : null,
      missions: plan.missions.map((mission) => ({
        id: mission.id,
        tool: mission.tool || "brief remis à l'agent",
        state: mission.state,
      })),
      sources: plan.scored.length,
    };
    await finish(event.id, "done", prepared as unknown as Record<string, unknown>, `${prepared.sources} source(s), ${prepared.missions?.length ?? 0} mission(s)`);
    return prepared;
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 200) : "erreur inconnue";
    await finish(event.id, "failed", null, message);
    return { ready: false, why: message };
  }
}

/** true when the tool really exists — the trigger must never name one that does not */
export function toolExists(name: string): boolean {
  return Boolean(getTool(name));
}
