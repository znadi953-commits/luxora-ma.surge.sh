/* ────────────────────────────────────────────────────────────────────
   Agent « Département Maintenance Industrielle » — module du chat.
   Diagnostic de panne par RÈGLES déterministes (mots-clés pondérés
   FR / AR / darija), jamais présenté comme un modèle : il classe la
   panne (famille, sévérité), propose des causes probables, une
   procédure de réparation étape par étape (sécurité d'abord), les
   outils, les vérifications, et prépare l'alerte équipe (WhatsApp /
   SMS / dashboard) prête à envoyer. Il ne se connecte à aucune machine
   réelle : le technicien reste les mains et les yeux, l'agent est le
   cerveau de triage. ──────────────────────────────────────────────────────────────────── */

export const MAINTENANCE_INTENT =
  /(panne|en panne|maintenance|machine|moteur|capteur|robot industriel|automate|fuite|huile|vérin|verin|pression|hydraulique|disjoncteur|variateur|dépannage|depannage|عطل|صيانة|ماكينة|آلة|محرك|حساس|مكيخدمش|مبغاش يخدم|كيتصوت|عطب|تصليح|réparer la machine)/i;

export type Severity = "CRITIQUE" | "MAJEUR" | "MOYEN" | "MINEUR";
export type Family = {
  id: string;
  label: string;
  icon: string;
  keywords: [string, number][];
  causes: string[];
  checks: string[];
  repair: string[];
  tools: string[];
  parts: string[];
};

