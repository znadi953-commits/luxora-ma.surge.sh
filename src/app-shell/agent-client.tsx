"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";

import type { Artifact } from "@/agent/tools";
import { SiteBlock } from "@/router-ui/creator-blocks";
import { RichText } from "@/router-ui/rich-text";

import { AGENT_PREFILL_KEY } from "./agent-prefill";
import { agentBusy, agentSaid, onAgentRun } from "./agent-bus";
import { Icons, type IconName } from "./icons";
import { readRegisterChoice, saveRegisterChoice } from "./register-store";
import type { Register } from "@/agent/register";
import { MascotBuddy } from "@/app-shell/mascot-buddy";
import type { Code } from "@/agent/codes";
import { CodeMenu, CodePill, CodeStrip, codeInForce, menuMatches, paletteQuery, withoutCode } from "@/agent-ui/code-menu";
import { signalAgent } from "@/mascot/live";

/* Zin Agent: one task box, a live timeline of what the agent does (each tool and its result:
   sources, images, videos, voice, websites, business tables), then its answer. The conversation
   continues: follow-ups see the earlier answers. Saved in this browser. */

type Step = {
  id: string;
  tool: string;
  label: string;
  detail: string;
  note: string;
  state: "run" | "ok" | "fail";
  summary?: string;
  artifact?: Artifact;
  links?: { label: string; url: string }[];
};
type UserTurn = { kind: "user"; id: string; text: string; images: string[]; imageCount?: number };
type AgentTurn = {
  kind: "agent";
  id: string;
  steps: Step[];
  answer: string;
  status: string;
  error: string;
  model: string;
  /** who answered (gemini, groq, …) — the same name the mascot takes its colour from */
  provider?: string;
  /** how it was asked, e.g. "tool · temp 0.35 · top_p 0.9" */
  sampling?: string;
  done: boolean;
  sites: Record<string, string>;
  notes?: string[];
  episodes?: number;
  grade?: { score: number; verdict: string; hedged: boolean };
  /** the code this answer was written under, said by the server (src/agent/codes.ts) */
  code?: { id: string; label: string; badge: string };
};
type Turn = UserTurn | AgentTurn;

const STORE_KEY = "zin.agent.v1";
const MAX_IMAGES = 4;

const TOOL_ICONS: Record<string, IconName> = {
  web_search: "search",
  read_url: "globe",
  generate_image: "image",
  generate_video: "video",
  build_website: "site",
  find_businesses: "leads",
  business_contacts: "mail",
  speak: "voice",
  instagram: "insta",
};

const EXAMPLES: { title: string; text: string }[] = [
  { title: "Lead list + pitch", text: "Find 15 restaurants in Marrakech with their phone numbers and websites, then write a short WhatsApp message offering them a new website." },
  { title: "Website from an idea", text: "Build a modern website for a beauty salon in Casablanca called Lina Beauty: services, prices in MAD, gallery, reviews, booking form and WhatsApp button." },
  { title: "Reverse-engineer a site", text: "Reverse-engineer https://stripe.com: what is it built with, which bundles and libraries does it load, which endpoints does the code call, and is anything leaking?" },
  { title: "Build me a small app", text: "Build me a Moroccan VAT calculator app: enter the amount before tax, pick 20% / 13% / 10%, show VAT and the total in MAD, copy the result, and keep a history of the last calculations." },
  { title: "Research a topic", text: "What are the latest news about electric cars in Morocco? Give me a short summary with sources." },
  { title: "Instagram launch", text: "Plan a 7-day Instagram launch for my new coffee shop: post ideas, captions with hashtags, and one image for the first post." },
  { title: "Promo video", text: "Make a 9:16 promo video of a steaming cup of Moroccan mint tea on a riad terrace at sunset." },
  { title: "Voice-over", text: "Write a 20-second radio ad for a gym opening in Rabat and record it as a voice-over." },
];

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not read the picture."));
      element.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function summarizeTurn(turn: AgentTurn): string {
  const made = turn.steps
    .filter((step) => step.state === "ok" && step.artifact)
    .map((step) => {
      const artifact = step.artifact!;
      if (artifact.kind === "image" || artifact.kind === "video" || artifact.kind === "audio") return `[${artifact.kind} made: ${artifact.url}]`;
      if (artifact.kind === "site") return `[website built: ${step.summary ?? "site"}]`;
      if (artifact.kind === "places") return `[${artifact.places.length} businesses found for ${artifact.query}]`;
      return "";
    })
    .filter(Boolean)
    .join(" ");
  return `${turn.answer}${made ? `\n\n${made}` : ""}`.trim();
}

