/* The animation agent's catalogue — what Higgsfield sells as "Genjutsu", "DoP camera moves" and the
 * motion-design presets, written down as data instead of as a video model we cannot afford.
 *
 * The honest split, and the reason this file exists at all:
 *
 *   what they sell                    what we actually have
 *   ─────────────────────────────     ────────────────────────────────────────────────────────────
 *   Sora / Veo / Kling on their GPU    Wan 2.2 image-to-video and LTX on Hugging Face, free  (§catalog)
 *   a camera "preset" that moves      the same preset written as a *prompt clause* the free model
 *   the picture                       understands — a push-in is words, not a paid button
 *   Genjutsu: remake a reference,     /remix reads the beats, /understand reads the shots, then we
 *   keep motion and timing            re-shoot each beat with your subject
 *
 * So every preset below is a real, testable thing: a precise English camera sentence with numbers in
 * it (models respond to numbers, not adjectives), plus the list of what must survive the generation
 * and what must never appear. `buildPrompt()` glues them into the string that goes to generate_video,
 * and `agentTask()` glues them into the Darija instruction that goes to /agent, which then picks the
 * video tool itself. One catalogue, two consumers, no invented capabilities.
 */

export type PresetKind = "camera" | "remake" | "explainer" | "product" | "social";

export type Preset = {
  /** also the preview key: src/motion-lab/animate.css animates [data-kind="<id>"] */
  id: string;
  name: string;
  kind: PresetKind;
  /** the slash the agent answers to, and the string the copy button shows */
  command: string;
  /** one sentence, what a person gets */
  line: string;
  /** the camera clause — model-facing English, with the numbers a video model actually obeys */
  move: string;
  /** what must survive the generation */
  keep: string;
  /** what must never appear — the failure the free models default to */
  avoid: string;
  /** the duration the move needs, in seconds, and what the free stack can really give */
  seconds: [number, number];
  tags: string[];
};

export const KINDS: { id: PresetKind | "all"; label: string; note: string }[] = [
  { id: "all", label: "All", note: "everything the agent can animate" },
  { id: "camera", label: "Camera moves", note: "the shot moves, the subject does not change" },
  { id: "remake", label: "Reference remake", note: "copy a video's motion, replace its subject" },
  { id: "explainer", label: "Explainers", note: "a story told with motion graphics" },
  { id: "product", label: "Product", note: "one object, lit and turned" },
  { id: "social", label: "Social", note: "9:16, hook first" },
];

