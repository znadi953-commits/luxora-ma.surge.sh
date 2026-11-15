/* /inside — every room of the studio, explained, with a real screenshot.
 *
 * The complaint this page answers: a site with ninety routes, and no page that says what they are.
 * A visitor who lands on the home page sees a price and a promise; what he does not see is the
 * twenty screens behind it, what each one costs, and where each one stops being useful. This page
 * is that tour: one card per screen, a real capture of it, three lines on what it does, one line on
 * the honest limit, and the door.
 *
 * The captures are taken from the running build (reports/shots + public/landing/tour), not drawn.
 */

export type Room = {
  id: string;
  href: string;
  /** the room's own name, as the bar calls it */
  name: string;
  /** what family of work it belongs to — an id, ASCII, because it becomes the anchor */
  family: FamilyId;
  /** one line: what you do here */
  lead: string;
  /** three things that are true about it */
  points: string[];
  /** the honest limit */
  limit: string;
  /** the capture, under /public */
  shot: string;
  /** the door's own words */
  cta: string;
  /** what it costs, in the studio's own currency: free, tokens, or a paid offer */
  cost: string;
};

export const ROOMS: Room[] = [
  {
    id: "services",
    href: "/services",
    name: "Offres & prix",
    family: "vendre",
    lead: "Neuf offres, le prix de départ affiché sur chacune, la date de livraison, et un formulaire qui répond sans compte.",
    points: [
      "Chaque offre dit ce qui est dedans, ce qui n'y est pas, et en combien de jours elle arrive.",
      "La demande ne demande ni carte ni inscription : un nom, un moyen de répondre, et une référence.",
      "Les prix sont lus depuis la base : quand ils changent dans /admin, la page change le lendemain.",
    ],
    limit: "Aucun paiement en ligne : la moitié à la commande, par virement ou espèces, et la facture suit.",
    shot: "/landing/tour/services.webp",
    cta: "Voir les neuf offres",
    cost: "gratuit · le devis aussi",
  },
  {
    id: "montage",
    href: "/montage",
    name: "Vidéo",
    family: "creer",
    lead: "Toute la vidéo sur une page : l'éditeur, les 157 styles de film, le texte animé, les plans libres, la banque d'images et les mouvements de caméra.",
    points: [
      "Le MP4 est rendu par FFmpeg dans votre onglet : aucune seconde de vidéo n'est envoyée.",
      "Les sous-titres se fabriquent à la voix, et la suite de tests vérifie la coupe, les doublons de sous-titre et le son avant l'export.",
      "Six outils tenaient sur six pages ; ils tiennent maintenant sur une, avec une bande d'ancres pour passer de l'un à l'autre.",
    ],
    limit: "Pas de GPU : un export de trois minutes en 720p prend une à deux minutes sur un téléphone récent.",
    shot: "/landing/tour/montage.webp",
    cta: "Ouvrir la vidéo",
    cost: "gratuit · moteur de 32 Mo la première fois",
  },
  {
    id: "chat",
    href: "/chat",
    name: "Chat & agents",
    family: "parler",
    lead: "La conversation, l'agent qui exécute une tâche avec ses outils, et l'équipe qui se répartit le travail — trois sections d'une page.",
    points: [
      "Chaque réponse peut citer ses sources ; les modèles et leur prix sont choisis dans la même fenêtre.",
      "L'agent rend ce qu'il a fait — plan, outils, étapes — pas seulement la phrase finale.",
      "L'équipe s'arrête pour demander votre accord avant de dépenser, et reprend là où elle s'est arrêtée.",
    ],
    limit: "Les modèles gratuits ont une limite quotidienne par visiteur ; au-delà, il faut un compte ou une clé à vous.",
    shot: "/landing/tour/chat.webp",
    cta: "Ouvrir le chat",
    cost: "gratuit dans la limite quotidienne",
  },
  {
    id: "terminal",
    href: "/terminal",
    name: "Terminal",
    family: "creer",
    lead: "Une ligne pour tout : un devis avec la TVA, un audit noté, un parcours d'apprentissage, une question.",
    points: [
      "« devis site 5 pages » sort un devis complet, chiffres compris, sans ouvrir un formulaire.",
      "« audit exemple.ma » note le site et rend les constats, pas une note nue.",
      "Les commandes gratuites marchent sans compte — c'est la démonstration en dix secondes.",
    ],
    limit: "Le terminal comprend un vocabulaire fini : quatre métiers, pas une langue ouverte.",
    shot: "/landing/tour/terminal.webp",
    cta: "Taper une ligne",
    cost: "gratuit pour les commandes de démonstration",
  },
  {
    id: "voice",
    href: "/voice",
    name: "Voix",
    family: "parler",
    lead: "Entendre une voix avant de la choisir, transcrire un fichier, et façonner une voix à vos réglages.",
    points: [
      "Les voix sont écoutables une par une, avec la langue, le genre et le prix à côté.",
      "La transcription se fait sur le fichier que vous donnez, sans le garder.",
      "Un atelier de façonnage change la vitesse, la hauteur et l'âge sans changer le texte.",
    ],
    limit: "La synthèse dépend d'une clé tierce : sans crédits, les voix payantes répondent 402 et la page le dit.",
    shot: "/landing/tour/voice.webp",
    cta: "Écouter les voix",
    cost: "écoute gratuite · la génération coûte des jetons",
  },
  {
    id: "studio",
    href: "/studio",
    name: "Image & vidéo",
    family: "creer",
    lead: "Une image à partir d'une phrase, une vidéo à partir d'une image, un site à partir d'une capture d'écran.",
    points: [
      "Chaque génération affiche son modèle, son prix et son temps avant de lancer.",
      "Les images produites restent dans votre bibliothèque, téléchargeables en un clic.",
      "Le mode « site depuis une capture » rend du HTML qu'on peut ouvrir et modifier.",
    ],
    limit: "Les modèles d'image gratuits sont lents et parfois en file d'attente ; c'est écrit avant de lancer.",
    shot: "/landing/tour/studio.webp",
    cta: "Ouvrir le studio",
    cost: "essai gratuit · en jetons ensuite, prix affiché avant l'appel",
  },
  {
    id: "verify",
    href: "/verify",
    name: "Vérifier un trucage",
    family: "verifier",
    lead: "Une photo, une vidéo ou un message vocal : les traces d'un trucage mesurées dans votre navigateur, avec ce que chaque mesure vaut.",
    points: [
      "Rien n'est envoyé : le fichier reste dans l'onglet, et l'audit le prouve (zéro requête sortante).",
      "Neuf mesures sur la voix, sept sur l'image, chacune avec sa lecture et son piège.",
      "Deux échecs connus sont imprimés sur la page, pas cachés : une image recollée peut passer.",
    ],
    limit: "Ce n'est pas une preuve : un score bas ne blanchit personne, un score haut ne condamne personne.",
    shot: "/landing/tour/verify.webp",
    cta: "Vérifier un fichier",
    cost: "gratuit · aucune limite",
  },
  {
    id: "math",
    href: "/math",
    name: "Maths en vidéo",
    family: "comprendre",
    lead: "Cinq scènes de vraies mathématiques, réglables, exportées en MP4 — sans installer Manim.",
    points: [
      "Série de Fourier, tangente, cube en 3D, superellipse, sommes de Riemann : chaque scène est calculée, pas filmée.",
      "Un curseur par scène, et un export 16:9, 9:16 ou 1:1 en H.264.",
      "L'idée vient de manimgx ; la page dit pourquoi ce n'est pas manimgx qui tourne ici.",
    ],
    limit: "Pas de LaTeX ni de vraie 3D à millions de points : cinq scènes écrites à la main.",
    shot: "/landing/tour/math.webp",
    cta: "Voir les cinq scènes",
    cost: "gratuit · encodage local",
  },
  {
    id: "security",
    href: "/security",
    name: "Audit sécurité & SEO",
    family: "verifier",
    lead: "Une adresse, et le site est regardé comme un attaquant le regarderait : en-têtes, cookies, TLS, fichiers exposés, SEO.",
    points: [
      "Chaque constat porte sa preuve : la requête, la réponse, la ligne qui cloche.",
      "Le SEO est noté sur 20, avec les recherches que les gens tapent vraiment.",
      "Les correctifs sortent classés par gravité — d'abord ce qui ouvre une porte.",
    ],
    limit: "C'est un audit externe : il ne lit pas votre serveur, seulement ce que le monde voit.",
    shot: "/landing/tour/security.webp",
    cta: "Auditer une adresse",
    cost: "gratuit · le rapport signé est l'offre Audit",
  },
  {
    id: "agents",
    href: "/agents",
    name: "Le moteur d'équipe",
    family: "creer",
    lead: "Le détail de la machine derrière le chat : huit nœuds, des points de reprise, et un mode à blanc qui montre le mécanisme sans dépenser un jeton.",
    points: [
      "Chaque étape est enregistrée : une exécution peut être relue et reprise après une coupure.",
      "Le mode « Dry run » remplace le modèle par un script, pour voir le graphe tourner gratuitement.",
      "La boucle d'amélioration note quinze ouvriers contre une grille fixe et annule ce qui performe moins bien.",
    ],
    limit: "C'est de l'ingénierie, pas une démonstration commerciale : la page assume les graphes et les identifiants.",
    shot: "/landing/tour/agents.webp",
    cta: "Voir le moteur",
    cost: "gratuit en mode à blanc",
  },
  {
    id: "billing",
    href: "/billing",
    name: "Jetons & plans",
    family: "vendre",
    lead: "Ce qui reste, ce que coûte un travail, et comment en acheter — sans surprise à la fin du mois.",
    points: [
      "Le prix de chaque outil est visible avant de lancer : pas de facture surprise.",
      "Les packs sont affichés en dirhams, TVA incluse, et le crédit n'expire pas.",
      "L'historique dit ce qui a été consommé, par outil et par jour.",
    ],
    limit: "Le paiement se règle hors ligne : virement ou espèces, et le crédit est posé à la main.",
    shot: "/landing/tour/billing.webp",
    cta: "Voir mon solde",
    cost: "gratuit · les prix des offres sont sur la page services",
  },
  {
    id: "directory",
    href: "/directory",
    name: "Toutes les pages",
    family: "comprendre",
    lead: "Le site entier sur une page, groupé par ce qu'on veut faire, avec la recherche qui comprend le français, l'anglais et l'arabe.",
    points: [
      "Chaque page y est, avec une ligne qui dit à quoi elle sert.",
      "La recherche accepte les mots d'un client, pas le nom du fichier.",
      "C'est la page à ouvrir quand on ne trouve rien.",
    ],
    limit: "C'est un index, pas un tutoriel : pour le pourquoi de chaque écran, c'est cette page-ci.",
    shot: null as unknown as string,
    cta: "Ouvrir l'index",
    cost: "gratuit",
  },
];

