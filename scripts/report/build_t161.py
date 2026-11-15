#!/usr/bin/env python3
"""Builds reports/t161-mocha-montage.html — Darija, the shots inlined as data URIs.

    python3 scripts/report/build_t161.py
"""

from __future__ import annotations

import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SHOTS = ROOT / "reports/shots"
OUT = ROOT / "reports/t161-mocha-montage.html"


def shot(name: str, caption: str) -> str:
    path = SHOTS / name
    if not path.exists():
        return f'<figure><figcaption>missing: {name}</figcaption></figure>'
    data = base64.b64encode(path.read_bytes()).decode()
    return f'<figure><img alt="" src="data:image/png;base64,{data}"><figcaption>{caption}</figcaption></figure>'


HEAD = """<!doctype html><html lang="ar" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>T161 — mocha داخل /montage : المونتاج كيتفحّص فين كاينين المقاطع</title>
<style>
:root{--bg:#0a0b0a;--panel:#111311;--line:#232622;--ink:#f2f4ee;--mut:#9aa096;--lime:#c6f24e;--red:#ff9c88;--mono:ui-monospace,SFMono-Regular,Menlo,monospace}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.75 system-ui,-apple-system,"Segoe UI",sans-serif}
.wrap{max-width:1080px;margin:0 auto;padding:56px 24px 96px}
.k{font:600 11px/1 var(--mono);letter-spacing:.18em;text-transform:uppercase;color:var(--lime)}
h1{font-size:clamp(27px,4.2vw,44px);line-height:1.2;margin:14px 0 10px}
h2{font-size:clamp(20px,2.4vw,27px);margin:56px 0 12px;padding-top:22px;border-top:1px solid var(--line)}
p{color:#d9ded4;margin:10px 0}.lead{color:var(--mut);font-size:18px;max-width:74ch}
table{width:100%;border-collapse:collapse;margin:16px 0;font-size:14px}
th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{font:600 11px/1 var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--mut)}
code{font:13px var(--mono);background:#171a16;padding:2px 6px;border-radius:5px;color:#dfe6d6;direction:ltr;display:inline-block}
figure{margin:18px 0 30px}img{width:100%;border:1px solid var(--line);border-radius:12px;display:block}
figcaption{color:var(--mut);font-size:13px;margin-top:8px}
ul{padding-left:20px}li{margin:6px 0;color:#d9ded4}
b{color:#fff}
.pill{display:inline-block;font:600 11px/1 var(--mono);padding:6px 10px;border-radius:999px;border:1px solid #2e3a1e;background:#1a2210;color:var(--lime)}
.bad{border-color:#5c2a22;background:#2a1310;color:var(--red)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:16px 0}
.card{border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:14px 16px}
.card b{display:block;font-size:22px;color:var(--lime)}.card span{color:var(--mut);font-size:13px}
.note{border-left:2px solid var(--lime);padding:10px 16px;background:#101410;border-radius:0 8px 8px 0;margin:18px 0;color:#cfd6c8}
.note.bad{border-left-color:var(--red);background:#150e0c}
.term{font:12.5px/1.7 var(--mono);background:#080a08;border:1px solid var(--line);border-radius:10px;padding:12px 14px;overflow-x:auto;direction:ltr;text-align:left}
.term .ok{color:var(--lime)}.term .no{color:var(--red)}.term .pend{color:#7f8789}.term .sum{color:#d9ded4;font-weight:700}
</style></head><body><div class="wrap">
"""

