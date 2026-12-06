import type { IconName } from "@/app-shell/icons";
import { CEO_TOOL_COUNT } from "@/ceo/catalog";

/* Everything this site has, in one list.
 *
 * The complaint this file answers is the oldest one about a site that grew: sixty-odd pages, and no
 * place that says what the sixty are. The menu grew a link every time a page was finished, so it
 * ended up a wall you scan rather than a map you read — and a client who cannot find the thing in
 * four seconds decides the thing is not there.
 *
 * So: ONE list, five groups by what a person is trying to DO (not by which week it was built), and
 * three surfaces read it — the top bar (the few), the ☰ drawer (all of it), the ⌘K palette and
 * /directory (all of it, searchable). A page that is not in this list is not finished.
 *
 * Every entry carries the words a client would actually type, including the Darija ones, because
 * "fin kayn dakchi dyal l-aswat" has to find /voice.
 */

export type Section = "workspace" | "make" | "grow" | "learn" | "live" | "small";

export type Place = {
  href: string;
  label: string;
  /** one line, the answer to "what is this for" */
  desc: string;
  icon: IconName;
  section: Section;
  /** how a person would search for it — English and Darija */
  tags?: string[];
  /** the handful that also earn a place in the top bar */
  prime?: boolean;
  /** needs an admin account */
  admin?: boolean;
};

export const SECTIONS: { id: Section; label: string; note: string; icon: IconName }[] = [
  { id: "workspace", label: "Your desk", note: "where you are, what you made, what it cost", icon: "home" },
  { id: "make", label: "Make", note: "text, pictures, video, voice, code — the work itself", icon: "sparkles" },
  { id: "grow", label: "Grow", note: "clients, posts, search, security — the business side", icon: "leads" },
  { id: "learn", label: "Learn", note: "a path, a lesson, a source, the skills behind it", icon: "class" },
  { id: "live", label: "Live & data", note: "what is happening right now, and what the machine knows", icon: "satellite" },
  { id: "small", label: "Small print", note: "the app, the rules, the help", icon: "file" },
];

