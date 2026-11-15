import type { AtelierRun } from "@/atelier/types";

/* Le tableau — le résultat d'une course, dessiné.

Décision de départ : **aucune donnée inventée**. Chaque carte ci-dessous lit un champ qui existe déjà
dans `AtelierRun` (note de l'idée, sources triées, missions, étapes, audits, reçu, piste). Une carte
qui n'a rien à montrer se montre vide en le disant — c'est ce qui distingue un tableau d'une affiche.

Le rendu est un composant **sans état et sans hook** : il peut être rendu par le serveur (page de
démonstration) comme par le client (après un appel à /api/atelier), avec les mêmes chiffres.
*/

type Props = {
  run: AtelierRun;
  /** "plan" | "execute" — ce qui a été facturé dépend de ce mode, et le tableau le dit */
  mode: string;
};

const STAGE_TITLE: Record<string, string> = {
  recherche: "Recherche",
  tri: "Tri",
  choix: "Choix",
  missions: "Missions",
  production: "Production",
  audit: "Audit",
  paquet: "Paquet",
};

const STATE_TEXT: Record<string, string> = {
  planifiee: "planifiée",
  faite: "livrée",
  ratee: "ratée",
  passe: "remise",
  attente: "en attente",
  encours: "en cours",
  fait: "fait",
  rate: "raté",
  saute: "sauté",
};

function stateTone(state: string): string {
  if (["faite", "fait"].includes(state)) return "good";
  if (["ratee", "rate"].includes(state)) return "bad";
  if (["planifiee", "encours", "attente"].includes(state)) return "wait";
  return "mute";
}

/** the ring: a score over 100, drawn as an arc. No animation, no library. */
function Ring({ value, label }: { value: number; label: string }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(100, value)) / 100;
  return (
    <div className="ztd-ring">
      <svg viewBox="0 0 128 128" role="img" aria-label={`${label} : ${value} sur 100`}>
        <circle cx="64" cy="64" r={radius} className="ztd-ring-track" />
        <circle
          cx="64"
          cy="64"
          r={radius}
          className="ztd-ring-value"
          strokeDasharray={`${circumference * filled} ${circumference}`}
          transform="rotate(-90 64 64)"
        />
      </svg>
      <span className="ztd-ring-num">{Math.round(value)}</span>
      <span className="ztd-ring-label">{label}</span>
    </div>
  );
}

function Bar({ value, max = 100, tone = "cyan" }: { value: number; max?: number; tone?: string }) {
  const width = Math.max(2, Math.min(100, (value / (max || 1)) * 100));
  return (
    <span className={`ztd-bar ztd-bar-${tone}`}>
      <span style={{ width: `${width}%` }} />
    </span>
  );
}

