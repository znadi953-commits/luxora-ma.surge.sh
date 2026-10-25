"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { loadHistory, type RunRecord } from "@/openhiggsfield/history";
import { engineLoaded, renderMontage, renderSound, stopEngine, type Phase } from "@/montage/engine";
import { takeInbox } from "@/montage/inbox";
import { parseSrt, splitLongCues, toSrt } from "@/montage/srt";
import {
  DEFAULT_SETTINGS,
  MAX_SECONDS,
  clipSeconds,
  totalSeconds,
  type Clip,
  type Cue,
  type Fit,
  type Quality,
  type Ratio,
  type Settings,
  type Track,
} from "@/montage/types";
import { clock, downloadBlob, transcribeAudio } from "@/voice-ui/audio";

/* /montage — a small video editor in the spirit of Kdenlive, made for phones:
   line clips up (from the studio or the phone), trim them, put words on them,
   add a voice or music, make subtitles with Whisper, and export one MP4. The
   rendering is FFmpeg running inside the browser (see src/montage/engine.ts). */

const MAX_CLIPS = 24;
const STT_LANGUAGES = [
  ["", "Auto-detect"],
  ["darija", "Darija"],
  ["ar", "Arabic"],
  ["fr", "French"],
  ["en", "English"],
  ["es", "Spanish"],
] as const;

const uid = () => Math.random().toString(36).slice(2, 10);

