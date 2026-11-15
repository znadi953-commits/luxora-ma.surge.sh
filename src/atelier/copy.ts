import type { Lang } from "@/i18n/lang";

import type { Kind, StageId } from "./types";

/* Les mots de la page — trois langues, exhaustives, comme le reste du dépôt. */

export type AtelierCopy = {
  head: { title: string; accent: string; lead: string };
  facts: { label: string; note: string }[];
  form: {
    topic: string;
    topicPlaceholder: string;
    goal: string;
    goalPlaceholder: string;
    kinds: string;
    minutes: string;
    plan: string;
    execute: string;
    running: string;
    note: string;
  };
  kinds: Record<Kind, string>;
  stages: Record<StageId, string>;
  /** what each stage does, printed on the page even before a run */
  stageNotes: Record<StageId, string>;
  states: Record<string, string>;
  result: {
    empty: string;
    sources: string;
    picked: string;
    missions: string;
    audits: string;
    report: string;
    copy: string;
    copied: string;
    download: string;
    why: string;
    tool: string;
    needs: string;
    costs: string;
    handed: string;
    estimate: string;
  };
  honest: { title: string; lines: string[] };
};

const fr: AtelierCopy = {
  head: {
    title: "L'atelier cherche, choisit, produit, puis se relit.",
    accent: "Sept étapes, et aucune ne ment.",
    lead: "Donnez un sujet : l'atelier lit le web et l'encyclopédie, note chaque source avec une arithmétique affichée, retient l'idée la mieux étayée, en tire des missions qui nomment des outils réels, les exécute, puis passe les livrables aux trois portes du studio. Ce qui échoue est écrit comme un échec.",
  },
  facts: [
    { label: "7 étapes", note: "recherche → tri → choix → missions → production → audit → paquet" },
    { label: "0 modèle", note: "pour la recherche, le tri et le choix : deux sources publiques et des additions" },
    { label: "0 clé", note: "en mode plan : fil d'actualité + Wikipédia, rien à payer" },
  ],
  form: {
    topic: "Le sujet",
    topicPlaceholder: "boulangerie artisanale à Casablanca",
    goal: "Le but (facultatif)",
    goalPlaceholder: "trouver un angle pour une page d'accueil",
    kinds: "Ce que vous voulez en sortir",
    minutes: "Minutes acceptées",
    plan: "Planifier (gratuit)",
    execute: "Exécuter (jetons)",
    running: "L'atelier travaille…",
    note: "Le plan est gratuit et sans compte. L'exécution lance de vrais outils — image, vidéo, site, code — et se paie en jetons, au prix que chaque outil annonce.",
  },
  kinds: {
    text: "texte",
    image: "image",
    video: "vidéo",
    film: "film court",
    site: "site",
    app: "app / APK",
    algorithm: "algorithme",
    plan: "plan",
  },
  stages: {
    recherche: "Recherche",
    tri: "Tri",
    choix: "Choix",
    missions: "Missions",
    production: "Production",
    audit: "Audit",
    paquet: "Paquet",
  },
  stageNotes: {
    recherche: "Quatre moteurs : le fil d'actualité, l'encyclopédie, la lecture longue d'une source et les notes déjà apprises.",
    tri: "Chaque source reçoit une note calculée : recouvrement avec le sujet, profondeur, nature du moteur, fraîcheur. Le détail est affiché.",
    choix: "L'idée la mieux notée gagne, avec l'angle qu'elle apporte — pas la plus flatteuse, la mieux étayée.",
    missions: "Une mission par livrable. Chacune nomme un outil réel, sa durée et son prix ; sans outil, c'est un brief remis à l'agent.",
    production: "Les missions d'outil s'exécutent, une par une, avec le temps et le coût annoncés à l'avance.",
    audit: "Les livrables passent les trois portes du studio : design, vérification des promesses, SEO.",
    paquet: "Un rapport markdown, les liens des livrables, et les échecs nommés au lieu d'être cachés.",
  },
  states: {
    attente: "en attente",
    encours: "en cours",
    fait: "fait",
    rate: "échec",
    saute: "sauté",
    planifiee: "planifiée",
    faite: "livrée",
    ratee: "échec",
    passe: "remise",
  },
  result: {
    empty: "Le rapport apparaîtra ici. Le plan suffit à voir les sources, les notes et les missions.",
    sources: "Sources retenues",
    picked: "Idée retenue",
    missions: "Missions",
    audits: "Audit",
    report: "Rapport",
    copy: "copier",
    copied: "copié",
    download: "télécharger",
    why: "détail du calcul",
    tool: "outil",
    needs: "durée",
    costs: "prix",
    handed: "brief remis à l'agent",
    estimate: "Coût annoncé",
  },
  honest: {
    title: "Ce que l'atelier ne fait pas",
    lines: [
      "**Il n'invente pas d'outil.** Chaque mission nomme un outil qui existe dans le dépôt, avec sa signature et son prix ; s'il n'y en a pas, la mission est un brief remis à l'agent.",
      "**Il ne produit pas d'APK.** Un APK signé demande un JDK, le SDK Android et une clé : l'atelier construit le squelette et la coquille PWA, et le dit.",
      "**Il ne note pas deux fois la même source.** Une source qui ne partage aucun mot avec le sujet est écartée, même si elle vient d'une encyclopédie.",
      "**Il ne cache pas un échec.** Un outil qui tombe laisse une ligne rouge dans le rapport, jamais un livrable imaginaire.",
    ],
  },
};

