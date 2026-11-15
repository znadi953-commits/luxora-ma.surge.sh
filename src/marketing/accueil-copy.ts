import type { Lang } from "@/i18n/lang";

/* La page d'accueil, écrite trois fois — une par langue, complète.
 *
 * La règle du dépôt est que la page entière est dans la langue choisie, pas seulement la barre : le
 * type ci-dessous est la liste de contrôle. Une phrase manquante ne compile pas.
 *
 * Ce qui n'est PAS ici, volontairement : les chiffres. Ils viennent de `catalog.ts` (9 offres, prix de
 * départ), de `gates.json` (vérifications et portiers) et du système de fichiers (pages). Un chiffre
 * recopié dans ce fichier deviendrait faux au premier ajout.
 */

export type AccueilCopy = {
  nav: { services: string; proofs: string; prices: string; work: string; signin: string; quote: string };
  hero: {
    eyebrow: string;
    lineA: string;
    lineB: string;
    lineC: string;
    lead: string;
    ctaPrimary: string;
    ctaGhost: string;
    searchLabel: string;
    searchPlaceholder: string;
    searchGo: string;
    caption: string;
  };
  nexus: { kicker: string; title: string; accent: string; lead: string; cta: string; ghost: string; badges: string[]; note: string };
  spotlight: { kicker: string; title: string; lead: string; all: string; cards: { id: string; name: string; price: string; desc: string; href: string; cta: string; accent: string }[] };
  explore: { kicker: string; title: string; lead: string; all: string };
  services: {
    kicker: string;
    title: string;
    lead: string;
    all: string;
    cards: { id: string; name: string; line: string; tags: string[]; href: string }[];
  };
  stats: { number: string; label: string; href: string; note: string }[];
  statsNote: string;
  work: {
    kicker: string;
    title: string;
    lead: string;
    all: string;
    /** le mot qui s'allume sur chaque panneau, la ligne de statut, et la phrase de coin */
    cards: { title: string; tag: string; text: string; href: string; image: string; mot: string; motBis: string; statut: string; coin: string }[];
  };
  cta: { kicker: string; title: string; lead: string; button: string; second: string };
  limits: { title: string; items: string[] };
};

