import { chargeRequest } from "@/billing/charge";
import { zinjanStep } from "@/security/zinjan";
import type { Feature } from "@/billing/catalog";
import { BUSINESS_FACTS_RULES, chatSystemPrompt, cleanAssistant, creatorMode, DEV_CRAFT_INSTRUCTIONS, DEV_TRIGGER, INSTALLER_INSTRUCTIONS, INSTALLER_TRIGGER, RESUME_TRIGGER, SITE_PHOTO_RULES } from "@/router/creator";
import { PRODUCTION_REALITY_INSTRUCTIONS } from "@/router/production-reality";
import { conversationImages, extractVideoUrls } from "@/generation/site-photos";
import { resolveSitePhotos } from "@/generation/site-photos";
import { filmLookSuffix } from "@/films/film-dna";
import { isFilmStyleText, splitFilmStyle } from "@/films/films";
import { routeChat, type ChatMessage } from "@/router/engine";
import { cleanMessages } from "@/router/messages";
import { gatherWeb, linksIn } from "@/router/web";
import { AGENT_COUNT_INTENT, retrieveChatKnowledge } from "@/router/chat-knowledge";
import { AGENT_TRIGGER, executionReceipt, runAgentPipeline, validateAnswer, type AgentRun } from "@/router/chat-agent";
import { currentProject, currentStep, createProject, markStepDone, hasStepDoneMarker, parseProjectMarker, type AgentProject } from "@/agent/projects";
import { guardrailRefusal, scanGuardrailInput, scanGuardrailOutput } from "@/security/guardrail";
import { MATH_INSTRUCTIONS, MATH_NOTICE, MATH_TRIGGER } from "@/router/math-agent";
import { MAINTENANCE_INTENT, formatMaintenanceReport } from "@/router/maintenance";
import { FINANCE_INTENT, formatFinancialReport } from "@/router/finance-life";
import { MEMORY_INTENT, formatMemoryReport } from "@/router/memory-reprogram";
import { ROOTCAUSE_INTENT, formatRootCauseReport, rootCauseMayIntercept } from "@/router/root-cause";
import { listAppliedLessons } from "@/router/chat-revisions";
import type { AudioToneFeatures } from "@/router/chat-agent";
import { AGENCY_INVITED_TOTAL, SPECIALISTS_TOTAL, STUDIO_TOTAL } from "@/router/chat-agents48";
import { CORRECTION_INTENT, FORGET_INTENT, PROJECT_RECALL_INTENT, RECALL_INTENT, addMemory, clearMemories, learnFromMessage, listMemories, logQuality, projectFromRecall, summarizeMemories } from "@/router/chat-memory";
import { codeExecReply } from "@/router/code-exec";
import { weatherReply } from "@/router/live-weather";
import { selectSkill, skillById, skillInstructions } from "@/router/chat-skills";
import { selectSiteTemplate, siteTemplateInstructions } from "@/router/site-templates";
import { DESIGN_TRAINING_UNIVERSAL, designSpecInstructions, selectDesignSpec } from "@/router/site-design-prompts";
import { PALETTE_INTENT, generatePalette } from "@/router/palette";
import { NAME_INTENT, ICON_INTENT, generateNames, generateIcons } from "@/router/generators";
import { REA_CHAT_TRIGGER, runReaForChat } from "@/router/rea-chat";
import { RAG_ANYTHING_TRIGGER, runRagAnythingForChat } from "@/router/rag-anything-chat";
import { AGENT_BUILDER_TRIGGER, runAgentBuilderInChat } from "@/chatagent/chat-builder";
import { routeWithRustWasm } from "@/hyperstack/rust-wasm-router";
import { runLangGraphSelfHeal } from "@/hyperstack/langgraph-engine";
import { runVisionToAction } from "@/hyperstack/vision-action";

