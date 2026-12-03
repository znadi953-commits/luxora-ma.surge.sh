import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Équipe Orchestration & Automatisation — Luxora Studio",
  description:
    "Les agents qui font le travail : CrewAI, LangGraph, n8n, Flowise, RAG sur vos documents, IA locale Ollama. Branchés sur vos sites, WhatsApp, Drive, plateformes — et, via leurs API officielles, administrations et grandes entreprises.",
  alternates: { canonical: "/orchestration" },
  robots: { index: true, follow: true },
};

/* /orchestration — demande du propriétaire (2026-11-30) : adapter au studio les stacks des
 * équipes Technopolis/UM6P et construire la page qui présente ces agents, leur rôle, leur
 * fonction et leurs connexions. Périmètre honnête écrit sur la page : le studio conçoit et
 * produit workflows/code/PoC ; l'exécution 24/7 vit sur le serveur et les clés du client. */

const AGENTS = [
  { icon: "🧠", name: "Le Capitaine", stack: "Orchestrateur", role: "Reçoit le besoin, choisit la stack, répartit le travail", fonction: "Transforme « on perd 2h par jour » en plan d'agents mesurable : qui lit, qui analyse, qui écrit, où l'humain valide.", connecte: "Tous les agents ci-dessous" },
  { icon: "🤝", name: "CrewAI Builder", stack: "CrewAI (Python)", role: "Workflows multi-agents", fonction: "Une équipe d'agents spécialisés qui se passent le travail : l'un lit les documents, l'autre analyse, le troisième rédige le rapport ou le devis.", connecte: "FastAPI → votre site, vos outils web" },
  { icon: "🕸️", name: "LangGraph Architect", stack: "LangGraph", role: "Logique d'agent précise", fonction: "Machines à états avec cycles, reprises sur erreur et validation humaine obligatoire avant tout envoi, paiement ou suppression.", connecte: "Vos processus métier, étape par étape" },
  { icon: "🔀", name: "n8n & Flowise Automator", stack: "n8n · FlowiseAI", role: "Automatisation low-code", fonction: "Branche les agents sur Gmail, Google Drive, Sheets et vos anciens systèmes. n8n pour le durable (sur votre serveur), Flowise pour prototyper vite.", connecte: "Email, Drive, Sheets, CRM, systèmes legacy" },
  { icon: "📚", name: "RAG Maroc", stack: "Pinecone · ChromaDB", role: "Répondre depuis VOS documents", fonction: "L'agent cherche dans vos PDF — droit Marocain, procédures, tarifs — et cite la source (document, page) au lieu d'inventer. S'il ne trouve pas, il le dit.", connecte: "Vos PDF, bases documentaires, Drive" },
  { icon: "🔌", name: "API Integrator", stack: "API officielles", role: "Connexions sites & plateformes", fonction: "WhatsApp (API officielle/Twilio), formulaires de sites, boutiques, CRM. Pour les administrations et grandes entreprises : uniquement leurs API officielles, avec votre autorisation.", connecte: "WhatsApp, sites web, plateformes, banques & administrations (API officielles)" },
  { icon: "🔒", name: "Ollama Privacy", stack: "Ollama · vLLM", role: "IA locale, données qui restent chez vous", fonction: "Les modèles tournent sur VOTRE serveur au Maroc : les documents sensibles ne sortent jamais de vos murs. Dimensionnement honnête selon votre matériel.", connecte: "Votre serveur interne, RAG local" },
  { icon: "🇲🇦", name: "Darija & Contexte Maroc", stack: "RAG avancé · Fine-tuning", role: "Comprendre la darija et le Maroc", fonction: "RAG sur les textes officiels (SGG, BORM) ou fine-tuning de petits modèles sur données marocaines : l'agent comprend la darija mélangée au français et cite le vrai texte.", connecte: "Textes officiels, documents marocains" },
  { icon: "🧪", name: "Évaluation & Confiance", stack: "DSPy · Ragas", role: "Prouver que l'agent répond juste", fonction: "Jeux de tests dorés, seuils fixés avant le run, hallucinations mesurées. Aucun lancement sans son rapport : un agent non testé est une démo, pas un produit.", connecte: "Tous les agents, avant lancement" },
  { icon: "👁️", name: "Vision & OCR", stack: "RAG multimodal", role: "Lire le papier scanné", fonction: "Factures scannées, tampons, écriture manuscrite : extraction par vision + OCR, champs validés, humain obligatoire sous le seuil de confiance (toujours pour les montants).", connecte: "Scans, photos de documents, archives" },
  { icon: "🛡️", name: "Guardrails & Sécurité", stack: "NeMo Guardrails · Llama Guard", role: "Filtrer entrées et sorties", fonction: "Anti prompt-injection, aucun secret dehors, aucun sujet interdit, journal d'incidents. Filtré et tracé — jamais vendu comme « impiratable ».", connecte: "Agents publics, banques, administrations" },
  { icon: "🎙️", name: "Voice Darija", stack: "Whisper · TTS · Vapi/Retell", role: "Parler et écouter en darija", fonction: "Agents téléphoniques qui répondent en moins d'une seconde, relisent les chiffres pour confirmer, et passent à un humain quand ils ne comprennent pas.", connecte: "Centres d'appels, lignes téléphoniques" },
  { icon: "🗄️", name: "Text-to-SQL", stack: "Vanna.ai · LangChain SQL", role: "Vos bases deviennent des rapports", fonction: "Le directeur demande avec des mots, l'agent interroge MySQL/PostgreSQL en LECTURE SEULE, requête affichée à côté de chaque chiffre, et rend un tableau de bord.", connecte: "MySQL, PostgreSQL, vos données métier" },
  { icon: "🔁", name: "Correcteur CRAG", stack: "Corrective RAG", role: "L'agent qui se corrige lui-même", fonction: "Avant de répondre, un petit agent Évaluateur juge chaque source : correcte ou pas. Si c'est faux, il re-cherche ailleurs. Un système d'audit interne — l'erreur ne sort pas sans vérification.", connecte: "RAG Maroc, bases documentaires" },
  { icon: "💬", name: "WhatsApp Business", stack: "Twilio · Evolution API", role: "Là où vit le Maroc", fonction: "Votre agent CrewAI/LangGraph sur WhatsApp : il prépare les devis, prend les rendez-vous et répond instantanément. Twilio officiel ou Evolution API open-source, selon le budget.", connecte: "WhatsApp, agenda, devis" },
  { icon: "🪶", name: "Quantization", stack: "GGUF · Ollama · LM Studio", role: "L'IA forte sur un PC ordinaire", fonction: "Des modèles compressés (GGUF) qui tournent sur le matériel de bureau que vous avez déjà. Aucun GPU coûteux, aucun abonnement américain à 2 000 MAD/mois.", connecte: "PC du bureau, serveur local" },
  { icon: "✋", name: "Human-in-the-loop", stack: "Streamlit · Chainlit", role: "Le manager approuve avant l'envoi", fonction: "L'agent prépare tout — email, devis, rapport — et attend. Le directeur clique « Approuver », corrige ou refuse. C'est comme ça que la confiance se construit avec les décideurs.", connecte: "Emails, devis, envois clients" },
  { icon: "📊", name: "Excel Agent", stack: "Openpyxl · Pandas", role: "Le cauchemar Excel, terminé", fonction: "Spécialiste des fichiers en désordre : doublons, formats cassés, totaux faux. Il nettoie, signale les anomalies à un humain — et libère votre comptable.", connecte: "Excel stock, comptabilité, exports" },
];

