"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/* /product-3d — la page produit 3D de la série de prompts reçue, construite
   pour de vrai : les pièces listées (Prompt 1) deviennent un produit CSS-3D
   qui tourne lentement, « Take it apart » l'éclate avec étiquettes (Prompt 4),
   les onglets déplacent la caméra et racontent chaque pièce, les specs sont
   celles saisies — jamais inventées (Prompt 5), le mode Play enchaîne le
   scénario de 25 s en boucle en cachant l'interface (Prompt 6) avec cadre
   vertical 1080×1920, et le DM de vente est généré sous les 70 mots avec sa
   réponse « trop cher » (Prompt 7). */

type Part = { id: string; name: string; desc: string; z: number; x: number; y: number };

const PARTS: Part[] = [
  { id: "body", name: "Le corps", desc: "Coque unibody, finition mate. C'est lui qui porte toutes les autres pièces.", z: -30, x: 0, y: 0 },
  { id: "screen", name: "L'écran", desc: "Dalle bord à bord posée sur le corps. Se soulève seule en vue éclatée.", z: 80, x: 0, y: 0 },
  { id: "camera", name: "Le module photo", desc: "Bloc caméra détachable en haut à gauche. Deux lignes maximum, comme demandé.", z: 40, x: -110, y: -90 },
  { id: "buttons", name: "Les boutons", desc: "Volume et veille sur la tranche. Petites pièces, grand rôle au quotidien.", z: 30, x: 120, y: -20 },
  { id: "battery", name: "La batterie", desc: "Ce qui se devine à l'intérieur (Prompt 1) : la couche cachée sous le corps.", z: -90, x: 30, y: 60 },
  { id: "stand", name: "Le socle", desc: "Le support de présentation. Il ancre le produit dans le cadre vertical.", z: 0, x: 0, y: 150 },
];

