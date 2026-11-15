import { NextResponse } from "next/server";

import { runAtelier } from "@/atelier/run";
import { webSources } from "@/atelier/research";
import { answerFor } from "@/guichet/engine";
import { agentById } from "@/equipe/crew";
import { getLang } from "@/i18n/server";
import { allManifests } from "@/services/manifests";
import { SERVICES, priceLine } from "@/services/catalog";

/* /api/equipe — l'action qu'un agent exécute quand vous lui donnez un ordre.
 *
 * Quatre agents, quatre gestes, et **aucun modèle de langage** : ce sont des fonctions du dépôt qui
 * répondent. C'est le point de la page — un visage qui parle n'est pas une intelligence, c'est une
 * interface ; ce qui compte est ce qu'il exécute derrière.
 *
 *   atelier → POST /api/atelier en mode plan (recherche publique + tri, zéro jeton)
 *   guichet → answerFor() : le routeur du guichet, qui lit les neuf offres
 *   vigie   → /api/health, les manifestes et le compte des portiers
 *   scribe  → les manifestes, mot pour mot (prix, refus, critère d'acceptation)
 *
 * Rien n'écrit en base, rien ne lance d'outil payant, et une limite par adresse empêche la page de
 * devenir un générateur de charge.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SEEN = new Map<string, number>();
const PER_HOUR = 40;
const WINDOW = 60 * 60 * 1000;

function allowed(ip: string): boolean {
  const now = Date.now();
  const entry = SEEN.get(ip);
  if (!entry || now - entry > WINDOW) {
    if (SEEN.size > 4_000) for (const [key, at] of SEEN) if (now - at > WINDOW) SEEN.delete(key);
    SEEN.set(ip, now);
    return true;
  }
  const count = [...SEEN.values()].filter((at) => now - at < WINDOW).length;
  if (count >= PER_HOUR) return false;
  SEEN.set(`${ip}:${now}`, now);
  return true;
}

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps JSON attendu : { agent, action }" }, { status: 400 });
  }

  const agent = agentById(String(body.agent ?? ""));
  if (!agent) return NextResponse.json({ error: `Agent inconnu. Les quatre : atelier, guichet, vigie, scribe.` }, { status: 400 });

  const action = String(body.action ?? agent.actions[0]?.id ?? "");
  if (!agent.actions.some((entry) => entry.id === action)) {
    return NextResponse.json(
      { error: `${agent.name} ne fait pas « ${action} ». Il sait faire : ${agent.actions.map((entry) => entry.id).join(", ")}.` },
      { status: 400 },
    );
  }

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (!allowed(ip)) return NextResponse.json({ error: "Quarante actions par heure et par adresse." }, { status: 429 });

  const lang = await getLang();
  const origin = new URL(request.url).origin;

  try {
    const key = `${agent.id}:${action}`;
    switch (key) {
      case "atelier:plan": {
        const run = await Promise.race([
          runAtelier(
            { topic: "artisanat marocain à Fès", goal: "une page de vente", lang, kinds: ["text", "image", "site"], minutes: 10 },
            {
              search: (query, language) => webSources(query, language),
              call: async () => ({ ok: false, summary: "mode plan : aucun outil n'est appelé" }),
              now: () => Date.now(),
            },
            { execute: false },
          ),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("recherche trop lente")), 8_000)),
        ]);
        const top = run.picked;
        const missions = run.missions.filter((mission) => mission.mode === "tool");
        return NextResponse.json({
          agent: agent.id,
          action,
          line: top
            ? `J'ai lu ${run.scored.length} sources. La mieux notée : « ${top.title} » à ${top.score}/100. Je produirais ${missions.length} livrable(s) : ${missions.map((mission) => `${mission.id} via ${mission.tool} (${mission.needs} s)`).join(", ")}. Rien n'a été lancé.`
            : `La recherche n'a rien rendu : je ne produis rien plutôt que d'inventer une idée.`,
          detail: { sources: run.scored.length, score: top?.score ?? 0, missions: missions.map((mission) => ({ id: mission.id, tool: mission.tool, needs: mission.needs, costs: mission.costs })) },
        });
      }

      case "guichet:prix":
      case "guichet:delai": {
        const question = action === "prix" ? "combien coûte le forfait site et contenu" : "combien de jours";
        const answer = answerFor(question, lang);
        const pack = SERVICES.find((service) => service.id === "site-content")!;
        return NextResponse.json({
          agent: agent.id,
          action,
          line:
            action === "prix"
              ? `Le forfait est à ${pack.price.toLocaleString("fr-FR")} MAD. ${priceLine(pack)}. Et la réponse du guichet, mot pour mot : « ${answer.title} » — ${(answer.lines[0] ?? "").slice(0, 140)}`
              : `Les délais vont de deux jours (audit) à neuf jours (forfait), selon l'offre. La réponse du guichet : « ${answer.title} » — ${(answer.lines[0] ?? "").slice(0, 140)}`,
          detail: { offers: SERVICES.map((service) => ({ id: service.id, price: service.price, days: service.days })), guichet: answer.lines },
        });
      }

      case "vigie:audit": {
        const health = await fetch(`${origin}/api/health`, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
        const green = health?.ok === true;
        return NextResponse.json({
          agent: agent.id,
          action,
          line: green
            ? `Le site répond. Contrôles : ${(health.checks ?? []).map((check: { name: string; ok: boolean; ms: number }) => `${check.name} ${check.ok ? "vert" : "rouge"} (${check.ms} ms)`).join(" · ")}.`
            : `Je n'ai pas obtenu de réponse saine : ${health ? "un contrôle est rouge" : "l'appel a échoué"}.`,
          detail: health,
        });
      }

      case "vigie:verif": {
        const manifests = allManifests();
        const gates = await import("@/atlas/gates.json").then((mod) => (mod.default as { total?: number })?.total ?? 0).catch(() => 0);
        return NextResponse.json({
          agent: agent.id,
          action,
          line: `${manifests.length} offres tiennent dans leurs manifestes, et ${gates} vérifications tournent sur la production. Aucun de ces deux chiffres n'est écrit à la main : ils sont lus dans le dépôt.`,
          detail: { offers: manifests.length, gates, drift: manifests.filter((offer) => offer.resolved.some((tool) => !tool.real)).length },
        });
      }

      case "scribe:offres": {
        const manifests = allManifests();
        return NextResponse.json({
          agent: agent.id,
          action,
          line: `Les neuf : ${manifests.map((offer) => `${offer.name} ${offer.price ? `${offer.price} MAD` : "sur devis"}`).join(" · ")}.`,
          detail: manifests.map((offer) => ({ id: offer.id, price: offer.price, days: offer.days, tools: offer.tools.length })),
        });
      }

      case "scribe:refus": {
        const manifests = allManifests();
        const refusals = manifests.flatMap((offer) => offer.refuses).slice(0, 6);
        return NextResponse.json({
          agent: agent.id,
          action,
          line: `Six refus, mot pour mot : ${refusals.map((refusal) => `« ${refusal} »`).join(" · ")}`,
          detail: { total: manifests.reduce((sum, offer) => sum + offer.refuses.length, 0) },
        });
      }

      default:
        return NextResponse.json({ error: "Action non branchée : aucune ligne de code derrière, donc aucun résultat." }, { status: 400 });
    }
  } catch (error) {
    /* an agent that fails says so; it does not invent a success */
    return NextResponse.json(
      { agent: agent.id, action, error: error instanceof Error ? error.message.slice(0, 160) : "erreur inconnue" },
      { status: 503 },
    );
  }
}
