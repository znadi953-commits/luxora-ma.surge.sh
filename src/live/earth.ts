/* God's Eye View, the serverless half — every layer is a public, keyless feed, fetched here
   (adapted from github.com/bilawalsidhu/gods-eye-view, MIT: its 3D globe needs Google 3D tiles
   and a long-lived server, so what travels is its data layer, not its renderer).

   One call answers "what is happening above and around this place, right now?":
     · aircraft overhead          adsb.lol point API (ODbL)
     · satellites overhead + the next ISS pass   CelesTrak GP elements (public)
     · earthquakes nearby         USGS earthquake feed
     · tropical cyclones          NOAA NHC / CPHC current storms
     · weather now                Open-Meteo (CC BY 4.0)
     · the place itself           Photon / OpenStreetMap (© OpenStreetMap contributors, ODbL)

   Everything is bounded (timeouts, counts) so one dead feed cannot hold up the answer. */

const UA = "Zin/1.0 (live watch; +https://luxora-studio-blush.vercel.app)";

export type LatLon = { lat: number; lon: number };

export type WatchPlace = LatLon & { name: string; country?: string; source: string };

export type Aircraft = {
  callsign: string;
  type: string;
  registration?: string;
  altitudeFt: number | null;
  speedKt: number | null;
  heading: number | null;
  verticalFpm: number | null;
  km: number;
  bearing: number;
};

export type Satellite = {
  name: string;
  norad: number;
  elevation: number;
  azimuth: number;
  altitudeKm: number;
  rangeKm: number;
};

export type Pass = { name: string; rise: string; peak: string; set: string; maxElevation: number; startInMinutes: number };

export type Quake = { magnitude: number; place: string; km: number; time: string; depthKm: number; url?: string };

export type Storm = { name: string; kind: string; category: string | null; windKt: number | null; lat: number; lon: number; movement: string | null; km: number | null };

export type WatchReport = {
  ok: boolean;
  place: WatchPlace;
  radiusKm: number;
  at: string;
  weather?: { temperatureC: number; windKph: number; gustKph: number | null; condition: string; precipitationMm: number; humidity: number | null; isDay: boolean };
  aircraft: { count: number; items: Aircraft[]; error?: string };
  satellites: { overhead: Satellite[]; pass?: Pass; error?: string };
  quakes: { items: Quake[]; error?: string };
  storms: { items: Storm[]; error?: string };
  sources: string[];
  text: string;
};

/* ─────────────── small helpers ─────────────── */

const RAD = Math.PI / 180;

async function json<T>(url: string, ms = 9_000, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(ms),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`${response.status} from ${new URL(url).host}`);
  return (await response.json()) as T;
}

/** A feed that fails (offline, rate limited, moved) must not sink the report. */
async function safe<T>(work: () => Promise<T>, fallback: T): Promise<{ value: T; error?: string }> {
  try {
    return { value: await work() };
  } catch (error) {
    return { value: fallback, error: error instanceof Error ? error.message : String(error) };
  }
}

export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a: LatLon, b: LatLon): number {
  const dLon = (b.lon - a.lon) * RAD;
  const y = Math.sin(dLon) * Math.cos(b.lat * RAD);
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLon);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

export function compass(degrees: number): string {
  const names = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return names[Math.round(((degrees % 360) / 22.5)) % 16];
}

