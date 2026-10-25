"use client";

import { useCallback, useRef, useState } from "react";

/* /geo — hand it a picture, get a place and the reasons for it.

   The chain is shown, not hidden: what the file itself said (EXIF), what the
   vision model saw, and what OpenStreetMap confirmed. A confident wrong answer
   is the failure mode of this kind of tool, so the certainty is on screen and
   the evidence is one line under it. */

type Place = {
  name: string;
  country: string;
  confidence: number;
  why: string;
  lat?: number;
  lon?: number;
  osm?: string;
  address?: string;
  bbox?: [number, number, number, number];
  kind?: string;
};

type Answer = {
  exif: { lat?: number; lon?: number; altitude?: number; taken?: string; camera?: string; notes: string[] };
  places: Place[];
  clues: { kind: string; text: string }[];
  textSeen: string[];
  verdict: string;
  certainty: "high" | "medium" | "low";
  evidence: string[];
  took: number;
};

function tiles(lat: number, lon: number, zoom = 12): { z: number; x: number; y: number }[] {
  const scale = 2 ** zoom;
  const x = ((lon + 180) / 360) * scale;
  const radians = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * scale;
  const out: { z: number; x: number; y: number }[] = [];
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) out.push({ z: zoom, x: cx + dx, y: cy + dy });
  return out;
}

function MapCard({ lat, lon }: { lat: number; lon: number }) {
  const grid = tiles(lat, lon);
  return (
    <a className="zg-map" href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon}`} target="_blank" rel="noreferrer noopener" title="Open this point on OpenStreetMap">
      <span className="zg-tiles">
        {grid.map((tile) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={`${tile.z}-${tile.x}-${tile.y}`} src={`https://tile.openstreetmap.org/${tile.z}/${tile.x}/${tile.y}.png`} alt="" loading="lazy" width={84} height={84} />
        ))}
      </span>
      <span className="zg-pin" aria-hidden="true">
        ●
      </span>
      <small>© OpenStreetMap contributors</small>
    </a>
  );
}

