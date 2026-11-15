import type { Metadata } from "next";
import Link from "next/link";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { INSTALLERS, INSTALLER_VERSION, kilo } from "@/download/catalog";
import { AppleIcon, ArrowIcon, CheckIcon, DownloadIcon, WindowsIcon } from "@/copilot-ui/cp-icons";

import "@/app-shell/shell.css";
import "@/copilot-ui/copilot.css";

/* /download — the page both installers point at, and the honest description of what they are.
 *
 * A download is a promise. So this page says, in the same breath as the button: what is in the
 * zip (two files, and here are their names), what it does when you double-click it (opens Zin in
 * its own window, installs nothing, registers nothing), why macOS will complain once (unsigned,
 * because there is no certificate in this project), and the other route — installing the site
 * itself as an app, which is what actually gives you a proper Start-menu or Dock icon.
 */

export const metadata: Metadata = {
  title: "Download Zin Copilot — Windows and Mac",
  description: "Zin Copilot for Windows and Mac: two small launchers, checksums printed, and the install-as-an-app route for both systems.",
  alternates: { canonical: "/download" },
};

const PWA_STEPS = [
  {
    title: "Windows — Edge",
    lines: ["Open the site in Edge.", "Menu (… ) → Apps → Install this site as an app.", "Name it Zin, pin it to the taskbar."],
  },
  {
    title: "Windows — Chrome",
    lines: ["Open the site in Chrome.", "Menu (⋮) → Cast, save and share → Install page as app.", "It shows up in Start and on the taskbar."],
  },
  {
    title: "Mac — Chrome or Edge",
    lines: ["Open the site in Chrome or Edge.", "Chrome menu → Install Zin Copilot…", "The icon lands in Applications and in the Dock."],
  },
  {
    title: "Mac — Safari 17+",
    lines: ["Open the site in Safari.", "File → Add to Dock.", "Zin gets its own window, no address bar."],
  },
];

