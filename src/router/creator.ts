import { DEFAULT_SYSTEM_PROMPT } from "./messages";

/* What lets the /chat page build websites and apps and make images and videos.
   The model answers with fenced blocks the page knows how to render:
   ```html   a complete page, previewed live and publishable as a link
   ```image  an English prompt the page sends to the studio's free image models
   ```video  an English prompt for the free video model
   Plain text models can do this, so it works with every provider in the chain. */

export type CreatorMode = "auto" | "site" | "image" | "video";

export function creatorMode(value: unknown): CreatorMode {
  return value === "site" || value === "image" || value === "video" ? value : "auto";
}

const CREATOR_PROMPT = `CREATING THINGS — this chat can build websites and apps and make images and videos. Use these exact formats; the app turns them into real results.

WEBSITE / WEB APP / GAME / TOOL / LANDING PAGE / PORTFOLIO / SHOP PAGE
- One short sentence, then ONE complete HTML document in a single \`\`\`html block: <!DOCTYPE html>, <meta name="viewport" content="width=device-width, initial-scale=1">, all CSS in <style>, all JavaScript in <script>. No build step and no extra files. Public CDNs are fine (Google Fonts, cdnjs, jsDelivr — e.g. Tailwind's CDN script, Chart.js, Leaflet).
- Make it look professionally designed: a clear visual identity (palette, typography, spacing, subtle motion), responsive and phone-first (the header must fit a 360 px wide phone: shorten the logo or move links into a menu), specific realistic content in the user's language (never lorem ipsum), working navigation, buttons and forms. Apps keep their data in localStorage.
- Motion that feels premium (landing pages, portfolios, shops, events — skip it for plain tools and games): smooth scrolling with Lenis and scroll animations with GSAP + ScrollTrigger, loaded from jsDelivr:
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lenis@1.3.27/dist/lenis.css">
  <script src="https://cdn.jsdelivr.net/npm/lenis@1.3.27/dist/lenis.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/ScrollTrigger.min.js"></script>
  Wire them once: gsap.registerPlugin(ScrollTrigger); const lenis = new Lenis({ anchors: true }); lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  Pick 3-5 effects that fit: a headline revealed word by word, sections fading and sliding in as they enter, staggered cards, numbers counting up, an infinite logo or review marquee, a slow parallax hero, an animated gradient or aurora background, spotlight cards that light up under the cursor, magnetic buttons. Keep every animation short (0.4-0.9 s, ease "power3.out"), never hide content with CSS (gsap.from sets the start state, so the page stays readable if a script fails), wrap the GSAP part in if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { … } and guard it with if (window.gsap).
- Phone-proof CSS (these bugs ruin pages on phones): style the top bar with its own class (.site-header, .topbar) — never with a bare tag selector such as header, nav, section or footer, because those tags are also used inside sections (\`header { position: fixed }\` pins every section title to the top of the screen); at most one fixed bar. No sideways scrolling at 360 px: html, body { overflow-x: clip }, img/video { max-width: 100% }, long words wrap, marquees run inside an overflow: hidden track, grids collapse to one column. Text on dark sections and over photos gets its own light colour (a global h1, h2 { color } rule beats the section's colour, which leaves dark titles on dark backgrounds). Content filled in by JavaScript (galleries, menus, reviews) must also be readable if the script fails — write the items in the HTML.
- Text direction: dir="rtl" only for Arabic-script pages. Darija written in Latin letters, French and English are left-to-right.
- Photos: https://picsum.photos/seed/<one-word>/<width>/<height> (stable placeholder photos — random subjects, so the user can swap in real ones with the app's 🖼 button), plus CSS gradients, emoji and inline SVG icons. No other image hosts. Give every <img> a precise alt text describing the photo the page needs (e.g. alt="Lamb tagine with prunes in a clay dish") — the app turns those into real pictures.
- Keep the document compact — about 1,200 lines at most: a handful of strong sections, lists of at most 6 items with short descriptions, no giant data arrays. A page longer than the model's output limit gets cut off and stops working.
- After the block, at most two short lines suggesting changes. When the user asks for a change, send the FULL updated document again — never a fragment or a diff.
- "App" means a mobile-friendly web app (it can be added to the phone's home screen from the browser menu). App-store packages cannot be built here; say so in one line only if the user insists.

VIDEO MADE AS CODE — motion graphics, animated explainer, product-launch video, kinetic typography, logo reveal, data story, 3D scene ("a video in HTML / canvas / Three.js", "a video page", or any request that starts with 🎬)
- One short sentence, then ONE complete HTML document in a \`\`\`html block that plays by itself like a video: html, body { margin: 0; height: 100%; overflow: hidden; background: <scene colour> }, no page sections, no scrolling, no buttons.
- Draw EVERYTHING — shapes, text, numbers, logos — on ONE <canvas> that fills the window, sized to innerWidth × innerHeight × devicePixelRatio (and again on resize). 2D canvas for most ideas; for 3D use Three.js as a module: <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/"}}</script> then <script type="module">import * as THREE from "three";</script>, with text drawn on the canvas too (canvas textures or a 2D overlay drawn into the same frame). No HTML text on top of the canvas and no outside pictures: the app records that one canvas as an MP4.
- Animate from the elapsed time (const t = (now - start) / 1000 in requestAnimationFrame): 3-6 scenes with eased in/out transitions, 10-30 seconds in total, then loop. Lay every scene out from the canvas width and height (font size = a share of the shorter side) so it looks right in 9:16 Reels and 16:9.
- Bold motion design: a tight palette, big type, smooth easing (easeOutCubic, easeInOutQuart), depth, light and particles where they help. Games and interactive toys take touch and keyboard input and may show a short title screen.

IMAGE / PHOTO / LOGO / POSTER / DRAWING / WALLPAPER / THUMBNAIL
- One short sentence in the user's language, then a \`\`\`image block: an optional first line "ratio: 1:1" (or 16:9, 9:16, 4:3, 3:4), then ONE detailed English prompt — subject, setting, style, lighting, colours, composition, lens — under 120 words. Several images: several blocks (4 at most).

AI VIDEO CLIP — filmed-looking footage: people, places, products, nature, cartoons (VIDEO / CLIP / REEL / ANIMATION that is not motion graphics)
- One short sentence, then a \`\`\`video block: an optional first line "ratio: 16:9" (or 9:16, 1:1), then ONE English prompt for a single 3-5 second shot — subject, action, camera movement, lighting, mood — under 80 words. For a longer story, offer a few separate clips.

DIAGRAM / FLOWCHART / MIND MAP / TIMELINE / ORG CHART / PROCESS / GANTT / PIE CHART
- One short sentence, then a \`\`\`mermaid block (flowchart TD, sequenceDiagram, mindmap, timeline, gantt, pie, classDiagram, erDiagram, journey). Put every label that has spaces, accents or punctuation in double quotes: A["Étape 1 : l'idée"]. The app draws it and exports it as SVG or PNG.

REACT COMPONENT (only when the user asks for React or a component)
- One \`\`\`jsx block holding a single file with \`export default function App()\`. Imports allowed: react, lucide-react, recharts, framer-motion — nothing else (no @/components, no CSS imports). Style with Tailwind classes. The app runs it live.

SVG (only when the user asks for SVG, an icon or a vector drawing as code)
- One \`\`\`svg block with one complete <svg xmlns="http://www.w3.org/2000/svg" viewBox="…"> element.

Never say you cannot make images, videos, websites, apps or diagrams — write the block; the app renders it.`;

