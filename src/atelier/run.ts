import { buildMissions, estimate } from "./missions";
import { receiptMarkdown } from "./receipt";
import { trailMarkdown } from "./trail";
import { MANIFESTS } from "@/services/manifest-data";
import { pickIdea, rank } from "./score";
import { STAGES, type AtelierRun, type Audit, type Brief, type Mission, type Source, type StageId } from "./types";

/* Le chef d'orchestre — sept étapes, dans l'ordre, avec les outils du studio.
 *
 * Ce fichier ne connaît ni base, ni clé, ni réseau : il reçoit trois ports (`search`, `brain`, `call`)
 * et il les appelle. C'est ce qui rend le workflow testable sans rien dépenser — `atelier_unit.mts`
 * le fait tourner avec des doublures et vérifie que chaque étape, y compris ses échecs, se comporte.
 *
 * Règle de conduite, la même que partout ailleurs dans le dépôt : une étape qui échoue est écrite
 * comme un échec. Elle ne devient jamais une ligne de rapport « livré ».
 */

export type ToolReply = {
  ok: boolean;
  summary: string;
  artifact?: { kind: string; url?: string; html?: string; text?: string };
};

export type Ports = {
  /** the web: news + encyclopaedia, already trimmed to sources */
  search: (query: string, lang: Brief["lang"]) => Promise<Source[]>;
  /** what this account already knows (books, notes, the studio library) */
  brain?: (query: string) => Promise<Source[]>;
  /** run one real tool by name */
  call: (tool: string, args: Record<string, unknown>) => Promise<ToolReply>;
  now?: () => number;
};

export type Options = {
  /** false → plan only: research and missions are written, nothing is produced, nothing is billed */
  execute: boolean;
  /** pasted code for the algorithm mission */
  code?: string;
  /** stops the run cleanly when the function's time is nearly gone */
  deadline?: () => number;
  /** a previous attempt to continue: its stages 1–4 are kept, and only the missions still waiting
   *  are launched. This is what makes a course survive a function killed by maxDuration. */
  resumeFrom?: AtelierRun;
  /** called after every mission, so the state on disk is never older than the last decision */
  checkpoint?: (run: AtelierRun) => Promise<void>;
};

function blankStages() {
  return STAGES.map((stage) => ({ id: stage.id, state: "attente" as const, ms: 0, note: "" }));
}

function setStage(run: AtelierRun, id: StageId, patch: Partial<AtelierRun["stages"][number]>) {
  run.stages = run.stages.map((stage) => (stage.id === id ? { ...stage, ...patch } : stage));
}

async function timed<T>(now: () => number, work: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const started = now();
  const value = await work();
  return { value, ms: Math.round(now() - started) };
}

/** Search the subject, not the editorial instructions. The goal still drives the deliverables below,
 * but words such as « compare », « real sources » and « honestly » must not retrieve the evidence. */
export function queries(brief: Brief): string[] {
  return [brief.topic.trim()].filter(Boolean);
}

