"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { Icons, ZinLogo, type IconName } from "./icons";
import { closeOutOfTokens, useSession, type Me } from "./session-store";

import "./shell.css";

/* The app's navigation: Home · Agent · Chat · Create ▾ · Grow ▾, the token balance and the
   account menu. Phones get a drawer with everything. Also shows the "out of tokens" dialog
   whenever any tool answers 402. */

export type NavPage =
  | "home"
  | "code"
  | "agent"
  | "chat"
  | "studio"
  | "voice"
  | "montage"
  | "stock"
  | "understand"
  | "geo"
  | "remix"
  | "runs"
  | "learn"
  | "motion"
  | "films"
  | "tools"
  | "rea"
  | "watch"
  | "library"
  | "seo"
  | "security"
  | "context"
  | "sandbox"
  | "mytools"
  | "data"
  | "review"
  | "class"
  | "study"
  | "skills"
  | "insta"
  | "leads"
  | "flow"
  | "router"
  | "billing"
  | "account"
  | "admin";

type Item = { id: NavPage; href: string; label: string; desc: string; icon: IconName; quiet?: boolean };

export const PRIMARY: Item[] = [
  { id: "code", href: "/code", label: "Code", desc: "The console: one box, every step written out", icon: "agent" },
  { id: "home", href: "/home", label: "Home", desc: "Your dashboard", icon: "home" },
  { id: "agent", href: "/agent", label: "Agent", desc: "Give a task, it does the work", icon: "agent" },
  { id: "chat", href: "/chat", label: "Chat", desc: "Ask, write, build sites from a prompt", icon: "chat" },
  { id: "tools", href: "/tools", label: "Tools", desc: "Linux toolbox: sherlock, nmap, yt-dlp, scrapy…", icon: "terminal" },
  { id: "understand", href: "/understand", label: "Understand", desc: "A GitHub repo drawn as a map you can walk", icon: "clip", quiet: true },
  { id: "geo", href: "/geo", label: "Geo", desc: "Find where a photo was taken, with the evidence", icon: "globe" },
  { id: "rea", href: "/rea", label: "RE lab", desc: "Reverse engineering: APK, ELF, PCAP, bundles", icon: "chip" },
  { id: "watch", href: "/watch", label: "Live watch", desc: "Aircraft, satellites, quakes over a place", icon: "globe" },
  { id: "library", href: "/library", label: "Library", desc: "Everything you made, in one list", icon: "clip" },
];

export const GROUPS: { id: string; label: string; items: Item[] }[] = [
  {
    id: "create",
    label: "Create",
    items: [
      { id: "studio", href: "/studio", label: "Image & Video", desc: "Text to image, image to video", icon: "image" },
      { id: "voice", href: "/voice", label: "Voice", desc: "Voice-overs, transcription, cloning", icon: "voice" },
      { id: "montage", href: "/montage", label: "Video editor", desc: "Join clips, add voice and subtitles", icon: "montage" },
      { id: "stock", href: "/stock", label: "Footage", desc: "Free clips from open archives, ready to cut", icon: "clip" },
      { id: "films", href: "/films", label: "Films", desc: "157 film styles, drawn in code", icon: "film" },
      { id: "motion", href: "/motion", label: "Motion", desc: "Animated text and code videos", icon: "motion" },
    ],
  },
  {
    id: "grow",
    label: "Grow",
    items: [
      { id: "remix", href: "/remix", label: "Remix", desc: "Take a hit video apart, rebuild it yours", icon: "film" },
      { id: "insta", href: "/insta", label: "Instagram", desc: "Reels, captions, carousels, plans", icon: "insta" },
      { id: "leads", href: "/leads", label: "Leads", desc: "Find businesses, phones and e-mails", icon: "leads" },
      { id: "flow", href: "/flow", label: "Workflows", desc: "Chain AI steps and automate", icon: "flow" },
      { id: "seo", href: "/seo", label: "SEO audit", desc: "Score a page, find the fixes, see the searches", icon: "globe" },
      { id: "security", href: "/security", label: "Security audit", desc: "Headers, cookies, exposed files — with the evidence", icon: "shield" },
      { id: "context", href: "/context", label: "Long context", desc: "A whole book or repo, askable, with citations", icon: "chat" },
      { id: "sandbox", href: "/sandbox", label: "Sandbox", desc: "Run JS and Python, see the output, keep the good part", icon: "flow" },
      { id: "mytools", href: "/mytools", label: "My tools", desc: "Tools the agent wrote and tested for you", icon: "bolt" },
      { id: "data", href: "/data", label: "Backend", desc: "A real endpoint for a page: records, keys, CORS", icon: "chip" },
      { id: "review", href: "/review", label: "Review", desc: "What the agent wants to do, waiting for your yes", icon: "shield" },
    ],
  },
  {
    id: "learn",
    label: "Learn",
    items: [
      { id: "learn", href: "/learn", label: "Path", desc: "A goal becomes a path of real links", icon: "globe" },
      { id: "class", href: "/class", label: "Class", desc: "A topic becomes a lesson, with a quiz", icon: "chat" },
      { id: "study", href: "/study", label: "Study", desc: "A source becomes a vault and a tutor", icon: "film" },
      { id: "skills", href: "/skills", label: "Skills", desc: "The briefs the agent works from", icon: "chip" },
    ],
  },
];

