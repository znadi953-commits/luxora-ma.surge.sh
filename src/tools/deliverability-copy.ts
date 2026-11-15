import type { CheckId, Level } from "./deliverability";

/* The words of /delivrabilite. Three languages, exhaustive: a check added in deliverability.ts and
 * not named here does not compile. */

export type DeliverCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    placeholder: string;
    check: string;
    checking: string;
    again: string;
    whatWeRead: string;
    whatWeFound: string;
    nothing: string;
    tried: (list: string) => string;
    verdict: (ok: string, total: string) => string;
    empty: string;
    errorDefault: string;
    copyReport: string;
    copied: string;
    honest: string;
    ctaCampaign: string;
    ctaCharacters: string;
    ctaScope: string;
  };
  levels: Record<Level, string>;
  checks: Record<CheckId, { name: string; what: string; advice: Record<Level, string> }>;
};

const fr: DeliverCopy = {
  ui: {
    eyebrow: "La délivrabilité · ce que le DNS dit de vous",
    title: "Quatre enregistrements décident si votre courrier est cru",
    lead:
      "Avant de lire votre message, le serveur qui reçoit lit votre domaine : qui a le droit d'envoyer, ce qui est signé, et ce qu'il faut faire d'un message usurpé. On lit les mêmes quatre enregistrements — gratuit, sans compte, sans rien installer, et sans promesse de boîte de réception.",
    placeholder: "votre-domaine.ma",
    check: "Lire le DNS",
    checking: "Lecture des enregistrements…",
    again: "Relire",
    whatWeRead: "Ce qu'on lit",
    whatWeFound: "Ce qui a été trouvé",
    nothing: "rien",
    tried: (list) => `Sélecteurs essayés : ${list}`,
    verdict: (ok, total) => `${ok} sur ${total} tiennent`,
    empty:
      "Ce domaine ne répond rien du tout — ni MX, ni TXT, ni DMARC. Neuf fois sur dix, c'est une faute de frappe.",
    errorDefault: "La lecture n'a pas abouti. Réessayez avec le domaine seul, sans https:// ni chemin.",
    copyReport: "Copier le rapport",
    copied: "Copié ✓",
    honest:
      "Ce que cet outil ne peut pas savoir : si votre message arrive en boîte de réception. Ça se décide chez le receveur, avec la réputation, l'historique et le comportement — pas dans le DNS. Ce qu'on lit ici, c'est la paperasse, et c'est là que commencent la plupart des billets « mes e-mails tombent en spam ».",
    ctaCampaign: "L'offre Campagne e-mail",
    ctaCharacters: "Les caractères invisibles",
    ctaScope: "Ce qu'on fait, ce qu'on ne fait pas",
  },
  levels: {
    ok: "tient",
    warn: "à surveiller",
    bad: "ne tient pas",
  },
  checks: {
    mx: {
      name: "MX — quelqu'un reçoit",
      what: "Le serveur qui accepte le courrier pour ce domaine. Sans lui, aucune réponse n'existe.",
      advice: {
        ok: "Ce domaine reçoit du courrier.",
        warn: "Ce domaine reçoit du courrier, avec un seul serveur : une panne chez lui, et tout rebondit.",
        bad: "Aucun serveur de réception : un client qui répond reçoit une erreur. Vérifiez d'abord l'orthographe du domaine.",
      },
    },
    spf: {
      name: "SPF — qui a le droit d'envoyer",
      what: "La liste des serveurs autorisés à envoyer au nom du domaine. Une seule ligne, et elle doit finir par -all.",
      advice: {
        ok: "Une seule ligne, terminée par -all : un serveur non listé est refusé.",
        warn: "La ligne finit par ~all : un serveur non listé est seulement marqué. Bon au démarrage, à durcir ensuite.",
        bad: "Absent, en double ou terminé par +all : n'importe qui peut se faire passer pour ce domaine, et votre courrier légitime paie pour lui.",
      },
    },
    dmarc: {
      name: "DMARC — ce qu'on fait d'une usurpation",
      what: "La politique appliquée quand SPF ou DKIM échoue, et l'adresse qui reçoit les rapports.",
      advice: {
        ok: "p=quarantine ou p=reject : le receveur a l'ordre de ne pas faire confiance à un message non authentifié.",
        warn: "Présent mais p=none : vous recevez des rapports et vous ne demandez rien. C'est une étape de migration, pas une destination.",
        bad: "Absent : rien n'indique au receveur quoi faire d'un message usurpé à votre nom.",
      },
    },
    dkim: {
      name: "DKIM — la signature",
      what: "Une clé publique publiée sous <sélecteur>._domainkey.<domaine>. Le sélecteur est un nom choisi par votre fournisseur : il n'y a aucun moyen de le deviner.",
      advice: {
        ok: "Signature trouvée sous le sélecteur affiché.",
        warn: "Aucune clé active sous les sélecteurs essayés — et un p= vide n'est pas une clé, c'est une clé révoquée (RFC 6376). Ça ne veut pas dire qu'il n'y en a pas : donnez-nous votre sélecteur et on regarde.",
        bad: "Aucune signature lisible. Un message non signé est le premier que le receveur met de côté.",
      },
    },
  },
};

