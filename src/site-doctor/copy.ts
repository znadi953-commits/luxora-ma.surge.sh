import type { Lang } from "@/i18n/lang";

export type SiteDoctorCopy = {
  eyebrow: string;
  title: string;
  accent: string;
  lead: string;
  heroCta: string;
  heroGhost: string;
  badges: string[];
  stats: { value: string; label: string }[];
  note: string;

  whatTitle: string;
  whatLead: string;
  groupsTitle: string;
  codeTitle: string;
  reportTitle: string;
  reportLead: string;
  severity: { id: string; label: string; color: string; text: string }[];
  reportSample: { severity: string; title: string; risk: string; fix: string }[];

  archTitle: string;
  archLead: string;
  toolsTitle: string;
  toolsLead: string;

  guardTitle: string;
  guardLead: string;

  packsTitle: string;
  packsLead: string;
  packsNote: string;
  tableHead: string[];
  ctaScan: string;
  ctaProtect: string;
  ctaPremium: string;
  hookTitle: string;
  hook: string;
  hookAction: string;
  targetTitle: string;
  targets: string[];

  promptTitle: string;
  promptLead: string;
  promptWhere: string;
  promptCopy: string;
  promptCopied: string;

  demoTitle: string;
  demoLead: string;
  demoPlaceholder: string;
  demoSend: string;
  demoHint: string;
  demoEmpty: string;
  demoLegal: string;

  deliverTitle: string;
  deliver: string[];
  monitorTitle: string;

  faqTitle: string;
  faq: { q: string; a: string }[];
  closeTitle: string;
  closeLead: string;
  closeCta: string;
};