export default function DownloadPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="agent" />
      <div className="cp">
        <section className="cp-hero" style={{ paddingBottom: 20 }}>
          <div className="cp-wrap cp-hero-grid">
            <div>
              <span className="cp-tag">
                <i />
                version {INSTALLER_VERSION} · Windows and Mac
              </span>
              <h1 style={{ fontSize: "clamp(32px, 5vw, 54px)" }}>
                Get <em>Zin</em> onto the machine.
              </h1>
              <p className="cp-lede">
                Two downloads, {kilo(INSTALLERS[0]?.bytes ?? 0)} each, and nothing to uninstall afterwards. If you would rather have a
                real icon in the taskbar or the Dock, the site installs itself as an app — that route is below, and it takes ten
                seconds.
              </p>
              <div className="cp-hero-actions">
                {INSTALLERS.map((row) => (
                  <a key={row.platform} className="cp-btn cp-btn--ember cp-btn--lg" href={row.api} data-testid={`dl-page-${row.platform}`}>
                    {row.platform === "windows" ? <WindowsIcon /> : <AppleIcon />} Download for {row.label}
                  </a>
                ))}
                <Link className="cp-btn cp-btn--lg" href="/agent">
                  Open it in the browser <ArrowIcon />
                </Link>
              </div>
              <p className="cp-fineprint">
                <CheckIcon /> No account, no card, no installer that asks for permissions
              </p>
            </div>
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/copilot/jmara-wave.webp"
                alt="Jmara, Zin's ember fox, waving"
                width={520}
                height={501}
                style={{ width: "100%", maxWidth: 340, margin: "0 auto", display: "block", rotate: "-4deg", filter: "drop-shadow(0 18px 44px rgba(255,107,44,.3))" }}
              />
            </div>
          </div>
        </section>

        <section className="cp-section">
          <div className="cp-wrap">
            <div className="cp-head">
              <div>
                <span className="cp-kicker">the two files</span>
                <h2>What you are actually downloading.</h2>
              </div>
              <p>Each zip holds a launcher and a README. That is the whole thing — read the checksum after you download it if you like.</p>
            </div>
            <div className="cp-get">
              {INSTALLERS.map((row) => (
                <div className="cp-dl" key={row.platform} data-testid={`dl-card-${row.platform}`}>
                  <div className="cp-dl-top">
                    {row.platform === "windows" ? <WindowsIcon /> : <AppleIcon />}
                    <h3>{row.label}</h3>
                    <span className="cp-kicker" style={{ marginLeft: "auto" }}>
                      {kilo(row.bytes)}
                    </span>
                  </div>
                  <p style={{ margin: 0, color: "var(--muted)", fontSize: 13.5 }}>{row.note}</p>
                  <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6, fontSize: 13, color: "var(--cream-2)" }}>
                    {row.entries.map((entry) => (
                      <li key={entry} style={{ display: "grid", gridTemplateColumns: "16px 1fr", gap: 8 }}>
                        <CheckIcon style={{ width: 14, height: 14, color: "var(--live)" }} />
                        <span style={{ fontFamily: "var(--cp-mono)", fontSize: 12.5 }}>{entry}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="cp-dl-meta">
                    <span>
                      sha256 <b>{row.sha256}</b>
                    </span>
                  </div>
                  <div className="cp-dl-foot">
                    <a className="cp-btn cp-btn--ember" href={row.api}>
                      <DownloadIcon /> Download
                    </a>
                    <a className="cp-plain" href={row.href} download>
                      direct .zip
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: "grid", gap: 10, marginTop: 18 }}>
              <p className="cp-note">
                <b>Windows:</b> unzip it anywhere and double-click <code style={{ fontFamily: "var(--cp-mono)" }}>Zin Copilot.cmd</code>. It opens Zin
                in its own window if Edge or Chrome is installed, and in your default browser otherwise.
              </p>
              <p className="cp-note">
                <b>Mac:</b> double-click <code style={{ fontFamily: "var(--cp-mono)" }}>Zin Copilot.command</code>. The first time, macOS will say it
                cannot verify the developer — right-click → Open, or run{" "}
                <code style={{ fontFamily: "var(--cp-mono)" }}>chmod +x &quot;Zin Copilot.command&quot;</code>. It is unsigned because this project
                has no signing certificate, and this page would rather tell you that than have you wonder.
              </p>
            </div>
          </div>
        </section>

        <section className="cp-section">
          <div className="cp-wrap">
            <div className="cp-head">
              <div>
                <span className="cp-kicker">the better route</span>
                <h2>Install it as an app.</h2>
              </div>
              <p>The launcher gives you a window. Installing the site gives you an icon, a Start-menu entry, a Dock icon and offline caching.</p>
            </div>
            <div className="cp-cards" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
              {PWA_STEPS.map((step) => (
                <article className="cp-step" key={step.title}>
                  <b>install</b>
                  <h3>{step.title}</h3>
                  <ol style={{ margin: 0, paddingLeft: 18, color: "var(--muted)", fontSize: 13.5, lineHeight: 1.7 }}>
                    {step.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ol>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="cp-section">
          <div className="cp-wrap">
            <div className="cp-head">
              <div>
                <span className="cp-kicker">before you ask</span>
                <h2>Three things people ask at this point.</h2>
              </div>
            </div>
            <div className="cp-faq">
              <details>
                <summary>Does it need a microphone and a webcam?</summary>
                <p>No webcam ever, and the microphone only while you hold a command. Type everything and the app never asks.</p>
              </details>
              <details>
                <summary>Will Windows SmartScreen complain?</summary>
                <p>
                  A <code style={{ fontFamily: "var(--cp-mono)" }}>.cmd</code> file downloaded from the internet can raise a SmartScreen prompt. Choose
                  “More info” → “Run anyway”, or read the file first — it is eleven lines and it only opens a URL.
                </p>
              </details>
              <details>
                <summary>How do I remove it?</summary>
                <p>
                  Delete the folder. Nothing was installed: no service, no registry key, no login item. If you installed the site as an app, uninstall
                  it from the browser or the system the same way you installed it.
                </p>
              </details>
            </div>
            <div style={{ marginTop: 20 }}>
              <Link className="cp-btn cp-btn--ember cp-btn--lg" href="/agent">
                Back to Zin Copilot <ArrowIcon />
              </Link>
            </div>
          </div>
        </section>

        <footer className="cp-foot">
          <div className="cp-wrap cp-foot-in">
            <span>
              Zin Copilot {INSTALLER_VERSION} · checksums built by <code style={{ fontFamily: "var(--cp-mono)" }}>scripts/install/installers.py</code>
            </span>
            <nav className="cp-foot-links">
              <Link href="/agent">Copilot</Link>
              <Link href="/apex">The Face</Link>
              <Link href="/privacy">Privacy</Link>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}
