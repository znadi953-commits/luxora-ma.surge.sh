/* The scheduler's arithmetic, with no database and no network in it — so it can be tested.
 *
 * Why this file exists at all: a post that goes out by itself needs three things — a queue with a
 * date on each row, something that wakes up and asks "anything due?", and a delivery. The third one
 * costs nothing on the free plan (Telegram, Discord and Slack all take a plain HTTPS request); the
 * second one is the interesting part, and the honest answer is in CRON_NOTES below.
 *
 * Everything here takes `now` as an argument. That is deliberate: a test can move the clock forward
 * a week without waiting a week.
 */

export type ChannelKind = "telegram" | "discord" | "slack" | "webhook" | "sink";

export type Channel = {
  id: string;
  kind: ChannelKind;
  label: string;
  /** the host of the webhook, shown back to the user — never the full URL */
  host: string;
  active: boolean;
  createdAt: string;
};

export type Post = {
  id: string;
  channelId: string;
  channelLabel: string;
  kind: ChannelKind;
  body: string;
  imageUrl: string;
  dueAt: string;
  status: "queued" | "sending" | "sent" | "failed" | "cancelled";
  attempts: number;
  lastError: string;
  sentAt: string | null;
};

const MINUTE = 60_000;
const MAX_CHARS: Record<ChannelKind, number> = {
  telegram: 4096,
  discord: 2000,
  slack: 3000,
  webhook: 8000,
  sink: 8000,
};

export function maxChars(kind: ChannelKind): number {
  return MAX_CHARS[kind] ?? 2000;
}

/* ── when ──────────────────────────────────────────────────────────────────── */

/**
 * What the person typed, as a real date. Accepts "now", "+30m", "+2h", "+3d" and "2026-11-02 09:30"
 * (the site's clock, which is the browser's). Returns null when it cannot be read — a queue that
 * silently stores the wrong hour is worse than one that says "I did not understand".
 */
export function parseWhen(input: string, now = Date.now()): number | null {
  const text = (input ?? "").trim().toLowerCase();
  if (!text || text === "now") return now;
  const relative = /^\+(\d{1,4})\s*(m|min|h|hour|d|day)$/.exec(text);
  if (relative) {
    const amount = Number(relative[1]);
    const unit = relative[2]!;
    const factor = unit.startsWith("m") ? MINUTE : unit.startsWith("h") ? 60 * MINUTE : 86_400_000;
    return now + amount * factor;
  }
  const absolute = /^(\d{4})-(\d{2})-(\d{2})[ t](\d{1,2}):(\d{2})$/.exec(text);
  if (absolute) {
    const [, year, month, day, hour, minute] = absolute;
    const at = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), 0, 0).getTime();
    return Number.isFinite(at) ? at : null;
  }
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dateOnly) {
    const [, year, month, day] = dateOnly;
    return new Date(Number(year), Number(month) - 1, Number(day), 9, 0, 0, 0).getTime();
  }
  return null;
}

export function isDue(post: Pick<Post, "status" | "dueAt">, now = Date.now()): boolean {
  return post.status === "queued" && new Date(post.dueAt).getTime() <= now;
}

/** The rows a wake-up call should take, oldest first, capped. */
export function dueNow(posts: Pick<Post, "id" | "status" | "dueAt">[], now = Date.now(), limit = 10): string[] {
  return posts
    .filter((post) => isDue(post as Post, now))
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
    .slice(0, limit)
    .map((post) => post.id);
}

/** A post that was claimed and never finished comes back after ten minutes instead of vanishing. */
export const STUCK_AFTER_MS = 10 * MINUTE;

export function isStuck(post: Pick<Post, "status" | "dueAt">, now = Date.now()): boolean {
  return post.status === "sending" && new Date(post.dueAt).getTime() + STUCK_AFTER_MS <= now;
}

/* ── where it goes ─────────────────────────────────────────────────────────── */

/**
 * The body of the HTTPS request that actually posts the text. Each platform takes a slightly
 * different shape, and none of them needs a library or a paid plan.
 */
export function deliveryPayload(
  kind: ChannelKind,
  secret: { url: string; chatId?: string },
  post: { body: string; imageUrl: string },
): { url: string; body: string; contentType: string } {
  const text = post.body.slice(0, maxChars(kind));
  if (kind === "telegram") {
    const base = secret.url.replace(/\/+$/, "");
    const chat = encodeURIComponent(secret.chatId ?? "");
    if (post.imageUrl) {
      return {
        url: `${base}/sendPhoto`,
        body: JSON.stringify({ chat_id: chat, photo: post.imageUrl, caption: text.slice(0, 1024) }),
        contentType: "application/json",
      };
    }
    return {
      url: `${base}/sendMessage`,
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: false }),
      contentType: "application/json",
    };
  }
  if (kind === "discord") {
    return { url: secret.url, body: JSON.stringify({ content: text }), contentType: "application/json" };
  }
  if (kind === "slack") {
    return { url: secret.url, body: JSON.stringify({ text }), contentType: "application/json" };
  }
  return {
    url: secret.url,
    body: JSON.stringify({ text, image: post.imageUrl || undefined, from: "Zin" }),
    contentType: "application/json",
  };
}

