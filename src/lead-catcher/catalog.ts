/* Lead Catcher + Auto Booking — catalogue global (2026-11).
 *
 * Prix SaaS monde entier en dollars, self-serve : Starter 19 / Growth 49 / Scale 99 $/mois.
 * Pas de setup obligatoire — le done-for-you (500-2000 $) reste en option sur demande.
 * Aucun prix inventé : éditer ici = changer la page + le JSON-LD.
 */

export type PackId = "starter" | "business" | "premium";

export type Pack = {
  id: PackId;
  name: string;
  setup: number; // dollars, 0 = inclus self-serve
  monthly: number; // dollars / mois
  highlight?: boolean;
  channels: string;
  languages: string;
  tagline: string;
  features: {
    instant247: boolean;
    qualification: "basic" | "advanced" | "advanced+";
    booking: "link" | "auto" | "auto+";
    reminders: "none" | "24h+2h" | "24h+2h+confirm";
    followups: "none" | "3" | "7j+";
    crm: "sheet" | "crm" | "crm+dashboard";
    alerts: "email" | "telegram/slack" | "telegram/slack+whatsapp";
    report: "monthly" | "weekly" | "weekly+analysis";
    support: "email" | "email+whatsapp" | "priority+reunion";
    edits: string;
  };
};

export const PACKS: readonly Pack[] = [
  {
    id: "starter",
    name: "Starter",
    setup: 0,
    monthly: 19,
    channels: "1 (WhatsApp ou site)",
    languages: "1",
    tagline: "19 $/mois · 100 leads · self-serve",
    features: {
      instant247: true,
      qualification: "basic",
      booking: "link",
      reminders: "none",
      followups: "none",
      crm: "sheet",
      alerts: "email",
      report: "monthly",
      support: "email",
      edits: "1 / mois",
    },
  },
  {
    id: "business",
    name: "Growth",
    setup: 0,
    monthly: 49,
    highlight: true,
    channels: "Tous (WhatsApp + site + IG)",
    languages: "3",
    tagline: "49 $/mois · multi-canal · le plus choisi",
    features: {
      instant247: true,
      qualification: "advanced",
      booking: "auto",
      reminders: "24h+2h",
      followups: "3",
      crm: "crm",
      alerts: "telegram/slack",
      report: "weekly",
      support: "email+whatsapp",
      edits: "3 / mois",
    },
  },
  {
    id: "premium",
    name: "Scale",
    setup: 0,
    monthly: 99,
    channels: "Tous + API & white-label",
    languages: "Multilingue",
    tagline: "99 $/mois · illimité + Apex voice",
    features: {
      instant247: true,
      qualification: "advanced+",
      booking: "auto+",
      reminders: "24h+2h+confirm",
      followups: "7j+",
      crm: "crm+dashboard",
      alerts: "telegram/slack+whatsapp",
      report: "weekly+analysis",
      support: "priority+reunion",
      edits: "Illimité",
    },
  },
] as const;

export type Addon = { id: string; label: string; price: string; note: string };
export const ADDONS: readonly Addon[] = [
  { id: "done", label: "Done-for-you setup", price: "499 $", note: "une fois · on branche tout pour vous (sinon self-serve 0 $)" },
  { id: "insta", label: "Instagram DM", price: "inclus", note: "inclus dès Growth" },
  { id: "lang", label: "Langue supplémentaire", price: "inclus", note: "inclus dès Growth (3) · Scale illimité" },
  { id: "voice", label: "Voice agent Apex", price: "inclus Scale", note: "inclus Scale · +29 $ sinon" },
] as const;

export type RoiExample = { label: string; line: string };
export const ROI_LINES: readonly RoiExample[] = [
  { label: "Question à poser", line: "Combien de leads vous contactent par mois ?" },
  { label: "Puis", line: "Quelle est la valeur d'un client gagné ?" },
  { label: "Le ROI", line: "À 19 $/mois, un seul client gagné rembourse 10×." },
] as const;

export const WORKFLOW_STEPS: readonly { n: string; name: string; note: string }[] = [
  { n: "01", name: "Trigger", note: "Webhook (site, form) + WhatsApp Cloud + IG/FB" },
  { n: "02", name: "Normalize", note: "Un schéma unique : channel, user_id, text, timestamp" },
  { n: "03", name: "CRM upsert", note: "Airtable / Sheets / HubSpot — 10 derniers messages" },
  { n: "04", name: "AI Agent", note: "System prompt complet → JSON {reply, lead, action, booking}" },
  { n: "05", name: "Parse & update", note: "Nettoyage ```json + MAJ CRM (nom, service, score)" },
  { n: "06", name: "Switch", note: "CONTINUE / BOOK / ESCALADE / CLOSE" },
  { n: "07", name: "Reply", note: "Réponse sur le même canal + 1–3s d'attente naturelle" },
  { n: "08", name: "Booking", note: "Google Calendar / Cal.com → créneau + confirmation" },
  { n: "09", name: "Alerte équipe", note: "Si score=chaud ou ESCALADE → Telegram/Slack/WhatsApp" },
  { n: "10", name: "Rappels", note: "Workflow 15 min : RDV à 24h et 2h, template approuvé" },
  { n: "11", name: "Relances", note: "1 / 3 / 7 jours, 3 messages max, puis FROID" },
  { n: "12", name: "Rapport", note: "Lundi 9h : leads, RDV, no-shows, ventes" },
  { n: "13", name: "Garde-fous", note: "Error Workflow + rate limit + clés en Credentials" },
] as const;

export function packById(id: PackId): Pack {
  return PACKS.find((p) => p.id === id)!;
}

export function formatUSD(value: number): string {
  return value === 0 ? "0 $" : `${value.toLocaleString("en-US")} $`;
}