export type FamilyId = "vendre" | "creer" | "parler" | "verifier" | "comprendre";

/* Five families, and the rule that made them five: a family with one card is not a family, it is a
   heading with a lonely row under it. "Parler" held the chat and the voice apart, "Compter" held the
   bill alone — so the chat and the voice sit together, and the bill belongs with the offers it pays
   for. Every id is ASCII on purpose: `id="famille-vérifier"` never resolves, the browser asks for
   `#famille-v%C3%A9rifier` and finds nothing, and a chip that does nothing is worse than no chip. */
export const FAMILIES: { id: FamilyId; label: string; note: string }[] = [
  { id: "vendre", label: "Vendre", note: "ce qu'on vend, et ce que ça coûte" },
  { id: "creer", label: "Créer", note: "le travail lui-même : vidéo, code, images, agents" },
  { id: "parler", label: "Parler", note: "la conversation et la voix" },
  { id: "verifier", label: "Vérifier", note: "un trucage, une faille — avec la preuve" },
  { id: "comprendre", label: "Comprendre", note: "les maths en vidéo, et l'index du studio" },
];

/** the three rules the studio keeps, stated once, on the page that shows everything */
export const RULES = [
  {
    title: "Le prix est sur la page",
    text: "Aucune offre ne dit « nous consulter » : le prix de départ, le délai et ce qui est inclus sont écrits. Si un livrable a besoin d'une donnée qu'on n'a pas, il y a [number needed] dans le texte — c'est vous qui la donnez.",
  },
  {
    title: "Rien n'est envoyé sans le dire",
    text: "Le montage, la vérification, les maths et les tests tournent dans votre navigateur : ni la vidéo, ni la photo, ni la voix ne partent. Les outils qui appellent un modèle l'écrivent avant, avec le prix.",
  },
  {
    title: "Ce qui ne marche pas est écrit aussi",
    text: "La page /verify imprime ses deux échecs. La page /montage dit qu'elle n'a pas de GPU. La page /math dit qu'elle n'est pas Manim. Une page qui ne connaît pas ses limites n'a pas été testée.",
  },
];
