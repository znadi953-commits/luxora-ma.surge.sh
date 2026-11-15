/* The Linux arsenal page: one page that takes a person from "I installed Kali" to
 * "the tool I need is installed, and I know what it does and what it costs me if I aim it wrong".
 *
 * Why a page and not a link list: the GitHub topic the person sent (github.com/topics/kali-linux) is
 * 3,855 repositories of links — the biggest ones are offensive tools, ebooks, and a dozen projects
 * that stopped moving in 2024. A list like that answers "what exists", not "what do I do next".
 *
 * So the page is built the way Kali itself is built: by the MENU, not by the star count. Every card
 * below is a Kali category, the apt metapackage that installs that category on a real machine, and
 * the repositories behind it that are still being pushed to — with the star count measured on the
 * date in `MEASURED`, never typed from memory.
 *
 * Three rules this file keeps:
 *   1. A number here was measured by a request, or it is not here.
 *   2. A repository that has not been pushed to in a year is marked stale, not hidden and not
 *      recommended: "installed but old" is a fact a person needs before they trust it.
 *   3. The page is about aiming. Every tool is legal to own and illegal to point at somebody
 *      else's machine without written permission; that is said once, plainly, in one place
 *      (LEGAL) and linked from every card.
 */

export type Repo = {
  /** owner/name on GitHub */
  name: string;
  url: string;
  /** stars, measured — see MEASURED */
  stars: number;
  lang: string | null;
  /** what it does, one line, in the words a person would use */
  what: string;
  /** last push, measured — used to say "stale" honestly */
  pushed: string;
  /** the same tool, as Kali installs it (apt package), when it has one */
  apt?: string;
};

export type Category = {
  id: string;
  /** Kali's own menu name */
  label: string;
  /** the question a person actually has */
  want: string;
  /** the metapackage that installs this whole menu */
  meta: string;
  /** the ten-tool shortcut this category belongs to, if any */
  top10?: boolean;
  repos: Repo[];
  /** the trap: what people get wrong here */
  trap: string;
};

/** When every number on this page was measured. The page prints it. */
export const MEASURED = "2026-10-28";

/** The topic the person sent, measured with the GitHub search API the same day. */
export const TOPIC = {
  slug: "kali-linux",
  url: "https://github.com/topics/kali-linux",
  repositories: 3855,
  /** the twelve biggest, in order, exactly as the topic page ranks them */
  biggest: [
    { name: "0x4m4/hexstrike-ai", stars: 13156, what: "MCP server: hands 150+ Kali tools to an AI agent as callable actions", lang: "Python" },
    { name: "screetsec/TheFatRat", stars: 11566, what: "Payload generator with a menu — the classic beginner's first install", lang: "C" },
    { name: "urbanadventurer/WhatWeb", stars: 6929, what: "Fingerprints what a website is built with, from its own answers", lang: "Ruby" },
    { name: "yeahhub/Hacking-Security-Ebooks", stars: 6528, what: "A folder of security books — reading, not tools", lang: null },
    { name: "techchipnet/CamPhish", stars: 5231, what: "Camera/GPS phishing pages — illegal without consent, listed here for awareness", lang: "HTML" },
    { name: "RaspAP/raspap-webgui", stars: 5229, what: "Turns a Raspberry Pi into a managed Wi-Fi access point", lang: "PHP" },
    { name: "Hack-with-Github/Free-Security-eBooks", stars: 5016, what: "Another books folder, indexed by topic", lang: null },
    { name: "urbanadventurer/Android-PIN-Bruteforce", stars: 4879, what: "Unlocks your own Android phone's PIN by brute force over USB", lang: "Shell" },
    { name: "samsesh/SocialBox-Termux", stars: 4628, what: "Brute-force framework against social accounts — illegal, and does not work", lang: "Shell" },
    { name: "morrownr/USB-WiFi", stars: 4493, what: "Which USB Wi-Fi adapter to buy so monitor mode actually works", lang: null },
    { name: "Lucksi/Mr.Holmes", stars: 4339, what: "OSINT on a name: where it appears across sites", lang: "Python" },
    { name: "arismelachroinos/lscript", stars: 4330, what: "Menu over Wi-Fi attacks — the lazy script, mostly unmaintained", lang: "Shell" },
  ],
};

