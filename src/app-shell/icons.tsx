import Link from "next/link";
import type { ReactNode, SVGProps } from "react";

/* Line icons for the app shell (24×24, stroke = currentColor). */

function Icon({ children, ...props }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      {children}
    </svg>
  );
}

export const Icons = {
  home: () => (
    <Icon>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20h14V9.5" />
      <path d="M10 20v-6h4v6" />
    </Icon>
  ),
  agent: () => (
    <Icon>
      <path d="M12 3v2M12 19v2M5 12H3M21 12h-2" />
      <rect x="6" y="6" width="12" height="12" rx="4" />
      <path d="M10 11h.01M14 11h.01M10 14.5c1.2.8 2.8.8 4 0" />
    </Icon>
  ),
  chat: () => (
    <Icon>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    </Icon>
  ),
  image: () => (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m21 16-5-5-8 9" />
    </Icon>
  ),
  video: () => (
    <Icon>
      <rect x="3" y="5" width="13" height="14" rx="3" />
      <path d="m16 10 5-3v10l-5-3" />
    </Icon>
  ),
  site: () => (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M3 9h18M7 6.5h.01M10 6.5h.01" />
      <path d="M8 14l-2 1.5L8 17M16 14l2 1.5-2 1.5M13 13l-2 5" />
    </Icon>
  ),
  voice: () => (
    <Icon>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </Icon>
  ),
  montage: () => (
    <Icon>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 9h18M3 15h18M8 5v4M16 5v4M8 15v4M16 15v4" />
    </Icon>
  ),
  film: () => (
    <Icon>
      <path d="M4 10h16v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-9Z" />
      <path d="m4 10-.6-3.2a1.5 1.5 0 0 1 1.2-1.75l12.8-2.3a1.5 1.5 0 0 1 1.75 1.2L19.6 7 4 10Z" />
      <path d="m8.2 4.4 2.6 3.9M13.4 3.5 16 7.4" />
    </Icon>
  ),
  motion: () => (
    <Icon>
      <path d="M4 17c3-9 6-9 8-4s5 5 8-4" />
      <path d="M4 7h4M16 17h4" />
    </Icon>
  ),
  insta: () => (
    <Icon>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
    </Icon>
  ),
  leads: () => (
    <Icon>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.4" />
    </Icon>
  ),
  flow: () => (
    <Icon>
      <rect x="3" y="3" width="7" height="6" rx="1.6" />
      <rect x="14" y="15" width="7" height="6" rx="1.6" />
      <path d="M6.5 9v3.5a2 2 0 0 0 2 2H14M17.5 15v-3" />
      <circle cx="17.5" cy="9.5" r="2.5" />
    </Icon>
  ),
  router: () => (
    <Icon>
      <circle cx="5" cy="12" r="2" />
      <circle cx="19" cy="5" r="2" />
      <circle cx="19" cy="12" r="2" />
      <circle cx="19" cy="19" r="2" />
      <path d="M7 12h10M7 11l10-5M7 13l10 5" />
    </Icon>
  ),
  bolt: () => (
    <Icon strokeWidth="2">
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" fill="currentColor" fillOpacity="0.15" />
    </Icon>
  ),
  clock: () => (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  ),
  card: () => (
    <Icon>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 10h19M6 15h4" />
    </Icon>
  ),
  shield: () => (
    <Icon>
      <path d="M12 3 4.5 6v6c0 4.5 3.2 7.9 7.5 9 4.3-1.1 7.5-4.5 7.5-9V6L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </Icon>
  ),
  user: () => (
    <Icon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </Icon>
  ),
  logout: () => (
    <Icon>
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
      <path d="M10 17l-5-5 5-5M5 12h11" />
    </Icon>
  ),
  menu: () => (
    <Icon>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </Icon>
  ),
  close: () => (
    <Icon>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  ),
  caret: () => (
    <Icon strokeWidth="2.2">
      <path d="m6 9 6 6 6-6" />
    </Icon>
  ),
  check: () => (
    <Icon strokeWidth="3">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  ),
  x: () => (
    <Icon strokeWidth="3">
      <path d="M7 7l10 10M17 7 7 17" />
    </Icon>
  ),
  arrow: () => (
    <Icon strokeWidth="2">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Icon>
  ),
  send: () => (
    <Icon strokeWidth="2">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </Icon>
  ),
  stop: () => (
    <Icon>
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </Icon>
  ),
  clip: () => (
    <Icon>
      <path d="M21 11.5 12.5 20a5.5 5.5 0 0 1-7.8-7.8l8.9-8.9a3.7 3.7 0 0 1 5.2 5.2l-8.9 8.9a1.8 1.8 0 0 1-2.6-2.6l8.2-8.2" />
    </Icon>
  ),
  chip: () => (
    <Icon>
      <rect x="7" y="7" width="10" height="10" rx="2" />
      <path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4" />
    </Icon>
  ),
  terminal: () => (
    <Icon>
      <rect x="2.5" y="4" width="19" height="16" rx="2.6" />
      <path d="m6.5 10 2.5 2.5-2.5 2.5M12.5 15h5" />
    </Icon>
  ),
  search: () => (
    <Icon>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </Icon>
  ),
  /* a football, drawn here: a disc with the pentagon patches — no icon file, our own lines */
  ball: () => (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.4l3.4 2.5-1.3 4h-4.2l-1.3-4z" />
      <path d="M12 3v3.4M4.2 9.6l4 1.8M19.8 9.6l-4 1.8M7.6 20.1l1.8-4M16.4 20.1l-1.8-4" />
    </Icon>
  ),
  globe: () => (
    <Icon>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z" />
    </Icon>
  ),
  mail: () => (
    <Icon>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </Icon>
  ),
  sparkles: () => (
    <Icon>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
    </Icon>
  ),
  /* ── the second set: one mark per page, so no two doors of the site wear the same face ──
     Drawn here, in the same 24-unit box and 1.8 stroke as the rest. Nothing downloaded, nothing
     traced from another product's icon pack: the shapes are these pages, described. */
  code: () => (
    <Icon>
      <path d="M8.5 8.5 4.5 12l4 3.5M15.5 8.5 19.5 12l-4 3.5M13.5 5.5l-3 13" />
    </Icon>
  ),
  face: () => (
    <Icon>
      <path d="M4.5 9.5V7a2.5 2.5 0 0 1 2.5-2.5h10A2.5 2.5 0 0 1 19.5 7v2.5" />
      <rect x="4.5" y="9" width="15" height="10.5" rx="4" />
      <path d="M9.5 13.5h.01M14.5 13.5h.01M9.5 16.5c1.6 1 3.4 1 5 0" />
    </Icon>
  ),
  gamepad: () => (
    <Icon>
      <path d="M7.5 7h9a4.5 4.5 0 0 1 4.4 3.6l.7 4.2A2.6 2.6 0 0 1 19 17.7l-1.4-1.6H6.4L5 17.7a2.6 2.6 0 0 1-2.6-2.9l.7-4.2A4.5 4.5 0 0 1 7.5 7Z" />
      <path d="M8 10.5v3M6.5 12h3M15.5 11h.01M17.5 13h.01" />
    </Icon>
  ),
  toolbox: () => (
    <Icon>
      <rect x="3" y="8.5" width="18" height="11" rx="2.5" />
      <path d="M9 8.5V6.5A2 2 0 0 1 11 4.5h2a2 2 0 0 1 2 2v2M3 13h18M10.5 13v1.5h3V13" />
    </Icon>
  ),
  command: () => (
    <Icon>
      <path d="M9 9V6.5A2.5 2.5 0 1 0 6.5 9H9Zm0 0h6m-6 0v6m6-6V6.5A2.5 2.5 0 1 1 17.5 9H15Zm0 0v6m0 0h2.5A2.5 2.5 0 1 1 15 17.5V15Zm-6 0H6.5A2.5 2.5 0 1 0 9 17.5V15Z" />
    </Icon>
  ),
  prompt: () => (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M7 9.5 9.5 12 7 14.5M11.5 15H16" />
    </Icon>
  ),
  radar: () => (
    <Icon>
      <path d="M12 12 18 6" />
      <path d="M12 12a4 4 0 1 1-4-4" />
      <path d="M12 12a8 8 0 1 1-8-8" />
      <circle cx="12" cy="12" r="1" />
    </Icon>
  ),
  plug: () => (
    <Icon>
      <path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-5 5 5 5 0 0 1-5-5V8ZM12 16v5" />
    </Icon>
  ),
  map: () => (
    <Icon>
      <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z" />
      <path d="M9 4v14M15 6v14" />
    </Icon>
  ),
  satellite: () => (
    <Icon>
      <path d="M4 20a9 9 0 0 0 9-9" />
      <path d="M4 20a5 5 0 0 1 5-5" />
      <circle cx="4.5" cy="19.5" r="1" />
      <path d="M14 10.5 18 6.5l3 3-4 4M18 6.5l-2-2M13 12l-2-2" />
    </Icon>
  ),
  library: () => (
    <Icon>
      <path d="M4 4v16M8.5 4v16" />
      <rect x="12" y="5" width="4" height="15" rx="1" />
      <path d="m18 6 2.5 14" />
    </Icon>
  ),
  footage: () => (
    <Icon>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M7 6v12M17 6v12M3 10h4M3 14h4M17 10h4M17 14h4" />
    </Icon>
  ),
  remix: () => (
    <Icon>
      <path d="M4 8h9a4 4 0 0 1 0 8H8" />
      <path d="m6.5 5.5-3 2.5 3 2.5M9.5 13.5l-3 2.5 3 2.5" />
      <path d="M20 16h-3" />
    </Icon>
  ),
  seo: () => (
    <Icon>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.5 15.5 4.5 4.5M8 12.5V10M10.5 12.5V8M13 12.5v-2" />
    </Icon>
  ),
  book: () => (
    <Icon>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v17H6.5A2.5 2.5 0 0 0 4 22.5V5.5Z" />
      <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H13v17h4.5A2.5 2.5 0 0 1 20 22.5V5.5Z" />
    </Icon>
  ),
  box: () => (
    <Icon>
      <path d="m12 3 8 4.5v9L12 21 4 16.5v-9L12 3Z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </Icon>
  ),
  wrench: () => (
    <Icon>
      <path d="M15.5 3a5.5 5.5 0 0 0-4.6 8.5L3 19.4 4.6 21l7.9-7.9A5.5 5.5 0 1 0 15.5 3Z" />
      <circle cx="16.2" cy="7.8" r="1.4" />
    </Icon>
  ),
  database: () => (
    <Icon>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
    </Icon>
  ),
  approve: () => (
    <Icon>
      <path d="M12 3l2.4 1.8 3-.2.9 2.9 2.3 2-1.3 2.7.6 3-2.8 1.2-1.6 2.6-3-.5-2.5 1.7-2.1-2.1-3-.9.2-3L3 11.5l1.5-2.6-.4-3 2.9-.8Z" />
      <path d="m9 12 2 2 4-4" />
    </Icon>
  ),
  path: () => (
    <Icon>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="18" r="2.5" />
      <path d="M8.5 6H14a3 3 0 0 1 0 6h-4a3 3 0 0 0 0 6h5.5" strokeDasharray="2.5 2.5" />
    </Icon>
  ),
  class: () => (
    <Icon>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M7 8h7M7 11.5h4M8 16v4M16 16v4M6 20h12" />
    </Icon>
  ),
  study: () => (
    <Icon>
      <path d="M3 7.5 12 3l9 4.5-9 4.5L3 7.5Z" />
      <path d="M7 10v5.5c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V10M21 7.5V13" />
    </Icon>
  ),
  file: () => (
    <Icon>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M8.5 13h7M8.5 16.5h4" />
    </Icon>
  ),
  admin: () => (
    <Icon>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8" />
    </Icon>
  ),
  queue: () => (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3.5 2M12 3.5v.01" />
    </Icon>
  ),
  plus: () => (
    <Icon strokeWidth="2">
      <path d="M12 5v14M5 12h14" />
    </Icon>
  ),
  text: () => (
    <Icon>
      <path d="M5 6h14M5 12h14M5 18h9" />
    </Icon>
  ),
  /* diagrams: three boxes and the lines that make them a diagram */
  diagram: () => (
    <Icon>
      <rect x="3" y="3.5" width="7" height="5.5" rx="1.4" />
      <rect x="14" y="3.5" width="7" height="5.5" rx="1.4" />
      <rect x="8.5" y="15" width="7" height="5.5" rx="1.4" />
      <path d="M6.5 9v3h11V9" />
      <path d="M12 12v3" />
    </Icon>
  ),
  /* agentic workflows: a robot head with a workflow arrow on the chest */
  robot: () => (
    <Icon>
      <rect x="4" y="7" width="16" height="12" rx="3.5" />
      <path d="M12 7V4.5M12 3.5v.01" />
      <path d="M9 12.5h.01M15 12.5h.01" />
      <path d="M9.5 15.5h2.5l2-2 1.5 1.5" />
      <path d="M3 12v3M21 12v3" />
    </Icon>
  ),
  /* the free stack: a price tag with the price crossed out */
  tag: () => (
    <Icon>
      <path d="M20.5 12.5 12 21l-9-9 8.5-8.5H20a.5.5 0 0 1 .5.5Z" />
      <circle cx="16" cy="8" r="1.3" />
      <path d="m8.5 15.5 7-7" />
    </Icon>
  ),
  gift: () => (
    <Icon>
      <rect x="3" y="8" width="18" height="5" rx="1.5" />
      <path d="M5 13v8h14v-8M12 8v13M12 8S10.5 3 8 4.5 9.5 8 12 8ZM12 8s1.5-5 4-3.5S14.5 8 12 8Z" />
    </Icon>
  ),
};

export type IconName = keyof typeof Icons;

/** The Zin mark: a lime "Z" stroke in a rounded tile. */
export function ZinMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#d1fe17" />
      <path d="M10 10.5h12L10 21.5h12" fill="none" stroke="#141a02" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ZinLogo({ href = "/", label = "Zin AI Agent — home" }: { href?: string; label?: string }) {
  return (
    <Link className="zn-logo" href={href} aria-label={label}>
      <ZinMark />
      <span>
        zin<b>.</b>
      </span>
      {/* le nom complet a cote du raccourci : c est lui qui dit ce que le produit est devenu */}
      <em className="zn-logo-agent">AI Agent</em>
    </Link>
  );
}
