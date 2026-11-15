import type { Area, RuleId, Severity } from "./types";

/* Le diagnostic, en trois langues, exhaustif sur les règles.
 *
 * Une règle ajoutée dans rules.ts et pas nommée ici ne compile pas — c'est la seule protection qui
 * vaille contre un rapport à moitié traduit. Les phrases sont courtes par choix : un constat qu'on ne
 * lit pas en trois secondes ne sera pas corrigé.
 */

export type DiagnosticCopy = {
  ui: {
    eyebrow: string;
    title: string;
    lead: string;
    urlLabel: string;
    placeholder: string;
    run: string;
    again: string;
    running: string;
    method: string;
    agents: [
      { name: string; line: string },
      { name: string; line: string },
      { name: string; line: string },
    ];
    states: { idle: string; running: string; done: string };
    scoreTitle: string;
    scoreTotal: string;
    scoreSecurity: string;
    scoreContent: string;
    scorePerformance: string;
    outOf: (n: string) => string;
    summary: (critical: string, high: string, medium: string, low: string) => string;
    clean: string;
    findingsTitle: string;
    whereLabel: string;
    evidenceLabel: string;
    fixLabel: string;
    copyFix: string;
    copied: string;
    diagramTitle: string;
    diagramLead: string;
    diagramHint: string;
    diagramSite: string;
    diagramAgents: string;
    downloadPdf: string;
    downloadScript: string;
    pdfNote: string;
    scriptNote: string;
    errorName: string;
    errorBad: string;
    errorDown: string;
    errorWait: string;
    nothing: string;
    offerCta: string;
    offerLink: string;
    scopeLink: string;
    honest: string;
    severity: Record<Severity, string>;
    area: Record<Area, string>;
    factsTitle: string;
    facts: {
      status: string;
      ttfb: string;
      bytes: string;
      title: string;
      h1: string;
      images: string;
      videos: string;
      scripts: string;
      forms: string;
      headers: string;
      probes: string;
      robots: (s: string) => string;
      sitemap: (s: string) => string;
    };
  };
  rules: Record<RuleId, { title: string; why: string; fix: string }>;
};