/* ── what counts as a webhook we are allowed to call ───────────────────────── */

const PRIVATE = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^\[?::1\]?$/,
  /^0\./,
  /\.local$/i,
];

/** Only a public HTTPS address: a scheduler that posts to 127.0.0.1 is a hazard, not a feature. */
export function safeWebhook(url: string): { ok: true; host: string } | { ok: false; why: string } {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return { ok: false, why: "That is not a URL. Paste the whole https:// address of the webhook." };
  }
  if (parsed.protocol !== "https:") return { ok: false, why: "Only https addresses are accepted — a token in clear text over http can be read on the way." };
  if (PRIVATE.some((rule) => rule.test(parsed.hostname))) return { ok: false, why: "That address is on a private network. The scheduler can only reach the public internet." };
  if (url.length > 800) return { ok: false, why: "That URL is too long to be a webhook." };
  return { ok: true, host: parsed.hostname };
}

/* ── the wake-up call, said plainly ────────────────────────────────────────── */

export const CRON_NOTES = [
  {
    where: "Vercel cron (this site's own free plan)",
    how: "A cron job is allowed on the free plan, but only once a day, and Vercel may fire it any time inside the hour you name.",
    cost: "Free",
    catch: "One slot per cron job, so four slots a day = four entries in vercel.json. Nothing repeats faster than daily.",
  },
  {
    where: "GitHub Actions on your own repository",
    how: "A scheduled workflow runs on GitHub's machines and curls this site. The shortest interval GitHub accepts is 5 minutes.",
    cost: "Free on public repositories",
    catch: "Runs can be delayed at busy times, and a repository with no activity for 60 days has its schedule switched off.",
  },
  {
    where: "A phone alarm and one tap",
    how: "The button on this page and the token in it are the same call the crons make — pressing it sends whatever is due.",
    cost: "Free",
    catch: "It is not automatic: it sends when you press it.",
  },
];

/** The two files a person can paste, generated with the account's own token and origin. */
export function cronRecipes(origin: string, token: string): { actions: string; vercel: string } {
  const base = origin.replace(/\/+$/, "");
  const actions = `name: zin-post-queue
on:
  schedule:
    # every 15 minutes; GitHub's own minimum is 5, and it may run a few minutes late
    - cron: "*/15 * * * *"
  workflow_dispatch:
jobs:
  send-due:
    runs-on: ubuntu-latest
    steps:
      - name: Ask Zin to send whatever is due
        run: |
          curl -sS -X POST "${base}/api/publish/due?token=${token}" -H "content-type: application/json" -d '{}'`;
  const vercel = `{
  "crons": [
    { "path": "/api/publish/due?token=${token}", "schedule": "0 9 * * *" },
    { "path": "/api/publish/due?token=${token}", "schedule": "0 13 * * *" },
    { "path": "/api/publish/due?token=${token}", "schedule": "0 18 * * *" }
  ]
}`;
  return { actions, vercel };
}

/** What to tell a person who asks how to get a webhook, without sending them to another site. */
export const SETUP_STEPS: Record<ChannelKind, string[]> = {
  telegram: [
    "In Telegram, talk to BotFather, send /newbot, pick a name and a username; it answers with a token like 123456:AA…",
    "Create a channel (or use one you own) and add your new bot as an administrator with the right to post.",
    "The chat id of a channel is its @username, or the number that starts with -100 — both work here.",
    "Paste the token and the chat id below; from then on a post arrives in that channel.",
  ],
  discord: [
    "Open the channel you want to post in → Edit channel → Integrations → Webhooks → New webhook.",
    "Copy the webhook URL. It looks like https://discord.com/api/webhooks/…",
    "Paste it below. Anyone who has that URL can post to the channel, so treat it like a password.",
  ],
  slack: [
    "In Slack, add an Incoming Webhook to your workspace and choose the channel.",
    "Copy the URL it gives you (https://hooks.slack.com/services/…).",
    "Paste it below. Slack lets you revoke it from the same screen.",
  ],
  webhook: [
    "Any service that accepts a JSON POST works — your own n8n, Make, Zapier, a Cloudflare Worker, an API of your own.",
    "Zin sends a JSON body: from, text, image — content-type application/json.",
    "Paste the https URL below. Only public https addresses are accepted.",
  ],
  sink: ["This one is Zin's own endpoint, used only by the test button. It is not a real channel."],
};

export const KIND_LABEL: Record<ChannelKind, string> = {
  telegram: "Telegram channel",
  discord: "Discord",
  slack: "Slack",
  webhook: "Any webhook",
  sink: "Internal test sink",
};
