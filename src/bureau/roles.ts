import type { Lang } from "@/i18n/lang";

import { MOTS } from "./mots";

/* Le bureau — six agents demandés, plus le receveur et le guichet.
 *
 * 1. Architecture d'agent   — Nadir   : une fiche devient un plan (nœuds, outils du dépôt, budget).
 * 2. Recherche augmentée    — Rania   : cherche vraiment (RSS + encyclopédie), rend des sources.
 * 3. Codage assisté         — Mehdi   : passe du code en revue par règles, sonde une route réelle.
 * 4. Agent en travail       — Ilyas   : exécute la fiche — boucle bornée, contrôles réels, journal.
 * 5. Mémoire                — Kenza   : empreinte, archives, fraîcheur des chiffres.
 * 6. IA générative          — Hiba    : rédige avec le modèle — et montre où le modèle se trompe.
 * 0. Receveur de fiches     — Idriss  : reçoit la fiche (le « moi-même »), la découpe, la distribue,
 *                                       et rend un reçu vérifiable que c'est bien passé.
 * 7. Guichet client         — Salma   : la question qui paie le loyer — « combien ça coûte ? ». Elle
 *                                       lit le catalogue du dépôt, jamais un modèle. Sans elle, le
 *                                       bureau saurait architecturer un agent mais pas annoncer un
 *                                       prix : la page aurait l'air savante et serait inutile.
 *
 * Règle de conduite inchangée : une commande est branchée sur une fonction du dépôt, ou elle
 * n'existe pas. Ce qui sort d'un modèle est *étiqueté* comme tel (rôle 6), jamais présenté comme un
 * fait ; tout ce qui est chiffré sort des fichiers du dépôt.
 */

export type RoleId = "receveur" | "architecte" | "chercheuse" | "codeur" | "operateur" | "memoire" | "generatif" | "guichet";

export type CmdId =
  | "fiche"
  | "lancer"
  | "etat"
  | "plan"
  | "outils"
  | "budget"
  | "chercher"
  | "sources"
  | "revue"
  | "route"
  | "executer"
  | "boucle"
  | "rappeler"
  | "empreinte"
  | "frais"
  | "rediger"
  | "resumer"
  | "comparer"
  | "chiffrer"
  | "delais"
  | "devis"
  | "phase"
  | "brief";

export type Command = {
  id: CmdId;
  label: Record<Lang, string>;
  /** the words that route a free-text order to this command — fr, en, ar together */
  words: string[];
  /** what actually runs, printed under the button: a hidden action is a magic trick */
  runs: string;
};

export type Role = {
  id: RoleId;
  name: string;
  portrait: string;
  title: Record<Lang, string>;
  /** the mission, one sentence — the thing this role is accountable for */
  mission: Record<Lang, string>;
  /** what it never does, said before anyone asks */
  never: Record<Lang, string>;
  commands: Command[];
  /** the example typed in the input, grey, so the box is never empty and never a guess */
  example: Record<Lang, string>;
  /** true for the one role that talks to a model — the page says so in colour */
  model?: boolean;
};

