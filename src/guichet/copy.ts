import type { Lang } from "@/i18n/lang";
import type { ServiceId } from "@/services/catalog";

/* The guichet's own words — the phrases a desk needs and the price list does not already carry.
 *
 * Everything a client can be told about an offer is NOT here: the names, the lines, the days, what
 * is inside and what is not come from src/services/catalog.ts and catalog-copy.ts, so a price that
 * changes on /services changes in the answers too. This file only holds the desk's sentences and
 * the words a client types to reach them, in the three languages the switch offers.
 */

export type Intent = "prix" | "delai" | "budget" | "commande" | "paiement" | "gratuit" | "contact" | "refunds" | "fallback";
export type TopicId = Exclude<Intent, "fallback"> | ServiceId;

export type GuichetCopy = {
  head: { eyebrow: string; title: string; accent: string; lead: string };
  desk: {
    title: string;
    state: string;
    clear: string;
    ask: string;
    placeholder: string;
    send: string;
    hint: string;
    copy: string;
    copied: string;
    source: string;
    delay: string;
    delayNote: string;
  };
  chips: string[];
  index: {
    title: string;
    lede: string;
    groups: { label: string; ids: TopicId[] }[];
    /** the short name an index button shows, and the sentence it asks when clicked */
    labels: Record<Exclude<TopicId, ServiceId>, string>;
    foot: string;
  };
  answers: {
    greeting: { title: string; intro: string; outro: string };
    reset: { title: string; intro: string };
    prix: { title: string; intro: (from: string, cheapest: string) => string; outro: string };
    delai: { title: (min: number, max: number) => string; intro: (min: number, max: number) => string; outro: string };
    budget: {
      askTitle: string;
      askIntro: string;
      title: (amount: string) => string;
      intro: string;
      fits: (amount: string) => string;
      missing: (name: string, price: string, gap: string) => string;
      all: string;
      noneTitle: (amount: string) => string;
      noneIntro: (from: string, cheapest: string) => string;
      noneFree: string;
      outro: string;
    };
    commande: { title: string; intro: string; outro: string };
    paiement: { title: string; intro: string; lines: string[] };
    gratuit: { title: string; intro: string; lines: string[] };
    contact: { title: string; intro: string; lines: string[] };
    refunds: { title: string; intro: string; lines: string[]; label: string };
    fallback: { title: string; intro: string; lines: string[] };
  };
  /** the block that says, in the page's own words, that there is no model behind the desk */
  model: { title: string; text: string };
  /** the doors that actually open without an account, checked against src/proxy.ts */
  free: { lead: string; doors: { label: string; href: string }[]; doubt: string };
  /** the pack note: the bundle's price compared with the two offers it bundles, computed */
  pack: { label: string; line: (pack: string, apart: string, gap: string) => string };
  /** what a client types — one list per intent, matched on whole words */
  keywords: Record<Intent, string[]>;
  /** the words that reach an offer, on top of the offer's own name */
  serviceKeywords: Record<ServiceId, string[]>;
};

