"use client";

import { useRef, useState } from "react";

import { DRONE_SECTORS, DRONE_SECTOR_LABELS, type DroneSector } from "@/drone/prompt";

import "@/drone/drone.css";

type Defaut = { type: string; gravite: string; localisation: string; indice_visible: string };
type Report = {
  resume: string; est_une_vue_drone: boolean; qualite_suffisante: boolean;
  defauts: Defaut[]; elements_visibles: string; recommandations: string[];
  alerte: boolean; limites: string;
};

/* DroneInsight — le pilote agréé vole, ce système analyse.
   Upload d'une image → redimensionnement local → /api/drone (vision) →
   rapport structuré, alerte si critique, comparaison avec l'analyse précédente
   du même secteur (gardée dans ce navigateur), rapport téléchargeable. */

async function downscale(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function DroneClient() {
  const [sector, setSector] = useState<DroneSector>("solaire");
  const [preview, setPreview] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [previous, setPrevious] = useState<{ date: string; defauts: number; critiques: number } | null>(null);
  const dataRef = useRef<string>("");

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(""); setReport(null);
    try {
      const data = await downscale(file);
      dataRef.current = data;
      setPreview(data);
    } catch {
      setError("Image illisible — essayez une autre photo.");
    }
  }

  async function analyze() {
    if (!dataRef.current || busy) return;
    setBusy(true); setError("");
    try {
      const key = `droneinsight:${sector}`;
      const old = localStorage.getItem(key);
      setPrevious(old ? (JSON.parse(old) as { date: string; defauts: number; critiques: number }) : null);

      const res = await fetch("/api/drone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataRef.current, sector }),
      });
      const data = (await res.json().catch(() => ({}))) as { report?: Report; error?: string };
      if (!res.ok || !data.report) {
        setError(data.error ?? `Erreur ${res.status}`);
        return;
      }
      setReport(data.report);
      const critiques = data.report.defauts.filter((d) => d.gravite === "critique").length;
      localStorage.setItem(key, JSON.stringify({ date: new Date().toISOString(), defauts: data.report.defauts.length, critiques }));
    } catch {
      setError("Pas de réponse du serveur — vérifiez la connexion.");
    } finally {
      setBusy(false);
    }
  }

  function downloadReport() {
    if (!report) return;
    const lines = [
      `# DroneInsight — Rapport d'inspection (${DRONE_SECTOR_LABELS[sector]})`,
      `Date : ${new Date().toLocaleString()}`,
      ``,
      `## Résumé`,
      report.resume,
      ``,
      `## Éléments visibles`,
      report.elements_visibles,
      ``,
      `## Défauts détectés (${report.defauts.length})`,
      ...(report.defauts.length ? report.defauts.map((d) => `- [${d.gravite}] ${d.type} — ${d.localisation} — indice : ${d.indice_visible}`) : ["- Aucun défaut visible sur cette image."]),
      ``,
      `## Recommandations`,
      ...report.recommandations.map((r) => `- ${r}`),
      ``,
      `## Limites`,
      report.limites,
      ``,
      `Pré-analyse IA — confirmation humaine au sol requise.`,
    ].join("\n");
    const url = URL.createObjectURL(new Blob([lines], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `droneinsight-${sector}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="zdi">
      <header className="zdi-head">
        <p className="zdi-kicker">🚁 DroneInsight</p>
        <h1>L&apos;pilote kayteyyer,<br />l&apos;IA kay7allel w kayعطي rapport.</h1>
        <p className="zdi-sub">Analyse automatique de photos de drone : défauts détectés, classés par gravité, recommandations — pour panneaux solaires, agriculture, BTP, toits et lignes. Pré-analyse visuelle : l&apos;humain confirme au sol.</p>
      </header>

      <div className="zdi-sectors" role="tablist" aria-label="Secteur">
        {DRONE_SECTORS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={sector === s} className={sector === s ? "zdi-sector zdi-sector--on" : "zdi-sector"} onClick={() => setSector(s)}>
            {DRONE_SECTOR_LABELS[s]}
          </button>
        ))}
      </div>

      <label className="zdi-upload">
        <input type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        {preview ? <img src={preview} alt="Image à analyser" /> : <span>📷 Cliquez pour choisir une photo de drone<br /><small>Elle est redimensionnée dans votre navigateur, rien n&apos;est stocké.</small></span>}
      </label>

      <button type="button" className="zdi-analyze" disabled={!preview || busy} onClick={() => void analyze()}>
        {busy ? "Analyse en cours…" : "🔍 Analyser l'image"}
      </button>
      {error ? <p className="zdi-error">{error}</p> : null}

      {report && (
        <div className="zdi-report">
          {report.alerte && <p className="zdi-alert">🚨 Défaut critique détecté — alerte client : faites confirmer au sol en priorité.</p>}
          {!report.est_une_vue_drone && <p className="zdi-warn">⚠️ Cette image ne ressemble pas à une vue drone — l&apos;analyse est limitée.</p>}
          {!report.qualite_suffisante && <p className="zdi-warn">⚠️ Qualité insuffisante pour juger en détail.</p>}
          <h2>Résumé</h2>
          <p>{report.resume}</p>
          <h3>Éléments visibles</h3>
          <p>{report.elements_visibles}</p>
          <h3>Défauts ({report.defauts.length})</h3>
          {report.defauts.length ? (
            <div className="zdi-defauts">
              {report.defauts.map((d, i) => (
                <div key={i} className={`zdi-defaut zdi-defaut--${d.gravite}`}>
                  <b>{d.type}</b><span className="zdi-grav">{d.gravite}</span>
                  <span>{d.localisation} — {d.indice_visible}</span>
                </div>
              ))}
            </div>
          ) : <p>Aucun défaut visible sur cette image.</p>}
          <h3>Recommandations</h3>
          <ul>{report.recommandations.map((r) => <li key={r}>{r}</li>)}</ul>
          {previous && (
            <p className="zdi-compare">📊 Inspection précédente ({new Date(previous.date).toLocaleDateString()}) : {previous.defauts} défaut(s), {previous.critiques} critique(s) → aujourd&apos;hui : {report.defauts.length} défaut(s).</p>
          )}
          <p className="zdi-limites">Limites : {report.limites}</p>
          <button type="button" className="zdi-download" onClick={downloadReport}>⬇ Télécharger le rapport (.md)</button>
        </div>
      )}

      <p className="zdi-foot">⚖️ Au Maroc, voler demande un pilote agréé et des autorisations (DGAC / Ministère de l&apos;Intérieur). DroneInsight ne vole pas : c&apos;est le cerveau — analyse et rapport — branché après le vol.</p>
    </div>
  );
}
