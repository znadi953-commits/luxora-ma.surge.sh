/* The five prayers, computed — no key, no network, no API to fall over.
 *
 * The reel that started this said the thing plainly: an assistant that answers "salam" and knows
 * the prayer times was not built for us, so somebody built it. Zin can compute the times itself:
 * the sun's position for a date, a latitude and a longitude is arithmetic, and arithmetic does not
 * need a free tier, a quota or a promise from anybody.
 *
 * What this module does:
 *   - the five prayers + sunrise for any place, from the standard solar equations (NOAA), with the
 *     angles Morocco's Ministry of Habous uses (Fajr 19°, Isha 17°) and the other conventions a
 *     person elsewhere may need (MWL, Egypt, Karachi, Umm al-Qura, ISNA);
 *   - the Asr of the Shafi'i school (shadow = 1×) or the Hanafi one (2×);
 *   - the Hijri date, so a date can be said the way people say it;
 *   - what is next, and how long is left;
 *   - cities with their coordinates and their real UTC offset, so nobody types a latitude.
 *
 * It is honest about the two things a pure calculation cannot know: the offset of a place during
 * Ramadan (Morocco goes back to UTC+0) and the local sighting that moves a Hijri month by a day.
 * Both are parameters, not invented facts.
 */

export type PrayerName = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";

export type PrayerConvention = "morocco" | "mwl" | "egypt" | "karachi" | "umm-al-qura" | "isna" | "france";

export type City = {
  id: string;
  name: string;
  /** the city name in French, the site's first language */
  fr: string;
  country: string;
  lat: number;
  lon: number;
  /** the IANA zone: it knows the real offset of that day, including Ramadan and a DST change */
  zone: string;
  /** minutes east of UTC, the fallback when no zone data is available */
  offset: number;
  convention?: PrayerConvention;
};

export const CITIES: City[] = [
  { id: "casablanca", name: "Casablanca", fr: "Casablanca", country: "MA", zone: "Africa/Casablanca", lat: 33.5731, lon: -7.5898, offset: 60 },
  { id: "rabat", name: "Rabat", fr: "Rabat", country: "MA", zone: "Africa/Casablanca", lat: 34.0209, lon: -6.8416, offset: 60 },
  { id: "marrakech", name: "Marrakech", fr: "Marrakech", country: "MA", zone: "Africa/Casablanca", lat: 31.6295, lon: -7.9811, offset: 60 },
  { id: "fes", name: "Fès", fr: "Fès", country: "MA", zone: "Africa/Casablanca", lat: 34.0181, lon: -5.0078, offset: 60 },
  { id: "tanger", name: "Tanger", fr: "Tanger", country: "MA", zone: "Africa/Casablanca", lat: 35.7595, lon: -5.834, offset: 60 },
  { id: "agadir", name: "Agadir", fr: "Agadir", country: "MA", zone: "Africa/Casablanca", lat: 30.4278, lon: -9.5981, offset: 60 },
  { id: "meknes", name: "Meknès", fr: "Meknès", country: "MA", zone: "Africa/Casablanca", lat: 33.8935, lon: -5.5473, offset: 60 },
  { id: "oujda", name: "Oujda", fr: "Oujda", country: "MA", zone: "Africa/Casablanca", lat: 34.6814, lon: -1.9086, offset: 60 },
  { id: "tetouan", name: "Tétouan", fr: "Tétouan", country: "MA", zone: "Africa/Casablanca", lat: 35.5785, lon: -5.3684, offset: 60 },
  { id: "laayoune", name: "Laâyoune", fr: "Laâyoune", country: "MA", zone: "Africa/Casablanca", lat: 27.1536, lon: -13.2033, offset: 60 },
  { id: "dakhla", name: "Dakhla", fr: "Dakhla", country: "MA", zone: "Africa/Casablanca", lat: 23.6848, lon: -15.9579, offset: 60 },
  { id: "paris", name: "Paris", fr: "Paris", country: "FR", zone: "Europe/Paris", lat: 48.8566, lon: 2.3522, offset: 60, convention: "france" },
  { id: "marseille", name: "Marseille", fr: "Marseille", country: "FR", zone: "Europe/Paris", lat: 43.2965, lon: 5.3698, offset: 60, convention: "france" },
  { id: "brussels", name: "Bruxelles", fr: "Bruxelles", country: "BE", zone: "Europe/Brussels", lat: 50.8503, lon: 4.3517, offset: 60, convention: "mwl" },
  { id: "amsterdam", name: "Amsterdam", fr: "Amsterdam", country: "NL", zone: "Europe/Amsterdam", lat: 52.3676, lon: 4.9041, offset: 60, convention: "mwl" },
  { id: "madrid", name: "Madrid", fr: "Madrid", country: "ES", zone: "Europe/Madrid", lat: 40.4168, lon: -3.7038, offset: 60, convention: "mwl" },
  { id: "london", name: "London", fr: "London", country: "GB", zone: "Europe/London", lat: 51.5072, lon: -0.1276, offset: 0, convention: "mwl" },
  { id: "newyork", name: "New York", fr: "New York", country: "US", zone: "America/New_York", lat: 40.7128, lon: -74.006, offset: -300, convention: "isna" },
  { id: "montreal", name: "Montréal", fr: "Montreal", country: "CA", zone: "America/Toronto", lat: 45.5019, lon: -73.5674, offset: -300, convention: "isna" },
  { id: "istanbul", name: "İstanbul", fr: "Istanbul", country: "TR", zone: "Europe/Istanbul", lat: 41.0082, lon: 28.9784, offset: 180, convention: "mwl" },
];

