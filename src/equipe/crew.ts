import type { Lang } from "@/i18n/lang";

/* L'équipe — quatre agents, quatre visages, quatre choses qu'ils savent vraiment faire.
 *
 * Règle de départ, la même que partout dans ce dépôt : **un agent ne fait que ce qu'une fonction du
 * dépôt sait faire**. Chaque action ci-dessous est branchée sur du code réel — le plan de l'atelier,
 * le routeur du guichet, les portiers, les manifestes de prix. Aucune action n'appelle un modèle de
 * langage : ce sont des réponses justes et vérifiables, pas des réponses plausibles.
 *
 * Ce que l'agent ne sait pas, il le dit. Ce qu'il n'a pas mesuré, il ne l'invente pas.
 */

export type AgentId = "atelier" | "guichet" | "vigie" | "scribe";

export type ActionId = "plan" | "prix" | "delai" | "audit" | "verif" | "couts" | "offres" | "refus";

export type Action = {
  id: ActionId;
  /** the label on the button, in the visitor's language */
  label: Record<Lang, string>;
  /** what the agent will actually run — written down, because a hidden action is a magic trick */
  runs: string;
};

export type Crew = {
  id: AgentId;
  /** the face, in public/ */
  portrait: string;
  name: string;
  role: Record<Lang, string>;
  /** the line the agent says when it greets you — short, in its own voice */
  hello: Record<Lang, string>;
  /** what it can be trusted with, one sentence */
  can: Record<Lang, string>;
  /** what it cannot do — said before anyone asks */
  cannot: Record<Lang, string>;
  actions: Action[];
  /** the voice used when this agent speaks: fr, en, ar only — darija is not offered */
  voice: Record<Lang, string>;
};

