import { KINDS, type Brief, type Idea, type Kind, type Mission } from "./types";

/* Les missions — une par livrable, et pas une de plus.
 *
 * Chaque mission nomme un outil qui existe (`src/agent/tools.ts`) ou déclare franchement qu'elle est
 * un brief remis à l'agent, parce qu'aucun outil ne fait ce travail. C'est la règle qui empêche
 * l'atelier de promettre un rendu qu'il ne sait pas produire : pas d'outil, pas d'exécution.
 *
 * Les besoins (`needs`) et les prix (`costs`) écrits ici ne sont qu'un repli : `src/atelier/run.ts`
 * les remplace par ceux de l'outil réel avant de lancer quoi que ce soit.
 */

type Spec = {
  tool: string;
  needs: number;
  costs: string[];
  /** where the deliverable lands, for the report */
  makes: string;
};

export const SPECS: Record<Kind, Spec> = {
  image: { tool: "generate_image", needs: 60, costs: ["image"], makes: "une image, ratio 16:9" },
  video: { tool: "generate_video", needs: 150, costs: ["video"], makes: "un plan de quelques secondes, 9:16" },
  film: { tool: "make_film", needs: 120, costs: ["site"], makes: "un film court monté dans la page" },
  site: { tool: "build_website", needs: 120, costs: ["site"], makes: "une page complète, HTML, sans dépendance" },
  app: { tool: "scaffold", needs: 8, costs: ["chat"], makes: "un squelette de projet Next, prêt à pousser" },
  algorithm: { tool: "run_code", needs: 20, costs: ["chat"], makes: "du code exécuté, avec sa sortie réelle" },
  plan: { tool: "", needs: 0, costs: [], makes: "un plan en trois étapes, remis à l'agent" },
  text: { tool: "", needs: 0, costs: [], makes: "un brief d'écriture, remis à l'agent" },
};

/** the English prompt an image or a video tool reads — the brief, not a mood */
function visualPrompt(brief: Brief, idea: Idea): string {
  const subject = idea.title.replace(/\s+/g, " ").trim();
  const wish = (brief.goal ?? brief.topic).replace(/\s+/g, " ").trim();
  return [
    `Editorial photograph for: ${wish}.`,
    `Subject taken from: ${subject}.`,
    "One idea only, a real place, natural light, no text, no logo, no watermark, no collage.",
    "Sharp, honest, shot on a 35mm lens.",
  ].join(" ");
}

/** the brief a writing mission hands to the agent, in the reader's language */
function writingBrief(brief: Brief, idea: Idea): string {
  const lang = brief.lang === "fr" ? "français" : brief.lang === "ar" ? "arabe" : "anglais";
  return [
    `Sujet : ${brief.topic}.`,
    brief.goal ? `But : ${brief.goal}.` : "",
    `Idée de départ (source la mieux notée) : ${idea.title} — ${idea.sources.join(", ")}.`,
    `Langue : ${lang}.`,
    "Rends : un titre, un chapeau de deux phrases, trois sections, et une phrase qui dit ce que la source ne prouve pas.",
    "Contrainte : aucun chiffre qui ne soit dans une source citée.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** the algorithm mission, when the caller pasted code worth running */
function algorithmArgs(brief: Brief, idea: Idea, code?: string): Record<string, unknown> {
  if (code) return { code, args: { topic: brief.topic }, session: "atelier" };
  return {
    /* no code was given: the atelier runs the scorer itself on the idea, which is real work */
    code:
      "const words = (t) => t.toLowerCase().split(/\\s+/).filter((w) => w.length > 3);\n" +
      "const topic = words(args.topic);\n" +
      "const title = words(args.title);\n" +
      "const hits = topic.filter((w) => title.includes(w)).length;\n" +
      "return { topic: topic.length, hits, ratio: topic.length ? Math.round((hits / topic.length) * 100) : 0 };",
    args: { topic: brief.topic, title: idea.title },
    session: "atelier",
  };
}

/** the mission list for one brief, in the order the person asked for the deliverable kinds */
export function buildMissions(brief: Brief, idea: Idea, options: { code?: string } = {}): Mission[] {
  const kinds = KINDS.filter((kind) => brief.kinds.includes(kind));
  const missions: Mission[] = [];

  for (const kind of kinds) {
    const spec = SPECS[kind];
    const id = `${kind === "app" ? "app" : kind}`;

    if (kind === "app") {
      /* an APK is not something this studio can build: it needs a JDK, an SDK and a signed keystore.
         So the mission builds the Next scaffold (real) and says plainly what remains for the store. */
      missions.push({
        id: `${id}-squelette`,
        kind,
        mode: "tool",
        tool: spec.tool,
        args: { stack: "next" },
        needs: spec.needs,
        costs: spec.costs,
        state: "planifiee",
      });
      missions.push({
        id: `${id}-apk`,
        kind,
        mode: "handoff",
        tool: "",
        args: {
          brief:
            "Emballer l'application : manifest PWA, icônes, mode hors ligne, puis la coquille native (Capacitor) et le keystore. " +
            "L'APK signé ne sort pas de ce bac à sable — il faut un JDK, le SDK Android et une clé de signature.",
        },
        needs: 0,
        costs: [],
        state: "planifiee",
      });
      continue;
    }

    if (kind === "algorithm") {
      missions.push({
        id,
        kind,
        mode: "tool",
        tool: spec.tool,
        args: algorithmArgs(brief, idea, options.code),
        needs: spec.needs,
        costs: spec.costs,
        state: "planifiee",
      });
      continue;
    }

    if (kind === "site") {
      missions.push({
        id,
        kind,
        mode: "tool",
        tool: spec.tool,
        args: {
          brief: [
            `Construis la page de : ${brief.topic}.`,
            brief.goal ? `But : ${brief.goal}.` : "",
            `Promesse tirée de : ${idea.title}.`,
            `Langue : ${brief.lang}.`,
            "Mobile d'abord, titres courts, un seul appel à l'action, le prix ou la prochaine étape visible sans faire défiler.",
          ]
            .filter(Boolean)
            .join(" "),
        },
        needs: spec.needs,
        costs: spec.costs,
        state: "planifiee",
      });
      continue;
    }

    if (kind === "image" || kind === "video") {
      missions.push({
        id,
        kind,
        mode: "tool",
        tool: spec.tool,
        args: { prompt: visualPrompt(brief, idea), ratio: kind === "image" ? "16:9" : "9:16" },
        needs: spec.needs,
        costs: spec.costs,
        state: "planifiee",
      });
      continue;
    }

    if (kind === "film") {
      missions.push({
        id,
        kind,
        mode: "tool",
        tool: spec.tool,
        args: { topic: `${brief.topic}. ${brief.goal ?? ""}. ${idea.title}`.trim(), style: "watercolor", shape: "9:16", seconds: 30 },
        needs: spec.needs,
        costs: spec.costs,
        state: "planifiee",
      });
      continue;
    }

    /* text and plan have no tool: a brief goes to the agent, and the atelier says so */
    missions.push({
      id,
      kind,
      mode: "handoff",
      tool: "",
      args: { brief: writingBrief(brief, idea) },
      needs: 0,
      costs: [],
      state: "planifiee",
    });
  }

  return missions;
}

/** what one run is going to cost and take, before a single call is made */
export function estimate(missions: Mission[]): { seconds: number; costs: string[] } {
  const seconds = missions.reduce((total, mission) => total + mission.needs, 0);
  const costs = [...new Set(missions.flatMap((mission) => mission.costs))];
  return { seconds, costs };
}
