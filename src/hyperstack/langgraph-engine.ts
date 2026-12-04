/* src/hyperstack/langgraph-engine.ts
 * Moteur Cyclique d'Agents « LangGraph Self-Correction » :
 * Exécute un graphe d'états cyclique réel (`StateGraph`) :
 *   [1. Planner] ──▶ [2. Coder] ──▶ [3. Sandbox Verifier (VM/Syntax/Tests)]
 *                         ▲                          │
 *                         └─── [4. Self-Healer] ◀────┘ (si erreur détectée, boucle auto ≤ maxCycles)
 *                                                    ▼
 *                                            [5. L-Hadaf Output]
 *
 * Prend aussi en charge un code volontairement buggé fourni par l'utilisateur (`brokenCode`)
 * pour démontrer visuellement la détection d'erreur au Cycle 1 et la réparation autonome au Cycle 2.
 */

import vm from "node:vm";

import { routeChatComplete } from "@/router/engine";

export type GraphNodeId = "planner" | "coder" | "verifier" | "healer" | "output";

export interface LangGraphStepLog {
  cycle: number;
  node: GraphNodeId;
  status: "ok" | "fail" | "healed";
  title: string;
  detail: string;
  ms: number;
}

export interface VerificationResult {
  passed: boolean;
  logs: string[];
  errors: string[];
}

export interface LangGraphRunResult {
  ok: boolean;
  language: "javascript" | "html";
  cyclesUsed: number;
  maxCycles: number;
  selfHealed: boolean;
  plan: string[];
  finalCode: string;
  verification: VerificationResult;
  trace: LangGraphStepLog[];
  model: string;
  totalMs: number;
}

/** Vérificateur réel côté serveur : compile ET exécute le code JavaScript dans une sandbox `node:vm`
 *  avec timeout strict de 800 ms, capture `console.log` et vérifie qu'aucune exception ni `assert` n'échoue.
 */
