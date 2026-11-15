import type { CoreId, LayerId, RailId, StageId, Tone } from "./arch";

/* L'architecture, trois langues, exhaustif sur les couches, les rails, la boucle et les étapes.
 *
 * Les pastilles de la feuille de route ne sont pas ici : ce sont des noms propres (Python, n8n, RAG),
 * ils ne se traduisent pas. Ce qui se traduit, c'est ce qu'on en dit — et le ton, qui est le vrai
 * contenu de cette page.
 */

export type ArchCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    layersTitle: string;
    layersLead: string;
    railLeft: string;
    railRight: string;
    layerHint: string;
    whatItIs: string;
    whatItCosts: string;
    where: string;
    coreTitle: string;
    coreLead: string;
    coreLoop: string;
    coreStop: string;
    roadmapTitle: string;
    roadmapLead: string;
    honest: string;
    ctaQuote: string;
    ctaOffer: string;
    ctaScope: string;
    legend: string;
  };
  layers: Record<LayerId, { name: string; what: string; where: string }>;
  rails: Record<RailId, { name: string; line: string }>;
  core: Record<CoreId, { name: string; line: string }>;
  stages: Record<StageId, string>;
  tones: Record<Tone, string>;
};

const fr: ArchCopy = {
  ui: {
    eyebrow: "L'architecture · la pile réelle, avec ses portes",
    title: "Sept couches, deux rails, une boucle. Voilà comment c'est construit.",
    lead:
      "Une pile se lit de haut en bas : ce qui entre, ce qui décide, ce qui sait, ce qui exécute, ce qui reste. Les deux rails — sécurité à gauche, observabilité à droite — traversent toutes les couches, parce qu'aucune d'elles ne se corrige toute seule après coup.",
    layersTitle: "La pile, couche par couche",
    layersLead: "Touchez une couche : elle dit ce qu'elle est, ce qu'elle coûte, et où la voir tourner.",
    railLeft: "Sécurité et gouvernance",
    railRight: "Observabilité et retour",
    layerHint: "Touchez une couche pour l'ouvrir.",
    whatItIs: "Ce qu'elle est",
    whatItCosts: "Ce qu'elle coûte",
    where: "Où la voir",
    coreTitle: "La boucle d'un agent, en sept temps",
    coreLead:
      "Le même dessin pour les trois agents du diagnostic et pour les six du contenu : entrée, perception, plan, raisonnement, mémoire, action, sortie. Ce qui change n'est pas la boucle, c'est ce qu'on autorise à la fin.",
    coreLoop: "La mémoire se relit à chaque tour — sinon l'agent répète l'erreur du tour d'avant.",
    coreStop: "À chaque tour, une porte : si la réponse n'est pas sûre, l'agent le dit au lieu d'inventer.",
    roadmapTitle: "La feuille de route, en trois tons",
    roadmapLead:
      "Rose : c'est en ligne et vous pouvez l'ouvrir. Jaune : c'est la suite, dans l'ordre. Bleu barré : on ne le fera pas, et on dit pourquoi.",
    honest:
      "Une architecture n'est pas une promesse : c'est la liste de ce qui existe, avec la porte de chaque couche et le prix de chaque couche. Ce qui n'est pas en ligne est dans la troisième colonne, et il y reste jusqu'à ce qu'il tourne.",
    ctaQuote: "Décrire mon cas",
    ctaOffer: "L'offre sur mesure",
    ctaScope: "Ce qu'on fait, ce qu'on ne fait pas",
    legend: "La légende",
  },
  layers: {
    entrees: {
      name: "Ce qui entre",
      what: "Un formulaire, une adresse, une capture. Rien de plus : un brief de trois lignes suffit.",
      where: "Le formulaire de demande, et le champ du diagnostic.",
    },
    experience: {
      name: "L'expérience et l'accès",
      what: "Les pages publiques et les routes qui les servent — ce que le visiteur touche avant tout le reste.",
      where: "Le proxy décide qui entre ; chaque route limite son propre débit.",
    },
    orchestration: {
      name: "L'orchestration",
      what: "Qui décide quoi : un routeur, un superviseur par campagne, six agents pour le contenu, trois pour le diagnostic.",
      where: "Chaque agent a une page, et chaque page nomme son agent.",
    },
    connaissance: {
      name: "La connaissance",
      what: "Ce que les agents ont le droit de savoir : le corpus de ce site, et rien d'autre sur vous.",
      where: "Le RAG, la recherche plein texte, et les sources de chaque fiche.",
    },
    modeles: {
      name: "Les modèles",
      what: "La chaîne gratuite par défaut, vos clés si vous en voulez. Aucun modèle n'est vendu comme s'il était à nous.",
      where: "Le routeur de modèles écrit quel modèle a répondu, et à quel prix.",
    },
    outils: {
      name: "Les outils et les actions",
      what: "Ce qui sort vraiment : des commandes, des fichiers, un message. Tout ce qui sort passe par une file et un oui.",
      where: "Les sept couches, dont la porte humaine — la seule qu'on ne retire pas.",
    },
    donnees: {
      name: "Les données et les systèmes",
      what: "Ce qui reste après le run : une trace, un coût, une décision. Pas les clés de vos comptes.",
      where: "Les runs, le périmètre, et la page qui dit ce qu'on ne garde pas.",
    },
  },
  rails: {
    securite: {
      name: "Sécurité et gouvernance",
      line: "Quatre questions posées à chaque couche, pas une fois pour toutes.",
    },
    observabilite: {
      name: "Observabilité et retour",
      line: "Une trace, un coût, une qualité — et ce que la qualité change au tour d'après.",
    },
  },
  core: {
    entree: { name: "L'entrée", line: "Une adresse, un fichier, une phrase. Rien n'est deviné à cette étape." },
    percevoir: { name: "Percevoir", line: "Lire la page telle qu'elle est servie : statut, en-têtes, contenu, poids." },
    planifier: { name: "Planifier", line: "Découper la demande en vérifications numérotées, pas en intentions." },
    raisonner: { name: "Raisonner", line: "Comparer ce qui a été observé à la règle écrite. La règle est dans le code, pas dans le prompt." },
    memoire: { name: "Se souvenir", line: "Relire le tour d'avant pour ne pas répéter la même erreur." },
    agir: { name: "Agir", line: "Écrire le correctif, le PDF, le script. Sortir quelque chose que vous pouvez ouvrir." },
    sortie: { name: "La sortie", line: "Un rapport avec ses preuves, et une porte : rien ne part sans que vous le voyiez." },
  },
  stages: {
    programmation: "Programmer et prompter",
    agents: "Les bases des agents",
    modeles: "Les modèles et les API",
    outils: "Les outils",
    orchestration: "L'orchestration",
    memoire: "La mémoire",
    connaissance: "La connaissance et le RAG",
    deploiement: "Le déploiement",
    securite: "Sécurité et gouvernance",
  },
  tones: {
    livre: "en ligne",
    ensuite: "ensuite",
    refus: "refusé",
  },
};