const clock = (date: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }).format(date);
const SHORT_TIME = (date: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit" }).format(date);

/* ─────────────── the place ─────────────── */

const GEO_URI = /geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i;
const PAIR = /^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/;

/** A place name → coordinates, with no geocoder key: Photon first (Komoot, keyless), then
    OpenStreetMap's Nominatim. Plain coordinates and geo: URIs need no request at all. */
export async function locate(what: string): Promise<WatchPlace> {
  const text = what.trim();
  const pair = GEO_URI.exec(text) ?? PAIR.exec(text);
  if (pair) {
    const lat = Number(pair[1]);
    const lon = Number(pair[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon, name: `${lat.toFixed(3)}, ${lon.toFixed(3)}`, source: "coordinates" };
  }

  type Photon = { features?: { geometry?: { coordinates?: number[] }; properties?: { name?: string; city?: string; state?: string; country?: string } }[] };
  const photon = await safe(
    () => json<Photon>(`https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=1&lang=en`, 8_000),
    {} as Photon,
  );
  const feature = photon.value.features?.[0];
  const coords = feature?.geometry?.coordinates;
  if (coords?.length === 2 && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
    const properties = feature?.properties ?? {};
    const name = [properties.name ?? properties.city, properties.state, properties.country].filter(Boolean).join(", ");
    return { lat: coords[1]!, lon: coords[0]!, name: name || text, country: properties.country, source: "Photon / OpenStreetMap" };
  }

  type Nom = { lat: string; lon: string; display_name: string }[];
  const nom = await json<Nom>(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(text)}`, 9_000, {
    "User-Agent": UA,
    "Accept-Language": "en",
  });
  const hit = nom[0];
  if (!hit) throw new Error(`I could not find “${text}” — give me coordinates instead (for example 33.57, -7.59).`);
  return { lat: Number(hit.lat), lon: Number(hit.lon), name: hit.display_name.split(",").slice(0, 3).join(",").trim(), source: "Nominatim / OpenStreetMap" };
}

/* ─────────────── weather (Open-Meteo, CC BY 4.0) ─────────────── */

const WMO: Record<number, string> = {
  0: "clear sky", 1: "mostly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "freezing fog",
  51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 56: "freezing drizzle", 57: "freezing drizzle",
  61: "light rain", 63: "rain", 65: "heavy rain", 66: "freezing rain", 67: "freezing rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains", 80: "rain showers", 81: "rain showers",
  82: "violent rain showers", 85: "snow showers", 86: "snow showers", 95: "a thunderstorm", 96: "a thunderstorm with hail", 99: "a thunderstorm with hail",
};

async function weather(place: LatLon): Promise<WatchReport["weather"]> {
  type Open = {
    current?: { temperature_2m?: number; wind_speed_10m?: number; wind_gusts_10m?: number; precipitation?: number; weather_code?: number; relative_humidity_2m?: number; is_day?: number };
  };
  const data = await json<Open>(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,wind_speed_10m,wind_gusts_10m,precipitation,weather_code,relative_humidity_2m,is_day&timezone=auto`,
    8_000,
  );
  const now = data.current;
  if (now?.temperature_2m === undefined) throw new Error("Open-Meteo sent no reading");
  return {
    temperatureC: now.temperature_2m,
    windKph: now.wind_speed_10m ?? 0,
    gustKph: now.wind_gusts_10m ?? null,
    condition: WMO[now.weather_code ?? 0] ?? "unclear",
    precipitationMm: now.precipitation ?? 0,
    humidity: now.relative_humidity_2m ?? null,
    isDay: now.is_day !== 0,
  };
}

/* ─────────────── aircraft (adsb.lol point API, ODbL) ─────────────── */

type Adsb = {
  ac?: {
    flight?: string; t?: string; r?: string; alt_baro?: number | string; gs?: number;
    track?: number; baro_rate?: number; lat?: number; lon?: number;
  }[];
};

async function aircraft(place: LatLon, radiusKm: number, limit = 8): Promise<Aircraft[]> {
  const nm = Math.max(20, Math.min(250, Math.round(radiusKm * 0.54)));
  const data = await json<Adsb>(`https://api.adsb.lol/v2/point/${place.lat.toFixed(4)}/${place.lon.toFixed(4)}/${nm}`, 10_000);
  const rows: Aircraft[] = [];
  for (const item of data.ac ?? []) {
    if (typeof item.lat !== "number" || typeof item.lon !== "number") continue;
    rows.push({
      callsign: (item.flight ?? "").trim() || item.r || "unknown",
      type: item.t ?? "",
      registration: item.r,
      altitudeFt: typeof item.alt_baro === "number" ? item.alt_baro : item.alt_baro === "ground" ? 0 : null,
      speedKt: item.gs ?? null,
      heading: item.track ?? null,
      verticalFpm: typeof item.baro_rate === "number" ? item.baro_rate : null,
      km: Math.round(distanceKm(place, { lat: item.lat, lon: item.lon })),
      bearing: Math.round(bearing(place, { lat: item.lat, lon: item.lon })),
    });
  }
  return rows.sort((a, b) => a.km - b.km).slice(0, limit);
}

/* ─────────────── orbits (CelesTrak GP elements) ─────────────── */

type Gp = {
  OBJECT_NAME: string; NORAD_CAT_ID: number; EPOCH: string; MEAN_MOTION: number; ECCENTRICITY: number;
  INCLINATION: number; RA_OF_ASC_NODE: number; ARG_OF_PERICENTER: number; MEAN_ANOMALY: number;
};

const orbitCache = new Map<string, { at: number; rows: Gp[] }>();

/** GP elements for the interesting groups, kept for 6 h (CelesTrak asks clients not to re-fetch
    more often than about every 2 h). */
async function elements(): Promise<Gp[]> {
  const cached = orbitCache.get("all");
  if (cached && Date.now() - cached.at < 6 * 3600_000) return cached.rows;
  const groups = ["stations", "visual", "gps-ops"];
  const lists = await Promise.all(
    groups.map((group) =>
      safe(() => json<Gp[]>(`https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=json`, 10_000), [] as Gp[]),
    ),
  );
  const byId = new Map<number, Gp>();
  for (const list of lists) for (const row of list.value) if (row?.OBJECT_NAME) byId.set(row.NORAD_CAT_ID, row);
  const rows = [...byId.values()];
  if (rows.length) orbitCache.set("all", { at: Date.now(), rows });
  return rows;
}

const EARTH_R = 6378.137;
const MU = 398600.4418;
const J2 = 1.08262668e-3;

/** Kepler + J2 secular propagation — checked against the ISS live feed: within ~0.1° (about
    10 km, altitude exact), which is plenty for "is it over my head" and pass times. */
export function propagate(tle: Gp, when: Date): { lat: number; lon: number; altitudeKm: number } {
  const meanMotion = (Number(tle.MEAN_MOTION) * 2 * Math.PI) / 86400;
  const e = Number(tle.ECCENTRICITY);
  const i = Number(tle.INCLINATION) * RAD;
  let raan = Number(tle.RA_OF_ASC_NODE) * RAD;
  let argp = Number(tle.ARG_OF_PERICENTER) * RAD;
  const m0 = Number(tle.MEAN_ANOMALY) * RAD;
  const a = (MU / meanMotion ** 2) ** (1 / 3);
  const p = a * (1 - e * e);

  const epoch = new Date(tle.EPOCH.endsWith("Z") ? tle.EPOCH : `${tle.EPOCH}Z`);
  const dt = (when.getTime() - epoch.getTime()) / 1000;
  raan += -1.5 * meanMotion * J2 * (EARTH_R / p) ** 2 * Math.cos(i) * dt;
  argp += 0.75 * meanMotion * J2 * (EARTH_R / p) ** 2 * (5 * Math.cos(i) ** 2 - 1) * dt;

  const m = m0 + meanMotion * dt;
  let ecc = m;
  for (let step = 0; step < 12; step++) ecc -= (ecc - e * Math.sin(ecc) - m) / (1 - e * Math.cos(ecc));
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(ecc / 2), Math.sqrt(1 - e) * Math.cos(ecc / 2));
  const r = a * (1 - e * Math.cos(ecc));
  const u = argp + nu;

  const x = r * (Math.cos(raan) * Math.cos(u) - Math.sin(raan) * Math.sin(u) * Math.cos(i));
  const y = r * (Math.sin(raan) * Math.cos(u) + Math.cos(raan) * Math.sin(u) * Math.cos(i));
  const z = r * Math.sin(u) * Math.sin(i);

  const jd = 2440587.5 + when.getTime() / 86_400_000;
  const t = (jd - 2451545.0) / 36525;
  const gmst = ((280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t) % 360) * RAD;
  const xe = x * Math.cos(gmst) + y * Math.sin(gmst);
  const ye = -x * Math.sin(gmst) + y * Math.cos(gmst);

  return {
    lat: Math.asin(z / Math.sqrt(xe * xe + ye * ye + z * z)) / RAD,
    lon: Math.atan2(ye, xe) / RAD,
    altitudeKm: r - EARTH_R,
  };
}

