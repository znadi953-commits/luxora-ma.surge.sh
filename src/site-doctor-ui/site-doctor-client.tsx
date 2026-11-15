"use client";

import { useCallback, useState } from "react";
import type { Lang } from "@/i18n/lang";
import { SITE_DOCTOR_COPY } from "@/site-doctor/copy";
import { ANALYST_SYSTEM_PROMPT, buildSiteDoctorPrompt, DEFAULT_FINDINGS_EXAMPLE } from "@/site-doctor/prompt";
import { ARCH_STEPS, GUARD_RAILS, PACKS, TOOL_LINEAGE } from "@/site-doctor/catalog";

type AuditRes = {
  audit?: {
    url: string;
    finalUrl: string;
    score: number;
    grade: string;
    findings: { id: string; severity: string; title: string; evidence: string; fix: string; verified: boolean }[];
    passed: { id: string; label: string }[];
    probes: { path: string; status: number; verdict: string }[];
    tls?: { days: number; protocol: string; issuer: string } | null;
    ms: number;
    counts: Record<string, number>;
  };
  summary?: { text: string; model: string } | null;
  markdown?: string;
  text?: string;
  error?: string;
};

export function SiteDoctorClient({ lang }: { lang: Lang }) {
  const c = SITE_DOCTOR_COPY[lang];
  const rtl = lang === "ar";

  const [prompt, setPrompt] = useState(() =>
    buildSiteDoctorPrompt({ url: "https://monsite.ma", lang: (lang as never) ?? "fr", ownerVerified: false }, DEFAULT_FINDINGS_EXAMPLE)
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedHook, setCopiedHook] = useState(false);

  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<AuditRes | null>(null);
  const [err, setErr] = useState("");

  const copy = useCallback(async (text: string, set: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      set(true);
      setTimeout(() => set(false), 1800);
    } catch {}
  }, []);

  const audit = useCallback(async () => {
    const target = url.trim();
    if (!target || busy) return;
    setBusy(true);
    setErr("");
    setRes(null);
    try {
      const r = await fetch("/api/site-doctor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target, lang, withAi: true }),
      });
      const data = (await r.json()) as AuditRes & { error?: string };
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      setRes(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [url, busy, lang]);

  const gradeCls = (g: string) => {
    const up = g?.toUpperCase() ?? "";
    if (up.startsWith("A")) return "sd-grade-a";
    if (up.startsWith("B")) return "sd-grade-b";
    if (up.startsWith("C")) return "sd-grade-c";
    if (up.startsWith("D")) return "sd-grade-d";
    return "sd-grade-f";
  };

  return (
    <div dir={rtl ? "rtl" : "ltr"} lang={lang}>
      {/* packs */}
      <section className="sd-section" id="prix">
        <h2 className="sd-h2">{c.packsTitle}</h2>
        <p className="sd-sub">{c.packsLead}</p>
        <div className="sd-packs">
          {PACKS.map((p) => (
            <div key={p.id} className={`sd-pack ${p.highlight ? "sd-pack--pop" : ""}`}>
              {p.highlight ? <span style={{ position:"absolute", top:12, right:12, padding:"6px 10px", borderRadius:999, background:"var(--sd-blue)", color:"#0a1220", fontSize:11, fontWeight:800, letterSpacing:"0.04em", textTransform:"uppercase" }}>Le plus choisi</span> : null}
              <h3 style={{ position:"relative" }}>{p.name}</h3>
              <div className="sd-price">
                {p.setup} {p.monthly !== "—" ? <small> + {p.monthly}</small> : null}
              </div>
              <p className="sd-muted">{p.note ?? ""}</p>
              <ul>
                <li><b>Audit + rapport</b><span>{p.audit ? "Oui" : "Non"}</span></li>
                <li><b>Fixes (config)</b><span>{p.fixes ? "Oui" : "Non"}</span></li>
                <li><b>Monitoring</b><span>{p.monitoring}</span></li>
                <li><b>Support</b><span>{p.support}</span></li>
              </ul>
              <div className="sd-cta">
                <a href="#demo" className={`sd-btn ${p.highlight ? "sd-btn--blue" : "sd-btn--ghost"}`} style={{ width:"100%", justifyContent:"center" }}>
                  {p.id === "scan" ? c.ctaScan : p.id === "protection" ? c.ctaProtect : c.ctaPremium}
                </a>
              </div>
            </div>
          ))}
        </div>
        <p className="sd-muted" style={{ marginTop:10 }}>{c.packsNote}</p>

        <div className="sd-hook">
          <strong>{c.hookTitle} :</strong>
          <code>{c.hook}</code>
          <button type="button" className="sd-btn sd-btn--ghost sd-btn--small" onClick={() => copy(c.hook, setCopiedHook)}>
            {copiedHook ? "✓" : c.hookAction}
          </button>
        </div>
        <p className="sd-muted" style={{ marginTop:8 }}>
          {c.targetTitle} : {c.targets.join(" · ")}
        </p>
      </section>

      <hr className="sd-divider" />

      {/* architecture */}
      <section className="sd-section" id="arch">
        <h2 className="sd-h2">{c.archTitle}</h2>
        <p className="sd-sub">{c.archLead}</p>
        <div className="sd-arch">
          {ARCH_STEPS.map((s) => (
            <div key={s.n} className="sd-step">
              <b>{s.n}</b>
              <h4>{s.name}</h4>
              <p>{s.note}</p>
            </div>
          ))}
        </div>
        <div className="sd-table-wrap" style={{ marginTop:14 }}>
          <table className="sd-table">
            <thead>
              <tr><th>{c.toolsTitle}</th><th>Tourne ici</th><th>Référence PDF</th><th>Note</th></tr>
            </thead>
            <tbody>
              {TOOL_LINEAGE.map((r) => (
                <tr key={r.ours + r.ref}>
                  <td>{r.ours}</td>
                  <td>{r.ref}</td>
                  <td>{r.note}</td>
                  <td>—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <hr className="sd-divider" />

      {/* garde-fous */}
      <section className="sd-section" id="garde">
        <h2 className="sd-h2">{c.guardTitle}</h2>
        <p className="sd-sub">{c.guardLead}</p>
        <div className="sd-guards">
          {GUARD_RAILS.map((g) => (
            <div key={g.title} className="sd-guard">
              <h4>{g.title}</h4>
              <p>{g.rule}</p>
              <p>{g.why}</p>
            </div>
          ))}
        </div>
      </section>

      <hr className="sd-divider" />

      {/* prompt */}
      <section className="sd-section" id="prompt">
        <h2 className="sd-h2">{c.promptTitle}</h2>
        <p className="sd-sub">{c.promptLead}</p>
        <p className="sd-muted">{c.promptWhere}</p>
        <div style={{ position:"relative", marginTop:12 }}>
          <div className="sd-code" id="sd-prompt">
            {ANALYST_SYSTEM_PROMPT}
            {"\n\n"}
            {prompt}
          </div>
          <button
            type="button"
            className="sd-code-copy sd-btn sd-btn--ghost sd-btn--small"
            onClick={() => copy((ANALYST_SYSTEM_PROMPT + "\n\n" + prompt), setCopiedPrompt)}
          >
            {copiedPrompt ? c.promptCopied : c.promptCopy}
          </button>
        </div>
        <div style={{ display:"flex", gap:8, marginTop:8 }}>
          <button type="button" className="sd-btn sd-btn--ghost sd-btn--small" onClick={() => setPrompt(buildSiteDoctorPrompt({ url: url || "https://monsite.ma", lang: (lang as never) ?? "fr", ownerVerified: false }, DEFAULT_FINDINGS_EXAMPLE))}>
            Exemple passif
          </button>
          <button type="button" className="sd-btn sd-btn--ghost sd-btn--small" onClick={() => setPrompt(buildSiteDoctorPrompt({ url: url || "https://monsite.ma", lang: (lang as never) ?? "fr", ownerVerified: true }, DEFAULT_FINDINGS_EXAMPLE))}>
            Exemple vérifié (owner)
          </button>
        </div>
      </section>

      <hr className="sd-divider" />

      {/* demo */}
      <section className="sd-section" id="demo">
        <h2 className="sd-h2">{c.demoTitle}</h2>
        <p className="sd-sub">{c.demoLead}</p>

        <div className="sd-demo">
          <div className="sd-audit-box">
            <div className="sd-input">
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={c.demoPlaceholder}
                aria-label={c.demoPlaceholder}
                onKeyDown={(e) => { if (e.key === "Enter") audit(); }}
              />
              <button type="button" className="sd-btn sd-btn--blue" onClick={audit} disabled={busy || !url.trim()}>
                {busy ? "…" : c.demoSend}
              </button>
            </div>
            <p className="sd-muted">{c.demoHint}</p>
            <p className="sd-muted" style={{ fontSize:11 }}>{c.demoLegal}</p>

            {err ? <div style={{ padding:10, borderRadius:10, background:"rgba(239,68,68,0.08)", border:"1px solid rgba(239,68,68,0.18)", fontSize:13, color:"#fca5a5" }}>{err}</div> : null}

            {!res && !err ? <p className="sd-muted" style={{ textAlign:"center", padding:20 }}>{c.demoEmpty}</p> : null}

            {res?.audit ? (
              <>
                <div className="sd-score">
                  <b className={gradeCls(res.audit.grade)}>{res.audit.grade}</b>
                  <div>
                    <div style={{ fontWeight:800 }}>{res.audit.score}/100 · {res.audit.finalUrl}</div>
                    <div className="sd-muted">{res.audit.ms}ms · TLS: {res.audit.tls ? `${res.audit.tls.protocol}, ${res.audit.tls.days}j restants` : "non-HTTPS ou non-mesuré"}</div>
                    <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginTop:6 }}>
                      {Object.entries(res.audit.counts).map(([k,v]) => v ? <span key={k} className="sd-badge">{k}: {v}</span> : null)}
                    </div>
                  </div>
                </div>

                {res.summary?.text ? <div className="sd-advice"><strong>IA : </strong>{res.summary.text}</div> : null}

                <div className="sd-findings">
                  {res.audit.findings.map((f) => (
                    <div key={f.id} className="sd-finding" style={{ borderLeftColor: f.severity==="critical"?"#ef4444": f.severity==="high"?"#f97316": f.severity==="medium"?"#eab308": f.severity==="low"?"#22c55e":"rgba(255,255,255,0.10)" }}>
                      <h5>
                        {f.title}
                        <span className={`sd-sev-${f.severity}`}>{f.severity}</span>
                      </h5>
                      <p>{f.evidence}</p>
                      <code>Fix: {f.fix}</code>
                      <p className="sd-muted" style={{ marginTop:6, fontSize:11 }}>id: {f.id} · vérifié: {f.verified ? "oui" : "avis"}</p>
                    </div>
                  ))}
                  {res.audit.findings.length===0 ? <p className="sd-muted" style={{ textAlign:"center", padding:12 }}>Aucun finding — headers clean. Vérifiez les sections passées ci-dessous.</p> : null}
                </div>

                <details style={{ background:"var(--sd-panel2)", border:"1px solid var(--sd-line)", borderRadius:12, padding:10 }}>
                  <summary style={{ cursor:"pointer", fontSize:13 }}>Passés ({res.audit.passed.length}) · Probes exposés</summary>
                  <div style={{ marginTop:8, fontSize:12.5, color:"var(--sd-tx2)" }}>
                    <div><strong>Passés:</strong> {res.audit.passed.map(p=>p.id).join(", ") || "—"}</div>
                    <div><strong>Probes:</strong> {res.audit.probes.map(p=>`${p.path} ${p.status} ${p.verdict}`).join(" · ") || "—"}</div>
                  </div>
                </details>
              </>
            ) : null}
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            <div style={{ padding:16, borderRadius:16, background:"var(--sd-panel)", border:"1px solid var(--sd-line)" }}>
              <h4 style={{ margin:"0 0 8px", fontSize:14 }}>{c.deliverTitle}</h4>
              <ul style={{ listStyle:"none", margin:0, padding:0, display:"flex", flexDirection:"column", gap:8 }}>
                {c.deliver.map((line) => <li key={line} style={{ display:"flex", gap:8, fontSize:13.5, color:"var(--sd-tx2)" }}><span style={{ color:"var(--sd-blue)" }}>✓</span>{line}</li>)}
              </ul>
              <h4 style={{ margin:"14px 0 8px", fontSize:13, letterSpacing:"0.04em", textTransform:"uppercase", color:"var(--sd-tx3)" }}>{c.monitorTitle}</h4>
              <p className="sd-muted">Certificat, CVE plugin, blacklist — re-scan hebdo/mensuel + alerte.</p>
            </div>

            <div style={{ padding:12, borderRadius:12, background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.06)", fontSize:12.5, color:"var(--sd-tx2)" }}>
              {lang==="ar" ? "الفحص هنا سلبي فقط — بلا فحص منافذ ولا تخمين كلمات سر. كل نتيجة بدليلها، وليس اختبار اختراق." : lang==="en" ? "This audit is passive only — no port scan, no brute force. Every finding has evidence. Not a pentest." : "Cet audit est passif uniquement — aucun port scan ni brute force. Chaque finding a sa preuve. Ce n'est pas un pentest."}
            </div>
          </div>
        </div>
      </section>

      <hr className="sd-divider" />

      {/* FAQ */}
      <section className="sd-section" id="faq">
        <h2 className="sd-h2">{c.faqTitle}</h2>
        <div className="sd-faq">
          {c.faq.map((item) => (
            <div key={item.q} className="sd-qa">
              <h4>{item.q}</h4>
              <p>{item.a}</p>
            </div>
          ))}
        </div>
        <div className="sd-close">
          <h3>{c.closeTitle}</h3>
          <p>{c.closeLead}</p>
          <a href="#demo" className="sd-btn sd-btn--blue">{c.closeCta} →</a>
        </div>
      </section>
    </div>
  );
}