/** The angles each convention uses. Morocco: 19° / 17° (Ministry of Habous, Rabat). */
const ANGLES: Record<PrayerConvention, { fajr: number; isha: number; hanafi?: boolean }> = {
  morocco: { fajr: 19, isha: 17 },
  mwl: { fajr: 18, isha: 17 },
  egypt: { fajr: 19.5, isha: 17.5 },
  karachi: { fajr: 18, isha: 18, hanafi: true },
  "umm-al-qura": { fajr: 18.5, isha: 0 },
  isna: { fajr: 15, isha: 15 },
  france: { fajr: 12, isha: 12 },
};

const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);
const tan = (deg: number) => Math.tan(deg * RAD);
const acos = (value: number) => Math.acos(Math.max(-1, Math.min(1, value))) / RAD;
const atan = (value: number) => Math.atan(value) / RAD;

/** Julian day from a UTC instant (the standard integer/float form the solar equations expect). */
function julianDay(date: Date): number {
  return date.getTime() / 86_400_000 + 2440587.5;
}

/** Sun's declination (degrees) and the equation of time (minutes) for that day.
 *
 *  The NOAA solar equations, which are the ones every prayer table is built on: the fractional year
 *  from the day of the year, then declination and the equation of time as short Fourier sums. They
 *  are good to about a minute of time, which is well inside the accuracy of a calculated table. */
