"use client";

/* /campaign — one message, up to a hundred addresses, and the truth on screen before anything leaves.
 *
 * The flow is deliberately in the order a careful person would do it:
 *   1. write the message (subject, body, {{prenom}} and friends),
 *   2. paste the list — invalid rows and duplicates are shown, never silently dropped,
 *   3. see the first three rendered messages, and the exact HTTP request each provider would receive,
 *   4. send ONE to yourself, and only then the batch.
 *
 * The key is typed into a field that is never stored, never put in the URL, and cleared when the tab
 * closes. The results table is the provider's answer per address, downloadable as CSV.
 */

import { useCallback, useEffect, useMemo, useState } from "react";

import { MAX_RECIPIENTS, plan, type Person } from "@/campaign/plan";

type Preview = {
  ok: boolean;
  plan: { total: number; valid: number; invalid: number; role: number; duplicates: number; over: number; ready: boolean; blocked: string; warnings: string[] };
  invalid: Person[];
  samples: { email: string; subject: string; body: string }[];
  request: { method: string; url: string; body: Record<string, unknown> };
  note: string;
};

type Result = {
  ok: boolean;
  sent?: number;
  failed?: number;
  skipped?: number;
  stopped?: string;
  ms?: number;
  results?: { to: string; ok: boolean; status: number; id?: string; error?: string; ms: number }[];
  error?: string;
  note?: string;
  needsKey?: string;
};

const COMPOSE_FROM = "contact@votredomaine.ma";

const EXAMPLE_LIST = `email,nom,entreprise
amina@cafe-nur.ma,Amina Berrada,Café NŪR
youssef@atlas-menuiserie.ma,Youssef Alami,Atlas Menuiserie
info@riad-darzitoun.ma,,Riad Dar Zitoun
sara@studio-lina.ma,Sara Idrissi,Studio Lina`;

const EXAMPLE_BODY = `Bonjour {{prenom}},

Je suis passé devant {{entreprise}} cette semaine. Le site est correct, mais sur un téléphone la page d'accueil met huit secondes à s'afficher et le numéro n'est pas cliquable — deux choses qui coûtent des appels tous les jours.

Je peux vous montrer en une page ce que ça donnerait, prix et délai compris. Répondez « oui » et je l'envoie demain matin.`;