export const PRESETS: readonly Preset[] = [
  /* ── camera moves ──────────────────────────────────────────────────────── */
  {
    id: "push-in",
    name: "Push in",
    kind: "camera",
    command: "/push-in",
    line: "The slow walk toward the subject — the move that makes a still feel like it is thinking.",
    move:
      "Camera pushes straight forward toward the subject at a constant slow speed, framing goes from wide to medium over the whole clip, no zoom jitter, image stabilised, depth of field deepens as the camera approaches",
    keep: "the subject's position in frame, its light, its colour",
    avoid: "a subject that moves toward the lens, a warped background, a speed ramp at the ends",
    seconds: [3, 6],
    tags: ["slow", "drama", "safe"],
  },
  {
    id: "pull-back",
    name: "Pull back",
    kind: "camera",
    command: "/pull-back",
    line: "Start tight, end wide: the reveal is the new information at the end of the clip.",
    move:
      "Camera dollies straight backward, starting in a close frame on the subject and ending wide enough to show the room around it, constant speed, the subject stays the same size on screen relative to the retreat",
    keep: "the same subject, the same light, the room's geometry",
    avoid: "the subject shrinking as if the camera flew up, new objects appearing",
    seconds: [3, 6],
    tags: ["reveal", "open", "safe"],
  },
  {
    id: "orbit",
    name: "Orbit",
    kind: "camera",
    command: "/orbit",
    line: "A 30° arc around the subject — the cheapest way to prove a picture has depth.",
    move:
      "Camera arcs thirty degrees around the subject at constant height, the subject is fixed in frame and rotates in parallax against the background, no change in focal length",
    keep: "the subject fully in frame and lit the same, the background parallax direction",
    avoid: "a subject that rotates instead of the camera, a duplicated face, sliding feet",
    seconds: [4, 6],
    tags: ["parallax", "depth", "showcase"],
  },
  {
    id: "dolly-zoom",
    name: "Dolly zoom",
    kind: "camera",
    command: "/vertigo",
    line: "The vertigo shot: back away while zooming in, and the world bends.",
    move:
      "Camera moves backward while the lens zooms in by the same amount so the subject stays exactly the same size on screen while the background perspective compresses, slow and steady",
    keep: "the subject's size and position in frame, locked to the pixel",
    avoid: "the subject growing or shrinking, a visible zoom snap",
    seconds: [3, 5],
    tags: ["vertigo", "distortion", "cinema"],
  },
  {
    id: "crash-zoom",
    name: "Crash zoom",
    kind: "camera",
    command: "/crash",
    line: "A hard snap into the face on the beat, then hold.",
    move:
      "Camera holds wide for the first third, then snaps forward in three frames to a tight frame on the subject and holds absolutely still for the rest of the clip",
    keep: "the subject's expression, exactly one snap, a locked end frame",
    avoid: "a soft ramp instead of the snap, motion blur eating the face",
    seconds: [2, 4],
    tags: ["punch", "short", "hook"],
  },
  {
    id: "whip-pan",
    name: "Whip pan",
    kind: "camera",
    command: "/whip",
    line: "A fast sideways throw between two frames — the transition, not the shot.",
    move:
      "Camera whips horizontally from left to right in six frames with heavy directional motion blur, then settles still on the subject",
    keep: "the direction of the blur, a clean still frame at the end",
    avoid: "two subjects blended together, a still frame that keeps drifting",
    seconds: [2, 4],
    tags: ["transition", "edit", "energy"],
  },
  {
    id: "crane-up",
    name: "Crane up",
    kind: "camera",
    command: "/crane",
    line: "Rise from the object to the room — scale, without a single new word in the prompt.",
    move:
      "Camera rises vertically from a low frame on the subject to a high frame showing the whole space, tilting down slightly to keep the subject in the lower third",
    keep: "the subject's light and colour, the room's scale",
    avoid: "a top-down map view, a floating subject",
    seconds: [4, 6],
    tags: ["scale", "space", "architecture"],
  },
  {
    id: "handheld",
    name: "Handheld",
    kind: "camera",
    command: "/handheld",
    line: "Loose, breathing, documentary — the cheapest way to look unrehearsed.",
    move:
      "Camera is handheld with small natural drift, a few centimetres of sway and a one-degree roll, no cuts, the operator follows the subject's motion loosely",
    keep: "the subject centred, the light constant",
    avoid: "violent shaking, a drifting horizon, a stabilised look",
    seconds: [4, 6],
    tags: ["documentary", "ugc", "loose"],
  },
  {
    id: "bullet-time",
    name: "Bullet time",
    kind: "camera",
    command: "/bullet-time",
    line: "Time stops, the camera does not — the moment frozen while the view travels.",
    move:
      "Time is frozen for the subject, dust and hair suspended in the air, while the camera travels sideways in a smooth arc around the frozen moment",
    keep: "the subject frozen in place, suspended particles that read as real",
    avoid: "the subject twitching, particles appearing and disappearing",
    seconds: [3, 5],
    tags: ["slow-mo", "hero", "effect"],
  },
  {
    id: "fpv-dive",
    name: "FPV dive",
    kind: "camera",
    command: "/fpv",
    line: "A drone falling through the frame — the loudest four seconds you can buy for free.",
    move:
      "FPV drone dives steeply toward the subject from above, banking twenty degrees, fast approach then a hard flare to a hover at the end",
    keep: "a readable subject at the end, one continuous move, no cuts",
    avoid: "a crash into the subject, a horizon that spins",
    seconds: [2, 4],
    tags: ["speed", "drone", "sport"],
  },
  {
    id: "static-lock",
    name: "Locked frame",
    kind: "camera",
    command: "/locked",
    line: "Nothing moves but the subject — the shot free models ruin least.",
    move:
      "Camera is locked on a tripod, absolutely no movement, the frame is identical from the first frame to the last",
    keep: "every pixel of the background, frozen",
    avoid: "any camera drift, any background flicker, any new object",
    seconds: [3, 6],
    tags: ["safest", "talking", "product"],
  },
  {
    id: "tilt-reveal",
    name: "Tilt reveal",
    kind: "camera",
    command: "/tilt",
    line: "Top to bottom, slow: the details arrive one at a time.",
    move:
      "Camera tilts slowly downward from the top of the subject to its base, keeping the same distance, revealing detail in order",
    keep: "the subject's proportions, the same light down its length",
    avoid: "a zoom, a subject that stretches",
    seconds: [3, 5],
    tags: ["detail", "product", "fashion"],
  },

  /* ── reference remake: the Genjutsu idea ───────────────────────────────── */
  {
    id: "remake",
    name: "Remake a reference",
    kind: "remake",
    command: "/remake",
    line:
      "Give one reference video and one photo of your subject: the motion, the camera and the timing stay, the subject changes.",
    move:
      "Reproduce the reference clip's motion exactly: same camera path, same pacing, same cuts, same timing per beat. Replace every person and product with the subject supplied in the image, restaged in a location that keeps the reference's light direction and colour grade",
    keep: "the reference's motion, beat length, camera path, transitions and grade",
    avoid: "copying the reference's faces, logos or on-screen text; changing the beat count",
    seconds: [6, 15],
    tags: ["genjutsu", "reference", "beat-for-beat"],
  },
  {
    id: "aura-edit",
    name: "Aura edit",
    kind: "remake",
    command: "/aura",
    line: "Your own footage, graded and punctuated like the reference — speed ramps, flashes, grain.",
    move:
      "Keep the subject's own footage and add the reference's treatment: speed ramps on the beat, two-frame white flashes at cut points, a hard contrast grade with lifted blacks and added grain, letterbox bars",
    keep: "the original motion and framing",
    avoid: "replacing the subject, a different cut count",
    seconds: [6, 15],
    tags: ["grade", "edit", "music"],
  },

  /* ── explainers ────────────────────────────────────────────────────────── */
  {
    id: "stickman",
    name: "Stickman explainer",
    kind: "explainer",
    command: "/stickman",
    line: "One idea, one stick figure, drawn line by line — the explainer that costs nothing to look at.",
    move:
      "White background, black line art, a stick figure drawn in four strokes, simple objects appear as they are named, hand-drawn wobble on every line, flat two-colour palette, no shading",
    keep: "clean lines, one idea per beat, readable at 360 px wide",
    avoid: "3D, gradients, text that is not spelled correctly",
    seconds: [6, 15],
    tags: ["faceless", "cheap", "education"],
  },
  {
    id: "editorial",
    name: "Editorial motion graphics",
    kind: "explainer",
    command: "/vox",
    line: "The documentary look: archive stills, cut-outs, and type that lands on the beat.",
    move:
      "Editorial motion graphics: stills and archive images push in slowly with parallax cut-outs, bold condensed headlines wipe in from the left on each beat, paper texture overlay, muted palette with one accent colour",
    keep: "one fact per card, type large enough for a phone",
    avoid: "busy stock footage, more than one accent colour",
    seconds: [6, 15],
    tags: ["documentary", "faceless", "news"],
  },

  /* ── product & social ──────────────────────────────────────────────────── */
  {
    id: "product-spin",
    name: "Product turn",
    kind: "product",
    command: "/turn",
    line: "The object on a turntable, one light, one sweep of the lens.",
    move:
      "The product stands on a seamless surface and the camera performs one slow ninety-degree arc, a single soft key light travelling across the surface, hard specular highlight, shadow that stays anchored",
    keep: "the product's label, proportions and materials, exactly as in the photo",
    avoid: "a warped logo, a second product appearing, floating off the surface",
    seconds: [3, 6],
    tags: ["e-commerce", "clean", "label-safe"],
  },
  {
    id: "vertical-hook",
    name: "9:16 hook",
    kind: "social",
    command: "/hook",
    line: "Three seconds to stop the thumb: subject in the first frame, move in the second.",
    move:
      "Vertical 9:16 framing, the subject fills the upper two thirds and is already in motion on frame one, a fast push-in over the first second, safe margins for captions in the middle third",
    keep: "the subject readable at a glance, captions out of the safe margin",
    avoid: "a slow establishing shot, letterboxing, the subject cropped at the edges",
    seconds: [2, 4],
    tags: ["reels", "tiktok", "ads"],
  },
];

