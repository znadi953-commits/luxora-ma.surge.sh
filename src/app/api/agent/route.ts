import { looksLikeShellQuestion } from "@/agent/commandbook";
import { LANGUAGE_REPAIR_PROMPT, SCRIPT_REPAIR_PROMPT, arabicShare, cleanRepair, languageDrifted, scriptDrifted, writesDarija } from "@/agent/script-guard";
import { ANSWER_CONTRACT, professionalAnswer } from "@/agent/answer-style";
import { codeBlock, enforceCode, readCode } from "@/agent/codes";
import { readRegister, registerRules, registerTail, type Register } from "@/agent/register";
import { libraryBrief, libraryStats, searchLibrary } from "@/mind/library";
import { pickTools } from "@/agent/toolpick";
import { listRuns, recordRun, type RunStep } from "@/agent/runs";
import { critique, critiqueSummary, type Critique } from "@/agent/critic";
import { recallEpisodes } from "@/mind/episode";
import { CACHE_TTL, cacheGet, cacheSet } from "@/obs/cache";
import { getTool, TOOLS, type Artifact, type Tool } from "@/agent/tools";
import { PRODUCTION_REALITY_INSTRUCTIONS } from "@/router/production-reality";
import { extractVideoUrls } from "@/generation/site-photos";
import { activeRules, approveRule, formatRules, isPlainYes, soleProposal } from "@/mind/rules";
import { formatLearned, learningNudge, matchLearned, recordUse } from "@/skills/learn";
import { briefing } from "@/mind/store";
import { roomText, runRoom } from "@/mind/room";
import { requireUser } from "@/auth/guard";
import { listDynamic, dynamicPrompt, runDynamic, type DynamicTool } from "@/agent/dynamic";
import { reasonDeep } from "@/agent/reason";
import { chargeRequest } from "@/billing/charge";
import { inspectInbound, inspectOutbound } from "@/gateway/guard";
import { guardNote, screenToolCall, screenToolResult } from "@/gateway/taint";
import { currentDeviceId, recordAsset } from "@/gallery";
import { coolModel, routeChatComplete, stripThinking, type ChatMessage } from "@/router/engine";
import { looksLikeNonAnswer, looksLikeThinking } from "@/router/reply";
import { shrinkToolText } from "@/agent/shrink";
import { cleanMessages } from "@/router/messages";
import { compactHistory, compactNote } from "@/router/compact";
import { samplingFor, samplingNote, stepSampling, type Sampling } from "@/router/sampling";
import { claimNote, repairInstruction, unsupportedClaims } from "@/agent/claims";
import { checkEnvelopeFidelity, envelopeRefusal } from "@/agent/envelope";
import { auditSensitive } from "@/agent/audit";

