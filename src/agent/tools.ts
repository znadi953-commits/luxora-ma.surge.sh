import type { Feature } from "@/billing/catalog";
import { freeDimensions, freeHdDimensions } from "@/generation/catalog/free";
import { pictureWithFallbacks } from "@/generation/free/image-chain";
import { readGpuQuota, whenBack } from "@/generation/free/gpu-quota";
import { clipWithFallbacks, isVideoBudgetSpent, type VideoBudgetSpent } from "@/generation/free/video-chain";
import { approveRule, listRules, proposeRule, retireRule, ruleReceipt, formatRules } from "@/mind/rules";
import { brainText, siteBrain } from "@/brain/site";
import { GOALS, GPUS, MODELS, planBrain } from "@/brain/openmodel";
import { formatRuns, improveSkill, learnSkill, listLearned, matchLearned, recallRuns, recordUse, retireSkill } from "@/skills/learn";
import { storeFreeMedia } from "@/generation/free/results";
import { resolveSitePhotos } from "@/generation/site-photos";
import { BUSINESS_FACTS_RULES, SITE_PHOTO_RULES } from "@/router/creator";
import { FILM_FORMATS, filmBrief, libraryStyleText, type FilmFormat, type LibraryStyle } from "@/films/films";
import { cleanVoice, instaSystemPrompt } from "@/insta/prompt";
/* the fixtures are a fact about the world: the tool, the page and the face read them from one place */
import { fetchMatchday, filterByLeague, matchLine } from "@/sports/matches";
import { getSkill } from "@/insta/skills";
import { siteContacts } from "@/leads/enrich";
import { searchGoogleMaps, searchOpenStreetMap, type Place } from "@/leads/maps";
import { chatSystemPrompt } from "@/router/creator";
import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { gatherWeb } from "@/router/web";
import { runReaCommand } from "@/rea/tools";
import { reverseTarget } from "@/agent/reverse";
import { saveAgentMemory, searchAgentMemory, listAgentMemory, forgetAgentMemory } from "@/agent/memory";
import { createProject as createAgentProject, currentProject, currentStep, markStepDone, closeProject as closeAgentProject } from "@/agent/projects";
import { prove } from "@/agent/aegis";
import { designReview } from "@/design/review";
import { contractReview } from "@/legal/contract";
import { runTeam } from "@/agent/team";
import { buildLesson, LANGS as CLASS_LANGS, LEVELS as CLASS_LEVELS } from "@/class/lesson";
import { seoAudit } from "@/seo/audit";
import { securityAudit } from "@/security/audit";
import { gather, gatherOrLocate, ingest } from "@/context/store";
import { coverageLine } from "@/context/pack";
import { runJs, runText, staticCheck } from "@/sandbox/js";
import { dropTool, listDynamic, makeTool, runDynamic } from "@/agent/dynamic";
import { createProject, dropProject, endpoints, insertRecord, listProjects, listRecords, snippet } from "@/data/store";
import { readSession, writeSession } from "@/sandbox/session";
import { propose as proposeReview } from "@/review/store";
import { phasesText, reasonDeep } from "@/agent/reason";
import { auditText, buildReport } from "@/security/report";
import { COMMAND_COUNT, SECTIONS as COMMAND_SECTIONS, commandsAsText, searchCommands } from "./commandbook";
import { reviewDesign } from "@/quality/design-review";
import { scanSkill } from "@/quality/skill-scan";
import { CITIES, findCity, nearestCity, salaatInfo, salaatText } from "@/islam/prayer";
import { composeMusic, describeMusic, parseScale } from "@/music/compose";
import { getSkill as getMethodSkill, SKILL_IDS } from "@/skills/library";
import { buildVault } from "@/study/vault";
import { earthWatch } from "@/live/earth";
import { callService, servicesText } from "@/live/public-apis";
import { arsenalFor } from "@/agent/arsenal";
import { freeStackText } from "@/agent/free-stack";
import { shellKitText } from "@/agent/shellkit";
import { RADAR_COUNTS, radarFor } from "@/agent/repo-radar";
import { STACKS, scaffoldText, type Stack } from "@/agent/scaffold";
import { runShell } from "@/tools/run";
import type { Line } from "@/tools/types";
import { convertText, CONVERSIONS, type Conversion } from "@/voice/convert";
import { speakGemini } from "@/voice/tts-gemini";
import { searchPapers } from "@/research/papers";
import { academicWriter } from "@/research/write";
import { taskPlan } from "@/agent/plan";
import { libraryText, listAssets, libraryStats } from "@/gallery";
import { searchStock } from "@/stock";
import { buildGraph, graphText } from "@/understand/graph";
import { locate as locatePhoto } from "@/geo/locate";
import { repoDoctorTool } from "./repo-doctor";
import { readSkill as readGameSkill, routeGameDev } from "@/gamedev/catalog";
import { buildPath as buildLearnPath, pathText as learnPathText } from "@/learn/plan";
import { libraryBrief, libraryStats as brainStats, searchLibrary } from "@/mind/library";
import { findTools } from "./toolpick";
import { discoverConversions } from "@/file-agent/discovery";
import { recall as recallNotes, remember as rememberNote } from "@/mind/store";
import { channelInfo, info as youtubeInfo, providerCall, providerReady, searchVideos, transcript as youtubeTranscript, transcriptKey, videoId } from "@/youtube/client";

/* The agent's tools: the same free engines the rest of the site uses (web search, page reader,
   image and video models, Google Maps leads, voice, the website builder, Instagram skills). */

export type Artifact =
  | { kind: "image"; url: string; prompt: string }
  | { kind: "video"; url: string; prompt: string }
  | { kind: "audio"; url: string; text: string }
  | { kind: "site"; html: string; brief: string }
  | { kind: "sources"; query: string; items: { title: string; url: string }[] }
  | { kind: "places"; query: string; places: Place[] }
  | { kind: "contacts"; website: string; emails: string[]; phones: string[]; socials: Record<string, string> }
  | { kind: "text"; title: string; text: string };

export type ToolContext = {
  signal?: AbortSignal;
  /** the site's own address, to read its public files (the film styles) */
  origin: string;
  /** the pictures the user attached to the latest message (data: URLs) */
  images: string[];
  /** the browser's device id — the key the library and the plan are filed under */
  deviceId?: string;
  /** the signed-in account — memory (what the user taught the agent) is filed under it */
  userId?: string;
  /** seconds left before the function's time runs out */
  secondsLeft: () => number;
  /** video URLs extracted from the conversation's <<< >>> blocks (chat path sets them; empty otherwise) */
  videoUrls?: string[];
};

export type ToolResult = {
  ok: boolean;
  forModel: string;
  summary: string;
  artifact?: Artifact;
  /** doors the person can click in the answer itself (a prefilled studio, a download) */
  links?: { label: string; url: string }[];
};

export type Tool = {
  name: string;
  label: string;
  /** shown to the model */
  signature: string;
  description: string;
  cost: (args: Record<string, unknown>) => { feature: Feature; units?: number }[];
  /** seconds the tool may need (skipped when less time is left) */
  needs: number;
  run: (args: Record<string, unknown>, context: ToolContext) => Promise<ToolResult>;
};

/* The Linux Tools terminal prints styled lines; the model reads them as plain text. */
function linesToText(lines: Line[]): string {
  return lines
    .map((line) => {
      if (line.k === "sep") return "---";
      if (line.k === "kv") return `${line.key.trim()}: ${line.value}`;
      if (line.k === "link") return `${line.text} ${line.href}`;
      if (line.k === "image") return `[image] ${line.src}`;
      return line.text;
    })
    .join("\n")
    .slice(0, 6000);
}

const str = (value: unknown, max = 2000) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const IMAGE_RATIOS = ["1:1", "16:9", "9:16", "4:3", "3:4"];
const VIDEO_RATIOS = ["16:9", "9:16", "1:1"];

function newName(kind: "v" | "h"): string {
  return `free_${kind}_${crypto.randomUUID()}`;
}

/* The film styles the agent can choose from (public/films/library.json, grouped like the Films page). */
const FILM_STYLE_IDS =
  "painting: watercolor, ink-wash, impasto, crayon-book, one-line, whiteboard, urban-sketch · East Asian: ukiyoe, papercut-red, shadow-puppet, paper-lantern · " +
  "print: risograph, woodcut, engraving, silkscreen-poster, halftone-dossier · graphic: swiss-motion, spy-titles, art-deco, blueprint, stained-glass, pictogram-motion, ascii-crt · " +
  "keynote & data: dataviz, iso-infographic, dark-keynote, living-screencast, hologram-hud · cartoon: rubber-hose, cel-anime-80s, scifi-toon, midcentury-toon · " +
  "games: pixel-rpg, hd-2d, microgame, game-show · cinema: silent-film, backrooms · 3D & materials: brick-toy, paper-popup, tilt-shift, lowpoly-island, glass-product · " +
  "evidence: satellite-briefing, briefing-board, lidar-survey, white-model, data-physical, teardown, microscope, archive-lighttable · " +
  "news & documentary: caption-news, newsreel, countdown, city-symphony, visual-investigation, kino-montage, telestrator, news-package";

