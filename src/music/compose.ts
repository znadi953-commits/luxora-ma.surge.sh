/* Music, composed here.
 *
 * The repo and the paper that started this are about an agent that understands a request and then
 * calls the right music model. Zin has no music model and will not pretend to: what it CAN do is
 * compose — a scale, a rhythm, a form and a plucked string are arithmetic and physics, and both run
 * on a serverless function with no GPU, no key and no queue.
 *
 * So this module is a small composer, not a model:
 *
 *   - a maqam (Hijaz, Rast, Bayati, Nahawand) or a plain minor/major, as semitone steps — the
 *     eastern scales are what make a piece sound like it comes from here rather than from a film
 *     trailer;
 *   - a form: an intro, a theme, a second theme, a return, an outro, chosen by seed;
 *   - melodic rules that keep it listenable: stepwise motion, a phrase that ends on the tonic or the
 *     fifth, a range a singer could actually sing;
 *   - a plucked string by Karplus-Strong (a delay line fed with noise — the physics of a real
 *     string), a soft pad, a frame drum, and a light room;
 *   - and a WAV, written byte by byte, so the result is a file the person keeps.
 *
 * Nothing is sampled and nothing is downloaded: the whole piece is computed from the maqam and the
 * seed, which also makes it reproducible — the same link plays the same music every time.
 */

export type Scale = "hijaz" | "rast" | "bayati" | "nahawand" | "minor" | "major";