export function solarPosition(when: Date): { declination: number; equation: number } {
  const start = Date.UTC(when.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((when.getTime() - start) / 86_400_000) + 1;
  const g = (2 * Math.PI * (dayOfYear - 1)) / 365;
  const declination =
    (0.006918 -
      0.399912 * Math.cos(g) +
      0.070257 * Math.sin(g) -
      0.006758 * Math.cos(2 * g) +
      0.000907 * Math.sin(2 * g) -
      0.002697 * Math.cos(3 * g) +
      0.00148 * Math.sin(3 * g)) /
    RAD;
  /* minutes: positive means the sun is ahead of the clock */
  const equation =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  return { declination, equation };
}

export type PrayerTimes = {
  city: string;
  /** ISO date of the day, in the city's own time */
  date: string;
  lat: number;
  lon: number;
  offset: number;
  convention: PrayerConvention;
  /** minutes after local midnight, and the same as HH:MM */
  minutes: Record<PrayerName, number>;
  times: Record<PrayerName, string>;
  /** the sun's noon height in degrees, so a person can see the season */
  noonAltitude: number;
};

/** The hour angle (degrees before/after noon) at which the sun stands `altitude` below the horizon. */
function hourAngle(altitude: number, lat: number, declination: number): number {
  const value = (sin(altitude) - sin(lat) * sin(declination)) / (cos(lat) * cos(declination));
  if (value > 1 || value < -1) return Number.NaN; /* the sun never reaches it that day (a polar day) */
  return acos(value);
}

/** Morocco's own clock, which the platform databases disagree about.
 *
 *  tzdata 2026.5 — the release that matches the world this site runs in — ends the country's summer
 *  time for good on 2026-09-20 01:00 UTC: after that Morocco is on UTC+0, and before it the older
 *  rule stands (UTC+1, and UTC+0 through Ramadan). Old ICU data still believes in UTC+1, so relying
 *  on the platform alone would put every Moroccan prayer an hour late. This function says it
 *  explicitly, and says where the rule comes from. */
export function moroccoOffset(when: Date): number {
  if (when.getTime() >= Date.UTC(2026, 8, 20, 1, 0, 0)) return 0;
  return zoneClock("Africa/Casablanca", when).offset;
}

/** The city's offset at that instant, with Morocco's rule stated rather than guessed. */
export function offsetOf(city: City, when: Date): number {
  return city.country === "MA" ? moroccoOffset(when) : zoneClock(city.zone, when).offset;
}

/** The civil date and the UTC offset of an instant at a given offset. */
export function localCivil(when: Date, offset: number): { year: number; month: number; day: number; hour: number; minute: number } {
  const shifted = new Date(when.getTime() + offset * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

/** The civil date and the real UTC offset of a zone at an instant — read from the platform's own
 *  time-zone data, which is the only thing that knows when Morocco goes back an hour. */
export function zoneClock(zone: string, when: Date): { year: number; month: number; day: number; hour: number; minute: number; offset: number } {
  try {
    const format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const parts: Record<string, number> = {};
    for (const part of format.formatToParts(when)) {
      if (part.type !== "literal") parts[part.type] = Number(part.value);
    }
    const asIfUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
    const offset = Math.round((asIfUtc - Math.floor(when.getTime() / 1000) * 1000) / 60_000);
    return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour % 24, minute: parts.minute, offset };
  } catch {
    /* no zone data (an old runtime): fall back to the device's own offset */
    return { year: when.getFullYear(), month: when.getMonth() + 1, day: when.getDate(), hour: when.getHours(), minute: when.getMinutes(), offset: Math.round(-when.getTimezoneOffset()) };
  }
}

export function prayerTimes(day: Date, lat: number, lon: number, options: { offset?: number; zone?: string; convention?: PrayerConvention; city?: string } = {}): PrayerTimes {
  const zone = options.zone;
  const clockNow = zone ? zoneClock(zone, day) : null;
  const offset = typeof options.offset === "number" ? options.offset : clockNow ? clockNow.offset : Math.round(-day.getTimezoneOffset());
  const year = clockNow ? clockNow.year : day.getFullYear();
  const month = (clockNow ? clockNow.month : day.getMonth() + 1) - 1;
  const date = clockNow ? clockNow.day : day.getDate();
  const convention = options.convention ?? "morocco";
  const angles = ANGLES[convention];

  /* the day as the city sees it: take local noon of that date, then compute the sun there */
  const localNoonUtc = new Date(Date.UTC(year, month, date, 12, 0, 0) - offset * 60_000);
  const { declination, equation } = solarPosition(localNoonUtc);

  /* solar noon in local minutes: 720 is 12:00, corrected for the meridian and the equation of time,
     then moved to the city's own clock by the offset */
  const dhuhrMinutes = 720 - 4 * lon - equation + offset;
  const altitude = 90 - Math.abs(lat - declination);

  const riseSet = hourAngle(-0.833, lat, declination);
  const fajrAngle = hourAngle(-angles.fajr, lat, declination);
  const ishaAngle = angles.isha > 0 ? hourAngle(-angles.isha, lat, declination) : Number.NaN;
  /* Asr: the shadow of a stick equals its length (Shafi'i) or twice it (Hanafi) */
  const factor = angles.hanafi ? 2 : 1;
  const asrAltitude = atan(1 / (factor + tan(Math.abs(lat - declination))));
  const asrAngle = hourAngle(asrAltitude, lat, declination);

  const perDegree = 4; /* four minutes of time per degree of the earth's turn */
  const raw: Record<PrayerName, number> = {
    fajr: dhuhrMinutes - fajrAngle * perDegree,
    sunrise: dhuhrMinutes - riseSet * perDegree,
    dhuhr: dhuhrMinutes + 1, /* a minute after the true noon, as every table does */
    asr: dhuhrMinutes + asrAngle * perDegree,
    maghrib: dhuhrMinutes + riseSet * perDegree + 2,
    /* Umm al-Qura: 90 minutes after Maghrib when no angle is given */
    isha: angles.isha > 0 ? dhuhrMinutes + ishaAngle * perDegree : dhuhrMinutes + riseSet * perDegree + 92,
  };

  const minutes = Object.fromEntries(
    Object.entries(raw).map(([name, value]) => [name, Number.isFinite(value) ? Math.round(((value % 1440) + 1440) % 1440) : 0]),
  ) as Record<PrayerName, number>;

  return {
    city: options.city ?? "",
    date: `${year}-${String(month + 1).padStart(2, "0")}-${String(date).padStart(2, "0")}`,
    lat,
    lon,
    offset,
    convention,
    minutes,
    times: Object.fromEntries(Object.entries(minutes).map(([name, value]) => [name, clock(value)])) as Record<PrayerName, string>,
    noonAltitude: Math.round(altitude * 10) / 10,
  };
}

export function clock(minutes: number): string {
  const value = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

export const PRAYER_LABEL: Record<PrayerName, { en: string; fr: string; arabic: string }> = {
  fajr: { en: "Fajr", fr: "Fajr", arabic: "الفجر" },
  sunrise: { en: "Sunrise", fr: "Lever du soleil", arabic: "الشروق" },
  dhuhr: { en: "Dhuhr", fr: "Dohr", arabic: "الظهر" },
  asr: { en: "Asr", fr: "Asr", arabic: "العصر" },
  maghrib: { en: "Maghrib", fr: "Maghrib", arabic: "المغرب" },
  isha: { en: "Isha", fr: "Icha", arabic: "العشاء" },
};

const ORDER: PrayerName[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

/** The city closest to a coordinate, for a person who shares a location instead of naming it. */
export function nearestCity(lat: number, lon: number): City {
  let best = CITIES[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const city of CITIES) {
    const dx = (city.lon - lon) * cos((city.lat + lat) / 2);
    const dy = city.lat - lat;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = city;
    }
  }
  return best;
}

export function findCity(value: string): City | null {
  const key = value.trim().toLowerCase();
  if (!key) return null;
  return (
    CITIES.find((city) => city.id === key) ??
    CITIES.find((city) => city.name.toLowerCase() === key || city.fr.toLowerCase() === key) ??
    CITIES.find((city) => key.includes(city.id) || key.includes(city.name.toLowerCase()) || key.includes(city.fr.toLowerCase())) ??
    null
  );
}

export type NextPrayer = {
  name: PrayerName;
  label: string;
  at: string;
  minutesLeft: number;
  /** true when the next one is tomorrow's Fajr */
  tomorrow: boolean;
};

/** What is next from a local clock minute, and how long is left. */
export function nextPrayer(times: PrayerTimes, nowMinutes: number): NextPrayer {
  for (const name of ORDER) {
    const at = times.minutes[name];
    if (at > nowMinutes) {
      return {
        name,
        label: PRAYER_LABEL[name].fr,
        at: clock(at),
        minutesLeft: at - nowMinutes,
        tomorrow: false,
      };
    }
  }
  const fajr = times.minutes.fajr;
  return {
    name: "fajr",
    label: PRAYER_LABEL.fajr.fr,
    at: clock(fajr),
    minutesLeft: 1440 - nowMinutes + fajr,
    tomorrow: true,
  };
}

/** Local minutes-of-day for an instant at a given offset. */
export function localMinutes(instant: Date, offset: number): number {
  const minutes = instant.getUTCHours() * 60 + instant.getUTCMinutes() + offset;
  return ((minutes % 1440) + 1440) % 1440;
}

const HIJRI_MONTHS = ["Muharram", "Safar", "Rabî' al-awwal", "Rabî' al-thani", "Jumâdâ al-ûlâ", "Jumâdâ al-thâniya", "Rajab", "Sha'bân", "Ramadân", "Shawwâl", "Dhû al-qi'da", "Dhû al-hijja"];

/** The Hijri date, by the arithmetic (Kuwaiti) rule. A sighting can move it by a day; the caller
 *  says "about" when it matters. */
export function hijri(day: Date): { year: number; month: number; day: number; text: string } {
  const jd = Math.floor(julianDay(new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 12))) + 0.5);
  const l0 = jd - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) + Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l) / 709);
  const date = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  const safeMonth = Math.min(12, Math.max(1, month));
  return { year, month: safeMonth, day: date, text: `${date} ${HIJRI_MONTHS[safeMonth - 1]} ${year}` };
}

