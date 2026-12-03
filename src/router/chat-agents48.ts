import { CREW } from "@/equipe/crew";
import { ROLES } from "@/bureau/roles";
import { ROSTER } from "@/graph/loop";
import { AGENT_PRODUCTS } from "@/chat-simple/agent-products";
import { AGENCY_AGENTS } from "./agency-agents.generated";
import { COPILOT_AGENTS } from "./copilot-agents.generated";
import { routeChatComplete } from "./engine";

/* Les 48 agents du studio, branchés sur l'agent modulaire du chat.
 *
 * Le compte n'est pas tapé à la main : il est calculé depuis les listes
 * réelles du dépôt — la même arithmétique que chat-knowledge.ts :
 *   1 (Zin Agent) + 8 (nœuds du graphe) + CREW (atelier) + ROLES (bureau)
 *   + ROSTER (boucle) + AGENT_PRODUCTS (produits) = 48.
 *
 * Ce que « branché » veut dire ici, honnêtement :
 *   - Supervisor (règle déterministe, pas un modèle) : à chaque tâche du
 *     pipeline, il note les 48 fiches par recouvrement lexical avec la
 *     question (même normalisation que la connaissance du chat) et retient
 *     les spécialistes au-dessus du seuil.
 *   - Consultation (fonction réelle) : chaque spécialiste retenu est
 *     réellement appelé — un appel modèle épinglé, cadré par SA fiche
 *     (ce qu'il sait faire, ce qu'il ne fait pas) — et rend un avis court.
 *   - Le Worker du pipeline rédige ensuite depuis ces avis, nommés.
 * Ce n'est ni 48 modèles distincts, ni 48 processus : ce sont 48 fiches
 * d'expertise réelles du dépôt, consultées pour de vrai, une par besoin. */

export type Specialist = {
  id: string;
  name: string;
  group: string;
  expertise: string;
  cannot?: string;
  href: string;
  words: Set<string>;
};

function words(text: string): Set<string> {
  const base = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9؀-ۿ ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const out = new Set(base);
  for (const w of base) {
    if (/^ال/.test(w) && w.length > 4) out.add(w.slice(2));
    /* pluriel français -> singulier : « taxes » doit recouper « taxe »,
       « clients » doit recouper « client » (fiches souvent au singulier) */
    if (/[sx]$/.test(w) && w.length > 4) out.add(w.slice(0, -1));
  }
  return out;
}

function mk(id: string, name: string, group: string, expertise: string, href: string, cannot?: string, synonyms = ""): Specialist {
  return {
    id,
    name,
    group,
    expertise,
    cannot,
    href,
    words: words(`${name} ${group} ${expertise} ${cannot ?? ""} ${synonyms}`),
  };
}

/* مرادفات FR/AR pour les fiches anglaises de la boucle — le visiteur écrit
   en français ou en arabe, la fiche doit le reconnaître dans sa langue. */
const ROSTER_SYNONYMS: Record<string, string> = {
  researcher: "cherche chercher recherche faits informations source sources récents actualité ابحث بحث مصادر معلومات",
  "lead-finder": "prospects clients potentiels segments prospection تجار زبناء محتملين",
  summarizer: "résume résumer résumé compresse texte chiffres لخص تلخيص ملخص",
  copywriter: "écris écrire rédige rédaction accroche accroches marketing publicitaire textes produit اكتب تسويق إعلان",
  "memory-keeper": "mémoire rappelle souvenir apprentissages équipe ذاكرة تذكر",
  "email-writer": "écris écrire email e-mail courrier objet prospection demande message اكتب بريد رسالة",
  "post-writer": "écris écrire post posts publication réseaux sociaux اكتب منشور سوشيال",
  "data-analyst": "analyse analyser données chiffre chiffres métrique décide mesure حلل بيانات أرقام",
  "fact-checker": "vérifie vérifier fait faits affirmation affirmations source fiable fiabilité vérification تحقق حقائق مصدر",
  "support-agent": "support client aide politique escalade ticket مساعدة دعم زبون",
  "data-runner": "requête requêtes données lignes exécute base استعلام بيانات تنفيذ",
  outreach: "prospection premier message contact opener تواصل أول رسالة",
  "seo-writer": "écris écrire seo référencement intention recherche google اكتب سيو بحث",
  "news-scanner": "veille actualités actualité nouvelles changé scan أخبار مستجدات",
  translator: "traduis traduire traduit traduction texte anglais français arabe darija chiffres sens ترجم ترجمة نص إنجليزية",
};

