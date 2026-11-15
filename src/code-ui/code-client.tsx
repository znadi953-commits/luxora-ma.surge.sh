"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { RichText } from "@/router-ui/rich-text";

/* Zin Code — the console face of the studio.

   One input, a session that survives the tab, and every step the agent takes written
   out as it happens: the tool, what it was given, how long it took, what came back.
   The idea is borrowed from the terminals people already work in — a prompt, a
   transcript, a palette — and everything behind it is this site's own agent, its own
   tools and its own checkpoints. Nothing here is a mock: press enter and the same
   /api/agent stream feeds it. */

type Artifact =
  | { kind: "image"; url: string; prompt: string }
  | { kind: "video"; url: string; prompt: string }
  | { kind: "audio"; url: string; text: string }
  | { kind: "site"; html: string; brief: string }
  | { kind: "sources"; query: string; items: { title: string; url: string }[] }
  | { kind: "places"; query: string; places: { name?: string; address?: string; phone?: string; website?: string }[] }
  | { kind: "contacts"; website: string; emails: string[]; phones: string[]; socials: Record<string, string> }
  | { kind: "text"; title: string; text: string };

type Step = {
  id: string;
  tool: string;
  label: string;
  detail: string;
  note: string;
  state: "run" | "ok" | "fail";
  summary?: string;
  artifact?: Artifact;
  ms?: number;
  at: number;
};

type Member = {
  id: string;
  label: string;
  mission?: string;
  status: "wait" | "work" | "ok" | "fail";
  model?: string;
  ms?: number;
  note?: string;
  error?: string;
};

type AgentTurn = {
  kind: "agent";
  id: string;
  room?: { members: Member[]; models: string[]; ms?: number; round: number };
  /** the phases of a deep run: frame → drafts → critique → repair → check */
  phases?: { phase: string; text: string; model: string; ms: number }[];
  deepMs?: number;
  steps: Step[];
  answer: string;
  status: string;
  error: string;
  model: string;
  done: boolean;
  ms?: number;
  tokens?: number;
};

type UserTurn = { kind: "user"; id: string; text: string; images?: string[] };
type Turn = UserTurn | AgentTurn;

type Session = { id: string; title: string; at: number; turns: Turn[] };

const STORE = "zn.code.sessions";
const ACTIVE = "zn.code.active";
const MAX_SESSIONS = 20;

const uid = () => Math.random().toString(36).slice(2, 10);

function load(): Session[] {
  try {
    const raw = window.localStorage.getItem(STORE);
    const list = raw ? (JSON.parse(raw) as Session[]) : [];
    return Array.isArray(list) ? list.filter((item) => item && Array.isArray(item.turns)) : [];
  } catch {
    return [];
  }
}

function save(list: Session[]) {
  try {
    window.localStorage.setItem(STORE, JSON.stringify(list.slice(0, MAX_SESSIONS)));
  } catch {
    /* a full quota keeps this session in memory only */
  }
}

function fresh(): Session {
  return { id: uid(), title: "New session", at: Date.now(), turns: [] };
}

const PRESETS: { label: string; hint: string; text: string }[] = [
  { label: "Understand a repo", hint: "map a GitHub project", text: "Map this repository and tell me where to start: https://github.com/" },
  { label: "Build me a page", hint: "a real site, previewed", text: "Build me a one-page site for " },
  { label: "Audit a page", hint: "SEO, three fixes first", text: "Audit this page and tell me the three fixes worth doing first: " },
  { label: "Map a photo", hint: "attach the picture", text: "Where was this photo taken? Use the file's GPS first, then what is visible, and show your evidence." },
  { label: "Take a video apart", hint: "hooks + shot list", text: "Take this video apart and give me new hooks and a shot list for my own version: " },
  { label: "Find leads", hint: "phones and websites", text: "Find 20 cafés in Casablanca with their phone numbers and websites, and say which three are worth visiting first." },
  { label: "Teach me", hint: "a lesson with a quiz", text: "Build me a short lesson on how compound interest works, with a quiz at the end." },
  { label: "A learning path", hint: "real links, real hours", text: "Build me a real learning path to become a backend developer, 60 minutes a day." },
  { label: "Read a contract", hint: "risks, plainly", text: "Read this contract and tell me what is risky for me as the tenant, plainly — not as legal advice: " },
  { label: "What did I make?", hint: "the library", text: "Show me what I made recently and where each thing is." },
];

const PAGES: { label: string; href: string; hint: string }[] = [
  { label: "Footage", href: "/stock", hint: "free clips, cut them here" },
  { label: "Understand", href: "/understand", hint: "a repo as a map" },
  { label: "Geo", href: "/geo", hint: "where a photo was taken" },
  { label: "Remix", href: "/remix", hint: "a hit video's skeleton" },
  { label: "Checkpoints", href: "/runs", hint: "every run, kept" },
  { label: "Path", href: "/learn", hint: "a goal in real links" },
  { label: "Library", href: "/library", hint: "everything you made" },
  { label: "Class", href: "/class", hint: "a topic becomes a lesson" },
  { label: "SEO", href: "/seo", hint: "score a page" },
];