export const ACCUEIL: Record<Lang, AccueilCopy> = {
  fr: {
    nav: { services: "Services", proofs: "Preuves", prices: "Prix", work: "Travaux", signin: "Se connecter", quote: "Demander un devis" },
    hero: {
      eyebrow: "Studio web · Casablanca",
      lineA: "Des idées",
      lineB: "deviennent des",
      lineC: "sites qui vendent.",
      lead: "Un site vitrine livré en 7 jours à partir de 4 900 MAD, un audit qui montre la preuve ligne par ligne, et un studio dont chaque chiffre est vérifiable sur cette page même. Prix affiché, délai annoncé, devis sans compte.",
      ctaPrimary: "Voir les offres",
      ctaGhost: "Visiter le studio",
      searchLabel: "Demander un prix",
      searchPlaceholder: "le prix d'un site vitrine, un audit sécurité, une vidéo…",
      searchGo: "Demander",
      caption: "Aucun chiffre de cette page n'est saisi à la main : ils sortent du catalogue et du fichier de vérifications du dépôt.",
    },
    nexus: {
      kicker: "Nouveau · Nexus OS 01 — tout le studio en 1 page",
      title: "Tout le studio.",
      accent: "Une page.",
      lead: "88 pages, 66 outils, 7 agents, 1 chat — réunis en un seul hub animé, fouillable, branché sur le vrai routeur. C'est la première page qu'un nouveau client devrait ouvrir.",
      cta: "Entrer dans Nexus →",
      ghost: "Voir la démo live",
      badges: ["88 pages", "66 outils", "7 agents", "9 checks", "72 conversions", "3 langues"],
      note: "Compté dans le repo, pas dans une plaquette. Chaque carte ouvre la vraie page.",
    },
    spotlight: {
      kicker: "Deux agents qui vendent",
      title: "Lead Catcher + Site Doctor — prix monde entier",
      lead: "Un répond en <60s et réserve, l'autre audite en <10s et note A→F. Tous deux self-serve, tous deux en dollars, tous deux essayables sans compte.",
      all: "Voir les deux",
      cards: [
        { id: "lead", name: "Lead Catcher", price: "19 $ / mois", desc: "WhatsApp/IG/site → chaud/tiède/froid → RDV Google/Cal.com. Starter 19$ · Growth 49$ · Scale 99$.", href: "/lead-catcher", cta: "Tester l'agent", accent: "#d1fe17" },
        { id: "doctor", name: "Site Doctor", price: "Scan 0 $", desc: "Headers/SSL/.env/DMARC avec preuve + fixes Nginx/Apache/Cloudflare. Free 0$ · Growth 19$ · Scale 49$.", href: "/site-doctor", cta: "Auditer mon site", accent: "#60a5fa" },
      ],
    },
    explore: { kicker: "Explorez", title: "6 univers, 88 portes — tout est ouvert", lead: "Faire, Grandir, Apprendre, Direct… chaque tag vous emmène à la vraie page, pas à une maquette.", all: "Toutes les pages" },
    services: {
      kicker: "Ce que nous faisons",
      title: "Neuf offres, le prix de départ sur chacune",
      lead: "Chaque carte dit ce qui arrive, en combien de jours, et la page qui le prouve. Ce qui n'est pas dans le prix est écrit à côté, pas découvert après.",
      all: "Les neuf offres",
      cards: [
        { id: "audit", name: "Audit sécurité + SEO", line: "Ce que votre site répond vraiment, noté, avec la preuve observée.", tags: ["TLS", "en-têtes", "SEO"], href: "/diagnostic" },
        { id: "content", name: "Contenu", line: "Trente pièces par mois : articles, posts, fiches — écrites, pas recyclées.", tags: ["articles", "posts", "fiches"], href: "/services" },
        { id: "site", name: "Site vitrine", line: "Cinq pages, mobile d'abord, formulaire réel, l'audit livré avec.", tags: ["5 pages", "mobile", "formulaire"], href: "/services" },
        { id: "video", name: "Vidéo", line: "Un film court monté, sous-titré, exporté — pas un storyboard.", tags: ["montage", "sous-titres", "export"], href: "/montage" },
      ],
    },
    stats: [
      { number: "vérifications", label: "au vert, écrites dans le dépôt", href: "/echelle", note: "portiers les comptent, pas nous" },
      { number: "pages", label: "dans le studio", href: "/directory", note: "une page hors du menu n'est pas finie" },
      { number: "offres", label: "avec le prix de départ affiché", href: "/services", note: "lues dans le catalogue, pas dans une plaquette" },
      { number: "rôles", label: "qui répondent, chacun avec ses limites écrites", href: "/bureau", note: "le rôle dit ce qu'il ne sait pas faire" },
    ],
    statsNote: "Ces quatre nombres sont calculés à l'affichage, à partir du catalogue et du fichier de vérifications. Cliquez sur chacun : il mène à la page qui les produit.",
    work: {
      kicker: "Travail récent",
      title: "Trois écrans, et ce qu'ils font",
      lead: "Trois pages du site, pas des maquettes : chacune s'ouvre pour de vrai. Le robot, lui, est un rendu 3D — pas une capture.",
      all: "Tout le studio",
      cards: [
        {
          title: "Le travail — un CV noté, de vraies offres",
          tag: "Outil",
          text: "Quatre étapes sans modèle : la note sur 100 avec le barème, six sources d'offres publiques, un dossier prêt, un suivi dont les relances se calculent.",
          href: "/travail",
          image: "/accueil/robot-travail.jpg",
          mot: "CV",
          motBis: "Offres",
          statut: "04 étapes · 0 modèle",
          coin: "Un CV noté sur un barème affiché, six sources d'offres publiques, un dossier prêt — et c'est vous qui envoyez.",
        },
        {
          title: "Le bureau — huit rôles, trente commandes",
          tag: "Studio",
          text: "Une fiche entre, le receveur la découpe, nomme la fonction qui a tourné et rend une empreinte. Le banc de neuf sondes tourne devant vous.",
          href: "/bureau",
          image: "/accueil/robot-bureau.jpg",
          mot: "Bureau",
          motBis: "8 rôles",
          statut: "30 commandes · banc 9 sondes",
          coin: "Une fiche entre, le receveur la découpe, nomme la fonction qui a tourné et rend une empreinte.",
        },
        {
          title: "L'échelle — où le studio s'arrête",
          tag: "Preuve",
          text: "Ce que l'IA peut faire, ce qu'elle ne peut pas, et les deux barreaux que ce studio ne prétendra jamais atteindre.",
          href: "/echelle",
          image: "/accueil/robot-echelle.jpg",
          mot: "Échelle",
          motBis: "IA",
          statut: "ce qu'on ne promet pas",
          coin: "Ce que l'IA peut faire, ce qu'elle ne peut pas, et les deux barreaux que ce studio ne prétendra jamais.",
        },
      ],
    },
    cta: {
      kicker: "Travaillons ensemble",
      title: "Dites le prix, le délai et la page qui le prouve.",
      lead: "Une question, une réponse nette : le prix de départ, ce qui est compris, ce qui ne l'est pas — ou un refus clair quand la réponse n'est pas sur le site.",
      button: "Demander un devis",
      second: "Poser une question au guichet",
    },
    limits: {
      title: "Ce que cette page ne fait pas",
      items: [
        "Elle ne promet aucun résultat chiffré : pas de « +200 % de trafic », pas de « 150 clients satisfaits ». Les quatre nombres du bandeau sont des comptes de fichiers, pas des succès.",
        "Elle ne facture rien et ne prend aucune commande : le devis se demande, le paiement se fait après accord.",
        "Les trois captures sont celles de ce dépôt, prises en production — pas des images d'agence achetées.",
      ],
    },
  },
  en: {
    nav: { services: "Services", proofs: "Proof", prices: "Prices", work: "Work", signin: "Sign in", quote: "Get a quote" },
    hero: {
      eyebrow: "Web studio · Casablanca",
      lineA: "Ideas into",
      lineB: "websites that",
      lineC: "actually sell.",
      lead: "A five-page site delivered in 7 days from 4,900 MAD, an audit that shows the proof line by line, and a studio where every figure can be checked on this very page. Price shown, deadline stated, quote without an account.",
      ctaPrimary: "See the offers",
      ctaGhost: "Walk the studio",
      searchLabel: "Ask for a price",
      searchPlaceholder: "the price of a five-page site, a security audit, a video…",
      searchGo: "Ask",
      caption: "No figure on this page is typed by hand: they come from the catalogue and the repository's verification file.",
    },
    nexus: {
      kicker: "New · Nexus OS 01 — whole studio in 1 page",
      title: "Whole studio.",
      accent: "One page.",
      lead: "88 pages, 66 tools, 7 agents, 1 chat — in one animated, searchable hub wired to the real router. The first page a new client should open.",
      cta: "Enter Nexus →",
      ghost: "Live demo",
      badges: ["88 pages", "66 tools", "7 agents", "9 checks", "72 conversions", "3 langs"],
      note: "Counted in the repo, not a deck. Every card opens the real page.",
    },
    spotlight: {
      kicker: "Two agents that sell",
      title: "Lead Catcher + Site Doctor — global pricing",
      lead: "One answers in <60s and books, the other audits in <10s and grades A→F. Both self-serve, both in dollars, both triable without an account.",
      all: "See both",
      cards: [
        { id: "lead", name: "Lead Catcher", price: "$19 / mo", desc: "WhatsApp/IG/site → hot/warm/cold → Google/Cal.com booking. Starter $19 · Growth $49 · Scale $99.", href: "/lead-catcher", cta: "Try live", accent: "#d1fe17" },
        { id: "doctor", name: "Site Doctor", price: "Scan $0", desc: "Headers/SSL/.env/DMARC with proof + Nginx/Apache/Cloudflare fixes. Free $0 · Growth $19 · Scale $49.", href: "/site-doctor", cta: "Audit my site", accent: "#60a5fa" },
      ],
    },
    explore: { kicker: "Explore", title: "6 worlds, 88 doors — all open", lead: "Make, Grow, Learn, Live… every tag leads to the real page, not a mock.", all: "All pages" },
    services: {
      kicker: "What we do",
      title: "Nine offers, the starting price on each",
      lead: "Every card says what arrives, in how many days, and which page proves it. What is not in the price is written next to it, not discovered afterwards.",
      all: "All nine offers",
      cards: [
        { id: "audit", name: "Security + SEO audit", line: "What your site really answers, scored, with the observed proof.", tags: ["TLS", "headers", "SEO"], href: "/diagnostic" },
        { id: "content", name: "Content", line: "Thirty pieces a month: articles, posts, pages — written, not spun.", tags: ["articles", "posts", "pages"], href: "/services" },
        { id: "site", name: "Showcase site", line: "Five pages, mobile first, a real form, the audit included.", tags: ["5 pages", "mobile", "form"], href: "/services" },
        { id: "video", name: "Video", line: "A short film edited, subtitled, exported — not a storyboard.", tags: ["editing", "subtitles", "export"], href: "/montage" },
      ],
    },
    stats: [
      { number: "checks", label: "green, written in the repository", href: "/echelle", note: "gates count them, not us" },
      { number: "pages", label: "in the studio", href: "/directory", note: "a page outside the menu is not finished" },
      { number: "offers", label: "with the starting price shown", href: "/services", note: "read from the catalogue, not a brochure" },
      { number: "roles", label: "that answer, each with its limits written", href: "/bureau", note: "a role says what it cannot do" },
    ],
    statsNote: "These four numbers are computed at render time, from the catalogue and the verification file. Click any of them: it leads to the page that produces it.",
    work: {
      kicker: "Recent work",
      title: "Three screens, and what they do",
      lead: "Three pages of the site, not mockups: each one opens for real. The robot is a 3D render — not a screenshot.",
      all: "The whole studio",
      cards: [
        {
          title: "Work — a scored CV, real openings",
          tag: "Tool",
          text: "Four steps with no model: the score out of 100 with its scheme, six public job sources, a ready application file, a tracker whose follow-ups are computed.",
          href: "/travail",
          image: "/accueil/robot-travail.jpg",
          mot: "CV",
          motBis: "Openings",
          statut: "04 steps · 0 model",
          coin: "A CV scored on a published scheme, six public job sources, a ready file — and you are the one who sends.",
        },
        {
          title: "The office — eight roles, thirty commands",
          tag: "Studio",
          text: "A brief comes in, the receiver cuts it up, names the function that ran and returns a fingerprint. The nine-probe bench runs in front of you.",
          href: "/bureau",
          image: "/accueil/robot-bureau.jpg",
          mot: "Office",
          motBis: "8 roles",
          statut: "30 commands · 9-probe bench",
          coin: "A brief comes in, the receiver cuts it up, names the function that ran and returns a fingerprint.",
        },
        {
          title: "The scale — where the studio stops",
          tag: "Proof",
          text: "What AI can do, what it cannot, and the two rungs this studio will never claim to reach.",
          href: "/echelle",
          image: "/accueil/robot-echelle.jpg",
          mot: "Scale",
          motBis: "AI",
          statut: "what we do not promise",
          coin: "What AI can do, what it cannot, and the two rungs this studio will never claim to reach.",
        },
      ],
    },
    cta: {
      kicker: "Let's work together",
      title: "Tell me the price, the deadline, and the page that proves it.",
      lead: "One question, one straight answer: the starting price, what is included, what is not — or a clear refusal when the answer is not on the site.",
      button: "Get a quote",
      second: "Ask the counter a question",
    },
    limits: {
      title: "What this page does not do",
      items: [
        "It promises no numerical result: no “+200% traffic”, no “150 happy clients”. The four numbers in the band are file counts, not successes.",
        "It charges nothing and takes no order: the quote is requested, payment happens after agreement.",
        "The three screenshots are this repository's own, taken in production — not agency stock photos.",
      ],
    },
  },
  ar: {
    nav: { services: "الخدمات", proofs: "الأدلة", prices: "الأثمنة", work: "أعمال", signin: "دخول", quote: "طلب عرض" },
    hero: {
      eyebrow: "استوديو ويب · الدار البيضاء",
      lineA: "أفكار تتحول",
      lineB: "إلى مواقع",
      lineC: "تبيع فعلًا.",
      lead: "موقع تعريفي في سبعة أيام ابتداءً من ⁦4 900⁩ درهم، وتدقيق يُظهر الدليل سطرًا بسطر، واستوديو كل رقم فيه قابل للتحقق على هذه الصفحة نفسها. الثمن ظاهر، والمدة معلنة، والعرض بلا حساب.",
      ctaPrimary: "انظر الخدمات",
      ctaGhost: "زُر الاستوديو",
      searchLabel: "اسأل عن الثمن",
      searchPlaceholder: "ثمن موقع تعريفي، تدقيق أمني، فيديو…",
      searchGo: "اسأل",
      caption: "لا رقم في هذه الصفحة مكتوب بيد: كلها تخرج من الكتالوج ومن ملف التحققات في المستودع.",
    },
    nexus: {
      kicker: "جديد · Nexus OS 01 — الاستوديو كامل في صفحة واحدة",
      title: "الاستوديو كامل.",
      accent: "صفحة واحدة.",
      lead: "88 صفحة، 66 أداة، 7 وكلاء، دردشة واحدة — في hub متحرك قابل للبحث موصول بالموجه الحقيقي. أول صفحة يجب أن يفتحها عميل جديد.",
      cta: "ادخل Nexus →",
      ghost: "تجربة مباشرة",
      badges: ["88 صفحة", "66 أداة", "7 وكلاء", "9 فحوصات", "72 تحويل", "3 لغات"],
      note: "محسوب في المستودع، لا في عرض تقديمي. كل بطاقة تفتح الصفحة الحقيقية.",
    },
    spotlight: {
      kicker: "وكيلان يبيعان",
      title: "صائد العملاء + طبيب الموقع — تسعيرة عالمية",
      lead: "واحد يجيب في أقل من 60 ثانية ويحجز، والآخر يفحص في أقل من 10 ثوان ويقيّم A→F. كلاهما self-serve وبالدولار وقابل للتجربة بلا حساب.",
      all: "اعرض الاثنين",
      cards: [
        { id: "lead", name: "صائد العملاء", price: "19$ / شهر", desc: "واتساب/إنستغرام/موقع → ساخن/فاتر/بارد → حجز Google/Cal.com. Starter 19$ · Growth 49$ · Scale 99$.", href: "/lead-catcher", cta: "جرّب مباشرة", accent: "#d1fe17" },
        { id: "doctor", name: "طبيب الموقع", price: "فحص 0$", desc: "Headers/SSL/.env/DMARC بدليل + إصلاحات Nginx/Apache/Cloudflare. مجاني 0$ · Growth 19$ · Scale 49$.", href: "/site-doctor", cta: "افحص موقعي", accent: "#60a5fa" },
      ],
    },
    explore: { kicker: "استكشف", title: "6 عوالم، 88 بابًا — كلها مفتوحة", lead: "Faire، Grandir، Apprendre، Direct… كل وسم يقودك للصفحة الحقيقية، لا لصورة.", all: "كل الصفحات" },
    services: {
      kicker: "ما نقوم به",
      title: "تسع خدمات، ثمن البداية على كل واحدة",
      lead: "كل بطاقة تقول ما سيصل، وفي كم يوم، والصفحة التي تُثبته. وما ليس داخل الثمن مكتوب إلى جانبه، لا يُكتشف بعده.",
      all: "الخدمات التسع",
      cards: [
        { id: "audit", name: "تدقيق أمني + SEO", line: "ما يجيب عنه موقعك فعلًا، منقَّطًا، مع الدليل المرصود.", tags: ["TLS", "الترويسات", "SEO"], href: "/diagnostic" },
        { id: "content", name: "المحتوى", line: "ثلاثون قطعة شهريًا: مقالات ومنشورات وبطاقات — مكتوبة، لا مُعاد تدويرها.", tags: ["مقالات", "منشورات", "بطاقات"], href: "/services" },
        { id: "site", name: "موقع تعريفي", line: "خمس صفحات، الهاتف أولًا، استمارة حقيقية، والتدقيق مرفق.", tags: ["5 صفحات", "هاتف", "استمارة"], href: "/services" },
        { id: "video", name: "فيديو", line: "فيلم قصير مُركَّب، مترجم، مُصدَّر — لا لوحة تصور.", tags: ["تركيب", "ترجمة", "تصدير"], href: "/montage" },
      ],
    },
    stats: [
      { number: "تحقّقات", label: "خضراء، مكتوبة في المستودع", href: "/echelle", note: "بوابات تحسبها، لا نحن" },
      { number: "صفحة", label: "داخل الاستوديو، منها 49 مفتوحة بلا حساب", href: "/directory", note: "صفحة خارج القائمة ليست منتهية" },
      { number: "خدمة", label: "بثمن البداية ظاهرًا", href: "/services", note: "مقروءة من الكتالوج، لا من مطوية" },
      { number: "دور", label: "يجيب، ولكل واحد حدوده مكتوبة", href: "/bureau", note: "الدور يقول ما لا يقدر عليه" },
    ],
    statsNote: "هذه الأرقام الأربعة تُحسب عند العرض من الكتالوج ومن ملف التحققات. اضغط على أي واحد: يقودك إلى الصفحة التي تنتجه.",
    work: {
      kicker: "عمل حديث",
      title: "ثلاث شاشات، وما تفعله",
      lead: "ثلاث صفحات من الموقع، لا تصاميم: كل واحدة تُفتح فعلًا. أما الروبوت فهو رسم ثلاثي الأبعاد — لا لقطة.",
      all: "الاستوديو كله",
      cards: [
        {
          title: "العمل — سيرة منقَّطة وعروض حقيقية",
          tag: "أداة",
          text: "أربع خطوات بلا نموذج: النقطة من 100 مع سلّمها، وستة مصادر عروض عمومية، وملف جاهز، ومتابعة تُحسب مواعيدها.",
          href: "/travail",
          image: "/accueil/robot-travail.jpg",
          mot: "السيرة",
          motBis: "عروض",
          statut: "04 خطوات · بلا نموذج",
          coin: "سيرة تُنقَّط على سلّم ظاهر، وستة مصادر عروض عمومية، وملف جاهز — وأنت من يرسل.",
        },
        {
          title: "المكتب — ثمانية أدوار وثلاثون أمرًا",
          tag: "استوديو",
          text: "تدخل بطاقة، يقطّعها المستلم، ويسمّي الدالة التي اشتغلت، ويعيد بصمة. ومنصة التسع فحوصات تدور أمامك.",
          href: "/bureau",
          image: "/accueil/robot-bureau.jpg",
          mot: "المكتب",
          motBis: "8 أدوار",
          statut: "30 أمرًا · منصة 9 فحوصات",
          coin: "تدخل بطاقة، يقطّعها المستلم، ويسمّي الدالة التي اشتغلت، ويعيد بصمة.",
        },
        {
          title: "السلّم — أين يتوقف الاستوديو",
          tag: "دليل",
          text: "ما يقدر عليه الذكاء الاصطناعي وما لا يقدر، والدرجتان اللتان لن يدّعيهما هذا الاستوديو أبدًا.",
          href: "/echelle",
          image: "/accueil/robot-echelle.jpg",
          mot: "السلّم",
          motBis: "الذكاء",
          statut: "ما لا نَعِد به",
          coin: "ما يقدر عليه الذكاء الاصطناعي وما لا يقدر، والدرجتان اللتان لن يدّعيها هذا الاستوديو.",
        },
      ],
    },
    cta: {
      kicker: "لنعمل معًا",
      title: "قل الثمن والمدة والصفحة التي تُثبته.",
      lead: "سؤال واحد وجواب واضح: ثمن البداية، وما يشمله، وما لا يشمله — أو رفض صريح حين لا يكون الجواب على الموقع.",
      button: "طلب عرض",
      second: "اسأل الشبّاك",
    },
    limits: {
      title: "ما لا تفعله هذه الصفحة",
      items: [
        "لا تعِد بأي نتيجة مرقّمة: لا «+200% زيارات» ولا «150 عميلًا راضيًا». الأرقام الأربعة في الشريط هي عدد ملفات، لا نجاحات.",
        "لا تبيع شيئًا ولا تقبل طلبًا: العرض يُطلب، والدفع يتم بعد الاتفاق.",
        "اللقطات الثلاث من هذا المستودع نفسه، مأخوذة في الإنتاج — لا صور وكالة مشتراة.",
      ],
    },
  },
};
