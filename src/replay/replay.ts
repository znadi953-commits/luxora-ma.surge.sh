/* « Watch the swarm rebuild it » — the Swarm Rebuild lesson, built clean-room.
   swarm-rebuild is an Entertainment-grade DOM replay: snapshot the page's real DOM into
   primitives, wipe to dark, redraw piece by piece with fake cursors. No AI, no agents —
   deterministic theatre, and that is what we build here. Zin's label is honest: this is a
   REPLAY of the actual page, not a multi-agent generation. The user's own page is the source;
   the animation is a function of its content (seeded), identical on every replay.

   Two delivery modes, both injected into the built page (the sandboxed iframe runs inline
   scripts):
   • Preview (⌥ injectReplay) — auto-starts inside Zin Chat's preview pane.
   • Published /p/<id> (⌥ injectReplayButton) — visitors keep the real live page; one floating
     « شاهد البناء — replay » button mounts the replay on demand, then it cleans itself up.

   Adaptive everywhere: the player re-snapshots and restarts on resize/orientation change,
   caps pixel ratio at 2, scales cursor/badge geometry for small phones vs 4K TV canvases,
   uses a 44px+ touch target for «تخطي», and stands down entirely when the visitor prefers
   reduced motion. Skip with the button or Escape. */

const RUNNER = `
(function(){
  if (window.__zinReplayMounted) return;
  window.__zinReplayMounted = true;

  var EXCLUDED = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, LINK: 1, META: 1, CANVAS: 1, IFRAME: 1 };
  function reducedMotion(){ return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /* seed PRNG from the page content — identical replay every time */
  var seed = 2166136261 >>> 0;
  var seedText = (document.title || '') + '|' + Math.max(document.documentElement.scrollHeight, 1200);
  for (var i = 0; i < seedText.length; i += 1) { seed ^= seedText.charCodeAt(i); seed = Math.imul(seed, 16777619) >>> 0; }
  function rand(){ seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }

  function buildSnapshot(){
    var doc = document;
    var scrollH = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight, 1200);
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
    items.sort(function(a, b){ var ay = Math.floor(a.y / 26), by = Math.floor(b.y / 26); return ay !== by ? ay - by : a.x - b.x; });
    return { items: items, scrollH: Math.min(scrollH, 8000) };
  }

  var state = null; /* {canvas, ctx, chip, items, scrollH, i, start, endAt} */
  var SPAN = 9000;
  var PALETTE = [['#d9f24f', '#7ac7ff'], ['#ff8bd0', '#ffd166'], ['#9d8bff', '#5ef2c0'], ['#ffa24a', '#7dd7ff']];
  var pair = PALETTE[Math.floor(rand() * PALETTE.length)];
  function ease(k){ return 1 - Math.pow(1 - k, 3); }
  function rr(ctx, x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function unit(){ return Math.min(1.5, Math.max(0.72, window.innerWidth / 1280)); }

  function teardown(){
    if (!state) return;
    state.canvas.remove(); state.chip.remove();
    state = null; /* remount always allowed: resize restart + fab re-click */
  }

  function mount(){
    if (reducedMotion()) return;
    var snap = buildSnapshot();
    if (!snap.items.length) return;
    var doc = document;
    var u = unit();
    var canvas = doc.createElement('canvas');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.cssText = 'position:absolute;left:0;top:0;z-index:2147483000;pointer-events:auto;';
    doc.body.appendChild(canvas);
    var chip = doc.createElement('div');
    var fontPx = Math.max(11, Math.min(13, 10 + u * 2));
    chip.style.cssText = 'position:fixed;z-index:2147483001;right:max(10px, env(safe-area-inset-right));bottom:max(12px, env(safe-area-inset-bottom));display:flex;gap:10px;align-items:center;max-width:92vw;padding:8px 12px;border-radius:999px;background:rgba(12,14,18,.92);color:#e8e4da;font:600 ' + fontPx + 'px/1.2 system-ui,sans-serif;border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 30px rgba(0,0,0,.4);';
    chip.innerHTML = '<span style="overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">🎬 <b>REPLAY</b> — مل الصفحة الحقيقية · no AI agents</span><button id="__zinSkip" style="all:unset;flex:0 0 auto;cursor:pointer;min-height:36px;display:inline-flex;align-items:center;padding:6px 14px;border-radius:999px;background:#e8e4da;color:#14161a;font:700 12px system-ui">تخطي ✕</button>';
    doc.body.appendChild(chip);
    state = { canvas: canvas, chip: chip, items: snap.items, scrollH: snap.scrollH, i: 0, start: 0, endAt: 0, dpr: dpr };
    layoutCanvas();
    state.ctx = canvas.getContext('2d');
    doc.getElementById('__zinSkip').addEventListener('click', function(){ finish(); }, { once: true });
    window.addEventListener('keydown', onKey, { once: true });
    requestAnimationFrame(frame);
  }
  function onKey(e){ if (e.key === 'Escape') finish(); }
  function layoutCanvas(){
    if (!state) return;
    var dpr = state.dpr;
    state.canvas.width = Math.floor(window.innerWidth * dpr);
    state.canvas.height = Math.floor(state.scrollH * dpr);
    state.canvas.style.width = window.innerWidth + 'px';
    state.canvas.style.height = state.scrollH + 'px';
  }
  var resizeT = 0;
  window.addEventListener('resize', function(){
    clearTimeout(resizeT);
    resizeT = setTimeout(function(){
      if (!state) return;
      var wasRunning = !state.endAt;
      teardown();
      if (wasRunning && !reducedMotion()) mount(); /* fresh snapshot at the new geometry */
    }, 220);
  });

  function finish(){
    if (!state) return;
    window.removeEventListener('keydown', onKey);
    teardown();
    var fab = document.getElementById('__zinReplayFab');
    if (fab) fab.style.display = '';
  }

  function drawBox(ctx, item, k, u){
    var s = 0.86 + 0.14 * ease(k);
    var w = item.w * s, h = item.h * s;
    var cx = item.x + item.w / 2, cy = item.y + item.h / 2;
    var x = cx - w / 2, y = cy - h / 2;
    ctx.save();
    if (item.fill && item.fill !== 'transparent') { ctx.globalAlpha = Math.min(1, 0.4 + 0.6 * k); ctx.fillStyle = item.fill; rr(ctx, x, y, w, h, item.radius); ctx.fill(); }
    if (item.border) { ctx.globalAlpha = Math.min(1, k + 0.15); ctx.strokeStyle = item.border; ctx.lineWidth = item.bw || 1.5; rr(ctx, x, y, w, h, item.radius); ctx.stroke(); }
    ctx.restore();
    if (k > 0.45 && w > 70 && h > 40 && w < window.innerWidth * 0.72) { /* skip full-width bars (nav) — badge stays readable, no collision with the links */
      var label = Math.round(item.w) + '×' + Math.round(item.h);
      var fs = Math.max(10, Math.round(11 * u));
      ctx.font = '700 ' + fs + 'px system-ui,sans-serif';
      var tw = ctx.measureText(label).width + 14 * u;
      ctx.fillStyle = 'rgba(10,12,16,.85)'; rr(ctx, cx - tw / 2, cy - 11 * u, tw, 22 * u, 11 * u); ctx.fill();
      ctx.fillStyle = '#d9f24f'; ctx.fillText(label, cx - tw / 2 + 7 * u, cy + 4 * u);
    }
  }
  function drawText(ctx, item, k){
    var count = Math.max(1, Math.floor(item.text.length * Math.min(1, k * 1.35)));
    ctx.save();
    ctx.font = (parseInt(item.weight, 10) >= 700 ? '700 ' : '400 ') + item.size + 'px ' + (item.font || 'system-ui');
    ctx.fillStyle = item.color || '#eee';
    ctx.globalAlpha = 0.25 + 0.75 * k;
    ctx.fillText(item.text.slice(0, count), item.x, item.y + item.size);
    if (k < 1) { ctx.globalAlpha = 1; ctx.fillText('▌', item.x + ctx.measureText(item.text.slice(0, count)).width + 2, item.y + item.size); }
    ctx.restore();
  }

  function frame(now){
    if (!state) return;
    var doc = document;
    var s = state, ctx = s.ctx;
    var H = s.scrollH;
    var elapsed = (s.endAt ? SPAN : now - s.start);
    if (!s.start) { s.start = now; elapsed = 0; }
    var target = Math.min(s.items.length, Math.floor((elapsed / SPAN) * s.items.length) + (elapsed >= SPAN ? s.items.length : 0));
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    var veil = s.endAt ? Math.max(0, 1 - (now - s.endAt) / 500) : 1;
    ctx.fillStyle = 'rgba(10,12,16,' + (0.93 * veil) + ')';
    ctx.fillRect(0, 0, window.innerWidth, H);

    while (s.i < Math.min(target, s.items.length)) { s.items[s.i]._at = now + rand() * 140; s.i += 1; }
    var currentItem = s.items[Math.min(s.items.length - 1, Math.max(0, s.i - 1))];
    var cursorX = currentItem ? currentItem.x + currentItem.w / 2 : window.innerWidth / 2;
    var cursorY = currentItem ? currentItem.y + currentItem.h / 2 : H * 0.3;
    var u = unit();

    for (var i = 0; i < Math.min(s.i, s.items.length); i += 1) {
      var item = s.items[i];
      var age = now - item._at;
      var k = Math.min(1, age / 380 + 0.25);
      if (item.t === 'box') drawBox(ctx, item, k, u); else drawText(ctx, item, k);
    }
    var progress = s.i / s.items.length;
    var cxs = [cursorX, cursorX + 130 * u + Math.sin(now / 700) * 46, cursorX - 120 * u + Math.cos(now / 830) * 42];
    var cys = [cursorY, cursorY + 96 * u + Math.cos(now / 760) * 40, cursorY - 84 * u + Math.sin(now / 640) * 38];
    for (var cIdx = 0; cIdx < 3; cIdx += 1) {
      ctx.save();
      ctx.shadowBlur = 14 * u; ctx.shadowColor = pair[cIdx % 2];
      ctx.fillStyle = pair[cIdx % 2];
      ctx.beginPath(); ctx.arc(cxs[cIdx], cys[cIdx], (7 - cIdx * 1.6) * u, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.globalAlpha = 0.75;
      ctx.strokeStyle = pair[cIdx % 2]; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cxs[cIdx], cys[cIdx], (11 + Math.sin(now / 240 + cIdx) * 3) * u, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    if (elapsed >= SPAN && !s.endAt) s.endAt = now;
    if (s.endAt && now - s.endAt > 650) { finish(); return; }
    requestAnimationFrame(frame);
  }

  window.__zinReplayStart = function(){
    if (state) return;
    mount();
    var fab = document.getElementById('__zinReplayFab');
    if (fab) fab.style.display = 'none';
  };
  return window.__zinReplayStart;
})();
`;

