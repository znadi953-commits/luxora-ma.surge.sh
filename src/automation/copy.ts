import type { CaseId, LayerId, QuestionId, RefusalId } from "./automation";
import type { RailId, ToolId } from "./flow";

/* Every word of /automatisation, three times, exhaustive on purpose. */

export type AutomationCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    modeLabel: string;
    demo: string;
    production: string;
    demoNote: string;
    productionNote: string;
    tally: (here: string, total: string) => string;
    whatItDoes: string;
    whatBreaks: string;
    howYouKnow: string;
    absent: string;
    casesTitle: string;
    casesLead: string;
    caseFlow: string;
    caseNeeds: string;
    caseWhere: string;
    caseBreaks: string;
    questionsTitle: string;
    questionsLead: string;
    copyQuestions: string;
    copied: string;
    refusalTitle: string;
    refusalLead: string;
    honest: string;
    ctaOffer: string;
    ctaQuote: string;
    ctaScope: string;
    flowTitle: string;
    flowLead: string;
    flowBuild: string;
    flowReplay: string;
    flowTally: (nodes: string, rails: string) => string;
    flowNodes: string;
    flowRails: string;
    flowHonest: string;
    flowIcons: string;
  };
  layers: Record<LayerId, { name: string; line: string; missing: string; signal: string }>;
  cases: Record<CaseId, { name: string; flow: string; needs: string; where: string; breaks: string }>;
  questions: Record<QuestionId, string>;
  refusals: Record<RefusalId, { name: string; why: string }>;
  tools: Record<ToolId, { name: string; role: string }>;
  rails: Record<RailId, { name: string; line: string }>;
};

