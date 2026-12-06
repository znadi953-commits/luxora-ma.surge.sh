"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { Icons, ZinLogo, type IconName } from "./icons";
import { MiniChat } from "./mini-chat";
import { CommandPalette } from "./palette";
import { closeOutOfTokens, useSession, type Me } from "./session-store";
import { ServiceRibbon } from "@/services-ui/service-ribbon";

import { PLACES, SECTIONS, bySection, visiblePlaces, type Place, type Section } from "@/nav/sitemap";
import { LangSwitch } from "@/i18n/lang-switch";
import { placeLabel, t, useLang, type Lang } from "@/i18n/lang";

import "./shell.css";

/* The app's navigation — one bar, one drawer, one search, all read from src/nav/sitemap.ts.
 *
 * The rule this file now enforces: the menu is a VIEW of the sitemap, never a second copy of it. Before
 * this, growing the site meant editing the menu by hand in two places, which is how /diagram ended up
 * in both the strip and the Grow menu and how forty pages were reachable only by remembering them.
 *
 * The bar carries the five things people open every day plus four menus ("what do you want to do?")
 * and the search. The ☰ drawer carries every page, grouped by intent, with a line under each group
 * that says what the group is for. /directory is the same list as a page you can scroll and search.
 */

/* The language the server chose, handed down to the pieces of the bar that have no prop of their own
 * (a menu, the drawer). Without it those pieces rendered French on the first paint of an English or
 * Arabic page — a French menu over a translated page, which is the defect this whole pass removes. */
const NavLang = createContext<Lang>("fr");

function useNavLang(): Lang {
  return useContext(NavLang);
}

export type NavPage =
  | "travail"
  | "echelle"
  | "tableau"
  | "equipe"
  | "bureau"
  | "home"
  | "code"
  | "apex"
  | "agent"
  | "agents"
  | "ceo"
  | "system"
  | "tier1"
  | "chat"
  | "studio"
  | "voice"
  | "montage"
  | "realisateur"
  | "flow"
  | "stock"
  | "understand"
  | "geo"
  | "remix"
  | "runs"
  | "learn"
  | "motion"
  | "animate"
  | "brain"
  | "harness"
  | "films"
  | "tools"
  | "linux"
  | "commands"
  | "radar"
  | "mcp"
  | "shell"
  | "terminal"
  | "gamedev"
  | "rea"
  | "watch"
  | "match"
  | "os"
  | "library"
  | "prompt"
  | "mascot"
  | "path"
  | "stack"
  | "seo"
  | "security"
  | "context"
  | "convert"
  | "rag"
  | "campaign"
  | "sequence"
  | "perimetre"
  | "delivrabilite"
  | "caracteres"
  | "automatisation"
  | "diagnostic"
  | "atlas"
  | "guide"
  | "architecture"
  | "lead-catcher"
  | "site-doctor"
  | "nexus"
  | "sandbox"
  | "mytools"
  | "data"
  | "review"
  | "queue"
  | "class"
  | "study"
  | "read"
  | "skills"
  | "free"
  | "agentic"
  | "managed-agents"
  | "design-skills"
  | "diagram"
  | "content"
  | "services"
  | "guichet"
  | "atelier"
  | "media"
  | "insta"
  | "leads"
  | "flow"
  | "router"
  | "billing"
  | "account"
  | "admin"
  | "directory"
  | "news"
  | "apis"
  | "support"
  | "privacy"
  | "terms"
  | "refunds"
  | "verify"
  | "math"
  | "inside"
  | "ad-studio"
  | "root-cause"
  | "product-3d"
  | "download";

export type Item = { id: string; href: string; label: string; desc: string; icon: IconName };

/** id is the href without the slash — that is what a page passes as `current`. */
function toItem(place: Place): Item {
  return { id: place.href.replace(/^\//, ""), href: place.href, label: place.label, desc: place.desc, icon: place.icon };
}

/** The bar: the five daily ones, in the order people use them. */
export const PRIMARY: Item[] = PLACES.filter((place) => place.prime).map(toItem);

/** The four menus in the bar. "Your desk" and "Small print" live in the drawer and the search —
 *  a bar with six dropdowns is a bar nobody reads. */
const BAR_SECTIONS: Section[] = ["make", "grow", "learn", "live"];

export const GROUPS: { id: Section; label: string; note: string; items: Item[] }[] = BAR_SECTIONS.map((id) => {
  const section = SECTIONS.find((entry) => entry.id === id)!;
  return { id, label: section.label, note: section.note, items: bySection(id).map(toItem) };
});

/** The same four menus, with the owner-only pages (the `admin` flag in the sitemap) left out for
 *  everyone else. The bar is built at module load, so the filtering has to happen where the session
 *  is known — here — and not where the list is declared. */
export function groupsFor(isAdmin: boolean): typeof GROUPS {
  if (isAdmin) return GROUPS;
  const shown = new Set(visiblePlaces(false).map((place) => place.href));
  return GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => shown.has(item.href)) }));
}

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

