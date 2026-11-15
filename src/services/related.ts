/* Which paid offer belongs to which page.
 *
 * The rule: a page that proves something should say, quietly, that the same work can be bought —
 * and say it in the terms of that page, not with one generic banner pasted everywhere. A visitor on
 * /security has just watched an audit run; what he needs to know is that the free audit is the
 * sample and the report is what costs 900 dirhams. A visitor on /films has just picked a look for
 * his shoot; he needs the production sheet, not the audit.
 *
 * So every entry carries its own sentence, written for that page, and the ribbon only ever names the
 * offer, the price and the delay. No countdown, no "offre limitée" — the price is the argument.
 */

export type Related = {
  /** the id in src/services/catalog.ts */
  service: string;
  /** one sentence, written for this page */
  line: string;
  /** optional: the honest limit, when the page could mislead someone into expecting more */
  caution?: string;
};

export const RELATED: Record<string, Related> = {
  verify: {
    service: "audit",
    line: "Ce que vous venez de lire est gratuit et tourne chez vous. L'offre Audit, c'est le regard d'une personne sur le fichier : l'original demandé, la chaîne de recompression retracée, et un rapport signé qui cite ses sources.",
  },
  security: {
    service: "audit",
    line: "Cet audit est le gratuit — il regarde, il note, il ne corrige pas. L'offre Audit, c'est le rapport gardé, les correctifs dans l'ordre, et une re-scan après vos corrections qui dit ce qui a bougé.",
  },
  seo: {
    service: "audit",
    line: "Le score est public et gratuit. L'offre Audit ajoute la sécurité au même rapport, les corrections classées par gravité, et la re-scan qui prouve que le score a monté.",
  },
  content: {
    service: "content",
    line: "Ce moteur écrit les trente pièces. Le pack Contenu, c'est le même travail cadré sur votre marque : vos angles validés, vos visuels tirés, et le calendrier de publication du mois.",
  },
  diagram: {
    service: "site",
    line: "Le diagramme explique un site. L'offre Site vitrine en construit un qui passe l'audit : cinq pages, mobile d'abord, formulaire réel, et les deux rapports livrés avec.",
  },
  studio: {
    service: "identity",
    line: "Ici vous tirez l'image. L'offre Identité décide avant : les mots exacts sur la couverture, deux couleurs, la composition, et les prompts prêts à tirer.",
  },
  films: { service: "video", line: "157 styles, appliqués à votre tournage." },
  montage: { service: "video", line: "Le montage se fait ici — l'offre Vidéo écrit avant ce qu'il faut tourner, dans quel ordre, avec quels sous-titres et quels réglages d'export." },
  math: {
    service: "video",
    line: "Ces cinq scènes sont calculées ici, gratuitement. L'offre Vidéo écrit la série : quelles scènes, dans quel ordre, les formules dites à voix haute, les sous-titres minutés — et l'export livré.",
    caution: "Les formules sont en Unicode, pas en LaTeX : pour un cours universitaire complet, Manim ou manimgx restent les bons outils.",
  },
  motion: { service: "video", line: "Le texte animé se règle ici. L'offre Vidéo donne les cinq scripts de quinze à quarante-cinq secondes qui méritent d'être animés." },
  animate: { service: "video", line: "Une photo, un mouvement. L'offre Vidéo commence plus tôt : la feuille de tournage qui dit quelles photos prendre." },
  media: { service: "video", line: "Des plans libres, prêts à couper. L'offre Vidéo dit lesquels choisir et dans quel ordre les monter." },
  stock: { service: "video", line: "Le b-roll est gratuit. L'offre Vidéo écrit la séquence : plans, sous-titres minutés, musique, export." },
  /* a visitor who arrives with a screenshot of a workflow is asking for the custom-tool offer, and
     that offer has no price tag — so the ribbon says "sur devis" instead of advertising a site. */
  automatisation: {
    service: "app",
    line: "Sept couches, dont cinq qu'aucune capture ne montre. L'offre Outil sur mesure, c'est ce travail cadré : les branchements écrits, la poignée d'erreur, l'alerte, la porte humaine, et le code chez vous.",
    caution: "Le prix d'une automatisation se chiffre après avoir vu les systèmes à brancher — une capture ne suffit pas à faire un devis honnête.",
  },
  /* the scope page names thirteen lines we keep and eleven we refuse; the first line a client can
     actually buy is the audit, so the ribbon names that one and its price, not the whole list. */
  perimetre: {
    service: "audit",
    line: "Les lignes marquées « on le fait » ont un prix, et la première de la liste est l'audit : le score, la preuve de chaque constat, et la re-scan qui montre ce qui a bougé. Les lignes refusées restent refusées, même quand elles rapporteraient.",
    caution: "Ce périmètre est celui du studio, pas une liste de souhaits : ce qui est marqué « on ne fait pas » ne sera pas facturé sous un autre nom.",
  },
  /* the map is free to read and it is the honest half of the sale: it names the work (writing time,
     triggers) and it names the three branches we will not send. The offer is the writing. */
  sequence: {
    service: "campaign",
    line: "La carte est gratuite et cette page ne vend rien : elle compte les minutes d'écriture et dit quelles branches on refuse. L'offre Campagne, c'est ces e-mails écrits pour votre liste — le brief de chaque message, la liste nettoyée devant vous, la relance à J+4.",
    caution: "Un déclencheur comme « aucun clic après six jours » ne se voit pas depuis notre serveur : on écrit la règle, vous l'activez dans votre fournisseur. Et toujours aucune boîte d'envoi au nom du studio.",
  },
  campaign: {
    service: "campaign",
    line: "L'outil est libre et sans compte : votre message, votre liste, votre clé. L'offre Campagne, c'est le message écrit et relu, la liste nettoyée ligne par ligne devant vous, la relance à J+4 — et quelqu'un qui répond quand un fournisseur refuse la clé à neuf heures du matin.",
    caution: "Ce site n'envoie aucun courrier depuis sa propre boîte : la clé Resend ou Brevo reste la vôtre, et la délivrabilité appartient à la réputation de votre domaine.",
  },
  agents: {
    service: "app",
    line: "Cette équipe d'agents tourne ici. L'offre Outil sur mesure met la même mécanique dans votre métier : un périmètre écrit, une base, des tests, et le code chez vous.",
  },
  agent: { service: "app", line: "L'agent fait la tâche. L'offre Outil sur mesure transforme une tâche répétée en outil qui tourne sans vous." },
  terminal: {
    service: "app",
    line: "Tout le studio tient dans une ligne ici. L'offre Outil sur mesure met cette ligne dans votre équipe : un tableau de bord, une API, un outil interne.",
  },
  code: { service: "app", line: "Le code s'écrit ici. L'offre Outil sur mesure va jusqu'au bout : base de données, tests, déploiement, documentation pour reprendre la main." },
  data: { service: "app", line: "Un endpoint par page, avec ses clés et son CORS. L'offre Outil sur mesure écrit le périmètre avant la première ligne, puis livre l'app entière." },
  sandbox: { service: "app", line: "Tester un bout de code est gratuit. L'offre Outil sur mesure livre le programme complet, testé, déployé, avec sa documentation." },
  flow: { service: "app", line: "Un enchaînement se dessine ici. L'offre Outil sur mesure le rend solide : erreurs gérées, historique, et personne à réveiller la nuit." },
  brain: { service: "training", line: "Ce cerveau est la mémoire du studio. L'offre Formation apprend à votre équipe à s'en servir sur vos propres textes, en deux heures." },
  learn: { service: "training", line: "Les parcours sont libres. L'offre Formation les adapte à votre équipe, sur vos outils, et répond aux questions qui restent." },
  skills: { service: "content", line: "49 briefs de méthode, gratuits. L'offre Contenu les applique à votre marque et rend les trente pièces prêtes à publier." },
  class: { service: "training", line: "Une leçon se lit ici. L'offre Formation prend deux heures en visio sur votre travail réel, et laisse un parcours écrit." },
  read: { service: "training", line: "Lire et apprendre est gratuit. L'offre Formation cadre ce que votre équipe doit savoir d'ici le mois prochain." },
  leads: {
    service: "content",
    line: "Les contacts se trouvent ici. L'offre Contenu écrit les trente pièces qui servent à leur parler — et l'offre Site construit la page où ils arrivent.",
    caution: "On ne vend pas de liste d'e-mails : les contacts viennent de sources publiques, et vous les vérifiez.",
  },
  insta: { service: "content", line: "Les légendes et les carrousels s'écrivent ici. L'offre Contenu livre le mois entier : angles, scripts, couvertures, légendes, chiffres." },
  queue: { service: "content", line: "La file d'attente publie à votre place. L'offre Contenu remplit l'amont : ce qui part, dans quel ordre, avec quelle heure." },
  seo_: { service: "audit", line: "" },
  prompt: { service: "content", line: "Un bon prompt se compose ici. L'offre Contenu écrit les trente pièces — le prompt n'est que l'outil, pas le livrable." },
  mascot: { service: "identity", line: "Le personnage se dessine en code. L'offre Identité le tient sur vos images : deux couleurs, les mots exacts, les prompts." },
  gamedev: { service: "app", line: "Le kit de jeu est libre. L'offre Outil sur mesure construit l'outil autour de votre production : pipeline, tableau de bord, export." },
  free: { service: "site", line: "L'hébergement gratuit est expliqué ici. L'offre Site vitrine le configure pour vous : domaine branché, SSL, et la passe de corrections." },
  tools: { service: "training", line: "La caisse à outils est libre. L'offre Formation apprend à votre équipe les six commandes qui servent vraiment dans votre métier." },
  commands: { service: "training", line: "Les commandes s'apprennent ici. L'offre Formation les met dans les mains de votre équipe, sur vos propres fichiers." },
  devis: { service: "audit", line: "" },
  security_: { service: "audit", line: "" },
};

const DEFAULT_RELATED: Related = {
  service: "site",
  line: "Ce que vous voyez ici tourne en code, sur notre propre site. L'offre Site vitrine fait la même chose pour vous : cinq pages, mobile d'abord, formulaire réel, et l'audit livré avec.",
};

/** The offer a page should point at. Unknown pages get the site — never nothing, never a wrong claim. */
export function relatedFor(page: string | undefined): Related {
  if (!page) return DEFAULT_RELATED;
  const entry = RELATED[page];
  if (entry && entry.service) return entry;
  return DEFAULT_RELATED;
}
