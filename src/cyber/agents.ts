/* L'agent CYBERSECURITY du propriétaire et ses 8 spécialistes — construits
   sur la carte « Cybersecurity Career Map » fournie par le propriétaire :
   les 8 domaines de la photo deviennent 8 agents, chacun avec UNE tâche,
   des outils réels du dépôt, et sa limite écrite sur sa carte.
 *
 * Règles non négociables :
 *   - Réservé au propriétaire (admin) : la page et l'API refusent tout autre
 *     compte. Aucun visiteur, aucun client ne peut lancer un seul check.
 *   - Défensif et autorisé uniquement : on n'examine que l'actif que le
 *     propriétaire déclare posséder (case à cocher + validation serveur).
 *     Aucun payload d'exploitation, aucun brute-force, aucune cible tierce.
 *   - Chaque résultat vient d'une fonction qui a réellement tourné (audit
 *     HTTP/TLS du dépôt, DNS, extraction déterministe) — jamais d'un modèle
 *     qui « imagine » une faille. */

export type CyberAgentId =
  | "operations"
  | "offensive"
  | "defensive"
  | "cloud"
  | "appsec"
  | "grc"
  | "forensics"
  | "architecture";

export type CyberAgent = {
  id: CyberAgentId;
  n: number;
  name: string;
  nameAr: string;
  roles: string[];
  task: string;
  tools: string[];
  cannot: string;
};

