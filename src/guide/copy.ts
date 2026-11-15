import type { IssueId, ModeId, PanelId, WayId } from "./guide";
import type { LayerId } from "@/automation/automation";

/* Le guide express, trois langues, exhaustif sur les quatre listes.
 *
 * Les phrases sont courtes parce qu'une fiche de référence se lit debout, une main sur le clavier.
 * Un mode ajouté dans guide.ts et pas nommé ici ne compile pas.
 */

export type GuideCopy = {
  ui: {
    brand: string;
    brandLine: string;
    title: string;
    subtitle: string;
    tipStar: string;
    tipBulb: string;
    footer: [string, string, string];
    cta: string;
    ctaLink: string;
    honest: string;
    print: string;
  };
  access: {
    title: string;
    computer: string;
    phone: string;
    computerSteps: [string, string, string];
    phoneSteps: [string, string];
    note: string;
    stores: [string, string];
  };
  talk: { title: string; note: string; ways: Record<WayId, { name: string; line: string }> };
  panel: {
    title: string;
    hint: string;
    parts: Record<PanelId, { name: string; line: string }>;
    greeting: string;
    placeholder: string;
    items: Record<PanelId, string[]>;
  };
  modes: { title: string; note: string; rows: Record<ModeId, { name: string; line: string }> };
  issues: { title: string; cols: Record<IssueId, { name: string; steps: string[] }> };
  key: {
    title: string;
    rows: { id: LayerId; name: string; line: string }[];
  };
};

const fr: GuideCopy = {
  ui: {
    brand: "Zin",
    brandLine: "Faites mieux. Simplement.",
    title: "GUIDE EXPRESS",
    subtitle: "Référence rapide pour s'en servir tous les jours",
    tipStar:
      "Le studio travaille par pages : une adresse entre, une page sort. Vous n'avez jamais besoin d'un brief parfait pour commencer — trois lignes suffisent.",
    tipBulb:
      "Astuce : les prix sont affichés et les outils sont gratuits. Rien ici ne demande un compte avant de vous montrer ce que ça fait.",
    footer: ["Commencez petit. Demandez simple. Apprenez en faisant.", "Les chiffres portent leur date.", "Un diagnostic, trois agents, deux minutes."],
    cta: "Ouvrir le diagnostic",
    ctaLink: "/diagnostic",
    honest:
      "Cette fiche décrit ce qui existe dans ce dépôt : chaque étape mène à une page qu'on peut ouvrir, chaque mode à un outil qu'on peut lancer. Ce qui n'existe pas n'est pas sur la fiche.",
    print: "Imprimer la fiche",
  },
  access: {
    title: "Comment y accéder",
    computer: "Sur un ordinateur",
    phone: "Sur un téléphone",
    computerSteps: ["Ouvrez le site dans le navigateur", "Choisissez une page — le diagnostic, par exemple", "Tapez une adresse, ou envoyez une demande"],
    phoneSteps: ["Le même site, sans application", "Rien à installer, rien à mettre à jour"],
    note: "Une seule adresse, un seul compte à créer — et seulement quand vous voulez garder quelque chose.",
    stores: ["Navigateur", "Favori"],
  },
  talk: {
    title: "Comment parler au studio",
    note: "Quatre façons de commencer — aucune ne demande de « bon prompt ».",
    ways: {
      ecrire: { name: "Écrire", line: "Une phrase, une adresse, un besoin. C'est le brief." },
      joindre: { name: "Joindre", line: "Une capture d'écran, un fichier, un lien : le contexte déjà prêt." },
      demander: { name: "Demander", line: "Un devis, une correction, une question : la même porte." },
      continuer: { name: "Continuer", line: "Le studio se souvient de la demande, pas de vos comptes." },
    },
  },
  panel: {
    title: "Connaître l'interface",
    hint: "Touchez une partie de la maquette : elle s'explique.",
    parts: {
      pages: { name: "La colonne des pages", line: "Tout le studio, classé par ce qu'on veut faire — pas par date de construction." },
      fil: { name: "La fenêtre du milieu", line: "C'est là qu'on écrit, qu'on colle une adresse et qu'on lit la réponse." },
      comptes: { name: "Le panneau de droite", line: "Vos comptes et vos clés. Ils restent chez vous : on ne les lit pas." },
    },
    greeting: "Que voulez-vous faire aujourd'hui ?",
    placeholder: "écrivez ici — une adresse, une idée, une capture",
    items: {
      pages: ["Diagnostic", "Contenu", "Séquence", "Automatisation", "Outils", "Atlas"],
      fil: ["Bonjour. Collez une adresse et je lance les trois agents.", "Le rapport arrive avec ses correctifs.", "Vous pouvez le télécharger en PDF."],
      comptes: ["Domaine", "Google Drive", "WhatsApp Business", "Clé API — optionnelle"],
    },
  },
  modes: {
    title: "Les modes et les outils",
    note: "Chaque ligne est une page qu'on peut ouvrir aujourd'hui.",
    rows: {
      diagnostic: { name: "Diagnostic", line: "Une adresse, trois agents : lecture, failles, correctifs — et le PDF." },
      contenu: { name: "Contenu", line: "Une idée, six agents, trente pièces prêtes à publier." },
      sequence: { name: "Séquence", line: "La carte d'une campagne : ce qui part, quand, et à qui." },
      automatisation: { name: "Automatisation", line: "Sept couches, dont cinq qu'aucune capture d'écran ne montre." },
      outils: { name: "Outils", line: "Les commandes gratuites qui tournent ici, et le kit local." },
    },
  },
  issues: {
    title: "En cas de problème",
    cols: {
      rien: {
        name: "Le site ne répond pas ?",
        steps: ["Vérifiez votre connexion", "Rechargez la page ou l'application", "Réessayez avec une autre adresse de site"],
      },
      acces: {
        name: "Impossible d'entrer ?",
        steps: ["Vérifiez votre e-mail et votre mot de passe", "Réinitialisez le mot de passe", "Videz le cache ou changez de navigateur"],
      },
      reponse: {
        name: "La réponse ne vous va pas ?",
        steps: ["Précisez votre demande ou ajoutez un détail", "Demandez un autre format — PDF, page, script", "Écrivez-nous : la porte est la même"],
      },
    },
  },
  key: {
    title: "Les sept couches, en une ligne chacune",
    rows: [
      { id: "trigger", name: "Le déclencheur", line: "ce qui met en route" },
      { id: "actions", name: "Les actions", line: "ce qui s'exécute, une par une" },
      { id: "errors", name: "La poignée d'erreur", line: "où va la charge perdue" },
      { id: "retry", name: "Le retry + la clé", line: "rejouer sans doubler" },
      { id: "alert", name: "L'alerte + le silence", line: "qui l'apprend, et quand" },
      { id: "trace", name: "La trace + le coût", line: "combien, et pendant combien de temps" },
      { id: "gate", name: "La porte humaine", line: "qui dit oui avant que ça sorte" },
    ],
  },
};

