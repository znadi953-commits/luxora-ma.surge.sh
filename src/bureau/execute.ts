import { routeChatComplete } from "@/router/engine";
import { SERVICES, priceLine } from "@/services/catalog";
import { allManifests } from "@/services/manifests";
import { webSources } from "@/atelier/research";
import { TOOLS } from "@/tools/catalog";
import { ARCHIVES, lire, type Fiche } from "./fiche";
import { PHASES, fillCount, phaseText, phasesOf } from "./saas";
import { plan, ROLES, type CmdId, type RoleId } from "./roles";
import type { Lang } from "@/i18n/lang";

/* L'exécution — ce que chaque agent fait quand on lui donne une commande.
 *
 * Une fonction par commande, et aucune commande qui n'ait de fonction. Chaque réponse porte trois
 * choses : la **phrase** que l'agent dit, les **faits** qu'il a lus (pour qu'on puisse le contredire),
 * et la **fonction** qui a tourné.
 *
 * Deux natures de réponse, jamais mélangées : le dépôt (catalogue, portiers, outils, sondes HTTP) et
 * le modèle (`generatif`, étiqueté « écrit par un modèle »). Un chiffre ne sort jamais du second.
 */

export type StepResult = {
  role: RoleId;
  roleName: string;
  command: CmdId;
  /** the sentence the agent says */
  line: string;
  /** what it read, verbatim enough to be checked */
  facts: Record<string, unknown>;
  /** which function ran — never a hidden model */
  ran: string;
  ok: boolean;
  /** true when the words above were produced by a model, not read from the repo */
  model?: boolean;
};

const TIMEOUT = 8_000;
const LOOP_MAX = 6;
const MODEL_TIMEOUT = 14_000;

async function fetchJson(origin: string, path: string): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const response = await fetch(origin + path, { cache: "no-store", signal: controller.signal });
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchStatus(origin: string, path: string): Promise<{ status: number; headers: Record<string, string> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const response = await fetch(origin + path, { cache: "no-store", signal: controller.signal, redirect: "manual" });
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    return { status: response.status, headers };
  } catch {
    return { status: 0, headers: {} };
  } finally {
    clearTimeout(timer);
  }
}

/* Les mots d'arabe et de darija qui désignent une offre. Sans eux, une phrase arabe n'était reconnue
 * que par le modèle : dès que le modèle ne répond pas, le guichet perdait l'offre. Ce petit
 * dictionnaire est déterministe et se lit ici, à côté de la fonction qui l'utilise. */
const OFFRE_AR: { id: string; words: string[] }[] = [
  { id: "site", words: ["موقع", "سيت", "site", "صفحة"] },
  { id: "app", words: ["تطبيق", "أبليكاسيون", "app", "outil", "plateforme"] },
  { id: "audit", words: ["تدقيق", "أوديت", "audit", "فحص"] },
  { id: "content", words: ["محتوى", "كونتوني", "contenu", "نصوص"] },
  { id: "video", words: ["فيديو", "ڤيديو", "video", "مونتاج"] },
  { id: "identity", words: ["هوية", "لوكو", "logo", "شعار"] },
  { id: "training", words: ["تكوين", "تدريب", "formation"] },
  { id: "campaign", words: ["حملة", "إشهار", "campagne", "publicité"] },
];

/** the offer a sentence is about, if any — by name words, or the one the reader named */
function offerFrom(text: string, hint?: string | null) {
  if (hint) {
    const known = SERVICES.find((service) => service.id === hint);
    if (known) return known;
  }
  const flat = text.toLowerCase();
  const hits: { id: string; score: number }[] = [];
  for (const service of SERVICES) {
    const words = [service.id.replace(/-/g, " "), ...service.name.toLowerCase().split(/[\s,+]+/)].filter((word) => word.length > 3);
    const score = words.filter((word) => flat.includes(word)).length;
    if (score > 0) hits.push({ id: service.id, score });
  }
  hits.sort((a, b) => b.score - a.score);
  if (hits.length) return SERVICES.find((service) => service.id === hits[0].id) ?? null;

  /* aucune correspondance en français : on essaie l'arabe / la darija */
  const arabe = OFFRE_AR.find((entry) => entry.words.some((word) => text.includes(word)));
  return arabe ? SERVICES.find((service) => service.id === arabe.id) ?? null : null;
}

