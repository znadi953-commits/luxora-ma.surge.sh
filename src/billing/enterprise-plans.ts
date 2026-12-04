import type { Pricing } from "./catalog";
import { catalogItem } from "./core";

export type EnterprisePlan = {
  id: string;
  name: string;
  badge?: string;
  popular?: boolean;
  monthlyMad: number;
  monthlyUsd: number;
  monthlyEur: number;
  tokensPerMonth: number;
  agentsLimit: string;
  descriptionFr: string;
  descriptionDarija: string;
  features: string[];
};

export const ENTERPRISE_PLANS: EnterprisePlan[] = [
  {
    id: "starter",
    name: "Starter",
    badge: "PME & Indépendants",
    monthlyMad: 99,
    monthlyUsd: 10,
    monthlyEur: 9.5,
    tokensPerMonth: 50_000,
    agentsLimit: "1 Agent Entreprise (/c/slug)",
    descriptionFr: "Accès complet au chat Zin + 1 agent IA entraîné sur vos documents.",
    descriptionDarija: "ولوج كامل للشات + وكيل ذكي واحد مدرب على وثائق شركتك.",
    features: [
      "50 000 jetons IA renouvelés chaque mois",
      "ChatAgent Darija / Français / Arabe / Anglais + Voix",
      "1 Agent Entreprise dédié (/c/votre-societe + Widget JS)",
      "Conformité CNDP Loi 09-08 & AI Act Art. 50",
      "Support par e-mail",
    ],
  },
  {
    id: "atelier",
    name: "Atelier Pro",
    badge: "Le plus choisi",
    popular: true,
    monthlyMad: 199,
    monthlyUsd: 20,
    monthlyEur: 19,
    tokensPerMonth: 200_000,
    agentsLimit: "5 Agents Entreprise + RAG",
    descriptionFr: "Pour boutiques, cabinets et PME : RAG multimodal sur PDF/Excel/Word + alertes WhatsApp/Telegram.",
    descriptionDarija: "مثالي للشركات والمتاجر: تدريب على PDF و Excel وتنبيهات WhatsApp/Telegram.",
    features: [
      "200 000 jetons IA chaque mois",
      "Jusqu'à 5 Agents IA isolés (Ventes, Support, RH…)",
      "RAG-Anything 5 étapes (PDF, Word, Excel, PPTX, Images, URL)",
      "Escalade conseiller humain WhatsApp + alertes Telegram",
      "Application ChatAgent PC (Rust Tauri), Mobile & Watch",
    ],
  },
  {
    id: "studio",
    name: "Studio Business",
    badge: "Agences & Équipes",
    monthlyMad: 299,
    monthlyUsd: 30,
    monthlyEur: 28,
    tokensPerMonth: 600_000,
    agentsLimit: "Agents illimités + HyperStack",
    descriptionFr: "Puissance maximale : LangGraph auto-correctif, Vision-to-Action, API CORS et file prioritaire.",
    descriptionDarija: "أقصى قوة للوكالات والفرق: وكلاء بلا حدود + برمجة ذاتية التصحيح و API.",
    features: [
      "600 000 jetons IA chaque mois",
      "Agents Entreprise illimités + API REST universelle",
      "HyperStack : LangGraph Self-Healing + Vision-to-Action",
      "Routeur Rust/WASM ultra-rapide (< 1 ms) + file prioritaire",
      "Gouvernance Tier-1 (SOP, HITL signé, reçus SHA-256)",
    ],
  },
  {
    id: "enterprise",
    name: "Corporate SLA",
    badge: "Grandes Entreprises",
    monthlyMad: 990,
    monthlyUsd: 99,
    monthlyEur: 92,
    tokensPerMonth: 2_500_000,
    agentsLimit: "Multi-filiales + GPU vLLM",
    descriptionFr: "Déploiement entreprise haute capacité, connecteur vLLM GPU dédié et accompagnement prioritaire.",
    descriptionDarija: "للشركات الكبرى والمؤسسات: سعة عالية، ربط سيرفر GPU خاص ومواكبة مباشرة.",
    features: [
      "2 500 000 jetons IA chaque mois",
      "Connexion directe à votre serveur GPU privé (vLLM Llama/Qwen)",
      "Isolation multi-départements + connecteur IoT / montres",
      "Facturation comptable TVA 20 % Maroc & SLA prioritaire",
      "Support direct WhatsApp & onboarding technique",
    ],
  },
];

export type ComputedOrder = {
  itemId: string;
  name: string;
  kind: "plan" | "pack";
  months: number;
  discountPct: number;
  totalTokens: number;
  htMad: number;
  tvaMad: number;
  totalMad: number;
  totalUsd: number;
  totalEur: number;
};

export function computeOrder(itemId: string, monthsRaw = 1, pricing?: Pricing): ComputedOrder | null {
  const months = [1, 3, 6, 12].includes(Number(monthsRaw)) ? Number(monthsRaw) : 1;
  const discount = months >= 12 ? 0.15 : months >= 6 ? 0.1 : months >= 3 ? 0.05 : 0;

  const ent = ENTERPRISE_PLANS.find((p) => p.id === itemId);
  if (ent) {
    const totalMad = Math.round(ent.monthlyMad * months * (1 - discount) * 100) / 100;
    const htMad = Math.round((totalMad / 1.2) * 100) / 100;
    const tvaMad = Math.round((totalMad - htMad) * 100) / 100;
    const totalUsd = Math.round(ent.monthlyUsd * months * (1 - discount) * 100) / 100;
    const totalEur = Math.round(ent.monthlyEur * months * (1 - discount) * 100) / 100;
    return {
      itemId: ent.id,
      name: `Zin ${ent.name}`,
      kind: "plan",
      months,
      discountPct: Math.round(discount * 100),
      totalTokens: ent.tokensPerMonth * months,
      htMad,
      tvaMad,
      totalMad,
      totalUsd,
      totalEur,
    };
  }

  if (pricing) {
    const found = catalogItem(pricing, itemId);
    if (found) {
      const m = found.kind === "plan" ? months : 1;
      const disc = found.kind === "plan" ? discount : 0;
      const totalUsd = Math.round(found.item.price * m * (1 - disc) * 100) / 100;
      const totalMad = Math.round(totalUsd * 10 * 100) / 100;
      const totalEur = Math.round(totalUsd * 0.93 * 100) / 100;
      const htMad = Math.round((totalMad / 1.2) * 100) / 100;
      const tvaMad = Math.round((totalMad - htMad) * 100) / 100;
      return {
        itemId: found.item.id,
        name: `Zin ${found.item.name}`,
        kind: found.kind,
        months: m,
        discountPct: Math.round(disc * 100),
        totalTokens: found.item.tokens * m,
        htMad,
        tvaMad,
        totalMad,
        totalUsd,
        totalEur,
      };
    }
  }

  return null;
}