const GAPS = [
  { t: "1 · Darija & contexte Marocain", d: "Les modèles génériques ratent la darija complexe et le droit Marocain. Réponse : RAG avancé sur SGG/BORM, ou fine-tuning ciblé.", a: "🇲🇦 Darija & Contexte Maroc" },
  { t: "2 · Évaluation (la confiance)", d: "Beaucoup lancent des agents sans savoir s'ils répondent juste. Réponse : tests Ragas, seuils avant lancement, optimisation DSPy.", a: "🧪 Évaluation & Confiance" },
  { t: "3 · Vision (le papier scanné)", d: "L'administration vit sur scans, tampons et manuscrits. Réponse : RAG multimodal + OCR, humain sous le seuil de confiance.", a: "👁️ Vision & OCR" },
  { t: "4 · Infrastructure locale (souveraineté)", d: "Banques et administrations refusent que les données sortent. Réponse : Ollama/vLLM sur votre serveur, sans internet.", a: "🔒 Ollama Privacy" },
];

const SERVICES = [
  { t: "Agent devis & factures", d: "Reçoit la demande, prépare le devis ou transforme une facture en rapport — au lieu de 2 heures de travail manuel." },
  { t: "Agent documents (RAG)", d: "Répond aux questions depuis vos PDF et procédures, source citée. Idéal cabinets, administrations, RH." },
  { t: "Réceptionniste WhatsApp", d: "Répond, prend les rendez-vous et relance — branché sur votre agenda et vos Sheets." },
  { t: "Automatisation email & Drive", d: "Trie, classe, résume et déclenche les workflows n8n entre vos outils actuels." },
  { t: "Agent site web", d: "Le formulaire de votre site devient un collègue : qualification, réponse, enregistrement CRM." },
  { t: "IA privée sur site", d: "Modèles locaux Ollama pour les données qui ne doivent jamais quitter l'entreprise." },
];