/** The clause order the free video models respond to: who, what the camera does, what to keep, what to
 *  avoid. Adjectives without numbers are ignored by every one of them, so the numbers live in `move`. */
export function buildPrompt(preset: Preset, subject: string): string {
  const who = subject.trim() || "the subject in the reference image";
  return [
    `${who}.`,
    `Camera: ${preset.move}.`,
    `Keep: ${preset.keep}.`,
    `Avoid: ${preset.avoid}.`,
    `Duration: ${preset.seconds[0]}–${preset.seconds[1]} seconds, one continuous shot, no captions burned in.`,
  ].join(" ");
}

/** The same preset, said to our own agent in Darija — it has generate_video and picks the model. */
export function agentTask(preset: Preset, subject: string): string {
  const who = subject.trim() || "ce qui est dans l’image que je vais vous donner";
  return [
    `Je veux animer une image avec votre agent : ${preset.name.toLowerCase()} (${preset.command}).`,
    `L-mawdo3: ${who}.`,
    `Le mouvement que je veux : ${preset.move}.`,
    `Khelli kif ma huwa: ${preset.keep}.`,
    `Ce que je ne veux pas : ${preset.avoid}.`,
    `Durée : ${preset.seconds[0]}–${preset.seconds[1]} secondes, un seul plan.`,
    `Utilise generate_video (image-to-video si j’ai une image), et si le résultat ne me plaît pas, dis-moi pourquoi et refais avec une autre seed.`,
  ].join("\n");
}
