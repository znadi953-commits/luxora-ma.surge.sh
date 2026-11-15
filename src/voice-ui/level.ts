"use client";

import { useCallback, useRef } from "react";

/* The real level of whatever is playing, for anything that has to move with it.
 *
 * A waveform drawn from a timer is decoration; a waveform drawn from an AnalyserNode is a picture of
 * the sound. The difference matters on this page more than anywhere: the whole claim of the voice
 * studio is that the voice in the speaker is the voice you picked, so the thing that reacts has to
 * be listening to that speaker.
 *
 * One element, one context: a MediaElementSource may only be created once per element, so the
 * analyser is cached against the element it was made for. Nothing starts before a real click (a
 * browser will not let it), and nothing is created at all until `read()` is called after a play.
 */

type Meter = { ctx: AudioContext; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> };

export function useAudioLevel(ref: React.RefObject<HTMLAudioElement | null>) {
  const meter = useRef<Meter | null>(null);
  const bound = useRef<HTMLAudioElement | null>(null);

  const ensure = useCallback(() => {
    const element = ref.current;
    if (!element) return null;
    if (meter.current && bound.current === element) return meter.current;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      const source = ctx.createMediaElementSource(element);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      meter.current = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount) };
      bound.current = element;
      return meter.current;
    } catch {
      /* an element that already has a source, or a browser that refuses: fall back to silence
         rather than to a lie — the picture then just breathes on its own pace */
      return null;
    }
  }, [ref]);

  /** 0…1, loudness of what is in the speaker right now. */
  const read = useCallback(() => {
    const current = meter.current;
    if (!current) return 0;
    if (current.ctx.state === "suspended") void current.ctx.resume();
    current.analyser.getByteFrequencyData(current.data);
    let sum = 0;
    for (let index = 0; index < current.data.length; index += 1) sum += current.data[index] ?? 0;
    const average = sum / current.data.length / 255;
    /* speech sits low on a linear scale; a square root is the usual ear-shaped correction */
    return Math.min(1, Math.sqrt(average) * 1.9);
  }, []);

  return { ensure, read };
}
