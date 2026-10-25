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
import { runTeam } from "@/agent/team";
import { earthWatch } from "@/live/earth";
import { runShell } from "@/tools/run";
import type { Line } from "@/tools/types";
import { convertText, CONVERSIONS, type Conversion } from "@/voice/convert";
import { speakGemini } from "@/voice/tts-gemini";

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
        url = await storeFreeMedia(`${name}.${image.ext}`, image.bytes, image.contentType);
      } else {
        url = await storeFreeMedia(`${name}.jpg`, await generateFreeImageNow({ prompt, enhance: false, ...freeDimensions(ratio) }), "image/jpeg");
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
      const url = await storeFreeMedia(`${newName("v")}.mp4`, bytes, "video/mp4");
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
      const url = await storeFreeMedia(`free_a_${crypto.randomUUID()}.wav`, audio, "audio/wav");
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
    signature: '{"task": "the goal in one paragraph", "cells": "analyst,builder,critic  — optional, any of the three"}',
    description:
      "Put a whole team of specialists on one goal at the same time (the serverless slice of Paperclip): an analyst (facts, numbers, risks), a builder (the actual steps, texts, code or plan) and a critic (what breaks, the hidden cost, the one change that matters most). You get their notes back and write the final answer yourself. Use it for a decision or a plan that has several sides — pricing something, launching a product or a shop, choosing a host or a stack, a marketing plan, a business idea, a hard trade-off — not for a one-line question or a single fact.",
    cost: (args) => {
      const asked = str(args.cells, 40).toLowerCase();
      const count = asked ? Math.min(3, Math.max(1, asked.split(/[,\s]+/).filter(Boolean).length)) : 3;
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
    name: "site_tools",
    label: "Checking the toolbox",
    signature: '{"area": "all | tools | rea | watch | team | create | grow | money"}',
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
        { area: "team", name: "a team of specialists on one goal — analyst, builder, critic side by side", how: "you: delegate" },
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
];

export function getTool(name: string): Tool | undefined {
  return TOOLS.find((tool) => tool.name === name);
}
