import type { Lang } from "@/i18n/lang";
import type { ServiceId } from "./catalog";

/* The price list in three languages.
 *
 * catalog.ts keeps the numbers, the ids, the proof links and the commands — the facts. This file
 * keeps the words, so a client reading English gets an English price list and not a French one with
 * English buttons. A missing offer does not compile: `Record<ServiceId, OfferCopy>` is exhaustive on
 * purpose, because a card that silently falls back to French is the defect this table exists for.
 */

export type OfferCopy = {
  name: string;
  line: string;
  whoFor: string;
  /** "à partir de", "par mois", "forfait", "sur devis" */
  priceNote: string;
  days: string;
  includes: string[];
  notIncluded: string[];
  /** one label per proof link, in the same order as catalog.ts */
  proof: string[];
  /** the three tiles under the line: where it starts, what happens, what arrives */
  flow: [string, string, string];
};

export type CatalogCopy = {
  offers: Record<ServiceId, OfferCopy>;
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    quote: string;
    seeOffers: string;
    factFrom: (price: string) => string;
    factFromNote: string;
    factDays: string;
    factDaysNote: string;
    factNoAccount: string;
    factNoAccountNote: string;
    factVat: string;
    factVatNote: string;
    offersLabel: string;
    whoFor: string;
    notIncluded: string;
    more: (n: number) => string;
    ask: string;
    howTitle: string;
    steps: { title: string; text: string }[];
    formLabel: string;
    formTitle: (offer: string) => string;
    doneTitle: (ref: string) => string;
    doneStored: string;
    doneDry: string;
    doneAgain: string;
    doneContent: string;
    fieldOffer: string;
    fieldName: string;
    fieldContact: string;
    fieldBudget: string;
    optional: string;
    fieldNeed: string;
    needPlaceholder: string;
    namePlaceholder: string;
    contactPlaceholder: string;
    budgets: string[];
    send: string;
    sending: string;
    sendNote: (days: string, price: string) => string;
    copied: string;
    copyDraft: string;
    failDefault: string;
    honestTitle: string;
    honest: { title: string; text: string }[];
    /** the sentence before the three free doors */
    honestLast: string;
    honestLinks: { content: string; security: string; seo: string };
  };
};