const en: ArchCopy = {
  ui: {
    eyebrow: "The architecture · the real stack, with its doors",
    title: "Seven layers, two rails, one loop. This is how it is built.",
    lead:
      "A stack reads top to bottom: what comes in, what decides, what knows, what executes, what remains. The two rails — security on the left, observability on the right — run through every layer, because none of them fixes itself afterwards.",
    layersTitle: "The stack, layer by layer",
    layersLead: "Touch a layer: it says what it is, what it costs, and where you can watch it run.",
    railLeft: "Security and governance",
    railRight: "Observability and feedback",
    layerHint: "Touch a layer to open it.",
    whatItIs: "What it is",
    whatItCosts: "What it costs",
    where: "Where to see it",
    coreTitle: "An agent's loop, in seven beats",
    coreLead:
      "The same drawing for the diagnostic's three agents and the content engine's six: input, perception, plan, reasoning, memory, action, output. What changes is not the loop, it is what we allow at the end.",
    coreLoop: "Memory is re-read every turn — otherwise the agent repeats last turn's mistake.",
    coreStop: "Every turn has a door: when the answer is not certain, the agent says so instead of inventing.",
    roadmapTitle: "The roadmap, in three tones",
    roadmapLead:
      "Pink: it is live and you can open it. Yellow: it is next, in order. Struck blue: we will not build it, and we say why.",
    honest:
      "An architecture is not a promise: it is the list of what exists, with each layer's door and each layer's price. What is not live sits in the third column, and stays there until it runs.",
    ctaQuote: "Describe my case",
    ctaOffer: "The custom offer",
    ctaScope: "What we do, and what we do not",
    legend: "The key",
  },
  layers: {
    entrees: {
      name: "What comes in",
      what: "A form, an address, a screenshot. Nothing more: a three-line brief is enough.",
      where: "The request form, and the diagnostic field.",
    },
    experience: {
      name: "Experience and access",
      what: "The public pages and the routes that serve them — what the visitor touches before anything else.",
      where: "The proxy decides who gets in; each route limits its own rate.",
    },
    orchestration: {
      name: "Orchestration",
      what: "Who decides what: a router, one supervisor per campaign, six agents for content, three for the diagnostic.",
      where: "Every agent has a page, and every page names its agent.",
    },
    connaissance: {
      name: "Knowledge",
      what: "What the agents are allowed to know: this site's corpus, and nothing else about you.",
      where: "The RAG, the full-text search, and the sources of each sheet.",
    },
    modeles: {
      name: "The models",
      what: "The free chain by default, your keys if you want them. No model is sold as if it were ours.",
      where: "The model router writes which model answered, and at what price.",
    },
    outils: {
      name: "Tools and actions",
      what: "What really leaves: commands, files, a message. Everything that leaves goes through a queue and a yes.",
      where: "The seven layers, including the human gate — the one we never remove.",
    },
    donnees: {
      name: "Data and systems",
      what: "What remains after the run: a trace, a cost, a decision. Not your account keys.",
      where: "The runs, the scope, and the page that says what we do not keep.",
    },
  },
  rails: {
    securite: { name: "Security and governance", line: "Four questions asked of every layer, not once and for all." },
    observabilite: { name: "Observability and feedback", line: "A trace, a cost, a quality — and what quality changes next turn." },
  },
  core: {
    entree: { name: "Input", line: "An address, a file, a sentence. Nothing is guessed at this step." },
    percevoir: { name: "Perceive", line: "Read the page as it is served: status, headers, content, weight." },
    planifier: { name: "Plan", line: "Cut the request into numbered checks, not intentions." },
    raisonner: { name: "Reason", line: "Compare what was observed to the written rule. The rule lives in code, not in the prompt." },
    memoire: { name: "Remember", line: "Re-read the previous turn so the same mistake is not repeated." },
    agir: { name: "Act", line: "Write the fix, the PDF, the script. Ship something you can open." },
    sortie: { name: "Output", line: "A report with its evidence, and a door: nothing leaves before you see it." },
  },
  stages: {
    programmation: "Programming and prompting",
    agents: "Agent basics",
    modeles: "Models and APIs",
    outils: "Tools",
    orchestration: "Orchestration",
    memoire: "Memory",
    connaissance: "Knowledge and RAG",
    deploiement: "Deployment",
    securite: "Security and governance",
  },
  tones: { livre: "live", ensuite: "next", refus: "refused" },
};

