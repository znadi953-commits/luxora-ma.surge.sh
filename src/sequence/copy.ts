import type { Build, EmailId, GoalId, RefusalId, StageId } from "./blueprint";

/* Every word of /sequence, three times, in one file with an exhaustive Record per language.
 *
 * The same rule as the price list: a stage or an e-mail that exists in blueprint.ts and has no block
 * here does not compile. Half-translated cards are the failure mode this prevents.
 */

export type SeqCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    goalsLabel: string;
    goalHint: string;
    pathEmails: string;
    pathHours: string;
    offPath: string;
    totalLabel: (emails: string, stages: string) => string;
    needsLabel: string;
    minutesLabel: string;
    minutes: (minutes: string) => string;
    detailHint: string;
    detailLabel: string;
    briefLabel: string;
    saysLabel: string;
    copyBrief: string;
    copied: string;
    refusedToggle: (count: string) => string;
    refusedHide: string;
    refusedTitle: string;
    refusedLead: string;
    refusedFrom: string;
    boardLabel: string;
    honest: string;
    ctaOffer: string;
    ctaQuote: string;
    ctaTool: string;
  };
  goals: Record<GoalId, { name: string; note: string }>;
  stages: Record<StageId, { name: string; trigger: string; note: string }>;
  emails: Record<EmailId, { name: string; says: string; brief: string }>;
  refusals: Record<RefusalId, { name: string; why: string }>;
  build: Record<Build, { label: string; note: string }>;
};

