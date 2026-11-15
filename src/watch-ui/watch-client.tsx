"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { WatchRadar } from "./watch-radar";

/* /watch — the live picture of one place, from the same keyless feeds the agent's earth_watch
   tool uses (src/live/earth.ts). Nothing here is mocked: aircraft come from adsb.lol, orbits from
   CelesTrak propagated in the browser's request, quakes from USGS, storms from NOAA, weather from
   Open-Meteo. */

type Report = {
  ok: boolean;
  place: { name: string; lat: number; lon: number; source: string; country?: string };
  radiusKm: number;
  at: string;
  weather?: { temperatureC: number; windKph: number; gustKph: number | null; condition: string; precipitationMm: number; humidity: number | null; isDay: boolean };
  aircraft: { count: number; items: { callsign: string; type: string; altitudeFt: number | null; speedKt: number | null; heading: number | null; verticalFpm: number | null; km: number; bearing: number }[]; error?: string };
  satellites: { overhead: { name: string; elevation: number; azimuth: number; altitudeKm: number; rangeKm: number }[]; pass?: { name: string; rise: string; peak: string; set: string; maxElevation: number; startInMinutes: number }; error?: string };
  quakes: { items: { magnitude: number; place: string; km: number; time: string; depthKm: number }[]; error?: string };
  storms: { items: { name: string; kind: string; km: number | null; lat: number; lon: number; movement: string | null }[]; error?: string };
  text: string;
};

const PLACES = ["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir", "Paris", "Madrid", "Dubai", "New York", "Tokyo"];

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const compass = (degrees: number) => COMPASS[Math.round(((degrees % 360) / 22.5)) % 16];
const number = (value: number) => value.toLocaleString("en-US");

const altitude = (feet: number | null) => (feet === null ? "—" : feet === 0 ? "ground" : `${number(feet)} ft`);

