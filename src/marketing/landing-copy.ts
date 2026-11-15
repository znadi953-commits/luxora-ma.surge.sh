import type { Lang } from "@/i18n/lang";

/* The home page's own words, in three languages.
 *
 * One typed table, three complete copies. It exists because the switch was translating the bar and
 * nothing else: a client picked English and got an English ribbon over a French page. Everything a
 * visitor reads on this page now comes from here, is chosen on the server, and arrives in the HTML —
 * so there is no flash and no half-translated screen.
 *
 * The rule for adding a language later: the type below is the checklist. A copy that is missing a
 * sentence does not compile.
 */

type Offer = { name: string; line: string; whoFor: string; days: string; delivery: string[]; proof: string[] };

export type LandingCopy = {
  hero: {
    eyebrow: string;
    titleA: string;
    titleEm: string;
    titleB: string;
    lead: string;
    quote: string;
    prices: string;
    tour: string;
    from: string;
    noLogin: string;
    split: string;
    sheetTitle: string;
    sheetRef: string;
    sheetAsk: string;
    sheetMore: string;
    sheetSeeAll: string;
    /** the wall of screens under the headline: its accessible name and its one-line caption */
    stageAria: string;
    stageNote: string;
    /** the three columns under the wall — the same three the reference layout carries */
    features: { title: string; text: string }[];
  };
  offers: Record<"audit" | "content" | "site", Offer>;
  art: {
    heroAlt: string;
    heroCap: string;
    roomsAlt: string;
    roomsBold: string;
    roomsCap: string;
    agentsAlt: string;
    agentsBold: string;
    agentsCap: string;
    link: string;
  };
  proof: { value: string; label: string; note: string }[];
  proofAria: string;
  delivery: { kicker: string; title: string; lead: string; moreA: string; moreLink: string; moreB: string; ask: string };
  steps: { kicker: string; title: string; items: { n: string; title: string; text: string }[] };
  /** the three doors — "three ways to start, and nothing to pay to see them" */
  starts: {
    kicker: string;
    title: string;
    note: string;
    cards: { n: string; name: string; text: string; cta: string; href: string; cost: string }[];
  };
  try: { kicker: string; title: string; leadA: string; leadB: string; leadC: string; links: { b: string; span: string }[] };
  honest: { kicker: string; title: string; lead: string; items: { title: string; text: string }[] };
  studio: { kicker: string; title: string; lead: string; links: { b: string; span: string }[] };
  catalogue: { kicker: string; title: string; lead: string };
  plans: {
    kicker: string;
    title: string;
    leadA: string;
    leadB: string;
    pack: string;
    /** the one-off pack's own title on its card */
    packName: string;
    /** the small word above the title on each card */
    planKicker: string;
    packKicker: string;
    /** the three lines of each plan, by plan id, said in this language — the catalog's own perks are
     *  written in the studio's working language and must not leak into a French or Arabic card */
    /** the word after the number: "jetons" / "tokens" / "جتون" */
    tokensWord: string;
    planPerks: Record<string, string[]>;
    packPerks: string[];
    tokensOnce: string;
    perMonth: string;
    start: string;
    popular: string;
    choose: string;
    /** the slider's own words: what it is called, and what its controls say */
    region: string;
    prev: string;
    next: string;
    goto: string;
    of: string;
  };
  faq: { kicker: string; title: string; items: { q: string; a: string }[] };
  close: { title: string; lead: string; cta: string; ghost: string };
  priceNote: { from: string };
};