const en: DeliverCopy = {
  ui: {
    eyebrow: "Deliverability · what your DNS says about you",
    title: "Four records decide whether your mail is believed",
    lead:
      "Before reading your message, the receiving server reads your domain: who may send for it, what is signed, and what to do with a forged message. We read the same four records — free, no account, nothing to install, and no promise of an inbox.",
    placeholder: "your-domain.com",
    check: "Read the DNS",
    checking: "Reading the records…",
    again: "Read again",
    whatWeRead: "What we read",
    whatWeFound: "What was found",
    nothing: "nothing",
    tried: (list) => `Selectors tried: ${list}`,
    verdict: (ok, total) => `${ok} of ${total} hold`,
    empty: "This domain answers nothing at all — no MX, no TXT, no DMARC. Nine times out of ten it is a typo.",
    errorDefault: "The lookup did not finish. Try the domain alone, without https:// or a path.",
    copyReport: "Copy the report",
    copied: "Copied ✓",
    honest:
      "What this tool cannot know: whether your message lands in the inbox. That is decided at the receiver, with reputation, history and behaviour — not in DNS. What we read here is the paperwork, and that is where most “my e-mails go to spam” tickets start.",
    ctaCampaign: "The e-mail campaign offer",
    ctaCharacters: "Invisible characters",
    ctaScope: "What we do, what we do not",
  },
  levels: { ok: "holds", warn: "worth watching", bad: "does not hold" },
  checks: {
    mx: {
      name: "MX — somebody receives",
      what: "The server that accepts mail for this domain. Without it, no reply exists.",
      advice: {
        ok: "This domain receives mail.",
        warn: "This domain receives mail from a single server: one outage and everything bounces.",
        bad: "No receiving server: a client who replies gets an error. Check the spelling of the domain first.",
      },
    },
    spf: {
      name: "SPF — who is allowed to send",
      what: "The list of servers allowed to send on behalf of the domain. One row only, and it has to end in -all.",
      advice: {
        ok: "A single row ending in -all: a server that is not listed is refused.",
        warn: "The row ends in ~all: a server that is not listed is only marked. Fine at the start, worth hardening.",
        bad: "Missing, duplicated, or ending in +all: anyone can pose as this domain, and your legitimate mail pays for it.",
      },
    },
    dmarc: {
      name: "DMARC — what to do with a forgery",
      what: "The policy applied when SPF or DKIM fails, and the address that receives the reports.",
      advice: {
        ok: "p=quarantine or p=reject: the receiver is told not to trust an unauthenticated message.",
        warn: "Present but p=none: you receive reports and ask for nothing. That is a migration step, not a destination.",
        bad: "Missing: nothing tells the receiver what to do with a message forged in your name.",
      },
    },
    dkim: {
      name: "DKIM — the signature",
      what: "A public key published under <selector>._domainkey.<domain>. The selector is a name your provider chose: there is no way to guess it.",
      advice: {
        ok: "Signature found under the selector shown.",
        warn: "No live key under the selectors we tried — and an empty p= is not a key, it is a revoked one (RFC 6376). That does not mean there is none: give us your selector and we will look.",
        bad: "No readable signature. An unsigned message is the first one the receiver sets aside.",
      },
    },
  },
};