const fr: AutomationCopy = {
  ui: {
    eyebrow: "L'automatisation · ce qui survit à l'année",
    title: "Une démo tourne une fois. Ce qui reste tient sur sept couches.",
    lead:
      "Toutes les captures qu'on nous envoie ont la même forme : déclencheur, action, action, publication. Elles tournent une fois, sur un portable, devant une caméra. Les sept couches ci-dessous sont ce qui décide si la même chose tourne encore un mardi de mars — et le bouton en haut montre exactement ce que la démo laisse de côté.",
    modeLabel: "Montrer la démo, ou la production",
    demo: "La démo",
    production: "La production",
    demoNote:
      "Deux couches : ça part, ça s'exécute. C'est ce que montre la capture — et c'est vrai, jusqu'à la première nuit où quelque chose casse.",
    productionNote:
      "Sept couches : la même chose, plus ce qui la rend surveillable, rejouable, plafonnée, et arrêtable par un humain.",
    tally: (here, total) => `${here} couches sur ${total}`,
    whatItDoes: "Ce qu'elle fait",
    whatBreaks: "Ce qui casse sans elle",
    howYouKnow: "Comment on sait qu'elle est là",
    absent: "absente de la démo",
    casesTitle: "Trois cas qui valent le coup — et ce qu'ils coûtent vraiment",
    casesLead:
      "Ce ne sont pas des résultats de clients : ce sont trois automatisations qu'on sait écrire, avec leurs entrées, l'endroit où vivent les données et l'endroit où elles se cassent. Le prix se décide sur ces trois lignes, pas sur une capture.",
    caseFlow: "Le chemin",
    caseNeeds: "Ce qu'il faut",
    caseWhere: "Où vivent les données",
    caseBreaks: "Ce qui peut casser",
    questionsTitle: "Six questions à poser à qui vous vend un workflow",
    questionsLead:
      "Emportez-les. Un workflow qui ne répond pas aux quatre premières n'est pas une automatisation, c'est une capture d'écran qui bouge.",
    copyQuestions: "Copier les six questions",
    copied: "Copié ✓",
    refusalTitle: "Ce qu'on ne construira pas",
    refusalLead: "Ces trois-là sont dans presque tous les packs de modèles. Elles rapportent, et elles coûtent au client.",
    honest:
      "Aucun chiffre ici n'est une promesse de résultat : il y a des couches, des entrées et des coûts à l'usage. Le prix d'une automatisation se construit sur le nombre de systèmes à brancher, sur qui possède les comptes, et sur qui la modifie quand la règle change.",
    ctaOffer: "L'outil sur mesure, prix sur devis",
    ctaQuote: "Décrire mon cas",
    ctaScope: "Ce qu'on fait, ce qu'on ne fait pas",
    flowTitle: "Le workflow, pièce par pièce",
    flowLead:
      "C'est la même rangée de tuiles que dans la capture — sauf qu'ici on la monte devant vous, et on ajoute les quatre rails qui passent dessous en production. Le reçu est le cas qu'on sait écrire en entier.",
    flowBuild: "Ajouter les pièces au workflow",
    flowReplay: "Rejouer l'ajout",
    flowTally: (nodes, rails) => `${nodes} nœuds · ${rails} rails de production`,
    flowNodes: "La chaîne",
    flowRails: "Les rails",
    flowHonest:
      "Ce que vous voyez se construire n'est pas la capture d'un client : c'est le cas « reçu », écrit tel qu'on l'écrirait pour vous. Le lien entre deux tuiles est une vraie dépendance — si la lecture de l'image tombe, la ligne du tableur n'existe pas.",
    flowIcons:
      "Icônes dessinées en code, aucun logo importé. Les noms d'outils sont ceux des briques qu'on branche, pas un partenariat.",
  },
  layers: {
    trigger: {
      name: "Le déclencheur",
      line: "Ce qui met le workflow en route : un formulaire, un webhook, une heure, un message.",
      missing: "Sans lui, rien ne part. Le pire cas n'est pas une erreur, c'est un workflow qui ne s'est jamais déclenché et dont personne ne s'aperçoit.",
      signal: "Un identifiant par appel, écrit avant la première action.",
    },
    actions: {
      name: "Les actions",
      line: "Le travail : appeler une API, écrire une ligne, demander un texte à un modèle, envoyer un message.",
      missing: "Une étape qui réussit à moitié — la ligne est écrite, le message n'est pas parti — est le bug le plus courant, et le plus invisible.",
      signal: "Chaque action est réversible ou tracée : on peut la rejouer et retomber sur le même état.",
    },
    errors: {
      name: "La poignée d'erreur",
      line: "Une branche sur chaque nœud qui peut échouer, et un endroit qui garde la charge perdue au lieu de la jeter.",
      missing: "Sans elle, le run meurt à 3 h du matin dans un onglet que personne n'ouvre, et la donnée du client est partie.",
      signal: "Une table des échecs qui ne se vide jamais en silence : on peut rejouer un élément précis.",
    },
    retry: {
      name: "Le retry, et la clé d'idempotence",
      line: "Réessayer avec un délai croissant — et une clé qui empêche le même message de partir deux fois.",
      missing: "Un retry sans clé d'idempotence renvoie la facture. Le client le voit avant vous.",
      signal: "Chaque action qui sort porte une clé : rejouer ne duplique pas.",
    },
    alert: {
      name: "L'alerte, et le chien de garde",
      line: "Une alerte quand ça échoue, et une alerte quand il ne se passe rien du tout pendant vingt-quatre heures.",
      missing: "Une alerte sur les succès, c'est du bruit. Zéro alerte sur le silence, c'est la panne qu'on découvre un mois plus tard.",
      signal: "Le canal est nommé, la personne qui le reçoit est nommée, et le silence déclenche aussi.",
    },
    trace: {
      name: "La trace et le coût",
      line: "Un enregistrement par run : durée, étapes, prix des appels. Et un plafond mensuel écrit, pas une intention.",
      missing: "Un workflow à deux centimes le run est bon marché jusqu'au jour où il tourne quarante mille fois.",
      signal: "Un tableau par run avec sa durée et son prix. Les nôtres sont publics : ce sont des portes de test, pas une image.",
    },
    gate: {
      name: "La porte humaine",
      line: "Tout ce qui sort de l'entreprise — un e-mail, un paiement, une publication — passe par une file d'attente et un oui.",
      missing: "Un agent qui envoie et publie sans approbation est un incident qui attend son heure : une page lue ou un e-mail piégé peut lui donner l'ordre.",
      signal: "Chaque action extérieure apparaît dans une file, avec son contenu, avant de partir.",
    },
  },
  cases: {
    receipt: {
      name: "Le reçu qui se range tout seul",
      flow: "Photo WhatsApp → Drive → lecture de l'image → tableur → réponse dans la conversation",
      needs: "Un numéro WhatsApp Business (payant à la conversation), un Drive, un tableur.",
      where: "Chez vous. Le modèle lit l'image, il ne la garde pas.",
      breaks: "L'OCR d'un ticket thermique se trompe : si le total n'est pas lisible, la réponse demande une photo plus nette au lieu d'inventer un chiffre.",
    },
    meta: {
      name: "Les métadonnées de deux cents pages",
      flow: "sitemap → tri par date → texte écrit par le modèle → écriture dans le CMS",
      needs: "Un accès en écriture au CMS (WordPress REST ou autre) et un sitemap à jour.",
      where: "Le contenu des pages passe par le modèle ; rien n'est conservé après l'appel.",
      breaks: "L'Indexing API de Google n'est officiellement que pour JobPosting et BroadcastEvent : on passe par le sitemap et Search Console, jamais par une astuce.",
    },
    quote: {
      name: "La demande de devis qui ne se perd pas",
      flow: "Formulaire → tableur → alerte à la personne qui répond → relance unique à J+4",
      needs: "Un formulaire, un tableur, une boîte d'envoi vérifiée.",
      where: "Les demandes restent dans votre tableur — le nôtre n'en garde pas de copie.",
      breaks: "Deux relances valent zéro relance : une seule, à J+4, puis on s'arrête et on le note.",
    },
  },
  questions: {
    q1: "Que se passe-t-il si l'étape 3 échoue à 3 h du matin — qui l'apprend, et quand ?",
    q2: "Combien de fois un retry peut-il envoyer le même message avant que quelqu'un s'en aperçoive ?",
    q3: "Quel est le coût d'un run, et quel est le plafond mensuel écrit ?",
    q4: "Qui possède les clés — le n8n, le modèle, le Drive, le numéro WhatsApp — si on arrête de travailler ensemble ?",
    q5: "Qui modifie le workflow quand la règle change : moi, ou vous ?",
    q6: "Quelles actions partent sans qu'un humain ait dit oui ?",
  },
  refusals: {
    scrape: {
      name: "Le scraping de prospects pour du démarchage",
      why: "Des données personnelles collectées sans consentement, et une réputation d'expéditeur qui meurt avec. Le fichier est le produit ; le client est la victime.",
    },
    posting: {
      name: "La publication automatique sur cinq comptes",
      why: "Les jetons expirent, chaque API demande une revue, et cinq publications quotidiennes écrites par une machine, c'est un compte signalé — pas une audience.",
    },
    noGate: {
      name: "L'agent qui envoie et publie sans approbation",
      why: "Une page lue ou un e-mail reçu peut lui donner l'ordre. La porte humaine n'est pas une lenteur, c'est la sécurité.",
    },
  },
  tools: {
    whatsapp: { name: "WhatsApp", role: "Le reçu arrive en photo, dans la conversation." },
    drive: { name: "Google Drive", role: "La photo est copiée avant d'être lue : la preuve reste." },
    vision: { name: "Lecture d'image", role: "Il lit le total et la date. S'il ne sait pas, il le dit." },
    sheets: { name: "Google Sheets", role: "Une ligne par reçu, écrite une seule fois." },
    queue: { name: "File humaine", role: "Une personne dit oui avant que quelque chose sorte." },
    reply: { name: "Réponse", role: "Elle repart avec la même clé : jamais deux fois." },
  },
  rails: {
    errors: { name: "Branche d'erreur", line: "La charge perdue est gardée, pas jetée." },
    retry: { name: "Retry + clé", line: "Rejouer ne crée pas une deuxième ligne." },
    alert: { name: "Alerte + chien de garde", line: "Une alerte quand ça casse, une quand il ne se passe rien." },
    trace: { name: "Trace + coût", line: "Durée, étapes et prix par run, écrits." },
  },
};