function initials(me: Me | null): string {
  const source = me?.name?.trim() || me?.email || "?";
  return source.slice(0, 1);
}

export function TokenPill({ me }: { me: Me | null }) {
  if (!me) return null;
  const admin = me.role === "admin";
  return (
    <Link
      href="/billing"
      className="zn-tokens"
      data-low={!admin && me.tokens < 300}
      data-admin={admin}
      title={admin ? "Admin: unlimited use" : `${me.tokens.toLocaleString("en-US")} tokens — top up`}
    >
      <Icons.bolt />
      {admin ? "Unlimited" : me.tokens.toLocaleString("en-US")}
    </Link>
  );
}

async function signOut() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  window.location.href = "/";
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function MenuItem({ item, current, onClick }: { item: Item; current?: NavPage; onClick?: () => void }) {
  const Icon = Icons[item.icon];
  return (
    <Link href={item.href} className="zn-menu-item" aria-current={current === item.id ? "page" : undefined} onClick={onClick}>
      <span className="zn-ico">
        <Icon />
      </span>
      <span>
        <strong>{item.label}</strong>
        <small>{item.desc}</small>
      </span>
    </Link>
  );
}

function Group({ group, current }: { group: (typeof GROUPS)[number]; current: NavPage }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const active = group.items.some((item) => item.id === current);
  return (
    <div className="zn-nav-group" ref={ref} data-open={open} data-active={active}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {group.label}
        <span className="zn-caret">
          <Icons.caret />
        </span>
      </button>
      {open ? (
        <div className="zn-menu" role="menu">
          {group.items.map((item) => (
            <MenuItem key={item.id} item={item} current={current} onClick={() => setOpen(false)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function AccountItems({ me, current, onPick }: { me: Me | null; current?: NavPage; onPick?: () => void }) {
  return (
    <>
      <MenuItem item={{ id: "billing", href: "/billing", label: "Tokens & plans", desc: "Balance, top up, subscription", icon: "card" }} current={current} onClick={onPick} />
      <MenuItem item={{ id: "account", href: "/account", label: "Account", desc: "Profile and password", icon: "user" }} current={current} onClick={onPick} />
      {me?.role === "admin" ? (
        <>
          <MenuItem item={{ id: "admin", href: "/admin", label: "Admin", desc: "Users, prices, payments", icon: "shield" }} current={current} onClick={onPick} />
          <MenuItem item={{ id: "router", href: "/router", label: "AI providers", desc: "Keys, models and the router", icon: "router" }} current={current} onClick={onPick} />
        </>
      ) : null}
      <button type="button" className="zn-menu-item" onClick={() => void signOut()}>
        <span className="zn-ico">
          <Icons.logout />
        </span>
        <span>
          <strong>Sign out</strong>
          <small>See you soon</small>
        </span>
      </button>
    </>
  );
}

function Account({ me, current }: { me: Me | null; current: NavPage }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  if (!me) return null;
  return (
    <div className="zn-nav-group zn-account" ref={ref}>
      <button type="button" className="zn-avatar" aria-label="Account menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {initials(me)}
      </button>
      {open ? (
        <div className="zn-menu zn-menu-right" role="menu">
          <div className="zn-menu-head">
            <strong>{me.name || me.email.split("@")[0]}</strong>
            <small>{me.email}</small>
            <div style={{ marginTop: 8 }}>
              <span className={me.plan === "free" ? "zn-badge" : "zn-badge zn-badge-accent"}>{me.role === "admin" ? "Admin" : me.plan === "free" ? "Free plan" : `${me.plan} plan`}</span>
            </div>
          </div>
          <div className="zn-menu-sep" />
          <AccountItems me={me} current={current} onPick={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

/** Slide-in menu with every page (phones, and the studio's ☰ button). */
export function Drawer({ open, onClose, current, me }: { open: boolean; onClose: () => void; current?: NavPage; me: Me | null }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="zn-nav-root">
      <div className="zn-drawer-backdrop" onClick={onClose} />
      <aside className="zn-drawer" aria-label="Menu">
        <div className="zn-drawer-top">
          <ZinLogo href="/home" />
          <button type="button" className="zn-icon-btn" aria-label="Close menu" onClick={onClose}>
            <Icons.close />
          </button>
        </div>
        <div className="zn-drawer-body">
          {me ? (
            <div className="zn-menu-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <span style={{ minWidth: 0 }}>
                <strong>{me.name || me.email.split("@")[0]}</strong>
                <small>{me.email}</small>
              </span>
              <TokenPill me={me} />
            </div>
          ) : null}
          {PRIMARY.map((item) => (
            <MenuItem key={item.id} item={item} current={current} onClick={onClose} />
          ))}
          {GROUPS.map((group) => (
            <div key={group.id} style={{ display: "contents" }}>
              <div className="zn-drawer-label">{group.label}</div>
              {group.items.map((item) => (
                <MenuItem key={item.id} item={item} current={current} onClick={onClose} />
              ))}
            </div>
          ))}
          <div className="zn-drawer-label">Account</div>
          <AccountItems me={me} current={current} onPick={onClose} />
        </div>
      </aside>
    </div>,
    document.body,
  );
}

export function OutOfTokensDialog() {
  const { outOfTokens, me } = useSession();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!outOfTokens || !mounted) return null;
  return createPortal(
    <div className="zn-nav-root">
      <div className="zn-modal-backdrop" onClick={closeOutOfTokens}>
        <div className="zn-modal" role="dialog" aria-modal="true" aria-labelledby="zn-oot-title" onClick={(event) => event.stopPropagation()}>
          <div className="zn-modal-icon">
            <Icons.bolt />
          </div>
          <h2 id="zn-oot-title">You&apos;re out of tokens</h2>
          <p>
            {outOfTokens.needed ? `This needs ${outOfTokens.needed.toLocaleString("en-US")} tokens` : "This needs more tokens"}
            {typeof (outOfTokens.balance ?? me?.tokens) === "number" ? ` and you have ${(outOfTokens.balance ?? me?.tokens ?? 0).toLocaleString("en-US")}.` : "."} Top up in seconds with a token pack, or pick a monthly plan and get tokens every month.
          </p>
          <div className="zn-modal-actions">
            <Link href="/billing" className="zn-btn zn-btn-primary" onClick={closeOutOfTokens}>
              <Icons.bolt /> Get tokens
            </Link>
            <button type="button" className="zn-btn zn-btn-ghost" onClick={closeOutOfTokens}>
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AppNav({ current, children }: { current: NavPage; children?: ReactNode }) {
  const { me } = useSession();
  const [drawer, setDrawer] = useState(false);
  return (
    <div className="zn-nav-root">
      <header className="zn-nav">
        <ZinLogo href="/home" />
        <nav className="zn-nav-links" aria-label="Main">
          {PRIMARY.map((item) => {
            const Icon = Icons[item.icon];
            return (
              <Link
                key={item.id}
                href={item.href}
                className="zn-nav-link"
                data-quiet={item.quiet ? "true" : undefined}
                title={item.label}
                aria-current={current === item.id ? "page" : undefined}
              >
                <Icon />
                {item.label}
              </Link>
            );
          })}
          {GROUPS.map((group) => (
            <Group key={group.id} group={group} current={current} />
          ))}
        </nav>
        <span className="zn-nav-spacer" />
        {children}
        <TokenPill me={me} />
        <Account me={me} current={current} />
        <button type="button" className="zn-burger" aria-label="Open menu" onClick={() => setDrawer(true)}>
          <Icons.menu />
        </button>
      </header>
      <Drawer open={drawer} onClose={() => setDrawer(false)} current={current} me={me} />
      <OutOfTokensDialog />
    </div>
  );
}

/** For the studio's floating top bar: logo, balance and the ☰ menu. */
export function StudioNav() {
  const { me } = useSession();
  const [drawer, setDrawer] = useState(false);
  return (
    <div className="zn-nav-root" style={{ display: "flex", alignItems: "center", gap: 8, position: "static" }}>
      <ZinLogo href="/home" />
      <TokenPill me={me} />
      <button type="button" className="zn-icon-btn" aria-label="Open menu" onClick={() => setDrawer(true)}>
        <Icons.menu />
      </button>
      <Drawer open={drawer} onClose={() => setDrawer(false)} current="studio" me={me} />
      <OutOfTokensDialog />
    </div>
  );
}
