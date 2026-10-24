import type { Line, ToolRun } from "./types";
import { fetchText, mapLimit, toolFloor, type Fetched } from "./util";

/* Username search, in the spirit of sherlock (MIT). Sherlock itself opens 400+ sites; from a
   cloud function most of them throttle or block datacenter addresses, so this checks a smaller
   set that answers honestly to a plain HTTP request. A profile that exists answers 200; a
   missing one answers 404 (or an empty API payload). */

type Site = {
  name: string;
  url: (handle: string) => string;
  found: (result: Fetched) => boolean;
  /** how the answer is read, for the "not found" line */
  kind?: string;
};

/* Many big sites answer 200 with a bot challenge instead of a 404 — that is not a profile. */
const CHALLENGE = /client challenge|just a moment|checking your browser|attention required|cf-browser-verification|enable javascript and cookies|are you a robot|verify you are human|recaptcha\/challengepage|recaptchachallengepage|access denied/i;

function blocked(result: Fetched): boolean {
  return result.status === 200 && CHALLENGE.test(result.body.slice(0, 30_000));
}

const page = (name: string, template: (handle: string) => string): Site => ({
  name,
  url: template,
  found: (result) => result.status === 200 && result.body.length > 900 && !blocked(result),
});

const SITES: Site[] = [
  page("GitHub", (h) => `https://github.com/${h}`),
  page("GitLab", (h) => `https://gitlab.com/${h}`),
  page("Codeberg", (h) => `https://codeberg.org/${h}`),
  page("Bitbucket", (h) => `https://bitbucket.org/${h}/`),
  page("Hugging Face", (h) => `https://huggingface.co/${h}`),
  page("PyPI", (h) => `https://pypi.org/user/${h}/`),
  page("npm", (h) => `https://www.npmjs.com/~${h}`),
  page("Docker Hub", (h) => `https://hub.docker.com/v2/users/${h}/`),
  page("DEV Community", (h) => `https://dev.to/${h}`),
  page("Keybase", (h) => `https://keybase.io/${h}`),
  page("Gravatar", (h) => `https://gravatar.com/${h}.json`),
  page("SoundCloud", (h) => `https://soundcloud.com/${h}`),
  page("Vimeo", (h) => `https://vimeo.com/${h}`),
  page("Dribbble", (h) => `https://dribbble.com/${h}`),
  page("Behance", (h) => `https://www.behance.net/${h}`),
  page("Letterboxd", (h) => `https://letterboxd.com/${h}/`),
  page("Last.fm", (h) => `https://www.last.fm/user/${h}`),
  page("Kaggle", (h) => `https://www.kaggle.com/${h}`),
  page("Mastodon", (h) => `https://mastodon.social/@${h}`),
  {
    name: "Hacker News",
    url: (h) => `https://hn.algolia.com/api/v1/users/${h}`,
    found: (result) => result.status === 200 && /"username"/.test(result.body),
    kind: "api",
  },
  {
    name: "Bluesky",
    url: (h) => `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(`${h}.bsky.social`)}`,
    found: (result) => result.status === 200 && /"did"/.test(result.body),
    kind: "api",
  },
  {
    name: "Chess.com",
    url: (h) => `https://api.chess.com/pub/player/${h}`,
    found: (result) => result.status === 200 && /"username"/.test(result.body),
    kind: "api",
  },
  {
    name: "Duolingo",
    url: (h) => `https://www.duolingo.com/2017-06-30/users?username=${encodeURIComponent(h)}`,
    found: (result) => result.status === 200 && /"users"\s*:\s*\[\s*\{/.test(result.body),
    kind: "api",
  },
  {
    name: "Reddit",
    url: (h) => `https://www.reddit.com/user/${h}/about.json`,
    found: (result) => result.status === 200 && /"total_karma"/.test(result.body),
    kind: "api",
  },
  {
    name: "Telegram",
    url: (h) => `https://t.me/${h}`,
    found: (result) => result.status === 200 && /tgme_page_title|tgme_page_extra/.test(result.body),
    kind: "page",
  },
];

export async function runSherlock(input: string): Promise<ToolRun> {
  const handle = input.trim().replace(/^@/, "");
  const started = Date.now();
  if (!/^[a-zA-Z0-9._-]{2,40}$/.test(handle)) {
    return {
      tool: "sherlock",
      title: "Username search",
      ms: 0,
      lines: [
        { k: "title", text: `sherlock ${handle || "(nothing)"}` },
        { k: "err", text: "That is not a username. Use 2–40 letters, digits, dots, dashes or underscores — e.g. sherlock nadihot" },
      ],
    };
  }

  const results = await mapLimit(SITES, 8, async (site) => {
    try {
      const result = await fetchText(site.url(handle), { timeout: 7_000, maxBytes: 60_000 });
      if (blocked(result)) return { site, state: "blocked" as const, status: result.status };
      if (site.found(result)) return { site, state: "found" as const, status: result.status };
      if (result.status === 404 || result.status === 400) return { site, state: "missing" as const, status: result.status };
      return { site, state: "unclear" as const, status: result.status };
    } catch {
      return { site, state: "unclear" as const, status: 0 };
    }
  });

  const found = results.filter((row) => row.state === "found");
  const missing = results.filter((row) => row.state === "missing");
  const blockedSites = results.filter((row) => row.state === "blocked");
  const unclear = results.filter((row) => row.state === "unclear");

  const lines: Line[] = [
    { k: "title", text: `sherlock ${handle}` },
    { k: "sub", text: `${SITES.length} public sites checked · profiles that answer 200 count as found` },
    { k: "sep" },
  ];

  if (found.length) {
    lines.push({ k: "ok", text: `${found.length} profile${found.length === 1 ? "" : "s"} found` });
    for (const row of found) lines.push({ k: "link", text: `${row.site.name.padEnd(14, " ")} ${row.site.url(handle)}`, href: row.site.url(handle) });
  } else {
    lines.push({ k: "warn", text: "No profile answered. Either the handle is free everywhere, or those sites are hiding from this network." });
  }

  if (missing.length) {
    lines.push({ k: "sep" });
    lines.push({ k: "text", text: `Free (404): ${missing.map((row) => row.site.name).join(", ")}` });
  }
  if (unclear.length) {
    lines.push({ k: "text", text: `No clear answer: ${unclear.map((row) => row.site.name).join(", ")}` });
  }
  if (blockedSites.length) {
    lines.push({ k: "warn", text: `Anti-bot page (worth checking by hand): ${blockedSites.map((row) => row.site.name).join(", ")}` });
  }

  lines.push({ k: "sep" });
  lines.push({ k: "text", text: `Only public profile pages were requested — nothing was posted and nothing was logged in.` });
  return { tool: "sherlock", title: `Username search — ${handle}`, ms: toolFloor(started), lines };
}
