"use client";

import { useEffect, useMemo, useState } from "react";

import { CITIES, findCity, hijri, isGreeting, nearestCity, PRAYER_LABEL, salaatInfo, salaatText, type City } from "@/islam/prayer";

/* The prayer clock on the face.
 *
 * The person who built the reel this came from said the honest thing: an assistant that answers
 * "salam" and knows the prayer times was not made for us, so he made it. Here it is computed, not
 * fetched: the sun's position for the city's own coordinates, on this device, in this browser. No
 * key, no quota, no server round trip, nothing to be down.
 *
 * It shows what is next and how long is left, the Hijri day, and it can be asked out loud — the
 * click hands the question to the same face, which answers from this same calculation.
 */

const CITY_KEY = "zin:city";

export function ApexSalah({ onAsk }: { onAsk: (question: string) => void }) {
  const [city, setCity] = useState<City>(() => CITIES[0]);
  const [now, setNow] = useState(() => new Date());

  /* the city a person picked before, then the browser's own location if it is shared */
  useEffect(() => {
    let alive = true;
    try {
      const saved = localStorage.getItem(CITY_KEY);
      const found = saved ? findCity(saved) : null;
      if (found) setCity(found);
    } catch {
      /* private mode: Casablanca stands */
    }
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (!alive) return;
          const { latitude, longitude } = position.coords;
          /* the nearest city in the table: a person who shares a location should not have to name it */
          setCity(nearestCity(latitude, longitude));
        },
        () => null,
        { timeout: 4_000, maximumAge: 3_600_000 },
      );
    }
    return () => {
      alive = false;
    };
  }, []);

  /* every half minute is enough for a countdown measured in minutes, and it costs nothing */
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const info = useMemo(() => salaatInfo({ city, when: now }), [city, now]);
  const hijriText = useMemo(() => hijri(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12))), [now]);

  const left = info.next.minutesLeft;
  const countdown = left >= 60 ? `${Math.floor(left / 60)}h ${String(left % 60).padStart(2, "0")}` : `${left} min`;

  const pick = (id: string) => {
    const found = findCity(id);
    if (!found) return;
    setCity(found);
    try {
      localStorage.setItem(CITY_KEY, id);
      /* the rest of the face answers from the same city */
      window.dispatchEvent(new CustomEvent("zin:city", { detail: id }));
    } catch {
      /* nothing to remember */
    }
  };

  return (
    <div className="apex-salah" data-tomorrow={info.next.tomorrow ? "1" : undefined}>
      <button
        type="button"
        className="apex-salah-main"
        onClick={() => onAsk(`heure des prières à ${city.fr || city.name} aujourd’hui ?`)}
        title="Prochaine prière — cliquez pour entendre la journée entière"
      >
        <span className="apex-salah-label">
          <i />
          {info.next.label}
          {info.next.tomorrow ? " · demain" : ""}
        </span>
        <b>{info.next.at}</b>
        <em>dans {countdown}</em>
      </button>
      <label className="apex-salah-city">
        <span className="rz-sr">Ville</span>
        <select value={city.id} onChange={(event) => pick(event.target.value)} aria-label="Ville des heures de prière">
          {CITIES.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.fr}
            </option>
          ))}
        </select>
      </label>
      <div className="apex-salah-year">
        {hijriText.text} h.
        <br />
        <span>
          {["fajr", "dhuhr", "asr", "maghrib", "isha"]
            .map((name) => `${PRAYER_LABEL[name as keyof typeof PRAYER_LABEL].fr} ${info.times.times[name as keyof typeof info.times.times]}`)
            .join(" · ")}
        </span>
      </div>
    </div>
  );
}

/** The answer a greeting deserves: salam back, and what is next. */
export function salamAnswer(city: City, when = new Date()): string {
  const info = salaatInfo({ city, when });
  return `Wa 3alaykum s-salam wa rahmatu llah. ${salaatText(info, "fr").split("\n")[0]}`;
}

export { isGreeting };
