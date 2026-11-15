import type { Lang } from "@/i18n/lang";

export type PackRow = {
  label: string;
  starter: string;
  business: string;
  premium: string;
};

export type LeadCatcherCopy = {
  eyebrow: string;
  title: string;
  titleAccent: string;
  lead: string;
  heroCta: string;
  heroGhost: string;
  badges: string[];
  stats: { value: string; label: string }[];
  quickNote: string;

  cardsTitle: string;
  cardsLead: string;

  whoTitle: string;
  whoLead: string;
  who: { title: string; text: string; cannot: string }[];

  howTitle: string;
  howLead: string;
  howSteps: { n: string; title: string; text: string }[];

  packsTitle: string;
  packsLead: string;
  setupLabel: string;
  monthlyLabel: string;
  perMonth: string;
  once: string;
  popular: string;
  choose: string;
  pilot: string;
  guarantee: string;
  anchoring: string;

  compareTitle: string;
  rows: PackRow[];
  addonsTitle: string;
  addons: { name: string; price: string; note: string }[];
  roiTitle: string;
  roiLines: string[];

  promptTitle: string;
  promptLead: string;
  promptWhere: string;
  promptHow: string;
  promptCopy: string;
  promptCopied: string;
  promptFill: string;
  jsonNote: string;

  workflowTitle: string;
  workflowLead: string;

  messagesTitle: string;
  messagesLead: string;
  waTitle: string;
  emailTitle: string;
  followTitle: string;
  wa: string;
  emailSubject: string;
  emailBody: string;
  follows: string[];

  installTitle: string;
  installLead: string;
  installSteps: { title: string; text: string; code?: string }[];
  securityTitle: string;
  security: string[];
  needsTitle: string;
  needs: string[];

  demoTitle: string;
  demoLead: string;
  demoPlaceholder: string;
  demoSend: string;
  demoReset: string;
  demoHint: string;
  demoEmpty: string;
  demoAction: Record<string, string>;
  demoScore: Record<string, string>;

  faqTitle: string;
  faq: { q: string; a: string }[];
  closeTitle: string;
  closeLead: string;
  closeCta: string;
};

