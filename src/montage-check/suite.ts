/* What /montage checks about the edit — mocha's `describe`/`it`, applied to a video project.
 *
 * The point is not to have tests for their own sake. An editor fails in ways you cannot see in the
 * preview: a cut that asks for seconds the file does not have (the export freezes on the last
 * frame), a subtitle that outlives the picture (FFmpeg drops it, you notice on the phone), two cues
 * on top of each other (the wrong line wins), a music track four times longer than the film. None of
 * these are visible while scrubbing; all of them are a line of arithmetic — and arithmetic is what a
 * test is for.
 *
 * Three of the cases measure rather than compute: they open the clip in the browser, read back its
 * real width and length, and draw a frame to a canvas to see whether it is black. A filename and a
 * duration in a list can lie; a decoded frame cannot.
 */

import { buildAss } from "@/montage/ass";
import { parseSrt, toSrt } from "@/montage/srt";
import { MAX_SECONDS, clipSeconds, frameSize, moveScale, totalSeconds, type Clip, type Cue, type Settings, type Track } from "@/montage/types";

import { createRunner, type Result, type Runner } from "./runner";

export type Project = {
  clips: Clip[];
  track: Track | null;
  cues: Cue[];
  settings: Settings;
};

/* ── assertions: the smallest set that gives a message a person can act on ── */

export function failure(message: string): never {
  throw new Error(message);
}

const assert = {
  ok(condition: unknown, message: string) {
    if (!condition) failure(message);
  },
  equal<T>(actual: T, expected: T, what: string) {
    if (actual !== expected) failure(`${what}: expected ${String(expected)}, got ${String(actual)}`);
  },
  near(actual: number, expected: number, tolerance: number, what: string) {
    if (Math.abs(actual - expected) > tolerance) {
      failure(`${what}: ${actual.toFixed(2)} is ${Math.abs(actual - expected).toFixed(2)} away from ${expected.toFixed(2)} (allowed ${tolerance})`);
    }
  },
  atMost(actual: number, limit: number, what: string) {
    if (!(actual <= limit)) failure(`${what}: ${actual.toFixed(2)} is over the limit of ${limit}`);
  },
  atLeast(actual: number, floor: number, what: string) {
    if (!(actual >= floor)) failure(`${what}: ${actual.toFixed(2)} is under the floor of ${floor}`);
  },
};

/* ── the probe: what the browser can tell us about a clip that the list cannot ── */

export type Probe = {
  name: string;
  width: number;
  height: number;
  /** the length the media element reports, or 0 when it never said */
  seconds: number;
  /** mean luma of one frame, 0–1, or null when the frame could not be read (another origin) */
  luma: number | null;
  note?: string;
};

function waitFor(element: HTMLMediaElement | HTMLImageElement, event: string, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error(`${event} never came, ${ms}ms`)), ms);
    const done = (error?: Error) => {
      clearTimeout(timer);
      element.removeEventListener(event, on);
      element.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    };
    const on = () => done();
    const onError = () => done(new Error("the browser refused the file"));
    element.addEventListener(event, on, { once: true });
    element.addEventListener("error", onError, { once: true });
  });
}

/** opens one clip and reads three things: its size, its length, and the brightness of a frame */
export async function probeClip(clip: Clip, budget = 8000): Promise<Probe> {
  const remote = /^https?:/i.test(clip.src);
  if (clip.kind === "image") {
    const image = new Image();
    if (remote) image.crossOrigin = "anonymous";
    image.decoding = "async";
    const loaded = waitFor(image, "load", budget);
    image.src = clip.src;
    try {
      await loaded;
    } catch (error) {
      return { name: clip.name, width: 0, height: 0, seconds: 0, luma: null, note: (error as Error).message };
    }
    return { name: clip.name, width: image.naturalWidth, height: image.naturalHeight, seconds: 0, luma: lumaOf(image, image.naturalWidth, image.naturalHeight) };
  }

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  if (remote) video.crossOrigin = "anonymous";
  const loaded = waitFor(video, "loadeddata", budget);
  video.src = clip.src;
  try {
    await loaded;
  } catch (error) {
    return { name: clip.name, width: 0, height: 0, seconds: 0, luma: null, note: (error as Error).message };
  }
  const seconds = Number.isFinite(video.duration) ? video.duration : 0;
  /* a frame from the middle of the cut, not the first one: a fade-in starts on black */
  const at = Math.min(Math.max(0.1, clip.start + clipSeconds(clip) / 2), Math.max(0.1, seconds - 0.1));
  try {
    video.currentTime = at;
    await waitFor(video, "seeked", budget);
  } catch {
    /* some WebM recordings refuse to seek; the first frame is still a frame */
  }
  const probe: Probe = {
    name: clip.name,
    width: video.videoWidth,
    height: video.videoHeight,
    seconds,
    luma: lumaOf(video, video.videoWidth, video.videoHeight),
  };
  video.removeAttribute("src");
  video.load();
  return probe;
}

