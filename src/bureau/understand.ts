import { routeChatComplete } from "@/router/engine";

import { SERVICES } from "@/services/catalog";
import { ROLES, route, type CmdId, type RoleId } from "./roles";

/* Comprendre une phrase libre — avec le modèle, pas avec une liste de mots.
 *
 * Le routeur à mots-clés marchait tant que la phrase ressemblait à la liste. « Je veux un site
 * vitrine et savoir combien ça coûte » passait ; « on m'a recommandé votre studio, j'ai un budget de
 * 5000 et je veux être en ligne avant le ramadan » ne passait pas. Un modèle de langage règle ça —
 * et il en existe déjà un dans ce dépôt (`routeChatComplete`, la chaîne gratuite du routeur).
 *
 * Ce que le modèle a le droit de faire ici : **choisir un rôle et une commande dans une liste
 * fermée**. Rien d'autre. Il ne calcule aucun prix, ne cite aucune offre, n'invente aucun chiffre :
 * les faits viennent de `execute()`, qui lit le catalogue et le site. Une réponse du modèle qui cite
 * un rôle ou une commande inconnus est **rejetée**, et on retombe sur les mots-clés en le disant.
 *
 * Si aucun fournisseur ne répond (pas de clé, pas de réseau), la page le dit et se rabat sur le
 * routeur à mots-clés. Elle ne prétend jamais qu'un modèle a compris quand il n'a pas répondu.
 */

export type Understanding = {
  role: RoleId | null;
  command: CmdId | null;
  /** l'offre dont parle la phrase, choisie dans la liste fermée du catalogue — jamais son prix */
  offer?: string | null;
  /** one sentence the model gives for *why* it routed there — shown to the person, so a wrong route
      is visible instead of mysterious */
  why: string;
  via: "llm" | "mots-cles";
  provider?: string;
  model?: string;
  ms?: number;
  /** set when the LLM path was tried and could not be used */
  fallback?: string;
};

const TIMEOUT = 14_000;

/** the catalogue the model is allowed to choose from — generated from roles.ts, never hand-written */
function offers(): string {
  return SERVICES.map((service) => `${service.id} (${service.name})`).join(", ");
}

function menu(): string {
  return ROLES.map((role) => {
    const commands = role.commands.map((command) => `${command.id} (${command.label.fr})`).join(", ");
    return `- ${role.id} « ${role.title.fr} » : ${role.mission.fr}\n  commandes : ${commands}`;
  }).join("\n");
}

function parse(text: string): { role?: string; command?: string; offer?: string | null; why?: string } | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as { role?: string; command?: string; offer?: string | null; why?: string };
  } catch {
    return null;
  }
}

/** the keyword router, used as the floor and as the fallback */
function byKeywords(text: string): Understanding {
  for (const role of ROLES) {
    if (role.id === "receveur") continue;
    const command = route(role, text);
    if (command) return { role: role.id, command, why: `mot-clé reconnu pour « ${role.title.fr} »`, via: "mots-cles" };
  }
  return { role: null, command: null, why: "aucun mot-clé connu", via: "mots-cles" };
}

/* Deux visiteurs qui écrivent la même phrase obtiennent la même lecture sans rappeler le modèle :
 * un cache court (200 phrases, 30 minutes) qui protège le quota gratuit et rend la page instantanée
 * sur les questions qui reviennent. La clé est la phrase normalisée + la langue. */
const CACHE = new Map<string, { at: number; value: Understanding }>();
const CACHE_MAX = 200;
const CACHE_MS = 30 * 60 * 1000;

function keyOf(text: string, lang: string): string {
  return `${lang}:${text.toLowerCase().replace(/\s+/g, " ").trim()}`;
}

export async function understand(text: string, lang: "fr" | "en" | "ar"): Promise<Understanding> {
  const clean = text.trim().slice(0, 500);
  const key = keyOf(clean, lang);
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ...hit.value, ms: 0, via: hit.value.via };
  const value = await read(clean, lang);
  if (value.via === "llm") {
    if (CACHE.size > CACHE_MAX) CACHE.clear();
    CACHE.set(key, { at: Date.now(), value });
  }
  return value;
}

