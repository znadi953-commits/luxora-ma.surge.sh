"use client";

/* /animate — the animation agent's catalogue, as a page.
 *
 * Shaped after the "for agents" page Higgsfield ships (a rail of categories, one card per agent, the
 * exact prompt on the card, one button that hands the job over) because that layout is right: the
 * selling point of an animation agent is not a paragraph about latency, it is seeing the move.
 *
 * What is different, deliberately: every card here can be *run*, for free. "Copy prompt" gives the
 * exact string a video model obeys. "Ask the agent" hands the same preset to our own agent in Darija —
 * it owns generate_video, so the card ends in a clip inside /library, not in a link to somebody else's
 * checkout. The preview above each card is drawn in SVG and animated in CSS (src/motion-lab/animate.css)
 * so playing eighteen looping shots costs the page 0 bytes of video.
 */

import Link from "next/link";
import { useId, useMemo, useState } from "react";

import { AGENT_PREFILL_KEY } from "@/app-shell/agent-prefill";

import { KINDS, PRESETS, agentTask, buildPrompt, type Preset, type PresetKind } from "./presets";

import "./animate.css";

const ACCENT = "#d1fe17";
const COOL = "#5ff0ff";
const PINK = "#ff4fa3";
const FAINT = "rgba(255,255,255,.30)";
const LINE = "rgba(255,255,255,.14)";

/** The room every camera move is shot in. Two layers on purpose: `.bg` and `.subj` are animated
 *  separately by the parallax moves (orbit, dolly zoom, bullet time), the whole `.cam` for the rest. */
