/* The codes — one word at the start of a message that changes how the agent works.
 *
 * A poster of "secret commands" is a list of adjectives: it says /godmode makes the model aggressive
 * and nothing else. That is decoration. Here a code has to do something a person can notice:
 *
 *   1. a RULE that goes into the system prompt of that turn only, worded as a behaviour, not a mood —
 *      "if the answer is longer than five sentences, cut it" is a rule; "be aggressive" is not;
 *   2. sometimes a FIRST TOOL the run must call (a code that promises a table with no tool behind it
 *      is the fake tool this studio refuses);
 *   3. sometimes a STEP ON THE ANSWER that is deterministic, in plain code, after the model writes:
 *      /brief really is shorter, /sources really lists the links the tools returned. Those two can be
 *      checked without a model, so they are (see codeSelftest below and /api/codes?selftest=1).
 *
 * Fifteen codes, no duplicates, no synonyms dressed up as new powers. Each one is in French on screen
 * because the site is, and in English inside the prompt because every model here reads English best.
 * /grill, /spec and /tdd adapt mattpocock/skills (alignment before code, spec before build,
 * red-green-refactor) to this site's own toolbox — the questions and the tests are real, not theatre.
 */

export type CodeEffect = "shorten" | "sources" | "deep";

export type Code = {
  /** typed after a slash: /brief */
  id: string;
  /** shown in the menu, kept to one word */
  label: string;
  /** what it does, in one line — the menu shows this, so it cannot be vague */
  line: string;
  /** the instruction that is appended to the system prompt for this turn */
  rule: string;
  /** the tool the run must call before it answers, when the code promises a result */
  first?: string;
  /** a step applied to the answer itself, in code, after the model wrote it */
  effect?: CodeEffect;
  /** which colour role the menu gives it (the shell has four) */
  tone: "lime" | "sky" | "amber" | "violet";
  /** the two-word name of the effect, for the pill under the box */
  badge: string;
};

