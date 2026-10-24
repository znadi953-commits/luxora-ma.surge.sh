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
  gamepad: () => (
    <Icon>
      <path d="M7.5 8h9a5 5 0 0 1 4.6 7l-1 2.2a2.6 2.6 0 0 1-4.4.6L14 16h-4l-1.7 1.8a2.6 2.6 0 0 1-4.4-.6l-1-2.2A5 5 0 0 1 7.5 8Z" />
      <path d="M8 11v3M6.5 12.5h3M15.5 11.5h.01M17.5 13.5h.01" />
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

export function ZinLogo({ href = "/", label = "Zin home" }: { href?: string; label?: string }) {
  return (
    <Link className="zn-logo" href={href} aria-label={label}>
      <ZinMark />
      <span>
        zin<b>.</b>
      </span>
    </Link>
  );
}
