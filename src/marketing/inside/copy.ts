import type { Lang } from "@/i18n/lang";
import type { FamilyId } from "./data";

/* /inside in three languages.
 *
 * The tour is the page a client reads before deciding, so a client who reads English should not
 * get a French tour under an English bar. Every sentence of it is here, chosen on the server from
 * the cookie; the pictures, the links and the prices stay where they were (ROOMS in data.ts).
 */

type Room = { name: string; lead: string; points: string[]; limit: string; cta: string; cost: string };

export type InsideCopy = {
  kicker: string;
  title: string;
  lead: string;
  note: string;
  screens: (n: number) => string;
  limitLabel: string;
  blank: string;
  blankNote: string;
  families: Record<FamilyId, { label: string; note: string }>;
  rules: { title: string; text: string }[];
  end: { title: string; items: string[]; cta: string; all: string };
  rooms: Record<string, Room>;
};

const fr: InsideCopy = {
  kicker: "la visite · écran par écran",
  title: "Le studio, expliqué une page à la fois.",
  lead:
    "Vous avez vu le prix et la promesse. Voici les écrans : ce que chacun fait, ce qu'il coûte, et la ligne où il s'arrête. Douze captures du site en marche — pas des maquettes, pas des images générées.",
  note: "Les douze fiches sont écrites en français, en anglais et en arabe : la page suit le sélecteur qui est dans la barre.",
  screens: (n) => `${n} écran${n > 1 ? "s" : ""}`,
  limitLabel: "La limite :",
  blank: "/directory",
  blankNote: "une liste, pas une capture",
  families: {
    vendre: { label: "Vendre", note: "ce qu'on vend, et ce que ça coûte" },
    creer: { label: "Créer", note: "le travail lui-même : vidéo, code, images, agents" },
    parler: { label: "Parler", note: "la conversation et la voix" },
    verifier: { label: "Vérifier", note: "un trucage, une faille — avec la preuve" },
    comprendre: { label: "Comprendre", note: "les maths en vidéo, et l'index du studio" },
  },
  rules: [
    {
      title: "Le prix est sur la page",
      text: "Aucune offre ne dit « nous consulter » : le prix de départ, le délai et ce qui est inclus sont écrits. Si un livrable a besoin d'une donnée qu'on n'a pas, il y a [number needed] dans le texte — c'est vous qui la donnez.",
    },
    {
      title: "Rien n'est envoyé sans le dire",
      text: "Le montage, la vérification, les maths et les tests tournent dans votre navigateur : ni la vidéo, ni la photo, ni la voix ne partent. Les outils qui appellent un modèle l'écrivent avant, avec le prix.",
    },
    {
      title: "Ce qui ne marche pas est écrit aussi",
      text: "La page /verify imprime ses deux échecs. La page /montage dit qu'elle n'a pas de GPU. La page /math dit qu'elle n'est pas Manim. Une page qui ne connaît pas ses limites n'a pas été testée.",
    },
  ],
  end: {
    title: "Et ce que la visite ne montre pas",
    items: [
      "La barre, cette page et la page d'accueil existent en français, en anglais et en arabe — le sélecteur est dans la barre, et le choix est retenu. Le contenu interne des outils — les libellés d'un éditeur, l'aide d'un formulaire — reste en français, et c'est écrit ici plutôt que découvert.",
      "Les captures viennent de cette version. Elles sont prises sur le site en marche ; si un écran change, la capture change à la prochaine passe, pas le contraire.",
      "Le reste du site est dans /directory. Quatre-vingt pages, groupées par ce qu'on veut faire — c'est l'index, celle-ci est la visite guidée.",
    ],
    cta: "Demander un devis",
    all: "Toutes les pages",
  },
  rooms: {
    services: {
      name: "Offres & prix",
      lead: "Neuf offres, le prix de départ affiché sur chacune, la date de livraison, et un formulaire qui répond sans compte.",
      points: [
        "Chaque offre dit ce qui est dedans, ce qui n'y est pas, et en combien de jours elle arrive.",
        "La demande ne demande ni carte ni inscription : un nom, un moyen de répondre, et une référence.",
        "Les prix sortent de la base : quand ils changent dans /admin, la page change.",
      ],
      limit: "Le devis exact se confirme en quinze minutes d'appel — la page annonce un prix de départ, pas un prix ferme sur un périmètre inconnu.",
      cta: "Voir les neuf offres",
      cost: "gratuit · le devis aussi",
    },
    montage: {
      name: "Montage vidéo",
      lead: "L'éditeur qui coupe, sous-titre et exporte un vrai MP4 — sur votre appareil, sans envoi.",
      points: [
        "Le fichier ne quitte pas l'onglet : la découpe et l'encodage se font dans le navigateur (FFmpeg en WebAssembly).",
        "Les sous-titres se génèrent depuis la transcription, et se corrigent à la main ligne par ligne.",
        "L'export dit sa taille, sa durée et son format avant de le lancer.",
      ],
      limit: "Pas de GPU sur ce serveur : un long montage en 4K est limité par votre machine, et l'export peut être lent — c'est écrit avant de presser le bouton.",
      cta: "Ouvrir l'éditeur",
      cost: "gratuit · moteur de 32 Mo la première fois",
    },
    chat: {
      name: "Chat & agents",
      lead: "Une conversation, un agent qui exécute avec ses outils, et une équipe qui se répartit le travail.",
      points: [
        "Chaque réponse affiche le modèle qui a répondu, sa latence et ce qu'elle a coûté.",
        "L'agent ne dit pas seulement ce qu'il a répondu : il montre ce qu'il a fait.",
        "L'équipe s'arrête et demande votre accord avant de dépenser.",
      ],
      limit: "Les modèles sont gratuits et parfois en file d'attente ; quand un fournisseur tombe, le routeur passe au suivant et le dit.",
      cta: "Parler",
      cost: "gratuit dans la limite quotidienne",
    },
    terminal: {
      name: "Terminal",
      lead: "Une ligne qui comprend une phrase : un devis, une note, un parcours — rendus vérifiables.",
      points: [
        "« devis site 5 pages » sort un devis avec la TVA, sans formulaire.",
        "« audit votre-site.ma » note le site et montre les en-têtes réellement reçus.",
        "Les commandes gratuites marchent sans compte.",
      ],
      limit: "Les commandes qui touchent un dossier demandent la session — la ligne vous le dit au lieu d'échouer en silence.",
      cta: "Ouvrir le terminal",
      cost: "gratuit pour les commandes de démonstration",
    },
    voice: {
      name: "Voix",
      lead: "Des voix écoutables une par une, une transcription qui reste sur place, et un atelier pour façonner un timbre.",
      points: [
        "Chaque voix s'écoute avant d'être choisie, avec sa langue, son genre et son prix à côté.",
        "La transcription se fait sur le fichier que vous donnez, sans le garder.",
        "L'atelier change la vitesse, la hauteur et l'âge sans changer le texte.",
      ],
      limit: "La synthèse dépend d'une clé tierce : sans crédits, les voix payantes répondent 402 et la page le dit.",
      cta: "Écouter les voix",
      cost: "écoute gratuite · la génération coûte des jetons",
    },
    studio: {
      name: "Studio d'images",
      lead: "Des images générées avec le modèle, le prix et le temps affichés avant de lancer.",
      points: [
        "Chaque génération affiche son modèle, son prix et son temps avant de lancer.",
        "Les images produites restent dans votre bibliothèque, téléchargeables en un clic.",
        "Le mode « site depuis une capture » rend du HTML qu'on peut ouvrir et modifier.",
      ],
      limit: "Les modèles d'image gratuits sont lents et parfois en file d'attente ; c'est écrit avant de lancer.",
      cta: "Ouvrir le studio",
      cost: "essai gratuit · en jetons ensuite, prix affiché avant l'appel",
    },
    agents: {
      name: "Agent team",
      lead: "Deux moteurs à nous : une équipe de huit nœuds qui attend votre accord, et une boucle qui se note et réécrit ses prompts.",
      points: [
        "Chaque nœud est enregistré : un run interrompu reprend là où il s'est arrêté.",
        "La boucle note quinze workers sur une grille fixe, et le registre annule ce qui fait moins bien.",
        "Le dry run fait tourner toute la mécanique sans dépenser un jeton.",
      ],
      limit: "Un graphe qui s'arrête pour demander votre accord n'est pas un graphe autonome : c'est un choix, et il est écrit sur la page.",
      cta: "Voir l'équipe",
      cost: "gratuit · aucune limite",
    },
    verify: {
      name: "Vérifier un trucage",
      lead: "Une photo, une vidéo ou une voix : les traces mesurées dans votre navigateur, avec ce que chaque mesure vaut.",
      points: [
        "Rien n'est envoyé : le fichier reste dans l'onglet, et l'audit le prouve.",
        "Neuf mesures sur la voix, sept sur l'image, chacune avec sa lecture et son pliège.",
        "Deux échecs connus sont imprimés sur la page, pas cachés.",
      ],
      limit: "Ce n'est pas une preuve : un score ne blanchit personne, un score haut ne condamne personne.",
      cta: "Vérifier un fichier",
      cost: "gratuit · encodage local",
    },
    math: {
      name: "Maths en vidéo",
      lead: "Série de Fourier, tangente, cube 3D, Riemann : dessinés ici, réglables, et exportés en MP4.",
      points: [
        "Les cinq figures se règlent au curseur et se voient tout de suite.",
        "L'export passe par le même encodeur que le montage.",
        "La page dit ce qu'elle n'est pas : pas Manim, pas un moteur Python.",
      ],
      limit: "Pas de GPU : une scène très lourde sera lente, et le compteur d'images le montre.",
      cta: "Ouvrir les maths",
      cost: "gratuit · aucune limite",
    },
    security: {
      name: "Audit sécurité & SEO",
      lead: "Une adresse, et le site est regardé comme un attaquant le regarderait — puis noté, avec la preuve.",
      points: [
        "Chaque constat porte sa preuve : la requête, la réponse, la ligne qui cloche.",
        "Le SEO est noté sur 20, avec les recherches que les gens tapent vraiment.",
        "Les correctifs sortent classés par gravité.",
      ],
      limit: "C'est un audit externe : il ne lit pas votre serveur, seulement ce que le monde voit.",
      cta: "Lancer un audit",
      cost: "gratuit · le rapport signé est l'offre Audit",
    },
    billing: {
      name: "Jetons & plans",
      lead: "Le solde, ce que coûte chaque outil, l'historique — et des packs en dirhams, sans surprise à la fin du mois.",
      points: [
        "Le prix de chaque outil est visible avant de lancer : pas de facture surprise.",
        "Les packs sont affichés en dirhams, TVA incluse, et le crédit n'expire pas.",
        "L'historique dit ce qui a été consommé, par outil et par jour.",
      ],
      limit: "Le paiement se règle hors ligne : virement ou espèces, et le crédit est posé à la main.",
      cta: "Voir mon solde",
      cost: "gratuit · les prix des offres sont sur la page services",
    },
    directory: {
      name: "Toutes les pages",
      lead: "Quatre-vingt pages, groupées par ce qu'on veut faire — l'index du studio, cherchable.",
      points: [
        "Le même index que le menu et ⌘K : une page qui n'y est pas n'est pas finie.",
        "Chaque ligne dit à quoi sert la page, pas seulement son nom.",
        "Rien de vous dedans : la liste est publique.",
      ],
      limit: "C'est un index, pas une visite : pour comprendre ce que fait un écran, c'est /inside.",
      cta: "Ouvrir l'index",
      cost: "gratuit",
    },
  },
};

