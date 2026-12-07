/* "Watch the swarm rebuild it" — the Swarm Rebuild lesson, built clean-room.
   swarm-rebuild is an Entertainment-grade DOM replay: snapshot the page's real DOM into
   primitives, wipe to dark, redraw piece by piece with fake cursors. No AI, no agents —
   deterministic theatre, and that is what we build here. Zin's label is honest: this is a
   REPLAY of the actual page, not a multi-agent generation. The user's own page is the source;
   the animation is a function of its content (seeded), identical on every replay.
   The player is injected INTO the built page (sandboxed iframe runs inline scripts), walks the
   live DOM, and animates a full-page canvas overlay. Skip with a button or Escape. */

/** The script injected into the page. No backticks / ${} inside — it is interpolated raw. */
const RUNNER = `
(function(){
  if (window.__zinReplay || !document.body) return;
  window.__zinReplay = true;

  var doc = document, scrollH = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, 1200);
  /* determinism: seeded PRNG from the content itself */
  var seed = 2166136261 >>> 0;
  var seedText = (doc.title || '') + '|' + scrollH;
  for (var i = 0; i < seedText.length; i += 1) { seed ^= seedText.charCodeAt(i); seed = Math.imul(seed, 16777619) >>> 0; }
  function rand(){ seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }

  /* ── the snapshot: real DOM → primitives ───────────────────────────── */
  var EXCLUDED = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, LINK: 1, META: 1, CANVAS: 1, IFRAME: 1 };
  var items = [];
  var all = doc.querySelectorAll('body *');
  for (var n = 0; n < all.length; n += 1) {
    var el = all[n];
    if (EXCLUDED[el.tagName]) continue;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    var r = el.getBoundingClientRect();
    if (r.width < 3 || r.height < 3) continue;
    var top = r.top + (window.scrollY || doc.documentElement.scrollTop);
    var left = r.left + (window.scrollX || doc.documentElement.scrollLeft);
    var bg = cs.backgroundColor;
    var hasBg = !!bg && !/rgba?\\(0,\\s*0,\\s*0,\\s*0\\)/.test(bg) && bg !== 'transparent';
    var bw = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + (parseFloat(cs.borderLeftWidth) || 0);
    var radius = parseFloat(cs.borderRadius) || 0;
    var shadow = cs.boxShadow && cs.boxShadow !== 'none' ? cs.boxShadow : '';
    if (hasBg || bw > 0 || radius > 8 || shadow) {
      items.push({ t: 'box', x: left, y: top, w: Math.min(r.width, 2600), h: Math.min(r.height, 2600), fill: hasBg ? bg : 'transparent', radius: Math.min(radius, 40), border: bw > 0 ? cs.borderColor : '', bw: Math.min(bw, 3) });
    }
    var own = '';
    for (var c = 0; c < el.childNodes.length; c += 1) { if (el.childNodes[c].nodeType === 3) own += el.childNodes[c].textContent; }
    own = own.replace(/\\s+/g, ' ').trim();
    if (own.length > 1 && r.height < 400) {
      items.push({ t: 'text', x: left, y: top, w: r.width, h: r.height, text: own.slice(0, 140), color: cs.color, size: parseFloat(cs.fontSize) || 14, font: cs.fontFamily, weight: cs.fontWeight });
    }
    if (items.length > 900) break;
  }
  /* reading order: line-banded by y, then x */
  items.sort(function(a, b){ var ay = Math.floor(a.y / 26), by = Math.floor(b.y / 26); return ay !== by ? ay - by : a.x - b.x; });
  if (!items.length) return;

  /* ── the stage ─────────────────────────────────────────────────────── */
  var canvas = doc.createElement('canvas');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var H = Math.min(scrollH, 8000);
  canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:2147483000;pointer-events:auto;';
  doc.body.appendChild(canvas);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = H + 'px';

  var chip = doc.createElement('div');
  chip.style.cssText = 'position:fixed;z-index:2147483001;right:14px;bottom:14px;display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:999px;background:rgba(12,14,18,.92);color:#e8e4da;font:600 12px/1 system-ui,sans-serif;border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 30px rgba(0,0,0,.4);';
  chip.innerHTML = '<span>🎬 <b>REPLAY</b> — rebuilt from the real page · no AI agents</span><button id="__zinSkip" style="all:unset;cursor:pointer;padding:4px 10px;border-radius:999px;background:#e8e4da;color:#14161a;font:700 11px system-ui">تخطي ✕</button>';
  doc.body.appendChild(chip);

  var ctx = canvas.getContext('2d');
  var skip = false;
  doc.getElementById('__zinSkip').addEventListener('click', function(){ skip = true; });
  window.addEventListener('keydown', function(e){ if (e.key === 'Escape') skip = true; }, { once: true });

  var stage = { i: 0, t0: 0, done: false, start: 0 };
  var SPAN = 9000; /* ms of redraw */
  var PALETTE = [['#d9f24f', '#7ac7ff'], ['#ff8bd0', '#ffd166'], ['#9d8bff', '#5ef2c0'], ['#ffa24a', '#7dd7ff']];
  var pair = PALETTE[Math.floor(rand() * PALETTE.length)];
  function ease(k){ return 1 - Math.pow(1 - k, 3); }

  function drawBox(item, k){
    var s = 0.86 + 0.14 * ease(k);
    var w = item.w * s, h = item.h * s;
    var cx = item.x + item.w / 2, cy = item.y + item.h / 2;
    var x = cx - w / 2, y = cy - h / 2;
    ctx.save();
    if (item.fill && item.fill !== 'transparent') { ctx.globalAlpha = Math.min(1, 0.4 + 0.6 * k); ctx.fillStyle = item.fill; rr(x, y, w, h, item.radius); ctx.fill(); }
    if (item.border) { ctx.globalAlpha = Math.min(1, k + 0.15); ctx.strokeStyle = item.border; ctx.lineWidth = item.bw || 1.5; rr(x, y, w, h, item.radius); ctx.stroke(); }
    ctx.restore();
    /* the size badge, halfway through */
    if (k > 0.45 && w > 70) {
      var label = Math.round(item.w) + '×' + Math.round(item.h);
      ctx.font = '700 11px system-ui,sans-serif';
      var tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = 'rgba(10,12,16,.85)'; rr(cx - tw / 2, cy - 11, tw, 22, 11); ctx.fill();
      ctx.fillStyle = '#d9f24f'; ctx.fillText(label, cx - tw / 2 + 7, cy + 4);
    }
  }
  function drawText(item, k){
    var count = Math.max(1, Math.floor(item.text.length * Math.min(1, k * 1.35)));
    ctx.save();
    ctx.font = (item.weight >= 700 ? '700 ' : '400 ') + item.size + 'px ' + (item.font || 'system-ui');
    ctx.fillStyle = item.color || '#eee';
    ctx.globalAlpha = 0.25 + 0.75 * k;
    ctx.fillText(item.text.slice(0, count), item.x, item.y + item.size);
    if (k < 1) { ctx.globalAlpha = 1; ctx.fillText('▌', item.x + ctx.measureText(item.text.slice(0, count)).width + 2, item.y + item.size); }
    ctx.restore();
  }
  function rr(x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function frame(now){
    if (!stage.start) stage.start = now;
    var elapsed = skip ? SPAN : now - stage.start;
    var target = Math.min(items.length, Math.floor((elapsed / SPAN) * items.length) + (elapsed >= SPAN ? items.length : 0));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* dark veil, fading out at the very end */
    var veil = elapsed >= SPAN ? Math.max(0, 1 - (now - (stage.endAt || now)) / 500) : 1;
    ctx.fillStyle = 'rgba(10,12,16,' + (0.93 * veil) + ')';
    ctx.fillRect(0, 0, window.innerWidth, H);

    /* cursor positions: item i centered; two trailing companions with offsets */
    var drawnFrom = items.slice(Math.max(0, stage.i - 40), Math.min(items.length, stage.i + 1));
    while (stage.i < Math.min(target, items.length)) { items[stage.i]._k = 0; stage.i += 1; }
    var progress = stage.i / items.length;
    var cursorX = window.innerWidth * 0.5 + Math.cos(progress * 6.4) * window.innerWidth * 0.33;
    var cursorY = H * (1 - progress * 0.92) + Math.sin(progress * 9.1) * 120;
    var currentItem = items[Math.min(items.length - 1, Math.max(0, stage.i - 1))];
    if (currentItem) { cursorX = currentItem.x + currentItem.w / 2; cursorY = currentItem.y + currentItem.h / 2; }

    /* draw everything up to now with per-item easing */
    for (var i = 0; i < Math.min(stage.i, items.length); i += 1) {
      var item = items[i];
      var age = now - (item._at || (item._at = now - rand() * 120));
      var k = Math.min(1, (age + (skip ? 400 : 0)) / 380 + 0.25);
      if (item.t === 'box') drawBox(item, k); else drawText(item, k);
    }
    /* the three cursors */
    var cxs = [cursorX, cursorX + 130 + Math.sin(now / 700) * 46, cursorX - 120 + Math.cos(now / 830) * 42];
    var cys = [cursorY, cursorY + 96 + Math.cos(now / 760) * 40, cursorY - 84 + Math.sin(now / 640) * 38];
    for (var cIdx = 0; cIdx < 3; cIdx += 1) {
      ctx.save();
      ctx.shadowBlur = 14; ctx.shadowColor = pair[cIdx % 2];
      ctx.fillStyle = pair[cIdx % 2];
      ctx.beginPath(); ctx.arc(cxs[cIdx], cys[cIdx], 7 - cIdx * 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 0.75;
      ctx.strokeStyle = pair[cIdx % 2]; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cxs[cIdx], cys[cIdx], 11 + Math.sin(now / 240 + cIdx) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    if (elapsed >= SPAN && !stage.endAt) stage.endAt = now;
    if (stage.endAt && now - stage.endAt > 650) { finish(); return; }
    requestAnimationFrame(frame);
  }
  function finish(){
    canvas.remove(); chip.remove(); window.__zinReplay = false;
  }
  requestAnimationFrame(frame);
})();
`;

/** Injects the replay player. The replay starts on load; skipping/Escape ends it and removes the overlay. */
export function injectReplay(html: string): string {
  const tag = `<script>${RUNNER}</script>`;
  const at = html.lastIndexOf("</body>");
  if (at !== -1) return `${html.slice(0, at)}${tag}${html.slice(at)}`;
  return html + tag;
}