const fr: SeqCopy = {
  ui: {
    eyebrow: "La séquence · le plan",
    title: "Six étapes, douze e-mails — et trois choses qu'on refuse d'envoyer",
    lead:
      "C'est une machine à états, pas un calendrier : chaque e-mail part sur un déclencheur. Choisissez votre objectif — le chemin s'allume et le reste s'éteint. Chaque e-mail dit ce qu'il contient, combien de minutes il prend à écrire, et s'il peut partir d'ici avec votre clé.",
    goalsLabel: "Votre objectif",
    goalHint: "Cliquez un objectif, puis un e-mail pour lire son brief.",
    pathEmails: "e-mails sur le chemin",
    pathHours: "h d'écriture",
    offPath: "hors du chemin",
    totalLabel: (emails, stages) => `${emails} e-mails, ${stages} étapes, et les refus nommés.`,
    needsLabel: "Se déclenche",
    minutesLabel: "À écrire",
    minutes: (minutes) => `${minutes} min`,
    detailHint: "Choisissez un e-mail dans la carte pour lire son brief.",
    detailLabel: "L'e-mail choisi",
    briefLabel: "Le brief",
    saysLabel: "Ce qu'il dit",
    copyBrief: "Copier le brief",
    copied: "Copié ✓",
    refusedToggle: (count) => `Voir aussi ce qu'on refuse d'envoyer (${count})`,
    refusedHide: "Masquer les refus",
    refusedTitle: "Ce qu'on refuse d'envoyer",
    refusedLead:
      "Ces branches existent dans presque toutes les cartes qu'on nous montre. Elles marchent, et c'est le problème : elles marchent une fois, puis le domaine paie. On les nomme pour que la carte soit honnête.",
    refusedFrom: "tel quel dans la carte d'origine",
    boardLabel: "Le plan, étape par étape",
    honest:
      "Aucun de ces chiffres n'est une promesse de résultat : c'est du temps d'écriture et une règle de déclenchement. Les cent adresses par envoi et la clé Resend ou Brevo sont celles de l'offre campagne.",
    ctaOffer: "L'offre campagne e-mail",
    ctaQuote: "Demander ce parcours",
    ctaTool: "L'outil, gratuit",
  },
  goals: {
    vente: { name: "Vendre une offre", note: "Une demande de devis par e-mail, avec le prix déjà lu." },
    rdv: { name: "Décrocher un rendez-vous", note: "Un appel de vingt minutes au lieu d'un devis écrit." },
    fidelite: { name: "Garder un client", note: "Ce qui se passe après la livraison : la partie que personne n'écrit." },
  },
  stages: {
    capture: {
      name: "La capture",
      trigger: "Le formulaire est rempli — le document part dans la minute.",
      note: "Un seul e-mail. C'est le seul moment où l'attention est complète, donc il ne vend rien.",
    },
    opening: {
      name: "La confiance",
      trigger: "L'e-mail de bienvenue a été lu : une réponse ou un clic.",
      note: "Trois e-mails, un par jour ouvré. On raconte un vrai travail, on montre le résultat, on donne la liste de contrôle.",
    },
    offer: {
      name: "L'offre",
      trigger: "Les trois e-mails de confiance ont été lus.",
      note: "Deux e-mails maximum, et la même fiche que la page services : prix de départ, délai, ce qui n'est pas inclus.",
    },
    silence: {
      name: "Le silence",
      trigger: "Aucun clic après six jours — ou aucune réponse, si le tri se fait à la main.",
      note: "Deux e-mails, jamais plus. Un rappel qui apporte quelque chose, puis une sortie propre : une liste qu'on ne fatigue pas dure plus longtemps.",
    },
    after: {
      name: "Après la commande",
      trigger: "Le devis est accepté.",
      note: "Trois e-mails qui coûtent une heure et évitent dix appels. C'est la partie que personne n'écrit.",
    },
    upsell: {
      name: "La suite",
      trigger: "La livraison est acceptée, ou le client a redemandé quelque chose.",
      note: "Une offre suivante, avec son prix, à un client qui vient de recevoir. Le seul moment où proposer n'est pas déplacé.",
    },
  },
  emails: {
    welcome: {
      name: "Bienvenue + le document",
      says:
        "Le lien du document, une phrase sur ce qu'il contient, et une question fermée : « vous cherchez plutôt un site, du contenu ou un audit ? ». La réponse trie la suite de la séquence.",
      brief: "Objet : le document, et une question · Corps : 90 mots · 1 lien · 1 question",
    },
    story: {
      name: "Le cas réel",
      says:
        "Un problème que le client a vraiment eu, avec ses chiffres, et ce qu'on a fait. Pas de témoignage inventé : le cas est décrit et la capture d'écran qui le montre est dans l'e-mail.",
      brief: "Objet : le cas en une ligne concrète · 220 mots · 1 capture d'écran",
    },
    proof: {
      name: "La preuve",
      says:
        "Ce qui a été livré et ce que ça a changé, avec le lien vers la page du studio qui le montre. Le lecteur doit pouvoir cliquer et vérifier — c'est tout l'intérêt de l'e-mail.",
      brief: "Objet : le résultat, pas la promesse · 150 mots · 1 lien vérifiable",
    },
    value: {
      name: "La liste de contrôle",
      says:
        "Sept points que tout site devrait passer, utilisables même sans nous. Aucun lien vers un devis : c'est ce qui fait ouvrir le suivant.",
      brief: "Objet : 7 points à vérifier ce soir · 300 mots · 0 lien commercial",
    },
    offerLetter: {
      name: "L'offre, avec son prix",
      says:
        "L'offre qui correspond à la réponse de la première question, avec le prix de départ, le délai et la liste « pas inclus ». Un seul bouton : la demande de devis.",
      brief: "Objet : l'offre, le prix, la date · 180 mots · 1 bouton",
    },
    objection: {
      name: "Les trois objections",
      says:
        "Le prix, le délai, « on a déjà un site » — les trois qu'on nous dit vraiment, avec la réponse honnête, y compris quand la réponse est « ce n'est pas pour vous ».",
      brief: "Objet : la question que vous n'avez pas posée · 3 objections · 3 réponses",
    },
    missed: {
      name: "Le rappel qui apporte",
      says:
        "Un seul rappel, avec un élément nouveau : un exemple de plus, une réponse, un chiffre. Jamais « je remonte dans votre boîte ».",
      brief: "Objet : quelque chose de neuf, pas un rappel · 120 mots · 1 idée nouvelle",
    },
    goodbye: {
      name: "La sortie propre",
      says:
        "Un clic pour partir, aucune question posée, et l'adresse supprimée. Un désabonnement propre protège la délivrabilité de tous les e-mails d'avant.",
      brief: "Objet : on s'arrête là · 70 mots · 1 lien de désinscription",
    },
    onboard: {
      name: "Ce qui se passe lundi",
      says:
        "Qui fait quoi, ce qu'on attend du client, la date de livraison. Écrit avant le début et envoyé le jour de la signature — pas la semaine suivante.",
      brief: "Objet : votre projet commence lundi · 200 mots · 1 liste qui / quoi / quand",
    },
    checkin: {
      name: "Le point à J+3",
      says: "Une question précise sur l'avancement, une seule. Pas un sondage de satisfaction à cinq étoiles.",
      brief: "Objet : une question, une seule · 60 mots · 1 question fermée",
    },
    ask: {
      name: "L'avis, une fois",
      says:
        "À J+30, une demande d'avis, une fois, avec le lien direct. Pas un formulaire de dix champs, et jamais deux relances pour un avis.",
      brief: "Objet : deux minutes pour un avis · 70 mots · 1 lien direct",
    },
    nextOffer: {
      name: "La suite logique",
      says:
        "L'offre qui découle de ce qui vient d'être livré — le contenu mensuel après un site, l'audit après la mise en ligne. Prix affiché, aucun compte à rebours.",
      brief: "Objet : la suite, quand vous voudrez · 140 mots · 1 prix · 0 urgence inventée",
    },
  },
  refusals: {
    resend: {
      name: "Le renvoi « avez-vous reçu mon e-mail ? »",
      why:
        "Renvoyer le même message parce qu'il n'a pas été ouvert double le volume et remplit les plaintes pour spam. Si le message n'est pas lu, c'est le message qu'il faut changer, pas la fréquence.",
    },
    fear: {
      name: "Le « fear factor »",
      why:
        "Vendre par la peur d'une faille inventée marche une fois, puis le client vérifie — et ne revient pas. On décrit un risque réel, avec sa preuve, ou on se tait.",
    },
    pixel: {
      name: "Le déclencheur « visité plus de 3 fois »",
      why:
        "Trois est un chiffre arbitraire, et le compter exige un pixel sur votre site. On n'installe pas de pixel : on lit la liste des demandes, qui est un signal plus honnête et plus utile.",
    },
  },
  build: {
    studio: {
      label: "On l'écrit, il part d'ici",
      note: "Avec votre clé Resend ou Brevo, par lots de quatre, cent adresses par envoi. La liste est nettoyée devant vous avant le premier départ.",
    },
    esp: {
      label: "Le déclencheur est chez vous",
      note: "Un clic ne se voit pas depuis notre serveur : on écrit l'e-mail et la règle, vous l'activez dans votre fournisseur. À la main, c'est un tri de la liste une fois par semaine.",
    },
  },
};

