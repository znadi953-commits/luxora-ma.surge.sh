import Link from "next/link";

import { SiteMenu } from "@/chat-simple/site-menu";
import { LeadForm } from "./lead-form";
import { ServicesFolder } from "./services-folder";
import { StrengthsCarousel } from "./strengths-carousel";
import { HeroChatBar } from "./hero-chat-bar";

import "@/chat-simple/simple.css";
import "./landing.css";

/* الصفحة الشاملة الوحيدة (طلب المالك 2026-11-23) : واجهة تسويقية كاملة في
 * صفحة وحدة — كتعرض نقاط القوة والخدمات كاملة بأثمنة السوق العالمي، ولكنها
 * ما كتخدمش بوحدها : الدخول للخدمة الحقيقية من بعد التسجيل (Google أو
 * إيميل) ← الشات. ستايل NEON بحال باقي الهوية. */

const BOTS = [
  { src: "/bots/bot-hero.jpg", name: "ZIN", role: "الوكيل الرئيسي · دارجة" },
  { src: "/bots/bot-lime.jpg", name: "RAKIB", role: "أمن ومراقبة" },
  { src: "/bots/bot-cyan.jpg", name: "MOJA", role: "محتوى وسوشيال" },
  { src: "/bots/bot-pink.jpg", name: "LAYLA", role: "تجارة وزبناء" },
  { src: "/bots/bot-dark.jpg", name: "SAYF", role: "كود وتطوير" },
  { src: "/bots/bot-white.jpg", name: "NOUR", role: "دعم ومساعدة" },
];

const STRENGTHS = [
  { icon: "🗣️", title: "كيهضر بالدارجة بصح", text: "مفهوم بالدارجة المغربية من أول كلمة — ماشي ترجمة حرفية، وكيفهم السوق المحلي والدرهم." },
  { icon: "🤖", title: "576 متخصصًا، ماشي بوت واحد", text: "قانون، مالية، أمن، تسويق، كود، بيانات، ورشات… كل متخصص بشخصيته وصوته وحدوده المصرح بها." },
  { icon: "🏆", title: "ممتحن قدامك: 500/500", text: "امتحان مغربي علني كامل النقط — النتائج منشورة وقابلة للتحقق، ماشي وعود تسويقية." },
  { icon: "🧰", title: "أدوات كتنفذ، ماشي غير كتهضر", text: "37 أمرًا، 34 API، مكتبة 193 وثيقة، بناء مواقع وتقارير — خدمة كتخرج بنتيجة." },
  { icon: "🛡️", title: "دفاع مدمج SENTINEL", text: "وكيل كيكتشف أدوات الاختراق ببصماتها ويحظر وينبه — حماية بمستوى الشركات، حتى للمواقع الصغيرة." },
  { icon: "⚖️", title: "قانوني وشفاف", text: "خصوصية واضحة، ما كنبيعوش البيانات، وأثمنة منشورة بمراجع السوق — بلا مفاجآت." },
];

const SERVICES = [
  { icon: "💬", name: "وكيل شات بالدارجة + 576 متخصص", desc: "محادثة كتخدم: أسئلة، مهام، متخصص لكل مجال، أوامر « / » جاهزة.", price: "من 99 درهم/شهر", market: "يقابل ChatGPT Plus بـ $20/شهر عالميًا" },
  { icon: "🌐", name: "بناء مواقع وتطبيقات", desc: "موقع/متجر/تطبيق من الشات مباشرة: تصميم NEON، صفحات، ونشر.", price: "داخل خطط 199–299", market: "الوكالات عالميًا: $200–500/شهر صيانة وتطوير" },
  { icon: "🛡️", name: "SENTINEL — حماية المواقع", desc: "كشف اختراق ببصمات الأدوات، مصيدة، حظر وتنبيهات Telegram للمالك.", price: "99 – 999 درهم/شهر", market: "Sucuri $9.99 · Cloudflare Pro $20–25 عالميًا" },
  { icon: "🏪", name: "Pack SMB للتجارة والورشات", desc: "أثمنة/مخزون بالدارجة، فواتير proforma، مواعيد، تنبيهات، متابعة IoT.", price: "199 درهم/شهر", market: "أدوات SMB العالمية: $30–80/شهر مجزأة" },
  { icon: "📣", name: "محتوى وتسويق", desc: "منشورات، SEO، حملات — بالدارجة والفرنسية، بصوت متخصصين حقيقيين.", price: "داخل خطة Atelier", market: "Freelance عالمي: $25–50/ساعة" },
  { icon: "📊", name: "بيانات وقرارات", desc: "تحليل، ROI وهامش محسوب، تقارير — أرقام كتوريك الحساب ماشي كتخترعو.", price: "داخل خطة Studio", market: "Consulting data عالمي: $50–150/ساعة" },
];