const fr: CatalogCopy = {
  offers: {
    audit: {
      name: "Audit sécurité + SEO",
      line: "Ce que votre site répond vraiment, noté, avec la preuve ligne par ligne.",
      flow: ["Votre URL", "TLS, en-têtes, cookies, SEO lus", "Rapport noté sur 20, correctifs classés"],
      whoFor: "Un site déjà en ligne, et une question simple : est-ce qu'il est sûr, et est-ce que Google le voit ?",
      priceNote: "à partir de",
      days: "2 jours",
      includes: [
        "TLS, en-têtes, cookies, CORS, fichiers exposés, code tiers — chaque constat avec la preuve observée",
        "SEO : titre, h1, structure, vitesse, liens internes, données structurées — noté sur 20",
        "Les corrections classées par gravité, avec le correctif exact",
        "Un rapport gardé chez vous, et une re-scan après vos corrections qui dit ce qui a bougé",
      ],
      notIncluded: ["Un test d'intrusion (ce n'est pas la même chose, et ce n'est pas le même prix)", "Un site derrière un login que vous ne voulez pas ouvrir"],
      proof: ["L'audit, en une ligne", "Lancer le mien"],
    },
    content: {
      name: "Contenu — 30 pièces",
      line: "Une idée, six agents, trente pièces prêtes à publier : angles, scripts, feuilles de tournage, couvertures, légendes, chiffres.",
      flow: ["Une idée de départ", "Six agents écrivent, dessinent, chiffrent", "30 pièces prêtes à publier"],
      whoFor: "Un commerce, un artisan, une marque qui doit publier chaque semaine et n'a pas d'équipe.",
      priceNote: "par mois",
      days: "3 jours",
      includes: [
        "3 angles éditoriaux + le portrait de la personne à qui on parle",
        "5 scripts (crochet, 3 temps, appel à l'action, durée)",
        "5 feuilles de production : plans, sous-titres minutés, musique, ordre du montage, export",
        "5 couvertures : les mots exacts, deux couleurs, la composition, le prompt d'image",
        "5 légendes (une par plateforme) avec hashtags et l'heure de publication, et 5 cartes de mesure",
      ],
      notIncluded: ["Le tournage et le montage (voir la vidéo ci-dessous)", "La publication automatique — on écrit, vous publiez"],
      proof: ["Le moteur de contenu"],
    },
    site: {
      name: "Site vitrine",
      line: "Un site en code, rapide, qui passe l'audit — pas un thème acheté.",
      flow: ["Vos pages, votre contenu", "Écrit en code, pas posé sur un thème", "Un site rapide qui passe l'audit"],
      whoFor: "Une activité qui a besoin d'une adresse sérieuse : accueil, services, contact, et un formulaire qui arrive quelque part.",
      priceNote: "à partir de",
      days: "7 jours",
      includes: [
        "Jusqu'à 5 pages : accueil, services, à propos, contact, mentions",
        "Mobile d'abord, une seule h1 par page, données structurées, sitemap",
        "SEO 20/20 et audit sécurité noté — les deux rapports livrés avec le site",
        "Un formulaire réel qui enregistre les demandes, pas un mailto",
        "Hébergement gratuit configuré, domaine branché, et une passe de corrections",
      ],
      notIncluded: ["La rédaction de vos textes (on les écrit, mais c'est le pack contenu)", "La maintenance au-delà du premier mois"],
      proof: ["Une page qu'on a construite", "Toutes les pages"],
    },
    "site-content": {
      name: "Site + contenu du premier mois",
      line: "Le site, les trente pièces du premier mois, cinq couvertures et une séance de 45 minutes — 6.400 en deux offres, plus 500 pour les deux dernières.",
      flow: ["Un site à lancer", "Le site, puis les 30 pièces du mois", "En ligne, avec de quoi publier"],
      whoFor: "Quelqu'un qui ouvre ou relance : une adresse, et de quoi publier tout de suite.",
      priceNote: "forfait",
      days: "9 jours",
      includes: [
        "Tout le site vitrine",
        "Tout le pack contenu du premier mois",
        "Les couvertures tirées pour vos cinq premières publications",
        "Une séance de 45 minutes pour caler le calendrier de publication",
        "Le détail du forfait : 4.900 (site) + 1.500 (contenu) = 6.400, plus 500 MAD pour les cinq couvertures et la séance de 45 minutes — deux livrables qui ne sont dans aucune des deux offres seules",
      ],
      notIncluded: ["Le deuxième mois (il se prend au pack contenu)", "La publicité payante"],
      proof: ["Le moteur de contenu"],
    },
    app: {
      name: "Outil ou application sur mesure",
      line: "Un tableau de bord, un formulaire, une API, un outil interne — en code, testé.",
      flow: ["Le travail à automatiser", "Un outil écrit sur mesure, branché à vos comptes", "Une page, un bouton, zéro tableur"],
      whoFor: "Une équipe qui perd du temps dans un tableur, ou une idée de produit à mettre debout pour de vrai.",
      priceNote: "sur devis",
      days: "2 à 5 semaines",
      includes: [
        "Un périmètre écrit avant de commencer : ce qui est dedans, ce qui ne l'est pas",
        "L'application en code, avec sa base de données et ses tests",
        "Un déploiement, un domaine, et la documentation pour reprendre la main",
        "Une garantie de correction pendant 30 jours",
      ],
      notIncluded: ["Les licences de services tiers que vous choisissez", "Le support permanent (il se prend au mois)"],
      proof: ["L'équipe d'agents", "L'architecture"],
    },
    video: {
      name: "Vidéo courte — pack de production",
      line: "Tout ce qu'il faut pour tourner et monter : plans, sous-titres minutés, musique, montage, export.",
      flow: ["Votre produit ou votre lieu", "Plans, tournage, montage, sous-titres", "Des films courts, prêts à publier"],
      whoFor: "Quelqu'un qui filme avec son téléphone et perd une journée à décider quoi tourner.",
      priceNote: "à partir de",
      days: "4 jours",
      includes: [
        "5 scripts de 15 à 45 secondes, avec le crochet des trois premières secondes",
        "5 feuilles de tournage : les plans, dans l'ordre, avec la lumière",
        "Les sous-titres brûlés, minutés, prêts à incruster",
        "Les réglages d'export par plateforme (format, durée, débit)",
        "Une direction musicale : humeur, tempo, où couper",
      ],
      notIncluded: [
        "Le rendu de la vidéo n'est pas fait sur notre serveur — il n'a pas de GPU. Vous montez avec la feuille, ou on vous donne la commande pour votre machine",
        "La location de matériel et le comédien",
      ],
      proof: ["Des plans libres", "Où tourner sans payer"],
    },
    identity: {
      name: "Identité visuelle",
      line: "Le nom tient sur une couverture : mots, couleurs, composition, et le prompt pour la tirer.",
      flow: ["Votre marque, ou son absence", "Mots, couleurs, composition, prompt d'image", "Un kit utilisable, pas une planche"],
      whoFor: "Une marque qui n'a pas encore de visage cohérent sur ses images et ses couvertures.",
      priceNote: "à partir",
      days: "3 jours",
      includes: [
        "Une palette tenue (deux couleurs par couverture, avec les codes)",
        "Cinq couvertures : les mots exacts, la composition, l'image",
        "Les prompts prêts à tirer en 1080×1350",
        "La déclinaison en avatar et en bannière",
      ],
      notIncluded: ["Un logo vectoriel fait main par un graphiste (on peut le commander, ça s'ajoute)", "La typographie sous licence"],
      proof: ["La mascotte, dessinée en code", "Images libres"],
    },
    training: {
      name: "Formation — 2 heures",
      line: "Votre équipe repart en sachant s'en servir, pas avec une vidéo de plus.",
      flow: ["Votre équipe, vos outils", "Les exercices sur vos vrais dossiers", "Une séance enregistrée, une fiche par métier"],
      whoFor: "Une petite équipe qui veut écrire, auditer et publier sans dépendre de personne.",
      priceNote: "la séance",
      days: "1 séance",
      includes: [
        "Deux heures en visio ou sur place, sur vos propres textes et vos propres pages",
        "Le parcours écrit, avec les commandes et les pages à utiliser",
        "L'enregistrement et le support de la séance",
      ],
      notIncluded: ["Les licences de modèles payants", "Le travail fait à votre place (c'est le pack contenu)"],
      proof: ["Le cerveau du site", "Les commandes"],
    },
    campaign: {
      name: "Campagne e-mail",
      line: "Votre message, une liste nettoyée, cent boîtes — avec les refus montrés avant l'envoi.",
      flow: ["Un objectif, une liste", "Message écrit, liste nettoyée, envoi mesuré", "Un rapport qui dit ce qui a marché"],
      whoFor: "Une offre à faire partir vers cent commerces, et personne pour l'écrire, la relire et l'envoyer proprement.",
      priceNote: "sur devis",
      days: "3 jours",
      includes: [
        "Le message écrit : objet testé, corps, et une relance à J+4 pour ceux qui n'ont pas répondu",
        "La liste nettoyée devant vous : doublons fusionnés, adresses mal formées listées, boîtes génériques signalées",
        "Un aperçu des premiers messages et un envoi de contrôle vers votre propre boîte, avant tout envoi réel",
        "L'envoi avec votre clé Resend ou Brevo — quatre à la fois, avec arrêt net si le fournisseur refuse la clé",
        "Le résultat adresse par adresse en CSV, et la ligne de désabonnement sur chaque message",
      ],
      notIncluded: [
        "Le suivi d'ouverture et des clics : un pixel dégrade la délivrabilité et se retourne contre l'expéditeur",
        "L'achat d'une base d'adresses — on part d'une liste publique que vous validez ligne par ligne",
        "La délivrabilité elle-même : elle appartient à la réputation de votre domaine et à votre fournisseur",
      ],
      proof: ["La carte de la séquence", "L'outil, en accès libre", "Voir le détail de l'offre"],
    },
  },
  ui: {
    eyebrow: "ce qu'on vend · what we sell",
    title: "Un studio qui livre, avec le prix sur la porte.",
    lead: "Neuf offres, un prix de départ affiché, un délai annoncé, et pour chacune la page du studio qui la prouve. On écrit, on audite, on construit des sites et des outils en code — et ce qui ne peut pas se faire sur notre serveur, on le dit sur la carte au lieu de le facturer deux fois.",
    quote: "Demander un devis",
    seeOffers: "Voir les neuf offres",
    factFrom: (price) => `À partir de ${price} MAD`,
    factFromNote: "— le prix le plus bas de la liste",
    factDays: "2 à 9 jours",
    factDaysNote: "pour un audit, un site ou un mois de contenu",
    factNoAccount: "Pas de compte",
    factNoAccountNote: "pour demander : un nom, un contact, une phrase",
    factVat: "Hors TVA",
    factVatNote: "(20 % sur facture) · paiement en deux fois possible",
    offersLabel: "les offres",
    whoFor: "pour qui",
    notIncluded: "pas inclus",
    more: (n) => `+ ${n} autres livrables`,
    ask: "demander",
    howTitle: "Comment ça se passe",
    steps: [
      { title: "Vous demandez", text: "L'offre, une phrase sur votre besoin, un moyen de vous répondre. Trente secondes, sans compte." },
      { title: "On rappelle sous un jour ouvré", text: "Quinze minutes pour cadrer. Si l'offre ne correspond pas, on le dit — et on propose celle qui correspond." },
      { title: "On livre, et on prouve", text: "Le travail arrive avec ses preuves : audit noté, site en ligne, trente pièces dans un document. Deux fois 50 %." },
    ],
    formLabel: "demande de devis",
    formTitle: (offer) => `Demander — ${offer}`,
    doneTitle: (ref) => `Gardez cette référence : ${ref}`,
    doneStored: "La demande est enregistrée et on y répond sous un jour ouvré.",
    doneDry: "La demande est vérifiée (rien n'a été écrit).",
    doneAgain: "demander une autre offre",
    doneContent: "voir le moteur de contenu",
    fieldOffer: "l'offre",
    fieldName: "votre nom",
    fieldContact: "email ou téléphone",
    fieldBudget: "budget",
    optional: "facultatif",
    fieldNeed: "ce qu'il vous faut — une phrase suffit",
    needPlaceholder: "J'ai un four à pain à Casa, je veux un site et de quoi publier chaque semaine.",
    namePlaceholder: "Yassine B.",
    contactPlaceholder: "yassine@exemple.ma ou +212 6…",
    budgets: ["moins de 1 000 MAD", "1 000 – 5 000 MAD", "5 000 – 10 000 MAD", "plus de 10 000 MAD", "à discuter"],
    send: "envoyer la demande",
    sending: "on envoie…",
    sendNote: (days, price) => `${days} · ${price} · aucune carte demandée`,
    copied: "copié",
    copyDraft: "copier le message",
    failDefault: "la demande n'est pas partie",
    honestTitle: "Ce qu'on ne vend pas",
    honest: [
      { title: "Un rendu vidéo fait chez nous.", text: "Notre serveur n'a pas de GPU. On vend la feuille de tournage, les sous-titres et les réglages d'export — le montage se fait chez vous, avec la commande qu'on vous donne." },
      { title: "Des chiffres inventés.", text: "Si un livrable a besoin d'une donnée qu'on n'a pas, il y a [number needed] dans le texte : c'est à vous de la fournir, on ne la fabrique pas." },
      { title: "Une publication automatique.", text: "On écrit les trente pièces ; c'est vous qui publiez, ou on vous montre la file d'attente pour le faire vous-même." },
    ],
    honestLast:
      "Et si vous voulez voir avant de payer : le moteur de contenu, le périmètre et la visite du studio s'ouvrent sans compte. Les deux audits — sécurité et SEO — sont gratuits, mais derrière une inscription libre (7 000 jetons offerts), parce qu'ils sondent un site pour vous.",
    honestLinks: { content: "Le moteur de contenu", security: "l'audit sécurité", seo: "l'audit SEO" },
  },
};