/** The rungs: from a clean machine to a tool that runs. Each one is a real command. */
export type Rung = { id: string; label: string; want: string; lines: { cmd: string; note: string }[] };

export const LADDER: Rung[] = [
  {
    id: "get",
    label: "01 · Get Kali",
    want: "You have a laptop and nothing installed",
    lines: [
      { cmd: "wsl --install -d kali-linux", note: "Windows 10/11: Kali as a subsystem — no VM, no dual boot, no USB stick. Needs virtualization on (Task Manager → Performance → Virtualization: Enabled)." },
      { cmd: "sudo apt install -y kali-linux-wsl", note: "Inside that WSL session, this metapackage adds the Windows-side helpers (win-kex, the browser bridge)." },
      { cmd: "sudo apt update && sudo apt full-upgrade -y", note: "Always the first command on any Debian box. A tool that fails to start is usually a box that is a year behind." },
    ],
  },
  {
    id: "top10",
    label: "02 · The ten that matter",
    want: "You want the tools installed, not the whole 600-package archive",
    lines: [
      { cmd: "sudo apt install -y kali-tools-top10", note: "Kali's own top ten: nmap, wireshark, burpsuite, metasploit, hydra, john, sqlmap, aircrack-ng, responder, netexec. About 1.5 GB." },
      { cmd: "nmap -sV scanme.nmap.org", note: "The one scan you are allowed to run on somebody else's server: Nmap's own host, published for exactly this." },
    ],
  },
  {
    id: "bench",
    label: "03 · A target you own",
    want: "You want to break something without breaking the law",
    lines: [
      { cmd: "docker run -d -p 3000:3000 bkimminich/juice-shop", note: "OWASP Juice Shop: a modern app with real bugs, on your own machine, on port 3000." },
      { cmd: "sudo apt install -y dvwa", note: "Damn Vulnerable Web App, in the Kali repo. `service apache2 start`, then http://localhost/dvwa." },
      { cmd: "sudo apt install -y metasploit-framework && msfdb init", note: "The framework everyone names. Initialise its database first, or every session list is empty and looks broken." },
    ],
  },
  {
    id: "lab",
    label: "04 · A place to practise",
    want: "You finished the tutorials and want real boxes",
    lines: [
      { cmd: "https://tryhackme.com", note: "Guided rooms, free tier, browser-based — the least friction to a first real shell." },
      { cmd: "https://app.hackthebox.com", note: "Unguided machines once you can move without a walkthrough." },
      { cmd: "https://portswigger.net/web-security", note: "PortSwigger's Web Security Academy: free, and the best explanation of web bugs that exists." },
    ],
  },
];

