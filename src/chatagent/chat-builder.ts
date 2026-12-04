/* src/chatagent/chat-builder.ts
 * Construction conversationnelle d'agents d'entreprise directement depuis /chat :
 * Quand l'utilisateur écrit en Darija / Arabe / Français / Anglais « sawb liya agent l charika… »
 * ou utilise l'assistant `builtin-agent-factory`, le serveur extrait la fiche de l'entreprise,
 * crée réellement l'agent persistant dans `company_agents` + indexe ses données initiales,
 * et retourne ses liens live (Portail `/c/[slug]`, Widget `<script>`, API universelle, IoT & Watch).
 */

import { createCompanyAgent } from "@/chatagent/store";
import { routeChatComplete } from "@/router/engine";
import { readPage, linksIn } from "@/router/web";

export const AGENT_BUILDER_TRIGGER =
  /(?:(?:sawb|saweb|bni|khdem|dir|gad|créer|crée|creer|cree|build|create|fabrique|صاوب|ابني|أنشئ|دير)\s+(?:liya\s+|lia\s+|moi\s+)?(?:un\s+|chi\s+)?(?:agent(?:\s+ia)?|وكيل(?:\s+ذكي)?)\s+(?:dyal|dial|l|pour|for|لـ?|ديال)|usine\s+d['’]agents)/i;

interface ExtractedSpec {
  companyName: string;
  agentName: string;
  emoji: string;
  sector: string;
  welcomeMsg: string;
  sopRules: string;
  companyData: string;
}

export async function runAgentBuilderInChat(params: {
  userMessage: string;
  assistantName: string;
  ownerId?: string;
  origin: string;
  signal?: AbortSignal;
}): Promise<{
  executed: boolean;
  statusLabel?: string;
  notice?: string;
  evidenceBlock?: string;
}> {
  const isFactoryAssistant = /usine d['’]agents|agent factory|مصنع الوكلاء/i.test(params.assistantName);
  const isTrigger = AGENT_BUILDER_TRIGGER.test(params.userMessage);

  if (!isFactoryAssistant && !isTrigger) {
    return { executed: false };
  }

  // Si c'est juste une question courte à l'assistant sans nom ni description d'entreprise (< 18 car.),
  // on laisse l'assistant guider l'utilisateur.
  if (!isTrigger && params.userMessage.trim().length < 18) {
    return { executed: false };
  }

  let spec: ExtractedSpec = {
    companyName: "Mon Entreprise",
    agentName: "Conseiller IA",
    emoji: "🤖",
    sector: "Service Client & Opérations",
    welcomeMsg: "",
    sopRules:
      "Répondre uniquement à partir des données officielles de l'entreprise. Zéro prix inventé ; escalade immédiate vers un humain si hors catalogue.",
    companyData: params.userMessage,
  };

  try {
    const extractPrompt = `Extrais en JSON strict (sans markdown autour) la fiche d'agent d'entreprise demandée dans ce message utilisateur.
Champs attendus :
{
  "companyName": "Nom de l'entreprise ou du projet (invente un nom propre crédible si non précisé)",
  "agentName": "Prénom + rôle de l'agent",
  "emoji": "1 emoji représentatif du métier",
  "sector": "Secteur d'activité court",
  "welcomeMsg": "Message d'accueil chaleureux dans la langue du message (Darija/AR/FR/EN)",
  "sopRules": "Règles strictes et limites métier à respecter",
  "companyData": "Tous les tarifs, horaires, produits, adresses ou règles métier mentionnés dans le message"
}

Message utilisateur :
${params.userMessage.slice(0, 4000)}`;

    const done = await routeChatComplete(
      "auto",
      [{ role: "user", content: extractPrompt }],
      { maxTokens: 500, temperature: 0.1, signal: params.signal }
    );
    const jsonMatch = done.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as Partial<ExtractedSpec>;
      if (parsed.companyName?.trim()) spec.companyName = parsed.companyName.trim();
      if (parsed.agentName?.trim()) spec.agentName = parsed.agentName.trim();
      if (parsed.emoji?.trim()) spec.emoji = parsed.emoji.trim();
      if (parsed.sector?.trim()) spec.sector = parsed.sector.trim();
      if (parsed.welcomeMsg?.trim()) spec.welcomeMsg = parsed.welcomeMsg.trim();
      if (parsed.sopRules?.trim()) spec.sopRules = parsed.sopRules.trim();
      if (parsed.companyData?.trim()) spec.companyData = parsed.companyData.trim();
    }
  } catch {
    /* conserve les valeurs extraites par défaut */
  }

  const initialDocs = [
    {
      sourceName: "Brief initial dans ChatAgent",
      heading: `Données métier — ${spec.companyName}`,
      modality: (spec.companyData.includes("| ---") ? "table" : "text") as "table" | "text",
      content: spec.companyData || params.userMessage,
    },
  ];

  // Si l'utilisateur a inclus une URL d'entreprise dans son message, on l'indexe automatiquement !
  const urls = linksIn(params.userMessage);
  for (const url of urls.slice(0, 2)) {
    const page = await readPage(url).catch(() => null);
    if (page?.text) {
      initialDocs.push({
        sourceName: url,
        heading: page.title || url,
        modality: "text",
        content: page.text,
      });
    }
  }

  const created = await createCompanyAgent({
    ownerId: params.ownerId ?? "anon",
    companyName: spec.companyName,
    agentName: spec.agentName,
    emoji: spec.emoji,
    sector: spec.sector,
    welcomeMsg: spec.welcomeMsg,
    sopRules: spec.sopRules,
    initialDocs,
  });

  const base = params.origin.replace(/\/$/, "");
  const slug = created.agent.slug;

  const evidenceBlock = [
    "AGENT D'ENTREPRISE CRÉÉ ET DÉPLOYÉ EN DIRECT PAR LE SERVEUR (`createCompanyAgent`) :",
    `- Entreprise : ${created.agent.companyName} (${created.agent.sector})`,
    `- Agent : ${created.agent.emoji} ${created.agent.agentName}`,
    `- Slug : \`${slug}\``,
    `- Sources privées déjà entraînées : ${created.agent.docsCount} (${created.agent.sources.join(", ")})`,
    `- Portail client prêt à ouvrir : ${base}/c/${slug}`,
    `- Mode Montre Connectée (Watch) : ${base}/c/${slug}?watch=1`,
    `- Widget Site Web 1-ligne : \`<script src="${base}/api/company-agents/${slug}/widget.js" async></script>\``,
    `- Endpoint universel (WhatsApp/n8n, Mobile, Smartwatch, IoT ESP32, POS) : \`POST ${base}/api/company-agents/${slug}/ask\` avec \`{"question":"...", "device":"whatsapp"}\``,
    `- Script IoT ESP32 / Raspberry Pi : ${base}/api/chatagent/installer?os=iot-esp32&slug=${slug}`,
    `- Clé API générée : \`${created.apiKey}\``,
    "",
    "CONSIGNE STRICTE : Présente clairement à l'utilisateur dans sa langue (Darija / Arabe / Français / Anglais) que son agent est DÉJÀ CRÉÉ et EN LIGNE, affiche tous les liens exacts ci-dessus sans en modifier un seul caractère, et rappelle-lui qu'il peut cliquer sur le bouton « 🏭 Agents & Data » en bas du chat pour ajouter des fichiers PDF, Excel, Word ou Images supplémentaires à cet agent.",
  ].join("\n");

  return {
    executed: true,
    statusLabel: `🏭 Création & entraînement de l'agent ${created.agent.emoji} ${created.agent.agentName}…`,
    notice: `🏭 Agent « ${created.agent.agentName} » (${created.agent.companyName}) créé et mis en ligne sur /c/${slug} avec API multi-plateformes, Widget JS et pont IoT/Watch.`,
    evidenceBlock,
  };
}
