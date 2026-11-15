import type { Lang } from "@/i18n/lang";

/* ZIN AI AGENT — la page de l'agent, écrite trois fois.
 *
 * Le type est la liste de contrôle : une phrase manquante ne compile pas, donc la page ne peut pas
 * sortir à moitié traduite. La copie ne contient **aucun chiffre** : les rares qui sont affichés
 * viennent du dépôt (le registre d'outils, les offres, les rôles) et sont comptés au rendu.
 *
 * Chaque capacité porte trois lignes, et la troisième est la plus importante : **ce qu'elle ne fait
 * pas**. Une carte qui ne dit pas ses limites est une publicité ; c'est exactement ce qu'on refuse.
 */

export type AgentCapability = {
  /** le numéro affiché sur la carte, 1 à 6, dans l'ordre du travail */
  n: string;
  name: string;
  line: string;
  does: string;
  cannot: string;
  href: string;
  /** le mot du pied de carte, comme sur une plaque : 3 mots au plus */
  badge: string;
};

export type AgentCopy = {
  eyebrow: string;
  titleA: string;
  titleB: string;
  tagline: string;
  lead: string;
  coreName: string;
  coreRole: string;
  coreNote: string;
  ctaPrimary: string;
  ctaGhost: string;
  cardsTitle: string;
  cardsLead: string;
  cards: AgentCapability[];
  bandTitle: string;
  band: { label: string; text: string }[];
  limitsTitle: string;
  limitsLead: string;
  limits: string[];
  howTitle: string;
  howLead: string;
  steps: { n: string; name: string; text: string }[];
  closeTitle: string;
  closeLead: string;
  closeCta: string;
  numbersLabel: string;
  numbers: { value: string; label: string; href: string }[];
};

