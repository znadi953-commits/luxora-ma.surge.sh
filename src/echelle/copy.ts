import type { Lang } from "@/i18n/lang";
import type { RungState } from "./ladder";

/* Les mots de /echelle, trois fois. Exhaustif par construction : un barreau ajouté dans ladder.ts
 * sans ses mots ici ne compile pas, donc la page ne peut pas sortir à moitié traduite.
 */

export type EchelleCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    ladderTitle: string;
    numbersLabel: string;
    evidenceLabel: string;
    asksLabel: string;
    truthLabel: string;
    missingLabel: string;
    states: Record<RungState, { label: string; note: string }>;
    verdictTitle: string;
    verdictLead: string;
    sellTitle: string;
    sell: string[];
    neverTitle: string;
    never: string[];
    cta: { label: string; href: string }[];
    verifyTitle: string;
    verifyLead: string;
    verify: { label: string; href: string }[];
    footnote: string;
  };
  rungs: Record<string, { name: string; asks: string; truth: string; missing: string }>;
};

const fr: EchelleCopy = {
  ui: {
    eyebrow: "L'échelle · du modèle à l'ASI, sans mentir",
    title: "Où en est ce studio sur l'échelle de l'IA — et où il ne sera jamais",
    lead:
      "Sept barreaux, du modèle qui répond à l'intelligence qui se dépasse. Pour chacun : ce qu'il demande, ce qui existe vraiment ici, avec le fichier à ouvrir, et ce qui manque. La règle est simple : si la preuve n'est pas dans le dépôt, le barreau descend d'un cran.",
    ladderTitle: "Les sept barreaux",
    numbersLabel: "chiffres recomptés",
    evidenceLabel: "Preuves dans le dépôt",
    asksLabel: "Ce que le barreau demande",
    truthLabel: "Ce qui existe ici",
    missingLabel: "Ce qui manque",
    states: {
      atteint: { label: "atteint", note: "un portier le vérifie à chaque passage" },
      partiel: { label: "partiel", note: "une partie existe, l'autre est nommée" },
      "hors-de-portee": { label: "hors de portée", note: "aucun studio ne peut le livrer aujourd'hui" },
      speculation: { label: "spéculation", note: "pas de plan d'ingénierie derrière" },
    },
    verdictTitle: "Le verdict, en deux lignes",
    verdictLead:
      "Un studio de neuf offres ne construit pas une AGI, et celui-ci ne le prétendra pas. Ce qu'il peut faire — et ce qu'il fait déjà — c'est la partie ennuyeuse et décisive : des agents qui nomment leurs outils, bornent leur budget, laissent une trace, reprennent après une panne et refusent de marcher quand ils ne savent pas.",
    sellTitle: "Ce qui se vend",
    sell: [
      "L1 — un agent qui agit avec de vrais outils, et pas une démo qui invente un outil",
      "L2 — une course qui se vérifie, s'arrête et demande votre accord avant de dépenser",
      "L3 — des rôles séparés, avec la trace de qui a produit quel fichier",
      "L4 — l'orchestration : reçu, reprise, manifestes, déclencheurs — ce qui tient en production",
    ],
    neverTitle: "Ce qui ne se vendra pas ici",
    never: [
      "« AGI » : aucune preuve publique n'existe, et un studio n'a ni les données ni les machines pour en produire une",
      "« ASI » : il n'y a pas de plan d'ingénierie, donc il n'y a pas de devis",
      "« une IA qui apprend toute seule votre métier » : ce qui s'apprend ici s'apprend avec vous, en une séance de 45 minutes",
    ],
    cta: [
      { label: "Les neuf offres et leur prix", href: "/services" },
      { label: "L'atelier, en vrai", href: "/atelier" },
      { label: "Le périmètre — ce qu'on refuse", href: "/perimetre" },
    ],
    verifyTitle: "Comment vérifier cette page vous-même",
    verifyLead:
      "Rien ici n'est à croire sur parole : chaque barreau cite le fichier ou la commande qui le prouve, et les nombres affichés sont recomptés par les portiers du dépôt (scripts/audit/) avant chaque livraison. Si un chiffre change dans le code, il change sur cette page.",
    verify: [
      { label: "L'atlas : la carte du site et de ses portiers", href: "/atlas" },
      { label: "Le guide : comment le studio est fait", href: "/guide" },
      { label: "Le diagnostic : ce qui marche, ce qui casse", href: "/diagnostic" },
    ],
    footnote:
      "Cette page est tenue à la main, et c'est voulu : un barreau ne monte que si sa preuve existe dans le dépôt. Si une preuve disparaît, le barreau redescend — la page n'a pas le droit d'être plus optimiste que le code.",
  },
  rungs: {
    l0: {
      name: "L0 · Le modèle",
      asks: "Un modèle de langage qui lit une question et répond.",
      truth:
        "On l'utilise, on ne le fabrique pas. Appeler un modèle n'est pas en entraîner un : ce studio n'a ni les données, ni les machines, ni la raison de le faire. Il choisit un modèle par tâche, et il le dit.",
      missing: "Rien : c'est le barreau que tout le monde a déjà.",
    },
    l1: {
      name: "L1 · L'outil",
      asks: "Que le modèle agisse : lire une page, écrire une image, construire un site.",
      truth:
        "Soixante-cinq outils derrière un registre unique. Un nom absent du registre est refusé — donc l'atelier ne peut pas promettre un outil qui n'existe pas, ni le facturer.",
      missing: "Rien d'essentiel. Le registre est la partie la plus solide du dépôt.",
    },
    l2: {
      name: "L2 · L'agent",
      asks: "Planifier, exécuter, se vérifier, et savoir s'arrêter.",
      truth:
        "Sept étapes, une étape d'audit, un disjoncteur après deux échecs de suite, et une pause humaine qui n'encaisse rien avant votre accord.",
      missing:
        "Le même modèle écrit et juge. Sans second avis indépendant, un audit peut valider sa propre erreur — le contraire exact de ce qu'on vend.",
    },
    l3: {
      name: "L3 · L'équipe d'agents",
      asks: "Des rôles séparés qui se parlent, une trace par rôle, une escalade au lieu d'une hallucination.",
      truth:
        "Cinq rôles, une critique avant l'envoi, et une piste qui dit quel outil a produit quel fichier, avec l'empreinte de ses entrées.",
      missing:
        "Pas de budget propre par rôle : un rôle qui dérape n'est arrêté que par le disjoncteur global, pas par son propre compte.",
    },
    l4: {
      name: "L4 · L'orchestration",
      asks:
        "Ordonnancer, reprendre après une panne, borner le budget, ne jamais payer deux fois le même livrable.",
      truth:
        "Reçu d'exécution, course reprenable, neuf manifestes qui disent ce que chaque offre refuse, déclencheurs idempotents, piste — livrés cette semaine et vérifiés par les portiers.",
      missing:
        "Pas de file durable avec plusieurs travailleurs, ni de coût attribué par agent : tout tient dans une fonction de 300 secondes.",
    },
    l5: {
      name: "L5 · L'AGI",
      asks:
        "Une machine qui apprend une tâche nouvelle, n'importe laquelle, au niveau d'un humain, sans être reprogrammée.",
      truth:
        "Aucun système public ne le fait. Ce que ce dépôt sait faire, c'est mesurer : une note, son arithmétique, et la raison de chaque point.",
      missing:
        "Une définition testable et une preuve indépendante. Sans les deux, « AGI » est un mot de brochure — et une brochure ne fait pas un devis.",
    },
    l6: {
      name: "L6 · L'ASI",
      asks: "Un système qui s'améliore lui-même plus vite que ceux qui l'ont conçu.",
      truth:
        "Il n'existe pas, et il n'existe pas de plan d'ingénierie pour en construire un. Écrire une ligne de code ici serait un mensonge, pas une ambition.",
      missing:
        "Tout — y compris la partie dont personne ne parle : comment garder le contrôle de quelque chose qui va plus vite que vous.",
    },
  },
};