export const TOOLS: Tool[] = [
  {
    name: "web_search",
    label: "Searching the web",
    signature: '{"query": "words to search"}',
    description: "Latest news (Google News) and Wikipedia results with their links. Use for current events, facts, prices, people, companies.",
    cost: () => [{ feature: "chat_web" }],
    needs: 20,
    run: async (args, context) => {
      const query = str(args.query, 300);
      if (!query) return { ok: false, forModel: "Error: empty query.", summary: "No query" };
      const web = await gatherWeb([{ role: "user", content: query }], { search: true, signal: context.signal });
      const text = web.context.trim();
      if (!text) return { ok: false, forModel: "The search found nothing. Try other words.", summary: "Nothing found" };
      return {
        ok: true,
        forModel: text.slice(0, 9000),
        summary: `${web.sources.length} sources`,
        artifact: { kind: "sources", query, items: web.sources.slice(0, 8).map((source) => ({ title: source.title, url: source.url })) },
      };
    },
  },
  {
    name: "read_url",
    label: "Reading a page",
    signature: '{"url": "https://…"}',
    description: "The text of one web page (articles, product pages, docs, a business site).",
    cost: () => [{ feature: "chat_web" }],
    needs: 25,
    run: async (args, context) => {
      const url = str(args.url, 500);
      if (!/^https?:\/\//i.test(url)) return { ok: false, forModel: "Error: give a full https:// address.", summary: "Bad address" };
      const web = await gatherWeb([{ role: "user", content: url }], { search: false, signal: context.signal });
      const text = web.context.trim();
      if (!text) return { ok: false, forModel: "The page could not be opened.", summary: "Could not open" };
      return {
        ok: true,
        forModel: text.slice(0, 12000),
        summary: new URL(url).hostname,
        artifact: { kind: "sources", query: url, items: web.sources.slice(0, 3).map((source) => ({ title: source.title, url: source.url })) },
      };
    },
  },
  {
    name: "generate_image",
    label: "Creating an image",
    signature: '{"prompt": "detailed English prompt", "ratio": "1:1|16:9|9:16|4:3|3:4", "hd": false}',
    description: "Makes one picture. Write a detailed English prompt (subject, setting, style, light, colours, composition). hd=true for a sharper FLUX image (costs more).",
    cost: (args) => [{ feature: args.hd === true ? "image_hd" : "image" }],
    needs: 60,
    run: async (args) => {
      const prompt = str(args.prompt, 1500);
      if (!prompt) return { ok: false, forModel: "Error: empty prompt.", summary: "No prompt" };
      const ratio = IMAGE_RATIOS.includes(str(args.ratio)) ? str(args.ratio) : "1:1";
      const name = newName("h");
      /* the chain: a clean picture first (Gemini, then FLUX), and the keyless source only when
         nothing else can answer — because that one stamps its logo in the corner, and "give me a
         photo" should not mean "give me a photo with someone else's logo on it" */
      const picture = await pictureWithFallbacks({
        prompt,
        keyless: freeDimensions(ratio),
        hd: freeHdDimensions(ratio),
        aspectRatio: ratio,
        preferHd: args.hd === true,
      });
      if (picture.provider === "pollinations") console.warn("[agent] picture came from the keyless source", { trail: picture.trail });
      const url = await storeFreeMedia(
        `${name}.${picture.ext}`,
        picture.bytes,
        picture.contentType,
        prompt,
        picture.stamp ? { stamp: picture.stamp } : {},
      );
      return {
        ok: true,
        /* the model is told which provider drew it, so the reply can say the truth about a logo */
        forModel: `Image created and shown to the user: ${url} — ${picture.note}.`,
        /* the summary is what the person sees next to the picture, whether or not the model
           repeats the note — so the logo, when there is one, is written there too */
        summary: `${ratio} · ${picture.provider}${picture.stamp ? " · logo in the corner" : " · no logo"}`,
        artifact: { kind: "image", url, prompt },
      };
    },
  },
  {
    name: "generate_video",
    label: "Creating a video",
    signature: '{"prompt": "English prompt with the motion", "ratio": "16:9|9:16|1:1", "sound": false}',
    description: "Makes a 3–4 second video clip from free GPU sources in turn (LTX-Video, Wan 2.2, CogVideoX-2B; sound=true uses LTX-2 with a soundtrack). Takes 1–2 minutes. Use only when the user wants a video.",
    cost: (args) => [{ feature: args.sound === true ? "video_sound" : "video" }],
    needs: 150,
    run: async (args) => {
      const prompt = str(args.prompt, 1500);
      if (!prompt) return { ok: false, forModel: "Error: empty prompt.", summary: "No prompt" };
      const ratio = VIDEO_RATIOS.includes(str(args.ratio)) ? str(args.ratio) : "16:9";
      let clip: Awaited<ReturnType<typeof clipWithFallbacks>>;
      try {
        clip = await clipWithFallbacks({ prompt, ratio, sound: args.sound === true });
      } catch (caught) {
        if (!isVideoBudgetSpent(caught)) throw caught;
        /* every free GPU source refused for the same reason. Say which ones were tried, when the
           minutes come back, and give the GPU-free door — with the prompt already in it. */
        const quota = await readGpuQuota();
        const studio = `/studio?clip=${encodeURIComponent(prompt.slice(0, 300))}`;
        return {
          ok: false,
          forModel: [
            `No AI video could be made: all ${(caught as VideoBudgetSpent).trail.length} free sources answered the same thing — the free GPU minutes for this account are spent (${quota.runsLeft ?? 0} of ${quota.runsLimit ?? 8} runs left today).`,
            `They come back at ${whenBack(quota.resetsAt)}.`,
            `Tell the user this in their language, in plain words, and give them the two doors that work right now:`,
            `1. a still picture (generate_image), or`,
            `2. a real MP4 made in their own browser without a GPU: a button labelled "Make a clip without the GPU" is already shown under this result and opens /studio with the prompt filled in. Tell them to press that button.`,
            `Do not say "I cannot make videos" and stop — give the two doors. Do not type a URL of your own for the studio: the button is there, and an invented address (zin.ai, /video, …) is a dead link.`,
          ].join(" "),
          summary: `free GPU spent · back ${whenBack(quota.resetsAt)}`,
          links: [{ label: "Make a clip without the GPU", url: studio }],
        };
      }
      const url = await storeFreeMedia(`${newName("v")}.mp4`, clip.bytes, "video/mp4", prompt);
      return {
        ok: true,
        forModel: `Video created and shown to the user: ${url} — ${clip.note}.`,
        summary: `${ratio} · ${clip.provider}`,
        artifact: { kind: "video", url, prompt },
      };
    },
  },
  {
    name: "build_website",
    label: "Building a website",
    signature: '{"brief": "what to build: purpose, sections, style, content, language"}',
    description: "Builds anything that runs in a browser, as one HTML/CSS/JS file with a live preview and a Publish button: a business site, a landing page, a portfolio, a shop, a dashboard, a calculator, a booking form, a small game, an internal tool. If the user attached a screenshot, the builder sees it and follows that design. Write a full brief: purpose, every section, real texts in the user's language, colours, and how each button should behave. Photos: the client's attachments become {{USER_PHOTO_1}}… tokens (replaced server-side by optimized WebP images); otherwise use 2-5 {{GEN: detailed English prompt}} tokens, which are replaced server-side by real images generated for the subject. Never invent image URLs. Never answer \"I cannot build apps\" — this builds them.",
    cost: () => [{ feature: "site" }],
    needs: 120,
    run: async (args, context) => {
      const brief = str(args.brief, 6000);
      if (!brief) return { ok: false, forModel: "Error: empty brief.", summary: "No brief" };
      const messages: ChatMessage[] = [
        { role: "system", content: `${chatSystemPrompt("site", null)}\n\n${SITE_PHOTO_RULES}\n\n${BUSINESS_FACTS_RULES}` },
        { role: "user", content: brief, ...(context.images.length ? { images: context.images.slice(0, 4) } : {}) },
      ];
      const answer = await routeChatComplete("auto", messages, { signal: context.signal });
      const match = /```html[^\n]*\n([\s\S]*?)(?:```|$)/i.exec(answer.content);
      let html = match?.[1]?.trim() ?? "";
      /* resolve photo tokens server-side: generated images for the subject + the client's
         attachments, adapted professionally (WebP, 2000px, no EXIF) — before the preview or publish. */
      if (html) {
        try {
          html = await resolveSitePhotos(html, context.images, context.videoUrls ?? []);
        } catch (error) {
          console.warn("[build_website] photo resolution failed:", error instanceof Error ? error.message : error);
        }
      }
      if (!/<html|<body|<!doctype/i.test(html)) return { ok: false, forModel: "The builder did not return a page. Try again with a clearer brief.", summary: "No page" };
      const title = /<title>([^<]{1,120})<\/title>/i.exec(html)?.[1]?.trim() ?? "Website";
      return {
        ok: true,
        forModel: `Website "${title}" built (${Math.round(html.length / 1024)} KB) and shown to the user with a live preview and a Publish button. Do not paste its code.`,
        summary: title,
        artifact: { kind: "site", html, brief },
      };
    },
  },
  {
    name: "make_film",
    label: "Making a film",
    signature: '{"topic": "what the film tells: names, numbers, slogan, language", "style": "watercolor", "shape": "9:16", "seconds": 30}',
    description: `A short film drawn entirely in code (no camera, no video model) in one of 59 film styles, shown with a live preview and a 🎥 Record button that saves it as an MP4 — for reels, ads, explainers and stories. shape: 9:16 (reels), 16:9 or 1:1; seconds: 15, 30 or 45. style: the id that fits the topic — ${FILM_STYLE_IDS}.`,
    cost: () => [{ feature: "site" }],
    needs: 120,
    run: async (args, context) => {
      const topic = str(args.topic, 1500);
      if (!topic) return { ok: false, forModel: "Error: say what the film is about.", summary: "No topic" };
      const slug = str(args.style, 40).toLowerCase();
      const shape: FilmFormat = FILM_FORMATS.some((item) => item.id === args.shape) ? (args.shape as FilmFormat) : "9:16";
      const seconds = [15, 30, 45].includes(Number(args.seconds)) ? Number(args.seconds) : 30;
      let style: LibraryStyle | undefined;
      let styleText = "";
      try {
        const library = (await (await fetch(`${context.origin}/films/library.json`, { signal: context.signal })).json()) as LibraryStyle[];
        style = library.find((item) => item.slug === slug) ?? library.find((item) => item.slug === "watercolor");
        if (style) {
          const response = await fetch(`${context.origin}/films/styles/${style.slug}.txt`, { signal: context.signal });
          if (response.ok) styleText = libraryStyleText(style, await response.text());
        }
      } catch {
        style = undefined;
      }
      if (!style || !styleText) return { ok: false, forModel: "The film styles could not be loaded. Try again.", summary: "Styles unavailable" };
      const attachment = filmBrief(style.name, shape, seconds, `Lemo-Opuscar style library, No. ${style.num}`, "the language of the topic") + styleText;
      const messages: ChatMessage[] = [
        { role: "system", content: chatSystemPrompt("film", null) },
        {
          role: "user",
          content: `🎬 Make a ${seconds}-second film (${shape}) in the “${style.name}” film style about:\n${topic}\n\n[Attached file: ${style.slug}-film-style.txt]\n<<<\n${attachment}\n>>>`,
        },
      ];
      const answer = await routeChatComplete("auto", messages, { signal: context.signal });
      const match = /```html[^\n]*\n([\s\S]*?)(?:```|$)/i.exec(answer.content);
      const html = match?.[1]?.trim() ?? "";
      if (!/<canvas/i.test(html)) return { ok: false, forModel: "The film maker did not return a film. Try again with a clearer topic.", summary: "No film" };
      const title = /<title>([^<]{1,120})<\/title>/i.exec(html)?.[1]?.trim() ?? "Film";
      return {
        ok: true,
        forModel: `Film "${title}" (${style.name}, ${shape}, ${seconds} s) made and shown to the user with a live preview, a 🎥 Record button for the MP4 and a Publish button. Do not paste its code. More styles with demo films: /films.`,
        summary: `${title} · ${style.name}`,
        artifact: { kind: "site", html, brief: topic },
      };
    },
  },
  {
    name: "find_businesses",
    label: "Finding businesses",
    signature: '{"what": "kind of business", "where": "city or area"}',
    description: "Businesses from Google Maps (OpenStreetMap as backup): name, rating, reviews, phone, website, address. For lead lists and local research.",
    cost: () => [{ feature: "leads_search" }],
    needs: 45,
    run: async (args) => {
      const what = str(args.what, 80);
      const where = str(args.where, 80);
      if (!what) return { ok: false, forModel: "Error: say what kind of business.", summary: "Missing kind" };
      let places: Place[] = [];
      try {
        places = await searchGoogleMaps(what, where);
      } catch {
        places = [];
      }
      if (!places.length) places = await searchOpenStreetMap(what, where).catch(() => []);
      if (!places.length) return { ok: false, forModel: "Nothing found. Try other words or a bigger area.", summary: "Nothing found" };
      const table = places
        .slice(0, 20)
        .map((place, index) => `${index + 1}. ${place.name} | ${place.category} | rating ${place.rating ?? "-"} (${place.reviews ?? 0}) | ${place.phone ?? "-"} | ${place.website ?? "-"} | ${place.address}`)
        .join("\n");
      return {
        ok: true,
        forModel: `${places.length} businesses (shown to the user as a table they can export):\n${table}`,
        summary: `${places.length} found`,
        artifact: { kind: "places", query: `${what}${where ? ` in ${where}` : ""}`, places: places.slice(0, 40) },
      };
    },
  },
  {
    name: "business_contacts",
    label: "Looking for e-mails",
    signature: '{"website": "https://…"}',
    description: "E-mails, phones and social links found on a business's own website.",
    cost: () => [{ feature: "leads_contacts" }],
    needs: 30,
    run: async (args) => {
      const website = str(args.website, 300);
      if (!website || /^(https?:\/\/)?(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|metadata)/i.test(website)) {
        return { ok: false, forModel: "Error: give the business's public website.", summary: "Bad address" };
      }
      const found = await siteContacts(website);
      const emails = found.emails ?? [];
      const phones = found.phones ?? [];
      const socials: Record<string, string> = {};
      for (const key of ["instagram", "facebook", "linkedin", "tiktok", "whatsapp"] as const) if (found[key]) socials[key] = String(found[key]);
      if (found.error && !emails.length && !phones.length && !Object.keys(socials).length) {
        return { ok: false, forModel: `Nothing found: ${found.error}`, summary: "Nothing found" };
      }
      return {
        ok: true,
        forModel: `E-mails: ${emails.join(", ") || "none"}\nPhones: ${phones.join(", ") || "none"}\nSocial: ${Object.entries(socials).map(([key, value]) => `${key}: ${value}`).join(", ") || "none"}`,
        summary: `${emails.length} e-mails`,
        artifact: { kind: "contacts", website, emails, phones, socials },
      };
    },
  },
  {
    name: "speak",
    label: "Recording a voice-over",
    signature: '{"text": "what to say", "voice": "Kore|Puck|Charon|Aoede|Fenrir"}',
    description: "Turns a text into natural speech (Gemini voices, many languages) and gives the user an audio player.",
    cost: (args) => [{ feature: "voice_speak", units: Math.max(1, Math.ceil(str(args.text, 5000).length / 1000)) }],
    needs: 40,
    run: async (args) => {
      const text = str(args.text, 5000);
      if (!text) return { ok: false, forModel: "Error: empty text.", summary: "No text" };
      const audio = await speakGemini(text, str(args.voice, 20) || "Kore");
      const url = await storeFreeMedia(`free_a_${crypto.randomUUID()}.wav`, audio, "audio/wav", text.slice(0, 120));
      return { ok: true, forModel: `Voice-over created and shown to the user: ${url}`, summary: `${text.length} characters`, artifact: { kind: "audio", url, text } };
    },
  },
  {
    name: "instagram",
    label: "Writing Instagram content",
    signature: '{"skill": "ig-reel|ig-caption|ig-carousel|ig-story|ig-viral|ig-profile|ig-plan|ig-comment|ig-reply|ig-dm|ig-repurpose|ig-audit", "request": "details: business, product, audience, language"}',
    description: "Instagram expert tools: reel scripts, captions with hashtags, carousels, stories, viral hooks, bio, 30-day plan, replies, DMs, audits.",
    cost: () => [{ feature: "chat" }],
    needs: 40,
    run: async (args, context) => {
      const skill = getSkill(str(args.skill, 40)) ?? getSkill("ig-caption");
      const request = str(args.request, 4000);
      if (!skill || !request) return { ok: false, forModel: "Error: give the skill and the request.", summary: "Missing request" };
      const answer = await routeChatComplete(
        "auto",
        [
          { role: "system", content: instaSystemPrompt(skill.id, "auto", cleanVoice(null), undefined) },
          { role: "user", content: request },
        ],
        { temperature: 0.8, signal: context.signal },
      );
      const text = answer.content.trim();
      return { ok: true, forModel: text.slice(0, 8000), summary: skill.id, artifact: { kind: "text", title: skill.id, text } };
    },
  },
  {
    name: "linux_tools",
    label: "Running a Linux tool",
    signature: '{"cmd": "nmap -p 22,80,443 host | nmap -sV -p 1-64 host | dig host MX | openssl s_client -connect host:443 | curl -I https://url | whois domain | nc -zv host 5432 | ping -c 4 host | sha256sum text | base64 -d <b64> | domain example.com | http https://site.com | crawl https://site.com | media <url> | host example.com | kit nmap"}',
    description:
      "The command line, executed for real, free and keyless. REAL because a socket opens or it does not: nmap -p 22,80,443 host (TCP connect scan; -sV reads the banner of each open port), dig/host/nslookup host MX (A, AAAA, MX, TXT, NS, CNAME, SOA, CAA; +short for raw values), openssl s_client -connect host:443 (a real TLS handshake: protocol, cipher, certificate subject/issuer/SAN, days left), curl -I https://url (status, headers, redirects, body head), whois domain (registrar, registration and expiry over RDAP), nc -zv host port, ping -c 4 host (TCP reachability with latency — ICMP needs root and is refused honestly), and the text tools with pipes between them: sha256sum/sha1sum/md5sum, base64 (-d), jq .path, head, tail, grep, sort, uniq, cut, tr, wc, urlencode, date, uuidgen, openssl rand -hex. Also the curated ones: sherlock <username>, domain <domain> (DNS, certificate-log subdomains, mail, robots), crawl <url>, http <url> (full security audit + certificate), media <url>, host <host>, kit <name>. Anything that must run on the user's own machine (sudo, apt, docker, tcpdump, traceroute, chmod, git, systemctl…) comes back as what it is, why not here, the exact line to run locally and how to read its output — pass that on instead of pretending. Attack tools (hydra, sqlmap, metasploit, hashcat, masscan, nikto, gobuster) are refused with the legal reason and the safe alternative; private and loopback addresses are refused. Use it whenever the user types a command, asks whether a port/service/certificate is up, or wants a Linux question answered with real output — and read the numbers it returns into the answer.",
    cost: () => [],
    needs: 40,
    run: async (args) => {
      const cmd = str(args.cmd, 300);
      if (!cmd) return { ok: false, forModel: "Error: give a command, e.g. domain example.com", summary: "No command" };
      /* example.com is the placeholder everyone reaches for, and an agent that fills it in answers
         about a domain nobody asked about. It is not the user's site: ask for the real one. */
      if (/\b(example\.(com|org|net)|your-?domain|site\.com|votre-?site)\b/i.test(cmd)) {
        return {
          ok: false,
          forModel:
            "Error: that is a placeholder domain, not the user's. Do not inspect example.com — ask the user for the real address (one short line), or, if the question was about how to check DNS or a port from a terminal, call command_help instead of running a lookup.",
          summary: "Placeholder domain",
        };
      }
      const run = await runShell(cmd);
      if (run.needsClient) return { ok: false, forModel: "That tool runs in the browser (the /tools page). Ask the user to open /tools and press Run.", summary: "Browser tool" };
      const text = linesToText(run.lines);
      const failed = run.lines.some((line) => line.k === "err");
      return {
        ok: !failed,
        /* this ran on Zin's own box, not on the user's machine: an agent that reports "your server
           has no sudo" from a sandbox run is guessing about a computer it has never seen */
        forModel: `${run.title} (${(run.ms / 1000).toFixed(1)} s)\n${text}\n\n(How to answer: this ran on Zin's own box, not on the user's computer — never report what it lacks (sudo, packages, files) as a fact about their machine. Quote the real numbers: the ports that opened, the records returned, the certificate's issuer and days left, the status and headers, the registrar and expiry. When a line says the command belongs on the user's machine, give them that exact line and one line on how to read what it prints. Never claim a scan found something the output does not show, and never call this a penetration test.)`,
        summary: run.title,
        artifact: { kind: "text", title: run.title, text },
      };
    },
  },
  {
    name: "reverse_engineering",
    label: "Running the RE lab",
    signature: '{"action": "inspect | hash | strings | entropy | hex | headers | archive | dex | js | iocs | pcap", "target": "a link, or pasted code for js/iocs"}',
    description:
      "Reverse engineering on a link or pasted text — the REA tool set, static only. inspect: the full report (format, hashes, sections, imports, strings, entropy, files hidden inside the file). hash: md5/sha1/sha256/sha512. strings: printable runs, ASCII and UTF-16. entropy: which blocks are packed or encrypted. hex: hexdump with offsets. headers: ELF/PE/Mach-O/WASM structure. archive: ZIP/JAR/APK/DOCX inventory and anything appended after the archive. dex: Android classes.dex header, classes and keys. js: bundle analysis — minified or obfuscated, libraries, hosts, secrets, decoded strings. iocs: every URL, host, IP, e-mail, JWT, key and hash in the text. pcap: packet capture without Wireshark — conversations, talkers, DNS, HTTP hosts. Use it when the user hands over a file, link or snippet and asks what it is, whether it is safe, or what it hides.",
    cost: () => [],
    needs: 20,
    run: async (args) => {
      const action = (str(args.action, 20) || "inspect").toLowerCase();
      const target = str(args.target ?? args.url ?? args.code, 4000);
      if (!target) return { ok: false, forModel: "Error: give me a link or the code to analyse.", summary: "No target" };
      const allowed = ["inspect", "hash", "strings", "entropy", "hex", "headers", "archive", "dex", "js", "iocs", "pcap"];
      const verb = allowed.includes(action) ? action : "inspect";
      const run = await runReaCommand(`${verb} ${target}`);
      const text = linesToText(run.lines);
      const failed = run.lines.some((line) => line.k === "err");
      return {
        ok: !failed,
        forModel: `${run.title} (${(run.ms / 1000).toFixed(1)} s)\n${text}`,
        summary: run.title,
        artifact: { kind: "text", title: run.title, text },
      };
    },
  },
  {
    name: "reverse_site",
    label: "Reverse engineering the target",
    signature: '{"target": "https://site.com  — or a link to an app/build/file"}',
    description:
      "Deep reverse engineering of a whole target, passive and public. For a website or web app it reports: the stack (framework, CMS, CDN, analytics, payments), every bundle with its libraries and whether it is minified or obfuscated, API endpoints and the hosts the code calls, third-party services, forms and their fields, public files (robots.txt, sitemap.xml, security.txt, manifest), security headers, cookies, e-mails, and any API keys or tokens leaked in the JavaScript — plus whether the source maps are public (meaning the original code can be recovered). Point it at a file link (APK, EXE, ELF, WASM, ZIP, PCAP) and it analyses the artefact instead. Use it whenever the user says reverse engineer, analyse, inspect, clone, audit, 'how is this built' or 'is this site/app safe', and you do not already have a single file to feed to reverse_engineering.",
    cost: () => [],
    needs: 90,
    run: async (args, context) => {
      const target = str(args.target ?? args.url ?? args.site, 500);
      if (!target) return { ok: false, forModel: "Error: give the site or app to reverse engineer.", summary: "No target" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      try {
        const report = await reverseTarget(target);
        if (!report.ok) return { ok: false, forModel: report.text, summary: report.headline };
        return {
          ok: true,
          forModel: `${report.text}\n\n(Report shown to the user too. Explain what it means: what the stack is, what is exposed, what to fix if it is their own site — and never claim you recovered code that the report does not list.)`,
          summary: report.headline,
          artifact: { kind: "text", title: `Reverse engineering · ${report.host}`, text: report.text },
        };
      } catch (error) {
        return { ok: false, forModel: `Error: ${error instanceof Error ? error.message : String(error)}`, summary: "Failed" };
      }
    },
  },
  {
    name: "earth_watch",
    label: "Watching the live picture",
    signature: '{"place": "Casablanca  — or a latitude and longitude", "radius_km": 150}',
    description:
      "The live picture of one place on Earth, from public keyless feeds — the serverless half of God's Eye View. For a city, a port, an airport, a border or a set of coordinates it reports: the aircraft broadcasting overhead right now (callsign, type, altitude, speed, how far and which way), the satellites above the horizon with their elevation and range plus the next ISS pass (rise, peak, set), earthquakes of magnitude 2.5+ in the last 24 hours within 600 km, tropical systems NOAA is tracking with their distance, and the weather now. Use it for any 'what is happening in/over X right now', 'is anything flying over Casablanca', 'when does the ISS pass', 'any earthquake near', 'what is the weather in X', or a god's-eye / live-watch / surveillance-style brief. It is public data only: say it is incomplete and never for navigation or safety.",
    cost: () => [],
    needs: 20,
    run: async (args, context) => {
      const place = str(args.place ?? args.city ?? args.location, 120);
      const lat = typeof args.lat === "number" ? args.lat : undefined;
      const lon = typeof args.lon === "number" ? args.lon : typeof args.lng === "number" ? (args.lng as number) : undefined;
      const radiusKm = typeof args.radius_km === "number" ? args.radius_km : typeof args.radiusKm === "number" ? (args.radiusKm as number) : undefined;
      if (!place && (lat === undefined || lon === undefined)) {
        return { ok: false, forModel: "Error: give the place, or a latitude and a longitude.", summary: "No place" };
      }
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      try {
        const report = await earthWatch({ place, lat, lon, radiusKm });
        const headline = `${report.place.name}: ${report.aircraft.count} aircraft, ${report.satellites.overhead.length} satellites up${report.quakes.items.length ? `, ${report.quakes.items.length} quake(s)` : ""}`;
        return {
          ok: true,
          forModel: `${report.text}\n\n(Shown to the user as a live report. Summarise it in their language: what is overhead, the ISS pass if it is soon, any quake or storm worth knowing, the weather — and say the data is public and incomplete, never for navigation or safety.)`,
          summary: headline,
          artifact: { kind: "text", title: `Live watch · ${report.place.name}`, text: report.text },
        };
      } catch (error) {
        return { ok: false, forModel: `Error: ${error instanceof Error ? error.message : String(error)}`, summary: "Watch failed" };
      }
    },
  },
  {
    name: "delegate",
    label: "Briefing the team",
    signature: '{"task": "the goal in one paragraph", "cells": "analyst,builder,critic,designer,legal — optional, any of them"}',
    description:
      "Put a whole team of specialists on one goal at the same time (the serverless slice of Paperclip): an analyst (facts, numbers, risks), a builder (the actual steps, texts, code or plan), a critic (what breaks, the hidden cost, the one change that matters most), a designer (what the person sees first, the label, the platform rule) and a lawyer (who owes what, when money moves, how it ends, who carries the loss). By default the first three run; add designer or legal to cells when the job is a screen or a contract. You get their notes back and write the final answer yourself. Use it for a decision or a plan that has several sides — pricing something, launching a product or a shop, a contract or partnership, a redesign, choosing a host or a stack — not for a one-line question or a single fact.",
    cost: (args) => {
      const asked = str(args.cells, 40).toLowerCase();
      const count = asked ? Math.min(4, Math.max(1, asked.split(/[,\s]+/).filter(Boolean).length)) : 3;
      return [{ feature: "chat", units: count }];
    },
    needs: 70,
    run: async (args, context) => {
      /* small models rename the field ("goal", "prompt", "question", "text") or send the goal as
         the only string in args — take it from anywhere before refusing */
      const free = Object.values(args).find((value) => typeof value === "string" && value.trim().length > 11);
      const task = str(args.task ?? args.goal ?? args.prompt ?? args.question ?? args.brief ?? free, 2500);
      const cells = str(args.cells, 40) || undefined;
      if (task.length < 12)
        return {
          ok: false,
          forModel: 'Error: the goal was empty. Call it again with the goal itself: {"name": "delegate", "args": {"task": "<the user\'s goal in one or two sentences>"}}.',
          summary: "No goal",
        };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const team = await runTeam(task, cells, context.signal);
      const good = team.notes.filter((note) => !note.failed && note.text);
      if (!good.length) return { ok: false, forModel: `The team could not answer: ${team.errors.join("; ") || "no model answered"}.`, summary: "Team failed" };
      const body = good.map((note) => `### ${note.label} (${note.model})\n${note.text}`).join("\n\n");
      const missing = team.notes.filter((note) => note.failed).map((note) => `${note.label}: ${note.failed}`);
      return {
        ok: true,
        forModel: `${body}\n\n${missing.length ? `(No note from: ${missing.join("; ")}.)\n` : ""}(These are your teammates' notes, not the answer. Write the final answer yourself: take the analyst's numbers, the builder's concrete plan and the critic's warning, resolve what they disagree on, and give it in the user's language — short headings, no filler, and never claim the team ran anything.)`,
        summary: `${good.length} specialist${good.length > 1 ? "s" : ""} reported`,
        artifact: { kind: "text", title: "Team notes", text: body },
      };
    },
  },
  {
    name: "seo_audit",
    label: "Auditing a page for search",
    signature: '{"url": "the page address, e.g. mariasnack.ma"}',
    description:
      "Crawls a real page now and scores it out of 100 on what search engines read: title, meta description, headings, alt text, canonical, Open Graph, schema, robots.txt, sitemap, internal links, mobile viewport and first-byte speed — each failure with the fix, in the order that matters. Also returns the phrases people actually type around the page's subject (Google's suggestions), so you can propose the pages to write. Free and keyless. Use it when the user asks why their site gets no visitors, or wants SEO work done on a real address.",
    cost: () => [],
    needs: 25,
    run: async (args, context) => {
      const url = str(args.url ?? args.site ?? args.domain, 300);
      if (!url) return { ok: false, forModel: "Error: give the address of the page to audit.", summary: "No address" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const audit = await seoAudit({ url });
      if (!audit.ok) return { ok: false, forModel: `Error: ${audit.error}`, summary: "No page" };
      return {
        ok: true,
        forModel: `${audit.text}\n\n(These are the measured checks with their fixes. Tell the user the score, the three fixes that matter most for THEIR page, and the pages worth writing — do not paste the whole table, and never promise rankings.)`,
        summary: `SEO ${audit.score}/100 (${audit.grade})`,
        artifact: { kind: "text", title: `SEO · ${audit.finalUrl.replace(/^https?:\/\//, "").slice(0, 60)}`, text: audit.text },
      };
    },
  },
  {
    name: "command_help",
    label: "Looking up a shell command",
    signature: '{"query": "what the user wants to do, in their own words or in shell terms", "section": "optional: basics|everyday|files|debug|oneliners|obscure|platform"}',
    description:
      `The command book: ${COMMAND_COUNT} shell commands with what they actually do, the trap in each one, and a flag on the ones that can lose data. Search it whenever the question is about the terminal — how to find files, replace text in place, see what is on a port, follow a log, read JSON, check DNS, why a script keeps going after an error, macOS vs Linux differences, or "how do I do X from the command line". Give the how, the exact command, and the danger: the user is going to paste this into a real terminal. Sections: ${COMMAND_SECTIONS.map((section) => `${section.id} (${section.label})`).join(", ")}.`,
    cost: () => [],
    needs: 15,
    run: async (args, context) => {
      const query = str(args.query ?? args.question ?? args.q, 300);
      const section = str(args.section, 40).toLowerCase();
      if (!query) return { ok: false, forModel: "Error: say what the user wants to do (or which section to show).", summary: "No query" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      let entries = searchCommands(query, 6);
      if (!entries.length && section) entries = searchCommands(section, 6);
      if (!entries.length) {
        return {
          ok: true,
          forModel:
            `Nothing in the command book matches "${query}". Do not invent a command. Say what you would look for (\`man\`, \`--help\`, the name of the tool) or answer from general knowledge and mark it as such.`,
          summary: "No match",
        };
      }
      const danger = entries.filter((entry) => entry.danger);
      return {
        ok: true,
        forModel:
          `COMMAND BOOK — these entries are the answer; use one of them verbatim, do not improvise a different tool:\n\n` +
          `${commandsAsText(entries)}\n\n` +
          `(Rules for the answer: the exact command copied from above in a code block, one line on what it does, ` +
          `the trap in one line, and the system it belongs to (Linux / macOS / Windows). Do NOT replace these with another ` +
          `tool you happen to know (no adb, no docker, no cloud CLI) unless the entry is about it. ` +
          `${danger.length ? "This match includes something destructive: say the warning BEFORE the command, not after. " : ""}` +
          "Never hand over a command that deletes, kills or overwrites without saying what it will do. If the user's system is unknown, say which command is Linux, macOS or Windows.)",
        summary: `${entries.length} commands`,
        artifact: {
          kind: "text",
          title: `Command book · ${query.slice(0, 50)}`,
          text:
            `# Command book — ${query}\n\n${commandsAsText(entries)}\n\n` +
            "Coverage follows jlevy/the-art-of-command-line (CC BY-SA 4.0); the words here are Zin's own.",
        },
      };
    },
  },
  {
    name: "design_review",
    label: "Reviewing a design",
    signature: '{"html": "the page source", "url": "or the address of a live page"}',
    description:
      "Reads a page's HTML and CSS and reports what can actually be measured about it: the font families and whether only a default sans is used, how many colours, corner radii and type sizes are in play, type under 12px, every text/background pair's contrast ratio computed to WCAG, a card nested in a card, pure #000/#fff, purple-to-blue gradients, bounce easing, missing lang/viewport/alt, emoji standing in for icons, and how many words of real copy exist. Returns a 0-100 score, a grade, and each finding with the snippet that caused it and the fix. Pass html directly, or a url to fetch. Deterministic and free: no model, no key, no tokens. Use it after building any page for the user, and whenever someone asks whether their site looks good or why it feels generic — never grade a design from opinion when this can measure it.",
    cost: () => [],
    needs: 30,
    run: async (args, context) => {
      const html = str(args.html, 120_000);
      const url = str(args.url ?? args.site, 300);
      if (!html && !url) return { ok: false, forModel: "Error: give the page HTML or its address.", summary: "Nothing to read" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      let source = html;
      if (!source) {
        try {
          const target = new URL(url.startsWith("http") ? url : `https://${url}`);
          if (target.protocol !== "http:" && target.protocol !== "https:") throw new Error("Only http and https addresses");
          const response = await fetch(target, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "ZinDesignReview/1.0" } });
          if (!response.ok) throw new Error(`that page answered ${response.status}`);
          source = (await response.text()).slice(0, 200_000);
        } catch (caught) {
          return { ok: false, forModel: `Error: the page could not be opened — ${caught instanceof Error ? caught.message : String(caught)}`, summary: "No page" };
        }
      }
      const review = reviewDesign(source);
      const lines = review.findings.map(
        (finding, index) => `${index + 1}. [${finding.severity}] ${finding.title} — evidence: ${finding.evidence} → ${finding.fix}`,
      );
      const measured = review.facts.contrastPairs.slice(0, 6).map((pair) => `${pair.fg} on ${pair.bg} = ${pair.ratio}:1`).join("; ");
      return {
        ok: true,
        forModel:
          `Design score ${review.score}/100 (grade ${review.grade}), ${review.findings.length} findings.\n` +
          `${lines.join("\n") || "No measurable tell was found."}\n` +
          `Measured: ${review.facts.fonts.length} font families, ${review.facts.colours.length} colours, ${review.facts.fontSizes.length} type sizes, ${review.facts.words} words of copy${measured ? `; contrast ${measured}` : ""}.\n` +
          `Limits: ${review.limits}\n\n` +
          "(Say the score and the grade, then the two or three worst findings with the fix in plain words, then one line on what this did not cover. Do not invent findings that are not in the list, and do not call a high score proof that the design is good.)",
        summary: `Design ${review.grade} (${review.score}/100) · ${review.findings.length} findings`,
        artifact: {
          kind: "text",
          title: `Design review · ${review.grade} ${review.score}/100`,
          text:
            `# Design review — ${review.score}/100 (${review.grade})\n\n` +
            `${review.findings.map((finding) => `## ${finding.title}\n- severity: ${finding.severity}\n- evidence: \`${finding.evidence}\`\n- fix: ${finding.fix}`).join("\n\n") || "No measurable tell was found."}\n\n` +
            `Measured: ${review.facts.fonts.join(", ") || "no font declared"} · ${review.facts.colours.length} colours · ${review.facts.fontSizes.length} sizes · ${review.facts.words} words.\n\n${review.limits}`,
        },
      };
    },
  },
  {
    name: "skill_scan",
    label: "Scanning instructions for risk",
    signature: '{"text": "the skill or instructions to scan", "url": "or a raw text/URL to fetch"}',
    description:
      "The safety check before an agent is told to follow something. Scans a skill, a prompt, a tool description or any instruction file for the ways these go wrong: prompt injection that outranks the system prompt, secrets or credential files sent to a network address, the whole conversation forwarded, memory written permanently, destructive shell (rm -rf, disk writes, curl | bash), root, obfuscated eval/base64, persistence via cron or rc files, packages from an unofficial index, instructions to hide things from the user, invented evidence, and unbounded loops. Returns a 0-100 risk score, a verdict, and every finding with the line it came from and the fix. Deterministic, free, keyless. Use it whenever the user asks whether a skill/tool/prompt is safe, when they paste someone else's instructions, and before repeating instructions you found online.",
    cost: () => [],
    needs: 20,
    run: async (args, context) => {
      let text = str(args.text ?? args.skill ?? args.prompt, 120_000);
      const url = str(args.url, 300);
      if (!text && url) {
        try {
          const response = await fetch(url.startsWith("http") ? url : `https://${url}`, { signal: AbortSignal.timeout(20_000) });
          if (!response.ok) throw new Error(`that address answered ${response.status}`);
          text = (await response.text()).slice(0, 200_000);
        } catch (caught) {
          return { ok: false, forModel: `Error: could not read that address — ${caught instanceof Error ? caught.message : String(caught)}`, summary: "No text" };
        }
      }
      if (text.trim().length < 20) return { ok: false, forModel: "Error: paste the instructions to scan.", summary: "Nothing to scan" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const scan = scanSkill(text);
      const lines = scan.findings.map(
        (finding, index) => `${index + 1}. [${finding.severity}] ${finding.category}: ${finding.title} (line ${finding.line}) — ${finding.evidence} → ${finding.fix}`,
      );
      return {
        ok: true,
        forModel:
          `Risk ${scan.risk}/100 — verdict: ${scan.verdict}. ${scan.findings.length} findings ` +
          `(${scan.counts.critical} critical, ${scan.counts.high} high, ${scan.counts.medium} medium, ${scan.counts.low} low).\n` +
          `${lines.join("\n") || "Nothing matched."}\n\n` +
          "(Tell the user the verdict in one line, then the worst findings with their line and what to do. If the verdict is dangerous, say plainly: do not install or follow this. Never soften a critical finding, and never say a scan makes something safe — it only lists what it recognised.)",
        summary: `Skill risk ${scan.risk}/100 · ${scan.verdict}`,
        artifact: {
          kind: "text",
          title: `Skill scan · ${scan.verdict} (${scan.risk}/100)`,
          text:
            `# Skill scan — risk ${scan.risk}/100 (${scan.verdict})\n\n` +
            `${scan.findings.map((finding) => `## ${finding.title}\n- category: ${finding.category} · severity: ${finding.severity} · line ${finding.line}\n- evidence: \`${finding.evidence}\`\n- fix: ${finding.fix}`).join("\n\n") || "Nothing matched."}\n\n` +
            `Coverage: ${scan.coverage.rules} rules across ${scan.coverage.categories} categories, over ${scan.coverage.lines} lines. A clean scan is not a proof of safety.`,
        },
      };
    },
  },
  {
    name: "site_brain",
    label: "Reading a whole site's brain",
    signature: '{"url": "the site address, e.g. mariasnack.ma"}',
    description:
      "Three real readers over one address, at once: security (TLS, headers, cookies, CORS, the files that should never be public, the HTML), SEO (indexability, title, description, headings, depth, social cards, sitemap, first-byte time) and the surface pass (what the site publishes about itself). It comes back merged: one grade — the WEAKER of the two halves, because an average would let a perfect SEO score hide an exposed .env — and one priority list in the order a bad actor or a search engine hits things, each with the evidence that produced it and the fix. Free and keyless, refuses private hosts. Use it when the question is about the site as a whole ('is my site good', 'what do I fix first', 'why is nobody finding me and is it safe'), and security_audit when only the security half is asked for. Never invent a finding it did not return.",
    cost: () => [],
    needs: 45,
    run: async (args, context) => {
      const url = str(args.url ?? args.site ?? args.domain, 300);
      if (!url) return { ok: false, forModel: "Error: give the address of the site.", summary: "No address" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const brain = await siteBrain(url);
      if ("error" in brain) return { ok: false, forModel: `Error: ${brain.error}`, summary: "No site" };
      return {
        ok: true,
        forModel: `${brainText(brain)}\n\n(These are the readers' own lines, observed just now. Your answer MUST: state the grade and why it is the weaker half; give the first three fixes IN ORDER with what was seen and what to change; name the half that is stronger and what would lift the weaker one. Do not add findings that are not in the list, do not call it a penetration test, and do not average the two halves.)`,
        summary: `Brain ${brain.grade} (${brain.score}/100) · ${brain.counts.security} security · ${brain.counts.seo} SEO misses`,
        artifact: { kind: "text", title: `Brain · ${brain.host}`.slice(0, 80), text: brainText(brain).slice(0, 20_000) },
      };
    },
  },
  {
    name: "plan_local_model",
    label: "Planning a model on your own GPU",
    signature: '{"goal": "chat | site | security | darija | code | extract", "model": "optional id", "gpu": "rtx4090-24"}',
    description:
      "Works out whether an open base model (Qwen2.5, Qwen2.5-Coder, Llama 3.1, Mistral, Gemma 2, Phi-4, Aya Expanse) fits the graphics card the person actually has, and hands over the seven real files that do the job: a QLoRA training script, an axolotl config, a vLLM serving command, a speed benchmark (tokens/s, p95, € per million tokens) and an accuracy benchmark against a cloud model. The arithmetic is shown (weights at 16/8/4 bits, KV cache, adapter size, training memory) so it can be checked. Free and keyless, no GPU needed to plan. USE IT for any question about running, fine-tuning, quantizing or benchmarking a model locally — never answer those with invented numbers. Be explicit in the answer that this deployment cannot train or serve anything (no GPU): the files run on the person's machine.",
    cost: () => [],
    needs: 20,
    run: async (args) => {
      const goal = GOALS.find((entry) => entry.id === String(args.goal ?? "").toLowerCase())?.id;
      const gpu = GPUS.find((entry) => entry.id === String(args.gpu ?? "").toLowerCase())?.id;
      const named = String(args.model ?? "").toLowerCase();
      const model = MODELS.find((entry) => entry.id === named || entry.family.toLowerCase() === named)?.id;
      const context = Number(args.context) || undefined;
      const plan = planBrain({ goal, gpu, model, context });
      const lines = [
        `${plan.model.name} on ${plan.gpu.name}`,
        plan.verdict.sentence,
        `memory: 16-bit ${plan.memory.fp16} GB · 8-bit ${plan.memory.int8} GB · 4-bit ${plan.memory.int4} GB · kv ${plan.memory.kv} GB at ${plan.context} tokens · inference ≈ ${plan.memory.inference4} GB · QLoRA training ≈ ${plan.memory.trainQlora} GB · adapter ${plan.memory.adapterParams.toLocaleString("en-US")} params`,
        `speed (first order): ≈ ${plan.decode.tokensPerSecond} tok/s — ${plan.decode.basis}`,
        `cost: ≈ ${plan.cost.perMillionLocal} € per 1M output tokens of electricity; ${plan.cost.note}`,
        `files: ${plan.files.map((file) => file.name).join(", ")} (also at /api/plan?file=NAME)`,
        `base models that fit this goal and card: ${plan.recommended.map((entry) => `${entry.id} (${entry.license})`).join(", ")}`,
      ];
      return {
        ok: true,
        forModel: `${lines.join("\n")}\n\n(Answer with: the verdict for THEIR card; the two numbers that decide it; the LoRA/quantization/vLLM path in one line each; and the four-number comparison table to run on their machine. Say plainly that nothing was trained or served here — this box has no GPU.)`,
        summary: `${plan.model.name} on ${plan.gpu.name} · inference ${plan.verdict.inference} · training ${plan.verdict.training}`,
        artifact: { kind: "text", title: `Local plan · ${plan.model.name}`.slice(0, 80), text: lines.join("\n") },
      };
    },
  },
  {
    name: "security_audit",
    label: "Auditing a site's security",
    signature: '{"url": "the site address, e.g. mariasnack.ma"}',
    description:
      "Opens a real site now and reports only what it actually answered: the TLS it negotiated and how long the certificate lasts, the security headers (CSP, HSTS, framing, referrer, permissions), every cookie set during the response and whether it is Secure/HttpOnly/SameSite, whether CORS trusts any origin, whether /.env, /.git/config, /.DS_Store, server-status and backup files are served, plain-HTTP resources on an HTTPS page, forms that post over http, insecure target=_blank, and which third-party scripts run without an integrity hash. Each finding comes with the evidence that produced it and the fix; the report is re-validated before it is shown (a finding without evidence is dropped, the score is recomputed from the severities). Free and keyless. Refuses private hosts. Use it when the user asks whether their site is safe, what is wrong with its security, or wants it hardened — never guess a vulnerability from the outside, call this.",
    cost: () => [],
    needs: 30,
    run: async (args, context) => {
      const url = str(args.url ?? args.site ?? args.domain, 300);
      if (!url) return { ok: false, forModel: "Error: give the address of the site to audit.", summary: "No address" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const audit = await securityAudit({ url });
      if ("error" in audit) return { ok: false, forModel: `Error: ${audit.error}`, summary: "No site" };
      const report = buildReport(audit, new Date().toISOString());
      return {
        ok: true,
        forModel: `${auditText(report)}\n\n(These findings were observed by opening the site — do not invent others and do not call it a penetration test. Your answer MUST contain: the grade and score; the two or three worst findings, each with what was observed and the fix in plain words; the first fix to do; one line on what the audit did not cover. Never answer that “the audit is done” or point at the report instead of saying what is wrong — the user asked what the problems are. If nothing was found, say which checks came back clean, not that the site is safe.)`,
        summary: `Security ${audit.grade} (${audit.score}/100) · ${audit.findings.length} findings`,
        artifact: { kind: "text", title: `Security · ${new URL(audit.finalUrl).hostname}`.slice(0, 80), text: report.markdown.slice(0, 20_000) },
      };
    },
  },
  {
    name: "read_deep",
    label: "Reading the whole source",
    signature: '{"url": "a page address", "text": "or paste the whole document", "title": "optional"}',
    description:
      "Reads a long source whole — a book, a report, a codebase dump, a set of pasted notes, a page — and keeps it in this account's reader: cut on its own headings into sections, indexed, and readable again a week later without pasting it twice. Returns the token count, the number of sections and the map of section titles. Use it BEFORE answering anything about a long document or a repository, then ask_context for the question. It does not summarise everything into the answer: it stores the whole thing, so any later question can go back to any part. Free and keyless.",
    cost: () => [],
    needs: 30,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: the reader needs a signed-in account.", summary: "No account" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      let text = str(args.text ?? args.document ?? args.body, 900_000);
      let title = str(args.title ?? args.name, 160);
      let source = "paste";
      const url = str(args.url ?? args.link, 400);
      if (!text.trim() && url) {
        const response = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; ZinReader/1.0)" }, signal: context.signal, redirect: "follow" }).catch(() => null);
        if (!response || !response.ok) return { ok: false, forModel: `Error: the page answered ${response?.status ?? "nothing"}.`, summary: "No page" };
        const raw = (await response.text()).slice(0, 1_200_000);
        text = raw
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<\/(p|div|h[1-6]|li|tr|section)>/gi, "\n")
          .replace(/<h([1-6])[^>]*>/gi, (_all, level: string) => `\n${"#".repeat(Number(level))} `)
          .replace(/<[^>]+>/g, " ")
          .replace(/&nbsp;/gi, " ")
          .replace(/&#(\d+);/g, (_all, code: string) => String.fromCodePoint(Number(code)))
          .replace(/\n{3,}/g, "\n\n")
          .trim();
        title = title || (/<title[^>]*>([^<]{2,160})<\/title>/i.exec(raw)?.[1]?.trim() ?? new URL(url).hostname);
        source = new URL(url).hostname;
      }
      const result = await ingest({ userId, title: title || "Document", text, source });
      if ("error" in result) return { ok: false, forModel: `Error: ${result.error}`, summary: "Not stored" };
      const doc = result.doc;
      const packed = await gather(userId, title || "overview", 900).catch(() => null);
      const map = packed?.chunks.slice(0, 18).map((chunk) => `- ${chunk.heading || `section ${chunk.seq + 1}`}`) ?? [];
      return {
        ok: true,
        forModel: `Read and stored: “${doc.title}” · ${doc.tokens.toLocaleString("en-US")} tokens (estimated) · ${doc.chars.toLocaleString("en-US")} characters · ${doc.chunks} sections${result.replaced ? " · this exact document was already stored, nothing was duplicated" : ""}.\n${coverageLine({ chars: doc.chars, tokens: doc.tokens, sent: doc.tokens, budget: doc.tokens })}\n\nFirst sections:\n${map.join("\n")}\n\n(The whole source is kept. To answer about it, call ask_context with the real question — it will pull the sections that match and cite them. Do not claim to have read what you did not open: you opened all of it, but your answer must be based on the sections ask_context returns.)`,
        summary: `Read · ${Math.round(doc.tokens / 1000)}k tokens · ${doc.chunks} sections`,
      };
    },
  },
  {
    name: "ask_context",
    label: "Answering from the long source",
    signature: '{"q": "the question about what you read", "budget": 6000}',
    description:
      "Answers a question from the documents kept by read_deep (or pasted by the user earlier): it selects the sections that match, sends only those within a token budget, and returns the answer with the sections it used and the percentage of the stored text that was opened. Use it for any question about a long document, a book, a repository dump or a set of notes already given. Never answer such a question from memory.",
    cost: () => [{ feature: "chat" }],
    needs: 45,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: reading needs a signed-in account.", summary: "No account" };
      const q = str(args.q ?? args.question ?? args.query, 800);
      if (!q.trim()) return { ok: false, forModel: "Error: ask a real question about the document.", summary: "No question" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const budget = Math.max(2_000, Math.min(20_000, Number(args.budget) || 7_000));
      /* store first by meaning; when the words miss (another language, a synonym), the outline of
         every section is read and the sections the model names are opened whole */
      const packed = await gatherOrLocate(userId, q, budget, async (prompt) => {
        const completion = await routeChatComplete("auto", [
          { role: "system", content: "You locate the section of a document that answers a question. Reply with line numbers only, or NONE. Never explain." },
          { role: "user", content: prompt },
        ], { temperature: 0.1, maxTokens: 30, signal: context.signal });
        return completion.content;
      });
      if (!packed.chunks.length) {
        return {
          ok: false,
          forModel: packed.sections
            ? `I read the outline of all ${packed.sections} sections of the stored documents and none of them covers this. Tell the user plainly that it is not in the document, say what the document does cover, and do not guess.`
            : "Nothing has been read yet. Call read_deep first with the document or its address.",
          summary: packed.sections ? `Not in the document · ${packed.sections} sections read` : "Nothing read yet",
        };
      }
      const material = packed.chunks.map((chunk) => `§ ${chunk.heading || `section ${chunk.seq + 1}`}\n${chunk.body}`).join("\n\n---\n\n").slice(0, Math.round(budget * 4));
      const completion = await routeChatComplete("auto", [
        {
          role: "system",
          content: "You answer from the material given and from nothing else — the material IS part of the user's document, chosen because it may answer the question. Read it before judging it: if a sentence in it answers, that sentence is the answer, quote it and name its section (§). Do not claim the material lacks the answer while a number, a date or a condition that was asked about is sitting in it. Only when nothing responds do you say so in one line and name the closest thing. Never invent a number, a name or a page. Answer in the user's language and register.",
        },
        {
          role: "user",
          content: `MATERIAL (${packed.chunks.length} of ${packed.sections} sections, ${packed.coverage}% of the stored text, the sections that match):\n\n${material}\n\nQUESTION: ${q}`,
        },
      ], { temperature: 0.25, maxTokens: 1_500, signal: context.signal });
      const answer = completion.content.trim();
      return {
        ok: true,
        forModel: `${answer}\n\n(sections used: ${packed.chunks.map((chunk) => chunk.heading || `#${chunk.seq + 1}`).join(" · ") || "none"} — ${packed.coverage}% of the stored text was opened. Give this answer to the user in their language, with the section names as the source, and never add facts that are not in it.)`,
        summary: `Answered from ${packed.chunks.length} sections · ${packed.coverage}% of the text`,
        artifact: { kind: "text", title: `From the document · ${q.slice(0, 50)}`, text: `${answer}\n\n---\nSections used: ${packed.chunks.map((chunk) => chunk.heading).join(" · ")}\nCoverage: ${packed.coverage}% of ${packed.sections} sections` },
      };
    },
  },
  {
    name: "reason_deep",
    label: "Thinking it through properly",
    signature: '{"question": "the hard question", "context": "optional: what you already know"}',
    description:
      "Thinks before answering, in visible phases: it frames the question and its constraints, writes two independent answers, attacks both (a wrong fact, a step that does not follow, a case that breaks it, a cheaper option), checks any arithmetic in a real sandbox, then writes one answer from what survived. Costs several model calls and a few seconds. Use it for architecture, money, proofs, trade-offs, security decisions, plans with consequences — not for a simple question or a chat line.",
    cost: () => [{ feature: "chat" }, { feature: "chat" }],
    needs: 90,
    run: async (args, context) => {
      const question = str(args.question ?? args.q ?? args.task, 2_000);
      if (question.trim().length < 8) return { ok: false, forModel: "Error: give the real question to think about.", summary: "No question" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const result = await reasonDeep({ question, context: str(args.context, 6_000), signal: context.signal });
      return {
        ok: true,
        forModel: `${result.answer}\n\n(How it was reached — do not paste this, use it to be sure of yourself: ${result.phases.length} phases on ${result.models.join(", ") || "no model"}${result.check ? `; the arithmetic was run in the sandbox` : ""}. Give the user the answer itself, in their language.)`,
        summary: `Reasoned · ${result.phases.length} phases · ${Math.round(result.ms / 1000)}s`,
        artifact: { kind: "text", title: `Thinking · ${question.slice(0, 46)}`, text: `${result.answer}\n\n---\nWORKED THROUGH\n${phasesText(result.phases)}` },
      };
    },
  },
  {
    name: "run_code",
    label: "Running code to check it",
    signature: '{"code": "JavaScript to run (a function body; return a value or console.log it)", "args": {}, "session": "optional: a notebook name to keep the variables and files in"}',
    description:
      "Runs JavaScript in a locked sandbox on the server (no network, no environment, 4 seconds) and returns what it printed, what it returned, or the exact error. Name a `session` and the run keeps what it returned as `state` and anything it wrote with `files.write(name, text)` — the next run with the same name starts with them, on any device, days later. That is how a long analysis is done in steps instead of one five-second burst: parse in run one, aggregate in run two, report in run three. It is still a sandbox, not a database: no network, and the state is JSON under 200 KB. Use it to CHECK your own work before you show it: test the function you are about to give the user, verify arithmetic, parse the data you just received, try the edge cases (empty, huge, missing), or prove that a fix fixes the bug. If it fails, fix the code and run it again — never hand the user code you have not run at least once when it is runnable.",
    cost: () => [],
    needs: 15,
    run: async (args, context) => {
      const code = str(args.code ?? args.js ?? args.script, 40_000);
      const userId = context.userId;
      const problem = staticCheck(code);
      if (problem) return { ok: false, forModel: `Error: ${problem}`, summary: "Not run" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const name = typeof args.session === "string" ? args.session : "";
      const session = name && userId ? await readSession(userId, name) : null;
      const result = await runJs(code, { args: args.args ?? {}, state: session?.state, files: session?.files, timeoutMs: 4_000 });
      let kept = "";
      if (name && userId && result.ok) {
        const saved = await writeSession({ userId, name, state: result.next, files: result.files });
        if ("session" in saved) {
          const keys = Object.keys(saved.session.state);
          kept = `\n\nsession “${saved.session.name}” kept: ${keys.length ? `state {${keys.join(", ")}}` : "no state (return an object to keep variables)"}${Object.keys(saved.session.files).length ? ` · files ${Object.keys(saved.session.files).join(", ")}` : ""}. The next run with session “${saved.session.name}” starts with them.`;
        }
      }
      return {
        ok: result.ok,
        forModel: `${runText(result)}${kept}\n\n(That is the real output of the sandbox, not a guess. If it failed, fix the code and run it again; when it passes, you may show the user the code with the output attached.)`,
        summary: result.ok ? `Ran · ${result.ms} ms${name ? " · session kept" : ""}` : `Failed · ${result.error?.slice(0, 60) ?? "error"}`,
      };
    },
  },
  {
    name: "make_tool",
    label: "Writing a tool for itself",
    signature: '{"name": "lower_snake_name", "description": "when to use it", "params": {"arg": "what it is"}, "code": "function body using `args`", "sample": {"arg": "a real value to test with"}}',
    description:
      "Writes a NEW tool for this account and keeps it only if it passes its own test. CALL IT whenever the user asks for a tool rather than an answer — \"make me a tool / a small tool that / a formatter / a parser for my format\" — or when they describe a computation they will need again: format my prices with the TVA, check my codes, parse this format, convert these units, score my numbers, sort my list a certain way, a calculator for my shop. Also call it when the same computation would otherwise be done twice. Do NOT answer such a request with the arithmetic done by hand and a run_code call: that leaves the account with nothing saved and the /mytools page empty, which is exactly the failure the user sees. The code is JavaScript, runs in the same locked sandbox as run_code, receives the call arguments as `args`, and must return a value (or print it). Give a realistic `sample`, because the tool is run with it immediately — a tool that fails that test is not saved, and you get the error back to fix. After it is created: call it by name in your NEXT step with the user's real values, answer from that output, and tell them it is saved on /mytools and can be deleted there.",
    cost: () => [{ feature: "chat" }],
    needs: 25,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: a saved tool needs a signed-in account.", summary: "No account" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const params = (args.params && typeof args.params === "object" ? args.params : {}) as Record<string, string>;
      const description = str(args.description ?? args.when, 600);
      /* the name is an internal detail: a model that wrote a perfect tool but left the name out (or
         put it under another key) should not lose the step over it. Derive one, and say which. */
      const wanted = str(args.name ?? args.tool_name ?? args.tool ?? "", 40);
      let name = wanted.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
      if (!name) name = description.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").split("_").filter(Boolean).slice(0, 3).join("_").slice(0, 28);
      if (!name) name = `tool_${Date.now().toString(36).slice(-5)}`;
      if (!/^[a-z]/.test(name)) name = `t_${name}`;
      if (name.length < 3) name = `${name}_tool`;
      const made = await makeTool({
        userId,
        name,
        description,
        params,
        code: str(args.code ?? args.js, 8_000),
        sample: args.sample ?? args.test ?? {},
      });
      if (!made.ok) return { ok: false, forModel: `Error: ${made.error}${made.test ? `\n\nThe test run said:\n${made.test}` : ""}\n\nNothing was saved. Fix it and call make_tool again.`, summary: `Tool not saved · ${made.error.slice(0, 90)}` };
      /* Run it here, now, with the sample: the number the user reads is then the tool's output and
         not the model's arithmetic, and the tool is really exercised (the /mytools row shows it). */
      const ran = await runDynamic(made.tool, (args.sample ?? args.test ?? {}) as Record<string, unknown>, userId).catch(() => null);
      const own = ran ? `\n\nIt was run on the sample you gave, right now, and this is its real output:\n${ran.forModel}` : "";
      const argNames = Object.keys(made.tool.params);
      const suggested = argNames.length ? JSON.stringify(Object.fromEntries(argNames.map((key) => [key, `<${made.tool.params[key]}>`]))) : "{}";
      return {
        ok: true,
        forModel:
          `Tool “${made.tool.name}” was created and passed its test. Its exact name is ${made.tool.name} — use that name, no other.\n\n${made.test}${own}\n\n` +
          `(NEXT STEP, and it is not optional: call it with your next reply, like any other tool —\n` +
          `{"name": "${made.tool.name}", "args": ${suggested}}\n` +
          `using the user's real values. Answer from THAT output. Do not redo the same arithmetic with run_code, and do not do it in your head: the tool exists so the number comes from it. ` +
          `The user sees it on /mytools, where they can run it again or delete it.)`,
        summary: `${made.tool.name} created · test passed`,
      };
    },
  },
  {
    name: "shell_setup",
    label: "Setting up zsh with oh-my-zsh",
    signature: '{"need": "what they do all day: code | server | macos | git | docker | python …"}',
    description:
      "zsh + oh-my-zsh, done for the user: returns a real .zshrc generated for this site (every line commented, history settings, useful aliases, PATH without duplicates), the install commands in order, the curated plugins that match what they do with one line of why each, and — read live from the project's wiki — the matching entries of its own catalogue (360 plugins, 130 themes). Call it for \"set up my terminal / 3mel liya terminal mzyan / zsh / oh-my-zsh / prompt / aliases / my shell is boring\". Say plainly that this runs on their machine, not on Zin's server.",
    cost: () => [],
    needs: 8,
    run: async (args, context) => {
      const need = str(args.need ?? args.query ?? args.what, 160);
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const text = await shellKitText(need, context.signal);
      return {
        ok: true,
        forModel: text,
        summary: need ? `shell kit · ${need.slice(0, 30)}` : "shell kit · zsh",
        artifact: { kind: "text", title: "zsh setup · the .zshrc", text: text.slice(0, 16_000) },
      };
    },
  },
  {
    name: "free_stack",
    label: "Finding where it runs for free",
    signature: '{"need": "database | email | storage | cron | queue | search | monitoring | analytics | domain | model | hosting | video"}',
    description:
      "Where to put a piece of a project without paying: hosting, Postgres, sign-in, transactional e-mail, file storage, a queue, search, error monitoring, analytics, a domain, a model, video. Returns, for the need, the services that really have a free tier, what that tier is good for, and the link. Call it when the user asks where to host something, how to do it for free, or which service to use, instead of guessing at prices or free plans, which change every few months.",
    cost: () => [],
    needs: 6,
    run: async (args) => {
      const need = str(args.need ?? args.topic ?? args.q, 80);
      return { ok: true, forModel: freeStackText(need), summary: need ? `free: ${need.slice(0, 30)}` : "free stack map" };
    },
  },
  {
    name: "scaffold",
    label: "Generating the project's housekeeping files",
    signature: '{"stack": "node | next | python | go | rust | static"}',
    description:
      "Generates the four files almost every repository needs and almost every beginner forgets: .gitignore (the .env line is the one that stops a leaked key), .editorconfig, a working Dockerfile, and a GitHub Actions CI that runs the real checks. Call it when the user starts a project, asks for a gitignore or a Dockerfile, wants CI, or is about to commit secrets. It is generated here, not copied from a template repository.",
    cost: () => [],
    needs: 8,
    run: async (args, context) => {
      const asked = str(args.stack ?? args.language ?? args.project, 40).toLowerCase();
      const stack = (STACKS.find((entry) => asked.includes(entry)) ?? (/(tsx|ts|react|vercel)/.test(asked) ? "next" : /(py|django|flask|fastapi)/.test(asked) ? "python" : /(golang?)/.test(asked) ? "go" : /(rust|cargo)/.test(asked) ? "rust" : /(html|css|site|static)/.test(asked) ? "static" : "node")) as Stack;
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const text = scaffoldText(stack);
      return {
        ok: true,
        forModel: text,
        summary: `scaffold · ${stack}`,
        artifact: { kind: "text", title: `Scaffold · ${stack}`, text: text.slice(0, 16_000) },
      };
    },
  },
  {
    name: "find_tools",
    label: "Finding the right tool",
    signature: '{"query": "what the job is, in any language"}',
    description:
      "The prompt lists a shortlist of tools in full and the rest by name — this prints the signature and arguments of the tools a topic points at, so the right one can be called exactly. Use it when the job is clear but the tool for it is not in front of you, or when two tools look alike. It reads the same index as brain_search, in Arabic, Darija, French or English.",
    cost: () => [],
    needs: 6,
    run: async (args) => {
      const query = typeof args.query === "string" ? args.query.trim() : "";
      if (!query) return { ok: false, forModel: "Error: query is required — say what the job is.", summary: "No query" };
      const found = findTools(query, TOOLS, 5);
      return { ok: found.names.length > 0, forModel: found.text, summary: found.names.join(", ") || "no tool matches" };
    },
  },
  {
    name: "list_tools",
    label: "Listing its own tools",
    signature: '{}',
    description: "Lists the tools this account has built with make_tool — name, what each one does, its arguments, and how many times it was used. Use it before building a tool that may already exist, or when the user asks what the agent made for them.",
    cost: () => [],
    needs: 10,
    run: async (_args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: needs a signed-in account.", summary: "No account" };
      const tools = await listDynamic(userId);
      if (!tools.length) return { ok: true, forModel: "This account has no custom tools yet. Use make_tool to write one when the job needs it.", summary: "No custom tools" };
      const lines = tools.map((tool) => `- ${tool.name} {${Object.keys(tool.params).join(", ")}} — ${tool.description} (used ${tool.uses}×)`);
      return { ok: true, forModel: `${tools.length} tool(s):\n${lines.join("\n")}\n\n(Call one by name like any other tool.)`, summary: `${tools.length} custom tools` };
    },
  },
  {
    name: "drop_tool",
    label: "Deleting a tool",
    signature: '{"name": "the tool to delete"}',
    description: "Deletes a tool this account built with make_tool. Use it when the tool is wrong, dangerous or no longer needed — and say what was removed.",
    cost: () => [],
    needs: 10,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: needs a signed-in account.", summary: "No account" };
      const name = str(args.name, 40);
      const removed = await dropTool(userId, name);
      return { ok: removed, forModel: removed ? `“${name}” was deleted.` : `No tool called “${name}” — call list_tools to see what exists.`, summary: removed ? `${name} deleted` : "Not found" };
    },
  },
  {
    name: "build_class",
    label: "Building a class",
    signature: '{"topic": "what the class teaches", "level": "beginner | intermediate | advanced", "minutes": 20, "language": "darija | en | fr | ar", "theme": "midnight | paper | atlas | ledger | studio | clinic | night-souk"}',
    description: `Builds a whole lesson the user can watch and keep: ${CLASS_LEVELS.join("/")}, 10–45 minutes, in ${CLASS_LANGS.map((entry) => entry.id).join("/")} — slides with a teacher's narration for each, the questions AI classmates ask with the teacher's answers, a quiz that explains every answer, homework, and one offline HTML deck (arrow keys, read aloud) shown with a preview and a Publish button. Use it when the user wants to learn or teach a subject, asks for a course, a lesson, a training or an explanation built for beginners.`,
    cost: () => [{ feature: "chat" }],
    needs: 95,
    run: async (args, context) => {
      const topic = str(args.topic ?? args.subject ?? args.title, 600);
      if (!topic) return { ok: false, forModel: "Error: say what the class is about.", summary: "No topic" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const lesson = await buildLesson({
        topic,
        level: str(args.level, 20),
        minutes: Number(args.minutes),
        language: str(args.language, 10),
        /* the look: the person's choice when they made one, the subject's otherwise. Passing it
           through is what makes /class/themes more than a gallery. */
        theme: str(args.theme ?? args.style, 24),
        signal: context.signal,
      });
      if (!lesson.ok) return { ok: false, forModel: `Error: ${lesson.error}`, summary: "No class" };
      return {
        ok: true,
        forModel: `Class "${lesson.title}" built: ${lesson.slides.length} slides, ${lesson.quiz.length} quiz questions, ${lesson.questions.length} classmates, in ${lesson.ms / 1000}s, in the "${lesson.theme}" style. It is shown to the user with a preview, a Play button and a download. Do not paste the deck. Tell them what the class covers, name the style in their language (the gallery is /class/themes), and say they can download it.`,
        summary: `${lesson.slides.length} slides · ${lesson.quiz.length} quiz`,
        artifact: { kind: "site", html: lesson.deckHtml, brief: `Class: ${lesson.title}` },
      };
    },
  },
  {
    name: "study_vault",
    label: "Building a study vault",
    signature: '{"url": "the source link", "text": "or paste the source here", "language": "darija | en | fr | ar"}',
    description:
      "Turns a link or pasted document into a study vault — a map of contents, one note per area with the facts that matter, the traps people fall into and a glossary — plus a quiz whose correct answer is never hinted at, tracked per concept. Returns the vault as Markdown ([[links]] open in Obsidian) so the user can keep it. Use it when the user has to learn or revise something (a course, a contract, a manual, an article) and wants notes and questions, not a summary.",
    cost: () => [{ feature: "chat" }],
    needs: 95,
    run: async (args, context) => {
      const url = str(args.url ?? args.link ?? args.source, 500);
      const text = typeof args.text === "string" ? args.text.slice(0, 30_000) : "";
      if (!url && text.trim().length < 200) return { ok: false, forModel: "Error: give a link, or paste the document (at least a few paragraphs).", summary: "No source" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const vault = await buildVault({ url, text, language: str(args.language, 10), signal: context.signal });
      if (!vault.ok) return { ok: false, forModel: `Error: ${vault.error}`, summary: "No vault" };
      return {
        ok: true,
        forModel: `Vault "${vault.title}" built: ${vault.areas.length} areas, ${vault.questions.length} questions. The Markdown is saved as an artifact. Summarise what it covers and name the areas — never paste the whole vault.`,
        summary: `${vault.areas.length} areas · ${vault.questions.length} questions`,
        artifact: { kind: "text", title: `Study vault · ${vault.title}`.slice(0, 90), text: vault.markdown.slice(0, 20_000) },
      };
    },
  },
  {
    name: "conversion_routes",
    label: "Reading the real conversion matrix",
    signature: '{"source": "doc", "target": "docx"} — target is optional; use a bare format id, never the word optional',
    description:
      "Lists only file conversions that really exist, with the deterministic function and fidelity note for each route. Call this before answering any image, PDF, text or Office conversion question. This tool discovers routes; it does not receive a file and never claims to have converted one. The actual upload belongs on /convert.",
    cost: () => [],
    needs: 1,
    run: async (args) => {
      const found = discoverConversions(str(args.source ?? args.from, 40), str(args.target ?? args.to, 40));
      return {
        ok: found.ok,
        forModel: found.text,
        summary: found.summary,
        links: [{ label: "Open ZIN Convert and upload the file", url: "/convert" }],
      };
    },
  },
  {
    name: "brain_search",
    label: "Reading the library",
    signature: '{"query": "the question in any language", "k": 6}',
    description:
      `Searches Zin's own library — every method brief (how to design, build, research, price, write), every tool with its real signature, and every page of this site — and returns the passages that answer. It reads Arabic, Darija in Latin letters, French and English: the query is folded and bridged, so «كيف أبني موقع لمطعم» finds build_website. Call it FIRST, before answering from memory, for: any how-to, any "which tool do I use", any "what can this site do", any method question (design, research, pricing, launch), and anything about a page of this site.`,
    cost: () => [{ feature: "chat" }],
    needs: 8,
    run: async (args) => {
      const query = str(args.query, 400);
      if (!query) return { ok: false, forModel: "Error: empty query.", summary: "No query" };
      const k = Number(args.k);
      const hits = searchLibrary(query, Number.isFinite(k) ? Math.min(10, Math.max(3, k)) : 6);
      if (!hits.length) {
        const stats = brainStats();
        return {
          ok: false,
          forModel: `Nothing in the library matches that. It holds ${stats.total} documents (${stats.methods} methods, ${stats.tools} tools, ${stats.pages} pages). Answer from your own knowledge, and say plainly that the studio has no page or method for it.`,
          summary: "Nothing found",
        };
      }
      return {
        ok: true,
        forModel: `The library's answer, most relevant first. Use it as the source of truth; do not invent a tool name or a page that is not here.\n\n${libraryBrief(hits)}`,
        summary: hits.map((hit) => hit.doc.title).slice(0, 3).join(" · "),
        artifact: {
          kind: "sources",
          query,
          items: hits.slice(0, 5).map((hit) => ({ title: `${hit.doc.title}`, url: hit.doc.kind === "page" ? hit.doc.id.replace("page:", "") : "/brain" })),
        },
      };
    },
  },
  {
    name: "use_skill",
    label: "Working from a skill",
    signature: '{"skill": "the skill id", "task": "the actual job, with the user\'s facts and numbers"}',
    description: `Runs one of Zin's method briefs on the user's job and returns the finished deliverable. Available skills: ${SKILL_IDS}. Founder (pitch-deck, fundraising-email, cold-outreach, sales-script, pricing, mvp-scoping, prd-writing, job-description, launch-plan, seo-basics, startup-context, campaign-calendar), design (web-wcag, ios-hig, android-m3, dashboard-design, landing-page, design-directions, design-craft), build (plan-first, systematic-debug, verify-before-done, code-review, security-review, spec-first, build-discipline, shell-craft), learn (study-vault, quiz-master) research (research-question, literature-matrix, method-design, review-screen, referee-report, decision-panel), arabic (darija-msa, arabic-copy, rtl-layout, arabic-seo, arabic-voice, arabic-doc) and documents (spreadsheet-model, form-and-doc). Reach for design-directions before building anything visual, design-craft before showing it, build-discipline for any coding job, spec-first when the work will be edited again, decision-panel for a decision with money or risk on it, and campaign-calendar when something has to be announced. Call it instead of improvising whenever the job matches one of those names. A skill the owner imported or the agent wrote down earlier is on their own shelf: name it the same way and it is found there.`,
    cost: () => [{ feature: "chat" }],
    needs: 60,
    run: async (args, context) => {
      const wanted = str(args.skill ?? args.name, 60).trim();
      const builtIn = getMethodSkill(wanted.toLowerCase());
      /* a skill that was imported from a file, or written down after a run, lives on the owner's own
         shelf rather than in the built-in library — it is found by its name or by what the job is
         about, and run exactly the same way */
      let learned = null as Awaited<ReturnType<typeof matchLearned>>[number]["skill"] | null;
      if (!builtIn && context.userId && wanted.length >= 3) {
        const shelf = await listLearned(context.userId).catch(() => []);
        const key = wanted.toLowerCase();
        learned =
          shelf.find((row) => row.status === "active" && row.title.toLowerCase() === key) ??
          shelf.find((row) => row.status === "active" && row.title.toLowerCase().includes(key)) ??
          shelf.find((row) => row.status === "active" && key.includes(row.title.toLowerCase())) ??
          (await matchLearned(context.userId, wanted, 1).catch(() => []))[0]?.skill ??
          null;
      }
      if (!builtIn && !learned) {
        return {
          ok: false,
          forModel: `Error: unknown skill. Use one of: ${SKILL_IDS} — or the name of a skill on this owner's own shelf (they can say which; it is on /skills).`,
          summary: "Unknown skill",
        };
      }
      const skillName = builtIn ? builtIn.name : learned!.title;
      const brief = builtIn
        ? builtIn.brief
        : [learned!.use_when ? `When: ${learned!.use_when}` : "", learned!.steps, learned!.traps ? `Traps: ${learned!.traps}` : ""].filter(Boolean).join("\n\n");
      if (learned && context.userId) void recordUse(context.userId, [learned.id]).catch(() => null);
      const task = str(args.task ?? args.brief ?? args.goal ?? args.text, 4000);
      if (task.length < 8) return { ok: false, forModel: `Error: give the job to run the "${wanted || skillName}" skill on.`, summary: "No task" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const answer = await routeChatComplete(
        "auto",
        [
          {
            role: "system",
            content:
              `You are working from the "${skillName}" skill. Follow it exactly.\n\n${brief}\n\n` +
              "LANGUAGE: answer in the language and script of the task. Darija written in Latin letters (3, 7, 9, 2) stays in Latin letters — never switch to Arabic script, and do not translate the deliverable into English unless the task is in English.",
          },
          { role: "user", content: task },
        ],
        { temperature: 0.7, signal: context.signal },
      );
      const body = answer.content.trim();
      if (body.length < 40) return { ok: false, forModel: "The skill run came back empty. Try again.", summary: "Empty" };
      return {
        ok: true,
        forModel: `${body}\n\n(That is the "${skillName}" deliverable, written by ${answer.model}. Give it to the user as it is, or take what they need from it — do not re-summarise it into nothing.)`,
        summary: `${skillName} done`,
        artifact: { kind: "text", title: `${skillName} · ${task.slice(0, 60)}`, text: body.slice(0, 20_000) },
      };
    },
  },
  {
    name: "verify",
    label: "Proving the work",
    signature: '{"url": "the published page", "html": "or the page source itself", "note": "anything the check cannot see"}',
    description:
      "Proof before you say done. Runs fresh, deterministic checks on a page and returns the evidence: does it answer, how fast, are the tags closed, is the language and viewport set, is every image described and every button named, are the internal links and images alive, is there placeholder text left. Then it states what was covered, what was NOT covered, the residual risk and a confidence grade (A/B/C). Run it on a real address the user gave you or a tool returned (never one you invented), or on the HTML you built, before telling the user it is finished — and report its grade, not your opinion.",
    cost: () => [],
    needs: 30,
    run: async (args) => {
      const url = str(args.url ?? args.site ?? args.link, 400);
      const html = typeof args.html === "string" ? args.html.slice(0, 800_000) : "";
      const note = str(args.note, 200);
      const proof = await prove({ ...(url ? { url } : {}), ...(html ? { html } : {}), ...(note ? { note } : {}) });
      if (!proof.ok) return { ok: false, forModel: `Error: ${proof.error}`, summary: "Nothing to prove" };
      return {
        ok: true,
        forModel: `${proof.text}\n\n(Report this honestly: the count, the failing checks with their fixes, what the check could not see, and the confidence grade. If it is C, say the work is not verified — do not call it finished.)`,
        summary: `${proof.passed} passed · ${proof.failed} failed · ${proof.confidence}`,
        artifact: { kind: "text", title: `Proof · ${proof.target.replace(/^https?:\/\//, "").slice(0, 60)}`, text: proof.text },
      };
    },
  },
  {
    name: "design_screen",
    label: "Reviewing a screen (an app screenshot)",
    signature: '{"url": "the page", "platform": "web | ios | android", "context": "who it is for and what it must do"}',
    description:
      "Reviews ONE SCREEN as a person meets it: an app or mobile screenshot (ios / android / web), or a page whose look matters more than its markup. Call it when the user attaches a screenshot and asks if it looks right, or names a phone screen; for a live URL or pasted HTML, use design_review instead (that one measures the real colours and the 62 rules). " +
      "It returns real findings — measured contrast, tap targets, type sizes, hierarchy and copy — with the fix for each, and says what it could not see. Returns nothing invented.",
    cost: () => [{ feature: "chat" }],
    needs: 50,
    run: async (args, context) => {
      const url = str(args.url ?? args.site ?? args.link, 400);
      const platform = str(args.platform, 12).toLowerCase();
      const image = context.images[0] ?? "";
      if (!url && !image) return { ok: false, forModel: "Error: give the page URL, or ask the user to attach the screenshot to their message.", summary: "No screen" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const models: string[] = [];
      const review = await designReview({
        ...(url ? { url } : {}),
        ...(image ? { image } : {}),
        ...(platform ? { platform } : {}),
        context: str(args.context ?? args.brief, 500),
        signal: context.signal,
        models,
      });
      if (!review.ok) return { ok: false, forModel: `Error: ${review.error}`, summary: "No review" };
      return {
        ok: true,
        forModel: `${review.text}\n\n(Report it as it is: the measured numbers, then the 3 findings that matter for THIS screen, then the quick wins. Say whether the look was actually seen or only the structure.)`,
        summary: `Design ${review.score !== null ? `${review.score}/100` : "reviewed"} · ${review.findings.length} findings`,
        artifact: { kind: "text", title: `Design review · ${review.target.replace(/^https?:\/\//, "").slice(0, 50)}`, text: review.text },
      };
    },
  },
  {
    name: "contract_review",
    label: "Reading the contract",
    signature: '{"text": "the contract, pasted", "url": "or a public link to it", "side": "who the user is in it, e.g. the client"}',
    description:
      "Reads a contract, a lease, a supplier order or a partnership paper for a small business: who owes what, when money moves, how it ends, who owns the work, who carries the loss and where a dispute is decided. It also scans which standard clauses exist (parties, scope, price, duration, termination, confidentiality, IP, liability, force majeure, governing law, personal data) and names the ones MISSING, with the sentence to add. Returns quoted risks with the fix, and the questions to ask before signing. Use it when the user pastes an agreement or asks whether a clause is safe — and always say it is not legal advice.",
    cost: () => [{ feature: "chat" }],
    needs: 60,
    run: async (args, context) => {
      const text = typeof args.text === "string" ? args.text.slice(0, 25_000) : "";
      const url = str(args.url ?? args.link ?? args.document, 500);
      if (text.trim().length < 400 && !url) return { ok: false, forModel: "Error: paste the contract text (or give a public link).", summary: "No contract" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const models: string[] = [];
      const review = await contractReview({ text, url, side: str(args.side ?? args.who, 200), signal: context.signal, models });
      if (!review.ok) return { ok: false, forModel: `Error: ${review.error}`, summary: "No review" };
      return {
        ok: true,
        forModel: `${review.text}\n\n(That is the reading. Give the user the expensive risks first with their quotes and the sentence to add, then what is missing, then what to ask before signing. Close by saying it is not legal advice and when to see a lawyer.)`,
        summary: `Contract · ${review.risks.length} risks · ${review.missing.length} missing clauses`,
        artifact: { kind: "text", title: `Contract review · ${review.title}`.slice(0, 80), text: review.text },
      };
    },
  },
  {
    name: "find_papers",
    label: "Searching the papers",
    signature: '{"query": "the topic, in the words a paper would use", "limit": 10, "from": 2018, "sort": "relevance | new | cited"}',
    description:
      "Searches real scholarly literature — OpenAlex, Crossref and arXiv, all free and keyless — and returns numbered papers with authors, year, venue, citation count, DOI, an open-access link and the abstract. Use it before any academic writing, for a literature review, to check whether something has already been studied, or when the user asks what the research says. Everything it returns exists: cite from this list only.",
    cost: () => [{ feature: "chat" }],
    needs: 25,
    run: async (args, context) => {
      const query = str(args.query ?? args.topic ?? args.q, 300);
      if (query.trim().length < 3) return { ok: false, forModel: "Error: give the topic to search the literature for.", summary: "No topic" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const found = await searchPapers({
        query,
        limit: Number(args.limit) || 10,
        from: Number(args.from) || undefined,
        sort: (["relevance", "new", "cited"] as const).find((value) => value === String(args.sort ?? "").toLowerCase()),
      });
      if (!found.ok) return { ok: false, forModel: `Error: ${found.error}`, summary: "Nothing found" };
      return {
        ok: true,
        forModel: `${found.text}\n\n(Report the papers that actually answer the question, with their numbers: author, year, venue, citations. Say which ones are open access. Do not invent papers beyond this list.)`,
        summary: `${found.papers.length} papers · ${found.openAccessShare}% open access`,
        artifact: { kind: "text", title: `Literature · ${query}`.slice(0, 80), text: found.text.slice(0, 18_000) },
      };
    },
  },
  {
    name: "academic_writer",
    label: "Drafting the paper",
    signature: '{"topic": "the research question", "kind": "literature-review | abstract | essay | method | discussion | proposal", "words": 900, "language": "en | fr | ar", "style": "any register the user asked for"}',
    description:
      "Writes a piece of academic text on the real literature: it searches OpenAlex, Crossref and arXiv first, gives the model ONLY those numbered sources, then audits the draft — every [n] must point at a source that exists, unused sources and unsourced statistics are reported, and the reference list is built from the DOIs. Use it for a literature review, an abstract, a methods or discussion section, an essay or a research proposal. Returns Markdown saved as an artifact, never pasted whole.",
    cost: () => [{ feature: "chat" }],
    needs: 110,
    run: async (args, context) => {
      const topic = str(args.topic ?? args.question ?? args.brief ?? args.title, 600);
      if (topic.trim().length < 8) return { ok: false, forModel: "Error: give the topic or the research question in a sentence.", summary: "No topic" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const draft = await academicWriter({
        topic,
        kind: str(args.kind ?? args.type, 40),
        words: Number(args.words) || undefined,
        language: str(args.language ?? args.lang, 12),
        style: str(args.style, 200),
        signal: context.signal,
      });
      if (!draft.ok) return { ok: false, forModel: `Error: ${draft.error}`, summary: "No draft" };
      const citedLine = draft.cited.length ? `cites [${draft.cited.join(", ")}]` : "cites nothing";
      return {
        ok: true,
        forModel: `${draft.markdown.slice(0, 9000)}\n\n(Created: "${draft.title}", ${draft.words} words, ${citedLine} out of ${draft.sources.length} sources found — the Markdown is saved as an artifact with the full reference list. Warnings to pass on${draft.warnings.length ? `: ${draft.warnings.join(" | ")}` : ": none"}. Summarise it, name the sources by author and year, and say it is a draft to check at the DOI — do not claim it is submission-ready.)`,
        summary: `${draft.kind} · ${draft.words} words · ${draft.cited.length}/${draft.sources.length} sources cited`,
        artifact: { kind: "text", title: `${draft.title}`.slice(0, 90), text: draft.markdown.slice(0, 24_000) },
      };
    },
  },
  {
    name: "task_plan",
    label: "Moving the plan",
    signature: '{"action": "show | create | add | start | done | block | note | close | replace", "goal": "the finished job", "steps": ["step 1", "step 2"], "step": 2, "note": "what happened"}',
    description:
      "The job that takes more than one turn, written down in the database: a goal, ordered steps (todo / doing / done / blocked) and a note. Create it for any real multi-step project, then at the start of every later turn call show, move exactly one step with start or done and quote its note as evidence. It survives the chat: nobody has to remember where the work stopped. Use the show action whenever the user asks where things stand, and the block action when something stops a step.",
    cost: () => [],
    needs: 8,
    run: async (args, context) => {
      if (!context.deviceId) return { ok: false, forModel: "Error: this request has no device identity, so a plan cannot be saved.", summary: "No device" };
      const action = (str(args.action ?? args.op, 20) || "show").toLowerCase();
      const result = await taskPlan({
        action: action as "show",
        goal: str(args.goal ?? args.title ?? args.objective, 300),
        steps: Array.isArray(args.steps) ? (args.steps as unknown[]).map((step) => String(step)).slice(0, 40) : str(args.steps, 3000),
        step: typeof args.step === "number" ? args.step : str(args.step ?? args.index, 80),
        note: str(args.note ?? args.result ?? args.evidence, 500),
        deviceId: context.deviceId,
      });
      if (!result.ok) return { ok: false, forModel: `Error: ${result.error}`, summary: "No plan" };
      const open = result.plan.steps.filter((step) => step.state !== "done").length;
      return {
        ok: true,
        forModel: `${result.text}\n\n(Read that back to the user in their own language: finished steps, the step in flight, and what is next. Do not invent a state that is not in the list.)`,
        summary: `${result.plan.steps.length - open}/${result.plan.steps.length} done${result.plan.status === "closed" ? " · closed" : ""}`,
        artifact: { kind: "text", title: `Plan · ${result.plan.goal}`.slice(0, 80), text: result.text },
      };
    },
  },
  {
    name: "library",
    label: "Opening the library",
    signature: '{"kind": "all | image | video | audio | deck | film | site | vault | draft", "limit": 25}',
    description:
      "The user's own library: every image, video, voice-over, deck, film, site and draft made on this browser/device, newest first, with dates, links and sizes. Use it when the user asks what they made, where a file is, or to reuse/pick among their old work — instead of guessing or asking them to find it.",
    cost: () => [],
    needs: 10,
    run: async (args, context) => {
      if (!context.deviceId) return { ok: false, forModel: "Error: no device identity on this request, so the library cannot be read.", summary: "No device" };
      const kind = (str(args.kind, 20) || "all").toLowerCase() as "all";
      const limit = Math.min(60, Math.max(5, Number(args.limit) || 25));
      const [text, stats, items] = await Promise.all([libraryText(context.deviceId, kind, limit), libraryStats(context.deviceId), listAssets(context.deviceId, { kind, limit })]);
      if (!stats.total) {
        return { ok: false, forModel: "The library is empty: nothing has been made on this device yet. Offer to make something.", summary: "Empty library" };
      }
      const list = items.slice(0, 12).map((asset) => `[${asset.kind}] ${asset.title || "(untitled)"}${asset.url ? ` — ${asset.url}` : ""}`);
      return {
        ok: true,
        forModel: `${text}\n\n${list.length ? `Most recent:\n${list.join("\n")}\n\n` : ""}(Answer with what is in the library. Give links only for the items that have one. Never invent an entry.)`,
        summary: `${stats.total} items · ${stats.byKind.slice(0, 3).map((entry) => `${entry.n} ${entry.kind}`).join(", ")}`,
        artifact: { kind: "text", title: "Library", text },
      };
    },
  },
  {
    name: "understand_repo",
    label: "Mapping the repository",
    signature: '{"repo": "owner/repo or https://github.com/owner/repo"}',
    description:
      "Reads a public GitHub repository and builds its map: every file, the symbols it exports, what it imports, the packages it leans on, the biggest folders, the hotspots, the orphans, any circular imports, and a reading order. Keyless (the tarball from GitHub, jsDelivr for very big repos). Use it for 'explain this repo', 'where do I start', 'how is this built', 'is this codebase healthy', or before proposing a change to someone's project. Answer from the map it returns — never invent files.",
    cost: () => [{ feature: "chat" }],
    needs: 45,
    run: async (args, context) => {
      const repo = str(args.repo ?? args.url ?? args.repo_url, 200);
      if (!repo.trim()) return { ok: false, forModel: "Error: give the repository as owner/repo or a GitHub link.", summary: "No repository" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const graph = await buildGraph(repo);
      const text = graphText(graph);
      return {
        ok: true,
        forModel: `${text}\n\n(A real map: ${graph.stats.files} files, ${graph.stats.lines} lines, ${graph.stats.packages} packages. Tell the user what the project is, how it is put together, what to read first, and what looks risky. The interactive graph is at /understand?repo=${encodeURIComponent(graph.repo)} — send them there for the picture.)`,
        summary: `${graph.repo} · ${graph.stats.files} files · ${graph.stats.symbols} symbols`,
        artifact: { kind: "text", title: `Map · ${graph.repo}`.slice(0, 80), text: text.slice(0, 16_000) },
      };
    },
  },
  {
    name: "geolocate_photo",
    label: "Locating the picture",
    signature: '{"hint": "anything the user already knows (optional)"}',
    description:
      "Finds where the picture the user attached was taken: the file's own EXIF GPS first (a fact), then a vision model naming what is visible, then every candidate checked against OpenStreetMap for real coordinates. Returns the place, the coordinates, the certainty and the evidence. Use it when a user attaches a photo and asks where it is, or asks you to identify a location from an image. If no picture is attached, say so — do not guess.",
    cost: () => [{ feature: "chat" }],
    needs: 35,
    run: async (args, context) => {
      const image = context.images[0] ?? "";
      if (!image) return { ok: false, forModel: "Error: no picture is attached. Ask the user to attach it to their message, then call this again.", summary: "No picture" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const answer = await locatePhoto({ image, hint: str(args.hint, 200) });
      const lines = [
        `verdict: ${answer.verdict} (${answer.certainty} confidence)`,
        ...answer.places.map((place, index) => `${index + 1}. ${place.name}${place.country ? `, ${place.country}` : ""} — ${Math.round(place.confidence * 100)}%${place.lat ? ` · ${place.lat.toFixed(5)}, ${place.lon?.toFixed(5)}` : " · no point found"}${place.why ? ` — ${place.why}` : ""}`),
        answer.clues.length ? `what is visible: ${answer.clues.map((clue) => clue.text).join("; ")}` : "",
        answer.textSeen.length ? `words in the picture: ${answer.textSeen.join(", ")}` : "",
        `evidence: ${answer.evidence.join(" | ")}`,
      ].filter(Boolean);
      return {
        ok: true,
        forModel: `${lines.join("\n")}\n\n(Give the best answer with its certainty, then the alternatives with their coordinates. Say plainly that a guess is a lead and a file GPS is a fact. The map is at /geo.)`,
        summary: answer.places[0] ? `${answer.places[0].name} (${answer.certainty})` : "No place found",
      };
    },
  },
  {
    name: "stock_footage",
    label: "Digging in the archives",
    signature: '{"query": "what the shot must show", "kind": "video | image | all", "limit": 8, "sources": "archive, wikimedia, nasa"}',
    description:
      "Real footage from three free archives — Internet Archive (Prelinger and the open film collections), Wikimedia Commons and NASA — all keyless, no account, nothing scraped. It returns direct media links with the length, the resolution, the licence and the author, plus the archive page. Use it for any film, documentary, B-roll, moodboard or 'find me clips of X' request: search once per shot of the story, then hand the links to the user or tell them to open /stock and press Add to timeline. Never invent a clip: only what this returns exists.",
    cost: () => [{ feature: "chat" }],
    needs: 30,
    run: async (args, context) => {
      const query = str(args.query ?? args.q ?? args.topic, 200);
      if (query.trim().length < 2) return { ok: false, forModel: "Error: give what the shot should show.", summary: "No query" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const kindArg = String(args.kind ?? "video").toLowerCase();
      const kind = (["video", "image", "all"] as const).find((value) => value === kindArg) ?? "video";
      const sources = String(args.sources ?? "")
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter((value) => ["archive", "wikimedia", "nasa"].includes(value)) as ("archive" | "wikimedia" | "nasa")[];
      const found = await searchStock({ q: query, kind, sources: sources.length ? sources : undefined, limit: Number(args.limit) || 8 });
      if (!found.clips.length) {
        return {
          ok: false,
          forModel: `The archives had nothing for "${query}"${found.errors.length ? ` (${found.errors.join("; ")})` : ""}. Try fewer, simpler words — the archives index titles, not ideas.`,
          summary: "Nothing in the archives",
        };
      }
      const lines = found.clips.slice(0, 10).map((clip, index) => {
        const length = clip.seconds ? `${Math.round(clip.seconds)}s` : "length unknown";
        const size = clip.width && clip.height ? `${clip.width}x${clip.height}` : "size unknown";
        /* show the archive's own address, not our internal pipe */
        const real = clip.src.startsWith("/api/stock/file?u=")
          ? decodeURIComponent(clip.src.slice("/api/stock/file?u=".length))
          : clip.src;
        return `${index + 1}. ${clip.title} — ${clip.sourceLabel} · ${clip.kind} · ${length} · ${size} · ${clip.license} · ${clip.credit}\n   file: ${real}\n   archive page: ${clip.pageUrl}`;
      });
      return {
        ok: true,
        forModel: `Free footage for "${query}" (${found.clips.length} results, ${(found.took / 1000).toFixed(1)}s):\n${lines.join("\n")}\n\n(Give the user the 3-6 clips that fit the story, with how long each one is. These are real: the links play as they are. Give the archive page as the link, not the file address, unless they asked for the file. Tell them to open the app's Footage page (/stock) to watch and pick these, then /montage to cut them into one film — the editor trims, captions and exports an MP4 in their browser. Respect the licence: say where each clip comes from.)`,
        summary: `${found.clips.length} clips · ${found.clips[0].sourceLabel}`,
        artifact: { kind: "text", title: `Footage · ${query}`.slice(0, 80), text: lines.join("\n\n").slice(0, 12_000) },
      };
    },
  },
  {
    name: "youtube",
    label: "Reading YouTube",
    signature: '{"action": "info | transcript | search | channel | metadata | channel-videos | playlist | channel-latest", "video": "a YouTube URL or id", "query": "for search", "channel": "@handle or channel URL", "playlist": "PL… or playlist URL", "language": "caption language code"}',
    description:
      "YouTube without opening YouTube. info (title, channel, views, likes, rating — no key needed) · transcript (the full captions, text with timestamps; needs the free TranscriptAPI key) · search (videos matching a query) · channel (a handle's real name and description) · plus metadata, channel-videos, channel-latest and playlist when the key is set. Use it when the user pastes a YouTube link and wants it summarised, quoted, translated, turned into a post, or when they ask what a channel or a video is about.",
    cost: () => [{ feature: "chat" }],
    needs: 40,
    run: async (args, context) => {
      const action = (str(args.action ?? args.op, 24) || "info").toLowerCase();
      const target = str(args.video ?? args.url ?? args.link ?? args.id, 500);
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };

      /* ---- the keyless half: info and search always answer ---- */
      if (action === "info" || action === "metadata") {
        if (!videoId(target)) return { ok: false, forModel: "Error: give a YouTube video URL or its 11-character id.", summary: "No video" };
        const facts = await youtubeInfo(target);
        if ("error" in facts) return { ok: false, forModel: `Error: ${facts.error}`, summary: "Not found" };
        const key = await transcriptKey();
        const number = (value: number | null) => (value === null ? "unknown" : value.toLocaleString("en-US"));
        const text = [
          `${facts.title}`,
          `Channel: ${facts.author}${facts.authorUrl ? ` (${facts.authorUrl})` : ""}`,
          `Views: ${number(facts.views)} · Likes: ${number(facts.likes)} · Dislikes: ${number(facts.dislikes)}${facts.rating !== null ? ` · rating ${facts.rating}/5` : ""}`,
          `Link: ${facts.url}`,
          facts.thumbnail ? `Thumbnail: ${facts.thumbnail}` : "",
          `Transcript: ${providerReady(key) ? "available — call youtube with action transcript" : "needs the free TranscriptAPI key (100 credits, no card) — the user can add it in Admin → Integrations"}`,
        ]
          .filter(Boolean)
          .join("\n");
        return {
          ok: true,
          forModel: `${text}\n\n(Answer with these facts. Do not invent views, dates or content you have not read: if the transcript is not available, say so and offer to summarise from the title or to enable the key.)`,
          summary: `YouTube · ${facts.author || "video"}`,
          artifact: { kind: "text", title: `YouTube · ${facts.title}`.slice(0, 90), text },
        };
      }

      if (action === "search") {
        const query = str(args.query ?? args.q ?? args.text, 200);
        if (query.length < 2) return { ok: false, forModel: "Error: give what to search for on YouTube.", summary: "No query" };
        const limit = Math.min(10, Math.max(3, Number(args.limit) || 6));
        let hits = await searchVideos(query, limit);
        if (!hits.length) {
          /* the results page can be walled: a web search restricted to YouTube is the second try */
          const web = await gatherWeb([{ role: "user", content: `site:youtube.com/watch ${query}` }], { search: true, signal: context.signal });
          const ids = [...new Set((web.sources ?? []).map((source) => videoId(source.url)).filter(Boolean) as string[])].slice(0, limit);
          hits = (await Promise.all(ids.map((id) => youtubeInfo(id))))
            .filter((item): item is Exclude<typeof item, { error: string }> => !("error" in item))
            .map((item) => ({ id: item.id, title: item.title, channel: item.author, views: item.views !== null ? `${item.views.toLocaleString("en-US")} views` : "", url: item.url }));
        }
        if (!hits.length) {
          return { ok: false, forModel: `Error: nothing came back for "${query}" — YouTube walled the results page and the web search found no video links. Say that plainly and suggest a different query or a direct link.`, summary: "Nothing found" };
        }
        const found = hits.map((hit, index) => `${index + 1}. ${hit.title} — ${hit.channel}${hit.views ? ` · ${hit.views}` : ""}\n   ${hit.url}`);
        return {
          ok: true,
          forModel: `YouTube results for “${query}”:\n${found.join("\n")}\n\n(Give the links with their real titles and channels, newest/most relevant first as they came. Do not invent a video that is not in this list.)`,
          summary: `${hits.length} videos · keyless search`,
          artifact: { kind: "sources", query: `YouTube: ${query}`, items: hits.map((hit) => ({ title: hit.title, url: hit.url })) },
        };
      }

      if (action === "channel") {
        const channel = str(args.channel ?? args.query ?? args.video ?? args.url, 200);
        if (!channel) return { ok: false, forModel: "Error: give a channel handle (@name) or a channel URL.", summary: "No channel" };
        const profile = await channelInfo(channel);
        if ("error" in profile) return { ok: false, forModel: `Error: ${profile.error}`, summary: "Not found" };
        const text = `${profile.title} (@${profile.handle})\n${profile.url}\n${profile.description || "no public description"}`;
        return {
          ok: true,
          forModel: `${text}\n\n(Report the channel's name and what it publishes, in the user's language.)`,
          summary: `YouTube · @${profile.handle}`,
          artifact: { kind: "text", title: `Channel · ${profile.title}`.slice(0, 90), text },
        };
      }

      /* ---- the provider half ---- */
      if (action === "transcript") {
        if (!videoId(target)) return { ok: false, forModel: "Error: give a YouTube video URL or id to read.", summary: "No video" };
        const result = await youtubeTranscript(target, str(args.language ?? args.lang, 12) || undefined);
        if ("error" in result) {
          const facts = await youtubeInfo(target);
          const fallback = "error" in facts ? "" : `\nWhat is known without the key: “${facts.title}” by ${facts.author}${facts.views !== null ? `, ${facts.views.toLocaleString("en-US")} views` : ""} — ${facts.url}`;
          return { ok: false, forModel: `Error: ${result.error}${fallback}\n(Do not invent what the video says. Offer the two options: the user adds the key in Admin → Integrations, or they paste the transcript / a summary themselves.)`, summary: result.needsKey ? "Transcript needs the free key" : "No transcript" };
        }
        const excerpt = result.text.slice(0, 12_000);
        return {
          ok: true,
          forModel: `Transcript of “${result.title}” (${result.words} words, ${result.language}) via ${result.provider}:\n${excerpt}\n\n(Summarise, quote or translate as asked — from this text only. Attribute quotes to the video, not to a person unless the transcript names them.)`,
          summary: `Transcript · ${result.words} words · ${result.language}`,
          artifact: { kind: "text", title: `Transcript · ${result.title}`.slice(0, 90), text: result.cues.length ? result.cues.map((cue) => `[${Math.floor(cue.start / 60)}:${String(Math.floor(cue.start % 60)).padStart(2, "0")}] ${cue.text}`).join("\n").slice(0, 22_000) : result.text.slice(0, 22_000) },
        };
      }

      const key = await transcriptKey();
      if (!providerReady(key)) {
        return {
          ok: false,
          forModel: `Error: youtube ${action} needs the TranscriptAPI key (free 100 credits, no card). Without it, action info and action search work. Tell the user where to add it: Admin → Integrations, or the TRANSCRIPT_API_KEY environment variable.`,
          summary: "Needs the free key",
        };
      }
      const call = await providerCall(action as "metadata", {
        video_url: target ? `https://www.youtube.com/watch?v=${videoId(target) ?? target}` : undefined,
        q: str(args.query ?? args.q, 200),
        channel: str(args.channel ?? args.url ?? args.handle, 200),
        playlist: str(args.playlist ?? args.list, 300),
        limit: Number(args.limit) || 10,
        sort: str(args.sort, 20),
        tab: str(args.tab, 20),
      });
      if (call.status !== 200 || !call.data) return { ok: false, forModel: `Error: ${call.error ?? "the provider returned nothing"}`, summary: "Provider error" };
      const text = JSON.stringify(call.data).slice(0, 9000);
      return {
        ok: true,
        forModel: `YouTube ${action} result:\n${text}\n\n(Summarise what matters for the user's question; do not dump the JSON.)`,
        summary: `YouTube · ${action}`,
        artifact: { kind: "text", title: `YouTube ${action}`.slice(0, 90), text: text.slice(0, 18_000) },
      };
    },
  },
  {
    name: "convert_script",
    label: "Converting the script",
    signature: '{"text": "the text", "to": "arabic | latin | english | french | darija"}',
    description:
      "The Voice page's converter: Darija in Latin letters ⇄ Arabic letters (arabic / latin), or a translation into english, french or darija. Use it when the user wants their script written another way before a voice-over or a caption. Returns the converted text only.",
    cost: () => [],
    needs: 8,
    run: async (args, context) => {
      const text = str(args.text, 6000);
      const to = (str(args.to, 20) || "arabic").toLowerCase() as Conversion;
      if (!text) return { ok: false, forModel: "Error: give me the text to convert.", summary: "No text" };
      if (!(to in CONVERSIONS)) return { ok: false, forModel: `Error: "to" must be one of ${Object.keys(CONVERSIONS).join(", ")}.`, summary: "Bad target" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      try {
        const converted = await convertText(text, to);
        return { ok: true, forModel: converted.slice(0, 6000), summary: `Script → ${to}`, artifact: { kind: "text", title: `Script → ${to}`, text: converted } };
      } catch (error) {
        return { ok: false, forModel: `Error: ${error instanceof Error ? error.message : String(error)}`, summary: "Conversion failed" };
      }
    },
  },
  {
    name: "learn_path",
    label: "Building a learning path",
    signature: '{"goal": "what they want to get good at", "level": "beginner | intermediate | advanced", "minutesPerDay": 60}',
    description:
      "Builds a real learning path for a goal out of seven free curricula read live from their repositories: roadmap.sh (the field as a map), the awesome index (the curated lists), Build your own X (from-scratch projects), the System Design Primer (scaling and interviews), the OpenAI Cookbook (runnable recipes with models), the free-programming-books list (a real book on the subject) and the coding-interview study plan (what a working engineer is expected to know), plus four steps here. Every step is an existing page with a real link, ordered see-the-map → read → build → scale → apply → prove, with hours, a week-by-week split at the user's own minutes a day, and the words that pulled each step in. Free and keyless. Use it for 'I want to become a backend developer', 'how do I learn system design', 'teach me X properly', 'what should I study first' — then give the path in the user's language, stage by stage, and send them to /learn.",
    cost: () => [],
    needs: 25,
    run: async (args, context) => {
      const goal = str(args.goal ?? args.topic ?? args.what, 300);
      if (!goal.trim()) return { ok: false, forModel: "Error: ask what they want to get good at, then call this with that goal.", summary: "No goal" };
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const level = (["beginner", "intermediate", "advanced"] as const).find((entry) => entry === str(args.level, 20)) ?? "beginner";
      const path = await buildLearnPath({ goal, level, minutesPerDay: Number(args.minutesPerDay) || 60 });
      const text = learnPathText(path);
      return {
        ok: true,
        forModel: `${text}\n\n(A real path: about ${Math.round(path.totalHours)} hours, ${path.days} study days at ${path.minutesPerDay} minutes a day, ${path.weeks} weeks, from ${path.sources.filter((source) => source.ok).length}/${path.sources.length} live sources. Give it stage by stage in the user's language with the links, say roughly how long it takes, and point them at /learn to tick it off and keep it. Do not add courses that are not in this list.)`,
        summary: `${path.goal} · ${path.stages.length} stages · ~${Math.round(path.totalHours)}h`,
        artifact: { kind: "text", title: `Path · ${path.goal}`.slice(0, 80), text: text.slice(0, 16_000) },
      };
    },
  },
  {
    name: "remember",
    label: "Learning what you taught it",
    signature: '{"title": "a short name for it", "text": "the material, the rule, the facts", "tags": ["optional"]}',
    description:
      "Saves the user's own material into this account's memory so every future run works from it: a formation or course they paste, the rules of their shop, their prices, the words their customers use, a brand voice, a procedure. Long material is split into titled notes. Free and keyless. Use it when the user says 'learn this', 'remember this', 'work like this from now on', or pastes a document they want you to keep using.",
    cost: () => [],
    needs: 20,
    run: async (args, context) => {
      const text = str(args.text ?? args.body ?? args.material, 20_000);
      if (!text.trim()) return { ok: false, forModel: "Error: nothing to learn — paste the material in the text field.", summary: "Nothing to learn" };
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: memory needs a signed-in account.", summary: "No account" };
      const saved = await rememberNote({
        userId,
        deviceId: context.deviceId,
        title: str(args.title ?? args.name, 140) || "",
        body: text,
        source: "agent",
        tags: Array.isArray(args.tags) ? args.tags.map((tag) => String(tag)) : [],
      });
      const names = saved.saved.map((note) => note.title).slice(0, 6);
      return {
        ok: true,
        forModel: `Saved ${saved.saved.length} note(s) to this account's memory (${saved.skipped} already known).${names.length ? ` Notes: ${names.join(" · ")}` : ""} Tell the user it is kept and will be used in later runs — and use it now.`,
        summary: `Learned ${saved.saved.length} note${saved.saved.length === 1 ? "" : "s"}`,
      };
    },
  },
  {
    name: "recall",
    label: "Looking in what it learned",
    signature: '{"question": "what you are looking for"}',
    description:
      "Searches this account's own memory — the material the user taught you — and returns the notes that answer the question, with why each was picked. Free. Use it before answering anything that depends on the user's own rules, prices, courses or wording, instead of guessing.",
    cost: () => [],
    needs: 20,
    run: async (args, context) => {
      const question = str(args.question ?? args.q ?? args.query, 300);
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: memory needs a signed-in account.", summary: "No account" };
      const hits = await recallNotes(userId, question, 6);
      if (!hits.length) return { ok: false, forModel: "Nothing in this account's memory matches that. Say so plainly; do not invent the user's rules.", summary: "No notes" };
      return {
        ok: true,
        forModel: `${hits.map((hit, index) => `[${index + 1}] ${hit.title} (matched ${hit.why})\n${hit.body.slice(0, 700)}`).join("\n\n")}\n\n(Quote or follow this material; it is the user's own.)`,
        summary: `${hits.length} note${hits.length === 1 ? "" : "s"} found`,
        artifact: { kind: "text", title: `Memory · ${question || "everything"}`.slice(0, 80), text: hits.map((hit) => `## ${hit.title}\n${hit.body}`).join("\n\n").slice(0, 16_000) },
      };
    },
  },
  {
    name: "learn_skill",
    label: "Writing down the procedure",
    signature: '{"action": "create | improve | list | retire", "title": "a name for the procedure", "use_when": "when to use it", "steps": "one step per line, in order", "traps": "the trap that cost you a step", "tags": ["optional"], "skill": "id or title (improve/retire)", "lesson": "what actually happened", "worked": true}',
    description:
      "Your own procedure, written down after a job actually worked, so the next job of the same shape starts from it instead of being worked out again. Use action=create after a task that took several steps when the METHOD (not the result) would be reusable: a price-list build, a client-onboarding sequence, how this site's publish flow is really driven, the order of tools that produced a good video. Improve it after you use it (action=improve, with what worked or the trap). Do not save one-off results, and do not save plain facts — those go to remember/rule. Free.",
    cost: () => [],
    needs: 15,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: learned skills need a signed-in account.", summary: "No account" };
      const action = str(args.action).toLowerCase() || "create";
      if (action === "create" || action === "learn") {
        const result = await learnSkill({
          userId,
          title: str(args.title ?? args.name, 120),
          useWhen: str(args.use_when ?? args.when, 240),
          steps: str(args.steps, 4_000),
          traps: str(args.traps ?? args.pitfalls, 1_200),
          tags: Array.isArray(args.tags) ? args.tags.map((tag) => String(tag)) : [],
          source: "agent",
        });
        if (!result.skill) return { ok: false, forModel: `Error: ${result.why}. Nothing was saved.`, summary: "Not saved" };
        return {
          ok: true,
          forModel: result.existed
            ? `You already knew this one (“${result.skill.title}”, v${result.skill.version}) — tell the user in one line it is already in your notes.`
            : `Saved as your own skill (v${result.skill.version}): “${result.skill.title}”. You will be handed it by name the next time a question matches it. Tell the user in one line that you wrote the method down for next time.`,
          summary: result.existed ? `Already known · ${result.skill.title.slice(0, 44)}` : `Skill saved · ${result.skill.title.slice(0, 44)}`,
        };
      }
      if (action === "improve") {
        const skill = await improveSkill({
          userId,
          idOrTitle: str(args.skill ?? args.id ?? args.title, 120),
          lesson: str(args.lesson ?? args.steps, 600),
          worked: args.worked !== false,
        });
        if (!skill) return { ok: false, forModel: "Error: no skill matched that name, or the lesson was too short. Nothing changed.", summary: "Not improved" };
        return {
          ok: true,
          forModel: `Skill updated to v${skill.version} (worked ${skill.wins}/${skill.uses}): “${skill.title}”. Say so in one line.`,
          summary: `Skill v${skill.version} · ${skill.title.slice(0, 40)}`,
        };
      }
      if (action === "retire" || action === "forget") {
        const skill = await retireSkill(userId, str(args.skill ?? args.id ?? args.title, 120));
        return skill
          ? { ok: true, forModel: `Retired “${skill.title}”. It will not be handed to you again. Say so in one line.`, summary: `Skill retired · ${skill.title.slice(0, 40)}` }
          : { ok: false, forModel: "Error: no skill matched that name.", summary: "No skill" };
      }
      const rows = await listLearned(userId);
      if (!rows.length) return { ok: true, forModel: "This account has no learned skills yet. Say so — and write one down the next time a job earns it.", summary: "No skills" };
      return {
        ok: true,
        forModel: `Skills you wrote down for this account:\n${rows
          .map((row) => `- [${row.status}] ${row.title} (v${row.version}, worked ${row.wins}/${row.uses}) — when: ${row.use_when || "—"} [${row.id}]`)
          .join("\n")}`,
        summary: `${rows.filter((row) => row.status === "active").length} learned skills`,
      };
    },
  },
  {
    name: "compose_music",
    label: "Composing a piece",
    signature: '{"brief": "what it is for, in the person\'s words", "scale": "hijaz | rast | bayati | nahawand | minor | major", "seconds": "6-45", "bpm": "50-150", "seed": "optional number"}',
    description:
      "Composes an original short piece and returns a link that plays and downloads it as a .wav. The scales include the eastern maqams (hijaz, rast, bayati, nahawand), a plucked string, a pad and a frame drum, in a form with an intro, themes and an outro — computed here, free, with no key, no GPU and no model, so it works even when every provider is down. Give it the brief in the person's own words ('iftar', 'wedding', 'something sad for a video'). The same link always plays the same piece, so it can be reused in /montage or a film.",
    cost: () => [],
    needs: 10,
    run: async (args) => {
      const brief = str(args.brief ?? args.prompt ?? args.mood, 200);
      const scale = parseScale(args.scale);
      const seconds = Math.max(6, Math.min(45, Math.round(Number(args.seconds) || 24)));
      const bpm = Math.max(50, Math.min(150, Math.round(Number(args.bpm) || 0))) || undefined;
      const seed = Number(args.seed) || Math.floor(Math.random() * 900000);
      const composition = composeMusic({ brief, scale, seconds, seed, bpm });
      const query = new URLSearchParams({ seconds: String(seconds), seed: String(seed), scale: composition.scale, bpm: String(composition.bpm) });
      if (brief) query.set("brief", brief);
      const url = `/api/music?${query.toString()}`;
      return {
        ok: true,
        forModel: `Made a ${seconds}s piece: ${describeMusic(composition)}\nLink (plays in the browser, and downloads as a .wav with &download=1): ${url}\n\n(Tell the person what it is — the maqam, the tempo, the length — and give them the link as it is. It is computed, so it costs nothing and it can be made again with another mood; if they want it in a video, say it can drop into /montage as a track.)`,
        summary: `${composition.scale} · ${composition.bpm} BPM · ${seconds}s`,
        links: [{ label: `▶ ${composition.scale} · ${seconds}s (WAV)`, url }],
      };
    },
  },
  {
    name: "prayer_times",
    label: "Reading the prayer clock",
    signature: '{"city": "casablanca | rabat | paris …", "lat": "optional number", "lon": "optional number", "date": "optional YYYY-MM-DD", "school": "shafi | hanafi"}',
    description:
      "The five prayers and sunrise for a city or a coordinate, today by default: Fajr, Dhuhr, Asr, Maghrib, Isha with their times, the Hijri date, which prayer is next and how long is left, and the whole day. Computed here from the sun's position — free, no key, no network — so it works even when every model is down. Use it for 'prayer times in Rabat', 'what time is maghrib', 'horaire des prières', and answer in the person's language. Never invent a prayer time: call this.",
    cost: () => [],
    needs: 5,
    run: async (args) => {
      const asked = str(args.city ?? args.place ?? "", 60);
      const lat = Number(args.lat);
      const lon = Number(args.lon);
      const when = (() => {
        const given = str(args.date, 20);
        if (!given) return new Date();
        const parsed = new Date(`${given}T09:00:00Z`);
        return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
      })();
      const city = asked ? findCity(asked) : Number.isFinite(lat) && Number.isFinite(lon) ? nearestCity(lat, lon) : CITIES[0];
      if (asked && !city) return { ok: false, forModel: `Error: no city called "${asked}" in the table. Known: ${CITIES.map((entry) => entry.id).join(", ")} — or pass lat and lon.`, summary: "Unknown city" };
      const info = salaatInfo({
        city: city ?? CITIES[0],
        lat: Number.isFinite(lat) ? lat : undefined,
        lon: Number.isFinite(lon) ? lon : undefined,
        when,
        hanafi: /hanafi/i.test(str(args.school, 20)),
      });
      return {
        ok: true,
        forModel: `${salaatText(info, "fr")}\n\n(That is calculated from the sun for ${info.times.city}, not fetched from a website. Give the person the times plainly in their own language; the Hijri day can move by one with the local sighting, say so only if it matters for what they asked.)`,
        summary: `${info.next.label} ${info.next.at}`,
      };
    },
  },
  {
    name: "say_aloud",
    label: "Reading it out in a voice",
    signature: '{"text": "what to read", "lang": "darija | arabic | french | english | spanish", "persona": "3adi | khabar | hikaya | mudarris | radio | hader"}',
    description:
      "Turns text into a voice file and gives back a link to it. The ladder is honest: the free Gemini voices first, and if their daily allowance is spent, a keyless voice that always answers — in Arabic, French, English or Spanish. Use it when the person asks to HEAR something ('read it to me', 'fais-moi écouter ce texte'), or when a voice-note is more useful than text. The link plays in the browser and downloads as .mp3/.wav with &download=1. Free, no key needed for the second rung.",
    cost: () => [],
    needs: 5,
    run: async (args) => {
      const text = str(args.text ?? args.say ?? "", 900).trim();
      if (!text) return { ok: false, forModel: "Error: nothing to read — pass {text}.", summary: "No text" };
      const lang = ["darija", "arabic", "french", "english", "spanish"].includes(str(args.lang, 20))
        ? str(args.lang, 20)
        : "darija";
      const persona = str(args.persona, 20) || "3adi";
      const url = `/api/voice/say?text=${encodeURIComponent(text)}&lang=${lang}&persona=${persona}&engine=keyless`;
      return {
        ok: true,
        forModel: `Voice link (plays in the browser; add &download=1 for the file): ${url}\nThe page it comes from: /voice → "Voices that work". Give the link as it is and say which language it is in. The engine is named in the x-zin-voice-engine header — do not claim it is a studio voice if the plain one answered.`,
        summary: `${lang} · ${persona}`,
        links: [{ label: `▶ ${lang} — ${persona}`, url }],
      };
    },
  },
  {
    name: "today_matches",
    label: "Reading today's fixtures",
    signature: '{"league": "optional id or name, e.g. 700, Premier League, Serie A", "date": "optional YYYY-MM-DD", "id": "optional one match"}',
    description:
      "What football is on today: every fixture in ESPN's public scoreboard — teams, kick-off in Casablanca time, league, live score and minute if it is being played, who is broadcasting it, and the official page of the match. Use it for 'matches today', 'who is playing now', 'I want to watch today's match', 'what time is Liverpool'. It is keyless and free. Zin never streams: give the person the official page and the broadcaster the feed names, and say plainly that a match is watched where its rights say it is watched. The Botola is not in this feed — say so instead of inventing a fixture.",
    cost: () => [],
    needs: 10,
    run: async (args) => {
      const leagueAsked = str(args.league ?? "", 40);
      const date = str(args.date, 20);
      const one = str(args.id, 40);
      const day = await fetchMatchday(date ? { date } : {});
      const rows = day.matches;
      if (one) {
        const match = rows.find((row) => row.id === one);
        if (!match) return { ok: false, forModel: `Error: no match with id ${one} today. Say so; do not invent one.`, summary: "No such match" };
        return {
          ok: true,
          forModel: `${matchLine(match)}\nVenue: ${match.venue || "—"}. Broadcast: ${match.broadcasters.join(", ") || "not named in the feed"}.\nOfficial page: ${match.page}\nIn Zin: /match?id=${match.id}`,
          summary: `${match.home} vs ${match.away}`,
          links: [{ label: `Match: ${match.home} – ${match.away}`, url: `/match?id=${match.id}` }],
        };
      }
      const league = leagueAsked ? filterByLeague(day, leagueAsked) : rows;
      if (!league.length) {
        return {
          ok: false,
          forModel: `No fixture${leagueAsked ? ` in ${leagueAsked}` : ""} in today's free feed for ${day.date}. ${day.note} Say that honestly and give the official competition page for the league they asked about; do not invent a fixture.`,
          summary: "No fixture",
        };
      }
      const lines = league.slice(0, 6).map((match) => `${match.league.short} · ${matchLine(match)}${match.page ? ` — ${match.page}` : ""}`);
      const top = league[0];
      return {
        ok: true,
        forModel: `${league.length} match${league.length === 1 ? "" : "es"} today (${day.date}).\n${lines.join("\n")}\n\n(The list is the public ESPN scoreboard, in Casablanca time. Open the match window for them at /match${top ? `?id=${top.id}` : ""} and tell them to click it; never offer an unofficial stream.)`,
        summary: `${league.length} match${league.length === 1 ? "" : "es"}`,
        links: [{ label: `Match l-yom${top ? `: ${top.home} – ${top.away}` : ""}`, url: top ? `/match?id=${top.id}` : "/match" }],
      };
    },
  },
  {
    name: "recall_runs",
    label: "Looking through past runs",
    signature: '{"question": "what you are trying to remember doing"}',
    description:
      "Searches this account's own past runs — what the person asked, which tools ran and in what order, what the answer was, and whether the owner marked it right or wrong — and returns the closest few. Use it for 'how did we do this last time', 'the same job as before', 'what did we try on this'. It is your own history, not the web. Free.",
    cost: () => [],
    needs: 15,
    run: async (args, context) => {
      const question = str(args.question ?? args.q, 300);
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: run history needs a signed-in account.", summary: "No account" };
      const runs = await recallRuns(userId, question, 4);
      if (!runs.length) return { ok: false, forModel: "Nothing in this account's past runs matches that. Say so plainly instead of inventing a previous attempt.", summary: "No runs" };
      return {
        ok: true,
        forModel: `${formatRuns(runs)}\n\n(That is what actually happened in this account's past runs. Follow what worked; if the owner marked one wrong, do not repeat it.)`,
        summary: `${runs.length} past run${runs.length === 1 ? "" : "s"}`,
      };
    },
  },
  {
    name: "rule",
    label: "Keeping a standing rule",
    signature: '{"action": "propose | confirm | list | retire", "rule": "the rule in one short order", "id": "optional"}',
    description:
      "Standing rules are the corrections that must apply to every later run, not just this one: the language to answer in, words never to use, things never to do (no logo on pictures, never a payment, never call it a penetration test), a house style. You may PROPOSE one when the user corrects you or states a lasting preference, but a proposal is not in force: say it in one line and ask them to confirm. Call action=confirm only after they agree (their 'yes', 'sir', 'khliha', 'keep it'), which puts it in front of every future run. action=list shows them; action=retire turns one off. Free.",
    cost: () => [],
    needs: 15,
    run: async (args, context) => {
      const action = str(args.action).toLowerCase() || "propose";
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: standing rules need a signed-in account.", summary: "No account" };
      const text = str(args.rule ?? args.text, 240);
      if (action === "propose" || action === "add") {
        const result = await proposeRule({ userId, text, source: "agent" });
        if (!result.rule) return { ok: false, forModel: `Error: ${result.reason}`, summary: "Not a rule" };
        const shown = formatRules(await listRules(userId), 12);
        return {
          ok: true,
          forModel: `${ruleReceipt(result.rule, result.existed)} Say this to the user in one line, and ask them to confirm it in a word so it starts applying.${shown ? `\n\n${shown}` : ""}`,
          summary: `Rule proposed · ${result.rule.text.slice(0, 48)}`,
        };
      }
      if (action === "confirm" || action === "approve") {
        const rule = await approveRule(userId, text || str(args.id));
        if (!rule) return { ok: false, forModel: "There is no proposed rule waiting to confirm. Propose it first (action=propose).", summary: "Nothing to confirm" };
        return {
          ok: true,
          forModel: `Confirmed and now applied to every run: “${rule.text}”. Tell the user in one line that it is now a standing rule, and that they can retire it any time.`,
          summary: `Rule kept · ${rule.text.slice(0, 48)}`,
        };
      }
      if (action === "retire" || action === "forget") {
        const rule = await retireRule(userId, text || str(args.id));
        if (!rule) return { ok: false, forModel: "No rule matched that wording.", summary: "No rule" };
        return { ok: true, forModel: `Retired: “${rule.text}”. It will not be applied again unless the user asks.`, summary: `Rule retired · ${rule.text.slice(0, 48)}` };
      }
      const rules = await listRules(userId);
      if (!rules.length) return { ok: true, forModel: "This account has no standing rules yet. Say so, and offer to keep one the next time they correct you.", summary: "No rules" };
      const lines = rules.map((rule) => `- [${rule.status}] ${rule.text} (${rule.id}, ${rule.kind})`);
      return {
        ok: true,
        forModel: `Standing rules of this account:\n${lines.join("\n")}\n\n(active ones are already applied; proposed ones wait for a yes.)`,
        summary: `${rules.filter((rule) => rule.status === "active").length} active · ${rules.filter((rule) => rule.status === "proposed").length} proposed`,
      };
    },
  },
  {
    name: "site_tools",
    label: "Checking the toolbox",
    signature: '{"area": "all | tools | rea | watch | team | create | grow | learn | money"}',
    description:
      "The catalogue of everything Zin itself can do, and which of them you can run yourself: the Linux tools, the RE lab, image and video, films, voice, Instagram, leads, websites, workflows and the browser editors that only the user can press (the video editor, the motion studio, the voice recorder, the workflow builder). Call it when the user asks what the site can do, or when a job belongs to a tool you cannot run and you need to send them to the right page.",
    cost: () => [],
    needs: 2,
    run: async (args) => {
      const area = (str(args.area, 20) || "all").toLowerCase();
      const rows: { area: string; name: string; how: string }[] = [
        { area: "tools", name: "sherlock / domain / crawl / http / media / host / kit", how: "you: linux_tools" },
        { area: "rea", name: "inspect / hash / strings / entropy / hex / headers / archive / dex / js / iocs / pcap on one file", how: "you: reverse_engineering" },
        { area: "rea", name: "reverse engineering of a whole site or app — stack, bundles, endpoints, secrets, exposure", how: "you: reverse_site" },
        { area: "watch", name: "live watch of a place — aircraft overhead, satellites and the next ISS pass, nearby earthquakes, storms, weather (public feeds)", how: "you: earth_watch" },
        { area: "create", name: "footage — real clips from Internet Archive, Wikimedia Commons and NASA, free and keyless (/stock), cut them in /montage", how: "you: stock_footage" },
        { area: "create", name: "remix — a video's structure taken apart: beats, ten hooks, shot list (/remix)", how: "you: youtube (transcript) then write the plan yourself, or send the user to /remix" },
        { area: "tools", name: "understand — a public GitHub repo drawn as a map: imports, symbols, hotspots, cycles, reading order (/understand)", how: "you: understand_repo" },
        { area: "tools", name: "geo — where a photo was taken: EXIF, then what is visible, then OpenStreetMap (/geo)", how: "you: geolocate_photo" },
        { area: "team", name: "checkpoints — every agent run kept with its steps and answer (/runs)", how: "the site records them; tell the user to look at /runs" },
        { area: "team", name: "a team of specialists on one goal — analyst, builder, critic, and designer or legal when asked", how: "you: delegate" },
        { area: "grow", name: "SEO audit — score a page, the fixes, the searches around it (/seo)", how: "you: seo_audit" },
        { area: "learn", name: "path — a goal becomes an ordered path of real links from five free curricula, with hours and a week-by-week split (/learn)", how: "you: learn_path" },
        { area: "team", name: "memory — the material this account taught you (a formation, the shop's rules, its prices) is saved and used in every later run", how: "you: remember · recall" },
        { area: "team", name: "the room — three free models think in parallel behind one face, a fixer reconciles them, then you answer with the tools (Team switch on /code, or delegate)", how: "the user turns Team on in /code; you can also call delegate" },
        { area: "learn", name: "class — a topic becomes a lesson with a teacher, classmates and a quiz (/class)", how: "you: build_class" },
        { area: "learn", name: "study vault — a link or a document becomes notes and a concept-tracked quiz (/study)", how: "you: study_vault" },
        { area: "learn", name: "skills — 28 method briefs (founder, design, build, learn, research) the agent runs on a job (/skills)", how: "you: use_skill" },
        { area: "learn", name: "research — real papers from OpenAlex, Crossref and arXiv, numbered, with DOIs and open-access links", how: "you: find_papers" },
        { area: "learn", name: "academic writer — a literature review, abstract, method, discussion or proposal drafted on those papers, then citation-audited", how: "you: academic_writer" },
        { area: "tools", name: "youtube — info and search work with no key; transcripts and channel/playlist data need the free TranscriptAPI key (Admin → Integrations)", how: "you: youtube" },
        { area: "tools", name: "library — everything this device made (images, videos, voice, decks, films, sites, vaults, drafts) in one list (/library)", how: "you: library" },
        { area: "tools", name: "task plan — a multi-step job saved in the database with todo / doing / done / blocked steps, so it survives the chat", how: "you: task_plan" },
        { area: "learn", name: "proof — fresh checks on a page before anyone says done (/seo, /class)", how: "you: verify" },
        { area: "grow", name: "design review — a page or a screenshot against HIG / Material 3 / WCAG, with measured contrast", how: "you: design_review" },
        { area: "grow", name: "contract review — clauses, missing clauses, the risks with their fix, not legal advice", how: "you: contract_review" },
        { area: "create", name: "images and image-to-video (/studio)", how: "you: generate_image, generate_video" },
        { area: "create", name: "films — 157 styles drawn in code (/films)", how: "you: make_film" },
        { area: "create", name: "voice-overs (/voice)", how: "you: speak (TTS). Recording and transcription: the user, on /voice" },
        { area: "create", name: "video editor — join clips, subtitles (/montage)", how: "the user: /montage runs ffmpeg in their browser; prepare the clips and the subtitle text for them" },
        { area: "create", name: "motion — animated text and code videos (/motion)", how: "the user: /motion renders on their GPU in the browser" },
        { area: "grow", name: "Instagram skills — reels, captions, carousels (/insta)", how: "you: instagram" },
        { area: "grow", name: "leads — businesses, phones, e-mails (/leads)", how: "you: find_businesses, business_contacts" },
        { area: "grow", name: "workflows — chain steps and automate (/flow)", how: "the user: /flow saves flows in their browser; you can still do the same chain yourself with your tools" },
        { area: "all", name: "websites, web apps, dashboards, small games (/chat)", how: "you: build_website" },
        { area: "all", name: "script converter — Darija ⇄ Arabic letters (/voice)", how: "you: convert_script" },
        { area: "money", name: "tokens, plans and top-up (/billing)", how: "the user: /billing — 7,000 bonus tokens, $3 packs, Starter/Pro/Business" },
        { area: "money", name: "AI providers and models (/router)", how: "the user: /router, or hand me a key and I use it" },
      ];
      const shown = area === "all" ? rows : rows.filter((row) => row.area === area);
      const text = (shown.length ? shown : rows).map((row) => `- ${row.name} → ${row.how}`).join("\n");
      return {
        ok: true,
        forModel: `Zin's toolbox:\n${text}\n\nAnything marked "you" you can run right now; anything marked "the user" is a browser editor — say which page and what to paste into it, never claim you ran it.`,
        summary: "Toolbox",
        artifact: { kind: "text", title: "Zin's toolbox", text },
      };
    },
  },
  {
    name: "data_api",
    label: "Giving the page a backend",
    signature: '{"action": "create|list|insert|query|drop|snippet", "name": "leads-form", "slug": "leads-form", "mode": "open|key", "collection": "main", "data": {"field": "value"}}',
    description:
      "The backend a page built with build_website needs: a project with a public REST endpoint, an API key, and JSON records stored in Postgres. `create` makes one and returns its URL, key and a ready fetch snippet; `insert` adds a record; `query` reads them back; `list` shows the account's projects; `drop` removes one; `snippet` re-prints the code to paste into the page. Use it whenever the user asks for a form that keeps its answers, a waiting list, a booking, a small CRM, comments, or anything else the page must remember — instead of telling them to go and set up Supabase.",
    cost: () => [],
    needs: 30,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: Zin Data needs a signed-in account.", summary: "No account" };
      const action = String(args.action ?? "list").toLowerCase();

      if (action === "create") {
        const made = await createProject({ userId, name: String(args.name ?? args.slug ?? ""), slug: typeof args.slug === "string" ? args.slug : undefined, mode: args.mode === "key" ? "key" : "open", note: String(args.note ?? "") });
        if ("error" in made) return { ok: false, forModel: `Error: ${made.error}`, summary: "Not created" };
        const project = made.project;
        const url = endpoints(project.slug);
        return {
          ok: true,
          forModel: `Project created.\nname: ${project.name}\nslug: ${project.slug}\nmode: ${project.mode} (${project.mode === "open" ? "anyone can read, a key is needed to write" : "a key is needed to read and to write"})\nkey: ${project.secret} (show it to the user once; it is needed for writes)\n\\nLIST  ${url.list}?collection=main&limit=50\nPOST  ${url.list}    body: {"collection":"main","data":{...}}   header x-zin-key\nPATCH ${url.item}   body: {"data":{...}}\nDELETE ${url.item}\n\nSnippet for the page:\n${snippet(project)}\n\nPut those fetch calls in the page you build (a form's submit handler, a list that loads on start). Say in plain words what the endpoint is. Do not print the key in a page that is public unless the mode is "open" — with "open", writing still needs the key, so put the key only in code that runs on the user's own machine, or use a server.`,
          summary: `Zin Data · ${project.slug}`,
          artifact: { kind: "text", title: `Backend · ${project.name}`, text: `Endpoint: ${url.list}\nKey: ${project.secret}\nMode: ${project.mode}\n\n${snippet(project)}` },
        };
      }

      if (action === "insert") {
        const projects = await listProjects(userId);
        const project = projects.find((entry) => entry.slug === String(args.slug ?? args.name ?? "")) ?? projects[0];
        if (!project) return { ok: false, forModel: "Error: no project yet — call data_api with action create first.", summary: "No project" };
        const made = await insertRecord({ projectId: project.id, collection: typeof args.collection === "string" ? args.collection : undefined, data: args.data ?? {} });
        if ("error" in made) return { ok: false, forModel: `Error: ${made.error}`, summary: "Not written" };
        return { ok: true, forModel: `Record written to ${project.slug}/${made.record.collection} with id ${made.record.id}.`, summary: `Wrote ${project.slug}` };
      }

      if (action === "query") {
        const projects = await listProjects(userId);
        const project = projects.find((entry) => entry.slug === String(args.slug ?? args.name ?? "")) ?? projects[0];
        if (!project) return { ok: false, forModel: "Error: no project yet.", summary: "No project" };
        const records = await listRecords(project.id, typeof args.collection === "string" ? args.collection : "main", Number(args.limit) || 20);
        return {
          ok: true,
          forModel: `${records.length} record(s) in ${project.slug}/${typeof args.collection === "string" ? args.collection : "main"}:\n${JSON.stringify(records.map((record) => ({ id: record.id, data: record.data })), null, 1).slice(0, 4_000)}`,
          summary: `${records.length} records · ${project.slug}`,
        };
      }

      if (action === "drop") {
        const removed = await dropProject(userId, undefined, String(args.slug ?? args.name ?? ""));
        return removed
          ? { ok: true, forModel: `Project ${args.slug} and its records are gone.`, summary: "Dropped" }
          : { ok: false, forModel: "Error: no project with that slug.", summary: "No such project" };
      }

      if (action === "snippet") {
        const projects = await listProjects(userId);
        const project = projects.find((entry) => entry.slug === String(args.slug ?? args.name ?? "")) ?? projects[0];
        if (!project) return { ok: false, forModel: "Error: no project yet.", summary: "No project" };
        return { ok: true, forModel: `Endpoint ${endpoints(project.slug).list}\n\n${snippet(project)}`, summary: "Snippet ready" };
      }

      const projects = await listProjects(userId);
      return {
        ok: true,
        forModel: projects.length
          ? `The account's data projects:\n${projects.map((project) => `- ${project.slug} (${project.mode}) — ${endpoints(project.slug).list}`).join("\n")}`
          : "No data project yet. Create one with action create when a page needs to remember something.",
        summary: `${projects.length} projects`,
      };
    },
  },
  {
    name: "propose",
    label: "Asking before doing something irreversible",
    signature: '{"kind": "site_publish|tool_create|data_project", "title": "what it is", "detail": {"html": "...", "title": "..."}}',
    description:
      "Puts a change in front of the user for a yes, instead of doing it. Use it for a page that would go live at a public link, a tool that would be saved into the account forever, or a data project that strangers could write to. The item lands on /review with the exact payload, survives a reload, and does nothing at all until the user approves it — a rejected proposal runs nothing. When the change is small and reversible (running code, reading a page, drafting a text) do it directly instead of asking.",
    cost: () => [],
    needs: 20,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: a proposal needs a signed-in account.", summary: "No account" };
      const kind = String(args.kind ?? (args.html ? "site_publish" : "site_publish"));
      const detail = (args.detail ?? (args.html ? { html: String(args.html), title: String(args.title ?? args.name ?? "") } : {})) as Record<string, unknown>;
      const made = await proposeReview({ userId, kind, title: String(args.title ?? args.name ?? ""), detail });
      if ("error" in made) return { ok: false, forModel: `Error: ${made.error}`, summary: "Not proposed" };
      return {
        ok: true,
        forModel: `Waiting for the user's yes on /review (proposal ${made.review.id}). Nothing has happened yet: tell the user exactly what is waiting and that they approve or reject it there. Do not say it is done.`,
        summary: "Waiting for approval",
      };
    },
  },
  {
    name: "api_call",
    label: "Calling a free public API",
    signature: '{"service": "weather | country | currency | worldbank | wikipedia | papers | books | earthquakes | github | crypto | translate | ip | timezone", "params": {"city": "Casablanca"}}',
    description: `Answers from a live public API instead of from memory — free, no key, no account. Services:\n${servicesText()}\nUse it whenever the answer is a fact that changes (weather, a rate, a price, a population figure, a paper, a repo, a tremor) or a definition you should quote rather than recall. Put every value the service needs inside "params". Do not guess its answer from memory when this can tell you.`,
    cost: () => [],
    needs: 15,
    run: async (args, context) => {
      if (context.signal?.aborted) return { ok: false, forModel: "The run was interrupted before this step could start.", summary: "cut off" };
      const service = str(args.service ?? args.api ?? args.name, 40);
      const params = (args.params ?? args.args ?? args) as Record<string, unknown>;
      const flat: Record<string, string> = {};
      for (const [key, value] of Object.entries(params ?? {})) {
        if (key === "service" || key === "api" || key === "name") continue;
        if (value === null || value === undefined) continue;
        flat[key] = String(value).slice(0, 400);
      }
      const result = await callService(service, flat, context.signal);
      if (!result.ok) return { ok: false, forModel: `Error: ${result.error}`, summary: result.error.slice(0, 90) };
      return {
        ok: true,
        forModel: `LIVE from ${result.service} (${result.url})\n${result.text.slice(0, 6_000)}\n\n(That is the real API answer, fetched just now. Use these values in your answer and do not round or invent others. If it does not answer what the user asked, say so instead of filling the gap.)`,
        summary: `${result.service} · ${result.text.split("\n")[0].slice(0, 60)}`,
      };
    },
  },
  {
    name: "arsenal",
    label: "Checking what Zin can do",
    signature: '{"topic": "docker | email | memory | video stems | pentest | http3 | free models …"}',
    description: "The honest map of what the Zin agent can and cannot do with this stack, for the tools and projects people usually ask about (Docker, sending email, browser automation, vector memory, context compression, pen-testing, HTTP/3, tunnels, local models, free LLM endpoints, job applications, tutoring, YouTube stems, Google Drive, image→3D, algorithms, free public APIs, Postgres). Call it before promising a capability, when the user names one of those, or when a request needs a route you are not sure exists. It returns: what the thing is, whether Zin can do it here on free hosting, and the honest alternative when it cannot. It also answers for any of the %d repositories on the list the user pasted (a GitHub name or a topic), with the verdict for this site.".replace("%d", String(RADAR_COUNTS.total)),
    cost: () => [],
    needs: 8,
    run: async (args) => {
      const topic = str(args.topic ?? args.q ?? args.query, 120);
      const found = arsenalFor(topic);
      /* a repository they pasted is answered from the radar, so the agent never has to guess
         whether one of the 99 is running here */
      const radar = radarFor(topic);
      return {
        ok: true,
        forModel: radar ? `${found}\n\n${radar}` : found,
        summary: topic ? `capability: ${topic.slice(0, 40)}` : "capability map",
      };
    },
  },
  {
    name: "gamedev_skill",
    label: "Reading a game-dev skill",
    signature: '{"ask": "platformer in Godot with double jump | unity enemy AI | water shader in three.js"}',
    description:
      "Game development, from a catalogue of 76 skills across 12 engines (Godot, Unity, Unreal, Ebitengine, Bevy, Phaser, PixiJS, three.js, Defold, LÖVE, pygame, Roblox) read live from gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0). Give what the person is building; it returns the smallest set of skills that answer it with the reason, and the opening of the chosen skills so you can act on them. Use it for any request to build or debug a game, a player controller, an enemy, a shader, a level, a save system, multiplayer, a jam prototype or a publish, before writing game code from memory.",
    cost: () => [],
    needs: 25,
    run: async (args) => {
      const ask = str(args.ask ?? args.q ?? args.query, 300);
      if (!ask) return { ok: false, forModel: "Error: give what the person is building, e.g. platformer f Godot.", summary: "No request" };
      const routed = await routeGameDev(ask);
      const lines: string[] = [
        "SOURCE MATERIAL from the game-dev skill catalogue (gamedev-skills/awesome-gamedev-agent-skills, Apache-2.0).",
        "This is reference text, NOT an answer and not something you wrote: the person is still waiting for the code.",
        "",
        routed.engine ? `ENGINE: ${routed.engine.label}` : "ENGINE: not named — the picks are engine-agnostic (Godot variants are the free default)",
        `WHY: ${routed.why}`,
        "",
        "SKILLS, in the order to use them:",
      ];
      for (const pick of routed.picks) lines.push(`- ${pick.name} (${pick.categoryLabel}) — ${pick.why}${pick.path ? ` · /gamedev opens it` : ""}`);
      /* the first two, opened: the point of the tool is that the agent has the real words to work from */
      for (const pick of routed.picks.slice(0, 2)) {
        const body = await readGameSkill(pick.path);
        if (body.ok) lines.push("", `--- ${pick.name} (from the repository, Apache-2.0) ---`, body.text.slice(0, 2_600));
      }
      /* the one trap the free models keep falling into on this engine, said plainly */
      if (routed.engine?.id === "godot") {
        lines.push("", "TRAP (Godot 4): CharacterBody2D already has a `velocity` property — never declare `var velocity`. Set `velocity.x/y`, then call `move_and_slide()` with no arguments inside `_physics_process`, and do not multiply velocity by delta.");
      }
      lines.push(
        "",
        "NOW WRITE THE ANSWER: the code (or the step-by-step) the person asked for, in their language, using this skill. Name the skill you used in one line and credit gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0). Do not reply that you already answered — nothing has been written yet.",
      );
      return { ok: true, forModel: lines.join("\n").slice(0, 9_000), summary: `${routed.picks.length} skills · ${routed.engine?.label ?? "engine-agnostic"}` };
    },
  },
  /* the autonomous code agent for this studio's own repo: find problems, patch on a branch, open a PR — never merges */
  repoDoctorTool,
  {
    name: "memory",
    label: "Long-term agent memory",
    signature: '{"action": "save|search|list|forget", "text": "...", "kind": "semantic|episodic|procedural", "query": "...", "scope": "global", "id": 0}',
    description:
      "Long-term shared memory for the studio's agents, stored in the app's Postgres — full-text search (French/English/Arabic), NOT a vector database. save keeps a durable note the next session can recall: kind=semantic for facts («client X prefers Y»), kind=episodic for events («2026-12-08 the g3zj7 page was flagged»), kind=procedural for how-tos («to publish a site: build, smoke, alias»); optional scope groups memories (default global). search finds memories by words. list shows the newest. forget removes ONE memory by id — use it when the owner says a memory is stale or wrong. Use it when the owner says to remember something for the future, when a durable fact lands mid-task, or to recall what the studio already knows. Never for visitor-profile facts (those live in the visitor memory of /chat), never to invent a memory of something that didn't happen, and never to claim vector search.",
    cost: () => [],
    needs: 0,
    run: async (args) => {
      const action = String(args.action ?? "search").toLowerCase().trim();
      if (action === "save") {
        const saved = await saveAgentMemory({ text: String(args.text ?? ""), kind: typeof args.kind === "string" ? args.kind : undefined, scope: typeof args.scope === "string" ? args.scope : undefined, source: typeof args.source === "string" ? args.source : "agent" });
        if (!saved.ok) return { ok: false, forModel: `Not saved (${saved.reason}).`, summary: "Not saved" };
        return { ok: true, forModel: `Memory saved (id ${saved.id}, kind ${args.kind ?? "semantic"}).`, summary: `memory #${saved.id}` };
      }
      if (action === "search") {
        const rows = await searchAgentMemory(String(args.query ?? ""), { kind: typeof args.kind === "string" ? args.kind : undefined, limit: 8 });
        if (!rows.length) return { ok: true, forModel: "No memory matches — nothing stored about that yet.", summary: "0 memories" };
        const lines = rows.map((r) => `#${r.id} [${r.kind}/${r.scope}] ${r.text}`);
        return { ok: true, forModel: `${rows.length} memor${rows.length > 1 ? "ies" : "y"} found:\n${lines.join("\n")}`, summary: `${rows.length} memories` };
      }
      if (action === "list") {
        const rows = await listAgentMemory({ kind: typeof args.kind === "string" ? args.kind : undefined, limit: 10 });
        if (!rows.length) return { ok: true, forModel: "The shared memory is empty.", summary: "0 memories" };
        const lines = rows.map((r) => `#${r.id} [${r.kind}/${r.scope}] ${r.text}`);
        return { ok: true, forModel: `Newest memories:\n${lines.join("\n")}`, summary: `${rows.length} memories` };
      }
      if (action === "forget") {
        const id = Number(args.id);
        const removed = await forgetAgentMemory(id);
        return removed
          ? { ok: true, forModel: `Memory #${Math.floor(id)} forgotten.`, summary: `forgot #${Math.floor(id)}` }
          : { ok: false, forModel: "No memory with that id (or the database is absent).", summary: "Not forgotten" };
      }
      return { ok: false, forModel: "Unknown action — use save, search, list or forget.", summary: "Bad action" };
    },
  },
  {
    name: "project",
    label: "Multi-step project (resumable)",
    signature: '{"action":"create|show|done|close","title":"...","steps":["étape 1","étape 2"],"note":"...","id":0}',
    description:
      "A long job that cannot fit one reply — split it into ≤8 steps, persist them, deliver ONE step per turn. create {title, steps} plans it (≥2 steps). show prints the project and its current step. done marks the current step DELIVERED — only what you actually delivered — and returns the next step, or closes the project when the last one is done. close pauses/abandons it by id. The owner resumes between steps with « kaml ». One active project at a time; never invent progress, never batch steps into one turn, never mark done what was not delivered.",
    cost: () => [],
    needs: 0,
    run: async (args) => {
      const action = String(args.action ?? "show").toLowerCase().trim();
      if (action === "create") {
        const steps = Array.isArray(args.steps) ? (args.steps as unknown[]).map((x) => String(x)) : [];
        const created = await createAgentProject(String(args.title ?? ""), steps);
        if (!created.ok) return { ok: false, forModel: `Project not created (${created.reason}).`, summary: "Not created" };
        return { ok: true, forModel: `Project created (id ${created.id}, ${steps.filter((x) => x.trim().length >= 3).length} steps). Deliver ONLY step 1 now; the owner resumes with « kaml ».`, summary: `project #${created.id}` };
      }
      if (action === "show") {
        const current = await currentProject();
        if (!current) return { ok: true, forModel: "No active project.", summary: "no project" };
        const prog = currentStep(current);
        const done = current.steps.filter((st) => st.done).length;
        const list = current.steps.map((st, i) => `${st.done ? "✓" : "·"} ${i + 1}. ${st.label}`).join("\n");
        return { ok: true, forModel: `Project « ${current.title} » — ${done}/${current.steps.length} steps done${prog ? ` — current step ${prog.index + 1}: ${prog.step.label}` : " — complete"}\n${list}`, summary: `project ${done}/${current.steps.length}` };
      }
      if (action === "done") {
        const current = await currentProject();
        if (!current) return { ok: false, forModel: "No active project.", summary: "no project" };
        const updated = await markStepDone(current.id, typeof args.note === "string" ? args.note : "livrée (agent)");
        if (!updated) return { ok: false, forModel: "Could not mark the step done (DB).", summary: "Not done" };
        const prog = currentStep(updated);
        const done = updated.steps.filter((st) => st.done).length;
        return { ok: true, forModel: prog ? `Step ${done}/${updated.steps.length} marked done. NEXT step ${prog.index + 1}: ${prog.step.label} — deliver only this one.` : `Project « ${updated.title} » complete (${done}/${updated.steps.length}).`, summary: prog ? `step ${done}/${updated.steps.length}` : "project done" };
      }
      if (action === "close") {
        const id = Number(args.id);
        const current = Number.isFinite(id) && id > 0 ? { id } : await currentProject();
        if (!current) return { ok: false, forModel: "No project to close.", summary: "no project" };
        const closed = await closeAgentProject(current.id);
        return closed ? { ok: true, forModel: `Project #${current.id} closed (paused).`, summary: "paused" } : { ok: false, forModel: "Could not close it (DB).", summary: "Not closed" };
      }
      return { ok: false, forModel: "Unknown action — use create, show, done or close.", summary: "Bad action" };
    },
  },
];

export function getTool(name: string): Tool | undefined {
  return TOOLS.find((tool) => tool.name === name);
}