export const SITE_DOCTOR_COPY: Record<Lang, SiteDoctorCopy> = {
  fr: {
    eyebrow: "Nouveau · Agent n° 08 — GROW / RUN",
    title: "Site Doctor",
    accent: "— audit & protection",
    lead: "Un agent qui passe votre site au scanner passif, sort les failles réelles (headers, SSL, .env exposé, DMARC manquant…), explique le risque en clair et rend un rapport en Darija ou Français avec le fix exact à coller (Nginx/Apache/Cloudflare, .htaccess, WordPress).",
    heroCta: "Auditer mon site maintenant",
    heroGhost: "Voir le prompt analyste",
    badges: ["Audit passif légal", "Preuve ligne-à-ligne", "Rapport Darija/FR gradué", "Fix Nginx/Apache/Cloudflare", "Monitoring hebdo", "Pas de promesse 100%"],
    stats: [
      { value: "8", label: "familles auditées" },
      { value: "Critique→Basse", label: "graduation" },
      { value: "< 10s", label: "audit passif" },
      { value: "3 packs", label: "Scan → Premium" },
    ],
    note: "L'agent n'ouvre que ce qu'un navigateur verrait. Chaque finding porte sa preuve (header absent, .env 200, TLS 1.0). Aucun CVE inventé.",

    whatTitle: "Ce qu'il vérifie, sans deviner",
    whatLead: "Tout vient de requêtes GET observées. Si c'est absent, c'est noté absent — pas deviné.",
    groupsTitle: "Audit passif (sans accès)",
    codeTitle: "Audit code (si vous donnez le repo)",
    reportTitle: "Rapport lisible, pas un dump",
    reportLead: "Chaque faille : gravité + risque concret + fix à coller.",
    severity: [
      { id: "critical", label: "Critique", color: "#ef4444", text: "Exposé maintenant (.env, .git)" },
      { id: "high", label: "Haute", color: "#f97316", text: "Header manquant majeur (CSP/HSTS)" },
      { id: "medium", label: "Moyenne", color: "#eab308", text: "Cookie sans Secure, TLS 1.0" },
      { id: "low", label: "Basse", color: "#22c55e", text: "DMARC absent, info" },
    ],
    reportSample: [
      { severity: "Critique", title: "/.env exposé (200)", risk: "Clés et mots de passe lisibles par tout le monde.", fix: "Nginx: location ~ /\\.env { deny all; } · .htaccess: <Files .env> Require all denied" },
      { severity: "Haute", title: "CSP absent", risk: "Sans CSP, injection XSS possible.", fix: "Header: Content-Security-Policy: default-src 'self'; frame-ancestors 'self'" },
      { severity: "Moyenne", title: "Cookie sans Secure", risk: "Session volable en HTTP.", fix: "Set-Cookie: session=…; Secure; HttpOnly; SameSite=Lax" },
    ],

    archTitle: "Architecture — qui fait quoi",
    archLead: "Le PDF insiste : ce ne sont pas les LLM qui scannent. Les outils ouvrent, le LLM trie.",
    toolsTitle: "Implémentation ici vs références PDF",
    toolsLead: "On cite les mêmes noms que le PDF, mais on montre ce qui tourne vraiment ici.",

    guardTitle: "2 garde-fous non négociables",
    guardLead: "Ils sont écrits dans le produit — pas en petit en bas.",

    packsTitle: "3 offres — prix indicatifs du PDF, adaptez à votre marché",
    packsLead: "De l'audit unique au monitoring avec alerte immédiate. Les tranches sont celles du PDF (en $).",
    packsNote: "Scan : diagnostic seul. Protection : on livre les configs. Premium : on surveille et on intervient.",
    tableHead: ["Offre", "Setup", "Mensuel", "Audit + rapport", "Fixes (config)", "Monitoring", "Support"],
    ctaScan: "Lancer un Scan",
    ctaProtect: "Choisir Protection",
    ctaPremium: "Passer Premium",
    hookTitle: "Hook de prospection (légal)",
    hook: '"J\'ai fait un audit passif de votre site (headers + SSL), j\'ai trouvé 4 points — vous voulez le rapport gratuit ?"',
    hookAction: "Copier le hook",
    targetTitle: "Premiers clients idéaux",
    targets: ["Boutiques e-commerce (hack = ventes perdues)", "Cliniques & cabinets (données sensibles)", "Agences immobilières (formulaires exposés)"],

    promptTitle: "Prompt analyste — à coller dans n8n",
    promptLead: "C'est ce que le node Claude reçoit après le scan. Collez-le tel quel, changez seulement [LANGUE] et la propriété.",
    promptWhere: "n8n → AI Agent (après Scanner) → System",
    promptCopy: "Copier le prompt",
    promptCopied: "Copié !",

    demoTitle: "Essayez ici — audit passif réel",
    demoLead: "Entrez votre domaine (ex: mariasnack.ma). L'agent ouvre le site comme un navigateur, lit les preuves et rend un rapport noté. Aucun port scan, aucun brute force.",
    demoPlaceholder: "ex: mariasnack.ma ou https://monsite.ma",
    demoSend: "Auditer",
    demoHint: "Astuce : un site avec CSP/HSTS aura une bonne note. Sans, la page montre exactement quoi coller.",
    demoEmpty: "Tapez un domaine public ci-dessus et lancez l'audit.",
    demoLegal: "Seuls les domaines publics sont ouverts. Aucun identifiant, aucune IP privée. L'adresse testée n'est pas stockée.",

    deliverTitle: "Ce que vous recevez",
    deliver: ["Rapport Darija/FR noté /100 + grade (A→F)", "Tableau des findings avec preuve et fix exact", "Configs prêtes : Nginx / Apache / Cloudflare / .htaccess / WordPress", "Checklist : backups auto, 2FA, WAF Cloudflare gratuit, MAJ auto", "Recommandation monitoring (hebdo/mensuel)"],
    monitorTitle: "Monitoring (Protection/Premium)",

    faqTitle: "Questions avant d'acheter",
    faq: [
      { q: "Vous pouvez auditer mon concurrent ?", a: "Audit passif (headers, SSL, DNS) oui — c'est public et légal, comme le hook. Active scan (nuclei, brute force, ports) non, sauf si vous possédez le site ou avez une autorisation écrite (fichier ou DNS TXT)." },
      { q: "Vous garantissez que je ne serai jamais hacké ?", a: "Non — personne ne peut. On réduit fortement le risque et on vous alerte tôt (certificat qui expire, plugin CVE, blacklist). C'est la promesse honnête, et elle vous protège juridiquement." },
      { q: "C'est un test d'intrusion ?", a: "Non. C'est un audit passif + durcissement + monitoring. Un pentest injecte des payloads et teste l'auth — ce n'est pas la même mission ni le même prix." },
      { q: "Faut-il donner le repo ?", a: "Optionnel. Sans repo : audit passif complet. Avec repo : on lit les secrets commités et les dépendances périmées (npm audit) — mais jamais de credentials réels dans le chat." },
      { q: "Combien de temps ?", a: "Audit passif < 15s + rapport instantané. Fixes : copie des headers/.htaccess (minutes). Monitoring : re-scan hebdo/mensuel avec alerte." },
    ],
    closeTitle: "Votre site est-il déjà exposé sans le savoir ?",
    closeLead: "Lancez l'audit passif ci-dessus. En 10 secondes vous saurez quoi fermer — et combien ça coûte de le laisser ouvert.",
    closeCta: "Auditer maintenant — gratuit",
  },
  en: {
    eyebrow: "New · Agent #08 — GROW / RUN",
    title: "Site Doctor",
    accent: "— audit & protection",
    lead: "An agent that runs a passive scan of your site, lists real issues (headers, SSL, exposed .env, missing DMARC…), explains the risk in plain language and returns a scored report in English/French with the exact fix to paste (Nginx/Apache/Cloudflare, .htaccess, WordPress).",
    heroCta: "Audit my site now",
    heroGhost: "See the analyst prompt",
    badges: ["Legal passive audit", "Evidence per line", "Scored report EN/FR", "Nginx/Apache/Cloudflare fix", "Weekly monitoring", "No 100% promise"],
    stats: [
      { value: "8", label: "audit families" },
      { value: "Critical→Low", label: "severity" },
      { value: "< 10s", label: "passive audit" },
      { value: "3 packs", label: "Scan → Premium" },
    ],
    note: "The agent only opens what a browser would see. Every finding carries proof (missing header, .env 200, TLS 1.0). No invented CVE.",

    whatTitle: "What it checks, without guessing",
    whatLead: "Everything comes from observed GETs. If absent, it's marked absent — not guessed.",
    groupsTitle: "Passive audit (no access)",
    codeTitle: "Code audit (if you share the repo)",
    reportTitle: "Readable report, not a dump",
    reportLead: "Each issue: severity + concrete risk + paste-ready fix.",
    severity: [
      { id: "critical", label: "Critical", color: "#ef4444", text: "Exposed now (.env, .git)" },
      { id: "high", label: "High", color: "#f97316", text: "Major header missing (CSP/HSTS)" },
      { id: "medium", label: "Medium", color: "#eab308", text: "Cookie without Secure, TLS 1.0" },
      { id: "low", label: "Low", color: "#22c55e", text: "Missing DMARC, info" },
    ],
    reportSample: [
      { severity: "Critical", title: "/.env exposed (200)", risk: "Keys and passwords readable by anyone.", fix: "Nginx: location ~ /\\.env { deny all; } · .htaccess: <Files .env> Require all denied" },
      { severity: "High", title: "CSP missing", risk: "Without CSP, XSS injection is possible.", fix: "Header: Content-Security-Policy: default-src 'self'; frame-ancestors 'self'" },
      { severity: "Medium", title: "Cookie w/o Secure", risk: "Session stealable over HTTP.", fix: "Set-Cookie: session=…; Secure; HttpOnly; SameSite=Lax" },
    ],

    archTitle: "Architecture — who does what",
    archLead: "As the PDF insists: LLMs don't scan. Tools open, LLM sorts.",
    toolsTitle: "Here vs PDF references",
    toolsLead: "Same names as the PDF, but we show what actually runs here.",

    guardTitle: "2 non-negotiable guardrails",
    guardLead: "Written into the product — not in fine print.",

    packsTitle: "3 offers — indicative prices from PDF, adapt to your market",
    packsLead: "From one-off audit to monitored protection. Price bands are from the PDF (in $).",
    packsNote: "Scan: diagnosis only. Protection: we ship configs. Premium: we watch and intervene.",
    tableHead: ["Offer", "Setup", "Monthly", "Audit + report", "Fixes (config)", "Monitoring", "Support"],
    ctaScan: "Run Scan",
    ctaProtect: "Pick Protection",
    ctaPremium: "Go Premium",
    hookTitle: "Prospecting hook (legal)",
    hook: '"I ran a passive audit of your site (headers + SSL) and found 4 points — want the free report?"',
    hookAction: "Copy hook",
    targetTitle: "Ideal first clients",
    targets: ["E-commerce shops (hack = lost sales)", "Clinics & practices (sensitive data)", "Real-estate agencies (exposed forms)"],

    promptTitle: "Analyst prompt — paste into n8n",
    promptLead: "What the Claude node receives after the scanner. Paste as-is, only change [LANGUAGE] and ownership.",
    promptWhere: "n8n → AI Agent (after Scanner) → System",
    promptCopy: "Copy prompt",
    promptCopied: "Copied!",

    demoTitle: "Try here — real passive audit",
    demoLead: "Enter your domain (e.g. example.com). The agent opens the site as a browser would, reads proof and returns a scored report. No port scan, no brute force.",
    demoPlaceholder: "e.g. example.com or https://mysite.com",
    demoSend: "Audit",
    demoHint: "Tip: a site with CSP/HSTS scores well. Without, the page shows exactly what to paste.",
    demoEmpty: "Type a public domain above and run the audit.",
    demoLegal: "Only public domains are opened. No credentials, no private IPs. The tested address is not stored.",

    deliverTitle: "What you get",
    deliver: ["Report EN/FR scored /100 + grade (A→F)", "Findings table with proof and exact fix", "Ready configs: Nginx / Apache / Cloudflare / .htaccess / WordPress", "Checklist: auto backups, 2FA, free Cloudflare WAF, auto-updates", "Monitoring recommendation (weekly/monthly)"],
    monitorTitle: "Monitoring (Protection/Premium)",

    faqTitle: "Questions before buying",
    faq: [
      { q: "Can you audit my competitor?", a: "Passive audit (headers, SSL, DNS) yes — it's public and legal, like the hook. Active scan (nuclei, brute force, ports) no, unless you own the site or have written authorization (file or DNS TXT)." },
      { q: "Do you guarantee I'll never be hacked?", a: "No — nobody can. We strongly reduce risk and alert early (expiring cert, plugin CVE, blacklist). That's the honest promise, and it protects you legally." },
      { q: "Is this a penetration test?", a: "No. It's passive audit + hardening + monitoring. A pentest injects payloads and tests auth — different job, different price." },
      { q: "Do I need to share the repo?", a: "Optional. Without repo: full passive audit. With repo: we read committed secrets and outdated deps (npm audit) — but never real credentials in chat." },
      { q: "How long?", a: "Passive audit <15s + instant report. Fixes: copy headers/.htaccess (minutes). Monitoring: weekly/monthly re-scan with alert." },
    ],
    closeTitle: "Is your site already exposed without knowing?",
    closeLead: "Run the passive audit above. In 10 seconds you'll know what to close — and what it costs to leave it open.",
    closeCta: "Audit now — free",
  },
  ar: {
    eyebrow: "جديد · الوكيل رقم 08 — النمو / التشغيل",
    title: "طبيب الموقع",
    accent: "— فحص وحماية",
    lead: "وكيل يفحص موقعك فحصًا سلبيًا، يستخرج الثغرات الحقيقية (headers، SSL، .env مكشوف، DMARC ناقص…)، يشرح الخطر بلغة واضحة ويعيد تقريرًا مُدرَّجًا بالدارجة أو الفرنسية مع الإصلاح الجاهز للصق (Nginx/Apache/Cloudflare، .htaccess، ووردبريس).",
    heroCta: "افحص موقعي الآن",
    heroGhost: "اعرض موجه المحلل",
    badges: ["فحص سلبي قانوني", "دليل لكل سطر", "تقرير مُدرَّج", "إصلاح Nginx/Apache/Cloudflare", "مراقبة أسبوعية", "بلا وعد 100%"],
    stats: [
      { value: "8", label: "عائلات فحص" },
      { value: "حرج→منخفض", label: "خطورة" },
      { value: "< 10ث", label: "فحص سلبي" },
      { value: "3 باقات", label: "فحص → ممتاز" },
    ],
    note: "الوكيل لا يفتح إلا ما يراه المتصفح. كل نتيجة بدليلها (header ناقص، .env 200، TLS 1.0). لا CVE مخترع.",

    whatTitle: "ماذا يفحص، دون تخمين",
    whatLead: "كل شيء من GETs مُلاحَظة. إن غاب، يُسجل غائبًا — لا يُخمَّن.",
    groupsTitle: "فحص سلبي (بلا وصول)",
    codeTitle: "فحص الكود (إن أعطيت الـ repo)",
    reportTitle: "تقرير مقروء، ليس dump",
    reportLead: "لكل ثغرة: خطورة + خطر ملموس + إصلاح جاهز.",
    severity: [
      { id: "critical", label: "حرج", color: "#ef4444", text: "مكشوف الآن (.env، .git)" },
      { id: "high", label: "مرتفع", color: "#f97316", text: "header أساسي ناقص (CSP/HSTS)" },
      { id: "medium", label: "متوسط", color: "#eab308", text: "Cookie بلا Secure، TLS 1.0" },
      { id: "low", label: "منخفض", color: "#22c55e", text: "DMARC ناقص، معلومة" },
    ],
    reportSample: [
      { severity: "حرج", title: "/.env مكشوف (200)", risk: "المفاتيح وكلمات السر مقروءة للجميع.", fix: "Nginx: location ~ /\\.env { deny all; } · .htaccess: <Files .env> Require all denied" },
      { severity: "مرتفع", title: "CSP غائب", risk: "بدون CSP يمكن حقن XSS.", fix: "Header: Content-Security-Policy: default-src 'self'" },
      { severity: "متوسط", title: "Cookie بلا Secure", risk: "الجلسة قابلة للسرقة عبر HTTP.", fix: "Set-Cookie: session=…; Secure; HttpOnly; SameSite=Lax" },
    ],

    archTitle: "البنية — من يفعل ماذا",
    archLead: "كما ي insist الـ PDF: الـ LLM لا يفحص. الأدوات تفتح، الـ LLM يرتب.",
    toolsTitle: "عندنا مقابل مراجع الـ PDF",
    toolsLead: "نذكر نفس الأسماء كالـ PDF لكن نوضح ما يعمل فعلاً هنا.",

    guardTitle: "حاجزان لا يُناقشان",
    guardLead: "مكتوبان في المنتج — ليس في الحاشية.",

    packsTitle: "3 عروض — أسعار إرشادية من الـ PDF، عدّل لسوقك",
    packsLead: "من فحص مرة واحدة إلى حماية بمراقبة وإنذار فوري. الشرائح من الـ PDF (بـ $).",
    packsNote: "Scan: تشخيص فقط. Protection: نسلّم configs. Premium: نراقب ونتدخل.",
    tableHead: ["العرض", "الإعداد", "شهري", "فحص + تقرير", "إصلاحات", "مراقبة", "دعم"],
    ctaScan: "شغّل Scan",
    ctaProtect: "اختر Protection",
    ctaPremium: "اذهب Premium",
    hookTitle: "خطاف التسويق (قانوني)",
    hook: '"قمت بفحص سلبي لموقعكم (headers + SSL) ووجدت 4 نقاط — هل تريدون التقرير المجاني؟"',
    hookAction: "انسخ الخطاف",
    targetTitle: "أول زبائن مثاليين",
    targets: ["متاجر إلكترونية (الاختراق = مبيعات ضائعة)", "عيادات ومكاتب (بيانات حساسة)", "وكالات عقارية (نماذج مكشوفة)"],

    promptTitle: "موجه المحلل — الصقه في n8n",
    promptLead: "ما يستقبله node Claude بعد Scanner. الصقه كما هو، غيّر فقط [اللغة] والملكية.",
    promptWhere: "n8n → AI Agent (بعد Scanner) → System",
    promptCopy: "انسخ الموجه",
    promptCopied: "تم النسخ !",

    demoTitle: "جرّب هنا — فحص سلبي حقيقي",
    demoLead: "أدخل دومينك (مثال: example.com). الوكيل يفتح الموقع كالمتصفح، يقرأ الأدلة ويعيد تقريرًا مُدرَّجًا. بلا port scan ولا brute force.",
    demoPlaceholder: "مثال: example.com أو https://monsite.ma",
    demoSend: "افحص",
    demoHint: "نصيحة: موقع فيه CSP/HSTS ينال نقطة عالية. بدونه الصفحة تريك بالضبط ما تلصقه.",
    demoEmpty: "اكتب دومينًا عموميًا أعلاه وشغّل الفحص.",
    demoLegal: "تُفتح فقط الدومينات العمومية. بلا credentials ولا IP خاصة. العنوان المفحوص لا يُخزن.",

    deliverTitle: "ماذا تستلم",
    deliver: ["تقرير عربية/فرنسية مُسجَّل /100 + grade (A→F)", "جدول findings بدليل وإصلاح دقيق", "Configs جاهزة: Nginx / Apache / Cloudflare / .htaccess / ووردبريس", "Checklist: نسخ auto، 2FA، WAF Cloudflare مجاني، تحديثات auto", "توصية مراقبة (أسبوعي/شهري)"],
    monitorTitle: "المراقبة (Protection/Premium)",

    faqTitle: "أسئلة قبل الشراء",
    faq: [
      { q: "هل تفحصون منافسي؟", a: "فحص سلبي (headers، SSL، DNS) نعم — عمومي وقانوني كالـ hook. فحص نشط (nuclei، brute force، ports) لا إلا إذا كنت تملك الموقع أو معك إذن كتابي (ملف أو DNS TXT)." },
      { q: "هل تضمنون أني لن أُخترق أبدًا؟", a: "لا — لا أحد يستطيع. نقلل الخطر كثيرًا وننبه مبكرًا (شهادة تنتهي، plugin CVE، blacklist). هذا الوعد الصادق ويحميك قانونيًا." },
      { q: "هل هذا اختبار اختراق؟", a: "لا. هو فحص سلبي + تشديد + مراقبة. الـ pentest يحقن payloads ويختبر auth — مهمة مختلفة وسعر مختلف." },
      { q: "هل أعطي الـ repo؟", a: "اختياري. بدون repo: فحص سلبي كامل. مع repo: نقرأ الأسرار المُcommitة والتبعيات القديمة (npm audit) — لكن لا credentials حقيقية في الدردشة." },
      { q: "كم من الوقت؟", a: "فحص سلبي <15ث + تقرير فوري. إصلاحات: نسخ headers/.htaccess (دقائق). مراقبة: إعادة فحص أسبوعي/شهري مع تنبيه." },
    ],
    closeTitle: "هل موقعك مكشوف الآن دون أن تدري؟",
    closeLead: "شغّل الفحص السلبي أعلاه. في 10 ثوانٍ ستعرف ماذا تغلق — وكم يكلّف تركه مفتوحًا.",
    closeCta: "افحص الآن — مجاني",
  },
};
