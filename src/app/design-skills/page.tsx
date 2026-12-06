import type { Metadata } from "next";
import Link from "next/link";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { SiteFooter } from "@/app-shell/site-footer";

import "@/app/base.css";
import "@/app-shell/shell.css";
import "@/app-shell/managed-agents.css";
import "@/app-shell/design-skills.css";

/* /design-skills — «Skills that make it better» بنسخة Zin.
 *
 * الصفحة كتكييف المهارات التسعة ديال Claude Design (5 core + 4 design-oriented) مع الواقع ديالنا:
 * Zin Design = وضع ✨ فـ Zin Copilot — برومبت ⇒ HTML واحد self-contained، refine بالمحادثة،
 * export HTML/copier/طباعة-PDF. لا Figma، لا sliders — التحكم بالكلام. كل مهارة فيها البرومبت الجاهز. */

export const metadata: Metadata = {
  title: "Zin Design Skills — المهارات اللي كتحسّن كل design",
  description:
    "The nine skills that make Zin Design better: clear prompting, design system setup, refinement, iterative thinking, asset organization, design research, tokens, responsive layouts and production-grade code — each with a ready-to-use prompt for Copilot's ✨ mode.",
  robots: { index: true, follow: true },
};

const CORE_SKILLS = [
  {
    ico: "💬",
    title: "Clear Prompting",
    body: "Turn ideas into wireframes. البرومبت المضبوط = المنتج + الجمهور + المزاج + الأقسام + اللغة + الأسعار.",
    prompt: "Landing dark لقهوة فالقنيطرة — جمهور شباب 18–30.\nHero مع CTA واتساب، menu بأثمنة MAD،\nقسم الموقع + الأوقات، footer. كلشي بالدارجة.",
  },
  {
    ico: "🎨",
    title: "Design System Setup",
    body: "عطي Zin الـ tokens مرة وحدة — وهو يطبقهم فكل شي: hero، cards، buttons، footer.",
    prompt: "استعمل: خلفية #0a0a0b، lime #d1fe17 accent،\nنارنجی #ff8a3c secondary، خط Inter، radius 14px،\nو:root CSS variables لكل هادشي.",
  },
  {
    ico: "🎚️",
    title: "Precise Controls",
    body: "ماشي sliders — التحكم بالكلمات: refine بصري قصير ودقيق، مرة مرة.",
    prompt: "CTA أكبر بشوية (height 52px) · backdrop blur أقوى\n· زيد padding ديال الـ cards لـ 22px · العنوان weight 800",
  },
  {
    ico: "🔁",
    title: "Iterative Thinking",
    body: "v1 ماشي النهاية — critique ثم v2. بحال عقدة critique فالتيم: 2–3 iterations تكفي لمعظم التصاميم.",
    prompt: "هاذ الإصدار: شنو عاجبني، شنو ما عاجبنيش، وعلاش — بدّل بناءً عليه",
  },
  {
    ico: "🗂️",
    title: "Asset Organization",
    body: "design واحد = HTML واحد self-contained. سمي الأقسام (hero/menu/pricing) واحتفظ بالملف — copy-paste مباشر لأي موقع.",
    prompt: "قسم الكود بتعليقات واضحة: <!-- hero --> <!-- menu -->…\nواخلي كلشي inline بلا CDN ولا JavaScript.",
  },
] as const;

const DESIGN_SKILLS = [
  {
    ico: "🔍",
    title: "Design Research",
    body: "قبل ما تصايب: فعل Web فـ Copilot واطلب references — التصميم يختالك أحسن وأنت شايف السوق.",
    prompt: "عطيني 3 references ديال landing pages ديال قهوة/مقاهي عصرية — شنو عاجبك فيهم؟ من بعد نصايب",
  },
  {
    ico: "🎫",
    title: "Design Tokens",
    body: "اطلب :root variables واحفظها — كل التصاميم ديالك تصير متسقة، والـ export يصير تغيير متغيرات وحدة.",
    prompt: "حط كلشي فـ :root: --bg, --panel, --accent, --radius,\n--font — وبدّل ما بين sections باستعمال المتغيرات فقط",
  },
  {
    ico: "📱",
    title: "Responsive Layouts",
    body: "mobile-first ديما: grid يتكيف، لا horizontal scroll، tap targets ≥ 44px. المعاينة فالشات هي 390px.",
    prompt: "Mobile-first، grid يتكيف: عمودين على الهاتف و3 أعمدة على ديسكتوب،\nلا horizontal scroll، العناوين clamp() fluid",
  },
  {
    ico: "⚙️",
    title: "Production-Grade Code",
    body: "HTML واحد self-contained: بلا CDN، بلا frameworks، semantic tags. مباشرة يتصدق بـ Copy ولا Print→PDF.",
    prompt: "HTML واحد self-contained فقط — لا external assets،\nلا JavaScript. semantic HTML5، accessibility basics (alt, aria)",
  },
] as const;

