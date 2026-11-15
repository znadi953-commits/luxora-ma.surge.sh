import type { Metadata } from "next";

import { AppNav } from "@/app-shell/app-nav";
import { MathClient } from "@/mathviz-ui/math-client";

import "@/mathviz-ui/math.css";

/* /math — five real math scenes drawn in the browser, exported as a real MP4.
 *
 * Public on purpose: the studio's rule is that a tool which does not run in front of a visitor is not
 * a tool, and a math video page behind a login is a page nobody uses to decide whether to hire you.
 * Nothing is sent anywhere — the scenes are functions of time, and the MP4 is encoded by FFmpeg in
 * WebAssembly inside the tab.
 */

export const metadata: Metadata = {
  title: "Maths en vidéo — cinq scènes, un MP4, sans Manim à installer",
  description:
    "Série de Fourier, tangente, cube en 3D, superellipse, sommes de Riemann : dessinés image par image dans votre navigateur, réglables, et exportés en MP4 H.264 par FFmpeg en WebAssembly. L'idée vient de manimgx.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/math" },
};

export default function MathPage() {
  return (
    <div className="zn">
      <AppNav current="math" />
      <MathClient />
    </div>
  );
}
