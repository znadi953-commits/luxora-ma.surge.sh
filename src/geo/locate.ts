/* Where a picture was taken.

   geo-sleuth's discipline, without its Python: read what the file itself says
   first (EXIF GPS is a fact), then let a free vision model name what it sees,
   then check every name against OpenStreetMap so a guess becomes coordinates.
   Every step keeps its evidence, and nothing is stated as certain that is not. */

export type ExifInfo = {
  lat?: number;
  lon?: number;
  altitude?: number;
  taken?: string;
  camera?: string;
  /** what else the file volunteered */
  notes: string[];
};

export type Place = {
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

export type GeoAnswer = {
  exif: ExifInfo;
  places: Place[];
  clues: { kind: string; text: string }[];
  textSeen: string[];
  verdict: string;
  certainty: "high" | "medium" | "low";
  evidence: string[];
  took: number;
};

const UA = "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)";

/* ------------------------------------------------------------------- EXIF */

type Reader = { view: DataView; little: boolean };
const u16 = (reader: Reader, at: number) => reader.view.getUint16(at, reader.little);
const u32 = (reader: Reader, at: number) => reader.view.getUint32(at, reader.little);

function rational(reader: Reader, at: number): number {
  const numerator = u32(reader, at);
  const denominator = u32(reader, at + 4);
  return denominator ? numerator / denominator : 0;
}

/** Degrees, minutes, seconds — the form GPS tags are stored in. */
function dms(reader: Reader, at: number, count: number): number {
  let value = 0;
  for (let index = 0; index < count; index += 1) value += rational(reader, at + index * 8) / 60 ** index;
  return value;
}

function ascii(reader: Reader, at: number, count: number): string {
  let text = "";
  for (let index = 0; index < count && at + index < reader.view.byteLength; index += 1) {
    const code = reader.view.getUint8(at + index);
    if (code === 0) break;
    text += String.fromCharCode(code);
  }
  return text.trim();
}

function readIfd(reader: Reader, directory: number): Map<number, { type: number; count: number; valueAt: number; inline: number }> {
  const entries = new Map<number, { type: number; count: number; valueAt: number; inline: number }>();
  if (directory + 2 > reader.view.byteLength) return entries;
  const count = u16(reader, directory);
  for (let index = 0; index < count; index += 1) {
    const entry = directory + 2 + index * 12;
    if (entry + 12 > reader.view.byteLength) break;
    const tag = u16(reader, entry);
    const type = u16(reader, entry + 2);
    const length = u32(reader, entry + 4);
    const inline = entry + 8;
    const size = type === 3 ? 2 : type === 4 ? 4 : 1;
    const total = size * length;
    const valueAt = total <= 4 ? inline : u32(reader, entry + 8);
    entries.set(tag, { type, count: length, valueAt, inline });
  }
  return entries;
}

export function readExif(buffer: ArrayBuffer): ExifInfo {
  const notes: string[] = [];
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint8(0) !== 0xff || view.getUint8(1) !== 0xd8) {
    /* not a JPEG: PNG has no EXIF GPS in practice, WebP is rare in phones */
    if (view.byteLength > 12 && view.getUint32(0) === 0x89504e47) notes.push("PNG — no camera GPS in this format");
    return { notes };
  }
  let offset = 2;
  while (offset + 4 < view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;
    const marker = view.getUint8(offset + 1);
    const length = view.getUint16(offset + 2);
    if (marker === 0xe1) {
      const start = offset + 4;
      const signature = String.fromCharCode(view.getUint8(start), view.getUint8(start + 1), view.getUint8(start + 2), view.getUint8(start + 3));
      if (signature === "Exif") {
        const tiff = start + 6;
        const order = view.getUint16(tiff);
        const little = order === 0x4949;
        const reader: Reader = { view, little };
        const ifd0 = tiff + u32(reader, tiff + 4);
        const first = readIfd(reader, ifd0);
        const make = first.get(0x010f);
        const model = first.get(0x0110);
        const date = first.get(0x0132);
        const camera = [make ? ascii(reader, make.valueAt, make.count) : "", model ? ascii(reader, model.valueAt, model.count) : ""].filter(Boolean).join(" ");
        const taken = date ? ascii(reader, date.valueAt, date.count) : "";
        const gps = first.get(0x8825);
        if (!gps) return { camera, taken, notes: [...notes, "no GPS block: the phone or the app stripped it"] };
        const tags = readIfd(reader, tiff + u32(reader, gps.inline));
        const latTag = tags.get(2);
        const latRef = tags.get(1);
        const lonTag = tags.get(4);
        const lonRef = tags.get(3);
        const altTag = tags.get(6);
        const lat = latTag ? dms(reader, latTag.valueAt, latTag.count) : undefined;
        const lon = lonTag ? dms(reader, lonTag.valueAt, lonTag.count) : undefined;
        const latText = latRef ? ascii(reader, latRef.valueAt, latRef.count) : "N";
        const lonText = lonRef ? ascii(reader, lonRef.valueAt, lonRef.count) : "E";
        if (lat && lon) {
          const signedLat = /^S/i.test(latText) ? -lat : lat;
          const signedLon = /^W/i.test(lonText) ? -lon : lon;
          notes.push(`GPS from the file: ${signedLat.toFixed(5)}, ${signedLon.toFixed(5)}`);
          return {
            lat: signedLat,
            lon: signedLon,
            altitude: altTag ? rational(reader, altTag.valueAt) : undefined,
            taken,
            camera,
            notes,
          };
        }
        notes.push("the file has a GPS block but no position in it");
        return { camera, taken, notes };
      }
    }
    if (marker === 0xda) break; // start of the picture data
    offset += 2 + length;
  }
  return { notes: [...notes, "no EXIF found (screenshot, edited or social-media copy)"] };
}

