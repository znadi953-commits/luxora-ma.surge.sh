"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { AgentClient } from "@/app-shell/agent-client";
import { useSession } from "@/app-shell/session-store";
import { INSTALLERS, INSTALLER_VERSION, kilo } from "@/download/catalog";

import { CHIPS, FAQ, FEATURES, STEPS } from "./commands";
import { CopilotConsole } from "./copilot-console";
import { AppleIcon, ArrowIcon, BrushIcon, CheckIcon, CodeIcon, DownloadIcon, FilmIcon, GlobeIcon, SparkIcon, UserIcon, WindowsIcon } from "./cp-icons";
import { Jmara } from "./jmara";

import "./copilot.css";

/* /agent — Zin Copilot, the page next to the Face.
 *
 * The shape of the page is the shape of a copilot product's site: a hero that says what it is,
 * a live console you can talk to right here, the things it does with real transcripts, three
 * steps, what it costs, the questions people actually ask, and the two downloads. What makes it
 * ours and not a template is everything inside: the ember palette, Jmara the fox, the words in
 * Darija, and the fact that the console in the middle is the app's real agent, not a picture.
 */

const FEATURE_ICONS = { globe: GlobeIcon, brush: BrushIcon, code: CodeIcon, user: UserIcon, film: FilmIcon, spark: SparkIcon };