async function read(clean: string, lang: "fr" | "en" | "ar"): Promise<Understanding> {
  if (clean.length < 3) return { role: null, command: null, why: "phrase trop courte", via: "mots-cles" };

  const system = [
    "Tu es le standard téléphonique d'un studio web à Casablanca. Ton seul travail : lire une phrase et choisir QUI, dans le bureau, doit y répondre.",
    "Réponds UNIQUEMENT par un objet JSON, sans texte autour, sans balises :",
    '{"role": "<id>", "command": "<id>", "offer": "<id ou null>", "why": "<une phrase courte, en français>"}',
    "Choisis obligatoirement un rôle et une commande de cette liste, et rien d'autre :",
    menu(),
    "Règles :",
    "- une question de prix, de tarif, de délai, de devis → guichet ;",
    "- une phrase qui demande un plan, une architecture, des nœuds ou des outils → architecte ;",
    "- une phrase qui demande de chercher, de vérifier une info, de trouver des sources → chercheuse ;",
    "- une phrase qui contient du code, un bug, une revue, une route à vérifier → codeur ;",
    "- une phrase qui demande d'exécuter, de lancer, d'automatiser, de mesurer l'état du site → operateur ;",
    "- une phrase sur ce qui a déjà été écrit, un historique, une empreinte, la fraîcheur d'un chiffre → memoire ;",
    "- une phrase qui demande d'écrire, de rédiger, de résumer, ou de tester le modèle → generatif ;",
    "- une fiche entière à découper (une idée, un prompt, un plan avec plusieurs lignes) → receveur / fiche ;",
    "- si la phrase ne correspond à rien de ce que le studio fait, choisis receveur / fiche : il dira franchement qu'il ne sait pas.",
    "Ajoute \"offer\" : l'offre du catalogue dont parle la phrase, choisie dans cette liste, ou null si aucune ne correspond :",
    offers(),
    "N'invente aucun prix, aucun chiffre : ce n'est pas ton travail ici. Tu choisis seulement des identifiants dans les listes.",
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const answer = await routeChatComplete(
      "auto",
      [
        { role: "system", content: system },
        { role: "user", content: `Langue du visiteur : ${lang}. Phrase :\n${clean}` },
      ],
      { temperature: 0, signal: controller.signal },
    );

    const parsed = parse(answer.content ?? "");
    if (!parsed?.role) {
      return { ...byKeywords(clean), fallback: "le modèle n'a pas rendu de JSON lisible", provider: answer.provider, model: answer.model, ms: answer.ms };
    }

    const role = ROLES.find((entry) => entry.id === parsed.role);
    if (!role) {
      return { ...byKeywords(clean), fallback: `le modèle a nommé un rôle inconnu (« ${String(parsed.role).slice(0, 30)} »)`, provider: answer.provider, model: answer.model, ms: answer.ms };
    }

    /* le receveur a une commande par défaut : « fiche ». Les autres doivent nommer une des leurs. */
    let command = role.commands.find((entry) => entry.id === parsed.command)?.id ?? null;
    if (!command) {
      command = role.id === "receveur" ? "fiche" : (route(role, clean) ?? route(role, "") ?? role.commands[0]?.id ?? null);
    }
    if (!command) return { ...byKeywords(clean), fallback: `« ${role.id} » n'a aucune commande exécutable` };

    const offer = parsed.offer && SERVICES.some((service) => service.id === parsed.offer) ? parsed.offer : null;

    return {
      role: role.id,
      command,
      offer,
      why: typeof parsed.why === "string" ? parsed.why.slice(0, 200) : "",
      via: "llm",
      provider: answer.provider,
      model: answer.model,
      ms: answer.ms,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 120) : "erreur inconnue";
    return { ...byKeywords(clean), fallback: `le modèle n'a pas répondu (${message})` };
  } finally {
    clearTimeout(timer);
  }
}
