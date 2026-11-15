/* The shaper: a voice changer written here, from arithmetic.
 *
 * The article that came with the task lists open-source voice changers — programs to install. A voice
 * changer is not a program: it is a pitch, a tone and a little noise. So this file does the three
 * things those programs do, on the samples themselves, with no dependency and no download:
 *
 *   · PITCH, by WSOLA. Time-stretch the signal by the ratio, then read it back at the original speed:
 *     the length returns to where it was and the pitch moves by the interval. (Stretching by
 *     overlap-add with a waveform-similarity search, which is why it does not sound like a tape
 *     player being scrubbed.)
 *   · TONE, by two biquads — a low shelf and a high shelf — and, for the radio, a band and a soft
 *     clip. The same voice, in a different room.
 *   · BREATH, for the whisper: the envelope of the voice, with a band of noise under it instead of
 *     the tone.
 *
 * The characters below are the presets a person picks from. They are ours: no model, no engine, no
 * file to fetch — so they work in the browser, on a phone, and in a test that runs in node.
 */

export type Character = {
  id: string;
  label: string;
  /** Darija, one line */
  note: string;
  /** semitones: +12 is one octave up */
  semitones: number;
  /** how much the tone leans: + is brighter, − is warmer */
  tilt: number;
  /** mix of noise under the voice, 0…1 */
  whisper: number;
  /** soft clipping, 0…1 — the radio and the monster */
  drive: number;
  /** band limit, Hz: 0 means "leave it alone" */
  band: [number, number] | null;
};

export const CHARACTERS: Character[] = [
  { id: "3adi", label: "3adi", note: "bla taghyir — kif ma kan", semitones: 0, tilt: 0, whisper: 0, drive: 0, band: null },
  { id: "ghar9", label: "Ghar9 (deep)", note: "4 nwata l-te7t — sawt tqil", semitones: -4, tilt: -3, whisper: 0, drive: 0, band: null },
  { id: "walid", label: "Walid (child)", note: "sghir, 5 nwata l-fo9", semitones: 5, tilt: 2, whisper: 0, drive: 0, band: null },
  { id: "radio", label: "Radio", note: "b7al l-radio dyal l-7amra: 300–3 kHz", semitones: 0, tilt: 1, whisper: 0, drive: 0.35, band: [300, 3000] },
  { id: "whisper", label: "Whisper", note: "kayn hder b l-khafya, bla sawt", semitones: 0, tilt: 1, whisper: 0.9, drive: 0, band: [500, 5000] },
  { id: "monster", label: "Monster", note: "jdid: 7 nwata l-te7t o 7did", semitones: -7, tilt: -2, whisper: 0.15, drive: 0.6, band: [80, 4000] },
  { id: "robot", label: "Robot", note: "bla 7assasiya: 12 nwata l-fo9 o 9ta3", semitones: 12, tilt: 3, whisper: 0, drive: 0.5, band: [200, 3500] },
  { id: "telephone", label: "Telephone", note: "men telefon 9dim: 400–2500", semitones: 0, tilt: 2, whisper: 0, drive: 0.25, band: [400, 2500] },
];

export function character(id: string | null | undefined): Character {
  return CHARACTERS.find((row) => row.id === (id ?? "").toLowerCase()) ?? CHARACTERS[0]!;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/* ── measurements, so a change can be proved and not only described ──────────── */

/** Fundamental frequency by autocorrelation, in Hz (0 when the signal is silent). */
export function pitchOf(samples: Float32Array, sampleRate: number, from = 0, window = 4096): number {
  const start = Math.max(0, Math.min(from, samples.length - 64));
  const length = Math.min(window, samples.length - start);
  if (length < 64) return 0;
  const size = 1 << Math.ceil(Math.log2(length * 2));
  const a = new Float32Array(size);
  let energy = 0;
  for (let i = 0; i < length; i++) {
    a[i] = samples[start + i]!;
    energy += a[i]! * a[i]!;
  }
  if (energy / length < 1e-6) return 0;
  const minLag = Math.max(2, Math.floor(sampleRate / 1000));
  const maxLag = Math.min(size - 1, Math.floor(sampleRate / 50));
  let bestLag = 0;
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    let norm = 0;
    for (let i = 0; i + lag < length; i++) {
      sum += a[i]! * a[i + lag]!;
      norm += a[i + lag]! * a[i + lag]!;
    }
    const score = norm > 0 ? sum / Math.sqrt(norm) : 0;
    if (score > best) {
      best = score;
      bestLag = lag;
    }
  }
  return bestLag ? sampleRate / bestLag : 0;
}

/** Zero-crossing rate per second — a whisper crosses far more often than a tone. */
export function zcr(samples: Float32Array, sampleRate: number): number {
  let changes = 0;
  for (let i = 1; i < samples.length; i++) if ((samples[i - 1]! < 0) !== (samples[i]! < 0)) changes++;
  return samples.length > 1 ? (changes / samples.length) * sampleRate : 0;
}

