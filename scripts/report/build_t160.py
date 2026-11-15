#!/usr/bin/env python3
"""Builds reports/t160-manimgx-mathviz.html — the page in Darija, the shots inlined as data URIs.

    python3 scripts/report/build_t160.py
"""

from __future__ import annotations

import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / "reports/shots"
OUT = ROOT / "reports/t160-manimgx-mathviz.html"


def shot(name: str, caption: str) -> str:
    path = SHOTS / name
    if not path.exists():
        return f'<figure><figcaption>missing: {name}</figcaption></figure>'
    data = base64.b64encode(path.read_bytes()).decode()
    return (
        '<figure><img alt="" src="data:image/png;base64,'
        f'{data}"><figcaption>{caption}</figcaption></figure>'
    )


HEAD = """<!doctype html><html lang="ar" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>T160 — /math : خمسة مشاهد رياضية، مرسومة هنا، و MP4 حقيقي</title>
<style>
:root{--bg:#0a0b0a;--panel:#111311;--line:#232622;--ink:#f2f4ee;--mut:#9aa096;--lime:#c6f24e;--mono:ui-monospace,SFMono-Regular,Menlo,monospace}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.75 system-ui,-apple-system,"Segoe UI",sans-serif}
.wrap{max-width:1080px;margin:0 auto;padding:56px 24px 96px}
.k{font:600 11px/1 var(--mono);letter-spacing:.18em;text-transform:uppercase;color:var(--lime)}
h1{font-size:clamp(28px,4.4vw,46px);line-height:1.15;letter-spacing:-.02em;margin:14px 0 10px}
h2{font-size:clamp(20px,2.4vw,28px);margin:56px 0 12px;padding-top:22px;border-top:1px solid var(--line)}
p{color:#d9ded4;margin:10px 0}.lead{color:var(--mut);font-size:18px;max-width:74ch}
table{width:100%;border-collapse:collapse;margin:16px 0;font-size:14px}
th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{font:600 11px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--mut)}
code{font:13px var(--mono);background:#171a16;padding:2px 6px;border-radius:5px;color:#dfe6d6}
figure{margin:18px 0 30px}img{width:100%;border:1px solid var(--line);border-radius:12px;display:block}
figcaption{color:var(--mut);font-size:13px;margin-top:8px}
ul{padding-left:20px}li{margin:6px 0;color:#d9ded4}
b{color:#fff}
.pill{display:inline-block;font:600 11px/1 var(--mono);padding:6px 10px;border-radius:999px;border:1px solid #2e3a1e;background:#1a2210;color:var(--lime)}
.bad{border-color:#5c2a22;background:#2a1310;color:#ff9c88}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:16px 0}
.card{border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:14px 16px}
.card b{display:block;font-size:22px;color:var(--lime)}.card span{color:var(--mut);font-size:13px}
.note{border-left:2px solid var(--lime);padding:10px 16px;background:#101410;border-radius:0 8px 8px 0;margin:18px 0;color:#cfd6c8}
.note.bad{border-left-color:#ff9c88;background:#150e0c}
</style></head><body><div class="wrap">
"""