export const CREW: Crew[] = [
  {
    id: "atelier",
    portrait: "/equipe/atelier.webp",
    name: "Idriss",
    role: { fr: "L'atelier", en: "The workshop", ar: "الورشة" },
    hello: {
      fr: "Donnez-moi un sujet, je cherche, je trie, et je vous dis ce que je produirais — et à quel prix.",
      en: "Give me a subject. I search, I rank, and I tell you what I would produce — and what it costs.",
      ar: "أعطني موضوعًا، أبحث وأرتّب، وأقول لك ما سأنتجه — وبكم.",
    },
    can: {
      fr: "Chercher sur le web et dans la bibliothèque, noter chaque source avec son arithmétique, puis écrire les missions avec un outil réel et son prix.",
      en: "Search the web and the library, score every source with its arithmetic, then write the missions with a real tool and its price.",
      ar: "البحث في الويب والمكتبة، وتنقيط كل مصدر بحسابه، ثم كتابة المهام بأداة حقيقية وسعرها.",
    },
    cannot: {
      fr: "Rien ne se produit en mode plan : aucun outil n'est lancé, aucun jeton n'est dépensé. Pour produire, il faut un compte et un accord de votre part.",
      en: "Nothing is produced in plan mode: no tool runs, no token is spent. To produce, you need an account and your approval.",
      ar: "لا شيء يُنتَج في وضع الخطة: لا أداة تُشغَّل ولا رمز يُنفَق. للإنتاج تحتاج حسابًا وموافقتك.",
    },
    actions: [
      { id: "plan", label: { fr: "Cherche « artisanat à Fès »", en: "Research “crafts in Fez”", ar: "ابحث عن «الصناعة التقليدية بفاس»" }, runs: "POST /api/atelier (mode plan)" },
    ],
    voice: { fr: "fr", en: "en", ar: "ar" },
  },
  {
    id: "guichet",
    portrait: "/equipe/guichet.webp",
    name: "Salma",
    role: { fr: "Le guichet", en: "The desk", ar: "الشبّاك" },
    hello: {
      fr: "Le prix, le délai, ce qui est compris, ce qui ne l'est pas : demandez, je réponds depuis la liste, jamais d'ailleurs.",
      en: "The price, the delay, what is included, what is not: ask, and I answer from the price list, never from elsewhere.",
      ar: "الثمن، المدة، ما يشمله العرض وما لا يشمله: اسأل، وأجيب من قائمة الأسعار، لا من مكان آخر.",
    },
    can: {
      fr: "Lire les neuf offres et répondre avec le prix exact, l'arithmétique du forfait et la ligne où chaque offre s'arrête.",
      en: "Read the nine offers and answer with the exact price, the pack's arithmetic, and the line where each offer stops.",
      ar: "قراءة الخدمات التسع والإجابة بالثمن الدقيق، وحساب العرض المجمّع، والحد الذي تتوقف عنده كل خدمة.",
    },
    cannot: {
      fr: "Elle n'improvise pas un prix : si la question sort de la liste, elle le dit et renvoie au guichet humain.",
      en: "She does not improvise a price: if the question leaves the list, she says so and points you to the human desk.",
      ar: "لا تخترع سعرًا: إن خرج السؤال عن القائمة، تقول ذلك وتُحيلك إلى الشبّاك البشري.",
    },
    actions: [
      { id: "prix", label: { fr: "Combien pour le forfait ?", en: "How much for the pack?", ar: "بكم العرض المجمّع؟" }, runs: "GET /api/quote + l'arithmétique de l'offre" },
      { id: "delai", label: { fr: "Combien de jours ?", en: "How many days?", ar: "كم يومًا؟" }, runs: "les neuf offres, champ « days »" },
    ],
    voice: { fr: "fr", en: "en", ar: "ar" },
  },
  {
    id: "vigie",
    portrait: "/equipe/vigie.webp",
    name: "Nadia",
    role: { fr: "La vigie", en: "The watch", ar: "المراقبة" },
    hello: {
      fr: "Je regarde le site, pas vos promesses : est-ce qu'il répond, est-ce qu'il est complet, est-ce que ses chiffres sont à jour.",
      en: "I look at the site, not at your promises: does it answer, is it complete, are its figures up to date.",
      ar: "أنظر إلى الموقع لا إلى وعودك: هل يستجيب، هل هو كامل، هل أرقامه محدّثة.",
    },
    can: {
      fr: "Interroger la santé du site, les neuf manifestes et le compte des portiers — et vous dire lequel des trois ne répond pas.",
      en: "Check the site's health, the nine manifests and the gate count — and tell you which of the three is not answering.",
      ar: "فحص صحة الموقع، وبيانات الخدمات التسع، وعدد البوابات — وأقول لك أيّها لا يستجيب.",
    },
    cannot: {
      fr: "Elle ne note pas votre site à vous depuis cette page : pour ça, il y a /diagnostic, et il est gratuit.",
      en: "She does not grade your own site from this page: for that there is /diagnostic, and it is free.",
      ar: "لا تُقيّم موقعك من هذه الصفحة: لذلك يوجد /diagnostic، وهو مجاني.",
    },
    actions: [
      { id: "audit", label: { fr: "Le site répond ?", en: "Is the site up?", ar: "هل الموقع يعمل؟" }, runs: "GET /api/health (base + secret de session)" },
      { id: "verif", label: { fr: "Où sont les chiffres ?", en: "Where do the figures come from?", ar: "من أين الأرقام؟" }, runs: "GET /api/manifests + src/atlas/gates.json" },
    ],
    voice: { fr: "fr", en: "en", ar: "ar" },
  },
  {
    id: "scribe",
    portrait: "/equipe/scribe.webp",
    name: "Yassine",
    role: { fr: "Le scribe", en: "The scribe", ar: "الكاتب" },
    hello: {
      fr: "Je tiens le catalogue : ce que chaque offre promet, refuse, et à quel critère elle est réputée finie.",
      en: "I keep the catalogue: what each offer promises, refuses, and by which criterion it is considered done.",
      ar: "أحفظ الكتالوج: ما تعد به كل خدمة، وما ترفضه، وبأي معيار تُعدّ منتهية.",
    },
    can: {
      fr: "Lire les neuf manifestes et citer mot pour mot un refus — un refus écrit vaut mieux qu'une promesse orale.",
      en: "Read the nine manifests and quote a refusal word for word — a written refusal beats a verbal promise.",
      ar: "قراءة بيانات الخدمات التسع واقتباس رفض حرفيًا — الرفض المكتوب أفضل من الوعد الشفهي.",
    },
    cannot: {
      fr: "Il ne modifie aucun prix : il cite le catalogue. Un prix se change dans le catalogue, pas dans une conversation.",
      en: "He changes no price: he quotes the catalogue. A price changes in the catalogue, not in a conversation.",
      ar: "لا يعدّل أي سعر: يقتبس الكتالوج. السعر يتغيّر في الكتالوج لا في محادثة.",
    },
    actions: [
      { id: "offres", label: { fr: "Les neuf offres", en: "The nine offers", ar: "الخدمات التسع" }, runs: "GET /api/manifests → catalog.ts" },
      { id: "refus", label: { fr: "Qu'est-ce que vous refusez ?", en: "What do you refuse?", ar: "ماذا ترفضون؟" }, runs: "GET /api/manifests → refuses[]" },
    ],
    voice: { fr: "fr", en: "en", ar: "ar" },
  },
];

export function agentById(id: string): Crew | undefined {
  return CREW.find((agent) => agent.id === id);
}

/** the languages a voice is offered in — darija is not one of them, on purpose */
export const VOICE_LANGS = ["fr", "en", "ar"] as const;
export type VoiceLang = (typeof VOICE_LANGS)[number];
