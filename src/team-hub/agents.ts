/* Les 25 agents de l'équipe — noms génériques du studio, un rôle par carte.
   Chaque carte ouvre une page réelle du site (lien vérifié dans src/app) :
   le hub est une carte de l'équipe, pas une promesse — ce que la page fait
   est écrit sur la carte, ce qu'elle ne fait pas est sur la page elle-même. */

export type TeamAgent = { name: string; role: string; href: string; icon: string; auth?: boolean };
export type TeamGroup = { id: string; title: string; agents: TeamAgent[] };

export const TEAM_GROUPS: TeamGroup[] = [
  {
    id: "marketing",
    title: "Marketing",
    agents: [
      { name: "Agent Marketing", role: "Automatisation marketing : 30 pièces de contenu par idée", href: "/content", icon: "📣" },
      { name: "Agent Site Marketing", role: "Sites qui vendent : offres, prix affichés, devis sans compte", href: "/services", icon: "🌐" },
      { name: "Agent Workflows", role: "Orchestration : le tableau des workflows et leurs étapes", href: "/flow", icon: "🔀" },
      { name: "Assistant Personnel", role: "Zin Agent : recherche, sites, images, leads — étape par étape", href: "/agent", icon: "🤖" },
      { name: "Agent Pipeline", role: "Lead Catcher : WhatsApp/IG → chaud/tiède/froid → rendez-vous", href: "/lead-catcher", icon: "🎯" },
    ],
  },
  {
    id: "sales",
    title: "Ventes",
    agents: [
      { name: "Agent Processus Commercial", role: "Séquences d'e-mails : la carte complète d'une campagne", href: "/sequence", icon: "📈" },
      { name: "Agent SDR", role: "Listes de prospects réels avec téléphones et sites", href: "/leads", icon: "📇", auth: true },
      { name: "Agent Prospection E-mail", role: "Campagnes avec votre propre clé, audit du refus inclus", href: "/campaign", icon: "✉️", auth: true },
      { name: "Agent Réseaux Sociaux", role: "Publications et formats sociaux, prêts à poster", href: "/insta", icon: "📱", auth: true },
      { name: "Agent Veille Commerciale", role: "Radar : ce qui bouge sur le marché, lu et trié", href: "/radar", icon: "📡" },
    ],
  },
  {
    id: "operations",
    title: "Opérations",
    agents: [
      { name: "Agent Automatisation", role: "Anatomie d'un workflow, étape par étape, sans rien lancer", href: "/automatisation", icon: "⚙️" },
      { name: "Agent Planification", role: "La file de publication : ce qui part, quand, où", href: "/queue", icon: "🗓️", auth: true },
      { name: "Agent Data & Ops", role: "Zin Data : les données du studio, branchées proprement", href: "/data", icon: "🗄️", auth: true },
      { name: "Agent Conformité", role: "Sécurité du site : en-têtes, SSL, preuves ligne par ligne", href: "/security", icon: "🛡️", auth: true },
      { name: "Agent Analyse", role: "Observabilité : compteurs et rapports, jamais de données perso", href: "/obs", icon: "📊", auth: true },
    ],
  },
  {
    id: "design",
    title: "Design",
    agents: [
      { name: "Agent Identité", role: "La mascotte et la marque : états, couleurs, carte à construire", href: "/mascot", icon: "🎨" },
      { name: "Agent Génération UI", role: "L'atelier en 7 étapes : du sujet au livrable ouvrable", href: "/atelier", icon: "🧩" },
      { name: "Agent Wireframe", role: "Diagrammes : un dépôt ou un site dessiné en schéma", href: "/diagram", icon: "📐" },
      { name: "Agent Vidéo", role: "Montage : film coupé, sous-titré, exporté pour de vrai", href: "/montage", icon: "🎬", auth: true },
      { name: "Agent Visuel", role: "Films et visuels : styles offerts en cadres, jamais en filtres", href: "/films", icon: "🖼️" },
    ],
  },
  {
    id: "allround",
    title: "Polyvalents",
    agents: [
      { name: "Agent Recherche & Tâches", role: "L'équipe graphe : planifie, cherche, écrit, attend votre accord", href: "/agents", icon: "🔎" },
      { name: "Agent Connaissances", role: "RAG : vos textes retrouvés et cités, rien n'est stocké", href: "/rag", icon: "📚", auth: true },
      { name: "Agent Productivité", role: "Le bureau : 8 rôles, 30 commandes, un reçu par fiche", href: "/bureau", icon: "🗂️" },
      { name: "Agent Communication", role: "L'équipe : 4 agents et leurs ordres, limites écrites", href: "/equipe", icon: "💬" },
      { name: "Agent Pilotage", role: "Le CEO : tout le studio lu d'en haut, graphes publics", href: "/ceo", icon: "🧭" },
    ],
  },
];

export const TEAM_TOTAL = TEAM_GROUPS.reduce((n, g) => n + g.agents.length, 0);
