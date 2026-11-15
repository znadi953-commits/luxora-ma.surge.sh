/* The voice side of /verify — the part that makes this different from the repository it came from.
 *
 * Dessa's detector looked at faces. A faked phone call has no face: it has a cloned voice, and a
 * cloned voice leaves its own traces. All of them are measurable on the samples, with no model:
 *
 *   · the spectrum stops — a vocoder or a TTS export keeps nothing above 11–16 kHz, while a real
 *     microphone still has air up there;
 *   · the pitch is too smooth — a human's F0 moves 4–6 % from one frame to the next; a vocoder's
 *     steps are half that;
 *   · the voice is too clean — the harmonic-to-noise ratio of a synthesiser is far steadier and
 *     higher than a throat's;
 *   · the rhythm is too flat — a human's loudness swings harder at syllable speed;
 *   · the silences are digital, and the floor is too steady — a room keeps breathing.
 *
 * Measured on our own two references (a TTS export and a human reading from LibriVox), the first
 * four separate them by a mile; the last four flag both, because a studio recording with noise
 * removal looks like a generator's floor. That is why each line says when it lies, and why the
 * score is a weighted mean rather than a verdict.
 *
 * None of that is proof. A phone call recorded over GSM produces several of these readings too.
 */

import { between, pct, round, type Signal } from "./types";

export type AudioFacts = {
  seconds: number;
  sampleRate: number;
  /** the rate written in the container's header, when the browser lets us see it */
  containerRate: number;
  channels: number;
  nyquist: number;
  peak: number;
  rms: number;
  dc: number;
  clipped: number;
  /** share of the analysed window that is exact zeros */
  digitalSilence: number;
  /** share of frames below −50 dBFS */
  quiet: number;
  floorDb: number;
  /** how much that floor moves over the file (standard deviation, dB) */
  floorSpreadDb: number;
  /** 95 % of the energy sits below this frequency */
  rolloff95: number;
  /** 99.9 % of the energy sits below this one: where the spectrum really ends */
  rolloff999: number;
  /** share of energy in the 12–16 kHz band — empty on a vocoder */
  topBand: number;
  /** mean harmonic-to-noise ratio over voiced frames (0…1) */
  hnr: number;
  /** the same, at the tenth percentile: the worst frames */
  hnrLow: number;
  /** mean frame-to-frame change of F0, as a share of F0 (jitter) */
  f0Step: number;
  /** how much of the file is voiced at all */
  voiced: number;
  /** energy at syllable speed (3–8 Hz) against slow swings (0.5–3 Hz) */
  modulation: number;
  /** 1.0 = the two channels are the same signal */
  stereo: number;
  /** share of frames that look like an inhale (quiet, noisy, high-band) */
  breath: number;
  spectrogram: string;
};

const WINDOW = 2048;
const HOP = 1024;
const PITCH_WINDOW = 1024;
const PITCH_HOP = 512;
const MAX_SECONDS = 24;

/** mono mixdown, trimmed to the analysed window */
export function monoOf(buffer: AudioBuffer): Float32Array {
  const length = Math.min(buffer.length, Math.floor(buffer.sampleRate * MAX_SECONDS));
  const out = new Float32Array(length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) out[i] += data[i]! / buffer.numberOfChannels;
  }
  return out;
}

/** The rate written in the file's own header — the browser resamples on decode, so the buffer
 *  cannot be asked. MP3, WAV and MP4/M4A only; anything else returns 0 and the report says so. */
