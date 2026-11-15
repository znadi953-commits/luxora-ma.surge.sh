/* The honest map of what this agent can do on free hosting.
 *
 * People arrive with a project in mind ("can you send an email like Resend", "split a song into
 * stems", "run my Docker container", "use MemPalace as memory"). Answering those from memory invents
 * capabilities and then fails in front of the user. This file is the single place where the answer
 * lives: what the thing is, whether Zin does it here, and — when it cannot — why, and what it does
 * instead. It is written from the projects' own descriptions, and nothing is copied out of them.
 *
 * Verdicts:
 *   built  — the capability runs in Zin today, on the free plan, with no key
 *   method — the idea is adopted and implemented in Zin's own code; the project's code is not used
 *   no     — it cannot run here (native binary, container, GPU, a key that costs money, or a ToS
 *            problem). `instead` always says what the user can actually do.
 */

export type Capability = {
  id: string;
  aliases: string[];
  repo?: string;
  what: string;
  verdict: "built" | "method" | "no";
  here: string;
  instead?: string;
};

export const CAPABILITIES: Capability[] = [
  {
    id: "public_apis",
    aliases: ["public-apis", "public apis", "free api", "free apis", "api catalogue", "open api list"],
    repo: "public-apis/public-apis",
    what: "a catalogue of free public APIs (weather, countries, currencies, research, books…).",
    verdict: "built",
    here: "Zin has its own short, curated set of keyless APIs behind one tool, api_call: weather, country facts, currency conversion, World Bank indicators, Wikipedia summaries, OpenAlex papers, Open Library books, USGS earthquakes, GitHub repos, CoinGecko prices, MyMemory translation, IP location, current time. It fetches live and reads the values into the answer.",
    instead: "Only the curated services are wired: an API that needs a key or an account is not called, and the answer says so instead of pretending.",
  },
  {
    id: "javascript_algorithms",
    aliases: ["javascript-algorithms", "algorithms", "data structures", "algorithm reference"],
    repo: "trekhleb/javascript-algorithms",
    what: "classic algorithms and data structures implemented in JavaScript, with explanations.",
    verdict: "method",
    here: "The sandbox (run_code) already runs real JavaScript, so the method is what matters: Zin writes the algorithm itself — sorting, graph traversal, dynamic programming, big-O note — and runs it, printing real output instead of describing code.",
    instead: "The reference implementations are not pasted into the model's context: a named algorithm is written and executed fresh, so it can be checked against the user's own data.",
  },
  {
    id: "headroom",
    aliases: ["headroom", "compress", "compression", "token cost", "context compression", "reduce tokens"],
    repo: "headroomlabs-ai/headroom",
    what: "compresses tool output, logs and retrieved chunks before they reach the model.",
    verdict: "method",
    here: "Zin's own shrinker does this in the agent loop: a long tool result keeps its head (the answer) and its tail (the error or the last lines), repeated lines are collapsed, and the model is told how much was cut. Long documents are already cut on their headings and packed to a token budget, not pasted whole.",
    instead: "Nothing external runs; it is a few functions in this repository, free and inspectable.",
  },
  {
    id: "memory",
    aliases: ["mempalace", "memory", "remember", "recall", "long term memory", "knowledge"],
    repo: "MemPalace/mempalace",
    what: "a persistent memory system for an AI assistant.",
    verdict: "method",
    here: "Zin keeps two kinds of memory per account: notes the user says out loud (remember / recall) and what it learns while working (a style and preference profile that is fed back into later answers). Pages keep what they make in a library, so a deck or a review can be found again a week later.",
    instead: "No vector database is hosted: memory is short, curated text in Postgres, which is enough for a personal assistant and costs nothing.",
  },
  {
    id: "playwright",
    aliases: ["playwright", "browser", "browser automation", "headless browser", "selenium", "scraping with browser"],
    repo: "microsoft/playwright",
    what: "drives real Chromium/Firefox/WebKit browsers for testing and automation.",
    verdict: "no",
    here: "Zin's own test suite uses Playwright — but inside the build machine, never in the product. A Chromium binary cannot ship in a serverless function and there is no browser process in one.",
    instead: "Pages are fetched and parsed on the server (read_url, security_audit, seo_audit): HTML, headers, cookies, TLS, exposed files and links. Anything that needs a human click, a login or JavaScript rendering cannot be done from Zin; open the page yourself and paste what you see.",
  },
  {
    id: "resend",
    aliases: ["resend", "resend-mcp", "resend-node", "email", "send email", "smtp", "mail", "newsletter", "react-email", "mcp"],
    repo: "resend/resend-node",
    what: "an email sending API (with React-based email templates and an MCP server).",
    verdict: "no",
    here: "Sending mail needs a paid account, a verified domain and an API key — and a free newsletter sender is exactly the kind of thing that gets a free hosting account suspended.",
    instead: "Zin writes the whole email for you: subject, plain text, a clean HTML version that survives Gmail, and the exact steps to send it from Gmail or from Resend's free tier with your own key. It cannot send from Zin's account.",
  },
  {
    id: "docker",
    aliases: ["docker", "docker-py", "container", "model-runner"],
    repo: "docker/docker-py",
    what: "controls a Docker Engine (docker/docker-py) or runs local models in Docker (docker/model-runner).",
    verdict: "no",
    here: "A serverless function has no Docker daemon, no root and no long-running process to talk to; the same reason model-runner cannot run here.",
    instead: "Zin writes and explains the Dockerfile and the compose file, checks the commands against the Linux Tools pages, and runs plain JavaScript in a sandbox. The container itself has to run on the user's machine or a VPS.",
  },
  {
    id: "neon",
    aliases: ["neon", "postgres", "database", "sql", "serverless postgres"],
    repo: "neondatabase/neon",
    what: "serverless Postgres (separated storage and compute).",
    verdict: "built",
    here: "Zin already runs on Neon: accounts, tokens, documents and their sections, custom tools, projects, records and their public endpoints all live in Postgres, and the data_api tool builds a real endpoint with a key on top of it.",
    instead: "The database itself is Neon's hosted service — self-hosting it is a Kubernetes-and-object-storage job, not something a function can do.",
  },
  {
    id: "free_llm",
    aliases: ["freellmapi", "free llm", "free models", "llm api", "free-claude-code", "ds2api", "free claude", "openrouter"],
    repo: "tashfeenahmed/freellmapi",
    what: "one OpenAI-compatible endpoint in front of many free LLM providers.",
    verdict: "method",
    here: "Zin's router already does the same job in-house: several free providers (Pollinations, OVH, Gemini, free OpenRouter models) behind one call, with a fallback ladder, per-model cooldown and a check of which model actually answers. No key, no gateway to host.",
    instead: "Aggregators that resell or reverse-engineer a paid product (free-claude-code, ds2api) are refused: they break the provider's terms and the account that uses them gets banned. Only providers' own free tiers are used.",
  },
  {
    id: "claude_codex_settings",
    aliases: ["claude-codex-settings", "claude code", "codex", "cursor", "settings", "hooks", "harness"],
    repo: "fcakyon/claude-codex-settings",
    what: "battle-tested configs, hooks and agents for other coding harnesses.",
    verdict: "method",
    here: "The structure was the lesson, not the files: a tool contract per capability, a short system prompt that says when to use each, retries that never repeat a failing call, and a report that is checked before it is shown. Zin's console has its own version of that.",
    instead: "Nothing is copied and no other harness is installed; Zin is its own console.",
  },
  {
    id: "strix",
    aliases: ["strix", "pentest", "penetration test", "exploit", "hacking", "vulnerability scan", "offensive"],
    repo: "usestrix/strix",
    what: "an offensive security agent that runs exploits in Docker and reports findings.",
    verdict: "no",
    here: "Exploitation is refused: it needs headless browsers, attack tooling and permission, and running it from a shared free host against a third party is not something this product does.",
    instead: "security_audit opens the site the user owns and reports what it really answered — TLS and certificate life, CSP/HSTS/frame headers, cookie flags, CORS, exposed /.env, /.git/config, backup files, mixed content, third-party scripts without integrity — each finding with its evidence and its fix. That is a defensive review, not a penetration test, and it is called that way.",
  },
  {
    id: "deeptutor",
    aliases: ["deeptutor", "tutor", "tutoring", "teach me", "lesson", "course", "class"],
    repo: "HKUDS/DeepTutor",
    what: "lifelong personalised tutoring.",
    verdict: "built",
    here: "build_class makes a real lesson: slides with narration, AI classmates' questions and the teacher's answers, a quiz that explains every answer, homework and an offline HTML deck. learn_path keeps the learner's route (what is done, what is next).",
    instead: "There is no lifelong learner model beyond the account's own notes and path — the tutor does not hold a multi-year profile.",
  },
  {
    id: "lite_rt",
    aliases: ["litert", "litert-lm", "local model", "on-device", "gguf", "llama.cpp", "ollama"],
    repo: "google-ai-edge/LiteRT-LM",
    what: "on-device inference for language models (a native C++ runtime).",
    verdict: "no",
    here: "A native inference runtime needs a machine with the model weights on disk — no weights, no GPU and no persistent disk in a serverless function.",
    instead: "Free hosted models through Zin's router do the thinking; if the user wants a model on their own laptop, the honest pointer is that they run it locally and Zin helps them set it up.",
  },
  {
    id: "img2threejs",
    aliases: ["img2threejs", "three.js", "3d", "threejs", "model from image", "glb"],
    repo: "img2threejs/img2threejs",
    what: "rebuilds an object from a photo as procedural three.js code.",
    verdict: "no",
    here: "It needs a vision model plus a Python pipeline to build and quality-gate a mesh; image generation is available, image-to-geometry is not.",
    instead: "Zin writes three.js scene code from a description and runs it in the browser preview (build_website), and generates images with the free image models. A photo becomes a described scene, not a mesh.",
  },
  {
    id: "stemkit",
    aliases: ["stemkit", "stems", "split audio", "demucs", "song split", "karaoke"],
    repo: "danielravina/stemkit",
    what: "splits a song into vocals, drums, bass and other stems.",
    verdict: "no",
    here: "Source separation is a heavy PyTorch model — hundreds of megabytes, minutes of CPU per track, and no file storage to hold the audio.",
    instead: "Zin can fetch a video's transcript and translate it, write and speak a voice-over, and convert text between Arabic and Darija scripts. For stems, stemkit has to run on the user's machine; Zin can write the exact commands.",
  },
  {
    id: "gdrive",
    aliases: ["9drive", "google drive", "drive", "storage", "mount drive"],
    repo: "zenhosta/9drive",
    what: "a gateway that mounts several Google Drive accounts as one drive.",
    verdict: "no",
    here: "Mounting drives needs a long-running server and OAuth apps per account — not a function, and not something to host on a free tier.",
    instead: "Google Drive is connected to this conversation: Zin can find, read and summarise files the user already has there, and write documents back. It does not mount or mirror a drive.",
  },
  {
    id: "job_search",
    aliases: ["ai-job-search", "job search", "job application", "cv", "resume", "cover letter", "apply"],
    repo: "ai-job-search-dev/ai-job-search",
    what: "an AI framework that hunts jobs and fills applications, on the user's machine.",
    verdict: "no",
    here: "Applying means logging into job boards with the user's accounts and clicking — a browser session with credentials, which Zin does not keep and cannot automate on free hosting.",
    instead: "Zin does the part that decides the outcome: search live listings, shortlist the ones that fit, rewrite the CV and the cover letter for each, prepare the questions, and track what was sent. The submit button stays with the user.",
  },
  {
    id: "quiche",
    aliases: ["quiche", "quic", "http3", "http/3", "udp"],
    repo: "cloudflare/quiche",
    what: "a QUIC / HTTP-3 protocol implementation.",
    verdict: "no",
    here: "HTTP/3 is negotiated by the edge that terminates TLS (Vercel's), not by the function; a Rust QUIC library cannot be spoken to an upstream from inside a function.",
    instead: "Zin speaks HTTPS to its APIs, and its own security_audit reports the protocol the site actually negotiated.",
  },
  {
    id: "cloudflared",
    aliases: ["cloudflared", "tunnel", "cloudflare tunnel", "ngrok", "webhook tunnel"],
    repo: "cloudflare/cloudflared",
    what: "a tunnel client that exposes a local server to the internet.",
    verdict: "no",
    here: "A tunnel is a long-lived native process on a machine that has something to expose; that machine is not this one.",
    instead: "Anything Zin builds is published straight to a URL on Vercel (a site, a data endpoint, a proposal waiting for approval) — no tunnel needed.",
  },
  {
    id: "cindy",
    aliases: ["cindy", "desktop agent", "open source agent app"],
    repo: "makecindy/cindy",
    what: "an open-source desktop AI agent application.",
    verdict: "method",
    here: "Inspiration for the product shape — one agent, many tools, a visible trail of steps — which Zin has in its own console: every step is shown with its label, its result and whether it worked.",
    instead: "Nothing is copied and no desktop app is shipped; Zin runs in the browser.",
  },
  {
    id: "youtube",
    aliases: ["youtube", "video", "transcript", "subtitles"],
    what: "watching or transcribing a video.",
    verdict: "built",
    here: "The youtube tool pulls a video's real transcript (with the connected key) and answers from that text; Zin can also generate video with the free video models and cut a film from a story.",
    instead: "It cannot download or re-upload the video itself, and a video with no transcript can only be described from its title and metadata.",
  },
  {
    id: "images_video",
    aliases: ["image", "images", "video generation", "text to image", "text to video", "montage"],
    what: "making pictures and clips.",
    verdict: "built",
    here: "Free image models (Pollinations, Hugging Face), free video models (LTX-2, Wan) and a film cutter that assembles shots with narration and captions, all keyless or on free tiers.",
    instead: "Generation is slow and imperfect, and a clip is seconds long, not a broadcast-quality minute.",
  },
  {
    id: "home_automation",
    aliases: ["home assistant", "iot", "mqtt", "smart home", "raspberry"],
    what: "controlling devices at home.",
    verdict: "no",
    here: "There is no path from a serverless function to a local network device, and MQTT needs a broker that stays online.",
    instead: "Zin writes the automation, the firmware sketch or the Home Assistant config, and checks the logic; the device stays on the user's network.",
  },
];