export const ROLES: Role[] = [
  {
    id: "receveur",
    name: "Idriss",
    portrait: "/equipe/atelier.webp",
    title: { fr: "Receveur de fiches", en: "Fiche receiver", ar: "مستقبل البطائق" },
    mission: {
      fr: "Recevoir une fiche — une idée, un prompt, un plan, un bout de code — la découper en étapes adressables, l'envoyer aux bons agents, et rendre un reçu qui dit ce qui a réellement tourné.",
      en: "Take a fiche — an idea, a prompt, a plan, a piece of code — cut it into addressable steps, send it to the right agents, and return a receipt saying what actually ran.",
      ar: "استقبال بطاقة — فكرة، أمر، خطة أو قطعة كود — تقطيعها إلى خطوات، إرسالها إلى الوكلاء المناسبين، وإرجاع وصل يقول ما اشتغل فعلاً.",
    },
    never: {
      fr: "Il ne fait pas le travail des autres et n'invente aucune étape : une fiche dont aucune ligne n'est adressable est refusée, avec la liste de ce qui est adressable.",
      en: "He does not do the others' work and invents no step: a fiche whose lines are all unaddressable is refused, with the list of what is addressable.",
      ar: "لا يقوم بعمل الآخرين ولا يختلق خطوات: البطاقة التي لا سطر فيها قابل للتوجيه تُرفض، مع قائمة ما يمكن توجيهه.",
    },
    commands: [
      {
        id: "fiche",
        label: { fr: "Recevoir cette fiche", en: "Receive this fiche", ar: "استلم هذه البطاقة" },
        words: MOTS.fiche,
        runs: "src/bureau/fiche.ts → lire() puis plan() : découpe, empreinte SHA-256, contrôles",
      },
      {
        id: "lancer",
        label: { fr: "Lancer la fiche", en: "Run the fiche", ar: "شغّل البطاقة" },
        words: MOTS.lancer,
        runs: "chaque étape exécutée pour de vrai par le rôle désigné (src/bureau/execute.ts)",
      },
      {
        id: "etat",
        label: { fr: "État du bureau", en: "Office state", ar: "حالة المكتب" },
        words: MOTS.etat,
        runs: "src/bureau/roles.ts → ROLES (rôles, commandes, fonctions branchées)",
      },
    ],
    example: {
      fr: "Idée : un agent qui répond aux clients en darija et donne les prix du catalogue. Prompt : « réponds en darija, ne cite jamais un prix hors catalogue ». Plan : 1) chercher les prix 2) rédiger 3) vérifier.",
      en: "Idea: an agent that answers clients in Darija and gives catalogue prices. Prompt: “answer in Darija, never quote a price outside the catalogue”. Plan: 1) fetch prices 2) draft 3) verify.",
      ar: "فكرة: وكيل يجيب الزبناء بالدارجة ويعطي أثمنة الكتالوج. أمر: «أجب بالدارجة، ولا تذكر ثمنًا خارج الكتالوج». خطة: 1) جلب الأثمنة 2) الصياغة 3) التحقق.",
    },
  },
  {
    id: "architecte",
    name: "Nadir",
    portrait: "/bureau/architecte.webp",
    title: { fr: "Architecture d'agent", en: "Agent architecture", ar: "هندسة الوكيل" },
    mission: {
      fr: "Transformer une fiche en plan tenable : quels nœuds, quels outils du dépôt, combien de tours, combien de secondes, et où ça casse.",
      en: "Turn a fiche into a plan that holds: which nodes, which repo tools, how many turns, how many seconds, and where it breaks.",
      ar: "تحويل البطاقة إلى خطة قابلة للتنفيذ: أي عقد، أي أدوات من المستودع، كم دورة، كم ثانية، وأين تنكسر.",
    },
    never: {
      fr: "Elle ne code pas et n'appelle aucun modèle : un plan d'architecture se lit dans les outils qui existent, pas dans une imagination.",
      en: "It writes no code and calls no model: an architecture plan is read from the tools that exist, not from imagination.",
      ar: "لا تكتب كودًا ولا تستدعي نموذجًا: خطة الهندسة تُقرأ من الأدوات الموجودة، لا من الخيال.",
    },
    commands: [
      {
        id: "plan",
        label: { fr: "Plan d'architecture", en: "Architecture plan", ar: "خطة الهندسة" },
        words: MOTS.plan,
        runs: "src/bureau/fiche.ts → plan() + src/tools/catalog.ts (les outils qui existent vraiment)",
      },
      {
        id: "outils",
        label: { fr: "Quels outils existent", en: "Which tools exist", ar: "ما الأدوات الموجودة" },
        words: MOTS.outils,
        runs: "src/tools/catalog.ts → TOOLS (nom, groupe, lancé où, licence)",
      },
      {
        id: "budget",
        label: { fr: "Budget de la boucle", en: "Loop budget", ar: "ميزانية الحلقة" },
        words: MOTS.budget,
        runs: "calculé : étapes × délai, plafonds de la route, quota horaire",
      },
    ],
    example: {
      fr: "Architecture : un agent qui lit une fiche, cherche des sources, rédige, puis vérifie le site avant de répondre.",
      en: "Architecture: an agent that reads a fiche, searches sources, drafts, then checks the site before answering.",
      ar: "هندسة: وكيل يقرأ بطاقة، يبحث عن مصادر، يصيغ، ثم يتحقق من الموقع قبل الجواب.",
    },
  },
  {
    id: "chercheuse",
    name: "Rania",
    portrait: "/bureau/chercheuse.webp",
    title: { fr: "Recherche augmentée", en: "Augmented research", ar: "بحث معزّز" },
    mission: {
      fr: "Chercher vraiment — fil d'actualité et encyclopédie, sans clé et sans facture — et rendre des sources datées, pas une impression.",
      en: "Actually search — news feed and encyclopedia, no key and no bill — and return dated sources, not an impression.",
      ar: "البحث فعلاً — خلاصة الأخبار والموسوعة، بدون مفتاح وبدون فاتورة — وإرجاع مصادر مؤرخة، لا انطباع.",
    },
    never: {
      fr: "Elle ne cite jamais une source qu'elle n'a pas lue : si la recherche ne rend rien, elle dit zéro et s'arrête là.",
      en: "She never cites a source she has not read: if the search returns nothing, she says zero and stops there.",
      ar: "لا تستشهد بمصدر لم تقرأه: إن لم يُرجع البحث شيئًا، تقول صفر وتتوقف.",
    },
    commands: [
      {
        id: "chercher",
        label: { fr: "Chercher", en: "Search", ar: "ابحث" },
        words: MOTS.chercher,
        runs: "src/atelier/research.ts → webSources() (Google News RSS + API Wikipédia)",
      },
      {
        id: "sources",
        label: { fr: "Les sources retenues", en: "Sources kept", ar: "المصادر المحفوظة" },
        words: MOTS.sources,
        runs: "webSources() puis filtre des URLs en double — rien n'est noté sans lien",
      },
    ],
    example: {
      fr: "Cherche : agent de recherche augmentée en production, ce qui casse en vrai.",
      en: "Search: augmented research agents in production, what actually breaks.",
      ar: "ابحث: وكلاء البحث المعزّز في الإنتاج، وما ينكسر فعلاً.",
    },
  },
  {
    id: "codeur",
    name: "Mehdi",
    portrait: "/bureau/codeur.webp",
    title: { fr: "Codage assisté", en: "Assisted coding", ar: "برمجة بمساعدة" },
    mission: {
      fr: "Passer du code au crible de règles écrites — pas d'un modèle — et vérifier qu'une route existe vraiment sur le site déployé.",
      en: "Put code through written rules — not a model — and check that a route really exists on the deployed site.",
      ar: "فحص الكود بقواعد مكتوبة — لا بنموذج — والتحقق من أن مسارًا موجود فعلاً على الموقع المنشور.",
    },
    never: {
      fr: "Elle ne déploie rien et ne dit jamais « ça compile » : elle n'a pas de compilateur ici, seulement des règles et des sondes.",
      en: "It deploys nothing and never says “it compiles”: there is no compiler here, only rules and probes.",
      ar: "لا تنشر شيئًا ولا تقول «الكود يُترجم»: لا يوجد مترجم هنا، فقط قواعد وسondes.",
    },
    commands: [
      {
        id: "revue",
        label: { fr: "Revue de code", en: "Code review", ar: "مراجعة الكود" },
        words: MOTS.revue,
        runs: "règles déterministes sur le texte collé (console, TODO, any, secrets, catch vide, URL en dur)",
      },
      {
        id: "route",
        label: { fr: "Cette route existe ?", en: "Does this route exist?", ar: "هل هذا المسار موجود؟" },
        words: MOTS.route,
        runs: "GET réel sur l'origine du site, statut renvoyé tel quel",
      },
    ],
    example: {
      fr: "Revue : const x: any = fetch('http://localhost:3000/api'); console.log(x); // TODO",
      en: "Review: const x: any = fetch('http://localhost:3000/api'); console.log(x); // TODO",
      ar: "مراجعة: const x: any = fetch('http://localhost:3000/api'); console.log(x); // TODO",
    },
  },
  {
    id: "operateur",
    name: "Ilyas",
    portrait: "/bureau/operatrice.webp",
    title: { fr: "Agent en travail", en: "Agent at work", ar: "وكيل في العمل" },
    mission: {
      fr: "Exécuter la fiche pour de vrai : une boucle bornée, un contrôle par étape, un journal lisible, et l'échec rendu tel quel.",
      en: "Run the fiche for real: a bounded loop, one check per step, a readable log, and failure returned as it is.",
      ar: "تنفيذ البطاقة فعلاً: حلقة محدودة، تحقّق لكل خطوة، سجل مقروء، والفشل يُرجَع كما هو.",
    },
    never: {
      fr: "Il ne boucle pas sans fin : six étapes au maximum, huit secondes par contrôle, et il s'arrête au premier refus.",
      en: "He never loops forever: six steps maximum, eight seconds per check, and he stops at the first refusal.",
      ar: "لا يدور بلا نهاية: ست خطوات كحد أقصى، ثماني ثوان لكل تحقق، ويتوقف عند أول رفض.",
    },
    commands: [
      {
        id: "executer",
        label: { fr: "Exécuter", en: "Execute", ar: "نفّذ" },
        words: MOTS.executer,
        runs: "GET /api/health + sondes de portes fermées, en une passe",
      },
      {
        id: "boucle",
        label: { fr: "Boucle de la fiche", en: "Fiche loop", ar: "حلقة البطاقة" },
        words: MOTS.boucle,
        runs: "une étape de la fiche = un rôle = une fonction réelle, arrêt au premier échec",
      },
    ],
    example: {
      fr: "Exécute : contrôle de santé du site, puis des deux portes payantes.",
      en: "Execute: site health check, then the two paid doors.",
      ar: "نفّذ: فحص صحة الموقع، ثم البابين المدفوعين.",
    },
  },
  {
    id: "memoire",
    name: "Kenza",
    portrait: "/bureau/memoire.webp",
    title: { fr: "Mémoire", en: "Memory", ar: "الذاكرة" },
    mission: {
      fr: "Se souvenir de ce qui est écrit dans le dépôt — pas de ce qui a été dit — et dater ce qui vieillit.",
      en: "Remember what is written in the repo — not what was said — and date what ages.",
      ar: "تتذكر ما هو مكتوب في المستودع — لا ما قيل — وتؤرخ ما يقدم.",
    },
    never: {
      fr: "Elle n'invente aucun souvenir : sans fichier, sans ligne, il n'y a pas de mémoire.",
      en: "She invents no memory: without a file, without a line, there is no memory.",
      ar: "لا تختلق ذكريات: بدون ملف وبدون سطر، لا توجد ذاكرة.",
    },
    commands: [
      {
        id: "rappeler",
        label: { fr: "Rappeler", en: "Recall", ar: "تذكّر" },
        words: MOTS.rappeler,
        runs: "src/atlas/gates.json + docs/ + reports/ : les archives réellement écrites",
      },
      {
        id: "empreinte",
        label: { fr: "Empreinte de la fiche", en: "Fiche fingerprint", ar: "بصمة البطاقة" },
        words: MOTS.empreinte,
        runs: "SHA-256 du texte normalisé, calculé sur place (crypto.subtle)",
      },
      {
        id: "frais",
        label: { fr: "Qu'est-ce qui a vieilli", en: "What has aged", ar: "ما الذي قدم" },
        words: MOTS.frais,
        runs: "src/services/catalog.ts + date du jour : âge des chiffres publiés",
      },
    ],
    example: {
      fr: "Rappelle-moi ce qui a été écrit sur les portiers et leur nombre.",
      en: "Recall what was written about the gates and how many there are.",
      ar: "ذكّرني بما كُتب عن البوابات وعددها.",
    },
  },
  {
    id: "generatif",
    name: "Hiba",
    portrait: "/bureau/plume.webp",
    title: { fr: "IA générative", en: "Generative AI", ar: "ذكاء توليدي" },
    mission: {
      fr: "Rédiger avec le modèle du studio — et montrer, chiffres en main, l'endroit exact où le modèle se trompe.",
      en: "Write with the studio's model — and show, figures in hand, exactly where the model gets it wrong.",
      ar: "الصياغة بنموذج الاستوديو — وإظهار، بالأرقام، الموضع الذي يخطئ فيه النموذج.",
    },
    never: {
      fr: "Son texte est étiqueté « écrit par un modèle » : aucun chiffre de ses réponses ne peut servir de devis.",
      en: "Her text is labelled “written by a model”: no figure in her answers can be used as a quote.",
      ar: "نصّها يُوسم «كتبه نموذج»: لا رقم في أجوبتها يصلح كعرض سعر.",
    },
    model: true,
    commands: [
      {
        id: "rediger",
        label: { fr: "Rédiger", en: "Draft", ar: "صياغة" },
        words: MOTS.rediger,
        runs: "routeChatComplete() — chaîne gratuite du dépôt · sortie étiquetée modèle",
      },
      {
        id: "resumer",
        label: { fr: "Résumer", en: "Summarise", ar: "تلخيص" },
        words: MOTS.resumer,
        runs: "routeChatComplete() — même chaîne, même étiquette",
      },
      {
        id: "comparer",
        label: { fr: "Modèle contre catalogue", en: "Model vs catalogue", ar: "النموذج ضد الكتالوج" },
        words: MOTS.comparer,
        runs: "pose la question du prix au modèle, puis compare au catalogue du dépôt",
      },
    ],
    example: {
      fr: "Rédige trois lignes pour présenter le bureau à un client pressé.",
      en: "Draft three lines presenting the office to a client in a hurry.",
      ar: "اكتب ثلاثة أسطر لتقديم المكتب لزون مشغول.",
    },
  },
];