const fr: LandingCopy = {
  hero: {
    eyebrow: "Studio à Casablanca · on répond sous un jour ouvré",
    titleA: "Votre site, votre contenu et vos audits —",
    titleEm: "livrés en jours",
    titleB: ", pas en mois.",
    lead:
      "Neuf offres, un prix de départ affiché, un délai annoncé. Un site vitrine qui passe l'audit, trente pièces de contenu par mois, la sécurité et le SEO notés avec la preuve de chaque constat. Le tout écrit et construit en code — pas de thème acheté, pas de sous-traitance invisible.",
    quote: "Demander un devis",
    prices: "Voir les prix, offre par offre",
    tour: "Visiter le studio, écran par écran",
    from: "À partir de",
    noLogin: "Aucun compte pour demander",
    split: "Deux fois 50 %, hors TVA",
    sheetTitle: "Fiche de livraison",
    sheetRef: "ZN · 2026",
    sheetAsk: "demander →",
    sheetMore: "+ 5 autres offres",
    sheetSeeAll: "voir les 8 →",

    stageAria: "Le studio en marche : douze écrans qui tournent",
    stageNote: "Douze écrans du studio, pris sur cette version. Ils tournent — la page, elle, ne bouge pas.",
    features: [
      {
        title: "Livré en 2 à 9 jours",
        text: "Un audit en 2 jours, un site en 7, un mois de contenu en 3. La date est sur la carte, pas dans un devis.",
      },
      {
        title: "Le prix sur la porte",
        text: "Neuf offres, un prix de départ affiché, la TVA dite et le paiement en deux fois. Aucun « nous consulter ».",
      },
      {
        title: "Le studio tourne ici",
        text: "Le terminal, l'audit et le montage marchent sur ce site, sans compte : la preuve est à un clic du prix.",
      },
    ],
  },
  offers: {
    audit: {
      name: "Audit sécurité + SEO",
      line: "Ce que votre site répond vraiment, noté, avec la preuve ligne par ligne.",
      whoFor: "Un site déjà en ligne, et une question simple : est-ce qu'il est sûr, et est-ce que Google le voit ?",
      days: "2 jours",
      delivery: [
        "TLS, en-têtes, cookies, CORS, fichiers exposés, code tiers — avec la preuve",
        "SEO noté sur 20, et les recherches que les gens tapent",
        "Correctifs classés par gravité, puis une re-scan qui dit ce qui a bougé",
      ],
      proof: ["L'audit, en une ligne", "Lancer le mien"],
    },
    content: {
      name: "Contenu — 30 pièces",
      line: "Une idée, six agents, trente pièces prêtes à publier : angles, scripts, feuilles de tournage, couvertures, légendes, chiffres.",
      whoFor: "Un commerce, un artisan, une marque qui doit publier chaque semaine et n'a pas d'équipe.",
      days: "3 jours",
      delivery: [
        "3 angles et le portrait de la personne à qui on parle",
        "5 scripts, 5 feuilles de tournage, 5 couvertures, 5 légendes, 5 cartes de mesure",
        "Le tout dans un document que vous gardez, prêt à publier",
      ],
      proof: ["Le moteur de contenu"],
    },
    site: {
      name: "Site vitrine",
      line: "Un site en code, rapide, qui passe l'audit — pas un thème acheté.",
      whoFor: "Une activité qui a besoin d'une adresse sérieuse : accueil, services, contact, et un formulaire qui arrive quelque part.",
      days: "7 jours",
      delivery: [
        "5 pages : accueil, services, à propos, contact, mentions",
        "Mobile d'abord, une seule h1 par page, données structurées, sitemap",
        "Formulaire réel qui enregistre les demandes, et l'audit livré avec le site",
      ],
      proof: ["Une page qu'on a construite", "Toutes les pages"],
    },
  },
  art: {
    heroAlt: "Une seule fenêtre : la timeline du montage, le code, la note de sécurité et la conversation",
    heroCap:
      "Une seule fenêtre, quatre métiers : la timeline du montage, l'éditeur de code, la note de sécurité et la conversation — dans le navigateur, sans rien installer.",
    roomsAlt: "Cinq pièces d'un même bâtiment : le cinéma, la parole, le terminal, le bouclier, les mathématiques",
    roomsBold: "Cinq pièces, une adresse.",
    roomsCap:
      "Le montage, le chat, le terminal, la vérification et les maths ne sont plus des sites différents : chaque famille a une page, et chaque outil y a sa section.",
    agentsAlt: "Cinq nœuds reliés, un allumé : l'équipe d'agents au travail",
    agentsBold: "Une équipe, pas un prompt.",
    agentsCap:
      "Planificateur, chercheur, ouvrier, critique, rédacteur : chaque nœud est enregistré, chaque étape est visible, et la dépense attend votre accord.",
    link: "Les douze pages, expliquées une par une, avec les captures →",
  },
  proof: [
    { value: "8", label: "offres", note: "prix de départ sur chacune" },
    { value: "2–9", label: "jours", note: "du devis à la livraison" },
    { value: "30", label: "pièces", note: "par idée, dans le pack contenu" },
    { value: "100 %", label: "notre code", note: "hébergé gratuitement, à nous" },
  ],
  proofAria: "Les chiffres",
  delivery: {
    kicker: "Ce qu'on livre",
    title: "Trois façons de commencer — et rien d'autre à payer pour les voir.",
    lead:
      "Le prix est sur la carte, le délai aussi, et chaque carte renvoie à la page du studio qui prouve qu'on sait le faire : l'audit sur votre propre site, le moteur de contenu qui écrit trente pièces en trente secondes.",
    moreA: "Les cinq autres — pack site + contenu, outil sur mesure, vidéo, identité, formation — sont sur",
    moreLink: "la page des offres",
    moreB: ", avec le même niveau de détail : ce qui est dedans, ce qui n'y est pas, et le prix.",
    ask: "demander",
  },
  starts: {
    kicker: "trois portes · aucune à payer pour regarder",
    title: "Trois façons de commencer — et rien à payer pour les voir.",
    note: "Le studio se visite, s'essaie et se chiffre avant qu'un dirham ne sorte. Les trois portes ouvrent sur ce qui tourne déjà sur cette page : aucune n'est une maquette, aucune ne demande de carte.",
    cards: [
      {
        n: "01",
        name: "Essayer, tout de suite",
        text: "Le terminal, l'audit de votre propre site, le montage vidéo : ici, sans compte. Trois réponses sont offertes, et rien ne part chez nous — les fichiers restent dans votre navigateur.",
        cta: "Ouvrir le terminal",
        href: "/terminal",
        cost: "0 MAD · sans compte",
      },
      {
        n: "02",
        name: "Visiter, écran par écran",
        text: "Douze écrans expliqués un par un : ce que chacun fait, ce qu'il coûte, et la ligne où il s'arrête. Les captures sont celles de cette version, pas des images générées.",
        cta: "Voir la visite",
        href: "/inside",
        cost: "0 MAD · sans compte",
      },
      {
        n: "03",
        name: "Commander, ou demander un prix",
        text: "Une offre, une phrase sur votre besoin, un moyen de vous répondre. Le prix de départ est affiché et la réponse arrive sous un jour ouvré — la moitié à la commande, la moitié à la livraison.",
        cta: "Demander un devis",
        href: "/services#demande",
        cost: "à partir de 900 MAD",
      },
    ],
  },
  steps: {
    kicker: "Comment ça se passe",
    title: "Trois étapes, aucune surprise.",
    items: [
      {
        n: "01",
        title: "Vous demandez",
        text: "L'offre, une phrase sur votre besoin, un moyen de vous répondre. Trente secondes, sans compte, sans carte. Vous recevez une référence — c'est elle qu'on cite ensuite.",
      },
      {
        n: "02",
        title: "On rappelle sous un jour ouvré",
        text: "Quinze minutes pour cadrer : ce qui est dans le périmètre, ce qui n'y est pas, et le prix exact. Si une autre offre correspond mieux, on vous le dit.",
      },
      {
        n: "03",
        title: "On livre, preuves comprises",
        text: "Le site avec ses deux rapports notés, le contenu dans un document, l'audit avec ses correctifs. La moitié à la commande, la moitié à la livraison.",
      },
    ],
  },
  try: {
    kicker: "Essayez avant de demander",
    title: "Le studio tourne ici, sur cette page.",
    leadA: "Tapez",
    leadB: "pour voir les 249 choses qu'il sait faire,",
    leadC:
      "pour noter votre propre site — sécurité, en-têtes, cookies, fichiers exposés — ou posez une question. C'est le vrai terminal, pas une capture, et ça passe sans compte.",
    links: [
      { b: "Le moteur de contenu", span: "une idée → six agents → trente pièces, en direct" },
      { b: "L'équipe d'agents", span: "un graphe d'agents avec checkpoints, pas un seul prompt" },
      { b: "Le diagramme", span: "n'importe quel site, dessiné en couches" },
    ],
  },
  honest: {
    kicker: "Ce qu'on ne vend pas",
    title: "Autant le dire avant la facture.",
    lead: "Trois choses qu'un studio pressé facturerait quand même. Elles sont écrites ici, et sur chaque carte concernée.",
    items: [
      {
        title: "Un rendu vidéo fait chez nous",
        text: "Notre serveur n'a pas de GPU. On vend la feuille de tournage, les sous-titres minutés et les réglages d'export — le montage se fait chez vous, avec la commande qu'on vous donne.",
      },
      {
        title: "Des chiffres inventés",
        text: "Si un livrable a besoin d'une donnée qu'on n'a pas, il y a [number needed] dans le texte. C'est vous qui la fournissez : un rapport qui invente un pourcentage est un rapport qui vous fait perdre de l'argent.",
      },
      {
        title: "Une publication automatique",
        text: "On écrit les trente pièces ; c'est vous qui publiez. On ne prend pas la main sur vos comptes, et on ne vend pas de listes d'e-mails : les contacts viennent de sources publiques.",
      },
    ],
  },
  studio: {
    kicker: "Le studio derrière",
    title: "Ce qui fait la différence n'est pas une promesse, c'est du code qui tourne.",
    lead:
      "Tout ce qui suit est libre, sans compte, et les compteurs sont lus dans le code qui tourne — pas écrits à la main. C'est là que vous vérifiez comment on travaille avant de nous confier quoi que ce soit.",
    links: [
      { b: "Le moteur de contenu", span: "une idée → six agents → trente pièces, en direct" },
      { b: "Le terminal", span: "249 choses du studio, une ligne : ls, find, audit, services" },
      { b: "Le diagramme", span: "n'importe quel site, dessiné en couches" },
    ],
  },
  catalogue: {
    kicker: "Le catalogue",
    title: "Tout le studio, par groupe",
    lead:
      "Les mêmes portes que dans le menu, réunies ici : ce qu'on fait, les outils qui font le travail, ce qui sert à trouver des clients, et ce qui sert à apprendre.",
  },
  plans: {
    kicker: "Ou faites-le vous-même",
    title: "Le studio est aussi un abonnement, si vous préférez la main à la pâte.",
    leadA: "Les mêmes outils, sans commande :",
    leadB:
      "jetons offerts à l'inscription, puis un pack ou un plan. C'est un autre produit, et il ne remplace pas les offres ci-dessus — il les rend inutiles si vous avez le temps.",
    region: "les prix du studio, une carte à la fois",
    prev: "Prix précédent",
    next: "Prix suivant",
    goto: "Voir",
    of: "sur",
    pack: "Pack unique",
    packName: "Pack de jetons",
    planKicker: "abonnement",
    tokensWord: "jetons",
    packKicker: "en une fois",
    planPerks: {
      starter: ["15 000 jetons chaque mois", "Tous les outils : agents, chat, images, vidéo, sites", "Publier des sites"],
      pro: ["40 000 jetons chaque mois", "Tout ce que contient Starter", "Le bon choix pour un créateur ou une boutique"],
      business: ["120 000 jetons chaque mois", "Tout ce que contient Pro", "Pour les agences et les équipes"],
    },
    packPerks: ["Payé une seule fois", "Le crédit n'expire pas", "Utilisable sur tous les outils"],
    tokensOnce: "jetons · sans expiration",
    perMonth: "/mois",
    start: "Commencer",
    popular: "Le plus pris",
    choose: "Choisir",
  },
  faq: {
    kicker: "Questions",
    title: "Les six questions qu'on nous pose avant de signer.",
    items: [
      {
        q: "Combien ça coûte, exactement ?",
        a: "Chaque carte de la page servicios affiche un prix de départ en dirhams et un délai. Le montant exact se confirme en quinze minutes d'appel, jamais après coup. Les prix sont hors TVA (20 %), et le paiement se fait en deux fois : la moitié à la commande, la moitié à la livraison.",
      },
      {
        q: "Pourquoi demander un devis plutôt que payer en ligne ?",
        a: "Parce qu'un site ou un mois de contenu dépend de ce que vous avez déjà. Le formulaire prend trente secondes, il ne demande ni compte ni carte, et il enregistre votre demande avec une référence. Le paiement, lui, se fait après l'appel de cadrage — vous savez ce que vous payez avant de payer.",
      },
      {
        q: "Qu'est-ce qui est vraiment livré pour un site à 4 900 MAD ?",
        a: "Cinq pages en code (accueil, services, à propos, contact, mentions), mobile d'abord, une seule h1 par page, données structurées, sitemap, un formulaire qui enregistre réellement les demandes, l'hébergement gratuit configuré, le domaine branché, et les deux audits — sécurité et SEO — livrés avec le site.",
      },
      {
        q: "Est-ce que je peux voir avant de payer ?",
        a: "Oui. L'audit sécurité, l'audit SEO, le moteur de contenu et le diagramme sont libres et sans compte. Lancez un audit sur votre propre site : vous verrez exactement ce que le rapport payant contient, avec vos propres constats.",
      },
      {
        q: "La vidéo est-elle comprise dans le pack contenu ?",
        a: "Non, et c'est écrit sur la carte. Le pack contenu écrit les scripts et les feuilles de tournage (plans, sous-titres minutés, musique, montage, export). Le tournage et le rendu ne se font pas sur notre serveur : il n'a pas de GPU. Vous montez avec la feuille, ou on vous donne la commande pour votre machine.",
      },
      {
        q: "Et si le résultat ne me plaît pas ?",
        a: "Chaque offre a une passe de corrections incluse, et le prix est en deux fois : la seconde moitié n'est due qu'à la livraison. Si le périmètre annoncé n'est pas livré, on le complète ou on ne facture pas la seconde moitié.",
      },
    ],
  },
  close: {
    title: "Dites-nous ce qu'il vous faut. On répond sous un jour ouvré.",
    lead: "Trente secondes, sans compte : l'offre, une phrase sur votre besoin, un moyen de vous joindre. Vous recevez une référence et le prix de départ tout de suite.",
    cta: "Demander un devis",
    ghost: "Les 9 offres",
  },
  priceNote: { from: "à partir de" },
};