const en: AtelierCopy = {
  head: {
    title: "The atelier researches, picks, produces — then reads itself back.",
    accent: "Seven stages, and none of them lies.",
    lead: "Give it a subject: it reads the web and the encyclopaedia, scores every source with arithmetic you can see, keeps the best-evidenced idea, turns it into missions that name real tools, runs them, then hands the deliverables to the studio's three gates. What fails is written as a failure.",
  },
  facts: [
    { label: "7 stages", note: "research → rank → pick → missions → produce → audit → package" },
    { label: "0 model", note: "for research, ranking and picking: two public sources and additions" },
    { label: "0 key", note: "in plan mode: news feed + Wikipedia, nothing to pay" },
  ],
  form: {
    topic: "The subject",
    topicPlaceholder: "artisan bakery in Casablanca",
    goal: "The goal (optional)",
    goalPlaceholder: "find an angle for a home page",
    kinds: "What you want out of it",
    minutes: "Minutes allowed",
    plan: "Plan (free)",
    execute: "Run (tokens)",
    running: "The atelier is working…",
    note: "The plan is free and needs no account. Running launches real tools — image, video, site, code — and is billed in tokens, at the price each tool states.",
  },
  kinds: {
    text: "text",
    image: "image",
    video: "video",
    film: "short film",
    site: "site",
    app: "app / APK",
    algorithm: "algorithm",
    plan: "plan",
  },
  stages: {
    recherche: "Research",
    tri: "Ranking",
    choix: "Choice",
    missions: "Missions",
    production: "Production",
    audit: "Audit",
    paquet: "Package",
  },
  stageNotes: {
    recherche: "Four engines: the news feed, the encyclopaedia, the long read of one source, and the notes already learned.",
    tri: "Every source gets a computed score: overlap with the subject, depth, kind of engine, freshness. The breakdown is printed.",
    choix: "The best-scored idea wins, with the angle it brings — not the flattering one, the best-evidenced one.",
    missions: "One mission per deliverable. Each names a real tool, its duration and its price; with no tool, it is a brief handed to the agent.",
    production: "Tool missions run one by one, with the time and the cost announced beforehand.",
    audit: "The deliverables go through the studio's three gates: design, promise verification, SEO.",
    paquet: "A markdown report, the links to the deliverables, and failures named instead of hidden.",
  },
  states: {
    attente: "waiting",
    encours: "running",
    fait: "done",
    rate: "failed",
    saute: "skipped",
    planifiee: "planned",
    faite: "delivered",
    ratee: "failed",
    passe: "handed over",
  },
  result: {
    empty: "The report appears here. A plan is enough to see the sources, the scores and the missions.",
    sources: "Kept sources",
    picked: "Chosen idea",
    missions: "Missions",
    audits: "Audit",
    report: "Report",
    copy: "copy",
    copied: "copied",
    download: "download",
    why: "score breakdown",
    tool: "tool",
    needs: "time",
    costs: "price",
    handed: "brief handed to the agent",
    estimate: "Announced cost",
  },
  honest: {
    title: "What the atelier does not do",
    lines: [
      "**It does not invent a tool.** Every mission names a tool that exists in the repository, with its signature and its price; when there is none, the mission is a brief handed to the agent.",
      "**It does not build an APK.** A signed APK needs a JDK, the Android SDK and a key: the atelier builds the scaffold and the PWA shell, and says so.",
      "**It does not count a source twice.** A source that shares no word with the subject is dropped, even from an encyclopaedia.",
      "**It does not hide a failure.** A tool that falls leaves a red line in the report, never an imagined deliverable.",
    ],
  },
};