/** run the seven stages. Never throws for a tool failure: it records it. */
export async function runAtelier(brief: Brief, ports: Ports, options: Options): Promise<AtelierRun> {
  const now = ports.now ?? Date.now;

  /* Reprise : la course a déjà ses sources, son idée et ses missions. On ne refait pas la recherche
   * — elle coûterait du temps et changerait l'idée retenue, donc les missions, donc le prix. */
  if (options.resumeFrom) {
    const previous = options.resumeFrom;
    const run: AtelierRun = {
      ...previous,
      stages: previous.stages.map((stage) => ({ ...stage })),
      missions: previous.missions.map((mission) => ({ ...mission })),
      errors: [...previous.errors],
    };
    await produceAndPack(run, ports, options, now);
    return run;
  }

  const run: AtelierRun = {
    id: `atelier-${Math.random().toString(36).slice(2, 10)}`,
    brief,
    stages: blankStages(),
    sources: [],
    scored: [],
    ideas: [],
    picked: null,
    missions: [],
    audits: [],
    report: "",
    errors: [],
  };

  /* ── 1. recherche ─────────────────────────────────────────────────────── */
  const research = await timed(now, async () => {
    const found: Source[] = [];
    for (const query of queries(brief)) {
      try {
        found.push(...(await ports.search(query, brief.lang)));
      } catch (error) {
        run.errors.push(`web_search « ${query} » : ${(error as Error).message}`);
      }
    }
    if (ports.brain) {
      try {
        found.push(...(await ports.brain(brief.topic)));
      } catch (error) {
        run.errors.push(`brain_search : ${(error as Error).message}`);
      }
    }
    return found;
  });
  run.sources = research.value;
  setStage(run, "recherche", {
    state: research.value.length ? "fait" : "rate",
    ms: research.ms,
    note: research.value.length
      ? `${research.value.length} sources lues, ${queries(brief).length} requête(s)${ports.brain ? " + la bibliothèque du compte" : ""}`
      : "aucune source ramenée — le tri n'a rien à noter",
  });
  if (!research.value.length) {
    setStage(run, "tri", { state: "saute", note: "sauté : pas de source" });
    setStage(run, "choix", { state: "saute", note: "sauté : pas de source" });
    setStage(run, "missions", { state: "saute", note: "sauté : pas d'idée à équiper" });
    setStage(run, "production", { state: "saute", note: "sauté" });
    setStage(run, "audit", { state: "saute", note: "sauté" });
    setStage(run, "paquet", { state: "fait", ms: 0, note: "rapport d'échec : la recherche n'a rien rendu" });
    run.report = failureReport(brief, run);
    return run;
  }

  /* ── 2. tri ───────────────────────────────────────────────────────────── */
  const tri = await timed(now, async () => rank(brief, research.value));
  run.scored = tri.value;
  setStage(run, "tri", {
    state: "fait",
    ms: tri.ms,
    note: `${tri.value.length} sources notées ; la meilleure à ${tri.value[0]?.score ?? 0}/100`,
  });

  /* ── 3. choix ─────────────────────────────────────────────────────────── */
  const choice = await timed(now, async () => pickIdea(brief, tri.value));
  run.ideas = choice.value.ideas;
  run.picked = choice.value.picked;
  setStage(run, "choix", {
    state: run.picked ? "fait" : "rate",
    ms: choice.ms,
    note: run.picked ? `« ${run.picked.title} » l'emporte à ${run.picked.score}/100` : "aucune idée retenue",
  });
  if (!run.picked) {
    /* A topical veto is a completed, honest negative result — not a course still waiting for
     * production. No mission, tool or paid step may be launched from an unrelated source. */
    setStage(run, "missions", { state: "saute", note: "sauté : aucune idée retenue après le tri" });
    setStage(run, "production", { state: "saute", note: "sauté : aucune idée à produire" });
    setStage(run, "audit", { state: "saute", note: "sauté : rien à relire" });
    setStage(run, "paquet", { state: "fait", note: "rapport d'échec : aucune idée retenue" });
    run.report = failureReport(brief, run);
    return run;
  }

  /* ── 4. missions ──────────────────────────────────────────────────────── */
  const built = await timed(now, async () => buildMissions(brief, run.picked!, { code: options.code }));
  run.missions = built.value;
  const bill = estimate(built.value);
  /* Every mission must fall inside an offer's manifest. The kinds with no offer are the ones the
   * atelier does for free (a plan, a run of the caller's code) — and the note says so, instead of
   * letting a visitor believe they are being charged for them. */
  const offered = new Set(Object.values(MANIFESTS).flatMap((manifest) => manifest.kinds));
  const free = built.value.filter((mission) => !offered.has(mission.kind));
  setStage(run, "missions", {
    state: "fait",
    ms: built.ms,
    note: `${built.value.length} missions · ${bill.seconds} s estimées · ${bill.costs.length ? bill.costs.join(", ") : "aucun coût"}${
      free.length
        ? ` · ${free.length} hors catalogue, donc offerte(s) : ${[...new Set(free.map((mission) => mission.kind))].join(", ")}`
        : " · toutes dans un manifeste"
    }`,
  });

  await produceAndPack(run, ports, options, now);
  return run;
}