export function GeoClient() {
  const [preview, setPreview] = useState("");
  const [hint, setHint] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const file = useRef<HTMLInputElement | null>(null);

  const send = useCallback(async (image: string, note: string) => {
    setBusy(true);
    setError("");
    setAnswer(null);
    try {
      const response = await fetch("/api/geo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image, hint: note }),
      });
      const data = (await response.json()) as Answer & { error?: string };
      if (!response.ok || data.error) throw new Error(data.error ?? `The locator answered ${response.status}`);
      setAnswer(data);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That picture could not be read");
    } finally {
      setBusy(false);
    }
  }, []);

  const takeFile = useCallback(
    (picked: File | null | undefined) => {
      if (!picked) return;
      if (picked.size > 4 * 1024 * 1024) {
        setError(`That picture is ${(picked.size / 1e6).toFixed(1)} MB — send one under 4 MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? "");
        setPreview(dataUrl);
        void send(dataUrl, hint);
      };
      reader.readAsDataURL(picked);
    },
    [hint, send],
  );

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  return (
    <main className="zg-page">
      <header className="zg-head">
        <p className="zg-kicker">Geo</p>
        <h1>Where was this photo taken?</h1>
        <p>
          Drop a picture. The file&apos;s own GPS is read first — that is a fact — then what is visible is named and checked against
          OpenStreetMap. Every answer shows its reasons, and says how sure it is. Nothing is uploaded anywhere except the model that looks at it.
        </p>
      </header>

      <div className="zg-grid">
        <section className="zg-card zg-drop">
          <div
            className="zg-stage"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              takeFile(event.dataTransfer.files?.[0]);
            }}
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="The picture being located" />
            ) : (
              <p>
                Drop a photo here, or <button type="button" onClick={() => file.current?.click()}>choose one</button>
              </p>
            )}
          </div>
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(event) => takeFile(event.target.files?.[0])}
          />
          <label className="zg-hint">
            <span>Anything you already know (optional)</span>
            <input value={hint} onChange={(event) => setHint(event.target.value)} placeholder="e.g. it is somewhere in Morocco, a coastal town" />
          </label>
          <div className="zg-actions">
            <button type="button" className="zg-go" disabled={busy} onClick={() => file.current?.click()}>
              {busy ? "Looking at the picture…" : preview ? "Try another picture" : "Choose a picture"}
            </button>
            {preview && !busy ? (
              <button type="button" className="zg-mini" onClick={() => void send(preview, hint)}>
                Locate again
              </button>
            ) : null}
            {preview ? <span className="zg-faint">The picture stays in this browser; only the model sees it.</span> : null}
          </div>
          {error ? <p className="zg-error">{error}</p> : null}
        </section>

        <section className="zg-card zg-answer">
          {busy ? <p className="zg-faint">Reading the file, then the picture, then checking the map…</p> : null}
          {!busy && !answer ? (
            <p className="zg-faint">
              The answer appears here: the place, how sure it is, and the evidence — the signs, the architecture, the plates, the terrain, and
              the point OpenStreetMap agreed on.
            </p>
          ) : null}
          {answer ? (
            <>
              <div className={`zg-verdict zg-${answer.certainty}`}>
                <b>{answer.verdict}</b>
                <span>
                  {answer.certainty} confidence · {answer.places.length} candidate{answer.places.length === 1 ? "" : "s"} · {answer.took} ms
                </span>
              </div>

              {answer.exif.camera || answer.exif.taken ? (
                <p className="zg-meta">
                  {[answer.exif.camera, answer.exif.taken].filter(Boolean).join(" · ")}
                  {typeof answer.exif.altitude === "number" ? ` · ${Math.round(answer.exif.altitude)} m` : ""}
                </p>
              ) : null}

              {answer.places.length ? (
                <ol className="zg-places">
                  {answer.places.map((place, index) => (
                    <li key={`${place.name}-${index}`}>
                      <div className="zg-place-head">
                        <b>
                          {index + 1}. {place.name}
                          {place.country ? `, ${place.country}` : ""}
                        </b>
                        <span className={`zg-conf${place.confidence > 0.7 ? " is-high" : place.confidence > 0.4 ? " is-mid" : ""}`}>
                          {Math.round(place.confidence * 100)}%
                        </span>
                      </div>
                      {place.why ? <p className="zg-why">{place.why}</p> : null}
                      {place.address ? <p className="zg-faint">{place.address}</p> : null}
                      {typeof place.lat === "number" && typeof place.lon === "number" ? (
                        <div className="zg-point">
                          <MapCard lat={place.lat} lon={place.lon} />
                          <div className="zg-point-side">
                            <code>
                              {place.lat.toFixed(5)}, {place.lon.toFixed(5)}
                            </code>
                            <button type="button" className="zg-mini" onClick={() => void copy(`${place.lat}, ${place.lon}`, place.name)}>
                              {copied === place.name ? "Copied" : "Copy"}
                            </button>
                            {place.osm ? (
                              <a className="zg-mini" href={place.osm} target="_blank" rel="noreferrer noopener">
                                OpenStreetMap
                              </a>
                            ) : null}
                            <a
                              className="zg-mini"
                              href={`https://www.google.com/maps?q=${place.lat},${place.lon}`}
                              target="_blank"
                              rel="noreferrer noopener"
                            >
                              Google Maps
                            </a>
                            <a
                              className="zg-mini"
                              href={`https://www.bing.com/maps?cp=${place.lat}~${place.lon}&lvl=13&style=h`}
                              target="_blank"
                              rel="noreferrer noopener"
                            >
                              Aerial
                            </a>
                          </div>
                        </div>
                      ) : (
                        <p className="zg-faint">OpenStreetMap did not find this name — it stays a guess without a point.</p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="zg-faint">No place could be named from this picture. Try a wider shot that shows a sign, a plate or a skyline.</p>
              )}

              {answer.clues.length ? (
                <div className="zg-block">
                  <h2>What it saw</h2>
                  <ul>
                    {answer.clues.map((clue, index) => (
                      <li key={index}>
                        <i>{clue.kind}</i>
                        {clue.text}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {answer.textSeen.length ? (
                <div className="zg-block">
                  <h2>Words in the picture</h2>
                  <p className="zg-text-seen">{answer.textSeen.join(" · ")}</p>
                </div>
              ) : null}

              <div className="zg-block">
                <h2>Evidence chain</h2>
                <ol className="zg-evidence">
                  {answer.evidence.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ol>
              </div>
            </>
          ) : null}
        </section>
      </div>

      <p className="zg-foot">
        Straight answer only when the file said so. A guessed place is a lead, not a proof: check the point against the picture before you use
        it for anything that matters. Coordinates come from OpenStreetMap (ODbL); the map tiles are OpenStreetMap&apos;s own.
      </p>
    </main>
  );
}