export const FAMILIES: Family[] = [
  {
    id: "thermique",
    label: "Surchauffe / thermique",
    icon: "🌡️",
    keywords: [["surchauffe", 3], ["سخونية", 3], ["كيسخن", 3], ["chaud", 2], ["température", 2], ["حرارة", 2], ["fumée", 3], ["دخان", 3], ["brûlé", 3], ["حريق", 2], ["odeur", 1], ["refroidissement", 2], ["ventilateur", 1]],
    causes: ["Ventilation obstruée ou ventilateur de refroidissement arrêté", "Surcharge prolongée du moteur au-delà de son régime nominal", "Manque de lubrifiant ou lubrifiant dégradé", "Température ambiante excessive autour de la machine"],
    checks: ["Mesurer la température au thermomètre infrarouge sur le carter (noter la valeur)", "Vérifier que les grilles d'aération sont libres et le ventilateur tourne", "Contrôler le niveau et l'état du lubrifiant", "Comparer le courant absorbé à la plaque signalétique"],
    repair: ["Laisser refroidir complètement avant toute intervention mécanique", "Nettoyer grilles, filtres et ailettes ; dégager l'espace autour de la machine", "Remettre le lubrifiant au niveau avec la référence constructeur", "Redémarrer à vide 10 minutes en surveillant la montée en température"],
    tools: ["Thermomètre infrarouge", "Pince ampèremétrique", "Soufflette / brosse", "Lubrifiant constructeur"],
    parts: ["Ventilateur de refroidissement", "Filtre à air", "Sonde de température"],
  },
  {
    id: "electrique",
    label: "Électrique / alimentation",
    icon: "⚡",
    keywords: [["électrique", 2], ["كهرباء", 3], ["courant", 2], ["disjoncteur", 3], ["كيطيح", 2], ["fusible", 3], ["court-circuit", 3], ["étincelle", 3], ["شرر", 3], ["câble", 2], ["tension", 2], ["prise", 1], ["aliment", 1], ["démarre pas", 2], ["مبغاش يخدم", 2], ["ne démarre", 2], ["aucun voyant", 2]],
    causes: ["Protection déclenchée (disjoncteur, thermique moteur) après une surcharge", "Câble d'alimentation ou de puissance endommagé, borne desserrée", "Fusible grillé sur le circuit de commande", "Contacteur ou relais thermique défaillant"],
    checks: ["Noter quel organe a déclenché (disjoncteur, différentiel, thermique) AVANT de réarmer", "Inspecter visuellement câbles et borniers (trace de chauffe, odeur)", "Mesurer la tension d'alimentation aux bornes (multimètre, par un habilité)", "Tester la continuité des fusibles du circuit de commande"],
    repair: ["Ne jamais réarmer plus d'une fois sans avoir trouvé la cause", "Remplacer tout câble ou borne marqué par la chauffe, serrer au couple", "Remplacer le fusible par la même référence exacte, jamais plus fort", "Réarmer, démarrer à vide, mesurer le courant sur chaque phase"],
    tools: ["Multimètre", "Pince ampèremétrique", "Tournevis d'électricien isolés", "Fusibles de rechange (mêmes références)"],
    parts: ["Fusible de commande", "Contacteur", "Relais thermique"],
  },
  {
    id: "capteur",
    label: "Capteur / détection",
    icon: "📡",
    keywords: [["capteur", 3], ["كابتر", 3], ["sensor", 3], ["sonde", 2], ["حساس", 3], ["détecte", 2], ["detection", 2], ["signal", 2], ["lecture", 1], ["fausse alarme", 2], ["ne voit pas", 2], ["مكايشوفش", 2], ["cellule", 2], ["encodeur", 2], ["fin de course", 2]],
    causes: ["Capteur encrassé, désaligné ou desserré par les vibrations", "Câble de signal coupé ou connecteur oxydé", "Capteur arrivé en fin de vie (dérive des mesures)", "Paramètre de seuil modifié ou perdu dans l'automate"],
    checks: ["Observer la LED du capteur : réagit-elle au passage de la pièce ?", "Nettoyer la face de détection et vérifier l'alignement et la distance", "Contrôler la tension d'alimentation du capteur et l'état du connecteur", "Lire la valeur brute dans l'automate/HMI et la comparer au réel"],
    repair: ["Repositionner et resserrer le capteur à la distance constructeur", "Remplacer le câble ou le connecteur si le signal est intermittent", "Échanger avec un capteur identique connu bon pour trancher", "Refaire l'apprentissage / le réglage du seuil selon la notice"],
    tools: ["Multimètre", "Clés de réglage", "Chiffon + nettoyant contacts", "Capteur de rechange identique"],
    parts: ["Capteur (même référence)", "Connecteur M8/M12", "Câble de signal"],
  },
  {
    id: "moteur",
    label: "Moteur / entraînement",
    icon: "🔩",
    keywords: [["moteur", 3], ["موطور", 3], ["محرك", 3], ["motor", 3], ["cale", 2], ["calé", 2], ["tourne pas", 2], ["مكيدورش", 3], ["rotation", 1], ["variateur", 2], ["démarrage", 1], ["couple", 1], ["grogn", 2], ["ronron", 1]],
    causes: ["Moteur alimenté mais bloqué mécaniquement (charge coincée)", "Condensateur de démarrage fatigué (monophasé) ou phase manquante (triphasé)", "Variateur en défaut (code erreur à relever sur l'afficheur)", "Roulements moteur grippés en fin de vie"],
    checks: ["Relever le code erreur exact du variateur avant de couper l'alimentation", "Vérifier à la main (machine consignée) si l'arbre tourne librement", "Mesurer les trois phases et le courant au démarrage", "Écouter : le moteur grogne sans lancer = piste alimentation/condensateur"],
    repair: ["Libérer la charge coincée et vérifier ce qui l'a bloquée", "Remplacer le condensateur par la même capacité (µF) si le test le condamne", "Traiter le code variateur selon sa table constructeur, un défaut à la fois", "Si l'arbre est dur ou bruyant à la main : dépose et roulements à prévoir"],
    tools: ["Pince ampèremétrique", "Multimètre", "Clés de dépose", "Condensateur de même capacité"],
    parts: ["Condensateur de démarrage", "Roulements moteur", "Variateur (si confirmé)"],
  },
  {
    id: "mecanique",
    label: "Mécanique / transmission",
    icon: "⚙️",
    keywords: [["vibration", 3], ["vibre", 3], ["كيتهز", 2], ["bruit", 3], ["كيتصوت", 3], ["صداع", 2], ["courroie", 3], ["سيور", 3], ["chaîne", 2], ["roulement", 3], ["palier", 2], ["jeu", 2], ["usure", 2], ["cassé", 3], ["مكسور", 3], ["fissure", 2], ["mécanique", 2], ["ميكانيك", 2], ["claque", 2], ["grince", 2]],
    causes: ["Roulement ou palier en fin de vie (jeu, bruit qui augmente avec la vitesse)", "Courroie détendue, craquelée ou désalignée", "Déséquilibre ou fixation desserrée par les vibrations", "Corps étranger ou pièce cassée dans la transmission"],
    checks: ["Localiser le bruit à l'oreille / au stéthoscope mécanique, zone par zone", "Machine consignée : chercher le jeu à la main sur arbres et paliers", "Inspecter courroies et chaînes (craquelures, tension, alignement)", "Vérifier le serrage des fixations et des carters"],
    repair: ["Remplacer le roulement condamné (jamais de graissage miracle sur un roulement bruyant)", "Retendre ou remplacer la courroie, aligner les poulies au réglet", "Resserrer au couple et marquer les vis au vernis de contrôle", "Essai progressif : à vide, puis en charge, en écoutant le retour du bruit"],
    tools: ["Stéthoscope mécanique", "Clés et douilles", "Tensiomètre de courroie ou réglet", "Extracteur de roulements"],
    parts: ["Roulement (référence gravée)", "Courroie (même profil)", "Chaîne / maillon"],
  },
  {
    id: "fluides",
    label: "Hydraulique / pneumatique",
    icon: "💧",
    keywords: [["hydraulique", 3], ["pression", 2], ["ضغط", 2], ["fuite", 3], ["كيسيل", 3], ["تسرب", 3], ["huile", 2], ["زيت", 2], ["vérin", 3], ["pompe", 2], ["air comprimé", 2], ["هواء", 2], ["flexible", 2], ["joint", 2], ["lent", 1]],
    causes: ["Flexible ou raccord fatigué qui fuit sous pression", "Joint de vérin usé (fuite interne : le vérin dérive)", "Niveau d'huile bas ou huile polluée, filtre colmaté", "Pression d'air insuffisante (compresseur, purge, fuite réseau)"],
    checks: ["Repérer la fuite à sec (carton propre sous la zone, jamais la main sous pression)", "Lire les manomètres et comparer aux valeurs de réglage", "Contrôler niveau et aspect de l'huile (couleur, particules)", "Écouter les fuites d'air et vérifier les purges du traitement d'air"],
    repair: ["Dépressuriser complètement le circuit avant d'ouvrir un raccord", "Remplacer le flexible/joint par la même référence de pression", "Faire l'appoint ou la vidange avec l'huile préconisée, changer le filtre", "Remettre en pression progressivement et contrôler l'étanchéité à charge"],
    tools: ["Manomètre de contrôle", "Clés plates", "Carton de détection", "Joints et flexibles de rechange"],
    parts: ["Flexible hydraulique", "Kit joints de vérin", "Filtre hydraulique"],
  },
  {
    id: "automatisme",
    label: "Automatisme / robot / programme",
    icon: "🤖",
    keywords: [["automate", 3], ["plc", 3], ["programme", 2], ["robot", 3], ["روبوت", 3], ["erreur", 1], ["alarme", 2], ["code", 1], ["écran", 1], ["hmi", 2], ["arrêt cycle", 2], ["cycle", 1], ["séquence", 2], ["bloqué", 2], ["مبلوكي", 2], ["logiciel", 1]],
    causes: ["Condition de cycle non remplie (capteur, sécurité, présence pièce)", "Alarme de sécurité active (porte, arrêt d'urgence, barrière)", "Dérive d'un paramètre ou recette modifiée", "Défaut de communication (câble réseau, connecteur, switch)"],
    checks: ["Relever le message/code d'alarme EXACT affiché, avec l'heure", "Vérifier la chaîne des sécurités : arrêts d'urgence, portes, barrières", "Dans la vue diagnostic de l'automate, trouver l'étape du cycle qui attend", "Contrôler les voyants de communication des modules déportés"],
    repair: ["Remettre la condition manquante (pièce, capteur, fermeture) avant tout reset", "Acquitter le défaut, relancer UN cycle à vide en vitesse réduite si possible", "Ne modifier un paramètre qu'après avoir noté sa valeur d'origine", "Si le défaut revient au même pas : remonter au capteur ou à l'actionneur de ce pas"],
    tools: ["HMI / vue diagnostic automate", "Notice des codes d'alarme", "Multimètre", "Câble réseau de rechange"],
    parts: ["Module d'E/S (si confirmé)", "Câble de communication", "Interrupteur de sécurité"],
  },
];