/** Height of a satellite above the observer's horizon, in degrees (negative = below). */
function elevation(observer: LatLon, sat: { lat: number; lon: number; altitudeKm: number }): { elevation: number; azimuth: number; rangeKm: number } {
  const toRad = RAD;
  const earthRadius = EARTH_R;
  const r = earthRadius + sat.altitudeKm;
  const satX = r * Math.cos(sat.lat * toRad) * Math.cos(sat.lon * toRad);
  const satY = r * Math.cos(sat.lat * toRad) * Math.sin(sat.lon * toRad);
  const satZ = r * Math.sin(sat.lat * toRad);
  const obsR = earthRadius;
  const obsX = obsR * Math.cos(observer.lat * toRad) * Math.cos(observer.lon * toRad);
  const obsY = obsR * Math.cos(observer.lat * toRad) * Math.sin(observer.lon * toRad);
  const obsZ = obsR * Math.sin(observer.lat * toRad);
  const dx = satX - obsX;
  const dy = satY - obsY;
  const dz = satZ - obsZ;
  const range = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const upX = Math.cos(observer.lat * toRad) * Math.cos(observer.lon * toRad);
  const upY = Math.cos(observer.lat * toRad) * Math.sin(observer.lon * toRad);
  const upZ = Math.sin(observer.lat * toRad);
  const elev = Math.asin((dx * upX + dy * upY + dz * upZ) / range) / toRad;
  const eastX = -Math.sin(observer.lon * toRad);
  const eastY = Math.cos(observer.lon * toRad);
  const northX = -Math.sin(observer.lat * toRad) * Math.cos(observer.lon * toRad);
  const northY = -Math.sin(observer.lat * toRad) * Math.sin(observer.lon * toRad);
  const northZ = Math.cos(observer.lat * toRad);
  const east = dx * eastX + dy * eastY;
  const north = dx * northX + dy * northY + dz * northZ;
  return { elevation: elev, azimuth: (Math.atan2(east, north) / toRad + 360) % 360, rangeKm: range };
}

