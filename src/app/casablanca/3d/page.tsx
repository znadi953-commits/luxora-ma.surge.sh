import type { Metadata } from "next";
import Link from "next/link";

import { shellFont } from "@/app-shell/font";

/* /casablanca/3d — كازا 3D الحقيقية دابا، ببيانات open data.
   OpenGeoWorld (Urban Geo Analytics — MIT) مُكيّف من طرف Luxora/Zin ليفتح على كاسابلانكا.
   الموقع الخدمة كلها فالمتصفح: ما شي سيرفر، ماشي API keys، ما شي upload. */

export const metadata: Metadata = {
  title: "كازا 3D — OpenGeoWorld (نسخة Luxora) | كازا الحقيقية ببيانات مفتوحة",
  description:
    "كازا 3D حقيقية دابا: مباني، طرق، أشجار، مياه و terrain — مبنية live فالمتصفح من 10+ مصادر open data. OpenGeoWorld بـ MIT من Urban Geo Analytics، معدّل من Luxora/Zin ليفتح على كاسابلانكا.",
  robots: { index: true, follow: true },
};

export default function Casa3DPage() {
  return (
    <div className={shellFont.variable} style={{ display: "flex", flexDirection: "column", height: "100dvh", background: "#0b1220", color: "#e2e8f0", fontFamily: "system-ui, sans-serif" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 16px", borderBottom: "1px solid #1e293b", flexWrap: "wrap" }}>
        <Link href="/casablanca" style={{ color: "#ffd166", textDecoration: "none", fontSize: 13, fontWeight: 700 }}>← BNI CASA</Link>
        <div style={{ lineHeight: 1.25 }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>🌆 كازا 3D — OpenGeoWorld <span style={{ color: "#34d399", fontSize: 11 }}>MIT · open data</span></div>
          <div style={{ fontSize: 11, color: "#94a3b8" }}>نسخة Luxora/Zin: الخريطة كتبدا على كاسابلانكا (33.5731, −7.5898) — قلّبي الـ radius (100 m – 1 km) ثم « Build the 3D map »</div>
        </div>
        <a href="https://github.com/perezjoan/opengeoworld" target="_blank" rel="noreferrer noopener" style={{ marginInlineStart: "auto", fontSize: 11, color: "#7dd3fc", textDecoration: "none" }}>المصدر على GitHub ↗</a>
      </header>

      <iframe
        src="/opengeoworld/index.html"
        title="OpenGeoWorld — كازا 3D ببيانات مفتوحة"
        allow="fullscreen; autoplay; gamepad; xr-spatial-tracking"
        style={{ flex: 1, width: "100%", border: "none", background: "#111722" }}
      />

      <footer style={{ padding: "8px 16px", borderTop: "1px solid #1e293b", fontSize: 10.5, color: "#64748b", lineHeight: 1.7 }}>
        OpenGeoWorld © Urban Geo Analytics (MIT) · moteur <a href="https://github.com/oncyberio/awe" target="_blank" rel="noreferrer noopener" style={{ color: "#7dd3fc" }}>awe</a> by oncyber (MIT) · three.js · MapLibre · Rapier (WASM) · OpenStreetMap contributors (ODbL) · Esri World Imagery · AWS Terrain Tiles.
        {" "}للماروك: ما كاينش IGN/USGS — هاك data عالمية (OSM + Esri + AWS Terrain)، ماشي دقة sub-meter بحال فرنسا. كل شي كيتبنى فالمتصفح ديالك — ما كيمشيش السيرفر ولا حساب ولا upload.
      </footer>
    </div>
  );
}