const CRITICAL_WORDS = ["fumée", "دخان", "étincelle", "شرر", "brûlé", "حريق", "court-circuit", "blessé", "إصابة", "explosion", "fuite importante", "huile partout", "câble fondu"];
const MAJOR_WORDS = ["arrêt complet", "arrêtée", "توقفت", "ne démarre", "مبغاش يخدم", "لا يشتغل", "panne totale", "production arrêtée", "bloquée", "مبلوكية", "aucun voyant", "morte"];
const MINOR_WORDS = ["voyant", "léger", "légèrement", "petit bruit", "parfois", "de temps en temps", "qualité"];

function norm(t: string): string {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export type Diagnosis = {
  family: Family;
  score: number;
  severity: Severity;
  severityWhy: string;
  errorCodes: string[];
  machine: string;
  location: string;
};

export function diagnoseMaintenance(text: string): Diagnosis {
  const q = norm(text);
  let best = FAMILIES[5]; // mécanique par défaut (la plus fréquente en atelier)
  let bestScore = -1;
  for (const f of FAMILIES) {
    let score = 0;
    for (const [kw, w] of f.keywords) if (q.includes(norm(kw))) score += w;
    if (score > bestScore) { bestScore = score; best = f; }
  }
  const has = (list: string[]) => list.some((w) => q.includes(norm(w)));
  let severity: Severity = "MOYEN";
  let severityWhy = "Panne dégradante ou intermittente : à traiter dans la journée, machine sous surveillance.";
  if (has(CRITICAL_WORDS)) {
    severity = "CRITIQUE";
    severityWhy = "Signal de danger (fumée, étincelles, brûlé, fuite majeure ou risque de personne) : arrêt immédiat, zone sécurisée, intervention habilitée uniquement.";
  } else if (has(MAJOR_WORDS)) {
    severity = "MAJEUR";
    severityWhy = "Machine arrêtée ou fonction perdue : production impactée, intervention prioritaire du technicien.";
  } else if (has(MINOR_WORDS)) {
    severity = "MINEUR";
    severityWhy = "Défaut sans arrêt : à planifier, surveiller l'évolution à chaque prise de poste.";
  }
  const errorCodes = [...text.matchAll(/\b([A-Z]{1,3}[- ]?\d{2,5}|\d{3,5})\b/g)].map((m) => m[1]).slice(0, 3);
  const machine = (/(?:machine|آلة|ماكينة|ligne|robot)\s*[:\-]?\s*([A-Za-z0-9\u0600-\u06FF _-]{2,30})/i.exec(text)?.[1] ?? "").trim();
  const location = (/(?:atelier|ligne|zone|بلاصة|مكان|poste)\s*[:\-]?\s*([A-Za-z0-9\u0600-\u06FF _-]{2,30})/i.exec(text)?.[1] ?? "").trim();
  return { family: best, score: Math.max(0, bestScore), severity, severityWhy, errorCodes, machine, location };
}

export function maintenanceAlert(d: Diagnosis, reporter: string): { whatsapp: string; sms: string; dashboard: Record<string, string> } {
  const when = new Date().toISOString().slice(0, 16).replace("T", " ");
  const whatsapp =
    `🔧 *ALERTE MAINTENANCE — ${d.severity}*\n` +
    `Machine : ${d.machine || "[à préciser]"}\nEmplacement : ${d.location || "[à préciser]"}\n` +
    `Famille probable : ${d.family.icon} ${d.family.label}\n` +
    (d.errorCodes.length ? `Codes relevés : ${d.errorCodes.join(", ")}\n` : "") +
    `Signalé par : ${reporter || "opérateur atelier"}\nHeure (UTC) : ${when}\n` +
    `Première action : ${d.severity === "CRITIQUE" ? "ARRÊT immédiat + consignation, ne pas redémarrer." : "Diagnostic étape 1 du rapport Département Maintenance Industrielle."}`;
  const sms = `MAINTENANCE ${d.severity} — ${d.machine || "machine ?"} (${d.location || "lieu ?"}) : ${d.family.label}. ${d.severity === "CRITIQUE" ? "ARRET immediat." : "Technicien demande."} ${when} UTC`;
  return {
    whatsapp,
    sms: sms.slice(0, 320),
    dashboard: {
      agent: "Département Maintenance Industrielle",
      severite: d.severity,
      famille: d.family.label,
      machine: d.machine || "[à préciser]",
      emplacement: d.location || "[à préciser]",
      codes: d.errorCodes.join(", ") || "—",
      heure_utc: when,
      statut: "ouvert",
    },
  };
}

export function formatMaintenanceReport(text: string, reporter = ""): string {
  const d = diagnoseMaintenance(text);
  const f = d.family;
  const alert = maintenanceAlert(d, reporter);
  const sevIcon = { CRITIQUE: "🔴", MAJEUR: "🟠", MOYEN: "🟡", MINEUR: "🟢" }[d.severity];
  const lines = [
    `## 🔧 Département Maintenance Industrielle — rapport de diagnostic`,
    ``,
    `**Signalement reçu :** « ${text.slice(0, 220)} »`,
    `**Famille probable :** ${f.icon} ${f.label} (score de correspondance : ${d.score})`,
    `**Sévérité :** ${sevIcon} **${d.severity}** — ${d.severityWhy}`,
    ...(d.errorCodes.length ? [`**Codes relevés dans le message :** ${d.errorCodes.join(", ")} — notez-les avant tout reset, ils orientent le constructeur.`] : []),
    ``,
    `### ⚠️ Étape 0 — Sécurité, avant tout le reste`,
    `1. Arrêter la machine par son arrêt normal, puis ouvrir le sectionneur.`,
    `2. Consigner : cadenas personnel + étiquette « maintenance en cours » (LOTO). Vérifier l'absence d'énergie (électrique, pneumatique, hydraulique, gravité).`,
    `3. Si fumée, étincelles ou odeur de brûlé : ne pas redémarrer, éloigner, appeler l'habilitation électrique.`,
    ``,
    `### 🔍 Étape 1 — Diagnostic (dans cet ordre)`,
    ...f.checks.map((c, i) => `${i + 1}. ${c}`),
    ``,
    `**Causes les plus probables :**`,
    ...f.causes.map((c) => `- ${c}`),
    ``,
    `### 🛠️ Étape 2 — Réparation guidée`,
    ...f.repair.map((c, i) => `${i + 1}. ${c}`),
    ``,
    `**Outils à préparer :** ${f.tools.join(" · ")}`,
    `**Pièces suspectes (à vérifier avant de commander) :** ${f.parts.join(" · ")}`,
    ``,
    ...(d.family.id === "automatisme" || /(programme|plc|automate|code erreur|logiciel)/i.test(text)
      ? [
          ``,
          `### 🤖 Mode Automaticien — programme machine / robot`,
          `Si la panne vient du PROGRAMME (automate, robot, commande) et pas de la pièce :`,
          `1. Collez ici le code d'alarme exact, le journal d'erreurs exporté, ou l'extrait du programme suspect — l'analyse repart de ces pièces, jamais de mémoire.`,
          `2. Fautes cherchées en premier : bloc de contrôle non fermé (IF/FOR/WHILE sans fin), boucle sans condition de sortie ni timeout, condition de cycle qui attend un capteur, paramètre modifié sans trace, traitement de sécurité absent.`,
          `3. Toute correction est livrée comme PATCH PROPOSÉ (avant/après, ligne par ligne) que l'automaticien relit et valide — jamais d'application automatique sur une machine en marche : modifier un programme en cours d'exécution peut créer un mouvement imprévu.`,
          `4. Le rapport dit, faute par faute, « en ligne possible » ou « arrêt requis » ; quand l'arrêt est requis, il est requis — le zéro-arrêt n'est pas promis.`,
          `5. Surveillance continue : le programme installable de l'agent (poste du technicien, lecture seule) surveille le dossier des journaux exportés et remonte chaque nouvelle alarme avec ce même diagnostic.`,
        ]
      : []),
    `### ✅ Étape 3 — Remise en service`,
    `1. Retirer la consignation dans l'ordre inverse, prévenir l'opérateur.`,
    `2. Essai à vide, puis en charge réduite, en surveillant le symptôme d'origine.`,
    `3. Si le défaut revient : ne pas insister — escalader avec ce rapport et les codes relevés vers le constructeur ou le technicien senior.`,
    ``,
    `### 🧾 Étape 4 — Ordre de travail généré automatiquement`,
    `**${workOrder(d).id}** — actif : ${d.machine || "[machine à préciser]"} (${d.location || "[emplacement à préciser]"}) · priorité : ${d.severity} · fenêtre optimale : ${workOrder(d).window}.`,
    `Profil à affecter : ${workOrder(d).skill}. Pièces à pré-positionner AVANT de partir (zéro aller-retour atelier) : ${f.parts.join(" · ")}.`,
    `À clôturer sur place : heure d'arrêt, cause racine CONFIRMÉE (pas seulement probable), pièce changée oui/non, durée réelle d'intervention — c'est cet historique qui repère les machines « récidivistes ».`,
    ``,
    `### 📣 Étape 5 — Alerte équipe (prête à envoyer)`,
    `**WhatsApp / SMS (copiez-collez, ou branchez votre numéro d'équipe) :**`,
    "```",
    alert.whatsapp,
    "```",
    `**SMS court :** ${alert.sms}`,
    `**Entrée dashboard :** \`${JSON.stringify(alert.dashboard)}\``,
    ``,
    `_Agent Département Maintenance Industrielle — diagnostic par règles documentées (mots-clés FR/AR/darija), pas un modèle prédictif : il trie et guide, le technicien confirme toujours sur la machine. Pour brancher l'alerte automatique (votre passerelle SMS/WhatsApp ou votre GMAO), le technicien intégrateur utilise le format dashboard ci-dessus._`,
  ];
  return lines.join("\n");
}

/* ── Ordre de travail (work order) généré automatiquement ─────────────
   La pièce qui manquait face aux GMAO : dès le diagnostic, un OT complet
   et numéroté — actif, fenêtre optimale selon la sévérité, profil du
   technicien, pièces à pré-positionner, champs de clôture (cause racine
   confirmée, temps d'arrêt) pour nourrir l'historique. */
export function workOrder(d: Diagnosis): { id: string; window: string; skill: string } {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  let h = 0;
  const seed = `${d.family.id}|${d.machine}|${d.severity}`;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const id = `OT-${day}-${String(h % 10000).padStart(4, "0")}`;
  const window =
    d.severity === "CRITIQUE" ? "IMMÉDIATE — arrêt en cours, intervention dès consignation signée" :
    d.severity === "MAJEUR" ? "Sous 24 h — avant la prochaine reprise de production" :
    d.severity === "MOYEN" ? "Prochain arrêt planifié (ou fenêtre de production creuse sous 7 jours)" :
    "Prochaine maintenance préventive programmée — regrouper avec les autres MINEUR de la même machine";
  const skill =
    d.family.id === "electrique" || d.family.id === "thermique" ? "Technicien habilité électricité (BR/BC selon réseau)" :
    d.family.id === "automatisme" ? "Automaticien (ou technicien formé à la console du contrôleur)" :
    d.family.id === "fluides" ? "Technicien mécanique/hydraulique" :
    "Technicien de maintenance polyvalent";
  return { id, window, skill };
}