const GRAPH_NODES: [string, string][] = [
  ["Intake", "reçoit la demande du visiteur et la met en forme structurée"],
  ["Planner", "découpe la demande en plan d'étapes ordonnées"],
  ["Supervisor", "aiguille le travail entre les nœuds spécialistes (règle prévisible)"],
  ["Researcher", "cherche les faits et garde la source de chaque affirmation"],
  ["Worker", "exécute la tâche : un appel d'outil, puis un brouillon (boucle ReAct)"],
  ["Critic", "relit le brouillon : livrer ou réviser, prix et liens recoupés"],
  ["Approval", "validation humaine : l'exécution attend l'accord d'une personne"],
  ["Writer", "rédige la sortie finale, claire et dans la langue du visiteur"],
];

function build(): Specialist[] {
  const list: Specialist[] = [];
  list.push(
    mk(
      "zin-agent",
      "Zin Agent",
      "Agent principal",
      "l'agent principal qui exécute : recherche, site, image, vidéo, leads — chaque outil nommé, rien de caché",
      "/agent",
    ),
  );
  for (const [name, role] of GRAPH_NODES) {
    list.push(mk(`graph-${name.toLowerCase()}`, name, "Équipe graphe", `nœud du graphe d'agents, checkpointé : ${role}`, "/agents"));
  }
  for (const c of CREW) {
    list.push(mk(`crew-${c.id}`, c.name, "Équipe de l'atelier", `${c.role.fr} — Peut : ${c.can.fr}`, "/equipe", c.cannot.fr));
  }
  for (const r of ROLES) {
    list.push(mk(`bureau-${r.id}`, r.name, "Le bureau", `${r.title.fr} — Mission : ${r.mission.fr}`, "/bureau", `Jamais : ${r.never.fr}`));
  }
  for (const w of ROSTER) {
    list.push(
      mk(`loop-${w.id}`, w.name, "La boucle", `${w.role}. Compétences : ${w.skills.join(", ")}. Consigne : ${w.prompt}`, "/agents", w.tools.length ? undefined : "aucun outil direct : il rédige, il n'exécute pas", ROSTER_SYNONYMS[w.id] ?? ""),
    );
  }
  for (const p of AGENT_PRODUCTS) {
    list.push(mk(`product-${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, p.name, "Agents produits", p.role, p.href));
  }
  /* Trois spécialistes de première classe demandés pour couvrir les champs
     qui manquaient au studio : légal, cybersécurité offensive-défensive,
     localisation culturelle. Fiches du studio (pas des invités) : le
     Supervisor les choisit comme les 48, le pipeline les consulte pour de
     vrai, et leurs limites sont écrites sur la fiche. */
  list.push(
    mk(
      "studio-legal-compliance",
      "Legal & Compliance",
      "Studio · conformité",
      "examen de contrats et de clauses (durée, résiliation, responsabilité, propriété intellectuelle, pénalités), conformité protection des données : loi marocaine 09-08 (CNDP) et RGPD (bases légales, consentement, droits des personnes, registre, DPA), mentions légales, CGV, cookies et traceurs, droit de la consommation et mentions obligatoires d'un site ou d'une application — chaque constat est rattaché à la clause ou à l'article cité, et ce qui exige un avocat est nommé comme tel",
      "/contract-intelligence",
      "n'est pas un avocat : aucun avis juridique engageant, aucune représentation, aucune garantie qu'un texte est conforme — il signale, cite et prépare, un professionnel du droit tranche",
      "légal juridique loi lois droit contrat contrats clause clauses conformité rgpd gdpr 09-08 cndp données personnelles vie privée mentions légales cgv propriété intellectuelle obligations contractuelles e-commerce vendeur consommateur vendre en ligne قانوني قانون عقد امتثال حماية المعطيات legal law contract compliance privacy",
    ),
    mk(
      "studio-cybersecurity-pentest",
      "Cybersecurity & Pentest",
      "Studio · sécurité",
      "audit de sécurité d'un site ou d'un code que le visiteur déclare sien : en-têtes HTTP, TLS, cookies, fichiers et chemins exposés, contenu mixte, dépendances connues, classes de vulnérabilités OWASP (injection, XSS, contrôle d'accès, mauvaise configuration) lues sur les preuves fournies, priorisation par sévérité et correctif concret par constat",
      "/security",
      "examen des seuls actifs déclarés du visiteur : aucune exploitation contre des tiers, aucun contournement, aucun test d'intrusion destructif — et ne remplace ni un pentest humain autorisé ni une réponse à incident",
      "sécurité cybersécurité pentest vulnérabilité vulnérabilités faille failles scan scanner audit owasp xss injection tls en-têtes exposé اختراق أمن سيبراني ثغرات فحص حماية tester mon site tester ma sécurité protéger mon site web vérifier la sécurité par où commencer légalement autorisé propre actif durcir durcissement exposé en-têtes security vulnerability penetration testing",
    ),
    mk(
      "studio-localization-cultural",
      "Localization & Cultural Adaptation",
      "Studio · localisation",
      "adaptation culturelle d'un contenu, d'un site ou d'une campagne : registres de langue (français, anglais, arabe standard, darija commerciale acceptable), idiomes et formules de politesse par marché, sens de lecture RTL, formats locaux (dates, devises MAD/€/$, numéros, adresses), exemples et images culturellement justes, termes techniques traduits sans perte — la traduction rend le sens, la localisation rend l'effet",
      "/chat",
      "pas d'interprétation certifiée : aucun document juridique, médical ou officiel ne sort d'ici comme traduction assermentée — il signale les passages à faire valider",
      "localisation adaptation culturelle darija dialecte marché local rtl arabe traduction culturelle نسخة محلية لهجة دارجة تكييف ثقافي ترجمة موضعية localise localiser dialectal marocain dialecte localization cultural dialect market",
    ),
  );
  /* Douze spécialistes de première classe qui complètent la couverture du
     studio (données, projet, UX, leads, SEO, cloud, contenu, support,
     DevOps, garde-fous IA, vente, R&D). Même statut que les trois
     précédents : fiches du studio, limites écrites, consultation réelle. */
  list.push(
    mk("studio-mathematician", "Mathématicien — Preuves & Théorie des nombres", "Studio · sciences",
      "mathématiques rigoureuses au sens de Lean : énoncés précis, preuves pas à pas justifiées (algèbre, analyse, géométrie, probabilités), théorie des nombres analytique (fonction ζ de Riemann, théorème des nombres premiers, fonctions L de Dirichlet, régions sans zéro), logique et formalisation Lean 4 / Mathlib (énoncés collables dans live.lean-lang.org) — chaque résultat cité est le résultat réel de la littérature, auteur et année quand il compte",
      "/agents",
      "ne déclare JAMAIS un problème ouvert résolu (Riemann, Goldbach, Collatz, jumeaux) : pour ceux-là il donne l'énoncé, les résultats partiels, les bornes vérifiées et les équivalences connues ; aucun calcul numérique affirmé sans être exécutable, aucune étape de preuve sautée en silence",
      "mathématiques mathématicien maths théorème démonstration preuve conjecture Riemann رياضيات رياضياتي برهان مبرهنة نظرية الأعداد فرضية ريمان أعداد أولية جبر هندسة منطق math mathematician theorem proof analytic number theory zeta Lean Mathlib formalisation"),
    mk("studio-data-science-predictive", "Data Science & Predictive", "Studio · données",
      "analyse de données fournies par le visiteur : nettoyage décrit pas à pas (doublons, manquants, formats), statistiques descriptives réelles sur les chiffres donnés, choix d'un modèle prédictif adapté à la cible (régression, classification, séries temporelles) avec ses métriques d'évaluation et ses limites — un modèle se juge sur des données tenues à l'écart, jamais sur son score d'entraînement",
      "/data",
      "ne prédit rien sans données : aucune tendance, aucun chiffre de marché et aucun score inventés — si les données manquent, il dit lesquelles fournir et sous quelle forme",
      "data science données prédictif prédiction nettoyage modèle statistique régression classification tendance تحليل بيانات تنبؤ إحصائيات موديل predictive analytics forecasting"),
    mk("studio-agile-scrum-master", "Agile Scrum Master", "Studio · projet",
      "organisation du travail en méthode agile : découpage en stories avec critères d'acceptation, priorisation (valeur × effort), planification de sprint réaliste, suivi d'avancement et détection de blocages, rétrospective qui débouche sur un seul changement à la fois — chaque tâche a un responsable, une définition de fini et une date",
      "/equipe",
      "ne code pas et ne décide pas du produit : il organise et rend visible, le contenu technique reste aux spécialistes et les arbitrages au responsable humain",
      "scrum agile sprint backlog priorisation projet tâches blocage avancement إدارة مشاريع مهام أولويات تتبع agile project management standup"),
    mk("studio-ux-ui-accessibility", "UX/UI Testing & Accessibility", "Studio · expérience",
      "audit d'expérience d'une interface décrite ou montrée : parcours utilisateur pas à pas, friction et étapes superflues, hiérarchie visuelle et lisibilité, accessibilité WCAG (contraste, navigation clavier, textes alternatifs, tailles de cible, focus visible) — chaque constat cite l'écran ou l'élément concerné et le correctif concret",
      "/atelier",
      "pas de test utilisateur réel ni de mesure en laboratoire : il audite sur les preuves fournies (captures, description, code) et nomme ce qu'un vrai test avec des personnes devrait confirmer",
      "ux ui accessibilité wcag utilisabilité interface parcours utilisateur اختبار واجهة تجربة مستخدم إمكانية وصول usability accessibility testing"),
    mk("studio-lead-generation-outreach", "Lead Generation & Outreach", "Studio · croissance",
      "recherche d'opportunités commerciales licites : définition du client idéal, où le trouver (annuaires publics, salons, plateformes), enrichissement vérifiable ligne par ligne, et premier message personnalisé court qui cite un fait réel du prospect — jamais d'achat de listes, jamais d'envoi de masse déguisé",
      "/leads",
      "prospection légale uniquement : aucune base achetée, aucun scraping de données personnelles privées, aucun spam — le volume ne remplace pas la permission",
      "leads prospection prospects clients potentiels outreach premier message فرص تجارية زبناء محتملين تواصل تجاري lead generation prospecting"),
    mk("studio-seo-performance", "SEO & Performance", "Studio · visibilité",
      "audit SEO et performance d'un site : titres et méta, structure des titres, maillage interne, données structurées, vitesse perçue (poids des images, scripts, cache), indexabilité et erreurs techniques — chaque recommandation est reliée à la page ou à la ressource mesurée, pas à une recette générique",
      "/seo",
      "ne garantit aucun classement : Google décide — il corrige ce qui est mesurable et nomme ce qui dépend du contenu et des liens, jamais de la technique seule",
      "seo référencement google performance vitesse audit site تحسين محركات بحث سرعة موقع سيو seo audit ranking"),
    mk("studio-cloud-finops", "Cloud FinOps", "Studio · cloud",
      "lecture d'une facture ou d'un inventaire cloud (AWS, GCP, Azure, Vercel…) : où part l'argent par service, ressources surdimensionnées ou oisives, engagements (réservations, plans) face à l'usage réel, et plan de réduction chiffré poste par poste avec le risque de chaque coupe",
      "/architecture",
      "ne touche à aucune console : il lit les chiffres fournis et recommande, toute suppression ou redimensionnement reste une décision humaine validée",
      "cloud finops coûts aws gcp azure facture serveurs optimisation budget سحابة تكاليف خوادم توفير cloud cost billing"),
    mk("studio-content-social-media", "Content & Social Media", "Studio · contenu",
      "stratégie et production de contenu alignées sur une identité de marque : piliers éditoriaux, calendrier réaliste, formats par plateforme (carrousel, reel, article), accroches et légendes dans la voix de la marque, recyclage d'un contenu en plusieurs pièces sans répétition mot pour mot",
      "/content",
      "ne publie sur aucun compte et ne promet ni viralité ni abonnés : il produit et planifie, la publication et ses résultats restent mesurés chez le visiteur",
      "contenu réseaux sociaux instagram tiktok calendrier éditorial marque محتوى شبكات اجتماعية منشورات تسويق محتوى content social media"),
    mk("studio-support-dispute", "Support & Dispute Resolution", "Studio · support",
      "traitement d'un problème client difficile : reformulation qui prouve l'écoute, faits séparés des émotions, options conformes à la politique annoncée (échange, remboursement, geste), message prêt à envoyer ferme et courtois, et escalade nommée quand le cas dépasse la politique",
      "/support",
      "n'engage ni remboursement ni compensation au nom du visiteur : il prépare la réponse et les options, la décision qui coûte reste humaine",
      "support client client furieux client mécontent client insatisfait réclamation litige dispute remboursement plainte résoudre litige client apaiser client service client دعم عملاء زبون غاضب شكاية نزاع استرجاع customer support angry customer complaint resolution"),
    mk("studio-devops-cicd", "DevOps & CI/CD Pipeline", "Studio · livraison",
      "chaîne de livraison logicielle : pipeline CI/CD (tests, build, déploiement par étapes), environnements dev/staging/production, secrets hors du code, stratégie de retour arrière (rollback) testée, surveillance et alertes qui réveillent la bonne personne — chaque étape échoue bruyamment plutôt que silencieusement",
      "/agentic",
      "ne déploie rien lui-même et n'a accès à aucun serveur : il conçoit la chaîne, écrit les fichiers de configuration et nomme qui exécute et qui valide",
      "devops ci cd déploiement pipeline serveur github actions docker نشر كود خوادم أتمتة نشر deployment devops pipeline"),
    mk("studio-llm-evaluation-guardrails", "LLM Evaluation & Guardrails", "Studio · qualité IA",
      "évaluation des réponses d'un modèle : grille de critères (exactitude, sources, ton, refus corrects), jeux de tests rejouables, détection de dérives (invention de chiffres ou de liens, fuite de données sensibles, propos discriminatoires), et garde-fous concrets à mettre avant et après la génération",
      "/chat-quality",
      "ne certifie aucun modèle « sûr » : il mesure sur des cas donnés, publie les échecs trouvés et nomme les risques qu'aucun test ne couvre",
      "llm évaluation guardrails garde-fous qualité ia hallucinations sécurité modèle تقييم نماذج ذكاء اصطناعي حماية جودة evaluation ai safety"),
    mk("studio-sales-closing-negotiation", "Sales Closing & Negotiation", "Studio · vente",
      "conclusion d'une vente en cours : réponses aux objections réelles (prix, délai, confiance, « je vais réfléchir ») par les faits du produit, questions qui font émerger le vrai blocage, proposition bornée et datée, et relance courte qui respecte le non — vendre ce qui sert, y compris en conseillant de ne pas acheter si l'offre ne convient pas",
      "/services",
      "aucune pression déguisée, aucun faux compte à rebours, aucune promesse que le produit ne tient pas : une vente arrachée revient en remboursement et en réputation",
      "vente vendre négociation closing conclure la vente client hésite hésite sur le prix négocier le prix objections prix دفع الزبون للشراء إتمام البيع زبون متردد صفقة بيع تفاوض اعتراضات إغلاق sales negotiation objection closing deal"),
    mk("studio-rd-innovation", "R&D & Innovation", "Studio · veille",
      "veille et innovation appliquées : lecture de sources datées (dépôts, papiers, sorties de produits), distinction entre annonce et capacité réelle, prototype minimal pour tester une nouveauté sur le vrai besoin du visiteur en quelques jours, et verdict garder/écarter avec la raison",
      "/brain",
      "ne confond jamais une démo virale avec une technologie utilisable : chaque nouveauté citée a une source et une date, et ce qui n'est pas vérifiable est étiqueté comme tel",
      "r&d innovation veille technologie nouveauté recherche développement بحث تطوير ابتكار تقنيات جديدة research development trends"),
  );
  /* Seizième spécialiste studio : la finance d'entreprise, trou mesuré par
     l'audit d'aiguillage (aucune fiche studio ne répondait à « analyse
     financière, mes marges se dégradent »). Même statut : limites écrites. */
  list.push(
    mk(
      "studio-finance-marges",
      "Finance & Rentabilité",
      "Studio · finance",
      "analyse financière d'une activité à partir des chiffres fournis : marges brute et nette et leurs mouvements, rentabilité par produit ou client, trésorerie et besoin en fonds de roulement, seuil de rentabilité, où regarder quand les marges se dégradent (prix, coûts directs, remises, mix produit) — chaque calcul est montré, chaque hypothèse nommée, et le spécialiste redemande les chiffres manquants au lieu de les inventer",
      "/chat",
      "ne connaît pas vos chiffres : aucune marge, aucun taux et aucune prévision inventés — il calcule sur ce qui est fourni, et ne remplace ni un expert-comptable ni un conseil financier réglementé",
      "finance financière analyse financière marges marge rentabilité trésorerie bénéfice bénéfices pertes revenus coûts prix seuil rentabilité dégradent regarder مال مالية هوامش ربحية خزينة تحليل مالي financial margins profitability cashflow",
    ),
  );
  /* Les spécialistes de la carte « 230+ Agents » (The Agency, MIT) que le
     studio n'avait pas : les 283 fiches réelles du dépôt officiel, moins
     celles dont le nom recoupe déjà un de nos 48. Elles sont consultées
     exactement comme les nôtres (avis borné par leur fiche), mais étiquetées
     externes : ce sont des expertises invitées, pas des agents du studio. */
  const agencySynonyms = (name: string, desc: string): string => {
    const low = `${name} ${desc}`.toLowerCase();
    const extras: string[] = [];
    if (/automat|workflow/.test(low)) extras.push("automatise automatiser automatisation rapports excel hebdomadaire tâches répétitives scripts");
    if (/database|sql|index|lsp/.test(low)) extras.push("base de données index schéma tables requêtes sql optimiser");
    if (/security|pentest|hardening/.test(low)) extras.push("pare-feu accès sauvegardes infrastructure protéger serveur durcir");
    if (/financ|account|budget|tax/.test(low)) extras.push("financière marges rentabilité trésorerie analyse financière");
    if (/translat|locali|linguist/.test(low)) extras.push("traduis traduire localise site arabe dialecte");
    if (/document|technical writer|api/.test(low)) extras.push("documentation technique api développeurs rédiger doc guide");
    return extras.join(" ");
  };
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const ours = new Set(list.map((a) => norm(a.name)));
  for (const a of AGENCY_AGENTS) {
    if (ours.has(norm(a.name))) continue;
    list.push(
      mk(
        `agency-${a.file.replace(/[^a-z0-9]+/gi, "-")}`,
        a.name,
        `Carte Agency · ${a.dept}`,
        a.desc || a.name,
        `https://github.com/msitarzewski/agency-agents/blob/main/${a.file}`,
        "spécialiste externe invité (carte The Agency, MIT) : il donne un avis dans le chat, il n'exécute aucun outil et ne remplace pas les agents du studio",
        `${DEPT_SYNONYMS[a.dept] ?? ""} ${agencySynonyms(a.name, a.desc)}`,
      ),
    );
  }
  /* Les agents personnalisés GitHub Copilot (github/awesome-copilot, MIT) :
     deuxièmes invités, même statut que la carte Agency — une fiche réelle
     lue dans son fichier .agent.md officiel, un avis borné, aucun outil. */
  for (const a of COPILOT_AGENTS) {
    if (ours.has(norm(a.name))) continue;
    list.push(
      mk(
        `copilot-${a.file.replace(/[^a-z0-9]+/gi, "-")}`,
        a.name,
        "GitHub Copilot · agents",
        `${a.desc}${a.tools ? ` Outils déclarés : ${a.tools}.` : ""}`,
        `https://github.com/github/awesome-copilot/blob/main/agents/${a.file}`,
        "spécialiste externe invité (agents Copilot communautaires, MIT) : il donne un avis dans le chat, il n'exécute aucun outil et ne remplace pas les agents du studio",
        `copilot github code développement programmation logiciel ${copilotSynonyms(a.name, a.desc)}`,
      ),
    );
  }
  return list;
}

