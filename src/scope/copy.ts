import type { BranchId, QuestionId, Status } from "./scope";

/* Every word of /perimetre, three times, exhaustive on purpose: a branch or a line added in scope.ts
 * without its words here does not compile, so the page can never ship half translated.
 */

export type ScopeCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    filtersLabel: string;
    all: string;
    items: (count: string) => string;
    offersLabel: string;
    questionsTitle: string;
    questionsLead: string;
    copyQuestions: string;
    copied: string;
    honest: string;
    ctaQuote: string;
    ctaServices: string;
    ctaSequence: string;
    summary: (inCount: string, half: string, out: string) => string;
  };
  statuses: Record<Status, { label: string; note: string }>;
  branches: Record<BranchId, { name: string; line: string }>;
  items: Record<string, { name: string; why?: string }>;
  questions: Record<QuestionId, string>;
};

const fr: ScopeCopy = {
  ui: {
    eyebrow: "Le périmètre · what we cover",
    title: "Ce qu'on fait, ce qu'on fait à moitié, et ce qu'on ne fait pas",
    lead:
      "Un devis qui ne dit pas où il s'arrête n'est pas un devis, c'est une promesse. Voici huit branches du métier et trente lignes : pour chacune, le côté de la frontière où elle tombe et la raison. Les prix sont ceux de la liste, et ils sont cliquables.",
    filtersLabel: "Filtrer les lignes",
    all: "Tout",
    items: (count) => `${count} lignes`,
    offersLabel: "L'offre",
    questionsTitle: "Six questions à poser à n'importe quel studio — celui-ci compris",
    questionsLead:
      "Elles ne valent rien si vous ne pouvez pas les emporter chez le concurrent d'après. Le bouton copie la liste telle quelle, sans notre nom.",
    copyQuestions: "Copier les six questions",
    copied: "Copié ✓",
    honest:
      "Ce périmètre vaut à la date de cette page. Si une ligne change, elle change ici — pas dans une réunion où personne ne prend de notes.",
    ctaQuote: "Demander un devis",
    ctaServices: "Les neuf offres, avec les prix",
    ctaSequence: "La séquence e-mail",
    summary: (inCount, half, out) => `${inCount} tenues · ${half} à moitié · ${out} refusées`,
  },
  statuses: {
    in: { label: "On le fait", note: "Notre travail, notre prix, notre nom dessus" },
    half: { label: "À moitié, avec vous", note: "Notre moitié est écrite ; l'autre a un propriétaire" },
    out: { label: "On ne fait pas", note: "Avec la raison, pour que vous puissiez la discuter" },
  },
  branches: {
    seo: { name: "SEO — être trouvé", line: "Ce qui se corrige dans le code et dans le texte, avec la preuve de chaque constat." },
    content: { name: "Contenu — nourrir", line: "Trente pièces par mois, écrites et illustrées. Pas un calendrier vide." },
    site: { name: "Site — la page qui reçoit", line: "Des pages en code, rapides, avec un formulaire qui arrive vraiment dans une boîte." },
    email: { name: "E-mail — relancer", line: "Écrit ici, envoyé avec votre clé, avec la limite écrite sur la carte." },
    ads: { name: "Publicité payante (PPC)", line: "On écrit le texte et la page ; l'argent reste chez vous. C'est une frontière, pas un oubli." },
    social: { name: "Réseaux sociaux", line: "Le contenu oui, la présence quotidienne non." },
    analytics: { name: "Mesure et conversion", line: "Compter ce qui s'est passé, sans filmer les gens." },
    local: { name: "Local et réputation", line: "Une fiche juste, un contenu par quartier, et pas un faux avis." },
  },
  items: {
    "seo-titles": { name: "Titres, métas et hiérarchie des balises" },
    "seo-links": { name: "Maillage interne et pages orphelines" },
    "seo-schema": { name: "Données structurées (schema.org)" },
    "seo-backlinks": {
      name: "Achat de liens",
      why: "Un lien acheté se revend au prix d'un risque qu'on ne peut pas mesurer. On préfère une page qui mérite d'être liée.",
    },
    "content-strategy": { name: "Stratégie, angles et calendrier du mois" },
    "content-pages": { name: "Les textes de vos pages de service" },
    "content-scripts": { name: "Scripts vidéo, découpés pour le tournage" },
    "content-magnet": {
      name: "Le document à télécharger",
      why: "On l'écrit et on le met en page ; le métier qu'il promet, c'est vous qui le validez. C'est votre expertise, pas la nôtre.",
    },
    "site-fast": { name: "Pages rapides, mobile d'abord, formulaire qui envoie vraiment" },
    "site-audit": { name: "L'audit livré avec le site, pas en option" },
    "site-shop": {
      name: "Boutique en ligne avec paiement et livraison",
      why: "Une boutique, c'est du stock, de la TVA et un service après-vente. Ce n'est pas dans notre liste, et on ne va pas l'apprendre sur votre dos.",
    },
    "email-sequence": {
      name: "Séquence de bienvenue et de relance",
      why: "Les e-mails s'écrivent ici ; le déclencheur (un clic, un achat) vit chez votre fournisseur. On écrit la règle, vous l'activez.",
    },
    "email-clean": { name: "Nettoyage de la liste, devant vous" },
    "email-delivery": {
      name: "La délivrabilité",
      why: "Elle appartient à la réputation de votre domaine et à la clé de votre fournisseur. On la surveille, on ne la possède pas.",
    },
    "email-buy": {
      name: "Achat d'une base d'adresses",
      why: "Une liste achetée est une liste qui n'a pas dit oui. Elle tient un mois et coûte le domaine.",
    },
    "ads-write": {
      name: "Écrire l'annonce et la page d'arrivée",
      why: "Le texte et la page, oui. Le budget et les enchères, non — c'est la ligne d'en dessous.",
    },
    "ads-budget": {
      name: "Gérer le budget et les enchères",
      why: "Un budget publicitaire se pilote chaque jour, avec vos factures. On ne prend pas la main sur votre carte bancaire.",
    },
    "ads-retarget": {
      name: "Retargeting et pixels publicitaires",
      why: "Un pixel suit vos visiteurs sur d'autres sites. On n'en installe pas — la même règle que pour l'e-mail.",
    },
    "social-make": { name: "Fabriquer les pièces du mois" },
    "social-post": {
      name: "Programmer sur vos comptes",
      why: "On prépare et on programme ; les accès restent à vous, et vous voyez tout avant que ça parte.",
    },
    "social-dm": {
      name: "Répondre aux messages (community management)",
      why: "Répondre à votre place demande de connaître vos prix, vos délais et vos limites par cœur. On ne le fait pas.",
    },
    "social-influencer": {
      name: "Collaborations avec des influenceurs",
      why: "On ne connaît pas votre quartier assez bien pour choisir quelqu'un à votre place, et on ne prend pas de commission sur un nom.",
    },
    "social-followers": {
      name: "Acheter des abonnés",
      why: "Des abonnés achetés font un chiffre qui monte et zéro client. C'est le mensonge le plus rentable du métier.",
    },
    "analytics-ga4": {
      name: "GA4 et tableau de bord",
      why: "On installe et on explique, sur votre compte. Les données restent chez vous, même si on disparaît.",
    },
    "analytics-heat": {
      name: "Cartes de chaleur et enregistrement de sessions",
      why: "Un script tiers qui filme les visiteurs demande un consentement qu'on ne sait pas rendre honnête. Pas chez nous.",
    },
    "analytics-proof": { name: "Chaque chiffre d'un rapport, avec sa preuve" },
    "analytics-attribution": {
      name: "Promettre l'attribution du chiffre d'affaires",
      why: "Personne ne peut prouver qu'un client est venu d'un e-mail plutôt que du bouche-à-oreille. On montre la trace, pas la causalité.",
    },
    "local-gbp": {
      name: "Fiche Google Business et cohérence NAP",
      why: "Une passe, une fois, comprise dans l'audit. Ensuite c'est vous qui publiez — c'est votre commerce.",
    },
    "local-content": { name: "Contenu local : le quartier, la ville, la saison" },
    "local-reviews": {
      name: "Gérer et répondre aux avis clients",
      why: "On demande un avis, une fois, sans le dicter. Écrire un avis, même pour un client content, c'est faux.",
    },
  },
  questions: {
    q1: "Qu'est-ce qui n'est PAS inclus, noir sur blanc, dans ce que je viens de signer ?",
    q2: "Qui possède les comptes — le domaine, GA4, la clé d'envoi, les réseaux ?",
    q3: "Sur quels chiffres vous engagez-vous, et lesquels dépendent de moi ?",
    q4: "Combien d'heures de travail humain, et qui les fait exactement ?",
    q5: "Qu'est-ce qui se passe si le résultat n'est pas là au jour annoncé ?",
    q6: "Est-ce que vous payez des emplacements avec mon budget, et à qui profite le reste ?",
  },
};