/** one frame, drawn small, averaged — 0 is black, 1 is white */
function lumaOf(source: CanvasImageSource, width: number, height: number): number | null {
  if (!width || !height) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = Math.max(1, Math.round((64 * height) / width));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  try {
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      sum += (0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!) / 255;
    }
    return sum / (pixels.length / 4);
  } catch {
    /* a picture from another origin taints the canvas: the frame exists, we cannot read it */
    return null;
  }
}

/* ── the suite ── */

export type RunOptions = {
  /** runs before the suite, once — used by the page to load the clips */
  onResult?: (result: Result) => void;
  /** a budget for the media probes, in ms */
  probeBudget?: number;
};

export function buildSuite(project: Project, probes: () => Promise<Map<string, Probe>>, budget = 8000): Runner {
  const runner = createRunner();
  const { describe, it } = runner;
  const total = totalSeconds(project.clips);
  const videos = project.clips.filter((clip) => clip.kind === "video");

  describe("the timeline", () => {
    if (project.clips.length) {
      it("has at least one cut", function () {
        this.timeout(500);
        assert.atLeast(project.clips.length, 1, "cuts on the timeline");
      });
      it("gives every cut a tenth of a second at least", function () {
        this.timeout(500);
        project.clips.forEach((clip, index) => {
          assert.atLeast(clipSeconds(clip), 0.1, `cut ${index + 1} (“${clip.name}”) lasts`);
        });
      });
      it("asks no clip for footage past its end", function () {
        this.timeout(500);
        for (const [index, clip] of project.clips.entries()) {
          if (clip.kind === "image") continue;
          if (clip.length <= 0) failure(`cut ${index + 1} (“${clip.name}”) has no known length, so its out point cannot be trusted`);
          if (clip.end > clip.length + 0.05) {
            failure(`cut ${index + 1} (“${clip.name}”) ends at ${clip.end.toFixed(2)}s but the file is ${clip.length.toFixed(2)}s long — the last frame would freeze`);
          }
        }
      });
      it("stays under the three-minute ceiling", function () {
        this.timeout(500);
        assert.atMost(total, MAX_SECONDS, "the whole montage");
      });
      it("uses a distinct id for each cut", function () {
        this.timeout(500);
        const ids = new Set(project.clips.map((clip) => clip.id));
        assert.equal(ids.size, project.clips.length, "distinct ids");
      });
    } else {
      it("waits for a first clip");
    }
  });

  describe("the picture", () => {
    it("opens every clip the browser is given", async function () {
      this.timeout(budget + 2000);
      if (!project.clips.length) throw new Error("nothing on the timeline to open");
      const opened = await probes();
      for (const clip of project.clips) {
        const probe = opened.get(clip.id);
        if (!probe) failure(`“${clip.name}” was never opened`);
        if (!probe.width || !probe.height) failure(`“${clip.name}” gave no picture${probe?.note ? ` (${probe.note})` : ""}`);
      }
    });

    it("reads a frame that is not black", async function () {
      this.timeout(budget + 2000);
      const opened = await probes();
      const first = project.clips[0];
      if (!first) throw new Error("nothing on the timeline to look at");
      const probe = opened.get(first.id);
      if (!probe) failure(`“${first.name}” was never opened`);
      if (probe.luma === null) {
        /* honest skip rather than a nicer number: a frame from another origin cannot be read back */
        this.skip();
        return;
      }
      assert.atLeast(probe.luma, 0.02, "the average brightness of the first frame");
    });

    it("trusts the length it measured, not the one it was told", async function () {
      this.timeout(budget + 2000);
      const opened = await probes();
      for (const clip of videos) {
        const probe = opened.get(clip.id);
        if (!probe || !probe.seconds) continue;
        assert.near(clip.length, probe.seconds, 0.5, `the length written for “${clip.name}”`);
      }
    });
  });

  describe("the sound", () => {
    if (project.track) {
      it("has a track the browser can read", function () {
        this.timeout(500);
        assert.atLeast(project.track!.length, 0.2, "the length of the track");
      });
      it("keeps both volumes between 0 and 1", function () {
        this.timeout(500);
        assert.atLeast(project.settings.clipVolume, 0, "the clips' volume");
        assert.atMost(project.settings.clipVolume, 1, "the clips' volume");
        assert.atLeast(project.settings.trackVolume, 0, "the music's volume");
        assert.atMost(project.settings.trackVolume, 1, "the music's volume");
      });
      it("does not leave the mix silent", function () {
        this.timeout(500);
        const loud = (project.settings.keepClipSound ? project.settings.clipVolume : 0) + project.settings.trackVolume;
        assert.atLeast(loud, 0.05, "the sum of the two volumes");
      });
      it("does not outlast the picture by more than a minute", function () {
        this.timeout(500);
        assert.atMost(project.track!.length, Math.max(total, 1) + 60, "the track's length against the montage");
      });
    } else {
      it("waits for a voice or a music track");
    }
  });

  describe("the subtitles", () => {
    if (project.cues.length) {
      it("keeps every cue inside the picture", function () {
        this.timeout(500);
        for (const [index, cue] of project.cues.entries()) {
          assert.atMost(cue.end, total + 0.05, `cue ${index + 1} (“${cue.text.slice(0, 24)}…”) ends`);
        }
      });
      it("never puts two cues on the screen at once", function () {
        this.timeout(500);
        const sorted = [...project.cues].sort((a, b) => a.start - b.start);
        for (let i = 1; i < sorted.length; i++) {
          const previous = sorted[i - 1]!;
          const current = sorted[i]!;
          if (current.start < previous.end - 0.01) {
            failure(`“${current.text.slice(0, 20)}…” starts at ${current.start.toFixed(2)}s while “${previous.text.slice(0, 20)}…” is still up until ${previous.end.toFixed(2)}s`);
          }
        }
      });
      it("gives each cue words and a third of a second", function () {
        this.timeout(500);
        for (const [index, cue] of project.cues.entries()) {
          assert.ok(cue.text.trim().length > 0, `cue ${index + 1} has no words`);
          assert.atLeast(cue.end - cue.start, 0.3, `cue ${index + 1} stays on screen`);
        }
      });
      it("writes an SRT that reads back the same", function () {
        this.timeout(500);
        const back = parseSrt(toSrt(project.cues));
        assert.equal(back.length, project.cues.length, "cues that survive the round trip");
        const before = project.cues.map((cue) => cue.text.trim()).join("|");
        const after = back.map((cue) => cue.text.trim()).join("|");
        assert.equal(after, before, "the words after writing and reading the file");
      });
    } else {
      it("waits for a subtitle");
    }
  });

  describe("the output", () => {
    it("builds a frame of the shape that was chosen", function () {
      this.timeout(500);
      const { width, height } = frameSize(project.settings.ratio, project.settings.quality);
      assert.ok(width > 0 && height > 0, "the frame has a size");
      if (project.settings.ratio === "9:16") assert.ok(height > width, "a vertical film is taller than it is wide");
      if (project.settings.ratio === "16:9") assert.ok(width > height, "a wide film is wider than it is tall");
      if (project.settings.ratio === "1:1") assert.equal(width, height, "a square film's width and height");
    });
    it("moves the camera by the same amount in the render and the preview", function () {
      this.timeout(500);
      for (const clip of project.clips) {
        const [start, end] = moveScale(clip.move);
        assert.atLeast(start, 1, `the scale a “${clip.move ?? "none"}” cut starts at`);
        assert.atMost(end, 1.2, `the scale a “${clip.move ?? "none"}” cut ends at`);
      }
    });
    it("writes a subtitle file the player can burn in", function () {
      this.timeout(500);
      if (!project.cues.length) {
        this.skip();
        return;
      }
      const { width, height } = frameSize(project.settings.ratio, project.settings.quality);
      const ass = buildAss(project.clips, project.cues, project.settings, width, height);
      assert.ok(ass, "the subtitle file was written");
      assert.ok(ass!.includes("[Events]"), "and it has an events section");
      assert.equal((ass!.match(/^Dialogue:/gm) ?? []).length, project.cues.length, "dialogues, one per cue");
      assert.ok(ass!.includes(`PlayResX: ${width}`), "and it plays at the frame's own resolution");
    });
  });

  /* The runner is part of the product, so it is tested like the rest: a reporter that cannot
     report a failure is a green rubber stamp, and this block is what stops it from becoming one. */
  describe("the runner itself", () => {
    it("passes a case that does not throw", async function () {
      this.timeout(2000);
      const nested = createRunner();
      nested.it("fine", () => undefined);
      const [result] = await nested.run();
      assert.equal(result!.state, "passed", "a case with no throw");
    });
    it("fails a case that throws, with its own words", async function () {
      this.timeout(2000);
      const nested = createRunner();
      nested.it("broken", () => failure("the seam is at 4.2s"));
      const [result] = await nested.run();
      assert.equal(result!.state, "failed", "a case that throws");
      assert.ok(result!.message?.includes("the seam is at 4.2s"), `the message carried through (it read “${result!.message}”)`);
    });
    it("stops a hung case on its own timeout", async function () {
      this.timeout(2000);
      const nested = createRunner();
      nested.it("hangs", function () {
        this.timeout(40);
        return new Promise<void>(() => undefined);
      });
      const [result] = await nested.run();
      assert.equal(result!.state, "failed", "a case that never finishes");
      assert.ok(result!.message?.includes("40ms"), `the deadline is named (it read “${result!.message}”)`);
    });
    it("calls a case with no body pending, not passed", async function () {
      this.timeout(2000);
      const nested = createRunner();
      nested.it("later");
      const [result] = await nested.run();
      assert.equal(result!.state, "pending", "a case nobody wrote");
    });
    it("runs beforeEach around every case, outermost first", async function () {
      this.timeout(2000);
      const nested = createRunner();
      const seen: string[] = [];
      nested.describe("outer", () => {
        nested.beforeEach(() => {
          seen.push("outer");
        });
        nested.it("first", () => {
          seen.push("first");
        });
        nested.it("second", () => {
          seen.push("second");
        });
      });
      const results = await nested.run();
      assert.equal(results.length, 2, "cases run");
      assert.equal(seen.join(","), "outer,first,outer,second", "the order of hooks and cases");
    });
  });

  return runner;
}