const fr: GuichetCopy = {
  head: {
    eyebrow: "Le guichet · réponses tirées des neuf offres",
    title: "Demandez le prix.",
    accent: "Il est déjà sur le site.",
    lead: "Ce guichet lit les neuf offres du studio et rend le chiffre exact, la page d'où il vient, et ce qui n'est pas compris. Quand la réponse n'est pas sur le site, il le dit au lieu de l'inventer.",
  },
  desk: {
    title: "Le guichet",
    state: "ouvert · on répond sous un jour ouvré",
    clear: "Effacer",
    ask: "Demander",
    placeholder: "Un prix, un délai, une offre ?",
    send: "Envoyer",
    hint: "Pas d'envoi, pas de compte, rien qui parte chez nous : votre phrase reste dans cette page.",
    copy: "copier",
    copied: "copié",
    source: "la page",
    delay: "Délai annoncé",
    delayNote: "hors devis de cadrage",
  },
  chips: [
    "Combien coûte un site vitrine ?",
    "En combien de jours c'est livré ?",
    "J'ai 3 000 MAD, qu'est-ce que je peux avoir ?",
    "Qu'est-ce qui est dans le pack contenu ?",
    "Comment je commande ?",
    "La vidéo, vous la montez vous-mêmes ?",
  ],
  index: {
    title: "Ce que le guichet sait répondre",
    lede: "Tous les sujets pris dans les neuf cartes. Cliquez, ou posez la question avec vos mots.",
    groups: [
      { label: "Ce qu'il en coûte", ids: ["prix", "delai", "budget"] },
      { label: "Les neuf offres", ids: ["audit", "content", "site", "site-content", "app", "video", "identity", "training", "campaign"] },
      { label: "Commander", ids: ["commande", "paiement"] },
      { label: "Le reste", ids: ["gratuit", "contact", "refunds"] },
    ],
    labels: {
      prix: "Les neuf prix",
      delai: "Les délais",
      budget: "Un budget précis",
      commande: "Comment on commande",
      paiement: "Paiement et TVA",
      gratuit: "Ce qui est libre, sans compte",
      contact: "Téléphone, adresse",
      refunds: "Remboursement",
    },
    foot: "Un sujet qui n'est pas dans cette liste ? Le guichet vous le dira, et vous renverra au formulaire.",
  },
  answers: {
    greeting: {
      title: "Bonjour. Ici, on lit les neuf offres du studio, pas le web",
      intro: "Demandez un prix, un délai, ce qui est compris dans une offre. Je rends le chiffre, la page d'où il vient, et ce qui n'est pas dedans. Quand la réponse n'est pas sur le site, je le dis au lieu de l'inventer.",
      outro: "Tapez un montant (« j'ai 3 000 MAD ») et je vous dis ce qu'il couvre, offre par offre.",
    },
    reset: {
      title: "Conversation effacée. On repart des neuf offres",
      intro: "Posez la question avec vos mots, ou prenez-en une dans la liste à côté.",
    },
    prix: {
      title: "Les neuf prix, sans « nous consulter »",
      intro: (from, cheapest) => `Le plus bas de la liste : **${from}** (${cheapest}). Les neuf, au prix de départ, avec le délai annoncé sur la même carte :`,
      outro: "Prix **hors TVA**, et le paiement en **deux fois** : la moitié à la commande, la moitié à la livraison. Le montant exact se confirme en quinze minutes d'appel, jamais après coup.",
    },
    delai: {
      title: (min, max) => `Du devis à la livraison : ${min} à ${max} jours`,
      intro: (min, max) => `La date est sur la carte, pas dans un devis. Le plus court : **${min} jours**. Le plus long des neuf : **${max} jours**.`,
      outro: "L'outil sur mesure sort de la fourchette : le périmètre s'écrit avant, donc le délai se compte en semaines. Le compte démarre à l'appel de cadrage, pas à l'envoi du formulaire.",
    },
    budget: {
      askTitle: "Donnez-moi le montant, je vous dis ce qu'il couvre",
      askIntro: "Écrivez par exemple « j'ai 3 000 MAD » : je compare ce montant aux neuf prix de départ et je vous dis ce qui rentre, ce qui ne rentre pas, et de combien il manque.",
      title: (amount) => `Avec ${amount} : ce qui rentre, ce qui ne rentre pas`,
      intro: "Comparé aux neuf prix de départ, hors TVA, et avant l'appel de cadrage qui fixe le montant exact.",
      fits: (amount) => `Ce que ${amount} couvre, au prix de départ :`,
      missing: (name, price, gap) => `Juste au-dessus : **${name}**, ${price}. Il manque **${gap}**.`,
      all: "Tout ce qui a un prix affiché rentre dans ce montant. Restent les offres sur devis, qui se chiffrent après le périmètre.",
      noneTitle: (amount) => `Avec ${amount}, aucune des neuf offres ne rentre`,
      noneIntro: (from, cheapest) => `Le prix de départ le plus bas est **${from}** (${cheapest}). En dessous, il reste ce qui est libre et sans compte.`,
      noneFree: "Si le budget est fermé, dites-le dans le formulaire : le studio le lit avant l'appel et propose l'offre qui rentre, ou dit que rien ne rentre.",
      outro: "Astuce qui ne coûte rien : les audits et le moteur de contenu sont libres et sans compte, vous voyez le rapport avant de payer quoi que ce soit.",
    },
    commande: {
      title: "Commander : un formulaire, trente secondes, sans compte",
      intro: "Trois étapes, écrites sur la page des offres :",
      outro: "Le formulaire demande l'offre, votre nom, un e-mail ou un téléphone, un budget (facultatif) et une phrase sur ce qu'il vous faut.",
    },
    paiement: {
      title: "Deux fois 50 %, et la TVA annoncée",
      intro: "Aucune carte demandée pour demander un devis : on paie après l'appel de cadrage, quand le montant exact est écrit.",
      lines: [
        "**Moitié à la commande, moitié à la livraison** : la seconde moitié n'est due qu'à la livraison.",
        "**Hors TVA** : la taxe s'ajoute sur la facture, elle n'est pas fondue dans le prix affiché.",
        "Si le périmètre annoncé n'est pas livré, il est complété ou la seconde moitié n'est pas facturée.",
      ],
    },
    gratuit: {
      title: "Ce qui est libre et sans compte",
      intro: "Cinq pages s'ouvrent sans inscription, et je les ai ouvertes : la boîte à outils, le terminal, le livre de commandes, le radar et game dev.",
      lines: [
        "**La boîte à outils et le terminal** : les commandes tournent chez vous, rien ne part sur notre serveur.",
        "**Le moteur de contenu, le périmètre et la visite du studio** : trois pages lisibles tout de suite, sans compte.",
        "Le devis aussi se demande sans compte : c'est un formulaire, pas un mur de connexion.",
      ],
    },
    contact: {
      title: "Ni téléphone ni adresse en ligne : le formulaire est le canal",
      intro: "Le site ne publie pas de numéro ni d'adresse postale, et ce guichet n'en invente pas. Le studio se dit à Casablanca et répond sous un jour ouvré.",
      lines: [
        "Le canal : **le formulaire de la page des offres** — l'offre, une phrase, un e-mail ou un téléphone. Trente secondes, sans compte.",
        "Vous recevez une **référence** et le prix de départ tout de suite ; c'est cette référence qu'on cite ensuite.",
        "Le rappel de cadrage dure **quinze minutes** : périmètre, prix exact, et l'offre qui correspond vraiment.",
      ],
    },
    refunds: {
      title: "Remboursement : ce que la page dit, et ce qu'elle ne dit pas",
      label: "la politique de remboursement",
      intro: "Le site publie une politique de remboursement, et ce guichet la lit au lieu de la paraphraser de mémoire.",
      lines: [
        "**Un travail qui échoue est remboursé automatiquement** : les jetons du travail reviennent au solde, sans demande à écrire.",
        "**Pack de jetons** : remboursable sous quatorze jours s'il n'a pas servi ; s'il a servi en partie, la part non consommée est remboursée.",
        "**Offre mensuelle** : résiliable à tout moment, elle ne se renouvelle pas et reste due jusqu'à la fin de la période payée.",
        "Le remboursement passe par le **partenaire de paiement** (Lemon Squeezy ou Paddle), sur le moyen de paiement d'origine, sous cinq à dix jours ouvrés.",
        "Ce que la page ne dit pas : **le nombre de retouches** sur une prestation payée en MAD. Ce n'est donc pas promis ici — c'est une question pour le devis.",
      ],
    },
    fallback: {
      title: "Cette réponse n'est pas sur le site, et je ne l'invente pas",
      intro: "Le guichet ne lit que les neuf offres : un prix, un délai, ce qui est dedans, ce qui n'y est pas, et comment commander. Votre question sort de ce cadre.",
      lines: [
        "Pour un prix ou un délai, demandez l'offre par son nom : audit, contenu, site, vidéo, identité, formation, campagne, outil.",
        "Pour un montant précis, tapez-le : « j'ai 3 000 MAD » — la réponse est calculée, pas devinée.",
        "Pour tout le reste, **le formulaire reste le bon endroit** : trente secondes, sans compte, réponse sous un jour ouvré.",
      ],
    },
  },
  model: {
    title: "Pas d'IA dans ce bloc, et c'est un choix",
    text: "Un modèle de langage lit tout, coûte à chaque phrase et peut inventer un prix avec un aplomb parfait. Ce guichet lit neuf lignes de catalogue et ne peut pas dire plus qu'elles. Un vrai assistant — celui qui comprend n'importe quelle question — demande un serveur, une clé et un abonnement : il n'est pas ici, et la page ne fera pas semblant.",
  },
  free: {
    lead: "Les trois portes que j'ai ouvertes sans compte, avant d'écrire cette page :",
    doors: [
      { label: "Le moteur de contenu", href: "/content" },
      { label: "Le périmètre — ce qu'on fait, à moitié, jamais", href: "/perimetre" },
      { label: "La visite du studio, écran par écran", href: "/inside" },
    ],
    doubt:
      "Les deux audits — sécurité et SEO — sont gratuits mais derrière une inscription libre (7 000 jetons offerts) : ils sondent un site pour vous, donc ils ont besoin de savoir pour qui. Le catalogue le dit désormais dans ces mots.",
  },
  pack: {
    label: "Le pack, comparé aux deux offres séparées",
    line: (pack, apart, gap) => `Le forfait coûte **${pack}**. Le site et le contenu achetés séparément font **${apart}**, et les **${gap}** de plus achètent deux livrables que ni l'un ni l'autre ne contiennent : les cinq couvertures tirées et la séance de 45 minutes. C'est écrit sur la carte de l'offre, pas caché dans un devis.`,
  },
  keywords: {
    prix: ["prix", "tarif", "tarifs", "coute", "coutent", "combien", "cher", "chere", "grille", "mad", "dirham", "dirhams"],
    delai: ["delai", "delais", "jours", "jour", "semaine", "semaines", "duree", "rapide", "quand", "livre", "livraison", "pret", "combien de jours", "combien de temps"],
    budget: ["budget", "je peux avoir", "j ai", "mon budget"],
    commande: ["commande", "commander", "devis", "demander", "formulaire", "reference", "reserver", "acheter", "commencer"],
    paiement: ["paiement", "payer", "tva", "acompte", "facture", "carte", "moitie", "deux fois", "virement"],
    gratuit: ["gratuit", "gratuite", "libre", "sans compte", "essayer", "essai", "test", "demo", "avant de payer", "voir avant"],
    contact: ["telephone", "numero", "email", "e mail", "mail", "adresse", "joindre", "appeler", "whatsapp", "rendez vous", "contacter", "ou etes"],
    refunds: ["rembourse", "remboursez", "remboursent", "remboursement", "remboursements", "rembourser", "rembourses", "satisfait", "pas satisfait", "ca ne me plait pas", "retouche", "retouches", "garantie", "annuler", "annulation", "refund"],
    fallback: [],
  },
  serviceKeywords: {
    audit: ["audit", "audits", "seo", "securite", "referencement", "tls", "h1", "google", "pentest", "intrusion", "failles", "vulnerabilite"],
    content: ["contenu", "contenus", "pieces", "30 pieces", "publication", "publier", "instagram", "posts", "scripts", "angles", "couvertures", "legendes"],
    site: ["site", "vitrine", "hebergement", "domaine", "site web", "site vitrine", "pages"],
    "site-content": ["pack", "forfait", "premier mois", "site contenu", "pack contenu"],
    app: ["outil", "outils", "application", "app", "api", "tableau de bord", "dashboard", "logiciel", "sur mesure", "automatiser"],
    video: ["video", "videos", "montage", "monter", "film", "films", "tournage", "sous titres", "reels", "gpu"],
    identity: ["identite", "logo", "logos", "marque", "couleurs", "palette", "charte", "couverture"],
    training: ["formation", "former", "apprendre", "visio", "cours", "2 heures"],
    campaign: ["campagne", "prospection", "relance", "cent boites", "cold", "campagne email"],
  },
};

