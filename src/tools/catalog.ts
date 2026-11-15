import type { KitItem } from "./types";

/* The catalogue of Linux Tools: what runs here (free, keyless, in the Vercel function) and what
   is in the local kit (the heavy, offensive or hardware-bound projects that only make sense on
   your own machine). Every entry credits the project it came from. */

export type ToolInfo = {
  /** command name typed in the terminal */
  id: string;
  name: string;
  /** project this was adapted from */
  source: string;
  sourceUrl: string;
  licence: string;
  group: "Recon" | "Web" | "Network" | "Media" | "Local";
  blurb: string;
  /** the three tiles under the card: what you hand it, what it does, what comes back */
  flow: [string, string, string];
  usage: string;
  sample: string;
  hosted: boolean;
};

export const TOOLS: ToolInfo[] = [
  {
    id: "sherlock",
    name: "Username search",
    source: "sherlock-project / sherlock",
    sourceUrl: "https://github.com/sherlock-project/sherlock",
    licence: "MIT",
    group: "Recon",
    blurb: "One username, checked across 22 public sites — where does this handle exist?",
    flow: ["a username", "checked across 22 public sites", "where that handle exists"],
    usage: "sherlock <username>",
    sample: "sherlock nadihot",
    hosted: true,
  },
  {
    id: "domain",
    name: "Domain footprint",
    source: "smicallef / spiderfoot",
    sourceUrl: "https://github.com/smicallef/spiderfoot",
    licence: "MIT",
    group: "Recon",
    blurb: "DNS records, subdomains from certificate logs, mail provider, web server, robots, security.txt, archive age.",
    flow: ["a domain", "DNS, crt.sh, robots, mail provider", "the footprint, one page"],
    usage: "domain <domain>",
    sample: "domain vercel.com",
    hosted: true,
  },
  {
    id: "crawl",
    name: "Page crawler",
    source: "scrapy / scrapy",
    sourceUrl: "https://github.com/scrapy/scrapy",
    licence: "BSD-3-Clause",
    group: "Web",
    blurb: "Read a page the way a scraper does: title, meta, headings, links, images, e-mails, phones, sitemap.",
    flow: ["a URL", "read the way a scraper reads it", "title, meta, links, mails"],
    usage: "crawl <url>",
    sample: "crawl https://news.ycombinator.com",
    hosted: true,
  },
  {
    id: "http",
    name: "HTTP inspector",
    source: "wireshark / wireshark",
    sourceUrl: "https://github.com/wireshark/wireshark",
    licence: "GPL-2.0",
    group: "Web",
    blurb: "Redirect chain, every response header, cookies, security-header audit and the TLS certificate.",
    flow: ["a URL", "status, headers, redirects", "the raw answer"],
    usage: "http <url>",
    sample: "http https://github.com",
    hosted: true,
  },
  {
    id: "media",
    name: "Media info",
    source: "yt-dlp / yt-dlp",
    sourceUrl: "https://github.com/yt-dlp/yt-dlp",
    licence: "Unlicense",
    group: "Media",
    blurb: "Title, author, duration, thumbnail and format hints for YouTube, TikTok, Vimeo, SoundCloud, X and more.",
    flow: ["a URL", "yt-dlp-style probe", "formats, sizes, durations"],
    usage: "media <url>",
    sample: "media https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    hosted: true,
  },
  {
    id: "host",
    name: "Host check",
    source: "nmap / nmap",
    sourceUrl: "https://github.com/nmap/nmap",
    licence: "NPSL",
    group: "Network",
    blurb: "Addresses, web ports that answer, latency and the service behind each one. Web ports only — no raw scanning from the cloud.",
    flow: ["a host", "TLS, DNS, ports, banners", "what is open, what is not"],
    usage: "host <host>",
    sample: "host example.com",
    hosted: true,
  },
  {
    id: "run",
    name: "Script runner",
    source: "openinterpreter / openinterpreter",
    sourceUrl: "https://github.com/openinterpreter/openinterpreter",
    licence: "AGPL-3.0",
    group: "Local",
    blurb: "JavaScript in a sandboxed frame: no network, no files, no cookies — press Run and read the output.",
    flow: ["JavaScript", "runs in a sandboxed frame, no network", "the output, here"],
    usage: "run",
    sample: "run",
    hosted: true,
  },
  {
    id: "kit",
    name: "Local kit",
    source: "15 local projects",
    sourceUrl: "https://github.com",
    licence: "see each",
    group: "Local",
    blurb: "ComfyUI, LocalAI, FaceFusion, Heretic, RuView, SpiderFoot, Metasploit, OpenClaw — what each needs and how to install it.",
    flow: ["a project name", "what it needs, how to install it", "the command, on your machine"],
    usage: "kit [name]",
    sample: "kit comfyui",
    hosted: true,
  },
];