/* Le guichet est déclaré à part : il n'est pas dans la liste des six agents demandés, mais sans lui
 * le bureau ne saurait pas répondre « combien ça coûte ». Il est poussé dans la même liste pour que
 * le plan, le routage et la page n'aient qu'une seule source : ROLES. */
const GUICHET: Role = {
  id: "guichet",
  name: "Salma",
  portrait: "/equipe/guichet.webp",
  title: { fr: "Guichet client", en: "Client desk", ar: "شباك الزبناء" },
  mission: {
    fr: "Répondre à la question qui fait vivre le studio — combien, en combien de jours — avec la ligne du catalogue, jamais une estimation.",
    en: "Answer the question that keeps the studio alive — how much, in how many days — with the catalogue line, never an estimate.",
    ar: "الإجابة على السؤال الذي يعيش منه الاستوديو — بكم وفي كم يوم — بسطر الكتالوج، لا بتقدير.",
  },
  never: {
    fr: "Elle n'accorde aucune remise et n'invente aucun prix : une remise se décide dans le catalogue, pas dans une conversation.",
    en: "She grants no discount and invents no price: a discount is decided in the catalogue, not in a conversation.",
    ar: "لا تمنح أي تخفيض ولا تختلق ثمنًا: التخفيض يُقرَّر في الكتالوج، لا في محادثة.",
  },
  commands: [
    {
      id: "chiffrer",
      label: { fr: "Chiffrer une offre", en: "Price an offer", ar: "تسعير عرض" },
      words: MOTS.chiffrer,
      runs: "src/services/catalog.ts → offer (prix, délai, ce qui est compris / refusé)",
    },
    {
      id: "delais",
      label: { fr: "Les délais", en: "Delays", ar: "المدد" },
      words: MOTS.delais,
      runs: "src/services/catalog.ts → days, offre par offre",
    },
    {
      id: "devis",
      label: { fr: "Préparer un devis", en: "Prepare a quote", ar: "تحضير عرض" },
      words: MOTS.devis,
      runs: "POST interne /api/atelier (mode plan, zéro outil) + catalog.ts",
    },
  ],
  example: {
    fr: "Combien pour un site vitrine, et en combien de jours ?",
    en: "How much for a showcase site, and in how many days?",
    ar: "بشحال موقع تعريفي، وفي كم يوم؟",
  },
};

