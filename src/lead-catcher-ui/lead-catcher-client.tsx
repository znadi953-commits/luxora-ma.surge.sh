"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/i18n/lang";
import { LEAD_CATCHER_COPY } from "@/lead-catcher/copy";
import { buildLeadCatcherPrompt, DEFAULT_BUSINESS } from "@/lead-catcher/prompt";
import { PACKS, WORKFLOW_STEPS } from "@/lead-catcher/catalog";
import { AiTransparencyBar, WhatsAppHandoffButton } from "@/handoff/human-handoff";

type Msg = { role: "user" | "assistant"; content: string; action?: string; lead?: Record<string, string>; booking?: Record<string, string>; lang?: string };

function pillClass(action: string): string {
  const a = action.toUpperCase();
  if (a === "BOOK") return "lc-pill lc-pill--book";
  if (a === "ESCALADE") return "lc-pill lc-pill--escalade";
  if (a === "CLOSE") return "lc-pill lc-pill--close";
  return "lc-pill lc-pill--continue";
}

export function LeadCatcherClient({ lang }: { lang: Lang }) {
  const c = LEAD_CATCHER_COPY[lang];
  const rtl = lang === "ar";

  const [prompt, setPrompt] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [log, setLog] = useState<Msg[]>([]);
  const [inspect, setInspect] = useState<Msg | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPrompt(buildLeadCatcherPrompt(DEFAULT_BUSINESS));
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    if (log.length) setInspect(log[log.length - 1]);
  }, [log]);

  const copyPrompt = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // fallback: select
      const el = document.getElementById("lc-prompt-code");
      if (el) {
        const range = document.createRange();
        range.selectNodeContents(el);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    }
  }, [prompt]);

  const send = useCallback(async () => {
    const text = input.trim();
    if (!text || busy) return;
    const nextLog: Msg[] = [...log, { role: "user", content: text }];
    setLog(nextLog);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/lead-catcher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          history: nextLog.map((m) => ({ role: m.role, content: m.content })),
          business: DEFAULT_BUSINESS,
        }),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) throw new Error((data.error as string) || `HTTP ${res.status}`);
      const reply = typeof data.reply === "string" ? data.reply : "";
      const action = typeof data.action === "string" ? data.action : "CONTINUE";
      const lead = (data.lead ?? {}) as Record<string, string>;
      const booking = (data.booking ?? {}) as Record<string, string>;
      const outLang = typeof data.lang === "string" ? data.lang : "";
      setLog((prev) => [...prev, { role: "assistant", content: reply || "—", action, lead, booking, lang: outLang }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLog((prev) => [...prev, { role: "assistant", content: `Erreur : ${msg}`, action: "ESCALADE" }]);
    } finally {
      setBusy(false);
    }
  }, [input, busy, log]);

  const reset = useCallback(() => {
    setLog([]);
    setInspect(null);
    setInput("");
  }, []);

  return (
    <div dir={rtl ? "rtl" : "ltr"} lang={lang}>
      {/*packs*/}
      <section className="lc-section" id="prix">
        <h2 className="lc-h2">{c.packsTitle}</h2>
        <p className="lc-sub">{c.packsLead}</p>
        <div className="lc-packs">
          {PACKS.map((p) => (
            <div key={p.id} className={`lc-pack ${p.highlight ? "lc-pack--pop" : ""}`}>
              {p.highlight ? <span className="lc-pop">{c.popular}</span> : null}
              <h3>{p.name}</h3>
              <div className="lc-price">
                <b>{p.monthly} $</b>
                <span>{c.perMonth}</span>
              </div>
              <div className="lc-setup">{c.setupLabel} {p.setup} $ · {c.once}</div>
              <ul>
                <li><b>Canaux</b><span>{p.channels}</span></li>
                <li><b>Langues</b><span>{p.languages}</span></li>
                <li><b>Qualification</b><span>{p.features.qualification}</span></li>
                <li><b>Booking</b><span>{p.features.booking}</span></li>
                <li><b>Rappels</b><span>{p.features.reminders}</span></li>
                <li><b>Relances</b><span>{p.features.followups}</span></li>
                <li><b>CRM</b><span>{p.features.crm}</span></li>
                <li><b>Alertes</b><span>{p.features.alerts}</span></li>
                <li><b>Rapport</b><span>{p.features.report}</span></li>
                <li><b>Support</b><span>{p.features.support}</span></li>
                <li><b>Modifs</b><span>{p.features.edits}</span></li>
              </ul>
              <div className="lc-cta">
                <a href="#demo" className={`lc-btn ${p.highlight ? "lc-btn--lime" : "lc-btn--ghost"}`} style={{ width:"100%", justifyContent:"center" }}>
                  {c.choose} — {p.name}
                </a>
              </div>
            </div>
          ))}
        </div>
        <div className="lc-table-wrap" style={{ marginTop: 16 }}>
          <table className="lc-table" aria-label={c.compareTitle}>
            <thead>
              <tr>
                <th>{c.compareTitle}</th>
                <th>Starter</th>
                <th className="lc-col-pop">Business</th>
                <th>Premium</th>
              </tr>
            </thead>
            <tbody>
              {c.rows.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td>{r.starter}</td>
                  <td className="lc-col-pop">{r.business}</td>
                  <td>{r.premium}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lc-addons">
          <strong style={{ fontSize:13 }}>{c.addonsTitle} :</strong>
          {c.addons.map((a) => (
            <span key={a.name} className="lc-addon"><b>{a.price}</b> {a.name} <span style={{ color:"var(--lc-tx3)" }}>— {a.note}</span></span>
          ))}
        </div>
        <div className="lc-roi">
          <b>{c.roiTitle}</b>
          {c.roiLines.map((line) => <span key={line}>· {line}</span>)}
        </div>
        <p className="lc-muted" style={{ marginTop: 10 }}>
          {c.pilot} · {c.guarantee} · {c.anchoring}
        </p>
      </section>

      <hr className="lc-divider" />

      {/* prompt */}
      <section className="lc-section" id="prompt">
        <h2 className="lc-h2">{c.promptTitle}</h2>
        <p className="lc-sub">{c.promptLead}</p>
        <div className="lc-prompt-wrap">
          <div className="lc-prompt-head">
            <p><strong>{c.promptWhere}</strong> · {c.promptHow}</p>
            <button type="button" className="lc-btn lc-btn--lime lc-btn--small" onClick={copyPrompt}>
              {copied ? c.promptCopied : c.promptCopy}
            </button>
          </div>
          <div className="lc-code" id="lc-prompt-code">
            {prompt || "Chargement…"}
            <button type="button" className="lc-code-copy lc-btn lc-btn--ghost lc-btn--small" onClick={copyPrompt} aria-label={c.promptCopy}>
              {copied ? "✓" : "⎘"}
            </button>
          </div>
          <div className="lc-json">{c.jsonNote}</div>
          <p className="lc-muted">{c.promptFill}</p>
        </div>
      </section>

      <hr className="lc-divider" />

      {/* workflow */}
      <section className="lc-section" id="workflow">
        <h2 className="lc-h2">{c.workflowTitle}</h2>
        <p className="lc-sub">{c.workflowLead}</p>
        <div className="lc-workflow">
          {WORKFLOW_STEPS.map((s) => (
            <div key={s.n} className="lc-wf">
              <b>{s.n}</b>
              <div>
                <h4>{s.name}</h4>
                <p>{s.note}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="lc-code" style={{ marginTop: 14, maxHeight: 260 }}>
{`// n8n Parse JSON (Code node)
const raw = $input.first().json.output || $input.first().json.text;
const clean = raw.replace(/\`\`\`json|\`\`\`/g, "").trim();
let data;
try { data = JSON.parse(clean); }
catch (e) { data = { reply: 'Smeh lina, ghadi nrje3 lik daba.', action: 'ESCALADE', lead: {} }; }
return [{ json: data }];

// Switch on data.action → CONTINUE / BOOK / ESCALADE / CLOSE`}</div>
      </section>

      <hr className="lc-divider" />

      {/* messages */}
      <section className="lc-section" id="messages">
        <h2 className="lc-h2">{c.messagesTitle}</h2>
        <p className="lc-sub">{c.messagesLead}</p>
        <div className="lc-msgs">
          <div className="lc-msg">
            <h4>{c.waTitle}</h4>
            <pre>{c.wa}</pre>
          </div>
          <div className="lc-msg">
            <h4>{c.emailTitle}</h4>
            <pre>{c.emailBody}</pre>
          </div>
          <div className="lc-msg">
            <h4>{c.followTitle}</h4>
            {c.follows.map((f) => <pre key={f} style={{ marginBottom: 8 }}>{f}</pre>)}
          </div>
        </div>
      </section>

      <hr className="lc-divider" />

      {/* install */}
      <section className="lc-section" id="install">
        <h2 className="lc-h2">{c.installTitle}</h2>
        <p className="lc-sub">{c.installLead}</p>
        <div className="lc-install">
          <div className="lc-install-steps">
            {c.installSteps.map((step, i) => (
              <div key={step.title} className="lc-is">
                <b>{i + 1}</b>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4>{step.title}</h4>
                  <p>{step.text}</p>
                  {step.code ? <code>{step.code}</code> : null}
                </div>
              </div>
            ))}
            <div className="lc-needs" style={{ marginTop: 4 }}>
              <h4>{c.securityTitle}</h4>
              <ul>
                {c.security.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>
          </div>
          <div className="lc-needs">
            <h4>{c.needsTitle}</h4>
            <ul>
              {c.needs.map((line) => <li key={line}>{line}</li>)}
            </ul>
            <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.06)", fontSize:12.5, color:"var(--lc-tx2)" }}>
              Hetzner ~5 €/mois · n8n Cloud possible · Clé Claude jamais dans le JS.
            </div>
          </div>
        </div>
      </section>

      <hr className="lc-divider" />

      {/* demo live */}
      <section className="lc-section" id="demo">
        <h2 className="lc-h2">{c.demoTitle}</h2>
        <p className="lc-sub">{c.demoLead}</p>
        <div className="lc-demo">
          <div className="lc-chat">
            <div className="lc-chat-head">
              <h4>💬 Lead Catcher — live demo</h4>
              <button type="button" className="lc-btn lc-btn--ghost lc-btn--small" onClick={reset}>{c.demoReset}</button>
            </div>
            <AiTransparencyBar
              channel="lead-catcher"
              contextLabel="Lead Catcher · Qualification"
              turns={log.map((m) => ({ role: m.role, content: m.content }))}
              metadata={{
                Action: inspect?.action,
                Score: inspect?.lead?.score ? (c.demoScore[inspect.lead.score] ?? inspect.lead.score) : undefined,
                Service: inspect?.lead?.service,
                Urgence: inspect?.lead?.urgency,
                Budget: inspect?.lead?.budget,
                Booking: inspect?.booking?.date ? `${inspect.booking.date} ${inspect.booking.time ?? ""}`.trim() : undefined,
              }}
              urgent={inspect?.action?.toUpperCase() === "ESCALADE"}
              theme="dark"
              lang={lang}
              compact
            />
            <div className="lc-chat-log" ref={logRef}>
              {log.length === 0 ? <p className="lc-muted" style={{ textAlign:"center", padding: 20 }}>{c.demoEmpty}</p> : log.map((m, i) => (
                <div key={i} className={`lc-bubble ${m.role === "user" ? "lc-bubble--user" : "lc-bubble--bot"}`}>
                  {m.content}
                  {m.role === "assistant" && m.action ? <small><span className={pillClass(m.action)}>{(c.demoAction[m.action] ?? m.action)}</span> · {(m.lead?.score ? (c.demoScore[m.lead.score] ?? m.lead.score) : "")}{m.booking?.date ? ` · ${m.booking.date} ${m.booking.time ?? ""}` : ""}</small> : null}
                </div>
              ))}
              {busy ? <div className="lc-bubble lc-bubble--bot" style={{ opacity:0.7 }}>…</div> : null}
            </div>
            <div className="lc-chat-input">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                placeholder={c.demoPlaceholder}
                disabled={busy}
                aria-label={c.demoPlaceholder}
              />
              <button type="button" className="lc-btn lc-btn--lime" onClick={send} disabled={busy || !input.trim()}>{c.demoSend}</button>
            </div>
            <p className="lc-muted" style={{ margin:0 }}>{c.demoHint}</p>
            {inspect?.action?.toUpperCase() === "ESCALADE" && (
              <WhatsAppHandoffButton
                channel="lead-catcher"
                contextLabel="Lead Catcher · Escalade Humaine"
                turns={log.map((m) => ({ role: m.role, content: m.content }))}
                metadata={{
                  Action: "ESCALADE",
                  Score: inspect.lead?.score ? (c.demoScore[inspect.lead.score] ?? inspect.lead.score) : undefined,
                  Service: inspect.lead?.service,
                  Urgence: inspect.lead?.urgency,
                  Budget: inspect.lead?.budget,
                }}
                urgent
                theme="dark"
                lang={lang}
                variant="banner"
              />
            )}
          </div>

          <div className="lc-inspect">
            <h4>JSON → inspect</h4>
            {inspect && inspect.role === "assistant" ? (
              <>
                <div className="lc-kv"><b>reply</b><span>{inspect.content.slice(0, 600)}</span></div>
                <div className="lc-kv"><b>lang</b><span>{inspect.lang ?? "—"}</span></div>
                <div className="lc-kv"><b>action</b><span className={pillClass(inspect.action ?? "CONTINUE")}>{inspect.action ?? "—"}</span></div>
                <div className="lc-kv"><b>score</b><span>{inspect.lead?.score ? (c.demoScore[inspect.lead.score] ?? inspect.lead.score) : "—"}</span></div>
                <div className="lc-kv"><b>service</b><span>{inspect.lead?.service || "—"}</span></div>
                <div className="lc-kv"><b>urgence</b><span>{inspect.lead?.urgency || "—"}</span></div>
                <div className="lc-kv"><b>budget</b><span>{inspect.lead?.budget || "—"}</span></div>
                <div className="lc-kv"><b>booking</b><span>{inspect.booking?.date ? `${inspect.booking.date} ${inspect.booking.time ?? ""}` : "—"}</span></div>
              </>
            ) : (
              <p className="lc-muted">Envoie un message pour voir le JSON découpé ici (reply, lead, action, booking).</p>
            )}
            <div style={{ marginTop: 12, padding:10, borderRadius:10, background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.06)", fontSize:12.5 }}>
              {rtl ? "النموذج الحقيقي هو نفسه الموجه أعلاه — عبر /api/lead-catcher. لا رقم مختلق ولا سعر مُخمَّن." : "Le modèle réel tourne avec le prompt ci-dessus — via /api/lead-catcher. Aucun numéro inventé, aucun prix deviné."}
            </div>
          </div>
        </div>
      </section>

      <hr className="lc-divider" />

      {/* faq */}
      <section className="lc-section" id="faq">
        <h2 className="lc-h2">{c.faqTitle}</h2>
        <div className="lc-faq">
          {c.faq.map((item) => (
            <div key={item.q} className="lc-qa">
              <h4>{item.q}</h4>
              <p>{item.a}</p>
            </div>
          ))}
        </div>
        <div className="lc-close">
          <h3>{c.closeTitle}</h3>
          <p>{c.closeLead}</p>
          <a href="#prix" className="lc-btn lc-btn--lime">{c.closeCta} →</a>
        </div>
      </section>
    </div>
  );
}
