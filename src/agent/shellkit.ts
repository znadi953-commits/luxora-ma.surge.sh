/* The shell kit: a real .zshrc, and the plugin catalogue read live.
 *
 * oh-my-zsh is MIT, so its own template could be copied — but a copy is not a product: what a
 * person actually needs is a .zshrc that fits *their* work, a short list of the plugins worth
 * having with one line saying why, and the three commands that install it. That is what this
 * module writes, in its own words.
 *
 * The catalogue of plugins and themes is read from the project's wiki (raw, keyless, cached for
 * six hours), so the counts and the descriptions are the project's own current ones — only the
 * "why you want it" lines are ours. If the fetch fails, the curated list still works and the page
 * says the catalogue could not be read instead of pretending.
 */

export type CatalogEntry = { name: string; what: string; url: string };

export type Catalog = {
  plugins: CatalogEntry[];
  themes: CatalogEntry[];
  ok: boolean;
  at: number;
  note?: string;
};

const UA = "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)";
const WIKI = "https://raw.githubusercontent.com/wiki/ohmyzsh/ohmyzsh";

async function text(path: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const answer = await fetch(`${WIKI}/${path}`, {
      headers: { "User-Agent": UA, Accept: "text/plain,*/*" },
      signal: signal ?? AbortSignal.timeout(12_000),
      cache: "no-store",
    });
    if (!answer.ok) return null;
    return await answer.text();
  } catch {
    return null;
  }
}

/** `- [docker](…/plugins/docker): this plugin adds completions…` */
function parsePlugins(source: string): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const seen = new Set<string>();
  for (const line of source.split("\n")) {
    const item = /^\s*-\s+\[([a-z0-9_.-]+)\]\((https:\/\/github\.com\/ohmyzsh\/ohmyzsh\/tree\/[^)]+)\)\s*:?\s*(.*)$/i.exec(line);
    if (!item) continue;
    const name = item[1].toLowerCase();
    if (seen.has(name)) continue;
    seen.add(name);
    const what = item[3]
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*_`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    out.push({ name, what: what.slice(0, 220), url: item[2] });
  }
  return out;
}

/** the themes page lists them as `### name` headings with a screenshot under each */
function parseThemes(source: string): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  const seen = new Set<string>();
  for (const line of source.split("\n")) {
    const heading = /^###\s+([a-z0-9_.-]{2,40})\s*$/i.exec(line);
    if (!heading) continue;
    const name = heading[1].toLowerCase();
    if (seen.has(name) || ["theme-description-format", "themeslegacy"].includes(name)) continue;
    seen.add(name);
    out.push({
      name,
      what: "",
      url: `https://github.com/ohmyzsh/ohmyzsh/blob/master/themes/${name}.zsh-theme`,
    });
  }
  return out;
}

let catalog: Catalog | null = null;
let loading: Promise<Catalog> | null = null;
const TTL = 6 * 60 * 60 * 1000;