/** Auto-start replay (Zin Chat preview). */
export function injectReplay(html: string): string {
  const tag = `<script>${RUNNER}window.__zinReplayStart && window.__zinReplayStart();</script>`;
  const at = html.lastIndexOf("</body>");
  if (at !== -1) return `${html.slice(0, at)}${tag}${html.slice(at)}`;
  return html + tag;
}

/** Floating «شاهد البناء — replay» button; the visitor keeps the live page until they ask. */
export function injectReplayButton(html: string): string {
  const fab = `<button id="__zinReplayFab" aria-label="شاهد إعادة البناء — replay" style="position:fixed;z-index:2147482000;right:max(12px, env(safe-area-inset-right));bottom:max(16px, env(safe-area-inset-bottom));display:inline-flex;gap:8px;align-items:center;padding:12px 16px;min-height:44px;border:0;border-radius:999px;background:rgba(12,14,18,.92);color:#e8e4da;font:600 13px/1 system-ui,sans-serif;box-shadow:0 10px 34px rgba(0,0,0,.45);cursor:pointer;">🎬 <span>شاهد البناء — replay</span></button>
<script>(function(){var b=document.getElementById('__zinReplayFab');if(!b||b.__wired)return;b.__wired=1;b.addEventListener('click',function(){window.__zinReplayStart&&window.__zinReplayStart();});})();</script>`;
  const tag = `<script>${RUNNER}</script>${fab}`;
  const at = html.lastIndexOf("</body>");
  if (at !== -1) return `${html.slice(0, at)}${tag}${html.slice(at)}`;
  return html + tag;
}