const PLANS = [
  { name: "STARTER", price: 99, feats: ["شات ZIN + المتخصصون", "دارجة تجارية أساسية", "دعم بالإيميل"], hot: false },
  { name: "ATELIER ✦", price: 199, feats: ["كل Starter", "ذاكرة لكل مشروع", "مهام + تنبيهات Telegram", "ورشة IoT وحدة"], hot: true },
  { name: "STUDIO", price: 299, feats: ["كل Atelier", "أوضاع متقدمة (ROI، محاكاة)", "أولوية في التنفيذ", "مراجعة جودة شهرية"], hot: false },
];

export function Landing() {
  return (
    <main className="lx">
      <SiteMenu />

      {/* HERO */}
      <section className="lx-hero">
        <div className="lx-hero-glow" aria-hidden />
        <nav className="lx-top">
          <span className="lx-logo">LUXORA<i>•</i><small>STUDIO</small></span>
          <span className="lx-top-links">
            <a href="#strengths">نقاط القوة</a><a href="#services">الخدمات</a><a href="#plans">الأثمنة</a><a href="#agents">الوكلاء</a>
          </span>
          <Link className="lx-top-cta" href="/login">Se connecter</Link>
        </nav>

        <div className="lx-hero-grid">
          <div className="lx-hero-copy">
            <p className="lx-kicker">01 — استوديو وكلاء ذكاء من المغرب للعالم</p>
            <h1>
              <span className="lx-w">وكلاء ذكاء</span><br />
              <span className="lx-grad">كيخططو وينفذو</span><br />
              <span className="lx-pink">معاك حتى الآخر</span>
            </h1>
            <p className="lx-sub">
              وكيلك اللي كيخطط، كيدير، وكيتابع حتى تكمل الخدمة — 576 متخصصًا بشخصيات حقيقية،
              أدوات كتنفّذ، وحماية SENTINEL. بالدارجة وبأثمنة من السوق العالمي.
            </p>
            <HeroChatBar />
            <div className="lx-cta">
              <Link className="lx-btn-lime" href="/signup">✍️ سجّل بـ Google أو الإيميل ←</Link>
              <Link className="lx-btn-ghost" href="/login">عندي حساب · Se connecter</Link>
            </div>
            <p className="lx-proof"><b>576</b> وكيل · <b>179</b> مهارة · <b>500/500</b> امتحان علني · <b>37</b> أمرًا · <b>193</b> وثيقة</p>
          </div>
          <div className="lx-hero-bot lx-hero-bot--crab">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/bots/bot-hero.jpg" alt="ZIN — الوكيل الرئيسي ديال Luxora Studio" width={640} height={640} />
            <span className="lx-bot-tag">ZIN ✦ الوكيل الرئيسي</span>
          </div>
        </div>

        <div className="lx-hero-feats">
          <article>
            <span className="lx-hero-feat-icon" aria-hidden>⚡</span>
            <div>
              <h3>كيخطط وينفذ الخدمة</h3>
              <p>كيوفر وقتك، كل نهار.</p>
            </div>
          </article>
          <article>
            <span className="lx-hero-feat-icon" aria-hidden>🔗</span>
            <div>
              <h3>كيربط أدواتك كاملين</h3>
              <p>كلشي خدام مع بعضو.</p>
            </div>
          </article>
          <article>
            <span className="lx-hero-feat-icon" aria-hidden>✦</span>
            <div>
              <h3>كيتعلم ويتطور معاك</h3>
              <p>كيولي أذكى مع كل خدمة.</p>
            </div>
          </article>
        </div>
      </section>

      {/* MEILLEURE IA — bannière générée (affiche « WHY ZIN… بحال Claude »، مكيّفة لهوية السيت) — click → /signup */}
      <section className="lx-poster" aria-label="علاش ZIN أحسن أداة ديال الذكاء الاصطناعي؟">
        <Link href="/signup" className="lx-poster-link" title="سجّل وجرب Zin مجاناً">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/zin-best-ai-tool.jpg" alt="علاش ZIN أحسن أداة ديال الذكاء الاصطناعي؟ — دارجة بطلاقة 500/500، 576 وكيل حقيقي، بأثمنة بالدرهم" width={1680} height={945} loading="lazy" />
        </Link>
      </section>

      {/* STRENGTHS — carrousel immersif (carte centrale + voisines) */}
      <section className="lx-band lx-coversec" id="strengths">
        <div className="lx-band-head" style={{ textAlign: "center", marginInline: "auto" }}>
          <h2><small>02</small> علاش Luxora؟</h2>
          <p style={{ marginInline: "auto" }}>نقاط قوة قابلة للتحقق — مرّر بالأسهم أو انقر بطاقة جانبية. أرقام منشورة وخدمات حقيقية، ماشي شعارات.</p>
        </div>
        <StrengthsCarousel items={STRENGTHS} images={BOTS.map((b) => b.src)} />
      </section>

      {/* SERVICES + MARKET PRICES — dossier interactif qui s'ouvre / se ferme */}
      <section className="lx-agents lx-foldersec" id="services">
        <p className="lx-fan-kicker">03</p>
        <h2 className="lx-fan-title">الخدمات الكاملة<br /><span className="lx-lime">كل خدمة بثمنها</span></h2>
        <p className="lx-fan-sub">الأثمنة بالدرهم، مبنية على أسعار السوق العالمي المنشورة — افتح المجلد، وانقر أي خدمة باش تشوف ثمنها ومرجعها.</p>
        <ServicesFolder services={SERVICES} />
        <p className="lx-folder-note">الخدمة الكاملة كتتفتح من بعد التسجيل — <Link href="/signup">سجّل وادخل ←</Link></p>
      </section>

      {/* AGENTS — façon « Create Stunning Images » : éventail de cartes, halo central */}
      <section className="lx-agents lx-agents--alt lx-fansec" id="agents">
        <p className="lx-fan-kicker">04 · فريقك الجديد</p>
        <h2 className="lx-fan-title">576 وكيل<br /><span className="lx-lime">بشخصياتهم</span> الحقيقية</h2>
        <p className="lx-fan-sub">كل وكيل متخصص بصوت وشخصية وحدود واضحة — اختر واحد وابدأ الخدمة،<br />بلا ما تضيع وقتك مع بوت واحد كيدير كلشي بنص جودة.</p>
        <Link className="lx-fan-cta" href="/signup">ادخل للشات ←</Link>

        <div className="lx-fan" aria-label="معرض الوكلاء">
          <span className="lx-fan-glow" aria-hidden />
          <span className="lx-fan-beam" aria-hidden />
          {BOTS.map((b) => (
            <Link key={b.name} className="lx-fan-card" href="/signup">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.src} alt={`${b.name} — ${b.role}`} width={640} height={800} loading="lazy" />
              <span className="lx-fan-meta">
                <b>{b.name}</b>
                <i>{b.role}</i>
              </span>
            </Link>
          ))}
        </div>

        <div className="lx-fan-feats">
          <article>
            <h3>⚡ استجابة فورية</h3>
            <p>اكتب طلبك وشاهد النتيجة قدامك في ثوانٍ — خدمة كتتنفذ، ماشي وعود.</p>
          </article>
          <article>
            <h3>🎭 تخصصات وشخصيات متعددة</h3>
            <p>قانون، مالية، أمن، تسويق، كود… كل وكيل بصوته وحدوده المصرح بها.</p>
          </article>
          <article>
            <h3>🏆 جودة ممتحنة علنًا</h3>
            <p>امتحان مغربي كامل: 500/500 — النتائج منشورة وقابلة للتحقق.</p>
          </article>
        </div>
      </section>

      {/* PLANS */}
      <section className="lx-plans" id="plans">
        <h2><small>05</small> خطط واضحة، <span className="lx-pink2">بالدرهم</span></h2>
        <div className="lx-plangrid">
          {PLANS.map((p) => (
            <article key={p.name} className={p.hot ? "lx-plan-hot" : undefined}>
              <h3>{p.name}{p.hot ? " · الأكثر طلبًا" : ""}</h3>
              <p className="lx-price">{p.price} <small>درهم/شهر</small></p>
              <ul className="lx-feats">{p.feats.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <Link href="/signup">ابدأ بهاد الخطة ←</Link>
            </article>
          ))}
        </div>
        <p className="lx-market-note">📊 مراجع السوق العالمي: ChatGPT Plus $20/شهر · Cloudflare Pro $20–25 · Sucuri $9.99 · Wordfence $149/سنة — خططنا في نفس المجال أو أرخص، بالدرهم وبالدارجة. التفعيل التجاري حاليًا بـ proforma حتى يتربط الدفع الإلكتروني (CMI).</p>

        <div className="lx-lead" id="contact">
          <h3>📩 عندك مشروع؟ خلّي لينا طلبك هنا</h3>
          <p>بلا حساب وبلا تعقيد: كيوصلنا الطلب مباشرة مع الأسبقية حسب الجدية، وكنرجعو ليك برد بشري ومسودة عرض واضحة.</p>
          <LeadForm />
        </div>

        <div className="lx-final">
          <h3>جاهز؟ سجّل في دقيقة — بـ Google أو غير بالإيميل.</h3>
          <div className="lx-cta" style={{ justifyContent: "center" }}>
            <Link className="lx-btn-lime" href="/signup">✍️ إنشاء حساب ←</Link>
            <Link className="lx-btn-ghost" href="/login" style={{ color: "#101014", borderColor: "#101014" }}>Se connecter</Link>
          </div>
          <p className="lx-legal"><Link href="/privacy">الخصوصية</Link> · <Link href="/terms">الشروط</Link> · <Link href="/refunds">الاسترداد</Link> · <Link href="/support">الدعم</Link> · زر ☰ القائمة كيجمع ليك صفحات الموقع</p>
        </div>
      </section>
    </main>
  );
}