const en: GuideCopy = {
  ui: {
    brand: "Zin",
    brandLine: "Live better. Simply.",
    title: "QUICK GUIDE",
    subtitle: "A quick reference for everyday use",
    tipStar:
      "The studio works in pages: an address goes in, a page comes out. You never need a perfect brief to start — three lines are enough.",
    tipBulb:
      "Tip: prices are shown and the tools are free. Nothing here asks for an account before showing you what it does.",
    footer: ["Start small. Ask simply. Learn by doing.", "Numbers carry their date.", "One diagnostic, three agents, two minutes."],
    cta: "Open the diagnostic",
    ctaLink: "/diagnostic",
    honest:
      "This sheet describes what exists in this repository: every step leads to a page you can open, every mode to a tool you can run. What does not exist is not on the sheet.",
    print: "Print the sheet",
  },
  access: {
    title: "How to get in",
    computer: "On a computer",
    phone: "On a phone",
    computerSteps: ["Open the site in your browser", "Pick a page — the diagnostic, for instance", "Type an address, or send a request"],
    phoneSteps: ["The same site, no application", "Nothing to install, nothing to update"],
    note: "One address, one account to create — and only when you want to keep something.",
    stores: ["Browser", "Bookmark"],
  },
  talk: {
    title: "How to talk to the studio",
    note: "Four ways to start — none of them needs a “good prompt”.",
    ways: {
      ecrire: { name: "Write", line: "One sentence, one address, one need. That is the brief." },
      joindre: { name: "Attach", line: "A screenshot, a file, a link: the context is already there." },
      demander: { name: "Ask", line: "A quote, a fix, a question: the same door." },
      continuer: { name: "Continue", line: "The studio remembers the request, not your accounts." },
    },
  },
  panel: {
    title: "Know the interface",
    hint: "Touch a part of the mock-up: it explains itself.",
    parts: {
      pages: { name: "The column of pages", line: "The whole studio, sorted by what you want to do — not by build date." },
      fil: { name: "The middle window", line: "This is where you write, paste an address, and read the answer." },
      comptes: { name: "The right panel", line: "Your accounts and keys. They stay with you: we do not read them." },
    },
    greeting: "What do you want to do today?",
    placeholder: "write here — an address, an idea, a screenshot",
    items: {
      pages: ["Diagnostic", "Content", "Sequence", "Automation", "Tools", "Atlas"],
      fil: ["Hello. Paste an address and I start the three agents.", "The report arrives with its fixes.", "You can download it as a PDF."],
      comptes: ["Domain", "Google Drive", "WhatsApp Business", "API key — optional"],
    },
  },
  modes: {
    title: "Modes and tools",
    note: "Each line is a page you can open today.",
    rows: {
      diagnostic: { name: "Diagnostic", line: "One address, three agents: read, gaps, fixes — and the PDF." },
      contenu: { name: "Content", line: "One idea, six agents, thirty pieces ready to publish." },
      sequence: { name: "Sequence", line: "The map of a campaign: what leaves, when, and to whom." },
      automatisation: { name: "Automation", line: "Seven layers, five of which no screenshot ever shows." },
      outils: { name: "Tools", line: "The free commands that run here, and the local kit." },
    },
  },
  issues: {
    title: "If something goes wrong",
    cols: {
      rien: {
        name: "The site is not answering?",
        steps: ["Check your connection", "Reload the page or the app", "Try again with another site address"],
      },
      acces: {
        name: "Cannot sign in?",
        steps: ["Check your e-mail and password", "Reset the password", "Clear the cache or try another browser"],
      },
      reponse: {
        name: "The answer is not what you expected?",
        steps: ["Be more specific, or add a detail", "Ask for another format — PDF, page, script", "Write to us: it is the same door"],
      },
    },
  },
  key: {
    title: "The seven layers, one line each",
    rows: [
      { id: "trigger", name: "The trigger", line: "what starts it" },
      { id: "actions", name: "The actions", line: "what runs, one by one" },
      { id: "errors", name: "The error branch", line: "where the lost payload goes" },
      { id: "retry", name: "Retry + the key", line: "replay without doubling" },
      { id: "alert", name: "Alert + silence", line: "who learns, and when" },
      { id: "trace", name: "Trace + cost", line: "how much, and for how long" },
      { id: "gate", name: "The human gate", line: "who says yes before it ships" },
    ],
  },
};

