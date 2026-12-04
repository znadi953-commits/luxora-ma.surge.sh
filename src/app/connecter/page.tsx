import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Connecter un agent — QR codes — Luxora Studio",
  description: "Chaque agent du studio a son QR code : scannez avec le téléphone, le chat s'ouvre directement sur cet agent. 47 agents : sites, design, orchestration, vidéo, santé, finance…",
  alternates: { canonical: "/connecter" },
  robots: { index: true, follow: true },
};

/* /connecter (0cz158, demande du propriétaire) : un QR par agent builtin, généré vers
   /chat?agent=<id> ; le chat présélectionne l'agent lu dans le paramètre. PNG statiques
   dans /public/agents-qr, régénérés quand la liste des agents change. */

const AGENTS = [
  { id: "builtin-french", name: "Prof de français" },
  { id: "builtin-cv", name: "CV & Emploi" },
  { id: "builtin-social", name: "Marketing & Social" },
  { id: "builtin-dev", name: "Développeur" },
  { id: "builtin-translate", name: "Traducteur" },
  { id: "builtin-study", name: "Bac & Étude" },
  { id: "builtin-photo", name: "Expert Photos & Images · غير الصور" },
  { id: "builtin-web-team", name: "Équipe Sites & Apps — Tous ensemble · فريق المواقع" },
  { id: "builtin-design-team", name: "Équipe Design — Tous ensemble · فريق التصميم" },
  { id: "builtin-design-promax", name: "UX/UI Pro Max · فريق التصميم" },
  { id: "builtin-design-ui", name: "UI Designer · فريق التصميم" },
  { id: "builtin-design-ux", name: "UX Researcher · فريق التصميم" },
  { id: "builtin-design-brand", name: "Brand Guardian · فريق التصميم" },
  { id: "builtin-design-story", name: "Visual Storyteller · فريق التصميم" },
  { id: "builtin-design-whimsy", name: "Whimsy Injector · فريق التصميم" },
  { id: "builtin-orch-team", name: "Équipe Orchestration — Tous ensemble · فريق الأتمتة" },
  { id: "builtin-orch-crewai", name: "CrewAI Builder · Orchestration" },
  { id: "builtin-orch-langgraph", name: "LangGraph Architect · Orchestration" },
  { id: "builtin-orch-n8n", name: "n8n & Flowise Automator · Low-code" },
  { id: "builtin-orch-rag", name: "RAG Maroc · Base de connaissances" },
  { id: "builtin-orch-api", name: "API Integrator · WhatsApp, sites, plateformes" },
  { id: "builtin-orch-ollama", name: "Ollama Privacy · IA locale" },
  { id: "builtin-orch-darija", name: "Darija & Contexte Maroc · Orchestration" },
  { id: "builtin-orch-eval", name: "Évaluation & Confiance · DSPy, Ragas" },
  { id: "builtin-orch-vision", name: "Vision & OCR · Documents scannés" },
  { id: "builtin-orch-guardrails", name: "Guardrails & Sécurité · NeMo, Llama Guard" },
  { id: "builtin-orch-voice", name: "Voice Darija · Agents vocaux" },
  { id: "builtin-orch-sql", name: "Text-to-SQL · Tableaux de bord" },
  { id: "builtin-orch-crag", name: "Correcteur CRAG · Self-Correction" },
  { id: "builtin-orch-whatsapp", name: "WhatsApp Business · Twilio, Evolution API" },
  { id: "builtin-orch-quant", name: "Quantization · IA pas chère, PC ordinaire" },
  { id: "builtin-orch-hitl", name: "Human-in-the-loop · Approuver avant envoi" },
  { id: "builtin-orch-excel", name: "Excel Agent · Openpyxl, Pandas" },
  { id: "builtin-video-director", name: "Réalisateur IA — une vidéo prête, l'équipe exécute · المخرج" },
  { id: "builtin-video-researcher", name: "Chercheur Vidéo — matière avant script · باحث الفيديو" },
  { id: "builtin-video-producer", name: "Producteur Vidéo — outils, coûts, budget · المنتج" },
  { id: "builtin-video-reviewer", name: "Reviewer Vidéo — auto-contrôle avant livraison · مراجع الجودة" },
  { id: "builtin-swarm-team", name: "Essaim Collaboratif — agents qui travaillent en groupe · سرب الوكلاء" },
  { id: "builtin-agent-planner", name: "Planificateur Long Terme — multi-étapes autonome · مخطط المهام" },
  { id: "builtin-governance", name: "Supervision Éthique — transparence & humain dans la boucle · الرقابة" },
  { id: "builtin-compliance", name: "Conformité IA — CNDP, RGPD, cadres 2030 · الامتثال" },
  { id: "builtin-health-coach", name: "Health AI Coach — suivi & habitudes · مدرب الصحة" },
  { id: "builtin-finance-advisor", name: "Finance AI Advisor — budget & organisation · مستشار المالية" },
  { id: "builtin-site-analyzer", name: "Analyseur de Site — copie profonde par référence · محلل المواقع" },
  { id: "builtin-web-architect", name: "Architecte Web & Apps · فريق المواقع" },
  { id: "builtin-qa-tester", name: "Expert QA — Teste, corrige, livre · خبير الاختبار" },
  { id: "builtin-rea-analyst", name: "REA — Architecture & Audit Statique · الهندسة العكسية الدفاعية" },
  { id: "builtin-rag-anything", name: "RAG-Anything — Multimodal & Graphe LightRAG · البحث المتعدد الوسائط" },
  { id: "builtin-agent-factory", name: "Usine d'Agents & Entreprises — Crée & Entraîne · مصنع الوكلاء" },
  { id: "builtin-web-builder", name: "Développeur Sites & Apps · فريق المواقع" },
  { id: "builtin-web-designer", name: "Designer UI · فريق المواقع" },
  { id: "builtin-web-ecommerce", name: "E-commerce Maroc · فريق المواقع" },
  { id: "builtin-web-pwa", name: "Expert Apps & PWA · فريق المواقع" },
  { id: "builtin-web-seo", name: "SEO & Qualité Web · فريق المواقع" }
];