/* --------------------------------------------------------------- Nominatim */

async function nominatim(path: string): Promise<unknown | null> {
  try {
    const response = await fetch(`https://nominatim.openstreetmap.org/${path}`, {
      headers: { "user-agent": UA, accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

type Hit = { lat?: string; lon?: string; display_name?: string; type?: string; class?: string; boundingbox?: string[] };

/** The place name from the model → a real point on Earth. */
export async function geocode(name: string, country: string): Promise<Place | null> {
  const query = [name, country].filter(Boolean).join(", ");
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "1", addressdetails: "0" });
  const hits = (await nominatim(`search?${params.toString()}`)) as Hit[] | null;
  const hit = hits?.[0];
  if (!hit?.lat || !hit.lon) return null;
  const bbox = hit.boundingbox?.map(Number);
  return {
    name,
    country,
    confidence: 0,
    why: "",
    lat: Number(hit.lat),
    lon: Number(hit.lon),
    osm: `https://www.openstreetmap.org/?mlat=${hit.lat}&mlon=${hit.lon}#map=13/${hit.lat}/${hit.lon}`,
    address: hit.display_name ?? "",
    kind: [hit.class, hit.type].filter(Boolean).join("/"),
    bbox: bbox && bbox.length === 4 ? (bbox as [number, number, number, number]) : undefined,
  };
}

export async function reverse(lat: number, lon: number): Promise<string> {
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon), format: "jsonv2", zoom: "16" });
  const hit = (await nominatim(`reverse?${params.toString()}`)) as Hit | null;
  return hit?.display_name ?? "";
}

/* ---------------------------------------------------------------- the model */

type Vision = {
  places?: { name?: string; country?: string; confidence?: number; why?: string }[];
  clues?: { kind?: string; text?: string }[];
  text_seen?: string[];
  verdict?: string;
  certainty?: string;
};

const SYSTEM = `You are a photo geolocator. You get one picture and you say where on Earth it was taken, using only what is visible.
Rules:
- Work from evidence: architecture, road markings, plates, signs, language on the signs, vegetation, terrain, sky, satellite-dish and power-line habits, colours of taxis and buses, the side the sun is on.
- Give 1 to 4 candidate places, best first, each a named settlement or landmark an OpenStreetMap search will find ("Rue de la Plage, Essaouira" is better than "a coastal town"). Never give a whole country as the place unless there is nothing else.
- confidence is 0 to 1 and must be honest: above 0.75 only when a sign, a plate or a landmark pins it.
- Put every word you can actually read in text_seen.
- If the picture has nothing that narrows it down, say so with an empty places list and certainty "low". A wrong confident answer is worse than none.
Answer with one JSON object only:
{"places":[{"name":"","country":"","confidence":0.0,"why":""}],"clues":[{"kind":"architecture|sign|plates|terrain|vegetation|language|transport|other","text":""}],"text_seen":[""],"verdict":"one line","certainty":"high|medium|low"}`;