export function CampaignClient() {
  const [from, setFrom] = useState(COMPOSE_FROM);
  const [fromName, setFromName] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [subject, setSubject] = useState("{{entreprise}} : une page plus rapide, en 7 jours");
  const [body, setBody] = useState(EXAMPLE_BODY);
  const [list, setList] = useState(EXAMPLE_LIST);
  const [provider, setProvider] = useState<"resend" | "brevo">("resend");
  const [key, setKey] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<"" | "preview" | "test" | "send">("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  /* the plan is computed in the browser with the same code the server uses, so the counts on screen
     are live — and they cannot disagree with what the route will decide */
  const local = useMemo(() => plan(list, { from, fromName, replyTo, subject, body }), [list, from, fromName, replyTo, subject, body]);

  const call = useCallback(
    async (action: "preview" | "test" | "send") => {
      setBusy(action);
      setError("");
      if (action !== "preview") setResult(null);
      try {
        const response = await fetch("/api/campaign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, provider, key, from, fromName, replyTo, subject, body, list }),
        });
        const data = (await response.json()) as Preview & Result;
        if (action === "preview") setPreview(data);
        else setResult(data);
        if (!response.ok && data.error) setError(data.error);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "L'appel a échoué.");
      } finally {
        setBusy("");
        setConfirming(false);
      }
    },
    [provider, key, from, fromName, replyTo, subject, body, list],
  );

  useEffect(() => {
    setConfirming(false);
  }, [list, subject, body]);

  const csv = () => {
    const rows = [["adresse", "resultat", "statut", "identifiant", "erreur", "ms"]];
    for (const one of result?.results ?? []) {
      rows.push([one.to, one.ok ? "accepté" : "refusé", String(one.status), one.id ?? "", one.error ?? "", String(one.ms)]);
    }
    const text = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "campagne-resultats.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const ready = local.ready;

  return (
    <div className="cp">
      <header className="cp-head">
        <p className="cp-kicker">campagne · un message · cent adresses</p>
        <h1>Une offre, cent boîtes, et la preuve avant l'envoi.</h1>
        <p className="cp-lead">
          Vous écrivez un message, vous collez la liste, et l'écran vous dit exactement ce qui partira : les adresses
          refusées, les doublons, les boîtes génériques, le rendu des trois premiers destinataires. Rien ne sort tant que
          vous n'avez pas envoyé le message de contrôle à vous-même puis confirmé l'envoi.
        </p>
      </header>

      <div className="cp-grid">
        <section className="cp-panel">
          <h2>1 · Le message</h2>
          <label className="cp-field">
            <span>Expéditeur (doit être vérifié chez le fournisseur)</span>
            <input value={from} onChange={(event) => setFrom(event.target.value)} placeholder="contact@votredomaine.ma" />
          </label>
          <div className="cp-row">
            <label className="cp-field">
              <span>Nom affiché</span>
              <input value={fromName} onChange={(event) => setFromName(event.target.value)} placeholder="NŪR Studio" />
            </label>
            <label className="cp-field">
              <span>Répondre à</span>
              <input value={replyTo} onChange={(event) => setReplyTo(event.target.value)} placeholder="(même adresse)" />
            </label>
          </div>
          <label className="cp-field">
            <span>Objet</span>
            <input value={subject} onChange={(event) => setSubject(event.target.value)} />
          </label>
          <label className="cp-field">
            <span>Message — {"{{prenom}}"}, {"{{entreprise}}"}, {"{{email}}"} sont remplacés par personne</span>
            <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={12} />
          </label>
          <p className="cp-hint">
            La ligne de désabonnement est ajoutée automatiquement en bas de chaque message. Ce n'est pas une option :
            un envoi sans sortie n'est pas une campagne.
          </p>
        </section>

        <section className="cp-panel">
          <h2>2 · La liste</h2>
          <label className="cp-field">
            <span>Une adresse par ligne, ou un CSV « adresse, prénom, entreprise »</span>
            <textarea value={list} onChange={(event) => setList(event.target.value)} rows={10} placeholder={"amina@exemple.ma,Amina,Exemple SARL\nyoussef@exemple.ma"} />
          </label>
          <div className="cp-counts">
            <span className={local.valid.length ? "good" : "bad"}>{local.valid.length} valides</span>
            <span className={local.invalid.length ? "warn" : ""}>{local.invalid.length} refusées</span>
            <span className={local.duplicates ? "warn" : ""}>{local.duplicates} doublons</span>
            <span className={local.role.length ? "warn" : ""}>{local.role.length} génériques</span>
            <span className="dim">plafond {MAX_RECIPIENTS} par envoi</span>
          </div>

          {local.invalid.length ? (
            <details className="cp-invalid">
              <summary>Les lignes refusées, et pourquoi</summary>
              <ul>
                {local.invalid.slice(0, 20).map((person, index) => (
                  <li key={`${person.email}-${index}`}>
                    <code>{person.email}</code> — {person.problem}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          {local.warnings.length ? (
            <ul className="cp-warn">
              {local.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}

          <h2>3 · Le fournisseur</h2>
          <div className="cp-providers" role="group" aria-label="Fournisseur d'envoi">
            {([
              ["resend", "Resend", "3 000/mois · clé sur resend.com"],
              ["brevo", "Brevo", "300/jour · clé sur app.brevo.com"],
            ] as const).map(([id, label, note]) => (
              <button key={id} type="button" aria-pressed={provider === id} onClick={() => setProvider(id)}>
                <b>{label}</b>
                <span>{note}</span>
              </button>
            ))}
          </div>
          <label className="cp-field">
            <span>Votre clé {provider === "brevo" ? "Brevo" : "Resend"} — utilisée une fois, jamais stockée</span>
            <input value={key} onChange={(event) => setKey(event.target.value)} type="password" autoComplete="off" placeholder={provider === "brevo" ? "xkeysib-…" : "re_…"} />
          </label>

          <div className="cp-actions">
            <button type="button" className="ghost" onClick={() => void call("preview")} disabled={busy !== ""}>
              {busy === "preview" ? "Aperçu…" : "Aperçu, rien n'est envoyé"}
            </button>
            <button type="button" className="ghost" onClick={() => void call("test")} disabled={busy !== "" || !key || !ready}>
              {busy === "test" ? "Envoi du contrôle…" : "M'envoyer un contrôle"}
            </button>
            <button
              type="button"
              className="go"
              onClick={() => (confirming ? void call("send") : setConfirming(true))}
              disabled={busy !== "" || !key || !ready}
            >
              {busy === "send" ? "Envoi en cours…" : confirming ? `Confirmer : ${Math.min(local.valid.length, MAX_RECIPIENTS)} messages` : `Envoyer à ${Math.min(local.valid.length, MAX_RECIPIENTS)} adresses`}
            </button>
          </div>
          {confirming ? <p className="cp-hint">Deuxième clic : c'est un vrai envoi, à de vraies personnes, sous votre nom.</p> : null}
          {error ? <p className="cp-error">{error}</p> : null}
        </section>
      </div>

      {preview ? (
        <section className="cp-panel cp-preview">
          <h2>Ce qui partirait — {preview.plan.valid} message(s)</h2>
          <p className="cp-note">{preview.note}</p>
          <div className="cp-samples">
            {preview.samples.map((sample) => (
              <article key={sample.email}>
                <header>
                  <span>À</span> <b>{sample.email}</b>
                </header>
                <p className="cp-subject">{sample.subject}</p>
                <pre>{sample.body}</pre>
              </article>
            ))}
          </div>
          <details className="cp-request">
            <summary>La requête exacte que le fournisseur recevrait</summary>
            <pre>
{`${preview.request.method} ${preview.request.url}

${JSON.stringify(preview.request.body, null, 2)}`}
            </pre>
          </details>
        </section>
      ) : null}

      {result ? (
        <section className="cp-panel cp-result">
          <h2>
            {result.ok ? `${result.sent} accepté(s)` : "Refusé"}
            {result.failed !== undefined ? ` · ${result.failed} refusé(s)` : ""}
            {result.ms ? ` · ${result.ms} ms` : ""}
          </h2>
          {result.note ? <p className="cp-note">{result.note}</p> : null}
          {result.stopped ? <p className="cp-error">{result.stopped}</p> : null}
          {result.results?.length ? (
            <>
              <div className="cp-table">
                <table>
                  <thead>
                    <tr>
                      <th>Adresse</th>
                      <th>Résultat</th>
                      <th>Statut</th>
                      <th>Réponse du fournisseur</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.results.map((one) => (
                      <tr key={one.to}>
                        <td>{one.to}</td>
                        <td className={one.ok ? "good" : "bad"}>{one.ok ? "accepté" : "refusé"}</td>
                        <td>{one.status || "—"}</td>
                        <td className="dim">{one.id ? `id ${one.id}` : one.error ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button type="button" className="ghost" onClick={csv}>
                Télécharger les résultats (CSV)
              </button>
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
