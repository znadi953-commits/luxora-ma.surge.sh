import { NextResponse } from "next/server";

import { getLang } from "@/i18n/server";
import { execute, orchestrate } from "@/bureau/execute";
import { ROLES, roleById, route } from "@/bureau/roles";
import { understand } from "@/bureau/understand";

/* /api/bureau — une fiche, un ordre à un agent, ou un lancement.
 *
 *   { text: "<une idée, un prompt, un plan, du code>" }                → le receveur découpe et exécute
 *   { fiche: "<le même texte>", action: "lancer" }                     → la boucle bornée, étape par étape
 *   { role: "codeur", text: "revue: const x: any = 1" }                → l'agent fait sa commande
 *   { role: "architecte", command: "plan", text: "..." }               → commande explicite, sans routage
 *
 * Deux voies de compréhension, toujours nommées dans la réponse : le modèle du dépôt (`understand.ts`)
 * et les mots-clés (`roles.ts`). Le modèle choisit QUI répond ; les faits viennent des fonctions.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ROLES_LABEL = ROLES.map((role) => role.id).join(", ");

const SEEN = new Map<string, number[]>();
const PER_HOUR = 240;
const WINDOW = 60 * 60 * 1000;

function allowed(ip: string): boolean {
  const now = Date.now();
  const mine = (SEEN.get(ip) ?? []).filter((at) => now - at < WINDOW);
  if (mine.length >= PER_HOUR) return false;
  mine.push(now);
  SEEN.set(ip, mine);
  if (SEEN.size > 4_000) for (const [key, times] of SEEN) if (!times.some((at) => now - at < WINDOW)) SEEN.delete(key);
  return true;
}

/* le chemin « compris par le modèle » est plus cher qu'un mot-clé : il a sa propre limite */
const LLM_SEEN = new Map<string, number[]>();
const LLM_PER_HOUR = 30;

function llmAllowed(ip: string): boolean {
  const now = Date.now();
  const mine = (LLM_SEEN.get(ip) ?? []).filter((at) => now - at < WINDOW);
  if (mine.length >= LLM_PER_HOUR) return false;
  mine.push(now);
  LLM_SEEN.set(ip, mine);
  return true;
}

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps JSON attendu : { role, command?, text? }" }, { status: 400 });
  }

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  if (!allowed(ip)) return NextResponse.json({ error: "Deux cent quarante ordres par heure et par adresse : au-delà, la page s'arrête au lieu de payer une boucle." }, { status: 429 });

  const text = typeof body.text === "string" ? body.text.trim().slice(0, 2_000) : "";
  const lang = await getLang();
  const origin = new URL(request.url).origin;

  /* pas de rôle : c'est le directeur qu'on interroge, et il commence par **comprendre**.
   *
   * La compréhension passe par le modèle du dépôt (`routeChatComplete`, chaîne gratuite) quand
   * l'adresse n'a pas dépassé sa limite, et retombe sur les mots-clés sinon — en le disant, avec
   * `via` et, s'il y a lieu, la raison du repli. Le modèle choisit QUI répond ; les faits viennent
   * toujours des fonctions. */
  if (!body.role) {
    if (text.length < 3) return NextResponse.json({ error: "Une phrase de trois caractères au moins pour que le directeur puisse la router." }, { status: 400 });

    const useModel = body.keywords !== true && llmAllowed(ip);
    const reading = useModel
      ? await understand(text, lang)
      : { role: null, command: null, why: "mots-clés demandés", via: "mots-cles" as const };

    const understanding = {
      via: reading.via,
      why: reading.why,
      role: reading.role,
      command: reading.command,
      offer: reading.offer ?? null,
      provider: "provider" in reading ? reading.provider : undefined,
      model: "model" in reading ? reading.model : undefined,
      ms: "ms" in reading ? reading.ms : undefined,
      fallback: "fallback" in reading ? reading.fallback : useModel ? undefined : `limite de ${LLM_PER_HOUR} compréhensions par heure atteinte pour cette adresse : repli sur les mots-clés`,
    };

    /* le directeur route vers plusieurs rôles — sauf si le modèle a désigné UN rôle précis */
    if (reading.role && reading.role !== "receveur" && reading.command) {
      const result = await execute({ role: reading.role, command: reading.command as never, text, lang, origin, offer: reading.offer ?? null });
      return NextResponse.json({ ...result, understanding, router: reading.via === "llm" ? `modèle ${reading.provider ?? ""}/${reading.model ?? ""}`.trim() : "mots-clés (src/bureau/roles.ts)" });
    }

    const result = await orchestrate({ text, lang, origin });
    return NextResponse.json({ ...result, understanding, router: reading.via === "llm" ? `modèle ${reading.provider ?? ""}/${reading.model ?? ""}`.trim() : "mots-clés (src/bureau/roles.ts)" });
  }

  const role = roleById(String(body.role));
  if (!role) {
    return NextResponse.json({ error: `Rôle inconnu. Les sept : ${ROLES_LABEL}.` }, { status: 400 });
  }

  const explicit = typeof body.command === "string" ? body.command : "";
  if (explicit && !role.commands.some((command) => command.id === explicit)) {
    return NextResponse.json(
      { error: `${role.name} ne fait pas « ${explicit} ». Ce rôle sait : ${role.commands.map((command) => command.id).join(", ")}.` },
      { status: 400 },
    );
  }

  if (role.id === "receveur") {
    if (text.length < 3) return NextResponse.json({ error: "Donnez une fiche au receveur : une idée, un prompt, un plan, du code." }, { status: 400 });
    /* « lancer » : la fiche entière passe dans la boucle ; « fiche » : le receveur la lit et rend le reçu */
    const wanted = explicit || "fiche";
    const result = await execute({ role: "receveur", command: wanted as never, text, lang, origin });
    return NextResponse.json({ ...result, router: "mots-clés (src/bureau/roles.ts)" });
  }

  const command = explicit || route(role, text) || role.commands[0].id;
  const understood = Boolean(explicit) || Boolean(route(role, text));
  const result = await execute({ role: role.id, command: command as never, text, lang, origin });

  return NextResponse.json({
    ...result,
    /* the honest bit: did the router actually recognise the sentence, or did we fall back? */
    routed: understood ? "mots-clés reconnus" : "aucun mot-clé reconnu — commande par défaut, dite à haute voix",
    defaulted: !understood,
    router: "mots-clés (src/bureau/roles.ts)",
  });
}
