import type { Metadata } from "next";
import Link from "next/link";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";

import "@/app/base.css";
import "@/app-shell/shell.css";
import "@/app-shell/managed-agents.css";

/* /managed-agents — Zin Managed Agents : « Décris l'objectif, l'équipe d'agents s'occupe du reste. »
 *
 * Même promesse que les « managed agents » du marché, avec le moteur maison : le runtime graph
 * (src/graph/) tourne déjà en prod — intake → plan → supervisor → research → work → critique →
 * approve → write — chaque nœud est checkpointed, approve interrompt le run et attend un humain,
 * critique a un budget de révision (2). Rien ici n'est une promesse : tout ce que la page affirme
 * est lisible dans le code et visible sur /agents, qui dessine le run en direct. */

export const metadata: Metadata = {
  title: "Zin Managed Agents — صف الهدف، والتيم يدير الباقي",
  description:
    "Explain how Zin's managed agent team works: describe a goal, and an intake → plan → research → work → critique → approve → write graph ships it — checkpointed, resumable, human-in-the-loop, free pour commencer.",
  robots: { index: true, follow: true },
};

const NODES: { name: string; role: string; approve?: boolean }[] = [
  { name: "intake", role: "يستقبل الهدف، ينظف الـ goal ويثبت المدخلات — ماشي مجرد prompt خام" },
  { name: "plan", role: "Planner كيخرج خطة منظمة (JSON) — الهدف، الخطوات، واش خاصو بحث ولا لا" },
  { name: "supervisor", role: "سياسة مكتوبة ماشي موديل — بحال «ماكاينش draft → work»، متوقعة ورخيصة" },
  { name: "research", role: "أول شي وثائق Zin، ومن بعد الويب — كل نتيجة كتبقى مصادرها (web_search · read_url)" },
  { name: "work", role: "Worker كيتيب الـ draft — أداة + draft، ReAct مشي كلام حلو" },
  { name: "critique", role: "Critic كيآمن: ship ولا revise — بـ budget 2 revisions كيحبس الحلبني" },
  { name: "approve", role: "يوقف التشغيل كامل ويتسولك: نكتب الجواب ولا نبدلو؟ — human-in-the-loop حقيقي، محفوظ فالcheckpoint", approve: true },
  { name: "write", role: "Writer كيكتب الجواب النهائي من الـ draft المصدّق + المصادر" },
];