const en: AutomationCopy = {
  ui: {
    eyebrow: "Automation · what survives the year",
    title: "A demo runs once. What lasts stands on seven layers.",
    lead:
      "Every screenshot we are sent has the same shape: trigger, action, action, post. One run, on a laptop, in front of a camera. The seven layers below are what decides whether the same thing still runs on a Tuesday in March — and the switch at the top shows exactly what the demo leaves out.",
    modeLabel: "Show the demo, or production",
    demo: "The demo",
    production: "Production",
    demoNote: "Two layers: it fires, it executes. That is what the screenshot shows — and it is true, until the first night something breaks.",
    productionNote: "Seven layers: the same thing, plus what makes it watchable, replayable, capped, and stoppable by a human.",
    tally: (here, total) => `${here} layers out of ${total}`,
    whatItDoes: "What it does",
    whatBreaks: "What breaks without it",
    howYouKnow: "How you know it is there",
    absent: "missing from the demo",
    casesTitle: "Three cases worth it — and what they really cost",
    casesLead:
      "These are not client results: they are three automations we can write, with their inputs, where the data lives, and where they break. The price is decided on those three lines, not on a screenshot.",
    caseFlow: "The path",
    caseNeeds: "What it needs",
    caseWhere: "Where the data lives",
    caseBreaks: "What can break",
    questionsTitle: "Six questions to ask whoever sells you a workflow",
    questionsLead: "Take them with you. A workflow that cannot answer the first four is not an automation, it is a screenshot that moves.",
    copyQuestions: "Copy the six questions",
    copied: "Copied ✓",
    refusalTitle: "What we will not build",
    refusalLead: "These three are in almost every template pack. They pay, and they cost the client.",
    honest:
      "No number here is a promise of a result: there are layers, inputs and running costs. The price of an automation is built on how many systems must be connected, who owns the accounts, and who edits it when the rule changes.",
    ctaOffer: "A custom tool, priced on scope",
    ctaQuote: "Describe my case",
    ctaScope: "What we do, what we do not",
    flowTitle: "The workflow, piece by piece",
    flowLead:
      "It is the same row of tiles as in the screenshot — except here we build it in front of you, and add the four rails that run underneath it in production. The receipt is the case we can write end to end.",
    flowBuild: "Add the pieces to the workflow",
    flowReplay: "Play the build again",
    flowTally: (nodes, rails) => `${nodes} nodes · ${rails} production rails`,
    flowNodes: "The chain",
    flowRails: "The rails",
    flowHonest:
      "What you watch being built is not a client screenshot: it is the receipt case, written the way we would write it for you. The link between two tiles is a real dependency — if the image read falls over, the spreadsheet row does not exist.",
    flowIcons:
      "Icons drawn in code, no logo imported. The tool names are the bricks we wire, not a partnership.",
  },
  layers: {
    trigger: {
      name: "The trigger",
      line: "What sets the workflow running: a form, a webhook, an hour of the day, a message.",
      missing: "Without it nothing leaves. The worst case is not an error, it is a workflow that never fired and nobody noticed.",
      signal: "One identifier per call, written before the first action.",
    },
    actions: {
      name: "The actions",
      line: "The work: call an API, write a row, ask a model for text, send a message.",
      missing: "A step that half-succeeds — the row is written, the message never left — is the most common bug, and the most invisible.",
      signal: "Every action is reversible or traced: you can replay it and land on the same state.",
    },
    errors: {
      name: "The error branch",
      line: "A branch on every node that can fail, and a place that keeps the failed payload instead of dropping it.",
      missing: "Without it the run dies at 3 a.m. in a tab nobody opens, and the client's data is gone.",
      signal: "A failure table that never empties in silence: one element can be replayed on its own.",
    },
    retry: {
      name: "Retry, and the idempotency key",
      line: "Try again with a growing delay — and a key that stops the same message leaving twice.",
      missing: "A retry without an idempotency key sends the invoice again. The client sees it before you do.",
      signal: "Every outgoing action carries a key: replaying never duplicates.",
    },
    alert: {
      name: "The alert, and the watchdog",
      line: "An alert when it fails, and an alert when nothing happens at all for twenty-four hours.",
      missing: "Alerts on success are noise. Zero alerts on silence is the outage you discover a month later.",
      signal: "The channel is named, the person receiving it is named, and silence fires too.",
    },
    trace: {
      name: "The trace and the cost",
      line: "One record per run: duration, steps, price of the calls. And a written monthly cap, not an intention.",
      missing: "A workflow at two cents a run is cheap until the day it runs forty thousand times.",
      signal: "A table per run with its duration and price. Ours are public: they are test gates, not a picture.",
    },
    gate: {
      name: "The human gate",
      line: "Anything that leaves the company — an e-mail, a payment, a post — goes through a queue and a yes.",
      missing: "An agent that sends and posts without approval is an incident waiting its hour: a page it reads or a poisoned e-mail can give it the order.",
      signal: "Every outgoing action appears in a queue, with its content, before it leaves.",
    },
  },
  cases: {
    receipt: {
      name: "The receipt that files itself",
      flow: "WhatsApp photo → Drive → image reading → spreadsheet → reply in the conversation",
      needs: "A WhatsApp Business number (paid per conversation), a Drive, a spreadsheet.",
      where: "With you. The model reads the image; it does not keep it.",
      breaks: "OCR on thermal paper gets it wrong: when the total is unreadable, the reply asks for a sharper photo instead of inventing a number.",
    },
    meta: {
      name: "Metadata for two hundred pages",
      flow: "sitemap → sort by date → text written by the model → write back into the CMS",
      needs: "Write access to the CMS (WordPress REST or other) and a sitemap that is up to date.",
      where: "Page content passes through the model; nothing is kept after the call.",
      breaks: "Google's Indexing API is officially for JobPosting and BroadcastEvent only: we go through the sitemap and Search Console, never a trick.",
    },
    quote: {
      name: "The quote request that never gets lost",
      flow: "Form → spreadsheet → alert to the person who answers → one follow-up at day 4",
      needs: "A form, a spreadsheet, a verified sending mailbox.",
      where: "Requests stay in your spreadsheet — ours keeps no copy.",
      breaks: "Two follow-ups are worth zero: one, at day 4, then we stop and write it down.",
    },
  },
  questions: {
    q1: "What happens if step 3 fails at 3 a.m. — who learns about it, and when?",
    q2: "How many times can a retry send the same message before somebody notices?",
    q3: "What does one run cost, and what is the written monthly cap?",
    q4: "Who owns the keys — the n8n, the model, the Drive, the WhatsApp number — if we stop working together?",
    q5: "Who edits the workflow when the rule changes: me, or you?",
    q6: "Which actions leave without a human saying yes?",
  },
  refusals: {
    scrape: {
      name: "Scraping prospects for cold outreach",
      why: "Personal data collected without consent, and a sender reputation that dies with it. The file is the product; the client is the victim.",
    },
    posting: {
      name: "Automatic posting to five accounts",
      why: "Tokens expire, every API needs a review, and five daily machine-written posts is a flagged account — not an audience.",
    },
    noGate: {
      name: "The agent that sends and posts without approval",
      why: "A page it reads or an e-mail it receives can hand it the order. The human gate is not slowness, it is safety.",
    },
  },
  tools: {
    whatsapp: { name: "WhatsApp", role: "The receipt arrives as a photo, in the conversation." },
    drive: { name: "Google Drive", role: "The photo is copied before it is read: the proof stays." },
    vision: { name: "Image read", role: "It reads the total and the date. If it cannot, it says so." },
    sheets: { name: "Google Sheets", role: "One row per receipt, written exactly once." },
    queue: { name: "Human queue", role: "A person says yes before anything leaves." },
    reply: { name: "Reply", role: "It leaves with the same key: never twice." },
  },
  rails: {
    errors: { name: "Error branch", line: "The lost payload is kept, not thrown away." },
    retry: { name: "Retry + key", line: "Replaying does not create a second row." },
    alert: { name: "Alert + watchdog", line: "One alert when it breaks, one when nothing happens." },
    trace: { name: "Trace + cost", line: "Duration, steps and price per run, written down." },
  },
};

