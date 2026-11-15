import type { InvisibleKind } from "./invisible";

/* The words of /caracteres. Three languages, exhaustive on the eight kinds: a kind added in
 * invisible.ts and not named here does not compile. */

export type CharactersCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    placeholder: string;
    sample: string;
    clean: string;
    copy: string;
    copied: string;
    cleared: string;
    tallyChars: string;
    tallyKinds: string;
    cleanTitle: string;
    cleanBody: string;
    foundTitle: string;
    nothing: string;
    honest: string;
    refuse: string;
    ctaCampaign: string;
    ctaDeliverability: string;
    ctaScope: string;
  };
  kinds: Record<InvisibleKind, { name: string; what: string }>;
  levels: { stripped: string; reported: string };
};

const fr: CharactersCopy = {
  ui: {
    eyebrow: "Les caractères invisibles · ce que le copier-coller apporte",
    title: "Collez un texte, regardez ce qu'il cache",
    lead:
      "Une adresse qui a l'air parfaite, une phrase qui a l'air normale, et pourtant la machine refuse. C'est presque toujours un caractère que personne ne voit : espace de largeur nulle, liant, trait d'union conditionnel, marque de direction. Collez votre texte ici — l'outil nomme chaque caractère, dit ce qu'il casse, et le retire si vous le voulez.",
    placeholder: "Collez ici une adresse, une liste client, un titre…",
    sample: "Charger un exemple",
    clean: "Nettoyer le texte",
    copy: "Copier le texte propre",
    copied: "Copié ✓",
    cleared: "Rien à retirer : ce texte est propre.",
    tallyChars: "caractère(s) à retirer",
    tallyKinds: "type(s) différent(s)",
    cleanTitle: "Il n'y a rien à retirer",
    cleanBody:
      "Aucun caractère invisible dans ce texte. Une adresse refusée peut venir d'autre chose : un espace au milieu, une majuscule dans le domaine, un point de trop. Vérifiez d'abord la forme.",
    foundTitle: "Ce qui est caché dans le texte",
    nothing: "Rien pour l'instant : le texte est propre, ou il est vide.",
    honest:
      "Pourquoi ça compte : un espace de largeur nulle dans une adresse la rend invalide, et la personne à qui on rend la liste s'entend dire que son adresse est fausse — alors que c'est le collage qui l'est. Le même caractère fait échouer une comparaison de mot-clé, casse un prix, et empêche un lecteur d'écran de lire le mot. Notre outil de campagne retire ces caractères avant de juger une liste, et il annonce combien il en a retirés.",
    refuse:
      "Une chose que cet outil ne fera jamais : vous aider à cacher un mot dans un texte. Glisser un caractère invisible pour échapper à un filtre, c'est de la fraude publicitaire et ça casse l'accessibilité. On les enlève, on ne les pose pas.",
    ctaCampaign: "La campagne e-mail",
    ctaDeliverability: "La délivrabilité de votre domaine",
    ctaScope: "Ce qu'on fait, ce qu'on ne fait pas",
  },
  kinds: {
    "zero-width": {
      name: "Espace de largeur nulle",
      what: "Invisible, mais il coupe le mot en deux : une adresse devient invalide, un mot-clé ne correspond plus.",
    },
    joiner: {
      name: "Liant (ZWNJ / ZWJ)",
      what: "Colle ou sépare deux lettres sans rien afficher. Vient des claviers arabes, persans, indiens et des emoji.",
    },
    "soft-hyphen": {
      name: "Trait d'union conditionnel",
      what: "Sert à couper un mot en fin de ligne dans un PDF ; collé ailleurs, il casse la donnée.",
    },
    bom: {
      name: "Marque d'ordre (BOM)",
      what: "Trois octets invisibles en tête de fichier ; dans un CSV, ils font échouer la première valeur.",
    },
    bidi: {
      name: "Marque de direction",
      what: "Force le sens de lecture. Utile en arabe et en hébreu, dangereux quand il est collé au hasard.",
    },
    "word-joiner": {
      name: "Liant de mots",
      what: "Empêche une coupure de ligne. Invisible, et il fait échouer toute comparaison exacte.",
    },
    "full-width": {
      name: "Caractère pleine largeur",
      what: "ａ ＠ ｂ au lieu de a @ b : vient des claviers asiatiques. Corrigé par la normalisation.",
    },
    nbsp: {
      name: "Espace insécable",
      what: "Légitime en typographie française, avant : ; ? ! — signalé, jamais retiré.",
    },
  },
  levels: { stripped: "retiré", reported: "signalé seulement" },
};