function MenuItem({ item, lang, current, onClick }: { item: Item; lang: Lang; current?: NavPage; onClick?: () => void }) {
  const Icon = Icons[item.icon] ?? Icons.arrow;
  return (
    <Link href={item.href} className="zn-menu-item" aria-current={current === item.id ? "page" : undefined} onClick={onClick}>
      <span className="zn-ico">
        <Icon />
      </span>
      <span>
        <strong>{placeLabel(item.href, item.label, lang)}</strong>
        {/* the one-line description under each door is still French: it is tool copy, and tools come
            later. Better a clean title in your language than a half-translated sentence. */}
        <small>{item.desc}</small>
      </span>
    </Link>
  );
}

function Group({ group, current }: { group: (typeof GROUPS)[number]; current: NavPage }) {
  const [open, setOpen] = useState(false);
  const lang = useNavLang();
  const ref = useOutside(open, () => setOpen(false));
  const active = group.items.some((item) => item.id === current);
  const label = t(`group.${group.id}`, lang);
  const note = t(`group.${group.id}.note`, lang);
  return (
    <div className="zn-nav-group" ref={ref} data-open={open} data-active={active}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {label}
        <span className="zn-caret">
          <Icons.caret />
        </span>
      </button>
      {open ? (
        <div className="zn-menu" role="menu">
          <div className="zn-menu-head">
            <strong>{label}</strong>
            <small>{note}</small>
          </div>
          {group.items.map((item) => (
            <MenuItem key={item.id} item={item} lang={lang} current={current} onClick={() => setOpen(false)} />
          ))}
          <div className="zn-menu-sep" />
          <Link href="/directory" className="zn-menu-item zn-menu-more" onClick={() => setOpen(false)}>
            <span className="zn-ico">
              <Icons.map />
            </span>
            <span>
              <strong>{t("nav.everypage", lang)}</strong>
              <small>{lang === "fr" ? "Tout le site sur une page, avec la recherche" : lang === "en" ? "The whole site on one page, searchable" : "The whole site on one page, searchable"}</small>
            </span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function AccountItems({ me, lang, current, onPick, full = true }: { me: Me | null; lang: Lang; current?: NavPage; onPick?: () => void; full?: boolean }) {
  /* In the drawer every one of these pages is already in its own group, so repeating them there was
     how the menu ended up with 65 rows for 60 pages. The dropdown keeps the shortcuts (it is a
     shortcut menu); the drawer keeps only what the drawer does not already list. */
  return (
    <>
      {full ? (
        <>
          <MenuItem item={toItem({ href: "/billing", label: "Tokens & plans", desc: "Balance, top up, subscription", icon: "card", section: "workspace" })} lang={lang} current={current} onClick={onPick} />
          <MenuItem item={toItem({ href: "/account", label: "Account", desc: "Profile and password", icon: "user", section: "workspace" })} lang={lang} current={current} onClick={onPick} />
          <MenuItem item={toItem({ href: "/download", label: "Get the app", desc: "Windows and macOS installers", icon: "box", section: "workspace" })} lang={lang} current={current} onClick={onPick} />
          <MenuItem item={toItem({ href: "/support", label: "Support", desc: "How to reach a human", icon: "mail", section: "small" })} lang={lang} current={current} onClick={onPick} />
          {me?.role === "admin" ? (
            <>
              <MenuItem item={toItem({ href: "/admin", label: "Admin", desc: "Users, prices, payments", icon: "admin", section: "small" })} lang={lang} current={current} onClick={onPick} />
              <MenuItem item={toItem({ href: "/router", label: "AI providers", desc: "Keys, models and the router", icon: "plug", section: "small" })} lang={lang} current={current} onClick={onPick} />
            </>
          ) : null}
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
  const [lang] = useLang();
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
          <AccountItems me={me} lang={lang} current={current} onPick={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

/** Slide-in menu with every page (phones, and the studio's ☰ button). */
export function Drawer({ open, onClose, current, me }: { open: boolean; onClose: () => void; current?: NavPage; me: Me | null }) {
  const [mounted, setMounted] = useState(false);
  /* the portal keeps the context: the drawer opened from an Arabic page is written in Arabic */
  const lang = useNavLang();
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open || !mounted) return null;
  /* T118: an owner-only page is not listed to anybody who is not the owner */
  const shown = visiblePlaces(me?.role === "admin");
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
          <Link href="/directory" className="zn-drawer-all" onClick={onClose}>
            <Icons.map />
            <span>
              <strong>Everything, in one page</strong>
              <small>{shown.length} pages, searchable · ⌘K anywhere</small>
            </span>
          </Link>
          {SECTIONS.map((section) => (
            <div key={section.id} className="zn-drawer-group">
              <div className="zn-drawer-label">
                {t(`group.${section.id}`, lang)}
                <em>{t(`group.${section.id}.note`, lang)}</em>
              </div>
              {/* the "everything" row above already IS /directory, so it is not repeated inside the group;
                  and an admin-only page (T118: /linux, /admin, /router) is not offered to a client */}
              {shown
                .filter((place) => place.section === section.id)
                .filter((place) => place.href !== "/directory")
                .map((place) => (
                  <MenuItem key={place.href} item={toItem(place)} lang={lang} current={current} onClick={onClose} />
                ))}
            </div>
          ))}
          <div className="zn-drawer-label">{t("lang.title", lang)}</div>
          <div style={{ padding: "4px 0 10px" }}>
            <LangSwitch compact />
          </div>
          <div className="zn-drawer-label">Session</div>
          <AccountItems me={me} lang={lang} current={current} onPick={onClose} full={false} />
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

export function AppNav({ current, children, lang: fromServer }: { current: NavPage; children?: ReactNode; lang?: Lang }) {
  const { me } = useSession();
  const [drawer, setDrawer] = useState(false);
  const [lang] = useLang(fromServer);
  return (
    <NavLang.Provider value={lang}>
    <div className="zn-nav-root">
      <header className="zn-nav">
        <ZinLogo href="/home" />
        <nav className="zn-nav-links" aria-label={t("nav.main", lang)}>
          {/* The four menus first: when the bar runs out of room the plain links step aside into
              the ☰ drawer and these stay at the visible edge. */}
          {groupsFor(me?.role === "admin").map((group) => (
            <Group key={group.id} group={group} current={current} />
          ))}
          <div className="zn-nav-strip">
            {PRIMARY.map((item) => {
              const Icon = Icons[item.icon] ?? Icons.arrow;
              const name = placeLabel(item.href, item.label, lang);
              return (
                <Link key={item.id} href={item.href} className="zn-nav-link" title={name} aria-current={current === item.id ? "page" : undefined}>
                  <Icon />
                  {name}
                </Link>
              );
            })}
          </div>
        </nav>
        <span className="zn-nav-spacer" />
        {children}
        <LangSwitch lang={lang} />
        <CommandPalette />
        <Link href="/directory" className="zn-all-btn" aria-label={t("nav.everypage", lang)} title={t("nav.everypage", lang)}>
          <Icons.map />
        </Link>
        <TokenPill me={me} />
        <Account me={me} current={current} />
        <button type="button" className="zn-burger" aria-label={t("nav.open", lang)} onClick={() => setDrawer(true)}>
          <Icons.menu />
        </button>
      </header>
      {/* the commerce ribbon: one page-specific offer, under the nav, on every internal page.
          It is not the home page's job (that page is the pitch) and not an admin page's. */}
      <ServiceRibbon page={current} lang={lang} />
      <Drawer open={drawer} onClose={() => setDrawer(false)} current={current} me={me} />
      <MiniChat />
      <OutOfTokensDialog />
    </div>
    </NavLang.Provider>
  );
}

/** For the studio's floating top bar: logo, search, balance and the ☰ menu. */
export function StudioNav() {
  const { me } = useSession();
  const [drawer, setDrawer] = useState(false);
  return (
    <div className="zn-nav-root" style={{ display: "flex", alignItems: "center", gap: 8, position: "static" }}>
      <ZinLogo href="/home" />
      <CommandPalette trigger="icon" />
      <TokenPill me={me} />
      <button type="button" className="zn-icon-btn" aria-label="Open menu" onClick={() => setDrawer(true)}>
        <Icons.menu />
      </button>
      <Drawer open={drawer} onClose={() => setDrawer(false)} current="studio" me={me} />
      <OutOfTokensDialog />
    </div>
  );
}
