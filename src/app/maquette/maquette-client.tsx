"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

/* /maquette v2 — « Casablanca Open-World (Luxora) ».
   المدينة = OpenGeoWorld (MIT fork) ديالنا في /opengeoworld — كازا حقيقية بتصديرات Esri/OSM،
   مش placeholder. هاد الصفحة = غلاف اللعبة: iframe نفس-الأصل + HUD (Buttons/presets/mission).
   The game idea « وصّل قهوى » كتتنفذ كمهام يدوية فـ HUD (الزائر كيمشي فعلاً فالمدينة). */

const WORLD_URL = "/opengeoworld";
const HOME = { lat: 33.5731, lon: -7.5898 };
type Phase = "idle" | "loading" | "building" | "ready" | "failed";

const PRESETS: { label: string; center: [number, number]; zoom: number; pitch: number; bearing: number }[] = [
  { label: "🏘 Street Anfa", center: [-7.642, 33.5835], zoom: 17.2, pitch: 62, bearing: -25 },
  { label: "🚉 Casa-Port", center: [-7.6237, 33.5986], zoom: 16.4, pitch: 58, bearing: 40 },
  { label: "🏙 Top view", center: [-7.5898, 33.5731], zoom: 15, pitch: 0, bearing: 0 },
  { label: "🏗 Bloc entier", center: [-7.5898, 33.5731], zoom: 13.8, pitch: 50, bearing: -15 },
];

const DEFAULT_STEPS = [
  { id: "cafe", label: "وقف عند Café Anfa (الكافي ديال الريل)" },
  { id: "deliver", label: "سلّم القهوى للمندوب ديال Hôtel Zineb" },
  { id: "roof", label: "Bonus: اطلع على سطح الفندق (إطلالة)" },
];

