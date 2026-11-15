"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CATEGORIES, LADDER, LEGAL, LINES, MEASURED, TOPIC, VOICES } from "@/linux/catalog";

/* /linux — the arsenal, and the face that explains it.
 *
 * The person who asked for this page sent a screenshot of a game-studio landing page (giant word
 * behind a lit-up character, three stat pills under it, neon magenta) and one link:
 * github.com/topics/kali-linux. What they asked for, in their words: "hak hda kaml khdma 3la linux
 * dak chi lakhasha bach twali kadir aya haja ok o gad wajiha dyalha mzn" — the whole Linux work, the
 * brutal stuff that makes the machine able to do anything, and give it a proper face — and
 * "mni nhal la page dyal linux hadik li fi lwajiha thdar tgoliya Holo Zin fach bghayti n3awnk b
 * sawt 7tirafi" — when the Linux page opens, the face should TALK: "Holo Zin, when you want help".
 *
 * So this page is two things at once, and both had to be real:
 *
 *   1. THE HUD. The look of the screenshot: one word behind the head, the head lit in magenta, the
 *      scanline crawl, three measured numbers in pills, the vertical rails. Drawn in CSS over one
 *      image this site generated (public/linux/holo-zin.webp) — no third-party asset, no webfont
 *      fetched from anywhere.
 *
 *   2. THE WORK. Under the HUD: the ladder from a clean machine to a running tool (real commands,
 *      copied with one press), Kali's twelve menus with the apt line that installs each one, the
 *      repositories behind each menu with stars measured on a stated date and a "stale" mark when a
 *      project stopped moving, the topic's own twelve biggest read live from GitHub, and one honest
 *      block about aim (loi 07-03, directive 2013/40, CFAA) because a page that hands somebody nmap
 *      and not that paragraph is a bad page.
 *
 *   3. THE VOICE. The head speaks. Real audio from this site's own keyless neural voices
 *      (/api/voice/say — Jamal in Darija, Christopher in English, both deep), the sentence shown as
 *      it plays, and a fallback to the browser's own voice with the reason printed when the
 *      endpoint is unreachable. Nothing is faked: if the good voice did not answer, the page says
 *      which voice did.
 */

type TopicState = {
  live: boolean;
  measuredOn: string;
  count: number;
  items: { name: string; stars: number; what: string; lang: string | null }[];
  why?: string;
};

const FALLBACK: TopicState = {
  live: false,
  measuredOn: MEASURED,
  count: TOPIC.repositories,
  items: TOPIC.biggest.map((repo) => ({ name: repo.name, stars: repo.stars, what: repo.what, lang: repo.lang })),
};

const n = (value: number) => new Intl.NumberFormat("en-US").format(value);

/** Stars, in the shape a person reads them: 95 139 → 95.1k */
const stars = (value: number) => (value >= 1000 ? `${(value / 1000).toFixed(value >= 10_000 ? 0 : 1)}k` : String(value));

/** A repository that has not been pushed to in a year is a fact, not a recommendation. */
function stale(pushed: string): boolean {
  if (!pushed) return false;
  const then = Date.parse(pushed);
  if (Number.isNaN(then)) return false;
  return Date.now() - then > 365 * 24 * 3600 * 1000;
}

