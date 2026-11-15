import type { Lang } from "@/i18n/lang";
import type { SystemCapabilityId, SystemCheckId, SystemGroupId, SystemState } from "./catalog";

type CapabilityCopy = { title: string; body: string; limit: string };
type PhaseCopy = { title: string; body: string; state: string };

export type SystemCopy = {
  kicker: string;
  title: string;
  accent: string;
  lead: string;
  inventory: { capabilities: string; tools: string; routes: string; mcp: string };
  mapTitle: string;
  mapNote: string;
  states: Record<SystemState, string>;
  groups: Record<SystemGroupId, { title: string; note: string }>;
  capabilities: Record<SystemCapabilityId, CapabilityCopy>;
  runTitle: string;
  runNote: string;
  run: string;
  rerun: string;
  running: string;
  waiting: string;
  passed: string;
  failed: string;
  duration: string;
  runId: string;
  deterministic: string;
  checks: Record<SystemCheckId, { title: string; note: string }>;
  evidence: string;
  open: string;
  noPublicProbe: string;
  limitsTitle: string;
  limits: string[];
  roadmapTitle: string;
  phases: PhaseCopy[];
};

export const SYSTEM_COPY: Record<Lang, SystemCopy> = {
  fr: {
    kicker: "Agentic AI · une architecture, des preuves",
    title: "Le système entier,",
    accent: "sans théâtre d’agents.",
    lead: "Une console commune pour le routeur, les agents, la mémoire, les outils, le RAG, l’approbation humaine et la mesure. Les badges décrivent le code présent ; le rapport d’exécution prouve séparément ce qui vient de tourner.",
    inventory: { capabilities: "capacités cartographiées", tools: "outils agent fermés", routes: "conversions réelles", mcp: "outils MCP en lecture" },
    mapTitle: "La carte du système",
    mapNote: "« En ligne » signifie implémenté dans le dépôt, pas « fournisseur externe disponible ». Chaque carte nomme aussi sa limite.",
    states: { live: "En ligne", partial: "Partiel", external: "Externe requis" },
    groups: {
      architecture: { title: "Architectures et modèles", note: "Un agent, une équipe, un routeur — chacun avec son rôle." },
      knowledge: { title: "Mémoire et connaissance", note: "Ce qui est conservé, retrouvé, ou volontairement non partagé." },
      action: { title: "Outils, protocoles et humain", note: "Une liste fermée d’actions, MCP, et une vraie interruption." },
      assurance: { title: "Mesure et sécurité", note: "Traces, évaluations, garde-fous et contrôles négatifs." },
      delivery: { title: "Construction et déploiement", note: "Le serverless réel, ses limites et les gates de production." },
    },
    capabilities: {
      "single-agent": { title: "Agent unique · ReAct", body: "Le routeur choisit dans une liste fermée, exécute un outil, lit le résultat puis répond.", limit: "Le modèle ne calcule pas les chiffres métier et ne peut pas appeler un nom hors registre." },
      "multi-agent": { title: "CEO et équipe multi-agents", body: "Le CEO route vers cinq départements et 42 outils réels ; superviseur, critique et écriture partagent un état checkpointé.", limit: "Notre runtime TypeScript, pas LangGraph ou CrewAI ; un département ne peut pas appeler l’outil d’un autre." },
      "model-router": { title: "Routeur de modèles", body: "Une seule chaîne de completion avec fallback, cooldown et étiquette du provider ayant répondu.", limit: "La disponibilité des providers n’est pas affirmée par le contrôle déterministe." },
      memory: { title: "Mémoire courte et longue", body: "Runs, épisodes, notes, corrections et procédures apprises restent rattachés à leur propriétaire.", limit: "Pas de mémoire entre clients et pas de base vectorielle managée ; la reprise dépend du stockage configuré." },
      rag: { title: "RAG hybride", body: "Chunking, BM25, vecteurs par hachage, fusion RRF et rerank sont inspectables séparément.", limit: "L’embedder local n’est pas neuronal ; un index externe reste une extension, pas une capacité cachée." },
      tools: { title: "Outils et conversion", body: "Les outils du site et la matrice de conversion partagent une découverte fermée et des fonctions nommées.", limit: "Aucun outil fictif, aucune extension renommée ; le chat découvre les routes et /convert reçoit le fichier." },
      protocols: { title: "MCP et function calling", body: "MCP expose des outils en lecture ; les appels internes restent des JSON validés contre le registre.", limit: "Pas de serveur A2A ni d’agent navigateur général ; MCP ne donne ni shell ni écriture de compte." },
      human: { title: "Humain dans la boucle", body: "Le graphe se met en pause, sauvegarde la question et reprend uniquement avec la bonne clé de réponse.", limit: "Une approbation ne rend pas un contenu vrai ; elle donne à une personne le pouvoir d’arrêter ou renvoyer." },
      observability: { title: "Observabilité", body: "Runs, durées par outil, coûts, cache et verdicts humains alimentent les vues privées et l’exporteur.", limit: "Les prompts privés ne sont pas exposés ici ; aucune métrique globale n’est inventée pour la console publique." },
      evaluation: { title: "Évaluations et amélioration", body: "Un golden set mesure le mizan ; une rubrique fixe contrôle promotion et rollback des prompts.", limit: "Les contrôles déterministes ne remplacent ni un test utilisateur ni une évaluation de production." },
      safety: { title: "Sécurité et garde-fous", body: "Secrets masqués, injections étiquetées, appels filtrés et actions irréversibles soumises à revue.", limit: "Un filtre n’est pas une preuve d’innocuité ; les contrôles négatifs restent obligatoires." },
      deployment: { title: "Runtime et déploiement", body: "Next.js, Vercel, Postgres et stockage objet selon la configuration ; checkpoints Postgres ou mémoire.", limit: "Pas de Kubernetes, GPU local ou worker infini ; packaging natif et production ont leurs propres gates." },
    },
    runTitle: "Exécuter le contrôle du système",
    runNote: "Neuf contrôles sans modèle ni réseau, avec des cas négatifs. Ils prouvent le câblage déterministe, pas la disponibilité externe.",
    run: "Lancer les 9 contrôles",
    rerun: "Relancer les contrôles",
    running: "Exécution réelle en cours…",
    waiting: "La console va exécuter le contrôle à l’ouverture.",
    passed: "{passed}/{total} contrôles réussis",
    failed: "échec",
    duration: "durée mesurée",
    runId: "identifiant du rapport",
    deterministic: "Aucun modèle · aucun réseau · aucune donnée privée",
    checks: {
      registry: { title: "Registre fermé", note: "Noms uniques, outil inconnu refusé, découverte de conversion exécutée." },
      conversions: { title: "Matrice de conversion", note: "Chaque route est liée à son moteur ; les sorties legacy sont refusées." },
      mcp: { title: "Protocole MCP", note: "Schémas, liste fermée et vraie découverte PPT→PPTX avec contrôle inverse." },
      graph: { title: "Checkpoint et reprise", note: "Le graphe se fige pour approbation puis reprend jusqu’à done en mémoire." },
      ceo: { title: "CEO et cinq départements", note: "42 outils vérifiés, une vraie exécution MAKE et un appel hors département refusé." },
      rag: { title: "RAG hybride", note: "Un document étiqueté doit ressortir premier à travers les quatre étages." },
      eval: { title: "Golden set", note: "Les mauvaises réponses connues doivent échouer et les bonnes passer." },
      loop: { title: "Boucle d’amélioration", note: "Rubrique fixe, éléments requis, promotion et rollback testés." },
      gateway: { title: "Gateway et secret fictif", note: "Injection étiquetée, faux secret masqué, question bénigne inchangée." },
    },
    evidence: "Preuve d’exécution",
    open: "Ouvrir le module",
    noPublicProbe: "Pas de sonde publique pour cette carte : les données privées ou le déploiement ont leurs propres gates.",
    limitsTitle: "Ce que ce rapport ne prétend pas",
    limits: [
      "Il ne teste pas les providers de modèles et ne mesure pas la qualité d’une réponse générée.",
      "Il ne lit ni prompts, ni fichiers, ni comptes : les métriques privées restent sur /obs, /runs et /eval.",
      "Il ne remplace pas les audits HTTP, les téléchargements réels ni les tests navigateur de chaque module.",
      "Il ne prouve pas le packaging Vercel : la production doit être vérifiée sur son URL exacte après déploiement.",
    ],
    roadmapTitle: "Une architecture commune, par phases",
    phases: [
      { title: "1 · Socle et console", body: "Registre commun, découverte des conversions, MCP, neuf contrôles et cette carte.", state: "Cette phase" },
      { title: "2 · Parcours unifiés", body: "Relier progressivement les autres workflows au même reçu d’exécution sans casser leurs gates.", state: "Ensuite" },
      { title: "3 · Production mesurée", body: "Rejouer les parcours et le packaging sur l’URL Vercel, puis comparer local et déployé.", state: "Gate obligatoire" },
      { title: "4 · Extensions utiles", body: "A2A, n8n, vector store managé ou autre SDK uniquement pour un besoin réel et testé.", state: "Pas par défaut" },
    ],
  },

  en: {
    kicker: "Agentic AI · one architecture, actual evidence",
    title: "The whole system,",
    accent: "without agent theatre.",
    lead: "One console for the router, agents, memory, tools, RAG, human approval and measurement. Badges describe the implemented code; the execution report separately proves what just ran.",
    inventory: { capabilities: "mapped capabilities", tools: "closed agent tools", routes: "real conversions", mcp: "read-only MCP tools" },
    mapTitle: "The system map",
    mapNote: "“Live” means implemented in this repository, not “external provider available”. Every card also names its limit.",
    states: { live: "Live", partial: "Partial", external: "External required" },
    groups: {
      architecture: { title: "Architectures and models", note: "One agent, one team, one router — each with its own role." },
      knowledge: { title: "Memory and knowledge", note: "What is stored, retrieved, or deliberately never shared." },
      action: { title: "Tools, protocols and people", note: "A closed action list, MCP, and a real interruption." },
      assurance: { title: "Measurement and safety", note: "Traces, evaluations, guardrails and negative controls." },
      delivery: { title: "Build and deployment", note: "The actual serverless stack, its limits and production gates." },
    },
    capabilities: {
      "single-agent": { title: "Single agent · ReAct", body: "The router selects from a closed list, runs one tool, reads the result and then answers.", limit: "The model computes no business figures and cannot call a name outside the registry." },
      "multi-agent": { title: "CEO and multi-agent team", body: "The CEO routes to five departments and 42 real tools; supervisor, critic and writer share a checkpointed state.", limit: "Our own TypeScript runtime, not LangGraph or CrewAI; a department cannot call another department’s tool." },
      "model-router": { title: "Model router", body: "One completion chain with fallback, cooldown and the responding provider labelled.", limit: "The deterministic check makes no claim about provider availability." },
      memory: { title: "Short and long memory", body: "Runs, episodes, notes, corrections and learned procedures remain attached to their owner.", limit: "No memory across customers and no managed vector database; resume depends on configured storage." },
      rag: { title: "Hybrid RAG", body: "Chunking, BM25, hashing vectors, RRF fusion and reranking can be inspected separately.", limit: "The local embedder is not neural; an external index remains an extension, not a hidden capability." },
      tools: { title: "Tools and conversion", body: "Site tools and the conversion matrix share closed discovery and named implementation functions.", limit: "No fake tool or renamed extension; chat discovers routes and /convert receives the file." },
      protocols: { title: "MCP and function calling", body: "MCP exposes read-only tools; internal calls are JSON validated against the registry.", limit: "No A2A server or general browser agent; MCP grants neither shell nor account writes." },
      human: { title: "Human in the loop", body: "The graph pauses, saves its question and resumes only with the matching answer key.", limit: "Approval does not make content true; it lets a person stop it or send it back." },
      observability: { title: "Observability", body: "Runs, per-tool latency, costs, cache and human verdicts feed private views and the exporter.", limit: "Private prompts are not exposed here; no global metric is invented for the public console." },
      evaluation: { title: "Evaluation and improvement", body: "A golden set measures the grader; a fixed rubric controls prompt promotion and rollback.", limit: "Deterministic checks replace neither user testing nor production evaluation." },
      safety: { title: "Safety and guardrails", body: "Secrets masked, injections labelled, calls screened and irreversible actions sent to review.", limit: "A filter is not proof of safety; negative controls remain mandatory." },
      deployment: { title: "Runtime and deployment", body: "Next.js, Vercel, Postgres and object storage as configured; Postgres or in-memory checkpoints.", limit: "No Kubernetes, local GPU or endless worker; native packaging and production have separate gates." },
    },
    runTitle: "Run the system check",
    runNote: "Nine checks with no model or network, including negative cases. They prove deterministic wiring, not external availability.",
    run: "Run all 9 checks",
    rerun: "Run the checks again",
    running: "Real execution in progress…",
    waiting: "The console runs the check when it opens.",
    passed: "{passed}/{total} checks passed",
    failed: "failed",
    duration: "measured duration",
    runId: "report id",
    deterministic: "No model · no network · no private data",
    checks: {
      registry: { title: "Closed registry", note: "Unique names, unknown tool refused, conversion discovery executed." },
      conversions: { title: "Conversion matrix", note: "Every route is bound to its engine; legacy outputs are refused." },
      mcp: { title: "MCP protocol", note: "Schemas, closed list and real PPT→PPTX discovery with a reverse control." },
      graph: { title: "Checkpoint and resume", note: "The graph parks for approval then resumes to done in memory." },
      ceo: { title: "CEO and five departments", note: "42 verified tools, one real MAKE execution and an out-of-scope call refused." },
      rag: { title: "Hybrid RAG", note: "A labelled document must rank first through all four stages." },
      eval: { title: "Golden set", note: "Known-bad answers must fail and known-good answers must pass." },
      loop: { title: "Improvement loop", note: "Fixed rubric, required elements, promotion and rollback tested." },
      gateway: { title: "Gateway and fabricated secret", note: "Injection labelled, fake secret masked, benign question unchanged." },
    },
    evidence: "Execution evidence",
    open: "Open the module",
    noPublicProbe: "No public probe for this card: private data or deployment has its own gate.",
    limitsTitle: "What this report does not claim",
    limits: [
      "It does not test model providers or measure generated-answer quality.",
      "It reads no prompts, files or accounts: private metrics stay on /obs, /runs and /eval.",
      "It does not replace each module’s HTTP audits, real downloads or browser tests.",
      "It does not prove Vercel packaging: production must be checked at its exact URL after deployment.",
    ],
    roadmapTitle: "One shared architecture, in phases",
    phases: [
      { title: "1 · Foundation and console", body: "Shared registry, conversion discovery, MCP, nine checks and this map.", state: "This phase" },
      { title: "2 · Unified journeys", body: "Progressively connect other workflows to the same execution receipt without breaking their gates.", state: "Next" },
      { title: "3 · Measured production", body: "Replay journeys and packaging on the Vercel URL, then compare local and deployed.", state: "Mandatory gate" },
      { title: "4 · Useful extensions", body: "A2A, n8n, managed vector store or another SDK only for a real, tested need.", state: "Not by default" },
    ],
  },

  ar: {
    kicker: "الذكاء الوكيل · معمارية واحدة وأدلة فعلية",
    title: "النظام كاملاً،",
    accent: "من دون استعراض للوكلاء.",
    lead: "وحدة تحكم مشتركة للموجه والوكلاء والذاكرة والأدوات والاسترجاع والموافقة البشرية والقياس. تصف الشارات الشفرة الموجودة، بينما يثبت تقرير التنفيذ بشكل مستقل ما عمل للتو.",
    inventory: { capabilities: "قدرات موثقة", tools: "أدوات وكيل مغلقة", routes: "تحويلاً حقيقياً", mcp: "أدوات MCP للقراءة" },
    mapTitle: "خريطة النظام",
    mapNote: "«يعمل» تعني أن التنفيذ موجود في المستودع، وليس أن المزود الخارجي متاح. تذكر كل بطاقة حدودها أيضاً.",
    states: { live: "يعمل", partial: "جزئي", external: "يتطلب خدمة خارجية" },
    groups: {
      architecture: { title: "المعماريات والنماذج", note: "وكيل واحد وفريق وموجه، ولكل منها دور محدد." },
      knowledge: { title: "الذاكرة والمعرفة", note: "ما يُحفظ وما يُسترجع وما لا يُشارك عمداً." },
      action: { title: "الأدوات والبروتوكولات والإنسان", note: "قائمة مغلقة للأفعال وMCP وتوقف حقيقي." },
      assurance: { title: "القياس والحماية", note: "آثار وتقييمات وضوابط واختبارات سلبية." },
      delivery: { title: "البناء والنشر", note: "بيئة serverless الفعلية وحدودها وبوابات الإنتاج." },
    },
    capabilities: {
      "single-agent": { title: "وكيل واحد · ReAct", body: "يختار الموجه من قائمة مغلقة وينفذ أداة واحدة ويقرأ النتيجة ثم يجيب.", limit: "لا يحسب النموذج أرقام الأعمال ولا يستطيع استدعاء اسم خارج السجل." },
      "multi-agent": { title: "المدير التنفيذي وفريق الوكلاء", body: "يوجه المدير إلى خمسة أقسام و42 أداة حقيقية، ويشترك المشرف والناقد والكاتب في حالة محفوظة.", limit: "بيئة TypeScript خاصة بنا وليست LangGraph أو CrewAI؛ لا يستطيع قسم استدعاء أداة قسم آخر." },
      "model-router": { title: "موجه النماذج", body: "سلسلة إكمال واحدة مع التبديل الاحتياطي والتهدئة وتسمية المزود الذي أجاب.", limit: "لا يدعي الفحص الحتمي توفر مزودي النماذج." },
      memory: { title: "ذاكرة قصيرة وطويلة", body: "تبقى التشغيلات والحلقات والملاحظات والتصحيحات والإجراءات المتعلمة مرتبطة بصاحبها.", limit: "لا ذاكرة بين العملاء ولا قاعدة متجهات مُدارة؛ تعتمد الاستعادة على التخزين المهيأ." },
      rag: { title: "استرجاع هجين", body: "يمكن فحص التقسيم وBM25 ومتجهات التجزئة ودمج RRF وإعادة الترتيب منفصلة.", limit: "المضمن المحلي ليس عصبياً؛ الفهرس الخارجي امتداد وليس قدرة خفية." },
      tools: { title: "الأدوات والتحويل", body: "تشترك أدوات الموقع ومصفوفة التحويل في اكتشاف مغلق ودوال تنفيذ مسماة.", limit: "لا أدوات وهمية ولا امتدادات مبدلة؛ تكتشف المحادثة المسارات ويستقبل /convert الملف." },
      protocols: { title: "MCP واستدعاء الدوال", body: "يعرض MCP أدوات للقراءة فقط، وتُراجع استدعاءات JSON الداخلية مقابل السجل.", limit: "لا خادم A2A ولا وكيل متصفح عام؛ لا يمنح MCP صدفة أو كتابة في الحساب." },
      human: { title: "الإنسان داخل الحلقة", body: "يتوقف الرسم ويحفظ سؤاله ولا يستأنف إلا بمفتاح الإجابة المطابق.", limit: "الموافقة لا تجعل المحتوى صحيحاً؛ تمنح الشخص القدرة على الإيقاف أو الإرجاع." },
      observability: { title: "المراقبة والتتبع", body: "تغذي التشغيلات ومدد الأدوات والتكاليف والذاكرة المؤقتة وأحكام البشر العروض الخاصة والمصدر.", limit: "لا تُعرض المطالبات الخاصة هنا؛ لا تُخترع أي مقاييس عامة للوحة العامة." },
      evaluation: { title: "التقييم والتحسين", body: "تقيس مجموعة مرجعية المقيّم، وتتحكم قاعدة ثابتة في ترقية المطالبات والتراجع عنها.", limit: "لا تغني الفحوص الحتمية عن اختبار المستخدم أو تقييم الإنتاج." },
      safety: { title: "الحماية والضوابط", body: "إخفاء الأسرار ووسم الحقن وفحص الاستدعاءات وإرسال الأفعال غير القابلة للتراجع للمراجعة.", limit: "المرشح ليس دليلاً على الأمان؛ تبقى الاختبارات السلبية إلزامية." },
      deployment: { title: "بيئة التشغيل والنشر", body: "Next.js وVercel وPostgres وتخزين الكائنات حسب الإعداد، مع نقاط حفظ دائمة أو مؤقتة.", limit: "لا Kubernetes ولا GPU محلي ولا عامل بلا نهاية؛ للتغليف والإنتاج بوابات مستقلة." },
    },
    runTitle: "تنفيذ فحص النظام",
    runNote: "تسعة فحوص من دون نموذج أو شبكة، مع حالات سلبية. تثبت التوصيل الحتمي ولا تثبت التوفر الخارجي.",
    run: "تشغيل الفحوص التسعة",
    rerun: "إعادة تشغيل الفحوص",
    running: "التنفيذ الفعلي جارٍ…",
    waiting: "ستنفذ وحدة التحكم الفحص عند فتحها.",
    passed: "نجح {passed}/{total} من الفحوص",
    failed: "فشل",
    duration: "المدة المقاسة",
    runId: "معرف التقرير",
    deterministic: "لا نموذج · لا شبكة · لا بيانات خاصة",
    checks: {
      registry: { title: "السجل المغلق", note: "أسماء فريدة ورفض الأداة المجهولة وتنفيذ اكتشاف التحويل." },
      conversions: { title: "مصفوفة التحويل", note: "كل مسار مرتبط بمحركه وتُرفض المخرجات القديمة." },
      mcp: { title: "بروتوكول MCP", note: "المخططات والقائمة المغلقة واكتشاف PPT→PPTX مع اختبار عكسي." },
      graph: { title: "الحفظ والاستئناف", note: "يتوقف الرسم للموافقة ثم يستأنف حتى الاكتمال في الذاكرة." },
      ceo: { title: "المدير وخمسة أقسام", note: "42 أداة متحققاً منها، تنفيذ حقيقي في MAKE ورفض استدعاء خارج النطاق." },
      rag: { title: "الاسترجاع الهجين", note: "يجب أن يتصدر مستند موسوم عبر المراحل الأربع." },
      eval: { title: "المجموعة المرجعية", note: "يجب أن تفشل الإجابات السيئة المعروفة وأن تنجح الجيدة." },
      loop: { title: "حلقة التحسين", note: "اختبار القاعدة الثابتة والعناصر المطلوبة والترقية والتراجع." },
      gateway: { title: "البوابة وسر اصطناعي", note: "وسم الحقن وإخفاء السر الاصطناعي وترك السؤال العادي دون تغيير." },
    },
    evidence: "دليل التنفيذ",
    open: "فتح الوحدة",
    noPublicProbe: "لا يوجد فحص عام لهذه البطاقة: للبيانات الخاصة أو النشر بوابة مستقلة.",
    limitsTitle: "ما لا يدعيه هذا التقرير",
    limits: [
      "لا يختبر مزودي النماذج ولا يقيس جودة الإجابة المولدة.",
      "لا يقرأ المطالبات أو الملفات أو الحسابات: تبقى المقاييس الخاصة على /obs و/runs و/eval.",
      "لا يغني عن تدقيقات HTTP والتنزيلات الحقيقية واختبارات المتصفح لكل وحدة.",
      "لا يثبت التغليف على Vercel: يجب فحص الإنتاج على عنوانه الدقيق بعد النشر.",
    ],
    roadmapTitle: "معمارية مشتركة على مراحل",
    phases: [
      { title: "1 · الأساس ووحدة التحكم", body: "سجل مشترك واكتشاف التحويلات وMCP وتسعة فحوص وهذه الخريطة.", state: "هذه المرحلة" },
      { title: "2 · مسارات موحدة", body: "ربط بقية سير العمل تدريجياً بإيصال التنفيذ نفسه من دون كسر بواباتها.", state: "لاحقاً" },
      { title: "3 · إنتاج مقاس", body: "إعادة تشغيل المسارات والتغليف على عنوان Vercel ثم مقارنة المحلي بالمنشور.", state: "بوابة إلزامية" },
      { title: "4 · امتدادات مفيدة", body: "A2A أو n8n أو مخزن متجهات مُدار أو SDK آخر فقط لحاجة حقيقية مختبرة.", state: "ليس افتراضياً" },
    ],
  },
};