const en: LandingCopy = {
  hero: {
    eyebrow: "Studio in Casablanca · we answer within one working day",
    titleA: "Your site, your content and your audits —",
    titleEm: "delivered in days",
    titleB: ", not in months.",
    lead:
      "Nine offers, a starting price on each, a delivery date announced. A site that passes the audit, thirty pieces of content a month, security and SEO scored with the evidence behind every finding. All of it written and built in code — no bought theme, no invisible subcontracting.",
    quote: "Get a quote",
    prices: "See every price, offer by offer",
    tour: "Tour the studio, screen by screen",
    from: "From",
    noLogin: "No account needed to ask",
    split: "Two instalments of 50 %, VAT excluded",
    sheetTitle: "Delivery sheet",
    sheetRef: "ZN · 2026",
    sheetAsk: "ask →",
    sheetMore: "+ 5 more offers",
    sheetSeeAll: "see all 8 →",

    stageAria: "The studio, running: twelve screens turning",
    stageNote: "Twelve screens of the studio, taken from this build. They turn — the page itself does not move.",
    features: [
      {
        title: "Delivered in 2 to 9 days",
        text: "An audit in 2 days, a site in 7, a month of content in 3. The date is on the card, not in a quote.",
      },
      {
        title: "The price on the door",
        text: "Nine offers, a starting price shown, VAT stated and payment in two instalments. No “contact us”.",
      },
      {
        title: "The studio runs here",
        text: "The terminal, the audit and the editor work on this site, with no account: the proof is one click from the price.",
      },
    ],
  },
  offers: {
    audit: {
      name: "Security + SEO audit",
      line: "What your site really answers, scored, with the evidence line by line.",
      whoFor: "A site already online, and a simple question: is it safe, and does Google see it?",
      days: "2 days",
      delivery: [
        "TLS, headers, cookies, CORS, exposed files, third-party code — with the evidence",
        "SEO scored out of 20, and the searches people actually type",
        "Fixes ranked by severity, then a re-scan that says what moved",
      ],
      proof: ["The audit, in one line", "Run mine"],
    },
    content: {
      name: "Content — 30 pieces",
      line: "One idea, six agents, thirty pieces ready to publish: angles, scripts, shot sheets, covers, captions, numbers.",
      whoFor: "A shop, a craftsman, a brand that has to publish every week and has no team.",
      days: "3 days",
      delivery: [
        "3 angles and the portrait of the person you are talking to",
        "5 scripts, 5 shot sheets, 5 covers, 5 captions, 5 scorecards",
        "All of it in a document you keep, ready to publish",
      ],
      proof: ["The content engine"],
    },
    site: {
      name: "Marketing site",
      line: "A site in code, fast, that passes the audit — not a bought theme.",
      whoFor: "A business that needs a serious address: home, services, contact, and a form that arrives somewhere.",
      days: "7 days",
      delivery: [
        "5 pages: home, services, about, contact, legal",
        "Mobile first, one h1 per page, structured data, sitemap",
        "A real form that stores the requests, and the audit delivered with the site",
      ],
      proof: ["A page we built", "Every page"],
    },
  },
  art: {
    heroAlt: "One window: the edit timeline, the code, the security score and the conversation",
    heroCap:
      "One window, four trades: the edit timeline, the code editor, the security score and the conversation — in the browser, nothing to install.",
    roomsAlt: "Five rooms of one building: cinema, voice, terminal, shield, mathematics",
    roomsBold: "Five rooms, one address.",
    roomsCap:
      "Editing, chat, terminal, verification and maths are no longer different sites: each family has a page, and each tool has its section in it.",
    agentsAlt: "Five nodes wired together, one lit: the agent team at work",
    agentsBold: "A team, not a prompt.",
    agentsCap:
      "Planner, researcher, worker, critic, writer: every node is checkpointed, every step is visible, and spending waits for your approval.",
    link: "The twelve pages, explained one by one, with the screenshots →",
  },
  proof: [
    { value: "8", label: "offers", note: "a starting price on each" },
    { value: "2–9", label: "days", note: "from quote to delivery" },
    { value: "30", label: "pieces", note: "per idea, in the content pack" },
    { value: "100 %", label: "our code", note: "hosted free, ours" },
  ],
  proofAria: "The numbers",
  delivery: {
    kicker: "What you get",
    title: "Three ways to start — and nothing else to pay to see them.",
    lead:
      "The price is on the card, so is the delay, and every card links to the studio page that proves we can do it: the audit on your own site, the content engine that writes thirty pieces in thirty seconds.",
    moreA: "The other five — site + content pack, custom tool, video, identity, training — are on",
    moreLink: "the offers page",
    moreB: ", with the same level of detail: what is in, what is out, and the price.",
    ask: "ask",
  },
  starts: {
    kicker: "three doors · none of them costs anything to look at",
    title: "Three ways to start — and nothing else to pay to see them.",
    note: "The studio can be visited, tried and priced before a single dirham leaves. All three doors open on what already runs on this page: none is a mock-up, none asks for a card.",
    cards: [
      {
        n: "01",
        name: "Try it, right now",
        text: "The terminal, an audit of your own site, the video editor: here, with no account. Three answers are on the house, and nothing leaves your browser — the files stay in the tab.",
        cta: "Open the terminal",
        href: "/terminal",
        cost: "0 MAD · no account",
      },
      {
        n: "02",
        name: "Take the tour, screen by screen",
        text: "Twelve screens explained one at a time: what each does, what it costs, and the line where it stops. The captures are of this build, not generated pictures.",
        cta: "See the tour",
        href: "/inside",
        cost: "0 MAD · no account",
      },
      {
        n: "03",
        name: "Order, or ask for a price",
        text: "One offer, one sentence about your need, one way to answer you. The starting price is shown and the answer comes within a working day — half at the order, half at delivery.",
        cta: "Get a quote",
        href: "/services#demande",
        cost: "from 900 MAD",
      },
    ],
  },
  steps: {
    kicker: "How it goes",
    title: "Three steps, no surprises.",
    items: [
      {
        n: "01",
        title: "You ask",
        text: "The offer, one sentence about your need, a way to answer you. Thirty seconds, no account, no card. You get a reference — that is what we quote afterwards.",
      },
      {
        n: "02",
        title: "We call back within one working day",
        text: "Fifteen minutes to frame it: what is in scope, what is not, and the exact price. If another offer fits better, we say so.",
      },
      {
        n: "03",
        title: "We deliver, evidence included",
        text: "The site with its two scored reports, the content in a document, the audit with its fixes. Half at the order, half at delivery.",
      },
    ],
  },
  try: {
    kicker: "Try before you ask",
    title: "The studio runs here, on this page.",
    leadA: "Type",
    leadB: "to see the 249 things it can do,",
    leadC:
      "to score your own site — security, headers, cookies, exposed files — or just ask a question. It is the real terminal, not a screenshot, and it works without an account.",
    links: [
      { b: "The content engine", span: "one idea → six agents → thirty pieces, live" },
      { b: "The agent team", span: "a graph of agents with checkpoints, not one prompt" },
      { b: "The diagram", span: "any site, drawn in layers" },
    ],
  },
  honest: {
    kicker: "What we do not sell",
    title: "Better said before the invoice.",
    lead: "Three things a rushed studio would bill you for anyway. They are written here, and on every card concerned.",
    items: [
      {
        title: "A video render made here",
        text: "Our server has no GPU. We sell the shot sheet, the timed subtitles and the export settings — the edit happens on your machine, with the command we give you.",
      },
      {
        title: "Invented numbers",
        text: "If a deliverable needs a figure we do not have, there is [number needed] in the text. You supply it: a report that invents a percentage is a report that costs you money.",
      },
      {
        title: "Automatic publishing",
        text: "We write the thirty pieces; you publish them. We do not take over your accounts, and we do not sell e-mail lists: contacts come from public sources.",
      },
    ],
  },
  studio: {
    kicker: "The studio behind it",
    title: "The difference is not a promise, it is code that runs.",
    lead:
      "Everything below is free, needs no account, and the counters are read from the code that runs — not typed by hand. That is where you check how we work before trusting us with anything.",
    links: [
      { b: "The content engine", span: "one idea → six agents → thirty pieces, live" },
      { b: "The terminal", span: "249 things the studio knows, one line: ls, find, audit, services" },
      { b: "The diagram", span: "any site, drawn in layers" },
    ],
  },
  catalogue: {
    kicker: "The catalogue",
    title: "The whole studio, by group",
    lead:
      "The same doors as the menu, gathered here: what we do, the tools that do the work, what finds clients, and what teaches.",
  },
  plans: {
    kicker: "Or do it yourself",
    title: "The studio is also a subscription, if you prefer your own hands.",
    leadA: "The same tools, without an order:",
    leadB:
      "tokens free at sign-up, then a pack or a plan. It is another product, and it does not replace the offers above — it makes them unnecessary if you have the time.",
    region: "the studio's prices, one card at a time",
    prev: "Previous price",
    next: "Next price",
    goto: "Show",
    of: "of",
    pack: "One-off pack",
    packName: "Token pack",
    planKicker: "subscription",
    tokensWord: "tokens",
    packKicker: "one-off",
    planPerks: {
      starter: ["15,000 tokens every month", "Every tool: agents, chat, images, video, sites", "Publish websites"],
      pro: ["40,000 tokens every month", "Everything in Starter", "Best for a creator or a small shop"],
      business: ["120,000 tokens every month", "Everything in Pro", "For agencies and teams"],
    },
    packPerks: ["Paid once", "The credit never expires", "Works on every tool"],
    tokensOnce: "tokens · never expire",
    perMonth: "/month",
    start: "Start",
    popular: "Most taken",
    choose: "Choose",
  },
  faq: {
    kicker: "Questions",
    title: "The six questions we get before anyone signs.",
    items: [
      {
        q: "How much does it cost, exactly?",
        a: "Every card on the offers page shows a starting price in dirhams and a delay. The exact amount is confirmed in a fifteen-minute call, never afterwards. Prices exclude VAT (20 %), and payment is in two halves: half at the order, half at delivery.",
      },
      {
        q: "Why ask for a quote instead of paying online?",
        a: "Because a site or a month of content depends on what you already have. The form takes thirty seconds, asks for no account and no card, and stores your request with a reference. Payment happens after the framing call — you know what you pay before you pay.",
      },
      {
        q: "What is really delivered for a 4,900 MAD site?",
        a: "Five pages in code (home, services, about, contact, legal), mobile first, one h1 per page, structured data, a sitemap, a form that really stores requests, free hosting configured, the domain connected, and both audits — security and SEO — delivered with the site.",
      },
      {
        q: "Can I see it before I pay?",
        a: "Yes. The security audit, the SEO audit, the content engine and the diagram are free and need no account. Run an audit on your own site: you will see exactly what the paid report contains, with your own findings.",
      },
      {
        q: "Is video included in the content pack?",
        a: "No, and it says so on the card. The content pack writes the scripts and the shot sheets (shots, timed subtitles, music, edit, export). Filming and rendering do not happen on our server: it has no GPU. You edit with the sheet, or we give you the command for your machine.",
      },
      {
        q: "And if I do not like the result?",
        a: "Every offer includes a correction pass, and the price is in two halves: the second is due only at delivery. If the announced scope is not delivered, we complete it or we do not invoice the second half.",
      },
    ],
  },
  close: {
    title: "Tell us what you need. We answer within one working day.",
    lead: "Thirty seconds, no account: the offer, one sentence about your need, a way to reach you. You get a reference and the starting price right away.",
    cta: "Get a quote",
    ghost: "The 8 offers",
  },
  priceNote: { from: "from" },
};