const en: CharactersCopy = {
  ui: {
    eyebrow: "Invisible characters · what a paste brings with it",
    title: "Paste a text, see what it is hiding",
    lead:
      "An address that looks perfect, a sentence that looks normal, and the machine still refuses. It is almost always a character nobody can see: zero-width space, a joiner, a soft hyphen, a direction mark. Paste your text here — the tool names each character, says what it breaks, and removes it if you ask.",
    placeholder: "Paste an address, a client list, a headline…",
    sample: "Load an example",
    clean: "Clean the text",
    copy: "Copy the clean text",
    copied: "Copied ✓",
    cleared: "Nothing to remove: this text is clean.",
    tallyChars: "character(s) to remove",
    tallyKinds: "different kind(s)",
    cleanTitle: "There is nothing to remove",
    cleanBody:
      "No invisible characters in this text. A refused address can come from something else: a space in the middle, a capital in the domain, a dot too many. Check the shape first.",
    foundTitle: "What is hidden in the text",
    nothing: "Nothing yet: the text is clean, or it is empty.",
    honest:
      "Why it matters: a zero-width space inside an address makes it invalid, and the person the list is handed back to is told their address is wrong — when it is the paste that is. The same character breaks a keyword comparison, a price, and a screen reader. Our campaign tool removes these characters before judging a list, and it says how many it removed.",
    refuse:
      "One thing this tool will never do: help you hide a word inside a text. Slipping an invisible character in to dodge a filter is advertising fraud and it breaks accessibility. We take them out; we do not put them in.",
    ctaCampaign: "The e-mail campaign",
    ctaDeliverability: "Your domain's deliverability",
    ctaScope: "What we do, what we do not",
  },
  kinds: {
    "zero-width": { name: "Zero-width space", what: "Invisible, yet it cuts the word in two: an address becomes invalid, a keyword stops matching." },
    joiner: { name: "Joiner (ZWNJ / ZWJ)", what: "Glues or separates two letters without showing anything. Comes from Arabic, Persian and Indian keyboards, and from emoji." },
    "soft-hyphen": { name: "Soft hyphen", what: "Used to break a word at the end of a line in a PDF; pasted anywhere else, it breaks the data." },
    bom: { name: "Byte-order mark", what: "Three invisible bytes at the head of a file; in a CSV they make the first value fail." },
    bidi: { name: "Direction mark", what: "Forces the reading direction. Useful in Arabic and Hebrew, dangerous when pasted at random." },
    "word-joiner": { name: "Word joiner", what: "Stops a line break. Invisible, and it makes any exact comparison fail." },
    "full-width": { name: "Full-width character", what: "ａ ＠ ｂ instead of a @ b: comes from Asian keyboards. Normalisation fixes it." },
    nbsp: { name: "Non-breaking space", what: "Legitimate in French typography, before : ; ? ! — reported, never removed." },
  },
  levels: { stripped: "removed", reported: "reported only" },
};

