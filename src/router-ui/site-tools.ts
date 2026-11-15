/* Two helpers for the pages the chat builds:
   - a phone check: the page is loaded in a hidden 390 px wide frame and looked at for the
     bugs that ruin pages on phones (sideways scrolling, several bars pinned to the top —
     like a `header { position: fixed }` rule that pins every section title —, pictures
     that do not load, script errors). The findings go back to the model as a fix request.
   - real photos: the placeholder photos (picsum.photos, random subjects) are swapped for
     pictures made from each <img>'s alt text with the studio's free image model. */

export type PhoneIssue = { kind: "overflow" | "pinned" | "images" | "script"; text: string };

/** Script run inside the hidden frame; it posts its findings to the page once it has settled. */
function checkerScript(token: string): string {
  return `<script>(function(){
var errors=[];
window.addEventListener("error",function(e){if(e&&e.message)errors.push(String(e.message).slice(0,140));});
window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;errors.push(String(r&&r.message||r||"promise rejected").slice(0,140));});
function name(el){var s=el.tagName.toLowerCase();if(el.id)s+="#"+el.id;var c=typeof el.className==="string"?el.className.trim().split(/\\s+/).slice(0,2).join("."):"";if(c)s+="."+c;return s;}
function text(el){return (el.textContent||"").replace(/\\s+/g," ").trim().slice(0,48);}
function shown(el,cs){var r=el.getBoundingClientRect();return r.width>2&&r.height>2&&cs.visibility!=="hidden"&&cs.display!=="none"&&parseFloat(cs.opacity)>0.05;}
function clipped(el){for(var p=el.parentElement;p&&p!==document.body;p=p.parentElement){var o=getComputedStyle(p).overflowX;if(o==="hidden"||o==="clip"||o==="auto"||o==="scroll")return true;}return false;}
function run(){
var issues=[],w=window.innerWidth,all=Array.prototype.slice.call(document.body?document.body.querySelectorAll("*"):[]);
var extra=document.documentElement.scrollWidth-w;
if(extra>4){var wide=[];for(var i=0;i<all.length&&wide.length<3;i++){var el=all[i],r=el.getBoundingClientRect();if(r.right>w+4&&r.width>0&&!clipped(el)&&!(el.parentElement&&el.parentElement.getBoundingClientRect().right>w+4&&!clipped(el.parentElement)))wide.push(name(el)+" ("+Math.round(r.width)+" px wide)");}
issues.push({kind:"overflow",text:"The page is "+extra+" px wider than a 390 px phone, so it scrolls sideways"+(wide.length?" — too wide: "+wide.join(", "):"")+"."});}
var pinned=[];for(var j=0;j<all.length;j++){var e2=all[j],cs=getComputedStyle(e2);if((cs.position==="fixed"||cs.position==="sticky")&&shown(e2,cs)){var r2=e2.getBoundingClientRect();if(r2.top<160&&r2.height>18&&r2.width>w*0.4){var inside=false;for(var q=0;q<pinned.length;q++)if(pinned[q].contains(e2))inside=true;if(!inside)pinned.push(e2);}}}
var titled=pinned.filter(function(el){return el.querySelector("h1,h2,h3")&&!el.querySelector("nav,a[href^='#']");});
if(pinned.length>1||titled.length){issues.push({kind:"pinned",text:pinned.length+" elements are pinned to the top of the screen (position: fixed/sticky) and cover each other: "+pinned.slice(0,5).map(function(el){return name(el)+(text(el)?" \\u201c"+text(el)+"\\u201d":"");}).join("; ")+(titled.length?". Section titles must not be fixed — a bare tag selector such as header { position: fixed } also pins the <header> inside every section; give the top bar its own class.":".")});}
var bad=Array.prototype.filter.call(document.images,function(im){return im.complete&&im.naturalWidth===0&&im.getAttribute("src");});
if(bad.length)issues.push({kind:"images",text:bad.length+" picture"+(bad.length>1?"s do":" does")+" not load: "+bad.slice(0,3).map(function(im){return String(im.getAttribute("src")).slice(0,80);}).join(", ")+"."});
if(errors.length)issues.push({kind:"script",text:"JavaScript error"+(errors.length>1?"s":"")+": "+errors.slice(0,2).join(" | ")});
parent.postMessage({type:"ohf-phone-check",token:${JSON.stringify(token)},issues:issues},"*");}
function later(){setTimeout(run,2600);}
if(document.readyState==="complete")later();else window.addEventListener("load",later);
setTimeout(run,9000);
})();</script>`;
}

/** The page with the checker added (at the very start, so it also hears early script errors). */
export function withPhoneChecker(doc: string, token: string): string {
  const script = checkerScript(token);
  const head = /<head[^>]*>/i.exec(doc);
  if (head) return doc.slice(0, head.index + head[0].length) + script + doc.slice(head.index + head[0].length);
  return script + doc;
}

/** The message sent to the model so it fixes what the check found. */
export function phoneFixRequest(issues: PhoneIssue[]): string {
  return [
    "I tested this page on a 390 px wide phone and found these problems — fix them and send the FULL updated page:",
    ...issues.map((issue, index) => `${index + 1}. ${issue.text}`),
    "Keep the design and the content the same otherwise.",
  ].join("\n");
}

/* ── real photos ── */

export type StockPhoto = { url: string; prompt: string; ratio: string };

const PICSUM = /https:\/\/picsum\.photos\/(?:seed\/([\w-]+)\/)?(\d{2,4})(?:\/(\d{2,4}))?[^\s"')]*/g;

function nearestRatio(width: number, height: number): string {
  const options: [string, number][] = [
    ["1:1", 1],
    ["16:9", 16 / 9],
    ["9:16", 9 / 16],
    ["4:3", 4 / 3],
    ["3:4", 3 / 4],
  ];
  const target = Math.log(width / height);
  return options.reduce((best, option) => (Math.abs(Math.log(option[1]) - target) < Math.abs(Math.log(best[1]) - target) ? option : best))[0];
}

/** The placeholder photos of a page, with what each should show (its alt text, else its seed word). */
export function stockPhotos(html: string): StockPhoto[] {
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? "";
  const alts = new Map<string, string>();
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(html, "text/html");
    for (const img of Array.from(doc.querySelectorAll("img[src*='picsum.photos']"))) {
      const alt = img.getAttribute("alt")?.trim();
      if (alt) alts.set(img.getAttribute("src")!, alt);
    }
  }
  const found = new Map<string, StockPhoto>();
  for (const match of html.matchAll(PICSUM)) {
    const url = match[0];
    if (found.has(url)) continue;
    const width = Number(match[2]);
    const height = Number(match[3] ?? match[2]);
    const seed = (match[1] ?? "").replace(/[-_]+/g, " ").trim();
    const subject = alts.get(url) ?? (seed ? `${seed}${title ? ` — for the website “${title}”` : ""}` : title || "website photo");
    found.set(url, { url, prompt: `Professional photograph: ${subject}. Natural light, realistic, high detail, no text, no watermark.`, ratio: nearestRatio(width, height) });
  }
  return [...found.values()];
}

/** The page with each placeholder URL replaced by its generated picture. */
export function swapPhotos(html: string, swaps: Map<string, string>): string {
  let out = html;
  for (const [from, to] of swaps) out = out.split(from).join(to);
  return out;
}
