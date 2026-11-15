import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { ROBOT_PROMPT, ROBOT_SKILLS, type RobotSkill } from "@/robot/prompt";

/* Robot Polyvalent — OmniBrain, la chaîne réelle :
   ordre (darija/FR/EN/AR) → LLM (routeChatComplete) → intention JSON →
   VALIDATEUR DÉTERMINISTE ci-dessous (whitelist de skills, limites de comptage,
   confirmation humaine si safety_level = high) → plan numéroté.
   Le LLM ne commande aucun moteur ; l'exécution se fait côté page (simulation)
   ou, chez le client, par l'exécuteur temps réel derrière le même validateur. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const LIMIT = 30;
const WINDOW = 3_600_000;
const seen = new Map<string, { count: number; reset: number }>();

function allow(address: string): boolean {
  const now = Date.now();
  const cell = seen.get(address);
  if (!cell || now > cell.reset) {
    seen.set(address, { count: 1, reset: now + WINDOW });
    return true;
  }
  cell.count += 1;
  return cell.count <= LIMIT;
}

type Intent = {
  goal: string; skill: RobotSkill; color: string; target: string;
  count: number; threshold: number; safety_level: string; clarifying_question: string;
};

function validate(intent: Intent): { ok: boolean; needsConfirmation: boolean; errors: string[]; steps: string[] } {
  const errors: string[] = [];
  if (!ROBOT_SKILLS.includes(intent.skill) || intent.skill === "unknown") {
    errors.push("Skill hors de la liste fermée (pick_place_sort, inspect, monitor_alert, production_run, clean) — ordre refusé par le validateur.");
  }
  if (intent.count < 0 || intent.count > 500) errors.push("Quantité hors limites du profil (0–500) — refusé.");
  if (intent.skill === "production_run" && intent.count === 0) errors.push("Production sans quantité dite — le validateur refuse de deviner un nombre.");
  if (intent.skill === "monitor_alert" && intent.threshold === 0) errors.push("Surveillance sans seuil dit — le validateur refuse de deviner un seuil.");

  const needsConfirmation = intent.safety_level === "high";
  if (needsConfirmation) errors.push("safety_level = high : confirmation humaine requise avant toute exécution (règle OmniBrain).");

  const steps: string[] = [];
  if (!errors.length || needsConfirmation) {
    switch (intent.skill) {
      case "pick_place_sort":
        steps.push(`Scanner la scène (caméra) et localiser les pièces ${intent.color && intent.color !== "any" ? `de couleur ${intent.color}` : "visées"}`,
          "Vérifier les préconditions du skill pick_place (zone libre, pince vide)",
          `Saisir la pièce, la déplacer vers ${intent.target || "la caisse cible"}, la déposer`,
          "Contrôle visuel après dépôt (la pièce est-elle dans la caisse ?)",
          "Journaliser le résultat dans le rapport de tâche");
        break;
      case "inspect":
        steps.push("Positionner la caméra face à la pièce", "Capturer et segmenter la pièce", "Comparer aux défauts connus et noter l'état", "Verdict : OK ou défaut suspect — photo archivée", "Journaliser le verdict");
        break;
      case "monitor_alert":
        steps.push(`Lire le capteur concerné (${intent.target || "température"})`, `Comparer au seuil ${intent.threshold}`, "Si seuil dépassé : alerte immédiate au technicien (WhatsApp/dashboard)", "Continuer la surveillance et journaliser chaque lecture");
        break;
      case "production_run":
        steps.push(`Charger le programme pour ${intent.count} pièces`, "Vérifier les préconditions (matière, zone, sécurité)", "Produire pièce par pièce avec contrôle à chaque étape", `Notifier la fin des ${intent.count} pièces au demandeur`, "Rapport : pièces bonnes, rebuts, arrêts");
        break;
      case "clean":
        steps.push("Délimiter la zone à nettoyer", "Vérifier qu'aucune personne n'est dans la zone", "Nettoyer par passes régulières", "Contrôle visuel final (zone propre ?)", "Journaliser la tâche");
        break;
      default:
        break;
    }
  }
  return { ok: errors.length === 0, needsConfirmation, errors, steps };
}

export async function POST(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!allow(address)) return Response.json({ error: "Trop d'ordres pour le moment — réessayez dans un moment." }, { status: 429 });

  let body: { order?: unknown };
  try {
    body = (await request.json()) as { order?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const order = String(body.order ?? "").slice(0, 2_000).trim();
  if (!order) return Response.json({ error: "Écrivez d'abord un ordre." }, { status: 400 });

  try {
    const done = await routeChatComplete("gemini-3.1-flash-lite", [
      { role: "system", content: ROBOT_PROMPT },
      { role: "user", content: order },
    ] as ChatMessage[], { strong: false, signal: request.signal });

    const match = done.content.match(/\{[\s\S]*\}/);
    if (!match) return Response.json({ error: "Le parseur n'a pas renvoyé d'intention lisible — reformulez l'ordre." }, { status: 502 });
    const parsed = JSON.parse(match[0]) as Partial<Intent>;
    const intent: Intent = {
      goal: String(parsed.goal ?? "").slice(0, 200),
      skill: (ROBOT_SKILLS.includes(parsed.skill as RobotSkill) ? parsed.skill : "unknown") as RobotSkill,
      color: String(parsed.color ?? "").slice(0, 30),
      target: String(parsed.target ?? "").slice(0, 120),
      count: Math.trunc(Number(parsed.count) || 0),
      threshold: Number(parsed.threshold) || 0,
      safety_level: ["low", "medium", "high"].includes(String(parsed.safety_level)) ? String(parsed.safety_level) : "low",
      clarifying_question: String(parsed.clarifying_question ?? "").slice(0, 300),
    };
    const validation = validate(intent);
    return Response.json({ intent, validation, model: done.model });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Le service ne répond pas." }, { status: 502 });
  }
}