const CLIENTS = ["Agences immobilières", "Cabinets d'avocats", "Agences de voyage", "Cliniques & cabinets médicaux", "PME & commerces", "Administrations & grandes entreprises (via API officielles)"];

const wrap: React.CSSProperties = { maxWidth: 1080, margin: "0 auto", padding: "40px 18px 72px", fontFamily: "system-ui, sans-serif", background: "#0b0d12", color: "#eef1f6", minHeight: "100dvh" };
const muted: React.CSSProperties = { color: "#9aa3b2", lineHeight: 1.75 };
const grid: React.CSSProperties = { display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", marginTop: 22 };
const card: React.CSSProperties = { border: "1px solid #262b36", borderRadius: 16, padding: 20, background: "#12151d" };
const btn: React.CSSProperties = { display: "inline-block", marginTop: 14, padding: "11px 18px", borderRadius: 12, background: "#ffd166", color: "#141414", fontWeight: 700, textDecoration: "none" };
const ghost: React.CSSProperties = { display: "inline-block", marginTop: 14, marginInlineStart: 10, padding: "11px 18px", borderRadius: 12, border: "1px solid #333a4a", color: "#eef1f6", textDecoration: "none" };
const tag: React.CSSProperties = { display: "inline-block", fontSize: 12, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "#1b2130", color: "#8ab4ff", marginBottom: 10 };

export default function OrchestrationPage() {
  return (
    <main style={wrap}>
      <p style={{ margin: 0 }}>
        <a href="/" style={{ color: "#8ab4ff", textDecoration: "none" }}>← Luxora Studio</a>
        <span style={{ color: "#5b6474" }}> · </span>
        <a href="/plans" style={{ color: "#8ab4ff", textDecoration: "none" }}>Plans & prix (MAD)</a>
        <span style={{ color: "#5b6474" }}> · </span>
        <a href="/agents-n8n" style={{ color: "#8ab4ff", textDecoration: "none" }}>Bibliothèque n8n</a>
      </p>

      <h1 style={{ fontSize: 34, margin: "22px 0 8px", lineHeight: 1.25 }}>Équipe Orchestration &amp; Automatisation</h1>
      <p style={{ ...muted, maxWidth: 760 }}>
        Les mêmes stacks que les équipes IA de Rabat/Technopolis et de l'UM6P — <strong style={{ color: "#eef1f6" }}>CrewAI, LangGraph, n8n, Flowise, RAG, Ollama</strong> —
        adaptées à votre entreprise. On ne vous vend pas « de l'IA » : on vous fait <strong style={{ color: "#ffd166" }}>gagner des heures</strong>.
        Chaque agent ci-dessous a un rôle, une fonction, et ses connexions.
      </p>

      <h2 style={{ fontSize: 23, margin: "34px 0 0" }}>Les agents — شكون كيدير شنو</h2>
      <section style={grid} aria-label="Agents">
        {AGENTS.map((a) => (
          <article key={a.name} style={card}>
            <p style={{ fontSize: 26, margin: "0 0 8px" }} aria-hidden>{a.icon}</p>
            <span style={tag}>{a.stack}</span>
            <h3 style={{ margin: "0 0 4px", fontSize: 18 }}>{a.name}</h3>
            <p style={{ margin: "0 0 8px", fontWeight: 700, color: "#ffd166", fontSize: 15 }}>{a.role}</p>
            <p style={{ ...muted, margin: "0 0 10px", fontSize: 15 }}>{a.fonction}</p>
            <p style={{ margin: 0, fontSize: 14 }}><span style={{ color: "#5b6474" }}>Se branche sur : </span>{a.connecte}</p>
          </article>
        ))}
      </section>

      <h2 style={{ fontSize: 23, margin: "40px 0 0" }}>Les 4 écarts techniques du marché — fin kayn l-far9</h2>
      <p style={{ ...muted, maxWidth: 760 }}>C'est là que les entreprises de Rabat (Technopolis, Agdal) manquent encore de monde — et là que cette équipe se différencie d'un simple « chatbot » :</p>
      <section style={grid} aria-label="Écarts techniques">
        {GAPS.map((g) => (
          <article key={g.t} style={card}>
            <h3 style={{ margin: "0 0 6px", fontSize: 17 }}>{g.t}</h3>
            <p style={{ ...muted, margin: "0 0 10px", fontSize: 15 }}>{g.d}</p>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: "#ffd166" }}>→ Notre agent : {g.a}</p>
          </article>
        ))}
      </section>

      <h2 style={{ fontSize: 23, margin: "40px 0 0" }}>Les services qu'ils livrent</h2>
      <section style={grid} aria-label="Services">
        {SERVICES.map((s) => (
          <article key={s.t} style={card}>
            <h3 style={{ margin: "0 0 6px", fontSize: 17 }}>{s.t}</h3>
            <p style={{ ...muted, margin: 0, fontSize: 15 }}>{s.d}</p>
          </article>
        ))}
      </section>

      <h2 style={{ fontSize: 23, margin: "40px 0 0" }}>Pour qui</h2>
      <p style={{ ...muted, maxWidth: 760 }}>
        {CLIENTS.join(" · ")}. Pour les administrations, banques et grandes entreprises, le branchement passe
        <strong style={{ color: "#eef1f6" }}> toujours par leurs API officielles et vos autorisations</strong> — jamais de contournement, c'est écrit.
      </p>

      <section style={{ marginTop: 34, border: "1px solid #333a4a", borderRadius: 18, padding: 24, background: "#10141d" }}>
        <h2 style={{ margin: "0 0 8px", fontSize: 22 }}>On commence par un PoC — preuve avant promesse</h2>
        <p style={{ ...muted, margin: 0, maxWidth: 720 }}>
          Pas de grand discours : un petit exemple qui marche, montré sur votre téléphone (un agent qui transforme une facture
          en rapport, par exemple), puis on étend. Le chat conçoit et produit les workflows, le code Python/FastAPI et les
          fichiers n8n importables ; l'exécution 24/7 vit ensuite sur <strong style={{ color: "#eef1f6" }}>votre</strong> serveur
          (notre pack n8n + Postgres est prêt) avec <strong style={{ color: "#eef1f6" }}>vos</strong> clés API. C'est écrit, pas caché.
        </p>
        <a href="/chat" style={btn}>💬 Lancer l'Équipe Orchestration</a>
        <a href="/plans" style={ghost}>Voir les prix en MAD</a>
      </section>
    </main>
  );
}