ROLES.push(GUICHET);

/* Chaque agent reçoit une commande de plus, la même pour tous : **sa** phase du plan SaaS
 * (`src/bureau/saas.ts`). Une seule phase par agent, sinon « qui fait quoi » redevient flou — et
 * c'est exactement ce que la demande reprochait au bureau d'avant. */
for (const role of ROLES) {
  role.commands.push({
    id: "phase",
    label: { fr: "Ma phase SaaS", en: "My SaaS phase", ar: "مرحلتي في SaaS" },
    words: MOTS.phase,
    runs: "src/bureau/saas.ts → PHASES : tâches, effort, critère d'acceptation, [to fill] déclarés",
  });
}

/* Le receveur a en plus le brief entier : huit phases, huit propriétaires, un seul tableau. */
ROLES.find((role) => role.id === "receveur")!.commands.push({
  id: "brief",
  label: { fr: "Le brief SaaS entier", en: "The whole SaaS brief", ar: "الموجز الكامل" },
  words: MOTS.brief,
  runs: "src/bureau/saas.ts → PHASES (8 phases, un propriétaire par phase, [to fill] comptés)",
});

export function roleById(id: string): Role | undefined {
  return ROLES.find((role) => role.id === id);
}

/** la forme sur laquelle on compare : minuscules, sans accents, ligatures défaites.
 *  « nœuds » doit matcher « noeud », sinon une ligne d'architecture tombe sur un autre agent. */