const fr: AgentCopy = {
  eyebrow: "Casablanca · un seul agent",
  titleA: "ZIN AI",
  titleB: "AGENT",
  tagline: "L'IA qui fait plus que discuter.",
  lead:
    "Six capacités, un seul agent : il planifie, il agit avec ses outils, il vérifie son propre travail, et il vous rend un résultat utilisable. Chaque carte ci-dessous dit ce qui tourne vraiment ici — et ce qui ne tourne pas encore.",
  coreName: "Zin",
  coreRole: "agent unique",
  coreNote: "Un fil de travail, six capacités",
  ctaPrimary: "Ouvrir l'agent",
  ctaGhost: "Voir où il s'arrête",
  cardsTitle: "Six capacités, un seul agent",
  cardsLead: "Cliquez une carte : elle ouvre l'endroit du studio qui fait vraiment ce travail aujourd'hui.",
  cards: [
    {
      n: "01",
      name: "Agent",
      line: "Une tâche en plusieurs étapes, menée jusqu'au bout",
      does: "Il planifie, appelle les outils du registre, contrôle son résultat, et s'arrête au lieu d'inventer. Chaque étape est facturée au prix affiché.",
      cannot: "Il ne décide pas à votre place : une action qui engage de l'argent attend votre accord.",
      href: "/atelier",
      badge: "Autonome · vérifié",
    },
    {
      n: "02",
      name: "Recherche",
      line: "Chercher sur le web et garder les sources",
      does: "Recherche web, lecture de pages, et la réponse conserve les liens qu'elle a lus. Quatre archives d'images et de vidéos libres sont interrogées directement.",
      cannot: "Aucune base payante, aucun site qui bloque les robots : dans ce cas la page le dit — elle ne remplit pas le vide.",
      href: "/inside",
      badge: "Sources citées",
    },
    {
      n: "03",
      name: "Données",
      line: "Lire un fichier, un tableau, une capture d'écran",
      does: "Lit les images et les documents envoyés, en extrait le texte et les nombres, et répond dessus.",
      cannot: "Ce n'est pas un tableur : il ne refait pas vos calculs de paie et n'invente aucun chiffre manquant — il écrit « à remplir ».",
      href: "/sequence",
      badge: "Fichier → réponse",
    },
    {
      n: "04",
      name: "Contenu",
      line: "Sites, images, vidéos et voix dans une même session",
      does: "Un site construit en code, des images, des clips, des voix-off en français, anglais et arabe, et le montage qui les assemble en un MP4.",
      cannot: "La vidéo est rendue dans votre navigateur : un téléphone très ancien peut abandonner, et la page le dit avant de lancer.",
      href: "/services",
      badge: "Créer · exporter",
    },
    {
      n: "05",
      name: "Web",
      line: "Agir sur le web, pas seulement le lire",
      does: "Publie le site qu'il vient de construire, trouve des entreprises et leurs contacts publics, ouvre un formulaire de devis.",
      cannot: "Aucun numéro privé, rien derrière un compte : la liste complète de ce qu'on refuse est écrite sur la page du périmètre.",
      href: "/perimetre",
      badge: "Navigateur en main",
    },
    {
      n: "06",
      name: "Super-agent",
      line: "Plusieurs capacités dans un même travail",
      does: "Un seul fil : chercher, écrire, illustrer, filmer, monter, publier. Chaque étape laisse une trace qui dit quelle fonction a produit quoi.",
      cannot: "Ce n'est ni une AGI ni une ASI : l'agent ne se réécrit pas lui-même. La page « échelle » dit où ça s'arrête, barreau par barreau.",
      href: "/echelle",
      badge: "Un objectif, tout le reste",
    },
  ],
  bandTitle: "Ce qui ne change pas d'une carte à l'autre",
  band: [
    { label: "Un seul agent", text: "six capacités, un seul fil de travail" },
    { label: "Prix affiché", text: "chaque action annonce son coût avant de tourner" },
    { label: "Aucun chiffre inventé", text: "un nombre inconnu s'écrit « à remplir »" },
    { label: "La preuve à côté", text: "chaque promesse renvoie à la page qui la montre" },
    { label: "Trois langues", text: "français, anglais, arabe — sens droite-à-gauche compris" },
  ],
  limitsTitle: "Ce que l'agent ne fera pas",
  limitsLead: "Les mêmes refus que partout ailleurs dans le studio, écrits ici pour qu'on n'ait pas à les chercher.",
  limits: [
    "Il ne promet aucun résultat chiffré : ni « +40 % de ventes », ni « 10 000 visiteurs ».",
    "Il ne télécharge aucun numéro privé et ne contourne aucun compte.",
    "Il ne facture pas un chiffre qui n'est pas au catalogue.",
    "Il ne se présente pas comme un modèle de langage quand il répond par des règles : la mention « mots-clés » est affichée.",
    "Il ne livre pas un site qui n'a pas passé ses propres portiers.",
  ],
  howTitle: "Comment il travaille, en trois temps",
  howLead: "Le même chemin pour toutes les cartes : on demande, il exécute, il montre ce qu'il a fait.",
  steps: [
    { n: "1", name: "Vous demandez", text: "Une phrase suffit. Il reformule la tâche et annonce son prix avant de commencer." },
    { n: "2", name: "Il exécute", text: "Plan, outils, contrôles. Une pause vous est demandée quand une action engage de l'argent." },
    { n: "3", name: "Vous vérifiez", text: "Le résultat arrive avec la trace de ce qui l'a produit : quel outil, quel fichier, quelle page." },
  ],
  closeTitle: "Un agent, pas un abonnement de plus",
  closeLead: "Compte gratuit avec des jetons de départ, prix affiché pour chaque action, et rien qui se renouvelle sans vous.",
  closeCta: "Créer un compte gratuit",
  numbersLabel: "Compté dans le dépôt, pas dans une plaquette",
  numbers: [
    { value: "", label: "outils au registre", href: "/atlas" },
    { value: "", label: "capacités, un agent", href: "/agent#capacites" },
    { value: "", label: "vérifications dans le dépôt", href: "/echelle" },
    { value: "", label: "portiers qui les comptent", href: "/atlas" },
  ],
};