const fr: DiagnosticCopy = {
  ui: {
    eyebrow: "Le diagnostic · trois agents, une adresse",
    title: "Donnez une adresse. Trois agents la lisent, la testent, et écrivent les correctifs.",
    lead:
      "Le premier agent lit la page comme un navigateur : titres, images, vidéos, formulaires, scripts, poids. Le deuxième regarde ce qui est laissé ouvert : en-têtes absents, contenu mixte, fichiers qui répondent alors qu'ils ne devraient pas. Le troisième prend chaque constat et écrit le texte exact qui le ferme — plus un script à faire tourner chez vous pour revérifier sans nous.",
    urlLabel: "L'adresse du site",
    placeholder: "https://exemple.ma",
    run: "Lancer le diagnostic",
    again: "Relancer sur une autre adresse",
    running: "Les agents travaillent…",
    method:
      "Six requêtes GET au maximum, en lecture seule : la page, robots.txt, sitemap.xml, security.txt, /.env et /.git/HEAD. Aucun compte, aucun mot de passe, aucune tentative d'exploitation. Si la page ne répond pas, il n'y a pas de rapport — il y a une erreur, et elle est dite.",
    agents: [
      { name: "Agent 1 · Lecture", line: "Ce que la page dit d'elle-même, et ce qu'elle oublie de dire." },
      { name: "Agent 2 · Failles", line: "Ce qui est ouvert : en-têtes, contenu mixte, fichiers exposés, liens dangereux." },
      { name: "Agent 3 · Correctifs", line: "Chaque constat reçoit le texte exact qui le ferme, et un script de contrôle." },
    ],
    states: { idle: "en attente", running: "en cours", done: "terminé" },
    scoreTitle: "La note",
    scoreTotal: "Global",
    scoreSecurity: "Sécurité",
    scoreContent: "Contenu",
    scorePerformance: "Réponse",
    outOf: (n) => `${n} / 100`,
    summary: (critical, high, medium, low) => `${critical} critique(s) · ${high} élevé(s) · ${medium} moyen(s) · ${low} faible(s)`,
    clean: "Aucun constat bloquant sur cette page. Ce n'est pas un certificat de sécurité : c'est ce que six requêtes ont vu aujourd'hui.",
    findingsTitle: "Les constats, avec l'endroit exact",
    whereLabel: "Où",
    evidenceLabel: "Ce qui a été observé",
    fixLabel: "Le correctif",
    copyFix: "Copier le correctif",
    copied: "Copié ✓",
    diagramTitle: "Le site en trois couches",
    diagramLead:
      "La couche du haut est ce que le visiteur voit, celle du milieu ce que la page charge, celle du bas ce que le serveur montre de lui-même. Les points rouges sont les constats — chacun est posé sur la couche où il vit.",
    diagramHint: "Touchez une couche pour isoler ses constats.",
    diagramSite: "Le site",
    diagramAgents: "Les agents",
    downloadPdf: "Télécharger le PDF",
    downloadScript: "Télécharger le script Python",
    pdfNote: "Le PDF est en français ou en anglais — la police intégrée ne sait pas écrire l'arabe.",
    scriptNote: "Le script refait les mêmes vérifications depuis votre machine, sans rien installer.",
    errorName: "Adresse illisible",
    errorBad: "Adresse refusée : http(s) public seulement, pas d'hôte local, pas d'IP privée.",
    errorDown: "Le site n'a pas répondu à temps.",
    errorWait: "Trop de diagnostics lancés d'affilée. Réessayez dans une minute.",
    nothing: "Rien à afficher : lancez un diagnostic.",
    offerCta: "Faire corriger, prix sur devis",
    offerLink: "L'offre sur mesure",
    scopeLink: "Ce qu'on fait, ce qu'on ne fait pas",
    honest:
      "Ce diagnostic voit ce qu'un visiteur voit. Il ne voit pas l'intérieur du serveur, ni les comptes, ni la base de données — et il ne le prétend pas. Un constat absent ne veut pas dire « sûr » : il veut dire « pas visible depuis ici ».",
    severity: { critical: "critique", high: "élevé", medium: "moyen", low: "faible", info: "info", ok: "ok" },
    area: { securite: "sécurité", contenu: "contenu", performance: "réponse", seo: "seo", fuite: "fuite" },
    factsTitle: "Ce que la lecture a relevé",
    facts: {
      status: "Statut",
      ttfb: "Premier octet",
      bytes: "Poids HTML",
      title: "Titre",
      h1: "Titres",
      images: "Images",
      videos: "Vidéos",
      scripts: "Scripts",
      forms: "Formulaires",
      headers: "En-têtes de sécurité",
      probes: "Sondes",
      robots: (s) => `robots.txt · ${s}`,
      sitemap: (s) => `sitemap.xml · ${s}`,
    },
  },
  rules: {
    https: { title: "La page n'est pas en https", why: "Tout ce qui circule — mot de passe, message, cookie — peut être lu sur le chemin.", fix: "Un certificat, une redirection 301 de http vers https, puis HSTS." },
    csp: { title: "Aucune politique de sécurité du contenu", why: "Un script injecté dans la page peut appeler n'importe quel domaine, y compris celui du voleur.", fix: "Une CSP qui ferme tout sauf ce que vous avez décidé d'autoriser." },
    hsts: { title: "Le https n'est pas imposé pour la prochaine visite", why: "Un réseau qui coupe la première connexion peut renvoyer le visiteur en clair.", fix: "Un en-tête HSTS d'un an, après avoir vérifié que http redirige bien." },
    frame: { title: "La page peut être affichée dans une autre", why: "Un site tiers peut poser votre page dans une iframe invisible et faire cliquer vos clients.", fix: "X-Frame-Options SAMEORIGIN, ou frame-ancestors 'none' dans la CSP." },
    nosniff: { title: "Le navigateur devine le type des fichiers", why: "Un fichier texte peut être exécuté comme un script par un navigateur ancien.", fix: "X-Content-Type-Options: nosniff, sur toutes les réponses." },
    referrer: { title: "L'adresse complète part chez les sites tiers", why: "Une recherche interne, un jeton, un identifiant : tout se retrouve dans l'en-tête referer.", fix: "Referrer-Policy: strict-origin-when-cross-origin." },
    permissions: { title: "Caméra, micro et position restent ouverts", why: "N'importe quel script de la page peut les demander, et le visiteur ne sait pas qui demande.", fix: "Une Permissions-Policy qui ferme ce que le site n'utilise pas." },
    mixed: { title: "Du contenu non chiffré dans une page chiffrée", why: "La page affiche le cadenas et charge des fichiers en clair : le visiteur croit être protégé.", fix: "Servir toutes les ressources en https, ou en chemin relatif." },
    banner: { title: "La pile technique est annoncée", why: "Le serveur dit sa version : la recherche de la faille connue est déjà faite.", fix: "server_tokens off (nginx), ServerTokens Prod (Apache)." },
    exposed: { title: "Un fichier privé est lisible par tout le monde", why: "Un .env ou un .git/HEAD qui répond 200 : les secrets sont déjà dehors.", fix: "Répondre 404 sur ces chemins, puis révoquer tout ce qui a pu être lu." },
    "securit txt": { title: "Personne n'est nommé pour recevoir une faille", why: "Un chercheur qui trouve quelque chose n'a pas d'adresse : il publie, ou il vend.", fix: "Un security.txt avec une adresse, une langue et une date d'expiration." },
    blank: { title: "Les liens ouverts gardent la main sur votre page", why: "L'onglet ouvert peut réécrire l'onglet d'origine — c'est le tabnabbing.", fix: "rel=\"noopener noreferrer\" sur chaque target=\"_blank\"." },
    "form-target": { title: "Les formulaires ne sont enregistrés nulle part", why: "Un mailto ouvre le client mail du visiteur : la demande n'existe que s'il clique Envoyer.", fix: "Un endpoint qui écrit la demande et répond avec une référence." },
    "third-party": { title: "Les scripts externes ne sont pas signés", why: "Si le CDN change le fichier, personne ne s'en aperçoit.", fix: "integrity + crossorigin sur chaque script tiers." },
    emails: { title: "Des adresses e-mail en clair", why: "Un robot les ramasse en une seconde, et les revend.", fix: "Un formulaire, ou l'adresse écrite de façon cassée." },
    "img-alt": { title: "Des images sans description", why: "Ni lecteur d'écran ni moteur ne sait ce qu'elles montrent.", fix: "Un alt qui dit ce qu'on voit, pas le nom du fichier." },
    "video-track": { title: "Des vidéos sans sous-titres", why: "Sans sous-titres, une partie des visiteurs regarde sans le son et ne comprend rien.", fix: "Une piste .vtt et le bouton sous-titres activé." },
    h1: { title: "Pas de titre principal, ou plusieurs", why: "La page n'annonce pas son sujet, et le moteur choisit à votre place.", fix: "Un seul h1 par page, qui dit ce que la page fait." },
    description: { title: "Pas de description de recherche", why: "Google écrit votre résultat à votre place, avec les premières lignes de la page.", fix: "Une meta description de 150 caractères, écrite pour un humain." },
    slow: { title: "Le serveur met trop de temps à commencer à répondre", why: "Au-delà d'une seconde et demie, une partie des visiteurs est déjà partie.", fix: "Mesurer le TTFB, puis cacher ou rapprocher la page du visiteur." },
  },
};

