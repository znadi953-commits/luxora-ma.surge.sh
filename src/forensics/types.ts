/* What a verdict is made of.
 *
 * The page that uses this (/verify) answers a question people ask with a file in hand: "is this face
 * mine, and is that voice really his?" No model is downloaded here and nothing is uploaded — what
 * runs are deterministic measurements on the bytes themselves: where the picture was re-compressed,
 * where the noise changes character, where the spectrum of the voice stops. Those are the traces a
 * face-swap or a cloned voice leaves behind, and they are also what an innocent re-encode leaves.
 *
 * So a signal never says "fake". It says what it measured, what it read from it, and when it lies.
 * The score is a weighted mean of those readings and the bands below are deliberately conservative:
 * the page would rather say "je ne sais pas" than accuse the wrong person.
 */

export type Verdict = "clean" | "traces" | "suspect";

/** One measurement: a number, what it means, and how much it should count. */
export type Signal = {
  id: string;
  /** the name a person reading the report understands */
  label: string;
  /** what is being measured, in one line */
  measures: string;
  /** the measurement, already formatted with its unit */
  value: string;
  /** what this reading usually means */
  reading: string;
  /** 0 = nothing here, 1 = this is what a manipulated file looks like */
  indicator: number;
  /** how much this one counts in the total (0…1, the total is a weighted mean) */
  weight: number;
  /** the honest limit of this signal — printed under it, never hidden */
  caveat?: string;
};

export type Group = {
  /** "image" · "voice" · "time" — a report of a video has several */
  id: string;
  title: string;
  signals: Signal[];
};

export type Verdict_ = {
  score: number;
  band: Verdict;
  line: string;
};

export type Analysis = {
  file: { name: string; size: number; type: string };
  kind: "image" | "video" | "audio";
  ms: number;
  groups: Group[];
  verdict: Verdict_;
  /** what the page could not look at, said out loud */
  notes: string[];
  /** pictures the browser drew from the analysis: a heat map, a spectrogram, a strip of frames */
  views: View[];
};

export type View = {
  id: string;
  title: string;
  caption: string;
  /** one picture, as a data URL (the heat map, the spectrogram) */
  src?: string;
  /** the frames the browser read, small, in order */
  thumbs?: string[];
  /** the same frames, coloured by what the measurements saw, with their score */
  frames?: { src: string; at: number; score: number }[];
};

export const BANDS: { upTo: number; band: Verdict; line: string }[] = [
  {
    upTo: 24,
    band: "clean",
    line: "Rien ici qui sorte de l'ordinaire. Ça ne prouve pas que le fichier est vrai — seulement qu'aucune de ces mesures ne s'est levée.",
  },
  {
    upTo: 54,
    band: "traces",
    line: "Des traces existent, mais elles ont des explications innocentes : un fichier passé par WhatsApp, un redimensionnement, un micro de téléphone. À vérifier à la source, pas à condamner ici.",
  },
  {
    upTo: 101,
    band: "suspect",
    line: "Plusieurs mesures se lèvent ensemble, et elles ne s'expliquent pas par une simple recompression. Ce n'est pas une preuve : c'est une raison de demander l'original et de regarder à la main.",
  },
];

export function verdictOf(signals: Signal[]): Verdict_ {
  const counted = signals.filter((signal) => signal.weight > 0);
  const total = counted.reduce((sum, signal) => sum + signal.weight, 0);
  if (!total) return { score: 0, band: "clean", line: BANDS[0]!.line };
  const mean = counted.reduce((sum, signal) => sum + signal.indicator * signal.weight, 0) / total;
  const score = Math.round(Math.min(1, Math.max(0, mean)) * 100);
  const band = BANDS.find((entry) => score < entry.upTo) ?? BANDS[BANDS.length - 1]!;
  return { score, band: band.band, line: band.line };
}

export const BAND_LABEL: Record<Verdict, string> = {
  clean: "rien de levé",
  traces: "des traces",
  suspect: "à vérifier",
};

/** clamp a measurement into the 0…1 the score wants */
export function between(value: number, low: number, high: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, (value - low) / (high - low)));
}

export function pct(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)} %`;
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