/** Semitone steps from the tonic. The eastern ones are the reason a piece sounds local. */
export const SCALES: Record<Scale, number[]> = {
  /* 1, ♭2, 3, 4, 5, ♭6, 7 — the "hijaz" colour, the one everybody recognises */
  hijaz: [0, 1, 4, 5, 7, 8, 10],
  /* 1, 2, 3, 4, 5, 6, 7 — the calm one */
  rast: [0, 2, 4, 5, 7, 9, 11],
  /* 1, ♭2, ♭3, 4, 5, ♭6, 7 — the one that sounds like a story being told */
  bayati: [0, 1, 3, 5, 7, 8, 10],
  /* the minor every ear already knows */
  nahawand: [0, 2, 3, 5, 7, 8, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
};

export const SCALE_LABEL: Record<Scale, string> = {
  hijaz: "Hijaz — the eastern colour",
  rast: "Rast — calm and open",
  bayati: "Bayati — a story being told",
  nahawand: "Nahawand — the familiar minor",
  minor: "Minor",
  major: "Major",
};

/** Which scale a plain-language brief asks for. Sad, night, longing → an eastern minor; a wedding or
 *  a celebration → Rast or major. This is the "understanding" half of the idea: a wish, mapped. */
export function scaleFor(brief: string): Scale {
  const text = String(brief ?? "").toLowerCase();
  if (/(hijaz|hijazi|شرق|orient|andalus|andalou)/.test(text)) return "hijaz";
  if (/(bayati|bayat|story|hikaya|حكاية|nostalg|7nin|hannin)/.test(text)) return "bayati";
  if (/(wedding|3ars|عرس|celebrat|فرح|joy|happy|mabrouk|عيد|eid)/.test(text)) return "rast";
  if (/(sad|hazin|حزين|mourn|janaza|lament|nudba|dark|night|lil|ليل)/.test(text)) return "nahawand";
  if (/(calm|hadi|hadiya|هدوء|study|focus|sleep|nap|relax|iftar|ftour|فطور|ramadan|رمضان)/.test(text)) return "bayati";
  if (/(epic|trailer|hero|battle|معركة|action)/.test(text)) return "hijaz";
  if (/(bright|sbah|morning|صبح|kids|children|playful)/.test(text)) return "major";
  return "rast";
}

export type Note = {
  /** seconds from the start */
  at: number;
  /** seconds */
  length: number;
  /** MIDI number */
  midi: number;
  /** 0…1 */
  velocity: number;
  /** plucked string, pad, drum */
  voice: "pluck" | "pad" | "drum";
};

export type Composition = {
  scale: Scale;
  tonic: number;
  bpm: number;
  seconds: number;
  seed: number;
  notes: Note[];
  /** the sections, so the person can see the shape of what they asked for */
  form: { name: string; from: number; to: number }[];
  brief: string;
};

function rng(seed: number) {
  let value = seed >>> 0 || 1;
  return () => {
    /* xorshift32: the same seed gives the same piece on every machine, forever */
    value ^= value << 13;
    value >>>= 0;
    value ^= value >>> 17;
    value ^= value << 5;
    value >>>= 0;
    return value / 4294967296;
  };
}

const TONICS = [50, 52, 53, 55, 57, 60]; /* D3 … C4: a comfortable register for a plucked string */

/** Scales are written from the tonic up; a melody below it is the same scale an octave down. */
function degreeToMidi(scale: Scale, tonic: number, degree: number): number {
  const steps = SCALES[scale];
  const octave = Math.floor(degree / steps.length);
  const step = ((degree % steps.length) + steps.length) % steps.length;
  return tonic + steps[step] + octave * 12;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** The composer: a brief, a seed, a length — and a shape a person can hear. */
export function composeMusic(options: { brief?: string; scale?: Scale; seconds?: number; seed?: number; bpm?: number; tonic?: number } = {}): Composition {
  const brief = String(options.brief ?? "").slice(0, 200);
  const scale = options.scale && SCALES[options.scale] ? options.scale : scaleFor(brief);
  const seconds = clamp(Math.round(options.seconds ?? 24), 6, 45);
  const seed = (options.seed ?? Math.floor(Math.random() * 1_000_000)) >>> 0;
  const random = rng(seed);
  const bpm = clamp(Math.round(options.bpm ?? (scale === "hijaz" || scale === "nahawand" ? 78 : 92)), 50, 150);
  const tonic = clamp(Math.round(options.tonic ?? TONICS[Math.floor(random() * TONICS.length)]), 36, 72);
  const beat = 60 / bpm;

  /* the form: four to six sections, always opening and closing on the tonic */
  const names = ["intro", "theme", "answer", "theme (high)", "return", "outro"];
  const sections = seconds <= 12 ? 3 : seconds <= 24 ? 4 : 5;
  const slice = seconds / sections;
  const form = Array.from({ length: sections }, (_, index) => ({
    name: names[Math.min(names.length - 1, Math.round((index * (names.length - 1)) / Math.max(1, sections - 1)))],
    from: Number((index * slice).toFixed(2)),
    to: Number(((index + 1) * slice).toFixed(2)),
  }));

  const notes: Note[] = [];

  /* ── the drone: the tonic held underneath, so the ear has a floor ── */
  notes.push({ at: 0, length: seconds, midi: tonic - 12, velocity: 0.5, voice: "pad" });
  notes.push({ at: 0, length: seconds, midi: tonic - 5, velocity: 0.22, voice: "pad" });

  /* ── the drum: a maqsum-ish pattern, only where it helps ── */
  const drums = scale === "nahawand" ? 0.35 : 0.6;
  for (let time = 0; time < seconds - 0.2; time += beat / 2) {
    const position = Math.round((time / (beat / 2)) % 8);
    const strong = position === 0 || position === 3 || position === 6;
    const extra = position === 4 && scale !== "nahawand";
    if (random() > (strong ? 0.12 : extra ? 0.2 : 0.82) && random() < drums + 0.3) {
      notes.push({ at: Number(time.toFixed(3)), length: 0.18, midi: 36, velocity: strong ? 0.55 : 0.3, voice: "drum" });
    }
  }

  /* ── the melody: one phrase per section, ending on the tonic or the fifth ── */
  let degree = 0;
  for (const section of form) {
    /* an intro and an outro breathe; the middle sections carry the tune */
    const low = section.name === "theme (high)" ? 3 : 0;
    const high = section.name === "theme (high)" ? 9 : 7;
    let time = section.from;
    const phraseEnd = section.to - beat * 0.4;
    let steps = 0;
    while (time < phraseEnd) {
      const remaining = Math.abs(phraseEnd - time);
      /* step by step, with a leap now and then, and a landing on 1 or 5 at the end of a phrase */
      const motion = random();
      if (remaining < beat * 1.6) {
        degree = random() > 0.5 ? 0 : 4;
      } else if (motion < 0.22) {
        degree += random() > 0.5 ? 2 : -2;
      } else if (motion < 0.72) {
        degree += random() > 0.5 ? 1 : -1;
      } else if (motion < 0.86) {
        degree += random() > 0.5 ? 3 : -3;
      } else {
        degree += random() > 0.5 ? 4 : -4;
      }
      if (step_overflow(degree, low, high)) degree = clamp(degree, low, high);
      const length = [beat / 2, beat / 2, beat, beat * 1.5, beat * 2][Math.floor(random() * 5)];
      const midi = degreeToMidi(scale, tonic, degree);
      notes.push({
        at: Number(time.toFixed(3)),
        length: Number(Math.min(length, seconds - time).toFixed(3)),
        midi,
        velocity: 0.45 + random() * 0.4,
        voice: "pluck",
      });
      /* a third above on the long notes: two strings rather than one, like a real player */
      if (length >= beat && random() > 0.55) {
        notes.push({ at: Number((time + 0.01).toFixed(3)), length: Number(Math.min(length, seconds - time).toFixed(3)), midi: degreeToMidi(scale, tonic, degree + 2), velocity: 0.22, voice: "pluck" });
      }
      time += length;
      steps += 1;
      if (steps > 24) break;
    }
    /* the phrase closes on the tonic or the fifth, always */
    if (time < seconds - 0.4) {
      notes.push({ at: Number(time.toFixed(3)), length: beat * 2, midi: degreeToMidi(scale, tonic, random() > 0.4 ? 0 : 4), velocity: 0.4, voice: "pluck" });
    }
  }

  /* a final tonic, long, so the piece ends instead of stopping */
  notes.push({ at: Math.max(0, seconds - beat * 3), length: beat * 3, midi: tonic, velocity: 0.5, voice: "pluck" });

  return { scale, tonic, bpm, seconds, seed, notes, form, brief };
}

/** keep the melody inside the range without inventing a rule that is not there */
function step_overflow(degree: number, low: number, high: number): boolean {
  return degree < low || degree > high;
}

/* ── the instrument: a plucked string, a pad, a drum, one small room ─────────── */

const SAMPLE_RATE = 22_050;

function pluck(out: Float32Array, at: number, length: number, midi: number, velocity: number) {
  const frequency = 440 * Math.pow(2, (midi - 69) / 12);
  const period = Math.max(2, Math.round(SAMPLE_RATE / frequency));
  const buffer = new Float32Array(period);
  const random = rng(midi * 7919 + Math.round(at * 1000) + 13);
  for (let i = 0; i < period; i += 1) buffer[i] = random() * 2 - 1;
  const start = Math.round(at * SAMPLE_RATE);
  const total = Math.min(Math.round(length * (length < 0.3 ? 6 : 3.2) * SAMPLE_RATE), out.length - start, SAMPLE_RATE * 4);
  const decay = 0.9965 - Math.min(0.004, frequency / 500_000);
  let index = 0;
  for (let i = 0; i < total; i += 1) {
    const next = (index + 1) % period;
    const value = (buffer[index] + buffer[next]) * 0.5 * decay;
    buffer[index] = value;
    /* a pluck has an attack: the first 6 ms are louder before the string settles */
    const attack = i < 130 ? 0.55 + (i / 130) * 0.45 : 1;
    out[start + i] += value * velocity * 0.5 * attack;
    index = next;
  }
}

function pad(out: Float32Array, at: number, length: number, midi: number, velocity: number) {
  const frequency = 440 * Math.pow(2, (midi - 69) / 12);
  const start = Math.round(at * SAMPLE_RATE);
  const total = Math.min(Math.round(length * SAMPLE_RATE), out.length - start);
  const fadeIn = SAMPLE_RATE * 0.9;
  const fadeOut = SAMPLE_RATE * 1.2;
  for (let i = 0; i < total; i += 1) {
    const t = i / SAMPLE_RATE;
    /* two sines a hair apart, which beat slowly and sound like a bowed string */
    const value =
      Math.sin(2 * Math.PI * frequency * t) * 0.6 +
      Math.sin(2 * Math.PI * frequency * 1.0025 * t) * 0.4 +
      Math.sin(2 * Math.PI * frequency * 2 * t) * 0.12;
    const envelope = Math.min(1, i / fadeIn) * Math.min(1, (total - i) / fadeOut);
    out[start + i] += value * velocity * 0.24 * envelope;
  }
}

function drum(out: Float32Array, at: number, velocity: number) {
  const start = Math.round(at * SAMPLE_RATE);
  const total = Math.min(Math.round(SAMPLE_RATE * 0.16), out.length - start);
  const random = rng(start + 977);
  for (let i = 0; i < total; i += 1) {
    const t = i / SAMPLE_RATE;
    const body = Math.sin(2 * Math.PI * (110 - 40 * t * 4) * t) * Math.exp(-t * 26) * 0.6;
    const skin = (random() * 2 - 1) * Math.exp(-t * 60) * 0.4;
    out[start + i] += (body + skin) * velocity * 0.7;
  }
}

/** A short room: four comb delays, mixed back under the dry signal. Cheap, and it stops the piece
 *  sounding like it is being played in a spreadsheet. */
function room(out: Float32Array) {
  const taps = [0.017, 0.023, 0.031, 0.041];
  for (const tap of taps) {
    const delay = Math.round(tap * SAMPLE_RATE);
    for (let i = delay; i < out.length; i += 1) {
      out[i] += out[i - delay] * 0.22;
    }
  }
}

/** The whole thing, as samples in [-1, 1]. Deterministic: the same composition is the same audio. */
export function render(composition: Composition): Float32Array {
  const total = Math.round(composition.seconds * SAMPLE_RATE);
  const out = new Float32Array(total);
  for (const note of composition.notes) {
    if (note.at < 0 || note.at >= composition.seconds) continue;
    if (note.voice === "pluck") pluck(out, note.at, Math.max(0.05, note.length), note.midi, note.velocity);
    else if (note.voice === "pad") pad(out, note.at, Math.max(0.1, note.length), note.midi, note.velocity);
    else drum(out, note.at, note.velocity);
  }
  room(out);
  /* a gentle limiter instead of clipping: the loudest peak is scaled down, never squared off */
  let peak = 0;
  for (const value of out) peak = Math.max(peak, Math.abs(value));
  const gain = peak > 0.92 ? 0.92 / peak : 1;
  /* fade the first and last 30 ms so the file does not start or end with a click */
  const edge = Math.round(SAMPLE_RATE * 0.03);
  for (let i = 0; i < total; i += 1) {
    let value = out[i] * gain;
    if (i < edge) value *= i / edge;
    if (i > total - edge) value *= (total - i) / edge;
    out[i] = Math.max(-1, Math.min(1, value));
  }
  return out;
}

/** 16-bit mono PCM in a RIFF container — the file every player in the world opens. */
export function toWav(samples: Float32Array, sampleRate = SAMPLE_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i);
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); /* PCM */
  view.setUint16(22, 1, true); /* mono */
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(value * 32767), true);
  }
  return bytes;
}

/** One call from a brief to a file. */
export function musicFile(options: { brief?: string; scale?: Scale; seconds?: number; seed?: number; bpm?: number } = {}): { wav: Uint8Array; composition: Composition } {
  const composition = composeMusic(options);
  return { wav: toWav(render(composition)), composition };
}

/** What was made, in one line, for the person and for the agent. */
export function describeMusic(composition: Composition): string {
  const shape = composition.form.map((section) => `${section.name} ${section.from.toFixed(0)}–${section.to.toFixed(0)}s`).join(" · ");
  return `${SCALE_LABEL[composition.scale]} · ${composition.bpm} BPM · ${composition.seconds}s · seed ${composition.seed}\n${shape}`;
}

export function parseScale(value: unknown): Scale | undefined {
  const key = String(value ?? "").toLowerCase().trim();
  return key in SCALES ? (key as Scale) : undefined;
}