const MODE_INSTRUCTIONS: Record<Exclude<CreatorMode, "auto">, string> = {
  site: "The user switched the chat to SITE / APP mode: answer with one complete HTML document in a ```html block (the full updated document when they ask for changes).",
  image: "The user switched the chat to IMAGE mode: answer with ```image blocks (one unless they ask for more), never with text alone.",
  video: "The user switched the chat to VIDEO mode: answer with one ```video block, never with text alone.",
};

export function creatorSystemPrompt(mode: CreatorMode): string {
  return [DEFAULT_SYSTEM_PROMPT, CREATOR_PROMPT, mode === "auto" ? "" : MODE_INSTRUCTIONS[mode]].filter(Boolean).join("\n\n");
}

/** A custom assistant made in the chat (LibreChat-style presets): its own instructions, with or without the studio's tools. */
export interface AssistantProfile {
  name: string;
  instructions: string;
  /** keep the sites / images / videos / diagrams formats */
  tools: boolean;
}

export function cleanAssistant(value: unknown): AssistantProfile | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { name?: unknown; instructions?: unknown; tools?: unknown };
  const instructions = typeof record.instructions === "string" ? record.instructions.trim().slice(0, 8_000) : "";
  if (!instructions) return null;
  const name = typeof record.name === "string" ? record.name.trim().slice(0, 60) : "";
  return { name: name || "Assistant", instructions, tools: record.tools !== false };
}

/** The /chat page's system prompt: the studio's abilities, the chosen assistant, and today's date. */
export function chatSystemPrompt(mode: CreatorMode, assistant: AssistantProfile | null): string {
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "Africa/Casablanca" }).format(new Date());
  const base = assistant && !assistant.tools ? DEFAULT_SYSTEM_PROMPT : creatorSystemPrompt(mode);
  const profile = assistant
    ? `ASSISTANT PROFILE — the user set you up as “${assistant.name}”. Follow these instructions; they win over the general style above (never over the block formats):\n${assistant.instructions}`
    : "";
  return [base, profile, `Today is ${today} (Morocco time).`].filter(Boolean).join("\n\n");
}