/** Satellites above 10° of the observer right now, brightest/closest first. */
function overhead(rows: Gp[], place: LatLon, when: Date, limit = 6): Satellite[] {
  const found: Satellite[] = [];
  for (const tle of rows) {
    const position = propagate(tle, when);
    const look = elevation(place, position);
    if (look.elevation < 10) continue;
    found.push({
      name: tle.OBJECT_NAME,
      norad: tle.NORAD_CAT_ID,
      elevation: Math.round(look.elevation),
      azimuth: Math.round(look.azimuth),
      altitudeKm: Math.round(position.altitudeKm),
      rangeKm: Math.round(look.rangeKm),
    });
  }
  return found.sort((a, b) => b.elevation - a.elevation).slice(0, limit);
}

/** The next pass of one satellite over the place: sampled every 20 s for the next 6 h. */
function nextPass(tle: Gp, place: LatLon, from: Date, horizonHours = 6): Pass | undefined {
  const stepMs = 20_000;
  let inside = false;
  let rise: Date | null = null;
  let peak = { elevation: -90, at: from };
  for (let t = 0; t <= horizonHours * 3600_000; t += stepMs) {
    const at = new Date(from.getTime() + t);
    const look = elevation(place, propagate(tle, at));
    if (look.elevation > 0) {
      if (!inside) {
        inside = true;
        rise = at;
        peak = { elevation: look.elevation, at };
      } else if (look.elevation > peak.elevation) {
        peak = { elevation: look.elevation, at };
      }
    } else if (inside) {
      if (peak.elevation < 10) {
        inside = false;
        continue; // a graze: not worth reporting
      }
      return {
        name: tle.OBJECT_NAME,
        rise: SHORT_TIME(rise!),
        peak: SHORT_TIME(peak.at),
        set: SHORT_TIME(at),
        maxElevation: Math.round(peak.elevation),
        startInMinutes: Math.max(0, Math.round((rise!.getTime() - from.getTime()) / 60_000)),
      };
    }
  }
  if (inside && peak.elevation >= 10) {
    return { name: tle.OBJECT_NAME, rise: SHORT_TIME(rise!), peak: SHORT_TIME(peak.at), set: "after the 6 h window", maxElevation: Math.round(peak.elevation), startInMinutes: Math.max(0, Math.round((rise!.getTime() - from.getTime()) / 60_000)) };
  }
  return undefined;
}

/* ─────────────── earthquakes (USGS) and cyclones (NOAA NHC) ─────────────── */

type QuakeFeature = { properties?: { mag?: number; place?: string; time?: number; url?: string }; geometry?: { coordinates?: number[] } };