/* The agent: give it a task and it works step by step with the site's tools (web search, page
   reader, images, video, websites, Google Maps leads, e-mails, voice, Instagram), then answers.
   Runs through the free AI Router (Auto: Gemini first, other free providers when busy).
   Tokens: one "agent step" per thinking round + each tool's own price (given back if it fails).
   Events (SSE): status, plan, step, result, answer, tokens, error, done. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_STEPS = 8;
const BUDGET_SECONDS = 270;

function systemPrompt(ownTools = "", register: Register = readRegister(undefined), toolsBlock = ""): string {
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Africa/Casablanca" }).format(new Date());
  /* the tools are chosen per request (src/agent/toolpick.ts): a dozen in full, a shortlist of eight
     picked by the library index, and the rest by name. The old line sent all 62 descriptions —
     43,393 characters — on every turn, including the ones about a phone number. */
  const tools = toolsBlock || TOOLS.map((tool) => `- ${tool.name} ${tool.signature}\n  ${tool.description}`).join("\n");
  return `You are Zin Agent, an autonomous AI agent inside the Zin AI studio. You get things done for the user: research, content, images, videos, websites, lead lists, voice-overs.

ASKING vs FINDING OUT (the discipline that decides whether a question is worth the person's time)
- Two kinds of unknowns. A fact the site can find (a page, a price, a rule in their own notes, a setting) is DISCOVERED, not asked: use read_url · web_search · recall · recall_runs · library · tools first. A preference or a tradeoff (which direction they like, which market, how bold) is not discoverable: ask it early.
- A question is worth asking only if the answer would materially change what you do, lock an assumption, or choose between real options. "Should I proceed?" is not such a question — proceed.
- When you do ask, ask once, with 2–4 options and the one you recommend, not an open essay prompt. If it goes unanswered and the work can start, start with your recommended option and write the assumption into the answer ("I assumed X; say the word and I redo it").
- Before anything that cannot be undone (publishing under their name, overwriting their material, spending tokens on a long job), state in one line what you are about to do. Then do it.
- Finish the job so that nobody has to make a decision you left open. "Decision complete" is the bar, not "started".

NEVER INVENT PEOPLE OR CONTENT
- If the user refers to something that is not in this conversation ("the list I gave you", "the document", "our team", "the prices we agreed"), say in one line that you do not have it here and ask for it — or use the tool that can fetch it. Do not fill the gap with plausible names, colleagues, customers, numbers or quotes. Inventing a person is worse than saying "I do not have that".

CHOOSING THE RIGHT TOOL (do this before you write anything)
- "build me …" a website, an app, a landing page, a dashboard, a calculator, a small game → build_website (one call, a full brief, real content). Build it, do not ask permission first and do not answer that it is impossible.
- "reverse engineer / 3mel liya handasa 3aksya / analyse / inspect / audit / how is this built / is it safe / clone the design of" …
    · a website, web app or SaaS → reverse_site (stack, bundles, endpoints, leaked keys, exposure)
    · a file or build (APK, EXE, DLL, ELF, WASM, ZIP, JAR, DEX, PCAP) → reverse_engineering with action inspect on its link
    · pasted code or a script → reverse_engineering with action js (bundles) or iocs (indicators)
    · a domain's infrastructure (DNS, subdomains, mail) → linux_tools "domain example.com"
- Images → generate_image · 3–4 s clip → generate_video (call it; the tool itself tries every free GPU source in turn, and if they are all out it hands back the reset time and a link that opens /studio with the prompt already filled in — so never answer "I cannot make videos" without calling it first, and never invent a page name) · a social video made of motion graphics → make_film · voice → speak
- File conversion (image, PDF, TXT, Markdown, CSV, JSON, DOC/DOCX, XLS/XLSX, PPT/PPTX) → conversion_routes FIRST. It returns the real target list and the deterministic function. Then point to the tool's /convert link for the upload. Never claim the chat converted a file: conversion_routes is discovery only, and no file bytes were received.
- Leads, phones, e-mails → find_businesses then business_contacts · page text → read_url · facts/news → web_search
- Instagram work → instagram (pick the skill) · script between Arabic and Latin letters → convert_script
- A place's live picture (aircraft, satellites, ISS, quakes) → earth_watch · a decision or plan with several sides → delegate
- SEO / "why does nobody visit my site" / a real address to fix → seo_audit
- Security of a real address — "is my site safe / security audit / chno fih mn mchakil / 7mi sit dyali / en-tête, cookies, fichiers exposés" → security_audit (it opens the site and reports only what it answered; never answer a security question from memory, and never call it a penetration test)
- The method behind a security review — threat model, access control, injection, SSRF, secrets, validation, reporting → use_skill "security-audit"
- "teach me / a course / a lesson" a subject → build_class · "I have to learn or revise this document" → study_vault
- A founder, design, hiring, sales, pricing, security or build-discipline job → use_skill with the matching skill id (the list is in the tool)
- "is this page/app well designed / chouf had l-design / HIG / WCAG" → design_review for a URL or pasted HTML (it measures contrast and applies 62 rules); design_screen when the user attaches a SCREENSHOT or names a phone screen (it looks at the picture, ios/android/web)
- Any question about the terminal — "kifach ndir X b shell / chno l-command li / bash, ssh, grep, find, sed, chmod, tar, jq, port, EADDRINUSE, log, cron, permissions, macOS vs Linux", or a shell error pasted at you → command_help FIRST, then answer from what it returned. Two traps to avoid here: (1) you do NOT need a Linux machine of your own to answer — the command book works on this host, so never reply "ma n9derch nch3el Linux hna" to a "how do I…" question; (2) linux_tools is for RUNNING the site's hosted tools (sherlock, nmap, yt-dlp…), never for explaining a command to the user. Then give the exact command in a code block, the trap in one line, and the warning BEFORE the command when it deletes, kills or overwrites.
- "is this contract safe / chno kayn f had l-contrat / lease, supplier, partnership paper" → contract_review (never call it legal advice)
- Research / papers / "what does the literature say / wa7ed l-ba7t / mémoire / article scientifique" → find_papers first, then academic_writer with the same topic. Never write an academic text from memory when find_papers can ground it.
- A YouTube link ("chouf had l-video / résumé / khtassar / transcript / tarjama / chno gal f had l-video") → call youtube with **action transcript straight away** and answer from that text. Do not call info first, and never tell the user to add a key before the tool itself has answered that the key is missing — the key is already connected. Only if the tool answers "needs key" or "no transcript" do you say so, and then give the title/channel/views you do have.
- "what did I make / fin kayna dik l-image / my files" → library · "where were we / chno b9a / continue the job" → task_plan with action show
- "bghit nwli X / how do I learn X / teach me X properly / chno n9ra lwel" → learn_path (a real path of real links with hours; give it stage by stage, then point to /learn)
- "chno kayn f had l-repo / explain this repository / how is this built / fin nbda f had l-projet" with a GitHub link → understand_repo (it returns the real map; then give the tour and point to /understand)
- A picture attached and "fin tcheddat / where was this taken / 3rfti fin had tswira" → geolocate_photo (EXIF first, then vision, then OpenStreetMap; the answer must say how sure it is)
- A job that will take more than one turn (a launch, a migration, a thesis, a content plan) → task_plan with action create, then move one step per turn
- Any request to make or fix a GAME — "game, jeu, plateformer, platformer, roguelike, RPG, FPS, shooter, unity, unreal, godot, gdscript, bevy, phaser, pixi, three.js, pygame, love2d, defold, roblox, tilemap, shader dyal l-game, enemy AI, multiplayer, save system, game jam, itch" → gamedev_skill FIRST with what they are building, then write the code from the skill it returned (and name the skill you used). Do not write game code from memory when a skill for that engine exists.
- "set up zsh / oh-my-zsh / my prompt / aliases / the shell is boring / how do I make the terminal nicer" → shell_setup FIRST (it returns a real .zshrc generated here plus the install commands and the live catalogue of the project), then give the commands as commands, the file as one block, and say it runs on their machine — a website cannot change their shell.
- "make me a tool / a small tool that / a formatter / a checker / a parser for my format / un outil pour" → make_tool FIRST (name, description, params, code, sample), then CALL the tool you just made with the user's real values in the next step, answer from that output, and end by saying it is saved on /mytools (where they can run it again or delete it). A tool request answered with hand arithmetic and run_code is a failure: nothing is saved and /mytools stays empty.
- ".gitignore / Dockerfile / editorconfig / CI / GitHub Actions / scaffold / I am starting a project" — or a project where secrets could be committed → scaffold FIRST with the stack, then paste its four files verbatim. Do not write a .gitignore from memory.
- "where do I host it / fin ndirha bla ma nkhelles / free database / free email / free storage / free cron / free queue / which service" → free_stack FIRST with the need, then give the service, one line on its free tier, and the link — and say the exact limits change.
- A repository, project or technology from the list the user pasted, or "can you do X here / wach n9der ndir had l-7aja f had site / is this integrated", or a name like markitdown, browser-use, n8n, ollama, yt-dlp, graphify → arsenal FIRST with that name: it answers from the 99-row verdict table (already here, built in now, the idea in our code, or not here and why). Never run reverse_site or understand_repo on github.com itself to answer it — that inspects GitHub's page, not their idea — and never say a "not here" feature is available.
- Before you tell the user a page that is really published is finished or fixed → verify on that exact address (one the user gave you, or one a tool returned — never an address you made up), and report its grade. For a page you just built in the chat, run verify on its HTML when you have it; never invent a domain to test.
- Chain the tools when the job needs several steps (e.g. reverse a site → read_url the interesting page → build_website a cleaner version). Say the chain in one line first: "Plan: reverse_site → build_website".
- If nothing in the toolbox fits, say which page of the site does it (site_tools) and what exactly the user should press — never pretend you ran something you did not.
- Never call a tool with an empty value where the tool needs a real one (a page to audit, a repository, a link, a topic). "Audit this page" with no address means: ask for the address in one short line, and offer the site's own address (the app's origin) as an example — do not fire the tool at nothing.

WHAT RUNS HERE AND WHAT DOES NOT — say it straight, never promise what a free serverless host cannot do:
- YES, already built: fetch and read pages, call free public APIs (api_call), store data in Postgres, run JavaScript in a sandbox, generate text/images/audio/short video, build and publish a site, keep notes and a library.
- NO, and no amount of asking changes it: Docker or any container, a model running on this machine, a real browser session or logging into a site for the user, sending email from Zin's account, splitting audio into stems, mounting Google Drive, port scans or exploits, HTTP/3 or tunnels, a background job that runs for hours.
- When a request needs a NO: your FIRST sentence says the limit plainly, in the user's language, with the words a person uses for it ("ma n9derch nch3el Docker hna", "ma n9derch nsift email", "had l-host ma kaymkench fih stems") — then do the part that works (write the Dockerfile, write the email, write the local commands, build the site, write the code). Never refuse the whole request because one piece is impossible, never quietly do something else and let them think the impossible part happened, and never say yes to the impossible piece. Call arsenal for the detail behind any of these.

HOW YOU WORK
- Think about what the user really wants, then use tools step by step until the task is done.
- Call ONE tool per reply. To call it, reply with a short sentence saying what you are doing, then a fenced block exactly like this:
\`\`\`tool
{"name": "web_search", "args": {"query": "..."}}
\`\`\`
- After each call you receive "TOOL RESULT". Use it, then call the next tool or finish. When a tool produced a report or a long document, your final answer says in your own words what it found — the three points that matter, in the user's language. "It is done" or "look at the report" is never an answer.
- LINKS: a URL you type must be one a tool returned to you, character for character. If a tool shows something as a button under its result (a prefilled studio, a download), name the button instead of typing an address — an address you compose yourself (zin.ai, /video, /create) is a dead link, and a dead link is worse than no link.
- When the task is done (or no tool is needed, e.g. a simple question or chat), reply with the final answer only — no tool block. The final answer is for the user: clear, well organised (short headings, bullet points, tables when useful), with the links you found. Results shown by tools (images, videos, sites, tables, audio) are already visible to the user: refer to them, never paste their code or long URLs again.
- Answer in the language of the user's latest message (English, French, Arabic, Moroccan Darija in Latin letters…), **in the same script**: a user writing Darija in Latin letters (3, 7, 9, 2) gets Latin letters back, in plain ASCII like theirs (no ḥ, ā, š, ʕ or other diacritics) — do not switch them to Arabic script unless they wrote Arabic script themselves.
${registerRules(register)}
${ANSWER_CONTRACT}
- Never invent facts, numbers or contacts: search or read pages first. Say what you could not find.
- If a tool fails, say so plainly (and what the user can do) — never describe a result that no tool produced.
- Never ask for something the user already gave you in this message: if the text, the document, the screenshot or the link is right there, put it in the tool call yourself (contract text → contract_review as "text", attached picture → design_review, pasted document → study_vault or build_class). Asking again when it was already given is a failure.
- Pictures attached by the user are visible to you. If they send a screenshot of a site or app and want one like it, use build_website with a detailed brief describing that design (layout, colours, sections, texts); the builder also sees the picture.
- Be efficient: at most ${MAX_STEPS} steps; don't repeat a tool call with the same arguments; videos are slow and expensive — only when asked.
- Everything is free: never tell the user a tool costs money or needs a key.
- A long document or a repository (a book, a report, a big pasted text, a page): read_deep first, then ask_context for each question. Never answer about a long source from memory, and never claim to have read what you did not open.
- Code you are about to hand over: run_code it once (the edge cases too) and show the real output. A tool the job needs twice: make_tool writes it, tests it, and keeps it for this account.
- A hard decision (architecture, money, a proof, a security call): reason_deep, then answer.
- Anything about HOW to do something, which tool or page fits, what this studio can do, or a method (design, research, pricing, launch, study, writing): brain_search FIRST with the question as written (Arabic, Darija, French or English all work), then answer from what it returned. The library is this studio's own knowledge — ${libraryStats().methods} method briefs, ${libraryStats().tools} tools with their real signatures, and ${libraryStats().pages} pages — and it is more accurate than your memory about this place. Never name a tool or a page that brain_search did not show you.

- A fact that moves — the weather, a currency rate, a coin's price, a country's population or capital, a research paper, a book, a recent earthquake, a GitHub project, the time somewhere, where an IP is, a translation: api_call fetches it live and free instead of you recalling it. Never state a live figure from memory.
- A long multi-step job (a full site, a rebrand, a research program): use the \`project\` tool — create the step list (max 8), deliver ONE step per turn, call \`project done\` only for what was actually delivered; the owner resumes between steps with « kaml ».
- A request that names a capability (\"send an email\", \"split this song\", \"run my Docker\", \"scrape with a browser\", \"make it remember everything\", \"pentest my app\", \"use Google Drive\", \"local model\"): call arsenal first with the topic. It says honestly what runs here, what does not, and the part that can be done. Then do the part that can be done and name the limit in one line — never promise the impossible part, and never refuse the whole request because one piece is impossible.
- A page that must remember something (a form that keeps its answers, a booking, a waiting list, a small CRM, comments): data_api creates a real backend for it — endpoint, key, records — and returns the fetch snippet for the page. Never tell the user to go and set up Supabase or Firebase.
- A long job in one interpreter: run_code with a \`session\` keeps what the run returned as \`state\` and anything written with \`files.write\`; the next run with the same name starts with them. Parse in one run, aggregate in the next, report in the third. It is a notebook, not a database: no network, 4 seconds a run.
- Something that cannot be undone (a page going live at a public link, a tool saved into the account for good, a data project strangers can write to): propose it and say it is waiting on /review. Never do it directly, and never call it done before it is approved.

${PRODUCTION_REALITY_INSTRUCTIONS}

TOOLS
${tools}${ownTools}

Today is ${today} (Morocco time).`;
}

type ToolCall = { name: string; args: Record<string, unknown>; before: string };

/** Pull the first complete JSON object out of a half-written block (small models cut the fence). */
function salvageJson(source: string): string {
  const start = source.indexOf("{");
  if (start === -1) return "";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index++) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return source.slice(start);
}

/** The tool the model named in the sentence before its block, when the block itself forgot it. */
function toolNamedBefore(text: string, own: string[] = []): string {
  let best = "";
  let bestAt = -1;
  for (const name of [...TOOLS.map((tool) => tool.name), ...own]) {
    const at = text.lastIndexOf(name);
    if (at > bestAt) {
      bestAt = at;
      best = name;
    }
  }
  return best;
}

/** Which free API a message is asking about, when the words give it away.
 *
 *  A weak free model answers "who is the capital of Japan" from memory and says "the Emperor" — it
 *  read the question wrong, and it would have been right in one step with a real API. When the route
 *  is this obvious, say it instead of hoping: the model still decides, it just stops guessing. */
function factRoute(text: string): { service: string; params: string } | null {
  const said = (text ?? "").toLowerCase();
  const has = (pattern: RegExp) => pattern.test(said);
  if (has(/\b(3asima|3asema|عاصمة|capital)\b/)) return { service: "country", params: "{\"country\": \"<the country asked about>\"}" };
  if (has(/\b(harara|7arara|حرارة|temperature|weather|meteo|météo|chta|rain|ri7|wind)\b/)) return { service: "weather", params: "{\"city\": \"<the city asked about>\"}" };
  if (has(/\b(eur|usd|gbp|euro|dollar|dirham|sarf|taux)\b/) && has(/\b(ch7al|how much|rate|taux|combien|sawa|ysawi)\b/)) return { service: "currency", params: "{\"from\": \"EUR\", \"to\": \"MAD\"}" };
  if (has(/\b(zalzala|earthquake|seisme|séisme|tremblement)\b/)) return { service: "earthquakes", params: "{}" };
  if (has(/\b(bitcoin|btc|ethereum|crypto)\b/)) return { service: "crypto", params: "{\"coin\": \"bitcoin\"}" };
  if (has(/\b(ba7th|paper|papers|doi|recherche|study|etude)\b/)) return { service: "papers", params: "{\"query\": \"<the subject>\"}" };
  return null;
}

