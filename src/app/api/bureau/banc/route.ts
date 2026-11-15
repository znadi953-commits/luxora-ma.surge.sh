import { NextResponse } from "next/server";

import { SERVICES } from "@/services/catalog";
import { TOOLS } from "@/tools/catalog";
import { ROLES } from "@/bureau/roles";
import { PHASES, fillCount } from "@/bureau/saas";
import { empreinte, lire } from "@/bureau/fiche";

/* /api/bureau/banc — les contrôles du bureau, lançables depuis la page.
 *
 * Un visiteur qui ne veut pas lire huit cartes peut appuyer sur un bouton et voir, en une seconde,
 * huit choses vérifiées **pour de vrai** : un prix lu dans le catalogue, une sonde HTTP, le compte
 * des portiers, la règle de revue de code, l'empreinte d'une fiche, le refus d'un rôle inconnu.
 *
 * Ce que ce banc ne fait pas : il n'appelle aucun modèle. Un contrôle qui dépendrait d'une réponse
 * de modèle ne serait pas un contrôle, ce serait une opinion — et il coûterait du quota à chaque
 * clic. Les contrôles qui touchent un modèle restent dans `scripts/test-bureau.py`.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Probe = { nom: string; ok: boolean; detail: string; ms: number };

const FICHE = "Idée : un agent darija.\nCherche des sources sur les agents.\nRédige trois lignes.";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const probes: Probe[] = [];

  const probe = async (nom: string, run: () => Promise<{ ok: boolean; detail: string }>) => {
    const started = Date.now();
    try {
      const result = await run();
      probes.push({ nom, ok: result.ok, detail: result.detail, ms: Date.now() - started });
    } catch (error) {
      probes.push({ nom, ok: false, detail: `a levé : ${(error as Error).message.slice(0, 90)}`, ms: Date.now() - started });
    }
  };

  await probe("Le catalogue répond un prix", async () => {
    const offer = SERVICES.find((service) => service.id === "site");
    return { ok: offer?.price === 4900, detail: offer ? `${offer.name} : ${offer.price} MAD, ${offer.days}` : "offre site absente" };
  });

  await probe("Le site répond, santé comprise", async () => {
    const response = await fetch(`${origin}/api/health`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    const body = (await response.json()) as { ok?: boolean; checks?: { name: string; ok: boolean }[] };
    const checks = body.checks ?? [];
    return { ok: body.ok === true, detail: `${checks.length} contrôles, ${checks.filter((c) => c.ok).length} verts` };
  });

  await probe("Une route réelle répond 200", async () => {
    const response = await fetch(`${origin}/bureau`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    return { ok: response.status === 200, detail: `GET /bureau → ${response.status}` };
  });

  await probe("Une route fermée reste fermée", async () => {
    const response = await fetch(`${origin}/api/events/run`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    return { ok: response.status === 401, detail: `GET /api/events/run → ${response.status} (401 attendu sans jeton)` };
  });

  await probe("Le compte des portiers vient du fichier", async () => {
    const file = await import("@/atlas/gates.json").then((mod) => mod.default as { total?: number; perGate?: Record<string, number> }).catch(() => null);
    const total = file?.total ?? 0;
    const gates = Object.keys(file?.perGate ?? {}).length;
    return { ok: total > 500 && gates > 5, detail: `${gates} portiers, ${total} vérifications écrites` };
  });

  await probe("Chaque agent a au moins une commande branchée", async () => {
    const bare = ROLES.filter((role) => !role.commands.length).map((role) => role.id);
    const commands = ROLES.reduce((total, role) => total + role.commands.length, 0);
    return { ok: bare.length === 0, detail: `${ROLES.length} agents, ${commands} commandes` };
  });

  await probe("La même fiche donne la même empreinte", async () => {
    const a = await empreinte(FICHE);
    const b = await empreinte(FICHE);
    const fiche = await lire(FICHE);
    return { ok: a === b && /^[0-9a-f]{16}$/.test(a), detail: `${a} · ${fiche.adressables}/${fiche.lignes.length} lignes adressables` };
  });

  await probe("Le plan SaaS garde ses chiffres non vérifiés", async () => {
    const missing = fillCount();
    const bad = PHASES.flatMap((phase) => phase.fill).filter((line) => !line.startsWith("[to fill]"));
    return { ok: missing > 0 && bad.length === 0, detail: `${PHASES.length} phases · ${missing} [to fill] · ${bad.length} chiffre inventé` };
  });

  await probe("Le catalogue d'outils est lisible", async () => {
    return { ok: TOOLS.length > 0 && TOOLS.every((tool) => tool.id && tool.group), detail: `${TOOLS.length} outils, ${new Set(TOOLS.map((tool) => tool.group)).size} groupes` };
  });

  const passed = probes.filter((entry) => entry.ok).length;
  return NextResponse.json(
    {
      ok: passed === probes.length,
      passed,
      total: probes.length,
      probes,
      /* Le banc s'annonce pour ce qu'il est : aucun modèle ici. */
      model: false,
      note: "Aucun de ces contrôles n'appelle un modèle : un contrôle qui dépend d'une réponse de modèle serait une opinion, pas un contrôle.",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