export function Product3dClient() {
  const [brand, setBrand] = useState("[brand]");
  const [product, setProduct] = useState("[product name]");
  const [accent, setAccent] = useState("#93C572");
  const [specs, setSpecs] = useState("[battery: 20 hours], [weight: 250 g], [to fill], [to fill]");
  const [apart, setApart] = useState(false);
  const [focus, setFocus] = useState<string>("body");
  const [play, setPlay] = useState(false);
  const [tall, setTall] = useState(false);
  const [angle, setAngle] = useState(0);
  const [founder, setFounder] = useState("");
  const [dmBrand, setDmBrand] = useState("");
  const [dmProduct, setDmProduct] = useState("");
  const [link, setLink] = useState("");
  const [price, setPrice] = useState("1 000 $");
  const [copied, setCopied] = useState("");
  const raf = useRef<number>(0);
  const start = useRef<number>(0);

  const specList = useMemo(() => specs.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 4), [specs]);
  const focused = PARTS.find((p) => p.id === focus) ?? PARTS[0];

  /* Rotation lente permanente + scénario Play de 25 s en boucle. */
  useEffect(() => {
    if (play) start.current = performance.now();
    const tick = (now: number) => {
      if (play) {
        const t = ((now - start.current) / 1000) % 25;
        setAngle((t / 25) * 360);
        if (t < 5) { setApart(false); }
        else if (t < 15) { setApart(false); setFocus(PARTS[Math.floor((t - 5) / (10 / PARTS.length)) % PARTS.length].id); }
        else if (t < 20) { setApart(true); }
        else { setApart(false); }
      } else {
        setAngle((a) => (a + 0.25) % 360);
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [play]);

  const dm = useMemo(() => {
    const text = `Bonjour ${founder || "[the founder]"}, je vous ai préparé gratuitement une page 3D de votre ${dmProduct || "[product]"} (${dmBrand || "[brand]"}) qui se démonte pièce par pièce : ${link || "[link]"}. Vos clients voient le produit sous tous les angles, sans shooting. Si elle vous plaît : ${price} pour la page sur votre site + un Reel de 25 secondes, prête en 3 jours.`;
    return text;
  }, [founder, dmBrand, dmProduct, link, price]);
  const dmWords = dm.trim().split(/\s+/).length;
  const objection = `Je comprends. Deux options simples : on commence par la page seule, ou je vous laisse tester la démo 7 jours et vous décidez après l'avoir montrée à un client. Aucun engagement — si elle ne vend pas mieux votre ${dmProduct || "produit"}, vous ne payez rien de plus.`;

  async function copy(id: string, text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(id); setTimeout(() => setCopied(""), 1500); } catch { /* presse-papiers indisponible */ }
  }

  return (
    <main className={`p3 ${play ? "p3-playing" : ""}`}>
      <header className="p3-top">
        <div>
          <strong>{brand}</strong>
          <h1>{product}</h1>
        </div>
        <div className="p3-actions">
          <button onClick={() => setApart(!apart)}>{apart ? "Reassembler" : "Take it apart"}</button>
          <button onClick={() => { setPlay(!play); }}>{play ? "■ Stop Play" : "▶ Play (25 s, boucle)"}</button>
          <button onClick={() => setTall(!tall)}>{tall ? "Cadre large" : "Cadre Reels 1080×1920"}</button>
        </div>
      </header>

      <div className="p3-layout">
        <section className={`p3-stage ${tall ? "p3-tall" : ""}`} aria-label="Produit 3D">
          <div className="p3-scene">
            <div className="p3-phone" style={{ transform: `rotateX(-14deg) rotateY(${angle}deg)` }}>
              {PARTS.map((p) => (
                <div
                  key={p.id}
                  className={`p3-part p3-${p.id} ${focus === p.id ? "p3-focus" : ""}`}
                  style={{
                    transform: apart || focus === p.id
                      ? `translate3d(${p.x}px, ${p.y}px, ${p.z}px)`
                      : "translate3d(0,0,0)",
                    borderColor: focus === p.id ? accent : undefined,
                  }}
                >
                  <span>{p.name}</span>
                </div>
              ))}
              <div className="p3-stand" />
            </div>
          </div>
          {apart && (
            <ul className="p3-labels">
              {PARTS.map((p) => <li key={p.id} style={{ borderColor: accent }}>{p.name}</li>)}
            </ul>
          )}
          <p className="p3-caption">{focused.name} — {focused.desc}</p>
        </section>

        <aside className="p3-side">
          <nav className="p3-tabs" aria-label="Pièces">
            {PARTS.map((p) => (
              <button key={p.id} data-on={focus === p.id} style={focus === p.id ? { background: accent } : undefined} onClick={() => { setFocus(p.id); }}>
                {p.name}
              </button>
            ))}
          </nav>
          <div className="p3-specs">
            {specList.map((s, i) => <div key={i} className="p3-spec">{s}</div>)}
          </div>
          <p className="p3-note">Specs saisies par vous — la page n'invente aucun chiffre. Ce qui manque reste [to fill].</p>
        </aside>
      </div>

      <section className="p3-panel">
        <h2>✏️ Votre produit (Prompt 5)</h2>
        <div className="p3-grid">
          <label>Brand<input value={brand} onChange={(e) => setBrand(e.target.value)} /></label>
          <label>Product name<input value={product} onChange={(e) => setProduct(e.target.value)} /></label>
          <label>Accent<input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} /></label>
          <label className="p3-wide">Specs (4 cartes, séparées par des virgules)<input value={specs} onChange={(e) => setSpecs(e.target.value)} /></label>
        </div>
      </section>

      <section className="p3-panel">
        <h2>💼 Sell it to brands (Prompt 7)</h2>
        <div className="p3-grid">
          <label>Founder<input value={founder} onChange={(e) => setFounder(e.target.value)} placeholder="Sara" /></label>
          <label>Brand<input value={dmBrand} onChange={(e) => setDmBrand(e.target.value)} placeholder="Maison Nour" /></label>
          <label>Product<input value={dmProduct} onChange={(e) => setDmProduct(e.target.value)} placeholder="sérum à l'argan" /></label>
          <label>Link<input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" /></label>
          <label>Offer price<input value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        </div>
        <article className="p3-dm">
          <p>{dm}</p>
          <small>{dmWords} mots (objectif : moins de 70)</small>
          <button onClick={() => copy("dm", dm)}>{copied === "dm" ? "Copié ✓" : "Copier le DM"}</button>
        </article>
        <article className="p3-dm">
          <p><strong>Quand ils disent « trop cher » :</strong> {objection}</p>
          <button onClick={() => copy("obj", objection)}>{copied === "obj" ? "Copié ✓" : "Copier la réponse"}</button>
        </article>
        <p className="p3-note">Le prix affiché est celui que VOUS saisissez — les « 5 000 $ des studios 3D » de la carte d'origine sont un argument de vente, pas un tarif vérifié : ne le promettez pas comme un fait.</p>
      </section>
    </main>
  );
}