const en: GuichetCopy = {
  head: {
    eyebrow: "The desk · answers read from the nine offers",
    title: "Ask the price.",
    accent: "It is already on the site.",
    lead: "This desk reads the studio's nine offers and returns the exact figure, the page it comes from, and what is not included. When the answer is not on the site, it says so instead of inventing it.",
  },
  desk: {
    title: "The desk",
    state: "open · we answer within one working day",
    clear: "Clear",
    ask: "Ask",
    placeholder: "A price, a lead time, an offer?",
    send: "Send",
    hint: "Nothing is sent, no account, nothing leaves this page: your sentence stays here.",
    copy: "copy",
    copied: "copied",
    source: "the page",
    delay: "Announced lead time",
    delayNote: "before the scoping call",
  },
  chips: [
    "How much is a brochure site?",
    "How many days until it is delivered?",
    "I have 3,000 MAD, what can I get?",
    "What is inside the content pack?",
    "How do I order?",
    "Do you edit the video yourselves?",
  ],
  index: {
    title: "What the desk can answer",
    lede: "Every topic comes from the nine cards. Click one, or ask with your own words.",
    groups: [
      { label: "What it costs", ids: ["prix", "delai", "budget"] },
      { label: "The nine offers", ids: ["audit", "content", "site", "site-content", "app", "video", "identity", "training", "campaign"] },
      { label: "Ordering", ids: ["commande", "paiement"] },
      { label: "The rest", ids: ["gratuit", "contact", "refunds"] },
    ],
    labels: {
      prix: "The nine prices",
      delai: "Lead times",
      budget: "A precise budget",
      commande: "How ordering works",
      paiement: "Payment and VAT",
      gratuit: "What is free, no account",
      contact: "Phone, address",
      refunds: "Refunds",
    },
    foot: "A topic that is not in this list? The desk will tell you, and point you at the form.",
  },
  answers: {
    greeting: {
      title: "Hello. Here we read the studio's nine offers, not the web",
      intro: "Ask for a price, a lead time, or what an offer includes. I return the figure, the page it comes from, and what is not inside. When the answer is not on the site, I say so instead of inventing it.",
      outro: "Type an amount (\"I have 3,000 MAD\") and I will tell you what it covers, offer by offer.",
    },
    reset: {
      title: "Conversation cleared. Back to the nine offers",
      intro: "Ask with your own words, or pick one from the list beside you.",
    },
    prix: {
      title: "The nine prices, with no \"contact us\"",
      intro: (from, cheapest) => `The lowest on the list: **${from}** (${cheapest}). All nine, at their starting price, with the lead time on the same card:`,
      outro: "Prices are **VAT excluded**, and payment is in **two halves**: half on order, half on delivery. The exact amount is confirmed in a fifteen-minute call, never afterwards.",
    },
    delai: {
      title: (min, max) => `From quote to delivery: ${min} to ${max} days`,
      intro: (min, max) => `The date is on the card, not in a quote. The shortest: **${min} days**. The longest of the nine: **${max} days**.`,
      outro: "The custom tool falls outside the range: the scope is written first, so its lead time counts in weeks. The clock starts at the scoping call, not at the form.",
    },
    budget: {
      askTitle: "Give me the amount and I will tell you what it covers",
      askIntro: "Write for instance \"I have 3,000 MAD\": I compare it to the nine starting prices and tell you what fits, what does not, and how much is missing.",
      title: (amount) => `With ${amount}: what fits, what does not`,
      intro: "Compared to the nine starting prices, VAT excluded, before the scoping call that fixes the exact amount.",
      fits: (amount) => `What ${amount} covers, at starting prices:`,
      missing: (name, price, gap) => `Just above: **${name}**, ${price}. You are short by **${gap}**.`,
      all: "Everything with a printed price fits in that amount. What is left are the quoted offers, priced after the scope.",
      noneTitle: (amount) => `With ${amount}, none of the nine offers fits`,
      noneIntro: (from, cheapest) => `The lowest starting price is **${from}** (${cheapest}). Below that, what is left is free and needs no account.`,
      noneFree: "If the budget is fixed, say so in the form: the studio reads it before the call and offers what fits, or tells you nothing does.",
      outro: "A tip that costs nothing: the audits and the content engine are free and need no account, so you see the report before paying for anything.",
    },
    commande: {
      title: "Ordering: one form, thirty seconds, no account",
      intro: "Three steps, written on the offers page:",
      outro: "The form asks for the offer, your name, an email or a phone, a budget (optional) and one sentence about what you need.",
    },
    paiement: {
      title: "Two halves of 50 %, and VAT stated",
      intro: "No card needed to ask for a quote: you pay after the scoping call, once the exact amount is written down.",
      lines: [
        "**Half on order, half on delivery**: the second half is only due at delivery.",
        "**VAT excluded**: the tax is added on the invoice, it is not hidden inside the printed price.",
        "If the announced scope is not delivered, it is completed, or the second half is not invoiced.",
      ],
    },
    gratuit: {
      title: "What is free and needs no account",
      intro: "Five doors open signed out: the toolbox, the terminal, the command book, the radar and game dev.",
      lines: [
        "**The reports**: the security audit, the SEO audit, the content engine and the diagram all run without an account — you see the paid format with your own findings.",
        "**The terminal**: three answers on the house, and nothing is sent to us — the files stay in your browser.",
        "The quote also needs no account: it is a form, not a login wall.",
      ],
    },
    contact: {
      title: "No phone and no address online: the form is the channel",
      intro: "The site publishes neither a phone number nor a postal address, and this desk does not invent one. The studio says Casablanca, and answers within one working day.",
      lines: [
        "The channel: **the form on the offers page** — the offer, one sentence, an email or a phone. Thirty seconds, no account.",
        "You get a **reference** and the starting price straight away; that reference is what gets quoted later.",
        "The scoping call lasts **fifteen minutes**: scope, exact price, and the offer that really fits.",
      ],
    },
    refunds: {
      title: "Refunds: what the page says, and what it does not",
      label: "the refund policy",
      intro: "The site publishes a refund policy, and this desk reads it instead of paraphrasing it from memory.",
      lines: [
        "**A job that fails is refunded automatically**: the tokens for that job return to your balance, with no request to write.",
        "**A token pack** is refundable within fourteen days if unused; if part of it was used, the unused share comes back.",
        "**A monthly plan** can be cancelled at any time, does not renew, and stays yours until the end of the paid period.",
        "The money comes back through the **payment partner** (Lemon Squeezy or Paddle), to the original payment method, within five to ten business days.",
        "What the page does not say: **the number of revisions** on work paid in MAD. So it is not promised here — it is a question for the quote.",
      ],
    },
    fallback: {
      title: "That answer is not on the site, and I will not invent it",
      intro: "The desk only reads the nine offers: a price, a lead time, what is inside, what is not, and how to order. Your question sits outside that.",
      lines: [
        "For a price or a lead time, ask for the offer by name: audit, content, site, video, identity, training, campaign, tool.",
        "For an exact amount, type it: \"I have 3,000 MAD\" — the answer is computed, not guessed.",
        "For everything else, **the form is the right place**: thirty seconds, no account, an answer within one working day.",
      ],
    },
  },
  model: {
    title: "No AI in this block, and that is on purpose",
    text: "A language model reads everything, costs money on every sentence, and can invent a price with perfect confidence. This desk reads nine catalogue lines and cannot say more than they do. A real assistant — one that understands any question — needs a server, a key and a subscription: it is not here, and the page will not pretend otherwise.",
  },
  free: {
    lead: "The three doors I opened without an account, before writing this page:",
    doors: [
      { label: "The content engine", href: "/content" },
      { label: "The scope — what we do, half, never", href: "/perimetre" },
      { label: "The studio tour, screen by screen", href: "/inside" },
    ],
    doubt:
      "The two audits — security and SEO — are free but behind a free sign-up (7,000 welcome tokens): they probe a site on your behalf, so they need to know for whom. The catalogue now says exactly that.",
  },
  pack: {
    label: "The pack, against the two offers bought separately",
    line: (pack, apart, gap) => `The bundle costs **${pack}**. The site and the content bought separately cost **${apart}**, and the extra **${gap}** buy two deliverables neither contains: the five rendered covers and the 45-minute session. It is on the offer card, not buried in a quote.`,
  },
  keywords: {
    prix: ["price", "prices", "cost", "costs", "how much", "rate", "fee", "mad", "dirham", "dirhams"],
    delai: ["delay", "delays", "how long", "days", "day", "week", "weeks", "when", "delivered", "delivery", "ready", "duration"],
    budget: ["budget", "i have", "can i get", "afford"],
    commande: ["order", "book", "quote", "request", "form", "reference", "buy", "start"],
    paiement: ["payment", "pay", "vat", "deposit", "invoice", "card", "half", "instalment", "installment"],
    gratuit: ["free", "no account", "try", "trial", "demo", "before paying"],
    contact: ["phone", "number", "email", "mail", "address", "reach", "call", "whatsapp", "appointment", "contact", "where are you"],
    refunds: ["refund", "refunds", "money back", "revision", "revisions", "guarantee", "cancel", "not happy", "warranty"],
    fallback: [],
  },
  serviceKeywords: {
    audit: ["audit", "audits", "seo", "security", "tls", "h1", "google", "pentest", "intrusion", "vulnerability"],
    content: ["content", "pieces", "posts", "publish", "instagram", "scripts", "angles", "captions"],
    site: ["site", "website", "web site", "brochure", "hosting", "domain", "pages"],
    "site-content": ["pack", "bundle", "first month", "site content"],
    app: ["tool", "tools", "app", "application", "api", "dashboard", "custom", "automate"],
    video: ["video", "videos", "edit", "editing", "film", "films", "footage", "subtitles", "reels", "gpu"],
    identity: ["identity", "logo", "logos", "brand", "colours", "colors", "palette", "cover"],
    training: ["training", "teach", "learn", "workshop", "course", "2 hours"],
    campaign: ["campaign", "outreach", "follow up", "cold", "email campaign"],
  },
};

