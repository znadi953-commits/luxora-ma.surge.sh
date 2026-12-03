import type { Lang } from "./lang";

/* What a search engine, a browser tab and a share card read — in the language of the page.
 *
 * This exists because of one audit line: with an Arabic cookie, /inside still sent a French <title>.
 * The body was translated and the tab said "Le studio, écran par écran". A page is translated when
 * its head is translated too, so the metadata is generated from the same cookie the page reads.
 */

type PageMeta = { title: string; description: string };

export const PAGE_META: Record<Lang, Record<"home" | "services" | "inside" | "sequence" | "scope" | "deliverability" | "characters" | "automation" | "diagnostic" | "atlas" | "guide" | "architecture" | "guichet" | "atelier" | "convert" | "system" | "tier1" | "ceo" | "ladder" | "board" | "crew" | "bureau" | "travail", PageMeta>> = {
  fr: {
    home: {
      title: "Zin — votre site, votre contenu et vos audits, livrés en jours",
      description:
        "Studio à Casablanca : site vitrine à partir de 4 900 MAD en 7 jours, trente pièces de contenu par mois, audit sécurité et SEO noté avec la preuve. Prix affiché, délai annoncé, devis sans compte.",
    },
    services: {
      title: "Services — audit, contenu, site, outil sur mesure",
      description:
        "Neuf offres avec le prix de départ affiché : audit sécurité et SEO, trente pièces de contenu par mois, site vitrine, outil sur mesure, pack vidéo, identité, formation, campagne e-mail. Chaque offre renvoie à la page du studio qui la prouve.",
    },
    atelier: {
      title: "L'atelier — chercher, choisir, produire, se relire",
      description:
        "Un sujet entre, sept étapes sortent : recherche sans clé, tri chiffré et affiché, idée retenue, missions qui nomment de vrais outils, production, audit design/vérification/SEO, rapport markdown. Le plan est gratuit ; l'exécution se paie en jetons.",
    },
    convert: {
      title: "ZIN Convert — images, PDF et Office, conversions réelles",
      description: "Convertissez PNG, JPG, WEBP, SVG, PDF, DOCX, XLSX, PPTX, DOC, XLS, PPT, TXT, Markdown, CSV et JSON depuis une liste fermée. La fonction exécutée et les limites de fidélité sont affichées ; aucun modèle IA.",
    },
    system: {
      title: "Système agentique — architecture réelle et 14 contrôles d’exécution",
      description: "La console commune du site : agents, routeur, mémoire, outils, MCP, A2A, RAG 768-d, SOP multi-clients, FinOps MAD et reçus SHA-256. Quatorze contrôles déterministes s’exécutent sans modèle ni données privées.",
    },
    tier1: {
      title: "Gouvernance Tier 1 & FinOps — SOP multi-clients, HITL Telegram & reçus SHA-256",
      description: "Testez en direct les cinq moteurs de gouvernance Luxora Studio : SOP multi-clients en Darija/AR/FR sans invention de prix, plafonds FinOps 99/199/299 MAD, boutons Telegram signés HMAC, pont ACP n8n et reçus SHA-256.",
    },
    ceo: {
      title: "Zin CEO — un objectif, cinq départements, 42 outils réels",
      description: "BUILD, DESIGN, GROW, MAKE et RUN exécutent un sous-ensemble fermé du registre réel. Routage LLM ou mots-cles étiqueté, checkpoints, approbation humaine, fonctions et appels mesurés par course.",
    },
    guichet: {
      title: "Le guichet — demandez le prix, la réponse est sur le site",
      description:
        "Posez la question au guichet du studio : le prix de départ, le délai annoncé, ce qui est compris et ce qui ne l'est pas, avec la page qui le prouve. Seize sujets, un montant qui se calcule, et un refus net quand la réponse n'est pas sur le site.",
    },
    automation: {
      title: "L'automatisation — sept couches entre une démo et un système",
      description:
        "Déclencheur, actions, poignée d'erreur, retry et clé d'idempotence, alerte et chien de garde, trace et coût, porte humaine : les sept couches qui font qu'un workflow tourne encore dans un an. Un bouton montre ce que la capture d'écran laisse de côté, trois cas avec ce qu'ils coûtent vraiment, et trois choses qu'on ne construira pas.",
    },
    diagnostic: {
      title: "Le diagnostic — trois agents lisent votre site et écrivent les correctifs",
      description:
        "Une adresse, trois agents : le premier lit la page comme un navigateur (titres, images, vidéos, formulaires, poids), le deuxième regarde ce qui est laissé ouvert (en-têtes absents, contenu mixte, fichiers exposés, liens dangereux), le troisième écrit le texte exact qui ferme chaque faille. Rapport PDF, diagramme 3D, et un script Python à faire tourner chez vous.",
    },
    atlas: {
      title: "L'atlas — le studio sur une planche : carte, sept couches, chiffres datés",
      description:
        "Trois bandes et neuf nœuds : ce qui vient de chez vous, ce qui est construit chez nous, ce qui dépend d'un tiers. Plus les sept couches d'une automatisation, chacune avec son dessin, cinq étapes qui mènent aux vraies pages, et quatre chiffres avec leur date et leur porte.",
    },
    guide: {
      title: "Le guide express — la fiche de référence, en une page",
      description:
        "Cinq blocs numérotés comme une fiche qu'on colle au mur : comment y accéder (ordinateur, téléphone), quatre façons de parler au studio, l'interface annotée, cinq modes avec leurs outils, et quoi faire quand quelque chose casse. Chaque étape mène à une page qui existe.",
    },
    architecture: {
      title: "L'architecture — sept couches, deux rails, une boucle d'agent",
      description:
        "La pile réelle, couche par couche : ce qui entre, l'accès, l'orchestration, la connaissance, les modèles, les outils et la porte humaine, les données. À gauche la sécurité, à droite l'observabilité. Plus la boucle d'un agent en sept temps, et la feuille de route en trois tons : en ligne, ensuite, refusé.",
    },
    deliverability: {
      title: "Délivrabilité — MX, SPF, DMARC, DKIM lus comme le fait le serveur qui reçoit",
      description:
        "Un domaine entre, quatre enregistrements sortent : MX, SPF, DMARC et les sélecteurs DKIM, avec la ligne brute à côté de chaque constat et sa correction. Gratuit, sans compte — et le texte dit aussi ce que le DNS ne peut pas savoir.",
    },
    characters: {
      title: "Caractères invisibles — colpez un texte, voyez ce qu'il cache",
      description:
        "Espace de largeur nulle, liant, trait d'union conditionnel, BOM, marque de direction : l'outil nomme chaque caractère invisible d'un texte collé, dit ce qu'il casse, et le retire si vous le voulez. Tout se passe dans le navigateur.",
    },
    bureau: {
      title: "Le bureau — six agents, un receveur de fiches",
      description:
        "Architecture d'agent, recherche augmentée, codage assisté, agent en travail, mémoire, IA générative : six agents branchés sur le dépôt, et un receveur qui prend votre fiche — une idée, un prompt, un plan, du code — la découpe, calcule son empreinte et la lance. Chaque réponse dit quelle fonction a tourné et ce qui vient d'un modèle.",
    },
    travail: {
      title: "Le travail — un CV noté, de vraies offres, un dossier, un suivi",
      description:
        "Trois étapes gratuites, sans modèle : le CV se note sur 100 avec neuf critères affichés et cinq réécritures qui laissent les chiffres à remplir ; les offres se lisent dans six sources publiques (Arbeitnow, Remotive, Jobicy, Himalayas, Remote OK, We Work Remotely) avec leur lien vérifié ; le dossier se prépare — objet, lettre, pièces, bloqueurs — puis le suivi calcule les relances dues ; et c'est vous qui envoyez, la page ne stocke rien.",
    },
    crew: {
      title: "L'équipe — quatre agents, quatre visages, quatre fonctions réelles",
      description:
        "Idriss, Salma, Nadia et Yassine : quatre agents avec un visage et une fonction qui existe dans le dépôt. Donnez-leur un ordre — recherche et tri, prix du forfait, santé du site, catalogue des refus — et la bulle affiche le résultat réel, lisible en français, anglais ou arabe.",
    },
    board: {
      title: "Le tableau — la sortie d'une course, dessinée",
      description:
        "Une course de l'atelier rendue en tableau : la note de l'idée et son arc, les sept étapes, les missions et leurs outils réels, le reçu, la piste avec ses empreintes, les sources et leurs scores, et les échecs nommés. Calculée en direct, en mode plan — aucun outil lancé, aucun jeton dépensé.",
    },
    ladder: {
      title: "L'échelle — du modèle à l'ASI, avec les preuves et les refus",
      description:
        "Sept barreaux, de « un modèle qui répond » à « une intelligence qui se dépasse ». Pour chacun : ce qu'il demande, ce qui existe vraiment dans le dépôt avec le fichier à ouvrir, les chiffres recomptés, et ce qui manque. Les deux derniers sont nommés pour ce qu'ils sont : hors de portée, et une spéculation.",
    },
    scope: {
      title: "Le périmètre — ce qu'on fait, à moitié, et pas du tout",
      description:
        "Huit branches du métier et trente lignes : SEO, contenu, site, e-mail, publicité payante, réseaux sociaux, mesure, local. Pour chaque ligne, le côté de la frontière, la raison, et le prix de la liste quand c'est nous qui le faisons. Plus les six questions à poser à n'importe quel studio.",
    },
    sequence: {
      title: "La séquence e-mail — six étapes, douze messages, et ce qu'on refuse d'envoyer",
      description:
        "La carte des e-mails en six étapes : capture, confiance, offre, silence, après la commande, la suite. Choisissez un objectif et le chemin s'allume ; chaque e-mail donne son brief et son temps d'écriture, et les trois branches qu'on refuse (renvoi, fear factor, pixel) sont nommées avec leur raison.",
    },
    inside: {
      title: "Le studio, écran par écran — ce que fait chaque page, ce qu'elle coûte, où elle s'arrête",
      description:
        "Douze écrans expliqués avec leur capture : les offres et leurs prix, le montage vidéo, le chat et ses agents, le terminal, la voix, la vérification d'un trucage, les maths en vidéo, l'audit, la facturation.",
    },
  },
  en: {
    home: {
      title: "Zin — your site, your content and your audits, delivered in days",
      description:
        "A studio in Casablanca: a brochure site from 4,900 MAD in 7 days, thirty pieces of content a month, a security and SEO audit scored with the evidence. Price shown, delay stated, quote without an account.",
    },
    atelier: {
      title: "The atelier — research, pick, produce, read itself back",
      description:
        "A subject goes in, seven stages come out: keyless research, a scored and printed ranking, the chosen idea, missions that name real tools, production, design/verify/SEO audit, a markdown report. Planning is free; running is billed in tokens.",
    },
    convert: {
      title: "ZIN Convert — real image, PDF and Office conversion",
      description: "Convert PNG, JPG, WEBP, SVG, PDF, DOCX, XLSX, PPTX, DOC, XLS, PPT, TXT, Markdown, CSV and JSON from a closed list. The executed function and fidelity limits are shown; no AI model.",
    },
    system: {
      title: "Agentic system — real architecture and 14 execution checks",
      description: "One console for agents, routing, memory, tools, MCP, A2A, 768-d RAG, multi-tenant SOPs, MAD FinOps and SHA-256 receipts. Fourteen deterministic checks run without a model or private data.",
    },
    tier1: {
      title: "Tier 1 Governance & FinOps — Multi-tenant SOPs, Telegram HITL & SHA-256 receipts",
      description: "Interactive governance console for Darija/AR/FR multi-tenant SOP catalogs, 99/199/299 MAD FinOps quotas, constant-time HMAC Telegram callbacks, signed ACP/n8n dispatch, and cryptographic receipts.",
    },
    ceo: {
      title: "Zin CEO — one objective, five departments, 42 real tools",
      description: "BUILD, DESIGN, GROW, MAKE and RUN execute a closed subset of the real registry. Labelled LLM or keyword routing, checkpoints, human approval, functions and calls measured per run.",
    },
    guichet: {
      title: "The desk — ask the price, the answer is already on the site",
      description:
        "Ask the studio's desk: the starting price, the announced lead time, what is included and what is not, with the page that proves it. Sixteen topics, an amount that gets computed, and a plain refusal when the answer is not on the site.",
    },
    services: {
      title: "Services — audit, content, site, custom tool",
      description:
        "Nine offers with the starting price shown: security and SEO audit, thirty pieces of content a month, brochure site, custom tool, video pack, identity, training, e-mail campaign. Every offer links to the page of the studio that proves it.",
    },
    automation: {
      title: "Automation — seven layers between a demo and a system",
      description:
        "Trigger, actions, error branch, retry and idempotency key, alert and watchdog, trace and cost, human gate: the seven layers that make a workflow still run next year. A switch shows what the screenshot leaves out, three cases with what they really cost, and three things we will not build.",
    },
    diagnostic: {
      title: "The diagnostic — three agents read your site and write the fixes",
      description:
        "One address, three agents: the first reads the page the way a browser does (titles, images, videos, forms, weight), the second looks at what is left open (missing headers, mixed content, exposed files, dangerous links), the third writes the exact text that closes each gap. PDF report, 3D diagram, and a Python script you can run yourself.",
    },
    atlas: {
      title: "The atlas — the studio on one sheet: map, seven layers, dated numbers",
      description:
        "Three bands and nine nodes: what comes from your side, what is built on ours, what depends on a third party. Plus the seven layers of an automation, each with its drawing, five steps leading to the real pages, and four numbers with their date and their gate.",
    },
    guide: {
      title: "The quick guide — the reference sheet, on one page",
      description:
        "Five numbered blocks like a sheet pinned to the wall: how to get in (computer, phone), four ways to talk to the studio, the annotated interface, five modes with their tools, and what to do when something breaks. Every step leads to a page that exists.",
    },
    architecture: {
      title: "The architecture — seven layers, two rails, one agent loop",
      description:
        "The real stack, layer by layer: what comes in, access, orchestration, knowledge, models, tools and the human gate, data. Security on the left, observability on the right. Plus an agent's loop in seven beats, and the roadmap in three tones: live, next, refused.",
    },
    deliverability: {
      title: "Deliverability — MX, SPF, DMARC and DKIM read the way the receiving server reads them",
      description:
        "A domain goes in, four records come out: MX, SPF, DMARC and the DKIM selectors, with the raw row next to every finding and its fix. Free, no account — and the page also says what DNS cannot know.",
    },
    characters: {
      title: "Invisible characters — paste a text, see what it hides",
      description:
        "Zero-width space, joiners, soft hyphen, BOM, direction marks: the tool names every invisible character in a pasted text, says what it breaks, and removes it if you ask. Everything happens in the browser.",
    },
    bureau: {
      title: "The office — six agents, one fiche receiver",
      description:
        "Agent architecture, augmented research, assisted coding, an agent at work, memory, generative AI: six agents wired to the repo, and a receiver who takes your fiche — an idea, a prompt, a plan, code — cuts it, fingerprints it and runs it. Every answer says which function ran and what came from a model.",
    },
    travail: {
      title: "The work — a scored CV, real openings, an application file, a tracker",
      description:
        "Three free steps, no model: the CV is scored out of 100 on nine published criteria with five rewrites that leave every figure to be filled in; openings are read from six public sources (Arbeitnow, Remotive, Jobicy, Himalayas, Remote OK, We Work Remotely) with their link checked; the application file is prepared — subject, letter, attachments, blockers — then the tracker computes the follow-ups due; and you are the one who sends, the page stores nothing.",
    },
    crew: {
      title: "The team — four agents, four faces, four real functions",
      description:
        "Idriss, Salma, Nadia and Yassine: four agents with a face and a function that exists in the repository. Give them an order — research and ranking, pack price, site health, catalogue of refusals — and the bubble shows the real result, read aloud in French, English or Arabic.",
    },
    board: {
      title: "The board — a run's output, drawn",
      description:
        "An atelier run rendered as a board: the idea's score and its arc, the seven stages, the missions with their real tools, the receipt, the trail with its fingerprints, the sources and their scores, and the failures named. Computed live in plan mode — no tool launched, no token spent.",
    },
    ladder: {
      title: "The ladder — from a model to ASI, with the proofs and the refusals",
      description:
        "Seven rungs, from “a model that answers” to “an intelligence that outgrows itself”. For each: what it asks for, what really exists in the repository with the file to open, the recounted figures, and what is missing. The last two are named for what they are: out of reach, and a speculation.",
    },
    scope: {
      title: "The scope — what we do, half, and not at all",
      description:
        "Eight branches of the trade and thirty lines: SEO, content, site, e-mail, paid ads, social, measurement, local. For each line, which side of the border it falls on, the reason, and the price list's own figure when the work is ours. Plus the six questions to ask any studio.",
    },
    sequence: {
      title: "The e-mail sequence — six stages, twelve messages, and what we refuse to send",
      description:
        "The e-mail map in six stages: capture, trust, offer, silence, after the order, what comes next. Pick a goal and the path lights up; every e-mail carries its brief and its writing time, and the three branches we refuse (resend, fear factor, pixel) are named with their reason.",
    },
    inside: {
      title: "The studio, screen by screen — what each page does, what it costs, where it stops",
      description:
        "Twelve screens explained with their capture: the offers and their prices, video editing, the chat and its agents, the terminal, the voice, checking a fake, maths on video, the audit, billing.",
    },
  },
  ar: {
    home: {
      title: "Zin — موقعك ومحتواك وتدقيقاتك، تُسلَّم في أيام",
      description:
        "استوديو في الدار البيضاء: موقع تعريفي ابتداءً من 4.900 درهم في 7 أيام، ثلاثون قطعة محتوى شهرياً، تدقيق أمان وسيو مُقيَّم مع الدليل. السعر معلن، والمدة معلنة، وعرض السعر بلا حساب.",
    },
    atelier: {
      title: "الورشة — بحث، اختيار، إنتاج، ثم مراجعة ذاتية",
      description:
        "موضوع يدخل، وسبع مراحل تخرج: بحث بلا مفتاح، وترتيب محسوب وظاهر، والفكرة المختارة، ومهام تسمّي أدوات حقيقية، وإنتاج، وتدقيق تصميم/تحقق/SEO، وتقرير markdown. التخطيط مجاني؛ والتنفيذ يُدفع بالرموز.",
    },
    convert: {
      title: "ZIN Convert — تحويل حقيقي للصور وPDF وOffice",
      description: "حوّل PNG وJPG وWEBP وSVG وPDF وDOCX وXLSX وPPTX وDOC وXLS وPPT وTXT وMarkdown وCSV وJSON من قائمة مغلقة. تظهر الدالة المنفذة وحدود الدقة؛ دون نموذج ذكاء اصطناعي.",
    },
    system: {
      title: "النظام الوكيل — معمارية حقيقية و14 فحص تنفيذ",
      description: "وحدة تحكم مشتركة للوكلاء والتوجيه والذاكرة والأدوات وMCP وA2A واسترجاع 768-d وقواعد SOP وسقوف FinOps وإيصالات SHA-256. تعمل 14 فحصاً حتمياً بلا نموذج أو بيانات خاصة.",
    },
    tier1: {
      title: "حوكمة Tier 1 وFinOps — قواعد SOP متعددة العملاء وتلغرام وإيصالات SHA-256",
      description: "مختبر تفاعلي لقوائم أسعار SOP بالدارجة والعربية والفرنسية، سقوف باقات 99/199/299 درهماً، موافقة تلغرام الموقعة بـ HMAC، جسر ACP n8n وإيصالات التنفيذ المشفّرة.",
    },
    ceo: {
      title: "Zin CEO — هدف واحد وخمسة أقسام و42 أداة حقيقية",
      description: "تنفذ BUILD وDESIGN وGROW وMAKE وRUN مجموعة مغلقة من السجل الحقيقي. توجيه موسوم بنموذج أو كلمات مفتاحية، ونقاط حفظ وموافقة بشرية ودوال واستدعاءات مقاسة لكل تشغيل.",
    },
    guichet: {
      title: "الشبّاك — اسأل عن الثمن، الجواب موجود في الموقع",
      description:
        "اسأل شبّاك الاستوديو: سعر البدء، والمدة المعلنة، وما يدخل في العرض وما لا يدخل، مع الصفحة التي تُثبته. ستة عشر موضوعاً، ومبلغ يُحسب، ورفض واضح حين لا يكون الجواب في الموقع.",
    },
    services: {
      title: "الخدمات — تدقيق، محتوى، موقع، أداة حسب الحاجة",
      description:
        "تسعة عروض مع سعر البداية معلناً: تدقيق الأمان والسيو، ثلاثون قطعة محتوى شهرياً، موقع تعريفي، أداة حسب الحاجة، رزمة فيديو، هوية، تدريب، حملة بريدية. كل عرض يحيل إلى صفحة الاستوديو التي تُثبته.",
    },
    automation: {
      title: "الأتمتة — سبع طبقات بين عرض تجريبي ونظام",
      description:
        "مُشغّل، أفعال، فرع خطأ، إعادة محاولة ومفتاح عدم التكرار، تنبيه وحارس صمت، أثر وتكلفة، بوابة بشرية: الطبقات السبع التي تجعل سير العمل يعمل بعد سنة. زر يُظهر ما تتركه الصورة، وثلاث حالات بما تكلّفه فعلًا، وثلاثة أشياء لن نبنيها.",
    },
    diagnostic: {
      title: "التشخيص — ثلاثة وكلاء يقرأون موقعك ويكتبون الإصلاحات",
      description:
        "عنوان واحد، ثلاثة وكلاء: الأول يقرأ الصفحة كما يقرأها المتصفّح (العناوين والصور والفيديو والنماذج والحجم)، والثاني ينظر إلى ما بقي مفتوحًا (ترويسات ناقصة، محتوى مختلط، ملفات مكشوفة، روابط خطرة)، والثالث يكتب النصّ الدقيق الذي يغلق كل ثغرة. تقرير PDF، ومخطّط ثلاثي الأبعاد، وسكربت بايثون تشغّله عندك.",
    },
    atlas: {
      title: "الأطلس — الاستوديو في لوحة واحدة: خريطة وسبع طبقات وأرقام مؤرّخة",
      description:
        "ثلاثة أشرطة وتسع عُقد: ما يأتي من عندك، وما يُبنى عندنا، وما يعتمد على طرف ثالث. ومعها الطبقات السبع في الأتمتة، لكل واحدة رسمها، وخمس خطوات تقود إلى الصفحات الحقيقية، وأربعة أرقام بتاريخها وبوّابتها.",
    },
    guide: {
      title: "الدليل السريع — ورقة المرجع في صفحة واحدة",
      description:
        "خمسة أقسام مرقّمة كأنها ورقة معلّقة على الحائط: كيف تدخل (حاسوب أو هاتف)، وأربع طرق للتحدّث مع الاستوديو، والواجهة مشروحة، وخمسة أوضاع بأدواتها، وما تفعله حين يتعطّل شيء. كل خطوة تقود إلى صفحة موجودة.",
    },
    architecture: {
      title: "البنية — سبع طبقات، ومسارَان، وحلقة وكيل واحدة",
      description:
        "الحزمة الحقيقية طبقةً طبقة: ما يدخل، والوصول، والتنسيق، والمعرفة، والنماذج، والأدوات والبوابة البشرية، والبيانات. الأمان يسارًا والمراقبة يمينًا. ومعها حلقة الوكيل في سبع خطوات، وخريطة طريق بثلاثة ألوان: منشور، والتالي، ومرفوض.",
    },
    deliverability: {
      title: "التسليم — MX وSPF وDMARC وDKIM كما يقرأها الخادم المستقبِل",
      description:
        "يُدخَل نطاق، وتخرج أربعة سجلات: MX وSPF وDMARC ومحدِّدات DKIM، مع السطر الخام إلى جانب كل ملاحظة وإصلاحه. مجانًا، بلا حساب — والصفحة تقول أيضًا ما لا يعرفه الـDNS.",
    },
    characters: {
      title: "الحروف الخفية — الصق نصًّا وانظر ماذا يخفي",
      description:
        "مسافة بعرض صفر، ورابط، وشرطة لينة، وBOM، وعلامة اتجاه: الأداة تسمّي كل حرف خفي في نص ملصوق، وتقول ما يكسره، وتزيله إن أردت. كل شيء يحدث في المتصفح.",
    },
    bureau: {
      title: "المكتب — ستة وكلاء ومستقبل بطائق",
      description:
        "هندسة الوكيل، بحث معزّز، برمجة بمساعدة، وكيل في العمل، ذاكرة، ذكاء توليدي: ستة وكلاء موصولون بالمستودع، ومستقبل يأخذ بطاقتك — فكرة أو أمرًا أو خطة أو كودًا — يقطّعها، يحسب بصمتها، ويشغّلها. كل جواب يقول أي دالة عملت وما جاء من نموذج.",
    },
    travail: {
      title: "العمل — سيرة منقَّطة، عروض حقيقية، ملف ومتابعة",
      description:
        "ثلاث خطوات مجانية، بلا نموذج: السيرة تُنقَّط من 100 حسب تسعة معايير ظاهرة مع خمس صياغات تترك الأرقام لتملأها؛ والعروض تُقرأ من ستة مصادر عمومية مع التحقق من روابطها؛ والملف يُجهَّز — الموضوع والرسالة والمرفقات والعوائق — ثم تحسب المتابعة المستحقات؛ وأنت من يرسل، والصفحة لا تخزّن شيئًا.",
    },
    crew: {
      title: "الفريق — أربعة وكلاء، أربعة وجوه، أربع وظائف حقيقية",
      description:
        "إدريس، سلمى، نادية وياسين: أربعة وكلاء بوجه ووظيفة موجودة في المستودع. أعطهم أمرًا — البحث والترتيب، سعر العرض، صحة الموقع، كتالوج الرفض — وتُظهر الفقاعة النتيجة الحقيقية، مقروءة بالفرنسية أو الإنجليزية أو العربية.",
    },
    board: {
      title: "اللوحة — مُخرَج جولة، مرسومًا",
      description:
        "جولة من الورشة معروضة كلوحة: علامة الفكرة وقوسها، المراحل السبع، المهام بأدواتها الحقيقية، الإيصال، الأثر ببصماته، المصادر وعلاماتها، والإخفاقات المسمّاة. تُحسب مباشرة في وضع الخطة — بلا تشغيل أداة وبلا إنفاق رمز.",
    },
    ladder: {
      title: "السلّم — من النموذج إلى الذكاء الفائق، بالأدلة والرفض",
      description:
        "سبع درجات، من «نموذج يجيب» إلى «ذكاء يتجاوز نفسه». لكل درجة: ما تطلبه، وما يوجد فعلًا في المستودع مع الملف الذي يُفتح، والأرقام المُعاد عدّها، وما ينقص. والدرجتان الأخيرتان مسمّاتان بما هما: خارج المتناول، وتكهّن.",
    },
    scope: {
      title: "النطاق — ما نفعله، ونصفه، وما لا نفعله أبدًا",
      description:
        "ثمانية فروع من المهنة وسطرًا: السيو، المحتوى، الموقع، البريد، الإعلان المدفوع، الشبكات، القياس، المحلي. لكل سطر أي جانب من الحد يقع، والسبب، وسعر القائمة عندما يكون العمل عملنا. وستة أسئلة تُطرح على أي استوديو.",
    },
    sequence: {
      title: "التسلسل البريدي — ست مراحل، اثنا عشر بريدًا، وما نرفض إرساله",
      description:
        "خريطة الرسائل في ست مراحل: الالتقاط، الثقة، العرض، الصمت، بعد الطلب، ما بعد ذلك. اختر هدفًا فيضيء المسار؛ كل بريد يعطي موجزه ووقت كتابته، والثلاثة التي نرفضها (إعادة الإرسال، عامل الخوف، البكسل) مسمّاة مع سببها.",
    },
    inside: {
      title: "الاستوديو، شاشة بشاشة — ما تفعله كل صفحة، وبكم، وأين تتوقف",
      description:
        "اثنتا عشرة شاشة مشروحة مع صورتها: العروض وأسعارها، مونتاج الفيديو، المحادثة ووكلاؤها، الطرفية، الصوت، التحقق من تزييف، الرياضيات في فيديو، التدقيق، الفوترة.",
    },
  },
};