export const CATEGORIES: Category[] = [
  {
    id: "information-gathering",
    label: "Information gathering",
    want: "What is this thing, before I touch it",
    meta: "kali-tools-information-gathering",
    repos: [
      { name: "OJ/gobuster", url: "https://github.com/OJ/gobuster", stars: 14260, lang: "Go", pushed: "2026-10-28", what: "Busts directories, DNS names and vhosts — the first pass on any web target you own", apt: "gobuster" },
      { name: "urbanadventurer/WhatWeb", url: "https://github.com/urbanadventurer/WhatWeb", stars: 6929, lang: "Ruby", pushed: "2026-04-02", what: "Reads the fingerprint off a site: CMS, server, framework, version", apt: "whatweb" },
      { name: "lanmaster53/recon-ng", url: "https://github.com/lanmaster53/recon-ng", stars: 6020, lang: "Python", pushed: "2026-10-05", what: "A shell of OSINT modules with a database behind it, so a recon run is repeatable", apt: "recon-ng" },
    ],
    trap: "A scan is a request that lands in somebody's log. Only scan hosts you own or hosts that published an invitation (scanme.nmap.org), and keep the rate low enough that you are not the incident.",
  },
  {
    id: "vulnerability",
    label: "Vulnerability analysis",
    want: "Does it already have a known hole",
    meta: "kali-tools-vulnerability",
    repos: [
      { name: "projectdiscovery/nuclei", url: "https://github.com/projectdiscovery/nuclei", stars: 32408, lang: "Go", pushed: "2026-10-28", what: "Runs thousands of community-written checks (YAML) — the current default scanner", apt: "nuclei" },
      { name: "sullo/nikto", url: "https://github.com/sullo/nikto", stars: 10810, lang: "Perl", pushed: "2026-10-26", what: "The old web server scanner: misconfigurations, default files, old banners", apt: "nikto" },
    ],
    trap: "A scanner finding is a hypothesis, not a bug. Nuclei is loud and its templates are uneven: confirm by hand, or you will report a false positive to a client and lose the client.",
  },
  {
    id: "web",
    label: "Web applications",
    want: "The app is the target",
    meta: "kali-tools-web",
    top10: true,
    repos: [
      { name: "sqlmapproject/sqlmap", url: "https://github.com/sqlmapproject/sqlmap", stars: 38811, lang: "Python", pushed: "2026-10-27", what: "Finds and exploits SQL injection, then dumps the database", apt: "sqlmap" },
      { name: "swisskyrepo/PayloadsAllTheThings", url: "https://github.com/swisskyrepo/PayloadsAllTheThings", stars: 82172, lang: "Python", pushed: "2026-08-27", what: "The payload encyclopaedia — every web class, with the bypass that goes with it" },
      { name: "zaproxy/zaproxy", url: "https://github.com/zaproxy/zaproxy", stars: 16060, lang: "Java", pushed: "2026-10-28", what: "The free proxy that sits between you and the app and records everything", apt: "zaproxy" },
    ],
    trap: "SQL injection on a production database is a data-loss event waiting to happen. Point sqlmap at the lab instance; on a client's box ask for a staging copy in writing.",
  },
  {
    id: "passwords",
    label: "Password attacks",
    want: "How are the passwords stored, and how fast does that fall",
    meta: "kali-tools-passwords",
    top10: true,
    repos: [
      { name: "hashcat/hashcat", url: "https://github.com/hashcat/hashcat", stars: 27170, lang: "C", pushed: "2026-10-28", what: "Offline hash cracking on the GPU — the fastest there is", apt: "hashcat" },
      { name: "openwall/john", url: "https://github.com/openwall/john", stars: 13829, lang: "C", pushed: "2026-10-11", what: "John the Ripper jumbo: format autodetection and rules", apt: "john" },
      { name: "vanhauser-thc/thc-hydra", url: "https://github.com/vanhauser-thc/thc-hydra", stars: 12440, lang: "C", pushed: "2026-07-30", what: "Online guessing across 50+ protocols — loud, slow, and account-locking", apt: "hydra" },
    ],
    trap: "Hydra against a live login is a denial of service with extra steps: it locks accounts and fills the logs. Offline cracking (hashcat) is the part you can do freely — and it is what tells a client their password policy is or is not enough.",
  },
  {
    id: "wireless",
    label: "Wireless",
    want: "Wi-Fi, on a network you are allowed to test",
    meta: "kali-tools-wireless",
    top10: true,
    repos: [
      { name: "aircrack-ng/aircrack-ng", url: "https://github.com/aircrack-ng/aircrack-ng", stars: 7823, lang: "C", pushed: "2026-10-09", what: "Capture the handshake, crack the key — the whole Wi-Fi suite", apt: "aircrack-ng" },
      { name: "morrownr/USB-WiFi", url: "https://github.com/morrownr/USB-WiFi", stars: 4493, lang: null, pushed: "2026-10-27", what: "Which adapter to buy: a card that cannot enter monitor mode makes the rest of this menu useless" },
    ],
    trap: "The first purchase matters more than any command: most laptop Wi-Fi cards cannot do monitor mode or injection on Linux. Check the chipset (Atheros/Ralink/MediaTek) before you buy.",
  },
  {
    id: "sniffing",
    label: "Sniffing & spoofing",
    want: "What is actually crossing the wire",
    meta: "kali-tools-sniffing-spoofing",
    top10: true,
    repos: [
      { name: "mitmproxy/mitmproxy", url: "https://github.com/mitmproxy/mitmproxy", stars: 46458, lang: "Python", pushed: "2026-10-27", what: "Intercepts HTTPS with a certificate you install, and lets you edit the traffic", apt: "mitmproxy" },
      { name: "bettercap/bettercap", url: "https://github.com/bettercap/bettercap", stars: 20214, lang: "Go", pushed: "2026-10-26", what: "One tool for ARP/DNS spoofing, Wi-Fi, BLE and HID — the Swiss army knife of the LAN", apt: "bettercap" },
    ],
    trap: "Certificate pinning beats mitmproxy. On a modern phone app, the interception fails until the client either disables pinning or you have the app's own key — that is the finding, not a tooling problem.",
  },
  {
    id: "post-exploitation",
    label: "Post-exploitation",
    want: "I am in a shell — what now",
    meta: "kali-tools-post-exploitation",
    repos: [
      { name: "peass-ng/PEASS-ng", url: "https://github.com/peass-ng/PEASS-ng", stars: 20735, lang: "C#", pushed: "2026-10-28", what: "LinPEAS/WinPEAS: enumerates every privilege-escalation path on the box, colour-coded", apt: "peass" },
      { name: "rebootuser/LinEnum", url: "https://github.com/rebootuser/LinEnum", stars: 8068, lang: "Shell", pushed: "2023-09-06", what: "The older Linux enumeration script — one file, no dependencies", apt: "linenum" },
      { name: "The-Z-Labs/linux-exploit-suggester", url: "https://github.com/The-Z-Labs/linux-exploit-suggester", stars: 6647, lang: "Shell", pushed: "2026-10-20", what: "Reads the kernel version and names the local exploits that apply" },
    ],
    trap: "A kernel exploit can crash the box. On a real engagement that is an outage you caused — check the client's rules of engagement before you run anything that reboots a server.",
  },
  {
    id: "reverse-engineering",
    label: "Reverse engineering",
    want: "There is a binary, and no source",
    meta: "kali-tools-reverse-engineering",
    repos: [
      { name: "radareorg/radare2", url: "https://github.com/radareorg/radare2", stars: 25197, lang: "C", pushed: "2026-10-28", what: "Disassemble, patch, debug — the free IDA alternative, scriptable", apt: "radare2" },
      { name: "gchq/CyberChef", url: "https://github.com/gchq/CyberChef", stars: 36238, lang: "JavaScript", pushed: "2026-10-23", what: "GCHQ's recipe box for encoding, encryption and data — runs in a browser, offline", apt: "cyberchef" },
    ],
    trap: "A disassembly without the structure around it is noise: find the entry point and the strings first, then read the functions where the strings are used.",
  },
  {
    id: "osint",
    label: "OSINT",
    want: "A name, a username, an email — where does it appear",
    meta: "kali-tools-information-gathering",
    repos: [
      { name: "sherlock-project/sherlock", url: "https://github.com/sherlock-project/sherlock", stars: 95139, lang: "Python", pushed: "2026-10-28", what: "One username across 400+ sites, with the profile URLs it found", apt: "sherlock" },
      { name: "megadose/holehe", url: "https://github.com/megadose/holehe", stars: 15428, lang: "Python", pushed: "2024-09-10", what: "Which sites already have an account for an email — via the sites' own recovery forms", apt: "holehe" },
      { name: "Lucksi/Mr.Holmes", url: "https://github.com/Lucksi/Mr.Holmes", stars: 4339, lang: "Python", pushed: "2026-02-21", what: "A menu over username, IP and phone lookups" },
    ],
    trap: "OSINT on a private person is the fastest way to break a law you did not read. On an engagement it is scoped to the client's own domain and named people, in the contract.",
  },
  {
    id: "wordlists",
    label: "Wordlists",
    want: "Every tool above needs a list, and the list is the quality",
    meta: "wordlists",
    repos: [
      { name: "danielmiessler/SecLists", url: "https://github.com/danielmiessler/SecLists", stars: 74420, lang: "PHP", pushed: "2026-10-28", what: "The companion: usernames, passwords, directories, payloads — about 3 GB", apt: "seclists" },
    ],
    trap: "A 3 GB list is not a better list. 10k rockyou lines with the right rules beats a full dump that locks the account on the fourth try.",
  },
  {
    id: "ai-agents",
    label: "AI agents over the toolkit",
    want: "Let a model drive the tools, with you approving each step",
    meta: "",
    repos: [
      { name: "0x4m4/hexstrike-ai", url: "https://github.com/0x4m4/hexstrike-ai", stars: 13156, lang: "Python", pushed: "2026-08-03", what: "MCP server exposing 150+ Kali tools to Claude/Cursor — the newest thing in the topic" },
    ],
    trap: "An agent that can run nmap can run rm. Give it a container, a target list, and a human on the approve button — never a shell on the machine you work from.",
  },
];