function csv(places: Extract<Artifact, { kind: "places" }>["places"]): string {
  const rows = [["Name", "Category", "Rating", "Reviews", "Phone", "Website", "Address", "Maps"]];
  for (const place of places) rows.push([place.name, place.category, String(place.rating ?? ""), String(place.reviews ?? ""), place.phone ?? "", place.website ?? "", place.address, place.mapsUrl]);
  return rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
}

function ArtifactView({ artifact, published, onPublished }: { artifact: Artifact; published?: string; onPublished: (url: string) => void }) {
  switch (artifact.kind) {
    case "image":
      return (
        <div className="zn-stack" style={{ gap: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="zn-artifact-img" src={artifact.url} alt={artifact.prompt} loading="lazy" />
          <div className="zn-row">
            <a className="zn-btn zn-btn-sm" href={artifact.url} download target="_blank" rel="noreferrer">
              Download
            </a>
          </div>
        </div>
      );
    case "video":
      return (
        <div className="zn-stack" style={{ gap: 8 }}>
          <video className="zn-artifact-video" src={artifact.url} controls playsInline loop />
          <div className="zn-row">
            <a className="zn-btn zn-btn-sm" href={artifact.url} download target="_blank" rel="noreferrer">
              Download
            </a>
          </div>
        </div>
      );
    case "audio":
      return <audio src={artifact.url} controls style={{ width: "min(100%, 460px)" }} />;
    case "site":
      return (
        <div className="rt" style={{ minHeight: 0, background: "transparent" }}>
          <SiteBlock code={artifact.html} closed pending={false} published={published} onPublished={onPublished} />
        </div>
      );
    case "sources":
      return artifact.items.length ? (
        <div className="zn-sources">
          {artifact.items.map((item) => (
            <a key={item.url} href={item.url} target="_blank" rel="noreferrer" title={item.title}>
              {item.title || item.url}
            </a>
          ))}
        </div>
      ) : null;
    case "places":
      return (
        <div className="zn-stack" style={{ gap: 8 }}>
          <div className="zn-table-wrap zn-places" style={{ maxHeight: 340, overflowY: "auto" }}>
            <table className="zn-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Rating</th>
                  <th>Phone</th>
                  <th>Website</th>
                </tr>
              </thead>
              <tbody>
                {artifact.places.map((place) => (
                  <tr key={place.id}>
                    <td>
                      <a href={place.mapsUrl} target="_blank" rel="noreferrer">
                        {place.name}
                      </a>
                      <div className="zn-faint" style={{ fontSize: 12 }}>
                        {place.category}
                      </div>
                    </td>
                    <td className="zn-num">{place.rating ? `${place.rating} (${place.reviews ?? 0})` : "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{place.phone ? <a href={`tel:${place.phone}`}>{place.phone}</a> : "—"}</td>
                    <td style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {place.website ? (
                        <a href={place.website} target="_blank" rel="noreferrer">
                          {place.website.replace(/^https?:\/\/(www\.)?/, "")}
                        </a>
                      ) : (
                        <span className="zn-badge zn-badge-warn">No website</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="zn-row">
            <a className="zn-btn zn-btn-sm" href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv(artifact.places))}`} download={`${artifact.query.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`}>
              Export CSV
            </a>
          </div>
        </div>
      );
    case "contacts":
      return (
        <div className="zn-stack" style={{ gap: 6, fontSize: 14 }}>
          <div>
            <span className="zn-faint">E-mails:</span> {artifact.emails.length ? artifact.emails.join(", ") : "none found"}
          </div>
          {artifact.phones.length ? (
            <div>
              <span className="zn-faint">Phones:</span> {artifact.phones.join(", ")}
            </div>
          ) : null}
          {Object.keys(artifact.socials).length ? (
            <div className="zn-sources">
              {Object.entries(artifact.socials).map(([key, value]) => (
                <a key={key} href={value} target="_blank" rel="noreferrer">
                  {key}
                </a>
              ))}
            </div>
          ) : null}
        </div>
      );
    case "text":
      return (
        <div className="rt" style={{ minHeight: 0, background: "transparent", fontSize: 14 }}>
          <RichText text={artifact.text} />
        </div>
      );
    default:
      return null;
  }
}

function StepView({ step, published, onPublished }: { step: Step; published?: string; onPublished: (url: string) => void }) {
  const big = step.artifact && ["image", "video", "audio", "site", "places"].includes(step.artifact.kind);
  const [open, setOpen] = useState(Boolean(big));
  useEffect(() => {
    if (big) setOpen(true);
  }, [big]);
  const Icon = Icons[TOOL_ICONS[step.tool] ?? "sparkles"];
  return (
    <div className="zn-tl-step">
      <button type="button" className="zn-tl-head" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span className="zn-tl-state" data-state={step.state}>
          {step.state === "ok" ? <Icons.check /> : step.state === "fail" ? <Icons.x /> : null}
        </span>
        <span style={{ color: "var(--accent)", display: "grid", width: 18, height: 18 }}>
          <Icon />
        </span>
        <span className="zn-grow">
          {step.label}
          {step.detail ? <small>{step.detail}</small> : null}
        </span>
        {step.summary ? (
          <span className="zn-badge" style={{ maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }}>
            {step.summary}
          </span>
        ) : null}
      </button>
      {open && (step.note || step.artifact) ? (
        <div className="zn-tl-body">
          {step.note ? <div className="zn-tl-note">{step.note}</div> : null}
          {step.artifact ? <ArtifactView artifact={step.artifact} published={published} onPublished={onPublished} /> : null}
          {step.links?.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {step.links.map((link) => (
                <a key={link.url} href={link.url} className="zn-btn zn-btn--ghost zn-btn--sm" style={{ textDecoration: "none" }}>
                  {link.label} →
                </a>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function AgentClient() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [register, setRegister] = useState<Register>("fusha");
  const [busy, setBusy] = useState(false);
  const [attachError, setAttachError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const loaded = useRef(false);
  const turnsRef = useRef<Turn[]>([]);
  turnsRef.current = turns;
  /* which row of the code menu the arrow keys are on */
  const [codeIndex, setCodeIndex] = useState(0);
  useEffect(() => {
    setCodeIndex(0);
  }, [text]);

  /* restore + save */
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as Turn[];
      if (Array.isArray(saved)) setTurns(saved.map((turn) => (turn.kind === "agent" && !turn.done ? { ...turn, done: true, status: "", error: turn.answer ? "" : "Stopped." } : turn)));
    } catch {
      /* fresh start */
    }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    const compact = turns.slice(-30).map((turn) => (turn.kind === "user" ? { ...turn, images: [], imageCount: turn.images.length || turn.imageCount } : turn));
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(compact));
    } catch {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(compact.slice(-6)));
      } catch {
        /* storage full */
      }
    }
  }, [turns]);

  /* the register is read once on mount, and written whenever it changes */
  useEffect(() => {
    setRegister(readRegisterChoice());
  }, []);
  const chooseRegister = (next: Register) => {
    setRegister(next);
    saveRegisterChoice(next);
  };

  const scrollDown = useCallback(() => {
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }));
  }, []);

  const patchAgent = useCallback((id: string, change: (turn: AgentTurn) => AgentTurn) => {
    setTurns((current) => current.map((turn) => (turn.kind === "agent" && turn.id === id ? change(turn) : turn)));
  }, []);

  const send = useCallback(
    async (taskText: string, taskImages: string[]) => {
      const task = taskText.trim();
      if ((!task && !taskImages.length) || controller.current) return;
      const userTurn: UserTurn = { kind: "user", id: uid(), text: task, images: taskImages };
      const agentTurn: AgentTurn = { kind: "agent", id: uid(), steps: [], answer: "", status: "Starting…", error: "", model: "", done: false, sites: {}, notes: [], episodes: 0 };
      const history = turnsRef.current.slice(-12);
      setTurns((current) => [...current, userTurn, agentTurn]);
      setText("");
      setImages([]);
      setBusy(true);
      scrollDown();

      const messages = [
        ...history.map((turn) => (turn.kind === "user" ? { role: "user", content: turn.text || "(picture)" } : { role: "assistant", content: summarizeTurn(turn) || "(no answer)" })),
        {
          role: "user",
          content: taskImages.length ? [{ type: "text", text: task || "Look at this picture." }, ...taskImages.map((url) => ({ type: "image_url", image_url: { url } }))] : task,
        },
      ];
      const abort = new AbortController();
      controller.current = abort;
      /* the answer as it lands, kept outside the React state so the copilot bar on /agent gets
         the finished text even though this component only ever sees it through patchAgent */
      let spoken = "";
      agentBusy(true);
      try {
        const response = await fetch("/api/agent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages, register }), signal: abort.signal });
        if (!response.ok || !response.body) {
          const data = (await response.json().catch(() => null)) as { error?: string } | null;
          patchAgent(agentTurn.id, (turn) => ({ ...turn, done: true, status: "", error: response.status === 401 ? "Your session ended — sign in again." : data?.error ?? `The agent could not start (${response.status}).` }));
          return;
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let split: number;
          while ((split = buffer.indexOf("\n\n")) !== -1) {
            const frame = buffer.slice(0, split).trim();
            buffer = buffer.slice(split + 2);
            if (!frame.startsWith("data:")) continue;
            let event: Record<string, unknown>;
            try {
              event = JSON.parse(frame.slice(5).trim());
            } catch {
              continue;
            }
            /* every event also goes to the character in the corner (src/app-shell/mascot-buddy.tsx);
               one bus, so a second producer can feed it without touching this file again */
            signalAgent(event as Parameters<typeof signalAgent>[0]);
            switch (event.type) {
              case "status":
                patchAgent(agentTurn.id, (turn) => ({ ...turn, status: String(event.text) }));
                break;
              case "model":
                /* the model, who it came from, and how it was asked — "which model answered" without
                   its temperature is half an answer, and this was on the list of known holes */
                patchAgent(agentTurn.id, (turn) => ({
                  ...turn,
                  model: String(event.model),
                  ...(event.provider ? { provider: String(event.provider) } : {}),
                  ...(event.sampling ? { sampling: String(event.sampling) } : {}),
                }));
                break;
              /* Lines the run wants the person to read: a secret masked on the way in, text from a
                 page that tried to give the model orders, a call refused before it left
                 (src/gateway/taint.ts). Silent protection looks like no protection. */
              case "note":
                patchAgent(agentTurn.id, (turn) => ({ ...turn, notes: [...(turn.notes ?? []), String(event.note ?? "")].filter(Boolean) }));
                break;
              /* Episodic memory: how many of this person's own past runs were recalled for this
                 question (src/mind/episode.ts). */
              case "episode":
                patchAgent(agentTurn.id, (turn) => ({ ...turn, episodes: Number(event.count ?? 0) }));
                break;
              /* the critic's decision on this answer (src/agent/critic.ts): the person sees the
                 number the studio judged itself by, not a promise that it was checked */
              case "grade":
                patchAgent(agentTurn.id, (turn) => ({
                  ...turn,
                  grade: { score: Number(event.score ?? 0), verdict: String(event.verdict ?? ""), hedged: Boolean(event.hedged) },
                }));
                break;
              /* the code this turn is being written under, confirmed by the server — the pill on the
                 answer is the proof it was in force and not just typed */
              case "code":
                patchAgent(agentTurn.id, (turn) => ({
                  ...turn,
                  code: { id: String(event.id), label: String(event.label), badge: String(event.badge ?? "") },
                }));
                break;
              case "step":
                patchAgent(agentTurn.id, (turn) => ({
                  ...turn,
                  status: `${String(event.label)}…`,
                  steps: [...turn.steps, { id: String(event.id), tool: String(event.tool), label: String(event.label), detail: String(event.detail ?? ""), note: String(event.note ?? ""), state: "run" }],
                }));
                scrollDown();
                break;
              case "result":
                patchAgent(agentTurn.id, (turn) => ({
                  ...turn,
                  status: "Thinking…",
                  steps: turn.steps.map((step) =>
                    step.id === event.id
                      ? {
                          ...step,
                          state: event.ok ? "ok" : "fail",
                          summary: String(event.summary ?? ""),
                          artifact: (event.artifact as Artifact | undefined) ?? undefined,
                          links: (event.links as { label: string; url: string }[] | undefined) ?? undefined,
                        }
                      : step,
                  ),
                }));
                scrollDown();
                break;
              case "answer":
                spoken = String(event.text ?? "");
                patchAgent(agentTurn.id, (turn) => ({ ...turn, answer: String(event.text ?? ""), status: "" }));
                scrollDown();
                break;
              case "tokens":
                window.dispatchEvent(new CustomEvent("zin:tokens", { detail: Number(event.balance) }));
                break;
              case "error":
                patchAgent(agentTurn.id, (turn) => ({ ...turn, error: String(event.error ?? "Something went wrong."), status: "" }));
                break;
              case "done":
                patchAgent(agentTurn.id, (turn) => ({ ...turn, done: true, status: "" }));
                break;
            }
          }
        }
      } catch (error) {
        const aborted = (error as { name?: string })?.name === "AbortError";
        patchAgent(agentTurn.id, (turn) => ({ ...turn, error: aborted ? "Stopped." : "The connection was lost. Try again.", status: "" }));
      } finally {
        patchAgent(agentTurn.id, (turn) => ({
          ...turn,
          done: true,
          status: "",
          /* a stream that ends with neither an answer nor an error must still say something: a
             blank reply is what the user reads as "it did not answer me" */
          error: turn.answer || turn.error ? turn.error : "I stopped before writing the answer. Ask me to continue.",
          steps: turn.steps.map((step) => (step.state === "run" ? { ...step, state: "fail", summary: step.summary ?? "cut off" } : step)),
        }));
        controller.current = null;
        setBusy(false);
        agentBusy(false);
        agentSaid(spoken, Boolean(spoken));
        window.dispatchEvent(new Event("zin:refresh"));
      }
    },
    [patchAgent, scrollDown],
  );

  /* a task handed over by the copilot bar on this same page: one agent, two ways in */
  useEffect(() => onAgentRun((detail) => void send(detail.text, [])), [send]);

  /* a task handed over from the dashboard */
  useEffect(() => {
    const raw = sessionStorage.getItem(AGENT_PREFILL_KEY);
    if (!raw) return;
    sessionStorage.removeItem(AGENT_PREFILL_KEY);
    try {
      const prefill = JSON.parse(raw) as { text?: string; send?: boolean };
      if (prefill.text && prefill.send) window.setTimeout(() => void send(prefill.text!, []), 300);
      else if (prefill.text) setText(prefill.text);
    } catch {
      /* ignore */
    }
  }, [send]);

  const attach = async (event: ChangeEvent<HTMLInputElement>) => {
    setAttachError("");
    const files = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/"));
    event.target.value = "";
    const room = MAX_IMAGES - images.length;
    if (files.length > room) setAttachError(`Up to ${MAX_IMAGES} pictures per message.`);
    const added: string[] = [];
    for (const file of files.slice(0, room)) {
      try {
        added.push(await shrinkImage(file));
      } catch (error) {
        setAttachError(error instanceof Error ? error.message : String(error));
      }
    }
    setImages((current) => [...current, ...added].slice(0, MAX_IMAGES));
  };

  const onPaste = async (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;
    event.preventDefault();
    const added: string[] = [];
    for (const file of files.slice(0, MAX_IMAGES - images.length)) added.push(await shrinkImage(file));
    setImages((current) => [...current, ...added].slice(0, MAX_IMAGES));
  };

  /* The code menu, when the box starts with a slash: the arrows move, Enter or Tab picks, Escape closes.
     The pick writes "/brief " into the box — it never sends, so the person still owns the sentence. */
  const codeOptions = (() => {
    const query = paletteQuery(text.trim());
    return query === null ? [] : menuMatches(query);
  })();
  const menuOpen = codeOptions.length > 0 && !busy;
  const armed = codeInForce(text);

  const pickCode = (code: Code) => {
    setText(`/${code.id} `);
    setCodeIndex(0);
    textarea.current?.focus();
  };

  const onKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setCodeIndex((current) => {
          const next = event.key === "ArrowDown" ? current + 1 : current - 1;
          return (next + codeOptions.length) % codeOptions.length;
        });
        return;
      }
      if ((event.key === "Enter" || event.key === "Tab") && !event.nativeEvent.isComposing) {
        event.preventDefault();
        const chosen = codeOptions[codeIndex] ?? codeOptions[0];
        if (chosen) pickCode(chosen);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setText("");
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(text, images);
    }
  };

  const empty = turns.length === 0;

  /* Ready-made commands, the one idea worth taking from a curated command list:
     a job a person can start with one click, phrased for the tools this site
     actually has. Clicking fills the box; it never sends on its own. */
  const COMMANDS: { label: string; text: string }[] = [
    { label: "Understand a repo", text: "Map this repository for me and tell me where to start: https://github.com/" },
    { label: "Clone a video's structure", text: "Take this video apart and give me new hooks and a shot list for my own version: " },
    { label: "Find where a photo was taken", text: "I attached a photo — where was it taken? Use the file's GPS first, then what is visible, and show your evidence." },
    { label: "Cut a film from free footage", text: "Find me 6 free archive clips about a rainy night in a city, then tell me how to cut them into a 30-second vertical film." },
    { label: "Audit my page", text: "Audit this page and tell me the three fixes worth doing first: {origin}" },
    { label: "Leads in a city", text: "Find 20 cafés in Casablanca with their phone numbers and websites, and tell me which three are worth visiting first." },
    { label: "Teach me something", text: "Build me a short lesson on how compound interest works, with a quiz at the end." },
    { label: "Check a contract", text: "Read this contract and tell me what is risky for me as the tenant — plainly, not as legal advice:" },
    { label: "Write from real papers", text: "Find real papers on the effect of remote work on productivity, then draft a literature review on them." },
    { label: "What did I make?", text: "Show me what I made recently and where each thing is." },
  ];

  return (
    <div className="zn-agent">
      {/* the character in the corner, fed by the same stream this component reads */}
      <MascotBuddy />
      <div className="zn-agent-scroll" ref={scroller}>
        {empty ? (
          <div className="zn-agent-empty">
            <div className="zn-agent-orb">
              <Icons.agent />
            </div>
            <h1>What should I do for you?</h1>
            <p>Give Zin Agent a task. It searches the web, finds businesses, creates images, videos and voice-overs, builds websites — step by step — and reports back.</p>
            <div className="zn-examples">
              {EXAMPLES.map((example) => (
                <button key={example.title} type="button" className="zn-example" onClick={() => void send(example.text, [])}>
                  <b>{example.title}</b>
                  {example.text}
                </button>
              ))}
            </div>
            <div className="zn-commands" aria-label="Ready-made commands">
              <span>Commands</span>
              {COMMANDS.map((command) => (
                <button key={command.label} type="button" onClick={() => setText(command.text.replace("{origin}", window.location.origin))} title={command.text}>
                  {command.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="zn-agent-thread">
            {turns.map((turn) =>
              turn.kind === "user" ? (
                <div className="zn-msg-user" key={turn.id}>
                  {turn.images.map((url, index) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={index} src={url} alt="Attached picture" />
                  ))}
                  {!turn.images.length && turn.imageCount ? <div className="zn-faint" style={{ fontSize: 12.5 }}>📎 {turn.imageCount} picture(s)</div> : null}
                  {turn.text}
                </div>
              ) : (
                <div className="zn-run" key={turn.id}>
                  <div className="zn-run-head">
                    <span className="zn-agent-orb">
                      <Icons.agent />
                    </span>
                    <strong style={{ color: "var(--tx)" }}>Zin Agent</strong>
                    {turn.model ? (
                      <span className="zn-faint" style={{ fontSize: 12 }} title={[turn.provider, turn.sampling].filter(Boolean).join(" · ")}>
                        · {turn.provider ? `${turn.provider}/` : ""}
                        {turn.model}
                        {turn.sampling ? ` · ${turn.sampling}` : ""}
                      </span>
                    ) : null}
                  </div>
                  {(turn.notes ?? []).length || turn.episodes ? (
                    <div className="zn-guard">
                      {(turn.notes ?? []).map((note, index) => (
                        <p key={index}>{note}</p>
                      ))}
                      {turn.episodes ? <p className="zn-faint">{turn.episodes} exécution(s) de votre historique rappelée(s) sur cette question.</p> : null}
                    </div>
                  ) : null}
                  {turn.steps.length ? (
                    <div className="zn-timeline">
                      {turn.steps.map((step) => (
                        <StepView
                          key={step.id}
                          step={step}
                          published={turn.sites[step.id]}
                          onPublished={(url) => patchAgent(turn.id, (current) => ({ ...current, sites: { ...current.sites, [step.id]: url } }))}
                        />
                      ))}
                    </div>
                  ) : null}
                  {turn.status && !turn.done ? (
                    <div className="zn-status-line">
                      <span className="zn-dots">
                        <i />
                        <i />
                        <i />
                      </span>
                      {turn.status}
                    </div>
                  ) : null}
                  {turn.code ? (
                    <p className="zn-code-fired">
                      Code <b>/{turn.code.id}</b> appliqué · {turn.code.badge}
                    </p>
                  ) : null}
                  {turn.answer ? (
                    <div className="rt zn-answer" style={{ minHeight: 0, background: "transparent" }}>
                      <RichText text={turn.answer} />
                    </div>
                  ) : null}
                  {/* A tool the agent wrote is only real to the user if they can find it: a row in a
                      page inside the Grow menu is not findable. This chip is the way there. */}
                  {turn.steps.some((step) => step.tool === "make_tool" && step.state === "ok") ? (
                    <div className="zn-commands zn-commands--bar" style={{ marginTop: 10 }}>
                      <Link href="/mytools" className="zn-commands-link">
                        Open My tools →{" "}
                        {turn.steps
                          .filter((step) => step.tool === "make_tool" && step.state === "ok")
                          .map((step) => step.summary?.replace(/ created.*$/, "") ?? "tool")
                          .join(", ")}
                      </Link>
                    </div>
                  ) : null}
                  {turn.grade ? (
                    <p className={`zn-grade is-${turn.grade.verdict}`}>
                      Le mizan : {turn.grade.score}/100 ·{" "}
                      {turn.grade.verdict === "ship" ? "passe" : turn.grade.verdict === "hedge" ? "passe avec réserve" : "à reprendre"}
                      {turn.grade.hedged ? " · une ligne de vérité a été ajoutée" : ""}
                      {" · "}
                      <a href="/eval">voir comment</a>
                    </p>
                  ) : null}
                  {turn.error ? <div className="zn-error">{turn.error}</div> : null}
                </div>
              ),
            )}
          </div>
        )}
      </div>
      <div className="zn-composer-wrap">
        <CodeStrip onPick={pickCode} />
        <div className="zn-commands zn-commands--bar" aria-label="Ready-made commands">
          {COMMANDS.slice(0, 6).map((command) => (
            <button key={command.label} type="button" onClick={() => setText(command.text.replace("{origin}", window.location.origin))} title={command.text}>
              {command.label}
            </button>
          ))}
          <Link href="/runs" className="zn-commands-link">
            Checkpoints
          </Link>
        </div>
        <div className="zn-composer">
          {images.length ? (
            <div className="zn-attach-list">
              {images.map((url, index) => (
                <div className="zn-attach" key={index}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Picture ${index + 1}`} />
                  <button type="button" aria-label="Remove picture" onClick={() => setImages((current) => current.filter((_, i) => i !== index))}>
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          {menuOpen ? (
            <CodeMenu options={codeOptions} index={codeIndex} onPick={pickCode} onHover={setCodeIndex} />
          ) : null}
          {armed ? (
            <CodePill
              code={armed}
              onClear={() => {
                setText(withoutCode(text).trimStart());
                textarea.current?.focus();
              }}
            />
          ) : null}
          <textarea
            ref={textarea}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKey}
            onPaste={(event) => void onPaste(event)}
            placeholder={empty ? "Describe the task… (you can attach a screenshot)" : "Ask a follow-up or give a new task…"}
            rows={2}
            aria-label="Task for the agent"
          />
          <div className="zn-composer-bar">
            <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(event) => void attach(event)} />
            <button type="button" className="zn-icon-btn" aria-label="Attach pictures" title="Attach pictures (or paste a screenshot)" onClick={() => fileInput.current?.click()}>
              <Icons.clip />
            </button>
            {!empty ? (
              <button type="button" className="zn-btn zn-btn-sm zn-btn-ghost" disabled={busy} onClick={() => setTurns([])}>
                <Icons.plus /> New task
              </button>
            ) : null}
            <span className="zn-nav-spacer" />
            {/* the register: the same question the reply answers in, and the same one the voice reads.
                Fusha is the default (src/agent/register.ts); Darija is one click away. */}
            <div className="zn-register" role="group" aria-label="Language of the answer">
              <button type="button" aria-pressed={register === "fusha"} onClick={() => chooseRegister("fusha")} title="Arabe standard — standard Arabic, Arabic script">
                العربية
              </button>
              <button type="button" aria-pressed={register === "darija"} onClick={() => chooseRegister("darija")} title="Darija en lettres latines">
                Darija
              </button>
            </div>
            {attachError ? <span style={{ color: "var(--warn)", fontSize: 12.5 }}>{attachError}</span> : null}
            {busy ? (
              <button type="button" className="zn-btn zn-btn-sm" onClick={() => controller.current?.abort()}>
                <Icons.stop /> Stop
              </button>
            ) : (
              <button type="button" className="zn-btn zn-btn-primary zn-btn-sm" disabled={!text.trim() && !images.length} onClick={() => void send(text, images)}>
                Run <Icons.send />
              </button>
            )}
          </div>
        </div>
        <div className="zn-hint">10 tokens per step + each tool&apos;s price · failed tools are refunded</div>
      </div>
    </div>
  );
}