export function containerRate(bytes: Uint8Array): number {
  /* WAV: "RIFF"…"WAVE" then the "fmt " chunk, sample rate at +12 of its data */
  if (bytes.length > 44 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    for (let i = 0; i + 30 < Math.min(bytes.length, 4096); i++) {
      if (bytes[i] === 0x66 && bytes[i + 1] === 0x6d && bytes[i + 2] === 0x74 && bytes[i + 3] === 0x20) {
        return (bytes[i + 12]! | (bytes[i + 13]! << 8) | (bytes[i + 14]! << 16) | (bytes[i + 15]! << 24)) >>> 0;
      }
    }
  }
  /* MP4 / M4A: find the audio sample entry and read its 16.16 sample rate */
  for (let i = 0; i + 40 < Math.min(bytes.length, 4096 * 64); i++) {
    if (bytes[i] === 0x6d && bytes[i + 1] === 0x70 && bytes[i + 2] === 0x34 && bytes[i + 3] === 0x61) {
      const at = i + 4 + 24;
      if (at + 3 < bytes.length) {
        const rate = ((bytes[at]! << 8) | bytes[at + 1]!) >>> 0;
        if (rate >= 8000 && rate <= 192000) return rate;
      }
    }
  }
  /* MP3: skip an ID3v2 tag, then read the first frame header */
  let start = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    start = 10 + ((bytes[6]! << 21) | (bytes[7]! << 14) | (bytes[8]! << 7) | bytes[9]!);
  }
  const RATES = [44100, 48000, 32000];
  for (let i = start; i + 4 < Math.min(bytes.length, start + 200000); i++) {
    if (bytes[i] !== 0xff || (bytes[i + 1]! & 0xe0) !== 0xe0) continue;
    const version = (bytes[i + 1]! >> 3) & 0x03; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const index = (bytes[i + 2]! >> 2) & 0x03;
    if (index === 3) continue;
    if (version === 3) return RATES[index]!;
    if (version === 2) return [22050, 24000, 16000][index]!;
    if (version === 0) return [11025, 12000, 8000][index]!;
  }
  return 0;
}

/** iterative radix-2 FFT, in place — 2048 points is all this page needs */
function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < size / 2; k++) {
        const a = start + k;
        const b = a + size / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
        const next = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = next;
      }
    }
  }
}

/** a frame's normalised power spectrum, plus the two numbers the pitch pass needs */
function spectrumOf(samples: Float32Array, start: number): { spectrum: Float32Array; rms: number; zcr: number; high: number } | null {
  if (start + WINDOW > samples.length) return null;
  const re = new Float32Array(WINDOW);
  const im = new Float32Array(WINDOW);
  let energy = 0;
  let zcr = 0;
  for (let i = 0; i < WINDOW; i++) {
    const value = samples[start + i]!;
    energy += value * value;
    if (i && Math.sign(value) !== Math.sign(samples[start + i - 1]!)) zcr++;
    re[i] = value * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1)));
  }
  fft(re, im);
  const bins = WINDOW / 2;
  const spectrum = new Float32Array(bins);
  let total = 0;
  let high = 0;
  for (let bin = 1; bin < bins; bin++) {
    const power = re[bin]! * re[bin]! + im[bin]! * im[bin]!;
    spectrum[bin] = power;
    total += power;
    if ((bin * 44100) / WINDOW > 8000) high += power;
  }
  return { spectrum, rms: Math.sqrt(energy / WINDOW), zcr: zcr / WINDOW, high: total ? high / total : 0 };
}

/** pitch and harmonicity by autocorrelation — the classic pair of measures behind jitter and HNR */
function pitchOf(samples: Float32Array, start: number, sampleRate: number): { f0: number; peak: number } {
  const minLag = Math.floor(sampleRate / 400);
  const maxLag = Math.floor(sampleRate / 70);
  if (start + PITCH_WINDOW + maxLag >= samples.length) return { f0: 0, peak: 0 };
  let mean = 0;
  for (let i = 0; i < PITCH_WINDOW; i += 2) mean += samples[start + i]!;
  mean /= PITCH_WINDOW / 2;
  let zero = 0;
  for (let i = 0; i < PITCH_WINDOW; i += 2) zero += (samples[start + i]! - mean) ** 2;
  if (zero / (PITCH_WINDOW / 2) < 1e-6) return { f0: 0, peak: 0 };
  let best = 0;
  let bestLag = 0;
  for (let lag = minLag; lag < maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < PITCH_WINDOW; i += 2) sum += (samples[start + i]! - mean) * (samples[start + i + lag]! - mean);
    const normalised = sum / zero;
    if (normalised > best) {
      best = normalised;
      bestLag = lag;
    }
  }
  return { f0: best > 0.35 && bestLag ? sampleRate / bestLag : 0, peak: best };
}

