import { diagnoseMaintenance, formatMaintenanceReport } from "./maintenance";

/* 🧩 Agent « Root-Cause Fixer » multi-domaines — la version terrestre du
   prototype reçu : le prototype répondait des phrases toutes faites par
   domaine et prétendait agir tout seul sur les machines (« réduire la
   charge automatiquement »). Ici : (1) le domaine est détecté depuis le
   symptôme, (2) l'analyse suit une méthode nommée (5 Pourquoi + causes
   classées par les mots du signalement), (3) le correctif est toujours un
   PATCH/ACTION PROPOSÉ qu'un humain valide — jamais d'ordre automatique à
   une machine, un serveur ou un modèle en production. Le domaine industriel
   réutilise le diagnostic maintenance existant (règles documentées). */

export const ROOTCAUSE_INTENT =
  /(root cause|cause racine|سبب جذري|السبب الجذري|diagnostic.*(panne|bug|dérive|drift)|analyse.*cause|memory leak|تسريب الذاكرة|fuite mémoire|dérive du modèle|derive du modele|drift|vibration.*(structure|bâtiment|batiment|pont)|fissure)/i;

export type Domain = "industrial" | "programming" | "engineering" | "ai";

/* Garde anti-collision (M3, défaut A1 du token 106) : une question AGENTS /
   LOGICIEL qui contient par hasard « cause racine » ne doit jamais être
   capturée par le diagnostic maintenance industriel. Le contexte logiciel
   fort + absence de signal industriel = on laisse le chat normal répondre. */
const SOFTWARE_CONTEXT =
  /(multi-?agents?|\bagents?\b|planner|critic|orchestrat|llm|prompt|agentique|boucle infinie|délégu|delegu|typescript|javascript|python|fonction|async|await|api|serveur|server|déploiement|deploiement|github|code|logiciel|software|application|base de données|database)/i;
const INDUSTRIAL_SIGNAL =
  /(moteur|machine|vibr|piston|roulement|pompe|compresseur|four|chaudière|chaudiere|surchauffe|température moteur|temperature moteur|atelier|usine|convoyeur|hydraulique|pneumatique|محرك|آلة|اهتزاز|مصنع)/i;

export function isSoftwareContext(text: string): boolean {
  return SOFTWARE_CONTEXT.test(text);
}
export function isIndustrialSignal(text: string): boolean {
  return INDUSTRIAL_SIGNAL.test(text);
}
/** true = le branchement Root-Cause industriel a le droit d'intercepter. */
export function rootCauseMayIntercept(text: string): boolean {
  return !(isSoftwareContext(text) && !isIndustrialSignal(text));
}

export function detectDomain(text: string): Domain {
  if (/(multi-?agents?|planner|critic|llm|prompt|agentique|boucle infinie)/i.test(text)) return "ai";
  if (/(memory leak|fuite mémoire|تسريب الذاكرة|stack trace|exception|crash|latence|timeout|api|serveur|code|bug|fonction|socket|garbage collector|heap|processus qui (monte|gonfle))/i.test(text)) return "programming";
  if (/(dérive|derive|drift|précision du modèle|precision du modele|accuracy|faux positifs|hallucin|modèle.*(chute|baisse|dégrad)|model.*(drift|accuracy))/i.test(text)) return "ai";
  if (/(vibration|fissure|structure|béton|beton|pont|poutre|dalle|fondation|اهتزاز|تشقق|هيكل|خرسانة)/i.test(text)) return "engineering";
  return "industrial";
}

type CauseSet = { causes: [string, string][]; tests: string[]; fix: string[] };