function Copy({ text, small = false }: { text: string; small?: boolean }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <button
      type="button"
      className={`lh-copy${small ? " lh-copy-sm" : ""}${done ? " is-done" : ""}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          /* an http page or a browser without the clipboard API: select and copy by hand */
          const box = document.createElement("textarea");
          box.value = text;
          document.body.appendChild(box);
          box.select();
          document.execCommand("copy");
          box.remove();
        }
        setDone(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1400);
      }}
      aria-label={`Copy ${text}`}
    >
      {done ? "copied" : "copy"}
    </button>
  );
}

/** One of the three pills under the head: a ring, a number, a label. */
function Pill({ label, value, sub, display }: { label: string; value: number; sub: string; display?: string }) {
  const pct = Math.max(0.12, Math.min(1, Math.log10(Math.max(2, value)) / 5));
  const ring = 2 * Math.PI * 26;
  /* rounded: the server and the browser compute this in different float orders, and a 1e-14
     difference is enough for React to throw the whole tree away and re-render it on the client */
  const filled = (ring * pct).toFixed(2);
  return (
    <div className="lh-pill">
      <svg className="lh-ring" viewBox="0 0 60 60" aria-hidden="true">
        <circle cx="30" cy="30" r="26" className="lh-ring-track" />
        <circle
          cx="30"
          cy="30"
          r="26"
          className="lh-ring-fill"
          strokeDasharray={`${filled} ${ring.toFixed(2)}`}
        />
        <circle cx="30" cy="30" r="17" className="lh-ring-inner" />
      </svg>
      <div className="lh-pill-body">
        <div className="lh-pill-value">
          +{display ?? n(value)}
        </div>
        <div className="lh-pill-label">
          <strong>{label}</strong>
          <span>{sub}</span>
        </div>
      </div>
    </div>
  );
}

export function LinuxClient() {
  const [topic, setTopic] = useState<TopicState>(FALLBACK);
  const [asleep, setAsleep] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [engineNote, setEngineNote] = useState("");
  const [voiceId, setVoiceId] = useState(VOICES[0]!.id);
  const [heard, setHeard] = useState<string>("");
  const [failure, setFailure] = useState("");
  const [own, setOwn] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const objectUrl = useRef<string | null>(null);

  /* The topic, once, from the route that asks GitHub (an hour of cache behind it). If it does not
     answer, the measured numbers stay on screen and the page says so — never a spinner forever. */
  useEffect(() => {
    let alive = true;
    fetch("/api/linux/topic")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: TopicState | null) => {
        if (!alive || !data || !data.items?.length) return;
        setTopic(data);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  useEffect(() => () => {
    audio.current?.pause();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  const stop = useCallback(() => {
    audio.current?.pause();
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    async (text: string, lang: "arabe" | "english") => {
      const clean = text.replace(/\s+/g, " ").trim().slice(0, 900);
      if (!clean) return;
      setFailure("");
      setHeard(clean);
      stop();
      setSpeaking(true);
      const voice = VOICES.find((row) => row.id === voiceId) ?? VOICES[0]!;
      /* the engine is asked for by name: an Edge id is a voice somebody picked on purpose, so the
         ladder does not fall through to a different engine first */
      const url = `/api/voice/say?engine=edge&persona=hader&lang=${lang}&voice=${encodeURIComponent(voice.id)}&text=${encodeURIComponent(clean)}`;
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`voice: ${response.status}`);
        const blob = await response.blob();
        if (!blob.size) throw new Error("voice: empty");
        const engine = response.headers.get("x-zin-voice-engine") ?? "edge";
        const real = response.headers.get("x-zin-voice-edge-voice") ?? voice.id;
        setEngineNote(`${VOICES.find((row) => row.id === real)?.label ?? real} · ${engine} · ${Math.round(blob.size / 1024)} KB · keyless`);
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = URL.createObjectURL(blob);
        const player = audio.current ?? new Audio();
        audio.current = player;
        player.onended = () => setSpeaking(false);
        player.onerror = () => { setSpeaking(false); setFailure("the player could not read the file."); };
        player.src = objectUrl.current;
        await player.play();
      } catch (error) {
        /* the honest fallback: the device's own voice, and the reason printed */
        setFailure(`the endpoint did not answer (${error instanceof Error ? error.message : String(error)}). Speaking with the device voice instead.`);
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          const utter = new SpeechSynthesisUtterance(clean);
          utter.lang = lang === "arabe" ? "ar-MA" : "en-US";
          utter.rate = 0.94;
          utter.pitch = 0.85;
          utter.onend = () => setSpeaking(false);
          utter.onerror = () => setSpeaking(false);
          setEngineNote("device voice · speechSynthesis");
          window.speechSynthesis.speak(utter);
        } else {
          setSpeaking(false);
        }
      }
    },
    [stop, voiceId],
  );

  const totals = useMemo(() => {
    const repos = CATEGORIES.reduce((sum, category) => sum + category.repos.length, 0);
    return { repos, menus: CATEGORIES.length };
  }, []);

  return (
    <main className={`lh${speaking ? " is-talking" : ""}${asleep ? " is-asleep" : ""}`}>
      {/* ── the HUD ─────────────────────────────────────────────────────── */}
      <section className="lh-hero" id="top">
        <div className="lh-rail lh-rail-l" aria-hidden="true">
          <span className="lh-rail-dot" />
          <span>LH</span>
          <span className="lh-rail-v">FOLLOW US</span>
          <span className="lh-rail-icon">◈</span>
          <span className="lh-rail-icon">◉</span>
          <span className="lh-rail-icon">✕</span>
          <span className="lh-rail-v">SOCIAL</span>
        </div>
        <div className="lh-rail lh-rail-r" aria-hidden="true">
          <span className="lh-rail-v">SCROLL</span>
          <span className="lh-rail-dot" />
        </div>

        <div className="lh-hero-inner">
          <div className="lh-kickers">
            <span>ENTER THE ARSENAL · {n(topic.count)} REPOSITORIES</span>
            <span className="lh-kicker-r">
              <em>{topic.live ? "LIVE" : "MEASURED"}</em>
              <i>{topic.measuredOn}</i>
              <b>{asleep ? "◼" : "◉"}</b>
            </span>
          </div>

          <div className="lh-stage">
            <span className="lh-word" aria-hidden="true">KALI</span>
            <div className="lh-glow" aria-hidden="true" />
            <div className="lh-portrait">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/linux/holo-zin.webp" alt="Holo Zin — the face that reads this page out loud" width={768} height={1376} />
              <div className="lh-scanlines" aria-hidden="true" />
              <div className="lh-flicker" aria-hidden="true" />
              <div className="lh-ring-orbit" aria-hidden="true" />
            </div>
          </div>

          <div className="lh-speech">
              {speaking ? (
                <>
                  <span className="lh-eq" aria-hidden="true">
                    <i /><i /><i /><i /><i /><i /><i />
                  </span>
                  <span className="lh-speech-text">{heard.length > 150 ? `${heard.slice(0, 150)}…` : heard}</span>
                </>
              ) : (
                <span className="lh-speech-idle">HOLO ZIN · {engineNote || "ready to speak"}</span>
              )}
            </div>

          <div className="lh-cols">
            <div className="lh-col">
              <h1>
                KALI<span className="lh-thin"> ON </span>ZIN
              </h1>
              <p>
                Every Kali category — the metapackage that installs it in one command, the repositories
                behind it, and the stars measured on {topic.measuredOn}. And the face talks to you.
              </p>
              <div className="lh-cta-row">
                <a href="#ladder" className="lh-btn lh-btn-hot">
                  EXPLORE NOW <span aria-hidden="true">→</span>
                </a>
                <Link href="/tools" className="lh-btn">
                  THE TOOLBOX
                </Link>
              </div>
            </div>
            <div className="lh-col lh-col-r">
              <h2>THE VOICE</h2>
              <p>
                “Holo Zin, whenever you want my help.” One button: the face talks back — Arabic or
                English, a deep voice, no account and no key.
              </p>
              <div className="lh-cta-row">
                <button type="button" className="lh-btn lh-btn-hot" onClick={() => (speaking ? stop() : speak(LINES[0]!.text, LINES[0]!.lang))}>
                  {speaking ? "◼ STOP" : "◉ HEAR THE VOICE"}
                </button>
                <a href="#voice" className="lh-btn">
                  ALL THE LINES
                </a>
              </div>
            </div>
          </div>

          <div className="lh-pills">
            <Pill label="REPOSITORIES" value={topic.count} sub={`github topic · ${topic.live ? "read live" : `measured ${topic.measuredOn}`}`} />
            <Pill label="MENUS" value={totals.menus} sub={`${totals.repos} repositories, each with its apt line`} />
            <Pill label="VOICES" value={VOICES.length} sub="keyless neural voices · Arabic + English" display={String(VOICES.length)} />
            <button type="button" className="lh-arrow" aria-label="Go to the ladder" onClick={() => document.getElementById("ladder")?.scrollIntoView({ behavior: "smooth" })}>
              →
            </button>
          </div>
        </div>
      </section>

      {/* ── the ladder ─────────────────────────────────────────────────── */}
      <section className="lh-section" id="ladder">
        <header className="lh-head">
          <span className="lh-eyebrow">01 · THE LADDER</span>
          <h2>From a clean machine to working tools</h2>
          <p>Four rungs. Every line has a copy button, because a command you cannot copy is a command you will mistype.</p>
        </header>
        <div className="lh-ladder">
          {LADDER.map((rung) => (
            <article key={rung.id} className="lh-rung">
              <div className="lh-rung-head">
                <span className="lh-rung-id">{rung.label}</span>
                <h3>{rung.want}</h3>
              </div>
              <ul className="lh-lines">
                {rung.lines.map((line) => (
                  <li key={line.cmd}>
                    <div className="lh-cmd">
                      <code>{line.cmd}</code>
                      <Copy text={line.cmd} />
                    </div>
                    <p>{line.note}</p>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* ── the menus ──────────────────────────────────────────────────── */}
      <section className="lh-section" id="menus">
        <header className="lh-head">
          <span className="lh-eyebrow">02 · THE MENUS</span>
          <h2>Kali in {CATEGORIES.length} menus — each with its own apt line</h2>
          <p>
            By menu, not by stars. Every card: the metapackage that installs the category, the repos
            still being pushed (old ones marked «stale»), and the trap people walk into.
          </p>
        </header>
        <div className="lh-cards">
          {CATEGORIES.map((category) => (
            <article key={category.id} className="lh-card">
              <div className="lh-card-head">
                <h3>{category.label}</h3>
                <span className="lh-card-want">{category.want}</span>
              </div>
              {category.meta ? (
                <div className="lh-apt">
                  <code>sudo apt install -y {category.meta}</code>
                  <Copy text={`sudo apt install -y ${category.meta}`} small />
                </div>
              ) : (
                <div className="lh-apt lh-apt-none">no metapackage — clone the repo</div>
              )}
              <ul className="lh-repos">
                {category.repos.map((repo) => (
                  <li key={repo.name}>
                    <a href={repo.url} target="_blank" rel="noreferrer noopener">
                      {repo.name}
                    </a>
                    <span className="lh-star" title={`${n(repo.stars)} stars on GitHub, measured ${MEASURED}`}>★ {stars(repo.stars)}</span>
                    {repo.lang ? <span className="lh-lang">{repo.lang}</span> : null}
                    {stale(repo.pushed) ? (
                      <span className="lh-stale" title={`last push ${repo.pushed}`}>stale</span>
                    ) : null}
                    <p>{repo.what}</p>
                    {repo.apt ? <span className="lh-aptpkg">apt: {repo.apt}</span> : <span className="lh-aptpkg lh-aptpkg-none">no kali package — clone it</span>}
                  </li>
                ))}
              </ul>
              <p className="lh-trap">
                <strong>l-trappe</strong> {category.trap}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* ── the topic, alive ───────────────────────────────────────────── */}
      <section className="lh-section" id="topic">
        <header className="lh-head">
          <span className="lh-eyebrow">03 · THE TOPIC</span>
          <h2>
            {n(topic.count)} repository f <a href={TOPIC.url} target="_blank" rel="noreferrer noopener">topic/{TOPIC.slug}</a>
          </h2>
          <p>
            {topic.live
              ? "The top 12, read live from GitHub and ranked by stars."
              : "GitHub did not answer — these are the top 12 as measured on " + topic.measuredOn + "."}
          </p>
          {topic.why ? <p className="lh-why">{topic.why}</p> : null}
        </header>
        <ol className="lh-topic">
          {topic.items.map((repo, index) => (
            <li key={repo.name}>
              <span className="lh-rank">{String(index + 1).padStart(2, "0")}</span>
              <a href={`https://github.com/${repo.name}`} target="_blank" rel="noreferrer noopener">{repo.name}</a>
              <span className="lh-topic-star">★ {stars(repo.stars)}</span>
              {repo.lang ? <span className="lh-lang">{repo.lang}</span> : null}
              <p>{repo.what}</p>
            </li>
          ))}
        </ol>
        <p className="lh-note">
          Stars measure fame, not quality: TheFatRat — one of the biggest on this list — was last
          pushed in 2024-03. It is here because it is on that GitHub list, not because we recommend it.
          Where a repo touches the law, the card above tells you the apt package and the trap, not just
          the star count.
        </p>
      </section>

      {/* ── the voice ──────────────────────────────────────────────────── */}
      <section className="lh-section lh-voice" id="voice">
        <header className="lh-head">
          <span className="lh-eyebrow">04 · THE VOICE</span>
          <h2>Holo Zin talks to you</h2>
          <p>
            Pick a line, pick a voice, and listen. Every voice here is keyless — no account, no
            allowance — and the page tells you which engine actually spoke.
          </p>
        </header>

        <div className="lh-voice-grid">
          <div className="lh-voice-face">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/linux/holo-zin.webp" alt="" width={768} height={1376} />
            <div className="lh-voice-halo" aria-hidden="true" />
            <div className="lh-voice-badge">{speaking ? "SPEAKING" : "STANDBY"}</div>
          </div>

          <div className="lh-voice-panel">
            <div className="lh-voices" role="radiogroup" aria-label="Voice">
              {VOICES.map((voice) => (
                <button
                  key={voice.id}
                  type="button"
                  role="radio"
                  aria-checked={voiceId === voice.id}
                  className={`lh-voice-chip${voiceId === voice.id ? " is-on" : ""}`}
                  onClick={() => setVoiceId(voice.id)}
                >
                  <strong>{voice.label}</strong>
                  <span>{voice.note}</span>
                </button>
              ))}
            </div>

            <ul className="lh-say">
              {LINES.map((line) => (
                <li key={line.id}>
                  <button type="button" className="lh-say-btn" onClick={() => speak(line.text, line.lang)}>
                    <span className="lh-say-play" aria-hidden="true">▶</span>
                    <span className="lh-say-label">{line.say}</span>
                    <span className="lh-say-lang">{line.lang === "arabe" ? "arabe" : "english"}</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="lh-own">
              <label htmlFor="lh-own-text">or type something for me to read</label>
              <div className="lh-own-row">
                <input
                  id="lh-own-text"
                  value={own}
                  maxLength={400}
                  placeholder="bonjour, que contient cette page ?"
                  onChange={(event) => setOwn(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") speak(own, "arabe"); }}
                />
                <button type="button" className="lh-btn lh-btn-hot" disabled={!own.trim()} onClick={() => speak(own, "arabe")}>
                  LIRE
                </button>
              </div>
              <p className="lh-own-note">Latin or Arabic letters — the sentence is never cut (≤ 400 characters).</p>
            </div>

            <div className="lh-voice-status" aria-live="polite">
              {speaking ? (
                <>
                  <span className="lh-eq" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>
                  <span>{engineNote || "speaking…"}</span>
                  <button type="button" className="lh-stop" onClick={stop}>stop</button>
                </>
              ) : (
                <span>{engineNote || "nothing is speaking right now"}</span>
              )}
            </div>
            {failure ? <p className="lh-failure">{failure}</p> : null}
          </div>
        </div>
      </section>

      {/* ── the law ────────────────────────────────────────────────────── */}
      <section className="lh-section lh-legal" id="law">
        <div>
          <span className="lh-eyebrow">05 · THE AIM</span>
          <h2>{LEGAL.title}</h2>
          <p>{LEGAL.line}</p>
        </div>
        <ul>
          {LEGAL.safe.map((row) => (
            <li key={row}>{row}</li>
          ))}
        </ul>
        <div className="lh-legal-links">
          <Link href="/security">security audit</Link>
          <Link href="/understand">understand a site</Link>
          <Link href="/terminal">terminal</Link>
        </div>
      </section>

      {/* ── what else is on the shelf ─────────────────────────────────── */}
      <section className="lh-section lh-more">
        <header className="lh-head">
          <span className="lh-eyebrow">06 · THE REST OF THE SHELF</span>
          <h2>This page is the door — there is more behind it</h2>
        </header>
        <div className="lh-more-grid">
          <Link href="/tools" className="lh-more-card">
            <strong>Linux tools</strong>
            <span>7 commands that run here for free, and the local kit (ComfyUI, Metasploit, LocalAI…)</span>
          </Link>
          <Link href="/commands" className="lh-more-card">
            <strong>Command book</strong>
            <span>The shell on one page, with the trap written next to every command</span>
          </Link>
          <Link href="/shell" className="lh-more-card">
            <strong>Shell setup</strong>
            <span>zsh + oh-my-zsh: the .zshrc this site actually uses</span>
          </Link>
          <Link href="/linux#ladder" className="lh-more-card lh-more-current">
            <strong>Kali arsenal</strong>
            <span>Where you are: the mental ladder, the 12 menus, the voice</span>
          </Link>
        </div>
      </section>

      <footer className="lh-foot">
        <span>
          every number measured on <strong>{MEASURED}</strong> (topic: {topic.live ? "read live" : "static"}) · voices from Edge neural, keyless · the face: an image made for this site
        </span>
        <button type="button" className="lh-sleep" onClick={() => { setAsleep((value) => !value); if (speaking) stop(); }}>
          {asleep ? "◉ wake" : "◼ sleep"}
        </button>
      </footer>
    </main>
  );
}
