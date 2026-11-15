"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { HOOK_FORMULAS } from "@/insta/tools/swipe";
import { humanize, detect } from "@/insta/tools/humanize";
import { EMPTY_VOICE, LANGUAGES, SKILLS, VOICE_FIELDS, getSkill, type LanguageId, type SkillId, type VoiceProfile } from "@/insta/skills";
import { RichText, type BlockRenderer } from "@/router-ui/rich-text";

import { CaptionCard, HooksCard, HumanizeCard, ScriptCard, SwipeCard, TextCard, swipeSummary } from "./cards";

/* Insta Studio: the 13 skills of instagram-agent-skill (MIT, by Jake
   Schincariol) as writing tools on the free AI Router, and its six offline
   checks — hook score, beat sheet, caption lint, humanizer, AI detector,
   swipe file — run right in the browser on every answer. */

type Tab = "write" | "check" | "voice";
type Msg = { role: "user" | "assistant"; content: string; pending?: boolean; error?: string; route?: string };
type CheckTool = "hooks" | "script" | "caption" | "human" | "viral";

const STORE = { voice: "insta.voice.v1", threads: "insta.threads.v1", prefs: "insta.prefs.v1" };
const LENGTHS = [15, 30, 45, 60];

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* full or blocked */
  }
}

async function streamSkill(
  body: Record<string, unknown>,
  onEvent: (event: { type?: string; text?: string; error?: string; provider?: string; model?: string }) => void,
  signal: AbortSignal,
) {
  const response = await fetch("/api/insta/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (response.status === 401) throw new Error("Your session ended — open the studio and sign in again.");
  if (!response.ok || !response.body) {
    const data = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? `The writer failed (${response.status})`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    for (let cut = buffer.indexOf("\n\n"); cut >= 0; cut = buffer.indexOf("\n\n")) {
      const frame = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      for (const line of frame.split("\n")) {
        if (!line.startsWith("data:")) continue;
        try {
          onEvent(JSON.parse(line.slice(5)));
        } catch {
          /* partial frame */
        }
      }
    }
  }
}

export function InstaClient() {
  const [tab, setTab] = useState<Tab>("write");
  const [skillId, setSkillId] = useState<SkillId>("ig-reel");
  const [language, setLanguage] = useState<LanguageId>("auto");
  const [target, setTarget] = useState(30);
  const [keywords, setKeywords] = useState("");
  const [voice, setVoice] = useState<VoiceProfile>(EMPTY_VOICE);
  const [threads, setThreads] = useState<Partial<Record<SkillId, Msg[]>>>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkTool, setCheckTool] = useState<CheckTool>("hooks");
  const [checkText, setCheckText] = useState<Record<CheckTool, string>>({ hooks: "", script: "", caption: "", human: "", viral: "" });
  const [ready, setReady] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVoice(load(STORE.voice, EMPTY_VOICE));
    setThreads(load(STORE.threads, {}));
    const prefs = load(STORE.prefs, { language: "auto" as LanguageId, target: 30, skill: "ig-reel" as SkillId });
    setLanguage(prefs.language);
    setTarget(prefs.target);
    if (getSkill(prefs.skill)) setSkillId(prefs.skill);
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) save(STORE.prefs, { language, target, skill: skillId });
  }, [ready, language, target, skillId]);
  useEffect(() => {
    if (!ready) return;
    /* keep the last answers of each tool, trimmed */
    const trimmed = Object.fromEntries(
      Object.entries(threads).map(([id, msgs]) => [id, (msgs ?? []).filter((m) => !m.pending).slice(-10).map((m) => ({ ...m, content: m.content.slice(0, 16000) }))]),
    );
    save(STORE.threads, trimmed);
  }, [ready, threads]);

  const skill = getSkill(skillId)!;
  const thread = threads[skillId] ?? [];
  const wpm = Math.min(Math.max(Number(voice.wpm) || 165, 100), 260);
  const keywordList = useMemo(() => keywords.split(",").map((k) => k.trim()).filter(Boolean), [keywords]);
  const voiceFilled = VOICE_FIELDS.filter((field) => voice[field.key].trim()).length;

  const renderBlock: BlockRenderer = useCallback(
    (lang, code) => {
      if (lang === "hooks") return <HooksCard code={code} />;
      if (lang === "script") return <ScriptCard code={code} wpm={wpm} target={skillId === "ig-reel" ? target : null} />;
      if (lang === "caption") return <CaptionCard code={code} keywords={keywordList} />;
      if (lang === "text") return <TextCard code={code} />;
      return null;
    },
    [wpm, target, skillId, keywordList],
  );

  const patchLast = useCallback(
    (id: SkillId, update: (message: Msg) => Msg) =>
      setThreads((all) => {
        const list = [...(all[id] ?? [])];
        const last = list[list.length - 1];
        if (last?.role === "assistant") list[list.length - 1] = update(last);
        return { ...all, [id]: list };
      }),
    [],
  );

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || busy) return;
      const id = skillId;
      const history: Msg[] = [...(threads[id] ?? []).filter((m) => m.content && !m.error), { role: "user", content }];
      setThreads((all) => ({ ...all, [id]: [...history, { role: "assistant", content: "", pending: true }] }));
      setInput("");
      setBusy(true);
      const controller = new AbortController();
      abort.current = controller;

      const extras: string[] = [];
      if (id === "ig-reel") extras.push(`Target length: ${target} seconds. Speaking pace: ${wpm} words per minute.`);
      if (id === "ig-caption" && keywordList.length) extras.push(`Search terms the user wants to be found for: ${keywordList.join(", ")}.`);
      if (id === "ig-viral") {
        const summary = swipeSummary(content);
        if (summary) extras.push(summary);
      }
      if (id === "ig-human") {
        const report = humanize(content);
        const after = detect(report.text);
        extras.push(
          `The app already ran humanize.py and detect.py on the draft: ${report.removed} artefacts removed; human score after: ${after.humanScore} (${after.verdict}); structural tells: ${
            report.structures.map((s) => s.name).join(", ") || "none"
          }. Cleaned text:\n${report.text}`,
        );
      }
      try {
        await streamSkill(
          {
            skill: id,
            language,
            voice,
            extra: extras.join("\n") || undefined,
            messages: history.map(({ role, content: body }) => ({ role, content: body })),
          },
          (event) => {
            if (event.type === "delta" && event.text) patchLast(id, (m) => ({ ...m, content: m.content + event.text }));
            else if (event.type === "route" && event.provider) patchLast(id, (m) => ({ ...m, route: `${event.provider} · ${event.model}` }));
            else if (event.type === "error") patchLast(id, (m) => ({ ...m, error: event.error ?? "Failed" }));
          },
          controller.signal,
        );
      } catch (caught) {
        if (!controller.signal.aborted) patchLast(id, (m) => ({ ...m, error: caught instanceof Error ? caught.message : String(caught) }));
      } finally {
        patchLast(id, (m) => ({ ...m, pending: false, error: m.error ?? (m.content ? undefined : controller.signal.aborted ? "Stopped." : "No answer — try again.") }));
        setBusy(false);
        abort.current = null;
      }
    },
    [busy, skillId, threads, target, wpm, keywordList, language, voice, patchLast],
  );

  useEffect(() => {
    if (busy) endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [busy, thread.length]);

  const instant =
    skillId === "ig-viral" && input.trim() && !thread.length ? (
      <SwipeCard code={input} />
    ) : skillId === "ig-human" && input.trim() && !thread.length ? (
      <HumanizeCard code={input} />
    ) : null;

  return (
    <div className="rt-page ig-page">
      <div className="rt-hero">
        <div>
          <h1>Insta Studio</h1>
          <p>
            Reels, captions, carousels, stories, DMs — written in your voice and checked before you post, with the 13 skills and 6 tools of{" "}
            <a href="https://github.com/Jakeschincariol/instagram-agent-skill" target="_blank" rel="noreferrer noopener">
              instagram-agent-skill
            </a>
            . Free, in Darija too. Nothing is ever posted for you.
          </p>
        </div>
      </div>

      <div className="vc-tabs" role="tablist" aria-label="Insta tools">
        {(
          [
            ["write", "✍️ Write", "13 tools · AI"],
            ["check", "🧪 Check", "6 tools · offline"],
            ["voice", "🎙️ My voice", voiceFilled ? `${voiceFilled}/${VOICE_FIELDS.length} filled` : "make it sound like you"],
          ] as const
        ).map(([id, label, sub]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className="vc-tab" onClick={() => setTab(id)}>
            <b>{label}</b>
            <span>{sub}</span>
          </button>
        ))}
      </div>

      {tab === "write" ? (
        <div className="ig-write">
          <div className="ig-skills" role="listbox" aria-label="Tool">
            {SKILLS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="option"
                aria-selected={entry.id === skillId}
                className="ig-skill"
                onClick={() => {
                  if (busy) return;
                  setSkillId(entry.id);
                  setInput("");
                }}
              >
                <span aria-hidden>{entry.icon}</span>
                {entry.label}
              </button>
            ))}
          </div>

          <section className="rt-card ig-composer">
            <div className="ig-composer-head">
              <h3>
                {skill.icon} {skill.label}
              </h3>
              <p className="rt-muted">{skill.blurb}</p>
            </div>
            <div className="ig-options">
              <label className="ig-option">
                <span>Post language</span>
                <select className="rt-select" value={language} onChange={(event) => setLanguage(event.target.value as LanguageId)}>
                  {LANGUAGES.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </label>
              {skillId === "ig-reel" ? (
                <label className="ig-option">
                  <span>Length</span>
                  <select className="rt-select" value={target} onChange={(event) => setTarget(Number(event.target.value))}>
                    {LENGTHS.map((seconds) => (
                      <option key={seconds} value={seconds}>
                        {seconds} s
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {skillId === "ig-caption" || skillId === "ig-carousel" ? (
                <label className="ig-option ig-option--wide">
                  <span>Search terms (comma separated)</span>
                  <input className="rt-input" value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="livraison maroc, savon argan" />
                </label>
              ) : null}
            </div>
            <textarea
              className="vc-textarea ig-input"
              dir="auto"
              rows={skillId === "ig-viral" || skillId === "ig-repurpose" || skillId === "ig-audit" || skillId === "ig-reply" ? 7 : 4}
              value={input}
              placeholder={thread.length ? "Tell it what to change… (e.g. shorter hook, more Darija, add a price)" : skill.placeholder}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send(input);
              }}
            />
            <div className="ig-composer-actions">
              {busy ? (
                <button type="button" className="rt-btn" onClick={() => abort.current?.abort()}>
                  ■ Stop
                </button>
              ) : (
                <button type="button" className="rt-btn rt-btn--primary" disabled={!input.trim()} onClick={() => void send(input)}>
                  {thread.length ? "Send" : "✨ Write it"}
                </button>
              )}
              {!thread.length && !input ? (
                <button type="button" className="rt-btn rt-btn--ghost" onClick={() => setInput(skill.example)}>
                  Try an example
                </button>
              ) : null}
              {thread.length && !busy ? (
                <button type="button" className="rt-btn rt-btn--ghost" onClick={() => setThreads((all) => ({ ...all, [skillId]: [] }))}>
                  New
                </button>
              ) : null}
              {!voiceFilled ? (
                <button type="button" className="rt-btn rt-btn--ghost ig-voice-hint" onClick={() => setTab("voice")}>
                  🎙️ Fill “My voice” for drafts that sound like you
                </button>
              ) : null}
            </div>
          </section>

          {instant}

          <div className="ig-thread">
            {thread.map((message, index) =>
              message.role === "user" ? (
                <div key={index} className="ig-ask" dir="auto">
                  {message.content}
                </div>
              ) : (
                <article key={index} className="ig-answer">
                  {message.content ? <RichText text={message.content} renderBlock={renderBlock} /> : null}
                  {message.pending && !message.content ? (
                    <p className="rt-muted">
                      <span className="rt-spin" aria-hidden /> Writing…
                    </p>
                  ) : null}
                  {message.error ? <p className="rt-error">⚠ {message.error}</p> : null}
                  {message.route && !message.pending ? <p className="rt-faint ig-route">{message.route}</p> : null}
                </article>
              ),
            )}
            <div ref={endRef} />
          </div>
        </div>
      ) : null}

      {tab === "check" ? (
        <div className="ig-check">
          <div className="ig-skills" role="listbox" aria-label="Check">
            {(
              [
                ["hooks", "🪝 Hook score"],
                ["script", "⏱️ Beat timer"],
                ["caption", "✍️ Caption lint"],
                ["human", "🧽 Humanizer + AI detector"],
                ["viral", "🔥 Viral ranker"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="option" aria-selected={checkTool === id} className="ig-skill" onClick={() => setCheckTool(id)}>
                {label}
              </button>
            ))}
          </div>
          <section className="rt-card">
            <p className="rt-muted ig-check-help">
              {checkTool === "hooks"
                ? "One hook per line. Scored on length, something concrete, stakes, payload up front and talking to the viewer. Instant, offline."
                : checkTool === "script"
                  ? `Your spoken script, one beat per line. Timed at ${wpm} words/min (set your pace in “My voice”), target ${target} s.`
                  : checkTool === "caption"
                    ? "Your caption exactly as you will paste it. Shows the 125 characters the feed shows before “… more”."
                    : checkTool === "human"
                      ? "Any text. Removes em dashes, curly quotes, invisible characters and AI words, then scores how human it reads."
                      : "One reel per line: account | followers | usual views | views | first line. Ranks by how far each beat its own account."}
            </p>
            {checkTool === "caption" ? (
              <input className="rt-input ig-keywords" value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="Search terms, comma separated (optional)" />
            ) : null}
            <textarea
              className="vc-textarea"
              dir="auto"
              rows={7}
              value={checkText[checkTool]}
              onChange={(event) => setCheckText((all) => ({ ...all, [checkTool]: event.target.value }))}
              placeholder={checkTool === "viral" ? SKILLS.find((s) => s.id === "ig-viral")!.placeholder : "Paste here…"}
            />
          </section>
          {checkTool === "hooks" ? <HooksCard code={checkText.hooks} /> : null}
          {checkTool === "script" ? <ScriptCard code={checkText.script} wpm={wpm} target={target} /> : null}
          {checkTool === "caption" ? <CaptionCard code={checkText.caption} keywords={keywordList} /> : null}
          {checkTool === "human" ? <HumanizeCard code={checkText.human} /> : null}
          {checkTool === "viral" ? <SwipeCard code={checkText.viral} /> : null}
          {checkTool === "hooks" ? (
            <details className="rt-card ig-formulas">
              <summary>The 26 hook formulas</summary>
              <ol>
                {HOOK_FORMULAS.map((formula) => (
                  <li key={formula.id}>
                    <b>{formula.name}</b> — {formula.template}
                    <small>
                      e.g. “{formula.example}” · on screen: {formula.on_screen}
                    </small>
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
        </div>
      ) : null}

      {tab === "voice" ? (
        <section className="rt-card ig-voice">
          <p className="rt-muted">
            Every tool reads this before writing (it is the pack&apos;s <code>voice.md</code>). Ten minutes here is the difference between scripts you shoot and scripts you
            rewrite. Saved in this browser only.
          </p>
          {VOICE_FIELDS.map((field) => (
            <label key={field.key} className="ig-voice-field">
              <span>{field.label}</span>
              {field.long ? (
                <textarea
                  className="vc-textarea"
                  dir="auto"
                  rows={field.key === "samples" ? 6 : 3}
                  value={voice[field.key]}
                  placeholder={field.hint}
                  onChange={(event) => {
                    const next = { ...voice, [field.key]: event.target.value };
                    setVoice(next);
                    save(STORE.voice, next);
                  }}
                />
              ) : (
                <input
                  className="rt-input"
                  dir="auto"
                  value={voice[field.key]}
                  placeholder={field.hint}
                  inputMode={field.key === "wpm" ? "numeric" : undefined}
                  onChange={(event) => {
                    const next = { ...voice, [field.key]: event.target.value };
                    setVoice(next);
                    save(STORE.voice, next);
                  }}
                />
              )}
            </label>
          ))}
          <div className="ig-composer-actions">
            <button type="button" className="rt-btn rt-btn--primary" onClick={() => setTab("write")}>
              Done — write something
            </button>
            <button
              type="button"
              className="rt-btn rt-btn--ghost"
              onClick={() => {
                setVoice(EMPTY_VOICE);
                save(STORE.voice, EMPTY_VOICE);
              }}
            >
              Clear
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