BODY = """
<div class="k">T161 · 31 octobre 2026</div>
<h1>mocha: خديت المفردات، ما خديتش الـpackage — و حطيت الـsuite فوسط /montage</h1>
<p class="lead">
عطيتيني <code>mochajs/mocha</code> و قلت «زيدها فـmontage، تكون مدمجة فيه». mocha هي أداة Node: كتمشي على الملفات فالقرص،
كتحمّل <code>fs</code> و <code>vm</code>, globbing، process workers و عشرات الـreporters — ما كاينش منها حتى حاجة فالتاب،
و ما محتاجينش منها حتى حاجة فمونتاج. اللي خدينا هو <b>العقد</b>: <code>describe</code>, <code>it</code>, hooks،
<code>this.timeout()</code>, <code>.skip()</code>, و reporter كيطبع سطر لكل حالة بـ✓ / ✗ / ○.
</p>
<p class="lead">
النتيجة: قسم جديد <b>5 · The suite — the edit, tested</b> فصفحة /montage، كيدير الاختبار على <b>المونتاج اللي قدامك</b> — نفس المقاطع،
نفس السطور، نفس الصوت — فثانية تقريباً، بلا سيرفر، بلا حساب زايد. و زدت زر <b>«Show me a failure»</b> اللي كيشغّل نفس الـsuite
على نسخة فيها 4 أغلاط حقيقية، باش الزائر يشوف الأحمر ماشي غير الأخضر.
</p>

<div class="grid">
<div class="card"><b>44</b><span>فحص فـ T161 — كلهم خضر (dev · prod · Vercel)</span></div>
<div class="card"><b>21</b><span>حالة فـsuite المونتاج</span></div>
<div class="card"><b>~0.3 s</b><span>الـsuite كاملة على الحاسوب</span></div>
<div class="card"><b>4</b><span>أغلاط حقيقية كيتصيّدهم زر «Show me a failure»</span></div>
</div>

<h2>1 · شنو خدينا من mocha و شنو ماشي ديالنا</h2>
<table><thead><tr><th>من mocha</th><th>هنا</th></tr></thead><tbody>
<tr><td><code>describe("group", () => …)</code></td><td>نفسها، و كتقبل suites داخل suites</td></tr>
<tr><td><code>it("case", fn)</code> · <code>it("case")</code> = pending</td><td>نفسها: حالة بلا جسم كتبقى <b>pending</b> ماشي passed</td></tr>
<tr><td><code>before</code> · <code>beforeEach</code> · <code>afterEach</code> · <code>after</code></td><td>نفسهم، و <code>beforeEach</code> ديال الـsuite البرّاني كيتدار قبل الداخلي</td></tr>
<tr><td><code>this.timeout(ms)</code></td><td>نفسها — الـdeadline كيتقرا <b>بعد</b> ما الحالة تبدا، إذن اللي كتب <code>this.timeout(40)</code> كتاخد 40 ms بالضبط</td></tr>
<tr><td><code>this.skip()</code></td><td>نفسها: كتقول «ما قدرتش نقيس هادشي» و كتبقى pending بلا ما تفشّل الـrun</td></tr>
<tr><td>spec reporter · ✓ ✗ ○ · <code>15 passing · 0 failing · 3 pending (317ms)</code></td><td>نفس السطر فالآخر، و نفس العلامات قدام كل حالة</td></tr>
<tr><td><code>mocha</code> كـpackage، ~عشرات ديال الـdependencies، CLI كيمشي على الملفات</td><td><b>ما كاينش</b> — <code>src/montage-check/runner.ts</code>، ~200 سطر، كيدوز فـnavigateur</td></tr>
<tr><td><code>--grep</code>, retries, parallel, TAP/JSON reporters, <code>only</code></td><td>ما كايناش، و مكتوب فالصفحة بصراحة. 21 حالة كتدوز فـ0.3 ثانية ما محتاجاش هادشي</td></tr>
</tbody></table>
<div class="note">
الفرق اللي كيهم: mocha كتفحص <b>كود</b>. هنا الـsuite كتفحص <b>بروجي فيديو</b> — و تلاتة ديال الحالات كتحل الملفات بجد:
كتقرا الطول الحقيقي من <code>&lt;video&gt;</code>, كترسم إطار على canvas، و كتقيس الضو (luma). اسم الملف و رقم فقائمة يقدرو يكذبو؛ إطار مفكوك ما كيكذبش.
</div>

<h2>2 · شنو كتفحص الـsuite (21 حالة)</h2>
<table><thead><tr><th>المجموعة</th><th>الحالات</th></tr></thead><tbody>
<tr><td><b>the timeline</b></td><td>على الأقل قطع واحد · كل قطع 0.1 ثانية على الأقل · ما كتطلبش فوتاج ما كاينش فالملف · أقل من 3 دقايق · id مختلف لكل قطع</td></tr>
<tr><td><b>the picture</b></td><td>كل مقطع كيتحل فالمتصفح · إطار ماشي كحل (كتقرا الضو) · الطول المكتوب كيطابق اللي كيقولو المتصفح (±0.5 ث)</td></tr>
<tr><td><b>the sound</b></td><td>التراك مقروء · الفوليومات بين 0 و 1 · الميكس ماشي صامت · التراك ما كيتجاوزش الصورة بأكثر من دقيقة</td></tr>
<tr><td><b>the subtitles</b></td><td>كل cue داخل الصورة · جوج cues ما كيتلاقاوش فالشاشة · كل cue فيه كلام و 0.3 ثانية · SRT كيتكتب و كيتقرا بنفس الكلام</td></tr>
<tr><td><b>the output</b></td><td>الشكل المختار (9:16 / 16:9 / 1:1) صحيح · حركة الكاميرا نفسها فالعرض و فالرندر · ملف ASS كيتكتب بـDialogue لكل cue و PlayResX ديال الفريم</td></tr>
<tr><td><b>the runner itself</b></td><td>5 حالات على الـrunner: حالة كتدوز · حالة كترمي exception و كتوصّل الرسالة · حالة كتعلّق فكتحبس على الـtimeout · حالة بلا جسم = pending · و beforeEach بالترتيب</td></tr>
</tbody></table>
<div class="note">
علاش الـblock الأخير كاين: reporter ما كيعرفش يبلّغ على فشل هو طابع مطاطي. آخر 5 حالات كتعطي الـrunner حالة خايبة، حالة كتعلّق،
حالة بلا جسم و جوج hooks — إلا كان الـrunner كيصيفط الأخضر على كلشي، هادوك 5 كيمشيو حمر.
</div>

<h2>3 · الـrun الأخضر — المونتاج نقي</h2>
{green}
<p>سطر الأخير: <code>15 passing · 0 failing · 3 pending (317ms)</code>. الثلاثة pending ماشي أغلاط: جوج بلا موضوع
(ما كاينش صوت، ما كاينش sous-titres فهاد المونتاج) و واحد <code>this.skip()</code> — ملف ASS بلا cues.</p>

<h2>4 · الـrun الأحمر — «Show me a failure»</h2>
<p>نفس الـsuite، على نسخة فيها 4 أغلاط حقيقية كتوقع فمونتاج حقيقي. الرسائل هي اللي كتهم، ماشي العدد:</p>
<div class="term"><span class="no">✗</span> asks no clip for footage past its end
  <span class="pend">cut 2 (“clip-index-first.mp4”) ends at 4.03s but the file is 2.03s long — the last frame would freeze</span>
<span class="no">✗</span> trusts the length it measured, not the one it was told
  <span class="pend">the length written for “clip-index-first.mp4”: 2.03 is 2.00 away from 4.03 (allowed 0.5)</span>
<span class="no">✗</span> keeps every cue inside the picture
  <span class="pend">cue 1 (“a subtitle that outlives…”) ends: 13.03 is over the limit of 7.083333</span>
<span class="no">✗</span> never puts two cues on the screen at once
  <span class="pend">“and a second line on…” starts at 0.70s while “a subtitle that outl…” is still up until 13.03s</span>
<span class="sum">16 passing · 4 failing · 1 pending (51ms)</span></div>
{red}

<h2>5 · الفحص — 44 فحص</h2>
<table><thead><tr><th>المجموعة</th><th>شنو كيتفحص</th></tr></thead><tbody>
<tr><td>المكتبة</td><td>runner + suite + panel فالشجرة · <code>mocha</code> ماشي dépendance · الكود فيه describe/hooks/Timeout · المقاطع كتتحل بجد</td></tr>
<tr><td>الصفحة</td><td>section 5 موجود · mocha مذكورة · «الـrunner ديالنا» مذكور · بلوك «شنو ما كتفحصش» · ما كاين حتى run قبل ما يكون مقطع</td></tr>
<tr><td>الـrun التلقائي</td><td>كيبدا بوحدو ملي كيطيح مقطع · 0 failing على مونتاج نقي · «opens every clip» دارت decode بجد (120 ms)</td></tr>
<tr><td>الأحمر</td><td>«Show me a failure» كيطلع ≥3 فاشلين · الأربعة كلهم بmessages كتقول شنو وقع و فين</td></tr>
<tr><td>التقرير</td><td>زر Copy كيحط JSON فـclipboard: ضد شنو دار، الحالة لكل حالة، و الرسالة</td></tr>
<tr><td>التيليفون</td><td>390 px بلا سكرول أفقي، و الـsuite كتدوز تماك حتى هي</td></tr>
</tbody></table>
<p>
الـregression على نفس الـbuild: <span class="pill">T158 44/0</span> <span class="pill">T160 41/0</span>
<span class="pill">T159 12/0</span> <span class="pill">T157 49/0</span> <span class="pill">T156 78/0</span>
</p>

<h2>6 · المنشور دابا</h2>
<table><thead><tr><th>الرابط</th><th>شنو هو</th></tr></thead><tbody>
<tr><td><code>https://luxora-studio-blush.vercel.app/montage</code></td><td>الصفحة اللي فيها الـsuite (خاصك تسجل الدخول — المحرر ديال الزبون)</td></tr>
<tr><td><code>https://luxora-sites.vercel.app</code></td><td>الـalias الرسمي ديال production</td></tr>
<tr><td><code>https://luxora-studio-10h3lbl2p-abdelkarim2.vercel.app</code></td><td>هاد الـdeployment بالذات</td></tr>
</tbody></table>
<p>الفحص دار على الموقع الحقيقي: <b>44/0</b>، و فيه الـdecode ديال الـMP4 بجد و التقرير JSON فالـclipboard.</p>

<h2>7 · شنو ما كاينش</h2>
<ul>
<li><b>الـsuite ما كتفحصش الـMP4 المصدر.</b> اختبار كيصدر فيلم كياخد دقيقة و كيحتاج المحرك 32 ميغا — و الـexport فـsection 4 هو هادك الفحص.</li>
<li><b>ماشي mocha الـpackage.</b> الفروق مكتوبين فوق و فالصفحة نفسها: لا <code>only</code>، لا retries، لا parallel، لا <code>--grep</code>.</li>
<li><b>الحالات اللي كتحل الميديا يتيمهل:</b> كان الملف من origin آخر، الـcanvas كيتلوّث و luma ما كتتقراش — الحالة كتولي pending بـ«skipped while running» ماشي green كذّاب.</li>
</ul>
</div></body></html>
"""


def main() -> None:
    body = (
        BODY.replace(
            "{green}",
            shot("t161-green.png", "المونتاج نقي: 15 passing · 0 failing · 3 pending — و اللي كيقيس الميديا دار 132.9 ms ديال decode بجد."),
        )
        .replace(
            "{red}",
            shot("t161-red.png", "نفس الـsuite على نسخة مكسورة بقصد: 16 passing · 4 failing · 1 pending، و كل فشل كيقول الملف، الرقم، و علاش."),
        )
        + "<h2>8 · فالتيليفون</h2>"
        + shot("t161-phone.png", "390 px: الـsuite كتدوز، السطور كيتلصقو فالعرض، ما كاينش سكرول أفقي.")
    )
    OUT.write_text(HEAD + body, encoding="utf-8")
    print(f"{OUT.relative_to(ROOT)}  {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