export function AtelierBoard({ run, mode }: Props) {
  const top = run.picked?.score ?? run.scored[0]?.score ?? 0;
  const missions = run.missions;
  const toolMissions = missions.filter((mission) => mission.mode === "tool");
  const seconds = missions.reduce((total, mission) => total + mission.needs, 0);
  const features = [...new Set(missions.flatMap((mission) => mission.costs))];
  const stages = run.stages;
  const done = stages.filter((stage) => stage.state === "fait").length;
  const fingerprints = (run.trail ?? "")
    .split("\n")
    .map((line) => line.match(/^\| (\S+) \|.*`([0-9a-f]{12})`/))
    .filter(Boolean)
    .map((match) => ({ id: match![1], hash: match![2] }));
  const version = (run.trail ?? "").split("\n").find((line) => line.includes("Course exécutée")) ?? "";

  return (
    <div className="ztd-root" data-mode={mode}>
      <div className="ztd-glow" aria-hidden="true" />

      <header className="ztd-head">
        <div>
          <p className="ztd-eyebrow">Tableau de course · {mode === "execute" ? "exécution" : "plan"}</p>
          <h2 className="ztd-title">{run.brief.topic}</h2>
          <p className="ztd-sub">
            {run.brief.kinds.join(" · ")} · {run.brief.minutes} min acceptées · course {run.id}
          </p>
        </div>
        <div className="ztd-badge">
          <b>{done}</b>
          <span>étapes sur {stages.length}</span>
        </div>
      </header>

      <div className="ztd-grid">
        {/* 1 · la note — l'anneau */}
        <section className="ztd-card ztd-span2">
          <h3 className="ztd-card-title">Note de l'idée</h3>
          <div className="ztd-duo">
            <Ring value={top} label={run.picked ? "sur 100" : "meilleure source"} />
            <div>
              <p className="ztd-big">{run.picked?.title ?? "aucune idée retenue"}</p>
              <p className="ztd-note">{run.picked?.angle ?? "La recherche n'a rien rendu : rien n'a été noté, donc rien n'a été produit."}</p>
              <ul className="ztd-bars">
                {run.scored.slice(0, 3).map((entry) => (
                  <li key={entry.source.url}>
                    <span className="ztd-bar-label">{entry.source.engine} · {entry.score}</span>
                    <Bar value={entry.score} tone={entry.score > 60 ? "lime" : "cyan"} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 2 · les étapes — la série de points */}
        <section className="ztd-card">
          <h3 className="ztd-card-title">Les sept étapes</h3>
          <ul className="ztd-steps">
            {stages.map((stage) => (
              <li key={stage.id} data-state={stage.state}>
                <i className={stateTone(stage.state)}>{stage.state === "fait" ? "✓" : stage.state === "rate" ? "✕" : "•"}</i>
                <span>{STAGE_TITLE[stage.id] ?? stage.id}</span>
                <em>{stage.ms ? `${stage.ms} ms` : STATE_TEXT[stage.state] ?? stage.state}</em>
              </li>
            ))}
          </ul>
        </section>

        {/* 3 · les missions */}
        <section className="ztd-card ztd-span2">
          <h3 className="ztd-card-title">Missions · {missions.length}</h3>
          <ul className="ztd-missions">
            {missions.map((mission) => (
              <li key={mission.id}>
                <span className="ztd-mission-id">{mission.id}</span>
                <code className="ztd-tool">{mission.tool || "brief remis à l'agent"}</code>
                <span className="ztd-needs">{mission.needs} s</span>
                <span className={`ztd-pill ztd-${stateTone(mission.state)}`}>{STATE_TEXT[mission.state] ?? mission.state}</span>
              </li>
            ))}
          </ul>
          {!missions.length && <p className="ztd-note">Aucune mission : la recherche doit rendre une source avant qu'on produise quoi que ce soit.</p>}
        </section>

        {/* 4 · le reçu */}
        <section className="ztd-card">
          <h3 className="ztd-card-title">Le reçu</h3>
          <p className="ztd-huge">{seconds}<small> s</small></p>
          <p className="ztd-note">annoncées au total, sur {toolMissions.length} mission(s) d'outil</p>
          <div className="ztd-split">
            <div>
              <b>{features.length || 0}</b>
              <span>type(s) facturé(s)</span>
            </div>
            <div>
              <b>{mode === "execute" ? "—" : "0"}</b>
              <span>{mode === "execute" ? "débit à la fin" : "rien n'a été facturé"}</span>
            </div>
          </div>
          {features.length > 0 && (
            <ul className="ztd-chips">
              {features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          )}
        </section>

        {/* 5 · la piste */}
        <section className="ztd-card">
          <h3 className="ztd-card-title">La piste</h3>
          {fingerprints.length ? (
            <ul className="ztd-finger">
              {fingerprints.slice(0, 4).map((entry) => (
                <li key={entry.id}>
                  <span>{entry.id}</span>
                  <code>{entry.hash}</code>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ztd-note">Aucune empreinte : rien n'a été produit dans cette course.</p>
          )}
          <p className="ztd-foot-note">{version || "hors d'un déploiement : aucune version attachée"}</p>
        </section>

        {/* 6 · les sources */}
        <section className="ztd-card ztd-span2">
          <h3 className="ztd-card-title">Sources retenues · {run.scored.length}</h3>
          <ul className="ztd-sources">
            {run.scored.slice(0, 5).map((entry) => (
              <li key={entry.source.url}>
                <a href={entry.source.url} rel="noopener noreferrer nofollow" target="_blank">
                  {entry.source.title}
                </a>
                <span className="ztd-why">
                  terme {entry.why.term} · profondeur {entry.why.depth} · moteur {entry.why.engine} · fraîcheur {entry.why.recency}
                </span>
                <b>{entry.score}</b>
              </li>
            ))}
            {!run.scored.length && <li className="ztd-empty">La recherche n'a rendu aucune source exploitable.</li>}
          </ul>
        </section>

        {/* 7 · les erreurs, nommées */}
        <section className="ztd-card">
          <h3 className="ztd-card-title">Les échecs, nommés</h3>
          {run.errors.length ? (
            <ul className="ztd-errors">
              {run.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          ) : (
            <p className="ztd-ok">Aucun. Le tableau ne remplit pas cette carte pour faire joli.</p>
          )}
          {run.audits.length > 0 && (
            <ul className="ztd-audits">
              {run.audits.slice(0, 4).map((audit) => (
                <li key={`${audit.target}-${audit.kind}`}>
                  <span>{audit.target}</span>
                  <em>{audit.kind === "none" ? "non contrôlé" : audit.tool}</em>
                  <i className={audit.ok ? "good" : "bad"}>{audit.kind === "none" ? "—" : audit.ok ? "vert" : "rouge"}</i>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="ztd-quote">
        « Une course qui affiche un chiffre doit pouvoir dire d'où il vient : la note vient du tri, les
        secondes viennent des outils, et le débit vient de la facture — jamais d'une mise en page. »
      </p>
    </div>
  );
}