const ar: AutomationCopy = {
  ui: {
    eyebrow: "الأتمتة · ما يصمد سنة كاملة",
    title: "العرض التجريبي يعمل مرة. ما يبقى يقف على سبع طبقات.",
    lead:
      "كل صورة تصلنا لها الشكل نفسه: مُشغّل، فعل، فعل، نشر. تعمل مرة واحدة، على حاسوب محمول، أمام كاميرا. الطبقات السبع أدناه هي ما يقرّر هل يعمل الشيء نفسه في يوم ثلاثاء من مارس — والزر في الأعلى يُظهر بالضبط ما يتركه العرض التجريبي.",
    modeLabel: "أظهر العرض التجريبي أو الإنتاج",
    demo: "العرض التجريبي",
    production: "الإنتاج",
    demoNote: "طبقتان: ينطلق ويُنفّذ. هذا ما تُظهره الصورة — وهو صحيح، إلى أول ليلة يتعطّل فيها شيء.",
    productionNote: "سبع طبقات: الشيء نفسه، مع ما يجعله مُراقَبًا، قابلًا للإعادة، محدود التكلفة، وقابلًا للإيقاف بيد إنسان.",
    tally: (here, total) => `${here} طبقات من ${total}`,
    whatItDoes: "ما تفعله",
    whatBreaks: "ما ينكسر بدونها",
    howYouKnow: "كيف نعرف أنها موجودة",
    absent: "غائبة من العرض التجريبي",
    casesTitle: "ثلاث حالات تستحق — وما تكلّفه فعلًا",
    casesLead:
      "هذه ليست نتائج عملاء: إنها ثلاث أتمتات نعرف كتابتها، بمدخلاتها، ومكان البيانات، وموضع انكسارها. الثمن يُقرَّر على هذه الأسطر الثلاثة، لا على صورة.",
    caseFlow: "المسار",
    caseNeeds: "ما تحتاجه",
    caseWhere: "أين تعيش البيانات",
    caseBreaks: "ما يمكن أن ينكسر",
    questionsTitle: "ستة أسئلة تسألها لمن يبيعك سير عمل",
    questionsLead: "خُذها معك. سير عمل لا يجيب على الأربعة الأولى ليس أتمتة، بل صورة تتحرّك.",
    copyQuestions: "انسخ الأسئلة الستة",
    copied: "تم النسخ ✓",
    refusalTitle: "ما لن نبنيه",
    refusalLead: "هذه الثلاثة في كل حزمة قوالب تقريبًا. تُدرّ مالًا، وتكلّف العميل.",
    honest:
      "لا رقم هنا وعدٌ بالنتيجة: هناك طبقات ومدخلات وتكاليف تشغيل. ثمن الأتمتة يُبنى على عدد الأنظمة التي تُربط، ومن يملك الحسابات، ومن يعدّلها حين تتغيّر القاعدة.",
    ctaOffer: "أداة على المقاس، بسعر حسب النطاق",
    ctaQuote: "صف حالتي",
    ctaScope: "ما نفعله وما لا نفعله",
    flowTitle: "سير العمل، قطعةً قطعة",
    flowLead:
      "هو نفس صفّ المربّعات الذي في الصورة — إلا أننا هنا نبنيه أمامك، ونضيف إليه المسارات الأربعة التي تمرّ تحته في الإنتاج. الإيصال هو الحالة التي نستطيع كتابتها من أوّلها إلى آخرها.",
    flowBuild: "أضف القطع إلى سير العمل",
    flowReplay: "أعِد تشغيل الإضافة",
    flowTally: (nodes, rails) => `${nodes} عقدة · ${rails} مسارات إنتاج`,
    flowNodes: "السلسلة",
    flowRails: "المسارات",
    flowHonest:
      "ما تراه يُبنى ليس لقطة عميل: إنه حالة «الإيصال»، مكتوبة كما نكتبها لك. الرابط بين مربّعين تبعية حقيقية — إذا سقطت قراءة الصورة، فسطر الجدول لا وجود له.",
    flowIcons:
      "الأيقونات مرسومة بالكود، ولا شعار مستورد. أسماء الأدوات هي الطوب الذي نوصّله، وليست شراكة.",
  },
  layers: {
    trigger: {
      name: "المُشغّل",
      line: "ما يطلق سير العمل: نموذج، أو webhook، أو ساعة، أو رسالة.",
      missing: "بدونه لا ينطلق شيء. الأسوأ ليس خطأً، بل سير عمل لم ينطلق أبدًا ولم ينتبه أحد.",
      signal: "معرّف واحد لكل نداء، يُكتب قبل أول فعل.",
    },
    actions: {
      name: "الأفعال",
      line: "العمل نفسه: نداء API، كتابة سطر، طلب نص من موديل، إرسال رسالة.",
      missing: "خطوة تنجح نصف نجاح — السطر مكتوب والرسالة لم تنطلق — هي أكثر خلل شائع، وأكثره خفاءً.",
      signal: "كل فعل قابل للعكس أو مُتتبَّع: يمكن إعادته والوصول إلى الحالة نفسها.",
    },
    errors: {
      name: "فرع الخطأ",
      line: "فرع على كل عقدة قابلة للفشل، ومكان يحفظ الحمولة الفاشلة بدل رميها.",
      missing: "بدونه يموت التشغيل في الثالثة صباحًا في تبويب لا يفتحه أحد، وبيانات العميل ضاعت.",
      signal: "جدول أخطاء لا يفرغ بصمت: يمكن إعادة عنصر واحد بعينه.",
    },
    retry: {
      name: "إعادة المحاولة، ومفتاح عدم التكرار",
      line: "إعادة المحاولة بفاصل متزايد — ومفتاح يمنع خروج الرسالة نفسها مرتين.",
      missing: "إعادة محاولة بلا مفتاح عدم تكرار تُرسل الفاتورة مرتين. العميل يراه قبلك.",
      signal: "كل فعل خارج يحمل مفتاحًا: الإعادة لا تُكرّر.",
    },
    alert: {
      name: "التنبيه، وحارس الصمت",
      line: "تنبيه عند الفشل، وتنبيه عندما لا يحدث شيء إطلاقًا لأربع وعشرين ساعة.",
      missing: "التنبيه على النجاح ضجيج. وصفر تنبيه على الصمت هو العطل الذي تكتشفه بعد شهر.",
      signal: "القناة مسمّاة، والشخص الذي يستقبلها مسمّى، والصمت يُطلق التنبيه أيضًا.",
    },
    trace: {
      name: "الأثر والتكلفة",
      line: "سجل لكل تشغيل: المدة، الخطوات، ثمن النداءات. وسقف شهري مكتوب، لا نيّة.",
      missing: "سير عمل بثمن سنتيمين للتشغيل رخيص إلى اليوم الذي يعمل فيه أربعين ألف مرة.",
      signal: "جدول لكل تشغيل بمدته وثمنه. جداولنا عامة: إنها بوابات اختبار، لا صورة.",
    },
    gate: {
      name: "البوابة البشرية",
      line: "كل ما يخرج من الشركة — بريد، دفع، نشر — يمر عبر طابور و«نعم».",
      missing: "وكيل يرسل وينشر بلا موافقة هو حادث ينتظر ساعته: صفحة يقرأها أو بريد مفخّخ يمنحه الأمر.",
      signal: "كل فعل خارجي يظهر في طابور، بمحتواه، قبل أن ينطلق.",
    },
  },
  cases: {
    receipt: {
      name: "الفاتورة التي تُرتَّب وحدها",
      flow: "صورة واتساب → Drive → قراءة الصورة → جدول → ردّ في المحادثة",
      needs: "رقم WhatsApp Business (مدفوع لكل محادثة)، وDrive، وجدول.",
      where: "عندك. الموديل يقرأ الصورة ولا يحفظها.",
      breaks: "قراءة ورقة حرارية تخطئ: إذا لم يكن المجموع مقروءًا، يطلب الردّ صورة أوضح بدل اختراع رقم.",
    },
    meta: {
      name: "بيانات مئتي صفحة الوصفية",
      flow: "sitemap → ترتيب بالتاريخ → نص يكتبه الموديل → كتابة في نظام إدارة المحتوى",
      needs: "صلاحية كتابة في نظام المحتوى (WordPress REST أو غيره) وsitemap محدَّث.",
      where: "محتوى الصفحات يمر عبر الموديل؛ ولا شيء يُحفظ بعد النداء.",
      breaks: "Indexing API من Google رسميًا فقط لـJobPosting وBroadcastEvent: نمر عبر sitemap وSearch Console، لا عبر حيلة.",
    },
    quote: {
      name: "طلب عرض السعر الذي لا يضيع",
      flow: "نموذج → جدول → تنبيه لمن يردّ → تذكير واحد في اليوم الرابع",
      needs: "نموذج، وجدول، وصندوق إرسال موثَّق.",
      where: "الطلبات تبقى في جدولك — جدولنا لا يحفظ نسخة.",
      breaks: "تذكيران يساويان صفرًا: واحد فقط، في اليوم الرابع، ثم نتوقف ونكتب ذلك.",
    },
  },
  questions: {
    q1: "ماذا يحدث إن فشلت الخطوة الثالثة في الثالثة صباحًا — من يعلم، ومتى؟",
    q2: "كم مرة يمكن لإعادة المحاولة أن ترسل الرسالة نفسها قبل أن ينتبه أحد؟",
    q3: "ما ثمن التشغيل الواحد، وما هو السقف الشهري المكتوب؟",
    q4: "من يملك المفاتيح — n8n، والموديل، وDrive، ورقم واتساب — إن توقفنا عن العمل معًا؟",
    q5: "من يعدّل سير العمل حين تتغيّر القاعدة: أنا أم أنتم؟",
    q6: "أي أفعال تنطلق بدون أن يقول إنسان نعم؟",
  },
  refusals: {
    scrape: {
      name: "سحب بيانات العملاء المحتملين للتواصل البارد",
      why: "بيانات شخصية جُمعت بلا موافقة، وسمعة مرسل تموت معها. الملف هو المنتج؛ والعميل هو الضحية.",
    },
    posting: {
      name: "النشر التلقائي على خمسة حسابات",
      why: "الرموز تنتهي، وكل API تحتاج مراجعة، وخمس منشورات يومية تكتبها آلة تعني حسابًا مُبلَّغًا عنه — لا جمهورًا.",
    },
    noGate: {
      name: "الوكيل الذي يرسل وينشر بلا موافقة",
      why: "صفحة يقرأها أو بريد يستقبله قد يمنحه الأمر. البوابة البشرية ليست بطئًا، بل أمانًا.",
    },
  },
  tools: {
    whatsapp: { name: "واتساب", role: "يصل الإيصال صورةً، داخل المحادثة." },
    drive: { name: "Google Drive", role: "تُنسخ الصورة قبل قراءتها: يبقى الدليل." },
    vision: { name: "قراءة الصورة", role: "يقرأ المجموع والتاريخ. وإن لم يستطع، يقول ذلك." },
    sheets: { name: "Google Sheets", role: "سطر واحد لكل إيصال، يُكتب مرّة واحدة." },
    queue: { name: "طابور بشري", role: "شخص يقول «نعم» قبل أن يخرج أي شيء." },
    reply: { name: "الردّ", role: "يخرج بالمفتاح نفسه: لا مرّتين أبدًا." },
  },
  rails: {
    errors: { name: "فرع الخطأ", line: "الحمولة المفقودة تُحفظ، لا تُرمى." },
    retry: { name: "إعادة المحاولة + المفتاح", line: "الإعادة لا تُنشئ سطرًا ثانيًا." },
    alert: { name: "تنبيه + حارس الصمت", line: "تنبيه حين يتعطّل، وتنبيه حين لا يحدث شيء." },
    trace: { name: "الأثر والتكلفة", line: "المدّة والخطوات والسعر لكل تشغيل، مكتوبة." },
  },
};

export const AUTOMATION_COPY: Record<"fr" | "en" | "ar", AutomationCopy> = { fr, en, ar };