export const PLACES: Place[] = [
  /* /travail — trois étapes : un CV noté, de vraies offres lues dans six API publiques, un dossier
     prêt à envoyer. Publique, gratuite, sans modèle. Elle est ici parce que la règle de ce fichier est
     explicite : une page absente de cette liste n'est pas finie — et une page qu'on ne peut pas
     trouver est une page qui n'existe pas. */
  { href: "/travail", label: "Travail · CV & offres", desc: "Ton CV noté sur 100 avec le barème affiché, de vraies offres lues dans six sources publiques (source et lien vérifiés), et un dossier prêt — objet, lettre, pièces — que tu envoies toi-même", icon: "mail", section: "grow", tags: ["cv", "travail", "emploi", "offre", "offres", "postuler", "candidature", "recrutement", "job", "السيرة", "عمل", "وظيفة", "توظيف", "عرض"], prime: false },
  // ── your desk ────────────────────────────────────────────────────────────
  { href: "/inside", label: "Visite du studio", desc: "Douze écrans expliqués avec leur capture : ce que chacun fait, ce qu'il coûte, et la ligne où il s'arrête", icon: "map", section: "learn", tags: ["tour", "visite", "captures", "screenshots", "comment ça marche", "what is inside", "guide"], prime: false },
  { href: "/directory", label: "Every page", desc: "The whole site on one page, grouped and searchable — this list, rendered", icon: "map", section: "workspace", tags: ["all", "index", "map", "sitemap", "plan du site"] },
  { href: "/home", label: "Home", desc: "Your dashboard: what to do next, and what is left of your tokens", icon: "home", section: "workspace", tags: ["dashboard", "accueil", "start", "البداية"], prime: true },
  { href: "/dashboard", label: "Dashboard", desc: "Le tableau de bord du studio façon Helios : solde de tokens, activité récente, raccourcis de création et courbe de consommation — vos vraies données de compte", icon: "home", section: "workspace", tags: ["dashboard", "tableau de bord", "tokens", "activité", "performance", "لوحة", "رصيد"], prime: true },
  { href: "/os", label: "Desk", desc: "Zin OS: the morning, the missions, the files — in one place", icon: "home", section: "workspace", tags: ["os", "bureau", "maktab", "missions"] },
  { href: "/library", label: "Library", desc: "Everything you made, in one list, downloadable", icon: "library", section: "workspace", tags: ["files", "history", "creations", "l-maktaba"] },
  { href: "/runs", label: "Runs", desc: "What the agent did, step by step, kept", icon: "clock", section: "workspace", tags: ["history", "log", "journal", "agent runs"] },
  { href: "/ceo", label: "Zin CEO", desc: `${CEO_TOOL_COUNT} outils réels organisés en cinq départements : le CEO route l’objectif, le graphe exécute une liste fermée, garde le checkpoint et montre les appels de chaque course`, icon: "agent", section: "workspace", tags: ["ceo", "departments", "départements", "build", "design", "grow", "make", "run", "équipe", "team", "مدير", "أقسام"], prime: false },
  { href: "/system", label: "Système agentique", desc: "La console commune : agents, mémoire, outils, MCP, A2A, RAG 768-d, SOP, FinOps et sécurité — avec quatorze contrôles déterministes exécutés et les limites de chaque couche", icon: "agent", section: "workspace", tags: ["system", "système", "agentic", "architecture", "control plane", "console", "agents", "mcp", "rag", "observability", "نظام", "وكلاء", "مراقبة"], prime: false },
  { href: "/tier1", label: "Gouvernance Tier 1", desc: "SOP multi-clients (Darija/AR/FR), plafonds FinOps 99/199/299 MAD, HITL Telegram signé HMAC, pont ACP n8n et reçus d’exécution SHA-256", icon: "shield", section: "workspace", tags: ["tier1", "sop", "finops", "a2a", "acp", "n8n", "telegram", "receipt", "darija", "حوكمة", "درهم"], prime: false },
  { href: "/hyperstack", label: "HyperStack · Python + Rust + 3D", desc: "vLLM GPU Brain (10×), LangGraph Self-Healing Code, Vision-to-Action Playwright/PyAutoGUI, Rust WASM Router (<1ms) et Tauri Desktop", icon: "bolt", section: "workspace", tags: ["vllm", "langgraph", "rust", "tauri", "actix", "playwright", "pyautogui", "threejs", "wasm"], prime: false },
  { href: "/obs", label: "Observabilité · Observability", desc: "Every run as a waterfall: each tool's real duration and price, the cache hit rate, and a box that answers questions about your own telemetry", icon: "clock", section: "workspace", tags: ["observability", "traces", "waterfall", "latency", "cost", "logs", "telemetry", "مراقبة", "تتبع", "بطيء", "كلفة", "أدوات"], prime: false },
  { href: "/eval", label: "Le mizan · The scale", desc: "Eight checks a machine can settle with no model — the script, the shape, every price traceable to a tool, calibration, steps, safety, quotations, links — plus a box that grades any model's answer", icon: "approve", section: "workspace", tags: ["eval", "quality", "grading", "trust", "hallucination", "ميزان", "جودة", "تقويم", "اختراع", "مصدر"], prime: false },
  { href: "/review", label: "Review", desc: "What the agent wants to do, waiting for your yes", icon: "approve", section: "workspace", tags: ["approve", "queue", "safety", "moawafaqa"] },
  { href: "/video-prompt", label: "Studio Vidéo IA — Prompt horodaté", desc: "Une idée en Darija/FR → prompt vidéo multi-shot chronométré (Kling · Veo 3 · Seedance · Runway) + caption virale, keyword commentaire et shot list de montage", icon: "bolt", section: "workspace", tags: ["video", "kling", "seedance", "veo", "runway", "prompt", "horodaté", "outfit swap", "reel", "tiktok", "vidéo", "فيديو"] },
  { href: "/billing", label: "Tokens & plans", desc: "Your balance, the packs, and what a job costs", icon: "bolt", section: "workspace", tags: ["price", "pay", "tokens", "money", "abo", "prix", "paiement", "argent"] },
  { href: "/paiement", label: "Paiement Direct (CMI / Stripe)", desc: "Abonnements Entreprise en MAD & EUR/USD par CMI Maroc 3D Secure ou Stripe Live, avec activation automatique instantanée du compte et facture TTC", icon: "bolt", section: "workspace", tags: ["cmi", "stripe", "paiement", "maroc", "mad", "facture", "abonnement", "أداء", "اشتراك"] },
  { href: "/account", label: "Account", desc: "Your name, your password, your sessions", icon: "user", section: "workspace", tags: ["profile", "password", "settings", "compte", "mot de passe", "profil"] },
  { href: "/download", label: "Get the app", desc: "Zin on Windows and macOS — the installers, really built", icon: "box", section: "workspace", tags: ["install", "mac", "windows", "telecharger", "app"] },

  // ── make ─────────────────────────────────────────────────────────────────
  { href: "/mascot", label: "Zin · le mascotte", desc: "The character: one superellipse (n = 2.7), ten states fed by the run, a colour per model, a card you can keep as one SVG", icon: "sparkles", section: "make", tags: ["mascot", "character", "avatar", "logo", "زين", "ماسكوت", "شخصية", "logo", "brand", "sticker", "card", "svg"], prime: false },
  { href: "/chat", label: "Chat & agents", desc: "La conversation, l'agent qui exécute une tâche avec ses outils, et l'équipe qui se répartit le travail — une page", icon: "chat", section: "make", tags: ["talk", "question", "ask", "agent", "agent team", "agentic", "chat"], prime: true },
  { href: "/agents", label: "Agent team", desc: "A graph of agents, not a prompt: planner, researcher, worker, critic, and a stop that waits for your yes — every node checkpointed, every run resumable", icon: "agent", section: "make", tags: ["agents", "langgraph", "graph", "multi-agent", "supervisor", "human in the loop", "state machine", "workflow", "فرقة", "وكلاء", "agents team"], prime: true },
  { href: "/managed-agents", label: "Managed agents", desc: "Décris l'objectif — Zin's intake→plan→research→work→critique→approve→write graph ships the work: checkpointed, resumable, human-in-the-loop, free pour commencer", icon: "robot", section: "make", tags: ["managed agents", "claude managed agents", "managed", "وكلاء", "إدارة الوكلاء", "autopilot", "approval", "supervision"], prime: false },
  { href: "/design-skills", label: "Zin Design skills", desc: "The nine skills that make Zin Design better — clear prompting, tokens, responsive, production-grade code — كل وحدة ببرومبت جاهز لوضع ✨ فـ Copilot", icon: "sparkles", section: "learn", tags: ["design", "zin design", "claude design", "skills", "prompt to design", "design tokens", "responsive", "design system", "تصاميم", "برومبت"], prime: false },
  { href: "/site-agent", label: "Site Agent · وكيل الموقع", desc: "Collez l'adresse de votre site : l'agent le lit et répond aux visiteurs à partir de votre contenu ; widget installable par code ou fichier", icon: "site", section: "grow", tags: ["site agent", "widget", "chat site", "visiteurs", "وكيل الموقع", "موقع"], prime: false },
  { href: "/persona-clone", label: "Clone Persona · SITIN", desc: "Clone digital configurable (style, services, lien) : il répond comme vous, qualifie les leads en 2 questions et transfère les leads chauds vers WhatsApp/Calendly", icon: "chat", section: "grow", tags: ["clone", "persona", "leads", "instagram", "sitin", "twin", "استنساخ", "شخصية"], prime: false },
  { href: "/bug-fixer", label: "Bug Fixer Agent · Debug", desc: "Agent de debugging : erreur et code analysés (root cause, fix minimal, preuve par commandes) + relecture de fix ; fichiers Claude Code/Cursor téléchargeables", icon: "code", section: "workspace", tags: ["bug", "debug", "erreur", "code", "test", "claude code", "cursor", "خطأ", "برمجة"], prime: false },
  { href: "/contract-intelligence", label: "Contract Intelligence · Contrats", desc: "Analyse IA de contrats pour grandes sociétés : extraction structurée avec citations-preuves, risque vert/orange/rouge, échéances et alertes", icon: "agent", section: "grow", tags: ["contrat", "juridique", "legal", "risque", "fournisseur", "عقد", "قانوني"], prime: false },
  { href: "/gestion-locative", label: "Gestion locative & syndic", desc: "Agent WhatsApp des propriétaires, conciergeries Airbnb et syndics : tickets de panne, rappels de loyer, check-in, ménage, charges de résidence", icon: "chat", section: "grow", tags: ["location", "loyer", "syndic", "airbnb", "appartement", "panne", "كراء", "سكن"], prime: false },
  { href: "/drone-insight", label: "DroneInsight · Analyse drone", desc: "Photo de drone analysée par IA : défauts classés par gravité, éléments visibles, recommandations, rapport — solaire, agriculture, BTP, toits", icon: "agent", section: "grow", tags: ["drone", "inspection", "solaire", "agriculture", "toit", "btp", "درون", "تصوير جوي"], prime: false },
  { href: "/robot-polyvalent", label: "Robot Polyvalent · OmniBrain", desc: "Cerveau robot universel : ordre en darija compris par LLM, plan validé par règles de sécurité, exécution simulée puis réelle (ROS 2 / HAL)", icon: "agent", section: "grow", tags: ["robot", "omnibrain", "bras", "automation", "industrie", "روبوت", "ذراع"], prime: false },
  { href: "/phone-guard", label: "Phone Guard", desc: "Support sécurité téléphone : piratage, compte volé, téléphone perdu, arnaque — pas à pas, en darija", icon: "agent", section: "grow", tags: ["phone", "sécurité", "piraté", "hacked", "whatsapp volé", "téléphone perdu", "arnaque", "هاتف", "أمان"], prime: false },
  { href: "/receptionniste", label: "Réceptionniste WhatsApp", desc: "Cliniques, dentistes, salons, auto-écoles : réponses 24/7 en darija, rendez-vous, rappels 24h et 2h", icon: "chat", section: "grow", tags: ["réceptionniste", "rendez-vous", "rdv", "whatsapp", "clinique", "dentiste", "salon", "auto-école", "حجز", "موعد"], prime: false },
  { href: "/production", label: "Production & Maintenance", desc: "Usines et ateliers : panne déclarée en darija → ticket, alerte technicien, production enregistrée", icon: "agent", section: "grow", tags: ["production", "maintenance", "panne", "usine", "machine", "ticket", "صناعة", "صيانة"], prime: false },
  { href: "/team", label: "L'équipe · 25 agents", desc: "25 agents en cinq groupes — marketing, ventes, opérations, design, polyvalents — chaque carte ouvre la vraie page", icon: "map", section: "workspace", tags: ["équipe", "team", "25 agents", "agents", "فريق", "وكلاء"], prime: false },
  { href: "/agents-n8n", label: "Bibliothèque n8n", desc: "Les agents en blocs n8n prêts à copier dans votre projet : icône, nom, prompt, modèle", icon: "flow", section: "workspace", tags: ["n8n", "workflow", "agents", "bibliothèque", "automatisation", "نسخ"], prime: false },
  { href: "/apex", label: "Face", desc: "Talk to Zin out loud: the head that moves while it speaks", icon: "face", section: "make", tags: ["voice", "speak", "voix", "avatar"] },
  { href: "/prompt", label: "Prompt composer", desc: "Act as · create a · show as — build the prompt, copy it, send it", icon: "sparkles", section: "make", tags: ["prompt", "cheat sheet", "role", "formula"] },
  { href: "/studio", label: "Image & video", desc: "Text to image, image to video, site from a picture", icon: "image", section: "make", tags: ["image", "picture", "video", "tswira", "design", "photo", "vidéo", "video editing"], prime: true },
  { href: "/voice", label: "Voice studio", desc: "322 voices to hear, transcription, cloning, a shaper", icon: "voice", section: "make", tags: ["voice", "tts", "speech", "voice", "voices", "dubbing", "cloning", "voix", "voz", "transcription", "صوت", "الصوتي", "نسخ", "تحويل الصوت", "تسجيل", "التسجيل", "تسجيلات", "أصوات", "كلام"] },
  { href: "/flow", label: "Workflows", desc: "Un tableau de nœuds : entrées, IA, web, documents, code, condition, image — et les nœuds Telegram, X, Facebook, Instagram qui composent la requête et publient vraiment avec votre clé", icon: "flow", section: "make", tags: ["workflow", "workflows", "automatisation", "automation", "n8n", "flow", "nodes", "noeuds", "telegram", "twitter", "x", "facebook", "instagram", "social", "publier", "publish"], prime: false },
  { href: "/montage", label: "Vidéo — tout en un", desc: "Une page : l'éditeur de montage, 157 styles de film, le texte animé, les plans libres, la banque d'images et les mouvements de caméra", icon: "montage", section: "make", tags: ["video", "edit", "cut", "montage", "films", "motion", "text animé", "stock", "b-roll", "images libres", "animate", "camera", "mp4", "sous-titres", "vidéo"], prime: true },
  { href: "/realisateur", label: "Zin Réalisateur — من الفكرة حتى الفيلم", desc: "وكيل الفيديو الواحد: فكرة · prompt · رابط فيديو · PDF → fiche production + فيلم على canvas + pack publication، ويتعلم من réalisations ديالك", icon: "montage", section: "make", tags: ["video", "reel", "tiktok", "youtube", "realizateur", "montagiste", "shorts", "hook", "captions", "فيلم", "ريل", "مونتاج", "وكيل الفيديو"], prime: false },
  { href: "/math", label: "Maths en vidéo", desc: "Série de Fourier, tangente, cube 3D, superellipse, Riemann — dessinés ici, réglables, et exportés en MP4 par FFmpeg dans le navigateur", icon: "motion", section: "make", tags: ["math", "maths", "manim", "manimgx", "fourier", "animate", "animation mathématique", "riemann", "tangente", "cube", "vidéo maths", "رياضيات", "matematik", "cours"], prime: false },
  { href: "/brain", label: "Bibliothèque · Brain", desc: "Every method, every tool, every page this studio knows — one index, searchable in French, Arabic and English", icon: "library", section: "learn", tags: ["knowledge", "brain", "مكتبة", "الدماغ", "mokh", "library", "what can it do", "طريقة عمل", "method", "search", "بحث"], prime: false },
  { href: "/diagram", label: "Diagram", desc: "A repository drawn properly: layers, verbs, tones, source links", icon: "diagram", section: "make", tags: ["architecture", "flowchart", "mermaid", "drawio", "diagramme"] },
  { href: "/sandbox", label: "Sandbox", desc: "Run JavaScript and Python, see the output, keep the good part", icon: "box", section: "make", tags: ["run", "python", "javascript", "test"] },
  { href: "/context", label: "Long context", desc: "A whole book or repository, askable, with citations", icon: "book", section: "make", tags: ["pdf", "document", "cite", "read long"] },
  { href: "/convert", label: "Convertir un fichier", desc: "Images, PDF, Word, Excel, PowerPoint, TXT, Markdown, CSV et JSON — une liste fermée de conversions réelles, avec la fonction exécutée et les limites affichées", icon: "file", section: "make", tags: ["convert", "conversion", "convertisseur", "pdf", "docx", "xlsx", "pptx", "doc", "xls", "ppt", "png", "jpg", "webp", "svg", "csv", "json", "تحويل", "ملف", "حول", "t7wil"] },
  { href: "/rag", label: "Retrieval · RAG", desc: "Mots-clés, vecteur, fusion RRF et rerank : les quatre étages d’une recherche hybride, avec leurs scores, leurs sources et le banc d’essai qui mesure chaque étage — sans clé, sans modèle", icon: "book", section: "make", tags: ["rag", "retrieval", "search", "recherche", "hybrid", "bm25", "vector", "embedding", "rerank", "chunks", "استرجاع", "بحث", "مصادر"], prime: false },

  // ── grow ─────────────────────────────────────────────────────────────────
  { href: "/atelier", label: "L'atelier", desc: "Un sujet → sept étapes : recherche, tri chiffré, idée retenue, missions qui nomment de vrais outils, production, audit, rapport", icon: "agent", section: "grow", tags: ["atelier", "workflow", "agent", "recherche", "deep research", "missions", "audit", "ورشة"], prime: false },
  { href: "/guichet", label: "Le guichet", desc: "Posez la question : le prix, le délai, ce qui est compris et ce qui ne l'est pas — réponses tirées des neuf offres, sans compte", icon: "chat", section: "grow", tags: ["guichet", "chat", "question", "prix", "devis", "combien", "delai", "بشحال", "الثمن", "سؤال"], prime: false },
  { href: "/services", label: "Services & prix", desc: "Neuf offres avec le prix de départ : audit, contenu, site, outil, vidéo, identité, formation, campagne e-mail — demande sans compte", icon: "tag", section: "grow", tags: ["services", "prix", "devis", "combien", "tarif", "offre", "prestation", "خدمات", "الثمن", "بشحال"] },
  { href: "/leads", label: "Leads", desc: "Find businesses by phone, e-mail and website — and the ones without a site", icon: "leads", section: "grow", tags: ["clients", "prospects", "phone", "mappe", "leads", "clientes", "entreprise"], prime: true },
    { href: "/ad-studio", label: "Ad Studio", desc: "Un brief produit devient annonces, landing page exportable, prompts photo et scripts de shorts 9:16 — généré ici même, sans chiffre inventé", icon: "montage", section: "grow", tags: ["ad studio", "publicité", "ads", "landing page", "shorts", "tiktok", "reels", "tryad", "إعلانات", "صفحة هبوط", "فيديو قصير"], prime: false },
  { href: "/campaign", label: "Campagne e-mail", desc: "Un message, cent adresses : les refus et les doublons montrés avant, le rendu des trois premiers destinataires, un envoi de contrôle à vous-même, puis l’envoi avec votre clé Resend ou Brevo — rien n’est stocké", icon: "mail", section: "grow", tags: ["email", "mail", "campagne", "campaign", "mailing", "cold email", "prospection", "relance", "resend", "brevo", "بريد", "حملة"], prime: false },
  { href: "/automatisation", label: "L’automatisation", desc: "Une démo tourne une fois, un système tient sur sept couches : déclencheur, actions, poignée d’erreur, retry et clé d’idempotence, alerte, trace et coût, porte humaine — avec le bouton qui montre ce que la démo laisse de côté", icon: "flow", section: "grow", tags: ["automatisation", "automation", "workflow", "n8n", "make", "zapier", "no code", "retry", "أتمتة", "سير عمل"], prime: false },
  { href: "/product-3d", label: "Product 3D", desc: "Page produit 3D qui tourne, s éclate en pièces étiquetées, mode Play 25 s au cadre Reels 1080×1920, specs saisies jamais inventées et DM de vente généré", icon: "montage", section: "make", tags: ["3d", "produit", "product page", "reels", "teardown", "éclaté", "منتج ثلاثي الأبعاد"], prime: false },
    { href: "/root-cause", label: "Root-Cause Fixer", desc: "Diagnostic cause racine multi-domaines (usine, code, structure, IA) : causes classées, tests qui tranchent, 5 Pourquoi, correctif proposé — jamais appliqué automatiquement", icon: "radar", section: "grow", tags: ["root cause", "cause racine", "panne", "bug", "memory leak", "drift", "سبب جذري", "تشخيص عطل"], prime: false },
  { href: "/diagnostic", label: "Le diagnostic", desc: "Une adresse, trois agents : le premier lit la page (titres, images, vidéos, formulaires, poids), le deuxième regarde ce qui est laissé ouvert (en-têtes absents, contenu mixte, fichiers exposés, liens dangereux), le troisième écrit le texte exact qui ferme chaque faille — rapport PDF, diagramme 3D du site en trois couches, et un script Python à faire tourner chez vous", icon: "radar", section: "grow", tags: ["diagnostic", "audit", "securite", "security", "failles", "headers", "en-tetes", "pdf", "rapport", "report", "scanner", "site", "فحص", "أمان", "تقرير"], prime: false },
  { href: "/atlas", label: "L’atlas", desc: "Le studio sur une planche : la carte en trois bandes (chez vous, chez nous, dehors), les sept couches avec leur dessin, cinq étapes vers les vraies pages, et quatre chiffres avec leur date et leur porte", icon: "map", section: "grow", tags: ["atlas", "planche", "carte", "map", "schema", "overview", "vue d ensemble", "خريطة", "لوحة"], prime: true },
  { href: "/guide", label: "Le guide express", desc: "La fiche de référence en une page : accès, quatre façons de commencer, interface annotée, cinq modes et leurs outils, et le dépannage — chaque étape mène à une page qui existe", icon: "book", section: "learn", tags: ["guide", "aide", "help", "mode d emploi", "reference", "fiche", "job aid", "tutorial", "دليل", "شرح"], prime: false },
  { href: "/architecture", label: "L’architecture", desc: "La pile réelle couche par couche avec ses deux rails — sécurité à gauche, observabilité à droite —, la boucle d’un agent en sept temps, et la feuille de route en trois tons : en ligne, ensuite, refusé", icon: "box", section: "grow", tags: ["architecture", "stack", "pile", "layers", "couches", "agents", "schema", "roadmap", "معمارية", "طبقات"], prime: false },
  { href: "/delivrabilite", label: "Délivrabilité", desc: "MX, SPF, DMARC et DKIM lus comme le fait le serveur qui reçoit : quatre vérifications, l’enregistrement brut à côté de chaque constat, et ce que le DNS ne peut pas savoir", icon: "shield", section: "grow", tags: ["delivrabilite", "deliverability", "spf", "dkim", "dmarc", "mx", "spam", "email", "dns", "بريد", "سبام", "تسليم"], prime: false },
  { href: "/caracteres", label: "Caractères invisibles", desc: "Collez un texte, voyez les caractères qui cassent tout : espace de largeur nulle, liant, trait d’union conditionnel, marque de direction — nommés, expliqués, retirés si vous voulez", icon: "text", section: "make", tags: ["invisible", "zero width", "zwsp", "caracteres", "unicode", "copier coller", "bom", "حروف خفية", "نسخ لصق"], prime: false },
  { href: "/perimetre", label: "Le périmètre", desc: "Ce qu’on fait, ce qu’on fait à moitié, ce qu’on ne fait pas : huit branches du métier et trente lignes, chacune avec la raison, le prix de la liste et les six questions à poser à n’importe quel studio", icon: "approve", section: "grow", tags: ["périmètre", "scope", "ce qu’on fait", "ce qu’on ne fait pas", "devis", "frontière", "agence", "النطاق", "ما نفعله", "ما لا نفعله"], prime: false },
  { href: "/sequence", label: "La séquence e-mail", desc: "La carte des e-mails, en six étapes et douze messages : choisissez un objectif, le chemin s’allume, chaque e-mail donne son brief et son temps d’écriture — et les trois branches qu’on refuse d’envoyer sont nommées avec leur raison", icon: "flow", section: "grow", tags: ["séquence", "sequence", "blueprint", "funnel", "tunnel", "automation", "e-mail", "email", "plan", "خريطة", "تسلسل", "بريد"], prime: false },
  { href: "/content", label: "Content engine", desc: "One idea in, thirty pieces out: six rooms — research, scripts, video sheets, covers, captions, metrics — that really run", icon: "flow", section: "grow", tags: ["content", "system", "campaign", "carousel", "reels", "repurpose", "one idea thirty", "محتوى", "عمل", "content engine"] },
  { href: "/insta", label: "Instagram", desc: "Reels, captions, carousels, and a plan for the month", icon: "insta", section: "grow", tags: ["social", "reels", "captions", "instagram"] },
  { href: "/queue", label: "Scheduled posts", desc: "A queue with real dates, and a free cron that wakes it", icon: "queue", section: "grow", tags: ["calendar", "schedule", "posts", "programmation"] },
  { href: "/remix", label: "Remix", desc: "Take a hit video apart and rebuild it as yours", icon: "remix", section: "grow", tags: ["copy", "viral", "hook", "remix"] },
  { href: "/seo", label: "SEO audit", desc: "Score a page, list the fixes, show the searches people type", icon: "seo", section: "grow", tags: ["google", "search", "ranking", "seo", "référencement"] },
  { href: "/security", label: "Security audit", desc: "Headers, cookies, exposed files — with the evidence", icon: "shield", section: "grow", tags: ["security", "audit", "headers", "securite", "sécurité"] },
  { href: "/agentic", label: "Agentic CI", desc: "A GitHub agentic workflow file, checked and ready to push", icon: "robot", section: "grow", tags: ["github actions", "ci", "ci/cd"] },
  { href: "/data", label: "Backend", desc: "A real endpoint for a page: records, keys, CORS", icon: "database", section: "grow", tags: ["api", "database", "backend", "endpoint"] },
  { href: "/lead-catcher", label: "Lead Catcher · Auto Booking", desc: "Chaque lead répond en < 60s, qualifié chaud/tiède/froid et RDV calé dans Google/Cal.com — 3 packs (500/1200/2000 $ setup, 150/300/500 $/mois), prompt n8n complet et démo live", icon: "leads", section: "grow", tags: ["lead catcher", "auto booking", "lead", "leads", "prospect", "rdv", "booking", "whatsapp", "instagram", "n8n", "claude", "capture", "prospection", "صيد العملاء", "حجز"], prime: true },
  { href: "/site-doctor", label: "Site Doctor · Audit & Protection", desc: "Audit passif réel (headers, SSL, .env exposé, DMARC) noté A→F avec preuve ligne-à-ligne, rapport Darija/FR et fixes Nginx/Apache/Cloudflare prêts à coller — 3 packs 50→800 $ + monitoring", icon: "shield", section: "grow", tags: ["site doctor", "audit", "protection", "security", "securite", "headers", "ssl", "waf", "monitoring", "wordpress", "طبيب الموقع", "حماية", "فحص"], prime: true },
  { href: "/nexus", label: "ZIN Nexus · One page, whole studio", desc: "Futuristic hub: 88 pages, 66 tools, 7 agents, 1 chat — une page, tout le studio. Animé, fouillable, branché sur le vrai routeur. Bento pro max.", icon: "sparkles", section: "workspace", tags: ["nexus", "hub", "console", "command center", "tout", "all", "studio", "futuristic", "ui ux", "pro max", "anime", "كل شيء"], prime: true },
  { href: "/mytools", label: "My tools", desc: "Tools the agent wrote and tested for you", icon: "wrench", section: "grow", tags: ["scripts", "custom", "toolkit"] },

  // ── learn ────────────────────────────────────────────────────────────────
  { href: "/learn", label: "Path", desc: "A goal becomes a path of real links", icon: "path", section: "learn", tags: ["roadmap", "goal", "learn", "t3ellem", "apprendre", "formation"] },
  { href: "/path", label: "AI path (50 steps)", desc: "From 'what is AI' to something you shipped, one evening each", icon: "map", section: "learn", tags: ["ai", "course", "steps", "roadmap"] },
  { href: "/class", label: "Class", desc: "A topic becomes a lesson, with a quiz at the end", icon: "class", section: "learn", tags: ["lesson", "quiz", "teach", "dars"] },
  { href: "/class/themes", label: "Styles de deck · Deck styles", desc: "Seven deck styles for the class builder — every card is a real first slide, one click starts a class in it", icon: "sparkles", section: "learn", tags: ["deck", "slides", "template", "theme", "style", "ستايل", "ديك", "درس", "presentation", "pptx", "قوالب"], prime: false },
  { href: "/study", label: "Study", desc: "A source becomes a vault and a tutor", icon: "study", section: "learn", tags: ["notes", "flashcards", "revision"] },
  { href: "/read", label: "Read a file", desc: "Word, Excel, PowerPoint and PDF → Markdown you can use", icon: "file", section: "learn", tags: ["pdf", "docx", "convert", "qra"] },
  { href: "/skills", label: "Skills", desc: "The briefs the agent works from, readable and downloadable", icon: "sparkles", section: "learn", tags: ["method", "brief", "playbook", "skills"] },
  { href: "/harness", label: "Le harnais · Harness", desc: "How Claude is built, laid next to the files here that do the same thing — with the number that proves each row", icon: "code", section: "learn", tags: ["claude", "harness", "architecture", "hooks", "subagents", "skills", "context", "compaction", "tool search", "كيف بُني", "هارنيس", "بنيان"], prime: false },
  { href: "/stack", label: "Architecture", desc: "The eight layers of an agent, audited against this repository", icon: "code", section: "learn", tags: ["how it works", "architecture", "audit", "diagram"] },
  { href: "/understand", label: "Understand a site", desc: "Any website — or a repository — drawn as a map you can walk", icon: "map", section: "learn", tags: ["github", "code map", "repo", "website", "site map", "audit site", "analyse"] },
  { href: "/radar", label: "Radar", desc: "Every repository on the list, with the honest verdict", icon: "radar", section: "learn", tags: ["github", "list", "repos"] },
  { href: "/free", label: "Free stack", desc: "Thirteen things to run on, with the catch written next to each", icon: "tag", section: "learn", tags: ["free", "hosting", "tools", "gratuit"] },
  { href: "/casablanca", label: "BNI CASA — Casablanca city builder", desc: "بْني مدينة كازا : درب السلطان → العاصمة الاقتصادية. Budget DH, الرضا, أحداث darji, نار و يوم — un city builder complet dans le navigateur", icon: "gamepad", section: "make", tags: ["game", "city builder", "casablanca", "كازا", "bni", "jeu", "بناء", "مدينة"] },
  { href: "/gamedev", label: "Game dev", desc: "76 game-dev skills and a router across 12 engines", icon: "gamepad", section: "learn", tags: ["game", "unity", "godot", "jeu"] },
  { href: "/tools", label: "Linux tools", desc: "The toolbox: sherlock, nmap, yt-dlp, scrapy…", icon: "toolbox", section: "learn", tags: ["tools", "linux", "cli", "adawat"] },
  { href: "/linux", label: "Kali arsenal", desc: "The owner's copy: the Kali menus, the apt line for each, the repos behind them — and Holo Zin reading it out loud", icon: "chip", section: "learn", admin: true, tags: ["kali", "linux", "hacking", "pentest", "arsenal", "security tools", "holo zin", "adawat", "kali linux"] },
  { href: "/shell", label: "Shell setup", desc: "zsh + oh-my-zsh: the .zshrc for your machine", icon: "prompt", section: "learn", tags: ["zsh", "terminal", "setup"] },

  // ── live & data ──────────────────────────────────────────────────────────
  { href: "/news", label: "Hacker News", desc: "The front page, six feeds, the whole archive searchable, the comments", icon: "chat", section: "live", tags: ["hacker news", "hn", "tech news", "startups", "akhbar", "news"] },
  { href: "/apis", label: "Free APIs", desc: "26 keyless APIs called live, with the latency and the catch", icon: "plug", section: "live", tags: ["api", "free", "keyless", "gratuit", "developer", "tools"] },
  { href: "/agents-live", label: "Zin Live · الوكلاء حيّة", desc: "غرفة live ديال سبعة وكلاء ديال النشاط التقني: تكلّم معاهم بالصوت، «شوف شاشتي» (VLM)، اتصال P2P بنات بنادم", icon: "agent", section: "live", tags: ["live", "وكلاء", "agents", "بث", "صوت", "مكالمة", "P2P", "voix", "live room"] },
  { href: "/watch", label: "Live watch", desc: "Aircraft, satellites, quakes and weather over a place", icon: "satellite", section: "live", tags: ["radar", "planes", "iss", "live", "now"] },
  { href: "/match", label: "Match", desc: "Match l-yom: the time, the channels, the official link", icon: "ball", section: "live", tags: ["football", "match", "live sport", "kora"] },
  { href: "/geo", label: "Geo", desc: "Where was this photo taken? With the evidence", icon: "globe", section: "live", tags: ["photo", "location", "exif", "geo"] },
  { href: "/rea", label: "RE lab", desc: "Reverse engineering: APK, ELF, PCAP, bundles", icon: "chip", section: "live", tags: ["reverse", "apk", "binary", "security"] },
  { href: "/mcp", label: "MCP", desc: "Zin's tool registry for other agents, read-only", icon: "plug", section: "live", tags: ["mcp", "api for agents", "claude", "cursor"] },
  { href: "/terminal", label: "Terminal", desc: "Une ligne pour tout : un devis, un audit, un parcours, une question — avec le livre des commandes et la console", icon: "terminal", section: "make", tags: ["command line", "terminal", "shell", "commands", "console", "devis"], prime: false },
  { href: "/verify", label: "Vérifier un trucage", desc: "Un visage recollé, une voix clonée : les traces mesurées dans votre navigateur, photo et son — rien n'est envoyé", icon: "shield", section: "live", tags: ["deepfake", "trucage", "voix clonée", "clone voice", "fake", "forensics", "ela", "spectre", "vérifier", "كشف التزييف", "voice"] },

  // ── small print ──────────────────────────────────────────────────────────
  { href: "/support", label: "Support", desc: "How to reach a human, and the answers people ask for", icon: "mail", section: "small", tags: ["help", "contact", "aide"] },
  { href: "/router", label: "AI providers", desc: "Keys, models and the router behind every tool", icon: "plug", section: "small", tags: ["keys", "models", "provider", "api"], admin: true },
  { href: "/privacy", label: "Privacy", desc: "What is stored, what is not, and for how long", icon: "shield", section: "small", tags: ["rgpd", "data", "privacy"] },
  { href: "/terms", label: "Terms", desc: "The rules of using this site", icon: "file", section: "small", tags: ["conditions", "legal", "terms"] },
  { href: "/refunds", label: "Refunds", desc: "When a token pack comes back", icon: "card", section: "small", tags: ["refund", "money back", "remboursement"] },
  { href: "/admin", label: "Admin", desc: "The owner's dashboard: users, prices, keys", icon: "admin", section: "small", tags: ["owner", "admin"], admin: true },
  // ── ajouts M4-M12 + galerie (2026-11-20) : la règle de ce fichier — une page absente n'existe pas ──
  { href: "/agents-gallery", label: "معرض الوكلاء · Galerie des agents", desc: "Les 576 spécialistes en personnages : cliquez, ils s'expliquent (texte + voix pro), puis partez travailler avec eux dans le chat", icon: "agent", section: "make", tags: ["agents", "galerie", "معرض", "وكلاء", "personnages", "spécialistes"] },
  { href: "/agent", label: "Zin AI Agent", desc: "Le studio réuni en un seul agent : ses capacités, ses limites écrites, et le chemin direct vers le chat", icon: "agent", section: "workspace", tags: ["agent", "zin", "وكيل"] },
  { href: "/tarifs", label: "Tarifs · الأسعار", desc: "Les plans en dirhams (99–299 MAD/mois), devis immédiat et facture proforma en ligne", icon: "card", section: "grow", tags: ["tarifs", "prix", "plans", "mad", "dirham", "الأسعار", "الثمن"] },
  { href: "/pack-smb", label: "Pack SMB Casablanca", desc: "Dix flux prêts pour commerces et ateliers marocains : darija, devis MAD, Telegram, IoT — avec leurs KPI", icon: "site", section: "grow", tags: ["smb", "commerce", "atelier", "Casablanca", "تجارة", "ورشة"] },
  { href: "/chat-quality", label: "Qualité du chat", desc: "Le tableau de bord qualité : examens, auto-audit, propositions d'actions graduées", icon: "approve", section: "workspace", tags: ["qualité", "جودة", "audit", "examens"] },
  { href: "/examen-public", label: "Examen public", desc: "Les résultats publics et datés des examens du studio — uniquement du mesuré, jamais des cibles", icon: "approve", section: "learn", tags: ["examen", "résultats", "امتحان", "نتائج"] },
  { href: "/iot-pilote", label: "Pilote IoT atelier", desc: "Le protocole d'atelier pilote : capteurs ESP32, seuils, alertes Telegram — jamais d'ordre automatique aux machines", icon: "satellite", section: "live", tags: ["iot", "capteur", "atelier", "esp32", "ورشة", "حساس"] },
  { href: "/partenaires", label: "Partenaires", desc: "Agences, formateurs, ateliers pilotes et intégrateurs paiement : quatre voies de partenariat", icon: "leads", section: "grow", tags: ["partenaires", "شركاء", "agence", "revendeur"] },
  { href: "/sla", label: "SLA & fiabilité", desc: "Disponibilité cible, temps de réponse, validation humaine et limites déclarées du studio", icon: "shield", section: "small", tags: ["sla", "fiabilité", "موثوقية", "engagements"] },
  { href: "/echelle", label: "L'échelle", desc: "Où le studio s'arrête sur l'échelle de l'IA, avec les preuves — et les barreaux qu'il ne prétendra jamais atteindre", icon: "map", section: "learn", tags: ["échelle", "limites", "سلم", "حدود"] },
  { href: "/bureau", label: "Le bureau", desc: "Cinq rôles et leurs commandes en lecture seule : catalogue, santé, sondes — aucune écriture", icon: "home", section: "workspace", tags: ["bureau", "rôles", "مكتب"] },
  { href: "/equipe", label: "L'équipe d'agents", desc: "Les quatre agents et leurs ordres : des actions en lecture seule, limitées par adresse", icon: "agent", section: "workspace", tags: ["équipe", "فريق", "agents"] },
  { href: "/code", label: "Code", desc: "L'espace code du studio : écrire, tester et comprendre du code avec l'agent", icon: "code", section: "make", tags: ["code", "programmation", "برمجة"] },
  { href: "/commands", label: "Commandes /", desc: "Les 37 commandes du chat : ce que chacune déclenche, et quand l'utiliser", icon: "chat", section: "learn", tags: ["commandes", "أوامر", "slash"] },
  { href: "/cyber", label: "Cyber", desc: "Le pôle cybersécurité du studio : posture défensive, durcissement, réponses cadrées", icon: "shield", section: "grow", tags: ["cyber", "sécurité", "أمن"] },
  { href: "/animate", label: "Animate", desc: "Donner vie à une image : les mouvements et leurs limites, dans le navigateur", icon: "motion", section: "make", tags: ["animation", "تحريك", "image animée"] },
  { href: "/films", label: "Films", desc: "La bibliothèque de styles de film et la chaîne vidéo du studio", icon: "film", section: "make", tags: ["films", "أفلام", "cinéma", "styles"] },
  { href: "/media", label: "Média", desc: "Les médias du studio : images, sons et vidéos générés ou collectés", icon: "image", section: "make", tags: ["média", "صور", "media"] },
  { href: "/motion", label: "Motion", desc: "Le motion design : mouvements de caméra, texte animé, transitions", icon: "motion", section: "make", tags: ["motion", "حركة", "camera"] },
  { href: "/error-check", label: "Error Check", desc: "Vérifier une sortie avant de l'envoyer : les contrôles qui attrapent les erreurs visibles", icon: "approve", section: "workspace", tags: ["erreur", "check", "خطأ", "تحقق"] },
  { href: "/stock", label: "Stock", desc: "La banque d'images et de plans libres du studio, cherchable", icon: "image", section: "make", tags: ["stock", "صور حرة", "banque images"] },
  { href: "/tableau", label: "Le tableau", desc: "La sortie d'une course rendue côté serveur, dessinée : la démonstration du travail, pas un service payant", icon: "map", section: "workspace", tags: ["tableau", "لوحة", "résultat"] },
  { href: "/login", label: "Se connecter", desc: "Retrouver votre compte et vos conversations", icon: "user", section: "small", tags: ["login", "دخول", "connexion"] },
  { href: "/signup", label: "Créer un compte", desc: "Un compte gratuit : les modes complets du chat, la mémoire et les outils", icon: "user", section: "small", tags: ["signup", "تسجيل", "compte", "inscription"] },

];

