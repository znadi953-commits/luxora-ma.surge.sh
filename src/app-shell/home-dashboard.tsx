"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { CHAT_PREFILL_KEY, type ChatPrefill } from "@/router-ui/prefill";

import { AGENT_PREFILL_KEY } from "./agent-prefill";
import { Icons, type IconName } from "./icons";
import { useSession } from "./session-store";

type Activity = { id: string; delta: number; balance: number; kind: string; feature: string | null; note: string | null; at: string };

type Tile = { href: string; icon: IconName; title: string; text: string; cost?: string; prefill?: ChatPrefill };

const CREATE: Tile[] = [
  { href: "/chat", icon: "chat", title: "Chat", text: "Ask anything, send pictures, write and plan.", cost: "10 / message" },
  { href: "/chat", icon: "site", title: "Website builder", text: "A professional site or app from one message — or a screenshot.", cost: "150 / site", prefill: { text: "", mode: "site" } },
  { href: "/studio", icon: "image", title: "Image & Video", text: "Text to image, HD images, image to video, clips with sound.", cost: "from 50" },
  { href: "/voice", icon: "voice", title: "Voice", text: "Voice-overs, transcription and voice cloning.", cost: "30 / 1k chars" },
  { href: "/montage", icon: "montage", title: "Video editor", text: "Join clips, add voice, music and subtitles.", cost: "Free" },
  { href: "/motion", icon: "motion", title: "Motion", text: "Animated text and code videos for reels.", cost: "Free" },
];

/* stills shown on the Film styles banner */
const FILM_PREVIEWS = ["ukiyoe", "cel-anime-80s", "watercolor", "woodcut", "glass-product", "swiss-motion"];

const GROW: Tile[] = [
  { href: "/insta", icon: "insta", title: "Instagram", text: "Reels, captions, carousels, stories and a 30-day plan.", cost: "10 / answer" },
  { href: "/leads", icon: "leads", title: "Leads", text: "Businesses from Google Maps with phones and e-mails.", cost: "50 / search" },
  { href: "/flow", icon: "flow", title: "Workflows", text: "Chain AI steps, web search and documents.", cost: "10 / step" },
];

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

function when(iso: string): string {
  const date = new Date(iso);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function TileCard({ tile }: { tile: Tile }) {
  const Icon = Icons[tile.icon];
  return (
    <Link
      href={tile.href}
      className="zn-tool"
      onClick={() => {
        if (tile.prefill) sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify(tile.prefill));
      }}
    >
      <div className="zn-tool-top">
        <span className="zn-ico">
          <Icon />
        </span>
        {tile.cost ? <span className="zn-badge">{tile.cost}</span> : null}
      </div>
      <strong>{tile.title}</strong>
      <small>{tile.text}</small>
    </Link>
  );
}

