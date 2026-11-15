import type { Lang } from "@/i18n/lang";
import type { RoleId } from "./roles";

/* Le plan SaaS — huit phases, un agent par phase.
 *
 * C'est la réponse à la demande « khdmo 3la SaaS, kola wahd ytkalf bi mohima » : le brief est découpé
 * en huit phases, chaque phase a **un propriétaire unique** dans le bureau, et chaque tâche porte un
 * critère d'acceptation vérifiable — pas « ça marche ».
 *
 * Deux règles tenues ici, dans les données elles-mêmes :
 *   1. un chiffre que personne n'a vérifié n'est pas écrit : il est `[to fill]`, et la phase dit
 *      combien il en reste ;
 *   2. une phase se termine par trois lignes : fait / reste / ce qui peut tout faire échouer.
 *
 * Ce fichier ne calcule rien : il écrit ce qui doit être décidé, qui le décide, et à quoi on
 * reconnaîtra que c'est fait. Les chiffres réels (prix, taux, tarifs des fournisseurs) restent dehors
 * tant qu'ils ne sont pas vérifiés — c'est le point du `[to fill]`.
 */

export type Task = {
  /** one line, one task */
  tache: string;
  /** days, an estimate — marked as such, never a promise */
  effort: string;
  /** what "done" means, checkable by someone else */
  critere: string;
};

export type Phase = {
  id: string;
  num: number;
  /** who owns it in the office — exactly one agent */
  owner: RoleId;
  title: Record<Lang, string>;
  /** the question this phase must answer, in one line */
  mission: Record<Lang, string>;
  tasks: Task[];
  /** every figure that is NOT verified — written as [to fill], never guessed */
  fill: string[];
  /** what the repo already proves, if anything — so the phase doesn't re-ask what is known */
  known: string[];
  /** the pieces the brief asks for by name (the 10 questions, the 3 price models, the message) */
  detail?: { titre: string; lignes: string[] }[];
  /** the three closing lines the brief demands */
  fait: string;
  reste: string;
  risque: string;
};