const en: InsideCopy = {
  ...fr,
  kicker: "the tour · screen by screen",
  title: "The studio, explained one page at a time.",
  lead:
    "You have seen the price and the promise. Here are the screens: what each one does, what it costs, and the line where it stops. Twelve captures of the running site — not mock-ups, not generated pictures.",
  note: "The twelve cards are written in French, English and Arabic: the page follows the switch in the bar.",
  screens: (n) => `${n} screen${n > 1 ? "s" : ""}`,
  limitLabel: "The limit:",
  blankNote: "a list, not a capture",
  families: {
    vendre: { label: "Sell", note: "what we sell, and what it costs" },
    creer: { label: "Make", note: "the work itself: video, code, images, agents" },
    parler: { label: "Talk", note: "the conversation and the voice" },
    verifier: { label: "Check", note: "a fake, a hole — with the evidence" },
    comprendre: { label: "Understand", note: "maths on video, and the studio's index" },
  },
  rules: [
    {
      title: "The price is on the page",
      text: "No offer says “contact us”: the starting price, the delay and what is included are written. If a deliverable needs a figure we do not have, there is [number needed] in the text — you supply it.",
    },
    {
      title: "Nothing leaves without saying so",
      text: "Editing, verification, maths and tests run in your browser: neither the video, nor the photo, nor the voice leaves. Tools that call a model say so first, with the price.",
    },
    {
      title: "What does not work is written too",
      text: "/verify prints its two failures. /montage says it has no GPU. /math says it is not Manim. A page that does not know its limits has not been tested.",
    },
  ],
  end: {
    title: "And what the tour does not show",
    items: [
      "The bar, this page and the home page exist in French, English and Arabic — the switch is in the bar and the choice is remembered. The tools' own copy — an editor's labels, a form's help — stays French, and it is written here rather than discovered.",
      "The captures come from this build. They are taken on the running site; if a screen changes, the capture changes on the next pass.",
      "The rest of the site is in /directory. Eighty pages, grouped by what you want to do — that is the index, this is the guided tour.",
    ],
    cta: "Get a quote",
    all: "Every page",
  },
  rooms: {
    services: { name: "Offers & prices", lead: "Nine offers, a starting price on each, the delivery date, and a form that answers without an account.", points: ["Every offer says what is in, what is out, and how many days it takes.", "The request asks for no card and no sign-up: a name, a way to answer, and a reference.", "The prices come from the database: when they change in /admin, the page changes."], limit: "The exact quote is confirmed in a fifteen-minute call — the page announces a starting price, not a firm price on an unknown scope.", cta: "See the nine offers", cost: "free · the quote too" },
    montage: { name: "Video editing", lead: "The editor that cuts, subtitles and exports a real MP4 — on your device, with nothing uploaded.", points: ["The file never leaves the tab: cutting and encoding happen in the browser (FFmpeg in WebAssembly).", "Subtitles are generated from the transcript and fixed by hand, line by line.", "The export states its size, duration and format before it starts."], limit: "No GPU on this server: a long 4K edit is limited by your machine and the export can be slow — said before you press the button.", cta: "Open the editor", cost: "free · a 32 MB engine the first time" },
    chat: { name: "Chat & agents", lead: "A conversation, an agent that runs with its tools, and a team that shares the work.", points: ["Every reply shows the model that answered, its latency and what it cost.", "The agent shows not only what it answered, but what it did.", "The team stops and asks for your approval before spending."], limit: "The models are free and sometimes queued; when a provider falls over the router moves to the next one and says so.", cta: "Talk", cost: "free within the daily limit" },
    terminal: { name: "Terminal", lead: "One line that understands a sentence: a quote, a score, a path — rendered verifiably.", points: ["“devis site 5 pages” prints a quote with VAT, no form.", "“audit your-site.ma” scores the site and shows the headers really received.", "The free commands work without an account."], limit: "Commands that touch an account need the session — the line says so instead of failing silently.", cta: "Open the terminal", cost: "free for the demo commands" },
    voice: { name: "Voice", lead: "Voices you can hear one by one, a transcript that stays put, and a workshop to shape a timbre.", points: ["Every voice is heard before it is chosen, with its language, gender and price beside it.", "Transcription works on the file you give, without keeping it.", "The workshop changes speed, pitch and age without changing the words."], limit: "Synthesis depends on a third-party key: with no credit the paid voices answer 402 and the page says so.", cta: "Hear the voices", cost: "listening is free · generation costs tokens" },
    studio: { name: "Image studio", lead: "Images generated with the model, its price and time shown before it starts.", points: ["Every generation shows its model, price and time before launching.", "The images stay in your library, one click to download.", "“Site from a screenshot” returns HTML you can open and edit."], limit: "The free image models are slow and sometimes queued; that is written before you launch.", cta: "Open the studio", cost: "free to try · tokens after, price shown before the call" },
    agents: { name: "Agent team", lead: "Two runtimes of our own: an eight-node team that waits for your approval, and a loop that grades itself and rewrites its prompts.", points: ["Every node is checkpointed: an interrupted run resumes where it stopped.", "The loop grades fifteen workers against a fixed rubric, and the registry rolls back what performs worse.", "Dry run exercises the whole machinery without spending a token."], limit: "A graph that stops to ask your approval is not an autonomous graph: that is a choice, and it is written on the page.", cta: "See the team", cost: "free · no limit" },
    verify: { name: "Check a fake", lead: "A photo, a video or a voice: the traces measured in your browser, with what each measure is worth.", points: ["Nothing is uploaded: the file stays in the tab, and the audit proves it.", "Nine measures on voice, seven on image, each with its reading and its catch.", "Two known failures are printed on the page, not hidden."], limit: "It is not proof: a score clears nobody, a high score condemns nobody.", cta: "Check a file", cost: "free · local encoding" },
    math: { name: "Maths on video", lead: "Fourier series, tangent, 3D cube, Riemann: drawn here, adjustable, exported as MP4.", points: ["The five figures are adjusted with a slider and seen immediately.", "The export goes through the same encoder as the editor.", "The page says what it is not: not Manim, not a Python engine."], limit: "No GPU: a very heavy scene will be slow, and the frame counter shows it.", cta: "Open the maths", cost: "free · no limit" },
    security: { name: "Security & SEO audit", lead: "One address, and the site is looked at the way an attacker would — then scored, with the evidence.", points: ["Every finding carries its evidence: the request, the answer, the line that is wrong.", "SEO is scored out of 20, with the searches people really type.", "The fixes come ranked by severity."], limit: "It is an external audit: it does not read your server, only what the world sees.", cta: "Run an audit", cost: "free · the signed report is the Audit offer" },
    billing: { name: "Tokens & plans", lead: "The balance, what each tool costs, the history — and packs in dirhams, with no surprise at the end of the month.", points: ["Every tool's price is visible before launch: no surprise invoice.", "The packs are shown in dirhams, VAT included, and the credit never expires.", "The history says what was spent, by tool and by day."], limit: "Payment settles offline: transfer or cash, and the credit is posted by hand.", cta: "See my balance", cost: "free · the offers' prices are on the services page" },
    directory: { name: "Every page", lead: "Eighty pages, grouped by what you want to do — the studio's index, searchable.", points: ["The same index as the menu and ⌘K: a page that is not in it is not finished.", "Every line says what the page is for, not just its name.", "Nothing of yours in it: the list is public."], limit: "It is an index, not a tour: to understand what a screen does, that is /inside.", cta: "Open the index", cost: "free" },
  },
};

