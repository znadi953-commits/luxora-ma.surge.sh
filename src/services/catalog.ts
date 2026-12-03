/* What this studio sells — in one file, in the client's language, with the price on it.
 *
 * The rule this list follows: a service is only here if the studio can deliver it with code that
 * exists in this repository, and every card links to the page that proves it. Nothing is offered
 * that we would have to invent a vendor for, and nothing that needs a GPU we do not have is sold
 * as if the render happened here.
 *
 * Prices are in dirhams, they are honest "from" prices, and each one says what is inside it and what
 * is not. A client who reads one card should know exactly what arrives and when.
 */

export type ServiceId =
  | "audit"
  | "content"
  | "site"
  | "site-content"
  | "app"
  | "video"
  | "identity"
  | "training"
  | "campaign";

export type Service = {
  id: ServiceId;
  /** the title a client reads */
  name: string;
  /** one line: what it is */
  line: string;
  /** who it is for — the sentence that makes someone say "that's me" */
  whoFor: string;
  /** dirhams, from; 0 means "on devis" (an app is priced after the scope call) */
  price: number;
  priceNote: string;
  /** how long, in working days */
  days: string;
  /** what arrives, in the client's hands */
  includes: string[];
  /** what is not in the box — said here, not discovered later */
  notIncluded: string[];
  /** the page in the studio that proves this is real */
  proof: { label: string; href: string }[];
  /** the command that runs the same thing, for anyone who prefers a terminal */
  command: string;
  /** the one you lead with */
  feature?: boolean;
};