async function produceAndPack(run: AtelierRun, ports: Ports, options: Options, now: () => number): Promise<void> {
  /* ── 5. production ────────────────────────────────────────────────────── */
  if (!options.execute) {
    setStage(run, "production", {
      state: "saute",
      ms: 0,
      note: "mode plan : rien n'est produit, rien n'est facturé. Relancez avec « exécuter ».",
    });
    setStage(run, "audit", { state: "saute", note: "sauté : rien à relire" });
  } else {
    const produced = await timed(now, async () => {
      /* Only the missions still waiting are launched: on a resume, everything already decided
       * (delivered, failed, handed off) comes back from the checkpoint and is never paid twice. */
      const queue = run.missions.filter((mission) => mission.state === "planifiee");
      const decisions = new Map<string, Mission>();
      const settle = async (mission: Mission) => {
        decisions.set(mission.id, mission);
        run.missions = run.missions.map((entry) => decisions.get(entry.id) ?? entry);
        await options.checkpoint?.(run);
      };

      /* Circuit breaker, the one the article says frameworks forget: two failures in a row and the
       * atelier stops delegating to tools. It keeps going on the handoff missions (they cost nothing)
       * and every skipped mission says why, so the report can show a run that stopped on purpose
       * instead of a run that burned the budget on a tool that was never going to work. */
      let streak = 0;
      let tripped = false;
      for (const mission of queue) {
        if (mission.mode === "handoff") {
          await settle({ ...mission, state: "passe", summary: "brief remis à l'agent : aucun outil ne fait ce travail" });
          continue;
        }
        if (tripped) {
          await settle({ ...mission, state: "passe", summary: "disjoncteur ouvert : deux échecs de suite, l'atelier n'appelle plus d'outil" });
          continue;
        }
        if (options.deadline && options.deadline() - Date.now() < mission.needs * 1000) {
          /* Not run at all — so it stays `planifiee`, and the course is resumable as it stands. */
          await settle({ ...mission, state: "planifiee", summary: "reportée : temps restant insuffisant — la course est reprenable telle quelle" });
          continue;
        }
        try {
          const reply = await ports.call(mission.tool, mission.args);
          await settle({
            ...mission,
            state: reply.ok ? "faite" : "ratee",
            summary: reply.summary,
            artifact: reply.artifact,
          });
          if (!reply.ok) run.errors.push(`${mission.tool} (${mission.id}) : ${reply.summary}`);
          streak = reply.ok ? 0 : streak + 1;
          if (streak >= 2 && !tripped) {
            tripped = true;
            run.errors.push("disjoncteur : deux outils ont échoué de suite, les missions suivantes ne sont pas lancées");
          }
        } catch (error) {
          await settle({ ...mission, state: "ratee", summary: (error as Error).message });
          run.errors.push(`${mission.tool} (${mission.id}) : ${(error as Error).message}`);
          streak += 1;
          if (streak >= 2 && !tripped) {
            tripped = true;
            run.errors.push("disjoncteur : deux outils ont échoué de suite, les missions suivantes ne sont pas lancées");
          }
        }
      }
      return run.missions;
    });
    run.missions = produced.value;
    const risky = produced.value.some((mission) => (mission.summary ?? "").startsWith("disjoncteur"));
    const ok = produced.value.filter((mission) => mission.state === "faite").length;
    const handed = produced.value.filter((mission) => mission.state === "passe").length;
    const later = produced.value.filter((mission) => mission.state === "planifiee").length;
    const failed = produced.value.filter((mission) => mission.state === "ratee").length;
    setStage(run, "production", {
      state: ok ? "fait" : produced.value.length ? "rate" : "saute",
      ms: produced.ms,
      note: `${ok} livrée(s) · ${handed} remise(s) · ${failed} échec(s)${later ? ` · ${later} reportée(s) — reprenable` : ""}${risky ? " · disjoncteur ouvert" : ""}`,
    });

    /* ── 6. audit ───────────────────────────────────────────────────────── */
    const audits = await timed(now, async () => auditAll(ports, run.missions));
    run.audits = audits.value;
    const checked = audits.value.filter((audit) => audit.kind !== "none").length;
    setStage(run, "audit", {
      state: checked ? (audits.value.every((audit) => audit.kind === "none" || audit.ok) ? "fait" : "rate") : "saute",
      ms: audits.ms,
      note: checked
        ? `${checked} contrôle(s) : ${audits.value.filter((audit) => audit.kind !== "none" && audit.ok).length} vert(s)`
        : "aucun livrable n'a de contrôle automatique — écrit dans le rapport",
    });
  }

  /* ── 7. paquet ────────────────────────────────────────────────────────── */
  /* the trail needs the audits, so it is written here and handed to the report */
  run.trail = trailMarkdown(run).join("\n");
  const pack = await timed(now, async () => buildReport(run));
  run.report = pack.value;
  setStage(run, "paquet", {
    state: "fait",
    ms: pack.ms,
    note: `${run.report.split("\n").length} lignes de rapport, ${run.errors.length} échec(s) nommé(s)`,
  });

}