const en: DiagnosticCopy = {
  ui: {
    eyebrow: "Diagnostic · three agents, one address",
    title: "Give an address. Three agents read it, test it, and write the fixes.",
    lead:
      "The first agent reads the page the way a browser does: titles, images, videos, forms, scripts, weight. The second looks at what is left open: missing headers, mixed content, files that answer when they should not. The third takes every finding and writes the exact text that closes it — plus a script you run yourself to check again without us.",
    urlLabel: "The site address",
    placeholder: "https://example.com",
    run: "Run the diagnostic",
    again: "Run it on another address",
    running: "The agents are working…",
    method:
      "Six GET requests at most, read-only: the page, robots.txt, sitemap.xml, security.txt, /.env and /.git/HEAD. No account, no password, no exploitation attempt. If the page does not answer, there is no report — there is an error, and it is said.",
    agents: [
      { name: "Agent 1 · Read", line: "What the page says about itself, and what it forgets to say." },
      { name: "Agent 2 · Gaps", line: "What is left open: headers, mixed content, exposed files, dangerous links." },
      { name: "Agent 3 · Fixes", line: "Every finding gets the exact text that closes it, and a check script." },
    ],
    states: { idle: "waiting", running: "running", done: "done" },
    scoreTitle: "The score",
    scoreTotal: "Overall",
    scoreSecurity: "Security",
    scoreContent: "Content",
    scorePerformance: "Response",
    outOf: (n) => `${n} / 100`,
    summary: (critical, high, medium, low) => `${critical} critical · ${high} high · ${medium} medium · ${low} low`,
    clean: "No blocking finding on this page. That is not a security certificate: it is what six requests saw today.",
    findingsTitle: "The findings, with the exact place",
    whereLabel: "Where",
    evidenceLabel: "What was observed",
    fixLabel: "The fix",
    copyFix: "Copy the fix",
    copied: "Copied ✓",
    diagramTitle: "The site in three layers",
    diagramLead:
      "The top layer is what the visitor sees, the middle one what the page loads, the bottom one what the server says about itself. Red dots are the findings — each one sits on the layer where it lives.",
    diagramHint: "Touch a layer to isolate its findings.",
    diagramSite: "The site",
    diagramAgents: "The agents",
    downloadPdf: "Download the PDF",
    downloadScript: "Download the Python script",
    pdfNote: "The PDF is French or English — the embedded font cannot write Arabic.",
    scriptNote: "The script re-runs the same checks from your machine, with nothing to install.",
    errorName: "Unreadable address",
    errorBad: "Address refused: public http(s) only, no local host, no private IP.",
    errorDown: "The site did not answer in time.",
    errorWait: "Too many diagnostics at once. Try again in a minute.",
    nothing: "Nothing to show yet: run a diagnostic.",
    offerCta: "Get it fixed, priced on scope",
    offerLink: "The custom offer",
    scopeLink: "What we do, and what we do not",
    honest:
      "This diagnostic sees what a visitor sees. It does not see inside the server, the accounts or the database — and it does not pretend to. A finding that is absent does not mean safe: it means not visible from here.",
    severity: { critical: "critical", high: "high", medium: "medium", low: "low", info: "info", ok: "ok" },
    area: { securite: "security", contenu: "content", performance: "response", seo: "seo", fuite: "leak" },
    factsTitle: "What the read turned up",
    facts: {
      status: "Status",
      ttfb: "First byte",
      bytes: "HTML weight",
      title: "Title",
      h1: "Headings",
      images: "Images",
      videos: "Videos",
      scripts: "Scripts",
      forms: "Forms",
      headers: "Security headers",
      probes: "Probes",
      robots: (s) => `robots.txt · ${s}`,
      sitemap: (s) => `sitemap.xml · ${s}`,
    },
  },
  rules: {
    https: { title: "The page is not served over https", why: "Everything in transit — password, message, cookie — can be read on the way.", fix: "A certificate, a 301 from http to https, then HSTS." },
    csp: { title: "No content security policy", why: "A script injected into the page can call any domain, including the thief's.", fix: "A CSP that closes everything except what you decided to allow." },
    hsts: { title: "https is not required for the next visit", why: "A network that cuts the first connection can send the visitor back in clear.", fix: "A one-year HSTS header, once http really redirects." },
    frame: { title: "The page can be displayed inside another", why: "A third-party site can put your page in an invisible iframe and make your clients click.", fix: "X-Frame-Options SAMEORIGIN, or frame-ancestors 'none' in the CSP." },
    nosniff: { title: "The browser guesses file types", why: "A text file can be executed as a script by an old browser.", fix: "X-Content-Type-Options: nosniff on every response." },
    referrer: { title: "The full address leaks to third parties", why: "An internal search, a token, an id: all of it ends up in the referer header.", fix: "Referrer-Policy: strict-origin-when-cross-origin." },
    permissions: { title: "Camera, microphone and location stay open", why: "Any script on the page can ask for them, and the visitor cannot tell who is asking.", fix: "A Permissions-Policy that closes what the site does not use." },
    mixed: { title: "Unencrypted content inside an encrypted page", why: "The page shows the padlock and loads files in clear: the visitor believes they are protected.", fix: "Serve every resource over https, or with a relative path." },
    banner: { title: "The stack is announced", why: "The server says its version: the work of finding the known flaw is already done.", fix: "server_tokens off (nginx), ServerTokens Prod (Apache)." },
    exposed: { title: "A private file is readable by anyone", why: "A .env or a .git/HEAD answering 200: the secrets are already out.", fix: "Answer 404 on those paths, then revoke anything that could have been read." },
    "securit txt": { title: "Nobody is named to receive a vulnerability", why: "A researcher who finds something has no address: they publish, or they sell.", fix: "A security.txt with an address, a language and an expiry date." },
    blank: { title: "Opened links keep a hold on your page", why: "The opened tab can rewrite the original one — that is tabnabbing.", fix: "rel=noopener noreferrer on every target=_blank." },
    "form-target": { title: "Forms are not stored anywhere", why: "A mailto opens the visitor's mail client: the request exists only if they press Send.", fix: "An endpoint that writes the request and answers with a reference." },
    "third-party": { title: "External scripts are not signed", why: "If the CDN changes the file, nobody notices.", fix: "integrity + crossorigin on every third-party script." },
    emails: { title: "E-mail addresses in plain text", why: "A robot collects them in a second, and resells them.", fix: "A form, or the address written in a broken way." },
    "img-alt": { title: "Images without a description", why: "Neither a screen reader nor a search engine knows what they show.", fix: "An alt that says what you see, not the file name." },
    "video-track": { title: "Videos without subtitles", why: "Without subtitles, part of the audience watches muted and understands nothing.", fix: "A .vtt track and the subtitle button on." },
    h1: { title: "No main heading, or several", why: "The page does not announce its subject, and the engine chooses for you.", fix: "One h1 per page, saying what the page does." },
    description: { title: "No search description", why: "Google writes your result for you, with the first lines of the page.", fix: "A 150-character meta description, written for a human." },
    slow: { title: "The server is slow to start answering", why: "Past a second and a half, part of the visitors is already gone.", fix: "Measure the TTFB, then cache or move the page closer to the visitor." },
  },
};