export function verifyGeneratedCode(
  code: string,
  language: "javascript" | "html"
): VerificationResult {
  const logs: string[] = [];
  const errors: string[] = [];
  const trimmed = code.trim();

  if (!trimmed) {
    return { passed: false, logs, errors: ["Code vide généré."] };
  }

  if (language === "html") {
    if (!/<html|<body|<div|<main|<section/i.test(trimmed)) {
      errors.push("Structure HTML absente (<main>, <section> ou <div> requis).");
    }
    const scriptMatches = [...trimmed.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
    for (let i = 0; i < scriptMatches.length; i++) {
      const js = scriptMatches[i][1]?.trim();
      if (!js) continue;
      try {
        new vm.Script(js, { filename: `inline-script-${i + 1}.js` });
        logs.push(`Script inline #${i + 1} : syntaxe JS valide.`);
      } catch (err) {
        errors.push(
          `Erreur de syntaxe dans <script #${i + 1}> : ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
    return { passed: errors.length === 0, logs, errors };
  }

  // Vérification syntaxique + exécution réelle dans un bac à sable isolé `node:vm`
  try {
    const script = new vm.Script(trimmed, { filename: "langgraph-candidate.js" });
    const sandboxConsole = {
      log: (...args: unknown[]) => logs.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" ")),
      error: (...args: unknown[]) => errors.push(args.map(String).join(" ")),
      assert: (cond: unknown, msg?: string) => {
        if (!cond) throw new Error(`Assertion failed: ${msg || "condition === false"}`);
      },
    };
    const context = vm.createContext({
      console: sandboxConsole,
      Math,
      Date,
      JSON,
      Array,
      Object,
      String,
      Number,
      Boolean,
      Map,
      Set,
      RegExp,
      Error,
      TypeError,
      RangeError,
      assert: (cond: unknown, msg?: string) => {
        if (!cond) throw new Error(`Assertion échouée : ${msg || "false"}`);
      },
    });
    script.runInContext(context, { timeout: 800 });
  } catch (err) {
    errors.push(err instanceof Error ? `${err.name}: ${err.message}` : String(err));
  }

  return { passed: errors.length === 0, logs: logs.slice(0, 12), errors };
}

function extractCleanCode(raw: string): string {
  const fenced = raw.match(/```(?:javascript|js|html|ts)?\s*\n([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  return raw.replace(/^```[\w-]*\s*|\s*```$/g, "").trim();
}

export async function runLangGraphSelfHeal(params: {
  task: string;
  brokenCode?: string;
  language?: "javascript" | "html";
  maxCycles?: number;
  signal?: AbortSignal;
}): Promise<LangGraphRunResult> {
  const started = Date.now();
  const maxCycles = Math.min(Math.max(params.maxCycles ?? 3, 1), 4);
  const language: "javascript" | "html" =
    params.language ?? (/\b(html|page web|landing|interface)\b/i.test(params.task) ? "html" : "javascript");
  const trace: LangGraphStepLog[] = [];
  let lastModel = "auto";

  // ── Nœud 1 : PLANNER ──
  const tPlan = Date.now();
  const plan = [
    `Analyser l'objectif : "${params.task.slice(0, 90)}"`,
    language === "javascript"
      ? "Générer le code JavaScript autonome + au moins 3 tests auto-exécutés (`assert(...)` + `console.log(...)`)."
      : "Générer le document HTML complet avec `<script>` interactif sans erreur syntaxique.",
    "Exécuter le candidat dans la sandbox `node:vm` (timeout 800ms) et boucler sur `Self-Healer` si une erreur survient.",
  ];
  trace.push({
    cycle: 1,
    node: "planner",
    status: "ok",
    title: "1. Planner (Décomposition & Assertions)",
    detail: plan.join(" · "),
    ms: Date.now() - tPlan,
  });

  let candidateCode = params.brokenCode?.trim() ?? "";
  let selfHealed = false;
  let verification: VerificationResult = { passed: false, logs: [], errors: [] };
  let cycle = 1;

  for (; cycle <= maxCycles; cycle++) {
    // ── Nœud 2 / 4 : CODER (Cycle 1 sans brokenCode) ou HEALER (Cycles suivants) ──
    if (cycle === 1 && candidateCode) {
      trace.push({
        cycle,
        node: "coder",
        status: "ok",
        title: "2. Code Initial reçu (Inspection du candidat)",
        detail: `${candidateCode.split("\n").length} ligne(s) soumise(s) au vérificateur VM.`,
        ms: 1,
      });
    } else if (cycle === 1) {
      const tCode = Date.now();
      const prompt =
        language === "javascript"
          ? `Écris UNIQUEMENT un bloc \`\`\`javascript autonome (aucun import externe ni DOM navigateur) qui résout la demande suivante ET inclut à la fin 3 appels \`assert(condition, "message")\` + \`console.log(...)\` prouvant que le code marche sur des cas réels et cas limites.\n\nDemande : ${params.task}`
          : `Écris UNIQUEMENT un bloc \`\`\`html complet et autonome avec CSS et <script> valide qui réalise : ${params.task}`;

      const gen = await routeChatComplete(
        "auto",
        [{ role: "user", content: prompt }],
        { maxTokens: 1100, temperature: 0.2, signal: params.signal }
      );
      lastModel = gen.model;
      candidateCode = extractCleanCode(gen.content);
      trace.push({
        cycle,
        node: "coder",
        status: "ok",
        title: "2. Coder (Génération initiale)",
        detail: `${candidateCode.split("\n").length} lignes générées via ${gen.model}.`,
        ms: Date.now() - tCode,
      });
    } else {
      // Nœud 4 : SELF-HEALER — répare l'erreur exacte capturée par le vérificateur VM
      const tHeal = Date.now();
      selfHealed = true;
      const healPrompt = `Tu es le nœud Self-Healer d'un graphe LangGraph.
Le code suivant a ÉCHOUÉ lors de son exécution dans la sandbox avec cette erreur exacte :
ERREUR : ${verification.errors.join(" | ")}

Objectif attendu : ${params.task}

CODE DÉFAILLANT :
\`\`\`${language}
${candidateCode}
\`\`\`

Corrige la cause racine du bug et renvoie UNIQUEMENT le bloc \`\`\`${language} complet corrigé (avec ses assertions \`assert(...)\` et \`console.log(...)\` qui passent à 100%).`;

      const healed = await routeChatComplete(
        "auto",
        [{ role: "user", content: healPrompt }],
        { maxTokens: 1100, temperature: 0.15, signal: params.signal }
      );
      lastModel = healed.model;
      candidateCode = extractCleanCode(healed.content);
      trace.push({
        cycle,
        node: "healer",
        status: "healed",
        title: `4. Self-Healer (Cycle ${cycle} — Réparation autonome)`,
        detail: `Patch appliqué par ${healed.model} suite à : ${verification.errors[0] ?? "erreur"}.`,
        ms: Date.now() - tHeal,
      });
    }

    // ── Nœud 3 : VERIFIER (Exécution réelle dans `node:vm`) ──
    const tVer = Date.now();
    verification = verifyGeneratedCode(candidateCode, language);
    trace.push({
      cycle,
      node: "verifier",
      status: verification.passed ? "ok" : "fail",
      title: `3. Sandbox Verifier (Cycle ${cycle})`,
      detail: verification.passed
        ? `✅ 0 erreur · Sortie VM : ${verification.logs.join(" | ") || "exécution propre"}`
        : `❌ Échec détecté : ${verification.errors.join(" | ")} → retour automatique vers Self-Healer`,
      ms: Date.now() - tVer,
    });

    if (verification.passed) break;
  }

  const cyclesUsed = Math.min(cycle, maxCycles);
  trace.push({
    cycle: cyclesUsed,
    node: "output",
    status: verification.passed ? "ok" : "fail",
    title: "5. L-Hadaf (Livrable Vérifié)",
    detail: verification.passed
      ? selfHealed
        ? `Code auto-réparé et validé en ${cyclesUsed} cycle(s).`
        : `Code validé dès le 1er cycle.`
      : `Limite de ${maxCycles} cycles atteinte.`,
    ms: 1,
  });

  return {
    ok: verification.passed,
    language,
    cyclesUsed,
    maxCycles,
    selfHealed,
    plan,
    finalCode: candidateCode,
    verification,
    trace,
    model: lastModel,
    totalMs: Date.now() - started,
  };
}