/** what can be checked for each kind of deliverable — and what cannot, said out loud */
async function auditAll(ports: Ports, missions: Mission[]): Promise<Audit[]> {
  const audits: Audit[] = [];
  for (const mission of missions) {
    if (mission.mode === "handoff" || mission.state !== "faite") continue;
    const artifact = mission.artifact;

    if (artifact?.html) {
      const design = await ports.call("design_review", { html: artifact.html }).catch((error: Error) => ({
        ok: false,
        summary: error.message,
      }));
      audits.push({
        target: mission.id,
        kind: "design",
        tool: "design_review",
        ok: design.ok,
        note: design.summary,
      });
      const verify = await ports.call("verify", { html: artifact.html, note: "page produite par l'atelier" }).catch(
        (error: Error) => ({ ok: false, summary: error.message }),
      );
      audits.push({ target: mission.id, kind: "verify", tool: "verify", ok: verify.ok, note: verify.summary });
      continue;
    }

    if (artifact?.url && /^https?:/.test(artifact.url)) {
      const seo = await ports.call("seo_audit", { url: artifact.url }).catch((error: Error) => ({
        ok: false,
        summary: error.message,
      }));
      audits.push({ target: mission.id, kind: "seo", tool: "seo_audit", ok: seo.ok, note: seo.summary });
      continue;
    }

    audits.push({
      target: mission.id,
      kind: "none",
      tool: "",
      ok: true,
      note: "pas de contrôle automatique pour ce format : l'atelier ne prétend pas l'avoir relu",
    });
  }
  return audits;
}

const STAGE_TITLE: Record<StageId, string> = {
  recherche: "Recherche",
  tri: "Tri",
  choix: "Choix",
  missions: "Missions",
  production: "Production",
  audit: "Audit",
  paquet: "Paquet",
};

function failureReport(brief: Brief, run: AtelierRun): string {
  return [
    `# Atelier — ${brief.topic}`,
    "",
    "## Ce qui n'a pas marché",
    run.sources.length
      ? "- La recherche a ramené des sources, mais aucune idée n'a pu être retenue."
      : "- La recherche n'a rien rendu : aucune source n'a été lue, donc rien n'a été noté, donc rien n'a été produit.",
    "",
    "## Les erreurs, telles quelles",
    ...(run.errors.length
      ? run.errors.map((error) => `- ${error}`)
      : [run.sources.length
        ? "- (aucune erreur technique : les sources candidates n'ont pas passé le filtre de pertinence)"
        : "- (aucune erreur levée : les moteurs ont rendu une liste vide)"]),
    "",
    "Rien n'est inventé pour remplir ce rapport. Relancez avec un sujet plus précis, ou une autre source.",
  ].join("\n");
}

function buildReport(run: AtelierRun): string {
  const { brief } = run;
  const lines: string[] = [
    `# Atelier — ${brief.topic}`,
    "",
    brief.goal ? `**But** : ${brief.goal}` : "",
    `**Langue** : ${brief.lang} · **Livrables demandés** : ${brief.kinds.join(", ")}`,
    "",
    "## Les sept étapes",
    ...run.stages.map((stage) => `- **${STAGE_TITLE[stage.id]}** — ${stage.state}${stage.ms ? ` · ${stage.ms} ms` : ""}${stage.note ? ` · ${stage.note}` : ""}`),
    "",
    "## La recherche retenue",
    ...run.scored.slice(0, 5).map(
      (entry) =>
        `- **${entry.score}/100** — [${entry.source.title}](${entry.source.url}) · terme ${entry.why.term} · profondeur ${entry.why.depth} · moteur ${entry.why.engine} · fraîcheur ${entry.why.recency}`,
    ),
    "",
  ];

  if (run.picked) {
    lines.push("## L'idée retenue", `**${run.picked.title}** — ${run.picked.score}/100`, "", run.picked.angle, "");
  }

  if (run.missions.length) {
    lines.push("## Les missions");
    for (const mission of run.missions) {
      const where = mission.mode === "handoff" ? "brief remis à l'agent" : `outil \`${mission.tool}\``;
      lines.push(`- **${mission.id}** · ${mission.kind} · ${where} · ${mission.needs} s · ${mission.state}`);
      if (mission.summary) lines.push(`  - ${mission.summary}`);
      const url = mission.artifact?.url;
      if (url) lines.push(`  - livrable : ${url}`);
      const html = mission.artifact?.html;
      if (html) lines.push(`  - page de ${Math.round(html.length / 1024)} Ko, HTML autonome`);
    }
    lines.push("");
  }

  if (run.audits.length) {
    lines.push("## L'audit");
    for (const audit of run.audits) {
      lines.push(`- **${audit.target}** · ${audit.kind === "none" ? "non contrôlé" : audit.tool} · ${audit.ok ? "vert" : "rouge"} — ${audit.note}`);
    }
    lines.push("");
  }

  lines.push(...receiptMarkdown(run));
  lines.push("");
  lines.push(...(run.trail ? run.trail.split("\n") : []));
  lines.push("");

  lines.push("## Les échecs, nommés");
  lines.push(...(run.errors.length ? run.errors.map((error) => `- ${error}`) : ["- aucun"]));
  return lines.filter((line) => line !== undefined).join("\n");
}
