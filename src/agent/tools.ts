import type { Feature } from "@/billing/catalog";
import { freeDimensions, freeHdDimensions, freeWanDimensions } from "@/generation/catalog/free";
import { generateHdImageNow } from "@/generation/free/hf-image";
import { generateLtx2VideoNow, soundAspect } from "@/generation/free/hf-sound";
import { generateWanVideoNow } from "@/generation/free/hf-wan";
import { generateFreeImageNow } from "@/generation/free/pollinations";
import { storeFreeMedia } from "@/generation/free/results";
import { FILM_FORMATS, filmBrief, libraryStyleText, type FilmFormat, type LibraryStyle } from "@/films/films";
import { cleanVoice, instaSystemPrompt } from "@/insta/prompt";
import { getSkill } from "@/insta/skills";
import { siteContacts } from "@/leads/enrich";
import { searchGoogleMaps, searchOpenStreetMap, type Place } from "@/leads/maps";
import { chatSystemPrompt } from "@/router/creator";
import { routeChatComplete, type ChatMessage } from "@/router/engine";
import { gatherWeb } from "@/router/web";
import { runReaCommand } from "@/rea/tools";
import { reverseTarget } from "@/agent/reverse";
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
import { dropTool, listDynamic, makeTool } from "@/agent/dynamic";
import { createProject, dropProject, endpoints, insertRecord, listProjects, listRecords, snippet } from "@/data/store";
import { readSession, writeSession } from "@/sandbox/session";
import { propose as proposeReview } from "@/review/store";
import { phasesText, reasonDeep } from "@/agent/reason";
import { auditText, buildReport } from "@/security/report";
import { getSkill as getMethodSkill, SKILL_IDS } from "@/skills/library";
import { buildVault } from "@/study/vault";
import { earthWatch } from "@/live/earth";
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
import { buildPath as buildLearnPath, pathText as learnPathText } from "@/learn/plan";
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
};