export const CYBER_AGENTS: CyberAgent[] = [
  {
    id: "operations",
    n: 1,
    name: "Security Operations",
    nameAr: "عمليات الأمن",
    roles: ["SOC Analyst", "Security Analyst", "Incident Responder", "Threat Hunter"],
    task: "Surveiller l'actif : disponibilité, temps de réponse, statut HTTP, chaîne de redirections, expiration du certificat — et dire ce qui mérite un incident.",
    tools: ["fetch chronométré (statut + ms)", "suivi des redirections", "certificat TLS (jours restants, émetteur)"],
    cannot: "Il ne voit que l'extérieur public de l'actif : ni vos journaux internes, ni vos alertes SIEM — il ne déclare un incident que sur ce qu'il a mesuré.",
  },
  {
    id: "offensive",
    n: 2,
    name: "Offensive Security — autorisée",
    nameAr: "الأمن الهجومي المأذون",
    roles: ["Penetration Tester", "Red Team Operator", "Security Tester"],
    task: "Chercher, sur VOTRE actif déclaré, ce qu'un attaquant verrait sans aucun payload : fichiers et chemins sensibles exposés (.env, .git, sauvegardes, panneaux d'admin) et leur verdict observé.",
    tools: ["securityAudit.probes (chemins sensibles, verdict exposé/bloqué/absent)", "auditTarget (refus des hôtes privés)"],
    cannot: "Aucune exploitation, aucun payload, aucun mot de passe testé, aucune cible non déclarée : il constate des expositions, il ne casse rien — et ne touchera jamais un site qui n'est pas déclaré vôtre.",
  },
  {
    id: "defensive",
    n: 3,
    name: "Defensive Security",
    nameAr: "الأمن الدفاعي",
    roles: ["Blue Team Analyst", "Detection Engineer", "Security Engineer", "Defensive Security Analyst"],
    task: "Lire les défenses HTTP de l'actif : CSP, HSTS, X-Frame-Options et les autres en-têtes de protection, un par un, avec la preuve de ce que le serveur répond vraiment.",
    tools: ["securityAudit (phase headers)", "en-têtes de réponse observés"],
    cannot: "Il juge les en-têtes servis, pas le WAF ni les règles de détection internes qu'il ne peut pas voir.",
  },
  {
    id: "cloud",
    n: 4,
    name: "Cloud Security",
    nameAr: "أمن السحابة",
    roles: ["Cloud Security Engineer", "Cloud Security Architect", "DevSecOps Engineer", "Cloud Security Analyst"],
    task: "Examiner l'empreinte cloud/DNS du domaine : enregistrements A/AAAA/NS/MX/CAA, et la chaîne e-mail SPF → DKIM → DMARC qui protège (ou non) votre domaine de l'usurpation.",
    tools: ["dns.resolve (A, AAAA, NS, MX, TXT, CAA)", "analyse SPF/DMARC sur les TXT publics"],
    cannot: "Il lit le DNS public uniquement : il n'entre dans aucune console cloud (AWS/Azure/GCP) sans vos clés, et ne devine pas ce qui n'est pas publié.",
  },
  {
    id: "appsec",
    n: 5,
    name: "Application Security",
    nameAr: "أمن التطبيقات",
    roles: ["Application Security Engineer", "Product Security Engineer", "DevSecOps", "Security Code Reviewer"],
    task: "Auditer la surface de l'application servie : cookies de session (Secure, HttpOnly, SameSite), contenu mixte, code tiers sans intégrité, et présence de security.txt / robots.txt.",
    tools: ["securityAudit (phases session + client + supply)", "cookies observés", "lecture /.well-known/security.txt"],
    cannot: "Il audite l'application déployée, pas votre code source : aucune revue de dépôt, aucun test d'injection — il dit ce que le navigateur reçoit, rien de plus.",
  },
  {
    id: "grc",
    n: 6,
    name: "Governance, Risk & Compliance",
    nameAr: "الحوكمة والمخاطر والامتثال",
    roles: ["GRC Analyst", "Risk Analyst", "Security Auditor", "Compliance Specialist"],
    task: "Transformer les mesures des autres agents en carte de conformité : chaque contrôle (chiffrement, en-têtes, e-mail, exposition…) reçoit un statut — conforme, à corriger, ou non vérifiable depuis l'extérieur — et un score.",
    tools: ["règles de conformité déterministes sur les résultats d'audit + DNS", "score pondéré par gravité (WEIGHT)"],
    cannot: "Ce n'est pas une certification : il cartographie des contrôles techniques observés, il ne remplace ni un audit formel (ISO 27001, SOC 2) ni un juriste.",
  },
  {
    id: "forensics",
    n: 7,
    name: "Digital Forensics",
    nameAr: "التحليل الجنائي الرقمي",
    roles: ["Digital Forensics Analyst", "DFIR Analyst", "Cybercrime Investigator", "Incident Investigator"],
    task: "Extraire d'un texte que VOUS collez (journal, e-mail suspect, en-têtes) les indicateurs : IP, domaines, URL, hashs MD5/SHA1/SHA256, e-mails — comptés, dédoublonnés et « défangués » (hxxp, [.]) pour être partagés sans risque.",
    tools: ["extraction déterministe par expressions régulières", "défanging IOC", "comptages par type"],
    cannot: "Il extrait des indicateurs d'un texte fourni : il ne fait pas d'image disque, ne récupère rien de supprimé, et ne conclut pas qui est l'attaquant.",
  },
  {
    id: "architecture",
    n: 8,
    name: "Security Architecture",
    nameAr: "هندسة الأمن",
    roles: ["Security Architect", "Network Security Architect", "Enterprise Security Architect", "Security Consultant"],
    task: "Relire l'ensemble des 7 rapports et produire la feuille de route : quoi corriger en 24 h, en 7 jours, en 30 jours — chaque action attachée au constat qui l'a déclenchée.",
    tools: ["synthèse déterministe des constats (gravité → horizon)", "règles de priorisation du dépôt"],
    cannot: "Il priorise depuis les mesures fournies : il ne redessine pas votre infrastructure interne qu'il n'a jamais vue.",
  },
];

export const CYBER_PARENT = {
  name: "CYBERSECURITY",
  task: "L'orchestrateur du propriétaire : il reçoit l'actif déclaré, distribue le travail aux 8 spécialistes, puis rend un seul rapport signé — score global, constats par agent, feuille de route.",
  cannot:
    "Il n'existe que pour le propriétaire : aucun client ne le voit, aucun visiteur ne le lance. Il reste défensif — un actif non déclaré ou un hôte privé est refusé avant le premier check.",
};

/* Types d'attaques — glossaire défensif du propriétaire : savoir NOMMER une
   attaque pour la reconnaître et s'en défendre. Aucun mode d'emploi : chaque
   entrée donne le signe qui doit alerter et la défense de premier niveau. */
/** Lab personnel isolé du propriétaire (entraînement défensif légal) :
    ses propres machines virtuelles, réseau coupé d'Internet et des autres
    appareils, instantanés avant chaque test, et un rapport qui finit par
    les correctifs — jamais d'outil pointé vers un système tiers. */