const en: EchelleCopy = {
  ui: {
    eyebrow: "The ladder · from a model to ASI, without lying",
    title: "Where this studio sits on the AI ladder — and where it will never be",
    lead:
      "Seven rungs, from the model that answers to the intelligence that outgrows itself. For each one: what it asks for, what really exists here with the file to open, and what is missing. The rule is simple — if the proof is not in the repository, the rung drops a notch.",
    ladderTitle: "The seven rungs",
    numbersLabel: "recounted figures",
    evidenceLabel: "Proof in the repository",
    asksLabel: "What the rung asks for",
    truthLabel: "What exists here",
    missingLabel: "What is missing",
    states: {
      atteint: { label: "reached", note: "a gate checks it on every run" },
      partiel: { label: "partial", note: "one part exists, the other is named" },
      "hors-de-portee": { label: "out of reach", note: "no studio can deliver it today" },
      speculation: { label: "speculation", note: "no engineering plan behind it" },
    },
    verdictTitle: "The verdict, in two lines",
    verdictLead:
      "A nine-offer studio does not build an AGI, and this one will not claim to. What it can do — and already does — is the boring, decisive part: agents that name their tools, cap their budget, leave a trail, resume after a crash, and refuse to guess when they do not know.",
    sellTitle: "What is for sale",
    sell: [
      "L1 — an agent that acts with real tools, not a demo that invents one",
      "L2 — a run that checks itself, stops, and asks before spending",
      "L3 — separate roles, with a trail of who produced which file",
      "L4 — orchestration: receipt, resume, manifests, triggers — the part that holds in production",
    ],
    neverTitle: "What will never be sold here",
    never: [
      "“AGI”: no public proof exists, and a studio has neither the data nor the machines to produce one",
      "“ASI”: there is no engineering plan, so there is no quote",
      "“an AI that learns your trade on its own”: what is learned here is learned with you, in one 45-minute session",
    ],
    cta: [
      { label: "The nine offers and their prices", href: "/services" },
      { label: "The atelier, for real", href: "/atelier" },
      { label: "The scope — what we refuse", href: "/perimetre" },
    ],
    verifyTitle: "How to check this page yourself",
    verifyLead:
      "Nothing here has to be taken on trust: every rung names the file or the command that proves it, and the numbers shown are recounted by the repository's own gates (scripts/audit/) before each delivery. If a number changes in the code, it changes on this page.",
    verify: [
      { label: "The atlas: the map of the site and its gates", href: "/atlas" },
      { label: "The guide: how the studio is built", href: "/guide" },
      { label: "The diagnostic: what works, what breaks", href: "/diagnostic" },
    ],
    footnote:
      "This page is maintained by hand, and that is the point: a rung only moves up when its proof exists in the repository. If a proof disappears, the rung goes back down — the page is not allowed to be more optimistic than the code.",
  },
  rungs: {
    l0: {
      name: "L0 · The model",
      asks: "A language model that reads a question and answers.",
      truth:
        "We use it, we do not build it. Calling a model is not training one: this studio has neither the data, nor the machines, nor a reason to try. It picks a model per task, and says so.",
      missing: "Nothing: it is the rung everybody already has.",
    },
    l1: {
      name: "L1 · The tool",
      asks: "That the model acts: read a page, write an image, build a website.",
      truth:
        "Sixty-five tools behind one registry. A name that is not in it is refused — so the atelier cannot promise a tool that does not exist, or bill for it.",
      missing: "Nothing essential. The registry is the most solid part of this repository.",
    },
    l2: {
      name: "L2 · The agent",
      asks: "Plan, execute, verify, and know how to stop.",
      truth:
        "Seven stages, an audit stage, a circuit breaker after two failures in a row, and a human pause that charges nothing before your approval.",
      missing:
        "The same model both writes and judges. Without an independent second opinion, an audit can validate its own mistake — the exact opposite of what we sell.",
    },
    l3: {
      name: "L3 · The agent team",
      asks: "Separate roles that talk, a trail per role, escalation instead of hallucination.",
      truth:
        "Five roles, a critique before sending, and a trail that says which tool produced which file, with the fingerprint of its inputs.",
      missing:
        "No budget per role: a role that drifts is stopped by the global breaker, not by its own account.",
    },
    l4: {
      name: "L4 · Orchestration",
      asks: "Schedule, resume after a crash, cap the budget, never pay twice for the same deliverable.",
      truth:
        "Execution receipt, resumable run, nine manifests that state what each offer refuses, idempotent triggers, a trail — shipped this week and checked by the gates.",
      missing:
        "No durable queue with several workers, and no cost attributed per agent: everything fits inside one 300-second function.",
    },
    l5: {
      name: "L5 · AGI",
      asks:
        "A machine that learns a new task, any task, at a human level, without being reprogrammed.",
      truth:
        "No public system does this. What this repository can do is measure: a score, its arithmetic, and the reason behind every point.",
      missing:
        "A testable definition and independent proof. Without both, “AGI” is a brochure word — and a brochure does not make a quote.",
    },
    l6: {
      name: "L6 · ASI",
      asks: "A system that improves itself faster than the people who built it.",
      truth:
        "It does not exist, and there is no engineering plan to build one. A line of code here would be a lie, not an ambition.",
      missing:
        "Everything — including the part nobody mentions: how to keep control of something faster than you.",
    },
  },
};