export type ToolResult = { ok: boolean; forModel: string; summary: string; artifact?: Artifact };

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
      let url: string;
      if (args.hd === true) {
        const image = await generateHdImageNow({ prompt, enhance: false, ...freeHdDimensions(ratio) });
        url = await storeFreeMedia(`${name}.${image.ext}`, image.bytes, image.contentType, prompt);
      } else {
        url = await storeFreeMedia(`${name}.jpg`, await generateFreeImageNow({ prompt, enhance: false, ...freeDimensions(ratio) }), "image/jpeg", prompt);
      }
      return { ok: true, forModel: `Image created and shown to the user: ${url}`, summary: ratio, artifact: { kind: "image", url, prompt } };
    },
  },
  {
    name: "generate_video",
    label: "Creating a video",
    signature: '{"prompt": "English prompt with the motion", "ratio": "16:9|9:16|1:1", "sound": false}',
    description: "Makes a 3–4 second video clip (Wan 2.2; sound=true makes it with a soundtrack using LTX-2). Takes 1–2 minutes. Use only when the user wants a video.",
    cost: (args) => [{ feature: args.sound === true ? "video_sound" : "video" }],
    needs: 150,
    run: async (args) => {
      const prompt = str(args.prompt, 1500);
      if (!prompt) return { ok: false, forModel: "Error: empty prompt.", summary: "No prompt" };
      const ratio = VIDEO_RATIOS.includes(str(args.ratio)) ? str(args.ratio) : "16:9";
      const bytes = args.sound === true
        ? await generateLtx2VideoNow({ prompt, enhance: false, duration: 4, aspectRatio: soundAspect(ratio) })
        : await generateWanVideoNow({ prompt, enhance: false, duration: 3, ...freeWanDimensions(ratio) });
      const url = await storeFreeMedia(`${newName("v")}.mp4`, bytes, "video/mp4", prompt);
      return { ok: true, forModel: `Video created and shown to the user: ${url}`, summary: ratio, artifact: { kind: "video", url, prompt } };
    },
  },
  {
    name: "build_website",
    label: "Building a website",
    signature: '{"brief": "what to build: purpose, sections, style, content, language"}',
    description: "Builds anything that runs in a browser, as one HTML/CSS/JS file with a live preview and a Publish button: a business site, a landing page, a portfolio, a shop, a dashboard, a calculator, a booking form, a small game, an internal tool. If the user attached a screenshot, the builder sees it and follows that design. Write a full brief: purpose, every section, real texts in the user's language, colours, and how each button should behave. Never answer \"I cannot build apps\" — this builds them.",
    cost: () => [{ feature: "site" }],
    needs: 120,
    run: async (args, context) => {
      const brief = str(args.brief, 6000);
      if (!brief) return { ok: false, forModel: "Error: empty brief.", summary: "No brief" };
      const messages: ChatMessage[] = [
        { role: "system", content: chatSystemPrompt("site", null) },
        { role: "user", content: brief, ...(context.images.length ? { images: context.images.slice(0, 4) } : {}) },
      ];
      const answer = await routeChatComplete("auto", messages, { signal: context.signal });
      const match = /```html[^\n]*\n([\s\S]*?)(?:```|$)/i.exec(answer.content);
      const html = match?.[1]?.trim() ?? "";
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
    signature: '{"cmd": "sherlock nadihot | domain example.com | crawl https://site.com | http https://site.com | media <video url> | host example.com | kit comfyui"}',
    description:
      "Linux Tools, free and keyless: sherlock <username> (where a handle exists), domain <domain> (DNS, certificate-log subdomains, mail, web, robots, archive), crawl <url> (links, images, contacts of one page), http <url> (redirects, headers, cookies, security audit, certificate), media <url> (title, author, duration, thumbnail of a video link), host <host> (DNS and web ports), kit <name> (install notes for ComfyUI, LocalAI, Metasploit, nmap and 10 more). Only public, passive checks — never scan a network the user does not own.",
    cost: () => [],
    needs: 40,
    run: async (args) => {
      const cmd = str(args.cmd, 300);
      if (!cmd) return { ok: false, forModel: "Error: give a command, e.g. domain example.com", summary: "No command" };
      const run = await runShell(cmd);
      if (run.needsClient) return { ok: false, forModel: "That tool runs in the browser (the /tools page). Ask the user to open /tools and press Run.", summary: "Browser tool" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      "Writes a NEW tool for this account and keeps it only if it passes its own test. The code is JavaScript, runs in the same locked sandbox as run_code, receives the call arguments as `args`, and must return a value (or print it). Give a realistic `sample`, because the tool is run with it immediately — a tool that fails that test is not saved, and you get the error back to fix. Use it when the job needs the same computation more than once (a parser, a formatter, a checker, a calculator for this user's prices), or when no built-in tool fits. The tool then appears in this account's tool list and can be called by name in the next step and in future runs.",
    cost: () => [{ feature: "chat" }],
    needs: 25,
    run: async (args, context) => {
      const userId = context.userId;
      if (!userId) return { ok: false, forModel: "Error: a saved tool needs a signed-in account.", summary: "No account" };
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      return {
        ok: true,
        forModel: `Tool “${made.tool.name}” was created and passed its test.\n\n${made.test}\n\n(It is saved for this account. Call it by name in your next step with the real arguments — the result of that call is what you answer from.)`,
        summary: `${made.tool.name} created · test passed`,
      };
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
    signature: '{"topic": "what the class teaches", "level": "beginner | intermediate | advanced", "minutes": 20, "language": "darija | en | fr | ar"}',
    description: `Builds a whole lesson the user can watch and keep: ${CLASS_LEVELS.join("/")}, 10–45 minutes, in ${CLASS_LANGS.map((entry) => entry.id).join("/")} — slides with a teacher's narration for each, the questions AI classmates ask with the teacher's answers, a quiz that explains every answer, homework, and one offline HTML deck (arrow keys, read aloud) shown with a preview and a Publish button. Use it when the user wants to learn or teach a subject, asks for a course, a lesson, a training or an explanation built for beginners.`,
    cost: () => [{ feature: "chat" }],
    needs: 95,
    run: async (args, context) => {
      const topic = str(args.topic ?? args.subject ?? args.title, 600);
      if (!topic) return { ok: false, forModel: "Error: say what the class is about.", summary: "No topic" };
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
      const lesson = await buildLesson({
        topic,
        level: str(args.level, 20),
        minutes: Number(args.minutes),
        language: str(args.language, 10),
        signal: context.signal,
      });
      if (!lesson.ok) return { ok: false, forModel: `Error: ${lesson.error}`, summary: "No class" };
      return {
        ok: true,
        forModel: `Class "${lesson.title}" built: ${lesson.slides.length} slides, ${lesson.quiz.length} quiz questions, ${lesson.questions.length} classmates, in ${lesson.ms / 1000}s. It is shown to the user with a preview, a Play button and a download. Do not paste the deck. Tell them what the class covers and that they can download it.`,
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
    name: "use_skill",
    label: "Working from a skill",
    signature: '{"skill": "the skill id", "task": "the actual job, with the user\'s facts and numbers"}',
    description: `Runs one of Zin's method briefs on the user's job and returns the finished deliverable. Available skills: ${SKILL_IDS}. Founder skills (pitch-deck, fundraising-email, cold-outreach, sales-script, pricing, mvp-scoping, prd-writing, job-description, launch-plan, seo-basics, startup-context), design rules (web-wcag, ios-hig, android-m3, dashboard-design, landing-page), build discipline (plan-first, systematic-debug, verify-before-done, code-review, security-review) and learning (study-vault, quiz-master). Call it instead of improvising whenever the job matches one of those names.`,
    cost: () => [{ feature: "chat" }],
    needs: 60,
    run: async (args, context) => {
      const skill = getMethodSkill(str(args.skill ?? args.name, 60).toLowerCase());
      if (!skill) {
        return {
          ok: false,
          forModel: `Error: unknown skill. Use one of: ${SKILL_IDS}.`,
          summary: "Unknown skill",
        };
      }
      const task = str(args.task ?? args.brief ?? args.goal ?? args.text, 4000);
      if (task.length < 8) return { ok: false, forModel: `Error: give the job to run the "${skill.id}" skill on.`, summary: "No task" };
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
      const answer = await routeChatComplete(
        "auto",
        [
          {
            role: "system",
            content:
              `You are working from the "${skill.name}" skill. Follow it exactly.\n\n${skill.brief}\n\n` +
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
        forModel: `${body}\n\n(That is the "${skill.name}" deliverable, written by ${answer.model}. Give it to the user as it is, or take what they need from it — do not re-summarise it into nothing.)`,
        summary: `${skill.name} done`,
        artifact: { kind: "text", title: `${skill.name} · ${task.slice(0, 60)}`, text: body.slice(0, 20_000) },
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
    name: "design_review",
    label: "Reviewing the design",
    signature: '{"url": "the page", "platform": "web | ios | android", "context": "who it is for and what it must do"}',
    description:
      "Reviews a screen against real design rules and gives the fixes: contrast measured on the page's own colours (WCAG AA 4.5:1), a killed focus ring, text under 12 px, tap targets, reduced-motion, heading order, alt text, language and viewport — then a designer's judgement on hierarchy, controls and copy. If the user attached a screenshot, Zin LOOKS at it (layout, spacing, alignment, type, labels); without one it reviews the page's structure and says the look was not seen. Give the URL, or use the attached picture with platform ios or android for an app screen.",
    cost: () => [{ feature: "chat" }],
    needs: 50,
    run: async (args, context) => {
      const url = str(args.url ?? args.site ?? args.link, 400);
      const platform = str(args.platform, 12).toLowerCase();
      const image = context.images[0] ?? "";
      if (!url && !image) return { ok: false, forModel: "Error: give the page URL, or ask the user to attach the screenshot to their message.", summary: "No screen" };
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };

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
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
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
      "Builds a real learning path for a goal out of five free curricula read live from their repositories: roadmap.sh (the field as a map), the awesome index (the curated lists), Build your own X (from-scratch projects), the System Design Primer (scaling and interviews) and the OpenAI Cookbook (runnable recipes with models), plus four steps here. Every step is an existing page with a real link, ordered see-the-map → read → build → scale → apply → prove, with hours, a week-by-week split at the user's own minutes a day, and the words that pulled each step in. Free and keyless. Use it for 'I want to become a backend developer', 'how do I learn system design', 'teach me X properly', 'what should I study first' — then give the path in the user's language, stage by stage, and send them to /learn.",
    cost: () => [],
    needs: 25,
    run: async (args, context) => {
      const goal = str(args.goal ?? args.topic ?? args.what, 300);
      if (!goal.trim()) return { ok: false, forModel: "Error: ask what they want to get good at, then call this with that goal.", summary: "No goal" };
      if (context.signal?.aborted) return { ok: false, forModel: "Stopped.", summary: "Stopped" };
      const level = (["beginner", "intermediate", "advanced"] as const).find((entry) => entry === str(args.level, 20)) ?? "beginner";
      const path = await buildLearnPath({ goal, level, minutesPerDay: Number(args.minutesPerDay) || 60 });
      const text = learnPathText(path);
      return {
        ok: true,
        forModel: `${text}\n\n(A real path: about ${Math.round(path.totalHours)} hours, ${path.days} study days at ${path.minutesPerDay} minutes a day, ${path.weeks} weeks, from ${path.sources.filter((source) => source.ok).length}/5 live sources. Give it stage by stage in the user's language with the links, say roughly how long it takes, and point them at /learn to tick it off and keep it. Do not add courses that are not in this list.)`,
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
];

export function getTool(name: string): Tool | undefined {
  return TOOLS.find((tool) => tool.name === name);
}
