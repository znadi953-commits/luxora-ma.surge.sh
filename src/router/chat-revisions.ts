import { query, t } from "@/db";
import { listQuality, type QualityRow } from "./chat-memory";

/* Pilier N4 n°2 — la boucle d'amélioration FERMÉE du chat.
   Avant : le journal de qualité (Critic + corrections visiteurs) attendait
   que le propriétaire le lise et improvise. Maintenant :
     1. le code regroupe les fautes par thème (déterministe, rejouable),
     2. il génère une fiche de révision par thème : constat chiffré, exemples
        réels du journal, et la LEÇON à appliquer écrite noir sur blanc,
     3. le propriétaire applique ou rejette (page /chat-quality),
     4. une fiche appliquée devient une leçon injectée au système des chats
        suivants — l'amélioration est donc réelle, datée et révocable
        (rejeter retire la leçon).
   Aucun modèle ne décide ici : regroupement par règles, validation humaine. */

export type RevisionCard = {
  id: number; theme: string; title: string; detail: string;
  examples: string[]; lesson: string; status: "proposée" | "appliquée" | "rejetée";
  created_at: string; applied_at: string | null;
};

const THEMES: { id: string; title: string; re: RegExp; lesson: string }[] = [
  {
    id: "prix-non-confirmes", title: "Montants cités sans source",
    re: /(montant «|MAD »|montant.*absent)/i,
    lesson: "Ne jamais citer un montant en MAD qui ne figure pas dans les passages du studio ou les résultats d'outils de CE tour ; si le prix n'est pas confirmé, le dire et renvoyer au catalogue plutôt que d'estimer.",
  },
  {
    id: "liens-non-confirmes", title: "Liens cités sans source",
    re: /(lien|page «|http)/i,
    lesson: "Ne lier que des pages présentes dans les passages ou résultats de CE tour (studio : liens internes vérifiés ; web : sources reçues). Un lien plausible mais non reçu ne s'écrit pas.",
  },
  {
    id: "budget-depasse", title: "Budget du visiteur dépassé",
    re: /(budget|plafond)/i,
    lesson: "Quand le visiteur déclare un budget ou un plafond, aucune recommandation chiffrée ne le dépasse ; proposer l'option dans le budget ou nommer explicitement le dépassement avant de le suggérer.",
  },
  {
    id: "corrections-visiteurs", title: "Corrections explicites des visiteurs",
    re: /.*/,
    lesson: "Des visiteurs ont corrigé des réponses sur ces sujets (voir les exemples de la fiche) : sur ces questions, vérifier deux fois les faits dans les passages avant d'affirmer, et citer la source du fait clé.",
  },
];

/** Regroupement pur et testable : journal → thèmes comptés. */
export function groupQuality(rows: QualityRow[]): { theme: (typeof THEMES)[number]; rows: QualityRow[] }[] {
  const out: { theme: (typeof THEMES)[number]; rows: QualityRow[] }[] = [];
  const used = new Set<number>();
  for (const theme of THEMES.slice(0, 3)) {
    const hit = rows.filter((r) => !used.has(r.id) && theme.re.test(`${r.question} ${r.detail}`));
    hit.forEach((r) => used.add(r.id));
    if (hit.length) out.push({ theme, rows: hit });
  }
  const rest = rows.filter((r) => !used.has(r.id));
  if (rest.length) out.push({ theme: THEMES[3], rows: rest });
  return out;
}

/** Génère (ou rafraîchit) les fiches depuis le journal. Idempotent : une
    fiche par thème et par « dernier id de journal vu » (fingerprint). */
export async function generateRevisionCards(): Promise<RevisionCard[]> {
  const rows = await listQuality(100);
  const groups = groupQuality(rows);
  for (const g of groups) {
    const maxId = Math.max(...g.rows.map((r) => r.id));
    const fingerprint = `${g.theme.id}:${maxId}`;
    const examples = g.rows.slice(0, 3).map((r) => `Q: ${r.question} — ${r.detail}`.slice(0, 300));
    const detail = `${g.rows.length} entrée(s) au journal sur ce thème (dernière : ${g.rows[0]?.created_at ?? "?"}).`;
    try {
      await query(
        `insert into ${t("chat_revisions")} (fingerprint, theme, title, detail, examples, lesson) values ($1,$2,$3,$4,$5::jsonb,$6) on conflict (fingerprint) do nothing`,
        [fingerprint, g.theme.id, g.theme.title, detail, JSON.stringify(examples), g.theme.lesson],
      );
    } catch { /* table absente (schéma pas encore migré) : on renverra la liste existante */ }
  }
  return listRevisionCards();
}

export async function listRevisionCards(limit = 30): Promise<RevisionCard[]> {
  try {
    return await query<RevisionCard>(
      `select id, theme, title, detail, examples, lesson, status, created_at, applied_at from ${t("chat_revisions")} order by (status='proposée') desc, created_at desc limit $1`,
      [limit],
    );
  } catch { return []; }
}

export async function setRevisionStatus(id: number, status: "appliquée" | "rejetée" | "proposée"): Promise<boolean> {
  try {
    await query(
      `update ${t("chat_revisions")} set status=$2, applied_at = case when $2='appliquée' then now() else applied_at end where id=$1`,
      [id, status],
    );
    return true;
  } catch { return false; }
}

/** Les leçons réellement en vigueur : appliquées par le propriétaire, les
    plus récentes d'abord, bornées — c'est CE texte qui entre dans le
    système des chats suivants. */
export async function listAppliedLessons(max = 5): Promise<string[]> {
  try {
    const rows = await query<{ lesson: string }>(
      `select lesson from ${t("chat_revisions")} where status='appliquée' order by applied_at desc limit $1`,
      [max],
    );
    return rows.map((r) => r.lesson);
  } catch { return []; }
}
