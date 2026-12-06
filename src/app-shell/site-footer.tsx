import Link from "next/link";

import type { Lang } from "@/i18n/lang";
import { T } from "@/i18n/t-text";

/* The footer's own words, in three languages — printed on the server when the page knows the
   language, and left to the client switch when a page has not told it yet. */
const FOOT: Record<Lang, { rights: string; every: string; pricing: string; terms: string; privacy: string; refunds: string; tools: string; support: string; legal: string }> = {
  fr: { rights: "Tous droits réservés.", every: "Toutes les pages", pricing: "Prix", terms: "Conditions", privacy: "Confidentialité", refunds: "Remboursements", tools: "Outils", support: "Support", legal: "Mentions légales" },
  en: { rights: "All rights reserved.", every: "Every page", pricing: "Pricing", terms: "Terms", privacy: "Privacy", refunds: "Refunds", tools: "Tools", support: "Support", legal: "Legal" },
  ar: { rights: "كل الحقوق محفوظة.", every: "كل الصفحات", pricing: "الأسعار", terms: "الشروط", privacy: "الخصوصية", refunds: "الاسترجاع", tools: "الأدوات", support: "الدعم", legal: "معلومات قانونية" },
};

import { ZinLogo } from "./icons";

export function supportEmail(): string {
  return process.env.SUPPORT_EMAIL?.trim() ?? "";
}

export function SiteFooter({ lang }: { lang?: Lang } = {}) {
  const email = supportEmail();
  const w = lang ? FOOT[lang] : null;
  return (
    <footer className="zn-footer">
      <div className="zn-footer-inner">
        <div className="zn-row" style={{ gap: 14 }}>
          <ZinLogo href="/" />
          <span>
            © {new Date().getFullYear()} Zin. {w ? w.rights : <T k="foot.rights" />}
          </span>
        </div>
        <nav aria-label={w ? w.legal : "Legal"}>
          <Link href="/directory">{w ? w.every : "Every page"}</Link>
          <Link href="/#prix">{w ? w.pricing : "Pricing"}</Link>
          <Link href="/terms">{w ? w.terms : "Terms"}</Link>
          <Link href="/privacy">{w ? w.privacy : "Privacy"}</Link>
          <Link href="/refunds">{w ? w.refunds : "Refunds"}</Link>
          <Link href="/tools">{w ? w.tools : "Tools"}</Link>
          <Link href="/copilot">Copilot</Link>
          <Link href="/managed-agents">Managed agents</Link>
          <Link href="/design-skills">Zin Design</Link>
          <Link href="/rea">RE lab</Link>
          <Link href="/support">{w ? w.support : "Support"}</Link>
          {email ? <a href={`mailto:${email}`}>Contact</a> : null}
        </nav>
      </div>
    </footer>
  );
}