export function rms(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!;
  return Math.sqrt(sum / Math.max(1, samples.length));
}

/** Spectral centroid, by Goertzel at twelve frequencies. Enough to prove that a tone moved — and
 *  stable, which a resonant filter at 12 kHz on a 24 kHz stream is not. */
export function centroid(samples: Float32Array, sampleRate: number): number {
  const length = Math.min(8192, samples.length);
  if (length < 64) return 0;
  const window = new Float32Array(length);
  for (let i = 0; i < length; i++) window[i] = samples[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1)));
  const probes = [100, 150, 220, 320, 470, 700, 1000, 1500, 2200, 3200, 4600, 6600];
  let weighted = 0;
  let total = 0;
  for (const hz of probes) {
    if (hz >= sampleRate / 2) continue;
    const k = 2 * Math.cos((2 * Math.PI * hz) / sampleRate);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < length; i++) {
      const s0 = window[i]! + k * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    const magnitude = s1 * s1 + s2 * s2 - k * s1 * s2;
    if (!Number.isFinite(magnitude) || magnitude <= 0) continue;
    weighted += hz * magnitude;
    total += magnitude;
  }
  return total > 0 ? weighted / total : 0;
}

/* ── the parts ──────────────────────────────────────────────────────────────── */

/** Time-stretch by `factor` (>1 = longer) with WSOLA: overlap-add plus a similarity search. */
export function timeStretch(input: Float32Array, factor: number): Float32Array {
  if (!(factor > 0) || Math.abs(factor - 1) < 1e-3) return input.slice();
  const frame = 1024;
  const hopOut = 256;
  const hopIn = Math.max(32, Math.round(hopOut / factor));
  const window = new Float32Array(frame);
  for (let i = 0; i < frame; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frame - 1));
  const outLength = Math.max(frame, Math.round(input.length * factor) + frame);
  const out = new Float32Array(outLength);
  const weight = new Float32Array(outLength);
  const search = 128;

  let inPos = 0;
  for (let outPos = 0; outPos + frame < outLength; outPos += hopOut) {
    /* where does this frame best continue what has already been written? */
    let bestOffset = 0;
    if (outPos > 0) {
      let best = -Infinity;
      for (let offset = -search; offset <= search; offset += 4) {
        const at = inPos + offset;
        if (at < 0 || at + 64 >= input.length) continue;
        let sum = 0;
        let norm = 0;
        for (let i = 0; i < 64; i++) {
          const reference = out[outPos + i] ?? 0;
          sum += reference * input[at + i]!;
          norm += input[at + i]! * input[at + i]!;
        }
        const score = norm > 0 ? sum / Math.sqrt(norm) : 0;
        if (score > best) {
          best = score;
          bestOffset = offset;
        }
      }
    }
    const start = clamp(inPos + bestOffset, 0, Math.max(0, input.length - frame - 1));
    for (let i = 0; i < frame; i++) {
      const at = outPos + i;
      if (at >= outLength) break;
      out[at] += (input[start + i] ?? 0) * window[i]!;
      weight[at] += window[i]!;
    }
    inPos += hopIn;
    if (inPos + frame >= input.length) break;
  }
  for (let i = 0; i < outLength; i++) if (weight[i]! > 1e-4) out[i]! /= weight[i]!;
  return out;
}

