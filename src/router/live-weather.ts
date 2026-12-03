import { CREATION_INTENT } from "@/router/code-exec";

/* Météo en direct pour le chat — Open-Meteo (sans clé, testée dans le
   catalogue /apis du studio). Branche déterministe : la question de météo
   reçoit des chiffres mesurés à l'instant, avec la source et l'heure, jamais
   un souvenir du modèle. Si l'API ne répond pas, on rend null et le chat
   continue normalement au lieu d'inventer un temps qu'il ferait. */

export const WEATHER_INTENT = /\b(m[ée]t[ée]o|weather|quel temps|الطقس|طقس|حالة الجو)\b/i;

const WMO: Record<number, string> = {
  0: "ciel dégagé", 1: "plutôt dégagé", 2: "partiellement nuageux", 3: "couvert",
  45: "brouillard", 48: "brouillard givrant", 51: "bruine légère", 53: "bruine", 55: "bruine forte",
  61: "pluie légère", 63: "pluie", 65: "pluie forte", 66: "pluie verglaçante", 67: "pluie verglaçante forte",
  71: "neige légère", 73: "neige", 75: "neige forte", 77: "grésil",
  80: "averses légères", 81: "averses", 82: "averses violentes",
  85: "averses de neige", 86: "averses de neige fortes",
  95: "orage", 96: "orage avec grêle", 99: "orage violent avec grêle",
};

export function weatherCity(message: string): string {
  const at = /(?:^|\s)(?:à|a|in|في|ف)\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ' -]{1,39})/.exec(message);
  const after = /(?:m[ée]t[ée]o|weather)\s+(?:de|du|des|sur)?\s*([A-ZÀ-Ý][A-Za-zÀ-ÿ' -]{1,39})/i.exec(message);
  const raw = (at?.[1] ?? after?.[1] ?? "Casablanca")
    .replace(/\s+(aujourd'hui|demain|hier|stp|svp|please|ce|la|le).*$/i, "")
    .replace(/[?.!,;:]+$/, "")
    .trim();
  return raw.length >= 2 ? raw : "Casablanca";
}

async function getJson(url: string): Promise<unknown> {
  const r = await fetch(url, { signal: AbortSignal.timeout(6_000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

type Geo = { results?: { name: string; country?: string; latitude: number; longitude: number }[] };
type Fc = {
  current?: { temperature_2m: number; weather_code: number; wind_speed_10m: number; time: string };
  daily?: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; weather_code: number[] };
};

/** Réponse météo mesurée, ou null si la source ne répond pas. */
export async function weatherReply(message: string): Promise<string | null> {
  if (!WEATHER_INTENT.test(message)) return null;
  /* 0cz151 — même piège que le bac à sable (0cz149) : un brief de CRÉATION qui
     contient le mot « weather » (ex. le tooltip météo d'une carte profil dans un
     prompt de studio interactif) recevait la météo de Character Peak au lieu du
     livrable. Une vraie question météo est courte et ne demande rien à construire. */
  if (CREATION_INTENT.test(message)) return null;
  if (message.trim().length > 600) return null;
  const city = weatherCity(message);
  try {
    const geo = (await getJson(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr&format=json`,
    )) as Geo;
    const place = geo.results?.[0];
    if (!place) return null;
    const fc = (await getJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=3`,
    )) as Fc;
    const cur = fc.current;
    if (!cur) return null;
    const label = (c: number) => WMO[c] ?? `code ${c}`;
    const days = (fc.daily?.time ?? []).slice(0, 3).map((d, i) => {
      const name = i === 0 ? "Aujourd'hui" : i === 1 ? "Demain" : "Après-demain";
      return `- **${name} (${d})** : ${label(fc.daily!.weather_code[i])}, ${Math.round(fc.daily!.temperature_2m_min[i])}° → ${Math.round(fc.daily!.temperature_2m_max[i])}°`;
    });
    return [
      `🌤️ **Météo en direct — ${place.name}${place.country ? `, ${place.country}` : ""}** (mesurée à ${cur.time.replace("T", " ")}) :`,
      "",
      `Maintenant : **${Math.round(cur.temperature_2m)}°C**, ${label(cur.weather_code)}, vent ${Math.round(cur.wind_speed_10m)} km/h.`,
      "",
      ...days,
      "",
      "_Source : Open-Meteo (sans clé), appelée à l'instant — ce sont des mesures et prévisions du service, pas un souvenir. Détails et autres sources gratuites testées : page /apis du studio._",
    ].join("\n");
  } catch {
    return null;
  }
}
