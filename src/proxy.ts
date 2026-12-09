import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { readSession, SESSION_COOKIE } from "./auth/session";
import { analyzeRequest, clientIpFrom, isBlocked, isHoneypot, recordLoginAttempt, recordThreats } from "./security/sentinel";
import { DEVICE_COOKIE, DEVICE_COOKIE_OPTIONS, resolveDeviceId } from "./generation/device";

const SITES_HOST = (() => {
  try {
    return process.env.SITES_ORIGIN ? new URL(process.env.SITES_ORIGIN).host : "";
  } catch {
    return "";
  }
})();

/* Pages anyone can open: the landing page, sign-in/up, legal pages and public metadata. */
const PUBLIC_PAGES = new Set([
  "/",
  "/login",
  "/signup",
  /* M5-M12 : pages vitrines publiques (tarifs, pack SMB, SLA, partenaires,
     examen public, pilote IoT) — aucun contenu client, elles doivent être
     lisibles avant inscription, comme /echelle. */
  "/tarifs",
  "/pack-smb",
  "/sla",
  "/partenaires",
  "/examen-public",
  "/iot-pilote",
  "/agents-gallery",
  "/live",
  /* SENTINEL : صفحة المالك الدفاعية — الحارس داخل الصفحة (admin فقط، والباقي باب) */
  "/sentinel",
  /* SENTINEL كخدمة مستقلة لأي موقع/شركة : صفحة عرض عمومية بأثمنة سوق موثقة */
  "/sentinel-service",
  /* SENTINEL كمنتج : تسجيل العملاء ولوحتهم (بمفتاح API، ماشي بحساب موقع) */
  "/sentinel-register",
  "/sentinel-dashboard",
  "/reset-owner",
  "/terms",
  "/privacy",
  "/refunds",
  "/support",
  /* the library (T126): every method, tool and page this studio knows, searchable. It is a
     catalogue of what the studio can do — the same names /directory already lists publicly — and
     nothing of anyone's is in it: the corpus is built from the code, per visitor knowledge stays in
     /api/mind behind a session. It stays noindex. */
  /* /echelle : la page qui dit où le studio s'arrête sur l'échelle de l'IA, avec les preuves dans
     le dépôt et les deux barreaux qu'il ne prétendra jamais atteindre. Publique et indexable : c'est
     précisément la page qu'un client doit pouvoir lire avant de nous confier un budget. */
  "/echelle",
  /* /agent — ZIN AI AGENT : la page qui rassemble le studio en un seul agent. Publique et indexable
     pour la même raison que /echelle : c'est la première chose qu'un visiteur doit pouvoir lire,
     avec ses limites écrites sur chaque carte. */
  "/agent",
  /* /tableau : la sortie d'une course rendue côté serveur, calculée en mode plan (recherche publique
     + tri arithmétique, aucun outil, aucun jeton). C'est la démonstration du travail, pas un service
     payant — donc publique, comme /atelier en mode plan. */
  "/tableau",
  /* /equipe : les quatre agents et leurs ordres. Les actions sont en lecture seule (santé, prix,
     catalogue, plan de l'atelier sans outil) et limitées par adresse — la page est publique comme
     /atelier en mode plan, et /api/equipe ne débite rien. */
  "/equipe",
  "/api/equipe",
  /* /bureau : cinq rôles et leurs commandes. Toutes les commandes sont en lecture seule (catalogue,
     santé, en-têtes, sondes) et limitées par adresse — la page ne débite rien et n'écrit nulle part. */
  "/bureau",
  "/api/bureau",
  /* /travail : trois étapes gratuites — le CV se note par arithmétique, les offres se lisent dans six
     API publiques, le dossier se compose. Aucune des trois n'appelle un modèle et aucune ne débite
     quoi que ce soit ; la route pose elle-même sa limite (soixante appels par heure et par adresse).
     La page ne peut pas fonctionner derrière un compte : c'est une page qu'un demandeur d'emploi doit
     pouvoir ouvrir sans créer de compte. */
  "/travail",
  "/api/travail",
  "/api/bureau/banc",
  "/brain",
  /* the harness map (T127): the same kind of page as /stack — the architecture of an agent, beside
     the files in this repository. It carries nothing of anyone's and it is the page that answers
     "how is this built" for a stranger deciding whether to sign up. Noindex. */
  "/harness",
  /* the deck gallery (T129): seven styles, each a real slide. Same shelf as /class itself. */
  "/class/themes",
  /* the mascot (T136): a brand page — the character, its states, its colours and the card builder.
     Nothing of anyone's is on it (the card is computed from the query string and stored nowhere), and
     a mascot behind a login is a mascot nobody hangs on their deck. Noindex, like the other shelves. */
  "/mascot",
  /* the map: the whole site on one page, listed by what a person wants to do. It carries nothing of
     anyone's — only the names of the pages — and it is the first thing a client should be able to
     open without being asked for an account. */
  "/directory",
  /* Hacker News and the free-API catalogue: pages of public links and public endpoints, useful to a
     person before they have an account (both stay noindex) */
  "/news",
  "/apis",
  /* the shell command book carries nothing of anyone's: it is a page of commands, and a person
     deciding whether to sign up should be able to read it without an account (it stays noindex) */
  "/commands",
  "/shell",
  "/terminal",
  /* the game-dev catalogue is someone else's free Apache-2.0 content: nothing of a user in it */
  "/gamedev",
  "/radar",
  /* the Linux toolbox is the free, keyless half of the site: the commands that run there work
     without an account, so the page that lists them must open too (it stays noindex) */
  "/tools",
  /* the diagram builder draws a repository OR any public website, and it now keeps nothing of
     anyone's: a signed-out visitor gets it, capped per address inside the route. A drawing you
     cannot try without an account is a screenshot. */
  "/diagram",
  /* the Kali arsenal (T117) is the OWNER'S page (T118): reaching this line only means "do not
     redirect to a login form"; the page itself asks the database who is calling
     (src/app/linux/page.tsx → currentUser + isAdmin) and renders a door to everyone else. Keep it
     here so a client who follows the link is told what it is instead of being bounced to /login. */
  "/linux",
  /* the MCP page is a page of instructions: a person deciding whether to connect an agent
     should be able to read it without an account (it stays noindex) */
  "/mcp",
  /* the free-media page is a page of measurements about files this site made: nothing of anyone's
     is in it, and the person it is written for has not signed up yet */
  "/media",
  /* where things run for free: a page of services and their catches. Nothing of anyone's is in it,
     and the person it is written for is exactly the one who has not signed up yet. Indexed on
     purpose — it is the honest answer to "do I need to pay for any of this?". */
  "/free",
  /* the agentic-workflow builder is a text generator that runs in the browser: no account, no key,
     nothing of anyone's — and the person it is for may not have a Zin account at all. */
  "/agentic",
  /* the match window is one page of fixtures: kick-off times, the competition's own link, the
     broadcaster's name. Nothing of anyone's is in it, and the person it is for is the one who just
     said "I want to watch today's match" — asking them to sign in first would be exactly the
     friction the page exists to remove. */
  "/match",
  /* THE FACE (T107). It was behind the sign-in and the front page never mentioned it, so a visitor
     saw a marketing page and no face at all. It is the front door now: the page reads only the
     code's own numbers, and a visitor without an account asks three questions free before the face
     asks them to make one (src/apex/trial.ts). Nothing of anyone's is on the page. */
  "/apex",
  /* ZIN COPILOT (T109). The agent page is the product's own face next to the Face: a visitor has to
     be able to read what it does before being asked for an account, and the download has to work
     for someone who has never heard of this site. Neither page reads anything of anyone's — the
     agent inside still needs a session and says so on the page. */
  "/agent",
  "/download",
  /* THE AGENT TEAM (T147). The page draws a graph that runs on this site's own free router, and a
     visitor has to be able to see the machine before making an account — the whole point of the
     page is that the run is visible. It carries nothing of anyone's: a signed-out visitor is filed
     under a device id, their runs are theirs to read, and the live lane is capped per device
     inside /api/graph (the dry run is free and uncapped, because it calls no model). */
  "/agents",
  /* /managed-agents — « Décris l'objectif, l'équipe d'agents s'occupe du reste » : la même page que
     /agents dans l'esprit, en vitrine publique (constant tables, zéro donnée de qui que ce soit,
     CTA /copilot derrière la connexion). Publique et indexable pour la même raison que /agents. */
  "/managed-agents",
  /* /design-skills — «Skills that make it better» (تكييف Claude Design skills): جداول ثابتة
     وبرومبتات جاهزة، لا بيانات لأحد — نفس فئة /guide و /managed-agents. */
  "/design-skills",
  /* the desk stays behind the account on purpose: it lists the runs of a person's own work, and
     those are read with the account's id. The face is the open door; the desk is the room. */
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  /* Zin Copilot : son propre manifeste (start_url /copilot, icônes zin) — la page /copilot
     elle-même reste derrière la connexion comme /chat ; le manifeste, lui, doit être lisible
     par le navigateur au moment de l’installation et au lancement de l’app. */
  "/copilot.webmanifest",
  /* the content engine (T155): one idea in, thirty pieces out, six rooms that really run. A client
     who is handed this link has to be able to open it and run it, so the page is public; the models
     behind it are the free chain, and the route does its own cap (one run at a time per address,
     twelve an hour). Nothing of anybody's is stored — the run lives in the visitor's browser. */
  "/content",
  /* /automatisation: the anatomy of a workflow, given to clients who arrive with a screenshot of one.
     It reads constant tables and writes nothing. */
  /* /diagnostic: a public tool — the visitor types an address and three agents read it. Public on
     purpose: a diagnostic you must sign in for is a diagnostic nobody runs. */
  /* /atlas: the studio on one sheet — a map, seven layers, five steps and four dated numbers. It
     reads constant tables and writes nothing. */
  /* /guide: the quick reference sheet — five numbered blocks, a mock-up, and nothing that reads
     anyone's data. Public, and printed on one page. */
  /* /architecture: the stack, the loop and the roadmap. Constant tables, links to real pages,
     nothing of anyone's read. */
  "/architecture",
  "/guide",
  "/atlas",
  "/diagnostic",
  "/automatisation",
  /* /delivrabilite and /caracteres: two free tools that read the visitor's own data and store nothing.
     The DNS one does four lookups on our server (rate-limited inside the route, forty an hour per
     address); the character one never leaves the browser. Both are handed to clients as samples. */
  "/delivrabilite",
  "/caracteres",
  /* /perimetre: the scope of work — what we do, half, and never. It is the page a client compares
     with another studio, so it cannot sit behind a login. It reads constant tables, writes nothing. */
  "/perimetre",
  /* /sequence: the e-mail map. It is the page that explains what a campaign is made of, and it is
     handed to a client before he decides — a map behind a login is a map nobody reads. It reads a
     constant table and writes nothing: no account, no stored run, no model call. */
  "/sequence",
  /* the price list (T156): a client who lands on /services must be able to read the offers and send
     a demand without opening an account. The demand is rate-limited inside /api/quote (six an hour
     per address) and written to our own table — nothing of anybody's is read back out. */
  "/services",
  /* /plans (0cz142) : LA page unique des prix — packs, services et abonnements en MAD au même
     endroit. Un client doit pouvoir la lire AVANT de décider, donc avant tout compte : elle ne
     lit que des constantes, n'écrit rien et n'appelle aucun modèle. */
  "/plans",
  /* /orchestration (2026-11-30) : la vitrine de l'équipe d'agents (CrewAI/LangGraph/n8n/RAG/Ollama).
     Page de présentation publique, constantes uniquement — un prospect la lit avant tout compte. */
  "/orchestration",
  /* /connecter (0cz158) : les QR des 47 agents — page publique à montrer/imprimer,
     aucun contenu client, elle ne fait que lier vers /chat?agent=<id>. */
  "/connecter",
  /* /guichet: the desk that answers from the price list. It is the page a client opens BEFORE he
     decides, so it cannot ask for the account he does not have yet — and it has nothing to protect:
     it reads the same constant tables /services prints, writes nothing, calls no model and keeps no
     conversation. The whole answer set is a function of the query string. */
  "/guichet",
  /* /atelier: the seven-stage workflow. Its planning mode is free — two public sources and
     arithmetic, no model, no key — and the page is what a client reads before signing up. Running
     the costly half goes through /api/atelier, which asks for the account itself. */
  "/atelier",
  /* /convert: a deterministic file utility. It calls no model, stores no document in a library and
     applies its own upload, page and per-address limits inside the conversion route. */
  "/convert",
  /* /system: the public control plane. Its report uses only synthetic fixtures and in-memory runs;
     private prompts, files, metrics and production health are deliberately not exposed. */
  "/system",
  /* /ceo uses the existing public graph API; private account/device checkpoints stay owner-scoped. */
  /* Entrée directe (2026-11-20, demande du propriétaire) : /chat est public —
     le visiteur entre tout de suite dans la conversation d'essai (3 questions
     gratuites gardées par cookie signé, aucun compte, rien de personnel).
     Le compte reste proposé DANS le chat pour les modes complets ; il n'est
     plus un mur devant la porte. */
  /* /chat لم يعد هنا (2026-11-23، طلب المالك) : التسجيل أولًا (Google أو
     إيميل) ثم الدخول — الزائر بلا حساب يتحول إلى /login?next=/chat. */
  "/phone-guard",
  "/receptionniste",
  "/production",
  "/robot-polyvalent",
  "/drone-insight",
  "/gestion-locative",
  "/contract-intelligence",
  "/bug-fixer",
  "/persona-clone",
  "/site-agent",
  "/team",
  "/agents-n8n",
  "/lead-catcher",
  "/api/lead-catcher",
  "/site-doctor",
  "/api/site-doctor",
  "/nexus",
  "/api/nexus",
  "/ceo",
  /* /flow (T162d): the workflow board, and the four networks with it — a visitor can open it
     and read the board without an account; the AI step still asks for a session when it runs. */
  "/flow",
  /* /inside (T162): the tour of the studio — what every screen does, what it costs, where it stops.
     It is the page a client reads before deciding, so it cannot be behind the wall it describes. */
  "/inside",
  /* /math (T160): the math-video studio. It draws scenes in canvas and encodes the MP4 with FFmpeg
     in WebAssembly, in the visitor's tab — no model call, no key, no cost. Public for the same reason
     /verify is: the page is the sample, and a sample behind a login is not a sample. */
  "/math",
  /* /verify (T159): the deepfake and cloned-voice check. It runs entirely in the visitor's browser —
     the file is never uploaded, so there is nothing of anyone's on the server to protect, and the
     person it is written for is exactly the one who will not send a private recording to an account
     he has to create first. No model, no key, no quota: the page cannot cost us a cent. */
  "/verify",
  /* /tier1: Multi-tenant SOP, FinOps MAD quota, signed Telegram HITL & SHA-256 execution receipt
     governance console — deterministic, zero model cost, public sample. */
  "/tier1",
  "/hyperstack",
  "/mascot",
  "/paiement",
  "/video-prompt",
  /* لعبة «BNI CASA» — la ville de Casablanca se construit dans le navigateur, aucune donnée serveur */
  "/casablanca",
  /* كازا 3D الحقيقية — OpenGeoWorld (MIT) مكيفة على كازا؛ ملفات static فقط، ماشي بيانات مستخدم */
  "/casablanca/3d",
  /* Maquette Casablanca — hybride Blender GLB (export owner) + three.js;
     placeholder procédural étiqueté DÉMONSTRATION. Public comme /casablanca/3d. */
  "/maquette",
]);

