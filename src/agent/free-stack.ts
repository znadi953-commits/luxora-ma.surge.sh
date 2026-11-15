/* Where to put a thing, for free.
 *
 * People arrive with a project and no budget: "where do I host this", "where do I get a Postgres",
 * "how do I send e-mail without paying". The honest answer is a short list of services that really
 * have a free tier, what that tier is good for, and the link — because the numbers change and the
 * page is the truth, not this file.
 *
 * Two rules for this table:
 *   1. Every entry must be usable without a credit card for the small project the user has.
 *   2. Numbers are described, not promised. The tool tells the model to say "check the page" for
 *      the exact limit, and never to invent a quota.
 *
 * Sources for the shape of the answer: ripienaar/free-for-dev and awesome-selfhosted (categories of
 * free hosting and self-hostable software). Nothing is copied from them; this list is short on
 * purpose and limited to what actually fits a Next.js site with a database.
 */

export type Need = {
  id: string;
  aliases: string[];
  need: string;
  picks: { name: string; free: string; home: string }[];
  note?: string;
};

const NEEDS: Need[] = [
  {
    id: "app",
    aliases: ["host", "hosting", "deploy", "vercel", "netlify", "app", "website", "next.js", "frontend", "static"],
    need: "host a site or a Next.js app",
    picks: [
      { name: "Vercel Hobby", free: "static and serverless functions, a real HTTPS domain, previews per push — fine for a personal or small site; commercial use is against the hobby terms", home: "https://vercel.com/pricing" },
      { name: "Cloudflare Pages", free: "static sites and functions, unlimited requests on the free plan, good for a site that only serves pages", home: "https://pages.cloudflare.com" },
      { name: "GitHub Pages", free: "static files straight from a repository, no functions, no server", home: "https://pages.github.com" },
    ],
    note: "this site runs on the first one, on the free plan",
  },
  {
    id: "database",
    aliases: ["database", "postgres", "postgresql", "sql", "db", "neon", "supabase", "mysql", "sqlite"],
    need: "a Postgres database",
    picks: [
      { name: "Neon", free: "a free plan with a small database that scales to zero when idle — the one this site uses", home: "https://neon.tech/pricing" },
      { name: "Supabase", free: "a free project with Postgres, auth and storage included; it pauses when the project is inactive for a long time", home: "https://supabase.com/pricing" },
      { name: "Turso", free: "SQLite at the edge with a free tier aimed at small apps", home: "https://turso.tech/pricing" },
    ],
  },
  {
    id: "auth",
    aliases: ["auth", "login", "signup", "authentication", "users", "clerk", "auth0"],
    need: "sign-in for users",
    picks: [
      { name: "write it yourself", free: "a session cookie signed with a secret, which is what this site does — a table of users, a hash, an HttpOnly cookie, no third party", home: "/agent" },
      { name: "Supabase Auth", free: "e-mail and social sign-in included in the free project", home: "https://supabase.com/pricing" },
      { name: "Clerk", free: "a free tier for a small number of monthly active users; check the page, the number moves", home: "https://clerk.com/pricing" },
    ],
  },
  {
    id: "email",
    aliases: ["email", "e-mail", "mail", "smtp", "transactional", "resend", "sendgrid"],
    need: "send transactional e-mail",
    picks: [
      { name: "Resend", free: "a free monthly allowance with one custom domain — enough for sign-in links and receipts", home: "https://resend.com/pricing" },
      { name: "Brevo", free: "a free daily allowance and a real SMTP relay", home: "https://www.brevo.com/pricing/" },
      { name: "Amazon SES", free: "cheap rather than free, and the sandbox needs a request: not the place to start", home: "https://aws.amazon.com/ses/pricing/" },
    ],
    note: "never send mail from a personal Gmail account for a product: the deliverability and the terms both break",
  },
  {
    id: "storage",
    aliases: ["storage", "files", "s3", "bucket", "upload", "images", "r2", "cloudinary"],
    need: "store files and images",
    picks: [
      { name: "Cloudflare R2", free: "object storage with a free monthly allowance and no egress fee — the reason to prefer it over S3", home: "https://developers.cloudflare.com/r2/pricing/" },
      { name: "Cloudinary", free: "image hosting plus on-the-fly resizing in one URL, free tier for a small project", home: "https://cloudinary.com/pricing" },
      { name: "Supabase Storage", free: "files next to your database in the same free project", home: "https://supabase.com/pricing" },
    ],
  },
  {
    id: "cron",
    aliases: ["cron", "schedule", "scheduled", "job", "timer", "every day"],
    need: "run something on a schedule",
    picks: [
      { name: "Vercel Cron", free: "cron jobs on the hobby plan, a small number per day", home: "https://vercel.com/docs/cron-jobs" },
      { name: "cron-job.org", free: "a free scheduler that calls one URL on a schedule, no server needed", home: "https://cron-job.org" },
      { name: "GitHub Actions schedule", free: "a workflow on a schedule, minutes from the free monthly allowance", home: "https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows" },
    ],
  },
  {
    id: "queue",
    aliases: ["queue", "redis", "upstash", "rate limit", "background", "worker"],
    need: "a queue or a rate limiter",
    picks: [
      { name: "Upstash Redis", free: "a serverless Redis with a free daily command allowance — the usual choice for a rate limit or a small queue", home: "https://upstash.com/pricing" },
      { name: "Cloudflare KV / Queues", free: "key-value and a queue inside the free Workers plan", home: "https://developers.cloudflare.com/queues/" },
    ],
  },
  {
    id: "search",
    aliases: ["search", "full text", "meilisearch", "algolia", "typesense", "index"],
    need: "search inside your own content",
    picks: [
      { name: "Postgres full-text search", free: "already in your free database: tsvector, a GIN index, done — no second service", home: "https://www.postgresql.org/docs/current/textsearch.html" },
      { name: "Meilisearch (self-hosted)", free: "a binary you run somewhere you already pay for; there is no free hosted tier to rely on", home: "https://www.meilisearch.com" },
    ],
  },
  {
    id: "monitoring",
    aliases: ["monitoring", "errors", "sentry", "logs", "uptime", "alert"],
    need: "know when the site breaks",
    picks: [
      { name: "Sentry", free: "error tracking with a free monthly event allowance", home: "https://sentry.io/pricing/" },
      { name: "Better Stack", free: "uptime monitors and a status page on a free plan", home: "https://betterstack.com/pricing" },
      { name: "Vercel logs", free: "runtime logs of the deployment, included, good enough to start", home: "https://vercel.com/docs/observability" },
    ],
  },
  {
    id: "analytics",
    aliases: ["analytics", "visits", "traffic", "stats", "plausible", "umami"],
    need: "see how many people visit",
    picks: [
      { name: "Vercel Web Analytics", free: "page views without cookies, included in the hobby plan", home: "https://vercel.com/docs/analytics" },
      { name: "Umami (self-hosted)", free: "a small analytics server you run yourself; no free hosted tier to promise", home: "https://umami.is" },
      { name: "Cloudflare Web Analytics", free: "free, no cookies, one script tag", home: "https://www.cloudflare.com/web-analytics/" },
    ],
  },
  {
    id: "domain",
    aliases: ["domain", "dns", "dns record", "cname", "namecheap", "free domain"],
    need: "a domain name",
    picks: [
      { name: "the free subdomain you already get", free: "*.vercel.app, *.pages.dev, *.github.io — a real HTTPS address, no card, and enough for a first launch", home: "/commands" },
      { name: "Cloudflare Registrar", free: "not free, but at cost: you pay the registry price and nothing on top", home: "https://www.cloudflare.com/products/registrar/" },
      { name: "community free-domain programmes (DigitalPlat FreeDomain and similar)", free: "some hand out free subdomains or short domains; they are run by volunteers, so read the terms and expect the address to outlive only as long as the project does", home: "https://github.com/DigitalPlatDev/FreeDomain" },
    ],
    note: "“free domain” offers usually mean a free first year with a paid renewal: read the renewal price before typing a card",
  },
  {
    id: "model",
    aliases: ["llm", "model", "ai", "openai", "gemini", "grok", "api key", "free model", "gpu", "self-host model"],
    need: "a model to call",
    picks: [
      { name: "the free providers this site already routes through", free: "several keyless or free-tier providers behind one router; no key from the user, no card", home: "/router" },
      { name: "run it yourself with Ollama", free: "your own machine, your own GPU — free but not hosted, and never available to a serverless function", home: "https://ollama.com" },
    ],
  },
  {
    id: "video",
    aliases: ["video", "ffmpeg", "edit", "render", "mp4", "stream"],
    need: "make or host video",
    picks: [
      { name: "in the browser", free: "this site records an MP4 from a canvas with MediaRecorder — no server, no ffmpeg, no bill", home: "/films" },
      { name: "Cloudflare Stream", free: "video hosting and encoding, paid (no real free tier): expect a bill the moment it works", home: "https://www.cloudflare.com/products/stream/" },
    ],
  },
];

