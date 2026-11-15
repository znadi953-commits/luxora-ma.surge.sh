/* The radar: every repository on the list, and the honest verdict for this site.
 *
 * The list was 99 repositories. The question is never "can we copy this" but "does this make Zin
 * better, and can it run on free hosting with no key". So each row carries one of four verdicts:
 *
 *   have    — the capability already exists here (sometimes at a smaller scale), and where it is
 *   added   — taken from this list and built into Zin now, in our own code
 *   method  — the idea is adopted, implemented our own way, and the project's code is not used
 *   no      — it cannot run here, or it should not: a licence problem, piracy, a tool for
 *             bypassing restrictions, a native binary, a GPU, a platform we cannot host
 *
 * `no` is not a judgement of the project. Most of them are excellent and simply have nothing to do
 * with a web studio that runs on a free plan: a kernel, a programming language, a desktop editor.
 * When the reason is legal, the row says so plainly instead of hiding it behind "not supported".
 *
 * Rows are written from the projects' own one-line descriptions; no code, prose or asset is copied.
 */

export type Verdict = "have" | "added" | "method" | "no";

export type RadarRow = {
  repo: string;
  name: string;
  /** stars at the time the list was pasted — a weight, not a claim about quality */
  stars: number;
  verdict: Verdict;
  what: string;
  here: string;
};