function quantile(values: number[], q: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

function spectrogramOf(frames: Float32Array[], sampleRate: number): string {
  const width = Math.min(900, Math.max(240, frames.length * 2));
  const height = 220;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#07090a";
  context.fillRect(0, 0, width, height);
  const top = Math.min(frames[0]?.length ?? 1, Math.round((12000 * WINDOW) / sampleRate));
  for (let x = 0; x < width; x++) {
    const spectrum = frames[Math.floor((x / width) * frames.length)];
    if (!spectrum) continue;
    for (let y = 0; y < height; y++) {
      const bin = Math.round((1 - y / height) * top);
      const db = 10 * Math.log10((spectrum[bin] ?? 0) + 1e-12);
      const level = Math.max(0, Math.min(1, (db + 90) / 75));
      if (level < 0.08) continue;
      context.fillStyle = `hsl(${Math.round(90 - level * 88)}, 90%, ${Math.round(12 + level * 46)}%)`;
      context.fillRect(x, y, 1, 1);
    }
  }
  const y8 = Math.round(height - (8000 / ((top * sampleRate) / WINDOW)) * height);
  if (y8 > 0 && y8 < height) {
    context.strokeStyle = "rgba(255,255,255,0.28)";
    context.setLineDash([3, 4]);
    context.beginPath();
    context.moveTo(0, y8);
    context.lineTo(width, y8);
    context.stroke();
  }
  return canvas.toDataURL("image/png");
}

export async function factsOfAudio(buffer: AudioBuffer, samples: Float32Array, container: number): Promise<AudioFacts> {
  const rate = buffer.sampleRate;

  /* ── the spectral pass ─────────────────────────────────────── */
  const spectra: Float32Array[] = [];
  const dbs: number[] = [];
  const zcrs: number[] = [];
  const highs: number[] = [];
  for (let start = 0; start + WINDOW <= samples.length; start += HOP) {
    const frame = spectrumOf(samples, start);
    if (!frame) break;
    spectra.push(frame.spectrum);
    dbs.push(20 * Math.log10(frame.rms + 1e-9));
    zcrs.push(frame.zcr);
    highs.push(frame.high);
  }

  /* each frame is normalised before the average: "what share of this frame's energy sits here".
     Without that, the loudest low-frequency frames decide the shape and the 95 % roll-off lands at
     500 Hz for every voice on earth. */
  const average = new Float32Array(WINDOW / 2);
  let useful = 0;
  for (const spectrum of spectra) {
    let sum = 0;
    for (let bin = 1; bin < average.length; bin++) sum += spectrum[bin] ?? 0;
    if (sum <= 0) continue;
    useful++;
    for (let bin = 1; bin < average.length; bin++) average[bin] = (average[bin] ?? 0) + (spectrum[bin] ?? 0) / sum;
  }
  if (useful) for (let bin = 1; bin < average.length; bin++) average[bin] = average[bin]! / useful;

  const hz = (bin: number) => (bin * rate) / WINDOW;
  const share = (low: number, high: number) => {
    let sum = 0;
    for (let bin = 1; bin < average.length; bin++) if (hz(bin) >= low && hz(bin) < high) sum += average[bin]!;
    return sum;
  };
  let totalEnergy = 0;
  for (let bin = 1; bin < average.length; bin++) totalEnergy += average[bin]!;
  const rolloffAt = (q: number) => {
    let running = 0;
    for (let bin = 1; bin < average.length; bin++) {
      running += average[bin]!;
      if (running >= totalEnergy * q) return hz(bin);
    }
    return hz(average.length - 1);
  };

  /* ── the pitch pass: jitter and harmonicity ────────────────── */
  const f0s: number[] = [];
  const peaks: number[] = [];
  for (let start = 0; start + PITCH_WINDOW <= samples.length; start += PITCH_HOP) {
    if (Math.sqrt(spectrumRms(samples, start)) < 0.02) continue; // 0.02 RMS: quieter frames say nothing
    const { f0, peak } = pitchOf(samples, start, rate);
    if (peak > 0.2) peaks.push(peak);
    if (f0 > 0) f0s.push(f0);
  }
  let stepSum = 0;
  let stepCount = 0;
  for (let i = 1; i < f0s.length; i++) {
    const a = f0s[i - 1]!;
    const b = f0s[i]!;
    if (Math.abs(a - b) < 80) {
      stepSum += Math.abs(a - b) / Math.max(a, b);
      stepCount++;
    }
  }

  /* ── the loudness envelope, at syllable speed ──────────────── */
  const envelope = dbs.map((db) => 10 ** (db / 20));
  const mean = envelope.reduce((a, b) => a + b, 0) / Math.max(1, envelope.length);
  const centred = envelope.map((value) => value - mean);
  const dt = HOP / rate;
  const bandEnergy = (low: number, high: number) => {
    const size = 1 << Math.ceil(Math.log2(Math.max(2, centred.length)));
    const re = new Float32Array(size);
    const im = new Float32Array(size);
    for (let i = 0; i < centred.length; i++) re[i] = centred[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (centred.length - 1)));
    fft(re, im);
    let sum = 0;
    for (let k = 1; k < size / 2; k++) {
      const frequency = k / (size * dt);
      if (frequency < low || frequency >= high) continue;
      sum += re[k]! * re[k]! + im[k]! * im[k]!;
    }
    return sum;
  };
  const slow = bandEnergy(0.5, 3);
  const fast = bandEnergy(3, 8);
  const modulation = slow > 0 ? fast / slow : 0;

  /* ── the levels ────────────────────────────────────────────── */
  let peak = 0;
  let sumSquares = 0;
  let dc = 0;
  let clipped = 0;
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i]!;
    peak = Math.max(peak, Math.abs(value));
    sumSquares += value * value;
    dc += value;
    if (Math.abs(value) >= 0.999) clipped++;
  }
  let digital = 0;
  for (let start = 0; start + HOP <= samples.length; start += HOP) {
    let silent = true;
    for (let i = start; i < start + HOP; i++) {
      if (samples[i] !== 0) {
        silent = false;
        break;
      }
    }
    if (silent) digital++;
  }

  const floorDb = quantile(dbs, 0.1);
  const nearFloor = dbs.filter((db) => db < floorDb + 3);
  const floorMean = nearFloor.reduce((a, b) => a + b, 0) / Math.max(1, nearFloor.length);
  const floorSpreadDb = Math.sqrt(nearFloor.reduce((a, b) => a + (b - floorMean) ** 2, 0) / Math.max(1, nearFloor.length));

  const breathFrames = dbs.filter((db, index) => db > -55 && db < -22 && zcrs[index]! > 0.12 && highs[index]! > 0.2).length;

  let stereo = 1;
  if (buffer.numberOfChannels > 1) {
    const a = buffer.getChannelData(0);
    const b = buffer.getChannelData(1);
    let sab = 0;
    let saa = 0;
    let sbb = 0;
    for (let i = 0; i < Math.min(a.length, samples.length); i += 4) {
      sab += a[i]! * b[i]!;
      saa += a[i]! * a[i]!;
      sbb += b[i]! * b[i]!;
    }
    stereo = saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 1;
  }

  return {
    seconds: samples.length / rate,
    sampleRate: rate,
    containerRate: container,
    channels: buffer.numberOfChannels,
    nyquist: rate / 2,
    peak,
    rms: Math.sqrt(sumSquares / Math.max(1, samples.length)),
    dc: dc / Math.max(1, samples.length),
    clipped: clipped / Math.max(1, samples.length),
    digitalSilence: digital / Math.max(1, Math.floor(samples.length / HOP)),
    quiet: dbs.filter((db) => db < -50).length / Math.max(1, dbs.length),
    floorDb,
    floorSpreadDb,
    rolloff95: rolloffAt(0.95),
    rolloff999: rolloffAt(0.999),
    topBand: share(12000, 16000),
    hnr: peaks.length ? peaks.reduce((a, b) => a + b, 0) / peaks.length : 0,
    hnrLow: quantile(peaks, 0.1),
    f0Step: stepCount ? stepSum / stepCount : 0,
    voiced: Math.min(1, f0s.length / Math.max(1, dbs.length)),
    modulation,
    stereo,
    breath: breathFrames / Math.max(1, dbs.filter((db) => db > -45).length),
    spectrogram: spectrogramOf(spectra, rate),
  };
}

