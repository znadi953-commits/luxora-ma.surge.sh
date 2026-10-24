import Link from "next/link";

import { NavScroll } from "./nav-scroll";

type Page = "studio" | "chat" | "voice" | "montage" | "insta" | "motion" | "leads" | "flow" | "router";

function StudioIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="m21 16-5-5-8 9" />
    </svg>
  );
}

export function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    </svg>
  );
}

export function VoiceIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

export function MontageIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 9h18M3 15h18M8 5v4M16 5v4M8 15v4M16 15v4" />
    </svg>
  );
}

export function InstaIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function MotionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 17c3-9 6-9 8-4s5 5 8-4" />
      <path d="M4 7h4M16 17h4" />
    </svg>
  );
}

export function LeadsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.4" />
    </svg>
  );
}

export function FlowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="7" height="6" rx="1.6" />
      <rect x="14" y="15" width="7" height="6" rx="1.6" />
      <path d="M6.5 9v3.5a2 2 0 0 0 2 2H14M17.5 15v-3" />
      <circle cx="17.5" cy="9.5" r="2.5" />
    </svg>
  );
}

function RouterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="5" cy="12" r="2" />
      <circle cx="19" cy="5" r="2" />
      <circle cx="19" cy="12" r="2" />
      <circle cx="19" cy="19" r="2" />
      <path d="M7 12h10M7 11l10-5M7 13l10 5" />
    </svg>
  );
}

export function RouterNav({ current }: { current: Page }) {
  return (
    <header className="rt-nav">
      <Link href="/" className="rt-brand" aria-label="OpenHiggsfield studio">
        <span className="rt-brand-mark" aria-hidden />
        <span className="rt-brand-text">OpenHiggsfield</span>
      </Link>
      <nav className="rt-links" aria-label="Sections">
        <Link className="rt-link" href="/" aria-current={current === "studio" ? "page" : undefined}>
          <StudioIcon />
          Studio
        </Link>
        <Link className="rt-link" href="/chat" aria-current={current === "chat" ? "page" : undefined}>
          <ChatIcon />
          Chat
        </Link>
        <Link className="rt-link" href="/voice" aria-current={current === "voice" ? "page" : undefined}>
          <VoiceIcon />
          Voice
        </Link>
        <Link className="rt-link" href="/montage" aria-current={current === "montage" ? "page" : undefined}>
          <MontageIcon />
          Montage
        </Link>
        <Link className="rt-link" href="/insta" aria-current={current === "insta" ? "page" : undefined}>
          <InstaIcon />
          Insta
        </Link>
        <Link className="rt-link" href="/motion" aria-current={current === "motion" ? "page" : undefined}>
          <MotionIcon />
          Motion
        </Link>
        <Link className="rt-link" href="/leads" aria-current={current === "leads" ? "page" : undefined}>
          <LeadsIcon />
          Leads
        </Link>
        <Link className="rt-link" href="/flow" aria-current={current === "flow" ? "page" : undefined}>
          <FlowIcon />
          Flows
        </Link>
        <Link className="rt-link" href="/router" aria-current={current === "router" ? "page" : undefined}>
          <RouterIcon />
          Router
        </Link>
      </nav>
      <NavScroll />
    </header>
  );
}