export const CODES: Code[] = [
  {
    id: "brief",
    label: "Brief",
    line: "La réponse la plus courte qui répond — cinq phrases, pas d'introduction.",
    rule:
      "THE PERSON ASKED FOR /brief. The whole answer is at most five sentences and 700 characters. No greeting, no restating the question, no headings, no closing offer. Keep every number, price, date, name and link that the answer needs; drop everything else. If code or a list is genuinely needed, keep it and say one line around it.",
    effect: "shorten",
    tone: "lime",
    badge: "5 phrases max",
  },
  {
    id: "deep",
    label: "Deep",
    line: "Raisonner par étapes visibles avant de répondre, puis une seule réponse.",
    rule:
      "THE PERSON ASKED FOR /deep. Work the problem in phases before answering: the real question, what would have to be true, the two or three options with their cost, then the decision. Show the phases in the answer as three short bold labels, then give the answer. Never invent a figure to fill a phase — if a number is unknown, name how it would be found and from what.",
    effect: "deep",
    tone: "violet",
    badge: "raisonnement visible",
  },
  {
    id: "pitch",
    label: "Pitch",
    line: "Un pitch de 30 secondes : accroche, preuve, demande.",
    rule:
      "THE PERSON ASKED FOR /pitch. Write a 30-second spoken pitch — about 75 words, at most 90. Three parts, in this order: the hook (the problem in the customer's own words, one sentence), the proof (one concrete number, name or fact — if you do not have one, use a tool to get it, or say what is missing), the ask (one sentence, one action). No adjectives without a fact behind them. Address the audience the person named; if they named none, the customer of the business they described.",
    tone: "amber",
    badge: "30 secondes",
  },
  {
    id: "devil",
    label: "Devil",
    line: "L'avis opposé, dans sa version la plus forte, puis ce qui tient debout.",
    rule:
      "THE PERSON ASKED FOR /devil. Steelman the opposite of what they proposed: the strongest honest case against it, written as its best advocate would write it (not a strawman, not a parody). Then, in one short section, say which of those objections actually hold and which collapse — and what single change would answer the strongest one. Never invent a law, a price or a statistic to make the opposition sound convincing.",
    tone: "amber",
    badge: "thèse opposée",
  },
  {
    id: "compare",
    label: "Compare",
    line: "Un tableau, une ligne par critère, et la recommandation à la fin.",
    rule:
      "THE PERSON ASKED FOR /compare. Answer with a markdown table: the options as columns, the criteria as rows (price, time, risk, effort, who it suits). Add the criteria that actually decide this choice, not generic ones. After the table, three lines at most: which option wins for which person, and what would change the answer. A cell you cannot fill from a tool or a real source stays 'unknown' — never a guess with a number on it.",
    tone: "sky",
    badge: "tableau",
  },
  {
    id: "scout",
    label: "Scout",
    line: "Les risques et les angles morts, avant de commencer.",
    rule:
      "THE PERSON ASKED FOR /scout. Before doing the work, name the risks: what is likely to break, what is expensive, what the plan assumes that may be false, what is illegal or against a platform's rules in Morocco or on the platform concerned, and what the person has not thought to ask. For each: how probable, how costly, and the one cheap move that reduces it. If nothing in the toolbox can verify a risk, say it is unverified — never dress an assumption as a finding.",
    tone: "amber",
    badge: "risques",
  },
  {
    id: "build",
    label: "Build",
    line: "Construire tout de suite, pas de plan en parlant.",
    rule:
      "THE PERSON ASKED FOR /build. Do not describe what you would build and do not ask for permission: call the building tool on the first step (build_website for a page, an app or a dashboard; make_tool for a small computation; generate_image for a picture; make_film for motion graphics). Then answer with what exists: the link, the name, what it does, and the one thing they should change first.",
    first: "build_website",
    tone: "lime",
    badge: "on construit",
  },
  {
    id: "sources",
    label: "Sources",
    line: "Chaque affirmation adossée à un lien que les outils ont réellement ouvert.",
    rule:
      "THE PERSON ASKED FOR /sources. Every fact, figure, price, date or claim that did not come from the person's own message carries the link a tool actually returned, written right after the sentence it supports. Never a link you composed and never a remembered one: if no tool opened it, the sentence says it is unverified. A claim with no source is removed rather than softened.",
    effect: "sources",
    tone: "sky",
    badge: "liens vérifiés",
  },
  {
    id: "eli5",
    label: "Simple",
    line: "Expliqué simplement, sans jargon, avec une comparaison du quotidien.",
    rule:
      "THE PERSON ASKED FOR /eli5. Explain it to a smart beginner: no jargon at all (if a technical word is unavoidable, define it in four words the first time), short sentences, one everyday comparison that actually maps onto the thing, and a worked example with real numbers. At the end, one line: the thing they can do or check today to make it concrete.",
    tone: "sky",
    badge: "sans jargon",
  },
  {
    id: "teach",
    label: "Teach",
    line: "Une leçon courte avec un quiz à la fin, corrigé.",
    rule:
      "THE PERSON ASKED FOR /teach. Build a short lesson — build_class when the subject is worth a real class — with: what it is, why it matters, three worked examples, the two mistakes beginners make, and a five-question quiz. Give the answers below the quiz, separated by a line, so the person can try before reading them. Never pad with history nobody asked for.",
    first: "build_class",
    tone: "violet",
    badge: "leçon + quiz",
  },
  {
    id: "check",
    label: "Check",
    line: "Vérifier en exécutant : code lancé, cas limites, sortie réelle.",
    rule:
      "THE PERSON ASKED FOR /check. Do not answer from memory: run the thing. run_code for code and numbers (with the edge cases: zero, empty, negative, very large), read_url or verify for a live page, web_search for a figure that moves. Show the real output you got, say what it proves, and name the case you could not test. An answer claiming a check passed when no tool ran is a failure.",
    first: "run_code",
    tone: "lime",
    badge: "exécuté",
  },
  {
    id: "grill",
    label: "Grill",
    line: "Des questions d'abord — aucune ligne de code avant vos réponses.",
    rule:
      "THE PERSON ASKED FOR /grill. Do not do the work yet and do not outline it: interview them first, like an engineer who refuses to build the wrong thing. Ask the three to seven sharpest questions whose answers would most change what gets built — scope, the user of the result, the data, the constraints that actually bind, and what done looks like. Number them, one line each, and stop after the questions. If you already know the answers from the conversation, say what you will assume instead of asking. Never start building in the same turn as the questions.",
    tone: "amber",
    badge: "questions d'abord",
  },
  {
    id: "spec",
    label: "Spec",
    line: "La spec d'abord : objectif, contraintes, critères d'acceptation.",
    rule:
      "THE PERSON ASKED FOR /spec. Before any implementation, write the spec and stop there: (1) the goal in one sentence, in the person's words; (2) the user and the moment of use; (3) the hard constraints (stack, budget, deadline, what exists); (4) the acceptance criteria as checkable statements — each one says how it will be verified; (5) explicit out-of-scope; (6) the riskiest assumption and what would falsify it. Mark anything the conversation does not answer as [à confirmer: …] — never invent a requirement to look complete. The spec is the deliverable of this turn; code is the next one.",
    tone: "sky",
    badge: "spec d'abord",
  },
  {
    id: "tdd",
    label: "TDD",
    line: "Le test d'abord : rouge, vert, refactor — en exécutant vraiment.",
    rule:
      "THE PERSON ASKED FOR /tdd. Work in red-green-refactor and RUN the steps with run_code instead of narrating them: first write the failing test(s) for the behavior asked for and show the red output; then the smallest implementation that passes and show the green output; then refactor without changing behavior and show it still green. Keep the test file in the answer. If run_code cannot execute this language or the task has no runnable form here, say so plainly and deliver the test anyway, marked as not executed — never claim red or green you did not see.",
    first: "run_code",
    tone: "lime",
    badge: "rouge → vert",
  },
  {
    id: "ghost",
    label: "Ghost",
    line: "Écrire comme un humain : une voix, des phrases de longueurs différentes.",
    rule:
      "THE PERSON ASKED FOR /ghost. Write it as a person would, not as a model: one clear voice, sentences of different lengths, at most one metaphor, no list where prose reads better, no 'in today's world', no 'delve', no em-dash chain, no summary paragraph that repeats what was just said. Keep the facts identical — this changes the writing, never the truth.",
    tone: "violet",
    badge: "ton humain",
  },
];

