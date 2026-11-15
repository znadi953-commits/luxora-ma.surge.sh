"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { loadHistory, type RunRecord } from "@/openhiggsfield/history";
import { FPS, engineLoaded, renderMontage, renderSound, stopEngine, type Phase } from "@/montage/engine";
import { MONTAGE_INBOX_EVENT, takeInbox } from "@/montage/inbox";
import { parseSrt, splitLongCues, toSrt } from "@/montage/srt";
import { MontageScopes } from "./montage-scopes";
import { MontageSuite } from "./montage-suite";
import {
  DEFAULT_SETTINGS,
  MAX_SECONDS,
  clipAt,
  frameSize,
  MOVES,
  clipSeconds,
  moveScale,
  moveShift,
  totalSeconds,
  type Clip,
  type Cue,
  type Fit,
  type Move,
  type Quality,
  type Ratio,
  type Settings,
  type Track,
} from "@/montage/types";
import { clock, downloadBlob, transcribeAudio } from "@/voice-ui/audio";
import { AnimatePresence, CountUp, Reveal, motion, spring, staggerChild } from "@/motion-ui/motion-kit";
import { MotionConfig, useMotionValue, useTransform } from "motion/react";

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

/** Les cinq signes du lecteur, dessinés en SVG : `⏮` et `⏸` sortent en carré vide sur un système
 *  sans police de symboles — un bouton qui affiche un carré ne dit rien à personne. */
function TransportGlyph({ id }: { id: "start" | "back" | "play" | "pause" | "forward" | "end" }) {
  const paths: Record<typeof id, string> = {
    start: "M4 3v10M13 3v10L5 8z",
    back: "M10 3v10L2 8z",
    play: "M4 3l9 5-9 5z",
    pause: "M4 3h3v10H4zM10 3h3v10h-3z",
    forward: "M4 3l8 5-8 5z",
    end: "M2 3h3v10H2zM7 3v10l8-5z",
  };
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden focusable="false">
      <path d={paths[id]} fill="currentColor" />
    </svg>
  );
}

/** déplacer un plan d'un cran : une seule définition, pour le bac comme pour l'inspecteur */
function reorder(clips: Clip[], id: string, by: number): Clip[] {
  const index = clips.findIndex((clip) => clip.id === id);
  const target = index + by;
  if (index < 0 || target < 0 || target >= clips.length) return clips;
  const copy = [...clips];
  [copy[index], copy[target]] = [copy[target]!, copy[index]!];
  return copy;
}

