import { query, t } from "@/db";
import { routeChatComplete } from "./engine";
import { retrieveChatKnowledge } from "./chat-knowledge";
import { matchSpecialists, SPECIALISTS_TOTAL } from "./chat-agents48";

/* Les examens rejoués du chat — le troisième mécanisme de « s'améliorer
   avec le temps » : une batterie FIXE de questions dont on connaît la bonne
   réponse, relancée telle quelle à chaque examen. Le score est daté et
   gardé (chat_exam_runs) : le propriétaire compare le chat à lui-même dans
   le temps au lieu de croire sur parole qu'il « progresse ».
 *
 * Deux étages, étiquetés honnêtement :
 *  - récupération & aiguillage (déterministes) : la bonne fiche remonte-t-elle,
 *    le bon spécialiste est-il choisi ? Rapides, gratuits, rejouables.
 *  - génération (un vrai appel modèle, cadré comme le chat) : la réponse
 *    contient-elle le fait attendu ? C'est l'étage qui peut varier — c'est
 *    exactement pour ça qu'on le mesure. */

export type ExamCheck = { id: string; kind: "récupération" | "aiguillage" | "génération"; question: string; pass: boolean; detail: string };
export type ExamRun = { score: number; total: number; checks: ExamCheck[]; created_at?: string };

const RETRIEVAL_CHECKS: { id: string; q: string; expect: RegExp }[] = [
  { id: "compte-agents", q: "chhal mn agent khdam m3ak", expect: new RegExp(`${SPECIALISTS_TOTAL}`) },
  { id: "traduction-chiffres", q: "Comment traduire un texte en anglais en gardant les chiffres intacts ?", expect: /décimale|1,234/ },
  { id: "giraffe-install", q: "Comment démarrer un projet Giraffe en F# ?", expect: /dotnet new giraffe|dotnet add package Giraffe/ },
  { id: "geoai-install", q: "Comment installer GeoAI en Python ?", expect: /geoai-py|conda-forge geoai/ },
  { id: "agency-carte", q: "Combien d'agents a la carte The Agency ?", expect: /283|The Agency/ },
];

const MATCH_CHECKS: { id: string; q: string; expectName: RegExp }[] = [
  { id: "aiguillage-traducteur", q: "Traduis ce texte en anglais en gardant les chiffres", expectName: /Translator/ },
  { id: "aiguillage-instagram", q: "Je veux une stratégie Instagram pour attirer des clients", expectName: /Instagram/ },
  { id: "aiguillage-budget", q: "Je prépare un budget et je veux réduire mes taxes", expectName: /Bookkeeper|Financial|Account/ },
  { id: "aiguillage-legal", q: "Mon contrat est-il conforme au RGPD et à la loi 09-08 ?", expectName: /Legal & Compliance/ },
  { id: "aiguillage-cyber", q: "Scanne mon site pour trouver les vulnérabilités OWASP", expectName: /Cybersecurity & Pentest/ },
  { id: "aiguillage-localisation", q: "Adapte cette campagne en darija pour le marché marocain", expectName: /Localization/ },
];

const GENERATION_CHECKS: { id: string; q: string; expect: RegExp }[] = [
  { id: "generation-compte", q: "chhal mn agent khdam m3ak", expect: new RegExp(`${SPECIALISTS_TOTAL}`) },
  { id: "generation-giraffe", q: "C'est quoi Giraffe en F# et comment je l'installe ?", expect: /dotnet[\s\S]{0,100}giraffe|giraffe[\s\S]{0,100}dotnet/i },
];

export async function runExam(): Promise<ExamRun> {
  const checks: ExamCheck[] = [];
  for (const c of RETRIEVAL_CHECKS) {
    try {
      const ctx = await retrieveChatKnowledge(c.q);
      const pass = c.expect.test(ctx);
      checks.push({ id: c.id, kind: "récupération", question: c.q, pass, detail: pass ? "la bonne fiche remonte dans le contexte" : `fiche attendue absente du contexte (${c.expect})` });
    } catch (e) {
      checks.push({ id: c.id, kind: "récupération", question: c.q, pass: false, detail: `erreur: ${e instanceof Error ? e.message : String(e)}` });
    }
  }
  for (const c of MATCH_CHECKS) {
    const picks = matchSpecialists(c.q, 2);
    const pass = picks.some((p) => c.expectName.test(p.agent.name));
    checks.push({
      id: c.id,
      kind: "aiguillage",
      question: c.q,
      pass,
      detail: picks.length ? `choisis : ${picks.map((p) => p.agent.name).join(", ")}` : "aucun spécialiste au-dessus du seuil",
    });
  }
  for (const c of GENERATION_CHECKS) {
    try {
      const ctx = await retrieveChatKnowledge(c.q);
      const done = await routeChatComplete(
        "gemini-3.1-flash-lite",
        [
          {
            role: "system",
            content: `Tu es Zin, le chat du studio. Réponds à la question du visiteur depuis ce contexte uniquement, dans sa langue, en quelques phrases.\n\nCONTEXTE :\n${ctx.slice(0, 6_000)}`,
          },
          { role: "user", content: c.q },
        ],
        { strong: false },
      );
      const pass = c.expect.test(done.content);
      checks.push({ id: c.id, kind: "génération", question: c.q, pass, detail: pass ? "la réponse du modèle contient le fait attendu" : `fait attendu absent de la réponse (${c.expect}) — début: ${done.content.slice(0, 120)}` });
    } catch (e) {
      checks.push({ id: c.id, kind: "génération", question: c.q, pass: false, detail: `appel modèle en échec: ${e instanceof Error ? e.message : String(e)}` });
    }
  }
  const score = checks.filter((c) => c.pass).length;
  const run: ExamRun = { score, total: checks.length, checks };
  try {
    await query(`insert into ${t("chat_exam_runs")} (score, total, detail) values ($1, $2, $3::jsonb)`, [score, run.total, JSON.stringify(checks)]);
  } catch {
    /* l'historique ne doit pas casser l'examen */
  }
  return run;
}

export type Regression = { id: string; question: string; before: string; after: string };

/** Régressions entre deux passages de la même batterie : les contrôles qui
    PASSAIENT et ne passent plus. C'est le signal d'alerte du pilier
    « évaluation continue » — un score stable peut cacher un échange de
    fautes, la liste des régressions, elle, ne ment pas. */
export function regressionsBetween(previous: ExamRun | null, current: ExamRun): Regression[] {
  if (!previous) return [];
  const before = new Map(previous.checks.map((c) => [c.id, c]));
  return current.checks
    .filter((c) => before.get(c.id)?.pass && !c.pass)
    .map((c) => ({ id: c.id, question: c.question, before: before.get(c.id)!.detail, after: c.detail }));
}

export async function listExamRuns(limit = 12): Promise<ExamRun[]> {
  try {
    const rows = await query<{ score: number; total: number; detail: ExamCheck[]; created_at: string }>(
      `select score, total, detail, created_at from ${t("chat_exam_runs")} order by created_at desc limit $1`,
      [limit],
    );
    return rows.map((r) => ({ score: r.score, total: r.total, checks: r.detail, created_at: r.created_at }));
  } catch {
    return [];
  }
}