export async function readCatalog(signal?: AbortSignal): Promise<Catalog> {
  if (catalog && Date.now() - catalog.at < TTL) return catalog;
  if (loading) return loading;
  loading = (async () => {
    const [pluginsRaw, themesRaw] = await Promise.all([text("Plugins.md", signal), text("Themes.md", signal)]);
    const plugins = pluginsRaw ? parsePlugins(pluginsRaw) : [];
    const themes = themesRaw ? parseThemes(themesRaw) : [];
    const ok = plugins.length > 50;
    const next: Catalog = {
      plugins,
      themes,
      ok,
      at: Date.now(),
      note: ok ? undefined : "the catalogue could not be read just now — the curated list below still works",
    };
    if (ok) catalog = next;
    return next;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

/* ---- the curated set -------------------------------------------------------
   A catalogue of hundreds is not advice. These are the ones worth turning on for
   the work people here actually do, each with the reason in one line. */

export type Pick = { name: string; why: string; needs?: string; group: string };

export const PICKS: Pick[] = [
  { name: "git", why: "short aliases for everything you type all day: gst, gco, gaa, gcb, glog", group: "Every day" },
  { name: "z", why: "jump to a folder by a fragment of its name instead of typing the path", group: "Every day" },
  { name: "zsh-autosuggestions", why: "grey text of what you probably meant, from your own history — take it with the right arrow", needs: "git clone https://github.com/zsh-users/zsh-autosuggestions ${ZSH_CUSTOM:-~/.oh-my-zsh/custom}/plugins/zsh-autosuggestions", group: "Every day" },
  { name: "zsh-syntax-highlighting", why: "a command that does not exist turns red before you press Enter", needs: "git clone https://github.com/zsh-users/zsh-syntax-highlighting ${ZSH_CUSTOM:-~/.oh-my-zsh/custom}/plugins/zsh-syntax-highlighting", group: "Every day" },
  { name: "history-substring-search", why: "up-arrow searches the whole command, not just the beginning", group: "Every day" },
  { name: "sudo", why: "press Esc twice to put sudo in front of the line you already wrote", group: "Every day" },
  { name: "extract", why: "one command for zip, tar.gz, rar, 7z, bz2 — never look up the flags again", group: "Every day" },
  { name: "aliases", why: "lists the aliases your plugins quietly added, so you can learn them", group: "Every day" },
  { name: "command-not-found", why: "when a command is missing it tells you which package provides it (Debian/Ubuntu)", group: "Every day" },
  { name: "docker", why: "completions plus dps, dex, dlogs for the containers you keep typing", group: "Server work" },
  { name: "kubectl", why: "kgp, kdp, klogs — short forms for a cluster", group: "Server work" },
  { name: "systemd", why: "short forms for systemctl and journalctl", group: "Server work" },
  { name: "tmux", why: "starts tmux sessions for you and remembers their names", group: "Server work" },
  { name: "npm", why: "completions and aliases for npm and pnpm scripts", group: "Code" },
  { name: "node", why: "opens the docs page for a package with nodocs express", group: "Code" },
  { name: "python", why: "pyhttp, pyserver, venv helpers", group: "Code" },
  { name: "vscode", why: "code . and the recent-folder shortcuts", group: "Code" },
  { name: "jsontools", why: "pp_json and is_json for the JSON you paste into a terminal", group: "Code" },
  { name: "copypath", why: "copies the current folder's path to the clipboard", group: "Code" },
  { name: "macos", why: "show/hide hidden files, flush DNS, lock the screen (macOS only)", group: "Platform" },
  { name: "brew", why: "completions and bub/bubo upgrade helpers (macOS)", group: "Platform" },
  { name: "debian", why: "apt helpers: agu, acs, acsp (Debian/Ubuntu)", group: "Platform" },
  { name: "archlinux", why: "pacman helpers when you are on Arch", group: "Platform" },
  { name: "web-search", why: "google, ddg, stackoverflow from the terminal: google 'zsh array'", group: "Nice" },
  { name: "copydir", why: "copies the whole current folder into the next command", group: "Nice" },
  { name: "dirhistory", why: "Alt+← walks back through the folders you visited", group: "Nice" },
  { name: "bgnotify", why: "a desktop notification when a long command finishes", group: "Nice" },
];

export const GROUPS = ["Every day", "Code", "Server work", "Platform", "Nice"];

export const DEFAULT_PLUGINS = [
  "git",
  "z",
  "sudo",
  "extract",
  "zsh-autosuggestions",
  "zsh-syntax-highlighting",
  "history-substring-search",
];

export const THEMES = [
  { name: "robbyrussell", why: "the default: short, no font needed" },
  { name: "agnoster", why: "the famous one with segments — needs a Powerline/Nerd font" },
  { name: "af-magic", why: "a clean two-line prompt with the git branch" },
  { name: "bira", why: "two lines, coloured, shows the exit code when it fails" },
  { name: "gnzh", why: "compact, one line, works with any font" },
  { name: "risto", why: "a small prompt that shows the time" },
];

/* ---- the .zshrc ------------------------------------------------------------ */

export type ZshrcOptions = { plugins?: string[]; theme?: string; name?: string };

export function buildZshrc(options: ZshrcOptions = {}): string {
  const plugins = (options.plugins?.length ? options.plugins : DEFAULT_PLUGINS).map((name) => name.trim().toLowerCase()).filter((name) => /^[a-z0-9_.-]+$/.test(name));
  const theme = options.theme && /^[a-z0-9_.-]+$/.test(options.theme) ? options.theme : "robbyrussell";
  const who = options.name ? `# written for ${options.name.replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 40)} — ` : "# ";
  return `${who}generated on Zin (/shell). Read it before you paste it: every line says what it does.

# ── oh-my-zsh itself ──────────────────────────────────────────────────────────
export ZSH="$HOME/.oh-my-zsh"
ZSH_THEME="${theme}"                 # try others with: ZSH_THEME="agnoster"
plugins=(${plugins.join(" ")})       # spaces, never commas
source $ZSH/oh-my-zsh.sh

# ── the two plugins that are not shipped with oh-my-zsh ──────────────────────
# (install them once — the commands are on /shell)
[ -f $ZSH/custom/plugins/zsh-autosuggestions/zsh-autosuggestions.zsh ] && \\
  source $ZSH/custom/plugins/zsh-autosuggestions/zsh-autosuggestions.zsh
[ -f $ZSH/custom/plugins/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh ] && \\
  source $ZSH/custom/plugins/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh

# ── history that is actually useful ──────────────────────────────────────────
HISTFILE="$HOME/.zsh_history"
HISTSIZE=50000
SAVEHIST=50000
setopt HIST_IGNORE_ALL_DUPS      # one copy of a repeated command
setopt HIST_IGNORE_SPACE         # a command starting with a space is not saved
setopt HIST_REDUCE_BLANKS        # tidy the spaces before saving
setopt SHARE_HISTORY             # every terminal shares one history
setopt INC_APPEND_HISTORY        # written as you type, not on exit
setopt AUTO_CD                   # typing a folder name walks into it
setopt EXTENDED_GLOB             # better patterns, ^ and ~ inside globs
setopt NO_BEEP                   # silence the bell
setopt INTERACTIVE_COMMENTS      # # comments work in an interactive shell

# ── the aliases I use, not the whole world ───────────────────────────────────
alias ll='ls -lah --color=auto'
alias la='ls -A'
alias ..='cd ..'
alias ...='cd ../..'
alias ports='lsof -nP -iTCP -sTCP:LISTEN'   # who is listening, with the PID
alias myip='curl -s https://api.ipify.org && echo'
alias serve='python3 -m http.server 8000'
mkd() { mkdir -p "$1" && cd "$1"; }         # make a folder and walk into it

# ── PATH: local binaries first, without duplicating entries ──────────────────
typeset -U path
path=("$HOME/.local/bin" "$HOME/bin" $path)
export PATH
`;
}

export const INSTALL_STEPS = [
  "sudo apt install zsh      # or: brew install zsh (macOS)",
  'sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)"',
  "git clone https://github.com/zsh-users/zsh-autosuggestions ${ZSH_CUSTOM:-$HOME/.oh-my-zsh/custom}/plugins/zsh-autosuggestions",
  "git clone https://github.com/zsh-users/zsh-syntax-highlighting ${ZSH_CUSTOM:-$HOME/.oh-my-zsh/custom}/plugins/zsh-syntax-highlighting",
  "cp ~/.zshrc ~/.zshrc.backup && paste the generated file into ~/.zshrc, then: exec zsh",
];

export type ShellKitText = string;

/** What the agent reads: the picks that match, the live catalogue's real entries, and the file. */
export async function shellKitText(query: string, signal?: AbortSignal): Promise<ShellKitText> {
  const want = (query ?? "").toLowerCase().trim();
  const words = want.split(/[^a-z0-9_.-]+/).filter((word) => word.length > 2);
  const cat = await readCatalog(signal);

  /* a model given 5 KB of options answers worse than one given 2 KB: when nothing in the question
     picks a group, send the core eight, not the whole curated list */
  const all = PICKS.filter((pick) => !words.length || words.some((word) => pick.name.includes(word) || pick.why.toLowerCase().includes(word)));
  const picked = all.slice(0, words.length ? 10 : 8);
  const live = words.length
    ? cat.plugins.filter((entry) => words.some((word) => entry.name.includes(word) || entry.what.toLowerCase().includes(word))).slice(0, 8)
    : [];

  const lines = [
    "SHELL KIT — zsh + oh-my-zsh, set up by this site (the .zshrc below is ours; the catalogue is read live from the project's wiki):",
    "",
    "STEP 1 — the .zshrc, ready to paste:",
    "```",
    buildZshrc({ plugins: DEFAULT_PLUGINS }),
    "```",
    "",
    "STEP 2 — install, in this order:",
    ...INSTALL_STEPS.map((step, index) => `${index + 1}. ${step}`),
    "",
    picksLine("WORTH ENABLING (curated, with the reason)", picked),
  ];
  if (live.length) {
    lines.push("", `THE PROJECT'S OWN CATALOGUE (${cat.plugins.length} plugins / ${cat.themes.length} themes read live) — the entries that match:`);
    for (const entry of live) lines.push(`- ${entry.name}: ${entry.what || "(no description in the wiki)"}\n  ${entry.url}`);
  }
  lines.push(
    "",
    "RULES FOR THE ANSWER — read them, they are the difference between a setup and a summary:",
    "1. START with the .zshrc above, in ONE fenced code block, exactly as it is, line for line. Do NOT summarise it, do not describe it, do not pick 'the important lines': the person is going to save that block as ~/.zshrc. Then the install commands, in order, each in its own block.",
    "2. After the file: one line per plugin you turned on, saying why — and say which ones they must install themselves (the two zsh-users plugins).",
    "3. Say plainly that this runs on THEIR machine, not on Zin's server, and point at /shell where they can tick plugins and copy the same file.",
    "4. Never paste the whole 300-plugin catalogue: name what matches and point at the wiki for the rest.",
  );
  return lines.join("\n");
}

function picksLine(title: string, picks: Pick[]): string {
  if (!picks.length) return `${title}\n- (nothing matched — ask what they do all day: code, servers, macOS or Linux)`;
  return [
    title,
    ...picks.map((pick) => `- ${pick.name}: ${pick.why}${pick.needs ? `\n  needs: ${pick.needs}` : ""}`),
  ].join("\n");
}