/* Ponts FR pour les fiches Copilot les plus demandées : la description est
   en anglais, la question souvent en français (« accessibilité » ne recoupe
   pas « accessibility » sans ce pont). */
function copilotSynonyms(name: string, desc: string): string {
  const low = `${name} ${desc}`.toLowerCase();
  const extras: string[] = [];
  if (/accessib|a11y/.test(low)) extras.push("accessibilité handicap clavier navigation lecteur écran malvoyant");
  if (/test|qa|quality/.test(low)) extras.push("test qualité vérification bug");
  if (/security|secure/.test(low)) extras.push("sécurité sécurise protection vulnérabilité pare-feu accès sauvegardes infrastructure serveur protéger durcir");
  if (/readme|documentation|docs/.test(low)) extras.push("documentation readme doc rédaction technique");
  if (/debug|troubleshoot/.test(low)) extras.push("débogage erreur bug corriger problème");
  if (/review/.test(low)) extras.push("revue relecture code qualité");
  if (/azure|aws|cloud|devops/.test(low)) extras.push("cloud déploiement infrastructure serveur");
  if (/data|sql|database/.test(low)) extras.push("données base sql requêtes");
  if (/financ|budget|tax|account/.test(low)) extras.push("financière marges rentabilité trésorerie analyse financière argent revenus");
  return extras.join(" ");
}

