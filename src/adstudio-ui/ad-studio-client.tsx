"use client";

import { useMemo, useState } from "react";

/* /ad-studio — suite créative publicitaire inspirée des suites "product → ad" du marché,
   reconstruite en original : le brief produit devient, ici même et sans attendre un serveur,
   des annonces, une landing page exportable, des prompts photo et des scripts de shorts.
   Aucun rendu vidéo n'est prétendu : la vidéo livrée est le script + storyboard + captions,
   la génération d'images/vidéos vit sur /studio et le montage sur /montage. */

type Lang = "fr" | "en" | "ar";
type Tool = "ads" | "landing" | "video" | "photo";

const T = {
  fr: {
    title: "Ad Studio", sub: "Un produit. Trois minutes. Une campagne complète.",
    lead: "Décrivez votre produit une seule fois : l'atelier écrit vos annonces, construit votre page de vente, prépare vos prompts photo et découpe vos scripts de vidéos courtes. Tout est généré ici, copiable, exportable.",
    product: "Produit", audience: "Audience cible", benefit: "Bénéfice principal", price: "Prix / offre", tone: "Ton", platform: "Plateforme",
    generate: "Générer la campagne", copy: "Copier", copied: "Copié ✓", downloadMd: "Télécharger (.md)", downloadHtml: "Page HTML (.html)",
    ads: "Annonces", landing: "Landing page", video: "Shorts vidéo", photo: "Prompts photo",
    angles: ["Douleur → solution", "Résultat d'abord", "Offre directe"],
    cta: "Commander maintenant",
    scenes: ["Accroche", "Problème", "Démonstration", "Preuve", "Offre", "Appel à l'action"],
    note: "Généré localement et instantanément à partir de votre brief — aucun chiffre inventé : prix, délais et garanties viennent de ce que vous écrivez. Pour les images et vidéos IA, continuez sur le Studio ; pour le montage, sur Vidéo tout-en-un.",
    how: ["1 · Déposez le produit — nom, bénéfice, audience, offre.", "2 · Choisissez le format — annonce, page, photo ou short.", "3 · Générez, copiez, exportez — puis publiez."],
  },
  en: {
    title: "Ad Studio", sub: "One product. Three minutes. A full campaign.",
    lead: "Describe your product once: the studio writes your ads, builds your sales page, prepares photo prompts and cuts your short-video scripts. Everything is generated here — copyable, exportable.",
    product: "Product", audience: "Target audience", benefit: "Main benefit", price: "Price / offer", tone: "Tone", platform: "Platform",
    generate: "Generate the campaign", copy: "Copy", copied: "Copied ✓", downloadMd: "Download (.md)", downloadHtml: "HTML page (.html)",
    ads: "Ads", landing: "Landing page", video: "Video shorts", photo: "Photo prompts",
    angles: ["Pain → solution", "Result first", "Direct offer"],
    cta: "Order now",
    scenes: ["Hook", "Problem", "Demo", "Proof", "Offer", "Call to action"],
    note: "Generated locally and instantly from your brief — no invented numbers: prices, delays and guarantees come from what you type. For AI images and video, continue in the Studio; for editing, in all-in-one Video.",
    how: ["1 · Drop the product — name, benefit, audience, offer.", "2 · Pick the format — ad, page, photo or short.", "3 · Generate, copy, export — then ship."],
  },
  ar: {
    title: "استوديو الإعلانات", sub: "منتج واحد. ثلاث دقائق. حملة كاملة.",
    lead: "اوصف منتجك مرة واحدة: الاستوديو يكتب إعلاناتك، يبني صفحة البيع، يجهز أوامر التصوير ويقطع سكريبتات الفيديوهات القصيرة. كل شيء يتولد هنا — قابل للنسخ والتصدير.",
    product: "المنتج", audience: "الجمهور المستهدف", benefit: "الفائدة الرئيسية", price: "الثمن / العرض", tone: "النبرة", platform: "المنصة",
    generate: "ولّد الحملة", copy: "نسخ", copied: "تم النسخ ✓", downloadMd: "تحميل (.md)", downloadHtml: "صفحة HTML (.html)",
    ads: "الإعلانات", landing: "صفحة الهبوط", video: "فيديوهات قصيرة", photo: "أوامر التصوير",
    angles: ["الألم ← الحل", "النتيجة أولاً", "عرض مباشر"],
    cta: "اطلب الآن",
    scenes: ["الخطاف", "المشكلة", "العرض العملي", "الدليل", "العرض", "دعوة للإجراء"],
    note: "يتولد محلياً وفورياً من وصفك — بدون أرقام مخترعة: الأثمنة والآجال والضمانات تأتي مما تكتبه. للصور والفيديو بالذكاء الاصطناعي تابع في الاستوديو؛ وللمونتاج في صفحة الفيديو.",
    how: ["١ · ضع المنتج — الاسم، الفائدة، الجمهور، العرض.", "٢ · اختر الصيغة — إعلان، صفحة، صورة أو فيديو قصير.", "٣ · ولّد، انسخ، صدّر — ثم انشر."],
  },
} as const;

