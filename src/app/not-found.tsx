import Link from "next/link";

import { Icons, ZinLogo } from "@/app-shell/icons";
import { shellFont } from "@/app-shell/font";

import "@/app/base.css";
import "@/app-shell/shell.css";

/* The 404. The default Next page is white with system text, which flashes on a dark site;
   this one keeps the brand, says what happened and gives a way back. */

export const metadata = { title: "Page not found" };

const LINKS: { href: string; label: string; icon: "home" | "chat" | "agent" | "terminal" }[] = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/chat", label: "Chat", icon: "chat" },
  { href: "/agent", label: "Agent", icon: "agent" },
  { href: "/tools", label: "Linux Tools", icon: "terminal" },
];

export default function NotFound() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <main className="zn-page" style={{ maxWidth: 720, paddingTop: 90 }}>
        <ZinLogo href="/home" />
        <div style={{ marginTop: 34 }}>
          <div style={{ fontSize: 13, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--tx3)", fontWeight: 650 }}>
            404 — not found
          </div>
          <h1 className="zn-h1" style={{ margin: "10px 0 10px", fontSize: 34 }}>
            This page does not exist
          </h1>
          <p className="zn-sub">
            The link may be old, or the page may have moved. Everything in Zin lives one click from here.
          </p>
          <div className="zn-row" style={{ gap: 10, marginTop: 22, flexWrap: "wrap" }}>
            {LINKS.map((item) => {
              const Icon = Icons[item.icon];
              return (
                <Link key={item.href} href={item.href} className={item.href === "/home" ? "zn-btn zn-btn-primary" : "zn-btn"}>
                  <Icon /> {item.label}
                </Link>
              );
            })}
          </div>
          <p className="zn-faint" style={{ marginTop: 26, fontSize: 13 }}>
            Published pages from the chat live under <code>/p/&lt;id&gt;</code> — open the link you were given in full.
          </p>
        </div>
      </main>
    </div>
  );
}