function elapsed(from: number, to = Date.now()): string {
  const seconds = Math.max(0, Math.round((to - from) / 1000));
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function stepKey(tool: string): string {
  return tool;
}

export function CodeClient({ name }: { name: string }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState("");
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [tokens, setTokens] = useState<number | null>(null);
  const [planFirst, setPlanFirst] = useState(false);
  const [team, setTeam] = useState(false);
  const [deep, setDeep] = useState(false);
  const [mindOpen, setMindOpen] = useState(false);
  const [mindCount, setMindCount] = useState<number | null>(null);
  const [mindNotes, setMindNotes] = useState<{ id: string; title: string; source: string; at: string; preview: string }[]>([]);
  const [openNote, setOpenNote] = useState("");
  const [mindDraft, setMindDraft] = useState("");
  const [mindTitle, setMindTitle] = useState("");
  const [mindBusy, setMindBusy] = useState("");
  const [openMember, setOpenMember] = useState("");
  const [pasted, setPasted] = useState<{ text: string; name: string }[]>([]);
  const [palette, setPalette] = useState<null | "commands">(null);
  const [query, setQuery] = useState("");
  const [rail, setRail] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [tick, setTick] = useState(0);

  const controller = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const started = useRef(0);

  const session = useMemo(() => sessions.find((item) => item.id === activeId) ?? sessions[0], [sessions, activeId]);
  const turns = session?.turns ?? [];
  const running = useMemo(() => turns.find((turn) => turn.kind === "agent" && !turn.done) as AgentTurn | undefined, [turns]);

  /* ---- storage ---- */
  useEffect(() => {
    const list = load();
    const last = window.localStorage.getItem(ACTIVE) ?? "";
    if (!list.length) {
      const first = fresh();
      setSessions([first]);
      setActiveId(first.id);
      return;
    }
    setSessions(list);
    setActiveId(list.some((item) => item.id === last) ? last : list[0].id);
  }, []);

  useEffect(() => {
    if (!sessions.length) return;
    save(sessions);
    if (activeId) window.localStorage.setItem(ACTIVE, activeId);
  }, [sessions, activeId]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((answer) => answer.json())
      .then((data: { user?: { tokens?: number } | null }) => {
        if (typeof data.user?.tokens === "number") setTokens(data.user.tokens);
      })
      .catch(() => null);
    const onTokens = (event: Event) => setTokens(Number((event as CustomEvent).detail));
    window.addEventListener("zin:tokens", onTokens);
    return () => window.removeEventListener("zin:tokens", onTokens);
  }, []);

  useEffect(() => {
    setTeam(window.localStorage.getItem("zn.code.team") === "1");
    setDeep(window.localStorage.getItem("zn.code.deep") === "1");
    setPlanFirst(window.localStorage.getItem("zn.code.planfirst") === "1");
  }, []);

  useEffect(() => {
    window.localStorage.setItem("zn.code.team", team ? "1" : "0");
  }, [team]);

  useEffect(() => {
    window.localStorage.setItem("zn.code.deep", deep ? "1" : "0");
  }, [deep]);
  useEffect(() => {
    window.localStorage.setItem("zn.code.planfirst", planFirst ? "1" : "0");
  }, [planFirst]);

  const loadMind = useCallback(() => {
    fetch("/api/mind")
      .then((answer) => answer.json())
      .then((data: { count?: number; titles?: { id?: string; title: string; source: string; at: string; preview?: string }[] }) => {
        setMindCount(typeof data.count === "number" ? data.count : null);
        setMindNotes(
          (data.titles ?? []).map((item, index) => ({
            id: item.id ?? `${index}`,
            title: item.title,
            source: item.source,
            at: item.at,
            preview: item.preview ?? "",
          })),
        );
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    loadMind();
  }, [loadMind]);

  /* a clock, only while something is running */
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 500);
    return () => window.clearInterval(timer);
  }, [running]);

  const scrollDown = useCallback(() => {
    requestAnimationFrame(() => {
      const node = scroller.current;
      if (node) node.scrollTop = node.scrollHeight;
    });
  }, []);

  const patch = useCallback(
    (id: string, change: (session: Session) => Session) => {
      setSessions((list) => list.map((item) => (item.id === id ? change(item) : item)));
    },
    [],
  );

  const patchTurn = useCallback(
    (turnId: string, change: (turn: AgentTurn) => AgentTurn) => {
      patch(activeId, (item) => ({
        ...item,
        at: Date.now(),
        turns: item.turns.map((turn) => (turn.id === turnId && turn.kind === "agent" ? change(turn) : turn)),
      }));
    },
    [activeId, patch],
  );

  /* ---- the run ---- */
  /* anything long that is pasted into the box is material, not a question: it is learned
     first (so it is there in every later run too), then the agent works from it */
  const learnPasted = useCallback(async (material: { text: string; name: string }[]) => {
    const done: string[] = [];
    for (const item of material) {
      try {
        const answer = await fetch("/api/mind", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "learn", title: item.name, text: item.text, tags: ["pasted"] }),
        });
        const data = (await answer.json()) as { saved?: { title: string }[] };
        done.push(...(data.saved ?? []).map((note) => note.title));
      } catch {
        /* learning is best-effort: the run still happens */
      }
    }
    if (done.length) {
      loadMind();
      setMindCount((count) => (count === null ? done.length : count + done.length));
    }
    return done;
  }, [loadMind]);

  const send = useCallback(
    async (task: string, attached: string[] = images) => {
      const body = task.trim();
      if ((!body && !attached.length) || controller.current) return;
      /* a very long text in the box is material even if it was typed or pasted in a way
         the clipboard event never saw: it is learned first, then worked from */
      const material = pasted.length
        ? pasted.slice()
        : body.length > 1_500
          ? [{ text: body, name: body.split("\n").find((line) => line.trim().length > 3)?.slice(0, 70) ?? "Long material" }]
          : [];
      if (pasted.length) setPasted([]);
      const boxWasMaterial = material.length === 1 && material[0].text === body;
      /* learned by the page itself, before the run: it survives even if the run is stopped */
      const learned = material.length ? await learnPasted(material) : [];
      const sessionId = session?.id ?? activeId;
      const userTurn: UserTurn = {
        kind: "user",
        id: uid(),
        text: boxWasMaterial ? `Learn this material (${body.length.toLocaleString("en-US")} characters):\n${body.slice(0, 400)}…` : body,
        images: attached.length ? attached : undefined,
      };
      const agentTurn: AgentTurn = {
        kind: "agent",
        id: uid(),
        steps: [],
        answer: "",
        status: "Starting…",
        error: "",
        model: "",
        done: false,
        room: team ? { members: [], models: [], round: 1 } : undefined,
      };
      const history = (session?.turns ?? []).slice(-10);

      patch(sessionId, (item) => ({
        ...item,
        at: Date.now(),
        title: item.turns.length === 0 && body ? body.slice(0, 48) : item.title,
        turns: [...item.turns, userTurn, agentTurn],
      }));
      setText("");
      setImages([]);
      setBusy(true);
      started.current = Date.now();
      scrollDown();

      const messages = [
        ...history.map((turn) =>
          turn.kind === "user"
            ? { role: "user", content: turn.text || "(picture)" }
            : { role: "assistant", content: turn.answer || turn.steps.map((step) => `${step.tool}: ${step.summary ?? ""}`).join("\n") || "(no answer)" },
        ),
        ...(material.length
          ? [
              {
                role: "user" as const,
                content: `${material.map((item) => `MATERIAL TO WORK FROM (${item.name}):\n${item.text.slice(0, 9_000)}`).join("\n\n")}\n\n(This is saved in the account's memory${learned.length ? `: ${learned.slice(0, 3).join(" · ")}` : ""} and will be used in every future run.)\n\nTASK: ${boxWasMaterial ? "In 2 short lines, in my language: what you now know from this material, and what it lets you do. Nothing else." : body || "Use this material."}`,
              },
            ]
          : []),
        {
          role: "user",
          content: attached.length
            ? [{ type: "text", text: body || "Look at this picture." }, ...attached.map((url) => ({ type: "image_url", image_url: { url } }))]
            : planFirst
              ? `${body}\n\n(First write the plan with task_plan, then do the work step by step.)`
              : body,
        },
      ];

      const abort = new AbortController();
      controller.current = abort;
      try {
        const response = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages, mode: deep ? "deep" : team ? "team" : "agent" }),
          signal: abort.signal,
        });
        if (!response.ok || !response.body) {
          const data = (await response.json().catch(() => null)) as { error?: string } | null;
          patchTurn(agentTurn.id, (turn) => ({
            ...turn,
            done: true,
            status: "",
            error: response.status === 401 ? "Your session ended — sign in again." : data?.error ?? `The agent could not start (${response.status}).`,
          }));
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
              event = JSON.parse(frame.slice(5).trim()) as Record<string, unknown>;
            } catch {
              continue;
            }
            switch (event.type) {
              case "status":
                patchTurn(agentTurn.id, (turn) => ({ ...turn, status: String(event.text ?? "") }));
                break;
              case "model":
                patchTurn(agentTurn.id, (turn) => ({ ...turn, model: String(event.model ?? "") }));
                break;
              case "step":
                patchTurn(agentTurn.id, (turn) => ({
                  ...turn,
                  status: "",
                  steps: [
                    ...turn.steps,
                    {
                      id: String(event.id),
                      tool: String(event.tool),
                      label: String(event.label ?? ""),
                      detail: String(event.detail ?? ""),
                      note: String(event.note ?? ""),
                      state: "run" as const,
                      at: Date.now(),
                    },
                  ],
                }));
                scrollDown();
                break;
              case "result":
                patchTurn(agentTurn.id, (turn) => ({
                  ...turn,
                  steps: turn.steps.map((step) =>
                    step.id === event.id
                      ? {
                          ...step,
                          state: event.ok ? "ok" : "fail",
                          summary: String(event.summary ?? ""),
                          artifact: (event.artifact as Artifact | undefined) ?? undefined,
                          ms: Date.now() - step.at,
                        }
                      : step,
                  ),
                }));
                scrollDown();
                break;
              case "answer":
                patchTurn(agentTurn.id, (turn) => ({ ...turn, answer: String(event.text ?? ""), status: "" }));
                scrollDown();
                break;
              case "member": {
                const member = event.member as Member;
                patchTurn(agentTurn.id, (turn) => {
                  const current = turn.room ?? { members: [], models: [], round: 1 };
                  const members = [...current.members];
                  const at = members.findIndex((item) => item.id === member.id);
                  if (at === -1) members.push(member);
                  else members[at] = member;
                  return { ...turn, room: { ...current, members } };
                });
                break;
              }
              case "round":
                patchTurn(agentTurn.id, (turn) => ({ ...turn, room: { ...(turn.room ?? { members: [], models: [] }), round: Number(event.round) || 1 } }));
                break;
              case "room":
                patchTurn(agentTurn.id, (turn) => ({
                  ...turn,
                  room: {
                    members: turn.room?.members ?? [],
                    round: turn.room?.round ?? 1,
                    models: Array.isArray(event.models) ? (event.models as string[]) : [],
                    ms: Number(event.ms) || 0,
                  },
                }));
                break;
              case "phase": {
                const phase = { phase: String(event.phase ?? ""), text: String(event.text ?? ""), model: String(event.model ?? ""), ms: Number(event.ms) || 0 };
                patchTurn(agentTurn.id, (turn) => ({ ...turn, status: "", phases: [...(turn.phases ?? []), phase] }));
                scrollDown();
                break;
              }
              case "deep":
                patchTurn(agentTurn.id, (turn) => ({ ...turn, deepMs: Number(event.ms) || 0 }));
                break;
              case "tokens":
                setTokens(Number(event.balance));
                break;
              case "error":
                patchTurn(agentTurn.id, (turn) => ({ ...turn, error: String(event.error ?? "Something went wrong."), status: "" }));
                break;
              case "done":
                patchTurn(agentTurn.id, (turn) => ({ ...turn, done: true, status: "", ms: Date.now() - started.current }));
                break;
            }
          }
        }
      } catch (error) {
        const aborted = (error as { name?: string })?.name === "AbortError";
        patchTurn(agentTurn.id, (turn) => ({ ...turn, error: aborted ? "Stopped — nothing after this ran." : "The connection was lost. Try again.", status: "" }));
      } finally {
        patchTurn(agentTurn.id, (turn) => ({
          ...turn,
          done: true,
          status: "",
          steps: turn.steps.map((step) => (step.state === "run" ? { ...step, state: "fail", summary: step.summary ?? "Stopped" } : step)),
        }));
        controller.current = null;
        setBusy(false);
        scrollDown();
      }
    },
    [activeId, deep, images, patch, patchTurn, pasted, planFirst, scrollDown, session, team],
  );

  const stop = () => controller.current?.abort();

  /* ---- sessions ---- */
  const newSession = () => {
    const next = fresh();
    setSessions((list) => [next, ...list].slice(0, MAX_SESSIONS));
    setActiveId(next.id);
    setRail(false);
    composer.current?.focus();
  };

  const removeSession = (id: string) => {
    setSessions((list) => {
      const rest = list.filter((item) => item.id !== id);
      const next = rest.length ? rest : [fresh()];
      setActiveId(next[0].id);
      return next;
    });
  };

  /* ---- palette ---- */
  const entries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const items = [
      ...PRESETS.map((preset) => ({ kind: "ask" as const, label: preset.label, hint: preset.hint, run: () => setText(preset.text) })),
      ...PAGES.map((page) => ({ kind: "go" as const, label: page.label, hint: page.hint, run: () => (window.location.href = page.href) })),
      { kind: "act" as const, label: "New session", hint: "⌘⇧N", run: newSession },
      {
        kind: "act" as const,
        label: planFirst ? "Plan first: on" : "Plan first: off",
        hint: "the agent writes a plan before it works",
        run: () => setPlanFirst((value) => !value),
      },
      {
        kind: "act" as const,
        label: deep ? "Deep think: on" : "Deep think: off",
        hint: "frame → two drafts → critique → repair, before the tools",
        run: () => setDeep((value) => !value),
      },
      {
        kind: "act" as const,
        label: team ? "Team: on" : "Team: off",
        hint: "three free models + a fixer behind one face",
        run: () => setTeam((value) => !value),
      },
      { kind: "act" as const, label: "Long context", hint: "a whole book or repo, askable — /context", run: () => (window.location.href = "/context") },
      { kind: "act" as const, label: "Sandbox", hint: "run JS and Python, see the output — /sandbox", run: () => (window.location.href = "/sandbox") },
      { kind: "act" as const, label: "My tools", hint: "tools the agent wrote for this account — /mytools", run: () => (window.location.href = "/mytools") },
      { kind: "act" as const, label: "Memory", hint: "what this account taught the agent", run: () => { setMindOpen(true); loadMind(); } },
      { kind: "act" as const, label: "Clear this session", hint: "wipe the transcript", run: () => patch(activeId, (item) => ({ ...item, turns: [], title: "New session" })) },
      { kind: "act" as const, label: "Checkpoints", hint: "every run is kept at /runs", run: () => (window.location.href = "/runs") },
    ];
    const filtered = needle ? items.filter((item) => `${item.label} ${item.hint}`.toLowerCase().includes(needle)) : items;
    return filtered.slice(0, 9);
  }, [activeId, deep, patch, planFirst, query, team]);

  const [picked, setPicked] = useState(0);
  useEffect(() => setPicked(0), [query, palette]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      if (meta && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuery("");
        setPalette((value) => (value ? null : "commands"));
      } else if (meta && event.shiftKey && event.key.toLowerCase() === "n") {
        event.preventDefault();
        newSession();
      } else if (event.key === "Escape") {
        if (palette) setPalette(null);
        else if (controller.current) stop();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [palette]);

  /* paste or drop a picture straight into the composer */
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.files ?? [])[0];
      if (file && file.type.startsWith("image/")) {
        event.preventDefault();
        readFile(file);
        return;
      }
      /* a long paste is material, not a question: the agent learns it and keeps it */
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (text.length > 900) {
        event.preventDefault();
        const first = text.split("\n").find((line) => line.trim().length > 3) ?? "Pasted material";
        setPasted((list) => [...list, { text, name: first.replace(/^#{1,3}\s*/, "").slice(0, 70) }].slice(0, 3));
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  function readFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setImages((list) => [...list, reader.result as string].slice(0, 3));
    };
    reader.readAsDataURL(file);
  }

  const totalSteps = turns.reduce((sum, turn) => (turn.kind === "agent" ? sum + turn.steps.length : sum), 0);

  return (
    <div className="zc">
      <aside className="zc-rail" data-open={rail}>
        <div className="zc-rail-head">
          <span className="zc-brand">Zin Code</span>
          <button type="button" onClick={newSession} title="New session (⌘⇧N)">
            + New
          </button>
        </div>
        <div className="zc-sessions">
          {sessions.map((item) => (
            <div key={item.id} className="zc-session" data-active={item.id === (session?.id ?? "")}>
              <button
                type="button"
                className="zc-session-main"
                onClick={() => {
                  setActiveId(item.id);
                  setRail(false);
                }}
              >
                <b>{item.title || "New session"}</b>
                <em>{new Date(item.at).toLocaleDateString()} · {item.turns.filter((turn) => turn.kind === "user").length} asks</em>
              </button>
              <button type="button" className="zc-session-x" title="Delete" onClick={() => removeSession(item.id)}>
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="zc-rail-foot">
          <a href="/runs">Checkpoints</a>
          <a href="/library">Library</a>
          <a href="/home">Dashboard</a>
        </div>
      </aside>

      <main className="zc-main">
        <header className="zc-top">
          <button type="button" className="zc-burger" onClick={() => setRail((value) => !value)} aria-label="Sessions">
            ☰
          </button>
          <div className="zc-top-title">{session?.title || "New session"}</div>
          <div className="zc-top-right">
            <button type="button" className="zc-ghost" onClick={() => { setQuery(""); setPalette("commands"); }}>
              ⌘K <span>commands</span>
            </button>
            <span className="zc-tokens" title="Your token balance">
              {tokens === null ? "—" : tokens.toLocaleString("en-US")}
            </span>
          </div>
        </header>

        <div className="zc-scroll" ref={scroller} onClick={() => palette && setPalette(null)}>
          {!turns.length ? (
            <div className="zc-intro">
              <h1>What should I do, {name || "boss"}?</h1>
              <p>
                One box, and every step is written out as it happens — the tool, what it was given, how long it took, what came back. Attach a
                picture with ⌘V. Press <kbd>⌘K</kbd> for every command in the studio.
              </p>
              <div className="zc-cards">
                {PRESETS.slice(0, 6).map((preset) => (
                  <button key={preset.label} type="button" onClick={() => { setText(preset.text); composer.current?.focus(); }}>
                    <b>{preset.label}</b>
                    <em>{preset.hint}</em>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {turns.map((turn) =>
            turn.kind === "user" ? (
              <div key={turn.id} className="zc-prompt">
                <span className="zc-caret">›</span>
                <div>
                  {turn.text ? <p>{turn.text}</p> : null}
                  {turn.images?.length ? (
                    <div className="zc-pics">
                      {turn.images.map((url, index) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={`${turn.id}-${index}`} src={url} alt="attached" />
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div key={turn.id} className="zc-run" data-live={!turn.done}>
                {turn.phases?.length ? (
                  <div className="zc-phases">
                    <div className="zc-room-head">
                      <span className="zc-room-title">
                        deep · {turn.phases.length} phases{turn.deepMs ? ` · ${(turn.deepMs / 1000).toFixed(1)}s` : ""}
                      </span>
                      <span className="zc-room-sub">thought through before the tools ran — click a phase to read it</span>
                    </div>
                    <div className="zc-chips">
                      {turn.phases.map((phase, index) => {
                        const key = `${turn.id}:${index}`;
                        const open = openMember === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            className="zc-chip"
                            data-state={phase.phase === "check" && /WRONG/i.test(phase.text) ? "fail" : "ok"}
                            data-open={open}
                            title={phase.text.slice(0, 300)}
                            onClick={() => setOpenMember(open ? "" : key)}
                          >
                            <span>{phase.phase === "check" && /WRONG/i.test(phase.text) ? "✕" : "✓"}</span>
                            <span>{phase.phase === "check" ? "check · sandbox" : phase.phase}</span>
                            <em>{phase.model}</em>
                            <i>{phase.ms ? `${(phase.ms / 1000).toFixed(1)}s` : ""}</i>
                          </button>
                        );
                      })}
                    </div>
                    {turn.phases.map((phase, index) =>
                      openMember === `${turn.id}:${index}` ? (
                        <pre key={`note-${index}`} className="zc-note">
                          {phase.text || "nothing came back"}
                        </pre>
                      ) : null,
                    )}
                  </div>
                ) : null}
                {turn.room && turn.room.members.length ? (
                  <div className="zc-room">
                    <div className="zc-room-head">
                      <span className="zc-room-title">
                        team · {turn.room.members.filter((member) => member.status === "ok").length}/{turn.room.members.length} answered
                        {turn.room.models.length > 1 ? ` · ${turn.room.models.length} models` : ""}
                        {turn.room.ms ? ` · ${(turn.room.ms / 1000).toFixed(1)}s` : ""}
                      </span>
                      <span className="zc-room-sub">
                        one agent, a room behind it
                        {turn.room.members.filter((member) => member.model).length > 1 && turn.room.models.length < 2
                          ? " · one free provider answered for all of them — more providers in /router widen the room"
                          : ""}
                      </span>
                    </div>
                    <div className="zc-chips">
                      {turn.room.members.map((member) => (
                        <button
                          key={member.id}
                          type="button"
                          className="zc-chip"
                          data-state={member.status}
                          data-open={openMember === `${turn.id}:${member.id}`}
                          onClick={() => setOpenMember((value) => (value === `${turn.id}:${member.id}` ? "" : `${turn.id}:${member.id}`))}
                          title={member.note ?? member.error ?? member.mission ?? ""}
                        >
                          <span className="zc-chip-glyph">{member.status === "ok" ? "✓" : member.status === "fail" ? "✕" : "•"}</span>
                          <b>{member.label}</b>
                          <em>{member.model ?? (member.status === "work" ? "thinking…" : "")}</em>
                          {member.ms ? <i>{(member.ms / 1000).toFixed(1)}s</i> : null}
                        </button>
                      ))}
                    </div>
                    {turn.room.members
                      .filter((member) => openMember === `${turn.id}:${member.id}`)
                      .map((member) => (
                        <pre key={member.id} className="zc-note">
                          {member.note ?? member.error ?? "nothing came back"}
                        </pre>
                      ))}
                  </div>
                ) : null}
                {turn.steps.map((step, index) => (
                  <div key={step.id} className="zc-step" data-state={step.state}>
                    <div className="zc-step-line">
                      <span className="zc-glyph">{step.state === "ok" ? "✓" : step.state === "fail" ? "✕" : "•"}</span>
                      <code className="zc-tool">{stepKey(step.tool)}</code>
                      {step.detail ? <span className="zc-arg">{step.detail}</span> : null}
                      {step.ms ? <span className="zc-ms">{(step.ms / 1000).toFixed(1)}s</span> : null}
                      {step.note ? (
                        <button
                          type="button"
                          className="zc-more"
                          onClick={() => setOpen((map) => ({ ...map, [step.id]: !map[step.id] }))}
                        >
                          {open[step.id] ? "less" : "why"}
                        </button>
                      ) : null}
                    </div>
                    {step.summary ? <div className="zc-summary">{step.summary}</div> : null}
                    {open[step.id] && step.note ? <pre className="zc-note">{step.note}</pre> : null}
                    {step.artifact ? <ArtifactView artifact={step.artifact} /> : null}
                    {index === turn.steps.length - 1 && step.state === "run" ? <div className="zc-shimmer" /> : null}
                  </div>
                ))}

                {!turn.steps.length && turn.status ? (
                  <div className="zc-step" data-state="run">
                    <div className="zc-step-line">
                      <span className="zc-glyph">•</span>
                      <code className="zc-tool">thinking</code>
                      <span className="zc-arg">{turn.status}</span>
                    </div>
                    <div className="zc-shimmer" />
                  </div>
                ) : null}

                {turn.answer ? (
                  <div className="zc-answer">
                    <RichText text={turn.answer} />
                  </div>
                ) : null}
                {turn.error ? <div className="zc-error">{turn.error}</div> : null}
                <div className="zc-meta">
                  {turn.model ? <span>{turn.model}</span> : null}
                  <span>{turn.steps.length} step{turn.steps.length === 1 ? "" : "s"}</span>
                  {turn.done && turn.ms ? <span>{elapsed(started.current, started.current + turn.ms)}</span> : null}
                  {!turn.done ? <span className="zc-live" data-tick={tick}>running · {elapsed(started.current || Date.now())}</span> : null}
                  {turn.done ? (
                    <button type="button" className="zc-more" onClick={() => send("Continue from where you stopped.")}>
                      continue
                    </button>
                  ) : null}
                </div>
              </div>
            ),
          )}
        </div>

        <div className="zc-composer">
          {images.length ? (
            <div className="zc-pics">
              {images.map((url, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <button key={index} type="button" onClick={() => setImages((list) => list.filter((_, at) => at !== index))} title="Remove">
                  <img src={url} alt="attached" />
                </button>
              ))}
            </div>
          ) : null}
          {pasted.length ? (
            <div className="zc-material">
              {pasted.map((item, index) => (
                <span key={`${item.name}-${index}`}>
                  <b>learn</b> {item.name} · {item.text.length.toLocaleString("en-US")} chars
                  <button type="button" onClick={() => setPasted((list) => list.filter((_, at) => at !== index))} aria-label="Remove material">
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <div className="zc-box">
            <textarea
              ref={composer}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(text);
                }
              }}
              placeholder={busy ? "Running — press Esc to stop." : "Describe the job. Enter sends, Shift+Enter is a new line, ⌘V pastes a picture."}
              rows={3}
              aria-label="Task"
            />
            <div className="zc-box-foot">
              <div className="zc-toggles">
                <button type="button" data-on={planFirst} onClick={() => setPlanFirst((value) => !value)} title="The agent writes a plan with task_plan before it works">
                  plan first
                </button>
                <button type="button" data-on={deep} onClick={() => setDeep((value) => !value)} title="Reason in phases before answering: frame, two independent drafts, a critique of both, a repair, and the arithmetic checked in a real sandbox">
                  deep
                </button>
                <button type="button" data-on={team} onClick={() => setTeam((value) => !value)} title="Three free models think in parallel behind one face, a fixer reconciles them, then the agent answers with the tools">
                  team
                </button>
                <button type="button" className="zc-attach" onClick={() => { setMindOpen(true); loadMind(); }} title="What this account taught the agent">
                  memory{mindCount === null ? "" : ` ${mindCount}`}
                </button>
                <label className="zc-attach">
                  picture
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) readFile(file);
                      event.target.value = "";
                    }}
                  />
                </label>
                <button type="button" onClick={newSession}>new session</button>
              </div>
              {busy ? (
                <button type="button" className="zc-send zc-stop" onClick={stop}>
                  Stop
                </button>
              ) : (
                <button type="button" className="zc-send" onClick={() => void send(text)} disabled={!text.trim() && !images.length}>
                  Run <kbd>↵</kbd>
                </button>
              )}
            </div>
          </div>
          <div className="zc-status">
            <span>{totalSteps} step{totalSteps === 1 ? "" : "s"} in this session</span>
            <span>{tokens === null ? "balance hidden" : `${tokens.toLocaleString("en-US")} tokens`}</span>
            <span className="zc-hint-keys">
              <kbd>⌘K</kbd> commands · <kbd>Esc</kbd> stop · <kbd>⌘⇧N</kbd> new
            </span>
          </div>
        </div>
      </main>

      {mindOpen ? (
        <div className="zc-palette-wrap" onMouseDown={() => setMindOpen(false)}>
          <div className="zc-sheet" onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <b>Memory</b>
              <span>what this account taught the agent — used in every run, kept until you delete it</span>
              <button type="button" onClick={() => setMindOpen(false)} aria-label="Close">
                ×
              </button>
            </header>
            <div className="zc-sheet-body">
              <label className="zc-field">
                <span>Name it (optional)</span>
                <input value={mindTitle} onChange={(event) => setMindTitle(event.target.value)} placeholder="My shop's rules · the formation I was given" />
              </label>
              <label className="zc-field">
                <span>Paste the material</span>
                <textarea
                  value={mindDraft}
                  onChange={(event) => setMindDraft(event.target.value)}
                  rows={6}
                  placeholder="Paste a course, a procedure, a price list, the words your customers use — or a long document you already have."
                />
              </label>
              <div className="zc-sheet-actions">
                <button
                  type="button"
                  className="zc-send"
                  disabled={mindDraft.trim().length < 8 || mindBusy === "learn"}
                  onClick={async () => {
                    setMindBusy("learn");
                    try {
                      const answer = await fetch("/api/mind", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ action: "learn", title: mindTitle, text: mindDraft, tags: ["manual"] }),
                      });
                      const data = (await answer.json()) as { count?: number; saved?: unknown[] };
                      if (typeof data.count === "number") setMindCount(data.count);
                      setMindDraft("");
                      setMindTitle("");
                      loadMind();
                    } finally {
                      setMindBusy("");
                    }
                  }}
                >
                  {mindBusy === "learn" ? "Learning…" : "Learn it"}
                </button>
                <button
                  type="button"
                  className="zc-ghost"
                  disabled={mindBusy === "clear"}
                  onClick={async () => {
                    setMindBusy("clear");
                    try {
                      await fetch("/api/mind", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "forget" }) });
                      setMindCount(0);
                      loadMind();
                    } finally {
                      setMindBusy("");
                    }
                  }}
                >
                  Forget everything
                </button>
              </div>
              <div className="zc-sheet-list">
                <div className="zc-sheet-count">{mindCount === null ? "…" : `${mindCount} note${mindCount === 1 ? "" : "s"} kept`}</div>
                {mindNotes.length ? (
                  <ul>
                    {mindNotes.map((note) => (
                      <li key={note.id} data-open={openNote === note.id}>
                        <button type="button" onClick={() => setOpenNote((current) => (current === note.id ? "" : note.id))}>
                          <span>{note.title}</span>
                          <em>{note.source}</em>
                        </button>
                        {openNote === note.id ? <pre>{note.preview || "this note is empty"}</pre> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="zc-sheet-empty">
                    Nothing yet. Paste your formation here, or paste it straight into the box — anything longer than 900 characters is learned
                    automatically before the job runs.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {palette ? (
        <div className="zc-palette-wrap" onMouseDown={() => setPalette(null)}>
          <div className="zc-palette" onMouseDown={(event) => event.stopPropagation()}>
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setPicked((value) => Math.min(entries.length - 1, value + 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setPicked((value) => Math.max(0, value - 1));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  entries[picked]?.run();
                  setPalette(null);
                }
              }}
              placeholder="Every command in the studio…"
              aria-label="Command palette"
            />
            <ul>
              {entries.map((entry, index) => (
                <li key={entry.label} data-on={index === picked}>
                  <button
                    type="button"
                    onMouseEnter={() => setPicked(index)}
                    onClick={() => {
                      entry.run();
                      setPalette(null);
                    }}
                  >
                    <span className="zc-kind">{entry.kind === "ask" ? "ask" : entry.kind === "go" ? "go" : "do"}</span>
                    <b>{entry.label}</b>
                    <em>{entry.hint}</em>
                  </button>
                </li>
              ))}
              {!entries.length ? <li className="zc-none">Nothing matches “{query}”.</li> : null}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ArtifactView({ artifact }: { artifact: Artifact }) {
  if (artifact.kind === "image") {
    return (
      <div className="zc-art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={artifact.url} alt={artifact.prompt} />
        <div>
          <a href={artifact.url} download>
            Download
          </a>
          <a href="/library">Library</a>
        </div>
      </div>
    );
  }
  if (artifact.kind === "video") {
    return (
      <div className="zc-art">
        <video src={artifact.url} controls playsInline />
        <div>
          <a href={artifact.url} download>
            Download
          </a>
        </div>
      </div>
    );
  }
  if (artifact.kind === "audio") {
    return (
      <div className="zc-art">
        <audio src={artifact.url} controls />
      </div>
    );
  }
  if (artifact.kind === "site") {
    return (
      <div className="zc-art">
        <a href={`data:text/html;charset=utf-8,${encodeURIComponent(artifact.html)}`} target="_blank" rel="noreferrer">
          Open the site ↗
        </a>
        <span>{artifact.brief.slice(0, 90)}</span>
      </div>
    );
  }
  if (artifact.kind === "sources") {
    return (
      <ul className="zc-links">
        {artifact.items.slice(0, 6).map((item) => (
          <li key={item.url}>
            <a href={item.url} target="_blank" rel="noreferrer">
              {item.title.slice(0, 90)}
            </a>
          </li>
        ))}
      </ul>
    );
  }
  if (artifact.kind === "places") {
    return (
      <ul className="zc-links">
        {artifact.places.slice(0, 6).map((place, index) => (
          <li key={index}>
            {place.name ?? "place"}
            {place.phone ? ` · ${place.phone}` : ""}
            {place.website ? (
              <>
                {" · "}
                <a href={place.website} target="_blank" rel="noreferrer">
                  site
                </a>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }
  if (artifact.kind === "contacts") {
    return (
      <div className="zc-art">
        <span>{[artifact.emails[0], artifact.phones[0]].filter(Boolean).join(" · ") || "no contacts found"}</span>
      </div>
    );
  }
  return (
    <details className="zc-text">
      <summary>{artifact.title}</summary>
      <pre>{artifact.text.slice(0, 4000)}</pre>
    </details>
  );
}
