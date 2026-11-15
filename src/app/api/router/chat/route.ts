import { chargeRequest } from "@/billing/charge";
import type { Feature } from "@/billing/catalog";
import { chatSystemPrompt, cleanAssistant, creatorMode, DEV_CRAFT_INSTRUCTIONS, DEV_TRIGGER, INSTALLER_INSTRUCTIONS, INSTALLER_TRIGGER } from "@/router/creator";
import { isFilmStyleText, splitFilmStyle } from "@/films/films";
import { routeChat, type ChatMessage } from "@/router/engine";
import { cleanMessages } from "@/router/messages";
import { gatherWeb, linksIn } from "@/router/web";
import { AGENT_COUNT_INTENT, retrieveChatKnowledge } from "@/router/chat-knowledge";
import { AGENT_TRIGGER, runAgentPipeline, validateAnswer } from "@/router/chat-agent";
import { AGENCY_INVITED_TOTAL, SPECIALISTS_TOTAL, STUDIO_TOTAL } from "@/router/chat-agents48";
import { CORRECTION_INTENT, FORGET_INTENT, RECALL_INTENT, addMemory, clearMemories, learnFromMessage, listMemories, logQuality } from "@/router/chat-memory";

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
  let body: { model?: unknown; messages?: unknown; temperature?: unknown; mode?: unknown; assistant?: unknown; web?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  let messages: ChatMessage[];
  let mode = creatorMode(body.mode);
  let customAssistant = false;
  /* A film style prompt copied from the Films page and pasted into the chat is still a film
     request. Auto mode would answer it as a plain “video page” (no shot list, no film
     skeleton, nothing to record), so the film instructions are used for it too. */
  let filmDetected = false;
  try {
    // the page's chat can also build sites and make images, videos and diagrams (see creator.ts)
    const assistantProfile = cleanAssistant(body.assistant);
    customAssistant = Boolean(assistantProfile);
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
    }
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid messages" }, { status: 400 });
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
  const model = typeof body.model === "string" ? body.model : "auto";
  const temperature = typeof body.temperature === "number" ? Math.min(Math.max(body.temperature, 0), 2) : undefined;
  const lastTurn = [...messages].reverse().find((message) => message.role === "user");
  const lastUser = lastTurn?.content ?? "";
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

  /* 🛠️ Mode Création Pro : à chaque création site/app/présentation, le chat applique sa
     boucle d'auto-amélioration (plan → standards appris → auto-contrôle → livrable).
     Toujours en mode site explicite, ou par intention en mode auto. Voir creator.ts. */
  const devWanted = !customAssistant && !installerWanted && (mode === "site" || (mode === "auto" && DEV_TRIGGER.test(lastUser)));
  if (devWanted && messages[0]?.role === "system") {
    messages = [
      { ...messages[0], content: `${messages[0].content}\n\n${DEV_CRAFT_INSTRUCTIONS}` },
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
        if (filmDetected)
          send({
            type: "notice",
            text: "🎞️ That is a film style prompt, so Zin answers it as a film: a shot list, then one canvas film you can record with 🎥 (priced like a site).",
          });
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
        /* « Yتحسّن مع الوقت » — mémoire du visiteur, les trois gestes :
           relire / oublier (réponses déterministes depuis chat_memories) et
           apprendre (un fait annoncé part en base, confirmé en public).
           Puis la mémoire existante est jointe au système : le chat retrouve
           le visiteur d'une session à l'autre au lieu de repartir de zéro. */
        const memoryUserId = charge.user.id;
        if (RECALL_INTENT.test(lastUser) || FORGET_INTENT.test(lastUser)) {
          if (FORGET_INTENT.test(lastUser)) {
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
          send({ type: "notice", text: "📝 Merci — je note cette correction dans le journal de qualité du studio : c'est exactement ce qui sert à m'améliorer (fiche de révision du propriétaire)." });
        }
        try {
          const memories = await listMemories(memoryUserId);
          if (memories.length && messages[0]?.role === "system") {
            messages = [
              {
                ...messages[0],
                content: `${messages[0].content}\n\nMÉMOIRE DE CE VISITEUR (ce qu'il t'a appris lors des sessions précédentes — sers-t'en naturellement : son nom, son projet, ses préférences ; ne récite la liste que s'il le demande) :\n${memories.map((m) => `- ${m.text}`).join("\n")}`,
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
        /* L'agent modulaire du chat (Planner → Tools → Worker → Critic) :
           seulement quand la question le mérite, sinon un seul appel. */
        const agentWanted = mode === "auto" && !customAssistant && AGENT_TRIGGER.test(lastUser);
        let agentGround = "";
        if (agentWanted) {
          try {
            const run = await runAgentPipeline(lastUser, request.signal, (text) => send({ type: "status", text }));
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
                  content: `${messages[0].content}\n\nMODE AGENT MODULAIRE — un Planner a découpé la tâche, des outils réels ont tourné, tu es le module WORKER :\nPLAN :\n${run.planText}\n\nRÉSULTATS DES OUTILS :\n${run.toolText}\n\nExécute le plan : réponds depuis ces résultats (et la connaissance du studio déjà ci-dessus), cite les sources avec leurs liens, nomme l'étape quand elle compte. Un Critic déterministe vérifiera ensuite tes prix et tes liens : tout montant en MAD et tout lien doit se trouver dans ces résultats — sinon il corrigera en public.`,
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
        let answer = "";
        let failed = false;
        for await (const event of routeChat(model, messages, { temperature, signal: request.signal, strong: builds, buffer: mode === "film" })) {
          if (event.type === "delta") answer += event.text;
          if (event.type === "error") failed = true;
          send(event);
        }
        if (agentGround && answer.trim()) {
          const issues = validateAnswer(answer, `${messages[0]?.content ?? ""}\n${agentGround}`);
          if (issues.length) {
            void logQuality("critic", charge.user.id, lastUser, issues.join(" ; "));
            send({ type: "status", text: "🛡️ Critic — correction nécessaire" });
            const fix = `\n\n---\n🛡️ **Vérification du module Critic** (contrôle automatique des prix et des liens) : ${issues.join(" ; ")}. Ces éléments ne sont pas confirmés par les sources consultées — ne les retenez pas ; les prix valables sont ceux du catalogue ci-dessus et les liens confirmés sont ceux des résultats d'outils.`;
            answer += fix;
            send({ type: "delta", text: fix });
          } else {
            send({ type: "status", text: "🛡️ Critic — prix et liens recoupés avec les sources ✔️" });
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