const en: AgentCopy = {
  eyebrow: "Casablanca · one agent",
  titleA: "ZIN AI",
  titleB: "AGENT",
  tagline: "The AI that does more than chat.",
  lead:
    "Six capabilities, one agent: it plans, it acts with its tools, it checks its own work, and it hands you something usable. Every card below says what really runs here — and what does not run yet.",
  coreName: "Zin",
  coreRole: "one agent",
  coreNote: "One thread of work, six capabilities",
  ctaPrimary: "Open the agent",
  ctaGhost: "See where it stops",
  cardsTitle: "Six capabilities, one agent",
  cardsLead: "Click a card: it opens the part of the studio that does that work today.",
  cards: [
    {
      n: "01",
      name: "Agent",
      line: "A multi-step task, carried to the end",
      does: "It plans, calls the tools in the registry, checks its result, and stops instead of inventing. Every step is charged at the price on the page.",
      cannot: "It does not decide for you: an action that spends money waits for your approval.",
      href: "/atelier",
      badge: "Autonomous · checked",
    },
    {
      n: "02",
      name: "Research",
      line: "Search the web and keep the sources",
      does: "Web search, page reading, and the answer keeps the links it read. Four free image and video archives are queried directly.",
      cannot: "No paid database, no site that blocks robots: when that happens the page says so — it does not fill the gap.",
      href: "/inside",
      badge: "Sources kept",
    },
    {
      n: "03",
      name: "Data",
      line: "Read a file, a sheet, a screenshot",
      does: "Reads the pictures and documents you send, pulls out text and numbers, and answers on them.",
      cannot: "It is not a spreadsheet: it will not redo your payroll, and it invents no missing number — it writes “to fill”.",
      href: "/sequence",
      badge: "File → answer",
    },
    {
      n: "04",
      name: "Content",
      line: "Sites, images, video and voice in one session",
      does: "A website built in code, pictures, clips, voice-overs in French, English and Arabic, and the montage that joins them into one MP4.",
      cannot: "Video renders inside your browser: a very old phone may give up, and the page says so before it starts.",
      href: "/services",
      badge: "Create · export",
    },
    {
      n: "05",
      name: "Web tasks",
      line: "Act on the web, not only read it",
      does: "Publishes the site it just built, finds businesses and their public contacts, opens a quote form.",
      cannot: "No private numbers, nothing behind a login: the full list of what we refuse is written on the scope page.",
      href: "/perimetre",
      badge: "Browser in hand",
    },
    {
      n: "06",
      name: "Super agent",
      line: "Several capabilities inside one job",
      does: "One thread: search, write, illustrate, film, edit, publish. Every step leaves a trace saying which function produced what.",
      cannot: "Not an AGI, not an ASI: the agent does not rewrite itself. The “ladder” page says where it stops, rung by rung.",
      href: "/echelle",
      badge: "One goal, all the rest",
    },
  ],
  bandTitle: "What does not change from one card to the next",
  band: [
    { label: "One agent", text: "six capabilities, one thread of work" },
    { label: "Price on the page", text: "every action states its cost before it runs" },
    { label: "No invented numbers", text: "an unknown figure is written “to fill”" },
    { label: "The proof beside it", text: "every promise links to the page that shows it" },
    { label: "Three languages", text: "French, English, Arabic — right-to-left included" },
  ],
  limitsTitle: "What the agent will not do",
  limitsLead: "The same refusals as everywhere else in the studio, written here so nobody has to go looking.",
  limits: [
    "It promises no numeric result: no “+40 % sales”, no “10,000 visitors”.",
    "It downloads no private phone number and gets around no account.",
    "It never charges a figure that is not in the catalogue.",
    "It does not pretend to be a language model when it answers with rules: the “keywords” label is shown.",
    "It does not deliver a site that has not passed its own gates.",
  ],
  howTitle: "How it works, in three beats",
  howLead: "The same path for every card: you ask, it acts, it shows what it did.",
  steps: [
    { n: "1", name: "You ask", text: "One sentence is enough. It restates the task and states its price before it starts." },
    { n: "2", name: "It acts", text: "Plan, tools, checks. It pauses and asks when an action spends money." },
    { n: "3", name: "You check", text: "The result arrives with the trace of what produced it: which tool, which file, which page." },
  ],
  closeTitle: "One agent, not one more subscription",
  closeLead: "A free account with starting tokens, a price on every action, and nothing that renews without you.",
  closeCta: "Create a free account",
  numbersLabel: "Counted in the repository, not in a brochure",
  numbers: [
    { value: "", label: "tools in the registry", href: "/atlas" },
    { value: "", label: "capabilities, one agent", href: "/agent#capacites" },
    { value: "", label: "checks recorded in the repository", href: "/echelle" },
    { value: "", label: "gates that count them", href: "/atlas" },
  ],
};