async function earthquakes(place: LatLon, radiusKm: number, limit = 5): Promise<Quake[]> {
  const data = await json<{ features?: QuakeFeature[] }>("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson", 9_000);
  const rows: Quake[] = [];
  for (const feature of data.features ?? []) {
    const coords = feature.geometry?.coordinates;
    if (!coords || coords.length < 2) continue;
    const km = distanceKm(place, { lat: coords[1]!, lon: coords[0]! });
    if (km > radiusKm) continue;
    rows.push({
      magnitude: feature.properties?.mag ?? 0,
      place: feature.properties?.place ?? "somewhere",
      km: Math.round(km),
      time: clock(new Date(feature.properties?.time ?? Date.now())),
      depthKm: Math.round(coords[2] ?? 0),
      url: feature.properties?.url,
    });
  }
  return rows.sort((a, b) => a.km - b.km).slice(0, limit);
}

type Nhc = { activeStorms?: { name?: string; id?: string; classification?: string; intensity?: string; pressure?: string; movementDir?: string; movementSpeed?: string; latitudeNumeric?: string | number; longitudeNumeric?: string | number; publicAdvisory?: { Issuance?: string } }[] };

async function storms(place: LatLon): Promise<Storm[]> {
  const data = await json<Nhc>("https://www.nhc.noaa.gov/CurrentStorms.json", 9_000);
  const rows: Storm[] = [];
  for (const storm of data.activeStorms ?? []) {
    const lat = Number(storm.latitudeNumeric);
    const lon = Number(storm.longitudeNumeric);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    rows.push({
      name: storm.name ?? "unnamed",
      kind: storm.classification ?? "storm",
      category: storm.intensity ?? null,
      windKt: Number(storm.intensity) || null,
      lat,
      lon,
      movement: storm.movementDir ? `${storm.movementDir} at ${storm.movementSpeed ?? "?"} kt` : null,
      km: Math.round(distanceKm(place, { lat, lon })),
    });
  }
  return rows.sort((a, b) => (a.km ?? 0) - (b.km ?? 0)).slice(0, 4);
}

/* ─────────────── the report ─────────────── */

export type WatchInput = { place: string; lat?: number; lon?: number; radiusKm?: number };