function loadSteps(): string[] {
  try {
    const raw = localStorage.getItem("casa-mission-v1");
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export default function MaquetteClient() {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [hudOpen, setHudOpen] = useState(true);
  const [touring, setTouring] = useState(false);
  const [stepsDone, setStepsDone] = useState<string[]>([]);
  const tourTimer = useRef<number[]>([]);

  useEffect(() => {
    setStepsDone(loadSteps());
    return () => tourTimer.current.forEach((t) => window.clearTimeout(t));
  }, []);

  const worldWindow = () => {
    try {
      const w = frameRef.current?.contentWindow as (Window & { opengeoworld?: { map?: { flyTo: (o: object) => void }; goStep?: (n: number) => void; pick?: (lat: number, lon: number, label?: string) => void; state?: { model?: unknown } } }) | null;
      return w?.opengeoworld ?? null;
    } catch {
      return null;
    }
  };

  const bootBuild = () => {
    if (phase === "loading" || phase === "building" || phase === "ready") return;
    setPhase("loading");
    let wait = 0;
    const ride = window.setInterval(() => {
      wait += 1;
      const doc = frameRef.current?.contentDocument;
      const w = frameRef.current?.contentWindow as (Window & { opengeoworld?: { pick?: (lat: number, lon: number, label?: string) => void; goStep?: (n: number) => void } }) | null;
      const next1 = doc?.querySelector<HTMLButtonElement>("#next1");
      if (w?.opengeoworld?.pick && next1) {
        window.clearInterval(ride);
        w.opengeoworld.pick(HOME.lat, HOME.lon, "Casablanca Zentrum");
        setPhase("building");
        // نفس ما كيدير الزر « Build the 3D map › »: goStep(2) + build auto
        next1.click();
        let tries = 0;
        const poll = window.setInterval(() => {
          tries += 1;
          if (worldWindow()?.state?.model) {
            window.clearInterval(poll);
            setPhase("ready");
            worldWindow()?.goStep?.(3);
          } else if (tries > 240) {
            window.clearInterval(poll);
            setPhase((prev) => (prev === "ready" ? prev : "failed"));
          }
        }, 750);
        return;
      }
      if (wait > 40) { // ~10 ثوان والإطار ما وصلش للجاهزية
        window.clearInterval(ride);
        setPhase("failed");
      }
    }, 250);
  };

  const flyTo = (preset: (typeof PRESETS)[number]) => {
    worldWindow()?.map?.flyTo({ center: preset.center, zoom: preset.zoom, pitch: preset.pitch, bearing: preset.bearing, duration: 2600 });
  };

  const autoTour = () => {
    if (touring) {
      tourTimer.current.forEach((t) => window.clearTimeout(t));
      tourTimer.current = [];
      setTouring(false);
      return;
    }
    setTouring(true);
    PRESETS.forEach((preset, i) => {
      tourTimer.current.push(window.setTimeout(() => flyTo(preset), i * 8000));
    });
    tourTimer.current.push(window.setTimeout(() => setTouring(false), PRESETS.length * 8000 + 1000));
  };

  const toggleStep = (id: string) => {
    setStepsDone((prev) => {
      const next = prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id];
      try { localStorage.setItem("casa-mission-v1", JSON.stringify(next)); } catch { /* vide */ }
      return next;
    });
  };
  const points = stepsDone.length >= 2 ? (stepsDone.length >= 3 ? 800 : 500) : 0;

  return (
    <div className="mq-shell">
      {/* الشريط العلوي — هوية اللعبة، ما كيغطيش المدينة */}
      <header className="mq-hud">
        <div className="mq-hud-brand">
          <span className="mq-hud-logo">Z</span>
          <span>
            <strong>Casablanca Open-World</strong>
            <small>DÉMONSTRATION · Luxora × OpenGeoWorld (MIT)</small>
          </span>
        </div>
        <button type="button" className="mq-chip" onClick={() => setHudOpen((v) => !v)} aria-expanded={hudOpen}>
          {hudOpen ? "إخفاء التكلفة ▾" : "المهمة ▴"}
        </button>
      </header>

      {/* لوحة المهمة — تُطوى للموبايل */}
      {hudOpen ? (
        <aside className="mq-mission" aria-label="المهمة 1">
          <p className="mq-mission-title">☕ المهمة 1 — وصّل قهوى</p>
          <p className="mq-mission-sub">Café Anfa (بجانب الحي) → Hôtel Zineb</p>
          <ul>
            {DEFAULT_STEPS.map((step) => (
              <li key={step.id}>
                <label>
                  <input type="checkbox" checked={stepsDone.includes(step.id)} onChange={() => toggleStep(step.id)} />
                  <span>{step.label}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mq-mission-points">{points} <span>CASA</span></p>
          <p className="mq-mission-note">مشي فعليا فالمدينة — هاد العداد يدوي (macاينش GPS ولا أي تتبع بعد).</p>
        </aside>
      ) : null}

      {/* إطار المدينة الحقيقية */}
      <iframe
        ref={frameRef}
        className="mq-frame"
        src={WORLD_URL}
        title="Casablanca — OpenGeoWorld: مدينة كازا الحقيقية تفاعلية (MIT)"
        onLoad={() => setPhase((p) => (p === "idle" ? "idle" : p))}
      />

      {/* شريط سفلي — أزرار اللعبة فوق المدينة */}
      <div className="mq-dock" role="toolbar" aria-label="أدوات اللعبة">
        <button type="button" className="mq-dock-btn mq-dock-primary" onClick={bootBuild} disabled={phase === "building"}>
          {phase === "loading" ? "⏳ رتيت…" : phase === "building" ? "⏳ كنبنيو كازا…" : phase === "ready" ? "✓ المدينة واجدة" : "🏗 ابنّي كازا"}
        </button>
        <button type="button" className="mq-dock-btn" onClick={() => worldWindow()?.goStep?.(3)}>🚶 المشي</button>
        <button type="button" className="mq-dock-btn" onClick={autoTour} aria-pressed={touring}>{touring ? "⏸ وقف الجولة" : "▶ جولة 30s"}</button>
        {PRESETS.map((preset) => (
          <button key={preset.label} type="button" className="mq-dock-btn mq-dock-ghost" onClick={() => flyTo(preset)}>{preset.label}</button>
        ))}
      </div>

      {phase === "failed" ? (
        <div className="mq-fallback" role="alert">
          <p>⚠️ ما قدرناش نكلمو المدينة من هنا — قد تكون شبكة/إطار محجوب.</p>
          <p><Link href="/casablanca/3d">🚪 افتح كازا مباشرة (نفس المدينة)</Link></p>
        </div>
      ) : null}
    </div>
  );
}