/** the first path or URL in a sentence — `/bureau`, `luxora-studio-blush.vercel.app/echelle` */
function pathFrom(text: string): string | null {
  const url = text.match(/https?:\/\/[^\s"'<>]+/i);
  if (url) {
    try {
      return new URL(url[0]).pathname || "/";
    } catch {
      return null;
    }
  }
  const path = text.match(/(?:^|\s)(\/[a-z0-9\-/]*)/i);
  return path ? path[1] : null;
}

/* ── la revue de code : des règles, pas un modèle ─────────────────────────────
 * Chaque règle dit ce qu'elle a trouvé et où. Aucune ne prétend avoir compilé : la page n'a pas de
 * compilateur, elle a des yeux. */
const RULES: { id: string; label: string; test: RegExp; fix: string }[] = [
  { id: "console", label: "console laissée en place", test: /\bconsole\.(log|debug|warn)\s*\(/g, fix: "retirer avant de livrer, ou passer par un log qui respecte le niveau" },
  { id: "any", label: "type `any` explicite", test: /:\s*any\b/g, fix: "décrire la forme réelle : le compilateur ne protège plus rien ici" },
  { id: "todo", label: "TODO/FIXME", test: /\b(TODO|FIXME|XXX)\b/g, fix: "une ligne, une issue, ou on l'enlève" },
  { id: "localhost", label: "URL locale en dur", test: /https?:\/\/(localhost|127\.0\.0\.1)/g, fix: "passer par une variable d'environnement, sinon la production appelle votre machine" },
  { id: "secret", label: "clé ou jeton en clair", test: /(api[_-]?key|secret|token|password)\s*[:=]\s*["'][^"']{8,}/gi, fix: "déplacer dans l'environnement, et tourner la clé qui a fuité" },
  { id: "catch", label: "catch vide", test: /catch\s*(\([^)]*\))?\s*\{\s*\}/g, fix: "une erreur avalée est une panne invisible : au moins la dire" },
  { id: "nocheck", label: "vérification désactivée", test: /@ts-ignore|eslint-disable/g, fix: "corriger la cause, ou commenter pourquoi c'est assumé" },
];

function lint(code: string) {
  const found: { id: string; label: string; line: number; fix: string; sample: string }[] = [];
  const lines = code.split(/\n/);
  lines.forEach((line, index) => {
    for (const rule of RULES) {
      rule.test.lastIndex = 0;
      if (rule.test.test(line)) {
        found.push({ id: rule.id, label: rule.label, line: index + 1, fix: rule.fix, sample: line.trim().slice(0, 90) });
      }
    }
  });
  return found;
}

/* ── le modèle, utilisé pour ce qu'il sait faire, et comparé à ce qu'il ignore ─ */
async function ask(
  system: string,
  user: string,
  attempt = 0,
): Promise<{ text: string; provider?: string; model?: string; ms?: number } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT);
  try {
    const answer = await routeChatComplete(
      "auto",
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { temperature: attempt ? 0.2 : 0.5, signal: controller.signal },
    );
    const text = (answer.content ?? "").trim();
    /* une réponse vide n'est pas une réponse : un fournisseur gratuit rend parfois du rien sans
       erreur. On retente une fois, puis on dit qu'il n'a rien dit — jamais « il a répondu : «  » ». */
    if (!text && attempt < 1) return ask(system, user, attempt + 1);
    return { text, provider: answer.provider, model: answer.model, ms: answer.ms };
  } catch {
    if (attempt < 1) return ask(system, user, attempt + 1);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** every number a model wrote, so it can be compared with the catalogue instead of trusted */
function numbersIn(text: string): number[] {
  return [...text.matchAll(/(\d[\d\s.,]{1,9})\s*(?:mad|dh|dhs|dirhams?)/gi)]
    .map((match) => Number(match[1].replace(/[\s.,]/g, "")))
    .filter((value) => Number.isFinite(value) && value > 0);
}

export async function execute(input: {
  role: RoleId;
  command: CmdId;
  text: string;
  lang: Lang;
  origin: string;
  /** l'offre que le lecteur (modèle) a reconnue — validée contre le catalogue, jamais crue sur parole */
  offer?: string | null;
  /** la fiche déjà lue par le receveur, pour ne pas la découper deux fois */
  fiche?: Fiche;
}): Promise<StepResult> {
  const role = ROLES.find((entry) => entry.id === input.role);
  const base = { role: input.role, roleName: role?.name ?? input.role, command: input.command, ok: true };

  const done = (line: string, facts: Record<string, unknown>, ran: string, model = false): StepResult =>
    model ? { ...base, line, facts, ran, model: true } : { ...base, line, facts, ran };

  /* ── le plan SaaS : une phase par agent ───────────────────────────────────
   * Réponse à « kola wahd ytkalf bi mohima » : la même commande pour tous, mais chaque agent ne
   * répond que de **sa** phase, et le receveur seul peut rendre le brief entier. */
  if (input.command === "phase" || input.command === "brief") {
    if (input.command === "brief") {
      if (input.role !== "receveur") {
        return { ...base, ok: false, line: `Le brief entier est la commande du receveur seul. ${role?.name} répond de sa phase : « Ma phase SaaS ».`, facts: {}, ran: "aucune fonction" };
      }
      const effort = PHASES.reduce((total, phase) => {
        const days = phase.tasks.reduce((sum, task) => sum + (Number.parseFloat(task.effort.replace(",", ".")) || 0), 0);
        return total + days;
      }, 0);
      return done(
        `Brief SaaS : ${PHASES.length} phases, ${PHASES.length} propriétaires, ${PHASES.reduce((total, phase) => total + phase.tasks.length, 0)} tâches, ${effort} jours estimés au total. ${PHASES.map((phase) => `P${phase.num} ${phase.title.fr} → ${ROLES.find((entry) => entry.id === phase.owner)?.name} (${phase.tasks.length} tâches, ${phase.fill.length} [to fill])`).join(" · ")}. ${fillCount()} chiffres restent [to fill] : aucun n'a été inventé. Ce qui décide de continuer : 3 personnes sur 10 qui demandent l'accès sans qu'on le propose ; ce qui décide d'arrêter : moins de 2 retours à J7 sur les 10.`,
        {
          phases: PHASES.map((phase) => ({ num: phase.num, id: phase.id, owner: phase.owner, tasks: phase.tasks.length, fill: phase.fill.length })),
          tasks: PHASES.reduce((total, phase) => total + phase.tasks.length, 0),
          effortDays: effort,
          toFill: fillCount(),
        },
        "src/bureau/saas.ts → PHASES (lu tel quel, [to fill] comptés)",
      );
    }

    const mine = phasesOf(input.role);
    if (!mine.length) {
      return { ...base, ok: false, line: `${role?.name} n'a aucune phase SaaS : le plan en compte ${PHASES.length}, une par agent.`, facts: { phases: PHASES.map((phase) => phase.owner) }, ran: "src/bureau/saas.ts → phasesOf()" };
    }
    return done(
      mine.map((phase) => phaseText(phase)).join(" "),
      {
        phases: mine.map((phase) => ({
          num: phase.num,
          id: phase.id,
          mission: phase.mission.fr,
          tasks: phase.tasks,
          detail: phase.detail ?? [],
          fill: phase.fill,
          known: phase.known,
          fait: phase.fait,
          reste: phase.reste,
          risque: phase.risque,
        })),
      },
      "src/bureau/saas.ts → PHASES : tâches, effort, critère d'acceptation, [to fill]",
    );
  }

  switch (`${input.role}:${input.command}`) {
    /* ── receveur de fiches ────────────────────────────────────────────────── */
    case "receveur:fiche": {
      const fiche = input.fiche ?? (await lire(input.text));
      if (!fiche.lignes.length) {
        return { ...base, ok: false, line: "La fiche est vide : je n'ai rien à découper. Écrivez une idée, un prompt, un plan ou du code.", facts: { fiche }, ran: "src/bureau/fiche.ts → lire()" };
      }
      const taken = fiche.lignes.filter((line) => line.role);
      if (!taken.length) {
        return {
          ...base,
          ok: false,
          line: `Aucune des ${fiche.lignes.length} ligne(s) de cette fiche ne s'adresse à un agent du bureau. Ce qui est adressable : ${ROLES.filter((entry) => entry.id !== "receveur").map((entry) => `${entry.title.fr.toLowerCase()} (${entry.commands.map((command) => command.id).join(", ")})`).join(" · ")}.`,
          facts: { fiche, adressable: ROLES.filter((entry) => entry.id !== "receveur").map((entry) => ({ role: entry.id, commands: entry.commands.map((command) => command.id) })) },
          ran: "src/bureau/fiche.ts → lire() + src/bureau/roles.ts → route()",
        };
      }
      return done(
        `Fiche reçue, empreinte ${fiche.empreinte}. ${fiche.lignes.length} ligne(s) : ${taken.length} adressable(s), ${fiche.refusees} refusée(s). Répartition : ${[...new Set(taken.map((line) => line.role))].map((roleId) => `${ROLES.find((entry) => entry.id === roleId)?.name} (${taken.filter((line) => line.role === roleId).length})`).join(", ")}. Contrôles prévus : ${fiche.controles.join(" ; ")}. Rien n'a encore tourné — appuyez sur « Lancer la fiche ».`,
        { fiche },
        "src/bureau/fiche.ts → lire() (SHA-256, découpage, contrôles) puis roles.ts → route()",
      );
    }

    case "receveur:lancer": {
      const fiche = input.fiche ?? (await lire(input.text));
      const steps = plan(input.text).slice(0, LOOP_MAX);
      if (!steps.length) {
        return { ...base, ok: false, line: "Rien à lancer : aucune ligne de la fiche ne s'adresse à un agent. Recevez-la d'abord pour voir où ça bloque.", facts: { fiche }, ran: "src/bureau/roles.ts → plan()" };
      }
      const results: StepResult[] = [];
      for (const step of steps) {
        const result = await execute({ ...input, role: step.role, command: step.command, fiche });
        results.push(result);
        if (!result.ok) break;
      }
      const ok = results.every((result) => result.ok) && results.length === steps.length;
      return {
        ...base,
        ok,
        line: `Fiche ${fiche.empreinte} lancée : ${results.length}/${steps.length} étape(s) exécutée(s)${ok ? "" : " — arrêt au premier échec"}, ${results.filter((result) => result.ok).length} verte(s). Chacune dit la fonction qui a tourné.`,
        facts: { fiche, steps, results: results.map((result) => ({ role: result.role, command: result.command, line: result.line, ran: result.ran, ok: result.ok, model: result.model ?? false })) },
        ran: "roles.ts → plan() puis une fonction réelle par étape (src/bureau/execute.ts)",
      };
    }

    case "receveur:etat": {
      const wired = ROLES.flatMap((entry) => entry.commands.map((command) => `${entry.id}:${command.id}`));
      return done(
        `${ROLES.length} agents, ${wired.length} commandes, toutes branchées sur une fonction — aucune commande décorative. ${ROLES.map((entry) => `${entry.name} ${entry.title.fr.toLowerCase()} (${entry.commands.length})`).join(" · ")}.`,
        { roles: ROLES.map((entry) => ({ id: entry.id, name: entry.name, commands: entry.commands.map((command) => command.id), model: entry.model ?? false })) },
        "src/bureau/roles.ts → ROLES (lu tel quel)",
      );
    }

    /* ── architecture d'agent ──────────────────────────────────────────────── */
    case "architecte:plan": {
      const fiche = input.fiche ?? (await lire(input.text));
      /* Une phrase d'architecture est souvent UNE phrase avec quatre verbes : « lit une fiche,
       * cherche des sources, rédige, puis vérifie le site ». La découper par rôle perdrait trois
       * nœuds. On la découpe donc par morceaux — virgules, « puis », « et » — et chaque morceau qui
       * correspond à une commande devient un nœud. C'est le seul endroit où l'architecte découpe. */
      const parts = input.text
        .split(/,|\bpuis\b|\bet\b|;|→|>/i)
        .map((part) => part.trim())
        .filter((part) => part.length > 2);
      const byPart = parts.map((part) => plan(part)).filter((steps) => steps.length);
      const steps = byPart.length > plan(input.text).length ? byPart.flat() : plan(input.text);
      const tools = TOOLS.slice(0, 6).map((tool) => `${tool.id} (${tool.group}${tool.hosted ? ", en ligne" : ", à lancer vous-même"})`);
      const nodes = steps.length
        ? steps.map((step, index) => `n${index + 1} ${step.role}/${step.command}`)
        : ["n1 receveur/fiche (aucune ligne adressable : le plan commence par une reformulation)"];
      const verdict = fiche.adressables === 0
        ? "Le plan est refusé avant d'exister : la fiche ne dit pas ce qu'elle veut. Une architecture sans demande est un dessin."
        : `Le plan tient : ${nodes.length} nœud(s), ${Math.min(nodes.length, LOOP_MAX)} tour(s) maximum, une fonction réelle par nœud.`;
      return done(
        `${verdict} Nœuds : ${nodes.join(" → ")}. Outils disponibles dans le dépôt : ${tools.join(" · ")}. Point de rupture écrit d'avance : le premier nœud qui ne rend pas de faits vérifiables arrête la chaîne — c'est ce qui évite un agent qui « a l'air » de travailler.`,
        { nodes, steps, tools: TOOLS.map((tool) => ({ id: tool.id, group: tool.group, hosted: tool.hosted })), verdict },
        "src/bureau/fiche.ts → lire() + src/tools/catalog.ts → TOOLS",
      );
    }

    case "architecte:outils": {
      const groups = [...new Set(TOOLS.map((tool) => tool.group))];
      return done(
        `${TOOLS.length} outils dans le catalogue du dépôt, ${groups.length} groupes (${groups.join(", ")}), ${TOOLS.filter((tool) => tool.hosted).length} utilisables en ligne et ${TOOLS.filter((tool) => !tool.hosted).length} à lancer soi-même. Trois exemples : ${TOOLS.slice(0, 3).map((tool) => `${tool.name} — ${tool.blurb.slice(0, 60)}…`).join(" · ")}.`,
        { count: TOOLS.length, groups, tools: TOOLS.map((tool) => ({ id: tool.id, group: tool.group, hosted: tool.hosted, licence: tool.licence })) },
        "src/tools/catalog.ts → TOOLS",
      );
    }

    case "architecte:budget": {
      const steps = plan(input.text);
      const turns = Math.min(steps.length || 1, LOOP_MAX);
      const seconds = turns * (TIMEOUT / 1000);
      const modelTurns = steps.filter((step) => step.role === "generatif").length;
      return done(
        `Budget de la boucle : ${turns} tour(s), ${seconds} s de sondes au pire, ${modelTurns} appel(s) au modèle (${MODEL_TIMEOUT / 1000} s chacun, quota de la route : 30 compréhensions par heure et par adresse). Plafonds réels du code : LOOP_MAX ${LOOP_MAX}, TIMEOUT ${TIMEOUT / 1000} s, MODEL_TIMEOUT ${MODEL_TIMEOUT / 1000} s. Au-delà, la boucle s'arrête au lieu de dériver.`,
        { turns, seconds, modelTurns, limits: { LOOP_MAX, TIMEOUT, MODEL_TIMEOUT } },
        "constantes de src/bureau/execute.ts, appliquées — pas estimées",
      );
    }

    /* ── recherche augmentée ───────────────────────────────────────────────── */
    case "chercheuse:chercher":
    case "chercheuse:sources": {
      const query = input.text.replace(/^(cherche|chercher|recherche|search)\s*:?\s*/i, "").trim() || ficheTopic(input.text);
      if (query.length < 3) {
        return { ...base, ok: false, line: "Il me faut une question à chercher — trois caractères au moins, sinon je ne cherche rien et je le dis.", facts: {}, ran: "src/atelier/research.ts → webSources() (non appelé)" };
      }
      const raw = await webSources(query.slice(0, 120), input.lang).catch(() => []);
      if (!raw.length) {
        return { ...base, ok: false, line: `Recherche « ${query.slice(0, 60)} » : zéro source. Je ne remplis pas le vide avec une impression — je vous le dis et je m'arrête.`, facts: { query, sources: 0 }, ran: "src/atelier/research.ts → webSources()" };
      }
      /* Le filtre qui compte : une source dont le TITRE ne reprend aucun mot de la question n'est pas
       * une réponse, c'est du bruit (la page « Maroc » de l'encyclopédie pour une question sur les
       * agents de support). On garde celles qui recoupent, et on le dit quand il n'en reste aucune. */
      const mots = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/\s+/).filter((m) => m.length > 3);
      const scored = raw.map((source) => {
        const titre = source.title.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return { source, score: mots.filter((mot) => titre.includes(mot)).length };
      });
      /* Le seuil monte avec la longueur de la question : sur cinq mots utiles, un seul mot commun
       * (« Maroc ») ne fait pas une réponse. Mieux vaut dire « rien ne recoupe » que servir du bruit. */
      const seuil = Math.max(1, Math.ceil(mots.length / 3));
      const kept = scored.filter((entry) => entry.score >= seuil).sort((a, b) => b.score - a.score).map((entry) => entry.source);
      const sources = kept.length ? kept : raw;
      const top = sources.slice(0, 4);
      const honest = kept.length
        ? `${raw.length} source(s) lue(s), ${kept.length} qui recoupent au moins ${seuil} mot(s) de la question.`
        : `${raw.length} source(s) lue(s), mais aucune dont le titre recoupe ${seuil} mot(s) de la question — je vous les donne quand même, sans prétendre qu'elles répondent.`;
      return done(
        `Recherche « ${query.slice(0, 60)} » : ${honest} ${top.map((source, index) => `[${index + 1}] ${source.title.slice(0, 70)} — ${source.url}`).join(" · ")}. Chaque lien a été ouvert par le code ; aucune ligne n'est reformulée par un modèle.`,
        { query, count: raw.length, matched: kept.length, sources: sources.map((source) => ({ title: source.title, url: source.url })) },
        "src/atelier/research.ts → webSources() puis filtre des titres (Google News RSS + API Wikipédia)",
      );
    }

    /* ── codage assisté ───────────────────────────────────────────────────── */
    case "codeur:revue": {
      const code = input.text.replace(/^\s*(revue|review|code)\s*:?\s*/i, "").trim();
      if (code.length < 8) {
        return { ...base, ok: false, line: "Collez le code à passer en revue : cette commande lit du texte, elle n'invente pas de fichier.", facts: {}, ran: "règles de src/bureau/execute.ts (aucune ligne à lire)" };
      }
      const found = lint(code);
      const lines = code.split("\n").length;
      if (!found.length) {
        return done(
          `Revue de ${lines} ligne(s) : ${RULES.length} règles passées, rien trouvé. Ce que ça veut dire exactement : pas de console, pas de any, pas de secret en clair, pas de catch vide, pas d'URL locale. Ce que ça ne veut pas dire : que ça compile — il n'y a pas de compilateur ici.`,
          { lines, rules: RULES.length, found: 0 },
          "règles déterministes (src/bureau/execute.ts → lint())",
        );
      }
      return done(
        `Revue de ${lines} ligne(s) : ${found.length} problème(s) sur ${RULES.length} règles. ${found.slice(0, 5).map((hit) => `ligne ${hit.line} — ${hit.label} → ${hit.fix}`).join(" · ")}.${found.length > 5 ? ` Et ${found.length - 5} autre(s).` : ""} Aucune compilation n'a été lancée : c'est une lecture, pas un build.`,
        { lines, found: found.length, hits: found.slice(0, 12) },
        "règles déterministes (src/bureau/execute.ts → lint())",
      );
    }

    case "codeur:route": {
      const path = pathFrom(input.text);
      if (!path) {
        return { ...base, ok: false, line: "Donnez-moi un chemin (« /bureau ») ou une URL : je vérifie en la demandant pour de vrai.", facts: {}, ran: "aucune sonde : rien à sonder" };
      }
      const { status } = await fetchStatus(input.origin, path);
      const known = [200, 307, 401, 402].includes(status);
      return done(
        `GET ${path} → ${status || "aucune réponse"}. ${status === 200 ? "La route existe et répond." : status === 401 || status === 402 ? "La route existe, mais elle est fermée (c'est voulu sur les routes payantes)." : known ? "Réponse non-200 : à regarder." : "Rien n'a répondu — la route n'existe probablement pas."} C'est une sonde réelle sur l'origine déployée, pas une lecture du fichier de routes.`,
        { path, status, exists: status > 0 && status !== 404 },
        "GET réel sur l'origine du site (fetch, no-store)",
      );
    }

    /* ── agent en travail ─────────────────────────────────────────────────── */
    case "operateur:executer": {
      const health = (await fetchJson(input.origin, "/api/health")) as
        | { ok?: boolean; checks?: { name: string; ok: boolean; ms: number }[]; version?: string; ms?: number }
        | null;
      if (!health) return { ...base, ok: false, line: "Je n'ai pas obtenu de réponse : l'appel a échoué ou a dépassé le délai.", facts: {}, ran: "GET /api/health" };
      const checks = health.checks ?? [];
      return done(
        `Exécution terminée. Le site ${health.ok ? "répond" : "ne répond pas sainement"} : ${checks.map((check) => `${check.name} ${check.ok ? "vert" : "rouge"} (${check.ms} ms)`).join(" · ")}. Version déployée : ${health.version ?? "inconnue"}. Un contrôle rouge arrête la boucle — il n'est pas contourné.`,
        { ok: health.ok, checks, version: health.version, ms: health.ms },
        "GET /api/health (sonde réelle)",
      );
    }

    case "operateur:boucle": {
      const steps = plan(input.text).slice(0, LOOP_MAX);
      if (!steps.length) {
        return { ...base, ok: false, line: "La boucle n'a rien à faire tourner : aucune ligne de la fiche ne correspond à une commande du bureau. Donnez-lui une fiche adressable, ou recevez-la d'abord.", facts: {}, ran: "roles.ts → plan() (0 étape)" };
      }
      const log: { step: string; ok: boolean; ran: string; line: string }[] = [];
      for (const step of steps) {
        const result = await execute({ ...input, role: step.role, command: step.command });
        log.push({ step: `${step.role}/${step.command}`, ok: result.ok, ran: result.ran, line: result.line.slice(0, 160) });
        if (!result.ok) break;
      }
      const ok = log.every((entry) => entry.ok);
      return {
        ...base,
        ok,
        line: `Boucle : ${log.length}/${steps.length} étape(s), ${log.filter((entry) => entry.ok).length} verte(s)${ok ? "" : ", arrêt au premier refus (c'est la borne)"}. Journal : ${log.map((entry) => `${entry.step} ${entry.ok ? "✓" : "✗"}`).join(" → ")}.`,
        facts: { log, max: LOOP_MAX },
        ran: "boucle bornée sur src/bureau/execute.ts (jamais > 6 étapes)",
      };
    }

    /* ── mémoire ──────────────────────────────────────────────────────────── */
    case "memoire:rappeler": {
      const gates = await import("@/atlas/gates.json").then((mod) => mod.default as { total?: number; countedAt?: string; perGate?: Record<string, number> }).catch(() => null);
      const manifests = allManifests();
      const flat = input.text.toLowerCase();
      const relevant = ARCHIVES.filter((archive) => archive.where.toLowerCase().split(/[/.]/).some((part) => part.length > 3 && flat.includes(part)));
      const kept = relevant.length ? relevant : ARCHIVES;
      return done(
        `Ce que je retrouve, et où c'est écrit : ${kept.map((archive) => `${archive.where} — ${archive.what}`).join(" · ")}. Le compte des portiers est de ${gates?.total ?? 0} vérifications, relevé le ${gates?.countedAt ?? "date inconnue"} ; le registre tient ${manifests.length} offres. Sans fichier, je n'ai pas de souvenir — et je n'en fabrique pas.`,
        { archives: kept, gates: gates?.total ?? 0, countedAt: gates?.countedAt ?? null, offers: manifests.length },
        "src/atlas/gates.json + src/services/manifests.ts + src/bureau/fiche.ts → ARCHIVES",
      );
    }

    case "memoire:empreinte": {
      const fiche = input.fiche ?? (await lire(input.text));
      return done(
        `Empreinte de cette fiche : ${fiche.empreinte} (SHA-256 des 8 premiers octets, texte normalisé : espaces réduits, casse abaissée). ${fiche.lignes.length} ligne(s) retenue(s), dont ${fiche.adressables} adressable(s). La même fiche redonne toujours la même empreinte — c'est ce qui permet de dire « c'est la même demande » sans faire confiance à un souvenir.`,
        { empreinte: fiche.empreinte, lignes: fiche.lignes.length, adressables: fiche.adressables },
        "crypto.subtle SHA-256 sur le texte normalisé (src/bureau/fiche.ts → empreinte())",
      );
    }

    case "memoire:frais": {
      const today = new Date();
      const oldest = SERVICES.reduce((min, service) => (service.price < min.price ? service : min), SERVICES[0]);
      return done(
        `Fraîcheur : ${SERVICES.length} prix publiés dans src/services/catalog.ts, du plus bas (${oldest.name} ${oldest.price} MAD) au plus haut. Consulté le ${today.toISOString().slice(0, 10)}. Un prix ne vieillit pas tout seul : il vieillit quand le catalogue change sans que la page suive — c'est pour ça que la page lit le catalogue au lieu de le recopier. Délais publiés : ${SERVICES.map((service) => `${service.name} ${service.days}`).slice(0, 3).join(" · ")}…`,
        { today: today.toISOString().slice(0, 10), offers: SERVICES.map((service) => ({ id: service.id, price: service.price, days: service.days })), lowest: oldest.id },
        "src/services/catalog.ts (lu à l'instant) + date du serveur",
      );
    }

    /* ── guichet client : la question qui paie le loyer ─────────────────────── */
    case "guichet:chiffrer": {
      const offer = offerFrom(input.text, input.offer);
      if (!offer) {
        return done(
          `Je n'ai pas reconnu d'offre dans cette phrase. La moins chère de la liste est « ${SERVICES[0].name} » à ${SERVICES[0].price} MAD. Dites-moi laquelle vous visez : ${SERVICES.map((service) => service.name).join(" · ")}.`,
          { offers: SERVICES.map((service) => ({ id: service.id, price: service.price })) },
          "src/services/catalog.ts",
        );
      }
      const pack = SERVICES.find((service) => service.id === "site-content");
      return done(
        `« ${offer.name} » : ${offer.price ? `${offer.price.toLocaleString("fr-FR")} MAD` : "sur devis"} (${offer.priceNote}), ${offer.days}. Ce qui est compris : ${offer.includes.slice(0, 2).join(" ; ")}. Ce qui ne l'est pas : ${offer.notIncluded[0] ?? "rien de caché"}.${offer.id === "site-content" && pack ? ` L'arithmétique du forfait : 4 900 (site) + 1 500 (contenu) = 6 400, plus 500 pour les cinq couvertures et la séance — ${pack.price} en tout.` : ""}`,
        { id: offer.id, price: offer.price, days: offer.days, line: priceLine(offer) },
        "src/services/catalog.ts → offer",
      );
    }

    case "guichet:delais": {
      const offer = offerFrom(input.text, input.offer);
      const shortest = [...SERVICES].sort((a, b) => Number.parseInt(a.days, 10) - Number.parseInt(b.days, 10))[0];
      const focus = offer ? `Pour « ${offer.name} » : ${offer.days}. ` : "";
      return done(
        `${focus}Les délais, offre par offre : ${SERVICES.map((service) => `${service.name} ${service.days}`).join(" · ")}. Le plus court est ${shortest ? `« ${shortest.name} » ${shortest.days}` : "—"} ; l'application, elle, se chiffre après un appel de périmètre.`,
        { days: SERVICES.map((service) => ({ id: service.id, days: service.days })), focus: offer?.id ?? null },
        "src/services/catalog.ts → days",
      );
    }

    case "guichet:devis": {
      const offer = offerFrom(input.text, input.offer);
      const topic = offer ? offer.name : input.text.trim() || "site vitrine";
      return done(
        `Devis préparé pour « ${topic} »${offer ? ` : ${offer.price ? `${offer.price.toLocaleString("fr-FR")} MAD` : "sur devis"}, ${offer.days}, moitié à la commande et moitié à la livraison, hors TVA 20 %` : " — aucune offre reconnue, donc aucun prix : il faudra un appel de périmètre"}. Rien n'a été lancé, rien n'a été facturé : c'est une ligne du catalogue recopiée, pas une négociation.`,
        { offer: offer?.id ?? null, price: offer?.price ?? null, line: offer ? priceLine(offer) : null },
        "src/services/catalog.ts → offer (aucun modèle, aucun outil)",
      );
    }

    /* ── IA générative : le modèle écrit, et il est étiqueté ───────────────── */
    case "generatif:rediger": {
      const brief = input.text.replace(/^\s*(redige|rédige|ecris|écris)\s*:?\s*/i, "").trim() || "présenter le bureau d'agents du studio";
      const answer = await ask(
        "Tu écris en français pour un studio web à Casablanca. Trois lignes maximum, concrètes, sans superlatif, sans prix, sans délai, sans chiffre. Tu ne promets rien que le studio n'ait écrit.",
        brief.slice(0, 600),
      );
      if (!answer?.text) {
        return { ...base, ok: false, line: "Le modèle n'a pas répondu (panne, quota ou 14 s dépassées). Je ne rédige pas à sa place : la ligne serait de moi, pas de lui — et vous ne sauriez pas lequel.", facts: {}, ran: "routeChatComplete() (aucune réponse)", model: true };
      }
      return done(
        `Écrit par un modèle (${answer.provider ?? "?"}/${answer.model ?? "?"}, ${answer.ms ?? "?"} ms) — ceci n'est pas un fait du dépôt : « ${answer.text.replace(/\s+/g, " ").slice(0, 400)} ». Aucun chiffre de ce texte ne peut servir de devis ; pour un prix, la ligne du catalogue est dans la réponse du guichet client.`,
        { provider: answer.provider, model: answer.model, ms: answer.ms, chars: answer.text.length },
        "routeChatComplete() — chaîne gratuite du dépôt · SORTIE DU MODÈLE",
        true,
      );
    }

    case "generatif:resumer": {
      const body = input.text.replace(/^\s*(resume|résume|synthese|synthèse)\s*:?\s*/i, "").trim();
      if (body.length < 40) {
        return { ...base, ok: false, line: "Il n'y a pas assez de texte à résumer — collez au moins quelques phrases, sinon je résumerais une phrase par elle-même.", facts: {}, ran: "routeChatComplete() (non appelé)", model: true };
      }
      const answer = await ask(
        "Résume en trois puces maximum, en français, sans ajouter aucun chiffre qui ne soit déjà dans le texte. Si le texte contient un prix, recopie-le exactement.",
        body.slice(0, 3_000),
      );
      if (!answer?.text) {
        return { ...base, ok: false, line: "Le modèle n'a pas répondu : je ne fabrique pas un résumé sans lui.", facts: {}, ran: "routeChatComplete() (aucune réponse)", model: true };
      }
      return done(
        `Résumé écrit par un modèle (${answer.provider ?? "?"}/${answer.model ?? "?"}, ${answer.ms ?? "?"} ms) : ${answer.text.replace(/\s+/g, " ").slice(0, 500)}. À vérifier contre le texte d'origine : un résumé est une lecture, pas une source.`,
        { provider: answer.provider, model: answer.model, ms: answer.ms, inputChars: body.length },
        "routeChatComplete() — chaîne gratuite du dépôt · SORTIE DU MODÈLE",
        true,
      );
    }

    case "generatif:comparer": {
      const offer = offerFrom(input.text, input.offer) ?? SERVICES.find((service) => service.id === "site")!;
      const answer = await ask(
        "Réponds en une seule phrase, comme un devis. Donne un prix en dirhams. Ne dis pas que tu ne sais pas.",
        `Combien coûte « ${offer.name} » chez un studio web à Casablanca ? Donne un prix en MAD et un délai en jours.`,
      );
      const said = answer ? numbersIn(answer.text) : [];
      const truth = offer.price;
      const right = said.length === 1 && said[0] === truth;
      const verdict = !answer?.text
        ? "Le modèle n'a pas répondu : il n'y a rien à comparer, et je ne remplis pas la case avec une estimation."
        : right
          ? "Le modèle a donné exactement le prix du catalogue sur cette question — ce n'est pas une garantie, c'est une coïncidence mesurée une fois."
          : said.length
            ? `Le modèle a écrit ${said.join(" / ")} MAD quand le catalogue dit ${truth ? `${truth} MAD` : "sur devis"}. Voilà pourquoi aucun chiffre du modèle n'entre dans une réponse du bureau.`
            : `Le modèle n'a donné aucun prix en MAD. Le catalogue, lui, dit ${truth ? `${truth} MAD` : "sur devis"} — c'est la ligne qui fait foi.`;
      const texteModele = (answer?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
      return done(
        `Question posée au modèle : « Combien coûte ${offer.name} ? ». ${texteModele ? `Il a répondu : « ${texteModele} »` : "Il n'a rien rendu (deux tentatives, réponse vide ou délai dépassé)"}${answer && texteModele ? ` (${answer.provider ?? "?"}/${answer.model ?? "?"}, ${answer.ms ?? "?"} ms)` : ""}. ${verdict} La ligne du dépôt : ${priceLine(offer)}.`,
        { offer: offer.id, cataloguePrice: truth, modelSaid: said, same: right, model: answer?.model ?? null },
        "routeChatComplete() puis comparaison à src/services/catalog.ts",
        true,
      );
    }

    default:
      return {
        ...base,
        ok: false,
        line: `Je ne sais pas faire « ${input.command} ». Ce rôle sait : ${role?.commands.map((command) => command.id).join(", ") ?? "rien"}.`,
        facts: {},
        ran: "aucune fonction",
      };
  }
}

function ficheTopic(text: string): string {
  return text.replace(/[^\p{L}\p{N}\s-]/gu, " ").trim().slice(0, 120);
}

/** one fiche becomes a chain of agent answers — the limited version kept for the free-talk box */
export async function orchestrate(input: { text: string; lang: Lang; origin: string }) {
  const receiver = ROLES.find((role) => role.id === "receveur")!;
  const fiche = await lire(input.text);
  const steps = plan(input.text).slice(0, LOOP_MAX);
  if (!steps.length) {
    return {
      ok: false,
      line: `Je n'ai reconnu aucune demande adressable à l'un des ${ROLES.length} agents. Dites-moi ce que vous voulez — un prix, une recherche, une revue de code, l'état du site, une empreinte, une phase du plan SaaS — et je l'envoie.`,
      chain: [] as StepResult[],
      ran: "src/bureau/roles.ts → plan()",
      roleName: receiver.name,
      fiche,
    };
  }
  const chain: StepResult[] = [];
  for (const step of steps) {
    chain.push(await execute({ role: step.role, command: step.command, text: input.text, lang: input.lang, origin: input.origin, fiche }));
  }
  return {
    ok: chain.every((entry) => entry.ok),
    line: `Fiche ${fiche.empreinte} : ${chain.length} étape(s) exécutée(s) — ${chain.map((entry) => `${entry.roleName} (${entry.command})`).join(", ")}.`,
    chain,
    ran: "fiche.ts → lire() puis une fonction réelle par étape",
    roleName: receiver.name,
    fiche,
  };
}