const en: CatalogCopy = {
  offers: {
    audit: {
      name: "Security + SEO audit",
      line: "What your site really answers, scored, with the evidence line by line.",
      flow: ["Your URL", "TLS, headers, cookies, SEO read", "Report scored out of 20, fixes ranked"],
      whoFor: "A site already online, and one simple question: is it safe, and does Google see it?",
      priceNote: "from",
      days: "2 days",
      includes: [
        "TLS, headers, cookies, CORS, exposed files, third-party code — every finding with the evidence observed",
        "SEO: title, h1, structure, speed, internal links, structured data — scored out of 20",
        "The fixes ranked by severity, with the exact patch",
        "A report kept at your end, and a re-scan after your fixes that says what moved",
      ],
      notIncluded: ["A penetration test (not the same thing, not the same price)", "A site behind a login you do not want to open"],
      proof: ["The audit, in one line", "Run mine"],
    },
    content: {
      name: "Content — 30 pieces",
      line: "One idea, six agents, thirty pieces ready to publish: angles, scripts, shot sheets, covers, captions, figures.",
      flow: ["One starting idea", "Six agents write, draw, number", "30 pieces ready to publish"],
      whoFor: "A shop, a craftsperson, a brand that must publish every week and has no team.",
      priceNote: "per month",
      days: "3 days",
      includes: [
        "3 editorial angles + the portrait of the person you are talking to",
        "5 scripts (hook, three beats, call to action, length)",
        "5 production sheets: shots, timed subtitles, music, edit order, export",
        "5 covers: the exact words, two colours, the composition, the image prompt",
        "5 captions (one per platform) with hashtags and posting time, and 5 measurement cards",
      ],
      notIncluded: ["The shoot and the edit (see the video offer below)", "Automatic publishing — we write, you publish"],
      proof: ["The content engine"],
    },
    site: {
      name: "Brochure site",
      line: "A site in code, fast, that passes the audit — not a bought theme.",
      flow: ["Your pages, your content", "Written in code, not dropped into a theme", "A fast site that passes the audit"],
      whoFor: "A business that needs a serious address: home, services, contact, and a form that actually arrives somewhere.",
      priceNote: "from",
      days: "7 days",
      includes: [
        "Up to 5 pages: home, services, about, contact, legal",
        "Mobile first, one h1 per page, structured data, sitemap",
        "SEO 20/20 and a scored security audit — both reports delivered with the site",
        "A real form that stores requests, not a mailto",
        "Free hosting configured, your domain connected, and a round of fixes",
      ],
      notIncluded: ["Writing your copy (we do write it, but that is the content pack)", "Maintenance beyond the first month"],
      proof: ["A page we built", "Every page"],
    },
    "site-content": {
      name: "Site + first month of content",
      line: "The site, the thirty pieces of the first month, five covers and a 45-minute session — 6,400 across two offers, plus 500 for the last two.",
      flow: ["A site to launch", "The site, then the 30 pieces for the month", "Live, with something to publish"],
      whoFor: "Someone opening or relaunching: one address, and something to publish straight away.",
      priceNote: "package",
      days: "9 days",
      includes: [
        "The whole brochure site",
        "The whole first content pack",
        "The covers rendered for your first five posts",
        "A 45-minute session to set the publishing calendar",
        "The package, itemised: 4,900 (site) + 1,500 (content) = 6,400, plus 500 MAD for the five covers and the 45-minute session — two deliverables that neither offer contains on its own",
      ],
      notIncluded: ["The second month (it comes with the content pack)", "Paid advertising"],
      proof: ["The content engine"],
    },
    app: {
      name: "Custom tool or application",
      line: "A dashboard, a form, an API, an internal tool — in code, tested.",
      flow: ["The work to automate", "A tool written to measure, wired to your accounts", "One page, one button, no spreadsheet"],
      whoFor: "A team losing time in a spreadsheet, or a product idea that needs to stand up for real.",
      priceNote: "on quote",
      days: "2 to 5 weeks",
      includes: [
        "A written scope before we start: what is in, what is out",
        "The application in code, with its database and its tests",
        "A deployment, a domain, and the documentation to take it over",
        "A 30-day fix guarantee",
      ],
      notIncluded: ["Third-party licences you choose", "Permanent support (that is monthly)"],
      proof: ["The agent team", "The architecture"],
    },
    video: {
      name: "Short video — production pack",
      line: "Everything needed to shoot and cut: shots, timed subtitles, music, edit, export.",
      flow: ["Your product or your place", "Shots, filming, edit, subtitles", "Short films, ready to post"],
      whoFor: "Someone filming on a phone who loses a day deciding what to shoot.",
      priceNote: "from",
      days: "4 days",
      includes: [
        "5 scripts of 15 to 45 seconds, with the hook for the first three seconds",
        "5 shot sheets: the shots, in order, with the light",
        "Burned-in subtitles, timed, ready to overlay",
        "Export settings per platform (format, length, bitrate)",
        "A music direction: mood, tempo, where to cut",
      ],
      notIncluded: [
        "The video render is not done on our server — it has no GPU. You edit with the sheet, or we give you the command for your machine",
        "Equipment rental and the actor",
      ],
      proof: ["Free footage", "Where to shoot for free"],
    },
    identity: {
      name: "Visual identity",
      line: "The name fits on a cover: words, colours, composition, and the prompt to render it.",
      flow: ["Your brand, or its absence", "Words, colours, composition, image prompt", "A kit you can use, not a board"],
      whoFor: "A brand that does not yet have a consistent face across its images and covers.",
      priceNote: "from",
      days: "3 days",
      includes: [
        "A held palette (two colours per cover, with the codes)",
        "Five covers: the exact words, the composition, the image",
        "Prompts ready to render at 1080×1350",
        "The avatar and banner declinations",
      ],
      notIncluded: ["A hand-made vector logo by a designer (we can order it, it adds to the price)", "Licensed typography"],
      proof: ["The mascot, drawn in code", "Free images"],
    },
    training: {
      name: "Training — 2 hours",
      line: "Your team leaves knowing how to use it, not with one more video.",
      flow: ["Your team, your tools", "The exercises run on your real files", "A recorded session, one sheet per job"],
      whoFor: "A small team that wants to write, audit and publish without depending on anyone.",
      priceNote: "per session",
      days: "1 session",
      includes: [
        "Two hours by video or on site, on your own copy and your own pages",
        "The written walkthrough, with the commands and the pages to use",
        "The recording and the session material",
      ],
      notIncluded: ["Paid model licences", "The work done in your place (that is the content pack)"],
      proof: ["The site's brain", "The commands"],
    },
    campaign: {
      name: "Email campaign",
      line: "Your message, a cleaned list, a hundred inboxes — with the refusals shown before anything leaves.",
      flow: ["One goal, one list", "Message written, list cleaned, sending measured", "A report saying what worked"],
      whoFor: "An offer that has to reach a hundred businesses, and nobody to write it, check it and send it properly.",
      priceNote: "on quote",
      days: "3 days",
      includes: [
        "The message, written: a tested subject line, the body, and a follow-up on day four for those who did not answer",
        "The list cleaned in front of you: duplicates merged, malformed addresses listed, role mailboxes flagged",
        "A preview of the first messages and a control send to your own inbox, before anything real",
        "The send through your own Resend or Brevo key — four at a time, stopping hard if the provider refuses the key",
        "The result address by address as CSV, and the opt-out line on every message",
      ],
      notIncluded: [
        "Open and click tracking: a pixel degrades deliverability and turns against the sender",
        "Buying an address database — we start from a public list you check line by line",
        "Deliverability itself: it belongs to your domain's reputation and to your provider",
      ],
      proof: ["The sequence map", "The tool, open to anyone", "See the offer detail"],
    },
  },
  ui: {
    eyebrow: "what we sell",
    title: "A studio that delivers, with the price on the door.",
    lead: "Nine offers, a starting price on each, a stated delay, and for each one the page of this studio that proves it. We write, we audit, we build sites and tools in code — and what cannot be done on our server is written on the card instead of billed twice.",
    quote: "Get a quote",
    seeOffers: "See the nine offers",
    factFrom: (price) => `From ${price} MAD`,
    factFromNote: "— the lowest price on the list",
    factDays: "2 to 9 days",
    factDaysNote: "for an audit, a site or a month of content",
    factNoAccount: "No account",
    factNoAccountNote: "to ask: a name, a contact, one sentence",
    factVat: "VAT excluded",
    factVatNote: "(20% on the invoice) · payment in two instalments possible",
    offersLabel: "the offers",
    whoFor: "for whom",
    notIncluded: "not included",
    more: (n) => `+ ${n} more deliverables`,
    ask: "ask",
    howTitle: "How it goes",
    steps: [
      { title: "You ask", text: "The offer, one sentence about your need, a way to answer you. Thirty seconds, no account." },
      { title: "We call back within one working day", text: "Fifteen minutes to frame it. If the offer does not fit, we say so — and propose the one that does." },
      { title: "We deliver, and we prove it", text: "The work arrives with its evidence: scored audit, site online, thirty pieces in one document. Fifty percent twice." },
    ],
    formLabel: "quote request",
    formTitle: (offer) => `Ask — ${offer}`,
    doneTitle: (ref) => `Keep this reference: ${ref}`,
    doneStored: "The request is stored and we answer within one working day.",
    doneDry: "The request is validated (nothing was written).",
    doneAgain: "ask for another offer",
    doneContent: "see the content engine",
    fieldOffer: "the offer",
    fieldName: "your name",
    fieldContact: "email or phone",
    fieldBudget: "budget",
    optional: "optional",
    fieldNeed: "what you need — one sentence is enough",
    needPlaceholder: "I have a bakery in Casablanca, I want a site and something to publish every week.",
    namePlaceholder: "Yassine B.",
    contactPlaceholder: "yassine@example.com or +212 6…",
    budgets: ["under 1,000 MAD", "1,000 – 5,000 MAD", "5,000 – 10,000 MAD", "over 10,000 MAD", "to discuss"],
    send: "send the request",
    sending: "sending…",
    sendNote: (days, price) => `${days} · ${price} · no card asked for`,
    copied: "copied",
    copyDraft: "copy the message",
    failDefault: "the request did not go through",
    honestTitle: "What we do not sell",
    honest: [
      { title: "A video render done at our end.", text: "Our server has no GPU. We sell the shot sheet, the subtitles and the export settings — the edit happens on your machine, with the command we give you." },
      { title: "Invented figures.", text: "If a deliverable needs a number we do not have, there is [number needed] in the text: you supply it, we do not make it up." },
      { title: "Automatic publishing.", text: "We write the thirty pieces; you publish, or we show you the queue so you can do it yourself." },
    ],
    honestLast:
      "And if you want to see before paying: the content engine, the scope and the studio tour open with no account. The two audits — security and SEO — are free, but behind a free sign-up (7,000 welcome tokens), because they probe a site on your behalf.",
    honestLinks: { content: "The content engine", security: "the security audit", seo: "the SEO audit" },
  },
};

