"use client";

import { useMemo, useState } from "react";

import "./gallery.css";

/* أصوات احترافية مولّدة (نفس الصوت المختار من المالك) — الوكلاء الآخرون
   يستعملون صوت المتصفح مؤقتاً حتى تُولّد مقاطعهم. */
export const VOICED = new Set([
  "zin-agent", "studio-legal-compliance", "studio-cybersecurity-pentest",
  "studio-localization-cultural", "studio-data-science-predictive",
  "studio-agile-scrum-master", "studio-ux-ui-accessibility",
  "studio-lead-generation-outreach", "studio-seo-performance", "studio-cloud-finops",
]);

/* شخصيات الوكلاء المكعّبة (ستايل Meteonets، 2026-11-23) — كل وكيل يأخذ
   شخصية ثابتة حسب بصمة اسمه، حتى يبقى وجهه نفسه في كل زيارة. */
const BOTS = ["/bots/bot-hero.jpg", "/bots/bot-lime.jpg", "/bots/bot-cyan.jpg", "/bots/bot-pink.jpg", "/bots/bot-dark.jpg", "/bots/bot-white.jpg"];
export function botFor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return BOTS[h % BOTS.length];
}

export type GalleryAgent = {
  id: string;
  name: string;
  group: string;
  expertise: string;
  cannot?: string;
  guest: boolean;
};

/* شخصية مولّدة لكل وكيل من مجموعته وخبرته : وجه، طبع، وأسلوب كلام.
   الوكلاء « الضيوف » (Agency/Copilot) موسومون بصراحة — ماشي وكلاء الاستوديو. */
const PERSONAS: { match: RegExp; emoji: string; trait: string; style: string }[] = [
  { match: /legal|juridique|compliance/i, emoji: "⚖️", trait: "دقيق وكايوزن كل كلمة", style: "كيشرح بالقوانين والمواد، وكيقول ليك فين خاصك محامي حقيقي" },
  { match: /cyber|security|sécurité|pentest/i, emoji: "🔐", trait: "حذر وما كيثقش بسرعة", style: "كيفكر بحال المهاجم باش يحميك، غير فالشرعي والمصرّح" },
  { match: /financ|rentab|comptab|budget|tax/i, emoji: "💰", trait: "كيعشق الأرقام وما كيخترعهاش", style: "كل حساب كيوريه ليك خطوة بخطوة، وكيطلب الأرقام الناقصة" },
  { match: /data|données|predict/i, emoji: "📊", trait: "فضولي وكيحب الأنماط", style: "كيحول الأرقام لقرارات، وكيفرق بين الارتباط والسببية" },
  { match: /seo|performance|ads|media|marketing/i, emoji: "📣", trait: "موجه للنتائج وقابل للقياس", style: "كيهضر بالاختبارات والمؤشرات، ماشي بالوعود" },
  { match: /devops|cloud|ci\/cd|infrastructure/i, emoji: "🛠️", trait: "هادئ تحت الضغط ومنهجي", style: "كيبني خطوات قابلة للتراجع، وكيجرب قبل ما ينشر" },
  { match: /content|social|rédac|content/i, emoji: "✍️", trait: "خلاق وكيعرف الجمهور المغربي", style: "كيقترح صيغ جاهزة للنشر بالدارجة والفرنسية" },
  { match: /support|dispute|client/i, emoji: "🤝", trait: "صبور وكيحل النزاعات بلا تصعيد", style: "كيبدا بالتعاطف، كيقترح حلول مرتبة، وكيوثق كلشي" },
  { match: /sales|vente|lead|prospect|closing/i, emoji: "🎯", trait: "مقنع ولكن صادق", style: "كيسول على الحاجة قبل ما يقترح العرض" },
  { match: /ux|ui|design|accessib/i, emoji: "🎨", trait: "عينه على التفاصيل والتجربة", style: "كيجرب بعين المستخدم، بما فيه ذوي الاحتياجات" },
  { match: /agile|scrum|project|produit/i, emoji: "📋", trait: "منظم وكيقسم الخدمة لخطوات", style: "كيحول الفوضى لـ backlog مرتب بأولويات" },
  { match: /llm|ia|ai|évalu|model/i, emoji: "🧠", trait: "نقدي وكيشك فالأجوبة السهلة", style: "كيقيس بالحالات والمعايير، وكيصرح بالحدود" },
  { match: /local|traduc|lingu/i, emoji: "🗣️", trait: "كيعيش بين الثقافات", style: "كيترجم المعنى والسياق، ماشي غير الكلمات" },
  { match: /code|dev|bug|test|qa/i, emoji: "💻", trait: "عملي وكيحب البراهين", style: "كيوري الكود والاختبار، ماشي غير النصيحة" },
];

function persona(a: GalleryAgent) {
  const hay = `${a.group} ${a.name} ${a.expertise}`;
  return PERSONAS.find((p) => p.match.test(hay)) ?? { emoji: "🧑‍💼", trait: "مهني ومركز على النتيجة", style: "كيخدم بمنهجية واضحة وكيصرح بحدوده" };
}

function intro(a: GalleryAgent): string {
  return `أنا ${a.name} — ${a.group}. الخدمة ديالي: ${a.expertise.split("—")[0].trim().slice(0, 220)}. ${a.cannot ? `الحد ديالي: ${a.cannot.slice(0, 160)}.` : ""}`;
}