const ar: DiagnosticCopy = {
  ui: {
    eyebrow: "التشخيص · ثلاثة وكلاء، عنوان واحد",
    title: "أعطِنا عنوانًا. ثلاثة وكلاء يقرأونه، يختبرونه، ويكتبون الإصلاحات.",
    lead:
      "الوكيل الأول يقرأ الصفحة كما يقرأها المتصفّح: العناوين والصور والفيديو والنماذج والسكربتات والحجم. الثاني ينظر إلى ما بقي مفتوحًا: ترويسات ناقصة، محتوى غير مشفّر، ملفات تجيب وقد لا يجب أن تجيب. الثالث يأخذ كل ملاحظة ويكتب النصّ الدقيق الذي يغلقها — ومعه سكربت تشغّله عندك لتعيد الفحص دوننا.",
    urlLabel: "عنوان الموقع",
    placeholder: "https://example.com",
    run: "ابدأ التشخيص",
    again: "شغّله على عنوان آخر",
    running: "الوكلاء يعملون…",
    method:
      "ستّة طلبات GET كحدّ أقصى، للقراءة فقط: الصفحة، robots.txt، sitemap.xml، security.txt، ‎/.env و‎/.git/HEAD. لا حساب، لا كلمة سرّ، ولا محاولة استغلال. وإن لم تُجب الصفحة فلا تقرير — بل خطأ، ويُقال.",
    agents: [
      { name: "الوكيل 1 · القراءة", line: "ما تقوله الصفحة عن نفسها، وما تنسى قوله." },
      { name: "الوكيل 2 · الثغرات", line: "ما بقي مفتوحًا: الترويسات، المحتوى المختلط، الملفات المكشوفة، الروابط الخطرة." },
      { name: "الوكيل 3 · الإصلاحات", line: "كل ملاحظة تأخذ النصّ الذي يغلقها، وسكربت تحقّق." },
    ],
    states: { idle: "في الانتظار", running: "جارٍ", done: "انتهى" },
    scoreTitle: "الدرجة",
    scoreTotal: "الإجمالي",
    scoreSecurity: "الأمان",
    scoreContent: "المحتوى",
    scorePerformance: "الاستجابة",
    outOf: (n) => `${n} / 100`,
    summary: (critical, high, medium, low) => `${critical} حرجة · ${high} عالية · ${medium} متوسطة · ${low} ضعيفة`,
    clean: "لا ملاحظة مانعة في هذه الصفحة. هذا ليس شهادة أمان: هذا ما رأته ستّة طلبات اليوم.",
    findingsTitle: "الملاحظات، ومكانها بالضبط",
    whereLabel: "أين",
    evidenceLabel: "ما لوحظ",
    fixLabel: "الإصلاح",
    copyFix: "انسخ الإصلاح",
    copied: "تم النسخ ✓",
    diagramTitle: "الموقع في ثلاث طبقات",
    diagramLead:
      "الطبقة العليا ما يراه الزائر، والوسطى ما تحمّله الصفحة، والسفلى ما يقوله الخادم عن نفسه. النقاط الحمراء هي الملاحظات — كل واحدة على الطبقة التي تعيش فيها.",
    diagramHint: "المس طبقة لعزل ملاحظاتها.",
    diagramSite: "الموقع",
    diagramAgents: "الوكلاء",
    downloadPdf: "حمّل الـ PDF",
    downloadScript: "حمّل سكربت بايثون",
    pdfNote: "الـ PDF بالفرنسية أو الإنجليزية — الخطّ المضمّن لا يكتب العربية.",
    scriptNote: "السكربت يعيد نفس الفحوص من جهازك، دون تثبيت أي شيء.",
    errorName: "عنوان غير مقروء",
    errorBad: "العنوان مرفوض: http(s) عامّ فقط، لا مضيف محلي ولا عنوان IP خاصّ.",
    errorDown: "لم يجب الموقع في الوقت المحدّد.",
    errorWait: "تشخيصات كثيرة في وقت واحد. أعد المحاولة بعد دقيقة.",
    nothing: "لا شيء بعد: ابدأ تشخيصًا.",
    offerCta: "اطلب الإصلاح، السعر على المقاس",
    offerLink: "العرض على المقاس",
    scopeLink: "ما نفعله وما لا نفعله",
    honest:
      "هذا التشخيص يرى ما يراه الزائر. لا يرى داخل الخادم ولا الحسابات ولا قاعدة البيانات — ولا يدّعي ذلك. وغياب ملاحظة لا يعني «آمن»: يعني «غير مرئيّ من هنا».",
    severity: { critical: "حرجة", high: "عالية", medium: "متوسطة", low: "ضعيفة", info: "معلومة", ok: "جيّد" },
    area: { securite: "أمان", contenu: "محتوى", performance: "استجابة", seo: "سيو", fuite: "تسريب" },
    factsTitle: "ما التقطته القراءة",
    facts: {
      status: "الحالة",
      ttfb: "أول بايت",
      bytes: "حجم HTML",
      title: "العنوان",
      h1: "العناوين",
      images: "الصور",
      videos: "الفيديو",
      scripts: "السكربتات",
      forms: "النماذج",
      headers: "ترويسات الأمان",
      probes: "الفحوص",
      robots: (s) => `robots.txt · ${s}`,
      sitemap: (s) => `sitemap.xml · ${s}`,
    },
  },
  rules: {
    https: { title: "الصفحة ليست على https", why: "كل ما يمرّ — كلمة سرّ، رسالة، كوكي — يمكن قراءته في الطريق.", fix: "شهادة، وتحويل 301 من http إلى https، ثم HSTS." },
    csp: { title: "لا سياسة أمان للمحتوى", why: "سكربت يُحقن في الصفحة يستطيع نداء أي نطاق، حتى نطاق السارق.", fix: "CSP تغلق كل شيء إلا ما قرّرت السماح به." },
    hsts: { title: "https غير مفروض للزيارة القادمة", why: "شبكة تقطع الاتصال الأول تعيد الزائر بلا تشفير.", fix: "ترويسة HSTS لسنة، بعد التأكد من أن http يحوّل فعلًا." },
    frame: { title: "يمكن عرض الصفحة داخل صفحة أخرى", why: "موقع ثالث يضع صفحتك في إطار غير مرئي ويجعل زبونك ينقر.", fix: "X-Frame-Options SAMEORIGIN، أو frame-ancestors 'none'." },
    nosniff: { title: "المتصفّح يخمّن نوع الملفات", why: "ملفّ نصّي قد يُنفَّذ كسكربت في متصفّح قديم.", fix: "X-Content-Type-Options: nosniff على كل استجابة." },
    referrer: { title: "العنوان الكامل يتسرّب إلى أطراف ثالثة", why: "بحث داخلي، رمز، معرّف: كل ذلك ينتهي في ترويسة referer.", fix: "Referrer-Policy: strict-origin-when-cross-origin." },
    permissions: { title: "الكاميرا والميكروفون والموقع تبقى مفتوحة", why: "أي سكربت في الصفحة يستطيع طلبها، والزائر لا يعرف من يطلب.", fix: "Permissions-Policy تغلق ما لا يستخدمه الموقع." },
    mixed: { title: "محتوى غير مشفّر داخل صفحة مشفّرة", why: "الصفحة تُظهر القفل وتحمّل ملفات بلا تشفير: الزائر يظنّ نفسه محميًّا.", fix: "خدمة كل الموارد على https أو بمسار نسبي." },
    banner: { title: "الحزمة التقنية معلنة", why: "الخادم يقول نسخته: البحث عن الثغرة المعروفة صار جاهزًا.", fix: "server_tokens off في nginx، وServerTokens Prod في Apache." },
    exposed: { title: "ملفّ خاصّ يقرأه أي أحد", why: "‎.env أو ‎.git/HEAD يجيب 200: الأسرار خرجت بالفعل.", fix: "الردّ 404 على هذه المسارات، ثم إبطال كل ما يمكن أن يكون قد قُرئ." },
    "securit txt": { title: "لا أحد مسمّى لاستقبال ثغرة", why: "باحث يجد شيئًا لا يجد عنوانًا: ينشر، أو يبيع.", fix: "security.txt فيه عنوان ولغة وتاريخ انتهاء." },
    blank: { title: "الروابط المفتوحة تحتفظ بيدها على صفحتك", why: "التبويب المفتوح يستطيع إعادة كتابة تبويبك الأصلي.", fix: "rel=noopener noreferrer على كل target=_blank." },
    "form-target": { title: "النماذج لا تُحفظ في أي مكان", why: "mailto يفتح بريد الزائر: الطلب لا وجود له إلا إن ضغط إرسال.", fix: "نقطة نهاية تكتب الطلب وتجيب بمرجع." },
    "third-party": { title: "السكربتات الخارجية غير موقّعة", why: "إن غيّر الـ CDN الملفّ، لا أحد يلاحظ.", fix: "integrity وcrossorigin على كل سكربت خارجي." },
    emails: { title: "عناوين بريد مكشوفة نصًّا", why: "روبوت يجمعها في ثانية، ويعيد بيعها.", fix: "نموذج، أو كتابة العنوان بطريقة مقطوعة." },
    "img-alt": { title: "صور بلا وصف", why: "لا قارئ شاشة ولا محرّك بحث يعرف ما تُظهر.", fix: "alt يقول ما تراه، لا اسم الملفّ." },
    "video-track": { title: "فيديو بلا ترجمة", why: "بلا ترجمة، جزء من الجمهور يشاهد بلا صوت ولا يفهم.", fix: "ملفّ .vtt وزرّ الترجمة مفعّل." },
    h1: { title: "لا عنوان رئيسي، أو عدّة", why: "الصفحة لا تعلن موضوعها، والمحرّك يختار بدلًا عنك.", fix: "h1 واحد لكل صفحة، يقول ما تفعله الصفحة." },
    description: { title: "لا وصف لنتيجة البحث", why: "غوغل يكتب نتيجتك بدلًا عنك، بأول أسطر الصفحة.", fix: "وصف ميتا من 150 حرفًا، مكتوب لإنسان." },
    slow: { title: "الخادم بطيء في بدء الاستجابة", why: "بعد ثانية ونصف، جزء من الزوّار غادر.", fix: "قِس TTFB، ثم خزّن الصفحة أو قرّبها من الزائر." },
  },
};

export const DIAGNOSTIC_COPY: Record<"fr" | "en" | "ar", DiagnosticCopy> = { fr, en, ar };
