/* Turns an animated page from the chat into a video file, in the browser.
   The page is loaded at the exact video size (e.g. 720 × 1280 for a Reel) with its pixel
   ratio forced to 1, and a small script records its biggest <canvas> with MediaRecorder
   (MP4 where the browser can — Chrome, Edge, Safari —, WebM otherwise) and posts the file
   back to the chat. Only the canvas is recorded: pages made for video draw everything on
   one canvas (see the "video page" rules in src/router/creator.ts). When recording starts the
   page gets a "zin-rec" event, so films that listen to it restart at t = 0 (src/films/films.ts). */

export type RecordFormat = "9:16" | "16:9" | "1:1";

export const RECORD_FORMATS: { id: RecordFormat; label: string }[] = [
  { id: "9:16", label: "9:16 Reel" },
  { id: "16:9", label: "16:9" },
  { id: "1:1", label: "1:1" },
];

export const RECORD_SECONDS = [5, 10, 15, 20, 30, 45, 60] as const;

/** The shape and length a page asks to be recorded at: <meta name="zin-video" content="9:16;30">
    (the Films page asks the model for it), so the 🎥 Video row starts on the right settings. */
export function videoHint(code: string): { format: RecordFormat; seconds: number } | null {
  const tag = /<meta\s[^>]*name=["']zin-video["'][^>]*>/i.exec(code)?.[0];
  const content = tag ? /content=["']([^"']+)["']/i.exec(tag)?.[1] : undefined;
  const match = content ? /^\s*(9:16|16:9|1:1)\s*[;,]\s*(\d{1,3})/.exec(content) : null;
  if (!match) return null;
  const wanted = Number(match[2]);
  const seconds = RECORD_SECONDS.reduce((best, value) => (Math.abs(value - wanted) < Math.abs(best - wanted) ? value : best), RECORD_SECONDS[0] as number);
  return { format: match[1] as RecordFormat, seconds };
}

/** The video's size in pixels: the short side is 720 (or 1080 in HD). */
export function recordSize(format: RecordFormat, hd: boolean): { width: number; height: number } {
  const short = hd ? 1080 : 720;
  const long = Math.round((short * 16) / 9);
  if (format === "9:16") return { width: short, height: long };
  if (format === "16:9") return { width: long, height: short };
  return { width: short, height: short };
}

/** Pages worth offering the recorder for: something drawn on a canvas, or a full-screen
    animation without page structure (an SVG / CSS piece the model can redraw on a canvas). */
export function looksRecordable(code: string): boolean {
  if (/<canvas\b|getContext\(|\bTHREE\.|from\s+["']three["']|new\s+p5\(|PIXI\./i.test(code)) return true;
  return /@keyframes|gsap\.|\.animate\(|requestAnimationFrame/i.test(code) && !/<(?:nav|footer|form|section|main)\b/i.test(code);
}

export type RecordMessage =
  | { type: "ohf-rec"; token: string; phase: "started"; width: number; height: number; share: number; overlay: boolean }
  | { type: "ohf-rec"; token: string; phase: "done"; blob: Blob; mime: string; width: number; height: number; seconds: number; fps: number }
  | { type: "ohf-rec"; token: string; phase: "error"; reason: "nocanvas" | "tainted" | "unsupported" | "empty" | "recorder"; message?: string };

/** What went wrong, in words, and whether asking the model to redraw the page on a canvas would help. */
export function recordErrorText(reason: string, message?: string): { text: string; redraw: boolean } {
  switch (reason) {
    case "nocanvas":
      return { text: "This page has no animated canvas to record (it is drawn with HTML or SVG). Press “🎬 Make it recordable” so the chat redraws it on a canvas — or film it with your phone's screen recorder in ⤢ Full screen.", redraw: true };
    case "tainted":
      return { text: "The canvas draws pictures from another site, so the browser blocks recording it. Press “🎬 Make it recordable” (the chat redraws it without outside pictures).", redraw: true };
    case "unsupported":
      return { text: "This browser cannot record video — open the chat in Chrome, Edge or Safari.", redraw: false };
    default:
      return { text: `Recording failed${message ? ` (${message})` : ""} — try again.`, redraw: false };
  }
}

/** Sent to the model when the page cannot be recorded as it is. */
export const MAKE_RECORDABLE =
  "I want to record this animation as an MP4 video, but the recorder only captures ONE <canvas>. Redraw it as a video page and send the FULL HTML again: draw EVERYTHING — shapes, text, numbers, pictures — on one <canvas> that fills the window (2D canvas, or Three.js for 3D), sized to window.innerWidth × window.innerHeight × devicePixelRatio, animated from the elapsed time with requestAnimationFrame, 10–30 seconds, then it loops. No HTML text on top of the canvas, no outside pictures, no scrolling, no buttons. Keep the same idea, scenes, colours and words.";

function recorderScript(token: string, seconds: number): string {
  return `<script>(function(){
var T=${JSON.stringify(token)},S=${seconds},FPS=30,tries=0;
function post(m){m.type="ohf-rec";m.token=T;try{parent.postMessage(m,"*");}catch(e){}}
function mime(){var l=["video/mp4;codecs=avc1.640028","video/mp4;codecs=avc1.42E01E","video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"];for(var i=0;i<l.length;i++){try{if(MediaRecorder.isTypeSupported(l[i]))return l[i];}catch(e){}}return "";}
function seen(r){var w=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0)),h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));return w*h;}
function pick(){var best=null,a=0;Array.prototype.forEach.call(document.querySelectorAll("canvas"),function(c){var s=seen(c.getBoundingClientRect());if(s>a&&c.width>40&&c.height>40){a=s;best=c;}});return best?{c:best,share:a/(innerWidth*innerHeight)}:null;}
function overlay(c){var r=c.getBoundingClientRect(),els=document.body.getElementsByTagName("*"),n=Math.min(els.length,2500);for(var i=0;i<n;i++){var el=els[i];if(el===c||el.contains(c)||/^(SCRIPT|STYLE|CANVAS|NOSCRIPT|TEMPLATE)$/.test(el.tagName))continue;var own=false;for(var k=el.firstChild;k;k=k.nextSibling){if(k.nodeType===3&&k.nodeValue.trim()){own=true;break;}}if(!own)continue;var b=el.getBoundingClientRect();if(b.width<2||b.height<2||b.right<r.left||b.left>r.right||b.bottom<r.top||b.top>r.bottom)continue;var cs=getComputedStyle(el);if(cs.visibility==="hidden"||parseFloat(cs.opacity)<0.05)continue;return true;}return false;}
function start(){
if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){post({phase:"error",reason:"unsupported"});return;}
var f=pick();
if(!f){if(++tries<16){setTimeout(start,250);return;}post({phase:"error",reason:"nocanvas"});return;}
var stream;try{stream=f.c.captureStream(FPS);}catch(e){post({phase:"error",reason:"tainted",message:String(e&&e.message||e)});return;}
var type=mime(),rec,opts={videoBitsPerSecond:f.c.width*f.c.height>1000000?12000000:8000000};if(type)opts.mimeType=type;
try{rec=new MediaRecorder(stream,opts);}catch(e){try{rec=new MediaRecorder(stream);}catch(e2){post({phase:"error",reason:"unsupported",message:String(e2&&e2.message||e2)});return;}}
var parts=[],failed=false;
rec.ondataavailable=function(e){if(e.data&&e.data.size)parts.push(e.data);};
rec.onerror=function(e){failed=true;post({phase:"error",reason:"recorder",message:String(e&&e.error&&e.error.message||"")});};
var frames=0,counting=true;function count(){if(!counting)return;frames++;requestAnimationFrame(count);}
rec.onstop=function(){counting=false;if(failed)return;var t=String(rec.mimeType||type||"video/webm").split(";")[0];var blob=new Blob(parts,{type:t});if(!blob.size){post({phase:"error",reason:"empty"});return;}post({phase:"done",blob:blob,mime:t,width:f.c.width,height:f.c.height,seconds:S,fps:Math.round(frames/S)});};
try{rec.start(1000);}catch(e){post({phase:"error",reason:"recorder",message:String(e&&e.message||e)});return;}
try{window.dispatchEvent(new Event("zin-rec"));}catch(e){}
requestAnimationFrame(count);
post({phase:"started",width:f.c.width,height:f.c.height,share:f.share,overlay:overlay(f.c)});
setTimeout(function(){try{if(rec.state!=="inactive")rec.stop();}catch(e){}stream.getTracks().forEach(function(k){k.stop();});},S*1000);
}
function go(){setTimeout(start,350);}
if(document.readyState==="complete")go();else window.addEventListener("load",go);
})();</script>`;
}

/** Runs before the page's own scripts: a pixel ratio of 1, so the canvas is exactly the video size. */
const PIXEL_RATIO_ONE = `<script>try{Object.defineProperty(window,"devicePixelRatio",{get:function(){return 1},configurable:true});}catch(e){}</script>`;

/** The page with the recorder added; it starts recording as soon as the page has loaded. */
export function withRecorder(doc: string, token: string, seconds: number): string {
  const script = PIXEL_RATIO_ONE + recorderScript(token, seconds);
  const head = /<head[^>]*>/i.exec(doc);
  if (head) return doc.slice(0, head.index + head[0].length) + script + doc.slice(head.index + head[0].length);
  return script + doc;
}

/* ─────────────── how rich is the drawing? ─────────────── */

/** A rough measure of how much real drawing a recordable page has: lines of code, drawing
    functions and shots. Big models return 300–650 lines with a function per subject; a small
    fast model often returns ~150 lines, which plays like a test card. (Counting ctx calls does
    not work: a loop that scatters 120 leaves is one call.) */
export function drawingScore(code: string): { lines: number; functions: number; shots: number; thin: boolean } {
  const lines = code.split("\n").filter((line) => line.trim().length > 0).length;
  const functions = new Set(code.match(/function\s+(\w+)/g) ?? []).size;
  const shots = (code.match(/\bfrom\s*:\s*[\d.]/g) ?? []).length;
  return { lines, functions, shots, thin: lines < 250 || functions < 8 };
}

/** Sent to the model when a recorded-looking page is too thin to be a film. */
export function richerAsk(score: { lines: number; functions: number; shots: number }): string {
  return `This film is too thin to look good: it is about ${score.lines} lines of drawing code in ${score.functions} functions for ${score.shots} shots, where a real film needs 400–800 lines, one drawing function per recurring subject and setting (at least 6), and every shot painting its own full-frame setting before the subject. Send the FULL HTML again — same style, same topic, same words, same length and shape — but richer:
- a signature rendering function for the style (its materials and textures), then one function per subject and per setting;
- each shot paints setting, then middle layer, then the detailed hero subject, then small details (texture, particles, light) — no empty frame, no lone object on a blank background;
- subjects built from many parts (trunk + branches + 120 leaf dabs; bottle = body, neck, cap, label, highlight, shadow; person = head, hair, body, arms, hands);
- something always moving: camera drift/push/parallax on every shot, the subject animating, the picture building itself in the style's way, then the style's transition — the next shot starts before the last one leaves;
- keep it 30 fps on a phone: cache static layers once, a few thousand shapes per frame.
Do not change the story, the palette or the words on screen.`;
}