const ar: CatalogCopy = {
  offers: {
    audit: {
      name: "تدقيق الأمان والسيو",
      line: "ما يجيب به موقعك فعلاً، مُقيَّماً، مع الدليل سطراً بسطر.",
      flow: ["رابطك", "TLS والترويسات والكوكيز والسيو تُقرأ", "تقرير بدرجة من 20 وإصلاحات مرتّبة"],
      whoFor: "موقع في الشبكة، وسؤال واحد بسيط: هل هو آمن، وهل يراه غوغل؟",
      priceNote: "ابتداءً من",
      days: "يومان",
      includes: [
        "TLS والترويسات والكوكيز وCORS والملفات المكشوفة وكود الطرف الثالث — كل ملاحظة مع الدليل المرصود",
        "السيو: العنوان، h1، البنية، السرعة، الروابط الداخلية، البيانات المنظَّمة — من 20",
        "الإصلاحات مرتَّبة حسب الخطورة، مع التصحيح الدقيق",
        "تقرير يُحفظ عندك، وإعادة فحص بعد تصحيحاتك تقول ما تغيّر",
      ],
      notIncluded: ["اختبار اختراق (ليس الشيء نفسه، ولا السعر نفسه)", "موقع خلف تسجيل دخول لا تريد فتحه"],
      proof: ["التدقيق، في سطر", "شغّل تدقيقي"],
    },
    content: {
      name: "المحتوى — 30 قطعة",
      line: "فكرة واحدة، ستة وكلاء، ثلاثون قطعة جاهزة للنشر: زوايا، نصوص، أوراق تصوير، أغلفة، تعاليق، أرقام.",
      flow: ["فكرة واحدة", "ستة وكلاء يكتبون ويرسمون ويحسبون", "30 قطعة جاهزة للنشر"],
      whoFor: "متجر أو صانع أو علامة يجب أن تنشر كل أسبوع وليس لها فريق.",
      priceNote: "شهرياً",
      days: "3 أيام",
      includes: [
        "3 زوايا تحريرية + صورة الشخص الذي نتكلم معه",
        "5 نصوص (خطّاف، ثلاث لحظات، دعوة للفعل، مدة)",
        "5 أوراق إنتاج: اللقطات، الترجمة الموقوتة, الموسيقى، ترتيب المونتاج، التصدير",
        "5 أغلفة: الكلمات الدقيقة، لونان، التركيب، توجيه الصورة",
        "5 تعاليق (واحد لكل منصة) مع الهاشتاغ ووقت النشر، و5 بطاقات قياس",
      ],
      notIncluded: ["التصوير والمونتاج (انظر عرض الفيديو أدناه)", "النشر التلقائي — نحن نكتب، وأنت تنشر"],
      proof: ["محرّك المحتوى"],
    },
    site: {
      name: "موقع تعريفي",
      line: "موقع بالكود، سريع، يجتاز التدقيق — لا قالب مشترى.",
      flow: ["صفحاتك ومحتواك", "يُكتب بالكود، لا يُركَّب على قالب", "موقع سريع ينجح في التدقيق"],
      whoFor: "نشاط يحتاج عنواناً جدياً: رئيسية، خدمات، اتصال، واستمارة تصل إلى مكان ما.",
      priceNote: "ابتداءً من",
      days: "7 أيام",
      includes: [
        "حتى 5 صفحات: رئيسية، خدمات، من نحن، اتصال، إشعارات",
        "المحمول أولاً، h1 واحد لكل صفحة، بيانات منظَّمة، sitemap",
        "سيو 20/20 وتدقيق أمان مُقيَّم — التقريران يُسلَّمان مع الموقع",
        "استمارة حقيقية تحفظ الطلبات، لا mailto",
        "استضافة مجانية مهيّأة، نطاقك موصول، وجولة تصحيحات",
      ],
      notIncluded: ["كتابة نصوصك (نكتبها، لكن ذلك في رزمة المحتوى)", "الصيانة بعد الشهر الأول"],
      proof: ["صفحة بنيناها", "كل الصفحات"],
    },
    "site-content": {
      name: "موقع + محتوى الشهر الأول",
      line: "الموقع، وثلاثون قطعة للشهر الأول، وخمسة أغلفة وجلسة 45 دقيقة — 6.400 في عرضين، زائد 500 للأخيرين.",
      flow: ["موقع للانطلاق", "الموقع، ثم 30 قطعة للشهر", "منشور، ومعه ما يُنشَر"],
      whoFor: "من يفتح أو يعيد الإطلاق: عنوان واحد، وشيء يُنشر فوراً.",
      priceNote: "باقة",
      days: "9 أيام",
      includes: [
        "كل الموقع التعريفي",
        "كل رزمة المحتوى للشهر الأول",
        "الأغلفة مُصدَّرة لأول خمس منشورات",
        "جلسة 45 دقيقة لضبط تقويم النشر",
        "تفصيل الباقة: 4.900 (الموقع) + 1.500 (المحتوى) = 6.400، زائد 500 درهم للأغلفة الخمسة والجلسة — تسليمان لا يوجدان في أي من العرضين وحدهما",
      ],
      notIncluded: ["الشهر الثاني (يُؤخذ برزمة المحتوى)", "الإعلان المدفوع"],
      proof: ["محرّك المحتوى"],
    },
    app: {
      name: "أداة أو تطبيق حسب الحاجة",
      line: "لوحة، استمارة، API، أداة داخلية — بالكود، ومُختبرة.",
      flow: ["العمل الذي تريد أتمتته", "أداة تُكتب على المقاس وتُوصَّل بحساباتك", "صفحة واحدة وزر واحد، بلا جداول"],
      whoFor: "فريق يضيع وقته في جدول، أو فكرة منتج تحتاج أن تقف على أرضها.",
      priceNote: "بعرض سعر",
      days: "من 2 إلى 5 أسابيع",
      includes: [
        "نطاق مكتوب قبل البدء: ما يدخل، وما لا يدخل",
        "التطبيق بالكود، مع قاعدته واختباراته",
        "نشر، نطاق، وتوثيق لتأخذ زمام الأمر",
        "ضمان تصحيح لمدة 30 يوماً",
      ],
      notIncluded: ["تراخيص خدمات الطرف الثالث التي تختارها", "الدعم الدائم (شهري)"],
      proof: ["فريق الوكلاء", "البنية"],
    },
    video: {
      name: "فيديو قصير — رزمة إنتاج",
      line: "كل ما يلزم للتصوير والمونتاج: لقطات، ترجمة موقوتة، موسيقى، مونتاج، تصدير.",
      flow: ["منتجك أو مكانك", "لقطات وتصوير ومونتاج وترجمة", "أفلام قصيرة جاهزة للنشر"],
      whoFor: "من يصوّر بهاتفه ويضيع يوماً كاملاً في تقرير ماذا يصوّر.",
      priceNote: "ابتداءً من",
      days: "4 أيام",
      includes: [
        "5 نصوص من 15 إلى 45 ثانية، مع خطّاف الثلاث ثوانٍ الأولى",
        "5 أوراق تصوير: اللقطات، بالترتيب، مع الإضاءة",
        "ترجمة محروقة، موقوتة، جاهزة للتركيب",
        "إعدادات التصدير لكل منصة (الصيغة، المدة، معدل البت)",
        "إدارة موسيقية: المزاج، الإيقاع، أين تقطع",
      ],
      notIncluded: [
        "تصيير الفيديو لا يتم على خادمنا — لا يملك GPU. أنت تمونتج بالورقة، أو نعطيك الأمر لجهازك",
        "استئجار العتاد والممثل",
      ],
      proof: ["لقطات مجانية", "أين تصوّر بلا مقابل"],
    },
    identity: {
      name: "الهوية البصرية",
      line: "الاسم يتّسع على غلاف: كلمات، ألوان، تركيب، والتوجيه لتصييره.",
      flow: ["علامتك، أو غيابها", "كلمات وألوان وتكوين ووصف الصورة", "عدّة قابلة للاستخدام، لا لوحة معلّقة"],
      whoFor: "علامة ليس لها بعد وجه متّسق في صورها وأغلفتها.",
      priceNote: "ابتداءً من",
      days: "3 أيام",
      includes: [
        "لوحة متماسكة (لونان لكل غلاف، مع الأكواد)",
        "خمسة أغلفة: الكلمات الدقيقة، التركيب، الصورة",
        "التوجيهات جاهزة للتصيير بـ1080×1350",
        "اشتقاق الأفاتار والبانر",
      ],
      notIncluded: ["شعار متجهي مصنوع يدوياً بمصمّم (يمكن طلبه، يُضاف)", "خطوط بترخيص"],
      proof: ["التميمة، مرسومة بالكود", "صور مجانية"],
    },
    training: {
      name: "تدريب — ساعتان",
      line: "فريقك يخرج وهو يعرف كيف يستعمله، لا بفيديو آخر.",
      flow: ["فريقك وأدواتك", "التمارين على ملفاتك الحقيقية", "جلسة مسجّلة وبطاقة لكل مهنة"],
      whoFor: "فريق صغير يريد أن يكتب ويدقّق وينشر دون الاعتماد على أحد.",
      priceNote: "للجلسة",
      days: "جلسة واحدة",
      includes: [
        "ساعتان بالفيديو أو حضوريًا، على نصوصك وصفحاتك أنت",
        "المسار المكتوب، مع الأوامر والصفحات التي تُستعمل",
        "تسجيل الجلسة ومادتها",
      ],
      notIncluded: ["تراخيص النماذج المدفوعة", "العمل بدلاً منك (ذلك رزمة المحتوى)"],
      proof: ["عقل الموقع", "الأوامر"],
    },
    campaign: {
      name: "حملة بريدية",
      line: "رسالتك، قائمة منظّفة، مئة صندوق بريد — والرفض يُعرض قبل الإرسال.",
      flow: ["هدف واحد وقائمة واحدة", "رسالة مكتوبة وقائمة منظّفة وإرسال مقيس", "تقرير يقول ما نجح"],
      whoFor: "عرض يجب أن يصل إلى مئة متجر، ولا أحد يكتبه ويراجعه ويرسله كما ينبغي.",
      priceNote: "حسب الطلب",
      days: "٣ أيام",
      includes: [
        "الرسالة مكتوبة: عنوان مجرَّب، ونص، وتذكير في اليوم الرابع لمن لم يجب",
        "القائمة منظّفة أمامك: التكرار مدموج، والعناوين الخاطئة مدرجة، وصناديق المؤسسات مُشار إليها",
        "معاينة لأول الرسائل وإرسال تجريبي إلى صندوقك أنت، قبل أي إرسال حقيقي",
        "الإرسال بمفتاحك أنت من Resend أو Brevo — أربع في المرة، مع توقف فوري إذا رفض المزوّد المفتاح",
        "النتيجة عنواناً بعنوان بصيغة CSV، وسطر إلغاء الاشتراك في كل رسالة",
      ],
      notIncluded: [
        "تتبّع الفتح والنقرات: بكسل يُضعف التسليم وينقلب على المرسِل",
        "شراء قاعدة عناوين — نبدأ من قائمة عامة تراجعها سطراً بسطر",
        "التسليم نفسه: يخصّ سمعة نطاقك ومزوّدك",
      ],
      proof: ["خريطة التسلسل", "الأداة، متاحة للجميع", "تفاصيل العرض"],
    },
  },
  ui: {
    eyebrow: "ما نبيعه",
    title: "استوديو يُسلّم، والسعر على الباب.",
    lead: "تسعة عروض، سعر بداية على كل واحد، مدة معلنة، ولكل عرض الصفحة في هذا الاستوديو التي تُثبته. نكتب، وندقّق، ونبني مواقع وأدوات بالكود — وما لا يمكن فعله على خادمنا مكتوب على البطاقة بدل أن تُحسب عليك مرتين.",
    quote: "اطلب عرض سعر",
    seeOffers: "شاهد العروض التسعة",
    factFrom: (price) => `ابتداءً من ${price} درهم`,
    factFromNote: "— أرخص سعر في القائمة",
    factDays: "من 2 إلى 9 أيام",
    factDaysNote: "لتدقيق، أو موقع، أو شهر محتوى",
    factNoAccount: "بلا حساب",
    factNoAccountNote: "للطلب: اسم، وسيلة تواصل، وجملة",
    factVat: "دون الضريبة",
    factVatNote: "(20% على الفاتورة) · الدفع على قسطين ممكن",
    offersLabel: "العروض",
    whoFor: "لمن",
    notIncluded: "غير مشمول",
    more: (n) => `+ ${n} تسليمات أخرى`,
    ask: "اطلب",
    howTitle: "كيف يجري الأمر",
    steps: [
      { title: "أنت تطلب", text: "العرض، وجملة عن حاجتك، ووسيلة للجواب. ثلاثون ثانية، بلا حساب." },
      { title: "نتصل في يوم عمل", text: "خمس عشرة دقيقة للتأطير. وإن لم يناسب العرض نقولها — ونقترح الذي يناسب." },
      { title: "نسلّم، ونُثبت", text: "العمل يصل مع أدلته: تدقيق مُقيَّم، موقع في الشبكة، ثلاثون قطعة في مستند. 50% مرتين." },
    ],
    formLabel: "طلب عرض سعر",
    formTitle: (offer) => `اطلب — ${offer}`,
    doneTitle: (ref) => `احتفظ بهذا المرجع: ${ref}`,
    doneStored: "الطلب مسجَّل، ونجيب في يوم عمل.",
    doneDry: "الطلب تم التحقق منه (لم يُكتب شيء).",
    doneAgain: "اطلب عرضاً آخر",
    doneContent: "شاهد محرّك المحتوى",
    fieldOffer: "العرض",
    fieldName: "اسمك",
    fieldContact: "بريد إلكتروني أو هاتف",
    fieldBudget: "الميزانية",
    optional: "اختياري",
    fieldNeed: "ما تحتاجه — جملة تكفي",
    needPlaceholder: "عندي فرن خبز في الدار البيضاء، أريد موقعاً وشيئاً أنشره كل أسبوع.",
    namePlaceholder: "ياسين ب.",
    contactPlaceholder: "yassine@example.ma أو ‎+212 6…",
    budgets: ["أقل من 1.000 درهم", "1.000 – 5.000 درهم", "5.000 – 10.000 درهم", "أكثر من 10.000 درهم", "للتفاوض"],
    send: "أرسل الطلب",
    sending: "نُرسل…",
    sendNote: (days, price) => `${days} · ${price} · بلا أي بطاقة`,
    copied: "نُسخ",
    copyDraft: "انسخ الرسالة",
    failDefault: "الطلب لم يخرج",
    honestTitle: "ما لا نبيعه",
    honest: [
      { title: "تصيير فيديو عندنا.", text: "خادمنا بلا GPU. نبيع ورقة التصوير والترجمة وإعدادات التصدير — والمونتاج يتم عندك، بالأمر الذي نعطيك إياه." },
      { title: "أرقام مختلقة.", text: "إذا احتاج التسليم رقماً لا نملكه، يوجد [number needed] في النص: أنت من يوفره، ولا نختلقه." },
      { title: "نشراً تلقائياً.", text: "نكتب الثلاثين قطعة؛ وأنت تنشر، أو نُريك الطابور لتفعلها بنفسك." },
    ],
    honestLast:
      "وإن أردت أن ترى قبل أن تدفع: محرّك المحتوى والنطاق وجولة الاستوديو تُفتح بلا حساب. أما التدقيقان — الأمان وSEO — فمجانيان، لكن بعد تسجيل مجاني (7.000 رمز ترحيبي)، لأنهما يفحصان موقعاً بالنيابة عنك.",
    honestLinks: { content: "محرّك المحتوى", security: "تدقيق الأمان", seo: "تدقيق السيو" },
  },
};

export const CATALOG_COPY: Record<Lang, CatalogCopy> = { fr, en, ar };