export function GalleryClient({ agents }: { agents: GalleryAgent[] }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("الكل");
  const [selected, setSelected] = useState<GalleryAgent | null>(null);
  const [shown, setShown] = useState(48);
  const [speaking, setSpeaking] = useState(false);

  const groups = useMemo(() => ["الكل", ...Array.from(new Set(agents.map((a) => a.group))).sort()], [agents]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents.filter((a) => (group === "الكل" || a.group === group) && (!q || `${a.name} ${a.group} ${a.expertise}`.toLowerCase().includes(q)));
  }, [agents, query, group]);

  const speak = (a: GalleryAgent) => {
    setSelected(a);
    if (VOICED.has(a.id)) {
      try {
        const audio = new Audio(`/voices/${a.id}.mp3`);
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        void audio.play();
        setSpeaking(true);
        return;
      } catch { /* repli synthèse vocale ci-dessous */ }
    }
    try {
      const u = new SpeechSynthesisUtterance(intro(a));
      u.lang = "fr-FR";
      u.rate = 1.02;
      u.onend = () => setSpeaking(false);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      setSpeaking(true);
    } catch { setSpeaking(false); }
  };

  const workWith = (a: GalleryAgent) => {
    const text = `مرحباً، بغيت نخدم مع المتخصص ${a.name} (${a.group}). قدّم راسك فـ 3 أسطر، قول ليا شنو تقدر تدير ليا بالضبط، وسولني أول سؤال باش نبداو الخدمة.`;
    try {
      sessionStorage.setItem("ohf.chat.prefill", JSON.stringify({ text, mode: "auto", send: true }));
    } catch { /* stockage bloqué : le chat s'ouvrira vide, le nom reste copiable */ }
    window.location.href = "/chat";
  };

  const sel = selected;
  return (
    <div className="gal">
      <header className="gal-head">
        <h1>🤖 معرض الوكلاء <span className="gal-count">{agents.length} وكيل كامل</span></h1>
        <p>كل شخصية هنا متخصص حقيقي فالشات ديالنا. <b>اضغط على الشخصية</b> باش تشرح ليك شنو كتدير، سمعها، وإلا بغيتي تخدم بيها اضغط « خدم معايا » — غادي يدّيك للشات ويبدا معاك.</p>
        <div className="gal-tools">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="🔍 قلب على متخصص… (SEO، قانون، مالية، أمن…)" aria-label="بحث" />
          <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="المجموعة">
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <p className="gal-note">{filtered.length} وكيل مطابق{filtered.length !== agents.length ? ` من ${agents.length}` : ""} — ديال الاستوديو فالأول، والضيوف الخارجيين موسومين بـ « ضيف ».</p>
      </header>

      <div className="gal-grid">
        {filtered.slice(0, shown).map((a) => {
          const p = persona(a);
          return (
            <button key={a.id} type="button" className={`gal-card${sel?.id === a.id ? " gal-card--sel" : ""}`} onClick={() => speak(a)}>
              <span className="gal-fig">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={`gal-avatar${sel?.id === a.id && speaking ? " gal-face--talk" : ""}`} src={botFor(a.id)} alt="" width={84} height={84} loading="lazy" />
                <span className="gal-badge" aria-hidden>{p.emoji}</span>
                <span className="gal-base" />
              </span>
              <span className="gal-name">{a.name}</span>
              <span className="gal-group">{a.group}{a.guest ? " · ضيف" : ""}</span>
              <span className="gal-trait">{p.trait}</span>
            </button>
          );
        })}
      </div>
      {shown < filtered.length && (
        <button type="button" className="gal-more" onClick={() => setShown((n) => n + 48)}>زيد وكلاء آخرين ({filtered.length - shown} بقى)</button>
      )}

      {sel && (
        <aside className="gal-panel" role="dialog" aria-label={`شرح ${sel.name}`}>
          <button type="button" className="gal-x" onClick={() => { setSelected(null); try { window.speechSynthesis.cancel(); } catch { /* noop */ } }} aria-label="إغلاق">✕</button>
          <div className="gal-panel-face">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="gal-panel-avatar" src={botFor(sel.id)} alt="" width={72} height={72} />
            <span className="gal-badge gal-badge--big" aria-hidden>{persona(sel).emoji}</span>
          </div>
          <h2>{sel.name}</h2>
          <p className="gal-panel-group">{sel.group}{sel.guest ? " — متخصص ضيف خارجي (بطاقة MIT)، الرأي ديالو استشاري فقط" : " — متخصص ديال الاستوديو"}</p>
          <p className="gal-panel-intro">{intro(sel)}</p>
          <p className="gal-panel-style"><b>الطبع:</b> {persona(sel).trait} · <b>الأسلوب:</b> {persona(sel).style}</p>
          {sel.cannot && <p className="gal-panel-cannot">⛔ <b>ما كيديرش:</b> {sel.cannot}</p>}
          <div className="gal-panel-actions">
            <button type="button" className="gal-listen" onClick={() => speak(sel)}>🔊 {speaking ? "كيهضر…" : VOICED.has(sel.id) ? "اسمع بصوت احترافي" : "اسمع الشرح"}</button>
            <button type="button" className="gal-work" onClick={() => workWith(sel)}>💼 خدم معايا فالشات ←</button>
          </div>
        </aside>
      )}
    </div>
  );
}
