/* Films made in the chat's Film mode start from a skeleton with a few helpers (rng, clamp,
   lerp, ease, prog, scatter, blob, say — see FILM_PROMPT in src/router/creator.ts). Small models
   sometimes call a helper but leave its definition out, and the whole film stops with
   "say is not defined". repairFilm() adds the missing ones in a <script> at the top of <head>,
   so the preview, the recording, the download and the published link all work.

   The helpers are assigned to window (configurable properties), so a later `const say = …` or
   `function say() {}` in the page still wins without a redeclaration error, and they find the
   page's canvas context, width and ink colour at call time. Only pages carrying the films'
   <meta name="zin-video"> are touched. */

type Helper = { name: string; used: RegExp; code: string };

const CTX = `var c=(typeof ctx!=="undefined"&&ctx&&ctx.canvas)?ctx:document.querySelector("canvas").getContext("2d");`;

const HELPERS: Helper[] = [
  { name: "rng", used: /(?<![\w.$])rng\s*\(/, code: `window.rng=function(seed){return function(){return (seed=(seed*16807+1)%2147483647)/2147483647;};};` },
  { name: "clamp", used: /(?<![\w.$])clamp\s*\(/, code: `window.clamp=function(x,a,b){a=a===undefined?0:a;b=b===undefined?1:b;return Math.max(a,Math.min(b,x));};` },
  { name: "lerp", used: /(?<![\w.$])lerp\s*\(/, code: `window.lerp=function(a,b,k){return a+(b-a)*k;};` },
  {
    name: "ease",
    used: /(?<![\w.$])ease\s*\.\s*(?:out|inOut)\b/,
    code: `window.ease={out:function(k){return 1-Math.pow(1-k,3);},inOut:function(k){return k<0.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;}};`,
  },
  { name: "prog", used: /(?<![\w.$])prog\s*\(/, code: `window.prog=function(t,a,b){return Math.max(0,Math.min(1,(t-a)/(b-a)));};` },
  {
    name: "scatter",
    used: /(?<![\w.$])scatter\s*\(/,
    code: `window.scatter=function(n,seed,fn){var s=seed;var r=function(){return (s=(s*16807+1)%2147483647)/2147483647;};for(var i=0;i<n;i++)fn(r,i);};`,
  },
  {
    name: "blob",
    used: /(?<![\w.$])blob\s*\(/,
    code: `window.blob=function(x,y,rad,seed,wobble,points){${CTX}wobble=wobble===undefined?0.25:wobble;points=points||14;var s=seed;var r=function(){return (s=(s*16807+1)%2147483647)/2147483647;};c.beginPath();for(var i=0;i<=points;i++){var a=i/points*Math.PI*2,k=rad*(1+(r()-0.5)*2*wobble);if(i)c.lineTo(x+Math.cos(a)*k,y+Math.sin(a)*k);else c.moveTo(x+Math.cos(a)*k,y+Math.sin(a)*k);}c.closePath();};`,
  },
  {
    name: "say",
    used: /(?<![\w.$])say\s*\(/,
    code: `window.say=function(text,x,y,size,o){o=o||{};${CTX}var w=(typeof W!=="undefined"&&W)?W:c.canvas.width;var maxW=o.maxW||w*0.86,px=size,lines=[String(text)];var font=function(){c.font=(o.weight||400)+" "+px+"px "+(o.font||"serif");};font();if(c.measureText(lines[0]).width>maxW&&lines[0].indexOf(" ")>0){var ws=lines[0].split(" "),h=Math.ceil(ws.length/2);lines=[ws.slice(0,h).join(" "),ws.slice(h).join(" ")];}var widest=function(){return Math.max.apply(null,lines.map(function(l){return c.measureText(l).width;}));};while(widest()>maxW&&px>size*0.3){px*=0.94;font();}c.textAlign=o.align||"center";c.textBaseline="middle";c.globalAlpha=o.alpha===undefined?1:o.alpha;c.fillStyle=o.color||((typeof INK!=="undefined"&&INK)?INK:"#111");lines.forEach(function(l,i){c.fillText(l,x,y+(i-(lines.length-1)/2)*px*1.15);});c.globalAlpha=1;};`,
  },
];

const FILM_PAGE = /<meta\s[^>]*name=["']zin-video["']/i;

function defines(code: string, name: string): boolean {
  return new RegExp(`(?:function\\s*\\*?\\s+${name}\\b|(?:const|let|var)\\s+${name}\\b|(?:const|let|var)\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*=|(?<![\\w.$])${name}\\s*=(?!=))`).test(code);
}

/** The film page with any helper it calls but never defines added at the top. */
export function repairFilm(code: string): string {
  if (!FILM_PAGE.test(code) || code.includes("data-zin-film-helpers")) return code;
  const missing = HELPERS.filter((helper) => helper.used.test(code) && !defines(code, helper.name));
  if (!missing.length) return code;
  const script = `<script data-zin-film-helpers>${missing.map((helper) => helper.code).join("\n")}</script>`;
  const head = /<head[^>]*>/i.exec(code);
  if (head) return code.slice(0, head.index + head[0].length) + script + code.slice(head.index + head[0].length);
  return script + code;
}