/** The five that get a button in the top bar, in order. */
export const PRIME: Place[] = PLACES.filter((place) => place.prime);

/** Everything, grouped, in the order the sections are declared. */
export function bySection(section: Section): Place[] {
  return PLACES.filter((place) => place.section === section);
}

/** What this person may SEE. An admin-only page is not listed to anybody else — not in the drawer,
 *  not in ⌘K, not in /directory. Hiding is not the security (the page and its data check the account
 *  themselves); hiding is the courtesy: a client should not be offered a door that will not open. */
export function visiblePlaces(isAdmin: boolean): Place[] {
  return isAdmin ? PLACES : PLACES.filter((place) => !place.admin);
}

/** One search box's worth of matching: label, description and the Darija words, in that order. */
export function searchPlaces(query: string, limit = 12, isAdmin = false): Place[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const scored = visiblePlaces(isAdmin).map((place) => {
    const label = place.label.toLowerCase();
    const desc = place.desc.toLowerCase();
    const tags = (place.tags ?? []).join(" ").toLowerCase();
    let score = 0;
    if (label === needle) score = 100;
    else if (label.startsWith(needle)) score = 80;
    else if (label.includes(needle)) score = 60;
    else if (tags.includes(needle)) score = 40;
    else if (desc.includes(needle)) score = 20;
    else if (place.href.replace("/", "").includes(needle)) score = 15;
    return { place, score };
  })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((row) => row.place);
}