const PROGRAMMING: Record<string, CauseSet> = {
  memory: {
    causes: [["Rétention de références", "caches/listeners/closures qui gardent les objets en vie"], ["Connexions non fermées", "sockets, fichiers, curseurs ouverts sans libération"], ["File/queue sans borne", "les tâches s'accumulent plus vite qu'elles ne se vident"], ["Allocation dans une boucle chaude", "objets créés par requête et jamais relâchés"]],
    tests: ["Comparer la heap sur 1 h à charge constante (elle doit plafonner, pas grimper en ligne)", "Compter les descripteurs ouverts (sockets/fichiers) avant/après 100 requêtes", "Chercher un heap snapshot : qui retient les objets dominants"],
    fix: ["PATCH PROPOSÉ : borner la file/cache (taille max + éviction), fermer chaque ressource dans un bloc finally/using", "Ajouter une alerte sur la pente mémoire (pas seulement le seuil) : c'est la pente qui annonce la fuite", "Valider en staging sous la même charge avant production — un redémarrage masque la fuite, il ne la corrige pas"],
  },
  crash: {
    causes: [["Entrée non validée", "une valeur limite (null, vide, géante) atteint le code"], ["Course de concurrence", "deux exécutions touchent le même état partagé"], ["Dépendance défaillante", "timeout absent : un service lent devient un crash en cascade"], ["Régression récente", "le crash suit un déploiement ou une migration de données"]],
    tests: ["Relire la stack trace : première frame du code maison, pas la dernière", "Reproduire avec le payload/log exact, en local ou staging", "Vérifier ce qui a changé dans les 24 h avant le premier crash (déploiement, config, données)"],
    fix: ["PATCH PROPOSÉ : valider l'entrée au bord, timeout + retry borné sur l'appel fautif, garde sur l'état partagé", "Ajouter le cas fautif comme test de non-régression avant de déployer", "Déployer en canary : le crash doit disparaître sur le petit périmètre avant le reste"],
  },
  generic: {
    causes: [["Changement récent", "déploiement, configuration ou données — la cause n°1 des pannes logicielles"], ["Ressource saturée", "CPU, mémoire, disque ou connexions au plafond"], ["Dépendance externe", "le service d'à côté répond mal ou lentement"], ["Erreur de configuration", "variable d'environnement, certificat, DNS, horloge"]],
    tests: ["Lire les logs horodatés autour du premier symptôme (pas les derniers)", "Vérifier les métriques de ressource sur la même fenêtre temporelle", "Tester la dépendance soupçonnée isolément, depuis la même machine"],
    fix: ["PATCH PROPOSÉ ciblé sur la cause confirmée — jamais trois changements à la fois", "Un seul changement, mesuré avant/après sur la métrique du symptôme", "Si la cause reste non confirmée : retour arrière (rollback) du dernier changement plutôt qu'un correctif au hasard"],
  },
};

const ENGINEERING: CauseSet = {
  causes: [["Résonance", "une excitation (machine tournante, vent, trafic) proche de la fréquence propre"], ["Charge nouvelle", "équipement ou usage ajouté sans revérification du calcul"], ["Appui dégradé", "tassement, corrosion, rotule ou joint hors tolérance"], ["Défaut d'exécution", "ferraillage, enrobage ou serrage non conformes au plan"]],
  tests: ["Mesurer : amplitude ET fréquence des vibrations, à charge connue, comparées à l'état de référence", "Inspection visuelle instrumentée : jauges de fissure, niveau, aplomb — des mesures, pas des impressions", "Relire le dernier changement de charge ou d'exploitation avant le symptôme"],
  fix: ["ACTION PROPOSÉE immédiate et sûre : réduire/interdire la charge sur la zone et baliser — aucune « redistribution automatique » des efforts n'existe sans étude", "Faire trancher par un bureau d'études structure : ce rapport trie et documente, il ne certifie pas un ouvrage", "Ne rouvrir à la charge normale que sur levée écrite du doute par l'ingénieur responsable"],
};

const AI: CauseSet = {
  causes: [["Dérive des données (data drift)", "les entrées réelles ne ressemblent plus aux données d'entraînement"], ["Dérive de concept", "le monde a changé : ce qu'il faut prédire n'a plus la même règle"], ["Fuite ou bug de pipeline", "une feature calculée différemment en production et en entraînement"], ["Boucle de rétroaction", "le modèle influence les données qu'il recevra demain"]],
  tests: ["Comparer la distribution des features production vs entraînement (même fenêtre, mêmes définitions)", "Mesurer la performance sur un échantillon RÉCENT étiqueté à la main — pas sur le vieux jeu de test", "Vérifier feature par feature : parité stricte entre le code d'entraînement et celui de production"],
  fix: ["ACTION PROPOSÉE : geler la promotion du modèle, revenir à la dernière version stable connue (rollback documenté)", "Ré-entraîner seulement après avoir nommé la dérive : ré-entraîner sur des données pourries industrialise l'erreur", "Ajouter une surveillance permanente : distribution des entrées + performance sur échantillon frais, alertée sur la pente"],
};

