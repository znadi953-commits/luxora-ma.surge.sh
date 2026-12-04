import { chargeRequest } from "@/billing/charge";
import { skillById, skillInstructions } from "@/router/chat-skills";
import { routeChatComplete, type ChatMessage } from "@/router/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const SYSTEM = "Tu es le studio vidéo IA de Zin / Luxora — tu écris des prompts vidéo horodatés de niveau créateur, prêts à coller dans les modèles génératifs, et le pack de publication qui va avec. Réponds uniquement avec le FORMAT DE SORTIE de la méthode activée — aucun préambule, aucune excuse, aucune conclusion.";

const MODELS: Record<string, string> = {
  kling: "Kling 2.x (multi-shot)",
  veo3: "Veo 3 / Veo 3.1",
  seedance: "Seedance 1.0 pro",
  runway: "Runway Gen-4",
  studio: "Chaîne gratuite du studio (LTX / Wan / CogVideoX — un plan 3-5 s)",
};

const LANGS: Record<string, string> = {
  fr: "français",
  da: "darija marocaine",
  en: "English",
};

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Requête invalide." }, { status: 400 });
  }

  const idea = typeof body.idea === "string" ? body.idea.trim() : "";
  const modelKey = typeof body.model === "string" && body.model in MODELS ? body.model : "kling";
  const langKey = typeof body.language === "string" && body.language in LANGS ? body.language : "fr";
  const rawKeyword = typeof body.keyword === "string" ? body.keyword.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20) : "";

  if (idea.length < 6) {
    return Response.json({ error: "Décris ton idée en une phrase (6 caractères minimum) — ex. : « outfit swap dans le miroir d'un atelier boutique, 4 looks »." }, { status: 400 });
  }

  const title = idea.replace(/\s+/g, " ").slice(0, 80);
  /* Same price as one chat message — the skill does the same job the chat would. */
  const charge = await chargeRequest(request, [{ feature: "chat" }], `Vidéo prompt virale: ${title}`);
  if (charge instanceof Response) return charge;

  const skill = skillById("viral-video-prompt");
  const system = skill ? `${SYSTEM}\n\n${skillInstructions(skill)}` : SYSTEM;
  const brief = [
    `IDÉE : ${idea}`,
    `MODÈLE CIBLE : ${MODELS[modelKey]}`,
    `LANGUE DE RÉPONSE : ${LANGS[langKey]}`,
    `CTA KEYWORD SOUHAITÉ : ${rawKeyword || "choisis le keyword le plus percutant (un seul mot, CAPS)"}`,
    "",
    "Produis le FORMAT DE SORTIE complet. Le bloc de code du prompt horodaté doit contenir le prompt anglais final prêt à coller — pas de commentaires de montage dedans, ceux-ci vont dans la section shot list.",
  ].join("\n");

  const messages: ChatMessage[] = [
    { role: "system", content: system },
    { role: "user", content: brief },
  ];

  try {
    const completion = await routeChatComplete("auto", messages, {
      temperature: 0.75,
      maxTokens: 4500,
      strong: true,
    });
    const pack = completion.content?.trim();
    if (!pack) {
      await charge.refund("Réponse vide");
      return Response.json({ error: "Le modèle n'a pas produit de pack. Réessaie — ton jeton a été remboursé." }, { status: 502 });
    }
    return Response.json(
      {
        ok: true,
        pack,
        provider: completion.provider,
        model: completion.model,
        balance: charge.balance,
      },
      { headers: charge.headers },
    );
  } catch (error) {
    await charge.refund("Génération échouée");
    return Response.json(
      { error: `La génération a échoué : ${error instanceof Error ? error.message : String(error)} — ton jeton a été remboursé.` },
      { status: 502 },
    );
  }
}