/** What is legal, said once, in the place people will actually read it. */
export const LEGAL = {
  title: "Aim is the whole law",
  line: "Owning these tools is legal everywhere. Pointing one at a machine you do not own, or have no written permission to test, is a criminal offence — in Morocco, loi 07-03 on cybercrime, and the same shape of law in the EU (directive 2013/40) and the US (CFAA).",
  safe: [
    "scanme.nmap.org — Nmap's own host, published so people can practise",
    "Your own machine, your own LAN, your own VPS",
    "A lab: Juice Shop, DVWA, Metasploitable, a TryHackMe room",
    "A client's system, in writing, with dates and a scope",
  ],
};

/** The voices the face can borrow. All keyless, all real, all measured on this build. */
export const VOICES = [
  /* T126: the owner chose Amina after hearing six voices on the same paragraph. T164: she reads
     standard Arabic now — the page speaks the site's three languages, never Darija. */
  { id: "ar-DZ-AminaNeural", label: "Amina", note: "arabe · voix féminine", gender: "f" },
  { id: "ar-DZ-IsmaelNeural", label: "Ismael", note: "arabe · voix masculine", gender: "m" },
  { id: "ar-MA-JamalNeural", label: "Jamal", note: "arabe · grave", gender: "m" },
  { id: "ar-MA-MounaNeural", label: "Mouna", note: "arabe · claire", gender: "f" },
  { id: "en-US-ChristopherNeural", label: "Christopher", note: "english · deep", gender: "m" },
  { id: "en-US-GuyNeural", label: "Guy", note: "english · american", gender: "m" },
];

