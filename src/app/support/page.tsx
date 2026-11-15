import type { Metadata } from "next";
import Link from "next/link";

import { shellFont } from "@/app-shell/font";
import { Icons, ZinLogo } from "@/app-shell/icons";
import { SiteFooter, supportEmail } from "@/app-shell/site-footer";

import "@/app/base.css";
import "@/app-shell/shell.css";

/* /support — the page the sign-in form sends people to. Password resets, payments, and what to
   do when a tool refuses. Public, so somebody locked out can read it without an account. */

export const metadata: Metadata = {
  title: "Support",
  description: "Getting help with Zin: password resets, tokens and payments, and what to do when a tool does not answer.",
  robots: { index: true, follow: true },
};

type Item = { q: string; a: React.ReactNode };

const ITEMS: Item[] = [
  {
    q: "I forgot my password",
    a: (
      <>
        Zin has no e-mail reset yet, so a person resets it: <strong>the site admin</strong> opens <strong>Admin → Users</strong>, finds your
        e-mail, sets a new password and gives it to you. You then change it yourself in <strong>Account → Password</strong>. If you are the admin
        and locked out, use the claim code on the Admin page.
      </>
    ),
  },
  {
    q: "How do tokens work?",
    a: (
      <>
        Everything is priced in tokens and the price is shown before you press a button. A chat message is 10, a website or a film 150, an
        image 50, a video clip 400. A job that fails is refunded automatically. Your balance is in the top bar, and the full ledger is on the{" "}
        <Link href="/billing">Tokens &amp; plans</Link> page.
      </>
    ),
  },
  {
    q: "Can I pay by card?",
    a: (
      <>
        Payments go through a merchant of record (Lemon Squeezy or Paddle) that handles cards, PayPal, taxes and invoices. If the buy buttons
        say <em>Coming soon</em>, the owner of this Zin site has not connected a payment account yet — ask them, or keep using the free tokens.
      </>
    ),
  },
  {
    q: "A model is busy and my picture or clip did not arrive",
    a: (
      <>
        The free models behind Zin are shared with the whole internet, so they sometimes say no. Failed jobs are refunded, so pressing again
        costs nothing extra. If one model keeps failing, another one in the same tool usually answers — Zin already tries several in order.
      </>
    ),
  },
  {
    q: "Recording a film or a site preview saves nothing",
    a: (
      <>
        Recording uses the browser&apos;s own video recorder. Chrome and Edge work; Safari needs a recent version and sometimes asks for
        permission twice. Keep the tab in front while it records — a background tab is slowed down by the browser.
      </>
    ),
  },
  {
    q: "How do I put a page Zin built onto the internet?",
    a: (
      <>
        Every page the chat draws and every site the builder finishes has a <strong>⬇ GitHub Pages</strong> button next to{" "}
        <strong>🔗 Publish</strong>. It downloads a folder — <code>index.html</code>, a 404 page, a sitemap, a web manifest, a favicon, a
        README and a ready workflow — as one zip. Unzip it, push the folder to a GitHub repository, and in{" "}
        <strong>Settings → Pages</strong> choose <em>GitHub Actions</em>. The workflow in the folder publishes it; the address is free and
        stays yours. Nothing is uploaded from here: the zip is built in the browser&apos;s request and handed to you.
      </>
    ),
  },
  {
    q: "Can I sign in with Google or GitHub?",
    a: (
      <>
        The buttons appear on the sign-in page once the owner of this site pastes the two values (client id and secret) in{" "}
        <strong>Admin → Integrations → Social sign-in</strong> — that screen also shows the exact redirect address to paste at Google or
        GitHub. No key is stored in the code, so nothing is shared until that is done. A social sign-in only ever creates an account with an
        address the provider says it verified; the same welcome bonus and the same anti-abuse limits apply.
      </>
    ),
  },
  {
    q: "Some Linux tools need my own computer",
    a: (
      <>
        Nmap, Wireshark, Metasploit, SpiderFoot and ComfyUI need root, a GPU or your own network. The{" "}
        <Link href="/tools">Linux Tools</Link> page runs the passive parts in the cloud and gives you the exact install line for the rest. Only
        scan machines you own or have written permission to test.
      </>
    ),
  },
];

export default function SupportPage() {
  const email = supportEmail();
  return (
    <div className={`zn ${shellFont.variable}`}>
      <header className="zn-land-nav">
        <ZinLogo href="/" />
        <span className="zn-nav-spacer" />
        <Link href="/login" className="zn-btn zn-btn-ghost zn-btn-sm">
          Sign in
        </Link>
        <Link href="/signup" className="zn-btn zn-btn-primary zn-btn-sm">
          Get started
        </Link>
      </header>

      <main className="zn-page" style={{ maxWidth: 860, paddingTop: 34 }}>
        <h1 className="zn-h1">Support</h1>
        <p className="zn-sub" style={{ maxWidth: 640 }}>
          Six answers that cover most questions. If yours is not here, write to us — we answer in English, French, Arabic or Darija.
        </p>

        <div className="zn-row" style={{ gap: 10, margin: "20px 0 30px", flexWrap: "wrap" }}>
          {email ? (
            <a className="zn-btn zn-btn-primary" href={`mailto:${email}`}>
              <Icons.mail /> {email}
            </a>
          ) : (
            <span className="zn-badge">Contact address not set by the site owner — ask the person who gave you access</span>
          )}
          <Link className="zn-btn" href="/billing">
            <Icons.card /> Tokens &amp; plans
          </Link>
          <Link className="zn-btn" href="/tools">
            <Icons.terminal /> Linux Tools
          </Link>
        </div>

        <div style={{ display: "grid", gap: 12 }}>
          {ITEMS.map((item) => (
            <section key={item.q} className="zn-card" style={{ padding: "16px 18px" }}>
              <h2 style={{ margin: "0 0 6px", fontSize: 16.5 }}>{item.q}</h2>
              <p style={{ margin: 0, color: "var(--tx2)", fontSize: 14, lineHeight: 1.65 }}>{item.a}</p>
            </section>
          ))}
        </div>

        <p className="zn-faint" style={{ marginTop: 22, fontSize: 13 }}>
          Read the <Link href="/terms">Terms</Link>, the <Link href="/privacy">Privacy Policy</Link> and the{" "}
          <Link href="/refunds">Refund Policy</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