function spectrumRms(samples: Float32Array, start: number): number {
  let sum = 0;
  for (let i = 0; i < PITCH_WINDOW; i++) sum += samples[start + i]! ** 2;
  return sum / PITCH_WINDOW;
}

export function audioSignals(facts: AudioFacts): Signal[] {
  const rate = facts.containerRate || facts.sampleRate;
  const container = rate > 0 ? `${(rate / 1000).toFixed(1)} kHz` : "inconnu";

  return [
    {
      id: "topband",
      label: "Le haut du spectre",
      measures: "l'énergie qui reste au-dessus de 12 kHz, et là où le spectre s'arrête vraiment",
      value: `12–16 kHz : ${pct(facts.topBand, 2)} · 99,9 % de l'énergie sous ${(facts.rolloff999 / 1000).toFixed(1)} kHz · fichier ${container}`,
      reading:
        facts.topBand < 0.0008
          ? "Rien au-dessus de 12 kHz : un vocodeur ou un export TTS coupe là. Un microphone dans une pièce laisse toujours un peu d'air à cette hauteur, même à faible niveau."
          : "Le spectre garde de l'air au-dessus de 12 kHz, comme une prise micro.",
      indicator: between(0.0015 - facts.topBand, 0, 0.0015) * 0.75 + between(13500 - facts.rolloff999, 0, 3200) * 0.25,
      weight: 0.24,
      caveat: "Un appel téléphonique, une visio, un message WhatsApp (8 kHz) coupent bien plus haut que ça. Sur un fichier à 16 kHz, ce signal ne dit rien du locuteur.",
    },
    {
      id: "hnr",
      label: "Netteté de la voix",
      measures: "le rapport harmonique/bruit des trames voisées, et son plancher",
      value: `HNR moyen ${round(facts.hnr, 2)} · dixième percentile ${round(facts.hnrLow, 2)}`,
      reading:
        facts.hnr > 0.66 && facts.hnrLow > 0.42
          ? "La voix est trop propre, et propre de façon égale : un synthétiseur tient cette régularité, une gorge non — un humain a des trames franchement moins harmonieuses."
          : "La voix a des irrégularités : des trames plus rugueuses que d'autres, comme une vraie gorge.",
      indicator: between(facts.hnr, 0.6, 0.78) * 0.6 + between(facts.hnrLow, 0.3, 0.62) * 0.4,
      weight: 0.2,
      caveat: "Un studio traité, une compression forte et un débruiteur de podcast lissent aussi ces trames. C'est la mesure la plus sensible au matériel.",
    },
    {
      id: "jitter",
      label: "Micro-variations de la hauteur",
      measures: "l'écart de F0 d'une trame à la suivante, sur les trames voisées",
      value: `${pct(facts.f0Step, 2)} · ${pct(facts.voiced, 0)} du fichier est voisé`,
      reading:
        facts.f0Step < 0.035
          ? "La hauteur glisse trop doucement d'une trame à l'autre : c'est la signature d'une prosodie générée, lissée par un modèle."
          : "La hauteur bouge comme une voix humaine : accents, hésitations, fins de phrase.",
      indicator: between(0.045 - facts.f0Step, 0, 0.028),
      weight: 0.18,
      caveat: "Une lecture très posée, un speaker professionnel, une voix de synthèse d'il y a vingt ans qui lit un texte sans respirer : la vraie parole calme ressemble parfois à ça.",
    },
    {
      id: "modulation",
      label: "Rythme de la voix",
      measures: "l'énergie des variations rapides (3–8 Hz) contre les lentes (0,5–3 Hz)",
      value: `rapport ${round(facts.modulation, 2)}`,
      reading:
        facts.modulation < 0.3
          ? "La voix varie surtout lentement : les syllabes s'enchaînent régulièrement, sans les à-coups d'une vraie diction."
          : "Les syllabes ont des à-coups irréguliers, comme dans une diction humaine.",
      indicator: between(0.34 - facts.modulation, 0, 0.16),
      weight: 0.12,
      caveat: "Une lecture monotone, ou une langue plus lente, donne un rythme très plat sans qu'il y ait de synthèse.",
    },
    {
      id: "silence",
      label: "Silences numériques",
      measures: "la part du fichier qui est exactement à zéro",
      value: pct(facts.digitalSilence, 2),
      reading:
        facts.digitalSilence > 0.03
          ? "Des passages sont exactement à zéro : une salle ne fait jamais ça, un logiciel si — silence inséré, bruit retiré, ou deux phrases générées collées."
          : "Les silences gardent un souffle : il y a une pièce derrière cet enregistrement.",
      indicator: between(facts.digitalSilence, 0.01, 0.12),
      weight: 0.08,
      caveat: "Un montage dans Audacity, un débruiteur, un export propre d'un micro USB donnent aussi des zéros exacts. C'est le faux positif le plus courant du lot.",
    },
    {
      id: "floor",
      label: "Sol de bruit",
      measures: "le niveau du silence, et de combien il bouge",
      value: `${round(facts.floorDb, 1)} dBFS · écart-type ${round(facts.floorSpreadDb, 2)} dB`,
      reading:
        facts.floorSpreadDb < 0.8 && facts.floorDb < -55
          ? "Le silence est trop stable et trop profond : un générateur, pas une pièce."
          : "Le bruit de fond respire comme celui d'un lieu réel.",
      indicator: facts.floorDb < -55 ? between(1.4 - facts.floorSpreadDb, 0, 1.2) * 0.9 : between(1.4 - facts.floorSpreadDb, 0, 1.2) * 0.3,
      weight: 0.08,
      caveat: "Un micro dans un studio traité, avec réduction de bruit, donne un plancher très stable et très bas.",
    },
    {
      id: "breath",
      label: "Souffle et respirations",
      measures: "la part de trames qui ressemblent à une inspiration",
      value: pct(facts.breath, 1),
      reading:
        facts.breath < 0.01 && facts.voiced > 0.25
          ? "Aucune respiration détectée : une voix parlée sans respirer est presque toujours générée, ou découpée."
          : "Des respirations ponctuent le fichier, comme dans une vraie prise.",
      indicator: facts.voiced > 0.25 ? between(0.03 - facts.breath, 0, 0.03) : 0,
      weight: 0.06,
      caveat: "Un montage qui enlève les respirations (très courant en pub) donne la même lecture.",
    },
    {
      id: "stereo",
      label: "Canaux",
      measures: "à quel point la gauche et la droite sont identiques",
      value: facts.channels === 1 ? "mono" : `corrélation ${round(facts.stereo, 4)}`,
      reading:
        facts.channels === 1
          ? "Fichier mono : normal pour une voix générée, un message vocal, ou un micro unique."
          : facts.stereo > 0.999
            ? "Les deux canaux sont identiques : un mono dupliqué, souvent signe d'un export de synthèse."
            : "Les canaux diffèrent, comme dans une prise en stéréo.",
      indicator: facts.channels > 1 ? between(facts.stereo, 0.995, 1) : 0.1,
      weight: 0.02,
      caveat: "Beaucoup d'interviews sont publiées en mono dupliqué sans que personne n'ait rien truqué.",
    },
    {
      id: "level",
      label: "Niveau et écrêtage",
      measures: "le pic et les échantillons au maximum",
      value: `pic ${round(facts.peak, 3)} · ${pct(facts.clipped, 3)} écrêtés`,
      reading:
        facts.clipped > 0.001
          ? "Des échantillons collent au maximum : saturation, souvent un mauvais rendu ou un ré-encodage brutal."
          : "Pas d'écrêtage : le niveau est propre.",
      indicator: between(facts.clipped, 0.0005, 0.01),
      weight: 0.02,
      caveat: "Une voix forte enregistrée trop près du micro sature aussi — c'est une faute de prise, pas un trucage.",
    },
  ];
}
