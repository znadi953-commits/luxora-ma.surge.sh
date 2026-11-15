"use client";

import { useCallback, useEffect, useState } from "react";

import type { Lang } from "@/i18n/lang";

/* Étape 4, côté navigateur — et c'est ici que se joue la seule décision de vie privée de la page.
 *
 * Les lignes de suivi vivent dans `localStorage`, chez la personne. Pas de base, pas de compte, pas de
 * cookie : un suivi de candidatures dit où quelqu'un cherche du travail, et ce n'est pas au studio de
 * le garder. Le serveur ne reçoit les lignes que pour **calculer** le tableau — relances dues, taux de
 * réponse — puis les oublie : `/api/travail` n'écrit nulle part.
 *
 * Deux boutons, deux verbes exacts : « exporter » produit un CSV que la personne ouvre où elle veut,
 * « vider » efface le stockage local après confirmation. Aucun bouton ne s'appelle « synchroniser »,
 * parce que rien n'est synchronisé.
 */

export type SuiviLigne = {
  id: string;
  poste: string;
  entreprise: string;
  url: string;
  statut: "a_envoyer" | "envoyee" | "repondue" | "entretien" | "refus";
  date: string | null;
  note: string;
  empreinte: string;
};

type LigneLue = SuiviLigne & { jours: number | null; relance: boolean; prochaine: string };

type Tableau = {
  aujourdhui: string;
  delaiRelance: number;
  lignes: LigneLue[];
  compte: Record<SuiviLigne["statut"], number>;
  total: number;
  envoyees: number;
  reponses: number;
  tauxReponse: number | null;
  relancesDues: number;
  sansDate: number;
  refus: string[];
};

const CLE = "zin_suivi_v1";

const TXT = {
  fr: {
    titre: "4 · Le suivi — ce qui est parti, ce qui a répondu",
    vide: "Rien dans le suivi. Ajoute une candidature depuis une annonce (« Ajouter au suivi »), ou saisis-la à la main.",
    poste: "Poste",
    entreprise: "Entreprise",
    statut: "Statut",
    date: "Date d'envoi",
    prochaine: "Prochaine action",
    supprimer: "Retirer",
    ajouter: "Ajouter une ligne vide",
    calculer: "Calculer le tableau",
    exporter: "Exporter en CSV",
    vider: "Vider le suivi local",
    confirmer: "Confirmer l'effacement ?",
    stockage: "Ces lignes restent dans ce navigateur (localStorage). Rien n'est envoyé, rien n'est stocké sur le serveur.",
    total: "Lignes",
    envoyees: "Envoyées",
    reponses: "Réponses",
    taux: "Taux de réponse",
    relances: "Relances dues",
    sansDate: "Sans date d'envoi",
    pasDeTaux: "— (aucune candidature envoyée : un taux de 0 % laisserait croire qu'on t'a ignoré)",
    relanceRegle: (jours: number) => `Une candidature envoyée sans réponse depuis ${jours} jours est une relance due. C'est une soustraction de dates, pas une estimation.`,
    ajoute: "ajoutée au suivi local",
    statuts: {
      a_envoyer: "à envoyer",
      envoyee: "envoyée",
      repondue: "réponse reçue",
      entretien: "entretien",
      refus: "refus",
    } as Record<SuiviLigne["statut"], string>,
  },
  en: {
    titre: "4 · The tracker — what went out, what answered",
    vide: "Nothing tracked yet. Add an application from an opening (“Add to tracker”), or type one by hand.",
    poste: "Role",
    entreprise: "Company",
    statut: "Status",
    date: "Sent on",
    prochaine: "Next action",
    supprimer: "Remove",
    ajouter: "Add an empty row",
    calculer: "Compute the board",
    exporter: "Export as CSV",
    vider: "Clear the local tracker",
    confirmer: "Confirm the wipe?",
    stockage: "These rows stay in this browser (localStorage). Nothing is sent, nothing is stored on the server.",
    total: "Rows",
    envoyees: "Sent",
    reponses: "Answers",
    taux: "Answer rate",
    relances: "Follow-ups due",
    sansDate: "No sent date",
    pasDeTaux: "— (no application sent yet: 0 % would read as being ignored)",
    relanceRegle: (jours: number) => `An application sent with no answer for ${jours} days is a follow-up due. It is a date subtraction, not a guess.`,
    ajoute: "added to the local tracker",
    statuts: {
      a_envoyer: "to send",
      envoyee: "sent",
      repondue: "answered",
      entretien: "interview",
      refus: "rejected",
    } as Record<SuiviLigne["statut"], string>,
  },
  ar: {
    titre: "4 · المتابعة — ما أُرسل، وما أجاب",
    vide: "لا شيء في المتابعة بعد. أضف ترشحًا من إعلان («أضف إلى المتابعة»)، أو اكتبه يدويًا.",
    poste: "المنصب",
    entreprise: "الشركة",
    statut: "الحالة",
    date: "تاريخ الإرسال",
    prochaine: "الخطوة التالية",
    supprimer: "احذف",
    ajouter: "أضف سطرًا فارغًا",
    calculer: "احسب الجدول",
    exporter: "تصدير CSV",
    vider: "امسح المتابعة المحلية",
    confirmer: "تأكيد المسح؟",
    stockage: "هذه السطور تبقى في هذا المتصفح (localStorage). لا شيء يُرسل، ولا شيء يُخزَّن على الخادم.",
    total: "السطور",
    envoyees: "مرسلة",
    reponses: "أجوبة",
    taux: "نسبة الأجوبة",
    relances: "متابعات مستحقة",
    sansDate: "بلا تاريخ إرسال",
    pasDeTaux: "— (لم يُرسل شيء بعد: 0 % يُفهم كأنك تُجوهلت)",
    relanceRegle: (jours: number) => `ترشح أُرسل بلا جواب منذ ${jours} يومًا يعني متابعة مستحقة. هذا طرح تواريخ، لا تقدير.`,
    ajoute: "أُضيف إلى المتابعة المحلية",
    statuts: {
      a_envoyer: "للإرسال",
      envoyee: "أُرسلت",
      repondue: "جواب",
      entretien: "مقابلة",
      refus: "رفض",
    } as Record<SuiviLigne["statut"], string>,
  },
} as const;