const ar: InsideCopy = {
  ...en,
  kicker: "الجولة · شاشة بشاشة",
  title: "الاستوديو، مشروحاً صفحة بصفحة.",
  lead:
    "رأيتَ السعر والوعد. هذه هي الشاشات: ما تفعله كل واحدة، وبكم، والخط الذي تتوقف عنده. اثنتا عشرة صورة من الموقع وهو يعمل — لا تصاميم ولا صور مولَّدة.",
  note: "البطاقات الاثنتا عشرة مكتوبة بالفرنسية والإنجليزية والعربية: الصفحة تتبع المحدِّد الذي في الشريط.",
  screens: (n) => `${n} شاشة`,
  limitLabel: "الحد:",
  blankNote: "قائمة، لا صورة",
  families: {
    vendre: { label: "نبيع", note: "ما نبيعه، وبكم" },
    creer: { label: "نُنجز", note: "العمل نفسه: فيديو، كود، صور، وكلاء" },
    parler: { label: "نتكلّم", note: "المحادثة والصوت" },
    verifier: { label: "نتحقّق", note: "تزييف أو ثغرة — مع الدليل" },
    comprendre: { label: "نفهم", note: "الرياضيات في فيديو، وفهرس الاستوديو" },
  },
  rules: [
    {
      title: "السعر على الصفحة",
      text: "لا عرض يقول «اتصل بنا»: سعر البداية والمدة وما يدخل فيه مكتوبة. وإذا احتاج التسليم رقماً لا نملكه، يوجد [number needed] في النص — أنت من يوفره.",
    },
    {
      title: "لا شيء يخرج دون أن نقول",
      text: "المونتاج والتحقق والرياضيات والاختبارات تعمل في متصفحك: لا الفيديو ولا الصورة ولا الصوت يخرج. والأدوات التي تستدعي نموذجاً تقول ذلك قبل، مع السعر.",
    },
    {
      title: "وما لا يعمل مكتوب أيضاً",
      text: "صفحة /verify تطبع فشليها. صفحة /montage تقول إنه لا يملك GPU. صفحة /math تقول إنها ليست Manim. صفحة لا تعرف حدودها لم تُختبر.",
    },
  ],
  end: {
    title: "وما لا تُظهره الجولة",
    items: [
      "الشريط وهذه الصفحة والصفحة الأولى موجودة بالفرنسية والإنجليزية والعربية — المحدِّد في الشريط، والاختيار محفوظ. أما نص الأدوات نفسه — عناوين محرر، مساعدة استمارة — فيبقى بالفرنسية، وهو مكتوب هنا لا مكتشَف.",
      "الصور من هذه النسخة. مأخوذة من الموقع وهو يعمل؛ وإن تغيّرت شاشة تتغيّر الصورة في الجولة القادمة.",
      "باقي الموقع في /directory. ثمانون صفحة، مجموعاتٍ بحسب ما تريد فعله — ذلك هو الفهرس، وهذه هي الجولة.",
    ],
    cta: "اطلب عرض سعر",
    all: "كل الصفحات",
  },
  rooms: {
    services: { name: "العروض والأسعار", lead: "تسعة عروض، سعر بداية على كل واحد، تاريخ التسليم، واستمارة تجيب بلا حساب.", points: ["كل عرض يقول ما فيه، وما ليس فيه، وفي كم يوم يصل.", "الطلب لا يحتاج بطاقة ولا تسجيلاً: اسم، ووسيلة للجواب، ومرجع.", "الأسعار من قاعدة البيانات: حين تتغيّر في /admin تتغيّر الصفحة."], limit: "السعر الدقيق يُؤكَّد في مكالمة من خمس عشرة دقيقة — الصفحة تعلن سعر بداية، لا سعراً نهائياً لنطاق مجهول.", cta: "شاهد العروض التسعة", cost: "مجاني · والعرض كذلك" },
    montage: { name: "مونتاج الفيديو", lead: "المحرر الذي يقطع ويترجم ويصدّر MP4 حقيقياً — على جهازك، دون إرسال.", points: ["الملف لا يغادر التبويب: القطع والترميز في المتصفح (FFmpeg في WebAssembly).", "الترجمة تُولَّد من النص وتُصحَّح يدوياً سطراً بسطر.", "التصدير يعلن حجمه ومدته وصيغته قبل أن يبدأ."], limit: "لا GPU على هذا الخادم: مونتاج طويل بـ4K محدود بجهازك، والتصدير قد يكون بطيئاً — مكتوب قبل الضغط على الزر.", cta: "افتح المحرر", cost: "مجاني · محرّك 32 ميغا أول مرة" },
    chat: { name: "المحادثة والوكلاء", lead: "محادثة، ووكيل ينفّذ بأدواته، وفريق يتقاسم العمل.", points: ["كل جواب يُظهر النموذج الذي أجاب، وزمنه، وبكم كلّف.", "الوكيل لا يقول ما أجاب فقط، بل يُظهر ما فعل.", "الفريق يتوقف ويطلب موافقتك قبل أن ينفق."], limit: "النماذج مجانية وأحياناً في الانتظار؛ وإن سقط مزوّد انتقل الموجِّه إلى التالي وقال ذلك.", cta: "تكلّم", cost: "مجاني في الحد اليومي" },
    terminal: { name: "الطرفية", lead: "سطر واحد يفهم جملة: عرض سعر، درجة، مسار — قابلة للتحقق.", points: ["«devis site 5 pages» يطبع عرض سعر مع الضريبة، بلا استمارة.", "«audit your-site.ma» يقيّم الموقع ويُظهر الترويسات المستلمة فعلاً.", "الأوامر المجانية تعمل بلا حساب."], limit: "الأوامر التي تمسّ حساباً تطلب الجلسة — والسطر يقولها بدل أن يفشل بصمت.", cta: "افتح الطرفية", cost: "مجاني لأوامر العرض" },
    voice: { name: "الصوت", lead: "أصوات تُسمع واحداً واحداً، وتفريغ يبقى في مكانه، وورشة لتشكيل الجرس.", points: ["كل صوت يُسمع قبل اختياره، ولغته وجنسه وسعره بجانبه.", "التفريغ يتم على الملف الذي تعطيه، دون الاحتفاظ به.", "الورشة تغيّر السرعة والحدّة والعمر دون تغيير الكلمات."], limit: "التركيب يعتمد على مفتاح طرف ثالث: بلا رصيد تجيب الأصوات المدفوعة 402 والصفحة تقولها.", cta: "اسمع الأصوات", cost: "الاستماع مجاني · التوليد بجتون" },
    studio: { name: "استوديو الصور", lead: "صور مولَّدة بالنموذج، وسعره وزمنه معلنان قبل التشغيل.", points: ["كل توليد يُظهر نموذجه وسعره وزمنه قبل الإطلاق.", "الصور تبقى في مكتبتك، وتُنزَّل بنقرة.", "«موقع من صورة شاشة» يعيد HTML يمكن فتحه وتعديله."], limit: "نماذج الصور المجانية بطيئة وأحياناً في الانتظار؛ مكتوب قبل الإطلاق.", cta: "افتح الاستوديو", cost: "تجربة مجانية · ثم بجتون، السعر قبل الاستدعاء" },
    agents: { name: "فريق الوكلاء", lead: "محرّكان من كودنا: فريق بثماني عُقد ينتظر موافقتك، وحلقة تُقيّم نفسها وتُعيد كتابة توجيهاتها.", points: ["كل عقدة محفوظة: تشغيل انقطع يُستأنف من حيث توقف.", "الحلقة تُقيّم خمسة عشر عاملاً على شبكة ثابتة، والسجل يُلغي ما يقدّم أداءً أسوأ.", "التشغيل الجاف يُحرّك الآلة كلها دون إنفاق جتون."], limit: "رسم يتوقف ليطلب موافقتك ليس رسماً مستقلاً: هذا اختيار، ومكتوب على الصفحة.", cta: "شاهد الفريق", cost: "مجاني · بلا حد" },
    verify: { name: "التحقق من تزييف", lead: "صورة أو فيديو أو صوت: الآثار مقيسة في متصفحك، مع قيمة كل قياس.", points: ["لا شيء يُرسَل: الملف يبقى في التبويب، والتدقيق يُثبت ذلك.", "تسعة قياسات على الصوت وسبعة على الصورة، لكل واحد قراءته ومَزلَقه.", "فشلان معروفان مطبوعان على الصفحة، لا مخفيان."], limit: "ليست دليلاً: درجة لا تُبرِّئ أحداً، ودرجة عالية لا تُدين أحداً.", cta: "تحقّق من ملف", cost: "مجاني · ترميز محلي" },
    math: { name: "الرياضيات في فيديو", lead: "متسلسلة فورييه، المماس، مكعب 3D، ريمان: مرسومة هنا، قابلة للتعديل، ومصدَّرة MP4.", points: ["الأشكال الخمسة تُعدَّل بالمنزلق وتُرى فوراً.", "التصدير يمرّ بنفس المُرمِّز الذي يستعمله المونتاج.", "الصفحة تقول ما ليست: ليست Manim، وليست محرّك بايثون."], limit: "لا GPU: مشهد ثقيل جداً سيكون بطيئاً، وعدّاد الإطارات يُظهره.", cta: "افتح الرياضيات", cost: "مجاني · بلا حد" },
    security: { name: "تدقيق الأمان والسيو", lead: "عنوان واحد، ويُنظر إلى الموقع كما ينظر إليه مهاجم — ثم يُقيَّم، مع الدليل.", points: ["كل ملاحظة تحمل دليلها: الطلب، الجواب، السطر الذي فيه الخطأ.", "السيو مُقيَّم من 20، مع البحثات التي يكتبها الناس فعلاً.", "الإصلاحات مرتَّبة حسب الخطورة."], limit: "هذا تدقيق خارجي: لا يقرأ خادمك، بل ما يراه العالم.", cta: "شغّل تدقيقاً", cost: "مجاني · التقرير الموقَّع هو عرض التدقيق" },
    billing: { name: "الجتون والخطط", lead: "الرصيد، وكم يكلّف كل أداة، والسجل — ورزم بالدرهم، بلا مفاجأة آخر الشهر.", points: ["سعر كل أداة ظاهر قبل الإطلاق: لا فاتورة مفاجئة.", "الرزم معروضة بالدرهم، مع الضريبة، والرصيد لا ينتهي.", "السجل يقول ما استُهلك، بالأداة واليوم."], limit: "الدفع يتم خارجه: تحويل أو نقداً، والرصيد يُضاف يدوياً.", cta: "شاهد رصيدي", cost: "مجاني · أسعار العروض في صفحة الخدمات" },
    directory: { name: "كل الصفحات", lead: "ثمانون صفحة، مجموعاتٍ بحسب ما تريد فعله — فهرس الاستوديو، قابل للبحث.", points: ["نفس الفهرس الذي في القائمة و⌘K: صفحة ليست فيه ليست منتهية.", "كل سطر يقول لأي شيء تصلح الصفحة، لا اسمها فقط.", "لا شيء منك فيه: القائمة عمومية."], limit: "هذا فهرس لا جولة: لفهم ما تفعله شاشة، تلك هي /inside.", cta: "افتح الفهرس", cost: "مجاني" },
  },
};

export const INSIDE: Record<Lang, InsideCopy> = { fr, en, ar };