/* API routes that do their own checks: sign-in/up, payment webhooks (signed by the payment
   provider) and the OpenAI-compatible endpoint (its own API keys). */
const PUBLIC_API = [
  /* /api/atelier, mode « plan » : la recherche (fil d'actualité + Wikipédia) et le tri sont
     gratuits, sans modèle et sans clé, donc un visiteur sans compte y a droit — la route pose
     elle-même une limite de dix plans par heure et par adresse. Le mode « exécuter » lance des
     outils qui coûtent : la route exige alors un compte et débite avant de lancer. */
  /* SENTINEL : التقرير الداخلي (مفتاح CRON_SECRET) + API المالك (تتحقق بنفسها) */
  "/api/sentinel",
  /* وكيل Telegram : webhook محمي بالسر + chat_id ديال المالك داخل المسار */
  "/api/telegram/webhook",
  "/api/telegram/hitl",
  "/api/tier1",
  /* تقرير الاكتشافات الأسبوعي : Bearer CRON_SECRET أو المالك، داخل المسار */
  "/api/cron/rapport",
  /* Formulaire lead public de la landing : la route pose ses propres gardes (honeypot, rate limit, validation) */
  "/api/intake/lead",
  "/api/atelier",
  /* deterministic multipart conversion; the route validates the closed target list, signatures,
     sizes and rate limit itself. No account data is read or written. */
  "/api/file-agent/convert",
  /* /api/manifests : les neuf offres telles que le studio se les autorise — prix, outils réels,
     refus, critère d'acceptation. C'est la règle du studio, pas une donnée personnelle : publique
     et gratuite, comme le plan de l'atelier, pour qu'un client puisse vérifier une promesse. */
  "/api/manifests",
  /* /api/events/run : la file des déclencheurs. Elle ne peut pas être gardée par le proxy — un
     ordonnanceur externe n'a pas de cookie — donc c'est la route qui garde (`EVENTS_TOKEN` en
     Bearer, ou une session admin). Elle ne renvoie que des identifiants d'événements. */
  "/api/events",
  /* the search behind /brain: it reads the same corpus the page shows, holds no session state and
     writes nothing — the page cannot work if its own endpoint asks for a login */
  "/api/brain",
  /* aggregated reads of other people's public data: nothing of anyone's in them, and the pages they
     feed have to work signed out */
  "/api/news",
  /* Zin Live: lecture + compteurs ; chaque route du groupe pose ses propres limites dans le code */
  "/api/live/",
  "/api/free",
  "/api/auth/",
  "/api/billing/webhook/",
  "/api/billing/config",
  "/api/billing/checkout",
  "/api/billing/verify",
  "/api/billing/cmi/",
  "/api/v1/",
  "/api/health",
  "/api/pricing",
  "/api/auth/owner-reset",
  /* the deliverability reader behind /delivrabilite: four public DNS lookups on a domain the visitor
     types. It stores nothing, it sends nothing, and it meters itself inside the route (forty an hour
     per address). The page cannot work signed out without it. */
  "/api/deliverability",
  /* the three agents behind /diagnostic: they read a public page six times, READ-ONLY, with the SSRF
     guard in src/diagnostic/fetch-site.ts (public http(s) only, no local host, no private range) and
     a cap of three runs a minute per address. Nothing of anybody's is read or stored: the address is
     not kept, and the report lives in the visitor's browser. Without this the public page cannot
     work signed out. */
  "/api/diagnostic",
  /* the exporter (src/obs/exporter.ts): a monitor has no cookie, so the proxy cannot be the guard
     here — the route is. It answers only with `Authorization: Bearer $METRICS_TOKEN`, or an admin
     session when no token is configured, and what it returns is counters, never a person's text. */
  "/api/metrics",
  /* the video engine's own files (T160): /math is public, and it encodes its MP4 with the same
     FFmpeg build /montage uses — the loader (.js) and the font it burns into subtitles are static
     files with nothing of anyone's in them. Without this the middleware redirects the worker to
     /login and the export dies with "Failed to fetch dynamically imported module". */
  "/ffmpeg/",
  "/fonts/plex",
  /* reading a file's own header is a question about a file, not about a person: the endpoint only
     opens this site's own media, and the /media page it serves is public */
  "/api/media/facts",
  /* a media pipe with a host allowlist: a <video> tag inside the app asks for it
     without a session when the page is a shared link, so it cannot sit behind one */
  "/api/stock/file",
  /* Zin Data: a page published on another origin calls this with fetch, so it cannot sit behind a
     session. The project key and the project's own mode are the check, inside the route. */
  "/api/data/",
  /* the shell kit is a generated text file and a public catalogue: nothing of anyone's in it */
  "/api/shell",
  /* what the voice is about to say, in words: text in, text out — no audio, no key, no quota */
  "/api/voice/spoken",
  /* a voice is a link: the keyless voice needs no account to be used (that is its whole point), and a
     changed voice is arithmetic on a file the caller already has. Nothing of anyone's is stored. */
  "/api/voice/say",
  "/api/voice/shape",
  /* the face's own answer. It is not open-ended: a visitor without an account gets three questions,
     counted in a signed cookie the route reads itself (src/apex/trial.ts), and the billing check
     still runs first — anyone with an account is charged as before. */
  "/api/apex/answer",
  /* the four networks (T162d): the route refuses nothing about a person — it takes a token the
     caller already owns and calls the network with it, or composes the request and stops. It writes
     nothing, stores nothing, and rate-limits itself per address inside the route. Behind a session it
     would be unusable from a workflow that a client runs before signing in. */
  "/api/social/publish",
  /* the posting queue's cron door: a scheduled job has no session, so the account is the token in
     the URL — checked inside the route, in constant time, against the sealed row */
  "/api/publish/due",
  /* and the sink the test button delivers to: it only accepts a body signed with the site secret */
  "/api/publish/sink",
  /* the terminal: the free commands (a quote, a shelf price, a payment split, the command book)
     work signed out so a client can try it in ten seconds; the ones that touch an account — an
     audit, a path, the agent — check the session inside the route */
  "/api/terminal",
  /* the six rooms: no account, no stored run, free models, capped inside the route */
  "/api/content",
  /* a demand for a paid service: validated, rate-limited and written inside the route */
  "/api/quote",
  "/api/gamedev",
  /* the MCP server: other agents connect to it with no account and no cookie, so it cannot sit
     behind a session. It is read-only and rate-limited inside the route (60 calls a minute). */
  "/api/mcp",
  /* the campaign: it sends with the caller's own provider key, holds nothing (the list and the key
     live in the request and are forgotten), and the audit checks that a wrong key costs exactly one
     refusal and no message. A tool a client cannot try before signing up is not a tool. */
  "/api/campaign",
  /* the retrieval layer: it holds nothing of anyone's (a demo corpus, or the text the caller posted
     and which is never stored), needs no key, and a stranger deciding whether this site can retrieve
     should be able to ask it a question. Rate-limited per address inside the route. */
  "/api/rag",
  "/api/rag/anything",
  "/rag",
  /* the deterministic system gate: synthetic fixtures only, no model, network, account or private
     telemetry. It rate-limits itself and never claims production/provider health. */
  "/api/system/check",
  /* the codebook: twelve words that change how the agent works, plus the deterministic self-test that
     proves each one still does something. It carries nothing of anyone's — it is the same list the
     box in the chat reads — and a stranger deciding whether to sign up may read it. */
  "/api/codes",
  /* a piece of music is computed from the query string and nothing else: no account, no key, no
     stored file, no model. A <audio> tag on a shared page must be able to open it, so it is public,
     and the same link is the same audio forever. */
  "/api/music",
  /* the state of the keys this deployment holds — which key is present and what its provider
     answered, never the key itself. The voice panel reads it to explain a silent studio voice,
     and a person deciding whether this site can speak before signing up may read it too. */
  "/api/keys",
  /* the two installers: a zip of two text files, and the door that picks which one. A download
     that needs a login is not a download. */
  "/api/download",
  /* a fixture list is a fact about the world, not a thing of anybody's: the match page and the face
     both read it, and a person who is not signed in should still be able to ask what is on tonight */
  "/api/match",
  /* the mascot is a link somebody pastes in a deck or an email. The drawing is computed from the
     query string, nothing is stored, and there is no model call behind it — so the door that a client
     opens without an account costs this deployment a few milliseconds. */
  "/api/mascot",
  /* the agent team's own endpoint: it does its own check (device or account, and a per-device cap
     on live runs in src/app/api/graph/route.ts). It has to be reachable signed out for the page to
     work at all, exactly like /api/apex/answer — and like it, the cap is the guard, not the door. */
  "/api/graph",
  /* Phone Guard: un appel modèle par message, rien de personne, plafonné dans la route (30/heure/adresse) */
  "/api/phone-guard",
  /* Réceptionniste WhatsApp (démo) : un appel modèle par message, plafonnée dans la route (30/heure/adresse), rien de stocké */
  "/api/receptionniste",
  /* Relais Conseiller Humain WhatsApp : journalise le transfert / alerte Telegram, plafonné dans la route (20/heure/adresse) */
  "/api/handoff",
  /* Agent production & maintenance (démo) : un appel modèle par message, plafonnée dans la route (30/heure/adresse), rien de stocké */
  "/api/production",
  /* Robot Polyvalent : LLM -> intention, validateur déterministe, plafonné dans la route (30/heure/adresse) */
  "/api/robot",
  /* DroneInsight : vision sur image postée, rien de stocké, plafonnée dans la route (20/heure/adresse) */
  "/api/drone",
  /* Gestion locative & syndic (démo) : un appel modèle par message, plafonnée dans la route (30/heure/adresse), rien de stocké */
  "/api/locative",
  /* Contract Intelligence (démo) : texte collé, rien de stocké, plafonnée dans la route (20/heure/adresse) */
  "/api/contract",
  /* Bug Fixer (démo web) : analyse de texte collé, rien de stocké, plafonnée dans la route (20/heure/adresse) */
  "/api/bug-fixer",
  /* Clone Persona (démo) : config bornée côté route, rien de stocké, plafonnée dans la route */
  "/api/persona",
  /* Site Agent : lecture de sites publics + chat ancré, CORS ouvert pour le widget client, plafonnés dans les routes */
  "/api/site-agent/fetch",
  /* Assistant du coin (Site Agent de Zin) : visiteur sans compte aussi, connaissance = catalogues publics du site, plafonnée dans la route */
  "/api/assistant",
  "/api/site-agent/chat",
  /* drawing a website: our own fetches, no key, no model, nothing stored. The cap (40 a day per
     address) is inside the route, the same way /api/graph caps itself; a repository still needs the
     session, because /understand is the heavier reader. */
  "/api/diagram",
  /* the local-model plan: arithmetic and file templates, no network, no model, no key, nothing
     stored. It is public because it is free and because a person who is deciding whether this studio
     is serious should be able to read the thing they would run on their own GPU. */
  "/api/plan",
  /* the site brain: three real readers over one address, merged. Capped per browser per day inside
     the route; a full report behind a login is a report nobody opens before signing up. */
  "/api/brain",
  /* RAG-Anything Multimodal + ChatAgent Multi-Tenant Company Agents & Device Installers (0cz145/0cz146) */
  "/api/rag/anything",
  "/api/company-agents",
  "/api/chatagent",
  "/api/hyperstack",
];