const ar: ArchCopy = {
  ui: {
    eyebrow: "البنية · الحزمة الحقيقية، بأبوابها",
    title: "سبع طبقات، ومسارات جانبية، وحلقة واحدة. هكذا بُنِي.",
    lead:
      "تُقرأ الحزمة من الأعلى إلى الأسفل: ما يدخل، وما يقرّر، وما يعرف، وما ينفّذ، وما يبقى. والمسارَان — الأمان يسارًا والمراقبة يمينًا — يعبران كل الطبقات، لأن أيًا منها لا يُصلَح بعد وقوعه.",
    layersTitle: "الحزمة، طبقةً طبقة",
    layersLead: "المس طبقة: تقول ما هي، وما تكلّفه، وأين تراها تعمل.",
    railLeft: "الأمان والحوكمة",
    railRight: "المراقبة والرجوع",
    layerHint: "المس طبقة لتفتحها.",
    whatItIs: "ما هي",
    whatItCosts: "ما تكلّفه",
    where: "أين تراها",
    coreTitle: "حلقة الوكيل، في سبع خطوات",
    coreLead:
      "الرسم نفسه لوكلاء التشخيص الثلاثة ولوكلاء المحتوى الستة: دخول، إدراك، خطة، استدلال، ذاكرة، فعل، خروج. الذي يتغيّر ليس الحلقة، بل ما نسمح به في النهاية.",
    coreLoop: "الذاكرة تُقرأ في كل دور — وإلا كرّر الوكيل خطأ الدور السابق.",
    coreStop: "في كل دور باب: إن لم يكن الجواب مؤكدًا، يقول الوكيل ذلك بدل أن يختلق.",
    roadmapTitle: "خريطة الطريق، بثلاثة ألوان",
    roadmapLead:
      "الوردي: منشور ويمكنك فتحه. الأصفر: التالي، بالترتيب. الأزرق المشطوب: لن نبنيه، ونقول لماذا.",
    honest:
      "البنية ليست وعدًا: إنها قائمة ما هو موجود، مع باب كل طبقة وثمن كل طبقة. وما ليس منشورًا يبقى في العمود الثالث حتى يعمل.",
    ctaQuote: "اشرح حالتي",
    ctaOffer: "العرض على المقاس",
    ctaScope: "ما نفعله وما لا نفعله",
    legend: "المفتاح",
  },
  layers: {
    entrees: {
      name: "ما يدخل",
      what: "نموذج، أو عنوان، أو صورة. لا أكثر: ثلاثة أسطر تكفي.",
      where: "نموذج الطلب، وحقل التشخيص.",
    },
    experience: {
      name: "التجربة والوصول",
      what: "الصفحات العامة والمسارات التي تخدمها — ما يلمسه الزائر قبل كل شيء.",
      where: "الـ proxy يقرّر من يدخل؛ وكل مسار يحدّ وتيرته.",
    },
    orchestration: {
      name: "التنسيق",
      what: "من يقرّر ماذا: موجّه، ومشرف لكل حملة، وستة وكلاء للمحتوى، وثلاثة للتشخيص.",
      where: "لكل وكيل صفحة، وكل صفحة تسمّي وكيلها.",
    },
    connaissance: {
      name: "المعرفة",
      what: "ما يُسمح للوكلاء بمعرفته: متن هذا الموقع، ولا شيء عنك.",
      where: "الـ RAG، والبحث النصّي، ومصادر كل بطاقة.",
    },
    modeles: {
      name: "النماذج",
      what: "السلسلة المجانية افتراضيًا، ومفاتيحك إن أردت. لا نموذج يُباع كأنه لنا.",
      where: "موجّه النماذج يكتب أي نموذج أجاب، وبأي ثمن.",
    },
    outils: {
      name: "الأدوات والأفعال",
      what: "ما يخرج فعلًا: أوامر، وملفات، ورسالة. وكل ما يخرج يمرّ بطابور و«نعم».",
      where: "الطبقات السبع، ومنها البوابة البشرية — الوحيدة التي لا نزيلها.",
    },
    donnees: {
      name: "البيانات والأنظمة",
      what: "ما يبقى بعد التشغيل: أثر، وتكلفة، وقرار. لا مفاتيح حساباتك.",
      where: "التشغيلات، والنطاق، والصفحة التي تقول ما لا نحتفظ به.",
    },
  },
  rails: {
    securite: { name: "الأمان والحوكمة", line: "أربعة أسئلة تُسأل لكل طبقة، لا مرة واحدة." },
    observabilite: { name: "المراقبة والرجوع", line: "أثر، وتكلفة، وجودة — وما تغيّره الجودة في الدور التالي." },
  },
  core: {
    entree: { name: "الدخول", line: "عنوان، أو ملف، أو جملة. ولا شيء يُخمَّن في هذه الخطوة." },
    percevoir: { name: "الإدراك", line: "قراءة الصفحة كما تُخدَم: الحالة والترويسات والمحتوى والحجم." },
    planifier: { name: "التخطيط", line: "تقطيع الطلب إلى فحوص مرقّمة، لا نوايا." },
    raisonner: { name: "الاستدلال", line: "مقارنة ما لوحظ بالقاعدة المكتوبة. القاعدة في الكود، لا في الـ prompt." },
    memoire: { name: "التذكّر", line: "إعادة قراءة الدور السابق حتى لا يتكرّر الخطأ." },
    agir: { name: "الفعل", line: "كتابة الإصلاح، أو الـ PDF، أو السكربت. إخراج شيء يمكن فتحه." },
    sortie: { name: "الخروج", line: "تقرير بأدلّته، وباب: لا شيء يخرج قبل أن تراه." },
  },
  stages: {
    programmation: "البرمجة والـ prompting",
    agents: "أساسيات الوكلاء",
    modeles: "النماذج وواجهات API",
    outils: "الأدوات",
    orchestration: "التنسيق",
    memoire: "الذاكرة",
    connaissance: "المعرفة والـ RAG",
    deploiement: "النشر",
    securite: "الأمان والحوكمة",
  },
  tones: { livre: "منشور", ensuite: "التالي", refus: "مرفوض" },
};

export const ARCH_COPY: Record<"fr" | "en" | "ar", ArchCopy> = { fr, en, ar };
