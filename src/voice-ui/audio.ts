"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* Browser-side audio helpers for the voice tools. Any audio or video file the
   browser can play is decoded here, mixed to mono at 16 kHz (what Whisper
   listens at) and sent in pieces of under two minutes, so long recordings fit
   the 4.5 MB a request may carry. Nothing heavy runs on the server. */

export const WHISPER_RATE = 16_000;
const PIECE_SECONDS = 110;
export const MAX_MEDIA_BYTES = 200 * 1024 * 1024;
export const MAX_MEDIA_SECONDS = 30 * 60;

export type Segment = { start: number; end: number; text: string };
export type Transcript = { text: string; segments: Segment[]; language: string; duration: number };

export async function decodeToMono(file: Blob, rate = WHISPER_RATE): Promise<Float32Array> {
  if (file.size > MAX_MEDIA_BYTES) throw new Error("This file is too big (200 MB at most).");
  const data = await file.arrayBuffer();
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const context = new Context();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(data);
  } catch {
    throw new Error("This browser cannot read the sound of that file — try an MP3, M4A, WAV or MP4.");
  } finally {
    void context.close();
  }
  if (decoded.duration > MAX_MEDIA_SECONDS) throw new Error("That recording is longer than 30 minutes — cut it into parts.");
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

export function encodeWav(samples: Float32Array, rate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0, offset = 44; i < samples.length; i++, offset += 2) {
    const value = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(offset, value < 0 ? value * 0x8000 : value * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Cut points every ~110 s, moved to the quietest moment nearby so no word is split. */
function cutPoints(samples: Float32Array, rate: number): number[] {
  const points = [0];
  const frame = Math.round(rate * 0.1);
  for (let target = PIECE_SECONDS * rate; target < samples.length - rate * 5; target = points.at(-1)! + PIECE_SECONDS * rate) {
    let best = target;
    let quietest = Number.POSITIVE_INFINITY;
    for (let at = target - 10 * rate; at <= target - frame; at += frame) {
      let sum = 0;
      for (let i = at; i < at + frame; i++) sum += samples[i]! * samples[i]!;
      if (sum < quietest) {
        quietest = sum;
        best = at + Math.round(frame / 2);
      }
    }
    points.push(best);
  }
  return points;
}

export async function transcribeAudio(
  file: Blob,
  options: { language: string; model: string; task: string },
  onProgress: (message: string) => void,
  signal?: AbortSignal,
): Promise<Transcript> {
  onProgress("Reading the sound…");
  let samples: Float32Array | null = null;
  try {
    samples = await decodeToMono(file);
  } catch (decodeErr) {
    /* Certains navigateurs (Safari iOS/macOS, WebM MediaRecorder court) échouent dans decodeAudioData
       alors que le fichier brut (< 4 Mo) est parfaitement lisible par Whisper et Gemini côté serveur. */
    if (file.size > 0 && file.size <= 4_200_000) {
      onProgress("Listening…");
      const ext = /mp4|m4a/i.test(file.type) ? "m4a" : /ogg/i.test(file.type) ? "ogg" : /wav/i.test(file.type) ? "wav" : "webm";
      const form = new FormData();
      form.append("file", file, `voice.${ext}`);
      form.append("language", options.language);
      form.append("model", options.model);
      form.append("task", options.task);
      const response = await fetch("/api/voice/transcribe", { method: "POST", body: form, signal });
      const json = (await response.json().catch(() => ({}))) as Partial<Transcript> & { error?: string };
      if (!response.ok) throw new Error(json.error || `Speech to text failed (${response.status})`);
      return {
        text: (json.text ?? "").trim(),
        segments: json.segments ?? [],
        language: json.language ?? "",
        duration: Number(json.duration) || 0,
      };
    }
    throw decodeErr;
  }

  // Silence gate côté navigateur : évite de facturer ou d'halluciner sur un micro muet
  let sumSq = 0;
  const stride = Math.max(1, Math.floor(samples.length / 4000));
  let count = 0;
  for (let i = 0; i < samples.length; i += stride) {
    const s = samples[i]!;
    sumSq += s * s;
    count++;
  }
  if (!count || Math.sqrt(sumSq / count) < 0.002) {
    return { text: "", segments: [], language: "", duration: samples.length / WHISPER_RATE };
  }

  const points = cutPoints(samples, WHISPER_RATE);
  const segments: Segment[] = [];
  const texts: string[] = [];
  let language = "";
  for (let index = 0; index < points.length; index++) {
    const from = points[index]!;
    const to = points[index + 1] ?? samples.length;
    onProgress(points.length > 1 ? `Listening… part ${index + 1} of ${points.length}` : "Listening…");
    const form = new FormData();
    form.append("file", encodeWav(samples.subarray(from, to), WHISPER_RATE), `part-${index + 1}.wav`);
    form.append("language", options.language);
    form.append("model", options.model);
    form.append("task", options.task);
    const response = await fetch("/api/voice/transcribe", { method: "POST", body: form, signal });
    const json = (await response.json().catch(() => ({}))) as Partial<Transcript> & { error?: string };
    if (!response.ok) throw new Error(json.error || `Speech to text failed (${response.status})`);
    const offset = from / WHISPER_RATE;
    if (json.text) texts.push(json.text.trim());
    language ||= json.language ?? "";
    for (const segment of json.segments ?? []) segments.push({ start: segment.start + offset, end: segment.end + offset, text: segment.text });
  }
  return { text: texts.join(" ").trim(), segments, language, duration: samples.length / WHISPER_RATE };
}

export function clock(seconds: number, withMs = false): string {
  const total = Math.max(0, seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const ms = Math.round((total - Math.floor(total)) * 1000);
  const pad = (value: number, size = 2) => String(value).padStart(size, "0");
  if (withMs) return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function toSrt(segments: Segment[]): string {
  return segments.map((segment, index) => `${index + 1}\n${clock(segment.start, true)} --> ${clock(segment.end, true)}\n${segment.text}\n`).join("\n");
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the recording"));
    reader.readAsDataURL(blob);
  });
}

/** Microphone recording with MediaRecorder (WebM/Opus, or MP4 on Safari) + live RMS level. */
export function useRecorder(maxSeconds = 600) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);
  const discarded = useRef(false);
  const resolver = useRef<((blob: Blob | null) => void) | null>(null);

  const cleanup = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    if (audioCtx.current) {
      void audioCtx.current.close().catch(() => undefined);
      audioCtx.current = null;
    }
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
    setLevel(0);
    setRecording(false);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback((): Promise<Blob | null> => {
    const active = recorder.current;
    if (!active || active.state === "inactive") return Promise.resolve(null);
    discarded.current = false;
    return new Promise((resolve) => {
      resolver.current = resolve;
      try {
        if (active.state === "recording") active.requestData();
      } catch {
        /* ignore if browser disallows requestData right before stop */
      }
      active.stop();
    });
  }, []);

  const cancel = useCallback(() => {
    const active = recorder.current;
    discarded.current = true;
    chunks.current = [];
    if (!active || active.state === "inactive") {
      cleanup();
      return;
    }
    active.stop();
  }, [cleanup]);

  const start = useCallback(async () => {
    setError("");
    discarded.current = false;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(
        window.isSecureContext
          ? "Ce navigateur ne peut pas enregistrer — ouvrez le site directement dans Chrome, Safari ou Edge à jour."
          : "Le micro exige une page sécurisée (HTTPS) ouverte directement dans le navigateur.",
      );
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((candidate) => MediaRecorder.isTypeSupported(candidate));
      const media = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      media.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      media.onstop = () => {
        const blob = !discarded.current && chunks.current.length ? new Blob(chunks.current, { type: media.mimeType || type || "audio/webm" }) : null;
        cleanup();
        resolver.current?.(blob);
        resolver.current = null;
      };
      recorder.current = media;
      media.start(250);
      setSeconds(0);
      setRecording(true);

      // Mesure d'intensité en direct via Web Audio AnalyserNode
      try {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctor) {
          const ctx = new Ctor();
          audioCtx.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i]! - 128) / 128;
              sum += v * v;
            }
            const rms = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
            setLevel((prev) => prev * 0.55 + rms * 0.45);
            raf.current = requestAnimationFrame(tick);
          };
          raf.current = requestAnimationFrame(tick);
        }
      } catch {
        /* fallback : animation CSS si Web Audio indisponible */
      }

      const began = Date.now();
      timer.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - began) / 1000);
        setSeconds(elapsed);
        if (elapsed >= maxSeconds) void stop();
      }, 250);
      return true;
    } catch (caught) {
      cleanup();
      const name = caught instanceof Error ? caught.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setError("Micro refusé — autorisez le microphone dans la barre d'adresse (🔒), ou ouvrez la page directement dans un nouvel onglet.");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setError("Aucun microphone détecté sur cet appareil — branchez un micro ou un casque, puis réessayez.");
      } else if (name === "NotReadableError" || name === "AbortError") {
        setError("Le micro est déjà occupé par une autre application — fermez-la puis réessayez.");
      } else {
        setError("Impossible de démarrer le microphone sur ce navigateur — essayez Chrome, Safari ou Edge à jour.");
      }
      return false;
    }
  }, [cleanup, maxSeconds, stop]);

  return { recording, seconds, level, error, start, stop, cancel };
}
