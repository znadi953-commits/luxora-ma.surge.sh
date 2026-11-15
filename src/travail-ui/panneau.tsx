"use client";

import { useCallback, useRef, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { Suivi, ajouterAuSuivi } from "@/travail-ui/suivi";

/* Le guichet des trois étapes — côté navigateur.
 *
 * Trois boutons, trois appels, un journal. Ce qui s'affiche sous chaque réponse est **la fonction qui
 * a tourné** (« lireCv », « chercherOffres », « preparerDossier ») : sans ce nom, « l'agent a répondu »
 * serait une croyance. Le bouton de la lettre s'appelle « copier », pas « envoyer » — parce que rien
 * n'est envoyé, et qu'un bouton qui ment coûte plus cher que pas de bouton du tout.
 */

type Critere = { id: string; label: string; points: number; max: number; ok: boolean; pourquoi: string };
type Reecriture = { avant: string; apres: string; pourquoi: string };

type CvRendu = {
  nom: string | null;
  email: string | null;
  telephone: string | null;
  liens: string[];
  score: number;
  mention: string;
  criteres: Critere[];
  trous: string[];
  reecritures: Reecriture[];
  puces: number;
  pucesChiffrees: number;
  motsCount: number;
};

type Offre = {
  id: string;
  titre: string;
  societe: string;
  lieu: string;
  source: string;
  url: string;
  publie: string | null;
  email: string | null;
  motsCles: string[];
  description: string;
  urlVivante: boolean | null;
  score: number;
};

type Source = { id: string; nom: string; ok: boolean; ms: number; offres: number; note: string };
type Bloquee = { nom: string; adresse: string; code: string; mesure: string; requete: string };

type Recherche = {
  q: string;
  ms: number;
  offres: Offre[];
  sources: Source[];
  bloquees: Bloquee[];
  refus: string[];
  lues: number;
  ecartees: number;
};

type Dossier = {
  offre: { titre: string; societe: string; url: string; source: string };
  canal: "email" | "formulaire" | "inconnu";
  dest: string;
  objet: string;
  lettre: string;
  couverture: { couverts: string[]; manquants: string[]; taux: number };
  checklist: { quoi: string; ok: boolean; detail: string }[];
  bloqueurs: string[];
  statut: string;
  empreinte: string;
  refus: string[];
};

const TXT = {
  fr: {
    cvTitle: "1 · Coller le CV",
    cvPlaceholder: "Colle ici le texte de ton CV (Ctrl+A / Ctrl+C depuis Word, PDF ou Google Docs)…",
    go: "Noter le CV",
    q: "Métier cherché",
    qPlaceholder: "développeur react, comptable, graphiste…",
    find: "Chercher de vraies offres",
    done: "Préparer le dossier",
    copy: "Copier la lettre",
    copied: "Copiée",
    score: "Note",
    criteria: "Le barème, ligne par ligne",
    holes: "Ce qui manque",
    rewrite: "Réécritures proposées",
    sources: "Six sources publiques, à l'instant",
    blocked: "Refusées à un serveur — et donc non prétendues",
    offers: "Annonces",
    live: "lien vérifié",
    dead: "lien mort",
    unknown: "lien non vérifié",
    statut: "Statut",
    check: "Liste d'envoi",
    blockers: "Bloqueurs",
    nothing: "Rien pour l'instant : commence par l'étape 1.",
    toTracker: "Ajouter au suivi",
    running: "en cours…",
  },
  en: {
    cvTitle: "1 · Paste the CV",
    cvPlaceholder: "Paste the text of your CV (Ctrl+A / Ctrl+C from Word, PDF or Google Docs)…",
    go: "Score the CV",
    q: "Job you are looking for",
    qPlaceholder: "react developer, accountant, designer…",
    find: "Find real openings",
    done: "Prepare the application",
    copy: "Copy the letter",
    copied: "Copied",
    score: "Score",
    criteria: "The marking scheme, line by line",
    holes: "What is missing",
    rewrite: "Suggested rewrites",
    sources: "Six public sources, right now",
    blocked: "Refused to a server — and so not claimed",
    offers: "Openings",
    live: "link verified",
    dead: "dead link",
    unknown: "link unchecked",
    statut: "Status",
    check: "Sending checklist",
    blockers: "Blockers",
    nothing: "Nothing yet: start with step 1.",
    toTracker: "Add to tracker",
    running: "running…",
  },
  ar: {
    cvTitle: "1 · الصق السيرة الذاتية",
    cvPlaceholder: "الصق نص سيرتك الذاتية هنا (نسخ من Word أو PDF)…",
    go: "قيّم السيرة",
    q: "المهنة المطلوبة",
    qPlaceholder: "مطور ويب، محاسب، مصمم…",
    find: "ابحث عن عروض حقيقية",
    done: "جهّز الملف",
    copy: "انسخ الرسالة",
    copied: "تم النسخ",
    score: "النقطة",
    criteria: "سلّم التنقيط، سطرا بسطر",
    holes: "ما ينقص",
    rewrite: "صياغات مقترحة",
    sources: "ستة مصادر عمومية، الآن",
    blocked: "مرفوضة أمام الخادم — ولا ندّعي غير ذلك",
    offers: "الإعلانات",
    live: "الرابط مُتحقَّق",
    dead: "رابط ميت",
    unknown: "رابط غير مُتحقَّق",
    statut: "الحالة",
    check: "قائمة الإرسال",
    blockers: "العوائق",
    nothing: "لا شيء بعد: ابدأ بالخطوة 1.",
    toTracker: "أضف إلى المتابعة",
    running: "جارٍ…",
  },
} as const;

type Etape = "cv" | "offres" | "dossier";

export function Panneau({ lang }: { lang: Lang }) {
  const t = TXT[lang];
  const [cv, setCv] = useState("");
  const [q, setQ] = useState("");
  const [cvRendu, setCvRendu] = useState<CvRendu | null>(null);
  const [recherche, setRecherche] = useState<Recherche | null>(null);
  const [dossiers, setDossiers] = useState<Record<string, Dossier>>({});
  const [journal, setJournal] = useState<{ fonction: string; detail: string; ok: boolean }[]>([]);
  const [occupe, setOccupe] = useState<Etape | null>(null);
  const [copie, setCopie] = useState<string | null>(null);
  const [suiviVersion, setSuiviVersion] = useState(0);
  const texte = useRef<HTMLTextAreaElement | null>(null);

  const appeler = useCallback(
    async (etape: Etape, corps: Record<string, unknown>) => {
      setOccupe(etape);
      try {
        const reponse = await fetch("/api/travail", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ etape, cv, ...corps }),
        });
        const data = (await reponse.json()) as Record<string, unknown>;
        if (!reponse.ok || data.ok !== true) {
          setJournal((avant) => [{ fonction: etape, detail: String(data.error ?? `HTTP ${reponse.status}`), ok: false }, ...avant].slice(0, 8));
          return;
        }
        const fonction = String(data.fonction ?? etape);
        if (etape === "cv") {
          setCvRendu(data.cv as CvRendu);
          const rendu = data.cv as CvRendu;
          setJournal((avant) => [{ fonction, detail: `note ${rendu.score}/100 — ${rendu.mention}`, ok: true }, ...avant].slice(0, 8));
        }
        if (etape === "offres") {
          const trouve = data.recherche as Recherche;
          setRecherche(trouve);
          setJournal((avant) => [{ fonction, detail: `${trouve.offres.length} annonce(s) retenue(s) sur ${trouve.lues} lues · ${trouve.ms} ms`, ok: true }, ...avant].slice(0, 8));
        }
        if (etape === "dossier") {
          const dossier = data.dossier as Dossier;
          setDossiers((avant) => ({ ...avant, [dossier.empreinte]: dossier }));
          setJournal((avant) => [{ fonction, detail: `${dossier.empreinte} · statut « ${dossier.statut} » · ${dossier.bloqueurs.length} bloqueur(s)`, ok: true }, ...avant].slice(0, 8));
        }
      } catch (error) {
        setJournal((avant) => [{ fonction: etape, detail: error instanceof Error ? error.message : "réseau", ok: false }, ...avant].slice(0, 8));
      } finally {
        setOccupe(null);
      }
    },
    [cv],
  );

  const copier = useCallback(async (empreinte: string, lettre: string) => {
    try {
      await navigator.clipboard.writeText(lettre);
      setCopie(empreinte);
      window.setTimeout(() => setCopie(null), 2_400);
    } catch {
      setCopie(null);
    }
  }, []);

  const vivant = (valeur: boolean | null) => (valeur === true ? t.live : valeur === false ? t.dead : t.unknown);

  return (
    <div className="ztr-root">
      <div className="ztr-grid">
        <section className="ztr-card">
          <h2>{t.cvTitle}</h2>
          <textarea
            ref={texte}
            className="ztr-input"
            value={cv}
            onChange={(evenement) => setCv(evenement.target.value)}
            placeholder={t.cvPlaceholder}
            rows={9}
            spellCheck={false}
          />
          <div className="ztr-row">
            <button type="button" className="ztr-go" disabled={occupe !== null || cv.trim().length < 120} onClick={() => void appeler("cv", {})}>
              {occupe === "cv" ? t.running : t.go}
            </button>
            <span className="ztr-count">{cv.trim().length}</span>
          </div>
        </section>

        <section className="ztr-card">
          <h2>2 · {t.q}</h2>
          <input className="ztr-input ztr-line" value={q} onChange={(evenement) => setQ(evenement.target.value)} placeholder={t.qPlaceholder} />
          <div className="ztr-row">
            <button type="button" className="ztr-go" disabled={occupe !== null || q.trim().length < 3} onClick={() => void appeler("offres", { q })}>
              {occupe === "offres" ? t.running : t.find}
            </button>
          </div>
          <p className="ztr-note">
            Six sources publiques appelées en direct. Une source en panne s&apos;affiche en panne. Emploi.ma, Rekrute et LinkedIn
            répondent 403 à un serveur : ils sont nommés, pas contournés.
          </p>
        </section>
      </div>

      {journal.length > 0 && (
        <ol className="ztr-journal">
          {journal.map((ligne, index) => (
            <li key={`${ligne.fonction}-${index}`} className={ligne.ok ? "is-ok" : "is-bad"}>
              <code>{ligne.fonction}()</code> <span>{ligne.detail}</span>
            </li>
          ))}
        </ol>
      )}

      {cvRendu && (
        <section className="ztr-out">
          <header className="ztr-out-head">
            <strong>
              {t.score} {cvRendu.score}/100
            </strong>
            <span className="ztr-mention">{cvRendu.mention}</span>
            <span className="ztr-bar" aria-hidden="true">
              <i style={{ width: `${cvRendu.score}%` }} />
            </span>
          </header>

          <table className="ztr-table">
            <caption>{t.criteria}</caption>
            <tbody>
              {cvRendu.criteres.map((critere) => (
                <tr key={critere.id} className={critere.ok ? "is-ok" : "is-bad"}>
                  <td className="ztr-cell-what">{critere.label}</td>
                  <td className="ztr-cell-pts">
                    {critere.points}/{critere.max}
                  </td>
                  <td className="ztr-cell-why">{critere.pourquoi}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {cvRendu.trous.length > 0 && (
            <div className="ztr-block">
              <h3>{t.holes}</h3>
              <ul>
                {cvRendu.trous.map((trou) => (
                  <li key={trou}>{trou}</li>
                ))}
              </ul>
            </div>
          )}

          {cvRendu.reecritures.length > 0 && (
            <div className="ztr-block">
              <h3>{t.rewrite}</h3>
              <ul className="ztr-rewrites">
                {cvRendu.reecritures.map((reecriture, index) => (
                  <li key={`${index}-${reecriture.avant.slice(0, 24)}`}>
                    <p className="ztr-before">{reecriture.avant}</p>
                    <p className="ztr-after">{reecriture.apres}</p>
                    <p className="ztr-why">{reecriture.pourquoi}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {recherche && (
        <section className="ztr-out">
          <div className="ztr-sources">
            <h3>{t.sources}</h3>
            <ul>
              {recherche.sources.map((source) => (
                <li key={source.id} className={source.ok ? "is-ok" : "is-bad"}>
                  <b>{source.nom}</b> — {source.note} <span className="ztr-ms">{source.ms} ms</span>
                </li>
              ))}
            </ul>
            <h3>{t.blocked}</h3>
            <ul>
              {recherche.bloquees.map((bloquee) => (
                <li key={bloquee.nom} className="is-warn">
                  <b>{bloquee.nom}</b> — {bloquee.code} · {bloquee.mesure}{" "}
                  <a href={bloquee.requete} rel="noreferrer noopener" target="_blank">
                    faire la recherche à la main
                  </a>
                </li>
              ))}
            </ul>
            {recherche.refus.map((refus) => (
              <p className="ztr-note" key={refus}>
                {refus}
              </p>
            ))}
          </div>

          <h3>
            {t.offers} — {recherche.offres.length} · {recherche.lues} lues · {recherche.ecartees} écartées (doublons ou lien invalide)
          </h3>
          <ul className="ztr-offers">
            {recherche.offres.map((offre) => {
              const dossier = Object.values(dossiers).find((entry) => entry.offre.url === offre.url);
              return (
                <li key={offre.id}>
                  <div className="ztr-offer-head">
                    <b>{offre.titre}</b>
                    <span>
                      {offre.societe} · {offre.lieu} · <code>{offre.source}</code>
                    </span>
                  </div>
                  <p className="ztr-offer-meta">
                    <a href={offre.url} rel="noreferrer noopener" target="_blank">
                      l&apos;annonce
                    </a>
                    {offre.publie ? ` · publiée le ${offre.publie}` : ""} ·{" "}
                    <span className={offre.urlVivante === false ? "is-bad" : offre.urlVivante === true ? "is-ok" : "is-warn"}>
                      {vivant(offre.urlVivante)}
                    </span>
                    {offre.email ? ` · ${offre.email}` : " · pas d'e-mail dans l'annonce"}
                  </p>
                  <button
                    type="button"
                    className="ztr-go ztr-small"
                    disabled={occupe !== null || cv.trim().length < 120}
                    onClick={() => void appeler("dossier", { offre })}
                  >
                    {occupe === "dossier" ? t.running : t.done}
                  </button>

                  {dossier && (
                    <div className="ztr-dossier">
                      <p className="ztr-statut">
                        {t.statut} : <b>{dossier.statut}</b> · empreinte <code>{dossier.empreinte}</code> · {dossier.canal} · {dossier.dest}
                      </p>
                      <p>
                        <b>{dossier.objet}</b>
                      </p>
                      <pre className="ztr-letter">{dossier.lettre}</pre>
                      <div className="ztr-row">
                        <button type="button" className="ztr-go ztr-small" onClick={() => void copier(dossier.empreinte, dossier.lettre)}>
                          {copie === dossier.empreinte ? t.copied : t.copy}
                        </button>
                        <button
                          type="button"
                          className="ztr-go ztr-small"
                          onClick={() => {
                            ajouterAuSuivi({
                              poste: dossier.offre.titre,
                              entreprise: dossier.offre.societe,
                              url: dossier.offre.url,
                              statut: "a_envoyer",
                              date: null,
                              note: dossier.objet,
                              empreinte: dossier.empreinte,
                            });
                            setSuiviVersion((version) => version + 1);
                            setJournal((avant) => [{ fonction: "ajouterAuSuivi", detail: `« ${dossier.offre.titre} » — statut à envoyer, date vide`, ok: true }, ...avant].slice(0, 8));
                          }}
                        >
                          {t.toTracker}
                        </button>
                      </div>
                      <h4>{t.check}</h4>
                      <ul className="ztr-check">
                        {dossier.checklist.map((ligne) => (
                          <li key={ligne.quoi} className={ligne.ok ? "is-ok" : "is-bad"}>
                            {ligne.quoi} — {ligne.detail}
                          </li>
                        ))}
                      </ul>
                      {dossier.bloqueurs.length > 0 && (
                        <div className="ztr-block">
                          <h4>{t.blockers}</h4>
                          <ul>
                            {dossier.bloqueurs.map((bloqueur) => (
                              <li key={bloqueur}>{bloqueur}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <ul className="ztr-refus">
                        {dossier.refus.map((ligne) => (
                          <li key={ligne}>{ligne}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {!cvRendu && !recherche && <p className="ztr-note">{t.nothing}</p>}

      <Suivi lang={lang} version={suiviVersion} onDit={(message) => setJournal((avant) => [{ fonction: message.split(" — ")[0], detail: message.split(" — ").slice(1).join(" — "), ok: true }, ...avant].slice(0, 8))} />
    </div>
  );
}