const wrap: React.CSSProperties = { maxWidth: 1080, margin: "0 auto", padding: "40px 18px 72px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" };
const muted: React.CSSProperties = { color: "#9aa3b2", lineHeight: 1.75 };

export default function ConnecterPage() {
  return (
    <main style={wrap}>
      <p style={{ margin: 0 }}><a href="/" style={{ color: "#8ab4ff", textDecoration: "none" }}>← Luxora Studio</a></p>
      <h1 style={{ fontSize: 32, margin: "22px 0 8px" }}>Connecter un agent — 📷 QR par agent</h1>
      <p style={{ ...muted, maxWidth: 760 }}>
        Chaque agent a son propre QR code. Scannez-le avec le téléphone (ou n'importe quel appareil) :
        le chat s'ouvre <strong style={{ color: "#eef1f6" }}>directement sur cet agent</strong>, sans chercher dans le menu.
        Imprimez celui de votre agent métier et collez-le où vos clients en ont besoin.
      </p>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", marginTop: 26 }}>
        {AGENTS.map((a) => (
          <article key={a.id} style={{ border: "1px solid #262b36", borderRadius: 16, padding: 18, background: "#12151d", textAlign: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/agents-qr/${a.id}.png`} alt={`QR code — ${a.name}`} width={168} height={168} style={{ background: "#fff", borderRadius: 12, padding: 6 }} />
            <h2 style={{ fontSize: 16, margin: "12px 0 6px", lineHeight: 1.4 }}>{a.name}</h2>
            <a href={`/chat?agent=${a.id}`} style={{ color: "#ffd166", fontWeight: 700, fontSize: 14 }}>Ouvrir cet agent →</a>
          </article>
        ))}
      </div>
      <p style={{ ...muted, marginTop: 26, fontSize: 14 }}>
        Le lien derrière chaque QR : <code>/chat?agent=&lt;id&gt;</code>. Après connexion au compte, l'agent choisi est présélectionné.
        Pour relier un agent à un appareil ou un système (montre, banque, WhatsApp…), ce sont les API officielles et vos autorisations — demandez à l'agent concerné, il vous donne la marche à suivre.
      </p>
    </main>
  );
}