/** Everything a person asks for, in one object. */
export type SalaatInfo = {
  times: PrayerTimes;
  next: NextPrayer;
  hijri: { year: number; month: number; day: number; text: string };
  /** the Ramadan flag is the caller's: a calculation cannot see a decree */
  note: string;
};

export function salaatInfo(options: { city?: City; lat?: number; lon?: number; when?: Date; offset?: number; convention?: PrayerConvention; hanafi?: boolean }): SalaatInfo {
  const when = options.when ?? new Date();
  const city = options.city ?? (typeof options.lat === "number" && typeof options.lon === "number" ? nearestCity(options.lat, options.lon) : CITIES[0]);
  const lat = typeof options.lat === "number" ? options.lat : city.lat;
  const lon = typeof options.lon === "number" ? options.lon : city.lon;
  const offset = typeof options.offset === "number" ? options.offset : offsetOf(city, when);
  const convention = options.hanafi ? "karachi" : (options.convention ?? city.convention ?? "morocco");
  const now = localCivil(when, offset);
  const times = prayerTimes(when, lat, lon, { offset, convention, city: city.fr || city.name });
  const next = nextPrayer(times, now.hour * 60 + now.minute);
  const date = hijri(new Date(Date.UTC(now.year, now.month - 1, now.day, 12)));
  return {
    times,
    next,
    hijri: date,
    note: `Hisab (calculation) — ${city.fr || city.name}. A local sighting can move the Hijri day by one.`,
  };
}