export function aplatir(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[\u2019\u2018]/g, "'");
}

/** the command a sentence asks for, or null — the floor under every model */
/* Un mot compte s'il est **entier**, avec un pluriel toléré. La différence n'est pas cosmétique :
 * en cherchant « lien » n'importe où, la phrase « fais un truc pour le *client* » trouvait « lien »
 * dans « c-lien-t » et partait vers l'agent qui vérifie des routes. Un faux positif de routage ne
 * se voit pas — il produit juste une réponse à côté. */
export function contient(flat: string, word: string): boolean {
  const mot = aplatir(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${mot}s?(?![\\p{L}\\p{N}])`, "u").test(flat);
}

export function route(role: Role, text: string): CmdId | null {
  const flat = aplatir(text);
  let best: { id: CmdId; score: number } | null = null;
  for (const command of role.commands) {
    const score = command.words.filter((word) => contient(flat, word)).length;
    if (score > 0 && (!best || score > best.score)) best = { id: command.id, score };
  }
  return best?.id ?? null;
}

/* Le meilleur rattachement, tous agents confondus.
 *
 * Une phrase peut toucher deux vocabulaires (« cherche des sources sur les agents » : *cherche* et
 * *agent*). Prendre le premier rôle de la liste ferait gagner l'architecte sur une demande de
 * recherche. On compte donc les mots reconnus, et le plus de mots gagne — à égalité, l'ordre du
 * bureau tranche, et c'est déterministe. */
export function bestMatch(text: string): { role: RoleId; command: CmdId; score: number } | null {
  const flat = aplatir(text);
  let best: { role: RoleId; command: CmdId; score: number } | null = null;
  for (const role of ROLES) {
    if (role.id === "receveur") continue;
    for (const command of role.commands) {
      const score = command.words.filter((word) => contient(flat, word)).length;
      if (score > 0 && (!best || score > best.score)) best = { role: role.id, command: command.id, score };
    }
  }
  return best;
}

export type Step = { role: RoleId; command: CmdId; why: string };

/* La distribution — la seule fonction que le receveur s'autorise.
 *
 * Elle lit une fiche ligne par ligne et rend, pour chaque ligne, le rôle qui sait y répondre. Une
 * ligne qui ne se rattache à rien ne devient pas une étape : elle est comptée comme refusée, et le
 * reçu le dit.
 */
export function plan(text: string): Step[] {
  const lines = text
    .split(/[\n;·]+|(?<=\.)\s+/)
    .map((line) => line.replace(/^\s*\d+[).]\s*/, "").trim())
    .filter((line) => line.length > 2);

  const steps: Step[] = [];
  for (const line of lines) {
    const match = bestMatch(line);
    if (match && !steps.some((step) => step.role === match.role && step.command === match.command)) {
      steps.push({ role: match.role, command: match.command, why: line.slice(0, 90) });
    }
  }
  return steps;
}

/** what the office can answer at all — printed when a fiche is refused */
export function addressable(): { role: RoleId; words: string[] }[] {
  return ROLES.filter((role) => role.id !== "receveur").map((role) => ({
    role: role.id,
    words: role.commands.flatMap((command) => command.words),
  }));
}