export const SERVICES: Service[] = [
  {
    id: "audit",
    name: "Audit sécurité + SEO",
    line: "Ce que votre site répond vraiment, noté, avec la preuve ligne par ligne.",
    whoFor: "Un site déjà en ligne, et une question simple : est-ce qu'il est sûr, et est-ce que Google le voit ?",
    price: 1900,
    priceNote: "à partir de",
    days: "2 jours",
    includes: [
      "TLS, en-têtes, cookies, CORS, fichiers exposés, code tiers — chaque constat avec la preuve observée",
      "SEO : titre, h1, structure, vitesse, liens internes, données structurées — noté sur 20",
      "Les corrections classées par gravité, avec le correctif exact",
      "Un rapport gardé chez vous, et une re-scan après vos corrections qui dit ce qui a bougé",
    ],
    notIncluded: ["Un test d'intrusion (ce n'est pas la même chose, et ce n'est pas le même prix)", "Un site derrière un login que vous ne voulez pas ouvrir"],
    /* the proof has to be a door a visitor can open signed out: /security and /seo ask for an
       account, so the audit is shown where it really runs for anyone — the terminal. */
    proof: [
      { label: "L'audit, en une ligne", href: "/terminal" },
      { label: "Lancer le mien", href: "/services#audit" },
    ],
    command: "audit mariasnack.ma",
    feature: true,
  },
  {
    id: "content",
    name: "Contenu — 30 pièces",
    line: "Une idée, six agents, trente pièces prêtes à publier : angles, scripts, feuilles de tournage, couvertures, légendes, chiffres.",
    whoFor: "Un commerce, un artisan, une marque qui doit publier chaque semaine et n'a pas d'équipe.",
    price: 2900,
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
    proof: [{ label: "Le moteur de contenu", href: "/content" }],
    command: "content ferran kayftah m3a 4",
    feature: true,
  },
  {
    id: "site",
    name: "Site vitrine",
    line: "Un site en code, rapide, qui passe l'audit — pas un thème acheté.",
    whoFor: "Une activité qui a besoin d'une adresse sérieuse : accueil, services, contact, et un formulaire qui arrive quelque part.",
    price: 4900,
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
    proof: [
      { label: "Une page qu'on a construite", href: "/content" },
      { label: "Toutes les pages", href: "/directory" },
    ],
    command: "brain votre-site.ma",
    feature: true,
  },
  {
    id: "site-content",
    name: "Site + contenu du premier mois",
    line: "Le site, et les trente pièces pour le faire vivre dès la première semaine.",
    whoFor: "Quelqu'un qui ouvre ou relance : une adresse, et de quoi publier tout de suite.",
    price: 8900,
    priceNote: "forfait",
    days: "9 jours",
    includes: [
      "Tout le site vitrine",
      "Tout le pack contenu du premier mois",
      "Les couvertures tirées pour vos cinq premières publications",
      "Une séance de 45 minutes pour caler le calendrier de publication",
    ],
    notIncluded: ["Le deuxième mois (il se prend au pack contenu)", "La publicité payante"],
    proof: [{ label: "Le moteur de contenu", href: "/content" }],
    command: "content votre-idee",
  },
  {
    id: "app",
    name: "Outil ou application sur mesure",
    line: "Un tableau de bord, un formulaire, une API, un outil interne — en code, testé.",
    whoFor: "Une équipe qui perd du temps dans un tableur, ou une idée de produit à mettre debout pour de vrai.",
    price: 0,
    priceNote: "sur devis",
    days: "2 à 5 semaines",
    includes: [
      "Un périmètre écrit avant de commencer : ce qui est dedans, ce qui ne l'est pas",
      "L'application en code, avec sa base de données et ses tests",
      "Un déploiement, un domaine, et la documentation pour reprendre la main",
      "Une garantie de correction pendant 30 jours",
    ],
    notIncluded: ["Les licences de services tiers que vous choisissez", "Le support permanent (il se prend au mois)"],
    proof: [
      { label: "L'équipe d'agents", href: "/agents" },
      { label: "L'architecture", href: "/harness" },
    ],
    command: "plan chat rtx4090-24",
  },
  {
    id: "video",
    name: "Vidéo courte — pack de production",
    line: "Tout ce qu'il faut pour tourner et monter : plans, sous-titres minutés, musique, montage, export.",
    whoFor: "Quelqu'un qui filme avec son téléphone et perd une journée à décider quoi tourner.",
    price: 2500,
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
    proof: [
      { label: "Des plans libres", href: "/media" },
      { label: "Où tourner sans payer", href: "/free" },
    ],
    command: "content votre-idee",
  },
  {
    id: "identity",
    name: "Identité visuelle",
    line: "Le nom tient sur une couverture : mots, couleurs, composition, et le prompt pour la tirer.",
    whoFor: "Une marque qui n'a pas encore de visage cohérent sur ses images et ses couvertures.",
    price: 2900,
    priceNote: "à partir",
    days: "3 jours",
    includes: [
      "Une palette tenue (deux couleurs par couverture, avec les codes)",
      "Cinq couvertures : les mots exacts, la composition, l'image",
      "Les prompts prêts à tirer en 1080×1350",
      "La déclinaison en avatar et en bannière",
    ],
    notIncluded: ["Un logo vectoriel fait main par un graphiste (on peut le commander, ça s'ajoute)", "La typographie sous licence"],
    proof: [
      { label: "La mascotte, dessinée en code", href: "/mascot" },
      { label: "Images libres", href: "/media" },
    ],
    command: "content votre-idee",
  },
  {
    id: "training",
    name: "Formation — 2 heures",
    line: "Votre équipe repart en sachant s'en servir, pas avec une vidéo de plus.",
    whoFor: "Une petite équipe qui veut écrire, auditer et publier sans dépendre de personne.",
    price: 1900,
    priceNote: "la séance",
    days: "1 séance",
    includes: [
      "Deux heures en visio ou sur place, sur vos propres textes et vos propres pages",
      "Le parcours écrit, avec les commandes et les pages à utiliser",
      "L'enregistrement et le support de la séance",
    ],
    notIncluded: ["Les licences de modèles payants", "Le travail fait à votre place (c'est le pack contenu)"],
    proof: [
      { label: "Le cerveau du site", href: "/brain" },
      { label: "Les commandes", href: "/commands" },
    ],
    command: "learn backend",
  },
  {
    /* The newest offer, and the one with no price tag: a campaign is priced after the list is seen,
       because the work is the list and the message, not the sending. What it does NOT hide is that the
       tool itself is free and needs no account — a client can do this alone, and the card says so. */
    id: "campaign",
    name: "Campagne e-mail",
    line: "Votre message, une liste nettoyée, cent boîtes — avec les refus montrés avant l'envoi.",
    whoFor: "Une offre à faire partir vers cent commerces, et personne pour l'écrire, la relire et l'envoyer proprement.",
    price: 0,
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
    proof: [
      { label: "La carte de la séquence", href: "/sequence" },
      { label: "L'outil, en accès libre", href: "/campaign" },
      { label: "Voir le détail de l'offre", href: "/services#campaign" },
    ],
    command: "campaign --liste contacts.csv --apercu",
  },
];


export const SERVICE_COUNT = SERVICES.length;

/** The cheapest thing on the list — what a card can say instead of "contact us for pricing". */
export const FROM_PRICE = Math.min(...SERVICES.filter((service) => service.price > 0).map((service) => service.price));

export function serviceById(id: string): Service | undefined {
  return SERVICES.find((service) => service.id === id);
}

/** Dirhams, printed the way a Moroccan client reads them. */
export function priceLine(service: Service): string {
  if (!service.price) return service.priceNote;
  const amount = new Intl.NumberFormat("fr-MA").format(service.price);
  return `${service.priceNote} ${amount} MAD`;
}