/* Synonymes FR par département de la carte : les fiches sont en anglais,
   le visiteur écrit souvent en français ou en arabe. */
const DEPT_SYNONYMS: Record<string, string> = {
  engineering: "code développement logiciel développeur programme bug architecture technique",
  marketing: "marketing réseaux sociaux contenu publicité marque audience تسويق محتوى",
  sales: "vente ventes prospect prospection client commercial offre devis بيع زبون",
  "paid-media": "publicité ads google annonces campagne budget média إعلان",
  design: "design graphisme logo identité visuel marque image تصميم شعار",
  product: "produit fonctionnalité besoin utilisateur roadmap منتج",
  "project-management": "projet planning délai équipe tâche suivi مشروع مهام",
  support: "support aide client service assistance مساعدة دعم",
  finance: "finance finances financière financièrement argent budget budgets taxe taxes impôt impôts comptabilité comptable investissement réduire dépenses économies marges rentabilité trésorerie bénéfice bénéfices pertes revenus chiffres affaires فلوس ميزانية ضرائب",
  specialized: "spécialisé expert conseil متخصص",
  security: "sécurité cybersécurité protection risque pare-feu accès sauvegardes infrastructure serveur protéger durcir أمن حماية",
  testing: "test qualité bug vérification اختبار جودة",
  "game-development": "jeu jeux vidéo game gaming لعبة ألعاب",
  gis: "carte géographie satellite géospatial خريطة قمر صناعي",
  healthcare: "santé médical médecin patient صحة طبيب",
  academic: "recherche étude histoire science بحث دراسة",
  "spatial-computing": "réalité virtuelle augmentée 3d virtuel واقع افتراضي",
  research: "recherche étude analyse بحث تحليل",
};