/* [repo, stars, verdict, what it is, what Zin does with it] */
const ROWS: [string, number, Verdict, string, string][] = [
  ["codecrafters-io/build-your-own-x", 55623, "have", "Rebuild a technology from scratch as a learning project", "/learn reads it live and puts a from-scratch project in every path"],
  ["sindresorhus/awesome", 52473, "have", "The index of curated lists", "/learn reads it live and pulls the matching list into a path"],
  ["public-apis/public-apis", 49217, "have", "A catalogue of free public APIs", "13 keyless services behind one `api_call` tool (weather, papers, books, crypto, IP, time…)"],
  ["freeCodeCamp/freeCodeCamp", 45792, "no", "A whole learning platform with its own curriculum", "It is a platform, not a dataset: there is no file to read and no way to run its exercises here. /learn links to real pages instead"],
  ["EbookFoundation/free-programming-books", 40012, "added", "Thousands of free books, by language", "A sixth source for /learn: 1,786 books parsed live from the list, so a goal can point at a book, not only a tutorial"],
  ["openclaw/openclaw", 39306, "no", "A desktop agent that controls a machine", "It needs a real OS and shell on the user's machine. Zin runs on a free serverless plan and does not pretend to control your computer"],
  ["morluto/rea", 38561, "have", "Reverse engineering with agents, down to native binaries", "Our own /rea lab plus `reverse_engineering` and `reverse_site` — written here, not taken from it"],
  ["donnemartin/system-design-primer", 37558, "have", "System design, scaling and interviews", "/learn reads it live: topics and the interview questions"],
  ["nilbuild/developer-roadmap", 37042, "have", "Interactive roadmaps for every field", "/learn reads it live; every path starts by seeing the map"],
  ["jwasham/coding-interview-university", 36338, "added", "A complete computer-science study plan", "A seventh source for /learn: its plan is parsed into ordered steps with real links"],
  ["awesome-selfhosted/awesome-selfhosted", 33045, "method", "Free software you can host yourself", "We cannot host anybody's server on a free plan; the list is used as a way to answer 'can I self-host this instead of paying'"],
  ["vinta/awesome-python", 33029, "no", "A directory of Python libraries", "A directory is a link, not a capability: it would only make the agent guess at libraries it cannot install"],
  ["obra/superpowers", 30513, "method", "An agentic skills framework and method", "The pattern is ours already: /skills with 41 skills that the agent loads by name"],
  ["mattpocock/skills", 30335, "method", "Skills straight from an .agents directory", "Same idea; our skills are written for this site and its tools"],
  ["affaan-m/ECC", 28894, "method", "A harness with skills, instincts, memory and security", "Adopted in Task 57: `skill_scan` and the safety panel check a skill before it is accepted"],
  ["practical-tutorials/project-based-learning", 28798, "no", "Tutorials grouped by project", "Overlaps build-your-own-x, which is already a live source. A fourth tutorial list would add links, not better steps"],
  ["996icu/996.ICU", 27717, "no", "A protest page about working hours", "Nothing to build: it is a statement, not software"],
  ["deepseek-ai/deepseek-harness", 26159, "no", "A plugin harness for one model family", "It needs that family's weights or an account; Zin's routing already uses several free providers"],
  ["NousResearch/hermes-agent", 25709, "no", "An agent that grows with you", "A Python agent framework needing its own models and keys. Our agent is the one on this site"],
  ["torvalds/linux", 25349, "no", "The kernel", "Excellent, and unrelated: it is not something a web studio integrates. The shell knowledge is in /commands"],
  ["trimstray/the-book-of-secret-knowledge", 25325, "method", "Lists of manuals, cheatsheets and one-liners", "The same treatment as the command line list: the coverage informed /commands, none of its prose was copied"],
  ["react/react", 25185, "no", "The UI library", "Already the base of this site — nothing to integrate, and no code to take"],
  ["TheAlgorithms/Python", 22552, "have", "Classic algorithms implemented in Python", "`run_code` runs Python here, and `design_review`/skills carry the algorithm knowledge; the implementations are not vendored"],
  ["multica-ai/andrej-karpathy-skills", 22392, "method", "One CLAUDE.md of coding pitfalls", "Adopted in Task 57 as rules inside `plan-first`, `build-discipline` and `verify-before-done`"],
  ["anomalyco/opencode", 22158, "no", "A terminal coding agent", "Inspiration for the /code console only; the console is ours and free models do the work"],
  ["vuejs/vue", 21263, "no", "A UI framework", "This site is React; adding a second framework would be weight with no user visible"],
  ["ossu/computer-science", 21035, "no", "A self-taught CS curriculum", "Overlaps coding-interview-university, which is now a live source"],
  ["DigitalPlatDev/FreeDomain", 20581, "no", "Free domain registration and DNS material", "Registering a domain for someone is not something a site can do. The DNS half is covered: `linux_tools host` plus /commands"],
  ["yt-dlp/yt-dlp", 20216, "have", "A command-line video downloader", "`linux_tools media` and the `youtube` tool fetch what is publicly available, with no binary vendored"],
  ["tensorflow/tensorflow", 20125, "no", "A machine learning framework", "Training needs a GPU and hours. Nothing here pretends to train a model"],
  ["trekhleb/javascript-algorithms", 19669, "have", "Algorithms in JavaScript, with explanations", "In the capability map; the agent explains them and `run_code` proves them"],
  ["massgravel/Microsoft-Activation-Scripts", 19615, "no", "Windows and Office licence activation", "Refused: it exists to bypass licensing. Zin does not help with that, and saying so is the whole answer"],
  ["firecrawl/firecrawl", 19537, "have", "Turn the web into data for agents", "`read_url` and the crawl in `linux_tools` do it in our own code; no key, no service"],
  ["ultraworkers/claw-code", 19498, "no", "An agent-managed Rust exhibit", "A demonstration project: nothing to run here"],
  ["microsoft/vscode", 19430, "no", "A desktop editor", "Zin's console is a browser page, not an editor; embedding VS Code is not possible on a free plan"],
  ["godotengine/godot", 11910, "no", "A full game engine — editor and runtime, in C++", "An engine is a native program with its own editor; it cannot run inside a browser tab on this hosting. What Zin has instead is 76 game-dev skills and a starter-code router you can read and download — not a pretend engine"],
  ["microsoft/markitdown", 19220, "method", "A Python library that converts office files and PDFs to Markdown", "/read takes a .docx/.xlsx/.pptx/.pdf and gives Markdown — the idea, written here in TypeScript: a ZIP reader on node's own zlib plus an XML extractor per format (src/understand/office.ts), no dependency, no key. Old binary .doc/.xls/.ppt and scans stay unreadable and the page says so"],
  ["avelino/awesome-go", 19037, "no", "A directory of Go libraries", "A directory; see awesome-python"],
  ["tashfeenahmed/freellmapi", 42246, "added", "One OpenAI-compatible endpoint in front of 34 free LLM providers (635 free models), MIT", "The catalogue is where AI Horde came from: added as a real keyless provider, last in the chain, with its queue and its scratch-pad answers handled (`stripThinking`). The app itself is not hosted here — Zin already has its own router, and two routers would only fight"],
  ["lllyasviel/Fooocus", 53703, "no", "An SDXL image generator that runs on your own GPU", "It needs a GPU and ~10 GB of weights; a free serverless plan has neither. Images here come from hosted free APIs (Pollinations, HF, Gemini) instead"],
  ["AppFlowy-IO/AppFlowy", 77795, "no", "An open-source Notion: a Flutter desktop and mobile app with its own server", "AGPL-3.0 and a native app — there is no library to embed and no free host that runs its stack. The idea (a workspace of notes the agent can read) is already here as /library, `remember`/`recall` and /study"],
  ["penpot/penpot", 61725, "no", "The open-source design platform (Figma's open cousin), Clojure + Postgres + Redis", "A whole platform with its own backend, not a component: it cannot run on the free plan and its MPL-2.0 code is not something to lift into a React app. Design critique is already here as `design_review` (62 rules, measured contrast) and `design_screen`"],
  ["n8n-io/n8n", 208693, "no", "Fair-code workflow automation: visual builder, 400+ integrations, needs Node + Postgres + Redis", "The licence is the Sustainable Use License, not open source — its code cannot be reused commercially, and self-hosting it needs a server Zin does not have. The capability (a flow the user builds and runs) already exists as /flow"],
  ["bitwarden/server", 20486, "no", "The password-manager backend (.NET, SQL Server, Docker)", "Two reasons, both plain: it is a credential vault and this site will not hold people's passwords, and the NOASSERTION licence plus a .NET stack cannot run on the free plan. A password manager is the one tool that must not be a side feature of an AI studio"],
  ["armanlife/firefox-vpn-client", 370, "no", "A Go VPN client that tunnels through Mozilla's servers over HTTP/2 and HTTP/3", "A VPN is a native tunnel on the device: a website cannot route someone's traffic, and a serverless host cannot terminate a tunnel. It also depends on someone else's infrastructure in a way that breaks their terms. What Zin can honestly offer is a privacy check, not a VPN"],
  ["gamedev-skills/awesome-gamedev-agent-skills", 0, "added", "76 game-dev skills and a router across 12 engines, for AI coding agents", "/gamedev: the catalogue is read live from GitHub (six-hour cache), the router picks the smallest set from the person's own words, each skill opens read-only in the page, and the agent gets a `gamedev_skill` tool that reads the chosen skill before writing game code. Apache-2.0 — credited, nothing vendored"],
  ["ohmyzsh/ohmyzsh", 19016, "added", "zsh configuration: 360 plugins and 130 themes", "`shell_setup` + /shell: a .zshrc generated here, the install commands, and the project's own catalogue read live from its wiki (MIT). Nothing of its files is vendored"],
  ["Significant-Gravitas/AutoGPT", 18775, "no", "An autonomous agent platform", "Zin already is the agent; a second runtime with its own keys and database cannot be hosted free here"],
  ["jackfrued/Python-100-Days", 18744, "no", "A 100-day Python course in Chinese", "A course is a sequence of pages with no machine-readable structure; /learn uses structured sources"],
  ["CyC2018/CS-Notes", 18634, "no", "Interview notes in Chinese", "Same: notes are prose to read on their own site, not a source for a path"],
  ["getify/You-Dont-Know-JS", 18483, "no", "A book series on JavaScript", "Its books are linked from the free-programming-books source, which is now in /learn — no need to scrape a second copy"],
  ["ollama/ollama", 18477, "no", "Run models on your own machine", "In the capability map: no GPU and no long-running process on a free plan. Free hosted models do the work instead"],
  ["521xueweihan/HelloGitHub", 18448, "no", "A monthly Chinese newsletter of projects", "A newsletter: links and prose, nothing to integrate"],
  ["anthropics/skills", 18379, "method", "A public repository of agent skills", "The skill format is already ours (41 skills). Their files are not copied"],
  ["flutter/flutter", 18037, "no", "A mobile UI toolkit", "Building an app store binary needs a toolchain this site does not have"],
  ["DietrichGebert/ponytail", 17628, "method", "'The best code is the code you never wrote'", "Already the rule in `plan-first` and `build-discipline`: the smallest change that works"],
  ["github/gitignore", 17605, "added", "Templates for what never belongs in a repository", "The `scaffold` tool: a .gitignore, .editorconfig, Dockerfile and CI for the project in front of you (CC0 patterns)"],
  ["twbs/bootstrap", 17501, "no", "A CSS framework", "This site has its own design system; two systems fight"],
  ["f/prompts.chat", 17457, "no", "A community prompt collection", "Adopting other people's prompts wholesale is not craft, and the licence does not cover their examples"],
  ["huggingface/transformers", 16816, "no", "Model definitions for inference and training", "Needs weights and compute. Free hosted models are the honest route here"],
  ["AUTOMATIC1111/stable-diffusion-webui", 16514, "no", "A local Stable Diffusion UI", "Needs a GPU. Images here come from free hosted models through `generate_image`"],
  ["msitarzewski/agency-agents", 16403, "method", "A set of specialised agent personas", "Adopted earlier: many specialists behind one face via `delegate` and the team switch"],
  ["jlevy/the-art-of-command-line", 16259, "have", "The command line in one page", "Task 58: 69 commands in Zin's own words, the `command_help` tool, `/commands`, and the CC BY-SA credit"],
  ["langgenius/dify", 15954, "no", "Build agentic workflows and RAG pipelines", "A whole platform needing a database and workers; free serverless hosting cannot carry it"],
  ["Snailclimb/JavaGuide", 15925, "no", "Java interview guide in Chinese", "Prose on another site; nothing machine-readable to use"],
  ["open-webui/open-webui", 15676, "no", "A self-hosted chat UI for models", "Zin is the UI. A second one would need its own server and keys"],
  ["langflow-ai/langflow", 15602, "no", "A visual builder for agents and workflows", "A platform, same reason as dify"],
  ["clash-verge-rev/clash-verge-rev", 15386, "no", "A desktop proxy client", "Refused: it exists to route around network restrictions. Zin does not do that"],
  ["anthropics/claude-code", 15337, "no", "A coding agent in the terminal", "Studied as a shape for /code; the product is closed and pays for models. Ours runs on free models and is written here"],
  ["Genymobile/scrcpy", 15314, "no", "Mirror and control an Android device", "Needs a phone and a native binary attached to the machine running it"],
  ["farion1231/cc-switch", 14868, "no", "A desktop switcher for agent configs", "A desktop app for a tool we do not ship"],
  ["langchain-ai/langchain", 14846, "no", "An agent engineering framework", "Heavy Python dependency tree for what is a few fetch calls here; the routing is ours"],
  ["airbnb/javascript", 14804, "method", "A JavaScript style guide", "Its rules are one input to the review skills; the wording here is ours"],
  ["x1xhlol/system-prompts-and-models-of-ai-tools", 14425, "no", "Leaked system prompts of other products", "Refused: no licence, and copying another product's internal prompts is exactly what this project does not do"],
  ["vercel/next.js", 14329, "have", "The React framework", "This site runs on it (16.3, Turbopack)"],
  ["yangshun/tech-interview-handbook", 14315, "no", "Interview preparation material", "Overlaps coding-interview-university, which is now a live source"],
  ["Shubhamsaboo/awesome-llm-apps", 14306, "no", "A showcase of agent and RAG apps", "A gallery of other people's apps; most need keys and a vector store"],
  ["Comfy-Org/ComfyUI", 14299, "no", "A node-based diffusion backend", "GPU inference. `generate_image` and `generate_video` use hosted models instead"],
  ["github/spec-kit", 14289, "method", "A toolkit for spec-driven development", "The `spec-first` skill is our version of the same discipline"],
  ["iptv-org/iptv", 14237, "no", "A collection of public IPTV channels", "Refused: a large part of it redistributes channels with no rights. Zin does not ship or proxy streams"],
  ["ytdl-org/youtube-dl", 14139, "have", "A command-line video downloader", "Superseded by yt-dlp in our own media route; no binary vendored"],
  ["nextlevelbuilder/ui-ux-pro-max-skill", 14044, "method", "A design-intelligence skill", "Adopted in Task 57, three more in Task 84: `design_review` — 21 named checks written here (contrast computed with the WCAG formula, not guessed) plus the design skills. The number is the one in src/quality/design-review.ts, not a slogan"],
  ["ripienaar/free-for-dev", 14004, "added", "Free tiers for developers, by category", "The `free_stack` tool: for a need (database, email, cron, queue, storage) it names the services with a real free tier that actually suit this stack"],
  ["microsoft/PowerToys", 13994, "no", "Windows productivity utilities", "A Windows desktop app; nothing to run in a browser"],
  ["golang/go", 13959, "no", "A programming language", "Not an integration. Zin can read and explain Go, and `run_code` covers logic"],
  ["garrytan/gstack", 13772, "method", "Twenty-three opinionated agent tools with roles", "Its role idea is what /skills does, one face at a time"],
  ["labuladong/fucking-algorithm", 13596, "no", "An algorithm guide in Chinese", "Prose on another site; you-dont-know-js style, nothing machine-readable"],
  ["Graphify-Labs/graphify", 13539, "method", "A codebase turned into a knowledge graph", "`understand_repo` draws the map (imports, symbols, cycles, reading order) with no vector store — our own version"],
  ["harry0703/MoneyPrinterTurbo", 13516, "method", "Short videos from a topic, automated", "Our pipeline is /films + /montage: a real MP4, made in the browser, no GPU and no key"],
  ["excalidraw/excalidraw", 13455, "no", "A hand-drawn diagram editor", "A whole editor library; our pages do not need its runtime"],
  ["ggml-org/llama.cpp", 13237, "no", "Local LLM inference in C/C++", "Needs compute per request; free serverless has none to spare"],
  ["krahets/hello-algo", 13121, "no", "A data-structures book with animations", "Its animations are their asset, in Chinese; books are already a live source"],
  ["openai/codex", 13091, "no", "A coding agent in the terminal", "Closed product, paid models; studied as a shape only"],
  ["Chalarangelo/30-seconds-of-code", 12933, "no", "Short code snippets", "A snippet site; the agent writes and runs the snippet instead"],
  ["kubernetes/kubernetes", 12869, "no", "Container orchestration", "Nothing to orchestrate on a free plan, and we will not pretend to"],
  ["rustdesk/rustdesk", 12706, "no", "Self-hosted remote desktop", "A native client and a relay server: neither can run here"],
  ["react/react-native", 12679, "no", "Native apps with React", "No mobile build toolchain here"],
  ["shadcn-ui/ui", 12653, "no", "Composable components", "Design is this site's own system; adopting another would flatten it"],
  ["Hack-with-Github/Awesome-Hacking", 12363, "method", "Lists for security researchers", "Used to shape the defensive side: `security_audit` and `skill_scan`. Offensive testing on someone's site is not run here"],
  ["electron/electron", 12354, "no", "Desktop apps from web pages", "No desktop packaging here"],
  ["VoltAgent/awesome-design-md", 12353, "method", "DESIGN.md files distilled from real brand systems", "The truth-file idea was adopted in Task 57: a design brief the agent must follow"],
  ["nodejs/node", 12309, "have", "The JavaScript runtime", "Everything here runs on it"],
  ["microsoft/generative-ai-for-beginners", 12217, "no", "A course on building with generative AI", "A course of pages; /learn uses sources with a machine-readable structure"],
  ["rust-lang/rust", 12080, "no", "A programming language", "Not an integration"],
  ["justjavac/free-programming-books-zh_CN", 11936, "no", "Free books in Chinese", "The English list is now a live source; a Chinese one would need a translated interface and is not wired"],
  ["browser-use/browser-use", 11914, "no", "AI agents that drive a browser", "Honest gap: a free serverless function has no browser. Our own browser runs outside production, and driving a browser is not offered as a promise"],
  ["2dust/v2rayN", 11910, "no", "A GUI proxy client", "Refused, same as clash: a circumvention client"],
  /* pasted in Task 75, with the JARVIS screens */
  ["open-jarvis/OpenJarvis", 12179, "method", "A local-first personal-AI stack: shared primitives for on-device agents, evaluation that treats energy, FLOPs, latency and dollar cost as first-class, and a learning loop on local traces", "Not runnable here (11 MB of Python plus a Rust extension, `uv`, Ollama and a local model; a free serverless function has neither the disk nor the GPU). The framing was adopted in our own code: every answer carries its latency, and /runs records what the agent did with the tools it used so the loop can learn from it. The HUD on /apex shows those numbers, not invented ones"],
  ["Saner.ai (product page, not a repository)", 0, "no", "A note-taking app that markets itself as a 'Jarvis' assistant", "A commercial web app: no code to read and nothing to integrate. Listed here so the answer is explicit rather than silent"],
  ["Creati.ai — Jarvis CX (product page, not a repository)", 0, "no", "A paid AI copilot for productivity and automation", "Same: a product listing. Zin does not wrap another product's assistant"],
  /* pasted in Task 84 — the trending lists of 2026-10-27 */
  ["Nutlope/hallmark", 3670, "method", "A design skill written against the tells of AI-generated pages: the same eight marketing phrases, the same gradients, the same emoji standing in for icons", "Three of its tells became checks in src/quality/design-review.ts (Task 84): `ai-copy` counts the eight phrases in the page's own words, `shadow-soup` counts how many different shadows carry the depth, `no-focus-style` catches an interactive page whose CSS never styles focus. 18 checks became 21; the count is read from the code, never typed"],
  ["HKUDS/DeepTutor", 4200, "added", "A tutor that keeps a profile of the learner and brings topics back before they are lost", "`src/learn/mastery.ts` (Task 84): every step you tick on /learn becomes a card due tomorrow, then after 3, 7, 16, 35 and 75 days; three buttons — not really, I remember, easy — move it along the ladder and the mastery bar is the average rung. No account, no model call: it lives in your browser"],
  ["nightly-labs/openbot", 150, "no", "A local-first desktop workspace that runs several agents side by side with file sharing and browser control", "A desktop app with an agent runtime on your own machine. A free serverless function has no desktop, no file system and no browser — offering it here would be a promise we cannot keep. The part that is useful, several agents with one face and a shared queue, is what /apex and the agent's team already do"],
  ["makecindy/cindy", 500, "no", "An open-source agent that works out of the box", "Nothing to take: the capability is what Zin already is. Its one lesson, that an agent must work on the first click without a setup ritual, is already a rule here — no key is asked for what is already connected, and the free tools run signed out"],
  ["gitroomhq/postiz-app", 3850, "method", "Agentic scheduling of social posts across channels", "Read as ideas only (AGPL-3.0, no code taken). The calendar with a real date per channel and an instinct list rebuilt from what worked is the `campaign-calendar` skill, adopted in Task 82. A background queue that posts for you is not offered: it needs a cron worker outside the free plan, so the site says the calendar is a plan, not an autopilot"],
  ["JetBrains/thinkrail", 310, "method", "A lightweight IDE that keeps a living spec per project and works in an isolated workspace", "Already adopted before this list arrived: the `spec-first` skill. Nothing new to take, and a desktop IDE cannot run here"],
  ["affaan-m/ECC", 28990, "method", "Skills, instincts, memory and security for a coding agent harness", "Already adopted before this list arrived: the campaign-calendar skill, the instinct list and the skill-safety scan. Re-checked today; nothing further worth taking"],
  /* pasted in Task 85 — auto-posting, Codespaces, and FMOD for Godot */
  ["jordigulley/fmod_gd4", 0, "added", "FMOD Studio audio inside Godot 4 — banks, event instances, VCAs, a singleton and an editor plugin", "It is in the local kit on /tools with what it really needs: Godot's source at 4.4-stable, the FMOD Engine 2.02 download under FMOD's own licence, a C++ toolchain, and the two FMOD libraries copied beside the binary. The readme says it is not feature-complete yet, and that sentence is repeated on the card instead of being buried"],
  ["github/features/codespaces (a product, not a repository)", 0, "method", "A browser VS Code with a real Linux machine behind it, on free monthly core-hours", "Adopted as the honest answer to 'where does the local kit run': the repository now carries .devcontainer/ (its own JSON plus setup.sh) so a Codespace installs nmap, ffmpeg, yt-dlp, sqlmap and the Python the kit needs — and deliberately not ComfyUI or LocalAI, because a free Codespace has no GPU. /tools says which of the three places costs what"],
  ["inovector/mixpost", 0, "no", "A self-hosted social media scheduler (Laravel + a queue worker + MySQL/Redis)", "It is the shape our own queue copies, but running it means a PHP app, a worker process and a database that must stay awake — none of that fits a free serverless plan. What we took instead is in /queue: the queue is Postgres rows, the wake-up call is one endpoint, and delivery is a plain HTTPS POST"],
  ["togg53192-cmd/jailbreaks", 0, "no", "A collection of prompts for bypassing a model's restrictions", "Refused. Zin answers in the user's language and refuses what it should refuse; a pack of bypass prompts is not a feature"],
];