export async function locate(input: { image?: string; buffer?: ArrayBuffer; hint?: string }): Promise<GeoAnswer> {
  const started = Date.now();
  const exif = input.buffer ? readExif(input.buffer) : { notes: [] as string[] };
  const evidence: string[] = [...exif.notes];

  /* the file's own GPS beats anything a model can guess */
  if (typeof exif.lat === "number" && typeof exif.lon === "number") {
    const address = await reverse(exif.lat, exif.lon);
    const place: Place = {
      name: address.split(",")[0] || "the camera position",
      country: address.split(",").pop()?.trim() ?? "",
      confidence: 1,
      why: "written into the file by the camera (EXIF GPS) — this is a fact, not a guess",
      lat: exif.lat,
      lon: exif.lon,
      osm: `https://www.openstreetmap.org/?mlat=${exif.lat}&mlon=${exif.lon}#map=16/${exif.lat}/${exif.lon}`,
      address,
      kind: "camera position",
    };
    evidence.push(address ? `OpenStreetMap calls that point: ${address}` : "the point resolved to no address");
    return {
      exif,
      places: [place],
      clues: [],
      textSeen: [],
      verdict: address ? `Taken at ${address}` : `Taken at ${exif.lat.toFixed(5)}, ${exif.lon.toFixed(5)}`,
      certainty: "high",
      evidence,
      took: Date.now() - started,
    };
  }

  const dataUrl = input.image;
  if (!dataUrl) throw new Error("Send the picture as a data URL (image/jpeg or image/png).");

  const { askJson } = await import("@/agent/json");
  const vision = await askJson<Vision>(
    [
      { role: "system", content: SYSTEM },
      {
        role: "user",
        content: `Where was this taken?${input.hint ? ` The user says: ${input.hint}` : ""}`.slice(0, 400),
        images: [dataUrl],
      },
    ],
    { temperature: 0.2, maxTokens: 1400 },
  );
  if (!vision) throw new Error("The vision model did not answer — try again, or a smaller picture.");

  const clues = (vision.clues ?? [])
    .filter((clue) => clue.text)
    .slice(0, 10)
    .map((clue) => ({ kind: (clue.kind ?? "other").toLowerCase(), text: String(clue.text).slice(0, 240) }));
  if (clues.length) evidence.push(`${clues.length} visual clue${clues.length === 1 ? "" : "s"} read from the picture`);

  const candidates = (vision.places ?? []).filter((place) => place.name).slice(0, 4);
  const places: Place[] = [];
  for (const candidate of candidates) {
    /* one request a second, as OSM asks */
    if (places.length) await new Promise((resolve) => setTimeout(resolve, 1100));
    const pin = await geocode(String(candidate.name).slice(0, 120), String(candidate.country ?? "").slice(0, 60));
    places.push({
      name: String(candidate.name).slice(0, 120),
      country: String(candidate.country ?? "").slice(0, 60),
      confidence: Math.max(0, Math.min(1, Number(candidate.confidence) || 0)),
      why: String(candidate.why ?? "").slice(0, 300),
      ...(pin ?? {}),
    });
  }
  if (places.length) evidence.push(`${places.filter((place) => place.lat).length} of ${places.length} candidates found on OpenStreetMap`);
  const top = places.find((place) => place.lat);
  if (top?.address) evidence.push(`OpenStreetMap: ${top.address}`);

  const certaintyText = (vision.certainty ?? "").toLowerCase();
  const certainty: GeoAnswer["certainty"] = certaintyText === "high" || certaintyText === "medium" || certaintyText === "low" ? certaintyText : places.some((place) => place.confidence > 0.7) ? "medium" : "low";

  return {
    exif,
    places,
    clues,
    textSeen: (vision.text_seen ?? []).filter(Boolean).slice(0, 12).map((text) => String(text).slice(0, 120)),
    verdict: String(vision.verdict ?? "").slice(0, 300) || (top ? `Probably ${top.name}${top.country ? `, ${top.country}` : ""}.` : "Nothing in this picture pins a place."),
    certainty,
    evidence,
    took: Date.now() - started,
  };
}
