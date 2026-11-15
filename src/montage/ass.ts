import { clipSeconds, type Clip, type Cue, type Settings } from "./types";

/* The words drawn into the video — each clip's title and the subtitles — as
   one ASS script for libass, which shapes Arabic properly (joined letters,
   right to left) and wraps long lines. */

export const FONT_FAMILY = "IBM Plex Sans Arabic";

function time(value: number): string {
  const total = Math.max(0, value);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const cs = Math.min(99, Math.round((total % 1) * 100));
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

/* braces start override tags in ASS; line breaks are \N */
function clean(text: string): string {
  return text.replace(/[{}]/g, "").replace(/\\/g, "/").replace(/\r?\n/g, "\\N").trim();
}

export function buildAss(clips: Clip[], cues: Cue[], settings: Settings, width: number, height: number): string | null {
  const events: string[] = [];
  let at = 0;
  for (const clip of clips) {
    const length = clipSeconds(clip);
    if (clip.text.trim()) events.push(`Dialogue: 1,${time(at)},${time(at + length)},Title,,0,0,0,,${clean(clip.text)}`);
    at += length;
  }
  for (const cue of cues) {
    if (cue.text.trim() && cue.end > cue.start) events.push(`Dialogue: 0,${time(cue.start)},${time(cue.end)},Sub,,0,0,0,,${clean(cue.text)}`);
  }
  if (!events.length) return null;

  const short = Math.min(width, height);
  const scale = { s: 0.05, m: 0.062, l: 0.078 }[settings.subtitleSize];
  const subSize = Math.round(short * scale);
  const titleSize = Math.round(short * 0.085);
  const margin = Math.round(short * 0.06);
  /* phones put their buttons over the bottom of tall videos */
  const subBottom = Math.round(height * (height > width ? 0.16 : 0.08));
  const titleTop = Math.round(height * (height > width ? 0.12 : 0.08));
  const outline = Math.max(2, Math.round(short * 0.006));
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Sub,${FONT_FAMILY},${subSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,${outline},${Math.round(outline / 2)},2,${margin},${margin},${subBottom},1`,
    `Style: Title,${FONT_FAMILY},${titleSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,${outline + 1},${outline},8,${margin},${margin},${titleTop},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...events,
    "",
  ].join("\n");
}