export function HomeDashboard({ name }: { name: string }) {
  const { me } = useSession();
  const router = useRouter();
  const [task, setTask] = useState("");
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [notice, setNotice] = useState("");
  const [welcome, setWelcome] = useState(false);

  useEffect(() => {
    setNotice(sessionStorage.getItem("zin-notice") ?? "");
    setWelcome(sessionStorage.getItem("zin-welcome") === "1");
    sessionStorage.removeItem("zin-notice");
    sessionStorage.removeItem("zin-welcome");
    fetch("/api/account/activity", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { ledger?: Activity[] } | null) => setActivity(data?.ledger?.slice(0, 8) ?? []))
      .catch(() => setActivity([]));
  }, []);

  const startAgent = (event: FormEvent) => {
    event.preventDefault();
    const text = task.trim();
    if (!text) return;
    sessionStorage.setItem(AGENT_PREFILL_KEY, JSON.stringify({ text, send: true }));
    router.push("/agent");
  };

  const admin = me?.role === "admin";
  const displayName = (me?.name || name || me?.email?.split("@")[0] || "").split(" ")[0];

  return (
    <main className="zn-page">
      {welcome ? (
        <div className="zn-success" style={{ marginBottom: 18 }}>
          Welcome to Zin! {me && !admin ? `You have ${me.tokens.toLocaleString("en-US")} free tokens to try everything.` : ""}
        </div>
      ) : null}
      {notice ? <div className="zn-error" style={{ marginBottom: 18, color: "var(--warn)", borderColor: "rgba(255,200,87,.3)", background: "rgba(255,200,87,.08)" }}>{notice}</div> : null}

      <div className="zn-welcome">
        <div>
          <h1 className="zn-h1">
            {greeting()}
            {displayName ? `, ${displayName}` : ""} 👋
          </h1>
          <p className="zn-sub" style={{ margin: 0 }}>
            What do you want to get done today?
          </p>
        </div>
      </div>

      <div className="zn-home-top">
        <form className="zn-card" onSubmit={startAgent} style={{ display: "grid", gap: 12, background: "radial-gradient(closest-side, rgba(209,254,23,.1), transparent) 100% 0 / 70% 160% no-repeat, var(--s1)" }}>
          <div className="zn-row" style={{ gap: 12 }}>
            <span className="zn-agent-orb" style={{ width: 40, height: 40, borderRadius: 12, margin: 0 }}>
              <Icons.agent />
            </span>
            <div>
              <strong style={{ fontSize: 16.5 }}>Give Zin Agent a task</strong>
              <div className="zn-faint" style={{ fontSize: 13.5 }}>
                It searches, creates and builds — step by step — then reports back.
              </div>
            </div>
          </div>
          <textarea
            className="zn-textarea"
            rows={2}
            value={task}
            onChange={(event) => setTask(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) startAgent(event);
            }}
            placeholder="e.g. Find 15 dentists in Rabat with their phones, then write a WhatsApp message to offer them a website"
          />
          <div className="zn-row" style={{ justifyContent: "space-between" }}>
            <span className="zn-faint" style={{ fontSize: 12.5 }}>
              10 tokens per step + the tools it uses
            </span>
            <button type="submit" className="zn-btn zn-btn-primary zn-btn-sm" disabled={!task.trim()}>
              Start <Icons.arrow />
            </button>
          </div>
        </form>

        <div className="zn-balance" style={{ flexDirection: "column", alignItems: "stretch", justifyContent: "space-between" }}>
          <div>
            <div className="zn-balance-label">Your balance</div>
            <div className="zn-balance-num">{me ? (admin ? "Unlimited" : me.tokens.toLocaleString("en-US")) : "—"}</div>
            <div className="zn-faint" style={{ fontSize: 13, marginTop: 6 }}>
              {admin ? "Admin account — no charges" : me?.plan && me.plan !== "free" ? `${me.plan} plan · tokens added monthly` : "Free plan · tokens never expire"}
            </div>
          </div>
          <div className="zn-row">
            <Link href="/billing#packs" className="zn-btn zn-btn-primary zn-btn-sm">
              <Icons.bolt /> Top up
            </Link>
            <Link href="/billing#plans" className="zn-btn zn-btn-sm">
              Plans
            </Link>
          </div>
        </div>
      </div>

      <div className="zn-group-title">Create</div>
      <Link href="/films" className="zn-films-banner">
        <span className="zn-films-text">
          <span className="zn-row" style={{ gap: 8 }}>
            <span className="zn-badge zn-badge-accent">New</span>
            <span className="zn-badge">150 / film</span>
          </span>
          <strong>Film styles</strong>
          <small>157 looks — watercolor, ukiyo-e, 80s anime, woodcut, Swiss design, 3D… Write a topic and get a short film drawn in code, ready to record as an MP4.</small>
          <span className="zn-films-cta">
            Explore film styles <Icons.arrow />
          </span>
        </span>
        <span className="zn-films-strip" aria-hidden>
          {FILM_PREVIEWS.map((slug) => (
            <img key={slug} src={`/films/frames/${slug}.webp`} alt="" loading="lazy" decoding="async" />
          ))}
        </span>
      </Link>
      <div className="zn-grid-3">
        {CREATE.map((tile) => (
          <TileCard key={tile.title} tile={tile} />
        ))}
      </div>

      <div className="zn-group-title">Grow your business</div>
      <div className="zn-grid-3">
        {GROW.map((tile) => (
          <TileCard key={tile.title} tile={tile} />
        ))}
      </div>

      <div className="zn-group-title">Utilities</div>
      <Link href="/tools" className="zn-films-banner">
        <span className="zn-films-text">
          <span className="zn-row" style={{ gap: 8 }}>
            <span className="zn-badge zn-badge-accent">New</span>
            <span className="zn-badge">Free</span>
          </span>
          <strong>Linux Tools</strong>
          <small>
            sherlock, spiderfoot, scrapy, yt-dlp, nmap, wireshark and open-interpreter — one terminal, nothing to install — plus the local kit
            of 14 projects with what each one needs.
          </small>
          <span className="zn-films-cta">
            Open the toolbox <Icons.arrow />
          </span>
        </span>
        <span className="zn-linux-term" aria-hidden>
          <span className="zn-linux-line">
            <b>zin@tools</b>:~$ sherlock nadihot
          </span>
          <span className="zn-linux-line zn-linux-ok">✓ 2 profiles found — github, huggingface</span>
          <span className="zn-linux-line">
            <b>zin@tools</b>:~$ domain vercel.com
          </span>
          <span className="zn-linux-line zn-linux-ok">✓ 76.76.21.21 · 41 subdomains · certificate 2026</span>
          <span className="zn-linux-line">
            <b>zin@tools</b>:~$ nmap example.com
          </span>
          <span className="zn-linux-line zn-linux-ok">✓ 443 open · 29 ms · server: cloudflare</span>
        </span>
      </Link>

      <Link href="/rea" className="zn-films-banner">
        <span className="zn-films-text">
          <span className="zn-row" style={{ gap: 8 }}>
            <span className="zn-badge zn-badge-accent">New</span>
            <span className="zn-badge">Free</span>
          </span>
          <strong>RE lab</strong>
          <small>
            Reverse engineering on any file a link can reach — ELF, PE, Mach-O, WASM, APK/DEX, ZIP, PCAP, JavaScript bundles: what it is, what it is packed with, what it hides and what it
            talks to. Nothing is executed.
          </small>
          <span className="zn-films-cta">
            Open the lab <Icons.arrow />
          </span>
        </span>
        <span className="zn-linux-term" aria-hidden>
          <span className="zn-linux-line">
            <b>zin@re</b>:~$ inspect app.apk
          </span>
          <span className="zn-linux-line zn-linux-ok">✓ ZIP · Android APK · sha256 4b0159…cdbb</span>
          <span className="zn-linux-line">
            <b>zin@re</b>:~$ iocs bundle.js
          </span>
          <span className="zn-linux-line zn-linux-ok">! AWS access key in the string table</span>
          <span className="zn-linux-line">
            <b>zin@re</b>:~$ inspect photo.jpg
          </span>
          <span className="zn-linux-line zn-linux-ok">! 1 ZIP appended after the JPEG end marker</span>
        </span>
      </Link>

      <div className="zn-group-title">Recent activity</div>
      <div className="zn-card" style={{ padding: "8px 20px" }}>
        {activity === null ? (
          <div className="zn-faint" style={{ padding: "12px 0" }}>
            Loading…
          </div>
        ) : activity.length === 0 ? (
          <div className="zn-faint" style={{ padding: "12px 0" }}>
            Nothing yet — try the agent or the chat.
          </div>
        ) : (
          <div className="zn-activity">
            {activity.map((row) => (
              <div className="zn-activity-row" key={row.id}>
                <span className="zn-grow">{row.note || row.kind}</span>
                <span className="zn-faint" style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                  {when(row.at)}
                </span>
                <span className={`zn-num ${row.delta > 0 ? "zn-plus" : "zn-minus"}`} style={{ minWidth: 70 }}>
                  {row.delta > 0 ? "+" : ""}
                  {row.delta.toLocaleString("en-US")}
                </span>
              </div>
            ))}
          </div>
        )}
        <div style={{ padding: "6px 0 12px" }}>
          <Link href="/billing#history" className="zn-faint" style={{ fontSize: 13 }}>
            See all activity →
          </Link>
        </div>
      </div>
    </main>
  );
}
