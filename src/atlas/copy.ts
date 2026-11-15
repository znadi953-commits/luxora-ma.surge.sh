import type { KeyId, NodeId, StepId, StatId, ZoneId } from "./atlas";
import type { LayerId } from "@/automation/automation";

/* L'atlas, en trois langues, exhaustif sur les nœuds, les étapes, les chiffres et la clé.
 *
 * Une planche se lit en trente secondes ou ne se lit pas : les phrases sont donc coupées court, et le
 * texte long est relégué dans la note du bas. Tout ce qui est nommé ici doit exister dans atlas.ts —
 * un nœud ajouté sans son mot ne compile pas.
 */

export type AtlasCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    mapTitle: string;
    mapLead: string;
    mapHint: string;
    reset: string;
    tableTitle: string;
    tableLead: string;
    colWhat: string;
    colDraw: string;
    colWhere: string;
    flowTitle: string;
    flowLead: string;
    statsTitle: string;
    statsLead: string;
    measured: string;
    keyTitle: string;
    honest: string;
    ctaQuote: string;
    ctaOffer: string;
    ctaScope: string;
    open: string;
  };
  zones: Record<ZoneId, string>;
  nodes: Record<NodeId, { name: string; note: string }>;
  rows: Record<LayerId, { what: string; where: string }>;
  steps: Record<StepId, { name: string; line: string }>;
  stats: Record<StatId, { label: string; note: string }>;
  key: Record<KeyId, string>;
};

const fr: AtlasCopy = {
  ui: {
    eyebrow: "La planche · tout le studio, une seule feuille",
    title: "Ce qui entre, ce qui se passe, ce qui sort — sur une planche.",
    lead:
      "Trois bandes, neuf nœuds, sept couches et cinq étapes. Rien n'est décoratif : chaque trait veut dire « ceci a besoin de cela », chaque couleur veut dire « ceci est chez vous, chez nous, ou dehors », et chaque chiffre porte sa date.",
    mapTitle: "La carte",
    mapLead:
      "Votre côté à gauche, le studio au milieu, le web à droite. Touchez un nœud pour éteindre tout ce qui n'en dépend pas.",
    mapHint: "Touchez un nœud — les dépendances s'allument, le reste s'efface.",
    reset: "Tout rallumer",
    tableTitle: "Les sept couches, chacune avec son dessin",
    tableLead:
      "C'est le tableau d'une planche technique : à gauche ce que c'est, au milieu le dessin, à droite où ça vit. Une couche sans dessin serait une phrase ; un dessin sans couche serait une image.",
    colWhat: "La couche",
    colDraw: "Le dessin",
    colWhere: "Où elle vit",
    flowTitle: "Le parcours, en cinq étapes",
    flowLead: "Chaque étape est une page, pas une promesse : le lien mène à ce qui s'y passe réellement.",
    statsTitle: "Les chiffres, avec leur source",
    statsLead: "Aucun de ces nombres n'est un résultat client : ce sont des faits du dépôt, mesurés à la date écrite dessous.",
    measured: "mesuré le",
    keyTitle: "La clé",
    honest:
      "Cette planche décrit un système, pas un miracle : il y a des pages, des portes automatiques, et des choses qu'on refuse de faire. Un chiffre sans date serait une décoration — c'est pourquoi le seul qui bouge en porte une.",
    ctaQuote: "Décrire mon cas",
    ctaOffer: "L'offre sur mesure",
    ctaScope: "Ce qu'on fait, ce qu'on ne fait pas",
    open: "Ouvrir la page",
  },
  zones: { vous: "Chez vous", studio: "Chez nous", web: "Dehors" },
  nodes: {
    brief: { name: "Le brief", note: "Une page, un message, une capture : ce que vous avez." },
    comptes: { name: "Vos comptes", note: "Domaine, Drive, WhatsApp, CMS. Les clés restent chez vous." },
    votreSite: { name: "Votre site", note: "Ce que le visiteur voit, et ce que le diagnostic lit." },
    perimetre: { name: "Le périmètre", note: "Ce qu'on fait, à moitié, et jamais. Écrit avant de commencer." },
    audit: { name: "L'audit", note: "Sécurité, en-têtes, contenu, réponse : la note et ses preuves." },
    construction: { name: "La construction", note: "Code écrit sur mesure, et les sept couches tenues." },
    preuve: { name: "La preuve", note: "Des pages qu'on peut ouvrir, des outils qu'on peut lancer." },
    google: { name: "Les moteurs", note: "Sitemap, Search Console, données structurées. Pas d'astuce." },
    messages: { name: "Les messageries", note: "E-mail et WhatsApp : SPF, DKIM, DMARC, file humaine." },
  },
  rows: {
    trigger: { what: "Le déclencheur", where: "chez vous : un formulaire, un webhook, une heure" },
    actions: { what: "Les actions", where: "entre deux systèmes, une par une" },
    errors: { what: "La poignée d'erreur", where: "sur chaque nœud qui peut échouer" },
    retry: { what: "Le retry + la clé", where: "sur tout ce qui sort" },
    alert: { what: "L'alerte + le silence", where: "vers une personne nommée" },
    trace: { what: "La trace + le coût", where: "un tableau, un plafond écrit" },
    gate: { what: "La porte humaine", where: "devant tout ce qui part" },
  },
  steps: {
    ecrire: { name: "Vous écrivez", line: "Une adresse, un besoin, une capture d'écran." },
    cadrer: { name: "On cadre", line: "Le périmètre et le prix, avant la première ligne." },
    construire: { name: "On construit", line: "En jours, pas en mois — et les sept couches avec." },
    livrer: { name: "On livre", line: "Le site ou l'outil, avec ses rapports." },
    prouver: { name: "On prouve", line: "Les pages publiques et les outils : vous vérifiez vous-même." },
  },
  stats: {
    offres: { label: "offres", note: "chacune avec son prix de départ affiché" },
    couches: { label: "couches", note: "dans une automatisation qui tient l'année" },
    agents: { label: "agents", note: "dans le diagnostic : lecture, failles, correctifs" },
    controls: { label: "vérifications", note: "les portes du dépôt, recomptées à chaque envoi" },
  },
  key: {
    zoneVous: "Chez vous : ce que vous possédez et ce qu'on ne garde pas",
    zoneStudio: "Chez nous : ce qui est construit",
    zoneWeb: "Dehors : ce qui dépend d'un tiers, et qu'on ne promet donc pas",
    dependance: "Un trait pointillé : le nœud de gauche doit exister pour que celui de droite reçoive",
    constat: "Un point : une preuve qu'on peut ouvrir, pas une capture",
  },
};

