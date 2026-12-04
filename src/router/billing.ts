/* M5 — Billing Maroc (CMI d'abord). Règle d'or : aucun paiement réel sans
   (1) SARL marocaine, (2) compte marchand CMI du propriétaire, (3) clés en
   variables d'environnement. Tant que CMI_MERCHANT_ID/CMI_STORE_KEY sont
   absents, ce module produit des DEVIS et des factures PROFORMA — jamais un
   encaissement simulé présenté comme réel. Prix publics : 99–299 MAD/mois. */

export type Plan = {
  id: string;
  name: string;
  monthlyMad: number;
  tokens: number;
  features: string[];
};

export const PLANS: Plan[] = [
  { id: "starter", name: "Starter", monthlyMad: 99, tokens: 50_000, features: ["Chat Zin + spécialistes", "darija commerce de base", "Support email"] },
  { id: "atelier", name: "Atelier", monthlyMad: 199, tokens: 200_000, features: ["Tout Starter", "Mémoire par projet", "Jobs + alertes Telegram", "IoT : 1 atelier"] },
  { id: "studio", name: "Studio", monthlyMad: 299, tokens: 600_000, features: ["Tout Atelier", "Modes frontier (ROI, simulation)", "File prioritaire", "Revue qualité mensuelle"] },
];

export function planById(id: string): Plan | null {
  return PLANS.find((p) => p.id === id) ?? null;
}

/** Devis déterministe TTC (TVA MA 20 % incluse dans le prix public affiché). */
export function quote(planId: string, months: number) {
  const plan = planById(planId);
  if (!plan) return null;
  const m = Math.min(24, Math.max(1, Math.floor(months || 1)));
  const discount = m >= 12 ? 0.15 : m >= 6 ? 0.1 : m >= 3 ? 0.05 : 0;
  const gross = plan.monthlyMad * m;
  const total = Math.round(gross * (1 - discount));
  const ht = Math.round((total / 1.2) * 100) / 100;
  return {
    plan: plan.id, name: plan.name, months: m, monthlyMad: plan.monthlyMad,
    discountPct: Math.round(discount * 100), totalMad: total,
    htMad: ht, tvaMad: Math.round((total - ht) * 100) / 100,
    currency: "MAD", note: "Devis indicatif — facture définitive après activation CMI (SARL + compte marchand requis).",
  };
}

let invoiceSeq = 0;
/** Facture PROFORMA (numérotation de session) — pas une facture fiscale. */
export function proforma(planId: string, months: number, clientLabel: string) {
  const q = quote(planId, months);
  if (!q) return null;
  invoiceSeq += 1;
  return {
    kind: "PROFORMA",
    number: `LUX-PRO-${new Date().getFullYear()}-${String(invoiceSeq).padStart(4, "0")}`,
    client: (clientLabel || "Client").slice(0, 80),
    ...q,
    legal: "Document proforma sans valeur fiscale — émis avant immatriculation complète (SARL/CMI en cours, voir feuille de route M5).",
  };
}

export function cmiConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.CMI_MERCHANT_ID && env.CMI_STORE_KEY);
}

export function stripeConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.STRIPE_SECRET_KEY);
}

/** État de préparation paiement, honnête et lisible pour /pricing. */
export function paymentReadiness(env: NodeJS.ProcessEnv = process.env) {
  const cmi = cmiConfigured(env);
  const stripe = stripeConfigured(env);
  const ready = cmi || stripe;
  return {
    cmiConfigured: cmi,
    stripeConfigured: stripe,
    directCheckoutPage: "/paiement",
    cashOnDeliveryInfo: true,
    status: ready ? "ready" : "proforma-only",
    missing: ready ? [] : ["Clés Live CMI (CMI_MERCHANT_ID + CMI_STORE_KEY) ou Stripe (STRIPE_SECRET_KEY) configurables sur /paiement ou /admin"],
  };
}