export const LEAD_CATCHER_COPY: Record<Lang, LeadCatcherCopy> = {
  fr: {
    eyebrow: "Nouveau · Agent n° 07 — GROW",
    title: "Lead Catcher",
    titleAccent: "+ Auto Booking",
    lead: "Chaque message reçoit une réponse en moins de 60 secondes — WhatsApp, Instagram, site ou formulaire — qualifie la demande, donne un score chaud / tiède / froid et pose le RDV dans l'agenda. L'équipe n'est alertée que quand ça vaut le coup.",
    heroCta: "Tester l'agent en direct",
    heroGhost: "Voir le prompt complet",
    badges: ["Réponse < 60s · 24/7", "Score chaud/tiède/froid", "Booking auto Cal / Google", "Rappels 24h + 2h", "3 relances max", "Alerte Telegram/Slack si chaud"],
    stats: [
      { value: "< 60s", label: "réponse" },
      { value: "24/7", label: "sans pause" },
      { value: "3 packs", label: "du site au tout-canal" },
      { value: "JSON", label: "→ n8n Switch sur action" },
    ],
    quickNote: "Tout prix affiché vient du pack choisi. Aucun lead inventé, aucun prix deviné : hors base → ESCALADE.",

    cardsTitle: "Ce que fait l'agent, en 10 secondes",
    cardsLead: "Il ne discute pas — il qualifie et réserve.",

    whoTitle: "Pour qui",
    whoLead: "Quand un message sans réponse veut dire un client qui part ailleurs.",
    who: [
      { title: "Cliniques, salons, garages, agences, cabinets", note: "dummy" } as unknown as LeadCatcherCopy["who"][number],
      { title: "Cliniques & cabinets", text: "Implants, ortho, consult : chaque lead pose la même question. L'agent répond, trie, propose 2 créneaux et confirme (service, date, heure, adresse + rappel).", cannot: "Il ne pose aucun diagnostic et n'invente aucun prix hors de votre liste." },
      { title: "Services à RDV", text: "Coiffeurs, instituts, auto, immo, formation : le client dit ce qu'il veut et quand, l'agent cale le créneau libre et l'équipe reçoit « chaud » sur Telegram.", cannot: "Il ne remplace pas un humain fâché — il escalade." },
      { title: "E-commerce & devis", text: "Taille, délai, budget : 4 questions max, un score, puis le lien de paiement ou le RDV. Les froids restent en relance auto 1/3/7 jours.", cannot: "Il ne demande jamais carte ou mot de passe." },
    ],

    howTitle: "Comment il travaille — 6 pas, pas une phrase en l'air",
    howLead: "Le même chemin que le workflow n8n, en clair.",
    howSteps: [
      { n: "01", title: "Tu reçois un message", text: "WhatsApp, IG DM, widget du site ou formulaire → même webhook POST /lead-in." },
      { n: "02", title: "Il répond d'abord", text: "Il répond à la question posée avant de poser la sienne. Max 4 questions de qualif, une par une." },
      { n: "03", title: "Il note chaud / tiède / froid", text: "Chaud = veut maintenant + service clair + budget. Le reste = tiède ou froid." },
      { n: "04", title: "Il réserve", text: "Propose 2–3 créneaux libres (Google / Cal.com) ou envoie le lien. Confirme nom + date + heure." },
      { n: "05", title: "Il confirme + rappel", text: "Répète service/date/heure/adresse, annonce le rappel. RDV à 24h et 2h (template WhatsApp approuvé)." },
      { n: "06", title: "L'équipe n'est dérangée que si utile", text: "Alerte Telegram/Slack/WhatsApp seulement si chaud ou ESCALADE. Le reste reste en auto." },
    ],

    packsTitle: "3 packs SaaS monde entier — self-serve en dollars",
    packsLead: "Starter 19 $ → Growth 49 $ (le plus choisi) → Scale 99 $/mois. Setup 0 $ en self-serve : tu branches toi-même en 5 min avec tuto. Done-for-you 499 $ en option si tu veux qu'on branche tout.",
    setupLabel: "Installation",
    monthlyLabel: "Par mois",
    perMonth: "/ mois",
    once: "une fois",
    popular: "Le plus choisi",
    choose: "Choisir",
    pilot: "Offre pilote : 1er mois à −50 %",
    guarantee: "Garantie : « X RDV en 30 jours ou on accompagne gratuitement » — seulement avec trafic suffisant.",
    anchoring: "Ancre = Business au centre du prix.",

    compareTitle: "Ce qui change d'un pack à l'autre",
    rows: [
      { label: "Canaux", starter: "1 (WhatsApp ou site)", business: "2–3 (WhatsApp + site + IG)", premium: "Tous + e-mail" },
      { label: "Langues", starter: "1", business: "2–3", premium: "Multilingue" },
      { label: "Réponse instantanée 24/7", starter: "Oui", business: "Oui", premium: "Oui" },
      { label: "Qualification + score", starter: "Basic", business: "Avancée", premium: "Avancée + règles perso" },
      { label: "Booking automatique", starter: "Non (lien)", business: "Oui", premium: "Oui + sync multi-agenda" },
      { label: "Rappels RDV", starter: "Non", business: "24h + 2h", premium: "24h + 2h + reconfirmation" },
      { label: "Relances auto", starter: "Non", business: "3 relances", premium: "Séquence 7 jours+" },
      { label: "CRM", starter: "Sheet simple", business: "CRM rangé", premium: "CRM + dashboard" },
      { label: "Alertes équipe", starter: "E-mail", business: "Telegram / Slack", premium: "Telegram / Slack + WhatsApp" },
      { label: "Rapport", starter: "Mensuel", business: "Hebdo", premium: "Hebdo + analyse" },
      { label: "Support", starter: "E-mail", business: "E-mail + WhatsApp", premium: "Prioritaire + 1 réunion/mois" },
      { label: "Modifications", starter: "1 / mois", business: "3 / mois", premium: "Illimité" },
    ],
    addonsTitle: "Add-ons",
    addons: [
      { name: "Instagram DM", price: "+150 $", note: "setup une fois" },
      { name: "Langue supplémentaire", price: "+100 $", note: "par langue / mois" },
      { name: "Voice agent", price: "+400 $", note: "voix sortante / mois" },
    ],
    roiTitle: "Combien ça vous rapporte ?",
    roiLines: [
      "Combien de leads vous contactent par mois ?",
      "Combien vaut un client gagné ?",
      "C'est à ça qu'on compare le prix — pas à l'abonnement.",
    ],

    promptTitle: "Le prompt complet — copiez-collez dans n8n",
    promptLead: "Collez-le dans le node Claude (ou GPT) de n8n. Remplacez seulement ce qui est entre [crochets].",
    promptWhere: "n8n → AI Agent → System message",
    promptHow: "Le JSON de sortie alimente le Switch de n8n (branche sur action). En cas d'erreur de parse, la branche ESCALADE prend le relais.",
    promptCopy: "Copier le prompt",
    promptCopied: "Copié !",
    promptFill: "Placeholders à remplacer : [NOM_AGENT] [NOM_BUSINESS] [DESCRIPTION] [LISTE_SERVICES] [PRIX] [HORAIRES] [ADRESSE] [FAQ] [LIEN_CALENDRIER]",
    jsonNote: "Sortie : JSON seul, sans texte autour — { reply, lang, lead {name,phone,service,urgency,budget,score}, action, booking {date,time} }",

    workflowTitle: "Le workflow n8n — 13 nœuds, prêt à câbler",
    workflowLead: "Même architecture que le PDF, en clair et avec le code du parser.",

    messagesTitle: "Messages qui vendent l'agent",
    messagesLead: "Trois modèles courts, testés : WhatsApp/IG, e-mail et relances.",
    waTitle: "WhatsApp / IG DM",
    emailTitle: "E-mail — Objet : [Business], un client sur trois part sans réponse",
    followTitle: "Relances J+2 · J+5 · J+10",
    wa: "Salam [Prénom], c'est [Toi] de [Agence].\nJ'ai vu [Business] sur Instagram/Google et je me suis posé une question : combien de clients par mois se perdent faute de réponse rapide ?\nOn a monté un système qui répond à chaque lead en 60s (WhatsApp, Insta, site) et pose le RDV seul.\nTu veux une démo 2 min adaptée à [Business] ?",
    emailSubject: "[Business], un client sur trois part sans réponse",
    emailBody: "Bonjour [Prénom],\n\nJ'ai remarqué que [Business] reçoit des demandes via [Instagram/WhatsApp/site]. Quand la réponse tarde plus de quelques minutes, la plupart des prospects vont voir ailleurs.\n\nOn installe un assistant qui répond en moins d'une minute, 24h/24, qualifie la demande et cale le RDV dans votre agenda.\n\nJe peux vous montrer une démo 2 min adaptée à [Business]. Disponible [jour] à [heure] ?\n\nCordialement,\n[Nom] · [Agence] · [Tél]",
    follows: [
      "J+2 : « Salam [Prénom], je rebondis sur la démo — je peux te l'envoyer en vidéo 2 min si tu veux. »",
      "J+5 : « J'oubliais : on peut faire un pilote prix réduit le 1er mois si tu veux tester. »",
      "J+10 (break-up) : « Je stoppe le suivi. Si la situation change, je suis là. »",
    ],

    installTitle: "Comment l'installer dans votre site",
    installLead: "Site (widget) → n8n Webhook → Claude API → n8n → réponse au widget (+ CRM + booking).",
    installSteps: [
      { title: "Hébergez n8n", text: "n8n Cloud ou VPS (Hetzner ~5 € / mois). Créez le workflow avec les 13 nœuds ci-dessous." },
      { title: "Webhook POST /lead-in", text: "Un node Webhook qui écoute POST /lead-in, et une réponse « Respond to Webhook » en fin de branche.", code: "POST https://votre-n8n.app/webhook/lead-in\n{ \"session_id\": \"abc\", \"text\": \"salam\" }" },
      { title: "Widget chat (~100 lignes)", text: "Un bouton flottant + une bulle. Il envoie { session_id, text } au webhook et affiche reply.", code: "<script src=\"/widget.js\" data-webhook=\"https://votre-n8n.app/webhook/lead-in\"></script>" },
      { title: "Branchez les clés", text: "Clé Claude dans n8n Credentials (jamais dans le JS). Airtable/Sheets + Google Calendar / Cal.com. Ouvrez CORS sur votre domaine." },
      { title: "Testez 20 conversations réelles", text: "Avant de livrer : 20 vrais échanges, corrigez FAQ/prix. Puis ajoutez WhatsApp & IG." },
    ],
    securityTitle: "Sécurité & conformité",
    security: [
      "Clé Claude jamais dans le JS — uniquement dans n8n Credentials.",
      "Rate limit sur le webhook : ~20 msg / session / heure.",
      "session_id aléatoire par visiteur dans le navigateur.",
      "GDPR / Loi 09-08 (Maroc) : informez que c'est un robot et que les données sont conservées.",
      "Templates WhatsApp « business-initiated » approuvés par Meta pour les relances > 24h.",
    ],
    needsTitle: "Ce qu'il vous faut",
    needs: [
      "n8n (Cloud ou VPS)",
      "Clé Claude API (console Anthropic)",
      "URL webhook n8n (production)",
      "Domaine du site (CORS ouvert)",
      "Airtable ou Google Sheet (CRM)",
      "Agenda : Google Calendar ou Cal.com",
    ],

    demoTitle: "Essayez-le ici — même prompt, même JSON",
    demoLead: "Écrivez comme un client (français, Darija, arabe, anglais). L'agent répond en JSON → la page affiche reply + lead + action.",
    demoPlaceholder: "Ex : Salam, bghit consultation pour implant, chhal taman ?",
    demoSend: "Envoyer",
    demoReset: "Réinitialiser",
    demoHint: "Astuce : demandez un prix hors liste (« promotion 50 % ? ») → il escalade, il n'invente pas.",
    demoEmpty: "Commencez la conversation ci-dessus.",
    demoAction: { CONTINUE: "Continue — il attend la suite", BOOK: "Book — il réserve", ESCALADE: "Escalade — il passe à l'humain", CLOSE: "Clos" },
    demoScore: { chaud: "Chaud", tiede: "Tiède", froid: "Froid", inconnu: "Inconnu" },

    faqTitle: "Ce qu'on nous demande avant d'acheter",
    faq: [
      { q: "Est-ce que l'agent lit vraiment mon agenda ?", a: "Oui en Business/Premium via Google Calendar ou Cal.com. En Starter, il envoie le lien. En Premium, il synchronise plusieurs agendas." },
      { q: "Et si le client est en colère ou demande un humain ?", a: "L'agent passe en ESCALADE immédiat : alerte Telegram/Slack/WhatsApp + message « l'équipe vous répond bientôt »." },
      { q: "Les 60 secondes sont-elles garanties ?", a: "C'est la cible technique (webhook → Claude → réponse). Les délais d'opérateur (WhatsApp) peuvent ajouter 1–2s. On le mesure, on l'affiche." },
      { q: "Puis-je le mettre seulement sur le site d'abord ?", a: "Oui : widget + formulaire suffisent pour le pack Starter. Ajoutez WhatsApp/IG quand vous voulez (add-on Instagram +150 $)." },
      { q: "Que faire des leads froids ?", a: "3 relances auto (J+1/3/7) en Business, séquence 7 jours+ en Premium. Après 3 sans réponse : FROID." },
      { q: "Et la confidentialité ?", a: "On ne demande jamais carte ou mot de passe. Données minimales (nom/tél/service). Informez le client que c'est un robot (Loi 09-08 / RGPD)." },
    ],
    closeTitle: "Prêt à arrêter de perdre des leads la nuit ?",
    closeLead: "On installe le widget, on branche votre agenda, vous répondez aux alertes « chaud ». Le reste tourne seul.",
    closeCta: "Prendre un RDV — Business offer",
  },
  en: {
    eyebrow: "New · Agent #07 — GROW",
    title: "Lead Catcher",
    titleAccent: "+ Auto Booking",
    lead: "Every message gets an answer in under 60 seconds — WhatsApp, Instagram, site or form — scores the request hot / warm / cold and books straight into the calendar. The team is only pinged when it matters.",
    heroCta: "Try the agent live",
    heroGhost: "See the full prompt",
    badges: ["< 60s reply · 24/7", "Hot/warm/cold score", "Auto-booking Cal / Google", "24h + 2h reminders", "3 follow-ups max", "Telegram/Slack alert on hot"],
    stats: [
      { value: "< 60s", label: "reply" },
      { value: "24/7", label: "uptime" },
      { value: "3 packs", label: "site → omnichannel" },
      { value: "JSON", label: "→ n8n Switch on action" },
    ],
    quickNote: "Every price shown comes from the chosen pack. No invented lead, no guessed price: unknown → ESCALADE.",

    cardsTitle: "What the agent does, in 10 seconds",
    cardsLead: "It doesn't chat — it qualifies and books.",

    whoTitle: "Who it's for",
    whoLead: "When a slow reply means a client gone elsewhere.",
    who: [
      { title: "Clinics & practices", text: "Implant, ortho, consult: every lead asks the same question. The agent answers, scores, offers 2 slots and confirms (service, date, time, address + reminder).", cannot: "It never diagnoses and never invents a price off your list." },
      { title: "Appointment services", text: "Hairdressers, beauty, auto, real-estate, training: client says what & when, the agent locks the free slot and the team gets a “hot” alert on Telegram.", cannot: "It doesn't replace an angry human — it escalates." },
      { title: "Quotes & e-commerce", text: "Size, delay, budget: 4 questions max, a score, then the pay link or the slot. Cold ones stay on auto 1/3/7-day nudges.", cannot: "It never asks for card or password." },
    ],

    howTitle: "How it works — 6 steps, no fluff",
    howLead: "The same path as the n8n workflow, in plain English.",
    howSteps: [
      { n: "01", title: "A message comes in", text: "WhatsApp, IG DM, site widget or form → same webhook POST /lead-in." },
      { n: "02", title: "It answers first", text: "It answers what was asked before asking its own. Max 4 qualifying questions, one at a time." },
      { n: "03", title: "It scores hot / warm / cold", text: "Hot = wants it now + clear service + budget. The rest = warm or cold." },
      { n: "04", title: "It books", text: "Offers 2–3 free slots (Google / Cal.com) or sends the link. Confirms name + date + time." },
      { n: "05", title: "Confirms + reminds", text: "Repeats service/date/time/address, announces the reminder. 24h & 2h nudges (approved WhatsApp template)." },
      { n: "06", title: "Team is pinged only when useful", text: "Telegram/Slack/WhatsApp only on hot or ESCALADE. The rest stays automated." },
    ],

    packsTitle: "3 global SaaS packs — self-serve in dollars",
    packsLead: "Starter $19 → Growth $49 (most chosen) → Scale $99/mo. Setup $0 self-serve: plug it yourself in 5 min with tutorial. Done-for-you $499 optional if you want us to wire everything.",
    setupLabel: "Setup",
    monthlyLabel: "Monthly",
    perMonth: "/ mo",
    once: "once",
    popular: "Most chosen",
    choose: "Choose",
    pilot: "Pilot offer: 1st month −50 %",
    guarantee: "Guarantee: “X bookings in 30 days or free help” — only with sufficient traffic.",
    anchoring: "Anchor = Business in the middle.",

    compareTitle: "What changes between packs",
    rows: [
      { label: "Channels", starter: "1 (WhatsApp or site)", business: "2–3 (WhatsApp + site + IG)", premium: "All + email" },
      { label: "Languages", starter: "1", business: "2–3", premium: "Multilingual" },
      { label: "Instant 24/7 reply", starter: "Yes", business: "Yes", premium: "Yes" },
      { label: "Qualification + score", starter: "Basic", business: "Advanced", premium: "Advanced + custom rules" },
      { label: "Auto-booking", starter: "No (link)", business: "Yes", premium: "Yes + multi-calendar sync" },
      { label: "Appointment reminders", starter: "No", business: "24h + 2h", premium: "24h + 2h + reconfirm" },
      { label: "Auto follow-ups", starter: "No", business: "3 follow-ups", premium: "7-day+ sequence" },
      { label: "CRM", starter: "Simple Sheet", business: "Structured CRM", premium: "CRM + dashboard" },
      { label: "Team alerts", starter: "Email", business: "Telegram / Slack", premium: "Telegram / Slack + WhatsApp" },
      { label: "Report", starter: "Monthly", business: "Weekly", premium: "Weekly + analysis" },
      { label: "Support", starter: "Email", business: "Email + WhatsApp", premium: "Priority + 1 call/month" },
      { label: "Edits", starter: "1 / month", business: "3 / month", premium: "Unlimited" },
    ],
    addonsTitle: "Add-ons",
    addons: [
      { name: "Instagram DM", price: "+$150", note: "one-time setup" },
      { name: "Extra language", price: "+$100", note: "per language / mo" },
      { name: "Voice agent", price: "+$400", note: "outbound voice / mo" },
    ],
    roiTitle: "What's the ROI?",
    roiLines: ["How many leads contact you per month?", "What's one won client worth?", "That's what you price against — not the subscription."],

    promptTitle: "Full prompt — copy-paste into n8n",
    promptLead: "Paste it into the Claude (or GPT) node in n8n. Only replace what is in [brackets].",
    promptWhere: "n8n → AI Agent → System message",
    promptHow: "The JSON output feeds the n8n Switch (branch on action). On parse error the ESCALADE branch takes over.",
    promptCopy: "Copy prompt",
    promptCopied: "Copied!",
    promptFill: "Placeholders to replace: [AGENT_NAME] [BUSINESS_NAME] [DESCRIPTION] [SERVICES] [PRICES] [HOURS] [ADDRESS] [FAQ] [CALENDAR_LINK]",
    jsonNote: "Output: JSON only, no text around — { reply, lang, lead {name,phone,service,urgency,budget,score}, action, booking {date,time} }",

    workflowTitle: "n8n workflow — 13 nodes, ready to wire",
    workflowLead: "Same architecture as the PDF, in plain text with the parser code.",

    messagesTitle: "Prospecting messages that sell the agent",
    messagesLead: "Three short templates, tested: WhatsApp/IG, email and follow-ups.",
    waTitle: "WhatsApp / IG DM",
    emailTitle: "Email — Subject: [Business], one in three clients leaves without an answer",
    followTitle: "Follow-ups D+2 · D+5 · D+10",
    wa: "Hi [First name], it's [You] from [Agency].\nI saw [Business] on Instagram/Google and had one question: how many clients per month are lost to a slow reply?\nWe set up a system that answers every lead in 60s (WhatsApp, Insta, site) and books the appointment itself.\nWant a 2-min demo tailored to [Business]?",
    emailSubject: "[Business], one in three clients leaves without an answer",
    emailBody: "Hi [First name],\n\nI noticed [Business] gets requests via [Instagram/WhatsApp/site]. When the reply takes more than a few minutes, most prospects go elsewhere.\n\nWe install an assistant that answers in under a minute, 24/7, qualifies and books straight into your calendar.\n\nCan I show you a 2-min demo for [Business]? Available [day] at [time]?\n\nBest,\n[Name] · [Agency] · [Phone]",
    follows: [
      "D+2: “Hi [Name], following up on the demo — I can send it as a 2-min video if you prefer.”",
      "D+5: “Forgot to mention: we can do a reduced pilot for the 1st month if you want to try.”",
      "D+10 (break-up): “I'll pause follow-ups. If things change, I'm here.”",
    ],

    installTitle: "How to install it on your site",
    installLead: "Site (widget) → n8n webhook → Claude API → n8n → reply to widget (+ CRM + booking).",
    installSteps: [
      { title: "Host n8n", text: "n8n Cloud or VPS (Hetzner ~€5/mo). Create the workflow with the 13 nodes below." },
      { title: "Webhook POST /lead-in", text: "A Webhook node listening on POST /lead-in, plus “Respond to Webhook” at the end.", code: "POST https://your-n8n.app/webhook/lead-in\n{ \"session_id\": \"abc\", \"text\": \"hello\" }" },
      { title: "Chat widget (~100 lines)", text: "Floating button + bubble. Sends { session_id, text } to the webhook and shows reply.", code: "<script src=\"/widget.js\" data-webhook=\"https://your-n8n.app/webhook/lead-in\"></script>" },
      { title: "Plug the keys", text: "Claude key in n8n Credentials (never in JS). Airtable/Sheets + Google Calendar / Cal.com. Open CORS on your domain." },
      { title: "Test 20 real conversations", text: "Before shipping: 20 real exchanges, fix FAQ/prices. Then add WhatsApp & IG." },
    ],
    securityTitle: "Security & compliance",
    security: [
      "Never put the Claude key in site JS — only in n8n Credentials.",
      "Rate-limit the webhook: ~20 msg / session / hour.",
      "Random session_id per visitor in the browser.",
      "GDPR / Law 09-08 (Morocco): tell the client a bot answers and data is stored.",
      "WhatsApp business-initiated templates approved by Meta for >24h follow-ups.",
    ],
    needsTitle: "What you need",
    needs: ["n8n (Cloud or VPS)", "Claude API key (Anthropic Console)", "n8n webhook URL (prod)", "Site domain (CORS open)", "Airtable or Google Sheet (CRM)", "Calendar: Google Calendar or Cal.com"],

    demoTitle: "Try it here — same prompt, same JSON",
    demoLead: "Write as a client (French, Darija, Arabic, English). The agent replies in JSON → the page shows reply + lead + action.",
    demoPlaceholder: "E.g.: Hi, I'd like a consultation for an implant, how much?",
    demoSend: "Send",
    demoReset: "Reset",
    demoHint: "Tip: ask for a price off the list (“50% promo?”) → it must escalate, not invent.",
    demoEmpty: "Start the conversation above.",
    demoAction: { CONTINUE: "Continue — waiting", BOOK: "Book — booking", ESCALADE: "Escalate — human needed", CLOSE: "Closed" },
    demoScore: { chaud: "Hot", tiede: "Warm", froid: "Cold", inconnu: "Unknown" },

    faqTitle: "What clients ask before buying",
    faq: [
      { q: "Does the agent really read my calendar?", a: "Yes in Business/Premium via Google Calendar or Cal.com. In Starter it sends the link. In Premium it syncs multiple calendars." },
      { q: "What if the client is angry or asks for a human?", a: "Immediate ESCALADE: Telegram/Slack/WhatsApp alert + “team will reply soon”." },
      { q: "Are the 60 seconds guaranteed?", a: "That's the technical target (webhook → Claude → reply). Carrier delays (WhatsApp) can add 1–2s. We measure and display it." },
      { q: "Can I start with the site only?", a: "Yes: widget + form is enough for Starter. Add WhatsApp/IG later (+$150 Instagram add-on)." },
      { q: "What about cold leads?", a: "3 auto nudges (D+1/3/7) in Business, 7-day+ sequence in Premium. After 3 no-replies: COLD." },
      { q: "Privacy?", a: "We never ask for card or password. Minimal data (name/tel/service). Tell the client a bot answers (Law 09-08 / GDPR)." },
    ],
    closeTitle: "Ready to stop losing leads at night?",
    closeLead: "We install the widget, plug your calendar, you answer “hot” alerts. The rest runs itself.",
    closeCta: "Book a call — Business offer",
  },
  ar: {
    eyebrow: "جديد · الوكيل رقم 07 — النمو",
    title: "صائد العملاء",
    titleAccent: "+ الحجز التلقائي",
    lead: "كل رسالة تحصل على جواب في أقل من 60 ثانية — واتساب، إنستغرام، الموقع أو الاستمارة — يقيّم الطلب ساخن/فاتر/بارد ويحجز مباشرة في التقويم. لا يُنبَّه الفريق إلا عند الحاجة.",
    heroCta: "جرّب الوكيل مباشرة",
    heroGhost: "اعرض الموجه الكامل",
    badges: ["رد < 60 ثانية · 24/7", "تقييم ساخن/فاتر/بارد", "حجز تلقائي Cal / Google", "تذكير 24س + 2س", "3 متابعات كحد أقصى", "تنبيه تيليغرام/سلاك إذا ساخن"],
    stats: [
      { value: "< 60ث", label: "رد" },
      { value: "24/7", label: "متاح" },
      { value: "3 باقات", label: "من الموقع إلى كل القنوات" },
      { value: "JSON", label: "→ n8n Switch حسب action" },
    ],
    quickNote: "كل سعر معروض من الباقة المختارة. لا عميل مخترع ولا سعر مُخمَّن: خارج القاعدة → تصعيد.",

    cardsTitle: "ماذا يفعل الوكيل في 10 ثوانٍ",
    cardsLead: "لا يدردش — يقيّم ويحجز.",

    whoTitle: "لمن هو",
    whoLead: "عندما يعني الرد المتأخر عميلًا يذهب لغيرك.",
    who: [
      { title: "العيادات والصالونات", text: "عيادات، صالونات، كراجات، وكالات، مكاتب: الوكيل يجيب، يقيّم، يقترح موعدين ويؤكد (خدمة، تاريخ، ساعة، عنوان + تذكير).", cannot: "لا يشخّص طبيًا ولا يخترع سعرًا خارج قائمتك." },
      { title: "خدمات بالموعد", text: "حلاق، تجميل، سيارات، عقار، تكوين: الزبون يقول ماذا ومتى، الوكيل يثبت الموعد والفريق يصله تنبيه «ساخن» على تيليغرام.", cannot: "لا يعوّض إنسانًا غاضبًا — يصعّد." },
      { title: "عروض وتجارة إلكترونية", text: "مقاس، أجل، ميزانية: 4 أسئلة كحد أقصى، تقييم، ثم رابط الدفع أو الموعد. الباردون يبقون على متابعة 1/3/7 أيام.", cannot: "لا يطلب أبدًا بطاقة أو كلمة سر." },
    ],

    howTitle: "كيف يعمل — 6 خطوات بلا كلام فارغ",
    howLead: "نفس مسار n8n، بلغة واضحة.",
    howSteps: [
      { n: "01", title: "تصلك رسالة", text: "واتساب، إنستغرام، ودجت الموقع أو استمارة → نفس webhook POST /lead-in." },
      { n: "02", title: "يجيب أولًا", text: "يجيب عن سؤال الزبون قبل أن يسأل. حد أقصى 4 أسئلة تأهيل، سؤالًا سؤالًا." },
      { n: "03", title: "يقيّم ساخن/فاتر/بارد", text: "ساخن = يريد الآن + خدمة واضحة + ميزانية. الباقي فاتر أو بارد." },
      { n: "04", title: "يحجز", text: "يقترح 2–3 مواعيد شاغرة (Google / Cal.com) أو يرسل الرابط. يؤكد الاسم+التاريخ+الساعة." },
      { n: "05", title: "يؤكد + يذكّر", text: "يعيد الخدمة/التاريخ/الساعة/العنوان ويعلن التذكير. تذكير 24س و2س (قالب واتساب معتمد)." },
      { n: "06", title: "ينبه الفريق فقط عند اللزوم", text: "تيليغرام/سلاك/واتساب فقط إذا ساخن أو تصعيد. الباقي تلقائي." },
    ],

    packsTitle: "3 باقات عالمية SaaS — self-serve بالدولار",
    packsLead: "Starter 19$ → Growth 49$ (الأكثر اختيارًا) → Scale 99$/شهر. إعداد 0$ self-serve: تركّبها بنفسك في 5 دقائق مع فيديو. Done-for-you 499$ اختياري إذا أردت أن نركّبها لك.",
    setupLabel: "الإعداد",
    monthlyLabel: "شهريًا",
    perMonth: "/ شهر",
    once: "مرة واحدة",
    popular: "الأكثر اختيارًا",
    choose: "اختر",
    pilot: "عرض تجريبي: الشهر الأول −50%",
    guarantee: "الضمان: «X مواعد في 30 يومًا أو دعم مجاني» — فقط مع زيارات كافية.",
    anchoring: "المرساة = Business في الوسط.",

    compareTitle: "ما الذي يتغير بين الباقات",
    rows: [
      { label: "القنوات", starter: "1 (واتساب أو موقع)", business: "2–3 (واتساب + موقع + إنستغرام)", premium: "الكل + بريد" },
      { label: "اللغات", starter: "1", business: "2–3", premium: "متعدد اللغات" },
      { label: "رد فوري 24/7", starter: "نعم", business: "نعم", premium: "نعم" },
      { label: "تأهيل + تقييم", starter: "أساسي", business: "متقدم", premium: "متقدم + قواعد خاصة" },
      { label: "حجز تلقائي", starter: "لا (رابط)", business: "نعم", premium: "نعم + مزامنة متعددة" },
      { label: "تذكير الموعد", starter: "لا", business: "24س + 2س", premium: "24س + 2س + تأكيد" },
      { label: "متابعات تلقائية", starter: "لا", business: "3 متابعات", premium: "سلسلة 7 أيام+" },
      { label: "CRM", starter: "Sheet بسيط", business: "CRM منظم", premium: "CRM + لوحة" },
      { label: "تنبيه الفريق", starter: "بريد", business: "تيليغرام/سلاك", premium: "تيليغرام/سلاك + واتساب" },
      { label: "التقرير", starter: "شهري", business: "أسبوعي", premium: "أسبوعي + تحليل" },
      { label: "الدعم", starter: "بريد", business: "بريد + واتساب", premium: "أولوية + لقاء/شهر" },
      { label: "التعديلات", starter: "1 / شهر", business: "3 / شهر", premium: "غير محدود" },
    ],
    addonsTitle: "إضافات",
    addons: [
      { name: "رسائل إنستغرام", price: "+150 $", note: "إعداد مرة واحدة" },
      { name: "لغة إضافية", price: "+100 $", note: "لكل لغة / شهر" },
      { name: "وكيل صوتي", price: "+400 $", note: "صوت صادر / شهر" },
    ],
    roiTitle: "كم يعود عليك؟",
    roiLines: ["كم عميل يتواصل معك كل شهر؟", "كم تساوي عميل واحد مكتسب؟", "على هذا تُقارن السعر — ليس على الاشتراك."],

    promptTitle: "الموجه الكامل — انسخه إلى n8n",
    promptLead: "الصقه في عقدة Claude (أو GPT) في n8n. غيّر فقط ما بين [قوسين].",
    promptWhere: "n8n → AI Agent → System message",
    promptHow: "خرج JSON يغذي Switch في n8n (تفرّع حسب action). عند فشل التحليل، يذهب لفرع التصعيد.",
    promptCopy: "انسخ الموجه",
    promptCopied: "تم النسخ !",
    promptFill: "عناصر للاستبدال: [اسم_الوكيل] [اسم_النشاط] [الوصف] [الخدمات] [الأسعار] [المواقيت] [العنوان] [الأسئلة_الشائعة] [رابط_التقويم]",
    jsonNote: "الخرج: JSON فقط بلا نص حوله — { reply, lang, lead {name,phone,service,urgency,budget,score}, action, booking {date,time} }",

    workflowTitle: "سير عمل n8n — 13 عقدة جاهزة للتوصيل",
    workflowLead: "نفس البنية كالـ PDF، موضحة مع كود المحلل.",

    messagesTitle: "رسائل تسوّق للوكيل",
    messagesLead: "ثلاثة قوالب قصيرة مجربة: واتساب/إنستغرام، بريد، ومتابعات.",
    waTitle: "واتساب / إنستغرام DM",
    emailTitle: "بريد — الموضوع: [النشاط]، عميل من كل ثلاثة يغادر بلا جواب",
    followTitle: "متابعات ي+2 · ي+5 · ي+10",
    wa: "سلام [الاسم]، معك [اسمك] من [الوكالة].\nرأيت [النشاط] على إنستغرام/غوغل وتساءلت: كم عميلًا يضيع كل شهر بسبب بطء الرد؟\nأنشأنا نظامًا يجيب كل عميل في 60 ثانية (واتساب، إنستغرام، الموقع) ويحجز الموعد وحده.\nهل تريد عرضًا 2 دقيقة مخصصًا لـ [النشاط]؟",
    emailSubject: "[النشاط]، عميل من كل ثلاثة يغادر بلا جواب",
    emailBody: "مرحبًا [الاسم]،\n\nلاحظت أن [النشاط] يتلقى طلبات عبر [إنستغرام/واتساب/الموقع]. حين يتأخر الرد دقائق، يذهب معظم الزبائن لمكان آخر.\n\nنركّب مساعدًا يجيب في أقل من دقيقة، 24/24، يقيّم الطلب ويثبت الموعد مباشرة في تقويمك.\n\nهل أريك عرضًا 2 دقيقة مخصصًا لـ [النشاط]؟ هل أنت متاح [يوم] على [ساعة]؟\n\nتحياتي،\n[الاسم] · [الوكالة] · [الهاتف]",
    follows: [
      "ي+2: «سلام [الاسم]، أذكّرك بالعرض — أستطيع إرساله فيديو 2 دقيقة إن أردت.»",
      "ي+5: «نسيت أن أقول: يمكننا القيام بتجربة بسعر مخفّض الشهر الأول إن أردت التجريب.»",
      "ي+10 (وداع): «سأوقف المتابعة. إن تغير الوضع، أنا هنا.»",
    ],

    installTitle: "كيف تثبته في موقعك",
    installLead: "الموقع (ودجت) → n8n Webhook → Claude API → n8n → رد للودجت (+ CRM + حجز).",
    installSteps: [
      { title: "استضف n8n", text: "n8n Cloud أو VPS (Hetzner ~5 € / شهر). أنشئ سير العمل بالـ13 عقدة أدناه." },
      { title: "Webhook POST /lead-in", text: "عقدة Webhook تستمع POST /lead-in، وفي الآخر «Respond to Webhook».", code: "POST https://your-n8n.app/webhook/lead-in\n{ \"session_id\": \"abc\", \"text\": \"سلام\" }" },
      { title: "ودجت الدردشة (~100 سطر)", text: "زر عائم + فقاعة. يرسل { session_id, text } للـ webhook ويعرض reply.", code: "<script src=\"/widget.js\" data-webhook=\"https://your-n8n.app/webhook/lead-in\"></script>" },
      { title: "اربط المفاتيح", text: "مفتاح Claude في n8n Credentials (أبدًا في JS). Airtable/Sheets + Google Calendar / Cal.com. افتح CORS على دومينك." },
      { title: "جرّب 20 محادثة حقيقية", text: "قبل التسليم: 20 تبادل حقيقي، صحّح FAQ/الأسعار. ثم أضف واتساب وإنستغرام." },
    ],
    securityTitle: "الأمان والامتثال",
    security: [
      "لا تضع مفتاح Claude في JS — فقط في n8n Credentials.",
      "قلّص سرعة الـ webhook: ~20 رسالة / جلسة / ساعة.",
      "session_id عشوائي لكل زائر في المتصفح.",
      "GDPR / قانون 09-08 (المغرب): أخبر الزبون أن روبوتًا يجيب وأن البيانات محفوظة.",
      "قوالب واتساب «بادئة من الشركة» معتمدة من Meta للمتابعات >24س.",
    ],
    needsTitle: "ماذا تحتاج",
    needs: ["n8n (سحابي أو VPS)", "مفتاح Claude API (Anthropic Console)", "رابط webhook لـ n8n (production)", "دومين الموقع (CORS مفتوح)", "Airtable أو Google Sheet (CRM)", "تقويم: Google Calendar أو Cal.com"],

    demoTitle: "جرّبه هنا — نفس الموجه، نفس JSON",
    demoLead: "اكتب كعميل (فرنسي، دارجة، عربية، إنجليزية). الوكيل يجيب JSON → الصفحة تعرض reply + lead + action.",
    demoPlaceholder: "مثال: سلام بغيت استشارة للزرع شحال الثمن؟",
    demoSend: "إرسال",
    demoReset: "إعادة",
    demoHint: "نصيحة: اطلب سعرًا خارج القائمة («تخفيض 50%؟») → يجب أن يصعّد، لا يخترع.",
    demoEmpty: "ابدأ المحادثة أعلاه.",
    demoAction: { CONTINUE: "متابعة — ينتظر", BOOK: "حجز — يحجز", ESCALADE: "تصعيد — يحتاج إنسانًا", CLOSE: "مغلق" },
    demoScore: { chaud: "ساخن", tiede: "فاتر", froid: "بارد", inconnu: "غير معروف" },

    faqTitle: "ما يُسأل قبل الشراء",
    faq: [
      { q: "هل يقرأ الوكيل تقويمي حقًا؟", a: "نعم في Business/Premium عبر Google Calendar أو Cal.com. في Starter يرسل الرابط. في Premium يزامن عدة تقاويم." },
      { q: "ماذا لو غضب الزبون أو طلب إنسانًا؟", a: "تصعيد فوري: تنبيه تيليغرام/سلاك/واتساب + رسالة «الفريق سيجيب قريبًا»." },
      { q: "هل 60 ثانية مضمونة؟", a: "هو الهدف التقني (webhook → Claude → رد). تأخيرات الشبكة (واتساب) قد تضيف 1–2ث. نقيسه ونعرضه." },
      { q: "هل أبدأ بالموقع فقط؟", a: "نعم: الودجت + الاستمارة يكفيان لـ Starter. أضف واتساب/إنستغرام حين تريد (إضافة إنستغرام +150 $)." },
      { q: "وماذا عن الباردين؟", a: "3 متابعات تلقائية (ي+1/3/7) في Business، سلسلة 7 أيام+ في Premium. بعد 3 بلا رد: بارد." },
      { q: "الخصوصية؟", a: "لا نطلب أبدًا بطاقة أو كلمة سر. بيانات دنيا (اسم/هاتف/خدمة). أخبر الزبون أن روبوتًا يجيب (قانون 09-08 / GDPR)." },
    ],
    closeTitle: "مستعد لتتوقف عن ضياع العملاء ليلًا؟",
    closeLead: "نثبت الودجت، نربط تقويمك، تجيب على تنبيهات «ساخن». الباقي يشتغل وحده.",
    closeCta: "احجز مكالمة — عرض Business",
  },
};