/* Routes that take something other than JSON on purpose: audio and file uploads (multipart), the
   OpenAI-compatible endpoint (its clients send what they like) and the payment webhooks
   (raw bodies signed by the provider). */
/* routes whose body is not JSON: a file (an upload, a voice to change) is not a document, and a
   page on another site still cannot use one to drive a write, because these routes store nothing */
const NOT_JSON = [
  "/api/v1/",
  "/api/billing/webhook/",
  "/api/billing/cmi/",
  "/api/voice/transcribe",
  "/api/voice/shape",
  "/api/rea",
  "/api/file-agent/convert",
  "/api/rag/anything",
  "/api/company-agents",
];

function isPublic(pathname: string): boolean {
  if (PUBLIC_PAGES.has(pathname)) return true;
  /* Portails publics d'agents d'entreprise créés dans ChatAgent (/c/[slug]) */
  if (pathname.startsWith("/c/")) return true;
  if (pathname === "/rag") return true;
  /* the files the download page hands out live under /download/: a zip behind a login is not a zip */
  if (pathname.startsWith("/download/")) return true;
  if (pathname === "/api/v1") return true;
  /* حزمة OpenGeoWorld static (3D المدينة، ماشي شي secret) — CORS/وصول عام مثل باقي الودجات */
  if (pathname.startsWith("/opengeoworld")) return true;
  return PUBLIC_API.some((prefix) => pathname.startsWith(prefix));
}

