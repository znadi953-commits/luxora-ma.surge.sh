import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { shellFont } from "@/app-shell/font";
import { GeoClient } from "@/geo-ui/geo-client";

import "@/app-shell/shell.css";
import "@/geo-ui/geo.css";

export const metadata: Metadata = {
  title: "Photo geolocator",
  description:
    "Drop a photo: the file's GPS first, then what is visible, checked against OpenStreetMap — with the evidence and the confidence in plain sight.",
  robots: { index: false, follow: false },
};

export default function GeoPage() {
  return (
    <div className={`zn ${shellFont.variable}`}>
      <AppNav current="geo" />
      <GeoClient />
    </div>
  );
}
