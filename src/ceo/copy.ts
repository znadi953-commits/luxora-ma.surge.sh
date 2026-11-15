import type { Lang } from "@/i18n/lang";
import type { DepartmentId } from "@/ceo/catalog";

export type CeoCopy = {
  kicker: string;
  title: string;
  accent: string;
  lead: string;
  ceoRole: string;
  realTools: string;
  objective: string;
  placeholder: string;
  department: string;
  autoDepartment: string;
  supervised: string;
  automatic: string;
  dry: string;
  live: string;
  run: string;
  running: string;
  newRun: string;
  route: string;
  routeModes: Record<"llm" | "mots-cles" | "manuel" | "reprise", string>;
  routeNotes: Record<"dry-run-keyword-routing" | "model-returned-no-valid-department" | "model-router-unavailable", string>;
  departments: Record<DepartmentId, { title: string; role: string; note: string; limit: string }>;
  tools: string;
  calls: string;
  select: string;
  open: string;
  status: Record<"idle" | "running" | "interrupted" | "done" | "failed" | "stopped", string>;
  checkpoint: string;
  store: string;
  answer: string;
  trace: string;
  noRun: string;
  noTools: string;
  approval: string;
  approvalNote: string;
  restored: string;
  functionLabel: string;
  limitsTitle: string;
  limits: string[];
};

