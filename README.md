# OpenHiggsfield AI — Open-Source Alternative to Higgsfield AI

> **The free, open-source alternative to Higgsfield AI.** Generate images and
> videos with free models from one prompt bar — no closed ecosystem, no studio
> subscription, no paid key.

## 🌐 Try it Online — No Install Required

**Hosted version:** [openhiggsfield.ai](https://openhiggsfield.ai)

Image and Video in one studio, in the browser — no Node.js, no setup, no key:
every model left in this fork is free.

---

**Why OpenHiggsfield AI instead of Higgsfield AI?**

- **Free & open-source** — no studio subscription, no vendor lock-in
- **Self-hosted** — clone it, run it, change it
- **Free models only** — Pollinations and FLUX for images; Wan 2.2, LTX and LTX-2 with sound for video
- **AI chat, voice, montage, Insta, motion, leads and workflows** — all on free providers

---

Next.js 16 App Router on Vercel · React 19 · plain CSS · Zustand · pnpm

---

## Features

### Generate

- **One composer for Image and Video.** A single prompt bar drives both; the
  model you pick decides image or video. `⌘/Ctrl + Enter` submits.
- **38 models in the catalog** — 8 image, 30 video: Soul 2, Soul Cinema, Seedance
  2.5 (Edit / Extend), Seedance 2.0 (Fast / Mini), Kling 3 (Turbo / Std / Pro / 4K / Motion), Wan, Flux,
  Ideogram, Recraft, LTX, MiniMax, PixVerse, Grok, Qwen and more. Searchable
  picker.
- **Per-model settings.** Aspect ratio, resolution, duration, output format,
  audio, batch size, prompt enhancement — each model declares its own allow-list
  and the studio renders exactly that. No parallel hardcoded list.
- **Media inputs by role.** Start frame, end frame, references, video and audio,
  each with the per-role cap the model declares. Files upload to Vercel Blob and
  become public URLs the generate request can carry.
- **Asset picker.** Attach from your uploads library or from any finished run in
  history — two tabs over one library, filtered to the role's kind.
- **Batch.** Up to 4 results per press. Models with a native count setting use it;
  the rest are submitted once per result, each clearing its own tile.
- **Live run lifecycle.** Skeletons open in the grid on submit, the request is
  polled every 4s until a terminal status (10-minute deadline), and each finished
  result blooms into place on its own clock.

### Gallery

- **Four scopes** — Image, Video, Assets (every finished run) and Favorites —
  as an arrow-key-navigable tab rail.
- **Masonry grid** of real runs at their true aspect ratio, newest first, with a
  gradient placeholder while media loads.
- **Per-tile actions**: reuse, favorite, delete, select.
- **Reuse restores model, settings and prompt**, so the same run can be
  re-rendered, not just re-typed.
- **Viewer.** Full-size media with prompt (copy in one click), model, resolved
  settings, timestamp, download, favorite and Recreate.
- **Selection mode.** Click a tile's checkbox to enter; shift-click extends a
  range. Bulk download (sequential, with progress and a report of any files the
  CDN refused), bulk favorite/unfavorite, bulk delete. `Esc` exits.
- **Undo.** Deletion is reversible for 6 seconds via a bar with a draining
  hairline, in the strip the composer already reserves.
- **Empty states** that hand you a starter prompt instead of a blank grid.

### State and errors

- **History persists** in IndexedDB in this browser (60 records). Favorites are
  a deliberate keep and never age out of the cap. Result URLs belong to the
  generation platform, so old history can outlive its CDN lifetime and show gaps.
- **Failed, NSFW and canceled runs** are recorded as failed tiles carrying the
  reason and a retry that restores the prompt and model.
- **Free GPU left today.** The topbar's ⚡ pill shows the free Hugging Face GPU
  runs left and when they come back; its lamp states whether a run is in flight.

---

## Architecture

Each generate is one object: `{ model, prompt, media, settings }`.

- **The UI builds that object** and hands it to a server action. The action
  resolves it against the catalog and maps it to the generation API's own
  fields (`image_urls`, `aspect_ratio`, …).
- **Server actions are the only caller.** The browser never talks to the
  generation API. Submit is `POST /{model}`; status is
  `GET /requests/{id}/status`. Auth is `Authorization: Key <api_key>`.
- **The catalog is the source of truth** (`src/generation/catalog/`). A new entry
  appears in the picker, brings its own settings rail and media roles, and needs
  no studio changes.
- **Five small Zustand stores** — shared image/video prompt, shared image/video
  media, `settings[modelId]`, and a tiny `active` store. No store per model.
- **Uploads** go client-direct to Vercel Blob through `/api/blob`, which issues
  scoped tokens. `blob:` URLs are preview-only.

---

## Getting started

```bash
pnpm install
pnpm dev            # http://localhost:3000
```

Every model left in the studio is free — the paid platform models (Soul, Seedance, Kling, Wan 3,
FLUX 2 Pro, Ideogram, Recraft…) were removed, together with the platform-key button. The top bar
shows instead how much of the day's free Hugging Face GPU is left (`/api/gpu-quota`).

### Environment

```bash
HF_API_BASE_URL=                      # generation API origin, server only
OPEN_HIGGSFIELD_READ_WRITE_TOKEN=     # Vercel Blob read-write token
```

### Free models (no platform key)

| Model | Runs on | Limits |
| --- | --- | --- |
| Free Image · Pollinations | keyless `image.pollinations.ai` | ~1 image / 45 s per server IP, watermark |
| Free Image HD · FLUX (Hugging Face) | FLUX.1 [schnell] ZeroGPU Space | a few seconds of the daily free GPU time per image |
| Free Video · LTX (Hugging Face) | LTX-Video distilled ZeroGPU Space | ~10 short clips a day on a free HF account |
| Free Video · Wan 2.2 (Hugging Face) | [Wan 2.2](https://github.com/Wan-Video/Wan2.2) 14B image-to-video (Lightning, FP8) ZeroGPU Space | ~30 s of the daily GPU time per 3 s clip |
| Free Video + Sound · LTX-2 (Hugging Face) | [LTX-2](https://github.com/Lightricks/LTX-2): the official LTX-2.3 distilled Space (LTX-2.5 as a backup) — the soundtrack comes with the picture | 75 s of the daily GPU time per clip (2.5: at least 2 min) |

```bash
HF_TOKEN=                 # free Hugging Face read token → 5 min of ZeroGPU a day (2 min anonymous)
GEMINI_API_KEY=           # optional: "Enhance prompt" rewrites any language into an English prompt
GEMINI_PROMPT_MODEL=      # optional, default gemini-3.5-flash-lite
APP_PASSWORD=             # optional: ask for a password before opening the studio
FREE_SYNC=1               # optional: run free jobs inside the request (automatic on Vercel)
FREE_WAN_STEPS=           # optional: Wan 2.2 steps, 1–8 (default 4)
FREE_LTX23_SPACE_URL=     # optional: other Spaces for the video-with-sound models
FREE_LTX25_SPACE_URL=
FREE_H3_SPACE_URL=
```

A free Hugging Face account gets 5 GPU minutes **and 8 runs** a day on ZeroGPU, shared by every
GPU tool here (FLUX, LTX, Wan, LTX-2, OmniVoice). The ⚡ pill in the studio's top bar reads the
account's quota from Hugging Face (`GET /api/spaces/zero-gpu/quota`): runs left, GPU seconds left
and when they come back. When they are used up, the GPU models say so in the composer and offer
Free Image · Pollinations, which needs no GPU. MiniMax H3 with sound was taken out: it needs two
Spaces and more GPU time than a free account has after a couple of clips.

Wan 2.2 animates the image put in the composer's start slot (an upload or a picture from the
gallery). Without one it draws the first frame from the prompt — with FLUX when the GPU time
allows, otherwise with Pollinations — and then animates it. Clips are 2 to 5 seconds, up to
832 px a side.

On a long-lived server free jobs are queued in memory and stored in `.free-media/`.
On Vercel (serverless) they finish inside the server action (`maxDuration` 300 s) and
the media goes to the connected Vercel Blob store, so nothing depends on memory.

### Deploying on Vercel (Hobby, free)

1. Create the project and connect a **public** Blob store to it (its
   `BLOB_READ_WRITE_TOKEN` or `OPEN_HIGGSFIELD_READ_WRITE_TOKEN` is picked up).
2. Add `HF_API_BASE_URL`, `HF_TOKEN`, `ROUTER_SECRET`, and optionally `GEMINI_API_KEY` and `APP_PASSWORD`.
3. Deploy (`vercel deploy --prod`).

### AI Router — chat with free models (`/chat`, `/router`)

A small built-in take on [OmniRoute](https://github.com/cheaper-inference/OmniRoute) (MIT) that
runs inside the same Next.js app, so it is free on Vercel too:

- **`/chat`** — a chat page. Pick one model or **Auto**, which tries the providers in order and
  switches to the next one when a provider is rate limited, out of quota, or down.
- **`/router`** — connect providers (keys are AES-GCM encrypted and saved in the Blob store, or
  in `.router/` on a normal server), choose default models, reorder the Auto chain, test a
  provider, and create API keys.
- **`/api/v1`** — an OpenAI-compatible endpoint (`/chat/completions` with streaming,
  `/models`) for other apps, authorised with the `sk-ohf-…` keys made in `/router`.

**Only free models that were tested to work are offered.** Each provider has a `verified` list
(`src/router/providers.ts`): the pickers and Auto show those of them the provider still lists.
Tested on 2026-10-24 — kept: Gemini 3.5 Flash, 3 Flash Preview, 3.5 Flash-Lite, 3.1 Flash-Lite,
Flash-Lite latest; Groq GPT-OSS 120B / 20B and Qwen 3.8 27B; OpenRouter Nemotron 3 Ultra, Laguna
S 2.1, Flint 1.0 and dots 3 note; Pollinations `openai`. Left out: the paid providers (OpenAI,
DeepSeek, Anthropic, xAI, Together — removed from the router), Gemini 2.5 (“no longer available
to new users”), Gemini Pro / 4 Argon / Omni (no free quota), Gemini 3.7 / 3.8 (503 “high demand”),
Gemma on Gemini (internal errors), Groq Allam 7B (nonsense in Darija), and OpenRouter's
`openrouter/free` (it can route to a safety classifier that answers “User Safety: safe”), Nemotron
Lightning and North Mini Code (wrong answers) and the free models that were down. A saved choice
that is no longer offered falls back to Auto with a notice, and a daily free quota that is used up
(Gemini Flash: 20 requests a day per model) cools that model down until it resets.

A long answer cut by the model's output limit (`finish_reason: "length"`) is continued
automatically by the same model, up to three times, and stitched into the same message — so long
pages arrive whole.

Works out of the box with Pollinations (no key) and Gemini (`GEMINI_API_KEY`). Free keys from
Groq, OpenRouter, Cerebras, Mistral, NVIDIA NIM and SambaNova can be pasted in `/router` or set
as env vars (`GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CEREBRAS_API_KEY`, …). Saving a key runs a test
right away. Keys pasted in the wrong card are refused, and so are the router's own `sk-ohf-` keys.
Refusals come with a hint, for example for NVIDIA's “403 Authorization failed”, which means the
key lacks the “Public API Endpoints” permission. GitHub Models is not listed: GitHub retired it on
30 July 2026.
OpenRouter's free models each run on one shared host and are often busy (429 “rate-limited
upstream”). The router lists only the tested free models that are up right now (from OpenRouter's
public uptime data) and sends each request with two backups among them, so a busy model is swapped
instead of failing. All of them are free, so nothing is billed.
The Test button also shows how many of the day's free requests are used (50 a day, 1,000 once
the account has bought $10 of credit).
Any other OpenAI-compatible server — such as a self-hosted OmniRoute — can be added as the
custom endpoint.

```bash
ROUTER_SECRET=            # recommended: random string that encrypts the saved provider keys
```

#### Making sites, apps, images and videos from the chat

Ask for it in plain words (or pick 🌐 Site / App, 🖼️ Image or 🎬 Video under the message box):

- **Sites and apps.** The model writes one complete HTML page. The chat shows it in a live,
  sandboxed preview, with computer and phone sizes, full screen, the code, and a download button.
  Ask for changes and you get the whole page again. **Publish** stores the page (Blob store
  `sites/`, or `.free-media/sites`) and gives you a public link, `/p/<id>`. Set `SITES_ORIGIN`
  to a second domain of the same project (for example `https://my-sites.vercel.app`). That
  domain serves only these pages, so they never run on the studio's own origin, and their apps
  keep their own `localStorage`. Without `SITES_ORIGIN`, pages are served sandboxed.
- **Images and videos.** The model writes an English prompt. The chat sends it to the free
  models (`/api/router/media`), one job at a time: Pollinations for images, FLUX for ✨ HD, and
  Wan 2.2 for clips (LTX-Video as a backup), and **🔊 With sound** remakes a clip with LTX-2 and
  its soundtrack. The results stay in the conversation.
- **Motion.** Landing pages, portfolios and shops get smooth scrolling with
  [Lenis](https://github.com/darkroomengineering/lenis) (MIT) and scroll animations with
  [GSAP](https://github.com/greensock/GSAP) + ScrollTrigger from jsDelivr (GSAP's free license
  allows AI-generated GSAP code), with `prefers-reduced-motion` respected.

```bash
SITES_ORIGIN=             # optional: e.g. https://my-sites.vercel.app (a second domain of this project)
```

#### Chat features in the spirit of LibreChat

Ideas from [LibreChat](https://github.com/LibreChat-AI/LibreChat) (MIT), rebuilt natively for this
app: no extra server, database or paid key, and every chat stays in the browser.

- **Branches.** ✏️ edits a question and 🔄 regenerates an answer as a new version. The old one
  stays, and ‹ 1/2 › switches between them. Fork (🔀) continues a branch in a new chat.
- **Assistants.** Presets with their own instructions, model, temperature, studio tools on or off,
  and conversation starters. Six ready-made ones (French teacher, CV, marketing, developer,
  translator, Bac tutor), and you can add your own. You can switch assistants in the middle of a chat.
- **Prompt library.** Type `/` in the message box. `{{name}}` asks for a value, `{{choice:a|b}}`
  offers choices, and `{{date}}` is today's date.
- **Files.** 📎, drag and drop, or paste. Pictures (resized in the browser) go to a model that can
  see them, such as Gemini or a free OpenRouter VL model; Auto picks one. PDFs (read with pdf.js)
  and text or code files go in as text. Attachments are kept in IndexedDB.
- **🌐 Web.** The question becomes a short query. The latest news (Google News RSS) and Wikipedia
  summaries are added as numbered sources, and the `[1]` citations link to them. Links pasted in
  a message are opened and read (Jina's reader handles JavaScript pages). General search engines
  need paid keys or block servers, so none is used.
- **Artifacts.** ```` ```mermaid ```` diagrams (export as SVG or PNG), ```` ```jsx ```` React
  components (React 19, Tailwind, lucide-react, recharts and framer-motion from esm.sh, compiled
  with Sucrase), and ```` ```svg ```` drawings. Each runs in a sandboxed frame, and diagrams and
  components can be published as a link. Answers also show Markdown tables and quotes.
- **Search, export, import, share.** Search chats by title or content. Export the branch on screen
  as Markdown, text or JSON, or back up every chat. Import a backup, ChatGPT's
  `conversations.json` or a LibreChat export, branches included. 🔗 Share publishes a read-only
  page of the chat. 🔊 reads an answer aloud with the browser's voices.

#### Phone check, finishing and real photos (chat sites)

Every page the chat builds is also loaded in a hidden 390 px frame and checked for the bugs that
ruin pages on phones: sideways scrolling, several bars pinned to the top (a bare
`header { position: fixed }` rule pins the `<header>` of every section), pictures that do not load
and script errors. Problems are listed under the preview with **🛠 Fix for phone**, which asks the
model for a corrected page. A page cut off before its end offers **🧩 Finish the page**, and
**🖼 Real photos** replaces the placeholder photos (picsum.photos) with pictures made from each
`<img>`'s alt text by the free image model, one at a time. **🔄 Publish again** gives the updated
page a new link.

### Leads (`/leads`)

Businesses of a kind in a city — name, rating, category, address, phone, website, e-mail,
Instagram / Facebook / LinkedIn / TikTok, opening hours — in the spirit of
[google-maps-scraper-kit](https://github.com/Mahanaicoach/google-maps-scraper-kit) (MIT). The kit
drives a headless browser with Docker on your own computer; a serverless site cannot, so the
Google Maps search page is read through Jina's free reader (`r.jina.ai`, which renders it in a
browser) and parsed (`src/leads/maps.ts`), one business's panel gives its phone, website and hours,
and its own website is searched for e-mails (mailto, Cloudflare-protected too) and social links
(`src/leads/enrich.ts`), like the kit's `--socials`. OpenStreetMap (Nominatim + Overpass) answers
when Google Maps cannot. Filters (no website = prospects, has phone, ★ 4.5+), CSV export with the
kit's columns, kept lists, and **✨ Make a site**, which opens the chat in Site mode with the
business's real details. Use it like a person would — a few searches at a time — and treat
phones and e-mails as personal data (Morocco's law 09-08).

### Workflows (`/flow`)

Dify's ideas ([langgenius/dify](https://github.com/langgenius/dify)) built natively on this site's
free tools — no Dify code, no Docker, Postgres or vector database:

- **Workflows**: a list of steps run top to bottom — 📝 inputs, 🤖 AI (any free model or Auto,
  system + prompt, temperature), 🌐 web (read the links / search news + Wikipedia), 📚 knowledge,
  🧩 JavaScript code (in a Web Worker, 3 s max), 🔀 if / else (stop or skip steps), 🧱 template,
  🖼️ image, ✅ output. Each result is a `{{variable}}` for the steps below; every step shows its
  result, time and model while it runs. Five templates (news digest, article → Instagram post,
  support answers from your documents, business → website copy, idea → reel script); export and
  import as JSON.
- **Knowledge**: PDFs and text files cut into passages and kept in the browser (IndexedDB); a
  knowledge step returns the passages that best answer a question (BM25 ranking, no embedding
  service), and an AI step answers from them with citations.

### GitHub Actions

Picked from [awesome-actions](https://github.com/sdras/awesome-actions) (CC0):

- **CI & Deploy** (`.github/workflows/ci.yml`). Every push and pull request is type-checked and
  built. On `main`, it then deploys to Vercel production when the repository secrets
  `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` are set. Vercel builds with the
  project's own environment variables.
- **Uptime** (`.github/workflows/uptime.yml`). Every 6 hours it checks the sign-in page and the
  API. If they fail, it opens an issue, which GitHub emails to you, and it closes the issue when
  the site is back. The repository variable `SITE_URL` changes the address it checks.

### Voice tools (`/voice`)

Behind the studio password, all free:

- **Speech → text** — [OpenAI Whisper](https://github.com/openai/whisper) large-v3 (or
  large-v3 turbo), served by Groq with the Groq key saved in the Router. Its free plan allows
  2,000 requests and 8 hours of audio a day. Record with the microphone, or pick an audio or
  video file of up to 30 minutes. The browser decodes the file and sends it as 16 kHz mono WAV,
  in pieces of under two minutes. The result comes with timings, a `.txt` and `.srt` download,
  conversion of Darija between Latin and Arabic letters, and translation to English or French.
  The chat's message box has a microphone too.
- **Text → speech** — 20 Gemini TTS voices on the free tier of the Gemini key (about 3 clips a
  minute per model, four models in turn). Darija typed in Latin letters can be rewritten in
  Arabic letters first, which gives a much better accent.
- **Voice lab** — voice design (gender, age, pitch, whisper) and voice cloning from a 3–20 s
  recording, with the OmniVoice engine of [VoiceStudio](https://github.com/debpalash/VoiceStudio)
  (600+ languages). It runs on public ZeroGPU Spaces: the official `k2-fsa/OmniVoice` and
  Lahgtna, a fine-tune for Arabic dialects that includes Moroccan Darija. It shares the daily
  free GPU time with FLUX, LTX and Wan.

The text jobs (Latin ⇄ Arabic letters, translations) use the router's free providers only, never a paid one.

```bash
OMNIVOICE_SPACE_URL=          # optional: another OmniVoice Space
OMNIVOICE_DIALECT_SPACE_URL=  # optional: another Space for the Arabic dialects
```

### Insta Studio (`/insta`)

The 13 skills and 6 tools of [instagram-agent-skill](https://github.com/Jakeschincariol/instagram-agent-skill)
(MIT, see `src/insta/NOTICE.md`), adapted to the web: Reel script, caption, carousel, stories, viral
finder, profile score, week plan, humanize, comment, replies, DM, repurpose, audit. Each skill's
`SKILL.md` is the system prompt (through the AI Router's free chain), written in Darija (Latin or
Arabic letters), French, Arabic or English and in the voice saved under **My voice** (`voice.md`).
The pack's Python checks are ported to TypeScript and run in the browser on every answer —
`hookscore` (5 checks, the 26 hook formulas), `beats` (timed beat sheet), `caption` (the 125
characters before "… more", 5-hashtag cap, one ask), `humanize` + `detect` (slop lexicon, em
dashes, invisible characters, a 5-check panel) and `swipe` (views ÷ the account's usual views) —
with French and Darija vocabulary added. Nothing is ever posted. Scripts go to **Voice** (read
aloud) or **Motion** (animated on-screen text).

### Motion (`/motion`)

Animated text videos for Reels and Stories — kinetic words, title cards, lists, quotes, promos with a
price, outros — in the spirit of [HyperFrames](https://github.com/heygen-com/hyperframes): each scene
is drawn on a canvas from the time alone, previewed live, then rendered frame by frame to an H.264
MP4 with the montage's in-browser FFmpeg (nothing uploaded). Six palettes, 9:16 / 1:1 / 16:9,
Arabic shaped right-to-left, and the AI Router can write the words. **Use in Montage** sends the
clip to `/montage` to add a voice, music and other clips.

**🎞️ Code videos** (`/motion#code`): 699 prompts behind viral motion graphics, explainers, 3D
scenes and games that an AI model wrote as code (canvas, SVG, Three.js), from
[awesome-opus5-5-videos](https://github.com/yihui-dev/awesome-opus5-5-videos) (MIT, see
`src/motion/NOTICE.md`), each credited to its creator with a link to the original post. Search them,
filter by kind (motion graphics, explainers, 3D, games) and technique, and press **✨ Make it**: the
chat opens in Site mode and asks the free models for a *video page* — one full-window canvas
animated from time, 10–30 s, looping (prompts with blanks such as `[your product]` are filled in
first). The list lives in `public/code-videos.json` (rebuilt with
`node scripts/gen-code-videos.mjs <videos.json>`) and loads only when the tab opens; posters come
from the collection's CDN.

**🎥 Record** (on animated pages in the chat): the page is played from the start at the exact video
size — 9:16 Reel, 16:9 or 1:1, 720 px or 1080 px (HD) on the short side — with its pixel ratio set to
1, and its biggest `<canvas>` is recorded for 5–30 s with the browser's MediaRecorder: MP4 (H.264)
in Chrome, Edge and Safari, WebM in Firefox. Download it or **🎬 Send to Montage**. Pages drawn with
HTML or SVG, or with text laid over the canvas, get **🎬 Make it recordable**, which asks the model to
redraw everything on one canvas.

### Learn a field (`/learn`)

Write a goal — "backend developer", "build my own database", "system design interview" — and the page
returns one ordered path, built live from five free curricula read keyless from their own repositories:
[roadmap.sh](https://roadmap.sh) (the field as a map, from `nilbuild/developer-roadmap`), the
[sindresorhus/awesome](https://github.com/sindresorhus/awesome) index (the lists practitioners bookmark),
[Build your own X](https://github.com/codecrafters-io/build-your-own-x) (frames, databases, shells,
emulators from scratch), the [System Design Primer](https://github.com/donnemartin/system-design-primer)
(trade-offs and the interview questions) and the [OpenAI Cookbook](https://github.com/openai/openai-cookbook)
(runnable recipes, read from its `registry.yaml`). Parsing lives in `src/learn/sources.ts` (README and
registry parsers, six-hour in-memory cache, four of five must answer before the cache is kept), the
composition in `src/learn/plan.ts`.

The order is the one people actually learn in: see the map → read the field → build one thing → think at
scale → apply with a model → prove it here (`/understand`, `/agent`, `/class`). Every step is a real link
with an hour estimate, and each one shows the words of the goal that pulled it in — so a wrong step is
visible instead of mysterious. Common words ("developer", "list", "build your own") are weighted weak and
may never justify a step on their own, and a pick must be at least 60% as relevant as the best one, which
is what keeps "Tor" and "ArcGIS Developer" out of a backend path. The plan is cut into weeks at the
learner's own minutes a day, ticking steps is kept in the browser, and **Copy** / **Download .md** turn it
into a checklist. When a source has nothing on the goal, its layer still ships its general entry point,
labelled **foundation**, so a path never has a hole in it — and when *no* source answers at all, the page
says so in plain words instead of pretending. Free — the
agent calls it as `learn_path`, and it costs no tokens.

### Security audit (`/security`)

Paste an address you own and read what it actually answers, in one page: the TLS it negotiated and
how long the certificate lasts, HSTS and CSP (and whether the CSP is real or just decorative),
`nosniff`, framing, referrer, permissions, every cookie set by the response and whether it is
`Secure` / `HttpOnly` / `SameSite`, whether CORS trusts any origin (tested with a throw-away origin
of ours), whether `/.env`, `/.git/config`, `/.git/HEAD`, `/.DS_Store`, `/server-status`,
`/phpinfo.php` or a `wp-config.php.bak` are served — each of those probed **without following
redirects**, so a `307` to the home page is not mistaken for a leak — plain-HTTP resources on an
HTTPS page, forms that post over `http`, `target="_blank"` without `rel=noopener`, a password field
served over HTTP, and which third-party scripts run without an `integrity` hash.

The rule the whole feature keeps: **a finding is a thing that was seen**. Every finding prints the
evidence that produced it (the header line, the status, the body excerpt), the fix, and its rule id.
Before anything is shown, `src/security/report.ts` re-validates each finding and **recomputes the
score from the severities** — a finding without an observation is dropped and named, and the page
says so. The machine-readable report is `zin.security/1` (findings, passes, probes, counts), and the
same report is one **Copy report** / **Download .md** away.

The model pass that follows is advice, labelled as such, and never counted in the score. The page
and the tool both refuse private hosts (an SSRF guard: literal private IPs, and a DNS lookup that
catches a public name resolving inward) unless the operator sets `ZIN_AUDIT_ALLOW_PRIVATE=1` on a
self-hosted copy. Free and keyless: it is plain HTTP plus one optional call through the free router.
The method behind it — recon, access control, injection, SSRF, secrets, validation, reporting —
ships as the `security-audit` skill (29th), and the agent has `security_audit` as a tool, so
"is my site safe?" now gets a real answer instead of a paragraph from memory.

```bash
POST /api/security { "url": "your-site.ma", "ai": true }   # → audit + markdown + json + advice
python3 scripts/audit/audit_security.py --base <url>        # the test, the page and the agent tool
```

### Your own models — Ollama

`Ollama` ([MIT](https://github.com/ollama/ollama)) is a provider in the router: no key, no bill, the
text stays on hardware you own. Set the endpoint in **/router** (or `OLLAMA_BASE_URL` /
`OLLAMA_HOST`) and every model you have pulled appears in the pickers and in **Auto**, last in the
chain. It speaks the same OpenAI dialect on `/v1`, so it joins the same chat, the same 36 tools, the
same `/code` console and the same four-model room as the hosted providers; the room reports which
model really answered. A deployed function cannot reach a laptop's `127.0.0.1`, so the provider
stays disconnected until a URL is set — a tunnel, or a local run of this repo. The card says that
plainly, and `scripts/test/fake_ollama.py` is the stand-in used to test the adapter without weights.

### Zin Code (`/code`)

The whole studio as a console: a job is typed once, the transcript fills itself step by step
(tool name, a running mark, the result line, the time), sessions live in the browser and survive
a reload, `⌘K` holds ten commands and `Esc` stops a run that is going. Free models only, and the
agent has the same 35 tools as the chat.

**One face, a room behind it.** `team` puts four roles on the same job in parallel — analyst,
builder, critic, fixer — each on its own free model, with a ladder of fallbacks so a busy provider
never ends the run. Round two is the fixer reading the other three and repairing what is wrong or
missing; only then does the single agent answer. The user sees one answer and, above it, the room:
`team · 4/4 answered · 2 models · 5.2s` with one chip per member — click a chip and read exactly
what that member returned, or what it failed on. That is the proof that the work was real, not a
claim in the copy — nothing is invented for effect: a member that fails a model is retried down its
ladder and then shows as failed, and the room reports how many models actually answered.

**It learns what you teach it.** Paste a formation, a price list, a course, the words your customers
use — into the box or into the **memory** sheet — and it is kept per account in `mind_notes`
(Postgres, 120 notes, deduplicated by hash, split into sections when it is long), recalled lexically
before every run and injected into the room's brief. A box text longer than 1500 characters (or a
paste over 900) is treated as material, not as a question: it is learned first, then answered with a
two-line confirmation. The agent also carries `remember` and `recall` as tools, so it can save a rule
mid-job and read it back at the start of the next one. Nothing is shared between accounts.

```bash
GET  /api/mind?q=price            # the account's notes: count, titles, previews, best matches
POST /api/mind { action: "learn" | "recall" | "forget" | "list", text, title?, tags?, q?, id? }
POST /api/agent { messages, mode: "team" }   # SSE, plus member / round / room events
```

### Long context (`/context`)

A whole book, a contract, a codebase — 189,000 characters / 52,000 tokens of it — read and answered
from the paragraph that matters, on a free model with a small window. `src/context/pack.ts` splits
the source into sections at their own headings (and, when there are none, at paragraph boundaries),
keeps each section whole, and stores it per account in `ctx_docs` / `ctx_chunks`. A question then
picks the sections by meaning — the question rewritten as it would appear in the source, scored
against every section, neighbours pulled in so a clause split across two headings is not lost — and
sends **only** those, with the section name and number attached to each, so the answer can cite
`§47` instead of guessing. The panel reports what it really did: sections read, tokens sent, and
**coverage** (the share of the source that was opened) — 3% coverage with a right citation is the
point of the feature, not a failure of it.

Free and keyless: the ingestion and the search are local (no embedding bill, no provider key), and
the one model call goes through the free router. Limits: 900k characters a document, 24 documents,
40 asks per 10 minutes.

```bash
POST /api/context { action: "ingest" | "ask" | "list" | "drop", url? | text?, title?, q?, budget? }
# ingest → { doc, replaced, coverage }   ·   ask → { answer, model, cites: [{ heading, seq, tokens }], tokens, coverage }
```

### Live sandbox (`/sandbox`)

Write code, run it, read what it printed — for real, not a description of it. **JavaScript** runs in
the server's `node:vm` with no network, no `require`, no disk, a 4-second wall clock and a capture of
`console.log` plus the returned value; the pre-checks reject `fetch`, `require` and `while (true)`
before anything starts, and an endless `for (;;)` is stopped by the timeout instead of the process.
**Python** is deliberately *not* run on the server: there is no Python on a serverless function, so
it runs in the browser on **Pyodide** (loaded from jsDelivr on first use, ~10 MB), and the page says
so plainly when the CDN cannot be reached. **HTML** renders into a sandboxed `srcDoc` iframe with no
same-origin access.

The honest limit, written on the page and here: `node:vm` is a timeout / no-network / no-disk
boundary, **not** a security boundary against code that is already inside the Node process.

```bash
POST /api/sandbox { code, args?, timeoutMs? }   # → { ok, output[], value, error, ms, timedOut, text }
```

### Deep thinking (`mode: "deep"`)

For maths, architecture and money decisions, the console has a **deep** toggle: the same run goes
through named phases — `frame` (what is really being asked, and what would make an answer wrong),
`draft` ×2 on different free models, `critique` (what the drafts got wrong, what they skipped),
`check` (the arithmetic or the claim re-run in the sandbox where that is possible), `repair` (one
answer, with the fixed numbers) — and the phases are streamed as they happen. The console shows them
as chips above the answer; clicking one reads exactly what that phase produced and which model
produced it, and the private analysis is kept as a separate message, not mixed into the answer.
Measured on dev: 6 phases, 35s, `checked: true`.

```bash
POST /api/agent { messages, mode: "deep" }   # SSE, plus { type: "phase" } and { type: "deep", phases, models, ms, checked }
```

### Tools it writes for itself (`/mytools`)

When a job needs the same step twice, the agent writes a tool: `make_tool` produces the code, runs
it once in the sandbox against a sample, and only saves it if it returned something — then
`dynamicPrompt` puts the account's own tools into the system prompt of every later run, so they are
called like any built-in one (measured on dev: `prix_ttc` created and tested, then called in the next
message — `{ ht: 500, tva: 100, ttc: 600 }`). A tool that fails its test is never saved, and the
error goes back to the model with the test output; a second tool that duplicates one already saved
is refused and the model is told which one to call instead. Saved tools are listed, runnable and
deletable on `/mytools`, 12 per account.

```bash
GET  /api/tools
POST /api/tools { action: "create" | "run" | "drop", name, args?, description?, params?, code?, sample? }
```

### A backend for the page (`/data`)

A page built in the chat is one HTML file: it has nowhere to keep a form submission. `Zin Data` gives
it a real endpoint — a project with a public slug, an API key, a read/write mode, and JSON records in
the studio's Postgres. The page calls it with `fetch` from any origin, with no account and no install;
the agent reaches for it by itself (`data_api`) when a brief says "a form that keeps the answers", so
it no longer answers "go and set up Supabase".

```bash
GET    /api/data/<slug>?collection=main&limit=50      # → { records: [...] }        (open)
POST   /api/data/<slug>   { collection?, data }        # → { record }  x-zin-key      (always)
PATCH  /api/data/<slug>/<id>  { data }                 # → { ok }     x-zin-key
DELETE /api/data/<slug>/<id>                           # → { ok }     x-zin-key
```

The rules are the project's: **open** (anyone reads, the key writes) or **key** (the key reads and
writes too). CORS is open on purpose — that is the point — and the key is what protects the writes.
What it is *not*: a query language. The endpoint takes JSON and answers JSON, never SQL; an endpoint a
stranger can shape into an arbitrary query is how the last generation of backends got breached.
6 projects, 5,000 records each, 24 KB a record, constant-time key comparison (measured: write from
another origin → `201`, read with no key → the record, write with no key → `401`).

### A notebook that remembers (`session` on `/sandbox`)

The sandbox is still five seconds, no network, no disk — that does not change, and claiming otherwise
would be the theatre this project refuses. What changed is that the work is not lost. Name a session
and the run keeps what it returned as `state` and anything written with `files.write(name, text)`; the
next run with the same name starts with them, on another device, a week later. A real interpreter with
memory, done in steps instead of one burst: parse in run one, aggregate in run two, report in run three.

```bash
POST /api/sandbox { code, session: "analyse" }   # → … , session: { name, runs, state, files }, hadState
GET  /api/sandbox                                # the account's sessions, with their variables
DELETE /api/sandbox?name=analyse
```

Measured: run one `return { rows, total: 15 }` + `files.write('rows.json', …)` → run two, a separate
request, reads `state.total` and `files.read('rows.json')` → `{ count: 5, previousTotal: 15, average: 3 }`.
Bound: 200 KB of state, 20 files of 100 KB, and still no network — it is a notebook, not a database.

### A yes before the irreversible (`/review`)

The agent is good at proposing and bad at judging whether it should. Anything that cannot be undone
cheaply — publishing a page to a live link, saving a tool into the account for good, opening a data
project strangers can write to — is written to `reviews` first, with the exact payload, and waits.
A pending item is a row, not a chat message: it survives a reload, it sits on `/review` with the page
itself or the code in a disclosure, and **approving runs the same code the agent would have run** while
**rejecting runs nothing**. The agent has `propose` as a tool and is told to say "waiting for your
approval", never "done".

```bash
GET  /api/review?status=pending|approved|rejected|all
POST /api/review { action: "propose" | "approve" | "reject", kind, title, detail, id }
```

Measured: a published proposal does nothing until approved, then `/p/<id>` really answers `200`; a
rejected `tool_create` leaves no tool behind (`tools: []`); an approved one is saved and tested; a
second approve is refused (`Already approved.`).

### SEO on a page drawn in JavaScript

`/api/seo` used to score the HTML a crawler receives and call a React page "thin content". Now, when the
raw HTML carries under 250 words, it asks a free keyless renderer what a person actually sees and
reports **both** numbers: on `app.netlify.com`, `the HTML carries 5 words; the rendered page carries
128` — which is the honest finding, and an actionable one. The renderer is a fallback, never a
dependency: unreachable, the audit carries on with what it fetched itself.

### Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server on port 3000 |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm brand` | Rebuild the icons and OG card in `public/` |

---

## Layout

```
src/
  app/          /  is the full-viewport studio and the only page
                /api/blob issues upload tokens
                base.css owns the document canvas
  generation/   generate requests, server actions, API mapping, catalog, stores
  openhiggsfield/
                the studio surface: composer, gallery, viewer, model picker,
                settings, asset picker, selection bar — and openhiggsfield.css
```

---

## Design principles

Dark studio ground, a single lime accent `#d1fe17`, Inter throughout. The chrome
stays neutral so the generated work is the only color on the surface.

1. **The tool disappears into the task** — expression never obscures state or
   affordance.
2. **Accent is state, not decoration** — selection, primary action, liveness only.
3. **Data is data** — settings, counts and durations read in tabular numerals.
   One typeface throughout; no monospace anywhere.
4. **Motion conveys state** — the generation lifecycle, the arrival of a run.
   Nothing loops decoratively.
5. **Every control ships all its states** — hover, focus, active, disabled,
   loading, error, empty.
6. **The catalog is the source of truth** — the studio renders what the model
   declares, never a parallel hardcoded list.

Built for people who work in long sessions, iterating on prompts, inputs and
settings.
