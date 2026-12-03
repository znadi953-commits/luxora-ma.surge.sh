"use client";

import { useEffect, useRef, useState } from "react";

import { clearPlatformCredentials, hasPlatformCredentials, savePlatformCredentials } from "@/generation/actions";

/* 🔑 La clé Higgsfield du visiteur (id:secret, console open.higgsfield.ai) :
   elle débloque les modèles payants de la plateforme — images Soul 2 /
   Soul Cinema, vidéos Kling 3 et Seedance — dans ce studio. Stockée en
   cookie httpOnly côté serveur, jamais affichée, jamais renvoyée au client. */
export function PlatformKey() {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<boolean | null>(null);
  const [value, setValue] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    hasPlatformCredentials()
      .then((has) => live && setSaved(has))
      .catch(() => live && setSaved(false));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open ]);

  const save = async () => {
    const apiKey = value.trim();
    if (!apiKey.includes(":")) {
      setStatus("Format attendu : ID:SECRET — les deux parties séparées par « : », telles que copiées depuis la console Higgsfield.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      await savePlatformCredentials({ apiKey });
      setSaved(true);
      setValue("");
      setStatus("Clé enregistrée ✔ — les modèles payants (Soul, Kling, Seedance) sont disponibles dans le sélecteur de modèles.");
    } catch (caught) {
      setStatus(caught instanceof Error ? caught.message : "Échec de l'enregistrement — réessaie.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await clearPlatformCredentials();
      setSaved(false);
      setStatus("Clé supprimée. Les modèles gratuits restent disponibles.");
    } catch {
      setStatus("Échec de la suppression — réessaie.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ohf-key-wrap">
      <button
        type="button"
        className="ohf-key-btn"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        title="Clé API Higgsfield — modèles payants images & vidéos"
      >
        🔑 Higgsfield {saved ? <span className="ohf-key-on">connecté</span> : <span className="ohf-key-off">clé</span>}
      </button>
      {open && (
        <div className="ohf-key-panel" role="dialog" aria-label="Clé API Higgsfield">
          <p className="ohf-key-title">Modèles payants Higgsfield — images & vidéos</p>
          <p className="ohf-key-text">
            Soul 2 / Soul Cinema (images), Kling 3 et Seedance (vidéos) tournent sur <strong>ton</strong> compte Higgsfield :
            crée un compte API, alimente le solde, puis génère une clé <strong>ID:SECRET</strong> dans la console.
            Elle reste sur ce navigateur (cookie sécurisé), jamais affichée.
          </p>
          <p className="ohf-key-links">
            <a href="https://open.higgsfield.ai" target="_blank" rel="noreferrer">Ouvrir la console Higgsfield ↗</a>
          </p>
          {saved ? (
            <>
              <p className="ohf-key-state">✔ Une clé est enregistrée sur ce navigateur.</p>
              <button type="button" className="ohf-key-remove" onClick={remove} disabled={busy}>
                Supprimer la clé
              </button>
            </>
          ) : (
            <>
              <input
                ref={inputRef}
                className="ohf-key-input"
                type="password"
                placeholder="KEY_ID:KEY_SECRET"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && void save()}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="button" className="ohf-key-save" onClick={() => void save()} disabled={busy || !value.trim()}>
                {busy ? "Enregistrement…" : "Enregistrer la clé"}
              </button>
            </>
          )}
          {status && <p className="ohf-key-status">{status}</p>}
        </div>
      )}
    </div>
  );
}
