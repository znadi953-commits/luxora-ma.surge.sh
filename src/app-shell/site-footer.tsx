import Link from "next/link";

import { ZinLogo } from "./icons";

export function supportEmail(): string {
  return process.env.SUPPORT_EMAIL?.trim() ?? "";
}

export function SiteFooter() {
  const email = supportEmail();
  return (
    <footer className="zn-footer">
      <div className="zn-footer-inner">
        <div className="zn-row" style={{ gap: 14 }}>
          <ZinLogo href="/" />
          <span>© {new Date().getFullYear()} Zin. All rights reserved.</span>
        </div>
        <nav aria-label="Legal">
          <Link href="/#pricing">Pricing</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/refunds">Refunds</Link>
          <Link href="/tools">Tools</Link>
          <Link href="/rea">RE lab</Link>
          <Link href="/support">Support</Link>
          {email ? <a href={`mailto:${email}`}>Contact</a> : null}
        </nav>
      </div>
    </footer>
  );
}