export default function DesignSkillsPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="design-skills" />

      <header className="zn-hero">
        <span className="zn-eyebrow"><span className="zn-badge" style={{ background: "#d1fe17", color: "#141a02" }}>COPILOT ✨</span> ZIN DESIGN SKILLS</span>
        <h1>Skills that make<br /><em>Zin Design</em> better.</h1>
        <p className="zn-lead">نفس المهارات التسعة ديال Claude Design — غير عندنا: ماشي Figma، ماشي sliders — هي برومبت = HTML واحد self-contained، refine بالمحادثة، وتصدير HTML/PDF. كل مهارة تحتها البرومبت الجاهز.</p>
        <div className="zn-hero-cta">
          <Link href="/copilot" className="zn-btn zn-btn-primary zn-btn-lg">جرّب وضع ✨ فـ Copilot</Link>
          <Link href="/managed-agents" className="zn-btn zn-btn-lg">شوف كيفاش كيخدم التيم</Link>
        </div>
        <p className="zn-hero-note">مجاني بحال الباقي — نفس حصة رسائل Copilot (حساب مجاني يكفي)</p>
      </header>

      {/* الحلقة الكاملة */}
      <section className="zn-section" aria-labelledby="ds-flow" style={{ paddingBottom: 0 }}>
        <div className="zn-section-head">
          <h2 id="ds-flow">الحلقة الكاملة، <em style={{ color: "var(--accent)", fontStyle: "normal" }}>فجملة وحدة</em></h2>
        </div>
        <div className="zn-ds-flow" aria-hidden>
          <span>💬 Chat <i>→</i></span>
          <span>✨ Design (HTML) <i>→</i></span>
          <span>🎚️ Refine <i>→</i></span>
          <span>↗ Export (HTML · PDF)</span>
        </div>
        <p style={{ textAlign: "center", color: "var(--tx3)", fontSize: 13, margin: 0 }}>Prompt to Design → Chat → Refine → Developer-Ready Exports — نفس الرحلة ديال Claude Design، بـ sandbox ديالنا.</p>
      </section>

      {/* CORE SKILLS */}
      <section className="zn-section" aria-labelledby="ds-core">
        <div className="zn-section-head">
          <span className="zn-ma-tag" style={{ borderColor: "rgba(209,254,23,0.4)", color: "#d1fe17" }}>CORE SKILLS</span>
          <h2 id="ds-core">الخمسة <em style={{ color: "var(--accent)", fontStyle: "normal" }}>الأساسيين</em></h2>
        </div>
        <div className="zn-grid-3">
          {CORE_SKILLS.map((skill) => (
            <div key={skill.title} className="zn-feature zn-ds-skill">
              <span className="zn-ds-ico" aria-hidden>{skill.ico}</span>
              <h3>{skill.title}</h3>
              <p>{skill.body}</p>
              <code className="zn-ds-prompt">{skill.prompt}</code>
            </div>
          ))}
        </div>
      </section>

      {/* DESIGN-ORIENTED SKILLS */}
      <section className="zn-section" aria-labelledby="ds-design" style={{ paddingTop: 0 }}>
        <div className="zn-section-head">
          <span className="zn-ma-tag" style={{ borderColor: "rgba(255,138,60,0.45)", color: "#ffb066" }}>DESIGN-ORIENTED SKILLS</span>
          <h2 id="ds-design">الأربعة <em style={{ color: "var(--accent)", fontStyle: "normal" }}>التقنية</em></h2>
        </div>
        <div className="zn-grid-4">
          {DESIGN_SKILLS.map((skill) => (
            <div key={skill.title} className="zn-feature zn-ds-skill">
              <span className="zn-ds-ico" aria-hidden>{skill.ico}</span>
              <h3>{skill.title}</h3>
              <p>{skill.body}</p>
              <code className="zn-ds-prompt">{skill.prompt}</code>
            </div>
          ))}
        </div>
      </section>

      {/* صادقين */}
      <section className="zn-section" aria-labelledby="ds-honest" style={{ paddingTop: 0 }}>
        <div className="zn-section-head">
          <h2 id="ds-honest">صادقين: شنو <em style={{ color: "var(--accent)", fontStyle: "normal" }}>كاين</em> وشنو <em style={{ color: "#ffb066", fontStyle: "normal" }}>لاّ</em></h2>
        </div>
        <div className="zn-ma-two">
          <div className="zn-ma-panel">
            <span className="zn-ma-tag" style={{ borderColor: "rgba(94,224,138,0.4)", color: "#8ce6ab" }}>دابا كاين</span>
            <ul>
              <li><span className="yes">✓</span>Prompt → HTML كامل (landing, dashboard, menu, affiche) — من زر ✨ فـ<Link href="/copilot" style={{ color: "var(--tx)" }}>/copilot</Link></li>
              <li><span className="yes">✓</span>Refine بالمحادثة — «CTA أكبر»، «بدّل المزاج لداكن» — الإصدار السابق كيتبعت كسياق تلقائياً</li>
              <li><span className="yes">✓</span>Export  حقيقي: ⬇ تحميل HTML · 📋 نسخ · ↗ تبويب جديد · 🖨 Print → حفظ كـ PDF</li>
              <li><span className="yes">✓</span>Preview حيحة فالشات (iframe sandbox — بلا JS، الشي اللي كيطلع هو HTML/CSS فقط)</li>
              <li><span className="yes">✓</span>مجاني — نفس رصيد Copilot؛ حساب مجاني يكفي</li>
            </ul>
          </div>
          <div className="zn-ma-panel">
            <span className="zn-ma-tag" style={{ borderColor: "rgba(255,201,87,0.4)", color: "#ffd88a" }}>لّا دابا — وتبعناها</span>
            <ul>
              <li><span className="no">✕</span>Figma / MCP two-way sync — خاصها Figma API + موافقة من Figma؛ write tools ديالنا مقفلة دابا</li>
              <li><span className="no">✕</span>تصدير PPTX/Keynote مباشر — <Link href="/class" style={{ color: "var(--tx)" }}>/class</Link> كيدير decks بطريقته، ماشي هادي</li>
              <li><span className="no">✕</span>Real-time multiplayer — التكرار تعاوني عبر الملف: Copy → ابعت لـ صاحبك</li>
              <li><span className="no">✕</span>Sliders بصرية للتحكيم — هنا التحكم بالكلام (وهذا مقصود: chat-first)</li>
            </ul>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="zn-section" aria-labelledby="ds-faq" style={{ paddingTop: 0 }}>
        <div className="zn-section-head">
          <h2 id="ds-faq">أسئلة <em style={{ color: "var(--accent)", fontStyle: "normal" }}>متوقعة</em></h2>
        </div>
        <div className="zn-faq">
          <details>
            <summary>شنو هي Zin Design بالضبط؟</summary>
            <p>وضع ✨ فـ Zin Copilot: تصف واجهة، كيرجع HTML كامل self-contained، تشوفو حيّ فالشات، تعاود تطلب تعديلات، وتصدق export بـ HTML ولا PDF. بلا Figma، بلا سيرفر تصاميم.</p>
          </details>
          <details>
            <summary>واش الجودة مثالية من أول مرة؟</summary>
            <p>لا — بحال أي أداة Prompt→Design. الفرق كاين فالتكرار: v1 كيتخرج، critiqué عليه بالمحادثة، v2 أفضل. 2–3 iterations توصلك لـ résultat محترم.</p>
          </details>
          <details>
            <summary>شحال ديال التصاميم نقدر نصايب؟</summary>
            <p>بقدر ما عندك توكنز Copilot. المعاينة والـ export والـ refine كلهم يتصايبو داخل نفس رصيد حسابك المجاني.</p>
          </details>
          <details>
            <summary>واش Zin Design كيخدم من الـ 157 style ديال الأفلام؟</summary>
            <p>نعم، بالفطرة. كل واجهة كيتبني على واحد من الـ 157 look ديال الاستوديو (Watercolor · Ukiyo-e · Swiss Motion · 1920s Newsreel · Wings 1927 · Parasite 2019…) — Zin كيختار لي يناسب الموضوع، ويعلّم عليه بـ &lt;!-- look: name --&gt;. وتقدر تسمي أي look بالاسم («في ستيل Wings»، «style ukiyo-e») — الوصفة الكاملة ديالو كتدخل مكان التخمينات.</p>
          </details>
        </div>
      </section>

      <div className="zn-cta-band">
        <h2>زر ✨ كاين فـ Copilot.</h2>
        <p>وصف landing page ديالك فجملتين — وشوفها تطلع حية قدامك.</p>
        <div className="zn-hero-cta">
          <Link href="/copilot" className="zn-btn zn-btn-primary zn-btn-lg">Zin Copilot ←</Link>
          <Link href="/managed-agents" className="zn-btn zn-btn-lg">Zin Managed Agents</Link>
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}