const ar: GuideCopy = {
  ui: {
    brand: "Zin",
    brandLine: "عِش أفضل. ببساطة.",
    title: "الدليل السريع",
    subtitle: "مرجع سريع للاستخدام اليومي",
    tipStar:
      "الاستوديو يعمل بالصفحات: يدخل عنوان وتخرج صفحة. لا تحتاج طلبًا مثاليًا لتبدأ — ثلاثة أسطر تكفي.",
    tipBulb:
      "نصيحة: الأسعار معلنة والأدوات مجانية. لا شيء هنا يطلب حسابًا قبل أن يريك ما يفعل.",
    footer: ["ابدأ صغيرًا. اطلب ببساطة. تعلّم بالتجربة.", "الأرقام تحمل تاريخها.", "تشخيص واحد، ثلاثة وكلاء، دقيقتان."],
    cta: "افتح التشخيص",
    ctaLink: "/diagnostic",
    honest:
      "هذه الورقة تصف ما هو موجود في هذا المستودع: كل خطوة تقود إلى صفحة تُفتح، وكل وضع إلى أداة تُشغَّل. وما لا وجود له ليس في الورقة.",
    print: "اطبع الورقة",
  },
  access: {
    title: "كيف تدخل",
    computer: "على حاسوب",
    phone: "على هاتف",
    computerSteps: ["افتح الموقع في المتصفّح", "اختر صفحة — التشخيص مثلًا", "اكتب عنوانًا، أو أرسل طلبًا"],
    phoneSteps: ["نفس الموقع، بلا تطبيق", "لا شيء يُثبَّت، ولا شيء يُحدَّث"],
    note: "عنوان واحد، وحساب واحد تُنشئه — وفقط حين تريد الاحتفاظ بشيء.",
    stores: ["المتصفّح", "المفضّلة"],
  },
  talk: {
    title: "كيف تتحدّث مع الاستوديو",
    note: "أربع طرق للبدء — ولا واحدة تحتاج «prompt» جيّدًا.",
    ways: {
      ecrire: { name: "اكتب", line: "جملة واحدة، أو عنوان، أو حاجة. هذا هو الطلب." },
      joindre: { name: "أرفق", line: "لقطة شاشة أو ملف أو رابط: السياق حاضر." },
      demander: { name: "اطلب", line: "عرض سعر، أو إصلاحًا، أو سؤالًا: الباب نفسه." },
      continuer: { name: "واصِل", line: "الاستوديو يتذكّر الطلب، لا حساباتك." },
    },
  },
  panel: {
    title: "تعرّف على الواجهة",
    hint: "المس جزءًا من النموذج: يشرح نفسه.",
    parts: {
      pages: { name: "عمود الصفحات", line: "الاستوديو كامل، مرتّبًا بحسب ما تريد فعله — لا بتاريخ البناء." },
      fil: { name: "النافذة الوسطى", line: "هنا تكتب، وتلصق عنوانًا، وتقرأ الجواب." },
      comptes: { name: "اللوحة اليمنى", line: "حساباتك ومفاتيحك. تبقى عندك: لا نقرأها." },
    },
    greeting: "ماذا تريد أن تفعل اليوم؟",
    placeholder: "اكتب هنا — عنوان، فكرة، صورة",
    items: {
      pages: ["التشخيص", "المحتوى", "التسلسل", "الأتمتة", "الأدوات", "الأطلس"],
      fil: ["مرحبًا. ألصق عنوانًا وأشغّل الوكلاء الثلاثة.", "يصل التقرير مع إصلاحاته.", "يمكنك تحميله PDF."],
      comptes: ["النطاق", "Google Drive", "واتساب بزنس", "مفتاح API — اختياري"],
    },
  },
  modes: {
    title: "الأوضاع والأدوات",
    note: "كل سطر صفحة يمكن فتحها اليوم.",
    rows: {
      diagnostic: { name: "التشخيص", line: "عنوان واحد، ثلاثة وكلاء: قراءة وثغرات وإصلاحات — وPDF." },
      contenu: { name: "المحتوى", line: "فكرة واحدة، ستة وكلاء، ثلاثون قطعة جاهزة للنشر." },
      sequence: { name: "التسلسل", line: "خريطة حملة: ما يخرج، ومتى، وإلى من." },
      automatisation: { name: "الأتمتة", line: "سبع طبقات، خمس منها لا تظهر في أي لقطة شاشة." },
      outils: { name: "الأدوات", line: "الأوامر المجانية التي تعمل هنا، والعدّة المحلية." },
    },
  },
  issues: {
    title: "إذا حدثت مشكلة",
    cols: {
      rien: {
        name: "الموقع لا يستجيب؟",
        steps: ["تحقّق من اتصالك", "أعد تحميل الصفحة أو التطبيق", "أعد المحاولة بعنوان موقع آخر"],
      },
      acces: {
        name: "لا تستطيع الدخول؟",
        steps: ["تحقّق من بريدك وكلمة السرّ", "أعد تعيين كلمة السرّ", "امسح الكاش أو جرّب متصفّحًا آخر"],
      },
      reponse: {
        name: "الجواب ليس ما توقّعته؟",
        steps: ["وضّح طلبك أو أضف تفصيلًا", "اطلب صيغة أخرى — PDF أو صفحة أو سكربت", "اكتب إلينا: الباب نفسه"],
      },
    },
  },
  key: {
    title: "الطبقات السبع، سطر لكل واحدة",
    rows: [
      { id: "trigger", name: "المُشغّل", line: "ما يبدأ العمل" },
      { id: "actions", name: "الأفعال", line: "ما يُنفَّذ، واحدًا واحدًا" },
      { id: "errors", name: "فرع الخطأ", line: "أين تذهب الحمولة المفقودة" },
      { id: "retry", name: "الإعادة + المفتاح", line: "تعيد دون أن تُضاعف" },
      { id: "alert", name: "التنبيه + الصمت", line: "من يعلم، ومتى" },
      { id: "trace", name: "الأثر + التكلفة", line: "كم، ولكم من الوقت" },
      { id: "gate", name: "البوابة البشرية", line: "من يقول نعم قبل الخروج" },
    ],
  },
};

export const GUIDE_COPY: Record<"fr" | "en" | "ar", GuideCopy> = { fr, en, ar };