function Room({ id, kind }: { id: string; kind: string }) {
  const product = kind === "product-spin";
  const vertical = kind === "vertical-hook";
  const remake = kind === "remake";
  return (
    <>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#141821" />
          <stop offset="62%" stopColor="#0d1016" />
          <stop offset="100%" stopColor="#070a0e" />
        </linearGradient>
        <linearGradient id={`${id}-card`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1c2530" />
          <stop offset="100%" stopColor="#111820" />
        </linearGradient>
        <linearGradient id={`${id}-sweep`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="rgba(209,254,23,0)" />
          <stop offset="50%" stopColor="rgba(209,254,23,.55)" />
          <stop offset="100%" stopColor="rgba(209,254,23,0)" />
        </linearGradient>
        <clipPath id={`${id}-frame`}>
          <rect x="0" y="0" width="320" height="180" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-frame)`}>
        <rect width="320" height="180" fill={`url(#${id}-sky)`} />
        <g className="cam">
          <g className="bg">
            {/* the room: a horizon, a floor grid and two blocks for parallax to bite on */}
            <rect x="0" y="96" width="320" height="84" fill="#0b0f14" />
            {[104, 116, 132, 152, 176].map((y, index) => (
              <line key={y} x1="0" y1={y} x2="320" y2={y} stroke={LINE} strokeWidth={index === 0 ? 1 : 0.7} opacity={0.5 - index * 0.07} />
            ))}
            {[-40, 20, 80, 140, 200, 260, 320, 380].map((x) => (
              <line key={x} x1={x} y1="96" x2={160 + (x - 160) * 1.9} y2="180" stroke={LINE} strokeWidth="0.7" opacity="0.22" />
            ))}
            <rect x="26" y="80" width="30" height="30" rx="2" fill="#151b23" stroke="rgba(255,255,255,.09)" />
            <rect x="252" y="86" width="40" height="24" rx="2" fill="#131922" stroke="rgba(255,255,255,.09)" />
            <rect x="60" y="60" width="9" height="9" rx="1" fill={COOL} opacity="0.5" />
            <rect x="238" y="52" width="6" height="6" rx="1" fill={PINK} opacity="0.55" />
          </g>

          {remake ? (
            <>
              {/* the reference frame, then your subject: same motion, different person */}
              <g className="ref" opacity="0.9">
                <rect x="120" y="44" width="80" height="96" rx="6" fill="#1a222c" stroke={PINK} strokeWidth="1.2" opacity="0.75" />
                <circle cx="160" cy="74" r="14" fill="none" stroke={PINK} strokeWidth="1.4" opacity="0.8" />
                <path d="M136 118c6-14 42-14 48 0" fill="none" stroke={PINK} strokeWidth="1.4" opacity="0.8" />
                <text x="124" y="38" fill={PINK} fontSize="7" fontFamily="ui-monospace,monospace" opacity="0.9">
                  REFERENCE
                </text>
              </g>
              <g className="subj">
                <rect x="120" y="44" width="80" height="96" rx="6" fill={`url(#${id}-card)`} stroke={ACCENT} strokeWidth="1.3" />
                <circle cx="160" cy="72" r="13" fill="#26313d" stroke={ACCENT} strokeWidth="1.1" />
                <path d="M137 116c5-15 41-15 46 0" fill="#1e2833" stroke={ACCENT} strokeWidth="1.1" />
                <text x="124" y="38" fill={ACCENT} fontSize="7" fontFamily="ui-monospace,monospace">
                  YOUR SUBJECT
                </text>
              </g>
            </>
          ) : product ? (
            <g className="prod">
              <ellipse cx="160" cy="132" rx="52" ry="9" fill="#000" opacity="0.5" />
              <rect x="128" y="66" width="64" height="64" rx="8" fill={`url(#${id}-card)`} stroke="rgba(255,255,255,.24)" />
              <rect x="140" y="84" width="40" height="5" rx="2.5" fill={ACCENT} opacity="0.85" />
              <rect x="140" y="96" width="26" height="4" rx="2" fill="rgba(255,255,255,.35)" />
              <rect x="128" y="66" width="64" height="64" rx="8" fill="none" stroke={COOL} strokeWidth="0.8" opacity="0.5" />
            </g>
          ) : (
            <g className="subj">
              <rect x="126" y="50" width="68" height="90" rx="7" fill={`url(#${id}-card)`} stroke="rgba(255,255,255,.22)" />
              <circle cx="160" cy="78" r="13" fill="#28323e" stroke={ACCENT} strokeWidth="1.1" />
              <path d="M140 122c4-16 36-16 40 0" fill="#202a35" stroke={ACCENT} strokeWidth="1.1" />
              <circle cx="160" cy="78" r="4" fill={ACCENT} opacity="0.85" />
            </g>
          )}

          {product ? (
            <g className="sweep">
              <rect x="60" y="40" width="26" height="120" fill={`url(#${id}-sweep)`} opacity="0.5" />
            </g>
          ) : null}
          {kind === "aura-edit" ? <rect className="flash" width="320" height="180" fill="#fff" opacity="0" /> : null}
        </g>

        {/* the viewfinder, drawn outside the camera group so it never moves with the shot */}
        {vertical ? (
          <rect x="104" y="8" width="112" height="164" fill="none" stroke={ACCENT} strokeWidth="0.8" strokeDasharray="4 4" opacity="0.5" />
        ) : null}
        <path d="M8 8h16M8 8v16M312 8h-16M312 8v16M8 172h16M8 172v-16M312 172h-16M312 172v-16" stroke="rgba(255,255,255,.32)" strokeWidth="1.2" fill="none" />
        <circle cx="20" cy="164" r="2.4" fill={PINK} opacity="0.85" />
        <text x="28" y="167" fill={FAINT} fontSize="6.5" fontFamily="ui-monospace,monospace" letterSpacing="1">
          {kind.toUpperCase()}
        </text>
      </g>
    </>
  );
}

/** The explainer and editorial previews get their own drawings — a camera move on a talking head says
 *  nothing about a stickman cartoon. */
function Stickman({ id }: { id: string }) {
  return (
    <>
      <defs>
        <clipPath id={`${id}-frame`}>
          <rect width="320" height="180" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-frame)`}>
        <rect width="320" height="180" fill="#f4f1e8" />
        <g stroke="#141210" strokeWidth="2.4" fill="none" strokeLinecap="round">
          <g className="draw">
            <circle cx="150" cy="62" r="12" />
            <line x1="150" y1="74" x2="150" y2="112" />
            <line x1="150" y1="84" x2="130" y2="96" />
            <line x1="150" y1="84" x2="172" y2="74" />
            <line x1="150" y1="112" x2="136" y2="134" />
            <line x1="150" y1="112" x2="166" y2="134" />
          </g>
          <g opacity="0.55">
            <rect x="206" y="52" width="58" height="42" rx="3" />
            <line x1="212" y1="64" x2="256" y2="64" />
            <line x1="212" y1="76" x2="246" y2="76" />
          </g>
        </g>
        <rect x="66" y="18" width="66" height="7" rx="3.5" fill="#141210" opacity="0.12" />
        <text x="66" y="14" fill="#141210" fontSize="9" fontFamily="ui-monospace,monospace" opacity="0.75">
          ONE IDEA
        </text>
      </g>
    </>
  );
}

function Editorial({ id }: { id: string }) {
  return (
    <>
      <defs>
        <clipPath id={`${id}-frame`}>
          <rect width="320" height="180" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-frame)`}>
        <rect width="320" height="180" fill="#0e1014" />
        <g className="still">
          <rect x="150" y="26" width="150" height="128" fill="#1b222c" stroke="rgba(255,255,255,.1)" />
          <rect x="166" y="44" width="60" height="92" fill="#232c38" />
          <rect x="236" y="62" width="48" height="74" fill="#1e2631" />
        </g>
        <g className="type">
          <rect x="18" y="54" width="124" height="13" fill={ACCENT} opacity="0.9" />
          <rect x="18" y="74" width="96" height="13" fill={ACCENT} opacity="0.75" />
          <rect x="18" y="94" width="112" height="6" fill="rgba(255,255,255,.35)" />
          <rect x="18" y="106" width="80" height="6" fill="rgba(255,255,255,.22)" />
        </g>
        <rect x="18" y="130" width="40" height="3" fill={PINK} opacity="0.85" />
        <text x="18" y="44" fill="rgba(255,255,255,.45)" fontSize="7" fontFamily="ui-monospace,monospace" letterSpacing="1.4">
          ARCHIVE / 1963
        </text>
      </g>
    </>
  );
}