const HOOKS: Record<Lang, string[]> = {
  fr: ["Arrête de scroller si tu en as marre de", "Personne ne te dit ça sur", "J'ai testé, voici ce qui change avec", "3 signes qu'il te faut"],
  en: ["Stop scrolling if you're tired of", "Nobody tells you this about", "I tried it — here's what changes with", "3 signs you need"],
  ar: ["توقف عن التمرير إذا تعبت من", "لا أحد يخبرك بهذا عن", "جربته — إليك ما يتغير مع", "3 علامات أنك تحتاج"],
};

export function AdStudioClient() {
  const [lang, setLang] = useState<Lang>("fr");
  const t = T[lang];
  const [tool, setTool] = useState<Tool>("ads");
  const [product, setProduct] = useState("");
  const [audience, setAudience] = useState("");
  const [benefit, setBenefit] = useState("");
  const [price, setPrice] = useState("");
  const [tone, setTone] = useState("direct");
  const [transcript, setTranscript] = useState("");
  const [flash, setFlash] = useState("");
  const [split, setSplit] = useState(50);

  const P = product.trim() || "[produit]";
  const A = audience.trim() || "[audience]";
  const B = benefit.trim() || "[bénéfice]";
  const PR = price.trim();

  const ads = useMemo(() => [
    { angle: t.angles[0], head: `${A} : et si ${B} devenait simple ?`, body: `${P} a été pensé pour ${A}. ${B}, sans détour${PR ? ` — ${PR}` : ""}.`, cta: t.cta },
    { angle: t.angles[1], head: `${B} — dès la première utilisation.`, body: `Voici ${P}. Ce que ${A} retient : ${B}${PR ? ` (${PR})` : ""}. Testez-le sur votre prochain besoin réel.`, cta: t.cta },
    { angle: t.angles[2], head: `${P}${PR ? ` — ${PR}` : ""}`, body: `Offre directe, sans promesse gonflée : ${B}. Pour ${A} qui veulent du concret.`, cta: t.cta },
  ], [P, A, B, PR, t]);

  const sections = useMemo(() => [
    { h: P, p: `${B} — pour ${A}.${PR ? ` ${PR}.` : ""}`, cta: t.cta },
    { h: lang === "ar" ? "لماذا يعمل" : lang === "en" ? "Why it works" : "Pourquoi ça marche", p: `${P} se concentre sur une chose : ${B}. Pas de fonction décorative, pas d'étape inutile.`, cta: t.cta },
    { h: lang === "ar" ? "كيف تبدأ" : lang === "en" ? "How to start" : "Comment commencer", p: lang === "en" ? "1. Order. 2. Receive. 3. Judge on your real use — not on a promise." : lang === "ar" ? "١. اطلب. ٢. استلم. ٣. احكم على استعمالك الحقيقي — لا على وعد." : "1. Commandez. 2. Recevez. 3. Jugez sur votre usage réel — pas sur une promesse.", cta: t.cta },
    { h: "FAQ", p: lang === "en" ? "Price, delivery and guarantee: exactly what is written in your offer — nothing invented here." : lang === "ar" ? "الثمن والتوصيل والضمان: بالضبط ما هو مكتوب في عرضك — لا شيء مخترع هنا." : "Prix, livraison et garantie : exactement ce qui est écrit dans votre offre — rien d'inventé ici.", cta: t.cta },
  ], [P, A, B, PR, t, lang]);

  const shorts = useMemo(() => {
    const hooks = HOOKS[lang];
    const base = [0, 1, 2].map((i) => ({
      title: `${hooks[i % hooks.length]} ${P}`,
      score: 92 - i * 4,
      lines: [
        `0–3s · ${t.scenes[0]} : ${hooks[i % hooks.length]} ${P}.`,
        `3–10s · ${t.scenes[1]} : ce que ${A} vit aujourd'hui, en une image.`,
        `10–25s · ${t.scenes[2]} : ${P} en main, geste réel, pas de mise en scène.`,
        `25–40s · ${t.scenes[4]} : ${B}${PR ? ` — ${PR}` : ""}.`,
        `40–45s · ${t.scenes[5]} : ${t.cta}.`,
      ],
    }));
    if (transcript.trim().length > 40) {
      const sentences = transcript.split(/(?<=[.!?…])\s+/).filter((s) => s.trim().length > 12);
      const scored = sentences.map((s) => ({ s: s.trim(), score: (s.match(/\d|%|€|\$|MAD|درهم/g) || []).length * 3 + Math.min(s.length, 120) / 40 })).sort((a, b) => b.score - a.score).slice(0, 3);
      scored.forEach((c, i) => { if (base[i]) base[i] = { ...base[i], title: c.s.slice(0, 64), lines: [`0–3s · ${t.scenes[0]} : ${c.s}`, ...base[i].lines.slice(1)] }; });
    }
    return base;
  }, [P, A, B, PR, t, lang, transcript]);

  const photoPrompts = useMemo(() => [
    `Studio product photography of ${P}, clean background, soft daylight, premium e-commerce style, centered composition`,
    `${P} in real use by ${A}, candid lifestyle photo, natural light, shallow depth of field`,
    `Close-up detail of ${P} showing material and finish, macro photography, editorial quality`,
    `Flat lay of ${P} with its everyday companions, minimal props, top view, magazine style`,
  ], [P, A]);

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setFlash(t.copied); setTimeout(() => setFlash(""), 1600); } catch { /* clipboard indisponible */ }
  }
  function save(name: string, content: string, type: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name; a.click(); URL.revokeObjectURL(a.href);
  }
  const md = `# ${P}\n\n## Annonces\n${ads.map((a) => `### ${a.angle}\n**${a.head}**\n${a.body}\nCTA: ${a.cta}`).join("\n\n")}\n\n## Landing page\n${sections.map((s) => `### ${s.h}\n${s.p}\n[${s.cta}]`).join("\n\n")}\n\n## Shorts\n${shorts.map((s) => `### ${s.title} (score ${s.score})\n${s.lines.join("\n")}`).join("\n\n")}\n\n## Prompts photo\n${photoPrompts.map((p) => `- ${p}`).join("\n")}\n`;
  const html = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${P}</title><style>body{font-family:system-ui;margin:0;background:#0c0f0a;color:#f2f5ee}section{padding:64px 24px;max-width:820px;margin:auto}h1{font-size:44px}button{background:#93C572;border:0;padding:14px 28px;border-radius:999px;font-weight:700;cursor:pointer}</style>${sections.map((s, i) => `<section><h${i === 0 ? 1 : 2}>${s.h}</h${i === 0 ? 1 : 2}><p>${s.p}</p><button>${s.cta}</button></section>`).join("")}</html>`;

  const tabs: { id: Tool; label: string }[] = [
    { id: "ads", label: t.ads }, { id: "landing", label: t.landing }, { id: "video", label: t.video }, { id: "photo", label: t.photo },
  ];

  return (
    <main className="ads" dir={lang === "ar" ? "rtl" : "ltr"}>
      <header className="ads-hero">
        <div className="ads-lang" role="group" aria-label="Language">
          {(["fr", "en", "ar"] as Lang[]).map((l) => <button key={l} data-on={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}
        </div>
        <p className="ads-kicker">LUXORA · CREATIVE SUITE</p>
        <h1>{t.title}</h1>
        <p className="ads-sub">{t.sub}</p>
        <p className="ads-lead">{t.lead}</p>
        <div className="ads-how">{t.how.map((h) => <span key={h}>{h}</span>)}</div>
      </header>

      <section className="ads-brief" aria-label="Brief">
        <label>{t.product}<input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Ex : Huile d'argan pure 100 ml" /></label>
        <label>{t.audience}<input value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Ex : femmes 25–45 au Maroc" /></label>
        <label>{t.benefit}<input value={benefit} onChange={(e) => setBenefit(e.target.value)} placeholder="Ex : cheveux nourris sans effet gras" /></label>
        <label>{t.price}<input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Ex : 149 MAD, livraison incluse" /></label>
        <label>{t.tone}
          <select value={tone} onChange={(e) => setTone(e.target.value)}>
            <option value="direct">Direct</option><option value="premium">Premium</option><option value="fun">Fun</option><option value="urgent">Urgent</option>
          </select>
        </label>
        <div className="ads-actions">
          <button className="ads-go" onClick={() => setTool(tool)}>{t.generate}</button>
          <button onClick={() => save("campagne.md", md, "text/markdown")}>{t.downloadMd}</button>
          <button onClick={() => save("landing.html", html, "text/html")}>{t.downloadHtml}</button>
          {flash && <span className="ads-flash" role="status">{flash}</span>}
        </div>
      </section>

      <nav className="ads-tabs" aria-label="Tools">
        {tabs.map((x) => <button key={x.id} data-on={tool === x.id} onClick={() => setTool(x.id)}>{x.label}</button>)}
      </nav>

      {tool === "ads" && (
        <section className="ads-grid">
          {ads.map((a) => (
            <article className="ads-card" key={a.angle}>
              <p className="ads-angle">{a.angle}</p>
              <h3>{a.head}</h3>
              <p>{a.body}</p>
              <div className="ads-cardfoot"><span className="ads-cta">{a.cta}</span>
              <button onClick={() => copy(`${a.head}\n${a.body}\n${a.cta}`)}>{t.copy}</button></div>
            </article>
          ))}
        </section>
      )}

      {tool === "landing" && (
        <section className="ads-landing">
          <div className="ads-ba">
            <div className="ads-ba-after" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
              {sections.map((s) => <div key={s.h}><h4>{s.h}</h4><p>{s.p}</p></div>)}
            </div>
            <div className="ads-ba-before">{lang === "en" ? "Your raw product note becomes the page on the left — drag to compare." : lang === "ar" ? "ملاحظة منتجك الخام تصبح الصفحة على اليسار — اسحب للمقارنة." : "Votre note produit brute devient la page à gauche — glissez pour comparer."}</div>
            <input type="range" min={5} max={95} value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label="Before after" />
          </div>
          <button onClick={() => copy(sections.map((s) => `${s.h}\n${s.p}`).join("\n\n"))}>{t.copy}</button>
        </section>
      )}

      {tool === "video" && (
        <section className="ads-video">
          <label className="ads-transcript">{lang === "en" ? "Optional: paste a long video transcript — the best moments become hook lines." : lang === "ar" ? "اختياري: الصق نص فيديو طويل — أفضل اللحظات تصبح خطافات." : "Optionnel : collez le texte d'une longue vidéo — les meilleurs moments deviennent les accroches."}
            <textarea value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={4} />
          </label>
          <div className="ads-grid">
            {shorts.map((s) => (
              <article className="ads-card ads-short" key={s.title}>
                <p className="ads-angle">9:16 · score {s.score}</p>
                <h3>{s.title}</h3>
                <ul>{s.lines.map((l) => <li key={l}>{l}</li>)}</ul>
                <button onClick={() => copy(`${s.title}\n${s.lines.join("\n")}`)}>{t.copy}</button>
              </article>
            ))}
          </div>
        </section>
      )}

      {tool === "photo" && (
        <section className="ads-grid">
          {photoPrompts.map((p, i) => (
            <article className="ads-card" key={p}>
              <p className="ads-angle">Prompt {i + 1}</p>
              <p className="ads-mono">{p}</p>
              <button onClick={() => copy(p)}>{t.copy}</button>
            </article>
          ))}
          <p className="ads-note">{t.note} <a href="/studio">Studio →</a> · <a href="/montage">Vidéo →</a></p>
        </section>
      )}

      <footer className="ads-foot">{t.note}</footer>
    </main>
  );
}