const en: SeqCopy = {
  ui: {
    eyebrow: "The sequence · the plan",
    title: "Six stages, twelve e-mails — and three we refuse to send",
    lead:
      "This is a state machine, not a calendar: every e-mail leaves on a trigger. Pick your goal — the path lights up and the rest goes quiet. Each e-mail says what it contains, how many minutes it takes to write, and whether it can leave from here with your key.",
    goalsLabel: "Your goal",
    goalHint: "Click a goal, then an e-mail to read its brief.",
    pathEmails: "e-mails on the path",
    pathHours: "h of writing",
    offPath: "off the path",
    totalLabel: (emails, stages) => `${emails} e-mails, ${stages} stages, and the refusals named.`,
    needsLabel: "Fires on",
    minutesLabel: "To write",
    minutes: (minutes) => `${minutes} min`,
    detailHint: "Pick an e-mail in the map to read its brief.",
    detailLabel: "The e-mail you picked",
    briefLabel: "The brief",
    saysLabel: "What it says",
    copyBrief: "Copy the brief",
    copied: "Copied ✓",
    refusedToggle: (count) => `Also see what we refuse to send (${count})`,
    refusedHide: "Hide the refusals",
    refusedTitle: "What we refuse to send",
    refusedLead:
      "These branches are in almost every map we are shown. They work, and that is the problem: they work once, then the domain pays. They are named here so the map stays honest.",
    refusedFrom: "as drawn in the original map",
    boardLabel: "The plan, stage by stage",
    honest:
      "None of these numbers is a promise of a result: they are writing time and a trigger rule. The hundred addresses per send and the Resend or Brevo key are the campaign offer's own limits.",
    ctaOffer: "The e-mail campaign offer",
    ctaQuote: "Ask for this sequence",
    ctaTool: "The tool, free",
  },
  goals: {
    vente: { name: "Sell an offer", note: "One quote request by e-mail, with the price already read." },
    rdv: { name: "Book an appointment", note: "A twenty-minute call instead of a written quote." },
    fidelite: { name: "Keep a client", note: "What happens after delivery: the part nobody writes." },
  },
  stages: {
    capture: {
      name: "The capture",
      trigger: "The form is filled — the document leaves within the minute.",
      note: "One e-mail only. It is the one moment of full attention, so it sells nothing.",
    },
    opening: {
      name: "Trust",
      trigger: "The welcome e-mail was read: a reply or a click.",
      note: "Three e-mails, one per working day. A real job told, the result shown, the checklist given away.",
    },
    offer: {
      name: "The offer",
      trigger: "The three trust e-mails have been read.",
      note: "Two e-mails at most, and the same sheet as the services page: starting price, delay, what is not included.",
    },
    silence: {
      name: "The silence",
      trigger: "No click after six days — or no reply, when the sorting is done by hand.",
      note: "Two e-mails, never more. A reminder that carries something, then a clean exit: a list that is not tired lasts longer.",
    },
    after: {
      name: "After the order",
      trigger: "The quote is accepted.",
      note: "Three e-mails that cost an hour and save ten calls. The part nobody writes.",
    },
    upsell: {
      name: "What comes next",
      trigger: "The delivery is accepted, or the client asked for something else.",
      note: "One next offer, with its price, to a client who has just received. The only moment when proposing is not out of place.",
    },
  },
  emails: {
    welcome: {
      name: "Welcome + the document",
      says:
        "The link, one sentence on what is inside, and a closed question: “are you after a site, content or an audit?”. The answer sorts the rest of the sequence.",
      brief: "Subject: the document, and a question · Body: 90 words · 1 link · 1 question",
    },
    story: {
      name: "The real case",
      says:
        "A problem the client really had, with its numbers, and what we did. No invented testimonial: the case is described and the screenshot that proves it is in the e-mail.",
      brief: "Subject: the case in one concrete line · 220 words · 1 screenshot",
    },
    proof: {
      name: "The proof",
      says:
        "What was delivered and what it changed, with the link to the studio page that shows it. The reader has to be able to click and check — that is the whole point.",
      brief: "Subject: the result, not the promise · 150 words · 1 checkable link",
    },
    value: {
      name: "The checklist",
      says:
        "Seven points every site should pass, usable without us. No link to a quote: that is what gets the next one opened.",
      brief: "Subject: 7 things to check tonight · 300 words · 0 sales link",
    },
    offerLetter: {
      name: "The offer, with its price",
      says:
        "The offer that matches the answer to the first question, with the starting price, the delay and the “not included” list. One button: the quote request.",
      brief: "Subject: the offer, the price, the date · 180 words · 1 button",
    },
    objection: {
      name: "The three objections",
      says:
        "Price, delay, “we already have a site” — the three we actually hear, with the honest answer, including when the answer is “this is not for you”.",
      brief: "Subject: the question you did not ask · 3 objections · 3 answers",
    },
    missed: {
      name: "The reminder that carries something",
      says: "One reminder only, with something new: another example, an answer, a number. Never “just bumping this”.",
      brief: "Subject: something new, not a reminder · 120 words · 1 new idea",
    },
    goodbye: {
      name: "The clean exit",
      says:
        "One click to leave, no question asked, and the address deleted. A clean unsubscribe protects the deliverability of every e-mail before it.",
      brief: "Subject: we stop here · 70 words · 1 unsubscribe link",
    },
    onboard: {
      name: "What happens on Monday",
      says:
        "Who does what, what we need from the client, the delivery date. Written before the start, sent the day of the signature — not the week after.",
      brief: "Subject: your project starts Monday · 200 words · 1 who / what / when list",
    },
    checkin: {
      name: "The day-3 check",
      says: "One precise question about progress, one only. Not a five-star satisfaction survey.",
      brief: "Subject: one question, one · 60 words · 1 closed question",
    },
    ask: {
      name: "The review, once",
      says:
        "At day 30, a request for a review, once, with the direct link. Not a ten-field form, and never two chases for one review.",
      brief: "Subject: two minutes for a review · 70 words · 1 direct link",
    },
    nextOffer: {
      name: "The logical next thing",
      says:
        "The offer that follows what was just delivered — monthly content after a site, the audit after going live. Price shown, no countdown.",
      brief: "Subject: what comes next, whenever · 140 words · 1 price · 0 invented urgency",
    },
  },
  refusals: {
    resend: {
      name: "The “did you receive my e-mail?” resend",
      why:
        "Re-sending the same message because it was not opened doubles the volume and fills the spam complaints. If the message was not read, the message is what has to change, not the frequency.",
    },
    fear: {
      name: "The “fear factor”",
      why:
        "Selling through the fear of an invented flaw works once, then the client checks — and does not come back. We describe a real risk, with its evidence, or we say nothing.",
    },
    pixel: {
      name: "The “visited more than 3 times” trigger",
      why:
        "Three is an arbitrary number, and counting it needs a pixel on your site. We do not install pixels: we read the list of requests, which is a more honest and more useful signal.",
    },
  },
  build: {
    studio: {
      label: "We write it, it leaves from here",
      note: "With your Resend or Brevo key, in batches of four, a hundred addresses per send. The list is cleaned in front of you before the first departure.",
    },
    esp: {
      label: "The trigger lives with you",
      note: "A click cannot be seen from our server: we write the e-mail and the rule, you switch it on in your provider. By hand, it is one pass over the list per week.",
    },
  },
};