export const PHASES: Phase[] = [
  {
    id: "validation",
    num: 0,
    owner: "chercheuse",
    title: { fr: "Validation", en: "Validation", ar: "التحقق" },
    mission: {
      fr: "Dix utilisateurs réels, dix questions, un seul écran : est-ce que quelqu'un paie pour ça ?",
      en: "Ten real users, ten questions, one screen: will anyone pay for this?",
      ar: "عشرة مستخدمين حقيقيين، عشرة أسئلة، شاشة واحدة: هل سيدفع أحد مقابل هذا؟",
    },
    tasks: [
      { tache: "10 entretiens de 20 min, les 10 mêmes questions, dans la langue de la personne", effort: "3 j", critere: "10 comptes rendus écrits, les 10 questions posées à chacun, aucune question sautée" },
      { tache: "La plus petite version utile : 1 écran, 1 action (papier ou Figma)", effort: "1 j", critere: "un utilisateur de la niche accomplit l'action en moins de 60 s sur un Android 9, chronométré" },
      { tache: "Écrire les deux signaux avant de coder", effort: "0,5 j", critere: "le signal GO et le signal STOP sont écrits, datés, et personne ne peut les changer après coup" },
      { tache: "Écrire ce qui tuerait l'idée", effort: "0,5 j", critere: "une liste de 3 causes de mort, chacune avec la façon de la détecter en une semaine" },
    ],
    detail: [
      {
        titre: "Les 10 questions, posées telles quelles, dans la langue de la personne",
        lignes: [
          "1. Raconte-moi la dernière fois que tu as fait un devis. Qui était là, combien de temps ça a pris ?",
          "2. Tu l'as écrit où ? Sur quoi — carnet, WhatsApp, ordinateur ?",
          "3. Qu'est-ce qui te prend le plus de temps dans un devis : le prix, les quantités, ou l'écriture ?",
          "4. Combien de devis par semaine ? Combien sont acceptés ?",
          "5. Qu'est-ce qui fait perdre un devis, d'après toi ?",
          "6. Tu envoies comment ? Et le client répond comment ?",
          "7. Est-ce qu'il t'arrive de te tromper dans un prix ? Qu'est-ce que ça coûte quand ça arrive ?",
          "8. Tu paies déjà quelque chose pour ça (logiciel, quelqu'un, ton temps) ? Combien ?",
          "9. Si un outil te sortait le devis en 60 secondes depuis un message vocal, qu'est-ce qui te ferait hésiter ?",
          "10. À qui tu en parlerais demain ? (nom + comment le joindre)",
        ],
      },
    ],
    fill: [
      "[to fill] la niche exacte et la ville (ex. « peintres en bâtiment, Casablanca »)",
      "[to fill] les 10 personnes : nom, métier, comment les joindre",
      "[to fill] le prix que la personne paie aujourd'hui pour le même service",
    ],
    known: [],
    fait: "Le questionnaire et le critère des 60 s sont écrits ; ils ne dépendent d'aucune donnée externe.",
    reste: "Les 10 entretiens : je ne peux pas les faire à ta place, et aucune réponse ne peut être simulée.",
    risque: "Si les 10 personnes sont déjà des proches, le signal GO ne vaut rien : recrute 5 inconnus minimum.",
  },
  {
    id: "economie",
    num: 1,
    owner: "guichet",
    title: { fr: "Modèle économique", en: "Business model", ar: "النموذج الاقتصادي" },
    mission: {
      fr: "Trois façons de facturer, et le nombre de clients payants qui couvre les coûts.",
      en: "Three ways to charge, and the number of paying clients that covers costs.",
      ar: "ثلاث طرق للفوترة، وعدد الزبناء الذين يغطون التكاليف.",
    },
    tasks: [
      { tache: "Trois modèles de prix : abonnement mensuel · paiement au document · gratuit puis palier", effort: "1 j", critere: "les trois tiennent sur une page, chacun avec l'arbitrage en 2 lignes" },
      { tache: "Formule du seuil de rentabilité", effort: "0,5 j", critere: "seuil = coût mensuel ÷ (prix − frais de paiement) ; le calcul se refait à la main en 1 min" },
      { tache: "Tableur de scénarios : prix, volume, frais", effort: "1 j", critere: "3 scénarios (bas / médian / haut), aucune cellule vide, aucune valeur tapée en dur" },
      { tache: "Le point société : quand l'informalité coûte plus cher", effort: "0,5 j", critere: "seuil de volume écrit, et les trois conséquences (encaissement, TVA, facturation) nommées" },
    ],
    detail: [
      {
        titre: "Les trois modèles, et l'arbitrage de chacun",
        lignes: [
          "Abonnement mensuel — prévisible pour toi, mais demande un prélèvement récurrent sur un marché qui paie en espèces : le taux d'échec de paiement est le vrai risque, pas le prix.",
          "Paiement au document — zéro engagement, s'aligne sur l'acte (un devis = un paiement) : plus facile à vendre, revenu qui suit le carnet de commandes, donc irrégulier.",
          "Gratuit puis palier — meilleure activation avec le mode zéro compte, mais tu portes le coût des utilisateurs qui ne paieront jamais : à ne faire que si le coût par utilisateur gratuit est proche de zéro.",
        ],
      },
    ],
    fill: [
      "[to fill] le revenu cible par client et par mois (MAD)",
      "[to fill] le coût mensuel fixe (hébergement + outils + ton temps si tu le comptes)",
      "[to fill] les frais de paiement réels du prestataire retenu (pourcentage + fixe)",
      "[to fill] le taux de TVA applicable à ce service, à confirmer auprès d'un comptable — 20 % est la TVA standard au Maroc, pas une certitude pour ton cas",
      "[to fill] le coût réel d'une saisie vocale en darija (facturation du modèle par minute)",
    ],
    known: ["Le catalogue du studio donne neuf prix publiés (900 MAD à « sur devis ») : ils servent de repère, pas de tarif SaaS."],
    fait: "Les trois modèles et la formule du seuil sont écrits ; le tableur se construit sans aucune donnée que je devrais inventer.",
    reste: "Tous les chiffres de la ligne [to fill] : sans eux, le seuil n'est pas un nombre, c'est une équation.",
    risque: "Facturer à l'usage sur un marché qui paie mal au mois : le client compare au prix d'un carnet papier.",
  },
  {
    id: "stack",
    num: 2,
    owner: "architecte",
    title: { fr: "Stack", en: "Stack", ar: "التقنيات" },
    mission: {
      fr: "Deux options, une choisie, et le coût réel à 10, 100 et 1 000 utilisateurs.",
      en: "Two options, one chosen, and the real cost at 10, 100 and 1,000 users.",
      ar: "خياران، واحد مختار، والتكلفة الحقيقية عند 10 و100 و1000 مستخدم.",
    },
    tasks: [
      { tache: "Option A — Cloudflare Workers + D1/R2 ; Option B — Next.js + Supabase + Vercel", effort: "1 j", critere: "les deux se déploient sur le plan gratuit, sans carte bancaire" },
      { tache: "Tableau de coût : inclus / facturé à l'usage, à 10, 100, 1 000 utilisateurs", effort: "1 j", critere: "chaque case porte sa source (page tarifaire, datée) ou [to fill]" },
      { tache: "Choisir, et écrire le chemin de sortie", effort: "0,5 j", critere: "une page : pourquoi ce choix, et ce qu'il faut réécrire pour partir chez l'autre (jours estimés)" },
      { tache: "Preuve de déploiement par une seule personne", effort: "1 j", critere: "un `git push` déploie la production, mesuré du commit à l'URL, temps noté" },
    ],
    detail: [
      {
        titre: "Le choix",
        lignes: [
          "Option B — Next.js + Supabase + Vercel. Raison : le dépôt sait déjà faire du Next.js, des routes API et du Postgres ; la personne qui code est une seule, et c'est ici qu'elle est la plus rapide.",
          "Chemin de sortie : Postgres reste Postgres (Supabase → Neon ou autre, sans réécrire le schéma) ; le stockage passe par une interface, pas par un SDK appelé partout.",
          "Option A (Cloudflare) reste meilleure si le trafic devient très élevé pour un coût plancher — mais elle demande d'apprendre un runtime différent avant même d'avoir un utilisateur.",
        ],
      },
    ],
    fill: [
      "[to fill] les tarifs actuels des deux fournisseurs : à relever sur leurs pages, datés — un tarif recopié de mémoire est un chiffre faux",
      "[to fill] le prix mensuel du palier payant retenu",
      "[to fill] le coût du stockage par Go au-delà du gratuit",
    ],
    known: [
      "Le site du studio tourne déjà en Next.js + Vercel + Neon (base Postgres) : c'est un fait du dépôt, pas une hypothèse.",
      "Le dépôt sait déjà faire : routes API Node, base Postgres, portiers de vérification, quotas par IP.",
    ],
    fait: "Les deux options et le critère de choix sont écrits ; l'option B est celle qui réutilise ce que le dépôt sait déjà faire.",
    reste: "Le tableau de coût reste à moitié [to fill] tant que les pages tarifaires ne sont pas relevées et datées.",
    risque: "Choisir sur le prix du jour et se retrouver coincé au palier suivant : le chemin de sortie doit être écrit avant, pas après.",
  },
  {
    id: "multi-tenant",
    num: 3,
    owner: "codeur",
    title: { fr: "Architecture multi-tenant", en: "Multi-tenant architecture", ar: "هندسة متعددة المستأجرين" },
    mission: {
      fr: "Une base, plusieurs organisations, et une preuve qu'une organisation ne voit jamais l'autre.",
      en: "One database, several organisations, and proof that one never sees another.",
      ar: "قاعدة واحدة، عدة مؤسسات، ودليل أن مؤسسة لا ترى الأخرى أبدًا.",
    },
    tasks: [
      { tache: "Schéma minimal : organizations · users · memberships · clients · documents · document_lines · audit_log", effort: "2 j", critere: "chaque table a une clé primaire, une clé étrangère vers org_id, et aucun champ nullable sans raison écrite" },
      { tache: "Isolation par RLS Postgres sur org_id", effort: "1,5 j", critere: "un test SQL prouve que l'utilisateur A ne lit aucune ligne de l'organisation B (et échoue si on retire la policy)" },
      { tache: "Trois rôles : propriétaire · membre · lecture seule", effort: "1 j", critere: "une table de droits (voir / créer / modifier / supprimer / inviter) et un test par case" },
      { tache: "Sauvegarde et restauration", effort: "1 j", critere: "une restauration réelle exécutée, chronométrée, avec la perte de données maximale écrite" },
    ],
    fill: [
      "[to fill] la rétention des sauvegardes du fournisseur retenu (jours)",
      "[to fill] la fréquence de restauration d'essai que tu t'engages à tenir",
    ],
    known: [
      "Le dépôt utilise déjà Postgres (Neon) et une isolation par schéma (DB_SCHEMA) : le réflexe existe, la policy RLS reste à écrire.",
    ],
    fait: "Le schéma en sept tables et les trois rôles sont spécifiés ; l'isolation est un choix (RLS), justifié : une policy oubliée casse un test, une colonne oubliée dans un WHERE ne casse rien et fuit.",
    reste: "Les policies RLS, les tests par rôle, et la première restauration réelle.",
    risque: "Une seule requête écrite sans org_id et tout le multi-tenant tombe : la policy au niveau de la base est la ceinture, les tests sont les bretelles.",
  },
  {
    id: "coeur",
    num: 4,
    owner: "receveur",
    title: { fr: "Cœur fonctionnel", en: "Core feature", ar: "الوظيفة الأساسية" },
    mission: {
      fr: "Cinq étapes, un document produit, des règles de calcul qui refusent d'inventer un zéro.",
      en: "Five steps, one produced document, calculation rules that refuse to invent a zero.",
      ar: "خمس خطوات، وثيقة واحدة، وقواعد حساب ترفض اختراع صفر.",
    },
    tasks: [
      { tache: "Parcours en 5 étapes : dicter → relire → lignes → totaux → envoyer", effort: "2 j", critere: "chaque étape a un temps cible mesuré sur Android 9, total sous 60 s" },
      { tache: "Modèle de données du document (devis / facture)", effort: "1 j", critere: "en-tête, lignes (désignation, quantité, unité, prix), totaux, mentions légales — aucun champ sans nom métier" },
      { tache: "Règle du trou : une valeur absente s'écrit [to fill], jamais 0", effort: "0,5 j", critere: "un devis avec une ligne incomplète n'affiche aucun total, et le dit" },
      { tache: "Arrondi unique sur le total", effort: "0,5 j", critere: "10 lignes à 0,005 se somment puis s'arrondissent une fois ; le détail ligne à ligne est conservé en base" },
      { tache: "i18n dès le premier jour : FR · AR (RTL) · EN", effort: "1,5 j", critere: "aucune chaîne en dur : un test échoue si un texte visible n'est pas dans le fichier de langue" },
    ],
    fill: [
      "[to fill] les mentions légales obligatoires sur une facture au Maroc (ICE, IF, RC) — à confirmer, pas à supposer",
      "[to fill] les conditions de règlement à afficher (délai, pénalité)",
    ],
    known: ["Le dépôt impose déjà l'exhaustivité fr/en/ar dans ses types : le test « aucune chaîne en dur » a un précédent ici."],
    fait: "Le parcours en cinq étapes, la règle du [to fill] et la règle d'arrondi sont écrites ; elles ne demandent aucune donnée extérieure.",
    reste: "Les mentions légales et le mode de règlement, qui viennent d'un comptable, pas de moi.",
    risque: "Afficher un total calculé sur une ligne incomplète : le client signe un chiffre faux, et c'est irréparable après envoi.",
  },
  {
    id: "differenciation",
    num: 5,
    owner: "generatif",
    title: { fr: "Différenciation réaliste", en: "Realistic differentiation", ar: "التميّز الواقعي" },
    mission: {
      fr: "Choisir trois choses dans la liste, pas cinq, et dire ce que chacune casse si elle échoue.",
      en: "Pick three things from the list, not five, and say what each breaks if it fails.",
      ar: "اختيار ثلاثة أشياء من القائمة، لا خمسة، وقول ما يكسره كل واحد إن فشل.",
    },
    tasks: [
      { tache: "Hors-ligne d'abord (file d'attente locale, synchronisation à la reconnexion)", effort: "4 j", critere: "avion en mode avion : un devis se crée, s'enregistre, puis se synchronise seul au retour du réseau, sans doublon" },
      { tache: "Partage natif WhatsApp (lien + aperçu) au lieu d'un PDF à télécharger", effort: "1,5 j", critere: "un appui ouvre WhatsApp avec le message et le lien ; le destinataire ouvre le devis sans compte" },
      { tache: "Mode zéro compte : essai sans inscription", effort: "1,5 j", critere: "un nouvel arrivant crée un devis sans e-mail ; l'e-mail n'est demandé qu'au moment de payer ou d'envoyer" },
    ],
    detail: [
      {
        titre: "Les trois retenus — effort, risque, et ce qui casse",
        lignes: [
          "Hors-ligne d'abord — 4 j · risque moyen · si ça échoue : deux personnes modifient le même devis hors ligne et la synchronisation crée un doublon ; le repli est « le dernier écrit gagne, l'autre est gardé en brouillon », jamais une fusion silencieuse.",
          "Partage WhatsApp — 1,5 j · risque faible · si ça échoue : WhatsApp change l'aperçu des liens, le client voit une URL nue ; le repli est un PDF joint, qui existe déjà.",
          "Mode zéro compte — 1,5 j · risque faible · si ça échoue : des devis orphelins que personne ne retrouve ; le repli est un code de récupération à 6 signes affiché après le premier document.",
        ],
      },
    ],
    fill: [
      "[to fill] coût réel de la saisie vocale darija (par minute, par fournisseur)",
      "[to fill] le taux de reconnaissance à mesurer sur 20 enregistrements réels avant de promettre la dictée",
    ],
    known: [],
    fait: "Trois éléments retenus, chacun avec son effort estimé et son critère ; l'auto-tarification est écartée pour la v1 (elle demande 20 devis par type et par ville avant de dire quoi que ce soit d'utile).",
    reste: "Les deux chiffres de la dictée : sans mesure sur de vrais enregistrements darija, c'est une promesse, pas une fonctionnalité.",
    risque: "Le hors-ligne casse tout le reste s'il est ajouté après coup : il change la façon d'écrire la base et la synchronisation. Il se décide maintenant ou jamais.",
  },
  {
    id: "securite",
    num: 6,
    owner: "memoire",
    title: { fr: "Sécurité et conformité", en: "Security and compliance", ar: "الأمن والامتثال" },
    mission: {
      fr: "Ce qui est obligatoire, ce qui est prudent, et ce qu'il ne faut pas collecter du tout.",
      en: "What is mandatory, what is prudent, and what should not be collected at all.",
      ar: "ما هو إلزامي، وما هو حكيم، وما لا يجب جمعه أصلًا.",
    },
    tasks: [
      { tache: "Lister les données personnelles réellement nécessaires", effort: "0,5 j", critere: "une colonne par donnée, avec la raison ; toute donnée sans raison est supprimée du schéma" },
      { tache: "Déclaration CNDP : la question posée à qui de droit", effort: "0,5 j", critere: "la démarche est écrite avec sa source officielle, ou [to fill] — jamais « je crois que »" },
      { tache: "Authentification : sessions, mots de passe, réinitialisation, 2FA pour le propriétaire", effort: "2 j", critere: "réinitialisation sans énumération d'e-mails, sessions révocables, 2FA testée sur le compte propriétaire" },
      { tache: "Limitation de débit, journal d'accès, rotation des clés", effort: "1,5 j", critere: "une rafale de 100 requêtes est bloquée et journalisée ; une clé tournée invalide l'ancienne en moins de [to fill] min" },
    ],
    fill: [
      "[to fill] l'obligation exacte de déclaration CNDP pour ce traitement : source officielle à citer",
      "[to fill] la durée de conservation des documents (années)",
      "[to fill] le délai de rotation des clés que tu t'engages à tenir",
    ],
    known: [
      "Le dépôt applique déjà : en-têtes de sécurité, quotas par IP, routes payantes fermées (402/401), portiers de vérification.",
    ],
    fait: "La liste « ne pas collecter » est écrite : pas de date de naissance, pas de pièce d'identité, pas de carnet d'adresses, pas de localisation continue.",
    reste: "La réponse CNDP et les durées de conservation : ce sont des points de droit, et une supposition ici serait une faute grave.",
    risque: "Stocker le numéro WhatsApp des clients finaux sans base légale claire : c'est la donnée la plus sensible du produit et la plus facile à ne pas collecter.",
  },
  {
    id: "lancement",
    num: 7,
    owner: "operateur",
    title: { fr: "Lancement", en: "Launch", ar: "الإطلاق" },
    mission: {
      fr: "Dix utilisateurs cette semaine, un message de 60 mots, un seul chiffre qui décide.",
      en: "Ten users this week, a 60-word message, one single number that decides.",
      ar: "عشرة مستخدمين هذا الأسبوع، رسالة في 60 كلمة، ورقم واحد يقرر.",
    },
    tasks: [
      { tache: "Recruter 10 utilisateurs cette semaine, 5 hors de ton réseau", effort: "2 j", critere: "10 comptes créés dont 5 joints par un canal froid (WhatsApp de groupe métier, terrain, appel)" },
      { tache: "Message d'invitation de 60 mots max, en darija et en français", effort: "0,5 j", critere: "60 mots comptés, un seul appel à l'action, aucun superlatif" },
      { tache: "Tableau de bord de la première semaine", effort: "1 j", critere: "activation, retour à J7, nombre de documents créés — trois chiffres, calculés, jamais saisis à la main" },
      { tache: "Plan de repli du jour où ça ne marche pas", effort: "0,5 j", critere: "qui prévient qui, en combien de minutes, avec quel message et quelle compensation écrite d'avance" },
    ],
    detail: [
      {
        titre: "Le message d'invitation, ≤ 60 mots",
        lignes: [
          "FR — « Salam. Je teste un outil qui transforme un vocal en devis propre, avec les bons montants, en moins d'une minute sur ton téléphone. Pas d'inscription : tu essaies, si ça ne te sert pas tu fermes. Je cherche 10 personnes de ton métier cette semaine. Ça te dit 10 minutes ? »",
          "AR/darija — « Salam. كنّجرب أداة كتحوّل رسالة صوتية لـdevis نقي، بالأثمنة الصحيحة، فأقل من دقيقة فالتيليفون. بلا تسجيل: كتجرب، إلا ما صلحتلكش كتسد. كنقلب على 10 ديال الناس من الحرفة ديالك هاد السيمانة. واش عندك 10 دقايق؟ »",
        ],
      },
    ],
    fill: [
      "[to fill] les 3 groupes WhatsApp / lieux physiques exacts où trouver la niche",
      "[to fill] la compensation en cas de panne (avoir, remboursement, geste) — une décision, pas une moyenne",
    ],
    known: [],
    fait: "Le message, la liste des trois chiffres et le plan de repli sont écrits ; le chiffre qui décide est le retour à J7.",
    reste: "Le recrutement lui-même : dix personnes, cette semaine, c'est un travail de terrain.",
    risque: "Mesurer les créations de documents au lieu du retour à J7 : on peut faire créer un document à quelqu'un sans qu'il revienne jamais.",
  },
];