const ar: EchelleCopy = {
  ui: {
    eyebrow: "السلّم · من النموذج إلى الذكاء الفائق، بلا كذب",
    title: "أين يقف هذا الاستوديو على سلّم الذكاء الاصطناعي — وأين لن يقف أبدًا",
    lead:
      "سبع درجات، من النموذج الذي يجيب إلى الذكاء الذي يتجاوز نفسه. لكل درجة: ما تطلبه، وما يوجد فعلًا هنا مع الملف الذي يُفتح، وما ينقص. القاعدة بسيطة: إن لم يكن الدليل في المستودع، تنزل الدرجة واحدة.",
    ladderTitle: "الدرجات السبع",
    numbersLabel: "أرقام مُعاد عدّها",
    evidenceLabel: "أدلة في المستودع",
    asksLabel: "ما تطلبه الدرجة",
    truthLabel: "ما يوجد هنا",
    missingLabel: "ما ينقص",
    states: {
      atteint: { label: "مُحقَّق", note: "بوابة تتحقق منه في كل مرة" },
      partiel: { label: "جزئي", note: "جزء موجود، والآخر مسمّى" },
      "hors-de-portee": { label: "خارج المتناول", note: "لا استوديو يستطيع تقديمه اليوم" },
      speculation: { label: "تكهّن", note: "لا خطة هندسية وراءه" },
    },
    verdictTitle: "الحكم، في سطرين",
    verdictLead:
      "استوديو بتسع خدمات لا يبني ذكاءً عامًا، وهذا لن يدّعي ذلك. ما يستطيعه — وما يفعله أصلًا — هو الجزء المملّ والحاسم: وكلاء يسمّون أدواتهم، ويحدّون ميزانيتهم، ويتركون أثرًا، ويستأنفون بعد انقطاع، ويرفضون التخمين حين لا يعرفون.",
    sellTitle: "ما يُباع",
    sell: [
      "L1 — وكيل يعمل بأدوات حقيقية، لا عرض يخترع أداة",
      "L2 — جولة تتحقق من نفسها، وتتوقف، وتطلب موافقتك قبل الإنفاق",
      "L3 — أدوار منفصلة، مع أثر يبيّن من أنتج أي ملف",
      "L4 — التنسيق: إيصال، استئناف، بيانات الخدمات، محفّزات — ما يصمد في التشغيل",
    ],
    neverTitle: "ما لن يُباع هنا",
    never: [
      "« الذكاء العام »: لا دليل عام موجود، والاستوديو لا يملك البيانات ولا الآلات لإنتاجه",
      "« الذكاء الفائق »: لا خطة هندسية، إذًا لا عرض سعر",
      "« ذكاء يتعلّم مهنتك وحده »: ما يُتعلَّم هنا يُتعلَّم معك، في جلسة من 45 دقيقة",
    ],
    cta: [
      { label: "الخدمات التسع وأسعارها", href: "/services" },
      { label: "الورشة، فعليًا", href: "/atelier" },
      { label: "النطاق — ما نرفضه", href: "/perimetre" },
    ],
    verifyTitle: "كيف تتحقق من هذه الصفحة بنفسك",
    verifyLead:
      "لا شيء هنا يُقبل على الثقة: كل درجة تسمّي الملف أو الأمر الذي يثبتها، والأرقام المعروضة يعيد عدّها بوّابو المستودع (scripts/audit/) قبل كل تسليم. إن تغيّر رقم في الكود، تغيّر على هذه الصفحة.",
    verify: [
      { label: "الأطلس: خريطة الموقع وبوّاباته", href: "/atlas" },
      { label: "الدليل: كيف بُني الاستوديو", href: "/guide" },
      { label: "التشخيص: ما يعمل وما ينكسر", href: "/diagnostic" },
    ],
    footnote:
      "هذه الصفحة تُصان يدويًا، وهذا مقصود: الدرجة لا تصعد إلا إذا كان دليلها في المستودع. وإن اختفى دليل، نزلت الدرجة — فليس للصفحة أن تكون أكثر تفاؤلًا من الكود.",
  },
  rungs: {
    l0: {
      name: "L0 · النموذج",
      asks: "نموذج لغوي يقرأ سؤالًا ويجيب.",
      truth:
        "نستخدمه، ولا نصنعه. استدعاء نموذج ليس تدريبه: لا يملك هذا الاستوديو البيانات ولا الآلات ولا السبب. يختار نموذجًا لكل مهمة، ويقول ذلك.",
      missing: "لا شيء: إنها الدرجة التي يملكها الجميع.",
    },
    l1: {
      name: "L1 · الأداة",
      asks: "أن يتصرّف النموذج: يقرأ صفحة، يكتب صورة، يبني موقعًا.",
      truth:
        "خمس وستون أداة خلف سجل واحد. الاسم غير الموجود في السجل يُرفض — لذا لا تستطيع الورشة أن تعد بأداة غير موجودة، ولا أن تحاسب عليها.",
      missing: "لا شيء جوهري. السجل هو أمتن جزء في المستودع.",
    },
    l2: {
      name: "L2 · الوكيل",
      asks: "يخطّط، ينفّذ، يتحقق، ويعرف كيف يتوقف.",
      truth:
        "سبع مراحل، مرحلة تدقيق، قاطع بعد فشلين متتاليين، ووقفة بشرية لا تحسب شيئًا قبل موافقتك.",
      missing:
        "النموذج نفسه يكتب ويحكم. بلا رأي ثانٍ مستقل، قد يصادق التدقيق على خطئه — وهو عكس ما نبيعه تمامًا.",
    },
    l3: {
      name: "L3 · فريق الوكلاء",
      asks: "أدوار منفصلة تتحدث، أثر لكل دور، وتصعيد بدل الهذيان.",
      truth:
        "خمسة أدوار، نقد قبل الإرسال، وأثر يقول أي أداة أنتجت أي ملف مع بصمة مدخلاتها.",
      missing: "لا ميزانية لكل دور: الدور المنحرف يوقفه القاطع العام، لا حسابه الخاص.",
    },
    l4: {
      name: "L4 · التنسيق",
      asks: "جدولة، استئناف بعد انقطاع، سقف للميزانية، وألّا تدفع مرتين على نفس المُخرَج.",
      truth:
        "إيصال تنفيذ، جولة قابلة للاستئناف، تسع بيانات خدمات تقول ما ترفضه كل خدمة، محفّزات لا تتكرر، وأثر — أُنجزت هذا الأسبوع وتحققت منها البوابات.",
      missing:
        "لا طابور دائم بعدة عمّال، ولا كلفة منسوبة لكل وكيل: كل شيء داخل دالة واحدة من 300 ثانية.",
    },
    l5: {
      name: "L5 · الذكاء العام",
      asks: "آلة تتعلّم مهمة جديدة، أي مهمة، بمستوى إنسان، دون إعادة برمجة.",
      truth:
        "لا نظام عام يفعل ذلك. ما يعرفه هذا المستودع هو القياس: علامة، وحسابها، وسبب كل نقطة.",
      missing:
        "تعريف قابل للاختبار ودليل مستقل. بلا الاثنين، «الذكاء العام» كلمة إعلانية — والإعلان لا يصنع عرض سعر.",
    },
    l6: {
      name: "L6 · الذكاء الفائق",
      asks: "نظام يحسّن نفسه أسرع من الذين بنوه.",
      truth:
        "لا وجود له، ولا خطة هندسية لبنائه. سطر كود هنا سيكون كذبًا لا طموحًا.",
      missing:
        "كل شيء — بما فيه ما لا يقوله أحد: كيف تحافظ على السيطرة على شيء أسرع منك.",
    },
  },
};

export const ECHELLE_COPY: Record<Lang, EchelleCopy> = { fr, en, ar };