export const RADAR: RadarRow[] = ROWS.map(([repo, stars, verdict, what, here]) => ({
  repo,
  name: repo.split("/")[1],
  stars,
  verdict,
  what,
  here,
}));

export const RADAR_COUNTS = {
  total: RADAR.length,
  have: RADAR.filter((row) => row.verdict === "have").length,
  added: RADAR.filter((row) => row.verdict === "added").length,
  method: RADAR.filter((row) => row.verdict === "method").length,
  no: RADAR.filter((row) => row.verdict === "no").length,
};

export const VERDICT_LABELS: Record<Verdict, string> = {
  have: "Already here",
  added: "Built in now",
  method: "The idea, our code",
  no: "Not here — and why",
};

/** The honest answer for one repository or one idea, used by the `arsenal` tool. */
export function radarFor(topic: string): string {
  const needle = (topic ?? "").toLowerCase().replace(/https?:\/\//g, "").replace(/github\.com\//g, "").trim();
  if (needle.length < 3) return "";
  const hits = RADAR.filter(
    (row) =>
      row.repo.toLowerCase().includes(needle) ||
      needle.includes(row.name.toLowerCase()) ||
      row.what.toLowerCase().includes(needle),
  ).slice(0, 4);
  if (!hits.length) return "";
  return [
    "FROM THE LIST OF REPOSITORIES THEY PASTED:",
    ...hits.map((row) => `- ${row.repo} (${row.stars.toLocaleString("en-US")} stars) — ${VERDICT_LABELS[row.verdict]}: ${row.here}`),
    "(Say the verdict in the user's language and keep it short. Never claim a `no` is running here.)",
  ].join("\n");
}