export function WatchClient() {
  const [place, setPlace] = useState("Casablanca");
  const [radius, setRadius] = useState(250);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /* null until the page is running in the browser: the server cannot know the current second, and
     rendering one there and another here is exactly what React calls a hydration mismatch (#418) */
  const [clock, setClock] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const look = useCallback(
    async (what: string, km: number, quiet = false) => {
      if (!what.trim()) return;
      setBusy(true);
      if (!quiet) setError("");
      try {
        const response = await fetch("/api/watch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ place: what, radiusKm: km }),
        });
        const data = (await response.json()) as Report & { error?: string };
        if (!response.ok || data.error) throw new Error(data.error ?? `The watch failed (${response.status})`);
        setReport(data);
        setError("");
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
      } finally {
        setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    void look("Casablanca", 250);
  }, [look]);

  /* the clock ticks every second — the panel is live, so it should feel live */
  useEffect(() => {
    setClock(new Date());
    timer.current = setInterval(() => setClock(new Date()), 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  const weather = report?.weather;

  return (
    <main className="zw-page">
      <div className="zw-head">
        <div>
          <h1>Live watch</h1>
          <p>
            The picture over one place, right now — aircraft broadcasting overhead, satellites above the horizon and the next ISS pass, earthquakes,
            tropical systems and the weather. Every layer is a public, keyless feed; nothing is stored and nothing is guessed.
          </p>
        </div>
        <div className="zw-where">
          <strong suppressHydrationWarning>{clock ? clock.toLocaleTimeString("en-GB", { timeZone: "Africa/Casablanca" }) : "--:--:--"}</strong> Morocco time
        </div>
      </div>

      <form
        className="zw-form"
        onSubmit={(event) => {
          event.preventDefault();
          void look(place, radius);
        }}
      >
        <input
          type="text"
          value={place}
          onChange={(event) => setPlace(event.target.value)}
          placeholder="A city, a landmark, or coordinates (33.57, -7.59)"
          aria-label="Place to watch"
        />
        <select value={radius} onChange={(event) => setRadius(Number(event.target.value))} aria-label="Radius in kilometres">
          {[100, 150, 250, 400, 600].map((km) => (
            <option key={km} value={km}>
              {km} km
            </option>
          ))}
        </select>
        <button type="submit" disabled={busy}>
          {busy ? "Watching…" : "Watch"}
        </button>
      </form>

      <div className="zw-chips">
        {PLACES.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              setPlace(name);
              void look(name, radius);
            }}
          >
            {name}
          </button>
        ))}
      </div>

      {error ? <p className="zw-error">⚠ {error}</p> : null}
      {!report && busy ? <p className="zw-loading">Reading the feeds…</p> : null}

      {report ? (
        <>
          <div className="zw-where">
            <strong>{report.place.name}</strong>
            {report.place.lat.toFixed(4)}, {report.place.lon.toFixed(4)} · radius {report.radiusKm} km · place from {report.place.source}
          </div>

          <div className="zw-steel">
            <div className="zw-gauge">
              <small>Weather</small>
              <b>{weather ? `${Math.round(weather.temperatureC)}°C` : "—"}</b>
              <span>{weather ? `${weather.condition} · ${weather.isDay ? "day" : "night"}` : "feed down"}</span>
            </div>
            <div className="zw-gauge">
              <small>Wind</small>
              <b>{weather ? `${Math.round(weather.windKph)} km/h` : "—"}</b>
              <span>{weather?.gustKph ? `gusts ${Math.round(weather.gustKph)}` : "steady"}</span>
            </div>
            <div className="zw-gauge">
              <small>Aircraft in range</small>
              <b>{report.aircraft.items.length}</b>
              <span>{report.aircraft.error ? "feed down" : "broadcasting now"}</span>
            </div>
            <div className="zw-gauge">
              <small>Satellites up</small>
              <b>{report.satellites.overhead.length}</b>
              <span>{report.satellites.overhead[0] ? `highest: ${report.satellites.overhead[0].elevation}°` : "none above 10°"}</span>
            </div>
            <div className="zw-gauge">
              <small>Quakes 24 h</small>
              <b>{report.quakes.items.length}</b>
              <span>M2.5+ within 600 km</span>
            </div>
          </div>

          <div className="zw-deck">
            <WatchRadar
              radiusKm={report.radiusKm}
              planes={report.aircraft.items.map((plane) => ({ callsign: plane.callsign, km: plane.km, bearing: plane.bearing, heading: plane.heading, altitudeFt: plane.altitudeFt, type: plane.type }))}
              satellites={report.satellites.overhead.map((sat) => ({ name: sat.name, elevation: sat.elevation, azimuth: sat.azimuth, rangeKm: sat.rangeKm }))}
              quakes={report.quakes.items.map((quake) => ({ magnitude: quake.magnitude, km: quake.km, place: quake.place }))}
              storms={report.storms.items.map((storm) => ({ name: storm.name, km: storm.km }))}
              during={clock ? clock.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : ""}
            />
            <div className="zw-grid">
            <section className="zw-card">
              <h2>
                Aircraft <em>{report.aircraft.error ? "feed down" : `${report.aircraft.items.length}`}</em>
              </h2>
              {report.aircraft.error ? <p className="zw-empty">adsb.lol did not answer ({report.aircraft.error}).</p> : null}
              {!report.aircraft.error && !report.aircraft.items.length ? <p className="zw-empty">Nothing is broadcasting within the radius right now.</p> : null}
              {report.aircraft.items.map((plane) => (
                <div className="zw-row" key={`${plane.callsign}-${plane.km}-${plane.bearing}`}>
                  <span>
                    <b>{plane.callsign}</b> {plane.type ? <small style={{ color: "inherit" }}>{plane.type}</small> : null}
                  </span>
                  <b>{altitude(plane.altitudeFt)}</b>
                  <small>
                    {plane.speedKt ? `${Math.round(plane.speedKt)} kt` : "speed unknown"}
                    {plane.verticalFpm ? ` · ${plane.verticalFpm > 0 ? "climbing" : "descending"} ${number(Math.abs(Math.round(plane.verticalFpm)))} ft/min` : ""}
                    {plane.heading !== null ? ` · heading ${compass(plane.heading)}` : ""} · {plane.km} km {compass(plane.bearing)} of you
                  </small>
                </div>
              ))}
            </section>

            <section className="zw-card">
              <h2>
                Satellites above 10° <em>{report.satellites.overhead.length}</em>
              </h2>
              {report.satellites.error ? <p className="zw-empty">CelesTrak did not answer ({report.satellites.error}).</p> : null}
              {report.satellites.overhead.map((sat) => (
                <div className="zw-row" key={sat.name + sat.azimuth}>
                  <span>{sat.name.trim()}</span>
                  <b>{sat.elevation}°</b>
                  <div className="zw-bar">
                    <i style={{ width: `${Math.min(100, (sat.elevation / 90) * 100)}%` }} />
                  </div>
                  <small>
                    {compass(sat.azimuth)} · {number(sat.rangeKm)} km away · {number(sat.altitudeKm)} km high
                  </small>
                </div>
              ))}
              {report.satellites.pass ? (
                <div className="zw-pass">
                  <b>ISS pass:</b> rises {report.satellites.pass.rise}, peaks {report.satellites.pass.peak} at {report.satellites.pass.maxElevation}°, sets{" "}
                  {report.satellites.pass.set}
                  {report.satellites.pass.startInMinutes > 0 ? ` — in ${report.satellites.pass.startInMinutes} min.` : " — happening now."}
                </div>
              ) : null}
            </section>

            <section className="zw-card">
              <h2>
                Earthquakes (M2.5+, 24 h) <em>{report.quakes.items.length}</em>
              </h2>
              {report.quakes.error ? <p className="zw-empty">USGS did not answer ({report.quakes.error}).</p> : null}
              {!report.quakes.error && !report.quakes.items.length ? <p className="zw-empty">Nothing within 600 km in the last 24 hours.</p> : null}
              {report.quakes.items.map((quake) => (
                <div className="zw-row" key={`${quake.place}-${quake.time}`}>
                  <span>
                    <b>M{quake.magnitude}</b> {quake.place}
                  </span>
                  <b>{quake.km} km</b>
                  <small>
                    {quake.depthKm} km deep · {quake.time}
                  </small>
                </div>
              ))}
            </section>

            <section className="zw-card">
              <h2>
                Tropical systems (NOAA) <em>{report.storms.items.length}</em>
              </h2>
              {!report.storms.items.length ? <p className="zw-empty">No active system right now.</p> : null}
              {report.storms.items.map((storm) => (
                <div className="zw-row" key={storm.name}>
                  <span>
                    <b>{storm.name}</b> {storm.kind}
                  </span>
                  <b>{storm.km ?? "?"} km</b>
                  <small>
                    {storm.lat.toFixed(1)}, {storm.lon.toFixed(1)}
                    {storm.movement ? ` · moving ${storm.movement}` : ""}
                  </small>
                </div>
              ))}
            </section>
            </div>
          </div>

          <p className="zw-foot">
            Aircraft: <a href="https://adsb.lol" target="_blank" rel="noreferrer noopener">adsb.lol</a> (ODbL) · Satellites: CelesTrak GP elements, propagated here ·
            Earthquakes: USGS · Storms: NOAA NHC/CPHC · Weather: <a href="https://open-meteo.com" target="_blank" rel="noreferrer noopener">Open-Meteo</a> (CC BY 4.0) ·
            Place: Photon / © OpenStreetMap contributors (ODbL). Public feeds are incomplete by nature and are not for navigation, safety or operational
            decisions. Data layer adapted from <a href="https://github.com/bilawalsidhu/gods-eye-view" target="_blank" rel="noreferrer noopener">God&apos;s Eye View</a> (MIT).
          </p>
        </>
      ) : null}
    </main>
  );
}