/** A short answer for the face and the agent: what is next, when, and the whole day behind it. */
export function salaatText(info: SalaatInfo, dialect: "fr" | "english" = "fr"): string {
  const { times, next, hijri: date } = info;
  const inText =
    next.minutesLeft < 60
      ? `${next.minutesLeft} min`
      : `${Math.floor(next.minutesLeft / 60)}h ${String(next.minutesLeft % 60).padStart(2, "0")}`;
  const tomorrow = next.tomorrow ? (dialect === "english" ? " (tomorrow)" : " (demain)") : "";
  if (dialect === "english") {
    return [
      `Next prayer: ${PRAYER_LABEL[next.name].en} at ${next.at}${tomorrow} — in ${inText}.`,
      `${times.city} · ${times.date} · ${date.text} AH.`,
      ORDER.map((name) => `${PRAYER_LABEL[name].en} ${times.times[name]}`).join(" · "),
      `Sunrise ${times.times.sunrise}.`,
    ].join("\n");
  }
  return [
    `Prochaine prière : ${next.label} à ${next.at}${tomorrow} — dans ${inText}.`,
    `${times.city} · ${times.date} · ${date.text} H.`,
    ORDER.map((name) => `${PRAYER_LABEL[name].fr} ${times.times[name]}`).join(" · "),
    `Lever du soleil ${times.times.sunrise}.`,
  ].join("\n");
}

/** Does a greeting deserve the salaat answer too? "salam" alone, "sbah l-khir", "labas 3lik". */
export function isGreeting(text: string): boolean {
  return /^\s*(as-?salam|salam|salaam|salamo|ahlan|sbah l-?khir|sba7 l-?khir|labas|la bas|bonjour|bonsoir|hello|hi|hey)/i.test(text);
}

/** And is the question about the times? Darija, French and English, the way people actually ask. */
export function asksAboutSalaat(text: string): boolean {
  return /(\bsalat|\bsalaat|\bsalah|\bprayer|\bfajr\b|\bdohr\b|\bdhuhr\b|\basr\b|\b3asr\b|\bmaghrib\b|\bisha\b|\b3icha\b|\bchuruq\b|w9t l-?salat|w9t dyal s-?salat|horaire.{0,12}pri[eè]re|prayer times|heure de pri)/i.test(
    text,
  );
}
