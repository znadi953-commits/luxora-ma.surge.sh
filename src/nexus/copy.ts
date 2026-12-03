import type { Lang } from "@/i18n/lang";

export type NexusCopy = {
  eyebrow: string;
  title: string;
  titleAccent: string;
  kicker: string;
  lead: string;
  searchPlaceholder: string;
  searchHint: string;
  command: string;
  statsLabel: string;
  agentsTitle: string;
  agentsLead: string;
  toolsTitle: string;
  toolsLead: string;
  studioTitle: string;
  studioLead: string;
  chatTitle: string;
  chatLead: string;
  chatPlaceholder: string;
  chatSend: string;
  chatHint: string;
  chatEmpty: string;
  directoryTitle: string;
  directoryLead: string;
  filterAll: string;
  noResult: string;
  spotlightTitle: string;
  spotlightLead: string;
  closeTitle: string;
  closeLead: string;
  closeCta: string;
  quickTitle: string;
  badges: string[];
  hintBar: string;
};

export const NEXUS_COPY: Record<Lang, NexusCopy> = {
  fr: {
    eyebrow: "FUTUR EST MAINTENANT · NEXUS OS 01",
    title: "ZIN",
    titleAccent: "NEXUS",
    kicker: "Tout le studio. Une page. Une commande.",
    lead: "88 pages, 66 outils, 7 agents, 1 chat — réunis en un seul hub animé, fouillable, branché sur le vrai routeur. Tape, filtre, ouvre, discute. Rien n'est une image : tout s'ouvre, tout répond.",
    searchPlaceholder: "Cherche tout : 'lead', 'audit', 'video', 'صيد العملاء'...",
    searchHint: "⌘K · / · clique une carte pour ouvrir la vraie page",
    command: "⌘K",
    statsLabel: "Compté dans le repo, pas dans une plaquette",
    agentsTitle: "7 agents · 1 fil",
    agentsLead: "Même moteur, 7 visages. Chaque carte dit ce qu'il fait — et ce qu'il refuse.",
    toolsTitle: "66 outils · 6 rayons",
    toolsLead: "Fouille par mot Darija aussi : 'fin kayn dakchi dyal l-aswat' → /voice. Clique pour ouvrir la vraie page.",
    studioTitle: "Le studio — Make · Grow · Learn · Live",
    studioLead: "Quatre rayons, bento pro max. Survolle — la bordure s'allume, le fond respire.",
    chatTitle: "Parle à tout le hub",
    chatLead: "Un champ, tout le studio. L'agent route vers l'outil réel — pas une démo figée.",
    chatPlaceholder: "Ex: audite mariasnack.ma · ou: crée un site pour clinique à Casa · ou: salam bghit lead...",
    chatSend: "Envoyer",
    chatHint: "Astuce : demande un prix hors liste → il escalade, il n'invente pas.",
    chatEmpty: "Tape une demande — le hub répond avec le vrai agent (routeur live).",
    directoryTitle: "Toutes les pages — 88 portes",
    directoryLead: "Même liste que /directory, mais filtrée en live. Tape, choisis un rayon, ouvre.",
    filterAll: "Tout",
    noResult: "Rien trouvé — essaie un mot Darija ou un tag.",
    spotlightTitle: "À l'affiche — 2 nouveautés",
    spotlightLead: "Lead Catcher & Site Doctor, chacun leur carte, leur prix, leur démo live — repris ici.",
    closeTitle: "Une page pour les voir. Un clic pour les ouvrir.",
    closeLead: "Le hub ne remplace rien — il rassemble. Chaque carte renvoie à la page qui tourne vraiment, avec sa preuve.",
    closeCta: "Ouvrir le hub →",
    quickTitle: "Actions rapides",
    badges: ["89 pages", "66 outils", "8 agents", "14 checks", "72 conversions", "3 langues · RTL"],
    hintBar: "Tip: maintiens Shift pour survol 3D · Tape / pour chercher",
  },
  en: {
    eyebrow: "FUTURE IS NOW · NEXUS OS 01",
    title: "ZIN",
    titleAccent: "NEXUS",
    kicker: "The whole studio. One page. One command.",
    lead: "88 pages, 66 tools, 7 agents, 1 chat — in one animated, searchable hub wired to the real router. Type, filter, open, talk. Nothing is an image: everything opens, everything answers.",
    searchPlaceholder: "Search everything: 'lead', 'audit', 'video'...",
    searchHint: "⌘K · / · click a card to open the real page",
    command: "⌘K",
    statsLabel: "Counted in the repo, not in a brochure",
    agentsTitle: "7 agents · 1 thread",
    agentsLead: "Same engine, 7 faces. Every card says what it does — and what it refuses.",
    toolsTitle: "66 tools · 6 rays",
    toolsLead: "Search also in Darija: 'fin kayn dakchi dyal l-aswat' → /voice. Click to open the real page.",
    studioTitle: "The studio — Make · Grow · Learn · Live",
    studioLead: "Four rays, pro max bento. Hover — the border glows, the background breathes.",
    chatTitle: "Talk to the whole hub",
    chatLead: "One field, the whole studio. The agent routes to the real tool — not a frozen demo.",
    chatPlaceholder: "E.g.: audit example.com · or: build a site for a clinic in Casa · or: hi i want a lead...",
    chatSend: "Send",
    chatHint: "Tip: ask for a price off the list → it escalates, not invents.",
    chatEmpty: "Type a request — the hub answers with the real agent (live router).",
    directoryTitle: "All pages — 88 doors",
    directoryLead: "Same list as /directory, but filtered live. Type, pick a ray, open.",
    filterAll: "All",
    noResult: "Nothing found — try a Darija word or a tag.",
    spotlightTitle: "Now showing — 2 new",
    spotlightLead: "Lead Catcher & Site Doctor, each their card, price, live demo — here too.",
    closeTitle: "One page to see them. One click to open them.",
    closeLead: "The hub replaces nothing — it gathers. Every card links to the page that really runs, with its proof.",
    closeCta: "Open the hub →",
    quickTitle: "Quick actions",
    badges: ["89 pages", "66 tools", "8 agents", "14 checks", "72 conversions", "3 langs · RTL"],
    hintBar: "Tip: hold Shift for 3D hover · Press / to search",
  },
  ar: {
    eyebrow: "المستقبل الآن · NEXUS OS 01",
    title: "ZIN",
    titleAccent: "NEXUS",
    kicker: "الاستوديو كاملًا. صفحة واحدة. أمر واحد.",
    lead: "88 صفحة، 66 أداة، 7 وكلاء، دردشة واحدة — في hub واحد متحرك قابل للبحث موصول بالموجه الحقيقي. اكتب، فلتر، افتح، تحدث. لا شيء صورة: كل شيء يفتح ويجيب.",
    searchPlaceholder: "ابحث في كل شيء: 'lead'، 'audit'، 'فيديو'...",
    searchHint: "⌘K · / · اضغط بطاقة لفتح الصفحة الحقيقية",
    command: "⌘K",
    statsLabel: "محسوبة من المستودع، ليست نشرة",
    agentsTitle: "7 وكلاء · خيط واحد",
    agentsLead: "محرك واحد، 7 وجوه. كل بطاقة تقول ماذا تفعل — وماذا ترفض.",
    toolsTitle: "66 أداة · 6 أشعة",
    toolsLead: "ابحث حتى بالدارجة: 'fin kayn dakchi dyal l-aswat' → /voice. اضغط لفتح الصفحة الحقيقية.",
    studioTitle: "الاستوديو — أنجز · نمُّ · تعلّم · مباشر",
    studioLead: "أربعة أشعة، bento pro max. مرّر — يتوهج الإطار ويتنفس الخلفية.",
    chatTitle: "تحدث إلى كل الـ hub",
    chatLead: "حقل واحد، الاستوديو كاملًا. الوكيل يوجّه للأداة الحقيقية — ليس عرضًا مجمّدًا.",
    chatPlaceholder: "مثال: افحص mariasnack.ma · أو: أنشئ موقعًا لعيادة في الدار البيضاء · أو: سلام بغيت lead...",
    chatSend: "إرسال",
    chatHint: "نصيحة: اطلب سعرًا خارج القائمة → يصعّد، لا يخترع.",
    chatEmpty: "اكتب طلبًا — الـ hub يجيب بالوكيل الحقيقي (موجه حي).",
    directoryTitle: "كل الصفحات — 88 بابًا",
    directoryLead: "نفس قائمة /directory لكن بفلترة حية. اكتب، اختر شعاعًا، افتح.",
    filterAll: "الكل",
    noResult: "لا شيء — جرّب كلمة دارجة أو وسمًا.",
    spotlightTitle: "الآن يُعرض — جديدان",
    spotlightLead: "Lead Catcher و Site Doctor، لكلٍ بطاقة وسعر وعرض حي — هنا أيضًا.",
    closeTitle: "صفحة لتراها. نقرة لتفتحها.",
    closeLead: "الـ hub لا يستبدل شيئًا — يجمع. كل بطاقة تحيل للصفحة التي تعمل حقًا بدليلها.",
    closeCta: "افتح الـ hub →",
    quickTitle: "إجراءات سريعة",
    badges: ["89 صفحة", "66 أداة", "8 وكلاء", "14 فحصاً", "72 تحويل", "3 لغات · RTL"],
    hintBar: "نصيحة: اضغط Shift لتمرير ثلاثي · اضغط / للبحث",
  },
};