/** The generic rule, for anything not on the list. */
const GENERIC =
  "On free hosting Zin can: fetch and parse pages, call free public APIs, store text in Postgres, run JavaScript in a sandbox, generate text, images, audio and short video, build a site, and keep notes. " +
  "It cannot: run a native binary, a container or a GPU model; keep a browser session or a login; hold a websocket server or a background job for hours; send email from its own account; or touch a private network. " +
  "If a request needs one of those, say so plainly and offer the part that can be done here.";

function sentence(capability: Capability): string {
  const verdict =
    capability.verdict === "built"
      ? "YES — it runs in Zin today, free, no key"
      : capability.verdict === "method"
        ? "PARTLY — the idea is built into Zin, in its own code"
        : "NO — it cannot run here";
  return [
    `${capability.id}${capability.repo ? ` (${capability.repo})` : ""} — ${capability.what}`,
    `  ${verdict}`,
    `  here: ${capability.here}`,
    capability.instead ? `  limit / what to say instead: ${capability.instead}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Everything, compact — used when the tool is called without a topic. */
export function arsenalText(): string {
  return `${CAPABILITIES.map(sentence).join("\n\n")}\n\n${GENERIC}`;
}

/** The entries that match a topic, or the generic rule plus the index of what exists. */
export function arsenalFor(topic: string): string {
  const needle = (topic ?? "").toLowerCase().replace(/https?:\/\//g, "").replace(/github\.com\//g, "").trim();
  if (!needle) return arsenalText();
  const hits = CAPABILITIES.filter(
    (capability) => capability.aliases.some((alias) => needle.includes(alias) || alias.includes(needle)) || (capability.repo ?? "").toLowerCase().includes(needle),
  );
  if (!hits.length) {
    return `Nothing on the capability map matches “${topic}”.\n\n${GENERIC}\n\nThe map covers: ${CAPABILITIES.map((entry) => entry.id).join(", ")}.`;
  }
  return `${hits.map(sentence).join("\n\n")}\n\n(Say the verdict in the user's language, then the part that can be done here. Do not promise the part that cannot.)`;
}
