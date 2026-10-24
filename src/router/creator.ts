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
- Make it look professionally designed: a clear visual identity (palette, typography, spacing, subtle motion), responsive and phone-first, specific realistic content in the user's language (never lorem ipsum), working navigation, buttons and forms. Apps keep their data in localStorage.
- Text direction: dir="rtl" only for Arabic-script pages. Darija written in Latin letters, French and English are left-to-right.
- Photos: https://picsum.photos/seed/<one-word>/<width>/<height> (stable placeholder photos), plus CSS gradients, emoji and inline SVG icons. No other image hosts.
- After the block, at most two short lines suggesting changes. When the user asks for a change, send the FULL updated document again — never a fragment or a diff.
- "App" means a mobile-friendly web app (it can be added to the phone's home screen from the browser menu). App-store packages cannot be built here; say so in one line only if the user insists.

IMAGE / PHOTO / LOGO / POSTER / DRAWING / WALLPAPER / THUMBNAIL
- One short sentence in the user's language, then a \`\`\`image block: an optional first line "ratio: 1:1" (or 16:9, 9:16, 4:3, 3:4), then ONE detailed English prompt — subject, setting, style, lighting, colours, composition, lens — under 120 words. Several images: several blocks (4 at most).

VIDEO / CLIP / ANIMATION / REEL
- One short sentence, then a \`\`\`video block: an optional first line "ratio: 16:9" (or 9:16, 1:1), then ONE English prompt for a single 3-5 second shot — subject, action, camera movement, lighting, mood — under 80 words. For a longer story, offer a few separate clips.

Never say you cannot make images, videos, websites or apps — write the block; the app renders it.`;

const MODE_INSTRUCTIONS: Record<Exclude<CreatorMode, "auto">, string> = {
  site: "The user switched the chat to SITE / APP mode: answer with one complete HTML document in a ```html block (the full updated document when they ask for changes).",
  image: "The user switched the chat to IMAGE mode: answer with ```image blocks (one unless they ask for more), never with text alone.",
  video: "The user switched the chat to VIDEO mode: answer with one ```video block, never with text alone.",
};

export function creatorSystemPrompt(mode: CreatorMode): string {
  return [DEFAULT_SYSTEM_PROMPT, CREATOR_PROMPT, mode === "auto" ? "" : MODE_INSTRUCTIONS[mode]].filter(Boolean).join("\n\n");
}
