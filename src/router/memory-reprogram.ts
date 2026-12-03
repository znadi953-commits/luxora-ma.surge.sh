/* 🧠 Agent « Micro-Spaced Memory » du chat des visiteurs.
   La version réelle et terrestre de l'idée : la répétition espacée est une
   méthode établie (courbe d'Ebbinghaus ; algorithme SM-2, celui d'Anki —
   qui ADAPTE déjà les intervalles à chaque rappel, contrairement à l'idée
   reçue des « temps fixes »). Le code calcule, depuis ce que le visiteur
   déclare (concept, difficulté 1–5, jours écoulés, qualité du rappel),
   la date de la prochaine révision et le plan des suivantes. Aucune lecture
   du cerveau, aucun « timing biologique » mesuré : un calendrier calculé,
   dont chaque nombre se revérifie à la main. */

export const MEMORY_INTENT =
  /(courbe d['’]oubli|منحنى النسيان|spaced repetition|répétition espacée|repetition espacee|تثبيت الذاكرة|راجع.*مفهوم|révis(er|ion).*(concept|notion|leçon|lecon)|موعد مراجعة|quand (réviser|reviser)|spaced|ebbinghaus)/i;

export type MemoryInput = { concept: string; difficulty: number; daysSince: number; quality: number | null };
export type MemoryPlan = {
  concept: string; ease: number; nextDays: number; nextDate: string;
  schedule: { step: string; inDays: number; date: string }[]; advice: string;
};

const QUALITY_RX: { re: RegExp; q: number; label: string }[] = [
  { re: /(oublié|oublie|نسيت|نسيتو|forgot|blank|لا أتذكر)/i, q: 1, label: "oublié (1/5)" },
  { re: /(à moitié|a moitie|شوية|نص نص|moitié|half|partiellement)/i, q: 3, label: "partiel (3/5)" },
  { re: /(difficile|dur|صعيب|بصعوبة|hard)/i, q: 3, label: "difficile (3/5)" },
  { re: /(facile|ساهل|بسهولة|easy|sans effort)/i, q: 5, label: "facile (5/5)" },
  { re: /(correct|je m['’]en souviens|كنتفكر|أتذكر|remember)/i, q: 4, label: "correct (4/5)" },
];

export function parseMemoryInput(text: string): MemoryInput {
  const quoted = /[«"“]([^»"”]{3,80})[»"”]/.exec(text);
  const apres = /(?:concept|notion|leçon|lecon|مفهوم|درس)\s*[:：]?\s*([^,،.;]{3,80})/i.exec(text);
  const concept = (quoted?.[1] ?? apres?.[1] ?? "ce concept").trim();
  const diffM = /(?:difficulté|difficulte|صعوبة|difficulty)\s*[:：]?\s*([1-5])/i.exec(text);
  const difficulty = diffM ? Number(diffM[1]) : 3;
  const daysM = /(?:il y a|depuis|قبل|مند)\s*(\d{1,3})\s*(?:jours?|يوم|أيام|days?)/i.exec(text);
  const daysSince = daysM ? Number(daysM[1]) : 0;
  let quality: number | null = null;
  for (const { re, q } of QUALITY_RX) if (re.test(text)) { quality = q; break; }
  return { concept, difficulty, daysSince, quality };
}

/** SM-2 simplifié et explicite : ease borné [1.3, 2.8], intervalles en jours
    calculés depuis la difficulté déclarée et la qualité du dernier rappel. */
export function planMemoryReview(input: MemoryInput, now = new Date()): MemoryPlan {
  const { concept, difficulty, daysSince, quality } = input;
  let ease = 2.5 - (difficulty - 3) * 0.15;
  if (quality !== null) ease += (quality - 3) * 0.12;
  ease = Math.min(2.8, Math.max(1.3, ease));
  /* Premier intervalle : plus le concept est dur, plus il revient tôt. */
  const first = Math.max(1, Math.round((6 - difficulty) * 1.2));
  let intervals: number[];
  let advice: string;
  if (quality !== null && quality <= 2) {
    intervals = [0, 1, 3]; /* oublié : on repart aujourd'hui, puis rapproché */
    advice = "Rappel raté : on ne rallonge pas, on resserre. Revoyez le concept aujourd'hui en le réexpliquant à voix haute (ou par écrit) sans regarder la source, puis demain, puis dans 3 jours.";
  } else if (quality !== null) {
    const base = Math.max(first, Math.round(daysSince * ease));
    intervals = [base, Math.round(base * ease), Math.round(base * ease * ease)];
    advice = "Rappel réussi : l'intervalle s'étire d'un facteur ease à chaque succès. À chaque révision, testez-vous AVANT de relire — c'est l'effort de rappel qui consolide, pas la relecture.";
  } else {
    intervals = [first, Math.round(first * ease), Math.round(first * ease * ease)];
    advice = "Pas encore de rappel testé : le premier test compte double. Planifiez-le, notez honnêtement la qualité (oublié / partiel / facile) et revenez me la donner — l'intervalle suivant se recalculera dessus.";
  }
  const dateOf = (inDays: number) => {
    const d = new Date(now.getTime() + inDays * 86_400_000);
    return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  };
  const schedule = intervals.map((inDays, i) => ({ step: `Révision ${i + 1}`, inDays, date: dateOf(inDays) }));
  return { concept, ease, nextDays: intervals[0], nextDate: schedule[0].date, schedule, advice };
}

export function formatMemoryReport(text: string): string {
  const input = parseMemoryInput(text);
  const p = planMemoryReview(input);
  return [
    "🧠 **Agent Micro-Spaced Memory** — plan calculé par le code (`planMemoryReview`, répétition espacée type SM-2 : la même famille qu'Anki, qui adapte déjà ses intervalles à chaque rappel). Aucune mesure de votre cerveau : le calcul part de ce que vous déclarez.",
    "",
    `**Concept** : ${p.concept} · difficulté déclarée : ${input.difficulty}/5 · appris il y a : ${input.daysSince} jour(s)${input.quality !== null ? ` · dernier rappel : ${QUALITY_RX.find((x) => x.q === input.quality)?.label ?? input.quality}` : " · aucun rappel testé déclaré"}`,
    `**Facteur ease calculé** : ${p.ease.toFixed(2)} (plus il est haut, plus les intervalles s'étirent)`,
    "",
    "**Prochaines révisions**",
    ...p.schedule.map((s) => `- ${s.step} : dans ${s.inDays} jour(s) — ${s.date}`),
    "",
    p.advice,
    "",
    "_Limites : SM-2 est une heuristique moyenne, pas votre courbe personnelle mesurée — elle se calibre sur vos rappels réels au fil des semaines. Revenez après chaque test avec la qualité obtenue, et le plan se resserre ou s'étire en conséquence._",
  ].join("\n");
}