const ar: DeliverCopy = {
  ui: {
    eyebrow: "التسليم · ما يقوله نطاقك عنك",
    title: "أربعة سجلات تقرّر هل يُصدَّق بريدك",
    lead:
      "قبل أن يقرأ رسالتك، يقرأ الخادم المستقبِل نطاقك: من يحقّ له الإرسال، وما هو موقَّع، وما يجب فعله برسالة مُنتحَلة. نقرأ السجلات الأربعة نفسها — مجانًا، بلا حساب، بلا تثبيت، وبلا وعد بأن الرسالة ستصل إلى الصندوق.",
    placeholder: "your-domain.com",
    check: "اقرأ الـDNS",
    checking: "جارٍ قراءة السجلات…",
    again: "أعد القراءة",
    whatWeRead: "ما نقرأه",
    whatWeFound: "ما وُجد",
    nothing: "لا شيء",
    tried: (list) => `المحدِّدات التي جُرِّبت: ${list}`,
    verdict: (ok, total) => `${ok} من ${total} تصمد`,
    empty: "هذا النطاق لا يجيب بشيء إطلاقًا — لا MX ولا TXT ولا DMARC. في تسع حالات من عشر، الأمر خطأ إملائي.",
    errorDefault: "لم تكتمل القراءة. أعد المحاولة بالنطاق وحده، بلا https:// ولا مسار.",
    copyReport: "انسخ التقرير",
    copied: "تم النسخ ✓",
    honest:
      "ما لا تعرفه هذه الأداة: هل تصل رسالتك إلى صندوق الوارد. ذلك يُقرَّر عند المستقبِل، بالسمعة والسجل والسلوك — لا في الـDNS. ما نقرأه هنا هو الأوراق، ومنها تبدأ معظم شكاوى «بريدي يذهب إلى السبام».",
    ctaCampaign: "عرض الحملة البريدية",
    ctaCharacters: "الحروف الخفية",
    ctaScope: "ما نفعله وما لا نفعله",
  },
  levels: { ok: "يصمد", warn: "يستحق المراقبة", bad: "لا يصمد" },
  checks: {
    mx: {
      name: "MX — هناك من يستقبل",
      what: "الخادم الذي يقبل البريد لهذا النطاق. بدونه لا وجود لأي رد.",
      advice: {
        ok: "هذا النطاق يستقبل بريدًا.",
        warn: "هذا النطاق يستقبل من خادم واحد: عطل واحد وكل شيء يرتد.",
        bad: "لا خادم استقبال: من يردّ يحصل على خطأ. تحقّق أولًا من كتابة النطاق.",
      },
    },
    spf: {
      name: "SPF — من يحقّ له الإرسال",
      what: "قائمة الخوادم المسموح لها بالإرسال باسم النطاق. سطر واحد فقط، وينتهي بـ -all.",
      advice: {
        ok: "سطر واحد ينتهي بـ -all: أي خادم غير مذكور يُرفض.",
        warn: "السطر ينتهي بـ ~all: الخادم غير المذكور يُعلَّم فقط. مقبول في البداية، ويُشدَّد لاحقًا.",
        bad: "غائب، أو مكرّر، أو ينتهي بـ +all: يستطيع أي أحد انتحال هذا النطاق، وبريدك الشرعي يدفع الثمن.",
      },
    },
    dmarc: {
      name: "DMARC — ما يُفعل بالانتحال",
      what: "السياسة المطبَّقة حين يفشل SPF أو DKIM، والعنوان الذي يستقبل التقارير.",
      advice: {
        ok: "p=quarantine أو p=reject: المستقبِل مأمور بألّا يثق برسالة غير موثَّقة.",
        warn: "موجود لكن p=none: تستقبل تقارير ولا تطلب شيئًا. هذه خطوة انتقال، لا محطة نهائية.",
        bad: "غائب: لا شيء يخبر المستقبِل بما يفعل برسالة مُنتحَلة باسمك.",
      },
    },
    dkim: {
      name: "DKIM — التوقيع",
      what: "مفتاح عمومي منشور تحت <selector>._domainkey.<domain>. المحدِّد اسم اختاره مزوّدك: لا طريقة لتخمينه.",
      advice: {
        ok: "وُجد توقيع تحت المحدِّد المعروض.",
        warn: "لا مفتاح نشط تحت المحدِّدات التي جرّبناها — وp= الفارغ ليس مفتاحًا بل مفتاحًا مُبطَلًا (RFC 6376). هذا لا يعني أنه غير موجود: أعطنا محدِّدك وننظر.",
        bad: "لا توقيع مقروء. الرسالة غير الموقَّعة هي أول ما يضعه المستقبِل جانبًا.",
      },
    },
  },
};

export const DELIVER_COPY: Record<"fr" | "en" | "ar", DeliverCopy> = { fr, en, ar };
