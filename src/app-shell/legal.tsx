import Link from "next/link";
import type { ReactNode } from "react";

import { ZinLogo } from "./icons";
import { SiteFooter, supportEmail } from "./site-footer";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <>
      <header className="zn-land-nav">
        <ZinLogo href="/" />
        <span className="zn-nav-spacer" />
        <Link href="/login" className="zn-btn zn-btn-ghost zn-btn-sm zn-land-signin">
          Sign in
        </Link>
        <Link href="/signup" className="zn-btn zn-btn-primary zn-btn-sm">
          Get started
        </Link>
      </header>
      <main className="zn-page zn-page-narrow zn-legal">
        <h1>{title}</h1>
        <p className="zn-faint">Last updated: {updated}</p>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

export function ContactLine() {
  const email = supportEmail();
  return email ? (
    <>
      write to us at <a href={`mailto:${email}`}>{email}</a>
    </>
  ) : (
    <>contact us through the support details shown in your account</>
  );
}