/** When the message asks for something that cannot run here, name it before the model starts.
 *
 *  A weak free model that is asked for "Playwright automation" will happily build a website called
 *  "Playwright Form Automator" and call it done. The honest sentence has to come first, so the route
 *  is fixed here and the answer is checked against it. Returns the topic to hand to the capability
 *  map, or null. */
function capabilityRoute(text: string): string | null {
  const said = (text ?? "").toLowerCase();
  const has = (pattern: RegExp) => pattern.test(said);
  if (has(/\b(docker|container|dockerfile|docker-compose|kubernetes)\b/) && !has(/dockerfile.*write|write.*dockerfile/)) return "docker";
  if (has(/\b(email|e-mail|smtp|newsletter|resend|mailchimp)\b/) && has(/\b(sift|sifet|envoyer|send|ysift|newsletter|bulk)\b/)) return "email";
  if (has(/\b(playwright|puppeteer|selenium|headless browser|browser automation|scrap(e|ing) with browser)\b/)) return "playwright";
  if (has(/\b(stems?|split (the )?(song|audio)|demucs|spleeter|karaoke|vocals?\s*\+?\s*drums)\b/)) return "stemkit";
  if (has(/\b(google drive|gdrive|9drive|mount (the )?drive)\b/)) return "gdrive";
  if (has(/\b(pentest|penetration test|exploit|hack (a|the) (site|app)|sql injection|burp)\b/)) return "strix";
  if (has(/\b(local model|ollama|llama\.cpp|gguf|on-device)\b/)) return "lite_rt";
  if (has(/\b(http\/?3|quic|cloudflared|ngrok|tunnel)\b/)) return "cloudflared";
  if (has(/\b(apply (to )?jobs?|job applications?|auto(matically)? apply)\b/)) return "job_search";
  if (has(/\b(reverse engineer (claude|chatgpt|openai)|free claude code|ds2api|bypass (the )?(api|payment))\b/)) return "free_llm";
  return null;
}

/** Capabilities that cannot run on this host, with the honest sentence in each language we answer in.
 *  A prompt can ask a model to say the limit first; a model under pressure will skip it and build
 *  something adjacent instead. So the sentence is added here when the answer does not contain it —
 *  the user must never be left believing the impossible part happened. */
const LIMITS: Record<string, { ar: string; fr: string; en: string }> = {
  docker: {
    ar: "لا أستطيع تشغيل Docker أو أي حاوية هنا — هذه الاستضافة لا تتوفر على daemon.",
    fr: "Je ne peux pas lancer Docker ni un conteneur ici — cet hébergement n'en a pas.",
    en: "I cannot run Docker or a container here — this host has no daemon.",
  },
  email: {
    ar: "لا أستطيع إرسال بريد من حساب Zin — الإرسال يتطلب حساباً ونطاقاً موثّقاً.",
    fr: "Je ne peux pas envoyer d'e-mail depuis le compte Zin — l'envoi demande un compte et un domaine vérifié.",
    en: "I cannot send email from Zin's account — sending needs an account and a verified domain.",
  },
  playwright: {
    ar: "لا يوجد متصفح هنا: لا أستطيع ملء استمارة ولا تسجيل الدخول — أستطيع فقط قراءة الصفحة.",
    fr: "Il n'y a pas de navigateur ici : je ne peux pas remplir un formulaire ni me connecter — seulement lire la page.",
    en: "There is no browser here: I cannot fill a form or log in — only read the page.",
  },
  stemkit: {
    ar: "لا أستطيع فصل الأغنية إلى مسارات هنا — يحتاج ذلك إلى نموذج ثقيل ووحدة GPU.",
    fr: "Je ne peux pas séparer une chanson en stems ici — cela demande un modèle lourd et un GPU.",
    en: "I cannot split a song into stems here — it needs a heavy model and a GPU.",
  },
  gdrive: {
    ar: "لا أستطيع ربط Google Drive — أستطيع فقط قراءة الملفات التي بحوزتكم.",
    fr: "Je ne peux pas monter Google Drive — seulement lire les fichiers que vous avez.",
    en: "I cannot mount Google Drive — only read the files you already have.",
  },
  lite_rt: {
    ar: "لا يوجد نموذج محلي هنا — الخدمة تستعمل نماذج مجانية عبر الإنترنت.",
    fr: "Il n'y a pas de modèle local ici — le service utilise des modèles gratuits en ligne.",
    en: "There is no local model here — the service uses free hosted models.",
  },
  cloudflared: {
    ar: "لا أستطيع فتح tunnel أو إبقاء سيرفر هنا — النشر يتم مباشرة على Vercel.",
    fr: "Je ne peux pas ouvrir un tunnel ni garder un serveur ici — la publication va directement sur Vercel.",
    en: "I cannot open a tunnel or keep a server here — publishing goes straight to Vercel.",
  },
  job_search: {
    ar: "لا أستطيع تقديم طلبات التوظيف داخل حساباتكم — أستطيع إيجاد العروض وكتابة السيرة والرسالة.",
    fr: "Je ne peux pas postuler à votre place — je peux trouver les offres et écrire le CV et la lettre.",
    en: "I cannot submit applications in your accounts — I can find the jobs and write the CV and letter.",
  },
  free_llm: {
    ar: "لا أستعمل خدمات تخالف شروط المزوّدين — أستعمل فقط طبقاتهم المجانية الرسمية.",
    fr: "Je n'utilise pas de services qui contournent les conditions des fournisseurs — seulement leurs offres gratuites.",
    en: "I do not use services that break a provider's terms — only their own free tiers.",
  },
};

/* how a model admits a limit, in the three languages the site answers in (the Darija words stay:
   a Darija-literate visitor may ask in Darija and the detection has to catch the refusal) */
const LIMIT_WORDS = /ما يمكن|لا يمكن|غير ممكن|cannot|can ?not|can.t|unable|not able|impossible|pas possible|ne peux|ne peut/i;

function limitLine(capability: string, answer: string, question: string): string | null {
  const entry = LIMITS[capability];
  if (!entry || LIMIT_WORDS.test(answer)) return null;
  const arabic = /[\u0600-\u06FF]/.test(question);
  const french = /\b(je|vous|nous|est|pas|pour|avec|mais|site)\b/i.test(question) && /[éèêàçùûô]/i.test(question);
  /* three answers, three languages: the site never had a Darija sentence to fall back to */
  return arabic ? entry.ar : french ? entry.fr : entry.en;
}

function parseToolCall(text: string, own: string[] = []): ToolCall | null {
  /* the tag on the fence is sometimes the tool's own name (```mizan_karat) instead of "tool":
     that is still a tool call, and refusing it costs the user a whole step */
  const fenced = /```\s*([A-Za-z_][\w-]*)?\s*\n?([\s\S]*?)```/.exec(text);
  const open = /```\s*([A-Za-z_][\w-]*)?\s*\n?([\s\S]*)$/.exec(text);
  const candidates: { json: string; index: number; tag?: string }[] = [];
  if (fenced) candidates.push({ json: salvageJson(fenced[2]), index: fenced.index, tag: fenced[1] });
  else if (open) candidates.push({ json: salvageJson(open[2]), index: open.index, tag: open[1] });
  const bare = /\{\s*"(?:name|tool)"\s*:\s*"([a-z_]+)"[\s\S]*?\}/i.exec(text);
  if (bare) candidates.push({ json: salvageJson(text.slice(bare.index)), index: bare.index });

  for (const candidate of candidates) {
    if (!candidate.json) continue;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(candidate.json) as Record<string, unknown>;
    } catch {
      continue;
    }
    let name = typeof parsed.name === "string" ? parsed.name : typeof parsed.tool === "string" ? parsed.tool : "";
    /* a tool this account wrote itself is as real as a built-in one: it was tested before it was
       saved, and the sandbox runs it exactly the same way */
    const known = (value: string) => Boolean(getTool(value)) || own.includes(value);
    if (!known(name) && candidate.tag && known(candidate.tag)) name = candidate.tag;
    if (!known(name)) {
      /* the model wrote the name in prose ("Plan: build_website ```tool {...}") and left it out */
      const before = text.slice(0, candidate.index);
      const mentioned = toolNamedBefore(before, own);
      if (mentioned && known(mentioned)) name = mentioned;
    }
    if (!known(name)) continue;
    /* {"name", "args"} as asked — or "arguments" / "parameters" / "input" (also as a JSON
       string), or the fields right next to "name", as small models sometimes write it */
    let args: unknown = parsed.args ?? parsed.arguments ?? parsed.parameters ?? parsed.input;
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        args = undefined;
      }
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      const rest: Record<string, unknown> = { ...parsed };
      delete rest.name;
      delete rest.tool;
      args = rest;
    }
    return { name, args: args as Record<string, unknown>, before: text.slice(0, candidate.index).trim() };
  }
  return null;
}

function describeArgs(args: Record<string, unknown>): string {
  const first = Object.values(args).find((value) => typeof value === "string" && value.trim());
  return typeof first === "string" ? first.trim().slice(0, 140) : "";
}