const en: AtlasCopy = {
  ui: {
    eyebrow: "The sheet · the whole studio, one page",
    title: "What comes in, what happens, what comes out — on one sheet.",
    lead:
      "Three bands, nine nodes, seven layers and five steps. Nothing is decorative: every line means “this needs that”, every colour means “this is yours, ours, or outside”, and every number carries its date.",
    mapTitle: "The map",
    mapLead: "Your side on the left, the studio in the middle, the web on the right. Touch a node to switch off everything it does not feed.",
    mapHint: "Touch a node — its dependencies light up, the rest fades.",
    reset: "Light everything",
    tableTitle: "The seven layers, each with its drawing",
    tableLead:
      "It is the table of a technical sheet: on the left what it is, in the middle the drawing, on the right where it lives. A layer without a drawing is a sentence; a drawing without a layer is decoration.",
    colWhat: "The layer",
    colDraw: "The drawing",
    colWhere: "Where it lives",
    flowTitle: "The path, in five steps",
    flowLead: "Every step is a page, not a promise: the link goes to what actually happens there.",
    statsTitle: "The numbers, with their source",
    statsLead: "None of these is a client result: they are facts of the repository, measured on the date below.",
    measured: "measured on",
    keyTitle: "The key",
    honest:
      "This sheet describes a system, not a miracle: there are pages, automatic gates, and things we refuse to do. A number without a date would be decoration — which is why the only one that moves carries one.",
    ctaQuote: "Describe my case",
    ctaOffer: "The custom offer",
    ctaScope: "What we do, and what we do not",
    open: "Open the page",
  },
  zones: { vous: "Your side", studio: "Our side", web: "Outside" },
  nodes: {
    brief: { name: "The brief", note: "A page, a message, a screenshot: what you already have." },
    comptes: { name: "Your accounts", note: "Domain, Drive, WhatsApp, CMS. The keys stay with you." },
    votreSite: { name: "Your site", note: "What the visitor sees, and what the diagnostic reads." },
    perimetre: { name: "The scope", note: "What we do, half, and never. Written before we start." },
    audit: { name: "The audit", note: "Security, headers, content, response: the score and its evidence." },
    construction: { name: "The build", note: "Code written to measure, and the seven layers held." },
    preuve: { name: "The proof", note: "Pages you can open, tools you can run." },
    google: { name: "The engines", note: "Sitemap, Search Console, structured data. No tricks." },
    messages: { name: "The messengers", note: "E-mail and WhatsApp: SPF, DKIM, DMARC, a human queue." },
  },
  rows: {
    trigger: { what: "The trigger", where: "on your side: a form, a webhook, an hour" },
    actions: { what: "The actions", where: "between two systems, one by one" },
    errors: { what: "The error branch", where: "on every node that can fail" },
    retry: { what: "Retry + the key", where: "on everything that leaves" },
    alert: { what: "Alert + silence", where: "to a named person" },
    trace: { what: "Trace + cost", where: "a table, a written ceiling" },
    gate: { what: "The human gate", where: "in front of anything that ships" },
  },
  steps: {
    ecrire: { name: "You write", line: "An address, a need, a screenshot." },
    cadrer: { name: "We frame it", line: "The scope and the price, before the first line." },
    construire: { name: "We build", line: "In days, not months — with the seven layers." },
    livrer: { name: "We deliver", line: "The site or the tool, with its reports." },
    prouver: { name: "We prove it", line: "Public pages and tools: you check it yourself." },
  },
  stats: {
    offres: { label: "offers", note: "each with its starting price shown" },
    couches: { label: "layers", note: "in an automation that lasts the year" },
    agents: { label: "agents", note: "in the diagnostic: read, gaps, fixes" },
    controls: { label: "checks", note: "the repository's gates, recounted on every deploy" },
  },
  key: {
    zoneVous: "Your side: what you own and what we do not keep",
    zoneStudio: "Our side: what is built",
    zoneWeb: "Outside: what depends on a third party, and is therefore not promised",
    dependance: "A dotted line: the left node must exist for the right one to receive",
    constat: "A dot: evidence you can open, not a screenshot",
  },
};