export function MontageClient() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [track, setTrack] = useState<Track | null>(null);
  const [cues, setCues] = useState<Cue[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [picker, setPicker] = useState(false);
  const [message, setMessage] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* la position de la tête de lecture, telle que l'aperçu la connaît (pour la timeline) */
  const [pos, setPos] = useState(0);
  /* ce que l'inspecteur regarde, et sur quel onglet — comme un moniteur de montage : on choisit un
     plan, la colonne de droite montre ses réglages, la timeline montre sa durée */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"clip" | "project" | "sound" | "text" | "export">("clip");
  const [playing, setPlaying] = useState(false);
  const selected = clips.find((clip) => clip.id === selectedId) ?? null;
  const seekRef = useRef<PreviewApi | null>(null);

  const toast = useCallback((text: string) => {
    setMessage(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMessage(""), 3600);
  }, []);

  /* Ce qu'une autre section (ou une autre page) a laissé pour nous : une voix, des sous-titres, un
   * clip du Motion, une image de la banque d'images, un plan d'un style de film. La même fonction
   * sert au chargement et à l'événement `zin:montage:inbox` — c'est ce qui permet d'envoyer un plan
   * depuis la section « Styles de film », juste en dessous, **sans recharger la page**. */
  const pullInbox = useCallback(async () => {
    const { audio, cues: sent, clip, stock } = await takeInbox();
    {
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
        /* Le plan est **déjà** dans V1 : dire « drag them » serait faux, et accorder au pluriel
         * pour une seule image se voit tout de suite. */
        toast(`${added.length} clip${added.length === 1 ? "" : "s"} added to V1, below the stage`);
      }
    }
  }, [toast]);

  useEffect(() => {
    void pullInbox();
  }, [pullInbox]);

  /* l'événement, quand la section est sur la même page que l'éditeur */
  useEffect(() => {
    const onInbox = () => void pullInbox();
    window.addEventListener(MONTAGE_INBOX_EVENT, onInbox);
    return () => window.removeEventListener(MONTAGE_INBOX_EVENT, onInbox);
  }, [pullInbox]);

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

  /* ── le rasoir ────────────────────────────────────────────────────────────────────────────────
   * Couper le plan sous la tête de lecture en deux. C'est une vraie coupe : les deux morceaux gardent
   * la même source, le premier s'arrête où le second commence, et la durée totale ne bouge pas d'une
   * image. Refusé si la tête de lecture est sur un bord — couper à 0,05 s d'un bord ne fait pas deux
   * plans, ça fait un plan et un éclat. */
  const splitAtPlayhead = useCallback(() => {
    const here = clipAt(clips, Math.min(pos, Math.max(0, total - 0.001)));
    if (!here) {
      toast("There is nothing under the playhead");
      return;
    }
    const cut = here.local;
    if (cut <= here.clip.start + 0.2 || cut >= here.clip.end - 0.2) {
      toast("The playhead is at the edge of this clip — move it inside first");
      return;
    }
    setClips((current) =>
      current.flatMap((clip) =>
        clip.id === here.clip.id
          ? [
              { ...clip, end: round(cut) },
              { ...clip, id: uid(), start: round(cut) },
            ]
          : [clip],
      ),
    );
    toast(`Cut at ${clock(pos)} — it is two clips now`);
  }, [clips, pos, toast, total]);

  /* ── prendre l'image de la vidéo ───────────────────────────────────────────────────────────────
   * « Copier depuis la vidéo » : à la tête de lecture, on prend le plan en cours, on va chercher la
   * frame exacte dans une balise vidéo hors écran et on la dessine dans un canvas. Ça sert à garder
   * une miniature, à finir sur une photo, à faire un arrêt sur image au milieu d'un mouvement.
   * Rien n'est envoyé : tout se passe dans cet onglet. */
  const grabFrame = useCallback(async () => {
    if (!clips.length) return;
    const at = Math.max(0, Math.min(pos, total - 0.001));
    const here = clipAt(clips, at);
    if (!here) return;
    const source = here.clip;
    const local = here.local;
    const name = `Frame · ${source.name.replace(/\.[a-z0-9]+$/i, "")}`;
    if (source.kind === "image") {
      /* une photo : il n'y a rien à décoder, on la duplique telle quelle */
      const blob = source.file ?? (await fetch(source.src).then((r) => r.blob()));
      if (!blob) return;
      addClips([{ id: uid(), kind: "image", name, src: URL.createObjectURL(blob), file: blob, length: 3, start: 0, end: 3, text: "" }]);
      toast("That picture is now its own clip");
      return;
    }
    try {
      const frame = await new Promise<Blob>((resolve, reject) => {
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.preload = "auto";
        video.src = source!.src;
        const fail = (why: string) => reject(new Error(why));
        const timer = setTimeout(() => fail("The video did not give that frame."), 20_000);
        video.onerror = () => fail("The video could not be read for that frame.");
        video.onloadeddata = () => {
          video.currentTime = Math.max(0, Math.min(local, (video.duration || local) - 0.05));
        };
        video.onseeked = () => {
          clearTimeout(timer);
          const canvas = document.createElement("canvas");
          /* la taille du film, plafonnée à 1280 de large : une image de plus ne sert à rien */
          const scale = Math.min(1, 1280 / Math.max(1, video.videoWidth));
          canvas.width = Math.max(2, Math.round(video.videoWidth * scale));
          canvas.height = Math.max(2, Math.round(video.videoHeight * scale));
          const context = canvas.getContext("2d");
          if (!context) return fail("This browser refused to draw the frame.");
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => (blob ? resolve(blob) : fail("The frame came out empty.")), "image/png");
        };
      });
      addClips([{ id: uid(), kind: "image", name, src: URL.createObjectURL(frame), file: frame, length: 3, start: 0, end: 3, text: "" }]);
      toast(`Frame taken at ${clock(at)} — it is a new 3 s picture clip`);
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error));
    }
  }, [addClips, clips, pos, toast, total]);


  return (
    /* reducedMotion="user": whoever asked their system for less movement gets
       the site without it — the camera moves they chose still render in the MP4 */
    <MotionConfig reducedMotion="user">
    <div className="rt-page mt-page">
      <Reveal className="rt-hero">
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
      </Reveal>

      {/* ── l'atelier ────────────────────────────────────────────────────────────────────────────
       * Le dessin d'un logiciel de montage, pas une pile de formulaires : le bac à gauche, l'image
       * au centre, les réglages à droite, la timeline sous l'image. Rien n'est décoratif — le bac
       * est la vraie section « Clips », l'aperçu est le vrai lecteur, la timeline déplace la vraie
       * tête de lecture, et les réglages sont les mêmes sections qu'avant, simplement rangées.
       */}
      {/* ── l'atelier, dessiné comme un moniteur de montage ──────────────────────────────────────
       * Quatre colonnes en haut — le bac, l'écran, les scopes, l'inspecteur — et la timeline en
       * travers, sous tout. C'est la disposition d'un vrai logiciel de montage, et chaque case est
       * un outil qui marche : le bac est la vraie liste des plans, l'écran est le vrai lecteur avec
       * ses transports, les scopes lisent les vrais pixels, l'inspecteur porte les réglages du plan
       * choisi, et la timeline est la même qu'avant — durée réelle, tête de lecture réelle.
       */}
      <div className="mte-nle">
        <div className="mte-pool">
          <ClipsSection
            clips={clips}
            setClips={setClips}
            addClips={addClips}
            onPick={() => setPicker(true)}
            onGrab={() => void grabFrame()}
            total={total}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              setTab("clip");
            }}
            onSeek={(time) => seekRef.current?.seek(time)}
          />
        </div>

        <div className="mte-monitor">
          <div className="mte-stage">
            <div className="mte-stage-bar">
              <b>Montage</b>
              <span className="mte-stage-sep">·</span>
              <span>{settings.ratio} · {settings.quality}</span>
              <span className="mte-grow" />
              <span className="mte-stage-time">{clock(pos)}</span>
            </div>
            <div className="mte-screen">
              {clips.length ? (
                <Preview clips={clips} track={track} cues={cues} settings={settings} onTime={setPos} apiRef={seekRef} onPlaying={setPlaying} />
              ) : (
                <div className="mte-screen-empty">
                  <b>Nothing on the timeline yet.</b>
                  <span>Add a clip or a picture in the media pool — from the studio or from this phone — and it appears here, ready to cut.</span>
                  <button type="button" className="rt-btn rt-btn--primary" onClick={() => setPicker(true)}>
                    + From my studio
                  </button>
                </div>
              )}
            </div>
            {/* les transports : les mêmes gestes que sur un lecteur, et le temps réel des deux côtés */}
            <div className="mte-transport">
              <button type="button" onClick={() => seekRef.current?.seek(0)} aria-label="Go to the start" disabled={!clips.length}>
                <TransportGlyph id="start" />
              </button>
              <button type="button" onClick={() => seekRef.current?.seek(pos - 1)} aria-label="Back one second" disabled={!clips.length}>
                <TransportGlyph id="back" />
              </button>
              <button type="button" className="mte-play" onClick={() => seekRef.current?.toggle()} aria-label={playing ? "Pause" : "Play"} disabled={!clips.length}>
                <TransportGlyph id={playing ? "pause" : "play"} />
              </button>
              <button type="button" onClick={() => seekRef.current?.seek(pos + 1)} aria-label="Forward one second" disabled={!clips.length}>
                <TransportGlyph id="forward" />
              </button>
              <button type="button" onClick={() => seekRef.current?.seek(Math.max(0, total - 0.05))} aria-label="Go to the end" disabled={!clips.length}>
                <TransportGlyph id="end" />
              </button>
              {/* la durée totale est déjà dans la barre de l'écran : ici, la seule chose qui bouge */}
              <span className="mte-tc" title={`${clock(pos)} of ${clock(total)}`}>
                <b>{clock(pos)}</b>
              </span>
            </div>
          </div>
        </div>

        <MontageScopes clips={clips} pos={pos} settings={settings} />

        <div className="mte-inspector">
          <div className="mte-tabs" role="tablist" aria-label="Inspector">
            {(
              [
                ["clip", "Clip"],
                ["project", "Project"],
                ["sound", "Sound"],
                ["text", "Subtitles"],
                ["export", "Export"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="mte-insp-body">
            {tab === "clip" ? (
              selected ? (
                <ClipCard
                  clip={selected}
                  index={clips.findIndex((clip) => clip.id === selected.id)}
                  last={selected.id === clips[clips.length - 1]?.id}
                  onChange={(next) => setClips((current) => current.map((clip) => (clip.id === selected.id ? { ...clip, ...next } : clip)))}
                  onMove={(by) => setClips((current) => reorder(current, selected.id, by))}
                  onRemove={() => {
                    setClips((current) => current.filter((clip) => clip.id !== selected.id));
                    setSelectedId(null);
                  }}
                />
              ) : (
                <p className="mte-hint">
                  Pick a plan in the media pool or on the timeline. Its in and out points, its camera move and its words are here — nothing
                  is changed anywhere else.
                </p>
              )
            ) : null}
            {tab === "project" ? <ProjectInfo clips={clips} track={track} settings={settings} total={total} /> : null}
            {tab === "sound" ? <SoundSection settings={settings} patch={patch} track={track} setTrack={setTrack} total={total} /> : null}
            {tab === "text" ? (
              <SubtitlesSection clips={clips} track={track} cues={cues} setCues={setCues} settings={settings} patch={patch} total={total} toast={toast} />
            ) : null}
            {tab === "export" ? (
              <ExportSection clips={clips} track={track} cues={cues} settings={settings} patch={patch} total={total} toast={toast} />
            ) : null}
          </div>
        </div>

        <div className="mte-timeline">
          <Timeline
            clips={clips}
            track={track}
            cues={cues}
            settings={settings}
            pos={pos}
            onSeek={(time) => seekRef.current?.seek(time)}
            onSelect={(id) => {
              setSelectedId(id);
              setTab("clip");
            }}
            selectedId={selectedId}
            onRazor={splitAtPlayhead}
          />
        </div>
      </div>
      <MontageSuite clips={clips} track={track} cues={cues} settings={settings} />

      <AnimatePresence>
      {picker ? (
        <StudioPicker
          onClose={() => setPicker(false)}
          onAdd={(added) => {
            addClips(added);
            setPicker(false);
          }}
        />
      ) : null}
      </AnimatePresence>
      <AnimatePresence>
        {message ? (
          <motion.div
            className="rt-toast"
            role="status"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={spring}
          >
            {message}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}

/* ─────────────── 1 · le bac (media pool) ─────────────── */

/** Le bac à plans : une grille de vignettes, comme la « media pool » d'un moniteur. Les vignettes
 *  sont les vrais plans (une balise vidéo pour un film, l'image pour une photo) ; chercher filtre
 *  vraiment ; cliquer choisit le plan dans la timeline, sans le modifier. Les réglages du plan sont
 *  dans l'inspecteur, à droite — ici on choisit, on n'édite pas. */
function ClipsSection({
  clips,
  setClips,
  addClips,
  onPick,
  onGrab,
  total,
  selectedId,
  onSelect,
  onSeek,
}: {
  clips: Clip[];
  setClips: React.Dispatch<React.SetStateAction<Clip[]>>;
  addClips: (clips: Clip[]) => void;
  onPick: () => void;
  onGrab: () => void;
  total: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onSeek: (time: number) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [bin, setBin] = useState<"all" | "video" | "image">("all");
  const [query, setQuery] = useState("");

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

  /* où commence chaque plan dans la timeline — la même règle que la timeline et la tête de lecture */
  const starts = useMemo(() => {
    let at = 0;
    return clips.map((clip) => {
      const start = at;
      at += clipSeconds(clip);
      return start;
    });
  }, [clips]);

  const videos = clips.filter((clip) => clip.kind === "video").length;
  const pictures = clips.length - videos;
  const words = query.trim().toLowerCase();
  const shown = clips.filter((clip) => (bin === "all" || clip.kind === bin) && (!words || clip.name.toLowerCase().includes(words)));

  /* Pas de `Reveal` ici, volontairement : le bac est un panneau de travail, pas un bloc de page.
   * L'animation d'apparition ne se déclenche qu'en entrant dans l'écran ; un bac resté à opacity 0
   * parce que l'observateur n'a pas tiré, c'est un atelier vide — et sur un téléphone, il est sous
   * la ligne de flottaison au chargement. */
  return (
    <section className="rt-section mte-pool-box">
      <div className="rt-section-head">
        <div>
          <h2>
            1 · Media pool <span className="mte-count">{clips.length ? `${clips.length} · ${clock(total)}` : "empty"}</span>
          </h2>
          <p>Everything you can cut with. Click a plan to take it in the inspector.</p>
        </div>
      </div>
      <div className="rt-section-body vc-stack">
        <div className="mte-bins" role="group" aria-label="Bins">
          {(
            [
              ["all", `All ${clips.length}`],
              ["video", `Video ${videos}`],
              ["image", `Pictures ${pictures}`],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={bin === id} className={bin === id ? "is-on" : ""} onClick={() => setBin(id)}>
              {label}
            </button>
          ))}
        </div>
        <input
          className="rt-input mte-search"
          type="search"
          value={query}
          placeholder="Search the pool…"
          aria-label="Search the pool"
          onChange={(event) => setQuery(event.target.value)}
        />

        {shown.length ? (
          <div className="mte-pool-grid">
            {shown.map((clip) => {
              const index = clips.findIndex((entry) => entry.id === clip.id);
              return (
                <button
                  type="button"
                  key={clip.id}
                  className={`mte-pool-item${selectedId === clip.id ? " is-on" : ""}`}
                  aria-pressed={selectedId === clip.id}
                  title={`${clip.name} · ${clock(clipSeconds(clip))}`}
                  onClick={() => {
                    onSelect(clip.id);
                    onSeek(starts[index] ?? 0);
                  }}
                >
                  <span className="mte-pool-thumb">
                    {clip.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={clip.src} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <video src={`${clip.src}#t=${Math.max(0.1, clip.start)}`} muted playsInline disableRemotePlayback preload="metadata" />
                    )}
                    <i>{clip.kind === "image" ? "IMG" : "VID"}</i>
                  </span>
                  <span className="mte-pool-name" title={clip.name}>
                    {clip.name}
                  </span>
                  <span className="mte-pool-time">{clock(clipSeconds(clip))}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="rt-faint">
            {clips.length ? "Nothing matches that search." : "The pool is empty: bring a clip from the studio, from this phone, or take the frame under the playhead."}
          </p>
        )}

        <div className="mte-pool-actions">
          <button type="button" className="rt-btn rt-btn--primary" onClick={onPick}>
            + From my studio
          </button>
          <button type="button" className="rt-btn" disabled={reading} onClick={() => fileRef.current?.click()}>
            {reading ? "Reading…" : "+ From this phone"}
          </button>
          <button type="button" className="rt-btn mt-grab" disabled={!clips.length} onClick={onGrab} title="Take the picture under the playhead as a new clip">
            + Frame at the playhead
          </button>
          <a className="rt-btn rt-btn--ghost mt-grab" href="#motion">
            Animation ↓
          </a>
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

        {clips.length ? (
          <div className="mm-all">
            <span className="mm-all-label">Move every clip</span>
            <MoveChips
              compact
              mixed={!clips.every((clip) => (clip.move ?? "none") === (clips[0]?.move ?? "none"))}
              value={clips[0]?.move ?? "none"}
              onPick={(move) => setClips((current) => current.map((clip) => ({ ...clip, move })))}
            />
          </div>
        ) : null}
        {total > MAX_SECONDS ? <p className="rt-error">That is over {MAX_SECONDS / 60} minutes — shorten it, or the phone may run out of memory.</p> : null}
      </div>
    </section>
  );
}

/* ─────────────── l'inspecteur : le projet, tel quel ─────────────── */

/** Ce que le fichier qui sort contiendra vraiment : la taille vient de `frameSize` (la même fonction
 *  que le rendu), la cadence de `FPS` dans le moteur, l'audio de la chaîne FFmpeg (16 kHz mono). */
function ProjectInfo({ clips, track, settings, total }: { clips: Clip[]; track: Track | null; settings: Settings; total: number }) {
  const size = frameSize(settings.ratio, settings.quality);
  const rows: [string, string][] = [
    ["Name", "Untitled montage"],
    ["Resolution", `${size.width} × ${size.height}`],
    ["Frame rate", `${FPS} fps`],
    ["Colour space", "sRGB (the browser)"],
    ["Duration", clock(total)],
    ["Clips", String(clips.length)],
    ["Sound", track ? track.name : "the clips' own sound"],
    ["Audio in the MP4", "16 kHz mono"],
  ];
  return (
    <div className="mte-project">
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd title={value}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="rt-faint mte-hint">
        These are the renderer&apos;s own numbers — the frame size, the {FPS} fps and the 16 kHz mono come from the same code that writes the
        MP4, so the file matches this page.
      </p>
    </div>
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
    <motion.div
      layout
      className="mt-clip mte-insp-clip"
      variants={staggerChild}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -18, marginBottom: 0 }}
      transition={spring}
    >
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
            {clip.kind === "image" ? "picture" : "video"} · <CountUp value={length} /> s
            {clip.move && clip.move !== "none" ? <em className="mm-tag">{MOVES.find((move) => move.id === clip.move)?.name}</em> : null}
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
      <MoveRow clip={clip} onChange={onChange} />
    </motion.div>
  );
}

/* ─────────────── the camera move ─────────────── */

/** The six moves as one row of chips. The same row is used on a clip and over
 *  the whole timeline, so learning it once is enough. */
function MoveChips({
  value,
  onPick,
  compact,
  mixed,
}: {
  value: Move;
  onPick: (move: Move) => void;
  compact?: boolean;
  /** the clips do not all share one move: show none as chosen */
  mixed?: boolean;
}) {
  return (
    <div className={`mm-chips${compact ? " mm-chips--compact" : ""}`} role="group" aria-label="Camera move">
      {MOVES.map((move) => {
        const on = !mixed && (value ?? "none") === move.id;
        return (
          <motion.button
            key={move.id}
            type="button"
            className={`mm-chip${on ? " is-on" : ""}${move.id === "none" ? " mm-chip--none" : ""}`}
            aria-pressed={on}
            title={move.hint}
            onClick={() => onPick(move.id)}
            whileTap={{ scale: 0.95 }}
            transition={spring}
          >
            <MoveGlyph id={move.id} on={on} />
            <span>{move.name}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

/** A tiny drawing per move: the arrow goes where the picture goes. */
function MoveGlyph({ id, on }: { id: Move; on: boolean }) {
  const d =
    id === "in"
      ? "M11 4v10M11 4l3 3M11 4L8 7M4 11h14"
      : id === "out"
        ? "M11 13V3M11 13l3-3M11 13l-3-3M4 11h14"
        : id === "left"
          ? "M14 4H4M4 4l3 3M4 4l3-3M4 11h14"
          : id === "right"
            ? "M4 4h10M14 4l-3 3M14 4l-3-3M4 11h14"
            : id === "push"
              ? "M11 3v12M11 15l3-3M11 15l-3-3M4 7h3M4 9h3M4 11h3"
              : "M4 4h10v10H4z";
  return (
    <motion.svg
      viewBox="0 0 18 18"
      width="14"
      height="14"
      aria-hidden="true"
      animate={on ? { scale: [1, 1.12, 1] } : { scale: 1 }}
      transition={on ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" } : spring}
    >
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </motion.svg>
  );
}

function MoveRow({ clip, onChange }: { clip: Clip; onChange: (next: Partial<Clip>) => void }) {
  return (
    <div className="mm-move-row">
      <span className="mm-move-label">Move</span>
      <MoveChips value={clip.move ?? "none"} onPick={(move) => onChange({ move })} />
    </div>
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
    <motion.div
      className="mt-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Pick from the studio"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
    >
      <motion.div
        className="mt-modal-box"
        onClick={(event) => event.stopPropagation()}
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={spring}
      >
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
      </motion.div>
    </motion.div>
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
  const [say, setSay] = useState("");
  const [making, setMaking] = useState(false);
  const [problem, setProblem] = useState("");
  const choose = async (file: File) => {
    const src = URL.createObjectURL(file);
    setTrack({ name: file.name, file, src, length: await mediaLength(src, "audio") });
  };

  /* ── la voix, sans quitter le montage ──────────────────────────────────────────────────────────
   * On écrit ce que la voix doit dire, on appuie, la piste arrive sur A1. C'est la même route que
   * la page Voice (`/api/voice/speak`, moteur Gemini, voix choisie d'après le texte), donc le même
   * prix et la même langue — mais le texte ne fait plus l'aller-retour par une autre page.
   * Si le compte n'a pas de quoi payer la synthèse, la route répond son prix et on l'affiche tel
   * quel : aucun chiffre n'est inventé ici. */
  const makeVoice = async () => {
    const text = say.trim();
    if (text.length < 3) {
      setProblem("Write what the voice should say first.");
      return;
    }
    setMaking(true);
    setProblem("");
    try {
      const response = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      let blob: Blob;
      if (response.headers.get("content-type")?.includes("application/json")) {
        /* la route répond un lien quand l'audio dépasse ce qu'une réponse peut porter */
        const json = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!response.ok || !json.url) throw new Error(json.error || `Failed (${response.status})`);
        const file = await fetch(json.url);
        if (!file.ok) throw new Error(`The audio could not be loaded (${file.status})`);
        blob = await file.blob();
      } else {
        if (!response.ok) throw new Error(`Failed (${response.status})`);
        blob = await response.blob();
      }
      const src = URL.createObjectURL(blob);
      setTrack({ name: "Voice-over.wav", file: blob, src, length: await mediaLength(src, "audio") });
      setSay("");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    } finally {
      setMaking(false);
    }
  };
  return (
    <Reveal as="section" className="rt-section">
      <div className="rt-section-head">
        <div>
          <h2>2 · Sound</h2>
          <p>Keep the clips&apos; own sound, and add a voice-over or music under the whole video. A voice you make on the Voice page arrives here by itself, on A1.</p>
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
        {/* écrire la voix ici, sans passer par une autre page */}
        <div className="mt-voice">
          <label className="vc-field">
            <span>Say it here</span>
            <textarea
              className="rt-input"
              rows={2}
              value={say}
              placeholder="The text the voice reads. Any language — Darija is read in Arabic."
              onChange={(event) => setSay(event.target.value)}
            />
          </label>
          <div className="vc-input-row">
            <button type="button" className="rt-btn rt-btn--sm rt-btn--primary" disabled={making || say.trim().length < 3} onClick={() => void makeVoice()}>
              {making ? "Making the voice…" : "Make the voice-over"}
            </button>
            <Link href="/voice" className="rt-btn rt-btn--sm rt-btn--ghost">
              Full voice studio →
            </Link>
          </div>
          {problem ? <p className="rt-error">⚠ {problem}</p> : null}
        </div>
      </div>
    </Reveal>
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
    <Reveal as="section" className="rt-section">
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
    </Reveal>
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
    <Reveal as="section" className="rt-section">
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

        {/* L'aperçu n'est plus ici : il est au centre de l'atelier, au-dessus de la timeline. Deux
            lecteurs sur la même page, c'était deux états de lecture et un son en double. */}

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
              <motion.i
                initial={{ width: 0 }}
                animate={{ width: `${Math.round(status.fraction * 100)}%` }}
                transition={{ type: "spring", stiffness: 120, damping: 24 }}
              />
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
    </Reveal>
  );
}

/* ── la timeline ────────────────────────────────────────────────────────────────────────────────
 *
 * Une capture d'un montage se reconnaît à trois choses : une règle graduée, des blocs de clips dont
 * la largeur est le temps, et une tête de lecture qui traverse tout. C'est ce dessin-là, et il est
 * **vrai** : la largeur d'un bloc est `clipSeconds(clip) / total`, la tête est la position réelle de
 * l'aperçu, et cliquer n'importe où déplace la lecture au bon endroit — pas un décor qui bouge.
 *
 * Trois pistes, comme dans un montage simple : V1 les clips, A1 le son (voix ou musique), T1 le texte
 * et les sous-titres. Une piste vide le dit au lieu de disparaître : on voit ce qu'on n'a pas encore.
 */

/* ── la forme d'onde de A1 ───────────────────────────────────────────────────────────────────────
 * Les peaks sont lus dans les octets du fichier audio, une fois, puis dessinés. Ce n'est pas un
 * dessin décoratif : c'est le niveau réel de la voix ou de la musique qu'on vient de poser, pour voir
 * d'un coup d'œil où elle respire et où elle sature. */
function Waveform({ src }: { src: string }) {
  const [peaks, setPeaks] = useState<number[]>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const bytes = await fetch(src).then((response) => response.arrayBuffer());
        const Audio = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Audio) return;
        const context = new Audio();
        const buffer = await context.decodeAudioData(bytes);
        const channel = buffer.getChannelData(0);
        const columns = 140;
        const step = Math.max(1, Math.floor(channel.length / columns));
        const list: number[] = [];
        for (let column = 0; column < columns; column += 1) {
          let peak = 0;
          for (let at = column * step; at < Math.min(channel.length, (column + 1) * step); at += 6) {
            peak = Math.max(peak, Math.abs(channel[at] ?? 0));
          }
          list.push(peak);
        }
        void context.close();
        if (!cancelled) setPeaks(list);
      } catch {
        /* un format que ce navigateur ne décode pas : la piste reste sans dessin, elle joue quand même */
        if (!cancelled) setPeaks([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!peaks.length) return null;
  return (
    <svg className="mte-wave" viewBox={`0 0 ${peaks.length} 20`} preserveAspectRatio="none" aria-hidden focusable="false">
      {peaks.map((peak, index) => (
        <rect key={index} x={index + 0.12} y={10 - Math.max(0.4, peak) * 9.5} width={0.76} height={Math.max(0.8, peak * 19)} />
      ))}
    </svg>
  );
}

function Timeline({
  clips,
  track,
  cues,
  settings,
  pos,
  onSeek,
  onSelect,
  selectedId,
  onRazor,
}: {
  clips: Clip[];
  track: Track | null;
  cues: Cue[];
  settings: Settings;
  pos: number;
  onSeek: (time: number) => void;
  onSelect: (id: string) => void;
  selectedId: string | null;
  onRazor: () => void;
}) {
  const total = Math.max(0.1, totalSeconds(clips));

  /* les graduations : une toutes les 1, 2, 5 ou 10 secondes selon la durée, pour que la règle reste
     lisible sur un téléphone comme sur un écran large */
  const step = total <= 15 ? 1 : total <= 45 ? 5 : total <= 120 ? 10 : 30;
  const ticks = useMemo(() => {
    const list: number[] = [];
    for (let t = 0; t <= total + 1e-6; t += step) list.push(t);
    return list;
  }, [total, step]);

  const pct = (time: number) => `${Math.min(100, Math.max(0, (time / total) * 100))}%`;

  /* où commence chaque clip, pour placer les blocs */
  let at = 0;
  const blocks = clips.map((clip) => {
    const length = clipSeconds(clip);
    const block = { clip, start: at, length };
    at += length;
    return block;
  });
  const atOfCue = (time: number) => Math.min(100, Math.max(0, (time / total) * 100));

  return (
    <div className="mte-tl" aria-label="Timeline">
      {/* la barre d'outils de la timeline : le rasoir coupe le plan sous la tête de lecture */}
      <div className="mte-tl-bar">
        <span className="mte-tl-title">Timeline</span>
        <span className="mte-tl-sep">·</span>
        <span className="mte-tl-stat">
          {clips.length} clip{clips.length === 1 ? "" : "s"} · {track ? "A1 loaded" : "A1 empty"} · {cues.length} subtitle{cues.length === 1 ? "" : "s"}
        </span>
        <span className="mte-grow" />
        <button type="button" className="mte-tl-tool" onClick={onRazor} title="Cut the clip under the playhead in two">
          ✂ Split
        </button>
      </div>
      {/* la règle : cliquer dessus déplace la lecture */}
      <div className="mte-tl-ruler">
        <span className="mte-tl-gutter" />
        <div className="mte-tl-ticks">
          {ticks.map((tick) => (
            <button
              type="button"
              key={tick}
              className="mte-tl-tick"
              style={{ left: pct(tick) }}
              onClick={() => onSeek(tick)}
              aria-label={`Se placer à ${clock(tick)}`}
            >
              <i />
              <b>{clock(tick)}</b>
            </button>
          ))}
        </div>
      </div>

      {/* V1 — les clips */}
      <div className="mte-tl-row">
        <span className="mte-tl-gutter" title="Clips">
          V1
        </span>
        <div className="mte-tl-track">
          {blocks.length ? (
            blocks.map(({ clip, start, length }) => (
              <button
                type="button"
                key={clip.id}
                className={`mte-tl-block mte-tl-block--${clip.kind}${selectedId === clip.id ? " is-on" : ""}`}
                style={{ left: pct(start), width: `calc(${(length / total) * 100}% - 2px)` }}
                onClick={() => {
                  onSelect(clip.id);
                  onSeek(start + 0.02);
                }}
                title={`${clip.name} · ${clock(length)}`}
              >
                <span className="mte-tl-block-name">{clip.name || (clip.kind === "image" ? "picture" : "clip")}</span>
                <span className="mte-tl-block-time">{clock(length)}</span>
                {clip.text ? <span className="mte-tl-block-flag">T</span> : null}
              </button>
            ))
          ) : (
            <span className="mte-tl-empty">no clip yet — add one on the left</span>
          )}
        </div>
      </div>

      {/* A1 — le son */}
      <div className="mte-tl-row">
        <span className="mte-tl-gutter" title="Sound">
          A1
        </span>
        <div className="mte-tl-track">
          {track ? (
            <button
              type="button"
              className="mte-tl-block mte-tl-block--audio"
              style={{ left: "0%", width: pct(Math.min(track.length || total, total)) }}
              onClick={() => onSeek(0)}
              title={`${track.name} · ${clock(track.length || 0)}`}
            >
              <Waveform src={track.src} />
              <span className="mte-tl-block-name">{track.name}</span>
              <span className="mte-tl-block-time">{clock(track.length || 0)}</span>
            </button>
          ) : (
            <span className="mte-tl-empty">
              {settings.keepClipSound ? "the clips' own sound only" : "silent — add a voice-over in Sound"}
            </span>
          )}
        </div>
      </div>

      {/* T1 — texte et sous-titres */}
      <div className="mte-tl-row">
        <span className="mte-tl-gutter" title="Text and subtitles">
          T1
        </span>
        <div className="mte-tl-track">
          {blocks.some((block) => block.clip.text) ? (
            blocks
              .filter((block) => block.clip.text)
              .map(({ clip, start, length }) => (
                <button
                  type="button"
                  key={`t-${clip.id}`}
                  className="mte-tl-block mte-tl-block--text"
                  style={{ left: pct(start), width: `calc(${(length / total) * 100}% - 2px)` }}
                  onClick={() => onSeek(start + 0.02)}
                  title={clip.text}
                >
                  <span className="mte-tl-block-name">{clip.text}</span>
                </button>
              ))
          ) : null}
          {cues.map((cue, index) => (
            <button
              type="button"
              key={`c-${index}`}
              className="mte-tl-block mte-tl-block--sub"
              style={{ left: `${atOfCue(cue.start)}%`, width: `calc(${Math.max(0.6, atOfCue(cue.end) - atOfCue(cue.start))}% - 2px)` }}
              onClick={() => onSeek(cue.start + 0.02)}
              title={cue.text}
            >
              <span className="mte-tl-block-name">{cue.text}</span>
            </button>
          ))}
          {!cues.length && !blocks.some((block) => block.clip.text) ? (
            <span className="mte-tl-empty">no words yet — type a title on a clip, or write subtitles</span>
          ) : null}
        </div>
      </div>

      {/* la tête de lecture, au-dessus de tout */}
      <span className="mte-tl-head" style={{ left: `calc(var(--mte-gutter, 44px) + (100% - var(--mte-gutter, 44px)) * ${pos / total})` }} aria-hidden>
        <i />
      </span>
    </div>
  );
}

type Segment = { clip: Clip; t0: number; t1: number };

/* L'aperçu est le seul endroit qui sait jouer la timeline (segments, coupes, son, sous-titres).
 * La timeline en dessous a besoin de deux choses de lui : savoir où en est la tête de lecture, et
 * pouvoir la déplacer quand on clique sur la règle. On les passe par une ref mutable plutôt que par
 * un état : la tête de lecture bouge 60 fois par seconde, et faire remonter ça dans le parent
 * re-rendrait tout l'atelier à chaque image. */
export type PreviewApi = { seek: (time: number) => void; toggle: () => void };

function Preview({
  clips,
  track,
  cues,
  settings,
  onTime,
  onPlaying,
  apiRef,
}: {
  clips: Clip[];
  track: Track | null;
  cues: Cue[];
  settings: Settings;
  onTime?: (time: number) => void;
  onPlaying?: (playing: boolean) => void;
  apiRef?: { current: PreviewApi | null };
}) {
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

  /* la tête de lecture, remontée au parent (throttlée : 1 fois par 100 ms suffit largement pour
     dessiner un trait, et ça évite 60 rendus par seconde de tout l'atelier) */
  const lastSent = useRef(-1);
  useEffect(() => {
    if (Math.abs(pos - lastSent.current) < 0.1 && pos !== 0 && pos !== total) return;
    lastSent.current = pos;
    onTime?.(pos);
  }, [pos, total, onTime]);

  const toggle = () => {
    if (playing) return stop();
    const from = pos >= total - 0.05 ? 0 : pos;
    setPos(from);
    setPlaying(true);
    void show(from, true);
  };

  /* ce que la page a le droit de demander à l'aperçu : se placer, et jouer ou s'arrêter. Les
     transports sous l'écran et la timeline passent tous par ici — une seule porte, donc un seul
     comportement, et la tête de lecture reste la même pour tout le monde. */
  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = {
      seek: (time: number) => {
        stop();
        const clamped = Math.max(0, Math.min(time, Math.max(0, total - 0.05)));
        setPos(clamped);
        void show(clamped, false);
      },
      toggle,
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, show, stop, total, toggle]);

  /* l'état de lecture remonte : le bouton du milieu affiche ▶ ou ⏸ selon ce qui se passe vraiment */
  useEffect(() => {
    onPlaying?.(playing);
  }, [onPlaying, playing]);

  /* The camera move, played for real: the same two numbers the FFmpeg chain
     uses (moveScale / moveShift) drive a transform on the picture, and the
     progress comes from the playhead — so scrubbing the timeline scrubs the
     move, and what you see here is what the MP4 does. */
  const segStart = current?.t0 ?? 0;
  const segLength = current ? clipSeconds(current.clip) : 1;
  const progress = useMotionValue(0);
  useEffect(() => {
    const value = segLength > 0 ? (pos - segStart) / segLength : 0;
    progress.set(Math.min(1, Math.max(0, value)));
  }, [pos, segStart, segLength, progress]);

  const move = current?.clip.move ?? "none";
  const camera = useTransform(progress, (p) => {
    const [from, to] = moveScale(move);
    const shift = moveShift(move);
    const scale = from + (to - from) * p;
    const fx = shift.x[0] + (shift.x[1] - shift.x[0]) * p;
    const fy = shift.y[0] + (shift.y[1] - shift.y[0]) * p;
    /* the window travels inside the room the scale leaves; translate is applied
       after the scale, so it comes back divided by it */
    const dx = (-((fx - 0.5) * (1 - 1 / scale) * 100)) / scale;
    const dy = (-((fy - 0.5) * (1 - 1 / scale) * 100)) / scale;
    return `scale(${scale}) translate(${dx}%, ${dy}%)`;
  });

  const cue = cues.find((entry) => pos >= entry.start && pos < entry.end);
  const fit = settings.fit === "fill" ? "cover" : "contain";
  const aspect = settings.ratio === "9:16" ? "9 / 16" : settings.ratio === "16:9" ? "16 / 9" : "1 / 1";

  return (
    <div className="mt-preview">
      <div className="mt-stage" style={{ aspectRatio: aspect }} data-ratio={settings.ratio}>
        <motion.div className="mm-cam" style={{ transform: camera }}>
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
        </motion.div>
        <AnimatePresence>
          {move !== "none" ? (
            <motion.span
              key={`${current?.clip.id}-${move}`}
              className="mm-cam-badge"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={spring}
            >
              {MOVES.find((entry) => entry.id === move)?.name}
            </motion.span>
          ) : null}
        </AnimatePresence>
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