export default function ManagedAgentsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="managed-agents" />

      {/* ── hero ── */}
      <header className="zn-hero">
        <span className="zn-eyebrow"><span className="zn-badge" style={{ background: "#ff8a3c", color: "#1a0d00" }}>LIVE</span> ZIN MANAGED AGENTS</span>
        <h1>Décris l&apos;objectif.<br /><em>L&apos;équipe d&apos;agents</em> s&apos;occupe du reste.</h1>
        <p className="zn-lead">نفس الفكرة ديال managed agents — غير بالطريق ديالنا: تيم مصغّر كيخطط، كيقلّب، كيآمن الغلط، وكيوقف يسولك قبل ما يكتب. بلا infrastructure من عندك، بلا backend engineers، وبلا ورقة تسعيرة فبداية.</p>
        <div className="zn-hero-cta">
          <Link href="/copilot" className="zn-btn zn-btn-primary zn-btn-lg">عطيني هدف ← /copilot</Link>
          <Link href="/agents" className="zn-btn zn-btn-lg">شوف الـ graph حيّ</Link>
        </div>
        <p className="zn-hero-note">مجاني للبداءة — 6 runs live فالساعة بلا حساب · Dry Run بلا ما يتخلص شي token</p>
      </header>

      {/* ── 5 steps ── */}
      <section className="zn-section" aria-labelledby="ma-steps">
        <div className="zn-section-head">
          <h2 id="ma-steps">كيفاش كيخدم — <em style={{ color: "var(--accent)", fontStyle: "normal" }}>5 خطوات</em></h2>
          <p>من جملتين بحال «عطي الهدف» للجواب مآمن — نفس الرحلة كل مرة، بلا تفاجؤات.</p>
        </div>
        <ol className="zn-steps zn-ma-grid" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          <li className="zn-step-card"><h3>Décris</h3><p>الهدف فجملتين — بالدارجة، français ولا English. مثال: «كتب ليا إطلاق منتج للسوق المغربي بالـ budget اللي معي».</p></li>
          <li className="zn-step-card"><h3>Génère</h3><p>Planner ديال Zin كيخرج خطة منظمة — الهدف، الخطوات المرتبة، واش محتاج بحث ولا لا. ماشي كساب prompts: عقدة كاملة بـJSON contract.</p></li>
          <li className="zn-step-card"><h3>Environnement</h3><p>التيم كيخدم فوق graph بحال LangGraph غير بكود ديالنا: كل عقدة checkpointed، visit budget، وsupervisor سياسة مكتوبة.</p></li>
          <li className="zn-step-card"><h3>Connecte</h3><p>web_search و read_url للمصادر الحقيقية، أول شي وثائق Zin نفسها، و<Link href="/mcp" style={{ color: "var(--accent)" }}>MCP</Link> read-only للأدوات الخارجية — كل مصدر محفوظ فالنتيجة.</p></li>
          <li className="zn-step-card"><h3>Lance &amp; déploie</h3><p>Run من <Link href="/copilot" style={{ color: "var(--accent)" }}>/copilot</Link> زر 🤖 ولا من <Link href="/agents" style={{ color: "var(--accent)" }}>/agents</Link>. approve كيوقف ويتسولك — الجواب النهائي كيتسجل ومحفوظ.</p></li>
        </ol>
      </section>

      {/* ── the 5-phase loop ── */}
      <section className="zn-section" aria-labelledby="ma-loop" style={{ paddingTop: 0 }}>
        <div className="zn-section-head">
          <h2 id="ma-loop">دورة حياة الـ agent — <em style={{ color: "var(--accent)", fontStyle: "normal" }}>الحلقة الخمسة</em></h2>
          <p>نفس الحلقة اللي كيتعلمها كل وكيل: perception → reasoning → planning → action → evaluation — ومن بعد يرجع، أحسن بشوية.</p>
        </div>
        <div className="zn-ma-loop-wrap">
          <svg viewBox="0 0 720 470" role="img" aria-label="حلقة عمل الوكيل: Perception ثم Reasoning ثم Planning ثم Action ثم Évaluation ويرجع للبداية">
            <defs>
              <marker id="ma-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0.8 L 10 5 L 0 9.2 z" fill="#d1fe17" fillOpacity="0.9" />
              </marker>
            </defs>

            {/* المدار */}
            <ellipse cx="360" cy="250" rx="205" ry="128" fill="none" stroke="rgba(255,255,255,0.07)" strokeDasharray="3 7" />

            {/* الأسهم */}
            <path d="M 360 122 A 205 128 0 0 1 555 210" fill="none" stroke="#d1fe17" strokeOpacity="0.75" strokeWidth="1.6" markerEnd="url(#ma-arrow)" />
            <path d="M 555 210 A 205 128 0 0 1 480 355" fill="none" stroke="#d1fe17" strokeOpacity="0.75" strokeWidth="1.6" markerEnd="url(#ma-arrow)" />
            <path d="M 480 355 A 205 128 0 0 1 240 355" fill="none" stroke="#d1fe17" strokeOpacity="0.75" strokeWidth="1.6" markerEnd="url(#ma-arrow)" />
            <path d="M 240 355 A 205 128 0 0 1 165 210" fill="none" stroke="#ff8a3c" strokeOpacity="0.8" strokeWidth="1.6" markerEnd="url(#ma-arrow)" />
            <path d="M 165 210 A 205 128 0 0 1 360 122" fill="none" stroke="#d1fe17" strokeOpacity="0.75" strokeWidth="1.6" markerEnd="url(#ma-arrow)" />

            {/* المركز */}
            <text x="360" y="244" textAnchor="middle" fontSize="16" fontWeight="750" fill="#eef0f0">Zin agent loop</text>
            <text x="360" y="266" textAnchor="middle" fontSize="10.5" fill="#7d8587">8 nodes · checkpointed · resumable</text>

            {/* 1 Perception — الأعلى */}
            <circle cx="360" cy="122" r="15" fill="#111314" stroke="#d1fe17" strokeWidth="1.6" />
            <text x="360" y="126.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#d1fe17">1</text>
            <text x="360" y="90" textAnchor="middle" fontSize="14" fontWeight="720" fill="#eef0f0">Perception</text>
            <text x="360" y="72" textAnchor="middle" fontSize="10.5" fill="#a9afb0">جمع المعطيات — مصادر حقيقية قبل الكلام</text>

            {/* 2 Reasoning — اليمين */}
            <circle cx="555" cy="210" r="15" fill="#111314" stroke="#d1fe17" strokeWidth="1.6" />
            <text x="555" y="214.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#d1fe17">2</text>
            <text x="578" y="207" fontSize="13" fontWeight="720" fill="#eef0f0">Reasoning</text>
            <text x="578" y="224" fontSize="10" fill="#a9afb0">شنو عندنا وشنو ناقص</text>

            {/* 3 Planning — أسفل يمين */}
            <circle cx="480" cy="355" r="15" fill="#111314" stroke="#d1fe17" strokeWidth="1.6" />
            <text x="480" y="359.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#d1fe17">3</text>
            <text x="503" y="351" fontSize="13" fontWeight="720" fill="#eef0f0">Planning</text>
            <text x="503" y="369" fontSize="10" fill="#a9afb0">الخطوات بترتيب (plan)</text>

            {/* 4 Action — أسفل ليسر */}
            <circle cx="240" cy="355" r="15" fill="#111314" stroke="#d1fe17" strokeWidth="1.6" />
            <text x="240" y="359.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#d1fe17">4</text>
            <text x="217" y="351" textAnchor="end" fontSize="13" fontWeight="720" fill="#eef0f0">Action</text>
            <text x="217" y="369" textAnchor="end" fontSize="10" fill="#a9afb0">work + critique، حدّها 2 revisions</text>

            {/* 5 Évaluation — ليسر */}
            <circle cx="165" cy="210" r="15" fill="#111314" stroke="#ff8a3c" strokeWidth="1.8" />
            <text x="165" y="214.5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#ff8a3c">5</text>
            <text x="142" y="207" textAnchor="end" fontSize="13" fontWeight="720" fill="#eef0f0">Évaluation</text>
            <text x="142" y="224" textAnchor="end" fontSize="10" fill="#a9afb0">الحكم — ship ولا revise</text>
          </svg>
          <p style={{ textAlign: "center", color: "var(--tx3)", fontSize: 12.5, margin: "14px 0 4px" }}>كل دورة كتزيد من جودة الخطة — والنقص ماشي دايما الرجوع لـ Perception: critique يقدر يرجع لـ work مباشرة، من نفس الـ checkpoint.</p>
        </div>
      </section>

      {/* ── the real graph, node by node ── */}
      <section className="zn-section" aria-labelledby="ma-nodes" style={{ paddingTop: 0 }}>
        <div className="zn-section-head">
          <h2 id="ma-nodes">شنو كاين داخل <em style={{ color: "var(--accent)", fontStyle: "normal" }}>فعلياً</em></h2>
          <p>كل ما كاين بهاد الصفحة كيتشغل فالسيت دابا — عقدة عقدة، من الكود.</p>
        </div>
        <div className="zn-ma-trace">
          {NODES.map((node, index) => (
            <div key={node.name} className={node.approve ? "zn-ma-node zn-ma-node--approve" : "zn-ma-node"}>
              <b>{index + 1}</b>
              <span className="zn-ma-name">{node.name}</span>
              <span>{node.role}</span>
            </div>
          ))}
        </div>
        <pre className="zn-ma-pre" aria-hidden="true">{`data: {"type":"node_start","node":"critique","label":"Critic","step":14}
data: {"type":"tool","call":{"name":"web_search","ok":true,"ms":843}}
data: {"type":"interrupt","node":"approve","question":"نكتب الجواب النهائي من هاذ الـdraft؟","options":["ship","revise"]}
data: {"type":"run_end","status":"done","steps":17,"tokens":4211}`}</pre>
      </section>

      {/* ── honesty: what ships today vs later ── */}
      <section className="zn-section" aria-labelledby="ma-honest" style={{ paddingTop: 0 }}>
        <div className="zn-section-head">
          <h2 id="ma-honest">صادقين: <em style={{ color: "var(--accent)", fontStyle: "normal" }}>شنو كاين وشنو لّا</em></h2>
          <p>شفنا التعميمات اللي كتنكتب على الوكلاء — حنّا كتبيني غير اللي نقدروا نثبتوه.</p>
        </div>
        <div className="zn-ma-two">
          <div className="zn-ma-panel">
            <span className="zn-ma-tag" style={{ borderColor: "rgba(94,224,138,0.4)", color: "#8ce6ab" }}>دابا كاين</span>
            <ul>
              <li><span className="yes">✓</span>تيم intake → write كيتشغل فـ<Link href="/copilot" style={{ color: "var(--tx)" }}>/copilot</Link> (زر 🤖) و<Link href="/agents" style={{ color: "var(--tx)" }}>/agents</Link></li>
              <li><span className="yes">✓</span>Approval حقيقي: التشغيل كيوقف ويسولك قبل ما يكتب — ونجي الجواب يستأنف من الـ checkpoint</li>
              <li><span className="yes">✓</span>Checkpointing بعد كل عقدة — طاح السيستام ولا سدّيتي النافذة، الـ run يتستأنف مشي من الصفر</li>
              <li><span className="yes">✓</span>critique بـ budget 2 revisions — ماشي critique دا لا نهائي</li>
              <li><span className="yes">✓</span>مصادر حقيقية: وثائق Zin أولاً، من بعد web_search مع الـ links ديالها</li>
              <li><span className="yes">✓</span>مجاني للبداءة: 6 تشغيلات حيّة فالساعة بلا حساب + Dry Run بلا tokens</li>
            </ul>
          </div>
          <div className="zn-ma-panel">
            <span className="zn-ma-tag" style={{ borderColor: "rgba(255,201,87,0.4)", color: "#ffd88a" }}>لّا دابا — كاين طريقها</span>
            <ul>
              <li><span className="no">✕</span>Managed cron / webhooks — تشغيل مجدول بلا ماتفتح الموقع (قريب، ونشرها ملي تستقر)</li>
              <li><span className="no">✕</span>MCP <u>write</u> من عندك — دابا read-only (<Link href="/mcp" style={{ color: "var(--tx)" }}>/mcp</Link>)؛ الكتابة محبوسة خلف مصادقة</li>
              <li><span className="no">✕</span>Fleet بالوكلاء المتوازيين بحال Claude Managed Agents Beta — التيم ديالنا sequential بميزانية revisions، واضحة ومُراقَبة</li>
              <li><span className="no">✕</span>SLA وbilling بالساعة — كامل مجاني دابا، أي تغيير يتعلن هنا قبل ما يتفعل</li>
            </ul>
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="zn-section" aria-labelledby="ma-faq" style={{ paddingTop: 0 }}>
        <div className="zn-section-head">
          <h2 id="ma-faq">أسئلة <em style={{ color: "var(--accent)", fontStyle: "normal" }}>متوقعة</em></h2>
        </div>
        <div className="zn-faq">
          <details>
            <summary>واش خاصني نزل شي حاجة؟</summary>
            <p>لا. /copilot خدمة — والنسخة PWA كتتسطب على التلفون من المتصفح (Partager ← Sur l&apos;écran d&apos;accueil). التيم كيتشغل سيرفر ديالنا، الهاتف غير كيتفرج.</p>
          </details>
          <details>
            <summary>كيفاش نوثق فالوابص، الجواب ماشي hallucination؟</summary>
            <p>ثلاث عيون ماشي عين وحدة: planner كيحدد، worker كيتيب، critique كيأمن. وعقدة approve ما كتمضي للكتابة بلا «ship» من عندك. والـ research محطو بالمصادر مشي كلام مهزوم.</p>
          </details>
          <details>
            <summary>شحال كيخلص؟</summary>
            <p>البداية مجانية: 6 تشغيلات حيّة فالساعة بلا حساب. بلا حساب ومالي محدود فـ tokens مجانية؛ الـ Dry Run (scripted model) كامل بلاش. أي تسعير جديد يتعلن هنا قبل ما يتفعل.</p>
          </details>
          <details>
            <summary>علاش «Managed»؟ شنو كتديروا أنتم وشنو ندير أنا؟</summary>
            <p>حنّا: البنية، التشغيل، الـ checkpoints، الميزانية والرقابة. أنت: الهدف والجواب على سؤال الوكيل ملي يوقف. بحال Claude Managed Agents — الفكرة، unstack ديالنا، مجاني للبداءة.</p>
          </details>
        </div>
      </section>

      {/* ── CTA ── */}
      <div className="zn-cta-band">
        <h2>الزر كاين فـ Copilot: 🤖</h2>
        <p>افتح، عطّل شي هدف صعب — وشوف التيم كيخطط، كيرد، وكيوقف يسولك.</p>
        <div className="zn-hero-cta">
          <Link href="/copilot" className="zn-btn zn-btn-primary zn-btn-lg">Zin Copilot ←</Link>
          <Link href="/agents" className="zn-btn zn-btn-lg">شوف الـ runtime حيّ</Link>
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}