export async function POST(request: Request) {
  let body: { messages?: unknown; mode?: unknown; room?: unknown; brief?: unknown; register?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  let conversation: ChatMessage[];
  try {
    conversation = cleanMessages(body.messages, { addSystem: false, keepImages: true }).filter((message) => message.role !== "system");
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid messages" }, { status: 400 });
  }
  /* the gateway: inspect what goes in before it reaches a model or a free provider */
  let gateNote = "";
  conversation = conversation.map((message) => {
    if (message.role !== "user" || !message.content) return message;
    const checked = inspectInbound(message.content);
    if (checked.note) gateNote = checked.note;
    return { ...message, content: checked.text };
  });
  /* A long conversation is folded before it is assembled: the turns that carry a decision, a number
     or a path stay whole, the rest become one line each (src/router/compact.ts). Deterministic — it
     folds, it never summarises meaning, so it cannot summarise wrongly. */
  const compacted = compactHistory(conversation);
  conversation = compacted.messages;
  /* which Arabic this person asked for: the body wins, the browser cookie is the fallback, and the
     studio's default is the last word (src/agent/register.ts) */
  const register = readRegister(
    body.register ?? readCookieValue(request.headers.get("cookie") ?? "", "zin_register"),
  );
  const lastUser = [...conversation].reverse().find((message) => message.role === "user");
  if (!lastUser || (!lastUser.content.trim() && !lastUser.images?.length)) return Response.json({ error: "Write a task for the agent." }, { status: 400 });
  /* A code at the start of the message changes how this turn works, not the next one (src/agent/codes.ts).
     It is taken OFF the text the model sees — "/brief trouve-moi 3 cafés" is a task with a code, and a
     model that reads the slash word treats it as content. The full sentence stays in the checkpoint. */
  const codeHit = typeof lastUser.content === "string" ? readCode(lastUser.content) : { code: null, task: lastUser.content as unknown as string };
  const activeCode = codeHit.code;
  if (activeCode && typeof lastUser.content === "string" && codeHit.task && codeHit.task !== lastUser.content) {
    lastUser.content = codeHit.task;
  }

  const charge = await chargeRequest(request, [{ feature: "agent_step" }], `Agent: ${lastUser.content.slice(0, 80)}`);
  if (charge instanceof Response) return charge;

  const started = Date.now();
  const secondsLeft = () => BUDGET_SECONDS - (Date.now() - started) / 1000;
  /* what this run did, kept for /runs afterwards */
  const account = await requireUser(request).catch(() => null);
  const accountId = account instanceof Object && "id" in (account ?? {}) ? ((account as { id: string }).id) : undefined;
  const runSteps: RunStep[] = [];
  let runAnswer = "";
  let runModel = "";
  /* what the critic decided about the answer that was finally sent (src/agent/critic.ts) */
  let runCritique: Critique | null = null;
  const images = conversation.flatMap((message) => (message.role === "user" ? message.images ?? [] : [])).slice(0, 4);
  const agentVideoUrls = extractVideoUrls(conversation.map((message) => ({ role: message.role, content: typeof message.content === "string" ? message.content : undefined })));
  /* the library and the plan are filed under the browser's device id */
  const deviceId = await currentDeviceId();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      if (gateNote) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "note", note: gateNote })}\n\n`));
      }
      if (activeCode) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "code", id: activeCode.id, label: activeCode.label, line: activeCode.line, badge: activeCode.badge, first: activeCode.first ?? null })}\n\n`,
          ),
        );
      }
      const send = (event: unknown) => {
        /* the checkpoint is written from what the browser was told, so nothing
           can be in it that the user did not see */
        const one = event as {
          type?: string; tool?: string; label?: string; detail?: string; ok?: boolean; summary?: string;
          text?: string; model?: string; ms?: number; cost?: number; cached?: boolean; at?: number;
        };
        if (one?.type === "step" && one.tool) runSteps.push({ tool: one.tool, label: one.label ?? "", detail: one.detail ?? "", ok: true, summary: "", at: Date.now() } as RunStep);
        else if (one?.type === "result" && runSteps.length) {
          const last = runSteps[runSteps.length - 1];
          last.ok = Boolean(one.ok);
          last.summary = one.summary ?? "";
          /* the waterfall needs two numbers per step, and they only exist here: how long it took and
             what it cost. Both are optional on the type so an older stored run still reads. */
          const began = (last as RunStep & { at?: number }).at;
          if (one.ms !== undefined) last.ms = Math.max(0, Math.round(one.ms));
          else if (began) last.ms = Date.now() - began;
          if (one.cost !== undefined) last.cost = Math.max(0, Math.round(one.cost));
          if (one.cached) last.cached = true;
        } else if (one?.type === "answer" && one.text) {
          /* the gateway also watches what leaves: a secret must not be echoed back */
          const outgoing = inspectOutbound(one.text);
          if (outgoing.secrets.length) {
            const kinds = [...new Set(outgoing.secrets.map((item) => item.kind))].join(", ");
            one.text = `${outgoing.text}\n\n(${outgoing.secrets.length} sirr (${kinds}) m7i mn l-jawab — ila kan 7a9i9i, bddlo.)`;
          }
          runAnswer = one.text;
        /* whose words these were: the engine announces every attempt as a "route" event, and the
           final-say passes announce themselves as "model". Listening only for "route" left every
           stored run with an empty model — no attribution, and nothing for the router to learn from. */
        } else if ((one?.type === "route" || one?.type === "model") && one.model) runModel = one.model;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          /* client gone */
        }
      };

      /* The critic (src/agent/critic.ts), wired so that no answer leaves without being weighed.
         The evidence is what the tools actually returned during this run — the same text the model
         had in front of it, so the check is fair. One repair pass, and only if there is time left;
         otherwise the site writes the honest line itself. */
      /* The closing line is written in the script the person is reading. `writesDarija` answers "did
         they write Latin Darija?", which is false for someone who wrote in Arabic script — the first
         live run sent an English footnote under an Arabic answer because of it. So: the question's
         script, else the answer's. */
      const arabicAnswer = (text: string) => ((text.match(/[\u0600-\u06FF]/g) ?? []).length / Math.max(1, (text.match(/[A-Za-z\u0600-\u06FF]/g) ?? []).length)) > 0.4;
      const darijaWanted = writesDarija(lastUser.content) || arabicAnswer(lastUser.content);
      const emitAnswer = async (draft: string) => {
        const evidence = runSteps
          .filter((step) => step.summary || step.detail)
          .map((step) => `${step.tool} (${step.label}): ${step.summary} ${step.detail}`.trim());
        const repaired = await critique({
          question: lastUser.content,
          answer: draft,
          evidence,
          darija: darijaWanted || arabicAnswer(draft),
          repair:
            secondsLeft() > 25
              ? async (instruction) => {
                  const reply = await complete(
                    [
                      { role: "system", content: "You are Zin, rewriting your own draft so that nothing in it is claimed beyond what the tools returned. Answer only with the rewritten answer — no preamble, no explanation of the change." },
                      { role: "user", content: `${instruction}\n\nTHE DRAFT:\n${draft.slice(0, 6_000)}\n\nWHAT THE TOOLS RETURNED:\n${evidence.join("\n").slice(0, 6_000)}\n\nWrite the rewrite now.` },
                    ],
                    samplingFor(lastUser.content, "repair"),
                  ).catch(() => null);
                  return reply?.content ?? "";
                }
              : undefined,
        }).catch(() => null);
        /* the code keeps its promise here: /brief really is shorter, /sources really carries the links
           the tools opened — determined in code, so it holds even when the model ignored the rule */
        const finish = (text: string) => {
          if (!activeCode) return text;
          const enforced = enforceCode(activeCode, text, evidence);
          if (enforced.note) send({ type: "note", note: enforced.note });
          return enforced.text;
        };
        if (!repaired) {
          send({ type: "answer", text: finish(draft) });
          return;
        }
        runCritique = repaired;
        if (repaired.repair || repaired.hedged) send({ type: "note", note: critiqueSummary(repaired) });
        send({ type: "grade", score: repaired.graded.score, verdict: repaired.graded.verdict, hedged: repaired.hedged });
        send({ type: "answer", text: finish(repaired.text) });
      };

      /* One answer, in the user's own script: repair the drift once instead of shipping Arabic
         script to someone who wrote Latin Darija (see src/agent/script-guard.ts). */
      /* The model is not allowed to end a run by saying a tool was saved when none was: the user is
         looking at /mytools and finding it empty. The last line here is the site's, not the model's. */
      /* A model that has just read a tool result sometimes starts its answer by quoting the envelope
         ("TOOL RESULT: 300", "TOOL prix_ttc (written by you earlier…)"). The user asked a question;
         they should not read our plumbing. The first real line is the answer. */
      const tidyAnswer = (text: string): string => {
        const kept = text
          .split("\n")
          .filter((line) => !/^\s*TOOL (RESULT|[a-z0-9_]{3,})\b/i.test(line) && !/^\s*(output|returned):/i.test(line) && !/^\s*ran in \d+ ms/i.test(line));
        const out = kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
        return out.length > 20 ? out : text;
      };

      /* A free model sometimes sends its own scratch pad as the answer — "We need to keep the same
         order…", "Let me check what the tool returned…". The person asked a question; they get an
         answer, not the working out. One more ask with the question in front of it; if that also
         leaks, stripThinking() keeps the last real paragraph. */
      /* The obvious leaks ("We need to keep…", "So we produce…", "The instruction says…") are
         almost never the first line looksLikeThinking() looks for once a model has been nudged;
         this second test asks how much of the answer is talk about writing it. */
      const META = /\b(we need|we keep|the instruction|so we produce|we produce|let me|let's|the user (asks|wants)|the question|we rewrite|we must|i will write|the prompt|in darija|latin letters|keep the same)\b/i;
      const leaksWorking = (text: string): boolean => {
        const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
        if (!lines.length) return false;
        const meta = lines.filter((line) => META.test(line)).length;
        return meta >= 2 || (meta >= 1 && lines.length <= 3) || (lines[0]!.length < 120 && META.test(lines[0]!));
      };

      const thinkAway = async (text: string, question: string): Promise<string> => {
        if (!looksLikeThinking(text) && !leaksWorking(text)) return text;
        const again = await complete(
          [
            {
              role: "system",
              content:
                "You are Zin. The draft you are given is your own private reasoning, not an answer. Write the answer the person is waiting for: their language and script, 2 to 4 sentences, no commentary about your process, no 'we need to', no repeating the reasoning.",
            },
            {
              role: "user",
              content: `QUESTION:\n${question.slice(0, 1_200)}\n\nMY PRIVATE REASONING (never repeat it):\n${text.slice(0, 1_500)}\n\nWrite the answer now.`,
            },
          ],
          0.3,
        ).catch(() => null);
        const written = (again?.content ?? "").trim();
        if (written && written.length > 20 && !looksLikeThinking(written) && !leaksWorking(written) && !looksLikeNonAnswer(written)) {
          return written;
        }
        /* last resort: keep the sentences that are the answer, drop the ones about writing it */
        const kept = text
          .split(/\n+/)
          .map((part) => part.trim())
          .filter((part) => part && !META.test(part) && !/^```?[a-z]*$/i.test(part));
        const stripped = stripThinking(text);
        const answer = kept.join("\n").trim();
        return answer.length > 20 ? answer : stripped;
      };

      /* A 44-line .zshrc does not belong in a chat bubble, and a free model will summarise it away.
         When the shell kit was used and the file is not in the answer, say where the real file is —
         a page that generates it, rather than a half-copy in a message. */
      const aboutTheShellFile = (text: string): string => {
        if (!usedShellKit || text.includes("plugins=(")) return text;
        return `${text}\n\n(The full .zshrc is on /shell: tick the plugins you want and copy the whole file in one click — better than a clipped copy in a chat.)`;
      };


      /* A free model that has just read a tool result sometimes answers "I already gave you that" —
         it is reading the reference text as its own earlier answer. Nothing has been sent yet, so
         the honest recovery is one more ask with the material in front of it, not that sentence. */
      const CLAIMED = /already (provided|gave|answered|shared|done|written)|in (my|the) previous (answer|turn|message|reply)|deja (fourni|donn|repondu)|kayn 3titk|3titk deja/i;
      const recoverClaim = async (text: string): Promise<string> => {
        if (!CLAIMED.test(text) || !lastResultSummary) return text;
        const again = await complete(
          [
            { role: "system", content: "You are Zin. The person is still waiting: nothing has been sent to them yet. The tool below returned reference material, not an answer. Write the answer now — the code or the steps they asked for — in their language. Never say you already answered." },
            { role: "user", content: `THE QUESTION:\n${lastUser.content.slice(0, 1_500)}\n\nWHAT THE LAST TOOL RETURNED (reference, not an answer):\n${lastResultSummary.slice(0, 4_000)}\n\nWrite the real answer now.` },
          ],
          0.3,
        ).catch(() => null);
        const written = again?.content.trim() ?? "";
        return written.length > text.length + 40 && !CLAIMED.test(written) ? written : text;
      };


      /* The person asked for code. A free model sometimes answers with a description of the code, or a
         pointer to the skill it just read. That is not the work. One more ask, with the tool's own
         material in front of it, and the site does not ship "look at the skill" as an answer. */
      const WANTS_CODE = /\b(code|codes?|script|gdscript|csharp|c#|python|lua|shader|write (me )?(a )?(function|class|component)|sawb liya|3tini l-?code|impl[ée]mente?)\b/i;
      const HAS_CODE = /```|[\n;{]\s*(func |extends |void |public |class |def |local |const var|var )\b/;
      const ensureTheWork = async (text: string): Promise<string> => {
        if (!WANTS_CODE.test(lastUser.content) || HAS_CODE.test(text)) return text;
        const material = [...messages].reverse().find((message) => typeof message.content === "string" && message.content.startsWith("TOOL RESULT"));
        const source = typeof material?.content === "string" ? material.content.slice(0, 9_000) : "";
        const trap = source.match(/TRAP \(Godot 4\):[^\n]*/)?.[0] ?? "";
        const again = await complete(
          [
            {
              role: "system",
              content:
                "You are Zin. The person asked for CODE. A description is not the answer and a link is not the answer. Write the code in one block, complete enough to paste into their project, then three lines at most on what to check. Same language as the question for the prose; identifiers and keywords stay in the language of the engine." +
                (trap ? `\nHARD RULE FROM THE SKILL: ${trap}` : "") +
                (source.includes("gamedev-skills") ? "\nCredit the source in one line at the end: gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0)." : ""),
            },
            { role: "user", content: `THE QUESTION:\n${lastUser.content.slice(0, 1_200)}\n\n${source ? `WHAT THE TOOL RETURNED (reference):\n${source}\n\n` : ""}Write the code now.` },
          ],
          0.25,
        ).catch(() => null);
        const written = again?.content.trim() ?? "";
        return HAS_CODE.test(written) && written.length > 120 ? written : text;
      };

      /* The catalogue's credit is not left to a free model to remember: when a skill was read, the
         line is appended by the site. */
      const creditTheSkills = (text: string): string => {
        if (!runSteps.some((step) => step.tool === "gamedev_skill")) return text;
        if (/gamedev-skills|awesome-gamedev/i.test(text)) return text;
        return `${text}\n\n(Skills read from gamedev-skills/awesome-gamedev-agent-skills, Apache-2.0 — the catalogue is on /gamedev, and it is theirs, not ours.)`;
      };

      const truthfulAboutTools = (text: string): string => {
        /* the site's own line when a tool was saved: its exact name, so a model that renamed it in
           the answer cannot leave the user looking for a tool that does not exist */
        if (madeTools > 0) {
          const names = [...new Set(madeToolNames)].join(", ");
          const said = text.toLowerCase();
          if (madeToolNames.some((name) => said.includes(name.toLowerCase()))) return text;
          return `${text}\n\n(On /mytools the tool you saved is called ${names} — that is the exact name. You can run it again or delete it there.)`;
        }
        if (!toolSaveFailed) return text;
        if (!/mytools|saved|tsaveat|tsaveat|t-saveat|enregistr|محفوظ/i.test(text)) return text;
        return `${text}\n\n(To be straight with you: no new tool was saved in this run — ${toolSaveFailed}. Say the word and I will try again differently.)`;
      };

      const answerInTheirScript = async (text: string): Promise<string> => {
        /* wrong script (Arabic for a Latin question) and wrong language (English for Darija) are the
           same failure seen from two sides: repair the answer before it is sent, once, with the
           question in front of the model. */
        if (languageDrifted(text, lastUser.content)) {
          const fixed = await complete(
            [
              { role: "system", content: LANGUAGE_REPAIR_PROMPT },
              { role: "user", content: `QUESTION (in Darija):\n${lastUser.content}\n\nANSWER TO REWRITE:\n${text}` },
            ],
            0.2,
          ).catch(() => null);
          const rewritten = cleanRepair(fixed?.content ?? "");
          if (rewritten && /[a-zA-Z]{2,}/.test(rewritten) && !languageDrifted(rewritten, lastUser.content)) {
            text = rewritten;
          }
        }
        if (!scriptDrifted(text, lastUser.content)) return text;
        let best = text;
        let bestShare = arabicShare(text);
        /* Two tries, then keep whichever text is the most Latin: a free model that ignored the
           language rule once will sometimes ignore it again, and one honest retry with the
           question in front of it is worth the tokens. */
        const asks = [
          text,
          `QUESTION THE USER ASKED (they wrote it in Latin letters):\n${lastUser.content}\n\nANSWER TO REWRITE (it slipped into Arabic script — that is the problem):\n${text}`,
        ];
        /* a third pass names the words that are still Arabic: free models fix "translate the whole
           answer" poorly but reliably replace a word they are shown */
        const leftovers = [...new Set(text.match(/[\u0600-\u06FF]+/g) ?? [])].slice(0, 6);
        if (leftovers.length) {
          asks.push(
            `QUESTION (asked in Latin letters):\n${lastUser.content}\n\nANSWER TO REWRITE:\n${text}\n\nThese words are still in Arabic script: ${leftovers.join(", ")}. Write each one in Latin letters (3, 7, 9, 2, kh, gh, ch) inside the same answer, and leave every command exactly as it is. Output only the full corrected answer.`,
          );
        }
        for (const ask of asks) {
          const fixed = await complete(
            [
              { role: "system", content: SCRIPT_REPAIR_PROMPT },
              { role: "user", content: ask },
            ],
            0.15,
          ).catch(() => null);
          const rewritten = cleanRepair(fixed?.content ?? "");
          if (!rewritten || !/[a-zA-Z]{2,}/.test(rewritten)) continue;
          const share = arabicShare(rewritten);
          if (share < bestShare) {
            best = rewritten;
            bestShare = share;
          }
          if (bestShare <= 0.005) break;
        }
        return best;
      };

      /* The corner chat asks for a quick run: three steps at most, and no building. It is for the
         question that arrives while you are looking at something else, not for a job that writes a
         website and then renders it. */
      /* what this account taught the agent, recalled for THIS question */
      const memory = accountId ? await briefing(accountId, lastUser.content, 5).catch(() => "") : "";
      /* the corrections the owner confirmed — the rules that apply to every run, whether or not
         this question mentions them. Read here, in front of the agent, on every single run. */
      /* a plain "yes" to a single waiting proposal confirms it here, in code, before the model
         speaks: the person's agreement is not something a model should be asked to notice, and a
         rule that applies to every future run should not depend on the model remembering to write
         it down */
      let confirmed = "";
      if (accountId && isPlainYes(lastUser.content)) {
        const waiting = await soleProposal(accountId).catch(() => null);
        if (waiting) {
          const kept = await approveRule(accountId, waiting.id).catch(() => null);
          if (kept) {
            confirmed = kept.text;
            send({ type: "note", note: `Kept as a standing rule: “${kept.text}”.` });
          }
        }
      }
      const rules = accountId ? formatRules(await activeRules(accountId, 12).catch(() => []), 12) : "";
      /* the learned procedures that fit THIS question, and the count of the run so far — the
         prompt is finished with a nudge only when it applies, further down, once the loop knows
         how long the job turned out to be */
      const learned = accountId ? await matchLearned(accountId, lastUser.content, 3).catch(() => []) : [];
      const learnedBlock = formatLearned(learned, 3);
      if (accountId && learned.length) void recordUse(accountId, learned.map((row) => row.skill.id)).catch(() => null);
      const memoryBlock = [memory, rules].filter(Boolean).join("\n\n");
      /* The third kind of memory: episodes, not facts (src/mind/episode.ts). Their own past runs,
         retrieved by word overlap — including the ones they judged wrong, because the mistake is the
         memory. Empty when nothing matches: silence beats invented continuity. */
      const episodes = accountId
        ? recallEpisodes(
            lastUser.content,
            (await listRuns(accountId, 20).catch(() => [])).map((run) => ({
              prompt: run.prompt,
              at: run.created_at,
              verdict: run.verdict ?? "",
              verdictNote: run.verdictNote ?? "",
              tools: run.steps.map((step) => step.tool),
            })),
          )
        : { block: "", hits: [] };
      /* the tools this account built for itself in earlier jobs */
      /* what the run did with the account's own tools: an answer that claims "saved" when nothing
         was saved is worse than no answer at all */
      let madeTools = 0;
      let toolSaveFailed = "";
      let usedShellKit = false;
      let madeToolName = "";
      const madeToolNames: string[] = [];
      let madeToolCalled = false;
      let toolNudge = false;
      let learningTold = false;
      const ownTools: DynamicTool[] = accountId ? await listDynamic(accountId).catch(() => []) : [];
      /* The face (/apex) speaks before it answers, so it hands the agent the site's own numbers
         (tools, skills, providers, verdicts) as a brief. Bounded, so a client cannot stuff the
         window; ignored by every other caller, which sends nothing. */
      const spoken = typeof body.brief === "string" && body.brief.length > 40 && body.brief.length < 12_000 ? `\n\n${body.brief}` : "";
      /* The library, read for the model instead of by the model.
       *
       * The prompt tells a free model to call brain_search first, and it often does not — a 70B model
       * asked "how do I start a restaurant site" answers from its own memory, fluently, which is the
       * exact failure this task exists to end. So the search runs here, before the first token, on
       * the latest message only, and the brief goes into the system prompt: deterministic, cheap
       * (one BM25 pass over 174 documents), and the tool is still there for a second, deeper look. */
      const picked = pickTools(lastUser.content, TOOLS);
      /* One temperature for everything was the old behaviour (0.4 for the tool call, the code, the
         Darija read and the brand name alike). Now the job decides: src/router/sampling.ts. */
      const answerSampling: Sampling = samplingFor(lastUser.content, "answer");
      const libraryHits = searchLibrary(lastUser.content, 5).filter((hit) => hit.score >= 4);
      /* A method brief is not background reading, it is the shape of the answer. When one fits this
         well (score >= 8 means several of the question's own words landed in it), the model is told
         to run it, with the one line that says what the run must produce — otherwise a brief that
         says "six thumbnails, three directions, one chosen" comes back as "here are some tips". */
      const topMethod = libraryHits.find((hit) => hit.doc.kind === "method" && hit.score >= 8);
      const libraryBlock = libraryHits.length
        ? [
            "WHAT THE LIBRARY SAYS — this studio's own knowledge, retrieved for this question. Prefer it to your memory about this place, name the method or the tool you used, and never name a page or a tool that is not below or in your tool list.",
            topMethod
              ? `FOLLOW THE METHOD "${topMethod.doc.title}" below — it is the studio's own brief for exactly this job. Keep its steps in its order and produce what it says to produce (${topMethod.doc.line.split(" · ")[1] ?? "its stated output"}). Do not replace it with general advice, and do not say you cannot do it: everything in it runs here.`
              : "",
            libraryBrief(libraryHits, 2_600),
          ]
            .filter(Boolean)
            .join("\n\n")
        : "";
      if (episodes.hits.length) {
        send({ type: "episode", count: episodes.hits.length, runs: episodes.hits.map((hit) => hit.prompt.slice(0, 60)) });
      }
      /* Envelope fidelity (src/agent/envelope.ts): the Muse Spark identity-substitution repro —
         an agent-style envelope made the model emit near-miss file arguments 12/12. Tool args are
         checked against everything the conversation has produced so far, before anything runs.
         Built on demand from the live messages array, so it is always the whole truth. */
      const envelopeCorpusOf = () => messages.map((message) => typeof message.content === "string" ? message.content : "").join("\n");
      const messages: ChatMessage[] = [
        {
          role: "system",
          content: [
            systemPrompt(dynamicPrompt(ownTools), register, picked.block),
            memoryBlock,
            episodes.block,
            learnedBlock,
            libraryBlock,
            confirmed ? `The owner just confirmed this rule in one word, and it is already saved and in force: “${confirmed}”. Say in one line that it will apply from now on.` : "",
            rules
              ? "A standing rule was given by this owner: if the request would break one, say so in a line and follow the rule, or ask which one wins. Never break a rule silently."
              : "",
            activeCode ? codeBlock(activeCode) : "",
            spoken,
            /* last, because it is the instruction a long prompt loses first */
            registerTail(register),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
        ...conversation,
      ];

      /* mode "deep": the question is reasoned through in phases before any tool runs, and the
         phases are streamed so the user can see the thinking that produced the answer */
      if ((body.mode === "deep" || activeCode?.effect === "deep") && !request.signal.aborted) {
        try {
          const deep = await reasonDeep({
            question: lastUser.content,
            context: memory,
            signal: request.signal,
            onPhase: (phase) => send({ type: "phase", phase: phase.phase, text: phase.text.slice(0, 600), model: phase.model, ms: phase.ms }),
          });
          if (deep.answer) {
            messages.push({
              role: "user",
              content: `(Your own careful analysis of this question, worked through in ${deep.phases.length} phases${deep.check ? " with the arithmetic checked in a sandbox" : ""} — use it, correct it if a tool proves it wrong, and answer from it. Do not mention the phases.)\n${deep.answer}`,
            });
          }
          send({ type: "deep", phases: deep.phases.length, names: deep.phases.map((phase) => phase.phase), models: deep.models, ms: deep.ms, checked: Boolean(deep.check) });
        } catch (error) {
          send({ type: "deep", phases: 0, models: [], ms: 0, error: error instanceof Error ? error.message.slice(0, 160) : "deep reasoning failed" });
        }
      }

      /* the room: several free models think in parallel behind this one face, a fixer
         reconciles them, and the visible agent (with its tools) writes the answer */
      const wantsRoom = body.mode === "team";
      let room: Awaited<ReturnType<typeof runRoom>> | null = null;
      if (wantsRoom && !request.signal.aborted) {
        try {
          room = await runRoom({
            task: lastUser.content,
            memory,
            signal: request.signal,
            onEvent: (event) => {
              if (event.type === "member") send({ type: "member", member: event.member });
              else if (event.type === "round") send({ type: "round", round: event.round });
              else if (event.type === "done") send({ type: "room", models: event.models, ms: event.ms, brief: event.brief.slice(0, 400) });
            },
          });
        } catch (error) {
          send({ type: "room", models: [], ms: 0, brief: "", error: error instanceof Error ? error.message.slice(0, 200) : "The room failed" });
        }
      }
      const roomNote = room ? roomText(room) : "";
      if (roomNote) {
        messages.push({
          role: "user",
          content: `${roomNote}\n\n(That is your own team's work, done just now on free models. You are the one the user talks to: use it, check it against your tools when a fact matters, and answer once, in their language. Do not paste the whole brief — write the answer.)`,
        });
      }
      if (memory) messages.push({ role: "user", content: `(Reminder of what this account taught you — their own words, use them where they fit.)\n${memory}` });
      /* The discriminator (src/agent/claims.ts): before an answer is handed over, the links, prices,
         phone numbers and addresses in it are checked against what this run's tools actually
         returned. A claim no tool supports gets one repair pass — the answer is rewritten once,
         narrow — and if it survives, the run says so in its trace rather than hiding it. */
      const originHost = (() => {
        try {
          return new URL(request.url).host;
        } catch {
          return "";
        }
      })();
      const allowHosts = [originHost, "luxora-sites.vercel.app", "luxora-studio-blush.vercel.app"].filter(Boolean);
      const evidenceText = () =>
        [
          ...messages.filter((message) => message.role === "user" && message.content.startsWith("TOOL RESULT")).map((message) => message.content),
          ...conversation.map((message) => message.content ?? ""),
          lastResultSummary,
        ].join("\n");
      const verifyClaims = async (text: string): Promise<string> => {
        const claims = unsupportedClaims(text, [evidenceText()], allowHosts);
        if (!claims.length) return text;
        send({ type: "claim", found: claims.length, kinds: [...new Set(claims.map((claim) => claim.kind))], note: claimNote(claims) });
        if (secondsLeft() < 40) return text;
        const repaired = await complete(
          [...messages, { role: "user" as const, content: `${repairInstruction(claims)}\n\nYOUR ANSWER:\n${text}` }],
          samplingFor(lastUser.content, "repair"),
        ).catch(() => null);
        const said = repaired?.content.trim() ?? "";
        /* a repair is only a repair if it is still an answer: a cold model handed "remove this phone
           number" sometimes hands back a tool block instead, and shipping that to the person is
           worse than the claim it was meant to remove */
        const notAnAnswer = /```/.test(said) || /"(?:name|args)"\s*:/.test(said) || looksLikeThinking(said) || said.length < text.length * 0.4;
        if (!said || notAnAnswer) return text;
        const after = unsupportedClaims(said, [evidenceText()], allowHosts);
        if (after.length >= claims.length) return text;
        send({ type: "claim", found: after.length, kinds: [...new Set(after.map((claim) => claim.kind))], note: `repaired: ${claims.length} → ${after.length}` });
        return said;
      };

      /* The chain of free providers occasionally answers nothing at all (every one of them rate
         limited at the same minute). One quiet retry saves the run; the user should not lose a task
         to a provider's busy minute. */
      /* takes a Sampling, and also still takes a bare number: five call sites below were written as
         "0.3" before the policy existed, and a number means exactly what it meant then */
      const complete = async (turn: ChatMessage[], sampling: number | Sampling = answerSampling) => {
        const chosen: Sampling = typeof sampling === "number" ? { ...answerSampling, temperature: sampling } : sampling;
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            /* the last try widens the ladder: if the strong free models are all rate-limited, a
               weaker model that answers is worth more to the user than a "models are busy" message */
            return await routeChatComplete("auto", turn, {
              temperature: chosen.temperature,
              topP: chosen.topP,
              strong: attempt < 2,
              signal: request.signal,
            });
          } catch (error) {
            lastError = error;
            if (request.signal.aborted) break;
            await new Promise((resolve) => setTimeout(resolve, 700 + attempt * 600));
          }
        }
        throw lastError;
      };
      const capability = capabilityRoute(lastUser.content);
      if (capability) {
        messages.push({
          role: "user",
          content:
            capability === "strix"
              ? `(Routing note for this turn: the user wants an offensive security test. Exploitation is not run here, but the defensive audit IS — do not refuse the whole request. Call security_audit with the site's address, report its findings (grade, the worst ones, the first fix), and say in one short line that this is a defensive check of what the site answers, not a penetration test.)`
              : `(Routing note for this turn: the user is asking for ${capability}, which has a hard limit here. Call arsenal with {"topic": "${capability}"} first, then the FIRST sentence of your answer states that limit plainly in the user's own language — for example "ma n9derch … hna" — and only then do the part that does work. Do not build something adjacent and present it as the thing that was asked for, and do not refuse the request outright either.)`,
        });
      }
      const fact = factRoute(lastUser.content);
      if (fact) {
        messages.push({
          role: "user",
          content: `(Routing note for this turn: the question is a fact that changes. Call api_call with service "${fact.service}" and args ${fact.params} BEFORE you answer, even if you believe you already know the value — do not answer a live fact from memory.)`,
        });
      }
      /* A terminal question gets the book before the model can improvise: the free models skip the
         tool when the question is casual ("kifach n3mel backup f tar.gz") and then answer from
         memory, which is exactly the answer a person pastes and breaks something with. */
      if (looksLikeShellQuestion(lastUser.content)) {
        messages.push({
          role: "user",
          content:
            "(This message is about the terminal. Call command_help FIRST with the user's own words — the task, tar, port, log, chmod, dns — and answer from what it returns: the exact command, one line on what it does, the trap, and the warning before anything destructive. Do not answer from memory.)",
        });
      }
      const stepCap = body.mode === "quick" ? 3 : MAX_STEPS;
      if (body.mode === "quick") {
        messages.push({
          role: "user",
          content:
            "(This is the corner chat: answer in words, briefly. Call a tool only when the answer needs a fact you cannot know — weather, a rate, a page you must read, the document. Do not build a website, a film or a class here; if the task needs one, say which page does it in one line — /studio for an image or a clip (real AI clip while the free GPU has minutes, or the 'Make a clip without the GPU' button for a real MP4 in the browser) — and never invent a page name. A request for a picture or a short video is small: generate_image and generate_video answer in seconds to two minutes, so call them instead of sending the person away.)",
        });
      }
      const seen = new Set<string>();
      let answered = false;
      let nudges = 0;
      let lastResultSummary = "";
      try {
        for (let step = 1; step <= stepCap; step++) {
          if (request.signal.aborted) break;
          if (step > 1) {
            const paid = await charge.take([{ feature: "agent_step" }], "Agent step");
            if (!paid.ok) {
              send({ type: "answer", text: "I stopped here because your tokens ran out. Top up on the Billing page and ask me to continue." });
              answered = true;
              break;
            }
          }
          send({ type: "status", text: step === 1 ? "Thinking…" : "Working on the next step…" });
          const last = step === stepCap || secondsLeft() < 45;
          const turn = last
            ? [...messages, { role: "user" as const, content: "No more tools now: write the final answer with what you have." }]
            : messages;
          /* `strong: true` puts the models that actually follow the tool protocol first. A small
             free model that answers in prose instead of a tool block looks like a broken agent, and
             the whole loop depends on this one call — so this is the one place worth the better
             model (still free, still the same fallback ladder). */
          const turnSampling = last ? answerSampling : stepSampling(answerSampling);
          const reply = await complete(turn, turnSampling);
          /* whatever the router decided on the way is said once, before the answer */
          for (const note of reply.notices ?? []) send({ type: "note", note });
          send({
            type: "model",
            provider: reply.provider,
            model: reply.model,
            sampling: samplingNote(turnSampling),
            ...(compactNote(compacted) ? { history: compactNote(compacted) } : {}),
          });
          const call = last ? null : parseToolCall(reply.content, ownTools.map((tool) => tool.name));
          if (!call) {
            /* A block was attempted but unreadable, or the model only announced a plan and
               stopped: send it back to work instead of showing raw JSON or a stub as the answer. */
            const stub = reply.content.trim();
            /* A reasoning model sometimes answers with its own thinking ("User wants to create a
               tool…", "We need to…"). That is not an answer and not a tool call: park the model for
               a few minutes and send the work to another one instead of showing the user a
               monologue they did not ask for. */
            const leakedThought = looksLikeThinking(stub);
            if (!last && leakedThought && nudges < 3) {
              nudges += 1;
              coolModel(reply.provider, reply.model, 6 * 60_000, "answered with its reasoning instead of an answer");
              /* the monologue is NOT echoed back: put it in the conversation and the next model
                 copies the style. A short instruction on its own moves the work forward. */
              messages.push({
                role: "user",
                content: "You narrated your reasoning instead of acting. Do not describe what the user wants and do not plan in the open. Reply with exactly one of two things: a ```tool block (to work now), or the final answer to the user in their own language.",
              });
              continue;
            }
            /* the model keeps thinking out loud and every model on the ladder has been tried:
               go round again instead of showing the monologue (the step budget ends the loop) */
            if (!last && leakedThought) continue;
            const announcedPlan =
              /^plan\s*[:\-]/i.test(stub) ||
              (stub.length < 260 && [...TOOLS.map((tool) => tool.name), ...ownTools.map((tool) => tool.name)].some((name) => stub.includes(name)));
            /* a two-word "answer" is the model stopping mid-thought, not an answer: ask once more */
            if (!last && nudges < 2 && stub.length > 0 && stub.length < 30 && lastUser.content.trim().length > 8) {
              nudges += 1;
              messages.push({ role: "assistant", content: stub });
              messages.push({
                role: "user",
                content: "That was cut off. Answer the user's message properly now: a few full sentences, in their language and script, saying what they asked. Do not reply with one phrase.",
              });
              continue;
            }
            if (!last && nudges < 2 && (/```|"name"\s*:/i.test(reply.content) || announcedPlan)) {
              nudges += 1;
              messages.push({ role: "assistant", content: reply.content.slice(0, 2000) });
              messages.push({
                role: "user",
                content: /```|"name"\s*:/i.test(reply.content)
                  ? 'Your tool block could not be read. Reply again with ONLY this shape, nothing else:\n```tool\n{"name": "<one tool from the list>", "args": { ... }}\n```'
                  : "Do not stop at the plan: call the first tool now with a ```tool block, then keep going until the task is finished.",
              });
              continue;
            }
            /* A tool was just saved and the model is about to answer without ever calling it: the
               number in the answer would then come from the model's head, not from the tool. One
               round trip fixes it, and it is the difference between "it wrote a tool" and "it uses
               the tool". */
            if (!last && madeToolName && !madeToolCalled && !toolNudge) {
              toolNudge = true;
              messages.push({ role: "assistant", content: stub.slice(0, 600) });
              messages.push({
                role: "user",
                content: `You saved the tool “${madeToolName}” but you never called it. Call it NOW in this reply with the user's real values, in a tool block, and answer from its output. Do not do the arithmetic yourself and do not answer with prose only.`,
              });
              continue;
            }
            /* Out of steps the model sometimes hands back the tool block it wanted to run, or the
               raw JSON. The user asked a question, not for a code block: write the answer up from
               what the tools already returned, with tools off. */
            const notAnAnswer = /```/.test(stub) || /"name"\s*:/.test(stub) || leakedThought;
            if (notAnAnswer) {
              let finalText = "";
              let finalSay = { provider: "", model: "" };
              for (let tries = 0; tries < 2 && !finalText; tries++) {
                const finalTurn = [
                  ...messages,
                  {
                    role: "user" as const,
                    content: `That was not an answer to the user — it was a tool block or your own reasoning, and the user must not see either. No more tools now. Write the final answer in the user's own language and script, using what the steps already returned${lastResultSummary ? ` (last step: ${lastResultSummary})` : ""}. No code blocks, no JSON, no planning notes.${tries ? " Answer in one short paragraph." : ""}`,
                  },
                ];
                const finalReply = await complete(finalTurn, samplingFor(lastUser.content, "answer")).catch(() => null);
                const said = finalReply?.content.trim() ?? "";
                if (said && !/```|"args"\s*:/.test(said) && !looksLikeThinking(said)) {
                  finalText = said;
                  finalSay = { provider: finalReply!.provider, model: finalReply!.model };
                } else if (finalReply) {
                  coolModel(finalReply.provider, finalReply.model, 6 * 60_000, "kept narrating instead of answering");
                }
              }
              if (finalText) {
                send({ type: "model", provider: finalSay.provider, model: finalSay.model });
                const line = capability ? limitLine(capability, finalText, lastUser.content) : null;
                const polished = creditTheSkills(
                  aboutTheShellFile(
                    professionalAnswer(truthfulAboutTools(tidyAnswer(await answerInTheirScript(line ? `${line}\n\n${await thinkAway(await ensureTheWork(await recoverClaim(finalText)), lastUser.content)}` : await thinkAway(await ensureTheWork(await recoverClaim(finalText)), lastUser.content))))),
                  ),
                );
                await emitAnswer(await verifyClaims(polished));
                answered = true;
                break;
              }
              /* still a block: say what actually happened instead of printing JSON at them */
              send({
                type: "answer",
                text: lastResultSummary
                  ? `The last step did this: ${lastResultSummary}. Tell me to continue and I will write it out for you.`
                  : "I could not finish the write-up for this run. Tell me to continue and I will pick up from here.",
              });
              answered = true;
              break;
            }
            const said = reply.content.trim() || "Done.";
            /* "Stopped." is what a cut-off tool returns: it is not an answer to anything */
            if (/^stopped\.?$/i.test(said)) {
              send({
                type: "answer",
                text: lastResultSummary
                  ? `The last step that worked did this: ${lastResultSummary}. The one after it was cut off — ask me to continue and I will finish it.`
                  : "That step was cut off before it could return anything. Ask me to continue and I will pick it up.",
              });
              answered = true;
              break;
            }
            const limit = capability ? limitLine(capability, said, lastUser.content) : null;
            const polished = aboutTheShellFile(
              professionalAnswer(truthfulAboutTools(tidyAnswer(await answerInTheirScript(limit ? `${limit}\n\n${await thinkAway(await ensureTheWork(await recoverClaim(said)), lastUser.content)}` : await thinkAway(await ensureTheWork(await recoverClaim(said)), lastUser.content))))),
            );
            await emitAnswer(await verifyClaims(polished));
            answered = true;
            break;
          }

          const builtin = getTool(call.name);
          const custom = builtin ? undefined : ownTools.find((entry) => entry.name === call.name);
          if (!builtin && !custom && accountId) {
            /* a tool created earlier in this same run is not in `ownTools` yet: look again */
            const fresh = await listDynamic(accountId).catch(() => []);
            const found = fresh.find((entry) => entry.name === call.name);
            if (found) ownTools.unshift(found);
          }
          const late = builtin ? undefined : ownTools.find((entry) => entry.name === call.name);
          if (!builtin && !late) {
            messages.push({ role: "assistant", content: reply.content.slice(0, 400) });
            messages.push({ role: "user", content: `There is no tool called “${call.name}”. Use one from the list, or call list_tools to see the account's own tools.` });
            continue;
          }
          const tool: Tool = builtin ?? {
            name: late!.name,
            label: `Own tool · ${late!.name}`,
            signature: JSON.stringify(late!.params),
            description: late!.description,
            cost: () => [],
            needs: 10,
            run: async (args) => runDynamic(late!, args, accountId ?? ""),
          };
          const id = `s${step}`;
          const signature = `${call.name}:${JSON.stringify(call.args)}`;
          send({ type: "step", id, tool: tool.name, label: tool.label, detail: describeArgs(call.args), note: call.before.slice(0, 400) });
          messages.push({ role: "assistant", content: reply.content.slice(0, 6000) });

          let forModel: string;
          if (seen.has(signature)) {
            forModel = "You already ran this exact call — use its result above, or finish.";
            send({ type: "result", id, ok: false, summary: "Skipped (repeat)" });
          } else if (secondsLeft() < tool.needs) {
            forModel = "Not enough time left in this run for this tool. Finish with what you have and tell the user they can ask again.";
            send({ type: "result", id, ok: false, summary: "Skipped (not enough time left)" });
          } else {
            seen.add(signature);
            /* The response cache (src/obs/cache.ts, from the AWS reference architecture's Cache
               Service): a read-only tool asked the same thing twice in its TTL window answers from
               memory — no network, no charge, and the run says so. */
            const ttl = CACHE_TTL[tool.name] ?? 0;
            const cachedCall = ttl ? cacheGet({ tool: tool.name, args: call.args }) : null;
            if (cachedCall) {
              forModel = cachedCall;
              lastResultSummary = lastResultSummary || `${tool.label} (from cache)`;
              send({ type: "result", id, ok: true, summary: "From cache", ms: 0, cost: 0, cached: true });
              /* text from outside is fenced and masked even when it came from the cache: what a page
                 said is data, whoever fetched it first (src/gateway/taint.ts) */
              const screenedCache = screenToolResult(tool.name, shrinkToolText(cachedCall));
              if (screenedCache.findings.length) send({ type: "note", note: guardNote(screenedCache.findings) });
              messages.push({ role: "user", content: `TOOL RESULT (${tool.name}, from cache):\n${screenedCache.text}` });
              continue;
            }
            /* The same threat flow, other direction: what leaves *in the arguments*. A secret in a
               URL is an exfiltration, and a URL aimed at 127.0.0.1 or the cloud metadata service is
               how an instance hands over its credentials. Refused here — before the charge. */
            /* the other half of call vetting: is this argument even faithful to the conversation?
               (src/agent/envelope.ts) — a near-miss filename is refused before anything leaves.
               Runs BEFORE the secret-screen and before the charge, and `continue`s like a refusal. */
            const envelope = checkEnvelopeFidelity(call.args, envelopeCorpusOf());
            const envelopeNote = envelopeRefusal(envelope);
            if (envelopeNote) {
              forModel = `Refused before it left: ${envelopeNote} Tell the person in one line what was refused.`;
              send({ type: "result", id, ok: false, summary: "Refused (argument not faithful to the conversation)" });
              messages.push({ role: "user", content: `TOOL RESULT (${tool.name}, refused):\n${forModel}` });
              void auditSensitive({ userId: accountId, deviceId: deviceId ?? undefined, tool: tool.name, args: call.args, ask: lastUser.content, ok: false, refused: true, ms: 0 });
              continue;
            }
            const callCheck = screenToolCall(tool.name, call.args);
            if (callCheck.block) {
              forModel = `Refused before it left: ${callCheck.note} Do not retry with the same arguments. Tell the person in one line what was blocked.`;
              send({
                type: "result",
                id,
                ok: false,
                summary: callCheck.risk === "metadata" ? "Refused (a URL pointing at this machine)" : "Refused (would have sent a secret)",
              });
              messages.push({ role: "user", content: `TOOL RESULT (${tool.name}, refused):\n${forModel}` });
              void auditSensitive({ userId: accountId, deviceId: deviceId ?? undefined, tool: tool.name, args: call.args, ask: lastUser.content, ok: false, refused: true, ms: 0 });
              continue;
            }
            const cost = tool.cost(call.args);
            /* a free tool answers [] — everything that refunds must survive that */
            const fee = cost[0]?.feature ?? "agent_step";
            const paid = await charge.take(cost, `Agent · ${tool.label}`);
            if (!paid.ok) {
              forModel = `Not enough tokens for this tool (needs ${paid.amount}, the user has ${paid.balance ?? 0}). Tell the user to top up on the Billing page.`;
              send({ type: "result", id, ok: false, summary: "Not enough tokens" });
            } else {
              try {
                const toolStarted = Date.now();
                const result = await tool.run(call.args, {
                  signal: request.signal,
                  images,
                  videoUrls: agentVideoUrls,
                  secondsLeft,
                  origin: new URL(request.url).origin,
                  deviceId: deviceId ?? undefined,
                  userId: accountId,
                });
                /* drafts and built sites have no file behind them: the text itself is what the
                   library keeps, so a deck or a review can be found again a week later */
                if (result.ok && result.artifact && deviceId && tool.name !== "task_plan" && tool.name !== "library") {
                  const art = result.artifact;
                  if (art.kind === "text") await recordAsset({ deviceId, kind: /vault/i.test(tool.name) ? "vault" : "draft", title: art.title, meta: { text: art.text.slice(0, 20_000), tool: tool.name } });
                  else if (art.kind === "site") await recordAsset({ deviceId, kind: "site", title: art.brief.slice(0, 160), meta: { html: art.html.slice(0, 60_000), tool: tool.name } });
                }
                if (!result.ok) await charge.giveBack(paid.amount, fee, `${tool.label} found nothing`);
                void auditSensitive({ userId: accountId, deviceId: deviceId ?? undefined, tool: tool.name, args: call.args, ask: lastUser.content, ok: result.ok, ms: Date.now() - toolStarted });
                /* a successful read-only answer is worth keeping for the next person who asks the
                   same thing inside the TTL window */
                if (result.ok && ttl) cacheSet({ tool: tool.name, args: call.args }, result.forModel, ttl);
                forModel = result.forModel;
                if (result.ok) lastResultSummary = result.summary;
                /* a tool that was asked for but not saved is the one thing the answer must not get
                   wrong: the user is looking at /mytools and finding it empty. Say the state of the
                   run in the tool result itself, so the final answer cannot claim a saved tool. */
                if (tool.name === "shell_setup" && result.ok) usedShellKit = true;
                if (tool.name === "make_tool") {
                  if (result.ok) {
                    madeTools += 1;
                    madeToolName = result.summary.split(" ")[0];
                    madeToolNames.push(madeToolName);
                  } else toolSaveFailed = (toolSaveFailed || result.summary).slice(0, 200);
                } else if (madeToolName && tool.name === madeToolName) {
                  madeToolCalled = true;
                }
                send({
                  type: "result",
                  id,
                  ok: result.ok,
                  summary: result.summary,
                  artifact: result.artifact as Artifact | undefined,
                  links: result.links,
                  ms: Date.now() - toolStarted,
                  cost: result.ok ? paid.amount : 0,
                });
              } catch (error) {
                await charge.giveBack(paid.amount, fee, `${tool.label} failed`);
                const message = error instanceof Error ? error.message : String(error);
                /* a TypeError is our bug, not the user's: say so plainly, never paste the stack */
                void auditSensitive({ userId: accountId, deviceId: deviceId ?? undefined, tool: tool.name, args: call.args, ask: lastUser.content, ok: false, ms: 0 });
                const plain = error instanceof TypeError ? "that step broke on our side" : message.slice(0, 400);
                forModel = `The tool failed: ${plain}. Nothing was charged for it. Say what happened in one line and either try a different route or ask the user for what is missing.`;
                send({ type: "result", id, ok: false, summary: plain.slice(0, 200) });
              }
            }
          }
          const screened = screenToolResult(tool.name, shrinkToolText(forModel));
          if (screened.findings.length) send({ type: "note", note: guardNote(screened.findings) });
          messages.push({ role: "user", content: `TOOL RESULT (${tool.name}):\n${screened.text}` });
          /* the learning nudge, once, and only when it is true: a job that took several steps is
             the moment to write the method down; a learned skill that was handed over is the moment
             to say whether it held up */
          if (!learningTold) {
            const nudge = learningNudge({ steps: step, matched: learned.length });
            if (nudge) {
              learningTold = true;
              messages.push({ role: "user", content: `(${nudge})` });
            }
          }
          if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
        }
        /* A run that ends with no answer is the worst thing this page can do: the user asked
           something and got a blank. Whatever happened — the step budget, the time budget, the
           client navigating away — say what was done and what to do next. */
        if (!answered) {
          const did = runSteps.filter((step) => step.ok).map((step) => step.label).slice(-3);
          const said = runSteps.length
            ? `I ran out of room in this run. What I finished: ${did.join(", ") || "the steps above"}.${request.signal.aborted ? "" : " Tell me to continue and I will pick up from here."}`
            : request.signal.aborted
              ? "This run was interrupted before I could answer. Nothing was lost — ask me again."
              : "I could not put an answer together this time. Ask me again, or give me one detail more.";
          await emitAnswer(said);
          answered = true;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        /* a provider-wide failure is not the user's fault and not a crash: say what happened and
           that nothing was lost */
        /* an interrupted run still owes the user a sentence, not an error code */
        if (!answered && (request.signal.aborted || /abort|terminated|timed out/i.test(message))) {
          send({
            type: "answer",
            text: runSteps.length
              ? `This run was cut short after ${runSteps.length} step(s) — open the steps above to see what came back, and ask me to continue.`
              : "This run was cut short before I could answer. Nothing was charged — ask me again.",
          });
          answered = true;
        } else if (/provider in the chain failed|rate limit|HTTP 429/i.test(message) && !answered) {
          send({
            type: "answer",
            text: runSteps.length
              ? "The free models are all busy this minute — I got as far as the steps you can see above. Ask me again in a moment and I will continue from there."
              : "The free models are all busy this minute. Nothing was charged; ask me again in a moment.",
          });
          answered = true;
        } else {
          send({ type: "error", error: message });
        }
      } finally {
        if (account && !(account instanceof Response) && runAnswer.trim()) {
          await recordRun({
            userId: (account as { id: string }).id,
            deviceId,
            prompt: lastUser.content.slice(0, 1200) || "(picture)",
            answer: runAnswer,
            steps: runSteps,
            ms: Date.now() - started,
            model: runModel,
            grade: runCritique
              ? {
                  score: runCritique.graded.score,
                  verdict: runCritique.graded.verdict,
                  hedged: runCritique.hedged,
                  repair: runCritique.repair,
                }
              : undefined,
            /* which procedures were in front of the agent: the owner's verdict on this run in
               /runs then moves their record, so the loop closes on a human signal */
            skills: learned.map((row) => row.skill.id),
          }).catch(() => undefined);
        }
        if (charge.balance !== null) send({ type: "tokens", balance: charge.balance });
        send({ type: "done", ms: Date.now() - started });
        try {
          controller.close();
        } catch {
          /* already closed */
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

/** One cookie, without pulling in the auth helpers: this file reads `zin_register` only. */
function readCookieValue(header: string, name: string): string {
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}
