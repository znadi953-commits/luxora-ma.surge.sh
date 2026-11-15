"use client";

import { useState } from "react";

import { CHAT_TOOLS, toolById, type ChatTool } from "./tools-catalog";

/* L'outil s'ouvre DANS le chat : sa vraie page, dans un cadre, avec ses boutons
   (plein écran = grand cadre, nouvel onglet, recharger). Les fichiers restent
   sur la machine du visiteur : ces outils libres tournent dans le navigateur,
   rien n'est téléversé chez Zin. Le cadre est sandboxé sans allow-same-origin
   vers NOTRE origine (l'outil garde la sienne) : il ne peut pas toucher à la
   session du chat. */
const TOOL_SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads";

export function ToolBlock({ id }: { id: string }) {
  const tool = toolById(id);
  const [tall, setTall] = useState(false);
  const [reload, setReload] = useState(0);
  if (!tool) return null;
  return (
    <div className="rt-site" data-tool={tool.id}>
      <div className="rt-site-bar">
        <b className="rt-site-title">
          {tool.icon} {tool.name}
        </b>
        <span className="rt-faint" style={{ fontSize: 12 }}>
          {tool.category} · {tool.license} · gratuit, sans compte
        </span>
        <span className="rt-site-spacer" />
        <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={() => setReload((n) => n + 1)} title="Recharger l'outil">
          ↻
        </button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => setTall((v) => !v)} aria-pressed={tall}>
          {tall ? "⤡ Réduire" : "⤢ Agrandir"}
        </button>
        <a className="rt-btn rt-btn--sm" href={tool.url} target="_blank" rel="noreferrer" title="Ouvrir l'outil dans un onglet">
          ↗ Nouvel onglet
        </a>
      </div>
      <div className="rt-site-stage" data-device="desktop">
        <iframe
          key={reload}
          title={tool.name}
          src={tool.url}
          sandbox={TOOL_SANDBOX}
          referrerPolicy="no-referrer"
          allow="microphone; camera; clipboard-write; fullscreen"
          style={{ height: tall ? 780 : 520 }}
        />
      </div>
      <p className="rt-faint" style={{ margin: "8px 2px 0", fontSize: 12.5, lineHeight: 1.5 }}>
        ✅ {tool.does}
        <br />
        ⚠️ {tool.cannot}
        <br />
        🔗 Outil libre (<a href={tool.repo} target="_blank" rel="noreferrer">code source</a>, repéré sur{" "}
        <a href="https://nosignups.net/" target="_blank" rel="noreferrer">nosignups.net</a>) — tes fichiers restent sur ton appareil.
      </p>
    </div>
  );
}

/** Le catalogue complet, ouvrable par le bouton 🧰 : un clic insère l'outil
 * dans la conversation, exactement comme une demande écrite. */
export function ToolsDialog({ onPick, onClose }: { onPick: (tool: ChatTool) => void; onClose: () => void }) {
  const categories = [...new Set(CHAT_TOOLS.map((tool) => tool.category))];
  return (
    <div className="rt-modal" role="dialog" aria-modal="true" aria-label="Outils libres intégrés" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="rt-modal-card" data-wide="true">
        <div className="rt-modal-head">
          <b>🧰 Outils libres — gratuits, sans compte</b>
          <button type="button" className="rt-btn rt-btn--ghost rt-btn--sm" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="rt-modal-body">
          <p className="rt-faint" style={{ marginTop: 0, fontSize: 13, lineHeight: 1.5 }}>
            Chaque outil s'ouvre <b>dans le chat</b> et travaille dans ton navigateur. Tu peux aussi simplement écrire ce que tu
            veux faire (« je veux monter une vidéo », « صاوب ليا … ») : le bon outil s'ouvre tout seul. Outils repérés sur{" "}
            <a href="https://nosignups.net/" target="_blank" rel="noreferrer">nosignups.net</a>, vérifiés un à un (page joignable +
            intégration autorisée).
          </p>
          {categories.map((category) => (
            <div key={category}>
              <h4 style={{ margin: "14px 0 8px" }}>{category}</h4>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 8 }}>
                {CHAT_TOOLS.filter((tool) => tool.category === category).map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    className="rt-btn"
                    style={{ justifyContent: "flex-start", textAlign: "left", height: "auto", padding: "10px 12px" }}
                    onClick={() => onPick(tool)}
                    title={tool.does}
                  >
                    <span>
                      {tool.icon} <b>{tool.name}</b>
                      <br />
                      <span className="rt-faint" style={{ fontSize: 12 }}>{tool.does}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