const ar: GuichetCopy = {
  head: {
    eyebrow: "الشبّاك · أجوبة مقروءة من العروض التسعة",
    title: "اسأل عن الثمن.",
    accent: "إنه موجود في الموقع.",
    lead: "هذا الشبّاك يقرأ عروض الاستوديو التسعة ويعيد الرقم الدقيق، والصفحة التي جاء منها، وما لا يدخل في العرض. وحين لا يكون الجواب في الموقع، يقوله بدل أن يختلقه.",
  },
  desk: {
    title: "الشبّاك",
    state: "مفتوح · نجيب في يوم عمل واحد",
    clear: "مسح",
    ask: "اسأل",
    placeholder: "ثمن، مدة، عرض؟",
    send: "أرسل",
    hint: "لا إرسال، لا حساب، ولا شيء يخرج من هنا: جملتك تبقى في هذه الصفحة.",
    copy: "انسخ",
    copied: "نُسخ",
    source: "الصفحة",
    delay: "المدة المعلنة",
    delayNote: "قبل مكالمة تحديد النطاق",
  },
  chips: [
    "بشحال موقع تعريفي؟",
    "في كم يوم يُسلَّم؟",
    "عندي 3000 درهم، ما يمكنني أخذه؟",
    "ماذا داخل عرض المحتوى؟",
    "كيف أطلب؟",
    "الفيديو، هل تُركّبونه أنتم؟",
  ],
  index: {
    title: "ما يستطيع الشبّاك الإجابة عنه",
    lede: "كل الموضوعات مأخوذة من البطاقات التسع. اضغط واحداً، أو اسأل بكلماتك.",
    groups: [
      { label: "الثمن والمدة", ids: ["prix", "delai", "budget"] },
      { label: "العروض التسعة", ids: ["audit", "content", "site", "site-content", "app", "video", "identity", "training", "campaign"] },
      { label: "الطلب", ids: ["commande", "paiement"] },
      { label: "الباقي", ids: ["gratuit", "contact", "refunds"] },
    ],
    labels: {
      prix: "الأسعار التسعة",
      delai: "المدد",
      budget: "ميزانية محددة",
      commande: "كيف تطلب",
      paiement: "الدفع والضريبة",
      gratuit: "ما هو مجاني بلا حساب",
      contact: "الهاتف والعنوان",
      refunds: "الاسترجاع",
    },
    foot: "موضوع ليس في هذه اللائحة؟ سيقوله الشبّاك ويرشدك إلى الاستمارة.",
  },
  answers: {
    greeting: {
      title: "أهلاً. هنا نقرأ عروض الاستوديو التسعة، لا الويب",
      intro: "اسأل عن ثمن، أو مدة، أو ما يدخل في عرض. أعيد الرقم، والصفحة التي جاء منها، وما ليس داخلاً. وحين لا يكون الجواب في الموقع أقوله ولا أختلقه.",
      outro: "اكتب مبلغاً («عندي 3000 درهم») وسأقول لك ما يغطيه، عرضاً بعرض.",
    },
    reset: {
      title: "مُسحت المحادثة. نعود إلى العروض التسعة",
      intro: "اسأل بكلماتك، أو خذ سؤالاً من اللائحة المجاورة.",
    },
    prix: {
      title: "الأسعار التسعة، بلا «اتصل بنا»",
      intro: (from, cheapest) => `الأدنى في اللائحة: **${from}** (${cheapest}). التسعة كلها بسعر البدء، مع المدة على البطاقة نفسها:`,
      outro: "الأسعار **دون الضريبة**، والدفع على **دفعتين**: النصف عند الطلب والنصف عند التسليم. المبلغ الدقيق يُثبَّت في مكالمة من خمس عشرة دقيقة، لا بعدها.",
    },
    delai: {
      title: (min, max) => `من العرض إلى التسليم: من ${min} إلى ${max} يوماً`,
      intro: (min, max) => `التاريخ على البطاقة، لا في عرض سعر. الأقصر: **${min} يوماً**. الأطول بين التسعة: **${max} يوماً**.`,
      outro: "الأداة المخصّصة تخرج عن المدى: النطاق يُكتب أولاً، فتُحسب مدتها بالأسابيع. العدّ يبدأ في مكالمة التحديد، لا عند إرسال الاستمارة.",
    },
    budget: {
      askTitle: "أعطني المبلغ وأقول لك ما يغطيه",
      askIntro: "اكتب مثلاً «عندي 3000 درهم»: أقارن المبلغ بأسعار البدء التسعة وأقول ما يدخل، وما لا يدخل، وكم ينقص.",
      title: (amount) => `بـ${amount}: ما يدخل وما لا يدخل`,
      intro: "مقارنة بأسعار البدء التسعة، دون الضريبة، وقبل مكالمة التحديد التي تثبّت المبلغ الدقيق.",
      fits: (amount) => `ما يغطيه ${amount} بسعر البدء:`,
      missing: (name, price, gap) => `فوقه بقليل: **${name}**، ${price}. ينقصك **${gap}**.`,
      all: "كل ما له سعر معلن يدخل في هذا المبلغ. يبقى ما هو بعرض سعر، ويُسعَّر بعد تحديد النطاق.",
      noneTitle: (amount) => `بـ${amount}، لا يدخل أي عرض من التسعة`,
      noneIntro: (from, cheapest) => `أدنى سعر بدء هو **${from}** (${cheapest}). وما دونه يبقى مجانياً وبدون حساب.`,
      noneFree: "إن كانت الميزانية محدودة، قل ذلك في الاستمارة: يقرأه الاستوديو قبل المكالمة ويقترح ما يدخل، أو يقول إن لا شيء يدخل.",
      outro: "نصيحة بلا ثمن: التدقيقات ومحرك المحتوى مجانية وبدون حساب، فترى التقرير قبل أن تدفع أي شيء.",
    },
    commande: {
      title: "الطلب: استمارة واحدة، ثلاثون ثانية، بلا حساب",
      intro: "ثلاث خطوات، مكتوبة في صفحة العروض:",
      outro: "الاستمارة تطلب العرض، واسمك، وبريداً أو هاتفاً، وميزانية (اختيارية)، وجملة عن حاجتك.",
    },
    paiement: {
      title: "دفعتان بنسبة 50٪، والضريبة معلنة",
      intro: "لا بطاقة مطلوبة لطلب عرض سعر: الدفع بعد مكالمة التحديد، حين يُكتب المبلغ الدقيق.",
      lines: [
        "**النصف عند الطلب والنصف عند التسليم**: النصف الثاني لا يُستحق إلا عند التسليم.",
        "**دون الضريبة**: تُضاف على الفاتورة، ولا تُدمج في السعر المعلن.",
        "إن لم يُسلَّم النطاق المعلن، يُكمَّل أو لا يُفاتر النصف الثاني.",
      ],
    },
    gratuit: {
      title: "ما هو مجاني وبدون حساب",
      intro: "خمس صفحات تُفتح بلا تسجيل، وقد فتحتُها: صندوق الأدوات، والطرفية، وكتاب الأوامر، والرادار، وتطوير الألعاب.",
      lines: [
        "**صندوق الأدوات والطرفية**: الأوامر تعمل عندك، ولا شيء يصل إلى خادمنا.",
        "**محرّك المحتوى، والنطاق، وجولة الاستوديو**: ثلاث صفحات تُقرأ الآن، بلا حساب.",
        "والعرض أيضاً بلا حساب: استمارة، لا جدار تسجيل.",
      ],
    },
    contact: {
      title: "لا هاتف ولا عنوان في الموقع: الاستمارة هي القناة",
      intro: "الموقع لا ينشر رقماً ولا عنواناً بريدياً، وهذا الشبّاك لا يختلق واحداً. الاستوديو يقول الدار البيضاء، ويجيب في يوم عمل واحد.",
      lines: [
        "القناة: **استمارة صفحة العروض** — العرض، وجملة، وبريد أو هاتف. ثلاثون ثانية، بلا حساب.",
        "تصلك **مرجع** وسعر البدء فوراً، وهي المرجع الذي يُذكر بعدها.",
        "مكالمة التحديد تدوم **خمس عشرة دقيقة**: النطاق، والثمن الدقيق، والعرض المناسب فعلاً.",
      ],
    },
    refunds: {
      title: "الاسترجاع: ما تقوله الصفحة، وما لا تقوله",
      label: "سياسة الاسترجاع",
      intro: "الموقع ينشر سياسة استرجاع، وهذا الشبّاك يقرأها بدل أن يرويها من الذاكرة.",
      lines: [
        "**العمل الذي يفشل يُرجَع تلقائياً**: رموز العمل تعود إلى الرصيد، دون طلب تكتبه.",
        "**حزمة الرموز**: قابلة للاسترجاع خلال أربعة عشر يوماً إن لم تُستعمل؛ وإن استُعمل جزء منها يرجع الجزء غير المستهلك.",
        "**العرض الشهري**: يُلغى في أي وقت، لا يتجدد، ويبقى لك إلى آخر المدة المدفوعة.",
        "المال يرجع عبر **شريك الدفع** (Lemon Squeezy أو Paddle)، إلى وسيلة الدفع الأصلية، في خمسة إلى عشرة أيام عمل.",
        "وما لا تقوله الصفحة: **عدد التعديلات** على عمل يُدفع بالدرهم. لذلك لا يُوعد به هنا — بل هو سؤال للعرض.",
      ],
    },
    fallback: {
      title: "هذا الجواب ليس في الموقع، ولن أختلقه",
      intro: "الشبّاك لا يقرأ إلا العروض التسعة: ثمن، ومدة، وما يدخل، وما لا يدخل، وكيف تطلب. سؤالك خارج ذلك.",
      lines: [
        "للثمن أو المدة، اطلب العرض باسمه: تدقيق، محتوى، موقع، فيديو، هوية، تكوين، حملة، أداة.",
        "لمبلغ دقيق، اكتبه: «عندي 3000 درهم» — الجواب محسوب، لا مُخمَّن.",
        "ولكل ما عدا ذلك، **الاستمارة هي المكان الصحيح**: ثلاثون ثانية، بلا حساب، وجواب في يوم عمل.",
      ],
    },
  },
  model: {
    title: "بلا ذكاء اصطناعي في هذا الجزء، وهذا اختيار",
    text: "النموذج اللغوي يقرأ كل شيء، ويكلف عند كل جملة، ويمكنه أن يختلق ثمناً بثقة تامة. هذا الشبّاك يقرأ تسعة أسطر من الكتالوج ولا يستطيع أن يقول أكثر منها. المساعد الحقيقي — الذي يفهم أي سؤال — يحتاج خادماً ومفتاحاً واشتراكاً: ليس هنا، والصفحة لن تتظاهر بغير ذلك.",
  },
  free: {
    lead: "ثلاثة أبواب فتحتُها بلا حساب، قبل أن أكتب هذه الصفحة:",
    doors: [
      { label: "محرّك المحتوى", href: "/content" },
      { label: "النطاق — ما نفعله، نصفه، ولا نفعله", href: "/perimetre" },
      { label: "جولة الاستوديو، شاشة بشاشة", href: "/inside" },
    ],
    doubt:
      "أما التدقيقان — الأمان وSEO — فمجانيان لكن بعد تسجيل مجاني (7.000 رمز ترحيبي): يفحصان موقعاً بالنيابة عنك، فيحتاجان أن يعرفا لمن. والكتالوج يقول ذلك بهذه الكلمات.",
  },
  pack: {
    label: "الحزمة، مقارنةً بالعرضين منفصلين",
    line: (pack, apart, gap) => `الحزمة تكلف **${pack}**. والموقع والمحتوى منفصلين يكلفان **${apart}**، و**${gap}** الزائدة تشتري تسليمين لا يوجدان في أي منهما: الأغلفة الخمسة والجلسة. وهذا مكتوب على بطاقة العرض، لا مخفي في عرض سعر.`,
  },
  keywords: {
    prix: ["الثمن", "السعر", "الأسعار", "سعر", "بشحال", "شحال", "تكلفة", "درهم", "دراهم", "كم"],
    delai: ["المدة", "المدد", "مدة", "أيام", "يوم", "أسبوع", "أسابيع", "متى", "التسليم", "جاهز"],
    budget: ["الميزانية", "ميزانية", "عندي"],
    commande: ["طلب", "أطلب", "تطلب", "اطلب", "عرض سعر", "استمارة", "مرجع", "شراء", "ابدأ"],
    paiement: ["الدفع", "أدفع", "الضريبة", "فاتورة", "تسبيق", "بطاقة", "نصف", "تقسيط"],
    gratuit: ["مجاني", "مجاناً", "بدون حساب", "جرب", "تجربة", "قبل الدفع"],
    contact: ["الهاتف", "هاتف", "رقم", "البريد", "بريد", "العنوان", "عنوان", "اتصل", "واتساب", "موعد", "تواصل", "أين"],
    refunds: ["استرجاع", "أرجع", "إرجاع", "ضمان", "تعديلات", "إلغاء", "غير راض"],
    fallback: [],
  },
  serviceKeywords: {
    audit: ["تدقيق", "حماية", "الأمان", "سيو", "seo", "ثغرات", "اختراق"],
    content: ["محتوى", "قطع", "منشورات", "نشر", "إنستغرام", "سكريبت", "زوايا"],
    site: ["موقع", "الموقع", "تعريفي", "موقع تعريفي", "استضافة", "نطاق", "صفحات"],
    "site-content": ["حزمة", "العرض الكامل", "الشهر الأول"],
    app: ["أداة", "تطبيق", "واجهة برمجية", "لوحة", "مخصص", "أتمتة"],
    video: ["فيديو", "مونتاج", "تركيب", "فيلم", "تصوير", "ترجمة", "ريلز"],
    identity: ["هوية", "شعار", "علامة", "ألوان", "لوحة ألوان", "غلاف"],
    training: ["تكوين", "تدريب", "تعلم", "ورشة", "درس"],
    campaign: ["حملة", "بريد", "متابعة", "قائمة"],
  },
};

export const GUICHET_COPY: Record<Lang, GuichetCopy> = { fr, en, ar };