const en: ScopeCopy = {
  ui: {
    eyebrow: "The scope · what we cover",
    title: "What we do, what we do half, and what we do not do",
    lead:
      "A quote that does not say where it stops is not a quote, it is a promise. Here are eight branches of the trade and thirty lines: for each one, which side of the line it falls on, and why. The prices are the price list's own, and they are clickable.",
    filtersLabel: "Filter the lines",
    all: "Everything",
    items: (count) => `${count} lines`,
    offersLabel: "The offer",
    questionsTitle: "Six questions to ask any studio — this one included",
    questionsLead:
      "They are worth nothing if you cannot carry them to the next competitor. The button copies the list as it is, without our name on it.",
    copyQuestions: "Copy the six questions",
    copied: "Copied ✓",
    honest:
      "This scope is true on the day of this page. If a line moves, it moves here — not in a meeting where nobody takes notes.",
    ctaQuote: "Ask for a quote",
    ctaServices: "The nine offers, with prices",
    ctaSequence: "The e-mail sequence",
    summary: (inCount, half, out) => `${inCount} kept · ${half} half · ${out} refused`,
  },
  statuses: {
    in: { label: "We do it", note: "Our work, our price, our name on it" },
    half: { label: "Half, with you", note: "Our half is written down; the other half has an owner" },
    out: { label: "We do not", note: "With the reason, so you can argue with it" },
  },
  branches: {
    seo: { name: "SEO — being found", line: "What gets fixed in the code and in the copy, with the evidence behind every finding." },
    content: { name: "Content — feeding", line: "Thirty pieces a month, written and illustrated. Not an empty calendar." },
    site: { name: "Site — the page that receives", line: "Pages in code, fast, with a form that really lands in a mailbox." },
    email: { name: "E-mail — following up", line: "Written here, sent with your key, with the limit printed on the card." },
    ads: { name: "Paid advertising (PPC)", line: "We write the copy and the page; the money stays with you. That is a border, not an oversight." },
    social: { name: "Social media", line: "The content yes, the daily presence no." },
    analytics: { name: "Measurement and conversion", line: "Counting what happened, without filming people." },
    local: { name: "Local and reputation", line: "One correct listing, content by neighbourhood, and not one fake review." },
  },
  items: {
    "seo-titles": { name: "Titles, meta and heading order" },
    "seo-links": { name: "Internal linking and orphan pages" },
    "seo-schema": { name: "Structured data (schema.org)" },
    "seo-backlinks": {
      name: "Buying backlinks",
      why: "A bought link is resold at the price of a risk nobody can measure. We would rather have a page worth linking to.",
    },
    "content-strategy": { name: "Strategy, angles and the month's calendar" },
    "content-pages": { name: "The copy of your service pages" },
    "content-scripts": { name: "Video scripts, cut for the shoot" },
    "content-magnet": {
      name: "The downloadable document",
      why: "We write it and lay it out; the expertise it promises is yours to validate. That is your trade, not ours.",
    },
    "site-fast": { name: "Fast pages, mobile first, a form that really sends" },
    "site-audit": { name: "The audit delivered with the site, not as an option" },
    "site-shop": {
      name: "An online shop with payment and shipping",
      why: "A shop is stock, VAT and after-sales. It is not on our list, and we will not learn it on your back.",
    },
    "email-sequence": {
      name: "Welcome and follow-up sequences",
      why: "The e-mails are written here; the trigger (a click, a purchase) lives with your provider. We write the rule, you switch it on.",
    },
    "email-clean": { name: "The list cleaned in front of you" },
    "email-delivery": {
      name: "Deliverability",
      why: "It belongs to your domain's reputation and your provider's key. We watch it; we do not own it.",
    },
    "email-buy": {
      name: "Buying a database of addresses",
      why: "A bought list is a list that never said yes. It lasts a month and costs the domain.",
    },
    "ads-write": {
      name: "Writing the ad and the landing page",
      why: "The copy and the page, yes. The budget and the bidding, no — that is the line underneath.",
    },
    "ads-budget": {
      name: "Managing the budget and the bidding",
      why: "An ad budget is driven every day, with your invoices. We do not put a hand on your bank card.",
    },
    "ads-retarget": {
      name: "Retargeting and advertising pixels",
      why: "A pixel follows your visitors on other sites. We install none — the same rule as for e-mail.",
    },
    "social-make": { name: "Making the month's pieces" },
    "social-post": {
      name: "Scheduling on your accounts",
      why: "We prepare and schedule; the access stays with you, and you see everything before it leaves.",
    },
    "social-dm": {
      name: "Answering messages (community management)",
      why: "Answering in your place means knowing your prices, delays and limits by heart. We do not do it.",
    },
    "social-influencer": {
      name: "Influencer collaborations",
      why: "We do not know your neighbourhood well enough to pick someone in your place, and we take no commission on a name.",
    },
    "social-followers": {
      name: "Buying followers",
      why: "Bought followers make a number go up and zero clients. It is the most profitable lie in the trade.",
    },
    "analytics-ga4": {
      name: "GA4 and a dashboard",
      why: "We install and explain, on your account. The data stays with you even if we disappear.",
    },
    "analytics-heat": {
      name: "Heatmaps and session recording",
      why: "A third-party script that films visitors needs a consent nobody can make honest. Not here.",
    },
    "analytics-proof": { name: "Every number in a report, with its evidence" },
    "analytics-attribution": {
      name: "Promising revenue attribution",
      why: "Nobody can prove a client came from an e-mail rather than word of mouth. We show the trace, not the cause.",
    },
    "local-gbp": {
      name: "Google Business profile and NAP consistency",
      why: "One pass, once, inside the audit. After that you publish — it is your shop.",
    },
    "local-content": { name: "Local content: the neighbourhood, the city, the season" },
    "local-reviews": {
      name: "Managing and answering client reviews",
      why: "We ask for a review, once, without dictating it. Writing one, even for a happy client, is false.",
    },
  },
  questions: {
    q1: "What is NOT included, in black and white, in what I have just signed?",
    q2: "Who owns the accounts — the domain, GA4, the sending key, the social profiles?",
    q3: "Which numbers are you committing to, and which ones depend on me?",
    q4: "How many hours of human work, and who exactly does them?",
    q5: "What happens if the result is not there on the announced day?",
    q6: "Are you paying for placements with my budget, and who keeps the rest?",
  },
};