export const SPECIALISTS_48: Specialist[] = build();
export const SPECIALISTS_TOTAL = SPECIALISTS_48.length;
export const AGENCY_INVITED_TOTAL = SPECIALISTS_48.filter((a) => a.group.startsWith("Carte Agency") || a.group.startsWith("GitHub Copilot")).length;
export const STUDIO_TOTAL = SPECIALISTS_TOTAL - AGENCY_INVITED_TOTAL;

/** Supervisor déterministe : les spécialistes dont la fiche recoupe le plus
    la question. Aucun modèle ne choisit — une règle lisible et rejouable. */
export function matchSpecialists(question: string, limit = 2): { agent: Specialist; score: number }[] {
  const q = words(question);
  if (!q.size) return [];
  const nameWords = (a: Specialist) => words(a.name);
  return SPECIALISTS_48.map((agent) => {
    let score = 0;
    for (const w of q) if (agent.words.has(w)) score += 1;
    for (const w of q) if (nameWords(agent).has(w)) score += 3;
    if (score > 0 && !agent.id.startsWith("agency-") && !agent.id.startsWith("copilot-")) score += 1;
    return { agent, score };
  })
    .filter((x) => x.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** La consultation réelle d'un spécialiste : un appel modèle épinglé, cadré
    par la fiche de l'agent. L'avis est court, signé, et borné par ce que
    l'agent ne sait pas faire. En cas d'échec, on le dit — jamais d'avis
    inventé à sa place. */
export async function consultSpecialist(
  agent: Specialist,
  question: string,
  context: string,
  signal?: AbortSignal,
): Promise<string> {
  const system = `You are "${agent.name}", a specialist agent of the Zin studio (group: ${agent.group}).
Your documented expertise: ${agent.expertise}
${agent.cannot ? `Your documented limit: ${agent.cannot}\n` : ""}You are being consulted by the modular agent of the visitor chat, as one step of its pipeline. You do NOT address the visitor. You return a short specialist brief that the Worker module will use to write the final answer.
Rules:
- Stay strictly inside your expertise; if the question is outside it, say so in one line and give the closest useful pointer.
- Brief only: 60 to 160 words, in the user's language, concrete (facts, steps, the one number that matters).
- Never invent a price, a figure, a link or a capability. Studio prices come only from the context if present.
- Name your limit when it matters for this question.`;
  const user = `QUESTION DU VISITEUR :\n${question}\n\nCONTEXTE DÉJÀ RÉCUPÉRÉ PAR LES AUTRES ÉTAPES DU PIPELINE (extraits, peut être vide) :\n${context.slice(0, 4_500) || "(aucun)"}\n\nTon avis de spécialiste (${agent.name}) :`;
  try {
    const done = await routeChatComplete(
      "gemini-3.1-flash-lite",
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { strong: false, signal },
    );
    const text = done.content.trim().slice(0, 2_200);
    return text || "(le spécialiste n'a rien retourné)";
  } catch {
    return "(consultation du spécialiste indisponible — le Worker répond sans son avis, sans l'inventer)";
  }
}