export const CYBER_LAB_BLUEPRINT: { step: string; detail: string }[] = [
  { step: "1 · Isoler", detail: "Hyperviseur local (VirtualBox/VMware), réseau du lab en mode interne/host-only : aucune route vers Internet ni vers le réseau de la maison. C'est l'isolement qui rend l'entraînement légal et sûr." },
  { step: "2 · Deux machines", detail: "Une machine « atelier » à jour et une machine « cible d'entraînement » volontairement ancienne, toutes deux à vous ; instantané (snapshot) propre avant chaque session pour revenir en arrière en un clic." },
  { step: "3 · Observer d'abord", detail: "Avant tout test : inventorier ports et services ouverts de la cible (depuis la machine atelier), noter les versions — la moitié du métier est cette lecture, pas l'exploitation." },
  { step: "4 · Tester borné", detail: "Un seul scénario à la fois, sur la cible du lab uniquement, avec journal horodaté de chaque action : ce qui n'est pas journalisé ne peut pas devenir un rapport." },
  { step: "5 · Corriger et prouver", detail: "Chaque constat se termine par le correctif appliqué à la cible (patch, configuration, segmentation) puis le même test relancé : le rapport montre avant/après, pas seulement la faille." },
  { step: "6 · Hygiène", detail: "Snapshots datés, mots de passe du lab uniques et hors gestionnaire principal, et suppression des machines cibles quand l'exercice est fini." },
];

export const CYBER_ATTACK_TYPES: { name: string; ar: string; sign: string; defense: string }[] = [
  { name: "Phishing", ar: "التصيّد بالبريد", sign: "E-mail/message qui pousse à cliquer ou à livrer des identifiants (urgence, autorité, gain).", defense: "Vérifier l'expéditeur réel et le domaine du lien hors du message ; ne jamais saisir d'identifiants depuis un lien reçu." },
  { name: "Vishing", ar: "التصيّد الصوتي", sign: "Appel qui se fait passer pour la banque/l'administration et demande un code ou un virement.", defense: "Raccrocher et rappeler le numéro officiel ; aucun code OTP ne se dicte au téléphone." },
  { name: "Malware / virus", ar: "البرمجيات الخبيثة", sign: "Pièce jointe ou téléchargement inattendu, machine qui ralentit ou se comporte seule.", defense: "Ne pas ouvrir, isoler la machine, analyser avec l'antivirus, restaurer depuis une sauvegarde saine." },
  { name: "SQL Injection", ar: "حقن SQL", sign: "Des champs de formulaire utilisés pour parler à la base de données (erreurs SQL visibles, contournements de login).", defense: "Requêtes paramétrées partout, moindre privilège du compte base, messages d'erreur neutres." },
  { name: "XSS (Cross-Site Scripting)", ar: "حقن نصوص", sign: "Du script injecté dans une page s'exécute chez les visiteurs (contenu affiché non échappé).", defense: "Échapper les sorties, encoder selon le contexte, CSP stricte." },
  { name: "Man-in-the-Middle", ar: "الوسيط الخبيث", sign: "Interception sur un réseau non chiffré (Wi-Fi public, HTTP) : sessions volées ou modifiées.", defense: "HTTPS/HSTS partout, VPN sur réseaux publics, vérifier les alertes de certificat." },
  { name: "Brute Force / Password Attacks", ar: "القوة الغاشمة وكلمات المرور", sign: "Tentatives de connexion massives, comptes verrouillés, connexions impossibles à reconnaître.", defense: "MFA, limitation de débit, mots de passe longs et uniques via gestionnaire, verrouillage progressif." },
  { name: "Spyware / Keylogger", ar: "برامج التجسس", sign: "Logiciel qui enregistre frappes et écrans (installé via pièce jointe ou logiciel « gratuit »).", defense: "Sources logicielles officielles uniquement, antivirus à jour, examiner les programmes au démarrage." },
  { name: "DoS / DDoS", ar: "حجب الخدمة", sign: "Service saturé par un flot de requêtes : lenteur extrême ou indisponibilité sans panne interne.", defense: "CDN/protection anti-DDoS, limitation de débit, plan de continuité et page de statut." },
];