export async function proxy(request: NextRequest, event?: { waitUntil: (p: Promise<unknown>) => void }) {
  const { pathname } = request.nextUrl;

  /* Pages published from the chat are public links. Their own domain
     (SITES_ORIGIN) serves nothing else, so the app never runs there. */
  if (pathname.startsWith("/p/")) return NextResponse.next();
  /* The pieces of an installable page (manifest + generated icons) are exactly as public as the
     page itself: read-only Blob, nothing about anybody. The injected <link> is relative, so on
     the sites host the app serves it too; on the app host it would otherwise hit the 401 gate. */
  if (pathname.startsWith("/api/pwa/")) return NextResponse.next();
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  if (SITES_HOST && host === SITES_HOST) return new NextResponse("Not found", { status: 404 });

  /* SENTINEL (2026-11-23) — الوكيل الدفاعي : كشف الاختراق قبل أي شيء آخر.
     يحظر الـ IP المتجاوز للعتبة، يصطاد المصيدة، ويرسل تقريرًا داخليًا
     (حفظ في DB + تنبيه Telegram) بلا إبطاء الطلب. صفحات المالك مستثناة
     حتى يقدر يفك الحظر. */
  /* إخفاء ZINJAN (2026-11-23، طلب المالك) : صفحات SENTINEL ما بقاتش تبان
     في الموقع الرئيسي « من الجدر » — العميل كيتحول للشات، والخدمة تعيش
     في موقع zinjan المستقل + أوامر الشات السرية. الـ API كتبقى خدامة
     (موقع zinjan والعملاء كيستعملوها). */
  if (["/sentinel", "/sentinel-service", "/sentinel-register", "/sentinel-dashboard"].includes(pathname)) {
    return NextResponse.redirect(new URL("/chat", request.url));
  }

  const sentinelExempt = pathname === "/sentinel" || pathname.startsWith("/api/sentinel");
  if (!sentinelExempt) {
    const ip = clientIpFrom(request.headers);
    if (ip && isBlocked(ip)) {
      return new NextResponse("Blocked by SENTINEL — contact the site owner if this is a mistake.", { status: 403 });
    }
    const userAgent = request.headers.get("user-agent") ?? "";
    const threats = analyzeRequest({ method: request.method, pathname, search: request.nextUrl.search, userAgent });
    if (request.method === "POST" && (pathname === "/api/auth/login" || pathname === "/api/auth/signup")) {
      if (recordLoginAttempt(ip)) threats.push({ kind: "bruteforce", severity: "high", score: 12, detail: "Too many auth attempts (brute force)" });
    }
    if (threats.length > 0) {
      const verdict = recordThreats(ip, threats);
      const top = threats.reduce((a, b) => (b.score > a.score ? b : a), threats[0]);
      const payload = { ip, kind: top.kind, severity: top.severity, score: verdict.total, detail: threats.map((t) => t.detail).join("; "), path: `${pathname}${request.nextUrl.search}`.slice(0, 300), userAgent, blocked: verdict.blocked };
      const report = fetch(`${request.nextUrl.origin}/api/sentinel/report`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-sentinel-key": process.env.CRON_SECRET ?? "" },
        body: JSON.stringify(payload),
      }).catch(() => null);
      if (event?.waitUntil) event.waitUntil(report); else void report;

      if (isHoneypot(pathname)) {
        /* المصيدة كتجاوب عادي باش ما يعرفش المهاجم أنه مكتشف — بيانات وهمية. */
        return new NextResponse("APP_ENV=production\nAPP_DEBUG=false\nDB_HOST=localhost\n# nothing to see here\n", { status: 200, headers: { "content-type": "text/plain" } });
      }
      if (verdict.blocked || top.severity === "high") {
        return new NextResponse("Forbidden — SENTINEL flagged this request.", { status: 403 });
      }
      /* « الضربة » الدفاعية الثانية : الإبطاء (tarpit). طلب مشبوه متوسط
         كيتعطل ثواني — الماسح الآلي كيخسر الوقت والمال، والعميل الحقيقي
         ما كيحس بوالو لأنه ما كيديرش طلبات مشبوهة. */
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  /* Le site s'ouvre directement sur le chat, comme ChatGPT/Claude : un client qui
     arrive sur la racine tombe sur la conversation (essai gratuit, puis compte),
     pas sur une page vitrine. L'ancienne page d'accueil reste dans le code
     (src/app/page.tsx) mais n'est plus servie à la racine. */
  /* Page d'entrée NEON (2026-11-23, demande du propriétaire) : le client voit
     d'abord la landing (style FUTURA/Meteonets), puis le bouton principal le
     mène droit au chat — aucun mur de connexion. Un visiteur déjà connecté
     va, lui, directement au chat (bloc ci-dessous). */

  /* The landing page is cached for everyone; a visitor who is already signed in is sent to their
     dashboard here, in the proxy, where the cookie is read anyway — the page itself stays a static
     document that the edge can keep. */
  if (pathname === "/" && (request.cookies.get(SESSION_COOKIE)?.value ?? "")) {
    const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
    if (session) return NextResponse.redirect(new URL("/chat", request.url));
  }

  /* Un compte déjà connecté n'a rien à faire devant le formulaire. Même vérification que pour la
     page d'accueil : la signature du cookie seulement (`readSession` est un HMAC, sans base), donc
     ça ne coûte rien au premier octet. Et ça ne peut pas boucler : un cookie périmé échoue la
     vérification et le formulaire s'affiche normalement, au lieu de renvoyer vers /home qui
     renverrait ici. C'est ce qui permet à /login et /signup de rester des pages en cache. */
  if ((pathname === "/login" || pathname === "/signup") && (request.cookies.get(SESSION_COOKIE)?.value ?? "")) {
    const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
    if (session) return NextResponse.redirect(new URL("/chat", request.url));
  }

  if (!isPublic(pathname)) {
    /* Everything else needs an account. The signature is checked here; the route handlers
       then check the account itself (ban, signed out everywhere). */
    const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value).catch(() => null);
    if (!session) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Sign in to continue.", code: "auth" }, { status: 401 });
      }
      if (request.method === "GET") {
        const url = request.nextUrl.clone();
        url.pathname = "/login";
        url.search = "";
        if (pathname !== "/home") url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
        return NextResponse.redirect(url);
      }
      return new NextResponse("Sign in first", { status: 401 });
    }
  }

  /* A body means JSON: form-encoded and text/plain posts are refused, so a page on another
     site cannot quietly drive our write endpoints. Bodyless POSTs (sign-out) still pass. */
  if (pathname.startsWith("/api/") && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    const hasBody = Number(request.headers.get("content-length") ?? "0") > 0 || Boolean(request.headers.get("transfer-encoding"));
    const type = request.headers.get("content-type") ?? "";
    if (hasBody && !NOT_JSON.some((prefix) => pathname.startsWith(prefix)) && !/^application\/(json|[\w.+-]+\+json)\b/i.test(type)) {
      return NextResponse.json({ error: "Send JSON: Content-Type application/json.", code: "content-type" }, { status: 415 });
    }
  }

  /* Old links: the studio used to be the home page and /router the dashboard. */
  if (pathname === "/studio/") return NextResponse.redirect(new URL("/studio", request.url));

  /* API routes mint their own device cookie where they need one. */
  if (pathname.startsWith("/api/")) return NextResponse.next();
  /* the studio is behind the sign-in wall: a crawler that follows a link to it lands on a
     redirect, and a redirect in the index is a bad result — say "do not index" outright */
  const privatePage = !isPublic(pathname);
  /* A public page stays a cacheable document: no Set-Cookie, or the edge would have to treat every
     copy as one visitor's. The device cookie is minted on the first visit to the studio instead. */
  if (!privatePage) return NextResponse.next();
  const { deviceId, minted } = resolveDeviceId(request.cookies.get(DEVICE_COOKIE)?.value);
  if (!minted) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.cookies.set(DEVICE_COOKIE, deviceId, DEVICE_COOKIE_OPTIONS);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|json|txt|xml|zip|py|md|js)$).*)"],
};
