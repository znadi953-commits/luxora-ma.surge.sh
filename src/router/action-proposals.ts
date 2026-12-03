import { query, t } from "@/db";

/* Actions externes graduées (pilier N4 n°4, en mode proposition) : le chat
   peut PRÉPARER une action réelle (publier, envoyer, commander, brancher une
   API), la classer par risque et l'enregistrer comme proposition numérotée.
   Il ne l'exécute jamais seul : la décision du visiteur (approuver/rejeter)
   est enregistrée, et l'exécution reste un geste humain ou un outil du
   studio validé — la ligne rouge « aucun acte externe sans humain » tient.
   Niveaux : L1 brouillon interne (réversible), L2 envoi/publication externe
   (visible, rattrapable), L3 argent ou irréversible (validation renforcée). */

export type RiskLevel = "L1" | "L2" | "L3";
export type Proposal = {
  id: number;
  kind: string;
  target: string;
  detail: string;
  risk: RiskLevel;
  status: string;
  created_at: string;
};

/* Volontairement étroit : un verbe d'action + une cible externe. « Envoie-moi
   un résumé » ou « que publier sur Instagram ? » sont des demandes de contenu,
   pas des ordres d'exécution — ils ne doivent pas être détournés en proposition. */
export const ACTION_INTENT =
  /\b(publie|publier|poste|poster|envoie|envoyer|ach[èe]te|acheter|commande|commander|paie|payer|relance|send|publish|buy|order|pay)\b[^.?!]{0,60}\b(sur|chez|pour|au\b|aux|à\s|(?:un|cet|ce)\s+(?:e-?mail|mail|message)|ce\s+post|cette\s+publication|ce\s+produit|cet\s+article|la\s+commande|ce\s+domaine)\b/i;

const L3 = /(ach[èe]te|acheter|commande|commander|paie|payer|virement|transf[èe]re|buy|order|pay|شراء|اشتري|خلص|ادفع)/i;
const L2 = /(publie|publier|poste|poster|envoie|envoyer|send|publish|relance|بارطاجي|انشر|صيفط)/i;

export function classifyRisk(message: string): RiskLevel {
  if (L3.test(message)) return "L3";
  if (L2.test(message)) return "L2";
  return "L1";
}

export function kindOf(message: string): string {
  if (/(email|mail|gmail|رسالة|بريد)/i.test(message)) return "envoi-email";
  if (/(publie|poste|instagram|tiktok|facebook|linkedin|انشر)/i.test(message)) return "publication";
  if (L3.test(message)) return "achat-paiement";
  if (/(api|branche|connecte|ربط)/i.test(message)) return "connexion-api";
  return "action-externe";
}

export async function createProposal(userId: string, message: string): Promise<Proposal | null> {
  try {
    const rows = await query<Proposal>(
      `insert into ${t("chat_action_proposals")} (user_id, kind, target, detail, risk) values ($1, $2, $3, $4, $5) returning id, kind, target, detail, risk, status, created_at`,
      [userId, kindOf(message), message.replace(/\s+/g, " ").trim().slice(0, 120), message.replace(/\s+/g, " ").trim().slice(0, 500), classifyRisk(message)],
    );
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function listProposals(userId: string, limit = 10): Promise<Proposal[]> {
  try {
    return await query<Proposal>(
      `select id, kind, target, detail, risk, status, created_at from ${t("chat_action_proposals")} where user_id = $1 order by created_at desc limit ${limit}`,
      [userId],
    );
  } catch {
    return [];
  }
}

export async function decideProposal(userId: string, id: number, decision: "approuvée" | "rejetée"): Promise<boolean> {
  try {
    const rows = await query<{ id: number }>(
      `update ${t("chat_action_proposals")} set status = $3, decided_at = now() where id = $1 and user_id = $2 and status = 'en attente' returning id`,
      [id, userId, decision],
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}

export const PROPOSAL_LIST_INTENT =
  /(quelles?\s+actions?\s+(en attente|proposées?)|mes\s+(propositions|actions)\s+en attente|شنو (?:عندك|كاين)\s+(?:من\s+)?(?:أفعال|اقتراحات)|my pending (actions|proposals))/i;

export const PROPOSAL_DECIDE_INTENT =
  /^(approuve|approuver|valide|rejette|rejeter|refuse)\s+(?:la\s+)?(?:proposition\s+)?#?(\d+)\b/i;

export function riskLabel(risk: RiskLevel): string {
  return risk === "L3"
    ? "L3 — argent ou irréversible : validation renforcée, je ne préparerai même le brouillon qu'après votre accord explicite"
    : risk === "L2"
      ? "L2 — envoi/publication externe : visible par des tiers, rattrapable mais pas invisible"
      : "L1 — brouillon interne : réversible, sans effet externe";
}