const ar: AgentCopy = {
  eyebrow: "الدار البيضاء · وكيل واحد",
  titleA: "ZIN AI",
  titleB: "AGENT",
  tagline: "ذكاء اصطناعي يفعل أكثر من الكلام.",
  lead:
    "ستّ قدرات ووكيل واحد: يخطّط، وينفّذ بأدواته، ويدقّق عمله بنفسه، ثم يسلّمك نتيجة قابلة للاستخدام. كل بطاقة أدناه تقول ما يعمل هنا فعلًا — وما لا يعمل بعد.",
  coreName: "Zin",
  coreRole: "وكيل واحد",
  coreNote: "خيط عمل واحد، ستّ قدرات",
  ctaPrimary: "افتح الوكيل",
  ctaGhost: "أين يتوقف",
  cardsTitle: "ستّ قدرات، وكيل واحد",
  cardsLead: "اضغط بطاقة: تفتح الجزء من الاستوديو الذي يقوم بهذا العمل اليوم.",
  cards: [
    {
      n: "01",
      name: "الوكيل",
      line: "مهمة على عدة مراحل تُنجَز حتى النهاية",
      does: "يخطّط، ويستدعي أدوات السجل، ويدقّق نتيجته، ويتوقف بدل أن يخترع. كل مرحلة بسعرها المعلن.",
      cannot: "لا يقرّر عنك: أي إجراء يصرف مالًا ينتظر موافقتك.",
      href: "/atelier",
      badge: "مستقل · مدقَّق",
    },
    {
      n: "02",
      name: "البحث",
      line: "البحث في الويب مع الاحتفاظ بالمصادر",
      does: "بحث ويب وقراءة صفحات، والجواب يحتفظ بالروابط التي قرأها. أربعة أرشيفات صور وفيديو حرّة تُستجوَب مباشرة.",
      cannot: "لا قاعدة مدفوعة، ولا موقع يمنع الروبوتات: في تلك الحالة تقول الصفحة ذلك — ولا تملأ الفراغ.",
      href: "/inside",
      badge: "مصادر محفوظة",
    },
    {
      n: "03",
      name: "البيانات",
      line: "قراءة ملف أو جدول أو لقطة شاشة",
      does: "يقرأ الصور والمستندات المرسلة، ويستخرج النص والأرقام، ويجيب عليها.",
      cannot: "ليس جدول حساب: لا يعيد حساب أجورك، ولا يخترع رقمًا ناقصًا — يكتب «يُملأ».",
      href: "/sequence",
      badge: "ملف ← جواب",
    },
    {
      n: "04",
      name: "المحتوى",
      line: "مواقع وصور وفيديو وصوت في جلسة واحدة",
      does: "موقع مبني بالكود، صور، مقاطع، تعليق صوتي بالفرنسية والإنجليزية والعربية، والمونتاج الذي يجمعها في ملف MP4.",
      cannot: "الفيديو يُنتَج داخل متصفحك: هاتف قديم جدًا قد يتوقف، والصفحة تقول ذلك قبل البدء.",
      href: "/services",
      badge: "إنشاء · تصدير",
    },
    {
      n: "05",
      name: "مهام الويب",
      line: "التصرف على الويب، لا قراءته فقط",
      does: "ينشر الموقع الذي بناه، ويجد شركات وبيانات اتصال عامة، ويفتح نموذج طلب عرض سعر.",
      cannot: "لا أرقام خاصة، ولا شيء خلف حساب: القائمة الكاملة لما نرفضه مكتوبة في صفحة النطاق.",
      href: "/perimetre",
      badge: "متصفح في اليد",
    },
    {
      n: "06",
      name: "الوكيل الأعلى",
      line: "عدة قدرات داخل عمل واحد",
      does: "خيط واحد: بحث، كتابة، صور، فيديو، مونتاج، نشر. وكل خطوة تترك أثرًا يقول أي دالة أنتجت ماذا.",
      cannot: "ليس AGI ولا ASI: الوكيل لا يعيد كتابة نفسه. صفحة «السلّم» تقول أين يتوقف، درجة بدرجة.",
      href: "/echelle",
      badge: "هدف واحد، والباقي معه",
    },
  ],
  bandTitle: "ما لا يتغيّر من بطاقة إلى أخرى",
  band: [
    { label: "وكيل واحد", text: "ستّ قدرات وخيط عمل واحد" },
    { label: "السعر معلن", text: "كل إجراء يقول كلفته قبل أن يعمل" },
    { label: "لا أرقام مخترعة", text: "الرقم المجهول يُكتب «يُملأ»" },
    { label: "الدليل بجانبه", text: "كل وعد يحيل إلى الصفحة التي تُظهره" },
    { label: "ثلاث لغات", text: "الفرنسية والإنجليزية والعربية — مع الاتجاه من اليمين" },
  ],
  limitsTitle: "ما لا يفعله الوكيل",
  limitsLead: "نفس الرفض المعلن في باقي الاستوديو، مكتوبًا هنا كي لا يبحث عنه أحد.",
  limits: [
    "لا يعد بأي نتيجة رقمية: لا «+40 % مبيعات» ولا «10 000 زائر».",
    "لا يجمع أي رقم هاتف خاص ولا يتجاوز أي حساب.",
    "لا يحاسب على رقم غير موجود في الكتالوج.",
    "لا يتظاهر بأنه نموذج لغوي حين يجيب بقواعد: عبارة «كلمات مفتاحية» تُعرض.",
    "لا يسلّم موقعًا لم يجتز بوّاباته.",
  ],
  howTitle: "كيف يعمل، في ثلاث خطوات",
  howLead: "الطريق نفسه لكل بطاقة: تطلب، فينفّذ، ثم يعرض ما فعله.",
  steps: [
    { n: "1", name: "تطلب", text: "جملة واحدة تكفي. يعيد صياغة المهمة ويعلن كلفتها قبل أن يبدأ." },
    { n: "2", name: "ينفّذ", text: "خطة، أدوات، تدقيق. ويتوقف ليسألك حين يصرف إجراءٌ مالًا." },
    { n: "3", name: "تتحقق", text: "تصل النتيجة مع أثر ما أنتجها: أي أداة، أي ملف، أي صفحة." },
  ],
  closeTitle: "وكيل واحد، لا اشتراك إضافي",
  closeLead: "حساب مجاني بجيتونات بداية، وسعر معلن لكل إجراء، ولا شيء يتجدّد بدونك.",
  closeCta: "أنشئ حسابًا مجانيًا",
  numbersLabel: "معدودة في المستودع، لا في كتيّب",
  numbers: [
    { value: "", label: "أداة في السجل", href: "/atlas" },
    { value: "", label: "قدرات، وكيل واحد", href: "/agent#capacites" },
    { value: "", label: "تحققًا مسجلًا في المستودع", href: "/echelle" },
    { value: "", label: "بوّابًا يعدّها", href: "/atlas" },
  ],
};

export const AGENT: Record<Lang, AgentCopy> = { fr, en, ar };
