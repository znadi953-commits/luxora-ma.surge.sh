import json, pathlib
JS = pathlib.Path("/tmp/zin.js").read_text()

HTML = """<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="زين — ماسكوت مرسوم ب الصيغة: 10 حالات، 6 ألوان، كارطة. ملف واحد، بلا سيرفر.">
<title>زين · الماسكوت</title>
<style>
:root{color-scheme:dark;--bg:#0b0d12;--card:#0f1218;--line:#1e2430;--dim:#93a0b1;--txt:#e6eef8;--acc:#a3e635}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--txt);font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",sans-serif;line-height:1.6;-webkit-text-size-adjust:100%}
.wrap{max-width:1060px;margin:0 auto;padding:0 16px 72px}
header{position:sticky;top:0;z-index:9;background:rgba(11,13,18,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.bar{max-width:1060px;margin:0 auto;padding:9px 16px;display:flex;align-items:center;gap:6px;overflow-x:auto}
.bar b{color:var(--acc);font-size:15px;letter-spacing:-.02em;margin-inline-end:6px}
.bar a{color:var(--dim);text-decoration:none;font-size:12.5px;padding:5px 9px;border-radius:999px;white-space:nowrap}
.bar a:hover,.bar a[aria-current="true"]{color:var(--txt);background:#161b24}
.k{margin:20px 0 0;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--acc)}
h1{font-size:clamp(24px,4.6vw,40px);line-height:1.15;letter-spacing:-.025em;margin:8px 0 10px;font-weight:700}
.lead{color:var(--dim);font-size:14.5px;max-width:72ch;margin:0}
.lead code,.mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.9em;background:rgba(255,255,255,.07);padding:1px 6px;border-radius:6px}
section{margin-top:26px}
.hero{display:grid;grid-template-columns:minmax(0,270px) minmax(0,1fr);gap:22px;align-items:center;margin-top:14px}
@media(max-width:820px){.hero{grid-template-columns:1fr;justify-items:center;text-align:center}}
.hero .art{width:100%;max-width:270px;display:grid;place-items:center}
.hero .art svg{width:100%;height:auto;filter:drop-shadow(0 18px 40px rgba(0,0,0,.55))}
h2{font-size:15px;margin:0 0 3px}
.sub{margin:0 0 12px;color:var(--dim);font-size:13px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.chip{display:inline-flex;align-items:center;gap:7px;padding:6px 10px;border:1px solid var(--line);border-radius:11px;background:#0d1117;color:var(--dim);font-size:12px;cursor:pointer;font-family:inherit}
.chip:hover{color:var(--txt);border-color:#2c3444}
.chip[aria-pressed="true"]{border-color:var(--acc);color:var(--txt);background:rgba(163,230,53,.07)}
.chip i{width:11px;height:11px;border-radius:4px;display:inline-block;flex:0 0 auto}
.cards{border:1px solid var(--line);border-radius:20px;background:var(--card);padding:16px}
.grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px}
@media(max-width:880px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:520px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.cell{margin:0;border:1px solid var(--line);border-radius:15px;background:#0a0d12;padding:8px 4px 9px;display:grid;justify-items:center;gap:2px;cursor:pointer;transition:border-color .15s,background .15s}
.cell:hover{border-color:#2c3444}
.cell[aria-pressed="true"]{border-color:var(--acc);background:rgba(163,230,53,.06)}
.cell .a svg{width:96px;height:96px;display:block}
@media(max-width:520px){.cell .a svg{width:84px;height:84px}}
.cell b{font-size:12.5px;font-weight:600}
.cell em{font-style:normal;font-size:10px;color:#77828f;font-family:ui-monospace,Menlo,monospace}
.form{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:4px}
@media(max-width:700px){.form{grid-template-columns:1fr}}
label{display:grid;gap:5px;font-size:12px;color:var(--dim)}
input{padding:9px 11px;border:1px solid var(--line);border-radius:11px;background:#07090d;color:var(--txt);font-size:13.5px;font-family:inherit;width:100%}
input:focus{outline:none;border-color:var(--acc)}
.cw{display:grid;place-items:center;margin-top:16px}
.card{width:min(340px,100%);aspect-ratio:4/5;border:1px solid var(--line);border-radius:20px;background:radial-gradient(92% 72% at 50% 26%,#151c29,#070a0f);padding:20px 18px;display:grid;align-content:space-between;justify-items:center;overflow:hidden}
.card .top{width:100%;display:flex;justify-content:space-between;font:11px ui-monospace,Menlo,monospace;color:#5b6675}
.card .a svg{width:150px;height:150px}
.card .say{text-align:center}
.card .say b{display:block;font-size:19px;margin-bottom:5px}
.card .say span{font-size:13px;color:#c4ccd8}
.card .st{font:10.5px ui-monospace,Menlo,monospace;letter-spacing:.14em;color:var(--acc);text-transform:uppercase}
ul{margin:8px 0 0;padding-inline-start:18px;color:var(--dim);font-size:13.5px}
li{margin:6px 0}
li b{color:var(--txt);font-weight:600}
footer{margin-top:34px;padding-top:16px;border-top:1px solid var(--line);color:#5b6675;font-size:12px;text-align:center}
</style></head><body>
<header><div class="bar">
  <b>zin.</b>
  <a href="#mascot" data-nav>الماسكوت</a>
  <a href="#states" data-nav>10 حالات</a>
  <a href="#card" data-nav>الكارطة</a>
  <a href="#where" data-nav>فين كاينة</a>
  <span style="flex:1"></span>
  <span style="font-size:11px;color:#5b6675;white-space:nowrap">ملف واحد · بلا سيرفر</span>
</div></header>
<div class="wrap">
  <p class="k">زين · the mascot</p>
  <h1>حرف الـ Z، و الصيغة اللي كتعطيه شكلو</h1>
  <p class="lead">كل شخصية هنا هي <code>&lt;svg&gt;</code> واحد. بلا خط، بلا صورة، بلا فيديو، بلا شبكة. الجسم من الصيغة <code>|x/rx|<sup>2.7</sup> + |y/ry|<sup>2.7</sup> = 1</code> — n=2 دائرة، n=4.5 مربع، و <b style="color:var(--txt)">2.7</b> هو الوسادة.</p>

  <section id="mascot" class="hero">
    <div class="art" id="big"></div>
    <div>
      <h2 id="t">الحالة: كيخدم</h2>
      <p class="sub" id="s">orbit · 2400ms — ring فيها فراغ كيدور: شيء كيتنفذ.</p>
      <div class="chips" id="colourChips"></div>
      <div class="chips" id="stateChips"></div>
    </div>
  </section>

  <section id="states" class="cards">
    <h2>10 حالات — كل واحدة ب حركة و ب معنى</h2>
    <p class="sub">الحالة كتجي من الevents ديال الagent: <span class="mono">status</span> · <span class="mono">step</span> · <span class="mono">result</span> · <span class="mono">note</span> · <span class="mono">grade</span> · <span class="mono">error</span> · <span class="mono">done</span>. إلا توصلو جوج، اللي أشد كيربح.</p>
    <div class="grid" id="grid"></div>
  </section>

  <section id="card" class="cards">
    <h2>الكارطة — جملة وحدة، ملف واحد</h2>
    <p class="sub">كتب الاسم و الجملة، الكارطة كتتبدل دغيا. ف السيت الحقيقي كتخرج من <span class="mono">/api/mascot?card=1&amp;…</span>.</p>
    <div class="form">
      <label>الاسم · name<input id="cn" value="Zin" maxlength="40"></label>
      <label>الجملة · one line<input id="cs" value="كل خدمة كتبان، و كل رقم كيتقاس." maxlength="120"></label>
    </div>
    <div class="cw"><div class="card">
      <div class="top"><span>↯ ZIN</span><span id="date"></span></div>
      <div class="a" id="cardArt"></div>
      <div class="say"><b id="cnOut">Zin</b><span id="csOut">كل خدمة كتبان، و كل رقم كيتقاس.</span></div>
      <div class="st" id="cst">كيخدم · WORKING</div>
    </div></div>
  </section>

  <section id="where" class="cards">
    <h2>فين كاينة ف السيت الحقيقي</h2>
    <ul>
      <li><b>/</b> — الصفحة اللولة: وجه صغير حدا Face ف الbar، و سطر ف الوسط فيه 3 حالات و زر «See all ten states».</li>
      <li><b>/mascot</b> — الصفحة الكاملة، مفتوحة بلا تسجيل (Make ← «زين · الماسكوت»، ولا ⌘K «mascot»).</li>
      <li><b>/api/mascot?state=party&amp;colour=nvidia&amp;size=512</b> — الشخصية كملف SVG، بلا حساب.</li>
      <li><b>/agent</b> — الbuddy ف الزاوية، كيقرا الrun و كيتسكر ب كليك.</li>
      <li><b>هاد الصفحة</b> — نفس الشي بلا سيرفر: كتحل من التيليفون، من الإيميل، و بلا نت.</li>
    </ul>
  </section>

  <footer>زين · ماسكوت مرسوم ب الصيغة — 10 حالات، 6 ألوان، كارطة.<br>هاد الملف كيولد كل شخصية ف الbraowser: ما كيدير حتى طلب للشبكة.</footer>
</div>
<script>__JS__</script>
<script>
(function(){
  var Z = window.ZIN, S = Z.MASCOT_STATES;
  var AR = {}, EN = {}, MOT = {};
  S.forEach(function(k){ AR[k] = Z.STATE_TEXT[k].ar; EN[k] = Z.STATE_TEXT[k].en; MOT[k] = Z.MOTION[k]; });
  var COLOURS = [["zin","زين"],["gemini","gemini"],["groq","groq"],["mistral","mistral"],["nvidia","nvidia"],["openrouter","openrouter"]];
  var state = "work", colour = "zin";

  function svg(k, c, size){ return Z.mascotSvg({ state: k, colour: c, size: size }); }

  document.getElementById("grid").innerHTML = S.map(function(k){
    return '<figure class="cell" data-state="'+k+'"><div class="a" data-art="'+k+'"></div><b>'+AR[k]+'</b><em>'+k+' · '+MOT[k].id+' · '+MOT[k].ms+'ms</em></figure>';
  }).join("");

  document.getElementById("colourChips").innerHTML = COLOURS.map(function(p){
    return '<button class="chip" data-colour="'+p[0]+'" type="button"><i style="background:'+Z.colourFor(p[0])+'"></i><span dir="ltr">'+p[1]+'</span></button>';
  }).join("");
  document.getElementById("stateChips").innerHTML = S.map(function(k){
    return '<button class="chip" data-state="'+k+'" type="button">'+AR[k]+'</button>';
  }).join("");

  function paint(){
    document.getElementById("big").innerHTML = svg(state, colour, 300);
    document.getElementById("t").textContent = "الحالة: " + AR[state];
    document.getElementById("s").textContent = MOT[state].id + " · " + MOT[state].ms + "ms — " + MOT[state].what;
    Array.prototype.forEach.call(document.querySelectorAll("[data-art]"), function(el){
      el.innerHTML = svg(el.getAttribute("data-art"), colour, 96);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.cell'), function(cell){
      cell.setAttribute("aria-pressed", String(cell.getAttribute("data-state") === state));
    });
    Array.prototype.forEach.call(document.querySelectorAll('.chip[data-state]'), function(ch){
      ch.setAttribute("aria-pressed", String(ch.getAttribute("data-state") === state));
    });
    Array.prototype.forEach.call(document.querySelectorAll('.chip[data-colour]'), function(ch){
      ch.setAttribute("aria-pressed", String(ch.getAttribute("data-colour") === colour));
    });
    document.getElementById("cardArt").innerHTML = svg(state, colour, 150);
    document.getElementById("cst").textContent = AR[state] + " · " + EN[state].toUpperCase();
  }
  document.body.addEventListener("click", function(e){
    var t = e.target.closest("[data-state],[data-colour]");
    if (!t) return;
    if (t.hasAttribute("data-state")) state = t.getAttribute("data-state");
    if (t.hasAttribute("data-colour")) colour = t.getAttribute("data-colour");
    paint();
  });
  function sync(){
    document.getElementById("cnOut").textContent = document.getElementById("cn").value || "—";
    document.getElementById("csOut").textContent = document.getElementById("cs").value || "—";
  }
  document.getElementById("cn").addEventListener("input", sync);
  document.getElementById("cs").addEventListener("input", sync);
  document.getElementById("date").textContent = new Date().toISOString().slice(0,10);
  paint();
})();
</script>
</body></html>"""

out = HTML.replace("__JS__", JS)
pathlib.Path("/home/user/public-site/index.html").write_text(out)
print("written", len(out)//1024, "KB")