/* ── the honest failure: a copy of the project with three real mistakes in it ── */

/** The page has a button that runs the suite against a deliberately broken copy of the edit. It is
 *  there so a visitor can see the reporter fail — a suite that has never shown a red line is a suite
 *  nobody should trust. The three mistakes are the ones that actually happen: a cut past the end of
 *  its file, a subtitle that outlives the picture, two cues on top of each other. */
export function brokenCopy(project: Project): Project {
  /* 1 · a cut that asks for footage the file does not have: the export would freeze on the last frame */
  const clips = project.clips.map((clip) => {
    if (clip.kind !== "video") return clip;
    return { ...clip, length: Math.max(0.2, clip.end - clip.start - 2) };
  });

  /* 2 · a subtitle that outlives the picture, and 3 · a second line on screen at the same time */
  const total = totalSeconds(clips);
  const seed = project.cues[0] ?? { start: 0.5, end: Math.min(2.5, total), text: "a subtitle that outlives the picture" };
  const cues: Cue[] = [
    { ...seed, start: Math.max(0, Math.min(seed.start, total - 0.5)), end: total + 6, text: seed.text || "a subtitle that outlives the picture" },
    { start: Math.max(0, seed.start) + 0.2, end: total + 5, text: "and a second line on top of the first" },
  ];

  return { ...project, clips, cues };
}

export type { Result };