const BY_ID = new Map(CODES.map((code) => [code.id, code]));

export function findCode(word: string): Code | undefined {
  return BY_ID.get(word.replace(/^\//, "").toLowerCase());
}

/** The code a message starts with, and the task with it removed.
 *  Only the first token counts: "/brief bonjour" is a brief answer to "bonjour", while
 *  "je veux /brief" is a sentence about a code and is left alone. */
export function readCode(text: string): { code: Code | null; task: string } {
  const match = /^\s*\/([a-z][a-z0-9-]*)\b\s*/i.exec(text ?? "");
  if (!match) return { code: null, task: text ?? "" };
  const code = findCode(match[1]);
  if (!code) return { code: null, task: text ?? "" };
  return { code, task: (text ?? "").slice(match[0].length).trim() };
}

/** What the code puts in front of the model for this turn. */
export function codeBlock(code: Code): string {
  const lines = [
    `CODE IN FORCE THIS TURN — /${code.id} (${code.label}). In the person's language, without naming the code back at them:`,
    code.rule,
  ];
  if (code.first) {
    lines.push(
      `The first tool of this run must be ${code.first} (or the tool that actually does this job if ${code.first} is not in the shortlist above) — the code promises a result, so an answer with no tool behind it breaks it.`,
    );
  }
  return lines.join("\n");
}

const URL_RE = /https?:\/\/[^\s<>")\]]+/g;

/** Every link the tools really returned this run, in order, each once. */
export function collectSources(evidence: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const chunk of evidence) {
    for (const raw of chunk.match(URL_RE) ?? []) {
      const url = raw.replace(/[.,;:]+$/, "");
      const key = url.replace(/\/$/, "");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(url);
    }
  }
  return out;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Five sentences, or 700 characters — whichever comes first, never inside a code block. */
export function shorten(text: string, sentences = 5, chars = 700): string {
  const body = text.trim();
  if (!body) return body;
  if (body.includes("```")) return body;
  if (body.length <= chars && (body.match(/[.!?…](\s|$)/g) ?? []).length <= sentences) return body;
  const parts = body.split(/(?<=[.!?…])\s+/);
  const kept: string[] = [];
  let length = 0;
  for (const part of parts) {
    if (kept.length >= sentences) break;
    if (length + part.length > chars && kept.length) break;
    kept.push(part);
    length += part.length + 1;
  }
  const out = kept.join(" ").trim();
  /* a cut that leaves a heading or one word behind is worse than no cut: two sentences minimum */
  return kept.length >= 2 && out.length >= 20 ? out : body;
}

/** Applied to the finished answer, in code, after the model wrote it. Deterministic on purpose:
 *  what a code promises must hold even when the model ignores the rule. */
export function enforceCode(
  code: Code,
  answer: string,
  evidence: string[] = [],
): { text: string; note?: string; changed: boolean } {
  if (code.effect === "shorten") {
    const short = shorten(answer);
    if (short !== answer) return { text: short, note: "Code /brief : la réponse a été ramenée à cinq phrases.", changed: true };
    return { text: answer, changed: false };
  }
  if (code.effect === "sources") {
    const sources = collectSources(evidence).filter((url) => !answer.includes(url));
    if (!sources.length) {
      const has = collectSources(evidence).length;
      return has
        ? { text: answer, changed: false }
        : { text: answer, note: "Code /sources : aucun outil n'a ouvert de page dans cette exécution — les affirmations sont donc dites non vérifiées.", changed: false };
    }
    const list = sources.slice(0, 8).map((url) => `- ${hostOf(url)} — ${url}`);
    return {
      text: `${answer.trim()}\n\n**Sources ouvertes pendant cette réponse**\n${list.join("\n")}`,
      note: `Code /sources : ${Math.min(sources.length, 8)} lien(s) réellement ouvert(s) par les outils ajouté(s) en bas.`,
      changed: true,
    };
  }
  return { text: answer, changed: false };
}

/* ── the proof, without a model ────────────────────────────────────────────────────────────────
 * Every claim above is checkable in code, so it is checked here, and /api/codes?selftest=1 exposes
 * it. A code whose rule got emptied in an edit, whose parser stopped matching, or whose deterministic
 * step stopped doing anything shows up as a failure instead of shipping quietly. */

/* Language purity is NOT checked here. The site's own gate (scripts/audit/audit_t164_darija.py) reads
 * every shipped string in src/** on every run, and it caught this file the first time it shipped —
 * duplicating its word list here would be a second copy to keep in sync, and a recogniser list living
 * in a file that also ships output text is exactly the confusion that gate exists to prevent. */

export type CodeCheck = { id: string; ok: boolean; detail: string };

export function codeSelftest(): CodeCheck[] {
  const checks: CodeCheck[] = [];
  for (const code of CODES) {
    const parsed = readCode(`/${code.id} construis-moi une page`);
    const problems: string[] = [];
    if (parsed.code?.id !== code.id) problems.push("le code n'est pas reconnu en tête de message");
    if (parsed.task !== "construis-moi une page") problems.push(`la tâche n'est pas isolée (« ${parsed.task} »)`);
    if (code.rule.length < 120) problems.push("la règle est trop courte pour changer un comportement");
    if (!codeBlock(code).includes(code.rule)) problems.push("le bloc envoyé au modèle perd la règle");
    checks.push({ id: code.id, ok: problems.length === 0, detail: problems.join(" · ") || "reconnu, règle injectée, premier pas présent" });
  }
  /* the two deterministic steps, on a sample that fails without them */
  const long = "Voici une réponse. Elle a une première phrase. Puis une deuxième. Une troisième suit. Une quatrième aussi. Une cinquième encore. Et une sixième qui doit tomber.";
  const brief = findCode("brief")!;
  const shortened = enforceCode(brief, long);
  checks.push({
    id: "brief→shorten",
    ok: shortened.text !== long && (shortened.text.match(/[.!?…](\s|$)/g) ?? []).length <= 5,
    detail: shortened.changed ? "cinq phrases conservées, la sixième tombée" : "la réponse n'a pas été raccourcie",
  });
  const sourceCode = findCode("sources")!;
  const withSources = enforceCode(sourceCode, "Le prix est de 3 000 MAD.", ["read_url (page lue): https://example.com/tarifs voir https://example.com/tarifs"]);
  checks.push({
    id: "sources→links",
    ok: withSources.text.includes("https://example.com/tarifs") && withSources.text !== "Le prix est de 3 000 MAD.",
    detail: withSources.changed ? "le lien réellement ouvert est ajouté et dédoublonné" : "aucun lien ajouté",
  });
  const noSource = enforceCode(sourceCode, "Le prix est de 3 000 MAD.", []);
  checks.push({
    id: "sources→honest",
    ok: /non vérifiées/.test(noSource.note ?? "") && !noSource.text.includes("http"),
    detail: "sans source, la réponse dit qu'elle n'est pas vérifiée au lieu d'inventer un lien",
  });
  checks.push({
    id: "aucun doublon",
    ok: new Set(CODES.map((code) => code.id)).size === CODES.length,
    detail: `${CODES.length} codes, ${new Set(CODES.map((code) => code.id)).size} identifiants distincts`,
  });
  return checks;
}