/** The lines the face says when a person presses a button. Written to be READ, not to be parsed. */
export const LINES: { id: string; say: string; lang: "arabe" | "english"; text: string }[] = [
  {
    id: "salam",
    say: "مرحبا",
    lang: "arabe",
    text: "مرحباً، أنا هولو زين. هذه صفحة كالي داخل زين: كل قسم فيها يحمل الأمر الذي يثبّت أدواته، والمزالق التي يقع فيها المبتدئ. قل لي من أين تريد أن تبدأ، وأنا أساعدك.",
  },
  {
    id: "bda",
    say: "من أين أبدأ",
    lang: "arabe",
    text: "إن لم تكن كالي مثبتة عندك، ابدأ بـ WSL على ويندوز: wsl --install -d kali-linux. بعدها ثبّت kali-tools-top10. وإن أردت التجربة دون أن تخسر شيئاً، اعمل على Juice Shop داخل docker، على جهازك نفسه.",
  },
  {
    id: "9anoun",
    say: "هل هذا قانوني",
    lang: "arabe",
    text: "الأدوات كلها قانونية. المشكلة في الهدف: إذا فحصت جهازاً لا تملك حق فحصه فهذا اعتداء. افحص جهازك فقط، أو scanme.nmap.org، أو مختبراً مثل TryHackMe.",
  },
  {
    id: "wifii",
    say: "wifi",
    lang: "arabe",
    text: "لتشتغل بـ aircrack-ng تحتاج بطاقة Wi-Fi تقبل وضع المراقبة. أكثر بطاقات الحواسيب لا تقبله. تحقق من الشريحة قبل الشراء: Atheros أو Ralink أو MediaTek. هذه النقطة تسبق أي أمر.",
  },
  {
    id: "agent",
    say: "agent",
    lang: "english",
    text: "HexStrike is an MCP server that hands an agent more than a hundred and fifty Kali tools. Good — but give it a container, a written list of targets, and one person approving every step. Never give it a shell on the machine you work from.",
  },
];