export const FREE_NEEDS = NEEDS.map((entry) => entry.id);

/** The same table, for the page that shows it: one source, so the site and the agent never disagree. */
export const FREE_STACK: Need[] = NEEDS;

const GENERIC =
  "Ask which of these the project needs before answering with all of them. Say the service, one line on what its free tier is good for, and the link — then say plainly that the exact limits change and the page is the truth. Never quote a quota that is not in this text.";

export function freeStackText(topic: string): string {
  const needle = (topic ?? "").toLowerCase().trim();
  if (!needle) {
    return [
      "FREE STACK — where things go without paying (free tiers only):",
      "",
      ...NEEDS.map((entry) => `- ${entry.id} (${entry.need}): ${entry.picks.map((pick) => pick.name).join(" · ")}`),
      "",
      `(${GENERIC} Ask with a need, e.g. "database" or "email", to get the detail.)`,
    ].join("\n");
  }
  const hits = NEEDS.filter(
    (entry) => entry.aliases.some((alias) => needle.includes(alias) || alias.includes(needle)) || entry.need.includes(needle),
  ).slice(0, 3);
  if (!hits.length) {
    return [
      `Nothing in the free-stack map matches “${topic}”. The map covers: ${NEEDS.map((entry) => entry.id).join(", ")}.`,
      "Say honestly that this one is not mapped, and that a paid service is probably the answer — do not invent a free tier.",
    ].join("\n");
  }
  return [
    ...hits.map((entry) =>
      [
        `${entry.id} — ${entry.need}`,
        ...entry.picks.map((pick) => `  · ${pick.name}: ${pick.free}\n    ${pick.home}`),
        entry.note ? `  ! ${entry.note}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    "",
    `(${GENERIC})`,
  ].join("\n\n");
}