BODY = """
<div class="k">T160 · 31 octobre 2026</div>
<h1>manimgx: خديت الفكرة، ما خديتش 30 ميغا فالصفحة</h1>
<p class="lead">
عطيتيني <code>academa-labs/manimgx</code> و قلت «هاذي، و عطيني لينك ديال Vercel باش نعطيك token».
هاذي جاوبت على الجزء اللول: <b>manimgx محرك حقيقي</b> — Manim CE بلغة Python فوق نواة Rust + wgpu، و فالمتصفح كيخدم
بـ Pyodide فـ Web Worker و WebGPU. بصح ما يمكنش يتحط فصفحة عمومية: 30 ميغا مفسّر، WebGPU اللي بزاف ديال التيليفونات ما كيبانش عندهم،
و أول رسم كياخد عشرات الثواني. القاعدة ديال هاد الستوديو: <b>أداة ما كتخدمش قدام الزائر ماشي أداة</b>.
</p>
<p class="lead">
إذن بنيت <code>/math</code>: نفس الفكرة (المشهد = دالة ديال الوقت <code>(t) =&gt; Prim[]</code>)، مرسومة على canvas، بصفر dépendance،
كتخدم فكل تيليفون فثانية — و كتخرّج <b>MP4 H.264 حقيقي</b> بمحرك FFmpeg اللي الستوديو عندو من قبل.
</p>

<div class="grid">
<div class="card"><b>41</b><span>فحص فـ T160 — كلهم خضر (dev و prod)</span></div>
<div class="card"><b>5</b><span>مشاهد رياضية، كل واحدة كتبدل فالصورة</span></div>
<div class="card"><b>120</b><span>إطار فـ 4 ثواني · 30 fps · avc1</span></div>
<div class="card"><b>~10 s</b><span>باش يخرج MP4 فـ 720p (بعد تحميل المحرك)</span></div>
</div>

<h2>1 · علاش ما دخلناش manimgx كـ dépendance</h2>
<table><thead><tr><th>شنو عند manimgx</th><th>علاش ما صلحاتش هنا</th><th>شنو دارنا بلاصتها</th></tr></thead><tbody>
<tr><td>Pyodide (Python فـ Web Worker) + WebGPU</td><td>~30 ميغا تحميل قبل أول صورة، و adaptateur WebGPU ماشي موجود فبزاف ديال الهواتف</td><td>canvas 2D، صفر تحميل، كترسم فأول ثانية</td></tr>
<tr><td>API ديال Manim CE (<code>Scene</code>, <code>Create</code>, <code>Transform</code>, <code>MathTex</code>)</td><td>API ديال Python — ما كتمشيش فـ TypeScript بلا جسر</td><td>نفس المفردات فـ TypeScript: <code>scene.draw(t, frame, knob) =&gt; Prim[]</code></td></tr>
<tr><td>LaTeX كامل، 3D، ملايين النقط</td><td>وزن ثقيل على صفحة عمومية، و الهدف ديال الصفحة عرض ماشي محرّك</td><td>Unicode فالفرمولات، 5 مشاهد مكتوبة بالإيد — و الصفحة كتقول هادشي بصراحة</td></tr>
<tr><td>الرندر على السيرفر</td><td>السيرفر عندو 2 GB RAM و ما كيديرش GPU</td><td>الرندر فـ navigateur + FFmpeg فـ WebAssembly (نفس <code>encodeFrames</code> ديال /montage و /motion)</td></tr>
</tbody></table>
<div class="note">
الخلاصة اللي كتبتها فالصفحة نفسها: <b>«Ce n'est pas Manim»</b>. اللي بغا درس كامل كامل، الأدوات هي manimgx ولا Manim CE.
اللي بغا يشوف الرياضيات كتبدل قدامو دابا، بلا تثبيت و بلا 30 ميغا — هادي الصفحة.
</div>

<h2>2 · شنو خدينا من manimgx و شنو بنينا هنا</h2>
<table><thead><tr><th>من manimgx (الفكرة)</th><th>مبني هنا (الكود)</th></tr></thead><tbody>
<tr><td>المشهد دالة ديال الوقت، ماشي فيديو مسجّل</td><td><code>src/mathviz/scene.ts</code> — <code>Scene = { seconds, control?, draw(t, frame, knob) }</code></td></tr>
<tr><td>محاور، تدريج، <code>Create</code>، <code>Transform</code>، وقت التشغيل</td><td><code>axes()</code>, <code>fade()</code>, <code>prim</code> union: line / path / circle / dot / text / rect</td></tr>
<tr><td>مفردات <code>ThreeDScene</code></td><td>المكعب: دوران yaw/pitch، إسقاط منظوري، ترتيب الوجوه بالعمق، و إضاءة على الـnormale</td></tr>
<tr><td>«سرعة» و «عدد المصطلحات» كـparamètres</td><td>مقبض واحد لكل مشهد: termes · vitesse · vers n</td></tr>
<tr><td>الإخراج فيديو</td><td>FFmpeg WASM فـ التاب ديالك: 30 fps، H.264، yuv420p، 16:9 / 9:16 / 1:1</td></tr>
</tbody></table>
<p>الملفات: <code>src/mathviz/scene.ts</code> (المشاهد) · <code>src/mathviz/draw.ts</code> (الراسم) · <code>src/mathviz/encode.ts</code> (الإخراج) ·
<code>src/mathviz-ui/math-client.tsx</code> + <code>math.css</code> (الصفحة) · <code>src/app/math/page.tsx</code> (المسار).</p>

<h2>3 · الخمسة مشاهد — كلهم كيتحركو، و كلهم رياضيات حقيقية</h2>
{scenes}

<h2>4 · الإخراج: MP4 حقيقي، ماشي WebM مسجّل</h2>
<p>
MediaRecorder كيسجّل فالوقت الحقيقي و كيعطي WebM اللي نص التيليفونات ما كيشاركوهش. هنا الصور كترسم وحدة بوحدة، و من بعد
FFmpeg كيدير منهم H.264. الفحص فـ <code>scripts/audit/audit_t160.py</code> كيقرا البايتات و كيفكّك الـboxes: ftyp/isom، moov، avc1،
و مدة 4.00 ثانية بالضبط.
</p>
<table><thead><tr><th>شنو طلبنا</th><th>شنو خرج (مقيس)</th></tr></thead><tbody>
<tr><td>4 ثواني · 30 fps</td><td><code>120 images</code> · مدة <code>4.00 s</code></td></tr>
<tr><td>16:9 · 1280×720</td><td><code>202 134 bytes</code> · 0.2 Mo · ~10 ثواني</td></tr>
<tr><td>9:16 · 720×1280</td><td><code>204 008 bytes</code> · فكّها OpenCV: 120 إطار، 30 fps، 720×1280</td></tr>
<tr><td>ترميز</td><td><code>ftypisom</code> · <code>moov</code> · <code>avc1</code> · <code>yuv420p</code></td></tr>
</tbody></table>
{export_shot}

<h2>5 · الفحص — 41 فحص، كلهم خضر</h2>
<table><thead><tr><th>المجموعة</th><th>شنو كيتفحص</th></tr></thead><tbody>
<tr><td>الصفحة</td><td>200 بلا حجاب، h1 واحد، canvas موجود، 5 مشاهد، مانيمغكس مذكور، بلوك «Ce que cette page n'est pas»</td></tr>
<tr><td>الرسم</td><td>كل مشهد: بكسل مضيء (&gt; 1500)، و الصورة كتبدل بين جوج إطارات</td></tr>
<tr><td>المقابض</td><td>السلايدر كيبدل القراءة، و n كبير كيعطي رسم أكثف</td></tr>
<tr><td>التحكم</td><td>pause كيحبس الساعة، و scrub كينقل المشهد</td></tr>
<tr><td>الإخراج</td><td>120 إطار، isom/moov/avc1، 4.00 s، و الفيديو كيتقرا فـ navigateur</td></tr>
<tr><td>الأبواب</td><td>/directory كتذكر الصفحة، و قائمة «Make» فيها /math</td></tr>
<tr><td>التيليفون</td><td>390 px بلا سكرول أفقي، الـcanvas كيبقى 16:9، و مرسوم بدقة الجهاز</td></tr>
</tbody></table>
<p>Regression على نفس الـbuild: <span class="pill">T159 24/0</span> <span class="pill">T158 44/0</span>
<span class="pill">T157 49/0</span> <span class="pill">T156 78/0</span></p>

<h2>6 · شنو ما كاينش (بالصراحة)</h2>
<ul>
<li><b>ماشي Manim:</b> لا LaTeX، لا <code>MathTex</code>، لا 3D بملايين النقط. 5 مشاهد مكتوبة هنا، الفرمولات بـUnicode.</li>
<li><b>5 مشاهد ماشي مكتبة:</b> زيدان مشهد كيتكتب فـ <code>scene.ts</code> كدالة وحدة، بصح ما كاينش محرّك سيناريو.</li>
<li><b>الصوت ما كاينش فالإخراج:</b> الـMP4 صورة فقط؛ الصوت كيتزاد فـ /montage.</li>
<li><b>المحرك 32 ميغا:</b> أول تصدير كيحمّل FFmpeg من CDN، من بعد كيبقى فالكاش.</li>
</ul>
<div class="note bad">
واحد الحاجة تصححت فالطريق: <code>/math</code> عمومية، و محرك FFmpeg كان محبوس ورا <code>proxy.ts</code> — كان كيرجع
<code>307 → /login</code> على <code>/ffmpeg/index.js</code>، و التصدير كان كيطيح بـ «Failed to fetch dynamically imported module».
زدت <code>/ffmpeg/</code> و <code>/fonts/plex</code> للقائمة العمومية، و التصدير ولا كيخدم بلا حساب.
</div>

<h2>7 · Vercel — منشورة دابا</h2>
<p>
الـtoken وصل، و النشر دار. الروابط اللي كتخدم دابا (كلهم نفس الـdeployment):
</p>
<table><thead><tr><th>الرابط</th><th>شنو هو</th></tr></thead><tbody>
<tr><td><code>https://luxora-studio-blush.vercel.app</code></td><td>الرابط اللي كنتي كتستعمل — دابا كيعرض T160</td></tr>
<tr><td><code>https://luxora-sites.vercel.app</code></td><td>الـalias الرسمي ديال production</td></tr>
<tr><td><code>https://luxora-studio-abdelkarim2.vercel.app</code></td><td>alias تلقائي</td></tr>
<tr><td><code>https://luxora-studio-ckd14r3ow-abdelkarim2.vercel.app</code></td><td>هاد الـdeployment بالذات</td></tr>
</tbody></table>
<div class="note">
أول محاولة نشر طاحت: <code>pnpm install</code> خرج بـ <code>ERR_PNPM_OUTDATED_LOCKFILE</code> — حيت <code>motion</code> تزاد فـpackage.json
فـT158 و <code>pnpm-lock.yaml</code> بقا قديم، و Vercel كيختار pnpm أوتوماتيكياً و كيدير <code>--frozen-lockfile</code>.
المشروع كيثبّت بـnpm (<code>package-lock.json</code> فيه motion 14.9.0)، إذن زدت <code>pnpm-lock.yaml</code> و <code>pnpm-workspace.yaml</code>
فـ<code>.vercelignore</code>: ما كنخليوش جوج lockfiles، و النشر ولا كيدير npm و كيدوز.
</div>
<p>
الفحص من بعد النشر، على الموقع الحقيقي ماشي على localhost: <span class="pill">T160 41/0</span>
<span class="pill">T158 44/0</span> <span class="pill">T157 49/0</span> <span class="pill">T156 78/0</span> — و
T160 على production كيدير التصدير بجد: 120 إطار، avc1، 4.00 s.
</p>
<p>
بلا ما تحبس الـtoken: من <code>https://vercel.com/account/tokens</code> دير <b>Delete</b> على التوكن اللي عطيتي — ما بقاش ليه لزوم،
و الـdeploys اللي جايين يقدرو يدوزو بـ<code>npx vercel --prod</code> من عندك.
</p>
<div class="note bad">
تصحيح صغير فالفحص: على موقع حقيقي <code>networkidle</code> كيقدر ما يجيش أبداً (الـshell كيستقصي <code>/api/auth/me</code>).
زوّدت fallback لـ<code>load</code> فـ<code>audit_t160.py</code> و <code>audit_t159.py</code>، حيت الفحص اللي كيفشل على صفحة خدامة ماشي فحص.
</div>
</div></body></html>
"""