const ar: ScopeCopy = {
  ui: {
    eyebrow: "النطاق · ما نغطّيه",
    title: "ما نفعله، وما نفعله نصفه، وما لا نفعله",
    lead:
      "عرض سعر لا يقول أين يتوقف ليس عرض سعر، بل وعد. هذه ثمانية فروع من المهنة وسطرًا: لكل سطر أي جانب من الحد يقع، والسبب. الأسعار هي أسعار القائمة نفسها، وقابلة للنقر.",
    filtersLabel: "تصفية الأسطر",
    all: "الكل",
    items: (count) => `${count} أسطر`,
    offersLabel: "العرض",
    questionsTitle: "ستة أسئلة تُطرح على أي استوديو — هذا واحد منها",
    questionsLead:
      "لا قيمة لها إن لم تستطع حملها إلى المنافس التالي. الزر ينسخ القائمة كما هي، بلا اسمنا عليها.",
    copyQuestions: "انسخ الأسئلة الستة",
    copied: "تم النسخ ✓",
    honest:
      "هذا النطاق صحيح في تاريخ هذه الصفحة. إن تحرّك سطر، يتحرك هنا — لا في اجتماع لا يكتب فيه أحد.",
    ctaQuote: "اطلب عرض سعر",
    ctaServices: "العروض التسعة، بأسعارها",
    ctaSequence: "التسلسل البريدي",
    summary: (inCount, half, out) => `${inCount} ملتزَم بها · ${half} نصفها · ${out} مرفوضة`,
  },
  statuses: {
    in: { label: "نفعله", note: "عملنا، سعرنا، واسمنا عليه" },
    half: { label: "نصفه، معك", note: "نصفنا مكتوب؛ والنصف الآخر له صاحب" },
    out: { label: "لا نفعله", note: "مع السبب، حتى تستطيع مناقشته" },
  },
  branches: {
    seo: { name: "السيو — أن تُوجَد", line: "ما يُصلَح في الكود وفي النص، مع دليل كل ملاحظة." },
    content: { name: "المحتوى — أن تُغذّي", line: "ثلاثون قطعة شهريًا، مكتوبة ومصوّرة. لا تقويم فارغ." },
    site: { name: "الموقع — الصفحة التي تستقبل", line: "صفحات بالكود، سريعة، ونموذج يصل فعلًا إلى صندوق بريد." },
    email: { name: "البريد — أن تُتابع", line: "يُكتب هنا، ويُرسل بمفتاحك، والحد مكتوب على البطاقة." },
    ads: { name: "الإعلان المدفوع (PPC)", line: "نكتب النص والصفحة؛ والمال يبقى عندك. هذا حدّ، لا سهو." },
    social: { name: "الشبكات الاجتماعية", line: "المحتوى نعم، والحضور اليومي لا." },
    analytics: { name: "القياس والتحويل", line: "أن نعدّ ما حدث، بلا تصوير الناس." },
    local: { name: "المحلي والسمعة", line: "بطاقة صحيحة، محتوى لكل حي، ولا رأي واحد مزوّر." },
  },
  items: {
    "seo-titles": { name: "العناوين والوصف وترتيب الوسوم" },
    "seo-links": { name: "الربط الداخلي والصفحات المعزولة" },
    "seo-schema": { name: "البيانات المنظمة (schema.org)" },
    "seo-backlinks": {
      name: "شراء الروابط",
      why: "الرابط المشترى يُباع بثمن خطر لا يمكن قياسه. نفضّل صفحة تستحق أن تُربط.",
    },
    "content-strategy": { name: "الاستراتيجية والزوايا وتقويم الشهر" },
    "content-pages": { name: "نصوص صفحات خدماتك" },
    "content-scripts": { name: "سكربتات الفيديو، مقسّمة للتصوير" },
    "content-magnet": {
      name: "المستند القابل للتحميل",
      why: "نكتبه وننسّقه؛ والخبرة التي يعد بها أنت من يصادق عليها. هذا عملك، لا عملنا.",
    },
    "site-fast": { name: "صفحات سريعة، الهاتف أولًا، ونموذج يرسل فعلًا" },
    "site-audit": { name: "التدقيق يُسلَّم مع الموقع، لا كخيار" },
    "site-shop": {
      name: "متجر إلكتروني بالدفع والتوصيل",
      why: "المتجر مخزون وضريبة وخدمة ما بعد البيع. ليس في قائمتنا، ولن نتعلّمه على ظهرك.",
    },
    "email-sequence": {
      name: "تسلسل الترحيب والتذكير",
      why: "الرسائل تُكتب هنا؛ والمُشغّل (نقرة، شراء) يعيش عند مزوّدك. نكتب القاعدة، وأنت تُشغّلها.",
    },
    "email-clean": { name: "تنظيف القائمة أمامك" },
    "email-delivery": {
      name: "التسليم (الدليفرابيليتي)",
      why: "يملكها سُمعة نطاقك ومفتاح مزوّدك. نراقبها، ولا نملكها.",
    },
    "email-buy": {
      name: "شراء قاعدة عناوين",
      why: "قائمة مشتراة قائمة لم تقل نعم. تدوم شهرًا وتكلّفك النطاق.",
    },
    "ads-write": {
      name: "كتابة الإعلان وصفحة الوصول",
      why: "النص والصفحة، نعم. الميزانية والمزايدات، لا — ذلك هو السطر الذي تحته.",
    },
    "ads-budget": {
      name: "إدارة الميزانية والمزايدات",
      why: "ميزانية الإعلان تُدار كل يوم بفواتيرك. لا نضع يدنا على بطاقتك البنكية.",
    },
    "ads-retarget": {
      name: "إعادة الاستهداف وبكسلات الإعلان",
      why: "البكسل يتتبّع زوّارك في مواقع أخرى. لا نثبّت أي بكسل — نفس قاعدة البريد.",
    },
    "social-make": { name: "صناعة قطع الشهر" },
    "social-post": {
      name: "الجدولة على حساباتك",
      why: "نجهّز ونُجدول؛ والوصول يبقى لك، وترى كل شيء قبل أن ينطلق.",
    },
    "social-dm": {
      name: "الرد على الرسائل (إدارة المجتمع)",
      why: "الرد مكانك يتطلّب حفظ أسعارك ومددك وحدودك. لا نفعله.",
    },
    "social-influencer": {
      name: "التعاون مع المؤثرين",
      why: "لا نعرف حيّك بما يكفي لاختيار أحد مكانك، ولا نأخذ عمولة على اسم.",
    },
    "social-followers": {
      name: "شراء المتابعين",
      why: "المتابعون المشترون يرفعون رقمًا ويتركون صفر عميل. إنها أنجح كذبة في المهنة.",
    },
    "analytics-ga4": {
      name: "GA4 ولوحة قياس",
      why: "نُثبّت ونشرح، على حسابك. البيانات تبقى عندك حتى لو اختفينا.",
    },
    "analytics-heat": {
      name: "خرائط الحرارة وتسجيل الجلسات",
      why: "سكربت طرف ثالث يصوّر الزوّار يحتاج موافقة لا نعرف كيف نجعلها صادقة. ليس عندنا.",
    },
    "analytics-proof": { name: "كل رقم في تقرير، مع دليله" },
    "analytics-attribution": {
      name: "الوعد بنسبة الإيراد إلى قناة",
      why: "لا أحد يستطيع إثبات أن عميلًا جاء من بريد لا من الكلام الشفهي. نُظهر الأثر، لا السببية.",
    },
    "local-gbp": {
      name: "بطاقة Google Business وتناسق NAP",
      why: "مرور واحد، مرة واحدة، داخل التدقيق. بعدها أنت من ينشر — إنه متجرك.",
    },
    "local-content": { name: "محتوى محلي: الحي، المدينة، الموسم" },
    "local-reviews": {
      name: "إدارة الرد على آراء العملاء",
      why: "نطلب رأيًا، مرة واحدة، بلا إملاء. وكتابة رأي، ولو لعميل راضٍ، تزييف.",
    },
  },
  questions: {
    q1: "ما الذي ليس مشمولًا، مكتوبًا وبوضوح، في ما وقّعته للتوّ؟",
    q2: "من يملك الحسابات — النطاق، وGA4، ومفتاح الإرسال، والشبكات؟",
    q3: "بأي أرقام تلتزمون، وأيّها يعتمد عليّ؟",
    q4: "كم ساعة عمل بشري، ومن ينفّذها بالضبط؟",
    q5: "ماذا يحدث إن لم تكن النتيجة موجودة في اليوم المعلن؟",
    q6: "هل تدفعون مقابل مساحات من ميزانيتي، ولمن يعود الباقي؟",
  },
};

export const SCOPE_COPY: Record<"fr" | "en" | "ar", ScopeCopy> = { fr, en, ar };
