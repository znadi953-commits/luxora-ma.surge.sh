import type { Metadata } from "next";

import { VideoPromptClient } from "@/video-prompt-ui/video-prompt-client";

export const metadata: Metadata = {
  title: "Studio Vidéo IA — Prompt horodaté viral (Kling · Veo · Seedance) | Zin",
  description:
    "Écris ton idée en Darija ou en français : le studio Zin génère un prompt vidéo multi-shot chronométré (0.0–1.5s → 13s) pour Kling, Veo 3, Seedance ou Runway — plus la caption, le keyword « Comment … » et la shot list de montage. La technique des créateurs viraux.",
  openGraph: {
    title: "Zin — Studio Vidéo IA : idée → prompt vidéo viral horodaté",
    description: "Outfit swap, product swap, rally cel-shaded : un prompt Seedance/Kling prêt à coller, la caption virale et la shot list — générés en une réponse.",
    type: "website",
  },
};

export default function VideoPromptPage() {
  return <VideoPromptClient />;
}
