"use client";

import { useCallback, useRef, useState } from "react";

import { analyse, tooBig } from "@/forensics/analyse";
import { BAND_LABEL, type Analysis, type Signal } from "@/forensics/types";
import { AnimatePresence, motion, Reveal, spring, staggerChild, Stagger } from "@/motion-ui/motion-kit";

import "./verify.css";

/* /verify — « had l-wjeh w had s-sawt, wach hwa hadak? »
 *
 * A stranger hands us a video of a man saying something and a voice note of the same man. The page
 * measures what a face-swap and a cloned voice leave behind — and does it entirely in the browser, so
 * nobody has to upload the thing they are afraid of.
 *
 * Every number is shown with the line that explains it, and every signal carries its own false
 * positive. That is the whole design: a detector that shouts "FAKE" on a WhatsApp forward is worse
 * than no detector at all.
 */

const ACCEPT = "image/*,video/*,audio/*";

type Stage = "idle" | "reading" | "done" | "error";

export function VerifyClient() {
  const [stage, setStage] = useState<Stage>("idle");
  const [report, setReport] = useState<Analysis | null>(null);
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const run = useCallback(async (file: File | null | undefined) => {
    if (!file) return;
    const refuse = tooBig(file);
    if (refuse) {
      setProblem(refuse);
      setStage("error");
      return;
    }
    setName(file.name);
    setProblem("");
    setReport(null);
    setStage("reading");
    try {
      const analysis = await analyse(file);
      setReport(analysis);
      setStage("done");
    } catch (error) {
      setProblem(
        error instanceof Error
          ? `${error.message} — si le format est exotique, convertissez-le en MP4, MP3, JPEG ou PNG et réessayez.`
          : "Ce fichier n'a pas pu être lu.",
      );
      setStage("error");
    }
  }, []);

  const sample = async (path: string, label: string) => {
    setStage("reading");
    setName(label);
    try {
      const response = await fetch(path);
      const blob = await response.blob();
      await run(new File([blob], label, { type: blob.type }));
    } catch {
      setProblem("L'exemple n'a pas pu être chargé.");
      setStage("error");
    }
  };

  return (
    <main className="vf-page">
      <Reveal className="vf-hero">
        <p className="vf-eyebrow">ce visage, cette voix · this face, this voice</p>
        <h1>Ce visage est-il le sien&nbsp;? Cette voix est-elle la sienne&nbsp;?</h1>
        <p className="vf-lead">
          Déposez une photo, une vidéo ou un message vocal. Le navigateur mesure ce qu'un visage recollé et une voix
          clonée laissent derrière eux — la recompression locale, le grain, la fréquence où le spectre s'arrête, la
          netteté harmonique, les micro-variations de la hauteur, les silences — et rend un rapport chiffré, ligne par
          ligne. <b>Le fichier ne sort pas de cette page.</b>
        </p>
      </Reveal>

      <section
        className={`vf-drop${over ? " is-over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void run(event.dataTransfer.files?.[0]);
        }}
        aria-label="Déposer un fichier"
      >
        <div className="vf-drop-in">
          <svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">
            <path
              d="M24 32V10m0 0-8 8m8-8 8 8M8 30v6a4 4 0 0 0 4 4h24a4 4 0 0 0 4-4v-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <b>Déposez le fichier ici</b>
          <span>photo · vidéo · voix — jusqu'à 220 Mo, rien n'est envoyé</span>
          <div className="vf-drop-actions">
            <button type="button" className="vf-btn vf-btn--primary" onClick={() => input.current?.click()}>
              Choisir un fichier
            </button>
            <button type="button" className="vf-btn" onClick={() => void sample("/samples/frame-cat.png", "frame-cat.png")}>
              Essayer une photo
            </button>
            <button
              type="button"
              className="vf-btn"
              onClick={() => void sample("/samples/clip-index-first.mp4", "clip-index-first.mp4")}
            >
              Essayer une vidéo
            </button>
          </div>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            hidden
            onChange={(event) => {
              void run(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
      </section>

      <AnimatePresence mode="wait">
        {stage === "reading" ? (
          <motion.div
            key="reading"
            className="vf-loading"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={spring}
          >
            <span className="vf-spinner" aria-hidden="true" />
            <div>
              <b>Lecture de {name || "le fichier"}…</b>
              <span>Décodage, images, spectre — tout se passe ici. Rien ne part sur le réseau.</span>
            </div>
          </motion.div>
        ) : null}

        {stage === "error" ? (
          <motion.p key="error" className="vf-error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {problem}
          </motion.p>
        ) : null}

        {stage === "done" && report ? <Report key="report" report={report} /> : null}
      </AnimatePresence>

      <Reveal as="section" className="vf-honest">
        <h2>Ce qu'on a mesuré nous-mêmes, y compris ce qui rate</h2>
        <p className="vf-lead vf-lead--small">
          Six fichiers de référence passés dans cette page, pour savoir ce qu'elle vaut avant de vous la vendre :
        </p>
        <div className="vf-table-wrap">
          <table className="vf-table">
            <thead>
              <tr>
                <th>Fichier</th>
                <th>Ce que la page a dit</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Une voix de synthèse (export TTS, 24 kHz)</td>
                <td>
                  <b>63</b> · à vérifier — <span>0 % d'énergie au-dessus de 12 kHz, HNR 0,96, hauteur trop lisse</span>
                </td>
              </tr>
              <tr>
                <td>Une voix humaine (lecture LibriVox, 44,1 kHz)</td>
                <td>
                  <b>31</b> · des traces — <span>12 % de silences numériques : le fichier a été nettoyé au montage, et la page le dit au lieu de l'accuser</span>
                </td>
              </tr>
              <tr>
                <td>Une photo JPEG sortie d'un appareil</td>
                <td>
                  <b>3</b> · rien de levé
                </td>
              </tr>
              <tr>
                <td>La même photo écrasée en qualité 42</td>
                <td>
                  <b>12</b> · rien de levé — <span>la grille JPEG monte à 1,61 × : la page voit la recompression, pas un trucage</span>
                </td>
              </tr>
              <tr>
                <td>La même photo avec un visage collé puis fondu</td>
                <td>
                  <b>3</b> · <span>raté — ce détecteur ne l'a pas vu. Un collage fondu, recompressé ensuite, ne laisse pas de couture mesurable ici.</span>
                </td>
              </tr>
              <tr>
                <td>Une image née d'un générateur</td>
                <td>
                  <b>0</b> · <span>raté, et annoncé : cette page ne repère pas une image fabriquée de toutes pièces — elle repère les traces d'édition. Pour la voix, elle repère la synthèse.</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="vf-lead vf-lead--small">
          Conclusion, dite simplement : <b>la voix est le côté solide de cette page</b>, la photo en est le côté prudent.
        </p>
      </Reveal>

      <Reveal as="section" className="vf-honest">
        <h2>Ce que ce rapport ne dit pas</h2>
        <ul>
          <li>
            <b>Aucun modèle n'est chargé ici.</b> Ce sont des mesures déterministes : la recompression (ELA), le grain,
            la grille JPEG, le spectre, les silences, la hauteur. Un trucage propre — un visage recollé dans une vidéo
            ensuite recompressée par TikTok — peut passer sans lever une seule ligne.
          </li>
          <li>
            <b>Un faux positif n'est pas une accusation.</b> WhatsApp, Telegram, une capture d'écran, un micro de
            téléphone ou un débruiteur font monter plusieurs de ces mesures. Le rapport ne remplace ni l'original, ni
            une personne qui regarde.
          </li>
          <li>
            <b>D'où ça vient.</b> L'idée est adaptée de{" "}
            <a href="https://github.com/dessa-oss/DeepFake-Detection" target="_blank" rel="noreferrer noopener">
              dessa-oss/DeepFake-Detection
            </a>{" "}
            (2019, un ResNet18 entraîné sur FaceForensics++ et sur des vidéos YouTube). Sa leçon — un détecteur entraîné
            sur un jeu de données ne généralise pas — est la raison pour laquelle cette page mesure au lieu de deviner,
            et pourquoi elle ajoute la voix : une voix clonée n'a pas de visage.
          </li>
        </ul>
      </Reveal>
    </main>
  );
}

function Report({ report }: { report: Analysis }) {
  const { verdict } = report;
  const tone = verdict.band === "suspect" ? "hot" : verdict.band === "traces" ? "warm" : "calm";

  return (
    <motion.div className={`vf-report is-${tone}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
      <div className="vf-verdict">
        <div className="vf-gauge">
          <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="9" />
            <motion.circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke="currentColor"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 52}
              initial={{ strokeDashoffset: 2 * Math.PI * 52 }}
              animate={{ strokeDashoffset: 2 * Math.PI * 52 * (1 - verdict.score / 100) }}
              transition={{ type: "spring", stiffness: 60, damping: 18 }}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <b>{verdict.score}</b>
          <span>sur 100</span>
        </div>
        <div className="vf-verdict-text">
          <span className={`vf-band vf-band--${verdict.band}`}>{BAND_LABEL[verdict.band]}</span>
          <h2>{report.file.name}</h2>
          <p className="vf-meta">
            {report.kind === "image" ? "photo" : report.kind === "video" ? "vidéo" : "voix"} ·{" "}
            {(report.file.size / 1024).toFixed(0)} Ko · mesuré en {report.ms} ms · dans ce navigateur
          </p>
          <p className="vf-line">{verdict.line}</p>
        </div>
      </div>

      <Stagger className="vf-views" gap={0.06}>
        {report.views.map((view) => (
          <motion.figure key={view.id} className="vf-view" variants={staggerChild}>
            <figcaption>{view.title}</figcaption>
            {view.src ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={view.src} alt={view.title} />
            ) : null}
            {view.thumbs?.length ? (
              <div className="vf-strip">
                {view.thumbs.map((thumb, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={index} src={thumb} alt={`image ${index + 1}`} />
                ))}
              </div>
            ) : null}
            {view.frames?.length ? (
              <div className="vf-strip vf-strip--heat">
                {view.frames.map((frame) => (
                  <figure key={frame.at}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={frame.src} alt={`traces à ${frame.at} s`} />
                    <span>
                      {frame.at} s · <b>{frame.score}</b>
                    </span>
                  </figure>
                ))}
              </div>
            ) : null}
            <p className="vf-caption">{view.caption}</p>
          </motion.figure>
        ))}
      </Stagger>

      {report.notes.length ? (
        <ul className="vf-notes">
          {report.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}

      {report.groups.map((group) => (
        <section key={group.id} className="vf-group" aria-label={group.title}>
          <h3>
            {group.title} <span>{group.signals.length} mesures</span>
          </h3>
          <Stagger className="vf-signals" gap={0.05}>
            {group.signals.map((signal) => (
              <motion.div key={signal.id} variants={staggerChild} className="vf-signal">
                <div className="vf-signal-head">
                  <b>{signal.label}</b>
                  <span className="vf-value">{signal.value}</span>
                </div>
                <p className="vf-measures">{signal.measures}</p>
                <div className="vf-meter" aria-hidden="true">
                  <motion.i
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.round(signal.indicator * 100)}%` }}
                    transition={{ type: "spring", stiffness: 90, damping: 22 }}
                  />
                </div>
                <p className="vf-reading">{signal.reading}</p>
                {signal.caveat ? <p className="vf-caveat">quand ça ment : {signal.caveat}</p> : null}
              </motion.div>
            ))}
          </Stagger>
        </section>
      ))}

      <div className="vf-next">
        <p>
          Un fichier qui compte pour de vrai — un contrat, une preuve, la voix de quelqu'un qui vous doit de l'argent ?
          Les mesures ci-dessus sont le début, pas la fin.
        </p>
        <a className="vf-btn vf-btn--primary" href="/services#audit">
          Demander un audit
        </a>
      </div>
    </motion.div>
  );
}

export function SignalRow({ signal }: { signal: Signal }) {
  return (
    <div className="vf-signal">
      <div className="vf-signal-head">
        <b>{signal.label}</b>
        <span className="vf-value">{signal.value}</span>
      </div>
      <p className="vf-reading">{signal.reading}</p>
    </div>
  );
}