export const COMMANDS = ["help", "ls", "sherlock", "domain", "crawl", "http", "media", "host", "run", "kit", "clear"] as const;

export function toolById(id: string): ToolInfo | undefined {
  return TOOLS.find((tool) => tool.id === id.toLowerCase());
}

/* ── the local kit ─────────────────────────────────────────────────────────────────── */

export const KIT: KitItem[] = [
  {
    id: "fmod-godot",
    name: "FMOD for Godot 4",
    repo: "https://github.com/jordigulley/fmod_gd4",
    what: "FMOD Studio audio inside Godot 4: banks, event instances, VCAs, a singleton and an editor plugin for event paths. Read on 2026-10-27: Godot 4.4.x, FMOD Engine 2.02, and the readme says plainly it is not feature-complete yet.",
    runs: "Only in a Godot you compile yourself",
    needs: "Godot's source at tag 4.4-stable, the FMOD Engine 2.02 download (free for small projects, its own licence), a C++ toolchain, and fmod.dll + fmodstudio.dll (or libfmod.so + libfmodstudio.so) copied next to the built binary",
    install: "git clone https://github.com/godotengine/godot && cd godot && git checkout tags/4.4-stable && cd modules && git clone https://github.com/jordigulley/fmod_gd4 && scons platform=linuxbsd target=editor  # then copy the FMOD libs beside the binary",
    inside: { label: "Game dev", href: "/gamedev" },
  },

  {
    id: "comfyui",
    name: "ComfyUI",
    repo: "https://github.com/Comfy-Org/ComfyUI",
    what: "Node-graph image and video generation: Stable Diffusion, Flux, WAN, upscalers, ControlNet, LoRA.",
    runs: "Locally on your own GPU",
    needs: "NVIDIA GPU with 6 GB+ VRAM (8–12 GB for HD and video), 20 GB disk, Python 3.10+",
    install: "git clone https://github.com/Comfy-Org/ComfyUI && cd ComfyUI && python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt && python main.py",
    inside: { label: "Image & Video", href: "/studio" },
  },
  {
    id: "localai",
    name: "LocalAI",
    repo: "https://github.com/mudler/LocalAI",
    what: "A drop-in OpenAI-compatible API for local models — chat, embeddings, images, speech — on CPU or GPU.",
    runs: "Self-hosted server",
    needs: "8 GB RAM for small models (Q4 GGUF); a GPU for anything big; Docker or a binary",
    install: "curl https://localai.io/install.sh | sh   # or: docker run -p 8080:8080 localai/localai:latest",
    inside: { label: "AI providers", href: "/router" },
  },
  {
    id: "openinterpreter",
    name: "Open Interpreter",
    repo: "https://github.com/openinterpreter/openinterpreter",
    what: "Lets a model write and run code on your machine — files, shell, browsers — the native agent.",
    runs: "On your computer, with your permissions",
    needs: "Python 3.10+, an API key or a local model; runs commands with YOUR rights, so use a sandbox",
    install: "pip install open-interpreter && interpreter",
    inside: { label: "Agent", href: "/agent" },
  },
  {
    id: "facefusion",
    name: "FaceFusion",
    repo: "https://github.com/facefusion/facefusion",
    what: "Face swap, face enhance and lip-sync for video and photos.",
    runs: "Locally on your own GPU",
    needs: "NVIDIA GPU (4 GB+), CUDA, ~10 GB disk, FFmpeg",
    install: "git clone https://github.com/facefusion/facefusion && cd facefusion && python install.py --onnxruntime cuda && python facefusion.py run",
    inside: { label: "Video editor", href: "/montage" },
  },
  {
    id: "heretic",
    name: "Heretic",
    repo: "https://github.com/p-e-w/heretic",
    what: "Removes the refusal behaviour from a language model by editing its weights (abliteration), fully automatic.",
    runs: "Needs a strong GPU — model surgery, not a web tool",
    needs: "A GPU with 24–80 GB VRAM, PyTorch, the model weights; hours of compute per run",
    install: "git clone https://github.com/p-e-w/heretic && cd heretic && pip install -e . && heretic Qwen/Qwen3-4B-Instruct-2507",
    inside: { label: "Chat", href: "/chat" },
  },
  {
    id: "ruview",
    name: "RuView",
    repo: "https://github.com/ruvnet/RuView",
    what: "Wi-Fi sensing research: reads radio signals from ESP32 nodes for presence and vitals experiments.",
    runs: "Your hardware — ESP32 sensors plus a host",
    needs: "ESP32-S3 boards flashed with the CSI firmware, a 2.4 GHz access point, Python host",
    install: "git clone https://github.com/ruvnet/RuView && cd RuView && see docs/user-guide.md (firmware + host)",
    inside: { label: "Workflows", href: "/flow" },
  },
  {
    id: "spiderfoot",
    name: "SpiderFoot",
    repo: "https://github.com/smicallef/spiderfoot",
    what: "OSINT automation: 200+ modules that map a domain, e-mail or IP across public sources.",
    runs: "Self-hosted (Docker) — heavy, and its modules can be slow or rate-limited",
    needs: "Docker, 2 GB RAM; API keys for some modules",
    install: "docker run -p 5001:5001 smicallef/spiderfoot",
    inside: { label: "Domain footprint", href: "/tools#domain" },
  },
  {
    id: "metasploit",
    name: "Metasploit Framework",
    repo: "https://github.com/rapid7/metasploit-framework",
    what: "Penetration-testing framework: exploits, payloads, scanners, post-exploitation.",
    runs: "Your own lab only — never against systems you do not own or have written permission for",
    needs: "Kali or a Linux VM, Ruby, PostgreSQL; keep it in an isolated lab network",
    install: "Official docs and installers: https://docs.metasploit.com/docs/using-metasploit/getting-started/nightly-installers.html",
    inside: { label: "Host check", href: "/tools#host" },
  },
  {
    id: "nmap",
    name: "Nmap",
    repo: "https://github.com/nmap/nmap",
    what: "The classic port scanner and network mapper (NSE scripts, service and OS detection).",
    runs: "Your machine or your lab",
    needs: "Root for raw sockets and OS detection; a lab network you are allowed to scan",
    install: "sudo apt install nmap   # macOS: brew install nmap",
    inside: { label: "Host check", href: "/tools#host" },
  },
  {
    id: "wireshark",
    name: "Wireshark",
    repo: "https://github.com/wireshark/wireshark",
    what: "Packet capture and protocol analysis for your own traffic.",
    runs: "Desktop app on your machine",
    needs: "Admin/root to capture; an interface in monitor mode for Wi-Fi",
    install: "sudo apt install wireshark   # macOS: brew install --cask wireshark",
    inside: { label: "HTTP inspector", href: "/tools#http" },
  },
  {
    id: "yt-dlp",
    name: "yt-dlp",
    repo: "https://github.com/yt-dlp/yt-dlp",
    what: "Downloads video and audio from 1,800+ sites, and lists every format a link offers.",
    runs: "Anywhere — a single binary",
    needs: "Nothing but the binary; FFmpeg for merging and converting",
    install: "pip install -U yt-dlp   # then: yt-dlp -F <url>  ·  yt-dlp -f 'bv*+ba/b' <url>",
    inside: { label: "Media info", href: "/tools#media" },
  },
  {
    id: "scrapy",
    name: "Scrapy",
    repo: "https://github.com/scrapy/scrapy",
    what: "The Python framework for crawling sites at scale, with pipelines and exports.",
    runs: "Anywhere, Python",
    needs: "Python 3.9+; respect robots.txt and rate limits",
    install: "pip install scrapy && scrapy startproject demo && scrapy crawl demo -O out.json",
    inside: { label: "Page crawler", href: "/tools#crawl" },
  },
  {
    id: "sherlock",
    name: "Sherlock",
    repo: "https://github.com/sherlock-project/sherlock",
    what: "Finds a username across 400+ social networks from the terminal.",
    runs: "Anywhere, Python",
    needs: "Python 3.9+; some sites block datacenter IPs",
    install: "pipx install sherlock-project   # then: sherlock nadihot",
    inside: { label: "Username search", href: "/tools#sherlock" },
  },
  {
    id: "openclaw",
    name: "OpenClaw",
    repo: "https://github.com/openclaw/openclaw",
    what: "A personal AI assistant that lives on your own devices and chats (WhatsApp, Telegram, Slack, Discord, iMessage).",
    runs: "Your computer or a small server, 24/7",
    needs: "Node 24+, an API key or a local model, and the chat accounts you want it to use",
    install: "curl -fsSL https://openclaw.ai/install.sh | bash",
    inside: { label: "Zin Agent", href: "/agent" },
  },
];

export function kitItem(id: string): KitItem | undefined {
  const key = id.trim().toLowerCase();
  return KIT.find((item) => item.id === key) ?? KIT.find((item) => item.name.toLowerCase().replace(/\s+/g, "") === key.replace(/\s+/g, ""));
}
