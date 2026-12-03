import type { TenantSOPManifest } from "@/sop/tenant-manifest";
import type { LuxoraPlanTier } from "@/finops/budget-guard";

export const TIER1_TENANTS: Record<string, TenantSOPManifest> = {
  casa_dental: {
    tenantId: "casa_dental",
    businessName: "Clinique Sourire Casablanca",
    escalationContact: "+212 6 61 00 11 22",
    allowUnlistedDiscounts: false,
    offers: [
      {
        id: "whitening",
        name: "Blanchiment dentaire laser",
        keywords: ["blanchiment", "tbeyyid", "تبييض", "whitening", "laser"],
        priceMad: 1800,
        deliveryDays: 1,
        includes: ["Consultation initiale", "Détartrage complet", "Séance laser 45 min"],
        excludes: ["Traitement des caries", "Gouttière de nuit"],
      },
      {
        id: "detartrage",
        name: "Détartrage & polissage Airflow",
        keywords: ["detartrage", "détartrage", "airflow", "تنظيف", "tnadif"],
        priceMad: 450,
        deliveryDays: 1,
        includes: ["Détartrage ultrason", "Polissage Airflow"],
        excludes: ["Radiographie panoramique"],
      },
    ],
    refuses: [
      "لا نعطي تشخيصاً طبياً نهائياً عبر واتساب بدون فحص سريري",
      "Aucun diagnostic médical définitif ni ordonnance sans consultation au cabinet",
    ],
  },
  maarif_ecom: {
    tenantId: "maarif_ecom",
    businessName: "Maison Argania Maârif",
    escalationContact: "+212 6 62 33 44 55",
    allowUnlistedDiscounts: false,
    offers: [
      {
        id: "coffret_royal",
        name: "Coffret Argan & Safran Taliouine",
        keywords: ["coffret", "argan", "safran", "أركان", "هدية", "pack"],
        priceMad: 590,
        deliveryDays: 2,
        includes: ["Huile cosmétique 100ml", "Safran pur 2g", "Livraison Casablanca & Rabat"],
        excludes: ["Livraison internationale express"],
      },
      {
        id: "serum_figue",
        name: "Sérum Pépins de Figue de Barbarie",
        keywords: ["serum", "sérum", "figue", "barbarie", "هندية", "zite"],
        priceMad: 380,
        deliveryDays: 2,
        includes: ["Flacon compte-gouttes 30ml certifié BIO"],
        excludes: ["Emballage cadeau personnalisé"],
      },
    ],
    refuses: [
      "Pas de remboursement sur les flacons déjà ouverts",
      "لا نقبل استرجاع القنينات المفتوحة بعد التسليم",
    ],
  },
  luxora_agency: {
    tenantId: "luxora_agency",
    businessName: "Luxora Studio Maroc",
    escalationContact: "+212 6 00 99 88 77",
    allowUnlistedDiscounts: false,
    offers: [
      {
        id: "plan_starter",
        name: "Forfait Starter Agentique",
        keywords: ["starter", "bdaya", "99", "forfait", "abonnement", "باقة"],
        priceMad: 99,
        deliveryDays: 1,
        includes: ["ZIN Chat Darija/FR/AR", "Outils convertisseur 72 routes", "Plafond FinOps 25 MAD"],
        excludes: ["Intégration ERP sur mesure"],
      },
      {
        id: "plan_atelier",
        name: "Forfait Atelier Multi-Agents",
        keywords: ["atelier", "equipe", "ceo", "lead", "whatsapp", "199"],
        priceMad: 199,
        deliveryDays: 2,
        includes: ["Lead Catcher <60s", "ZIN CEO 5 départements", "HITL Telegram signé"],
        excludes: ["Développement connecteur privé hors registre"],
      },
    ],
    refuses: [
      "Aucune promesse de revenus garantis ni de sécurité à 100%",
      "لا نعد بأرباح مضمونة أو حماية مطلقة بنسبة 100%",
    ],
  },
};

export const SAMPLE_QUERIES: { label: string; tenantId: string; query: string; tier: LuxoraPlanTier; workflowSlug: string; withHitl: boolean }[] = [
  {
    label: "Darija · Prix exact catalogue (1800 MAD)",
    tenantId: "casa_dental",
    query: "Salam bghit n3raf bch7al tbeyyid blanchiment laser?",
    tier: "atelier",
    workflowSlug: "receptionniste-whatsapp",
    withHitl: false,
  },
  {
    label: "Darija · Marchandage / Promo -> Escalade humaine",
    tenantId: "casa_dental",
    query: "Dir liya promo blanchiment b 900 dh 3afak",
    tier: "starter",
    workflowSlug: "order-status-action",
    withHitl: false,
  },
  {
    label: "Arabe · Refus médical écrit cité",
    tenantId: "casa_dental",
    query: "أريد تشخيصاً طبياً نهائياً عبر واتساب لضرس العقل",
    tier: "atelier",
    workflowSlug: "phone-guard",
    withHitl: true,
  },
  {
    label: "E-com Maârif · Action commande YouCan/Shopify avec HITL",
    tenantId: "maarif_ecom",
    query: "Salam bghit coffret argan safran livré l Casa",
    tier: "studio",
    workflowSlug: "order-status-action",
    withHitl: true,
  },
];