function pickProgramming(text: string): CauseSet {
  if (/(memory|mémoire|memoire|heap|تسريب|ذاكرة)/i.test(text)) return PROGRAMMING.memory;
  if (/(crash|exception|stack|plante|طاح|خطأ)/i.test(text)) return PROGRAMMING.crash;
  return PROGRAMMING.generic;
}

export function formatRootCauseReport(text: string): string {
  const domain = detectDomain(text);
  if (domain === "industrial") {
    const d = diagnoseMaintenance(text);
    const whys = [
      `Pourquoi ce symptôme ? → la famille la plus probable est « ${d.family.label} » (preuves : les mots du signalement, score ${d.score}).`,
      `Pourquoi cette famille ? → causes candidates : ${d.family.causes.slice(0, 2).join(" ; ")}.`,
      `Pourquoi cette cause plutôt qu'une autre ? → elle se tranche par les vérifications de l'étape 1, dans l'ordre, pas à l'intuition.`,
      `Pourquoi maintenant ? → chercher le changement récent : pièce usée arrivée en fin de vie, réglage modifié, charge nouvelle.`,
      `Pourquoi le système ne l'a-t-il pas vu venir ? → c'est la question qui produit la prévention : surveillance ou contrôle à ajouter, écrit dans l'ordre de travail.`,
    ];
    return [
      "🧩 **Agent Root-Cause Fixer — domaine : industriel** (analyse calculée par `formatRootCauseReport` ; le diagnostic complet suit la méthode de l'agent Maintenance).",
      "",
      "### 🎯 Chaîne des 5 Pourquoi (à confirmer sur la machine)",
      ...whys.map((w, i) => `${i + 1}. ${w}`),
      "",
      "_Règle non négociable : aucun ordre automatique à la machine. L'étape 0 du rapport ci-dessous (arrêt + consignation) précède tout, et chaque correction reste validée par le technicien._",
      "",
      "---",
      formatMaintenanceReport(text),
    ].join("\n");
  }
  const set = domain === "programming" ? pickProgramming(text) : domain === "engineering" ? ENGINEERING : AI;
  const label = { programming: "💻 programmation", engineering: "🏗️ ingénierie / structure", ai: "🤖 système IA" }[domain];
  return [
    `🧩 **Agent Root-Cause Fixer — domaine : ${label}** (analyse par règles depuis votre symptôme, méthode 5 Pourquoi + causes classées ; correctif PROPOSÉ, jamais appliqué tout seul).`,
    "",
    `**Symptôme reçu :** « ${text.slice(0, 220)} »`,
    "",
    "### 🔍 Causes racines candidates (par probabilité, à trancher par les tests)",
    ...set.causes.map(([c, why], i) => `${i + 1}. **${c}** — ${why}`),
    "",
    "### 🧪 Tests qui tranchent (dans cet ordre)",
    ...set.tests.map((t, i) => `${i + 1}. ${t}`),
    "",
    "### 🎯 Chaîne des 5 Pourquoi (le raisonnement à compléter avec vos mesures)",
    "1. Pourquoi le symptôme apparaît-il ? → la cause candidate n°1 ci-dessus, jusqu'à preuve contraire.",
    "2. Pourquoi cette cause est-elle présente ? → chercher le changement ou l'usure qui l'a introduite (quoi, quand, par qui).",
    "3. Pourquoi ce changement n'a-t-il rien déclenché ? → le contrôle, le test ou l'alerte qui aurait dû le voir.",
    "4. Pourquoi ce contrôle manquait-il ? → processus : revue, définition de fini, surveillance — rarement une personne.",
    "5. Pourquoi corriger là plutôt qu'ailleurs ? → le correctif durable agit sur le niveau 3–4, le correctif rapide sur le niveau 1 ; les deux sont écrits, datés et attribués.",
    "",
    "### 🛠️ Correctif proposé (à valider humainement avant application)",
    ...set.fix.map((f, i) => `${i + 1}. ${f}`),
    "",
    domain === "engineering"
      ? "_Limite ferme : ce rapport trie et documente. Un ouvrage ne se « répare » pas depuis un chat — ingénieur structure responsable, mesures au dossier, décision écrite._"
      : "_Limite : si les tests ne confirment aucune cause, on escalade avec ce rapport plutôt que d'appliquer un correctif au hasard — un fix sans cause confirmée devient la prochaine panne._",
  ].join("\n");
}