const ar: LandingCopy = {
  hero: {
    eyebrow: "استوديو في الدار البيضاء · نجيب في يوم عمل واحد",
    titleA: "موقعك، محتواك، وتدقيقاتك —",
    titleEm: "تُسلَّم في أيام",
    titleB: "، لا في شهور.",
    lead:
      "تسع عروض، سعر بداية مكتوب على كل واحد، ومدة تسليم معلنة. موقع ينجح في التدقيق، وثلاثون قطعة محتوى في الشهر، والأمان والسيو مُقيَّمان مع دليل كل ملاحظة. كل شيء مكتوب ومبني بالكود — لا قالب مشترى ولا عمل خفي.",
    quote: "اطلب عرض سعر",
    prices: "شاهد الأسعار، عرضاً بعرض",
    tour: "جولة في الاستوديو، شاشة بشاشة",
    from: "بدءاً من",
    noLogin: "لا حساب لطلب العرض",
    split: "دفعتان، نصف المبلغ في الطلب ونصفه في التسليم، دون الضريبة",
    sheetTitle: "ورقة التسليم",
    sheetRef: "ZN · 2026",
    sheetAsk: "اطلب ←",
    sheetMore: "+ 5 عروض أخرى",
    sheetSeeAll: "شاهد التسعة ←",

    stageAria: "الاستوديو يعمل: اثنتا عشرة شاشة تدور",
    stageNote: "اثنتا عشرة شاشة من الاستوديو، مأخوذة من هذه النسخة. هي التي تدور — لا الصفحة.",
    features: [
      {
        title: "يُسلَّم في 2 إلى 9 أيام",
        text: "تدقيق في يومين، موقع في 7، شهر محتوى في 3. التاريخ على البطاقة، لا في عرض سعر.",
      },
      {
        title: "السعر على الباب",
        text: "تسعة عروض، سعر بداية معلن، الضريبة مقولة، والدفع على قسطين. ولا «اتصل بنا».",
      },
      {
        title: "الاستوديو يعمل هنا",
        text: "الطرفية والتدقيق والمونتاج تعمل على هذا الموقع، بلا حساب: الدليل على بعد نقرة من السعر.",
      },
    ],
  },
  offers: {
    audit: {
      name: "تدقيق الأمان + السيو",
      line: "ما يجيب به موقعك فعلاً، مُقيَّماً، مع الدليل سطراً بسطر.",
      whoFor: "موقع يعمل بالفعل، وسؤال بسيط: هل هو آمن، وهل يراه جوجل؟",
      days: "يومان",
      delivery: [
        "TLS والترويسات والكوكيز وCORS والملفات المكشوفة وكود الطرف الثالث — مع الدليل",
        "السيو مُقيَّم من 20، والبحثات التي يكتبها الناس",
        "إصلاحات مرتَّبة حسب الخطورة، ثم إعادة فحص تقول ما تغيّر",
      ],
      proof: ["التدقيق في سطر", "شغّل تدقيقي"],
    },
    content: {
      name: "المحتوى — 30 قطعة",
      line: "فكرة واحدة، ستة وكلاء، ثلاثون قطعة جاهزة للنشر: زوايا، سكربتات، أوراق تصوير، أغلفة، تعاليق، أرقام.",
      whoFor: "متجر أو صانع أو علامة يجب أن تنشر كل أسبوع ولا تملك فريقاً.",
      days: "3 أيام",
      delivery: [
        "3 زوايا وشخصية الشخص الذي تخاطبه",
        "5 سكربتات، 5 أوراق تصوير، 5 أغلفة، 5 تعاليق، 5 بطاقات قياس",
        "كل ذلك في مستند تحتفظ به، جاهز للنشر",
      ],
      proof: ["محرّك المحتوى"],
    },
    site: {
      name: "موقع تعريفي",
      line: "موقع بالكود، سريع، ينجح في التدقيق — لا قالب مشترى.",
      whoFor: "نشاط يحتاج عنواناً جدياً: رئيسية، خدمات، اتصال، واستمارة تصل إلى مكان.",
      days: "7 أيام",
      delivery: [
        "5 صفحات: الرئيسية، الخدمات، من نحن، الاتصال، الشروط",
        "الهاتف أولاً، عنوان h1 واحد في كل صفحة، بيانات منظَّمة، خريطة موقع",
        "استمارة حقيقية تحفظ الطلبات، والتدقيق يُسلَّم مع الموقع",
      ],
      proof: ["صفحة بنيناها", "كل الصفحات"],
    },
  },
  art: {
    heroAlt: "نافذة واحدة: خط زمن المونتاج، الكود، درجة الأمان، والمحادثة",
    heroCap: "نافذة واحدة، أربع مهن: خط زمن المونتاج، محرر الكود، درجة الأمان والمحادثة — في المتصفح، دون تثبيت شيء.",
    roomsAlt: "خمس غرف في بناء واحد: السينما، الصوت، الطرفية، الدرع، الرياضيات",
    roomsBold: "خمس غرف، عنوان واحد.",
    roomsCap: "المونتاج والمحادثة والطرفية والتحقق والرياضيات لم تبقَ مواقع مختلفة: لكل عائلة صفحة، ولكل أداة قسمها فيها.",
    agentsAlt: "خمس عُقد متصلة، واحدة مضاءة: فريق الوكلاء في العمل",
    agentsBold: "فريق، لا توجيه واحد.",
    agentsCap: "مخطِّط، باحث، عامل، ناقد، كاتب: كل عقدة محفوظة، وكل خطوة مرئية، والإنفاق ينتظر موافقتك.",
    link: "الصفحات الاثنتا عشرة، مشروحة واحدة واحدة، مع الصور ←",
  },
  proof: [
    { value: "8", label: "عروض", note: "سعر بداية على كل واحد" },
    { value: "2–9", label: "أيام", note: "من العرض إلى التسليم" },
    { value: "30", label: "قطعة", note: "لكل فكرة، في رزمة المحتوى" },
    { value: "100٪", label: "كودنا", note: "استضافة مجانية، ملكنا" },
  ],
  proofAria: "الأرقام",
  delivery: {
    kicker: "ما نُسلِّمه",
    title: "ثلاث طرق للبدء — ولا شيء آخر تدفعه لتراها.",
    lead:
      "السعر على البطاقة، والمدة كذلك، وكل بطاقة تُرجعك إلى صفحة الاستوديو التي تثبت أننا نعرف كيف: التدقيق على موقعك أنت، ومحرّك المحتوى الذي يكتب ثلاثين قطعة في ثلاثين ثانية.",
    moreA: "الخمسة الأخرى — رزمة موقع + محتوى، أداة حسب الطلب، فيديو، هوية، تكوين — موجودة في",
    moreLink: "صفحة العروض",
    moreB: "، بنفس مستوى التفصيل: ما فيها، وما ليس فيها، والسعر.",
    ask: "اطلب",
  },
  starts: {
    kicker: "ثلاثة أبواب · ولا واحد منها يُدفع للنظر إليه",
    title: "ثلاث طرق للبدء — ولا شيء آخر تدفعه لتراها.",
    note: "الاستوديو يُزار ويُجرَّب ويُقدَّر قبل أن يخرج درهم واحد. الأبواب الثلاثة تفتح على ما يعمل أصلاً في هذه الصفحة: لا واحد منها تصميم، ولا واحد يطلب بطاقة.",
    cards: [
      {
        n: "01",
        name: "جرّبه الآن",
        text: "الطرفية، وتدقيق موقعك أنت، ومونتاج الفيديو: هنا، بلا حساب. ثلاثة أجوبة على حسابنا، ولا شيء يخرج من متصفحك — الملفات تبقى في التبويب.",
        cta: "افتح الطرفية",
        href: "/terminal",
        cost: "0 درهم · بلا حساب",
      },
      {
        n: "02",
        name: "زُر الاستوديو، شاشة بشاشة",
        text: "اثنتا عشرة شاشة مشروحة واحدة واحدة: ما تفعله كل واحدة، وبكم، والخط الذي تتوقف عنده. الصور من هذه النسخة، لا صور مولَّدة.",
        cta: "شاهد الجولة",
        href: "/inside",
        cost: "0 درهم · بلا حساب",
      },
      {
        n: "03",
        name: "اطلب، أو اسأل عن السعر",
        text: "عرض واحد، وجملة عن حاجتك، ووسيلة للجواب. سعر البداية معلن، والجواب يصل في يوم عمل — نصف المبلغ في الطلب ونصفه في التسليم.",
        cta: "اطلب عرض سعر",
        href: "/services#demande",
        cost: "ابتداءً من 900 درهم",
      },
    ],
  },
  steps: {
    kicker: "كيف يجري الأمر",
    title: "ثلاث خطوات، بلا مفاجآت.",
    items: [
      {
        n: "01",
        title: "أنت تطلب",
        text: "العرض، جملة عن حاجتك، ووسيلة للجواب. ثلاثون ثانية، بلا حساب وبلا بطاقة. تستلم مرجعاً — وهو ما نذكره بعد ذلك.",
      },
      {
        n: "02",
        title: "نتصل في يوم عمل واحد",
        text: "خمس عشرة دقيقة لتحديد الإطار: ما يدخل في النطاق، وما لا يدخل، والسعر الدقيق. إن كان عرض آخر أنسب، نقولها لك.",
      },
      {
        n: "03",
        title: "نسلّم، بالأدلة",
        text: "الموقع مع تقريريه المُقيَّمين، المحتوى في مستند، والتدقيق مع إصلاحاته. النصف عند الطلب والنصف عند التسليم.",
      },
    ],
  },
  try: {
    kicker: "جرّب قبل أن تطلب",
    title: "الاستوديو يعمل هنا، في هذه الصفحة.",
    leadA: "اكتب",
    leadB: "لترى الأشياء الـ249 التي يعرفها،",
    leadC:
      "لتقييم موقعك أنت — الأمان، الترويسات، الكوكيز، الملفات المكشوفة — أو اطرح سؤالاً. هذه الطرفية الحقيقية، لا صورة، وتعمل بلا حساب.",
    links: [
      { b: "محرّك المحتوى", span: "فكرة ← ستة وكلاء ← ثلاثون قطعة، مباشرة" },
      { b: "فريق الوكلاء", span: "رسم للوكلاء بنقاط حفظ، لا توجيه واحد" },
      { b: "الدياغرام", span: "أي موقع، مرسوم طبقاتٍ" },
    ],
  },
  honest: {
    kicker: "ما لا نبيعه",
    title: "أفضل قولها قبل الفاتورة.",
    lead: "ثلاثة أشياء كان استوديو مستعجل سيفوترها عليك رغم ذلك. مكتوبة هنا، وعلى كل بطاقة معنية.",
    items: [
      {
        title: "تصدير فيديو عندنا",
        text: "خادمنا بلا GPU. نبيع ورقة التصوير والترجمة الموقوتة وإعدادات التصدير — المونتاج يتم عندك، بالأمر الذي نعطيك.",
      },
      {
        title: "أرقام مخترعة",
        text: "إذا احتاج تسليم رقمًا لا نملكه، يوجد [number needed] في النص. أنت من يوفره: تقرير يختلق نسبة هو تقرير يخسّرك المال.",
      },
      {
        title: "نشر تلقائي",
        text: "نكتب الثلاثين قطعة؛ أنت تنشرها. لا نأخذ حسابك، ولا نبيع قوائم بريد: جهات الاتصال من مصادر عمومية.",
      },
    ],
  },
  studio: {
    kicker: "الاستوديو من الداخل",
    title: "الفرق ليس وعداً، بل كود يعمل.",
    lead:
      "كل ما يلي مجاني وبلا حساب، والعدادات تُقرأ من الكود الذي يعمل — لا مكتوبة بيد. هناك تتحقق من طريقة عملنا قبل أن تأتمننا على أي شيء.",
    links: [
      { b: "محرّك المحتوى", span: "فكرة ← ستة وكلاء ← ثلاثون قطعة، مباشرة" },
      { b: "الطرفية", span: "249 شيئاً في الاستوديو، بسطر واحد: ls, find, audit, services" },
      { b: "الدياغرام", span: "أي موقع، مرسوم طبقاتٍ" },
    ],
  },
  catalogue: {
    kicker: "الفهرس",
    title: "الاستوديو كله، مجموعاتٍ",
    lead: "نفس الأبواب التي في القائمة، مجموعة هنا: ما نفعله، الأدوات التي تُنجز، ما يجلب زبناء، وما يُعلِّم.",
  },
  plans: {
    kicker: "أو افعلها بنفسك",
    title: "الاستوديو أيضاً اشتراك، إن كنت تفضّل يدك.",
    leadA: "نفس الأدوات، بلا طلب:",
    leadB: "جتون مجاناً عند التسجيل، ثم رزمة أو خطة. هذا منتج آخر، ولا يُغني عن العروض فوق — بل يجعلها غير لازمة إن كان عندك وقت.",
    region: "أسعار الاستوديو، بطاقة واحدة في كل مرة",
    prev: "السعر السابق",
    next: "السعر التالي",
    goto: "اعرض",
    of: "من",
    pack: "رزمة واحدة",
    packName: "رزمة جتون",
    planKicker: "اشتراك",
    tokensWord: "جتون",
    packKicker: "دفعة واحدة",
    planPerks: {
      starter: ["15.000 جتون كل شهر", "كل الأدوات: وكلاء، محادثة، صور، فيديو، مواقع", "نشر المواقع"],
      pro: ["40.000 جتون كل شهر", "كل ما في Starter", "الأنسب لصانع أو متجر صغير"],
      business: ["120.000 جتون كل شهر", "كل ما في Pro", "للوكالات والفرق"],
    },
    packPerks: ["تُدفع مرة واحدة", "الرصيد لا ينتهي", "تعمل على كل الأدوات"],
    tokensOnce: "جتون · دون انتهاء",
    perMonth: "/شهر",
    start: "ابدأ",
    popular: "الأكثر طلباً",
    choose: "اختر",
  },
  faq: {
    kicker: "أسئلة",
    title: "الأسئلة الستة التي تُطرح علينا قبل التوقيع.",
    items: [
      {
        q: "كم يكلّف، بالتحديد؟",
        a: "كل بطاقة في صفحة العروض تُظهر سعر بداية بالدرهم ومدة. المبلغ الدقيق يُؤكَّد في مكالمة من خمس عشرة دقيقة، ولا يُضاف بعد ذلك. الأسعار دون الضريبة (20٪)، والدفع على دفعتين: النصف عند الطلب والنصف عند التسليم.",
      },
      {
        q: "لماذا أطلب عرضاً بدل الدفع على الإنترنت؟",
        a: "لأن موقعاً أو شهر محتوى يعتمد على ما تملكه أصلاً. الاستمارة تأخذ ثلاثين ثانية، ولا تطلب حساباً ولا بطاقة، وتحفظ طلبك بمرجع. الدفع بعد مكالمة التأطير — تعرف ما تدفعه قبل أن تدفع.",
      },
      {
        q: "ما يُسلَّم فعلاً مقابل موقع بـ 4.900 درهم؟",
        a: "خمس صفحات بالكود (الرئيسية، الخدمات، من نحن، الاتصال، الشروط)، الهاتف أولاً، عنوان h1 واحد لكل صفحة، بيانات منظَّمة، خريطة موقع، استمارة تحفظ الطلبات فعلاً، الاستضافة المجانية مضبوطة، النطاق موصول، والتدقيقان — الأمان والسيو — يُسلَّمان مع الموقع.",
      },
      {
        q: "هل أرى قبل أن أدفع؟",
        a: "نعم. تدقيق الأمان وتدقيق السيو ومحرّك المحتوى والدياغرام مجانية وبلا حساب. شغّل تدقيقاً على موقعك: سترى بالضبط ما يحتويه التقرير المدفوع، بملاحظاتك أنت.",
      },
      {
        q: "هل الفيديو داخل رزمة المحتوى؟",
        a: "لا، ومكتوب ذلك على البطاقة. رزمة المحتوى تكتب السكربتات وأوراق التصوير (لقطات، ترجمة موقوتة، موسيقى، مونتاج، تصدير). التصوير والتصدير لا يتمان على خادمنا: لا يملك GPU. أنت تمونتج بالورقة، أو نعطيك الأمر لجهازك.",
      },
      {
        q: "وإن لم يعجبني الناتج؟",
        a: "كل عرض فيه مرور تصحيح مضمَّن، والسعر على دفعتين: الثانية لا تجب إلا عند التسليم. إن لم يُسلَّم النطاق المعلن، نُكمله أو لا نفوتر النصف الثاني.",
      },
    ],
  },
  close: {
    title: "قل لنا ما تحتاجه. نجيب في يوم عمل واحد.",
    lead: "ثلاثون ثانية، بلا حساب: العرض، جملة عن حاجتك، ووسيلة للوصول إليك. تستلم مرجعاً وسعر البداية فوراً.",
    cta: "اطلب عرض سعر",
    ghost: "العروض التسعة",
  },
  priceNote: { from: "بدءاً من" },
};

export const LANDING: Record<Lang, LandingCopy> = { fr, en, ar };