const ar: CharactersCopy = {
  ui: {
    eyebrow: "الحروف الخفية · ما يجلبه النسخ واللصق",
    title: "الصق نصًّا، وانظر ماذا يخفي",
    lead:
      "عنوان يبدو سليمًا تمامًا، جملة تبدو عادية، ومع ذلك يرفضها النظام. السبب دائمًا تقريبًا حرف لا يراه أحد: مسافة بعرض صفر، أو رابط، أو شرطة لينة، أو علامة اتجاه. الصق نصك هنا — الأداة تسمّي كل حرف، وتقول ما يكسره، وتزيله إن أردت.",
    placeholder: "الصق هنا عنوانًا، أو قائمة عملاء، أو عنوانًا صحفيًا…",
    sample: "حمّل مثالًا",
    clean: "نظّف النص",
    copy: "انسخ النص النظيف",
    copied: "تم النسخ ✓",
    cleared: "لا شيء لإزالته: هذا النص نظيف.",
    tallyChars: "حرفًا للإزالة",
    tallyKinds: "نوعًا مختلفًا",
    cleanTitle: "لا يوجد ما يُزال",
    cleanBody:
      "لا حروف خفية في هذا النص. العنوان المرفوض قد يأتي من شيء آخر: مسافة في الوسط، أو حرف كبير في النطاق، أو نقطة زائدة. تحقّق من الشكل أولًا.",
    foundTitle: "ما هو مخفي في النص",
    nothing: "لا شيء بعد: النص نظيف، أو فارغ.",
    honest:
      "لماذا يهم: مسافة بعرض صفر داخل عنوان تجعله غير صالح، فيُقال لصاحب القائمة إن عنوانه خطأ — والخطأ في اللصق لا في العنوان. والحرف نفسه يُفشل مقارنة كلمة مفتاحية، ويكسر سعرًا، ويمنع قارئ الشاشة من قراءة الكلمة. أداة الحملة عندنا تزيل هذه الحروف قبل الحكم على القائمة، وتعلن كم حرفًا أزالت.",
    refuse:
      "شيء واحد لن تفعله هذه الأداة أبدًا: أن تساعدك على إخفاء كلمة داخل نص. حشر حرف خفي للتهرّب من فلتر هو احتيال إعلاني ويكسر الوصولية. نحن نزيلها، ولا نضعها.",
    ctaCampaign: "الحملة البريدية",
    ctaDeliverability: "تسليم نطاقك",
    ctaScope: "ما نفعله وما لا نفعله",
  },
  kinds: {
    "zero-width": { name: "مسافة بعرض صفر", what: "لا تُرى، لكنها تقطع الكلمة: يصبح العنوان غير صالح، والكلمة المفتاحية لا تُطابق." },
    joiner: { name: "رابط (ZWNJ / ZWJ)", what: "يلصق حرفين أو يفصلهما بلا أثر مرئي. يأتي من لوحات المفاتيح العربية والفارسية والهندية ومن الإيموجي." },
    "soft-hyphen": { name: "شرطة لينة", what: "تُستخدم لكسر كلمة في نهاية سطر داخل PDF؛ ولصقها في مكان آخر يكسر البيانات." },
    bom: { name: "علامة ترتيب البايت", what: "ثلاثة بايتات خفية في رأس الملف؛ وفي CSV تُفشل أول قيمة." },
    bidi: { name: "علامة اتجاه", what: "تفرض اتجاه القراءة. مفيدة في العربية والعبرية، وخطر حين تُلصق عشوائيًا." },
    "word-joiner": { name: "رابط كلمات", what: "يمنع كسر السطر. خفي، ويُفشل كل مقارنة حرفية." },
    "full-width": { name: "حرف بعرض كامل", what: "ａ ＠ ｂ بدل a @ b: يأتي من لوحات المفاتيح الآسيوية. تُصلحه المطابقة القياسية." },
    nbsp: { name: "مسافة غير قابلة للكسر", what: "مشروعة في التنسيق الفرنسي قبل : ؛ ؟ ! — تُبلَّغ ولا تُزال." },
  },
  levels: { stripped: "يُزال", reported: "يُبلَّغ فقط" },
};

export const CHARACTERS_COPY: Record<"fr" | "en" | "ar", CharactersCopy> = { fr, en, ar };