const ar: AtlasCopy = {
  ui: {
    eyebrow: "اللوحة · الاستوديو كامل في ورقة واحدة",
    title: "ما يدخل، وما يحدث، وما يخرج — في لوحة واحدة.",
    lead:
      "ثلاثة أشرطة، وتسع عُقد، وسبع طبقات، وخمس خطوات. لا شيء زخرفيّ: كل خطّ يعني «هذا يحتاج ذاك»، وكل لون يعني «هذا عندك، أو عندنا، أو خارج»، وكل رقم يحمل تاريخه.",
    mapTitle: "الخريطة",
    mapLead: "جانبك على اليسار، والاستوديو في الوسط، والويب على اليمين. المس عقدةً فينطفئ كل ما لا يعتمد عليها.",
    mapHint: "المس عقدة — تضيء تبعياتها ويخفت الباقي.",
    reset: "أضئ الكل",
    tableTitle: "الطبقات السبع، ولكل واحدة رسمها",
    tableLead:
      "هو جدول لوحة تقنية: يسارًا ما هي، ووسطًا الرسم، ويمينًا أين تعيش. طبقة بلا رسم جملة، ورسم بلا طبقة زخرفة.",
    colWhat: "الطبقة",
    colDraw: "الرسم",
    colWhere: "أين تعيش",
    flowTitle: "المسار في خمس خطوات",
    flowLead: "كل خطوة صفحة، لا وعدًا: الرابط يقود إلى ما يحدث فعلًا.",
    statsTitle: "الأرقام، ومعها مصدرها",
    statsLead: "لا واحد من هذه نتيجة عميل: كلها وقائع من المستودع، مقيسة في التاريخ المكتوب تحتها.",
    measured: "قيست في",
    keyTitle: "المفتاح",
    honest:
      "هذه اللوحة تصف نظامًا، لا معجزة: فيها صفحات، وبوّابات آلية، وأشياء نرفض فعلها. ورقمٌ بلا تاريخ زخرفة — لذلك الوحيد المتحرّك يحمل تاريخه.",
    ctaQuote: "اشرح حالتي",
    ctaOffer: "العرض على المقاس",
    ctaScope: "ما نفعله وما لا نفعله",
    open: "افتح الصفحة",
  },
  zones: { vous: "عندك", studio: "عندنا", web: "في الخارج" },
  nodes: {
    brief: { name: "الطلب", note: "صفحة، رسالة، صورة: ما تملكه الآن." },
    comptes: { name: "حساباتك", note: "النطاق وDrive وواتساب وCMS. المفاتيح تبقى عندك." },
    votreSite: { name: "موقعك", note: "ما يراه الزائر، وما يقرأه التشخيص." },
    perimetre: { name: "النطاق", note: "ما نفعله، ونصفه، وما لا نفعله أبدًا. يُكتب قبل البدء." },
    audit: { name: "التدقيق", note: "الأمان والترويسات والمحتوى والاستجابة: الدرجة وأدلّتها." },
    construction: { name: "البناء", note: "كود يُكتب على المقاس، والطبقات السبع محفوظة." },
    preuve: { name: "الدليل", note: "صفحات تُفتح، وأدوات تُشغَّل." },
    google: { name: "المحرّكات", note: "خريطة الموقع وSearch Console والبيانات المنظّمة. بلا حيل." },
    messages: { name: "الرسائل", note: "البريد وواتساب: SPF وDKIM وDMARC وطابور بشري." },
  },
  rows: {
    trigger: { what: "المُشغّل", where: "عندك: نموذج، أو webhook، أو ساعة" },
    actions: { what: "الأفعال", where: "بين نظامين، واحدًا واحدًا" },
    errors: { what: "فرع الخطأ", where: "على كل عقدة قد تفشل" },
    retry: { what: "الإعادة + المفتاح", where: "على كل ما يخرج" },
    alert: { what: "التنبيه + الصمت", where: "إلى شخص مسمّى" },
    trace: { what: "الأثر + التكلفة", where: "جدول، وسقف مكتوب" },
    gate: { what: "البوابة البشرية", where: "أمام كل ما يُرسَل" },
  },
  steps: {
    ecrire: { name: "تكتب أنت", line: "عنوانًا، وحاجة، وصورة." },
    cadrer: { name: "نحدّد نحن", line: "النطاق والسعر، قبل أول سطر." },
    construire: { name: "نبني", line: "بأيام لا بأشهر — ومعها الطبقات السبع." },
    livrer: { name: "نسلّم", line: "الموقع أو الأداة، ومعها تقاريرها." },
    prouver: { name: "نُثبت", line: "صفحات عامة وأدوات: تتحقّق بنفسك." },
  },
  stats: {
    offres: { label: "عروض", note: "كل واحد بسعر بدايته معلنًا" },
    couches: { label: "طبقات", note: "في أتمتة تصمد سنة كاملة" },
    agents: { label: "وكلاء", note: "في التشخيص: قراءة وثغرات وإصلاحات" },
    controls: { label: "تحقّقًا", note: "بوّابات المستودع، تُعاد في كل نشر" },
  },
  key: {
    zoneVous: "عندك: ما تملكه وما لا نحتفظ به",
    zoneStudio: "عندنا: ما يُبنى",
    zoneWeb: "في الخارج: ما يعتمد على طرف ثالث، فلا نوعد به",
    dependance: "خطّ منقّط: العقدة اليسرى يجب أن توجد لتصِل اليمنى",
    constat: "نقطة: دليل يمكن فتحه، لا لقطة شاشة",
  },
};

export const ATLAS_COPY: Record<"fr" | "en" | "ar", AtlasCopy> = { fr, en, ar };