/** Pitch up or down by an interval, keeping the length. */
export function pitchShift(input: Float32Array, semitones: number): Float32Array {
  if (!semitones) return input.slice();
  const ratio = Math.pow(2, semitones / 12);
  const stretched = timeStretch(input, ratio);
  const out = new Float32Array(input.length);
  for (let i = 0; i < out.length; i++) {
    const at = i * ratio;
    const index = Math.floor(at);
    const frac = at - index;
    const a = stretched[index] ?? 0;
    const b = stretched[index + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/** One biquad shelf. `gain` in dB, + boosts the band above (or below) `hz`. */
function shelf(input: Float32Array, sampleRate: number, hz: number, gainDb: number, high: boolean): Float32Array {
  if (!gainDb) return input;
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * hz) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const S = 1;
  const alpha = (sin / 2) * Math.sqrt((A + 1 / A) * (1 / S - 1) + 2);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  if (high) {
    b0 = A * (A + 1 + (A - 1) * cos + twoSqrtAAlpha);
    b1 = -2 * A * (A - 1 + (A + 1) * cos);
    b2 = A * (A + 1 + (A - 1) * cos - twoSqrtAAlpha);
    a0 = A + 1 - (A - 1) * cos + twoSqrtAAlpha;
    a1 = 2 * (A - 1 - (A + 1) * cos);
    a2 = A + 1 - (A - 1) * cos - twoSqrtAAlpha;
  } else {
    b0 = A * (A + 1 - (A - 1) * cos + twoSqrtAAlpha);
    b1 = 2 * A * (A - 1 - (A + 1) * cos);
    b2 = A * (A + 1 - (A - 1) * cos - twoSqrtAAlpha);
    a0 = A + 1 + (A - 1) * cos + twoSqrtAAlpha;
    a1 = -2 * (A - 1 + (A + 1) * cos);
    a2 = A + 1 + (A - 1) * cos - twoSqrtAAlpha;
  }
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i]!;
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

/** One biquad, RBJ cookbook: a proper 2nd-order low-pass or high-pass (−12 dB/oct), which is what
 *  makes a telephone sound like a telephone instead of "a bit muffled". */
function biquad(input: Float32Array, sampleRate: number, hz: number, type: "low" | "high", q = 0.7071): Float32Array {
  const w0 = (2 * Math.PI * Math.min(hz, sampleRate / 2 - 1)) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (type === "low") {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = (1 - cos) / 2;
  } else {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = (1 + cos) / 2;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x0 = input[i]!;
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

/** A band limit, by a high-pass and a low-pass in series, with the level given back. */
function band(input: Float32Array, sampleRate: number, low: number, high: number): Float32Array {
  const limited = biquad(biquad(input, sampleRate, low, "high"), sampleRate, high, "low");
  /* a band loses level by construction; give it back so two characters can be compared by ear */
  const before = Math.sqrt(input.reduce((sum, value) => sum + value * value, 0) / Math.max(1, input.length));
  const after = Math.sqrt(limited.reduce((sum, value) => sum + value * value, 0) / Math.max(1, limited.length));
  if (after < 1e-6) return limited;
  const gain = before / after;
  for (let i = 0; i < limited.length; i++) limited[i]! *= gain;
  return limited;
}

/** How much of the signal lives above 3 kHz — the measurement a band limit changes. */
export function highEnergy(samples: Float32Array, sampleRate: number): number {
  const length = Math.min(8192, samples.length);
  if (length < 64) return 0;
  const window = new Float32Array(length);
  for (let i = 0; i < length; i++) window[i] = samples[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1)));
  let total = 0;
  for (const hz of [3200, 4600, 6600, 9000]) {
    if (hz >= sampleRate / 2) continue;
    const k = 2 * Math.cos((2 * Math.PI * hz) / sampleRate);
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < length; i++) {
      const s0 = window[i]! + k * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    const magnitude = s1 * s1 + s2 * s2 - k * s1 * s2;
    if (Number.isFinite(magnitude) && magnitude > 0) total += magnitude;
  }
  return total;
}

/** A deterministic noise source, so the same input twice is the same file twice. */
function noise(seed = 0x2545f491): () => number {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5;
    state >>>= 0;
    return (state / 0xffffffff) * 2 - 1;
  };
}

/** The whole shaper: one voice in, the same voice changed, out. */
export function shape(input: Float32Array, sampleRate: number, chosen: Character): Float32Array {
  let signal = pitchShift(input, chosen.semitones);
  if (chosen.tilt) signal = shelf(shelf(signal, sampleRate, 3000, chosen.tilt, true), sampleRate, 220, -chosen.tilt * 0.4, false);
  if (chosen.band) signal = band(signal, sampleRate, chosen.band[0], chosen.band[1]);
  if (chosen.whisper > 0) {
    const random = noise();
    const out = new Float32Array(signal.length);
    for (let i = 0; i < signal.length; i++) {
      const envelope = Math.abs(signal[i]!);
      /* the voice's own envelope with noise under it, and only a little of the tone */
      out[i] = signal[i]! * (1 - chosen.whisper) + random() * envelope * 1.6 * chosen.whisper;
    }
    signal = out;
  }
  if (chosen.drive > 0) {
    const gain = 1 + chosen.drive * 6;
    for (let i = 0; i < signal.length; i++) signal[i] = Math.tanh(signal[i]! * gain) / Math.tanh(gain);
  }
  /* never clip: a changed voice that distorts is not a professional one */
  let peak = 0;
  for (let i = 0; i < signal.length; i++) peak = Math.max(peak, Math.abs(signal[i]!));
  if (peak > 0.98) for (let i = 0; i < signal.length; i++) signal[i]! *= 0.98 / peak;
  return signal;
}

/** 16-bit mono PCM out of floats, for a WAV. */
export function toPcm16(samples: Float32Array): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const value = clamp(samples[i]!, -1, 1);
    data.writeInt16LE(Math.round(value * 32767), i * 2);
  }
  return data;
}

export function fromPcm16(data: Buffer): Float32Array {
  const length = Math.floor(data.length / 2);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = data.readInt16LE(i * 2) / 32768;
  return out;
}