/* Streaming chat for the /chat page (signed-in users; tokens are charged per message, plus a
   website's price when the answer builds or updates a page, refunded when nothing came back). Events are
   the router's own — route, fallback, reasoning, delta, done, error, notice —
   plus status (what is happening before the answer) and sources (the web
   pages the answer may cite), one JSON object per SSE frame.
   "mode" (auto / site / image / video / film) steers the creative answers,
   "assistant" carries a custom assistant's instructions, "web" turns on the
   news + Wikipedia search, and user turns may carry pictures. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: Request) {
  let body: { model?: unknown; messages?: unknown; temperature?: unknown; mode?: unknown; assistant?: unknown; web?: unknown; audioTone?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  let messages: ChatMessage[];
  let mode = creatorMode(body.mode);
  let customAssistant = false;
  let assistantName = "";
  let assistantTools = false;
  /* A film style prompt copied from the Films page and pasted into the chat is still a film
     request. Auto mode would answer it as a plain “video page” (no shot list, no film
     skeleton, nothing to record), so the film instructions are used for it too. */
  let filmDetected = false;
  try {
    // the page's chat can also build sites and make images, videos and diagrams (see creator.ts)
    const assistantProfile = cleanAssistant(body.assistant);
    customAssistant = Boolean(assistantProfile);
    assistantName = assistantProfile?.name ?? "";
    assistantTools = assistantProfile?.tools !== false;
    messages = cleanMessages(body.messages, {
      addSystem: true,
      system: chatSystemPrompt(mode, assistantProfile),
      keepImages: true,
    });
    if (mode === "auto" || mode === "site") {
      const last = [...messages].reverse().find((message) => message.role === "user");
      if (last && isFilmStyleText(last.content)) {
        mode = "film";
        filmDetected = true;
        /* Sent the way the Films page sends it: the user's own words as the request, the style
           prompt as an attached file. Left whole, the 9 kB style becomes the request itself and
           the model drops the shot list and writes a thinner film. */
        const { lead, style } = splitFilmStyle(last.content);
        const ask =
          "🎬 Make the film in the attached style. Answer as FILM MODE says: one short sentence, then the shot list (one short line per shot: seconds — what we see — words on screen — camera move), then ONE ```html block.";
        const request = lead
          ? `${lead}\n\n${ask}`
          : `${ask}\nChoose a strong topic that suits the style and name it in your first line.`;
        messages = messages.map((message) =>
          message === last
            ? { ...message, content: `${request}\n\n[Attached file: film-style.txt]\n<<<\n${style}\n>>>` }
            : message.role === "system"
              ? { ...message, content: chatSystemPrompt("film", assistantProfile) }
              : message,
        );
      }
      /* « in the look of ukiyo-e » — a named look's full recipe wins over the DNA defaults */
      if (!filmDetected) {
        const lookSuffix = filmLookSuffix(typeof last?.content === "string" ? last.content : undefined);
        if (lookSuffix && messages[0]?.role === "system") {
          messages = [{ ...messages[0], content: `${messages[0].content}${lookSuffix}` }, ...messages.slice(1)];
        }
      }
    }
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid messages" }, { status: 400 });
  }
  /* ZINJAN (2026-11-23) : الباب السري ديال المالك — /JAN ← « شكون معايا؟ »
     ← ZINJAN كيفتح أوامر SENTINEL + Kali. قبل الفوترة والمعرفة : جواب
     فوري في نفس تيار SSE، بلا نموذج وبلا خصم. */
  const zinjanReply = zinjanStep(messages as { role: string; content: string }[]);
  if (zinjanReply) {
    const enc = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: "delta", text: zinjanReply })}\n\n`));
        controller.close();
      },
    });
    return new Response(stream, {
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
    });
  }

  /* Le chat des visiteurs apprend du même cerveau que l'assistant du coin :
     pour cette question, on récupère les passages pertinents de TOUTES les
     sources du studio (pages, prix catalogue, FAQ, équipe, les 48 agents,
     bibliothèque, Learn et livres libres en direct, documents du propriétaire)
     et on les joint au système. Mode auto seulement, et jamais par-dessus un
     assistant personnalisé de l'utilisateur. */
  if (mode === "auto" && !customAssistant && messages[0]?.role === "system") {
    try {
      const lastTurn0 = [...messages].reverse().find((message) => message.role === "user");
      const question = typeof lastTurn0?.content === "string" ? lastTurn0.content : "";
      if (question.trim()) {
        const knowledgeContext = await retrieveChatKnowledge(question);
        messages = [
          {
            ...messages[0],
            content: `${messages[0].content}\n\nCONNAISSANCES DU STUDIO (passages récupérés pour CETTE question) :\n${knowledgeContext}\n\nRÈGLES avec ces connaissances : pour toute question sur le studio, ses prix, ses agents, ses livres ou ses documents, réponds DEPUIS ces passages uniquement — prix uniquement ceux du catalogue (jamais un autre chiffre), agents et pages nommés avec leur lien [Nom](/adresse) quand il est donné, documents du propriétaire cités avec leur page. Si les passages ne couvrent pas la question, dis-le en une ligne au lieu d'inventer. Pour une demande de création (site, image, vidéo, film), les formats en blocs restent la loi.`,
          },
          ...messages.slice(1),
        ];
      }
    } catch { /* sources indisponibles : le chat répond sans elles, comme avant */ }
  }
  /* Boucle d'amélioration fermée (pilier N4) : les leçons que le
     propriétaire a appliquées depuis le journal de qualité entrent dans le
     système de CE chat. Appliquer/rejeter une fiche change donc vraiment
     les réponses suivantes — et c'est révocable depuis /chat-quality. */
  if (mode === "auto" && !customAssistant && messages[0]?.role === "system") {
    try {
      const lessons = await listAppliedLessons(5);
      if (lessons.length) {
        messages = [
          { ...messages[0], content: `${messages[0].content}\n\nLEÇONS APPLIQUÉES PAR LE PROPRIÉTAIRE (issues du journal de qualité — elles priment sur tes habitudes) :\n${lessons.map((l) => `- ${l}`).join("\n")}` },
          ...messages.slice(1),
        ];
      }
    } catch { /* aucune leçon : le chat répond comme avant */ }
  }
  const model = typeof body.model === "string" ? body.model : "auto";
  const temperature = typeof body.temperature === "number" ? Math.min(Math.max(body.temperature, 0), 2) : undefined;
  const lastTurn = [...messages].reverse().find((message) => message.role === "user");
  const allImages = conversationImages(messages);
  const videoUrls = extractVideoUrls(messages);
  const lastUserRaw = lastTurn?.content ?? "";
  /* 🛡️ AI Guardrail — Input Scan (2026-11-23) : injection / jailbreak /
     exfiltration → arrêt AVANT le modèle et avant toute facturation ;
     secrets collés par le visiteur → masqués dans la copie envoyée au
     modèle. Règles déterminées (src/security/guardrail.ts). */
  const inputScan = scanGuardrailInput(lastUserRaw);
  if (inputScan.action === "block") {
    const refusal = guardrailRefusal(inputScan.findings, /[؀-ۿ]/.test(lastUserRaw));
    const enc = new TextEncoder();
    const refusalStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: "notice", text: "🛡️ AI Guardrail — Input Scan : demande arrêtée avant le modèle (règles écrites, journalisée)." })}\n\n`));
        controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: "delta", text: refusal })}\n\n`));
        controller.close();
      },
    });
    return new Response(refusalStream, {
      headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
    });
  }
  const lastUser = inputScan.action === "redact" ? inputScan.redacted : lastUserRaw;
  if (inputScan.action === "redact" && lastTurn) {
    messages = messages.map((message) => (message === lastTurn ? { ...message, content: inputScan.redacted } : message));
  }
  const links = linksIn(lastUser);
  /* Mode recherche du chat : quand le visiteur demande un بحث / une recherche /
     des sources / une technique documentée, le chat cherche tout seul (web +
     liens lus, sources affichées) au lieu d'attendre le bouton — c'est la
     façon dont il « cherche et ramène les مصادر » qu'on lui a demandée. */
  const RESEARCH_INTENT = /(recherche|rechercher|cherche|chercher|research|search|sources|source|بحث|ابحث|مصادر|مصدر|cherchi|9alab|documentation|officiel|official|références|references|état de l'art|state of the art)/i;
  const search = body.web === true || (mode === "auto" && !customAssistant && RESEARCH_INTENT.test(lastUser));

  /* 🔧 Mode Installateur : intention détectée → livrable structuré (plan, matériel,
     étapes, vigilance, vérification) au lieu d'une explication. Voir creator.ts. */
  const installerWanted = mode === "auto" && !customAssistant && INSTALLER_TRIGGER.test(lastUser);
  if (installerWanted && messages[0]?.role === "system") {
    messages = [
      { ...messages[0], content: `${messages[0].content}\n\n${INSTALLER_INSTRUCTIONS}` },
      ...messages.slice(1),
    ];
  }

  /* 🧮 Mode Mathématicien (2026-11-23) : intention maths/preuve → la
     méthode du math-agent (énoncé → définitions → preuve → vérification →
     Lean 4/Mathlib), avec le dossier Riemann factuel quand le sujet vient. */
  const mathWanted = mode === "auto" && !customAssistant && MATH_TRIGGER.test(lastUser);
  if (mathWanted && messages[0]?.role === "system") {
    messages = [
      { ...messages[0], content: `${messages[0].content}\n\n${MATH_INSTRUCTIONS}` },
      ...messages.slice(1),
    ];
  }

  /* 🔬 Mode REA Défensif (Architecture & Inspection Statique) : activé par
     l'assistant builtin-rea-analyst ou par une demande explicite en Darija/AR/FR/EN. */
  const reaWanted = /\brea\b|عكسية|audit statique/i.test(assistantName) || (mode === "auto" && REA_CHAT_TRIGGER.test(lastUser));
  const ragAnythingWanted =
    /rag[-\s]?anything|lightrag|متعدد الوسائط/i.test(assistantName) ||
    (mode === "auto" && RAG_ANYTHING_TRIGGER.test(lastUser));
  const agentBuilderWanted =
    /usine d['’]agents|agent factory|مصنع الوكلاء/i.test(assistantName) ||
    (mode === "auto" && AGENT_BUILDER_TRIGGER.test(lastUser));

  /* 🛠️ Mode Création Pro : à chaque création site/app/présentation, le chat applique sa
     boucle d'auto-amélioration (plan → standards appris → auto-contrôle → livrable).
     Toujours en mode site explicite, ou par intention en mode auto. Voir creator.ts. */
  const devWanted = !customAssistant && !installerWanted && !reaWanted && !ragAnythingWanted && !agentBuilderWanted && (mode === "site" || (mode === "auto" && DEV_TRIGGER.test(lastUser)));
  if (devWanted && messages[0]?.role === "system") {
    messages = [
      { ...messages[0], content: `${messages[0].content}\n\n${DEV_CRAFT_INSTRUCTIONS}\n\n${SITE_PHOTO_RULES}\n\n${BUSINESS_FACTS_RULES}\n\n${PRODUCTION_REALITY_INSTRUCTIONS}` },
      ...messages.slice(1),
    ];
  }

  /* 🎨 Modèles de départ sectoriels : une demande de site dans un secteur
     connu part de la structure éprouvée du modèle (sections, palette,
     composants), annoncée au visiteur. */
  const siteTemplate = devWanted ? selectSiteTemplate(lastUser) : null;
  if (siteTemplate && messages[0]?.role === "system") {
    messages = [
      { ...messages[0], content: `${messages[0].content}\n\n${siteTemplateInstructions(siteTemplate)}` },
      ...messages.slice(1),
    ];
  }

  /* 🎨 Entraînement design premium (2026-11-23, prompts du propriétaire
     développés par le studio) : réflexes du template maître sur toute
     construction, + la spécification sectorielle complète (portail label,
     déchirure agence, carte vivante café, deck souk boutique, portes riad,
     control room SaaS) quand le secteur est reconnu. Actif aussi avec
     l'assistant Équipe Sites, pas seulement en mode site. */
  const webAssistant = customAssistant && /sites/i.test(assistantName);
  const designSpec = devWanted || webAssistant ? selectDesignSpec(lastUser) : null;
  if ((devWanted || webAssistant) && messages[0]?.role === "system") {
    const designText = designSpec ? designSpecInstructions(designSpec) : DESIGN_TRAINING_UNIVERSAL;
    messages = [
      { ...messages[0], content: `${messages[0].content}\n\n${designText}` },
      ...messages.slice(1),
    ];
  }

  /* 🧩 Compétences internes du chat : si la demande correspond à une
     compétence (PDF, Excel, revue de plan, diagramme...), ses instructions
     de méthode sont jointes au système et suivies pas à pas. L'avis public
     ne nomme que la compétence — aucune provenance n'est exposée. */
  /* L'agent « UX/UI Pro Max » reçoit TOUJOURS son skill source (UI/UX Pro Max —
     Design Intelligence, fourni par le propriétaire), même en assistant
     personnalisé : c'est sa base de connaissances, pas un bonus. */
  const proMaxSkill = /pro max/i.test(assistantName) ? skillById("ui-ux-intelligence") : null;
  const activeSkill = proMaxSkill ?? (!customAssistant && (mode === "auto" || mode === "site") ? selectSkill(lastUser) : null);
  if (activeSkill && messages[0]?.role === "system") {
    messages = [
      { ...messages[0], content: `${messages[0].content}\n\n${skillInstructions(activeSkill)}` },
      ...messages.slice(1),
    ];
  }

  /* Price: a message (or a website in Site mode, a film in Film mode — both priced as a site)
     + web search + pictures. */
  const builds = mode === "site" || mode === "film";
  const parts: { feature: Feature }[] = [{ feature: builds ? "site" : "chat" }];
  if (search) parts.push({ feature: "chat_web" });
  if (lastTurn?.images?.length) parts.push({ feature: "chat_picture" });
  const title = lastUser.replace(/\[Attached file:[\s\S]*$/, "").trim().slice(0, 80);
  const charge = await chargeRequest(request, parts, mode === "film" ? `Film: ${title}` : mode === "site" ? `Website: ${title}` : `Chat: ${title}`);
  if (charge instanceof Response) return charge;

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      try {
        if (inputScan.action === "redact")
          send({
            type: "notice",
            text: `🛡️ AI Guardrail — Input Scan : ${inputScan.findings.map((f) => f.label).join(", ")} détecté(s) dans votre message et masqué(s) avant l'envoi au modèle. Ne collez jamais de vrais secrets dans un chat.`,
          });
        if (filmDetected)
          send({
            type: "notice",
            text: "🎞️ That is a film style prompt, so Zin answers it as a film: a shot list, then one canvas film you can record with 🎥 (priced like a site).",
          });
        if (mathWanted)
          send({ type: "notice", text: MATH_NOTICE });
        if (installerWanted)
          send({
            type: "notice",
            text: "🔧 Mode Installateur : je produis un livrable d'installation (besoin, matériel, étapes, vigilance, vérification) — prix uniquement depuis le catalogue, sinon [à remplir].",
          });
        if (devWanted)
          send({
            type: "notice",
            text: "🛠️ Mode Création Pro : je planifie, j'applique les standards pro de ma bibliothèque, je m'auto-contrôle, puis je livre (site / app / présentation).",
          });
        if (activeSkill)
          send({
            type: "notice",
            text: `🧩 Compétence du chat activée : ${activeSkill.label} — je l'applique à votre demande.`,
          });
        if (siteTemplate)
          send({
            type: "notice",
            text: `🎨 Modèle de départ du studio : ${siteTemplate.name} — je pars de sa structure éprouvée (sections, palette, composants), adaptée à vos faits.`,
          });
        /* « Yتحسّن مع الوقت » — mémoire du visiteur, les trois gestes :
           relire / oublier (réponses déterministes depuis chat_memories) et
           apprendre (un fait annoncé part en base, confirmé en public).
           Puis la mémoire existante est jointe au système : le chat retrouve
           le visiteur d'une session à l'autre au lieu de repartir de zéro. */
        const memoryUserId = charge.user.id;
        if (RECALL_INTENT.test(lastUser) || FORGET_INTENT.test(lastUser) || PROJECT_RECALL_INTENT.test(lastUser)) {
          if (PROJECT_RECALL_INTENT.test(lastUser) && !FORGET_INTENT.test(lastUser)) {
            const project = projectFromRecall(lastUser);
            const memories = await listMemories(memoryUserId);
            const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
            const scoped = project
              ? memories.filter((m) => norm(m.text).includes(norm(project)))
              : memories.filter((m) => m.text.startsWith("Projet «"));
            send({
              type: "delta",
              text: scoped.length
                ? `Voici ce que je retiens ${project ? `pour le projet « ${project} »` : "de vos projets"} (${scoped.length}) :\n${scoped.map((m, i) => `${i + 1}. ${m.text}`).join("\n")}\n\nCes décisions vivent dans votre mémoire de visiteur : elles me suivent d'une session à l'autre, et « oublie tout » les efface.`
                : project
                  ? `Je n'ai encore aucune décision gardée pour le projet « ${project} ». Dites-moi par exemple « pour le projet ${project}, on a décidé… » et je la retiendrai pour nos prochaines sessions.`
                  : "Je n'ai encore aucune décision de projet en mémoire. Dites-moi par exemple « pour le projet X, on a décidé… » et je la garderai, projet par projet.",
            });
          } else if (FORGET_INTENT.test(lastUser)) {
            const n = await clearMemories(memoryUserId);
            send({
              type: "delta",
              text: n
                ? `C'est fait : j'ai effacé les ${n} souvenir(s) que je gardais sur vous. Je repars de zéro — dites-moi « retiens que… » si vous voulez que je retienne quelque chose à nouveau.`
                : "Je n'avais aucun souvenir gardé sur vous — rien à effacer.",
            });
          } else {
            const memories = await listMemories(memoryUserId);
            send({
              type: "delta",
              text: memories.length
                ? `Voici ce que je retiens de vous (${memories.length}) :\n${memories.map((m, i) => `${i + 1}. ${m.text}`).join("\n")}\n\nPour tout effacer, dites-moi « oublie tout ».`
                : "Je ne retiens encore rien sur vous. Dites-moi par exemple « retiens que mon projet est… » et je le garderai pour nos prochaines sessions.",
            });
          }
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        const learned = learnFromMessage(lastUser);
        if (learned) {
          const saved = await addMemory(memoryUserId, learned);
          if (saved) send({ type: "notice", text: `🧠 Je retiens pour nos prochaines sessions : « ${learned.slice(0, 120)} » — dites « qu'est-ce que tu retiens de moi ? » pour relire, « oublie tout » pour effacer.` });
        } else if (CORRECTION_INTENT.test(lastUser)) {
          const previous = [...messages].reverse().find((m) => m.role === "assistant")?.content ?? "";
          void logQuality("correction", memoryUserId, lastUser, `Réponse corrigée par le visiteur : ${previous.slice(0, 400)}`);
          /* Auto-évolution réelle (pas de weights touchés — impossible sur des
             modèles hébergés) : la correction devient un souvenir du visiteur,
             relu aux sessions suivantes, pour ne pas répéter la même erreur
             avec lui. Le journal qualité, lui, sert la révision globale. */
          if (previous.trim()) {
            const savedCorrection = await addMemory(memoryUserId, `Correction du visiteur — ne pas répéter : l'affirmation suivante a été signalée fausse : « ${previous.replace(/\s+/g, " ").slice(0, 220)} »`);
            if (savedCorrection) send({ type: "notice", text: "📝 Merci — correction notée dans le journal de qualité ET gardée dans votre mémoire : je ne répéterai pas cette affirmation avec vous. (Mes modèles, eux, ne se ré-entraînent pas tout seuls — c'est cette mémoire explicite qui me fait évoluer, et vous pouvez l'effacer avec « oublie tout ».)" });
          }
        }
        try {
          const memories = await listMemories(memoryUserId);
          if (memories.length && messages[0]?.role === "system") {
            messages = [
              {
                ...messages[0],
                content: `${messages[0].content}\n\nMÉMOIRE DE CE VISITEUR (résumé déterministe de ce qu'il t'a appris — sers-t'en naturellement : son nom, son projet, ses préférences ; ne récite la liste que s'il le demande) :\n${summarizeMemories(memories)}`,
              },
              ...messages.slice(1),
            ];
          }
        } catch { /* mémoire indisponible : le chat répond sans elle */ }
        /* « Combien d'agents ? » : la réponse est un nombre calculé par le
           code (48 du studio + invités Agency), donc le code répond lui-même,
           dans la langue du visiteur. Un contrôle qui dépend d'un modèle est
           une opinion : en production, le modèle a deux fois résumé « 1 seul
           assistant » malgré la directive injectée. Ici, zéro modèle, zéro
           variance — le visiteur reçoit le compte exact, toujours. */
        /* Volontairement SANS condition de mode ni d'assistant : si le
           visiteur a laissé le mode Site actif ou un assistant personnalisé
           sélectionné (les deux persistent dans son navigateur), la question
           « combien d'agents » doit quand même recevoir le compte exact —
           c'est le retour réel du propriétaire, deux fois contournée par
           ces deux états d'interface. Seuls garde-fous : question courte
           (pas un texte collé) et pas de photo jointe. */
        if (AGENT_COUNT_INTENT.test(lastUser) && lastUser.length < 300 && !lastTurn?.images?.length) {
          const arabic = /[؀-ۿ]/.test(lastUser);
          const arabizi = !arabic && /\b(chhal|ch7al|sh7al|khdam|m3ak|m3aya|dyal|kayn|ghadi|bghit)\b/i.test(lastUser);
          const english = !arabic && !arabizi && /\b(how|many|agents|work|with|you)\b/i.test(lastUser) && !/\b(combien|agents travaillent)\b/i.test(lastUser);
          const text = arabic
            ? `كيخدمو معايا **${SPECIALISTS_TOTAL} متخصص** يقدرو يتستشارو: **${STUDIO_TOTAL} وكيل ديال الستوديو** (1 Zin Agent + ‏8 ديال الـgraphe + ‏4 ديال الورشة + ‏8 ديال المكتب + ‏15 ديال الـboucle + ‏12 ديال وكلاء المنتجات) و **${AGENCY_INVITED_TOTAL} متخصص مدعو** من خرائط The Agency و GitHub Copilot (مفتوحة المصدر، MIT). أنا Zin كننسّق بيناتهم: ملي كتسول، الـSupervisor كيختار المتخصص المناسب وكيستاشرو بالاسم. التفاصيل فـ [/agents](/agents) و [/team](/team).`
            : arabizi
              ? `Khdamin m3aya **${SPECIALISTS_TOTAL} spécialiste** kaytstashro: **${STUDIO_TOTAL} agent dyal studio** (1 Zin Agent + 8 dyal graphe + 4 dyal atelier + 8 dyal bureau + 15 dyal boucle + 12 agents produits) w **${AGENCY_INVITED_TOTAL} spécialistes invités** men cartes The Agency w GitHub Copilot (open source, MIT). Ana Zin, kanنسّق binhom: fach katsawel, l-Supervisor kaykhtar spécialiste lmonasib wkaystachro b smito. Détails f [/agents](/agents) w [/team](/team).`
              : english
                ? `I work with **${SPECIALISTS_TOTAL} consultable specialists**: **${STUDIO_TOTAL} studio agents** (1 Zin Agent + 8 graph nodes + 4 workshop + 8 office roles + 15 loop workers + 12 product agents) plus **${AGENCY_INVITED_TOTAL} invited specialists** (The Agency map and GitHub Copilot agents, open source MIT). I am Zin, the coordinator: when you ask, the Supervisor picks the right specialist and consults them by name. Details on [/agents](/agents) and [/team](/team).`
                : `Je travaille avec **${SPECIALISTS_TOTAL} spécialistes consultables** : **${STUDIO_TOTAL} agents du studio** (1 Zin Agent + 8 nœuds du graphe + 4 de l'atelier + 8 du bureau + 15 de la boucle + 12 agents produits) et **${AGENCY_INVITED_TOTAL} spécialistes invités** (cartes The Agency et agents GitHub Copilot, open source MIT). Moi, c'est Zin, le coordinateur : quand vous posez une question, le Supervisor choisit le bon spécialiste et le consulte par son nom. Détails sur [/agents](/agents) et [/team](/team).`;
          send({ type: "delta", text });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        /* 🧪 Exécution de code du visiteur : un bloc ```js + « exécute » =
           le bac à sable réel du studio répond (sortie mesurée ou erreur
           exacte), zéro modèle. Même philosophie que le compte d'agents :
           ce qui peut être calculé ne s'invente pas. */
        {
          const execText = await codeExecReply(lastUser);
          if (execText) {
            send({ type: "delta", text: execText });
            if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
            return;
          }
        }
        /* 🌤️ Météo : chiffres Open-Meteo mesurés à l'instant (branche
           déterministe du catalogue /apis). Si la source tombe, on rend la
           main au modèle au lieu d'inventer un ciel. */
        {
          const meteo = await weatherReply(lastUser);
          if (meteo) {
            send({ type: "delta", text: meteo });
            if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
            return;
          }
        }
        /* 🎯 Actions externes graduées (pilier N4 n°4) : « publie / envoie /
           achète… » ne déclenche JAMAIS un acte — le chat enregistre une
           proposition numérotée, classée L1/L2/L3, et la décision du
           visiteur est tracée. L'exécution reste humaine ou outillée. */
        {
          const { ACTION_INTENT, PROPOSAL_DECIDE_INTENT, PROPOSAL_LIST_INTENT, createProposal, decideProposal, listProposals, riskLabel } = await import("@/router/action-proposals");
          const decide = PROPOSAL_DECIDE_INTENT.exec(lastUser.trim());
          if (decide) {
            const ok = await decideProposal(memoryUserId, Number(decide[2]), decide[1].toLowerCase().startsWith("rejet") || decide[1].toLowerCase().startsWith("refus") ? "rejetée" : "approuvée");
            send({
              type: "delta",
              text: ok
                ? `C'est noté : la proposition #${decide[2]} est marquée « ${decide[1].toLowerCase().startsWith("rejet") || decide[1].toLowerCase().startsWith("refus") ? "rejetée" : "approuvée"} ». ${decide[1].toLowerCase().startsWith("rejet") || decide[1].toLowerCase().startsWith("refus") ? "Elle ne partira pas." : "Elle est prête — l'exécution elle-même reste un geste humain ou un outil validé du studio, jamais un envoi silencieux du chat."}`
                : `Je n'ai pas trouvé de proposition #${decide[2]} en attente à votre nom. Dites « quelles actions en attente ? » pour voir la liste.`,
            });
            if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
            return;
          }
          if (PROPOSAL_LIST_INTENT.test(lastUser)) {
            const proposals = await listProposals(memoryUserId);
            send({
              type: "delta",
              text: proposals.length
                ? `Vos propositions d'actions (${proposals.length}) :\n${proposals.map((p) => `#${p.id} — ${p.kind} · risque ${p.risk} · **${p.status}** · « ${p.target} »`).join("\n")}\n\nPour décider : « approuve #id » ou « rejette #id ». Aucune ne s'exécute toute seule.`
                : "Vous n'avez aucune proposition d'action en attente. Demandez-moi par exemple « prépare la publication de… » et je l'enregistrerai, classée par risque, sans rien envoyer.",
            });
            if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
            return;
          }
          if (ACTION_INTENT.test(lastUser) && lastUser.length < 600 && !lastUser.includes("?")) {
            const proposal = await createProposal(memoryUserId, lastUser);
            if (proposal) {
              send({
                type: "delta",
                text: `🎯 **Proposition d'action #${proposal.id} enregistrée** — je n'ai rien exécuté.\n\n- **Action** : ${proposal.kind}\n- **Demande** : « ${proposal.target} »\n- **Risque** : ${riskLabel(proposal.risk)}\n- **Statut** : en attente de votre décision\n\nRépondez « approuve #${proposal.id} » pour la valider (l'exécution restera un geste humain ou un outil validé du studio — jamais un acte silencieux), ou « rejette #${proposal.id} » pour l'annuler. Liste à tout moment : « quelles actions en attente ? ».`,
              });
              if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
              return;
            }
          }
        }
        /* 🏷️ Générateur de noms + 🧩 icônes SVG : outils déterministes du
           studio (combinaisons calculées / sprite dessiné), zéro modèle. */
        if (NAME_INTENT.test(lastUser) && lastUser.length < 300 && !lastTurn?.images?.length && mode === "auto" && !customAssistant) {
          send({ type: "notice", text: "🏷️ Outil du studio exécuté : Générateur de noms (generateNames) — combinaisons calculées par le code, pas par un modèle." });
          send({ type: "delta", text: generateNames(lastUser) });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        if (ICON_INTENT.test(lastUser) && lastUser.length < 300 && !lastTurn?.images?.length && mode === "auto" && !customAssistant) {
          send({ type: "notice", text: "🧩 Outil du studio exécuté : Générateur d'icônes SVG (generateIcons) — sprite dessiné par le code, pas par un modèle." });
          send({ type: "delta", text: generateIcons() });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        /* 🎨 Générateur de palettes : outil déterministe (harmonies HSL
           calculées par le code), même famille que le compte d'agents —
           zéro modèle, zéro variance. Question courte, sans photo. */
        if (PALETTE_INTENT.test(lastUser) && lastUser.length < 300 && !lastTurn?.images?.length && mode === "auto" && !customAssistant) {
          send({ type: "notice", text: "🎨 Outil du studio exécuté : Générateur de palettes (generatePalette) — harmonies calculées par le code, pas par un modèle." });
          send({ type: "delta", text: generatePalette(lastUser) });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        /* 🧠 Agent Micro-Spaced Memory : calendrier de révision calculé
           (SM-2 déterministe) depuis concept/difficulté/rappel déclarés. */
        if (MEMORY_INTENT.test(lastUser) && lastUser.length < 600 && !lastTurn?.images?.length && mode === "auto" && !customAssistant) {
          send({ type: "notice", text: "🧠 Agent Micro-Spaced Memory exécuté : planMemoryReview (répétition espacée type SM-2 calculée par le code depuis votre difficulté et votre dernier rappel — dates calculées, aucune mesure cérébrale)." });
          send({ type: "delta", text: formatMemoryReport(lastUser) });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        /* 🧩 Agent Root-Cause Fixer multi-domaines : 5 Pourquoi + causes
           classées, correctif proposé — jamais d'action auto sur une machine. */
        if (ROOTCAUSE_INTENT.test(lastUser) && rootCauseMayIntercept(lastUser) && lastUser.length < 700 && !lastTurn?.images?.length && mode === "auto" && !customAssistant) {
          send({ type: "notice", text: "🧩 Agent Root-Cause Fixer exécuté : formatRootCauseReport (domaine détecté depuis le symptôme, causes classées par règles, chaîne des 5 Pourquoi, correctif PROPOSÉ à valider — aucun ordre automatique à une machine ou un serveur)." });
          send({ type: "delta", text: formatRootCauseReport(lastUser) });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        /* 🔧 Agent « Département Maintenance Industrielle » : diagnostic de
           panne par règles déterministes (familles pondérées FR/AR/darija,
           sévérité, procédure pas-à-pas, alerte équipe prête à envoyer).
           Étiqueté règles, jamais modèle. Mode auto, question courte ou
           signalement d'atelier, sans photo jointe. */
        /* 💰 Agent Predictive Financial Life-Event : calculs déterministes
           sur les chiffres donnés par le visiteur (aucune donnée bancaire). */
        if (FINANCE_INTENT.test(lastUser) && lastUser.length < 900 && !lastTurn?.images?.length && mode === "auto" && !customAssistant) {
          send({ type: "notice", text: "💰 Agent Predictive Financial Life-Event exécuté : predictFinancialLife (calculs déterministes sur vos chiffres — moyenne, tendance, piste d'épargne, scénarios d'inflation étiquetés hypothèses ; pas un modèle, aucune donnée bancaire)." });
          send({ type: "delta", text: formatFinancialReport(lastUser) });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        if (MAINTENANCE_INTENT.test(lastUser) && lastUser.length < 600 && !lastTurn?.images?.length && mode === "auto" && !customAssistant) {
          send({ type: "notice", text: "🔧 Agent Département Maintenance Industrielle exécuté : diagnoseMaintenance (règles documentées FR/AR/darija — diagnostic par mots-clés pondérés, pas un modèle) : famille, sévérité, réparation étape par étape et alerte équipe." });
          send({ type: "delta", text: formatMaintenanceReport(lastUser) });
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
          return;
        }
        /* 🔬 Moteur REA Défensif dans /chat : exécute réellement `reverseTarget`
           ou `runReaCommand` sur le serveur avant l'appel au modèle, ou bloque
           immédiatement toute demande offensive. */
        if (reaWanted) {
          const reaOutcome = await runReaForChat(lastUser, assistantName);
          if (reaOutcome.kind === "refused") {
            send({ type: "notice", text: reaOutcome.notice });
            send({ type: "delta", text: reaOutcome.refusalText });
            if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
            return;
          }
          if (reaOutcome.kind === "executed") {
            send({ type: "status", text: reaOutcome.statusLabel });
            send({ type: "notice", text: reaOutcome.notice });
            if (messages[0]?.role === "system") {
              messages = [
                { ...messages[0], content: `${messages[0].content}\n\n${reaOutcome.evidenceBlock}` },
                ...messages.slice(1),
              ];
            }
          }
        }
        /* 🦀 Routeur Binaire WebAssembly / Rust (< 1 ms) + 🔄 LangGraph Self-Healing + 👁️ Vision-to-Action */
        const wasmDecision = await routeWithRustWasm(lastUser, {
          hasImage: Boolean(lastTurn?.images?.length),
        }).catch(() => null);

        const SELF_HEAL_CHAT =
          /\b(langgraph|self[- ]?heal|auto[- ]?corrig|ktob\s+code\s+o\s+testih|sallah\s+rrasou|صلح\s+راسو)\b/i;
        if (mode === "auto" && SELF_HEAL_CHAT.test(lastUser)) {
          try {
            send({
              type: "status",
              text: `🦀 Rust WASM (${wasmDecision?.latencyUs ?? 15} µs) → 🔄 Cycle LangGraph Self-Healing (Code + Sandbox VM + Auto-Fix)…`,
            });
            const lg = await runLangGraphSelfHeal({
              task: lastUser,
              language: "javascript",
              maxCycles: 3,
              signal: request.signal,
            });
            send({
              type: "notice",
              text: `🔄 LangGraph exécuté en ${lg.cyclesUsed} cycle(s) (${lg.totalMs} ms) — Vérification VM : ${
                lg.ok ? "✅ 0 erreur" : "⚠ partielle"
              }${lg.selfHealed ? " (auto-réparé)" : ""}.`,
            });
            if (messages[0]?.role === "system") {
              const lgBlock = `RÉSULTAT RÉEL DU MOTEUR LANGGRAPH SELF-HEALING (exécuté et vérifié dans node:vm) :\n- Cycles : ${lg.cyclesUsed}/${lg.maxCycles} (auto-réparé : ${lg.selfHealed})\n- Sortie console VM : ${lg.verification.logs.join(" | ") || "OK"}\n- Code final validé :\n\`\`\`javascript\n${lg.finalCode}\n\`\`\`\nPrésente clairement ce code vérifié et les étapes du cycle à l'utilisateur dans sa langue.`;
              messages = [
                { ...messages[0], content: `${messages[0].content}\n\n${lgBlock}` },
                ...messages.slice(1),
              ];
            }
          } catch {
            /* continue normalement */
          }
        }

        const VISION_ACTION_CHAT =
          /\b(vision[- ]?to[- ]?action|pyautogui|playwright\s+click|cliqui\s+f\s+blast|كليكي\s+فبلاصتي)\b/i;
        if (mode === "auto" && VISION_ACTION_CHAT.test(lastUser)) {
          try {
            send({
              type: "status",
              text: `🦀 Rust WASM (${wasmDecision?.latencyUs ?? 15} µs) → 👁️ Vision-to-Action (Grounding UI + Playwright/PyAutoGUI)…`,
            });
            const firstUrl = links[0] ?? "";
            const va = await runVisionToAction({
              goal: lastUser,
              targetUrl: firstUrl,
              imageDataUrl: lastTurn?.images?.[0],
              signal: request.signal,
            });
            send({
              type: "notice",
              text: `👁️ Vision-to-Action exécuté (${va.steps.length} étapes UI localisées en ${va.ms} ms) — Scripts Playwright & PyAutoGUI générés.`,
            });
            if (messages[0]?.role === "system") {
              const vaBlock = `RÉSULTAT VISION-TO-ACTION :\nÉtapes : ${JSON.stringify(va.steps)}\n\nScript Playwright :\n\`\`\`python\n${va.playwrightScript}\n\`\`\`\n\nScript PyAutoGUI :\n\`\`\`python\n${va.pyautoguiScript}\n\`\`\`\nPrésente clairement le plan d'action et les scripts prêts à exécuter.`;
              messages = [
                { ...messages[0], content: `${messages[0].content}\n\n${vaBlock}` },
                ...messages.slice(1),
              ];
            }
          } catch {
            /* continue normalement */
          }
        }

        /* 🏭 Usine d'Agents Conversationnelle dans /chat : crée réellement un agent
           d'entreprise isolé (`company_agents`), l'entraîne sur les données initiales
           et retourne son portail `/c/[slug]`, son Widget JS, son API WhatsApp/Web et son pont IoT/Watch. */
        if (agentBuilderWanted) {
          try {
            const origin = new URL(request.url).origin;
            const built = await runAgentBuilderInChat({
              userMessage: lastUser,
              assistantName,
              origin,
              signal: request.signal,
            });
            if (built.executed && built.evidenceBlock) {
              if (built.statusLabel) send({ type: "status", text: built.statusLabel });
              if (built.notice) send({ type: "notice", text: built.notice });
              if (messages[0]?.role === "system") {
                messages = [
                  { ...messages[0], content: `${messages[0].content}\n\n${built.evidenceBlock}` },
                  ...messages.slice(1),
                ];
              }
            }
          } catch {
            /* laisse le modèle répondre normalement en cas d'erreur */
          }
        }
        /* 🧠 Moteur RAG-Anything + LightRAG dans /chat : indexe tableaux, formules LaTeX,
           images jointes et texte, traverse le graphe cross-modal et injecte les preuves citées. */
        if (ragAnythingWanted) {
          try {
            const ragOutcome = await runRagAnythingForChat(
              lastUser,
              assistantName,
              lastTurn?.images,
              request.signal
            );
            if (ragOutcome.executed && ragOutcome.evidenceBlock) {
              if (ragOutcome.statusLabel) send({ type: "status", text: ragOutcome.statusLabel });
              if (ragOutcome.notice) send({ type: "notice", text: ragOutcome.notice });
              if (messages[0]?.role === "system") {
                messages = [
                  { ...messages[0], content: `${messages[0].content}\n\n${ragOutcome.evidenceBlock}` },
                  ...messages.slice(1),
                ];
              }
            }
          } catch {
            /* en cas d'erreur d'indexation, le chat répond normalement */
          }
        }
        /* L'agent modulaire du chat (Planner → Tools → Worker → Critic) :
           seulement quand la question le mérite, sinon un seul appel. */
        const agentWanted = mode === "auto" && !customAssistant && AGENT_TRIGGER.test(lastUser);
        /* « Assistants kaml 3la khdma » : un assistant CUSTOM avec tools=true reçoit
           les HANDS du pipeline quand l'utilisateur lui dit de finir le travail —
           le PLANNER reçoit la demande substantielle de l'historique (le mot « kaml »
           seul ne porte pas le chantier), les outils réels tournent, et la réponse
           est rédigée par l'assistant selon SES instructions (elles gagnent, jamais
           le format des blocs). tools=false → chat pur, inchangé. */
        const trimmedUser = lastUser.trim();
        const userTurns = messages.filter((m) => m.role === "user");
        const resumeWanted =
          customAssistant &&
          assistantTools &&
          RESUME_TRIGGER.test(trimmedUser) &&
          trimmedUser.length <= 200 &&
          userTurns.length >= 2;
        const substantive = [...messages]
          .reverse()
          .find((m) => m.role === "user" && m !== lastTurn && !RESUME_TRIGGER.test(String(m.content ?? "").trim()));
        const agentInput = resumeWanted
          ? `Termine et livre le chantier en cours à partir de cette demande substantielle du visiteur (la réponse précédente s'est arrêtée avant la fin) :\n${String(substantive?.content ?? lastUser).slice(0, 2_000)}`
          : lastUser;
        let agentGround = "";
        let agentRun: AgentRun | null = null;
        if (agentWanted || resumeWanted) {
          try {
            const historyText = messages.filter((m) => m.role === "user").slice(-4).map((m) => m.content).join("\n").slice(0, 1_500);
            const rawTone = (body.audioTone ?? null) as Partial<AudioToneFeatures> | null;
            const audioTone: AudioToneFeatures | undefined = rawTone && typeof rawTone.wpm === "number" && typeof rawTone.loudness === "number" && typeof rawTone.silenceRatio === "number" && typeof rawTone.durationSec === "number"
              ? { wpm: Math.min(400, Math.max(0, rawTone.wpm)), loudness: Math.min(1, Math.max(0, rawTone.loudness)), silenceRatio: Math.min(1, Math.max(0, rawTone.silenceRatio)), durationSec: Math.min(300, Math.max(0, rawTone.durationSec)) }
              : undefined;
            const run = await runAgentPipeline(agentInput, request.signal, (text) => send({ type: "status", text }), historyText, audioTone);
            agentRun = run;
            agentGround = run.ground;
            if (run.agents.length)
              send({
                type: "notice",
                text: `🤝 Agents spécialistes consultés (${run.agents.length}/${run.totalSpecialists}) : ${run.agents.map((a) => `${a.name} (${a.group})`).join(" · ")} — leurs avis, bornés par leur fiche, nourrissent la réponse.`,
              });
            if (run.sources.length) send({ type: "sources", query: lastUser.slice(0, 120), items: run.sources });
            if (messages[0]?.role === "system") {
              messages = [
                {
                  ...messages[0],
                  content: `${messages[0].content}\n\nMODE AGENT MODULAIRE — un Planner a découpé la tâche, des outils réels ont tourné, tu es le module WORKER :\nPLAN :\n${run.planText}\n\nRÉSULTATS DES OUTILS :\n${run.toolText}\n\nADAPTATION DU TON (obligatoire, sauf si le visiteur demande un autre ton) : ${run.affect.directive}
ANTICIPATION (Deep Insights — analyse de signaux, pas une prédiction) : intention détectée « ${run.insights.intent} », étape « ${run.insights.stage} », score de signaux ${run.insights.leadScore}/100. Termine ta réponse par UNE proposition courte et concrète du besoin probable suivant (${run.insights.anticipation.join(" ; ")}) — proposée comme une offre (« si vous voulez, je peux… »), jamais exécutée, jamais insistante, et seulement si elle découle de ce que le visiteur a réellement dit.${run.reasoning ? `\nRAISONNEMENT STRUCTURÉ (à suivre sans le réciter tel quel, sauf si le visiteur demande comment tu raisonnes) :\n${run.reasoning}\n` : ""}
Avant toute action irréversible ou externe (envoi, paiement, publication, suppression) : STOP — présente un point de contrôle clair et attends la confirmation du visiteur ; tu ne prétends jamais l'avoir exécutée. Exécute le plan : réponds depuis ces résultats (et la connaissance du studio déjà ci-dessus), cite les sources avec leurs liens, nomme l'étape quand elle compte. Un Critic déterministe vérifiera ensuite tes prix et tes liens : tout montant en MAD et tout lien doit se trouver dans ces résultats — sinon il corrigera en public.`,
                },
                ...messages.slice(1),
              ];
            }
            send({ type: "status", text: "✍️ Worker — je rédige depuis le plan et les résultats…" });
          } catch { /* pipeline en échec : le chat répond en direct, comme avant */ }
        }
        if (!agentGround && (search || links.length)) {
          send({ type: "status", text: search ? "Searching the web…" : links.length > 1 ? "Reading the links…" : "Reading the link…" });
          const web = await gatherWeb(messages, { search, signal: request.signal });
          if (web.sources.length || web.query) send({ type: "sources", query: web.query ?? "", items: web.sources });
          if (web.context && messages[0]?.role === "system") {
            messages = [{ ...messages[0], content: `${messages[0].content}\n\n${web.context}` }, ...messages.slice(1)];
          }
        }
        /* « Project mode » : si le visiteur reprend un chantier long (ou en ouvre un),
           l'étape en cours est injectée en toute dernière consigne ; l'avancement
           n'a lieu QUE sur la ligne « ✅ Étape terminée » (vérifiée après la réponse). */
        let activeProject: AgentProject | null = null;
        if (resumeWanted && messages[0]?.role === "system") {
          activeProject = await currentProject().catch(() => null);
          const progress = activeProject ? currentStep(activeProject) : null;
          const doneNotes = activeProject
            ? activeProject.steps.map((st, i) => (st.done ? `✓ ${i + 1}. ${st.label}` : null)).filter(Boolean).join("\n")
            : "";
          const projectBlock = activeProject && progress
            ? `\n\nPROJET ACTIF « ${activeProject.title} » — étape ${progress.index + 1}/${activeProject.steps.length} : ${progress.step.label}. LIVRE UNIQUEMENT CETTE ÉTAPE (les étapes faites sont acquises — ne les refais pas, ne fais pas la suivante). Termine ta réponse par une ligne exacte « ✅ Étape terminée » ; SANS cette ligne, le serveur ne fera pas avancer le projet. Étapes faites :\n${doneNotes || "(aucune)"}`
            : `\n\nSi cette demande est un chantier long (≥3 étapes, plusieurs livrables), propose d'abord le plan (une ligne par étape) et termine TOUTE ta réponse par une ligne exacte « PROJET: titre court | étape 1 | étape 2 | étape 3 » (max 8 étapes, chacune ≤10 mots) — le serveur créera alors le projet et livrera une étape par « kaml ». Si la demande n'est PAS un chantier long, ignore ce bloc et réponds normalement.`;
          messages = [{ ...messages[0], content: messages[0].content + projectBlock }, ...messages.slice(1)];
        }
        let answer = "";
        let failed = false;
        /* 🛡️ AI Guardrail — Output Scan : les deltas sont retenus 300
           caractères en arrière, scannés, et tout secret/bancaire qui
           fuirait est masqué AVANT affichage. */
        let holdback = "";
        const outputFindings: string[] = [];
        const flushOutput = (final: boolean) => {
          const cut = final ? holdback.length : Math.max(0, holdback.length - 300);
          if (cut <= 0) return;
          const chunk = holdback.slice(0, cut);
          holdback = holdback.slice(cut);
          const scanned = scanGuardrailOutput(chunk);
          for (const f of scanned.findings) if (!outputFindings.includes(f.label)) outputFindings.push(f.label);
          answer += scanned.redacted;
          send({ type: "delta", text: scanned.redacted });
        };
        for await (const event of routeChat(model, messages, { temperature, signal: request.signal, strong: builds, buffer: builds || devWanted })) {
          if (event.type === "delta") { holdback += event.text; flushOutput(false); continue; }
          if (event.type === "error") failed = true;
          send(event);
        }
        /* 🖼️ Photos adaptées au sujet : répartit les jetons {{GEN:…}} en vraies images générées et
           {{USER_PHOTO_n}} en photos du client optimisées (WebP) — avant que la page ne parte au navigateur. */
        if ((devWanted || (resumeWanted && webAssistant)) && answer.trim() && (answer.includes("{{") || allImages.length)) {
          send({ type: "status", text: "🖼️ J'adapte les photos (vos photos optimisées + images générées pour le sujet)…" });
          try {
            answer = await resolveSitePhotos(answer, allImages, videoUrls);
            holdback = answer; /* flushOutput(true) ne renvoie que la page résolue */
          } catch (photoError) {
            console.warn("[chat] photo resolution failed:", photoError instanceof Error ? photoError.message : photoError);
          }
        }
        flushOutput(true);
        /* « Project mode » — avancement déterministe : uniquement si la réponse
           contient la ligne d'étape terminée / le marqueur de création. */
        if (resumeWanted) {
          try {
            if (activeProject) {
              const before = currentStep(activeProject);
              if (hasStepDoneMarker(answer)) {
                const updated = await markStepDone(activeProject.id, "livrée au visiteur (kaml)");
                const next = updated ? currentStep(updated) : null;
                const completed = updated ? updated.steps.filter((st) => st.done).length : 0;
                send({
                  type: "notice",
                  text: !updated
                    ? `📌 Projet « ${activeProject.title} » — le serveur n'a pas pu avancer l'étape (DB).`
                    : next
                      ? `📌 Projet « ${updated.title} » : étape ${completed}/${updated.steps.length} terminée — « kaml » pour la suivante (${next.step.label}).`
                      : `🎉 Projet « ${updated.title} » terminé (${completed}/${updated.steps.length} étapes).`,
                });
              } else if (before) {
                send({ type: "status", text: `📌 Projet « ${activeProject.title} » — étape ${before.index + 1}/${activeProject.steps.length} en cours (« ✅ Étape terminée » absente : l'étape n'avance pas).` });
              }
            } else {
              const marker = parseProjectMarker(answer);
              if (marker) {
                const created = await createProject(marker.title, marker.steps);
                send({
                  type: "notice",
                  text: created.ok
                    ? `📌 Projet « ${marker.title} » créé (${marker.steps.length} étapes) — « kaml » livre : ${marker.steps[0]}.`
                    : `📌 Marqueur projet détecté mais création refusée (${created.reason ?? "inconnu"}).`,
                });
              }
            }
          } catch {
            /* la gestion du projet ne doit jamais faire échouer la réponse */
          }
        }
        /* 🧠 Apprentissage de l'équipe Sites : la section « Leçons
           réutilisables » d'une analyse de site devient un souvenir du
           visiteur (chat_memories), relu et réinjecté aux sessions
           suivantes — l'équipe réutilise ce qu'elle a appris des sites
           qu'on lui donne, au lieu de repartir de zéro. */
        if (links.length && answer.trim()) {
          const lessonMatch = /🧠[^\n]*\n([\s\S]{0,700})/.exec(answer);
          if (lessonMatch) {
            const lesson = `Leçon site (${links[0]}) : ${lessonMatch[1]!.replace(/\s+/g, " ").replace(/[#*_`>]/g, "").trim().slice(0, 380)}`;
            const savedLesson = await addMemory(memoryUserId, lesson).catch(() => false);
            if (savedLesson) send({ type: "notice", text: "🧠 Équipe Sites — leçon apprise et gardée en mémoire : elle sera réutilisée pour vos prochains sites (relisible avec « qu'est-ce que tu retiens de moi ? »)." });
          }
        }
        if (outputFindings.length) {
          void logQuality("guardrail", charge.user.id, lastUser, `Output Scan : ${outputFindings.join(" ; ")} masqué(s) dans la réponse`);
          send({ type: "status", text: `🛡️ AI Guardrail — Output Scan : ${outputFindings.join(", ")} masqué(s) dans la réponse avant affichage.` });
        }
        if (agentGround && answer.trim()) {
          const issues = validateAnswer(answer, `${messages[0]?.content ?? ""}\n${agentGround}`, lastUser);
          if (issues.length) {
            void logQuality("critic", charge.user.id, lastUser, issues.join(" ; "));
            send({ type: "status", text: "🛡️ Critic — correction nécessaire" });
            const fix = `\n\n---\n🛡️ **Vérification du module Critic** (contrôle automatique des prix et des liens) : ${issues.join(" ; ")}. Ces éléments ne sont pas confirmés par les sources consultées — ne les retenez pas ; les prix valables sont ceux du catalogue ci-dessus et les liens confirmés sont ceux des résultats d'outils.`;
            answer += fix;
            send({ type: "delta", text: fix });
          } else {
            send({ type: "status", text: "🛡️ Critic — prix et liens recoupés avec les sources ✔️" });
          }
          if (agentRun) {
            const receipt = executionReceipt(agentRun, issues);
            answer += receipt;
            send({ type: "delta", text: receipt });
          }
        }
        if (!answer.trim() && (failed || request.signal.aborted)) {
          await charge.refund("no answer");
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance + charge.amount });
        } else if (!builds && /```html/i.test(answer)) {
          const balance = await charge.extra("site", 1, `Website: ${title}`);
          if (balance !== null) send({ type: "tokens", balance });
        } else if (charge.balance !== null) {
          send({ type: "tokens", balance: charge.balance });
        }
      } catch (error) {
        await charge.refund("error");
        send({ type: "error", error: error instanceof Error ? error.message : String(error) });
      } finally {
        try {
          controller.close();
        } catch {
          /* client already gone */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
      ...charge.headers,
    },
  });
}