export function phaseOf(num: number): Phase | undefined {
  return PHASES.find((phase) => phase.num === num);
}

export function phasesOf(owner: RoleId): Phase[] {
  return PHASES.filter((phase) => phase.owner === owner);
}

/** how many figures are still unknown, all phases together — the honest progress bar */
export function fillCount(): number {
  return PHASES.reduce((total, phase) => total + phase.fill.length, 0);
}

export function phaseText(phase: Phase): string {
  const tasks = phase.tasks.map((task, index) => `${index + 1}) ${task.tache} — ${task.effort} — vérifiable : ${task.critere}`);
  const details = (phase.detail ?? []).map((block) => `${block.titre} : ${block.lignes.join(" / ")}`);
  return [
    `Phase ${phase.num} — ${phase.title.fr}. ${phase.mission.fr}`,
    `Tâches : ${tasks.join(" · ")}.`,
    details.length ? `${details.join(". ")}.` : "",
    phase.fill.length ? `Non vérifié, donc écrit [to fill] : ${phase.fill.join(" · ")}.` : "Aucun chiffre inventé : cette phase ne demande aucune donnée extérieure.",
    phase.known.length ? `Déjà prouvé par le dépôt : ${phase.known.join(" · ")}.` : "",
    `Fait : ${phase.fait} Reste : ${phase.reste} Peut tout faire échouer : ${phase.risque}`,
  ]
    .filter(Boolean)
    .join(" ");
}