const ar: AtelierCopy = {
  head: {
    title: "الورشة تبحث، تختار، تُنتج، ثم تقرأ نفسها.",
    accent: "سبع مراحل، ولا واحدة منها تكذب.",
    lead: "أعطها موضوعاً: تقرأ الويب والموسوعة، وتُعطي كل مصدر نقطة بحساب ظاهر، وتحتفظ بالفكرة الأكثر إسناداً، وتحوّلها إلى مهام تسمّي أدوات حقيقية، وتنفّذها، ثم تمرّر التسليمات على أبواب الاستوديو الثلاثة. وما يفشل يُكتب فشلاً.",
  },
  facts: [
    { label: "7 مراحل", note: "بحث ← ترتيب ← اختيار ← مهام ← إنتاج ← تدقيق ← حزمة" },
    { label: "بلا نموذج", note: "في البحث والترتيب والاختيار: مصدران عموميان وجمع" },
    { label: "بلا مفتاح", note: "في وضع التخطيط: الأخبار وويكيبيديا، بلا دفع" },
  ],
  form: {
    topic: "الموضوع",
    topicPlaceholder: "مخبزة تقليدية في الدار البيضاء",
    goal: "الهدف (اختياري)",
    goalPlaceholder: "إيجاد زاوية لصفحة رئيسية",
    kinds: "ما تريده في النهاية",
    minutes: "الدقائق المسموحة",
    plan: "خطّط (مجاناً)",
    execute: "نفّذ (رموز)",
    running: "الورشة تعمل…",
    note: "التخطيط مجاني وبلا حساب. التنفيذ يشغّل أدوات حقيقية — صورة، فيديو، موقع، كود — ويُدفع بالرموز، بالسعر الذي تعلنه كل أداة.",
  },
  kinds: {
    text: "نص",
    image: "صورة",
    video: "فيديو",
    film: "فيلم قصير",
    site: "موقع",
    app: "تطبيق / APK",
    algorithm: "خوارزمية",
    plan: "خطة",
  },
  stages: {
    recherche: "البحث",
    tri: "الترتيب",
    choix: "الاختيار",
    missions: "المهام",
    production: "الإنتاج",
    audit: "التدقيق",
    paquet: "الحزمة",
  },
  stageNotes: {
    recherche: "أربعة محرّكات: الأخبار، والموسوعة، والقراءة الطويلة لمصدر واحد، والملاحظات المتعلَّمة سابقاً.",
    tri: "كل مصدر يأخذ نقطة محسوبة: التقاطع مع الموضوع، والعمق، ونوع المحرّك، والحداثة. والتفصيل معروض.",
    choix: "الفكرة الأعلى نقطة تفوز، بالزاوية التي تجلبها — لا الأجمل، بل الأكثر إسناداً.",
    missions: "مهمة لكل تسليم. كل واحدة تسمّي أداة حقيقية ومدتها وثمنها؛ وبلا أداة، فهي موجز يُسلَّم للمساعد.",
    production: "مهام الأدوات تُنفَّذ واحدة واحدة، بالوقت والكلفة المعلنة مسبقاً.",
    audit: "التسليمات تمرّ على أبواب الاستوديو الثلاثة: التصميم، والتحقق من الوعود، وSEO.",
    paquet: "تقرير markdown، وروابط التسليمات، والفشل مسمّى لا مخفي.",
  },
  states: {
    attente: "بالانتظار",
    encours: "جارٍ",
    fait: "تم",
    rate: "فشل",
    saute: "تم تجاوزه",
    planifiee: "مبرمجة",
    faite: "مسلَّمة",
    ratee: "فشل",
    passe: "مسلَّمة للمساعد",
  },
  result: {
    empty: "سيظهر التقرير هنا. التخطيط يكفي لرؤية المصادر والنقاط والمهام.",
    sources: "المصادر المحتفظ بها",
    picked: "الفكرة المختارة",
    missions: "المهام",
    audits: "التدقيق",
    report: "التقرير",
    copy: "نسخ",
    copied: "نُسخ",
    download: "تحميل",
    why: "تفصيل الحساب",
    tool: "الأداة",
    needs: "المدة",
    costs: "الثمن",
    handed: "موجز مُسلَّم للمساعد",
    estimate: "الكلفة المعلنة",
  },
  honest: {
    title: "ما لا تفعله الورشة",
    lines: [
      "**لا تختلق أداة.** كل مهمة تسمّي أداة موجودة في المستودع، بتوقيعها وثمنها؛ وإن لم توجد، فالمهمة موجز يُسلَّم للمساعد.",
      "**لا تبني APK.** ملف APK موقَّع يحتاج JDK وSDK ومفتاحاً: الورشة تبني الهيكل وغلاف PWA، وتقول ذلك.",
      "**لا تحسب المصدر مرتين.** المصدر الذي لا يشارك الموضوع أي كلمة يُستبعد، حتى لو كان من موسوعة.",
      "**لا تخفي فشلاً.** الأداة التي تسقط تترك سطراً أحمر في التقرير، لا تسليماً متخيلاً.",
    ],
  },
};

export const ATELIER_COPY: Record<Lang, AtelierCopy> = { fr, en, ar };
