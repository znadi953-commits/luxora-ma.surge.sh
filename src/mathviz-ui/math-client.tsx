"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { downloadBlob } from "@/voice-ui/audio";
import { AnimatePresence, motion, Reveal, spring } from "@/motion-ui/motion-kit";

import { drawScene } from "@/mathviz/draw";
import { encodeScene, frameCanvas } from "@/mathviz/encode";
import { SCENES, frameOf, sceneById, type Scene } from "@/mathviz/scene";

import "./math.css";

/* /math — math videos without Manim's weight.
 *
 * manimgx (academa-labs) does this properly: Manim CE's API on a Rust GPU core, in Pyodide, through
 * WebGPU. We measured the trade before borrowing the idea: a 30 MB interpreter, a WebGPU adapter the
 * average phone does not expose, and a first paint of tens of seconds. The page below renders the
 * same kind of scene — a function of time, drawn frame by frame — with no download, on any phone, and
 * exports a real H.264 MP4 through the FFmpeg engine the studio already ships.
 */

const SIZES: { id: string; name: string; width: number; height: number }[] = [
  { id: "16:9", name: "16:9 · 1280×720", width: 1280, height: 720 },
  { id: "9:16", name: "9:16 · 720×1280", width: 720, height: 1280 },
  { id: "1:1", name: "1:1 · 900×900", width: 900, height: 900 },
];

