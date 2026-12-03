import type { Metadata } from "next";
import Link from "next/link";

import { TOOL_SIGNATURES } from "@/security/tool-signatures";

import "@/security-ui/sentinel.css";
import "./service.css";

export const metadata: Metadata = {
  title: "SENTINEL — وكيل دفاعي لأي موقع أو شركة",
  description: "خدمة حماية مستقلة: كشف أدوات الاختراق ببصماتها، حظر وإبطاء وخداع دفاعي، تنبيهات فورية وتقارير أدلة. أثمنة مبنية على أسعار السوق المنشورة.",
};

/* SENTINEL كخدمة مستقلة (طلب المالك 2026-11-23) : لأي موقع أو شركة كيما
 * كانت. الأثمنة ماشي مخترعة — مبنية على أسعار منشورة ديال السوق
 * (Sucuri, Cloudflare, Wordfence) محوّلة للدرهم (~10 دراهم/$). */

const PLANS = [
  {
    name: "SENTINEL SITE", price: 99, unit: "درهم/شهر للموقع",
    market: "يقابل Sucuri Firewall Basic بـ $9.99/شهر لموقع واحد",
    feats: ["كشف الهجمات + بصمات الأدوات", "مصيدة Honeypot", "حظر تلقائي بعد عتبة واضحة", "تنبيهات Telegram", "تقرير شهري بالأدلة"],
  },
  {
    name: "SENTINEL BUSINESS ✦", price: 249, unit: "درهم/شهر للموقع",
    market: "يقابل Cloudflare Pro بـ $20–25/شهر لكل دومين",
    feats: ["كل مزايا SITE", "إبطاء الماسحات (tarpit)", "لوحة متابعة حية للمالك", "فحص أمني دوري للموقع", "تقارير أسبوعية + أولوية دعم"],
  },
  {
    name: "SENTINEL COMPANY", price: 999, unit: "درهم/شهر حتى 5 مواقع",
    market: "يقابل Wordfence Response ($1,250/سنة) وCloudflare Business ($200/شهر)",
    feats: ["حتى 5 مواقع/شركات فرعية", "مراقبة + تدخل بشري عند حادث", "سكربتات سيرفر (SSH) وحاسوب", "تقرير حادث كامل بالأدلة", "مراجعة شهرية مع المالك"],
  },
];

const LADDER = [
  { n: "01", t: "كشف وتسمية", d: "كنعرفو الأداة من بصمتها: sqlmap, Nikto, WPScan, Nuclei, Hydra… والهجوم كيتسمى بسميتو في التنبيه." },
  { n: "02", t: "إبطاء (Tarpit)", d: "الطلب المشبوه كيتعطل ثوانٍ — الماسح الآلي كيخسر الوقت، والعميل الحقيقي ما كيحس بوالو." },
  { n: "03", t: "خداع (Honeypot)", d: "مسارات وهمية كتصيد المهاجم وكتجمع الأدلة ضدو بلا ما يقرب للحقيقي." },
  { n: "04", t: "حظر وتنبيه", d: "تجاوز العتبة = حظر ساعة + تنبيه فوري للمالك بالأدلة. فك الحظر بيد المالك فقط." },
];

export default function SentinelServicePage() {
  const cats = [...new Set(TOOL_SIGNATURES.map((t) => t.category))];
  return (
    <main className="svc">
      <header className="svc-hero">
        <p className="svc-kicker">🛡️ SENTINEL — خدمة مستقلة لأي موقع أو شركة</p>
        <h1>وكيل دفاعي <span>كيعرف أدوات المخترقين</span> وكيوقفهم عند بابك</h1>
        <p className="svc-sub">
          ماشي غير جدار ناري: SENTINEL كيقرا بصمة كل طلب، كيسمّي الأداة المستعملة ضدك،
          كيبطئ الماسحات، كيصيد المهاجمين في مصيدة، وكيحظر ويبلّغ بالأدلة — لأي موقع أو شركة،
          ماشي غير لـ Luxora.
        </p>
        <div className="svc-cta">
          <Link className="svc-btn" href="/sentinel-register">🔑 سجّل وخود مفتاحك ←</Link>
          <a className="svc-btn-ghost" href="#tools">شوف قاعدة الأدوات ↓</a>
        </div>
        <p className="svc-proof"><b>{TOOL_SIGNATURES.length}</b> بصمة أداة/هجوم معروفة · <b>{cats.length}</b> فئات · كشف + حظر + إبطاء + خداع</p>
      </header>

      <section className="svc-sec">
        <h2>⚔️ سلم الرد الدفاعي — « كنضربو » بالقانون</h2>
        <div className="svc-grid">
          {LADDER.map((s) => (
            <article key={s.n} className="svc-card"><span>{s.n}</span><h3>{s.t}</h3><p>{s.d}</p></article>
          ))}
        </div>
        <p className="svc-honest">
          ⛔ <b>شنو ما كنديروش أبدًا:</b> الهجوم المضاد (hack-back) — اختراق جهاز المهاجم غير قانوني ويقدر يصيب أبرياء
          (IPs مسروقة/VPN). « الضربة » ديالنا قانونية وفعالة: كنوقفوه، كنبطئوه، كنخدعوه، وكنوثقو الأدلة للسلطات إلا بغا المالك.
        </p>
      </section>

      <section className="svc-sec" id="tools">
        <h2>🧠 قاعدة معرفة الأدوات ({TOOL_SIGNATURES.length})</h2>
        <p className="svc-note">مقتطف — القائمة الكاملة كتتكبر مع بصمات WAF عمومية ووثائق الأدوات المفتوحة:</p>
        <div className="svc-tools">
          {TOOL_SIGNATURES.slice(0, 18).map((t) => (
            <span key={t.tool} className="svc-tool"><b>{t.tool}</b><small>{t.category}</small></span>
          ))}
          <span className="svc-tool svc-tool--more"><b>+{TOOL_SIGNATURES.length - 18} أخرى…</b><small>قاعدة كتكبر</small></span>
        </div>
        <p className="svc-note">API ديال الخدمة: <code>GET /api/sentinel/check</code> كيرجع القاعدة، و<code>POST</code> كيرجع حكم فوري (allow / tarpit / block / decoy) لأي طلب تبعثو من موقعك.</p>
      </section>

      <section className="svc-sec">
        <h2>💰 الأثمنة — من السوق، ماشي مخترعة</h2>
        <div className="svc-grid">
          {PLANS.map((p) => (
            <article key={p.name} className="svc-plan">
              <h3>{p.name}</h3>
              <p className="svc-price">{p.price} <small>{p.unit}</small></p>
              <ul>{p.feats.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <p className="svc-market">📊 مرجع السوق: {p.market}</p>
              <Link href="/sentinel-register">سجّل في هاد الخطة ←</Link>
            </article>
          ))}
        </div>
        <p className="svc-note">
          مراجع منشورة (أكتوبر 2026): Sucuri Firewall Basic بـ $9.99/شهر · Cloudflare Pro بـ $20–25/شهر ·
          Wordfence Premium بـ $149/سنة وResponse بـ $1,250/سنة · AWS WAF بـ $5/شهر + $0.60/مليون طلب.
          التحويل ~10 دراهم/$. التثبيت والربط مع خادمك جزء من الخدمة؛ الدفع عند التفعيل بحال باقي خدمات الاستوديو (proforma أولًا).
        </p>
      </section>
    </main>
  );
}