const ar: SeqCopy = {
  ui: {
    eyebrow: "التسلسل · الخريطة",
    title: "ست مراحل، اثنا عشر بريدًا — وثلاثة نرفض إرسالها",
    lead:
      "هذه آلة حالات، لا تقويم: كل بريد ينطلق بمُشغّل. اختر هدفك — يضيء المسار ويهدأ الباقي. كل بريد يقول ماذا يحتوي، وكم دقيقة يأخذ كتابته، وهل يمكن أن ينطلق من هنا بمفتاحك.",
    goalsLabel: "هدفك",
    goalHint: "اختر هدفًا، ثم بريدًا لقراءة موجزه.",
    pathEmails: "رسائل على المسار",
    pathHours: "ساعة كتابة",
    offPath: "خارج المسار",
    totalLabel: (emails, stages) => `${emails} بريدًا، ${stages} مراحل، والرفض مسمّى.`,
    needsLabel: "ينطلق عند",
    minutesLabel: "للكتابة",
    minutes: (minutes) => `${minutes} د`,
    detailHint: "اختر بريدًا من الخريطة لقراءة موجزه.",
    detailLabel: "البريد المختار",
    briefLabel: "الموجز",
    saysLabel: "ماذا يقول",
    copyBrief: "نسخ الموجز",
    copied: "تم النسخ ✓",
    refusedToggle: (count) => `شاهد أيضًا ما نرفض إرساله (${count})`,
    refusedHide: "إخفاء الرفض",
    refusedTitle: "ما نرفض إرساله",
    refusedLead:
      "هذه الفروع موجودة في كل خريطة تُعرض علينا تقريبًا. إنها تعمل، وهذا هو المشكلة: تعمل مرة واحدة، ثم يدفع النطاق الثمن. نسمّيها هنا لتبقى الخريطة صادقة.",
    refusedFrom: "كما هي في الخريطة الأصلية",
    boardLabel: "الخطة، مرحلة بمرحلة",
    honest:
      "لا شيء من هذه الأرقام وعدٌ بالنتيجة: إنها وقت الكتابة وقاعدة تشغيل. مئة عنوان في كل إرسال ومفتاح Resend أو Brevo هما حدود عرض الحملة نفسها.",
    ctaOffer: "عرض الحملة البريدية",
    ctaQuote: "اطلب هذا التسلسل",
    ctaTool: "الأداة، مجانًا",
  },
  goals: {
    vente: { name: "بيع عرض", note: "طلب عرض سعر بالبريد، والسعر مقروء سلفًا." },
    rdv: { name: "الحصول على موعد", note: "مكالمة عشرين دقيقة بدل عرض سعر مكتوب." },
    fidelite: { name: "الحفاظ على عميل", note: "ما يحدث بعد التسليم: الجزء الذي لا يكتبه أحد." },
  },
  stages: {
    capture: {
      name: "الالتقاط",
      trigger: "يُملأ النموذج — يرحل المستند في الدقيقة نفسها.",
      note: "بريد واحد فقط. إنها اللحظة الوحيدة بانتباه كامل، لذا لا يبيع شيئًا.",
    },
    opening: {
      name: "الثقة",
      trigger: "قُرئ بريد الترحيب: ردٌّ أو نقرة.",
      note: "ثلاثة رسائل، واحدة كل يوم عمل. عمل حقيقي يُروى، والنتيجة تُعرض، وقائمة الفحص تُمنح.",
    },
    offer: {
      name: "العرض",
      trigger: "قُرئت رسائل الثقة الثلاث.",
      note: "رسالتان كحد أقصى، وبنفس بطاقة صفحة الخدمات: سعر البداية، المدة، وما ليس مشمولًا.",
    },
    silence: {
      name: "الصمت",
      trigger: "لا نقرة بعد ستة أيام — أو لا رد، حين يتم الفرز يدويًا.",
      note: "رسالتان، لا أكثر. تذكير يحمل شيئًا جديدًا، ثم خروج نظيف: القائمة التي لا تتعب تدوم أطول.",
    },
    after: {
      name: "بعد الطلب",
      trigger: "يُقبل عرض السعر.",
      note: "ثلاث رسائل تكلف ساعة وتوفر عشر مكالمات. الجزء الذي لا يكتبه أحد.",
    },
    upsell: {
      name: "ما بعد ذلك",
      trigger: "يُقبل التسليم، أو يطلب العميل شيئًا آخر.",
      note: "عرض تالٍ، بسعره، لعميل استلم للتو. اللحظة الوحيدة التي يكون فيها الاقتراح في مكانه.",
    },
  },
  emails: {
    welcome: {
      name: "ترحيب + المستند",
      says:
        "الرابط، وجملة عمّا يحتويه، وسؤال مغلق: «تبحث عن موقع، أم محتوى، أم تدقيق؟». الجواب يفرز بقية التسلسل.",
      brief: "الموضوع: المستند وسؤال · الجسم: 90 كلمة · رابط واحد · سؤال واحد",
    },
    story: {
      name: "الحالة الحقيقية",
      says:
        "مشكلة واجهها العميل فعلًا، بأرقامها، وما فعلناه. لا شهادة مُختلقة: الحالة موصوفة ولقطة الشاشة التي تثبتها داخل البريد.",
      brief: "الموضوع: الحالة في سطر ملموس · 220 كلمة · لقطة شاشة واحدة",
    },
    proof: {
      name: "الدليل",
      says:
        "ما سُلّم وما تغيّر، مع رابط صفحة الاستوديو التي تعرضه. يجب أن يستطيع القارئ النقر والتحقق — هذا كل معنى البريد.",
      brief: "الموضوع: النتيجة لا الوعد · 150 كلمة · رابط قابل للتحقق",
    },
    value: {
      name: "قائمة الفحص",
      says:
        "سبع نقاط يجب أن يجتازها كل موقع، صالحة حتى بدوننا. بلا رابط لطلب سعر: هذا ما يجعل التالي يُفتح.",
      brief: "الموضوع: 7 نقاط لفحصها هذه الليلة · 300 كلمة · 0 رابط بيعي",
    },
    offerLetter: {
      name: "العرض، بسعره",
      says:
        "العرض المطابق لجواب السؤال الأول، بسعر البداية والمدة وقائمة «غير مشمول». زر واحد: طلب العرض.",
      brief: "الموضوع: العرض والسعر والتاريخ · 180 كلمة · زر واحد",
    },
    objection: {
      name: "الاعتراضات الثلاثة",
      says:
        "السعر، المدة، «لدينا موقع أصلًا» — الثلاثة التي نسمعها فعلًا، مع الجواب الصادق، حتى حين يكون الجواب «هذا ليس لك».",
      brief: "الموضوع: السؤال الذي لم تسأله · 3 اعتراضات · 3 أجوبة",
    },
    missed: {
      name: "تذكير يحمل شيئًا",
      says: "تذكير واحد فقط، مع شيء جديد: مثال آخر، جواب، رقم. لا «أرفع رسالتي في صندوقك» أبدًا.",
      brief: "الموضوع: شيء جديد، لا تذكير · 120 كلمة · فكرة جديدة واحدة",
    },
    goodbye: {
      name: "الخروج النظيف",
      says:
        "نقرة واحدة للمغادرة، بلا سؤال، ويُحذف العنوان. إلغاء الاشتراك النظيف يحمي تسليم كل الرسائل قبله.",
      brief: "الموضوع: نتوقف هنا · 70 كلمة · رابط إلغاء اشتراك واحد",
    },
    onboard: {
      name: "ما يحدث يوم الاثنين",
      says:
        "من يفعل ماذا، وما نحتاجه من العميل، وتاريخ التسليم. يُكتب قبل البداية ويُرسل يوم التوقيع — لا الأسبوع التالي.",
      brief: "الموضوع: مشروعك يبدأ الاثنين · 200 كلمة · قائمة من/ماذا/متى",
    },
    checkin: {
      name: "نقطة اليوم الثالث",
      says: "سؤال دقيق عن التقدم، واحد فقط. ليس استبيان رضا بخمس نجوم.",
      brief: "الموضوع: سؤال واحد فقط · 60 كلمة · سؤال مغلق",
    },
    ask: {
      name: "الرأي، مرة واحدة",
      says: "في اليوم الثلاثين، طلب رأي، مرة واحدة، مع الرابط المباشر. لا نموذج بعشرة حقول، ولا مطاردة ثانية لأجل رأي.",
      brief: "الموضوع: دقيقتان لرأي · 70 كلمة · رابط مباشر",
    },
    nextOffer: {
      name: "الخطوة المنطقية",
      says:
        "العرض الذي يلي ما سُلّم للتو — المحتوى الشهري بعد موقع، والتدقيق بعد النشر. السعر معروض، بلا عدّاد تنازلي.",
      brief: "الموضوع: ما بعد ذلك، وقتما تريد · 140 كلمة · سعر · 0 إلحاح مُختلق",
    },
  },
  refusals: {
    resend: {
      name: "إعادة إرسال «هل وصلك بريدي؟»",
      why:
        "إعادة إرسال الرسالة نفسها لأنها لم تُفتح تضاعف الحجم وتملأ شكاوى الإزعاج. إن لم تُقرأ الرسالة، فالرسالة هي ما يجب تغييره، لا التكرار.",
    },
    fear: {
      name: "«عامل الخوف»",
      why:
        "البيع بخوف خلل مُختلق ينجح مرة، ثم يتحقق العميل — ولا يعود. نصف خطرًا حقيقيًا بدليله، أو نصمت.",
    },
    pixel: {
      name: "مُشغّل «زار أكثر من 3 مرات»",
      why:
        "الرقم ثلاثة اعتباطي، وحسابه يتطلب بكسلًا على موقعك. نحن لا نضع بكسل: نقرأ قائمة الطلبات، وهي إشارة أصدق وأنفع.",
    },
  },
  build: {
    studio: {
      label: "نكتبه، وينطلق من هنا",
      note: "بمفتاح Resend أو Brevo الخاص بك، بدفعات من أربع، مئة عنوان لكل إرسال. تُنظّف القائمة أمامك قبل أول انطلاقة.",
    },
    esp: {
      label: "المُشغّل عندك",
      note: "النقرة لا تُرى من خادمنا: نكتب البريد والقاعدة، وتُشغّلها في مزوّدك. يدويًا، هي مرور واحد على القائمة كل أسبوع.",
    },
  },
};

export const SEQ_COPY: Record<"fr" | "en" | "ar", SeqCopy> = { fr, en, ar };