export function MathClient() {
  const [sceneId, setSceneId] = useState(SCENES[0]!.id);
  const [knob, setKnob] = useState(SCENES[0]!.control?.at ?? 1);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [size, setSize] = useState(SIZES[0]!.id);
  const [seconds, setSeconds] = useState(6);
  const [exporting, setExporting] = useState<{ fraction: number; phase: string } | null>(null);
  const [result, setResult] = useState<{ url: string; size: number; frames: number; ms: number } | null>(null);
  const [error, setError] = useState("");

  const scene = useMemo(() => sceneById(sceneId), [sceneId]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const raf = useRef(0);
  const started = useRef(0);

  const paint = useCallback(
    (at: number) => {
      const element = canvas.current;
      if (!element) return;
      const context = element.getContext("2d");
      if (!context) return;
      drawScene(context, scene.draw(at % scene.seconds, frameOf(element.width, element.height), knob), element.width, element.height);
    },
    [knob, scene],
  );

  /* the play loop: one requestAnimationFrame, the scene's own clock */
  useEffect(() => {
    if (!playing) return;
    started.current = performance.now() - time * 1000;
    const tick = () => {
      const at = ((performance.now() - started.current) / 1000) % scene.seconds;
      setTime(at);
      paint(at);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // `time` is deliberately not a dependency: the loop owns it while playing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, paint, scene.seconds]);

  useEffect(() => {
    if (!playing) paint(time);
  }, [paint, playing, time]);

  /* the canvas is as many pixels as it is CSS-pixels times the device's ratio, so the drawing is
     sharp on a phone and a thumbnail both — and 16:9 stays 16:9, never squashed to fill a box */
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const fit = () => {
      const rect = element.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.round(rect.width * ratio);
      const height = Math.round(rect.height * ratio);
      if (!width || !height) return;
      if (element.width === width && element.height === height) return;
      element.width = width;
      element.height = height;
      paint(time);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paint]);

  const pick = (next: Scene) => {
    setSceneId(next.id);
    setKnob(next.control?.at ?? 1);
    setTime(0);
    setResult(null);
    setError("");
    setPlaying(true);
  };

  const exportVideo = useCallback(async () => {
    const chosen = SIZES.find((entry) => entry.id === size) ?? SIZES[0]!;
    setError("");
    setResult(null);
    setExporting({ fraction: 0, phase: "engine" });
    try {
      const made = await encodeScene({
        sceneId,
        seconds,
        fps: 30,
        width: chosen.width,
        height: chosen.height,
        knob,
        onProgress: (fraction, phase) => setExporting({ fraction, phase }),
      });
      setResult({ url: URL.createObjectURL(made.blob), size: made.blob.size, frames: made.frames, ms: made.ms });
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : String(caught);
      setError(/terminate|abort/i.test(text) ? "Export arrêté." : text);
    } finally {
      setExporting(null);
    }
  }, [knob, seconds, sceneId, size]);

  /* a still of the current frame, for a slide or a thumbnail */
  const still = () => {
    const chosen = SIZES.find((entry) => entry.id === size) ?? SIZES[0]!;
    const canvasFrame = frameCanvas(scene, time, chosen.width, chosen.height, knob);
    canvasFrame.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${sceneId}-${time.toFixed(2)}s.png`);
    }, "image/png");
  };

  return (
    <main className="mth-page">
      <Reveal className="mth-hero">
        <p className="mth-eyebrow">des maths en vidéo · maths, on video</p>
        <h1>Une scène est une fonction du temps.</h1>
        <p className="mth-lead">
          Cinq scènes de vraies mathématiques — une série de Fourier, une tangente qui glisse, un cube qui tourne, une
          superellipse, des sommes de Riemann — dessinées image par image dans ce navigateur, sans rien télécharger, et
          exportées en MP4 H.264 par le moteur FFmpeg du studio.{" "}
          <b>L'idée vient de manimgx</b> ; l'implémentation est ici, en clair, dans <code>src/mathviz/</code>.
        </p>
      </Reveal>

      <div className="mth-layout">
        <section className="mth-stage-card" aria-label="la scène">
          <canvas ref={canvas} className="mth-canvas" width={1280} height={720} />
          <div className="mth-bar">
            <button type="button" className="mth-play" onClick={() => setPlaying((current) => !current)} aria-label={playing ? "Pause" : "Play"}>
              {playing ? "❚❚" : "▶"}
            </button>
            <input
              className="mth-scrub"
              type="range"
              min={0}
              max={scene.seconds}
              step={0.01}
              value={time}
              aria-label="Position"
              onChange={(event) => {
                setPlaying(false);
                const at = Number(event.target.value);
                setTime(at);
                paint(at);
              }}
            />
            <span className="mth-clock">
              {time.toFixed(2)} / {scene.seconds.toFixed(0)} s
            </span>
          </div>
          <p className="mth-scene-line">{scene.line}</p>
        </section>

        <aside className="mth-controls" aria-label="réglages">
          <div className="mth-group">
            <span className="mth-label">La scène</span>
            <div className="mth-scenes">
              {SCENES.map((entry) => (
                <motion.button
                  key={entry.id}
                  type="button"
                  className={`mth-scene${entry.id === sceneId ? " is-on" : ""}`}
                  aria-pressed={entry.id === sceneId}
                  onClick={() => pick(entry)}
                  whileTap={{ scale: 0.98 }}
                  transition={spring}
                >
                  <b>{entry.name}</b>
                  <span>{entry.like}</span>
                </motion.button>
              ))}
            </div>
          </div>

          {scene.control ? (
            <label className="mth-field">
              <span className="mth-label">
                {scene.control.label} · <b>{knob.toFixed(scene.control.step < 1 ? 1 : 0)}</b>
                {scene.control.unit ?? ""}
              </span>
              <input
                type="range"
                min={scene.control.min}
                max={scene.control.max}
                step={scene.control.step}
                value={knob}
                onChange={(event) => {
                  setKnob(Number(event.target.value));
                  setResult(null);
                }}
              />
            </label>
          ) : null}

          <label className="mth-field">
            <span className="mth-label">Durée de l'export</span>
            <div className="mth-seg">
              {[4, 6, 8, 12].map((value) => (
                <button key={value} type="button" aria-pressed={seconds === value} onClick={() => setSeconds(value)}>
                  {value} s
                </button>
              ))}
            </div>
          </label>

          <label className="mth-field">
            <span className="mth-label">Format</span>
            <div className="mth-seg mth-seg--wide">
              {SIZES.map((entry) => (
                <button key={entry.id} type="button" aria-pressed={size === entry.id} onClick={() => setSize(entry.id)}>
                  {entry.id}
                </button>
              ))}
            </div>
          </label>

          <div className="mth-actions">
            <button type="button" className="mth-btn mth-btn--primary" disabled={Boolean(exporting)} onClick={() => void exportVideo()}>
              {exporting ? "Encodage…" : `Exporter MP4 · ${seconds} s`}
            </button>
            <button type="button" className="mth-btn" onClick={still}>
              Image PNG
            </button>
          </div>

          <AnimatePresence>
            {exporting ? (
              <motion.div className="mth-progress" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="mth-meter">
                  <motion.i animate={{ width: `${Math.round(exporting.fraction * 100)}%` }} transition={{ type: "spring", stiffness: 90, damping: 22 }} />
                </div>
                <span>
                  {exporting.phase === "engine"
                    ? "Chargement du moteur (32 Mo, la première fois)…"
                    : exporting.phase === "files"
                      ? `Dessin des images… ${Math.round(exporting.fraction * 100)} %`
                      : `Encodage… ${Math.round(exporting.fraction * 100)} %`}
                </span>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {error ? <p className="mth-error">{error}</p> : null}

          {result ? (
            <div className="mth-result">
              <video src={result.url} controls playsInline loop />
              <div className="mth-result-row">
                <button type="button" className="mth-btn mth-btn--primary" onClick={() => fetch(result.url).then((r) => r.blob()).then((blob) => downloadBlob(blob, `math-${sceneId}.mp4`))}>
                  Télécharger
                </button>
                <span>
                  {result.frames} images · {(result.size / 1_048_576).toFixed(1)} Mo · fait en {Math.round(result.ms / 1000)} s
                </span>
              </div>
            </div>
          ) : null}

          <p className="mth-note">
            Le MP4 est encodé par FFmpeg en WebAssembly, dans cet onglet. Rien n'est envoyé. Un export de 6 s en 720p
            prend une vingtaine de secondes la première fois (le moteur se télécharge), quatre ensuite.
          </p>
        </aside>
      </div>

      <Reveal as="section" className="mth-honest">
        <h2>Ce que cette page n'est pas</h2>
        <ul>
          <li>
            <b>Ce n'est pas Manim.</b> Pas de LaTeX, pas de <code>MathTex</code>, pas de graphes 3D à millions de
            points. Cinq scènes, écrites ici, avec les formules en Unicode. Pour un cours complet, l'outil à installer
            est <a href="https://github.com/academa-labs/manimgx" target="_blank" rel="noreferrer noopener">manimgx</a>{" "}
            (Manim CE sur un noyau Rust), ou Manim CE lui-même.
          </li>
          <li>
            <b>Pourquoi pas manimgx ici :</b> son mode navigateur passe par Pyodide et WebGPU — un interpréteur de
            30 Mo, un adaptateur que beaucoup de téléphones n'exposent pas, et un premier rendu de plusieurs dizaines de
            secondes. Une page qui ne tourne pas devant le visiteur n'est pas un outil ; celle-ci tourne partout en une
            seconde.
          </li>
          <li>
            <b>Ce qui est vrai :</b> les cinq scènes sont calculées, pas filmées — la série de Fourier somme vraiment ses
            termes, la tangente lit vraiment sa pente, le cube est vraiment projeté, et l'MP4 sort vraiment du moteur
            FFmpeg du studio (même <code>encodeFrames</code> que /montage et /motion).
          </li>
        </ul>
      </Reveal>

      <Reveal as="section" className="mth-door">
        <p>
          Vous avez besoin de vidéos pour un cours, une chaîne, une formation — et pas seulement de cinq scènes ?
        </p>
        <a className="mth-btn mth-btn--primary" href="/services#video">
          Demander le pack vidéo
        </a>
      </Reveal>
    </main>
  );
}