export function CopilotSite() {
  const { me, loaded } = useSession();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const windows = INSTALLERS.find((row) => row.platform === "windows");
  const mac = INSTALLERS.find((row) => row.platform === "mac");

  return (
    <div className="cp" data-testid="copilot-site">
      <header className="cp-top" data-scrolled={scrolled ? "1" : "0"}>
        <div className="cp-wrap cp-top-in">
          <Link href="/agent" className="cp-mark">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/copilot/zin-192.png" alt="Zin" width={30} height={30} />
            Zin <small>copilot {INSTALLER_VERSION}</small>
          </Link>
          <nav className="cp-menu">
            <a href="#console">Console</a>
            <a href="#does">What it does</a>
            <a href="#how">How it starts</a>
            <a href="#cost">Cost</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="cp-top-actions">
            <a className="cp-btn cp-btn--ghost cp-btn--sm" href={mac?.href ?? "/download"} download>
              <AppleIcon /> Mac
            </a>
            <a className="cp-btn cp-btn--ember cp-btn--sm" href={windows?.href ?? "/download"} download data-testid="hero-windows">
              <WindowsIcon /> Windows
            </a>
          </div>
        </div>
      </header>

      {/* ---------- hero ---------- */}
      <section className="cp-hero">
        <div className="cp-wrap cp-hero-grid">
          <div>
            <span className="cp-tag">
              <i />
              free while it is being built · no card
            </span>
            <h1>
              You make the thing.
              <br />
              <em>Zin</em> runs everything else.
            </h1>
            <p className="cp-lede">
              Say it, or type it. Zin searches the live web, reads the page, draws the image, builds the site, finds the clients —
              and reads the answer back in its own voice, <b>step by step, in front of you</b>.
              <span className="cp-darija">
                Parlez ou écrivez : c’est la même chose. L’agent fait le travail et montre chaque étape, et la braise — le cœur battant — écoute, réfléchit et vous répond.
              </span>
            </p>
            <div className="cp-hero-actions">
              <a className="cp-btn cp-btn--ember cp-btn--lg" href="#console">
                Talk to Zin <ArrowIcon />
              </a>
              <a className="cp-btn cp-btn--lg" href={windows?.href ?? "/download"} download data-testid="hero-windows-lg">
                <WindowsIcon /> Windows
              </a>
              <a className="cp-btn cp-btn--lg" href={mac?.href ?? "/download"} download data-testid="hero-mac">
                <AppleIcon /> Mac
              </a>
            </div>
            <p className="cp-fineprint">
              <CheckIcon /> Windows 10/11 · macOS 13+ · installs as an app · <Link href="/download" style={{ color: "var(--muted)" }}>what is inside the download</Link>
            </p>
          </div>
          <div>
            <Jmara
              pose="idle"
              caption={
                <>
                  <i />
                  Braise <b>·</b> elle écoute
                </>
              }
            />
          </div>
        </div>
        <div className="cp-wrap" style={{ marginTop: 26 }}>
          <div className="cp-chips-scroll" aria-label="Commands people say">
            {CHIPS.map((chip) => (
              <a key={chip.label} className="cp-chip" href="#console" title={chip.text}>
                “{chip.label}”
              </a>
            ))}
            <a className="cp-chip" href="#console">
              Mute my mic
            </a>
            <a className="cp-chip" href="#console">
              Clip that
            </a>
          </div>
        </div>
      </section>

      {/* ---------- the console ---------- */}
      <section className="cp-section" id="console">
        <div className="cp-wrap">
          <div className="cp-head">
            <div>
              <span className="cp-kicker">live · this is not a video</span>
              <h2>Talk to it from here.</h2>
            </div>
            <p>
              The bar on the left listens, answers and moves the fox. The workbench on the right is the same agent, with the full
              timeline: every tool it called, what came back, and where the file is.
            </p>
          </div>
          <div className="cp-console">
            <div className="cp-panel">
              <CopilotConsole />
            </div>
            <div className="cp-workbench" data-testid="copilot-workbench">
              <div className="cp-workbench-head">
                <SparkIcon /> the workbench
                <span>{loaded && me ? `${me.name || me.email} · ${me.tokens} tokens` : loaded ? "sign in to run the agent" : "…"}</span>
              </div>
              <div className="cp-workbench-body">
                <AgentClient />
              </div>
            </div>
          </div>
          {loaded && !me ? (
            <p className="cp-note" style={{ marginTop: 14 }}>
              You are not signed in, so the agent will answer “your session ended”. The microphone, the fox and the short commands
              work anyway. <Link href="/login" style={{ color: "var(--ember-soft)" }}>Sign in</Link> and the workbench starts running tasks.
            </p>
          ) : null}
        </div>
      </section>

      {/* ---------- what it does ---------- */}
      <section className="cp-section" id="does">
        <div className="cp-wrap">
          <div className="cp-head">
            <div>
              <span className="cp-kicker">six jobs, one sentence each</span>
              <h2>What it does while you work.</h2>
            </div>
            <p>Every card below is a tool this studio really has — the transcript is the shape of the answer, not a screenshot.</p>
          </div>
          <div className="cp-cards">
            {FEATURES.map((feature) => {
              const Icon = FEATURE_ICONS[feature.icon];
              return (
                <article className="cp-card" key={feature.title}>
                  <span className="cp-card-ico">
                    <Icon />
                  </span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                  <div className="cp-transcript">
                    <div className="cp-line" data-who="you">
                      <span>you</span>
                      <p>“{feature.say[0]}”</p>
                    </div>
                    <div className="cp-line" data-who="zin">
                      <span>zin</span>
                      <p>{feature.say[1]}</p>
                    </div>
                  </div>
                  <span className="cp-card-say">Just say it, or type it.</span>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------- three steps ---------- */}
      <section className="cp-section" id="how">
        <div className="cp-wrap">
          <div className="cp-head">
            <div>
              <span className="cp-kicker">up and running</span>
              <h2>Three steps, and the second one is short.</h2>
            </div>
            <p>Nothing to rebuild, nothing to migrate. The tools you already use are the tools it uses.</p>
          </div>
          <div className="cp-steps">
            {STEPS.map((step) => (
              <div className="cp-step" key={step.n}>
                <b>{step.n}</b>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- cost ---------- */}
      <section className="cp-section" id="cost">
        <div className="cp-wrap">
          <div className="cp-head">
            <div>
              <span className="cp-kicker">the honest price list</span>
              <h2>Free. Not a trial.</h2>
            </div>
            <p>
              There is no card on this page and no clock running. The voice is deliberately pinned to the free rungs, so using the fox
              never spends a studio allowance.
            </p>
          </div>
          <div className="cp-plans">
            <div className="cp-plan cp-plan--hot">
              <div className="cp-plan-h">
                <h3>Everything here</h3>
                <span className="cp-tag">
                  <i />
                  today
                </span>
              </div>
              <div className="cp-plan-price">
                0 <small>MAD · no card, no trial clock</small>
              </div>
              <ul>
                <li>
                  <CheckIcon /> <span>The agent and every tool on this page: search, read, image, video, site, business lists, voice-over</span>
                </li>
                <li>
                  <CheckIcon />{" "}
                  <span>
                    Jmara&apos;s voice — <code style={{ fontFamily: "var(--cp-mono)", fontSize: 12 }}>preset=jmara</code>, pinned to the free neural voices
                  </span>
                </li>
                <li>
                  <CheckIcon /> <span>Windows and Mac downloads, and the site installs as an app</span>
                </li>
                <li>
                  <CheckIcon /> <span>Failed tools are refunded; nothing is silently skipped</span>
                </li>
              </ul>
            </div>
            <div className="cp-plan">
              <div className="cp-plan-h">
                <h3>Bring your own key</h3>
                <span className="cp-kicker" style={{ marginLeft: "auto" }}>
                  optional
                </span>
              </div>
              <div className="cp-plan-price">
                0 <small>MAD · you pay the engine, not us</small>
              </div>
              <ul>
                <li>
                  <CheckIcon /> <span>Studio voices (ElevenLabs) and the Gemini voices appear on top of the free rungs</span>
                </li>
                <li>
                  <CheckIcon /> <span>Your key stays on your side — the free rungs stay underneath as the fallback</span>
                </li>
                <li>
                  <CheckIcon /> <span>Darija keeps Mouna and Jamal, which cost nothing and sound Moroccan</span>
                </li>
                <li>
                  <CheckIcon /> <span>No plan to cancel, because there is no plan</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- faq ---------- */}
      <section className="cp-section" id="faq">
        <div className="cp-wrap">
          <div className="cp-head">
            <div>
              <span className="cp-kicker">the questions this build raises</span>
              <h2>Frequently asked.</h2>
            </div>
            <p>Short answers, no marketing. If something here is not true yet, the page says so.</p>
          </div>
          <div className="cp-faq" data-testid="copilot-faq">
            {FAQ.map((row) => (
              <details key={row.q}>
                <summary>{row.q}</summary>
                <p>{row.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- get it ---------- */}
      <section className="cp-section" id="get">
        <div className="cp-wrap">
          <div className="cp-head">
            <div>
              <span className="cp-kicker">get zin copilot</span>
              <h2>Two downloads, and what is actually inside them.</h2>
            </div>
            <p>
              Small launchers, not a 200 MB runtime: they open Zin in its own window with its own icon. If you want the app on the
              taskbar or in the Dock properly, install the site as an app — both routes are on the download page.
            </p>
          </div>
          <div className="cp-get">
            {INSTALLERS.map((row) => (
              <div className="cp-dl" key={row.platform} data-testid={`download-${row.platform}`}>
                <div className="cp-dl-top">
                  {row.platform === "windows" ? <WindowsIcon /> : <AppleIcon />}
                  <h3>{row.label}</h3>
                  <span className="cp-kicker" style={{ marginLeft: "auto" }}>
                    {kilo(row.bytes)}
                  </span>
                </div>
                <p style={{ margin: 0, color: "var(--muted)", fontSize: 13.5, lineHeight: 1.55 }}>{row.note}</p>
                <div className="cp-dl-meta">
                  <span>
                    file <b>{row.file}</b>
                  </span>
                  <span>
                    inside <b>{row.entries.join(" · ")}</b>
                  </span>
                  <span>
                    sha256 <b>{row.sha256.slice(0, 32)}…</b>
                  </span>
                </div>
                <div className="cp-dl-foot">
                  <a className="cp-btn cp-btn--ember" href={row.api} data-testid={`download-btn-${row.platform}`}>
                    <DownloadIcon /> Download for {row.label}
                  </a>
                  <a className="cp-plain" href={row.href} download>
                    direct .zip
                  </a>
                </div>
              </div>
            ))}
          </div>
          <p className="cp-note" style={{ marginTop: 16 }}>
            The Mac launcher is a <b>.command</b> script, so macOS will ask once — right-click → Open is enough, or run
            <code style={{ fontFamily: "var(--cp-mono)" }}> chmod +x &quot;Zin Copilot.command&quot;</code>. It is unsigned because there is no
            signing certificate in this project, and it is 1.2 KB because it is not pretending to be something it is not.
          </p>
        </div>
      </section>

      <footer className="cp-foot">
        <div className="cp-wrap cp-foot-in">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="cp-foot-fox" src="/copilot/jmara-sticker.webp" alt="" width={46} height={44} />
          <span>
            Zin Copilot {INSTALLER_VERSION} · built in this repo · the fox is ours
          </span>
          <nav className="cp-foot-links">
            <Link href="/download">Download</Link>
            <Link href="/apex">The Face</Link>
            <Link href="/agent">Agent</Link>
            <Link href="/os">Desk</Link>
            <Link href="/privacy">Privacy</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
