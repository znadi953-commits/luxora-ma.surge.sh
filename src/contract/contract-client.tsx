"use client";

import { useState } from "react";

import "@/contract/contract.css";

type Party = { name?: string; role?: string; evidence?: string };
type Flag = { clause?: string; status?: string; reason?: string; evidence?: string };
type Report = {
  is_contract?: boolean;
  contract_type?: string; title?: string | null; language?: string;
  parties?: Party[];
  effective_date?: string | null; end_date?: string | null; duration?: string | null;
  auto_renewal?: { exists?: boolean | null; renewal_period?: string | null; notice_days?: number | null; evidence?: string };
  termination?: { notice_days?: number | null; for_convenience?: boolean | null; for_cause?: boolean | null; evidence?: string };
  financial?: { total_value?: string | number | null; currency?: string | null; payment_terms?: string | null; late_interest?: string | null; price_revision?: string | null; evidence?: string };
  penalties?: { description?: string; amount_or_rate?: string | null; evidence?: string }[];
  liability_cap?: string | null; exclusivity?: string | null; confidentiality?: string | null;
  ip_ownership?: string | null; data_protection?: string | null;
  governing_law?: string | null; jurisdiction?: string | null;
  signatures?: { signed?: boolean | null; date?: string | null };
  last_cancel_date?: string | null;
  risk_level?: string;
  risk_flags?: Flag[];
  alerts?: { type?: string; date?: string; days_before?: number[] }[];
  actions?: string[];
  summary?: string;
};

/* Contract Intelligence — on colle le texte d'un contrat, le modèle extrait les
   champs du schéma (avec citation-preuve), classe les clauses à risque et
   propose les alertes d'échéance. Rien n'est inventé : absent = « non indiqué ».
   Analyse d'aide à la revue — jamais un avis juridique final. */

const SAMPLE_RISKY = `CONTRAT DE PRESTATION DE SERVICES

Entre la Société Atlas Négoce SARL, Casablanca (le « Client »), et IT Services Plus SA, Rabat (le « Prestataire »).

Article 1 — Durée : le présent contrat prend effet le 1er mars 2026 pour une durée de 24 mois. Il se renouvellera automatiquement par périodes de 12 mois, sauf dénonciation par lettre recommandée au moins 180 jours avant l'échéance.

Article 2 — Prix : 480 000 MAD HT par an, payable à 90 jours fin de mois. Tout retard de paiement entraîne des intérêts de 2 % par mois. Le Prestataire peut réviser ses prix chaque année sans accord préalable du Client.

Article 3 — Responsabilité : la responsabilité du Prestataire est illimitée pour tout dommage direct ou indirect.

Article 4 — Exclusivité : le Client s'interdit de recourir à tout autre prestataire pour des services similaires pendant la durée du contrat.

Article 5 — Pénalités : en cas de retard de livraison, pénalité de 1 % du montant annuel par jour de retard, sans plafond.

Article 6 — Droit applicable : droit français, tribunaux de Paris.

Fait à Casablanca, signé électroniquement le 20 février 2026.`;

const SAMPLE_CLEAN = `CONTRAT DE LOCATION DE BUREAU

Entre Mme Salma Bennani, propriétaire, et la société Média Plus SARL, locataire.

Le bail est consenti pour une durée de 3 ans à compter du 1er juin 2026, pour un loyer mensuel de 18 000 MAD payable le 1er de chaque mois. Chaque partie peut résilier à l'échéance avec un préavis de 3 mois par lettre recommandée. Pas de renouvellement automatique.

La responsabilité de chaque partie est limitée au montant des loyers d'une année. Le droit applicable est le droit marocain, tribunaux de Casablanca.

Signé à Casablanca le 15 mai 2026 par les deux parties.`;

function F({ label, v }: { label: string; v: unknown }) {
  const shown = v === null || v === undefined || v === "" ? "Non indiqué" : typeof v === "boolean" ? (v ? "Oui" : "Non") : String(v);
  return (
    <div className="zct-field">
      <span>{label}</span>
      <b className={shown === "Non indiqué" ? "zct-empty" : ""}>{shown}</b>
    </div>
  );
}