export const CEO_COPY: Record<Lang, CeoCopy> = {
  fr: {
    kicker: "Zin CEO · une équipe, des fonctions vérifiables",
    title: "Un CEO. Cinq départements.",
    accent: "De vrais outils.",
    lead: "Confiez un objectif : le CEO choisit un département, ou imposez-le vous-même. Le graphe existant planifie, exécute une liste fermée, contrôle le résultat et attend votre accord en mode supervisé.",
    ceoRole: "Route l’objectif, garde le checkpoint et montre qui a travaillé.",
    realTools: "outils réels, vérifiés dans le registre",
    objective: "L’objectif",
    placeholder: "Ex. Cherche des sources sur l’eau au Maroc puis prépare une note avec les liens.",
    department: "Département",
    autoDepartment: "CEO · choix automatique",
    supervised: "Supervisé",
    automatic: "Automatique",
    dry: "Dry run · graphe sans modèle, réponse fictive clairement marquée",
    live: "Live · routeur et outils réels, selon leur disponibilité",
    run: "Confier l’objectif au CEO",
    running: "Le département travaille…",
    newRun: "Nouvelle course",
    route: "Routage CEO",
    routeModes: { llm: "llm", "mots-cles": "mots-cles", manuel: "manuel", reprise: "reprise du checkpoint" },
    routeNotes: {
      "dry-run-keyword-routing": "Dry run : le département est choisi par mots-clés, sans appel modèle.",
      "model-returned-no-valid-department": "Le modèle n’a pas rendu un ID valide ; repli par mots-clés.",
      "model-router-unavailable": "Le routeur de modèles est indisponible ; repli par mots-clés, sans prétendre une compréhension LLM.",
    },
    departments: {
      build: { title: "Build & Test", role: "Construire et vérifier", note: "Site, dépôt, code, backend et audit défensif.", limit: "Pas de GitHub CLI ou déploiement Vercel simulé ; l’audit de sécurité n’est pas un pentest." },
      design: { title: "Design & Animate", role: "Créer et relire le visuel", note: "Images, écrans, vidéo, motion et bibliothèque.", limit: "Pas de connexion Figma ou Remotion affichée ; chaque génération dépend du moteur qui répond réellement." },
      grow: { title: "Research & Sell", role: "Chercher et qualifier", note: "Web, sources, prospects, SEO et données publiques.", limit: "Aucun compte Perplexity, Apify ou Metricool n’est prétendu ; un contact non trouvé reste inconnu." },
      make: { title: "Make the Posts", role: "Produire les contenus", note: "Posts, voix, scripts, documents, cours et conversion.", limit: "conversion_routes découvre seulement le chemin : le fichier est réellement converti sur /convert, pas dans le chat." },
      run: { title: "Run the Office", role: "Organiser et conserver", note: "Plans, mémoire, règles, compétences et approbation.", limit: "Aucune intégration Notion, Gmail, Slack, Zapier ou Ollama n’est inventée dans ce runtime." },
    },
    tools: "outils réels",
    calls: "appels / course",
    select: "Choisir ce département",
    open: "Ouvrir le module lié",
    status: { idle: "en attente", running: "en cours", interrupted: "accord requis", done: "terminé", failed: "échec", stopped: "arrêté" },
    checkpoint: "checkpoint",
    store: "stockage",
    answer: "Réponse finale",
    trace: "Exécution et preuves",
    noRun: "Aucune course affichée. Donnez un objectif au CEO pour voir le graphe, les appels et le checkpoint.",
    noTools: "Aucun outil exécuté dans cette course. Un dry run prouve le graphe, pas le travail d’un outil.",
    approval: "Approbation humaine",
    approvalNote: "La course est enregistrée. Rechargez la page : elle doit rester à cette étape jusqu’à votre réponse.",
    restored: "Course restaurée depuis son checkpoint ; les compteurs viennent de la trace enregistrée.",
    functionLabel: "fonction exécutée",
    limitsTitle: "Ce que le CEO ne prétend pas",
    limits: [
      "Les 42 cartes sont un sous-ensemble organisé du registre réel, pas 42 nouvelles intégrations externes.",
      "Les compteurs sont calculés depuis les appels de la course affichée ; ils ne représentent ni une équipe humaine ni un total de production.",
      "Le routage LLM est distingué du repli par mots-cles. Une course dry prouve le câblage, pas la qualité d’une réponse.",
      "Les données et les checkpoints restent rattachés au compte ou à l’appareil ; la console ne publie aucune métrique privée.",
    ],
  },
  en: {
    kicker: "Zin CEO · one team, verifiable functions",
    title: "One CEO. Five departments.",
    accent: "Real tools.",
    lead: "Give one objective: the CEO picks a department, or you can force it. The existing graph plans, executes a closed list, checks the result and waits for your approval in supervised mode.",
    ceoRole: "Routes the objective, keeps the checkpoint and shows who worked.",
    realTools: "real tools, verified in the registry",
    objective: "The objective",
    placeholder: "E.g. Find sources about water in Morocco and prepare a note with the links.",
    department: "Department",
    autoDepartment: "CEO · automatic choice",
    supervised: "Supervised",
    automatic: "Automatic",
    dry: "Dry run · graph without a model, clearly labelled fixture answer",
    live: "Live · real router and tools, subject to their availability",
    run: "Give the objective to the CEO",
    running: "The department is working…",
    newRun: "New run",
    route: "CEO routing",
    routeModes: { llm: "llm", "mots-cles": "mots-cles", manuel: "manual", reprise: "checkpoint resume" },
    routeNotes: {
      "dry-run-keyword-routing": "Dry run: keywords choose the department, without a model call.",
      "model-returned-no-valid-department": "The model returned no valid ID; keyword fallback used.",
      "model-router-unavailable": "The model router is unavailable; keyword fallback, with no pretence of LLM understanding.",
    },
    departments: {
      build: { title: "Build & Test", role: "Build and verify", note: "Sites, repositories, code, backend and defensive audit.", limit: "No simulated GitHub CLI or Vercel deployment; a security audit is not a penetration test." },
      design: { title: "Design & Animate", role: "Create and review visuals", note: "Images, screens, video, motion and library.", limit: "No claimed Figma or Remotion connection; every generation depends on the engine that actually answers." },
      grow: { title: "Research & Sell", role: "Research and qualify", note: "Web, sources, leads, SEO and public data.", limit: "No Perplexity, Apify or Metricool account is claimed; a contact that was not found remains unknown." },
      make: { title: "Make the Posts", role: "Produce content", note: "Posts, voice, scripts, documents, courses and conversion.", limit: "conversion_routes only discovers the path: the file is actually converted on /convert, not in chat." },
      run: { title: "Run the Office", role: "Organise and retain", note: "Plans, memory, rules, skills and approval.", limit: "No Notion, Gmail, Slack, Zapier or Ollama integration is invented in this runtime." },
    },
    tools: "real tools",
    calls: "calls / run",
    select: "Select this department",
    open: "Open the linked module",
    status: { idle: "idle", running: "running", interrupted: "approval needed", done: "done", failed: "failed", stopped: "stopped" },
    checkpoint: "checkpoint",
    store: "store",
    answer: "Final answer",
    trace: "Execution and evidence",
    noRun: "No run displayed. Give the CEO an objective to see the graph, calls and checkpoint.",
    noTools: "No tool executed in this run. A dry run proves the graph, not a tool’s work.",
    approval: "Human approval",
    approvalNote: "The run is saved. Reload the page: it must remain at this step until you answer.",
    restored: "Run restored from its checkpoint; counters come from the saved trace.",
    functionLabel: "executed function",
    limitsTitle: "What the CEO does not claim",
    limits: [
      "The 42 cards are an organised subset of the real registry, not 42 new external integrations.",
      "Counters are computed from the displayed run; they represent neither a human team nor a production total.",
      "LLM routing is distinguished from keyword fallback. A dry run proves wiring, not answer quality.",
      "Data and checkpoints remain attached to the account or device; the console exposes no private metric.",
    ],
  },
  ar: {
    kicker: "Zin CEO · فريق واحد ودوال قابلة للتحقق",
    title: "مدير تنفيذي واحد. خمسة أقسام.",
    accent: "أدوات حقيقية.",
    lead: "أعط هدفاً واحداً: يختار المدير القسم أو تفرضه بنفسك. يخطط الرسم الموجود وينفذ قائمة مغلقة ويراجع النتيجة وينتظر موافقتك في الوضع المشرف.",
    ceoRole: "يوجه الهدف ويحفظ نقطة الاستئناف ويظهر من عمل.",
    realTools: "أداة حقيقية، متحقق منها في السجل",
    objective: "الهدف",
    placeholder: "مثال: ابحث عن مصادر حول الماء في المغرب وأعد ملاحظة بالروابط.",
    department: "القسم",
    autoDepartment: "المدير · اختيار تلقائي",
    supervised: "مشرف",
    automatic: "تلقائي",
    dry: "تشغيل تجريبي · رسم بلا نموذج، وإجابة اصطناعية موضحة",
    live: "مباشر · الموجه والأدوات الحقيقية حسب توفرها",
    run: "إسناد الهدف إلى المدير",
    running: "القسم يعمل…",
    newRun: "تشغيل جديد",
    route: "توجيه المدير",
    routeModes: { llm: "llm", "mots-cles": "mots-cles", manuel: "يدوي", reprise: "استئناف من نقطة الحفظ" },
    routeNotes: {
      "dry-run-keyword-routing": "تشغيل تجريبي: تختار الكلمات المفتاحية القسم من دون استدعاء نموذج.",
      "model-returned-no-valid-department": "لم يُرجع النموذج معرفاً صالحاً؛ تم استخدام الكلمات المفتاحية.",
      "model-router-unavailable": "موجه النماذج غير متاح؛ تم استخدام الكلمات المفتاحية من دون ادعاء فهم النموذج.",
    },
    departments: {
      build: { title: "البناء والاختبار", role: "البناء والتحقق", note: "مواقع ومستودعات وشفرة وخلفية وتدقيق دفاعي.", limit: "لا محاكاة لـGitHub CLI أو نشر Vercel؛ تدقيق الأمان ليس اختبار اختراق." },
      design: { title: "التصميم والتحريك", role: "إنشاء المرئيات ومراجعتها", note: "صور وشاشات وفيديو وحركة ومكتبة.", limit: "لا اتصال مزعوم بـFigma أو Remotion؛ كل توليد يعتمد على المحرك الذي يجيب فعلاً." },
      grow: { title: "البحث والبيع", role: "البحث والتأهيل", note: "ويب ومصادر وعملاء محتملون وSEO وبيانات عامة.", limit: "لا حساب مزعوم على Perplexity أو Apify أو Metricool؛ جهة الاتصال غير الموجودة تبقى مجهولة." },
      make: { title: "إنتاج المنشورات", role: "إنتاج المحتوى", note: "منشورات وصوت ونصوص ومستندات ودروس وتحويل.", limit: "يكتشف conversion_routes المسار فقط: يتم التحويل الحقيقي على /convert وليس في المحادثة." },
      run: { title: "إدارة المكتب", role: "التنظيم والحفظ", note: "خطط وذاكرة وقواعد ومهارات وموافقة.", limit: "لا تكامل مختلق مع Notion أو Gmail أو Slack أو Zapier أو Ollama في بيئة التشغيل هذه." },
    },
    tools: "أدوات حقيقية",
    calls: "استدعاءات / تشغيل",
    select: "اختيار هذا القسم",
    open: "فتح الوحدة المرتبطة",
    status: { idle: "منتظر", running: "جارٍ", interrupted: "الموافقة مطلوبة", done: "مكتمل", failed: "فشل", stopped: "متوقف" },
    checkpoint: "نقطة حفظ",
    store: "التخزين",
    answer: "الإجابة النهائية",
    trace: "التنفيذ والأدلة",
    noRun: "لا يوجد تشغيل معروض. أعط هدفاً للمدير لترى الرسم والاستدعاءات ونقطة الحفظ.",
    noTools: "لم تنفذ أي أداة في هذا التشغيل. يثبت التشغيل التجريبي الرسم، لا عمل الأداة.",
    approval: "الموافقة البشرية",
    approvalNote: "التشغيل محفوظ. أعد تحميل الصفحة: يجب أن يبقى عند هذه الخطوة حتى تجيب.",
    restored: "استعيد التشغيل من نقطة الحفظ؛ العدادات مأخوذة من الأثر المحفوظ.",
    functionLabel: "الدالة المنفذة",
    limitsTitle: "ما لا يدعيه المدير",
    limits: [
      "البطاقات الـ42 مجموعة منظمة من السجل الحقيقي، وليست 42 تكاملاً خارجياً جديداً.",
      "تحسب العدادات من استدعاءات التشغيل المعروض؛ لا تمثل فريقاً بشرياً أو إجمالي الإنتاج.",
      "يتميز توجيه LLM عن الرجوع إلى الكلمات المفتاحية. يثبت التشغيل التجريبي التوصيل، لا جودة الإجابة.",
      "تبقى البيانات ونقاط الحفظ مرتبطة بالحساب أو الجهاز؛ لا تعرض وحدة التحكم أي مقياس خاص.",
    ],
  },
};