function Shot({ preset }: { preset: Preset }) {
  const id = useId().replace(/[:]/g, "");
  return (
    <svg className="pv" data-kind={preset.id} viewBox="0 0 320 180" role="img" aria-label={`${preset.name} — preview`}>
      {preset.id === "stickman" ? <Stickman id={id} /> : preset.id === "editorial" ? <Editorial id={id} /> : <Room id={id} kind={preset.id} />}
    </svg>
  );
}

export function AnimateLab() {
  const [kind, setKind] = useState<PresetKind | "all">("all");
  const [subject, setSubject] = useState("a Moroccan ceramic teapot on a walnut table, warm window light");
  const [filter, setFilter] = useState("");
  const [copied, setCopied] = useState("");

  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return PRESETS.filter((preset) => {
      const inKind = kind === "all" || preset.kind === kind;
      if (!inKind) return false;
      if (!needle) return true;
      return `${preset.name} ${preset.line} ${preset.command} ${preset.tags.join(" ")} ${preset.move}`
        .toLowerCase()
        .includes(needle);
    });
  }, [kind, filter]);

  const copy = async (preset: Preset) => {
    const text = buildPrompt(preset, subject);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard blocked (iframe, no permission): the prompt is on screen and selectable anyway */
    }
    setCopied(preset.id);
    window.setTimeout(() => setCopied(""), 1600);
  };

  const toAgent = (preset: Preset) => {
    try {
      sessionStorage.setItem(AGENT_PREFILL_KEY, JSON.stringify({ text: agentTask(preset, subject), send: false }));
    } catch {
      /* private mode: the agent still opens, only the prefilled task is lost */
    }
  };

  return (
    <main className="an">
      <header className="an-hero">
        <p className="an-kicker">The animation agent</p>
        <h1>
          A still does not move. <em>Say how the camera moves</em> and it does.
        </h1>
        <p>
          Eighteen presets — every camera move a video model actually obeys, the reference-remake flow, and the two explainer
          formats — each one written as an exact prompt, not a button that hides it. Pick a move, write what you are shooting,
          then copy the prompt or hand the job to our agent: it has <b>generate_video</b> and will render it on the free
          open models.
        </p>
        <div className="an-steps">
          <div className="an-step">
            <i>01 · SUBJECT</i>
            <b>The thing that must stay</b>
            <span>One sentence: what it is, what it is standing on, where the light comes from.</span>
          </div>
          <div className="an-step">
            <i>02 · MOVE</i>
            <b>The camera, with numbers</b>
            <span>“pushes in, wide to medium, constant speed” — a model obeys numbers, not adjectives.</span>
          </div>
          <div className="an-step">
            <i>03 · KEEP / AVOID</i>
            <b>What breaks it</b>
            <span>Free models warp labels and slide feet. The prompt says what may not happen.</span>
          </div>
          <div className="an-step">
            <i>04 · RENDER</i>
            <b>Free, on open models</b>
            <span>Wan 2.2 image-to-video and LTX — 2 to 6 seconds, 768 × 448. No card, no credits.</span>
          </div>
        </div>
      </header>

      <div className="an-bar">
        <label htmlFor="an-subject">
          <input
            id="an-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="What are you shooting? e.g. a woman in a white djellaba, rooftop at golden hour"
            aria-label="The subject every prompt is built around"
          />
        </label>
        <span className="an-count">
          {shown.length} of {PRESETS.length} presets
        </span>
      </div>

      <div className="an-body">
        <nav className="an-rail" aria-label="Preset kinds">
          {KINDS.map((entry) => (
            <button key={entry.id} type="button" aria-pressed={kind === entry.id} onClick={() => setKind(entry.id)}>
              {entry.label}
              <span>{entry.note}</span>
            </button>
          ))}
        </nav>

        <div>
          <label htmlFor="an-search" style={{ display: "block", marginBottom: 12 }}>
            <input
              id="an-search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search the presets — orbit, product, hook, reference…"
              aria-label="Search presets"
              style={{
                width: "100%",
                background: "var(--s2)",
                border: "1px solid var(--line-2)",
                borderRadius: 11,
                color: "var(--tx)",
                font: "inherit",
                fontSize: 13.5,
                padding: "10px 13px",
              }}
            />
          </label>

          <div className="an-grid">
            {shown.map((preset) => (
              <article className="an-card" key={preset.id}>
                <div className="an-shot">
                  <Shot preset={preset} />
                </div>
                <div className="an-card-body">
                  <h3>{preset.name}</h3>
                  <p>{preset.line}</p>
                  <div className="an-chips">
                    <span className="cmd">{preset.command}</span>
                    <span>
                      {preset.seconds[0]}–{preset.seconds[1]}s
                    </span>
                    {preset.tags.slice(0, 2).map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  <div className="an-prompt">{buildPrompt(preset, subject)}</div>
                  <div className="an-actions">
                    <button type="button" onClick={() => copy(preset)}>
                      {copied === preset.id ? "copied ✓" : "Copy prompt"}
                    </button>
                    <Link className="go" href="/agent" onClick={() => toAgent(preset)}>
                      Ask the agent
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {shown.length === 0 ? (
            <p style={{ color: "var(--tx3)", fontSize: 13, padding: "18px 2px" }}>
              Nothing matches “{filter}”. The rail above is the whole catalogue.
            </p>
          ) : null}
        </div>
      </div>

      <p className="an-note">
        <b>What this page is, and what it is not.</b> The presets are the idea Higgsfield sells as Genjutsu and its camera
        presets; the compute is not theirs. They run Sora, Veo and Kling on paid GPUs — we run Wan 2.2 image-to-video and LTX on
        the free Hugging Face tier, so a clip here is 2–6 seconds at 768 × 448 rather than 10 seconds at 1080p. The prompt is
        the part that carries the quality, and it is the part you keep: <code>{buildPrompt(PRESETS[0]!, "…")}</code> works on
        any model, ours or theirs. The reference-remake flow is the honest version of “remake a video with your subject”: read
        the beats in <Link href="/remix">/remix</Link>, read the shots in <Link href="/understand">/understand</Link>, then
        re-shoot beat by beat — no model we can afford will copy a motion vector from an arbitrary clip for free, and a page
        that pretends otherwise is selling you a queue position.
      </p>
    </main>
  );
}