function charger(): SuiviLigne[] {
  try {
    const brut = window.localStorage.getItem(CLE);
    if (!brut) return [];
    const data = JSON.parse(brut) as unknown;
    return Array.isArray(data) ? (data as SuiviLigne[]).slice(0, 200) : [];
  } catch {
    return [];
  }
}

function garder(lignes: SuiviLigne[]): void {
  try {
    window.localStorage.setItem(CLE, JSON.stringify(lignes.slice(0, 200)));
  } catch {
    /* un navigateur en navigation privée refuse parfois d'écrire : la page le supporte, les lignes
     * vivent alors le temps de l'onglet — et le bouton d'export les sauve avant qu'elles disparaissent */
  }
}

export function ajouterAuSuivi(ligne: Omit<SuiviLigne, "id">): SuiviLigne[] {
  const existantes = charger();
  const id = `${ligne.empreinte || "ligne"}-${Date.now().toString(36)}`;
  const suite = [{ ...ligne, id }, ...existantes].slice(0, 200);
  garder(suite);
  return suite;
}

export function Suivi({ lang, version, onDit }: { lang: Lang; version: number; onDit: (message: string) => void }) {
  const t = TXT[lang];
  const [lignes, setLignes] = useState<SuiviLigne[]>([]);
  const [tableau, setTableau] = useState<Tableau | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [confirmation, setConfirmation] = useState(false);

  useEffect(() => {
    setLignes(charger());
  }, [version]);

  const modifier = useCallback((id: string, changement: Partial<SuiviLigne>) => {
    setLignes((avant) => {
      const suite = avant.map((ligne) => (ligne.id === id ? { ...ligne, ...changement } : ligne));
      garder(suite);
      return suite;
    });
  }, []);

  const calculer = useCallback(async () => {
    setOccupe(true);
    try {
      const reponse = await fetch("/api/travail", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ etape: "suivi", lignes }),
      });
      const data = (await reponse.json()) as { ok?: boolean; suivi?: Tableau; error?: string };
      if (!reponse.ok || data.ok !== true) {
        onDit(`tableau() — ${data.error ?? `HTTP ${reponse.status}`}`);
        return;
      }
      setTableau(data.suivi ?? null);
      onDit(`tableau() — ${data.suivi?.total ?? 0} ligne(s), ${data.suivi?.relancesDues ?? 0} relance(s) due(s)`);
    } catch (error) {
      onDit(`tableau() — ${error instanceof Error ? error.message : "réseau"}`);
    } finally {
      setOccupe(false);
    }
  }, [lignes, onDit]);

  const exporter = useCallback(async () => {
    setOccupe(true);
    try {
      const reponse = await fetch("/api/travail", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ etape: "suivi", lignes, csv: true }),
      });
      const data = (await reponse.json()) as { ok?: boolean; csv?: string };
      if (!reponse.ok || !data.csv) {
        onDit("export — refusé");
        return;
      }
      const blob = new Blob([`\uFEFF${data.csv}`], { type: "text/csv;charset=utf-8" });
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(blob);
      lien.download = `suivi-candidatures-${new Date().toISOString().slice(0, 10)}.csv`;
      lien.click();
      URL.revokeObjectURL(lien.href);
      onDit(`versCsv() — ${lignes.length} ligne(s) exportée(s)`);
    } finally {
      setOccupe(false);
    }
  }, [lignes, onDit]);

  return (
    <section className="ztr-out ztr-suivi">
      <div className="ztr-suivi-head">
        <h2>{t.titre}</h2>
        <p className="ztr-note">{t.stockage}</p>
      </div>

      {lignes.length === 0 ? (
        <p className="ztr-note">{t.vide}</p>
      ) : (
        <div className="ztr-suivi-scroll">
          <table className="ztr-table ztr-suivi-table">
            <thead>
              <tr>
                <th>{t.poste}</th>
                <th>{t.entreprise}</th>
                <th>{t.statut}</th>
                <th>{t.date}</th>
                <th>{t.prochaine}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lignes.map((ligne) => {
                const calculee = tableau?.lignes.find((lue) => lue.id === ligne.id);
                return (
                  <tr key={ligne.id} className={calculee?.relance ? "is-bad" : undefined}>
                    <td className="ztr-cell-what">
                      <input
                        className="ztr-input ztr-cell-input"
                        value={ligne.poste}
                        onChange={(evenement) => modifier(ligne.id, { poste: evenement.target.value })}
                        aria-label={t.poste}
                      />
                    </td>
                    <td>
                      <input
                        className="ztr-input ztr-cell-input"
                        value={ligne.entreprise}
                        onChange={(evenement) => modifier(ligne.id, { entreprise: evenement.target.value })}
                        aria-label={t.entreprise}
                      />
                    </td>
                    <td>
                      <select
                        className="ztr-input ztr-cell-input"
                        value={ligne.statut}
                        onChange={(evenement) => modifier(ligne.id, { statut: evenement.target.value as SuiviLigne["statut"] })}
                        aria-label={t.statut}
                      >
                        {(Object.keys(t.statuts) as SuiviLigne["statut"][]).map((statut) => (
                          <option key={statut} value={statut}>
                            {t.statuts[statut]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        className="ztr-input ztr-cell-input"
                        type="date"
                        value={ligne.date ?? ""}
                        onChange={(evenement) => modifier(ligne.id, { date: evenement.target.value || null })}
                        aria-label={t.date}
                      />
                    </td>
                    <td className="ztr-cell-why">{calculee ? calculee.prochaine : "—"}</td>
                    <td>
                      <button
                        type="button"
                        className="ztr-go ztr-small"
                        onClick={() => {
                          setLignes((avant) => {
                            const suite = avant.filter((entree) => entree.id !== ligne.id);
                            garder(suite);
                            return suite;
                          });
                        }}
                      >
                        {t.supprimer}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="ztr-row">
        <button
          type="button"
          className="ztr-go ztr-small"
          onClick={() => {
            setLignes((avant) => {
              const suite = [
                {
                  id: `manuel-${Date.now().toString(36)}`,
                  poste: "",
                  entreprise: "",
                  url: "",
                  statut: "a_envoyer" as const,
                  date: null,
                  note: "",
                  empreinte: "",
                },
                ...avant,
              ].slice(0, 200);
              garder(suite);
              return suite;
            });
          }}
        >
          {t.ajouter}
        </button>
        <button type="button" className="ztr-go ztr-small" disabled={occupe || lignes.length === 0} onClick={() => void calculer()}>
          {t.calculer}
        </button>
        <button type="button" className="ztr-go ztr-small" disabled={occupe || lignes.length === 0} onClick={() => void exporter()}>
          {t.exporter}
        </button>
        <button
          type="button"
          className="ztr-go ztr-small ztr-danger"
          disabled={lignes.length === 0}
          onClick={() => {
            if (!confirmation) {
              setConfirmation(true);
              window.setTimeout(() => setConfirmation(false), 4_000);
              return;
            }
            setLignes([]);
            garder([]);
            setTableau(null);
            setConfirmation(false);
            onDit("localStorage vidé — les lignes ne sont plus nulle part");
          }}
        >
          {confirmation ? t.confirmer : t.vider}
        </button>
      </div>

      {tableau && (
        <>
          <div className="ztr-stats">
            <div>
              <b>{tableau.total}</b>
              <span>{t.total}</span>
            </div>
            <div>
              <b>{tableau.envoyees}</b>
              <span>{t.envoyees}</span>
            </div>
            <div>
              <b>{tableau.reponses}</b>
              <span>{t.reponses}</span>
            </div>
            <div>
              <b>{tableau.tauxReponse === null ? "—" : `${tableau.tauxReponse} %`}</b>
              <span>{t.taux}</span>
            </div>
            <div className={tableau.relancesDues > 0 ? "is-bad" : undefined}>
              <b>{tableau.relancesDues}</b>
              <span>{t.relances}</span>
            </div>
            <div className={tableau.sansDate > 0 ? "is-warn" : undefined}>
              <b>{tableau.sansDate}</b>
              <span>{t.sansDate}</span>
            </div>
          </div>
          <p className="ztr-note">{t.relanceRegle(tableau.delaiRelance)}</p>
          {tableau.tauxReponse === null && <p className="ztr-note">{t.pasDeTaux}</p>}
          {tableau.refus.length > 0 && (
            <ul className="ztr-refus">
              {tableau.refus.map((ligne) => (
                <li key={ligne}>{ligne}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