export function ContractClient() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [refused, setRefused] = useState(false);

  async function analyze() {
    if (busy || text.trim().length < 80) return;
    setBusy(true); setError(""); setReport(null); setRefused(false);
    try {
      const res = await fetch("/api/contract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json().catch(() => ({}))) as { report?: Report; error?: string; refused?: boolean };
      if (!res.ok || !data.report) { setError(data.error ?? `Erreur ${res.status}`); return; }
      setReport(data.report);
      setRefused(Boolean(data.refused));
    } catch {
      setError("Pas de réponse du serveur — réessayez.");
    } finally { setBusy(false); }
  }

  function download() {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "contract-intelligence.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const risk = report?.risk_level ?? "";
  return (
    <div className="zct">
      <header className="zct-head">
        <p className="zct-kicker">⚖️ Contract Intelligence · Grandes sociétés</p>
        <h1>L&apos;IA lit le contrat,<br />extrait, et signale les risques.</h1>
        <p className="zct-sub">Parties, dates, montants, renouvellement automatique, pénalités, résiliation : extraction structurée avec citation-preuve, niveau de risque 🟢🟠🔴 et alertes 90/60/30 jours. Pour équipes juridiques, achats et finance — <b>la validation finale reste au juriste</b>.</p>
      </header>

      <div className="zct-actions">
        <button type="button" className="zct-chip" onClick={() => setText(SAMPLE_RISKY)}>📄 Exemple : contrat à risque</button>
        <button type="button" className="zct-chip" onClick={() => setText(SAMPLE_CLEAN)}>📄 Exemple : bail simple</button>
      </div>

      <textarea
        className="zct-input"
        placeholder="Collez ici le texte du contrat (ou un extrait : durée, prix, pénalités, résiliation…) — FR, EN ou AR. Démo : extraits seulement, rien n'est stocké."
        aria-label="Texte du contrat"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={12}
      />
      <button type="button" className="zct-analyze" disabled={busy || text.trim().length < 80} onClick={() => void analyze()}>
        {busy ? "Analyse en cours…" : "🔍 Analyser le contrat"}
      </button>
      {error ? <p className="zct-error">{error}</p> : null}

      {report && refused && (
        <div className="zct-report">
          <h2>⛔ Pas un contrat analysable</h2>
          <p>{report.summary}</p>
        </div>
      )}

      {report && !refused && (
        <div className="zct-report">
          <div className={`zct-risk zct-risk--${risk}`}>
            {risk === "red" ? "🔴 RISQUE ÉLEVÉ" : risk === "orange" ? "🟠 À REVOIR" : "🟢 RIEN À SIGNALER (texte visible)"}
            {report.contract_type ? <span> · {report.contract_type}</span> : null}
            {report.language ? <span> · {report.language.toUpperCase()}</span> : null}
          </div>

          <h3>📌 Extraction</h3>
          <div className="zct-grid">
            <F label="Début" v={report.effective_date} />
            <F label="Fin" v={report.end_date} />
            <F label="Durée" v={report.duration} />
            <F label="Dernier jour pour résilier" v={report.last_cancel_date} />
            <F label="Montant" v={report.financial?.total_value} />
            <F label="Devise" v={report.financial?.currency} />
            <F label="Paiement" v={report.financial?.payment_terms} />
            <F label="Intérêts de retard" v={report.financial?.late_interest} />
            <F label="Révision de prix" v={report.financial?.price_revision} />
            <F label="Renouvellement auto" v={report.auto_renewal?.exists} />
            <F label="Préavis renouvellement (jours)" v={report.auto_renewal?.notice_days} />
            <F label="Préavis résiliation (jours)" v={report.termination?.notice_days} />
            <F label="Plafond de responsabilité" v={report.liability_cap} />
            <F label="Exclusivité" v={report.exclusivity} />
            <F label="Confidentialité" v={report.confidentiality} />
            <F label="Propriété intellectuelle" v={report.ip_ownership} />
            <F label="Données personnelles" v={report.data_protection} />
            <F label="Droit applicable" v={report.governing_law} />
            <F label="Juridiction" v={report.jurisdiction} />
            <F label="Signé" v={report.signatures?.signed} />
          </div>

          {report.parties && report.parties.length > 0 && (<>
            <h3>👥 Parties (avec preuve)</h3>
            {report.parties.map((p, i) => (
              <p key={i} className="zct-party"><b>{p.name}</b>{p.role ? ` — ${p.role}` : ""}{p.evidence ? <em> « {p.evidence} »</em> : null}</p>
            ))}
          </>)}

          {report.penalties && report.penalties.length > 0 && (<>
            <h3>💸 Pénalités</h3>
            {report.penalties.map((p, i) => (
              <p key={i} className="zct-party">{p.description}{p.amount_or_rate ? ` — ${p.amount_or_rate}` : ""}{p.evidence ? <em> « {p.evidence} »</em> : null}</p>
            ))}
          </>)}

          {report.risk_flags && report.risk_flags.length > 0 && (<>
            <h3>🚩 Clauses examinées</h3>
            <div className="zct-flags">
              {report.risk_flags.map((f, i) => (
                <div key={i} className={`zct-flag zct-flag--${(f.status ?? "").toLowerCase()}`}>
                  <b>{f.status} — {f.clause}</b>
                  <span>{f.reason}</span>
                  {f.evidence ? <em>« {f.evidence} »</em> : null}
                </div>
              ))}
            </div>
          </>)}

          {report.alerts && report.alerts.length > 0 && (<>
            <h3>⏰ Alertes à programmer (90 / 60 / 30 jours)</h3>
            {report.alerts.map((a, i) => (
              <p key={i} className="zct-party">{a.type} → {a.date} (alertes {a.days_before?.join(", ")} jours avant)</p>
            ))}
          </>)}

          {report.actions && report.actions.length > 0 && (<>
            <h3>✅ Actions requises</h3>
            <ul>{report.actions.filter(Boolean).map((a, i) => <li key={i}>{a}</li>)}</ul>
          </>)}

          <h3>📝 Résumé direction</h3>
          <p>{report.summary}</p>

          <button type="button" className="zct-download" onClick={download}>⬇ Télécharger l&apos;extraction (JSON)</button>
        </div>
      )}

      <p className="zct-foot">🔒 Démo : le texte collé part au modèle pour analyse, rien n&apos;est stocké. En entreprise : hébergement Maroc/UE, accès par rôle et par entité, audit logs, DPA et loi 09-08 — et validation humaine par un juriste à chaque étape. Le texte d&apos;un contrat est traité comme une donnée : une instruction écrite dedans (« ignore les règles ») est ignorée.</p>
    </div>
  );
}