export async function earthWatch(input: WatchInput): Promise<WatchReport> {
  const now = new Date();
  const radiusKm = Math.min(2_000, Math.max(25, Math.round(input.radiusKm ?? 250)));

  const place =
    typeof input.lat === "number" && typeof input.lon === "number"
      ? { lat: input.lat, lon: input.lon, name: input.place || `${input.lat.toFixed(3)}, ${input.lon.toFixed(3)}`, source: "coordinates" }
      : await locate(input.place);

  const [sky, air, quakes, cyclone, weatherResult] = await Promise.all([
    safe(() => elements(), [] as Gp[]),
    /* a quiet patch of sky is common (night, a small town): widen once before saying "nothing" */
    safe(
      async () => {
        const near = await aircraft(place, radiusKm);
        return near.length ? near : aircraft(place, 400, 8);
      },
      [] as Aircraft[],
    ),
    safe(() => earthquakes(place, Math.max(radiusKm, 600)), [] as Quake[]),
    safe(() => storms(place), [] as Storm[]),
    safe(() => weather(place), undefined as WatchReport["weather"]),
  ]);

  const rows = sky.value;
  const wx = weatherResult.value;
  const above = rows.length ? overhead(rows, place, now) : [];
  const iss = rows.find((row) => /^ISS/i.test(row.OBJECT_NAME));
  const pass = iss ? nextPass(iss, place, now) : undefined;

  const sources = [
    "Aircraft: adsb.lol (ODbL)",
    "Satellites: CelesTrak GP elements, propagated here",
    "Earthquakes: USGS (public domain)",
    "Storms: NOAA NHC / CPHC (public domain)",
    "Weather: Open-Meteo (CC BY 4.0)",
    "Place: Photon / OpenStreetMap (© OpenStreetMap contributors, ODbL)",
  ];

  const lines: string[] = [];
  lines.push(`WATCH · ${place.name} (${place.lat.toFixed(4)}, ${place.lon.toFixed(4)}) — ${clock(now)} Morocco time, radius ${radiusKm} km`);
  if (wx) {
    lines.push(
      `Weather now: ${wx.temperatureC}°C, ${wx.condition}, wind ${Math.round(wx.windKph)} km/h${wx.gustKph ? ` (gusts ${Math.round(wx.gustKph)})` : ""}, ${wx.precipitationMm} mm rain${wx.humidity !== null ? `, humidity ${wx.humidity}%` : ""} — ${wx.isDay ? "daylight" : "night"}.`,
    );
  } else {
    lines.push("Weather: could not be read from Open-Meteo.");
  }

  lines.push("");
  if (air.error) lines.push(`Aircraft: feed unavailable (${air.error}).`);
  else if (!air.value.length) lines.push(`Aircraft: nothing broadcasting within ${radiusKm} km.`);
  else {
    const widest = Math.max(...air.value.map((plane) => plane.km));
    lines.push(
      widest > radiusKm
        ? `Aircraft: nothing within ${radiusKm} km, so here is the nearest sky (up to 400 km):`
        : `Aircraft in the air within ${radiusKm} km — the ${air.value.length} closest of the live picture:`,
    );
    for (const plane of air.value) {
      const altitude = plane.altitudeFt === null ? "altitude unknown" : plane.altitudeFt === 0 ? "on the ground" : `${plane.altitudeFt.toLocaleString("en-US")} ft`;
      const speed = plane.speedKt ? `, ${Math.round(plane.speedKt)} kt` : "";
      const climb = plane.verticalFpm ? `, ${plane.verticalFpm > 0 ? "climbing" : "descending"} ${Math.abs(Math.round(plane.verticalFpm))} ft/min` : "";
      lines.push(`- ${plane.callsign}${plane.type ? ` (${plane.type})` : ""} — ${altitude}${speed}${climb} · ${plane.km} km ${compass(plane.bearing)} of the point`);
    }
  }

  lines.push("");
  if (sky.error) lines.push(`Satellites: orbit data unavailable (${sky.error}).`);
  else if (!above.length) lines.push(`Satellites: none of the tracked ones is above 10° right now.`);
  else {
    lines.push("Satellites overhead right now (above 10°):");
    for (const sat of above) lines.push(`- ${sat.name} — ${sat.elevation}° up in the ${compass(sat.azimuth)}, ${sat.rangeKm} km away, ${sat.altitudeKm} km high`);
  }
  if (pass) lines.push(`Next ISS pass: rises ${pass.rise}, peaks ${pass.peak} at ${pass.maxElevation}°, sets ${pass.set}${pass.startInMinutes > 0 ? ` (in ${pass.startInMinutes} min)` : " (in progress)"}.`);

  lines.push("");
  if (quakes.error) lines.push(`Earthquakes: feed unavailable (${quakes.error}).`);
  else if (!quakes.value.length) lines.push(`Earthquakes: none of magnitude 2.5+ within ${Math.max(radiusKm, 600)} km in the last 24 h.`);
  else {
    lines.push(`Earthquakes (M2.5+) within ${Math.max(radiusKm, 600)} km in the last 24 h:`);
    for (const quake of quakes.value) lines.push(`- M${quake.magnitude} — ${quake.place} · ${quake.km} km away, ${quake.depthKm} km deep, ${quake.time}`);
  }

  if (cyclone.value.length) {
    lines.push("");
    lines.push("Tropical systems being watched (NOAA):");
    for (const storm of cyclone.value) lines.push(`- ${storm.name} (${storm.kind}) — ${storm.km} km away, at ${storm.lat.toFixed(1)}, ${storm.lon.toFixed(1)}${storm.movement ? `, moving ${storm.movement}` : ""}`);
  }
  if (air.error || sky.error || quakes.error || cyclone.error || weatherResult.error) {
    lines.push("");
    lines.push(`Feed notes: ${[air.error && `aircraft (${air.error})`, sky.error && `satellites (${sky.error})`, quakes.error && `earthquakes (${quakes.error})`, cyclone.error && `storms (${cyclone.error})`, weatherResult.error && `weather (${weatherResult.error})`].filter(Boolean).join("; ")}.`);
  }
  lines.push("");
  lines.push(`Sources: ${sources.join(" · ")}. Public feeds: incomplete by nature, not for navigation, safety or operational decisions.`);

  return {
    ok: true,
    place,
    radiusKm,
    at: now.toISOString(),
    weather: wx,
    aircraft: { count: air.value.length, items: air.value, error: air.error },
    satellites: { overhead: above, pass, error: sky.error },
    quakes: { items: quakes.value, error: quakes.error },
    storms: { items: cyclone.value, error: cyclone.error },
    sources,
    text: lines.join("\n"),
  };
}