SCENES = [
    (
        "t160-fourier.png",
        "<b>1 · Série de Fourier</b> — سلسلة ديال دوائر كتدور، و علو رأسها مرسوم مع الوقت كيعطي موجة مربعة. "
        "المقبض: عدد المصطلحات. الفرمولة فالصورة هي اللي كتحسب بجد: <code>Σ 4 sin((2k−1)ωt)/(π(2k−1))</code>.",
    ),
    (
        "t160-tangent.png",
        "<b>2 · Tangente</b> — <code>f(x) = x²/2 − 0,22</code>، و f′(x) = x: الميل هو الأفصول. الخط الأخضر مماس حقيقي "
        "(ماشي وتر): <code>y = f(a) + f′(a)(x − a)</code>، و الجوج أضلاع المنقطين كيبينو الارتفاع على المسافة.",
    ),
    (
        "t160-cube.png",
        "<b>3 · Cube</b> — yaw + pitch، إسقاط منظوري، الوجوه مرتبة بالعمق، الوجه اللي كيبان كيتظلل بالإضاءة على الـnormale، "
        "و اللي مورا كيتغطى. المقبض: السرعة.",
    ),
    (
        "t160-morph.png",
        "<b>4 · Cercle → carré</b> — <code>|x|ⁿ + |y|ⁿ = 1</code>: عند n = 2 دائرة، عند n ≈ 10 مربع. "
        "الرسم كيدوز من الدائرة للمربع فـ 7 ثواني، و الرقم مكتوب فالصورة.",
    ),
    (
        "t160-riemann.png",
        "<b>5 · Sommes de Riemann</b> — مستطيلات كترقّ و كتضيق تحت منحنى، و المجموع كيستقر: "
        "<code>Σ f(xᵢ)Δx</code> مكتوب فوق. المقبض: n الهدف.",
    ),
]


def main() -> None:
    scenes = "\n".join(shot(name, caption) for name, caption in SCENES)
    body = BODY.replace("{scenes}", scenes).replace(
        "{export_shot}",
        shot(
            "t160-export.png",
            "الإخراج فـ /math: الفيديو كيتقرا فالصفحة، التحميل، و العدد ديال الإطارات و الحجم و الوقت — نفس الأرقام اللي فالتقرير.",
        ),
    )
    # the last two shots are references, not part of the argument above
    body += "<h2>8 · الصفحة فالتيليفون</h2>" + shot(
        "t160-phone.png", "390 px: الـcanvas كيبقى 16:9 و مرسوم بدقة الجهاز، ما كاينش سكرول أفقي."
    )
    html = HEAD + body
    OUT.write_text(html, encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)}  {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
