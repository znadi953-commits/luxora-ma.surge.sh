/* Zin Copilot's own icons — drawn here, in this repo, in the same 24 box.
 *
 * Nothing is imported from an icon set and nothing is fetched at runtime: a page that has to
 * reach the network to draw its own microphone is a page that looks broken on a bad connection.
 */

import type { CSSProperties } from "react";

type P = { className?: string; style?: CSSProperties };

export function MicIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" className={className} style={style} aria-hidden>
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.2a6.5 6.5 0 0 0 13 0M12 17.8V21M8.5 21h7" />
    </svg>
  );
}

export function StopIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden>
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  );
}

export function PawIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden>
      <ellipse cx="7" cy="7.5" rx="2.1" ry="2.6" />
      <ellipse cx="12" cy="6" rx="2.1" ry="2.7" />
      <ellipse cx="17" cy="7.5" rx="2.1" ry="2.6" />
      <path d="M12 10.5c3.3 0 5.8 2.3 5.8 4.8 0 2-1.7 3.2-3.4 3.2-1 0-1.7-.4-2.4-.4s-1.4.4-2.4.4c-1.7 0-3.4-1.2-3.4-3.2 0-2.5 2.5-4.8 5.8-4.8Z" />
    </svg>
  );
}

export function SendIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
      <path d="M4 12h13M11 5.5 17.5 12 11 18.5" />
    </svg>
  );
}

export function WindowsIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden>
      <path d="M3.4 5.6l7.3-1v7.1H3.4V5.6Zm8.6-1.2 8.6-1.2v8.5H12V4.4ZM3.4 12.9h7.3v7.1l-7.3-1v-6.1Zm8.6 0h8.6v8.5l-8.6-1.2v-7.3Z" />
    </svg>
  );
}

export function AppleIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden>
      <path d="M16.2 12.6c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.7-3.1.7-.6 0-1.6-.7-2.7-.7-1.4 0-2.7.8-3.4 2-1.4 2.5-.4 6.2 1 8.2.7 1 1.5 2.1 2.6 2 1-.04 1.4-.65 2.7-.65 1.2 0 1.6.65 2.7.63 1.1-.02 1.8-1 2.5-2 .8-1.2 1.1-2.3 1.1-2.4-.03-.01-2.2-.85-2.2-3zM14.4 6.3c.6-.7 1-1.7.9-2.7-.9.04-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .08 2-.5 2.5-1.2z" />
    </svg>
  );
}

export function DownloadIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
      <path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5M4.5 18.5v1a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-1" />
    </svg>
  );
}

export function CheckIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
    </svg>
  );
}

export function ArrowIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

export function SparkIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} style={style} aria-hidden>
      <path d="M12 2.5l1.9 5.9 5.9 1.9-5.9 1.9L12 18.1l-1.9-5.9L4.2 10.3l5.9-1.9L12 2.5ZM18.6 15.4l.9 2.7 2.7.9-2.7.9-.9 2.7-.9-2.7-2.7-.9 2.7-.9.9-2.7Z" />
    </svg>
  );
}

export function GlobeIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} style={style} aria-hidden>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.6 12h16.8M12 3.5c2.4 2.3 3.6 5.3 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.3-3.6-8.5S9.6 5.8 12 3.5Z" />
    </svg>
  );
}

export function BrushIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
      <path d="M15.5 3.8 20.2 8.5 10.4 18.3l-4.7-4.7L15.5 3.8Z" />
      <path d="M5.7 13.6c-1.6.6-2.6 2.2-2.6 4.4 0 1.1-.3 1.9-.9 2.5 2.9.7 6.4.3 7.9-1.4" />
    </svg>
  );
}

export function CodeIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
      <path d="M8.5 8.5 4.5 12l4 3.5M15.5 8.5l4 3.5-4 3.5M13.5 5l-3 14" />
    </svg>
  );
}

export function FilmIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M8 5.5v13M16 5.5v13M3 12h18M3 8.7h5M3 15.3h5M16 8.7h5M16 15.3h5" />
    </svg>
  );
}

export function UserIcon({ className, style }: P) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={className} style={style} aria-hidden>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.8 20.2c.9-3.5 3.8-5.4 7.2-5.4s6.3 1.9 7.2 5.4" />
    </svg>
  );
}