function mediaLength(src: string, kind: "video" | "audio"): Promise<number> {
  return new Promise((resolve) => {
    const element = document.createElement(kind);
    element.preload = "metadata";
    element.muted = true;
    const done = (value: number) => {
      element.removeAttribute("src");
      element.load();
      resolve(value);
    };
    const timer = setTimeout(() => done(0), 15_000);
    element.onloadedmetadata = () => {
      if (Number.isFinite(element.duration) && element.duration > 0) {
        clearTimeout(timer);
        done(element.duration);
        return;
      }
      /* some recordings (WebM from phones) only know their length once read to the end */
      element.ontimeupdate = () => {
        element.ontimeupdate = null;
        clearTimeout(timer);
        done(Number.isFinite(element.duration) ? element.duration : 0);
      };
      element.currentTime = 1e7;
    };
    element.onerror = () => {
      clearTimeout(timer);
      done(0);
    };
    element.src = src;
  });
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

export function MontageClient() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [track, setTrack] = useState<Track | null>(null);
  const [cues, setCues] = useState<Cue[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [picker, setPicker] = useState(false);
  const [message, setMessage] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((text: string) => {
    setMessage(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMessage(""), 3600);
  }, []);

  /* a voice or subtitles sent from the voice tools */
  useEffect(() => {
    void takeInbox().then(async ({ audio, cues: sent, clip, stock }) => {
      if (clip) {
        const src = URL.createObjectURL(clip.blob);
        const length = (await mediaLength(src, "video")) || clip.seconds;
        setClips((current) => [
          ...current,
          { id: uid(), kind: "video", name: clip.name, src, file: clip.blob, length, start: 0, end: length, text: "" },
        ]);
        toast("The clip from Motion is in the timeline");
      }
      if (audio) {
        const src = URL.createObjectURL(audio.blob);
        setTrack({ name: audio.name, file: audio.blob, src, length: await mediaLength(src, "audio") });
        toast("The voice from Voice studio is in “Sound”");
      }
      if (sent) {
        setCues(splitLongCues(sent));
        toast("The subtitles from Voice studio are in “Subtitles”");
      }
      if (stock?.length) {
        const added: Clip[] = [];
        for (const entry of stock) {
          /* the bytes came over with the clip when the Footage page could pull
             them, so the export reads a local file instead of the network */
          const file = entry.blob instanceof Blob ? entry.blob : undefined;
          const src = file ? URL.createObjectURL(file) : entry.src;
          const length = entry.kind === "video" ? (await mediaLength(src, "video")) || entry.seconds : 0;
          added.push({
            id: uid(),
            kind: entry.kind,
            name: entry.name,
            src,
            file,
            length,
            start: 0,
            end: entry.kind === "video" ? Math.min(length || entry.seconds, entry.seconds || length || 5) : entry.seconds || 4,
            text: "",
          });
        }
        setClips((current) => [...current, ...added].slice(0, MAX_CLIPS));
        toast(`${added.length} clip${added.length === 1 ? "" : "s"} from the footage archive ${added.length === 1 ? "is" : "are"} on the timeline`);
      }
    });
  }, [toast]);

  const patch = (next: Partial<Settings>) => setSettings((current) => ({ ...current, ...next }));
  const total = totalSeconds(clips);

  const addClips = useCallback(
    (added: Clip[]) => {
      setClips((current) => {
        const room = MAX_CLIPS - current.length;
        if (added.length > room) toast(`${MAX_CLIPS} clips at most`);
        return [...current, ...added.slice(0, Math.max(0, room))];
      });
    },
    [toast],
  );

  return (
    <div className="rt-page mt-page">
      <div className="rt-hero">
        <div>
          <h1>Montage</h1>
          <p>
            Put clips in a row, cut them, add words, a voice or music and subtitles, then export one MP4 — like{" "}
            <a href="https://github.com/KDE/kdenlive" target="_blank" rel="noreferrer noopener">
              Kdenlive
            </a>
            , but in the browser. It runs on your phone or computer with FFmpeg: free, and nothing is uploaded.
          </p>
        </div>
      </div>

      <ClipsSection clips={clips} setClips={setClips} addClips={addClips} onPick={() => setPicker(true)} total={total} />
      <SoundSection settings={settings} patch={patch} track={track} setTrack={setTrack} total={total} />
      <SubtitlesSection clips={clips} track={track} cues={cues} setCues={setCues} settings={settings} patch={patch} total={total} toast={toast} />
      <ExportSection clips={clips} track={track} cues={cues} settings={settings} patch={patch} total={total} toast={toast} />

      {picker ? (
        <StudioPicker
          onClose={() => setPicker(false)}
          onAdd={(added) => {
            addClips(added);
            setPicker(false);
          }}
        />
      ) : null}
      {message ? (
        <div className="rt-toast" role="status">
          {message}
        </div>
      ) : null}
    </div>
  );
}

/* ─────────────── 1 · clips ─────────────── */

function ClipsSection({
  clips,
  setClips,
  addClips,
  onPick,
  total,
}: {
  clips: Clip[];
  setClips: React.Dispatch<React.SetStateAction<Clip[]>>;
  addClips: (clips: Clip[]) => void;
  onPick: () => void;
  total: number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);

  const fromDevice = async (files: FileList) => {
    setReading(true);
    const added: Clip[] = [];
    for (const file of Array.from(files)) {
      const kind = file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : null;
      if (!kind) continue;
      const src = URL.createObjectURL(file);
      const length = kind === "video" ? await mediaLength(src, "video") : 0;
      added.push({ id: uid(), kind, name: file.name, src, file, length, start: 0, end: kind === "video" ? length || 5 : 3, text: "" });
    }
    setReading(false);
    addClips(added);
  };

  const update = (id: string, next: Partial<Clip>) => setClips((current) => current.map((clip) => (clip.id === id ? { ...clip, ...next } : clip)));
  const move = (index: number, by: number) =>
    setClips((current) => {
      const target = index + by;
      if (target < 0 || target >= current.length) return current;
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target]!, copy[index]!];
      return copy;
    });

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>1 · Clips</h2>
          <p>Videos and pictures, in the order they play. Cut the start and end of each one; pictures stay on screen as long as you choose.</p>
        </div>
        <span className="rt-badge">{clips.length ? `${clips.length} · ${clock(total)}` : "empty"}</span>
      </div>
      <div className="rt-section-body vc-stack">
        <div className="vc-input-row">
          <button type="button" className="rt-btn rt-btn--primary" onClick={onPick}>
            + From my studio
          </button>
          <button type="button" className="rt-btn" disabled={reading} onClick={() => fileRef.current?.click()}>
            {reading ? "Reading…" : "+ From this phone"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="video/*,image/*"
            multiple
            hidden
            onChange={(event) => {
              const files = event.target.files;
              if (files?.length) void fromDevice(files);
              event.target.value = "";
            }}
          />
        </div>
        {total > MAX_SECONDS ? <p className="rt-error">That is over {MAX_SECONDS / 60} minutes — shorten it, or the phone may run out of memory.</p> : null}
        {clips.length === 0 ? (
          <p className="rt-faint">Tip: make clips in the studio (Video → Wan 2.2), then add them here with “From my studio”.</p>
        ) : (
          <ol className="mt-clips">
            {clips.map((clip, index) => (
              <ClipCard
                key={clip.id}
                clip={clip}
                index={index}
                last={index === clips.length - 1}
                onChange={(next) => update(clip.id, next)}
                onMove={(by) => move(index, by)}
                onRemove={() => setClips((current) => current.filter((entry) => entry.id !== clip.id))}
              />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function ClipCard({
  clip,
  index,
  last,
  onChange,
  onMove,
  onRemove,
}: {
  clip: Clip;
  index: number;
  last: boolean;
  onChange: (next: Partial<Clip>) => void;
  onMove: (by: number) => void;
  onRemove: () => void;
}) {
  const length = clipSeconds(clip);
  return (
    <li className="mt-clip">
      <div className="mt-clip-head">
        <span className="mt-clip-n">{index + 1}</span>
        <div className="mt-thumb">
          {clip.kind === "image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clip.src} alt="" />
          ) : (
            <video src={`${clip.src}#t=${Math.max(0.1, clip.start)}`} muted playsInline disableRemotePlayback preload="metadata" />
          )}
        </div>
        <div className="mt-clip-name">
          <b title={clip.name}>{clip.name}</b>
          <span className="rt-faint">
            {clip.kind === "image" ? "picture" : "video"} · {length.toFixed(1)} s
          </span>
        </div>
        <div className="mt-clip-actions">
          <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move up">
            ↑
          </button>
          <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" disabled={last} onClick={() => onMove(1)} aria-label="Move down">
            ↓
          </button>
          <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost rt-btn--danger" onClick={onRemove} aria-label="Remove">
            ✕
          </button>
        </div>
      </div>
      {clip.kind === "video" && clip.length > 0.3 ? (
        <div className="mt-trim">
          <label className="vc-field">
            <span>Start · {clip.start.toFixed(1)} s</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, clip.length - 0.2)}
              step={0.1}
              value={clip.start}
              onChange={(event) => {
                const start = Math.min(Number(event.target.value), clip.end - 0.2);
                onChange({ start: round(Math.max(0, start)) });
              }}
            />
          </label>
          <label className="vc-field">
            <span>End · {clip.end.toFixed(1)} s</span>
            <input
              type="range"
              min={0.2}
              max={clip.length}
              step={0.1}
              value={clip.end}
              onChange={(event) => {
                const end = Math.max(Number(event.target.value), clip.start + 0.2);
                onChange({ end: round(Math.min(clip.length, end)) });
              }}
            />
          </label>
        </div>
      ) : null}
      {clip.kind === "video" && clip.length <= 0.3 ? (
        /* the browser could not read this video's length: let the user say how much to use */
        <label className="vc-field">
          <span>Use the first · {clip.end.toFixed(1)} s</span>
          <input type="range" min={1} max={30} step={0.5} value={clip.end} onChange={(event) => onChange({ start: 0, end: Number(event.target.value) })} />
        </label>
      ) : null}
      {clip.kind === "image" ? (
        <label className="vc-field">
          <span>On screen · {clip.end.toFixed(1)} s</span>
          <input type="range" min={1} max={10} step={0.5} value={clip.end} onChange={(event) => onChange({ start: 0, end: Number(event.target.value) })} />
        </label>
      ) : null}
      <input
        className="rt-input"
        value={clip.text}
        dir="auto"
        maxLength={120}
        placeholder="Words on this clip (optional) — e.g. Mer7ba bikom!"
        onChange={(event) => onChange({ text: event.target.value })}
      />
    </li>
  );
}

function StudioPicker({ onClose, onAdd }: { onClose: () => void; onAdd: (clips: Clip[]) => void }) {
  const [records, setRecords] = useState<RunRecord[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void loadHistory().then((all) => setRecords(all.filter((record) => record.status === "completed" && record.urls.length > 0)));
  }, []);

  const items = useMemo(
    () =>
      (records ?? []).flatMap((record) =>
        record.urls.map((url, index) => ({ key: `${record.id}#${index}`, url, kind: record.kind, title: record.prompt || record.modelLabel, model: record.modelLabel })),
      ),
    [records],
  );

  const add = async () => {
    setBusy(true);
    /* in the order they were tapped */
    const picked = chosen.flatMap((key) => items.filter((item) => item.key === key));
    const added: Clip[] = [];
    for (const item of picked) {
      const length = item.kind === "video" ? await mediaLength(item.url, "video") : 0;
      added.push({
        id: uid(),
        kind: item.kind,
        name: item.title.slice(0, 60) || item.model,
        src: item.url,
        length,
        start: 0,
        end: item.kind === "video" ? length || 3 : 3,
        text: "",
      });
    }
    setBusy(false);
    onAdd(added);
  };

  return (
    <div className="mt-modal" role="dialog" aria-modal="true" aria-label="Pick from the studio" onClick={onClose}>
      <div className="mt-modal-box" onClick={(event) => event.stopPropagation()}>
        <div className="mt-modal-head">
          <b>From my studio</b>
          <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" onClick={onClose}>
            Close
          </button>
        </div>
        {records === null ? (
          <p className="rt-muted">Loading…</p>
        ) : items.length === 0 ? (
          <p className="rt-muted">
            Nothing made in the studio on this browser yet. <Link href="/">Open the studio</Link> and make a clip or a picture first.
          </p>
        ) : (
          <div className="mt-pick-grid">
            {items.map((item) => {
              const on = chosen.includes(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  className="mt-pick"
                  aria-pressed={on}
                  title={item.title}
                  onClick={() => setChosen((current) => (on ? current.filter((key) => key !== item.key) : [...current, item.key]))}
                >
                  {item.kind === "image" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.url} alt="" loading="lazy" />
                  ) : (
                    <video src={`${item.url}#t=0.1`} muted playsInline disableRemotePlayback preload="metadata" />
                  )}
                  <span className="mt-pick-kind">{item.kind === "video" ? "▶ video" : "picture"}</span>
                  {on ? <span className="mt-pick-n">{chosen.indexOf(item.key) + 1}</span> : null}
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-modal-foot">
          <span className="rt-faint">{chosen.length ? `${chosen.length} chosen — in the order you tapped` : "Tap the clips to add, in order"}</span>
          <button type="button" className="rt-btn rt-btn--primary" disabled={!chosen.length || busy} onClick={() => void add()}>
            {busy ? "Adding…" : `Add ${chosen.length || ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────── 2 · sound ─────────────── */

function SoundSection({
  settings,
  patch,
  track,
  setTrack,
  total,
}: {
  settings: Settings;
  patch: (next: Partial<Settings>) => void;
  track: Track | null;
  setTrack: (track: Track | null) => void;
  total: number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const choose = async (file: File) => {
    const src = URL.createObjectURL(file);
    setTrack({ name: file.name, file, src, length: await mediaLength(src, "audio") });
  };
  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>2 · Sound</h2>
          <p>Keep the clips&apos; own sound, and add a voice-over or music under the whole video.</p>
        </div>
      </div>
      <div className="rt-section-body vc-stack">
        <div className="vc-options">
          <label className="vc-check">
            <input type="checkbox" checked={settings.keepClipSound} onChange={(event) => patch({ keepClipSound: event.target.checked })} />
            <span>Keep the clips&apos; sound</span>
          </label>
          <label className="vc-field">
            <span>Clips volume · {Math.round(settings.clipVolume * 100)}%</span>
            <input type="range" min={0} max={2} step={0.05} value={settings.clipVolume} disabled={!settings.keepClipSound} onChange={(event) => patch({ clipVolume: Number(event.target.value) })} />
          </label>
        </div>
        <div className="mt-track">
          {track ? (
            <>
              <div className="vc-input-row">
                <b className="mt-track-name" title={track.name}>
                  ♪ {track.name}
                </b>
                <span className="rt-faint">{track.length ? clock(track.length) : ""}</span>
                <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost rt-btn--danger" onClick={() => setTrack(null)}>
                  Remove
                </button>
              </div>
              <audio className="vc-audio" src={track.src} controls preload="metadata" />
              <label className="vc-field">
                <span>Voice / music volume · {Math.round(settings.trackVolume * 100)}%</span>
                <input type="range" min={0} max={2} step={0.05} value={settings.trackVolume} onChange={(event) => patch({ trackVolume: Number(event.target.value) })} />
              </label>
              {track.length && total && track.length > total + 0.5 ? (
                <p className="rt-faint">It is longer than the clips ({clock(total)}): it stops where the video ends.</p>
              ) : null}
            </>
          ) : (
            <div className="vc-input-row">
              <button type="button" className="rt-btn" onClick={() => fileRef.current?.click()}>
                + Voice or music…
              </button>
              <Link href="/voice" className="rt-btn rt-btn--ghost">
                Make a voice-over →
              </Link>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,video/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void choose(file);
              event.target.value = "";
            }}
          />
        </div>
      </div>
    </section>
  );
}

/* ─────────────── 3 · subtitles ─────────────── */

/* a time in seconds, typed freely and taken when the field is left */
function SecondsInput({ value, label, onCommit }: { value: number; label: string; onCommit: (seconds: number) => void }) {
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  const shown = editing ? text : String(Math.round(value * 10) / 10);
  const commit = () => {
    setEditing(false);
    const parsed = Number(text.replace(",", "."));
    if (Number.isFinite(parsed) && parsed >= 0) onCommit(Math.round(parsed * 100) / 100);
  };
  return (
    <input
      className="rt-input mt-cue-time"
      type="text"
      inputMode="decimal"
      value={shown}
      aria-label={label}
      title={label}
      onFocus={() => {
        setText(String(Math.round(value * 10) / 10));
        setEditing(true);
      }}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

async function convertCues(all: Cue[], to: "latin" | "arabic"): Promise<Cue[]> {
  /* empty lines (written by hand, not yet filled) stay as they are */
  const places = all.flatMap((cue, index) => (cue.text.trim() ? [index] : []));
  if (!places.length) return all;
  const cues = places.map((index) => all[index]!);
  const post = async (text: string) => {
    const response = await fetch("/api/voice/convert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, to }),
    });
    const json = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
    if (!response.ok || !json.text) throw new Error(json.error || `Failed (${response.status})`);
    return json.text;
  };
  /* one request with numbered lines; line by line if the numbers come back wrong */
  const answer = await post(cues.map((cue, index) => `${index + 1}| ${cue.text.replace(/\n/g, " ")}`).join("\n"));
  const lines = new Map<number, string>();
  for (const line of answer.split("\n")) {
    const match = /^\s*(\d+)\s*\|\s*(.+)$/.exec(line);
    if (match) lines.set(Number(match[1]), match[2]!.trim());
  }
  const done = [...all];
  if (cues.every((_, index) => lines.has(index + 1))) {
    places.forEach((place, index) => (done[place] = { ...all[place]!, text: lines.get(index + 1)! }));
    return done;
  }
  for (const place of places) done[place] = { ...all[place]!, text: await post(all[place]!.text) };
  return done;
}

function SubtitlesSection({
  clips,
  track,
  cues,
  setCues,
  settings,
  patch,
  total,
  toast,
}: {
  clips: Clip[];
  track: Track | null;
  cues: Cue[];
  setCues: React.Dispatch<React.SetStateAction<Cue[]>>;
  settings: Settings;
  patch: (next: Partial<Settings>) => void;
  total: number;
  toast: (text: string) => void;
}) {
  const [language, setLanguage] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const hasClipSound = settings.keepClipSound && clips.some((clip) => clip.kind === "video");

  const whisper = async () => {
    setError("");
    try {
      let audio: Blob;
      if (track) audio = track.file;
      else {
        setStatus(engineLoaded() ? "Taking the sound out…" : "Loading the video engine (32 MB, the first time only)…");
        audio = await renderSound({ clips, track, cues, settings }, (phase, fraction) =>
          setStatus(phase === "engine" ? `Loading the video engine… ${Math.round(fraction * 100)}%` : "Taking the sound out…"),
        );
      }
      const transcript = await transcribeAudio(audio, { language, model: "accurate", task: "transcribe" }, setStatus);
      const made = splitLongCues(
        transcript.segments
          .filter((segment) => segment.start < (total || Infinity))
          .map((segment) => ({ start: segment.start, end: Math.min(segment.end, total || segment.end), text: segment.text.trim() })),
      );
      if (!made.length) throw new Error("No words were heard.");
      setCues(made);
      toast(`${made.length} subtitle lines made`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setStatus("");
    }
  };

  const setCue = (index: number, next: Partial<Cue>) =>
    setCues((current) => current.map((entry, i) => (i === index ? { ...entry, ...next } : entry)));
  const addLine = () =>
    setCues((current) => {
      const from = Math.round((current.at(-1)?.end ?? 0) * 10) / 10;
      const room = total ? Math.max(0.5, Math.min(2.5, total - from)) : 2.5;
      return [...current, { start: from, end: Math.round((from + room) * 10) / 10, text: "" }];
    });

  const letters = async (to: "latin" | "arabic") => {
    setStatus(to === "latin" ? "Writing in Latin letters…" : "Writing in Arabic letters…");
    setError("");
    try {
      setCues(await convertCues(cues, to));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setStatus("");
    }
  };

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>3 · Subtitles</h2>
          <p>Whisper writes what is said (the voice-over, or the clips&apos; sound), with the timings. Fix the words, then they go into the video.</p>
        </div>
        <div className="rt-seg" role="group" aria-label="Size">
          {(["s", "m", "l"] as const).map((size) => (
            <button key={size} type="button" aria-pressed={settings.subtitleSize === size} onClick={() => patch({ subtitleSize: size })}>
              {size.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="rt-section-body vc-stack">
        <div className="vc-input-row">
          <button type="button" className="rt-btn rt-btn--primary" disabled={Boolean(status) || (!track && !hasClipSound)} onClick={() => void whisper()}>
            Make them with Whisper
          </button>
          <select className="rt-select mt-inline-select" value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Language">
            {STT_LANGUAGES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button type="button" className="rt-btn" onClick={() => fileRef.current?.click()}>
            Import .srt
          </button>
          {cues.length ? null : (
            <button type="button" className="rt-btn rt-btn--ghost" onClick={addLine}>
              + Write them myself
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".srt,text/plain,application/x-subrip"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file)
                void file.text().then((text) => {
                  const parsed = parseSrt(text);
                  if (parsed.length) setCues(parsed);
                  else setError("No subtitles found in that file.");
                });
            }}
          />
        </div>
        {!track && !hasClipSound ? <p className="rt-faint">Add a voice-over in “Sound” (or clips with sound) so Whisper has words to hear.</p> : null}
        {status ? (
          <p className="vc-progress">
            <span className="vc-spinner" aria-hidden /> {status}
          </p>
        ) : null}
        {error ? <p className="rt-error">{error}</p> : null}
        {cues.length ? <p className="rt-faint">Times are in seconds, from the start of the video.</p> : null}
        {cues.length ? (
          <>
            <ol className="mt-cues">
              {cues.map((cue, index) => (
                <li key={index}>
                  <span className="mt-cue-times">
                    <SecondsInput value={cue.start} label="Starts at (seconds)" onCommit={(start) => setCue(index, { start })} />
                    <SecondsInput value={cue.end} label="Ends at (seconds)" onCommit={(end) => setCue(index, { end })} />
                  </span>
                  <input
                    className="rt-input"
                    value={cue.text}
                    dir="auto"
                    placeholder="Words…"
                    onChange={(event) => setCue(index, { text: event.target.value })}
                  />
                  <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" aria-label="Delete line" onClick={() => setCues((current) => current.filter((_, i) => i !== index))}>
                    ✕
                  </button>
                </li>
              ))}
            </ol>
            <div className="rt-row">
              <button type="button" className="rt-btn rt-btn--sm" onClick={addLine}>
                + Line
              </button>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" disabled={Boolean(status)} onClick={() => void letters("latin")}>
                Latin letters
              </button>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost" disabled={Boolean(status)} onClick={() => void letters("arabic")}>
                Arabic letters
              </button>
              <button type="button" className="rt-btn rt-btn--sm" onClick={() => downloadBlob(new Blob([toSrt(cues)], { type: "application/x-subrip;charset=utf-8" }), "subtitles.srt")}>
                .srt
              </button>
              <button type="button" className="rt-btn rt-btn--sm rt-btn--ghost rt-btn--danger" onClick={() => setCues([])}>
                Clear
              </button>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}

/* ─────────────── 4 · preview & export ─────────────── */

const RATIOS: Ratio[] = ["9:16", "16:9", "1:1"];
const FITS: [Fit, string][] = [
  ["blur", "Blur"],
  ["fill", "Fill"],
  ["fit", "Fit"],
];
const QUALITIES: [Quality, string][] = [
  ["hd", "HD 720p"],
  ["fast", "Fast 480p"],
];

function ExportSection({
  clips,
  track,
  cues,
  settings,
  patch,
  total,
  toast,
}: {
  clips: Clip[];
  track: Track | null;
  cues: Cue[];
  settings: Settings;
  patch: (next: Partial<Settings>) => void;
  total: number;
  toast: (text: string) => void;
}) {
  const [status, setStatus] = useState<{ phase: Phase; fraction: number } | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const started = useRef(0);

  useEffect(() => () => {
    if (result) URL.revokeObjectURL(result.url);
  }, [result]);

  const exportVideo = async () => {
    setError("");
    setResult(null);
    started.current = Date.now();
    setStatus({ phase: "engine", fraction: 0 });
    try {
      const blob = await renderMontage({ clips, track, cues, settings }, (phase, fraction) => setStatus({ phase, fraction }));
      setResult({ blob, url: URL.createObjectURL(blob), seconds: Math.round((Date.now() - started.current) / 1000) });
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : String(caught);
      setError(/terminate|abort/i.test(text) ? "Stopped." : text);
    } finally {
      setStatus(null);
    }
  };

  const share = async () => {
    if (!result) return;
    const file = new File([result.blob], `montage-${Date.now()}.mp4`, { type: "video/mp4" });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Montage" });
      else downloadBlob(result.blob, file.name);
    } catch {
      /* the share sheet was closed */
    }
  };

  const label =
    status?.phase === "engine"
      ? `Loading the video engine (32 MB, the first time only)… ${Math.round(status.fraction * 100)}%`
      : status?.phase === "files"
        ? "Reading the clips…"
        : status
          ? `Making the video… ${Math.round(status.fraction * 100)}%`
          : "";

  return (
    <section className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>4 · Preview and export</h2>
          <p>Vertical for TikTok, Reels and Shorts, wide for YouTube. The MP4 is made on this device — a phone takes about a minute for a short video.</p>
        </div>
      </div>
      <div className="rt-section-body vc-stack">
        <div className="mt-formats">
          <div className="vc-field">
            <span>Shape</span>
            <div className="rt-seg">
              {RATIOS.map((ratio) => (
                <button key={ratio} type="button" aria-pressed={settings.ratio === ratio} onClick={() => patch({ ratio })}>
                  {ratio}
                </button>
              ))}
            </div>
          </div>
          <div className="vc-field">
            <span>Pictures that don&apos;t match</span>
            <div className="rt-seg">
              {FITS.map(([fit, name]) => (
                <button key={fit} type="button" aria-pressed={settings.fit === fit} onClick={() => patch({ fit })}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="vc-field">
            <span>Quality</span>
            <div className="rt-seg">
              {QUALITIES.map(([quality, name]) => (
                <button key={quality} type="button" aria-pressed={settings.quality === quality} onClick={() => patch({ quality })}>
                  {name}
                </button>
              ))}
            </div>
          </div>
          <label className="vc-check">
            <input type="checkbox" checked={settings.fade} onChange={(event) => patch({ fade: event.target.checked })} />
            <span>Fade in and out</span>
          </label>
        </div>

        {clips.length ? <Preview clips={clips} track={track} cues={cues} settings={settings} /> : null}

        <div className="vc-input-row">
          <button
            type="button"
            className="rt-btn rt-btn--primary mt-export"
            disabled={!clips.length || Boolean(status) || total > MAX_SECONDS}
            onClick={() => void exportVideo()}
          >
            {status ? "Working…" : `Export MP4${total ? ` · ${clock(total)}` : ""}`}
          </button>
          {status ? (
            <button
              type="button"
              className="rt-btn rt-btn--ghost"
              onClick={() => {
                stopEngine();
                toast("Stopped");
              }}
            >
              Stop
            </button>
          ) : null}
        </div>
        {status ? (
          <div className="mt-progress" aria-live="polite">
            <div className="mt-bar">
              <i style={{ width: `${Math.round(status.fraction * 100)}%` }} />
            </div>
            <span className="rt-faint">{label} — keep this page open</span>
          </div>
        ) : null}
        {error ? <p className="rt-error">{error}</p> : null}
        {result ? (
          <div className="vc-result">
            <video className="mt-result" src={result.url} controls playsInline />
            <div className="rt-row">
              <button type="button" className="rt-btn rt-btn--primary" onClick={() => downloadBlob(result.blob, `montage-${Date.now()}.mp4`)}>
                Download MP4
              </button>
              <button type="button" className="rt-btn" onClick={() => void share()}>
                Share…
              </button>
              <span className="rt-faint">
                {(result.blob.size / 1_048_576).toFixed(1)} MB · made in {result.seconds} s
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

type Segment = { clip: Clip; t0: number; t1: number };

function Preview({ clips, track, cues, settings }: { clips: Clip[]; track: Track | null; cues: Cue[]; settings: Settings }) {
  const segments = useMemo<Segment[]>(() => {
    let at = 0;
    return clips.map((clip) => {
      const segment = { clip, t0: at, t1: at + clipSeconds(clip) };
      at = segment.t1;
      return segment;
    });
  }, [clips]);
  const total = segments.at(-1)?.t1 ?? 0;
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const state = useRef({ index: -1, base: 0, offset: 0 });
  const frame = useRef(0);

  const indexAt = useCallback((time: number) => Math.max(0, segments.findIndex((segment) => time < segment.t1 - 1e-3)), [segments]);
  const current = segments[Math.min(indexAt(pos), segments.length - 1)];

  /* show the frame at a time (paused), loading another clip when needed */
  const show = useCallback(
    async (time: number, play: boolean) => {
      const index = indexAt(time);
      const segment = segments[index];
      if (!segment) return;
      state.current = { index, base: performance.now(), offset: time - segment.t0 };
      const video = videoRef.current;
      if (segment.clip.kind === "video" && video) {
        if (video.dataset.src !== segment.clip.src) {
          video.dataset.src = segment.clip.src;
          video.src = segment.clip.src;
        }
        video.muted = !settings.keepClipSound;
        video.volume = Math.min(1, settings.clipVolume);
        const at = segment.clip.start + (time - segment.t0);
        if (Math.abs(video.currentTime - at) > 0.15) video.currentTime = at;
        if (play) await video.play().catch(() => undefined);
        else video.pause();
      } else video?.pause();
      const audio = audioRef.current;
      if (audio && track) {
        audio.volume = Math.min(1, settings.trackVolume);
        if (Math.abs(audio.currentTime - time) > 0.3) audio.currentTime = Math.min(time, (audio.duration || time + 1) - 0.05);
        if (play && time < (track.length || Infinity)) await audio.play().catch(() => undefined);
        else audio.pause();
      }
    },
    [indexAt, segments, settings.clipVolume, settings.keepClipSound, settings.trackVolume, track],
  );

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    videoRef.current?.pause();
    audioRef.current?.pause();
    setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const tick = () => {
      const { index, base, offset } = state.current;
      const segment = segments[index];
      if (!segment) return stop();
      let time: number;
      const video = videoRef.current;
      if (segment.clip.kind === "video" && video) time = segment.t0 + (video.currentTime - segment.clip.start);
      else time = segment.t0 + offset + (performance.now() - base) / 1000;
      if (time >= segment.t1 - 0.03) {
        if (index + 1 >= segments.length) {
          setPos(total);
          return stop();
        }
        void show(segments[index + 1]!.t0, true);
      } else setPos(Math.max(segment.t0, time));
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [playing, segments, show, stop, total]);

  useEffect(() => {
    if (!playing) void show(Math.min(pos, Math.max(0, total - 0.05)), false);
    // only when the clips or their order change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segments]);

  const toggle = () => {
    if (playing) return stop();
    const from = pos >= total - 0.05 ? 0 : pos;
    setPos(from);
    setPlaying(true);
    void show(from, true);
  };

  const cue = cues.find((entry) => pos >= entry.start && pos < entry.end);
  const fit = settings.fit === "fill" ? "cover" : "contain";
  const aspect = settings.ratio === "9:16" ? "9 / 16" : settings.ratio === "16:9" ? "16 / 9" : "1 / 1";

  return (
    <div className="mt-preview">
      <div className="mt-stage" style={{ aspectRatio: aspect }} data-ratio={settings.ratio}>
        <video
          ref={videoRef}
          playsInline
          disableRemotePlayback
          preload="auto"
          style={{ objectFit: fit, visibility: current?.clip.kind === "video" ? "visible" : "hidden" }}
        />
        {current?.clip.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.clip.src} alt="" style={{ objectFit: fit }} />
        ) : null}
        {current?.clip.text ? (
          <span className="mt-title" dir="auto">
            {current.clip.text}
          </span>
        ) : null}
        {cue ? (
          <span className={`mt-sub mt-sub--${settings.subtitleSize}`} dir="auto">
            {cue.text}
          </span>
        ) : null}
        {track ? <audio ref={audioRef} src={track.src} preload="auto" /> : null}
      </div>
      <div className="mt-controls">
        <button type="button" className="rt-btn rt-btn--sm" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
          {playing ? "❚❚" : "▶"}
        </button>
        <input
          type="range"
          min={0}
          max={Math.max(0.1, total)}
          step={0.05}
          value={Math.min(pos, total)}
          aria-label="Position"
          onChange={(event) => {
            stop();
            const time = Number(event.target.value);
            setPos(time);
            void show(Math.min(time, Math.max(0, total - 0.05)), false);
          }}
        />
        <span className="rt-faint mt-time">
          {clock(pos)} / {clock(total)}
        </span>
      </div>
      {settings.fit === "blur" ? <p className="rt-faint">The blurred background behind pictures that don&apos;t match appears in the exported MP4.</p> : null}
    </div>
  );
}
