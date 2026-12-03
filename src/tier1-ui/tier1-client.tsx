"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AppNav } from "@/app-shell/app-nav";
import { SiteFooter } from "@/app-shell/site-footer";
import { useLang } from "@/i18n/lang";
import { SAMPLE_QUERIES, TIER1_TENANTS } from "@/tier1/presets";
import type { LuxoraPlanTier } from "@/finops/budget-guard";
import "./tier1.css";

interface SimResult {
  ok: boolean;
  tenant: { id: string; name: string; escalationContact: string };
  sop: {
    action: "ANSWER_FROM_CATALOG" | "CITE_REFUSAL" | "ESCALATE_TO_HUMAN";
    matchedOffer?: { name: string; priceMad: number; deliveryDays: number; includes: string[] };
    matchedRefusal?: string;
    escalationReason?: string;
    contact?: string;
  };
  finops: {
    tier: LuxoraPlanTier;
    limits: { planPriceMad: number; monthlyComputeCapMad: number; perRunCapMad: number; maxToolCallsPerRun: number };
    runCostMad: number;
    spentThisMonthMad: number;
    toolCalls: number;
    verdict: { allowed: boolean; remainingMonthlyMad: number; reason?: string };
  };
  acp: {
    workflowsAvailable: string[];
    selectedWorkflow: string;
    withHitl: boolean;
    result: { ok: boolean; endpointPath?: string; signaturePreview?: string; error?: string };
  };
  telegramHitl: {
    approvalId: string;
    previewText: string;
    callbackTokenPreview: string;
    constantTimeVerified: boolean;
  };
  receipt: {
    receiptId: string;
    payloadSha256: string;
    hmacSignature: string;
    costMad: number;
    signatureVerified: boolean;
  };
  rag768: {
    dimensions: number;
    provider: string;
    rankedOffers: { id: string; name: string; priceMad: number; similarity: number }[];
  };
}

export function Tier1Client() {
  const [lang] = useLang();
  const [tenantId, setTenantId] = useState("casa_dental");
  const [message, setMessage] = useState(SAMPLE_QUERIES[0].query);
  const [tier, setTier] = useState<LuxoraPlanTier>("atelier");
  const [spentMad, setSpentMad] = useState(12.4);
  const [toolCalls, setToolCalls] = useState(3);
  const [workflowSlug, setWorkflowSlug] = useState("receptionniste-whatsapp");
  const [withHitl, setWithHitl] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SimResult | null>(null);

  async function runSimulation(overrides?: Partial<{ tenantId: string; message: string; tier: LuxoraPlanTier; workflowSlug: string; withHitl: boolean }>) {
    setLoading(true);
    try {
      const payload = {
        tenantId: overrides?.tenantId ?? tenantId,
        message: overrides?.message ?? message,
        tier: overrides?.tier ?? tier,
        spentThisMonthMad: spentMad,
        toolCalls,
        workflowSlug: overrides?.workflowSlug ?? workflowSlug,
        withHitl: overrides?.withHitl ?? withHitl,
      };
      const res = await fetch("/api/tier1/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as SimResult;
      if (json.ok) setResult(json);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAr = lang === "ar";
  const isEn = lang === "en";

  return (
    <>
      <AppNav current="tier1" />
      <main className="zt1-page" dir={isAr ? "rtl" : "ltr"}>
        <header className="zt1-head">
          <p className="zt1-kicker">
            {isAr ? "حوكمة Tier 1 · معمارية Deloitte 2026" : isEn ? "Tier 1 Governance · Deloitte 2026 Architecture" : "Gouvernance Tier 1 · Architecture Deloitte 2026"}
          </p>
          <h1>
            {isAr ? (
              <>مختبر الحوكمة الوكيلة <span>متعدد العملاء</span></>
            ) : isEn ? (
              <>Multi-Tenant <span>Silicon Workforce</span> Console</>
            ) : (
              <>Console <span>Tier 1 & FinOps</span> Multi-Clients</>
            )}
          </h1>
          <p className="zt1-lead">
            {isAr
              ? "اختبر مباشرة المحركات الخمسة المدمجة في Luxora Studio: قوائم أسعار SOP بالدارجة والعربية والفرنسية، سقوف FinOps بالدرهم (99/199/299 MAD)، موافقة تلغرام الموقعة بـ HMAC، جسر ACP نحو n8n، وإيصالات التنفيذ المشفّرة SHA-256."
              : isEn
              ? "Test Luxora Studio’s five production governance engines live: Darija/AR/FR multi-tenant SOP price & refusal guardrails, 99/199/299 MAD FinOps budget caps, constant-time HMAC Telegram HITL callbacks, signed ACP/n8n dispatch, and SHA-256 execution receipts."
              : "Testez en direct les cinq moteurs de gouvernance intégrés à Luxora Studio : SOP multi-clients (Darija/AR/FR) sans invention de prix, plafonds FinOps 99/199/299 MAD, approbation Telegram signée HMAC, pont ACP n8n fermé et reçus d’exécution SHA-256."}
          </p>

          <div className="zt1-badges">
            <Link className="zt1-badge" href="/system">✓ 14/14 {isAr ? "فحوص النظام" : isEn ? "System Checks" : "Contrôles /system"}</Link>
            <a className="zt1-badge" href="/.well-known/agent.json" target="_blank" rel="noreferrer">↗ /.well-known/agent.json (Google A2A)</a>
            <Link className="zt1-badge" href="/lead-catcher">↗ Lead Catcher</Link>
            <Link className="zt1-badge" href="/ceo">↗ ZIN CEO</Link>
          </div>
        </header>

        <div className="zt1-presets">
          {SAMPLE_QUERIES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="zt1-preset-btn"
              onClick={() => {
                setTenantId(preset.tenantId);
                setMessage(preset.query);
                setTier(preset.tier);
                setWorkflowSlug(preset.workflowSlug);
                setWithHitl(preset.withHitl);
                void runSimulation({
                  tenantId: preset.tenantId,
                  message: preset.query,
                  tier: preset.tier,
                  workflowSlug: preset.workflowSlug,
                  withHitl: preset.withHitl,
                });
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <section className="zt1-workbench">
          <div className="zt1-panel">
            <h2>{isAr ? "معاملات المحاكاة الفورية" : isEn ? "Live Simulation Inputs" : "Paramètres de simulation réelle"}</h2>

            <div className="zt1-field">
              <label>{isAr ? "المؤسسة العميلة (Tenant SOP)" : isEn ? "Client Business (Tenant SOP)" : "Entreprise cliente (Tenant SOP)"}</label>
              <select value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
                {Object.values(TIER1_TENANTS).map((t) => (
                  <option key={t.tenantId} value={t.tenantId}>
                    {t.businessName} ({t.tenantId})
                  </option>
                ))}
              </select>
            </div>

            <div className="zt1-field">
              <label>{isAr ? "رسالة الزبون (دارجة / عربي / فرنسي)" : isEn ? "Inbound Message (Darija / AR / FR)" : "Message entrant (Darija / AR / FR)"}</label>
              <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>

            <div className="zt1-field">
              <label>{isAr ? "الباقة وسقف FinOps" : isEn ? "Plan Tier & FinOps Cap" : "Forfait & plafond FinOps"}</label>
              <select value={tier} onChange={(e) => setTier(e.target.value as LuxoraPlanTier)}>
                <option value="free">Free — 0 MAD (cap IA 3 MAD · max 4 outils)</option>
                <option value="starter">Starter — 99 MAD/mois (cap IA 25 MAD · max 10 outils)</option>
                <option value="atelier">Atelier — 199 MAD/mois (cap IA 60 MAD · max 18 outils)</option>
                <option value="studio">Studio — 299 MAD/mois (cap IA 110 MAD · max 28 outils)</option>
              </select>
            </div>

            <div className="zt1-field">
              <label>{isAr ? "المستهلك هذا الشهر (MAD)" : isEn ? "Spent This Month (MAD)" : "Déjà consommé ce mois (MAD)"}</label>
              <input type="number" step="0.5" min={0} max={500} value={spentMad} onChange={(e) => setSpentMad(Number(e.target.value))} />
            </div>

            <div className="zt1-field">
              <label>{isAr ? "عدد الأدوات في هذه الجولة" : isEn ? "Tool Calls in Run" : "Appels d’outils dans la course"}</label>
              <input type="number" min={1} max={30} value={toolCalls} onChange={(e) => setToolCalls(Number(e.target.value))} />
            </div>

            <div className="zt1-field">
              <label>{isAr ? "مسار ACP / n8n المغلق" : isEn ? "Allowlisted ACP / n8n Workflow" : "Workflow ACP / n8n du registre fermé"}</label>
              <select value={workflowSlug} onChange={(e) => setWorkflowSlug(e.target.value)}>
                <option value="receptionniste-whatsapp">receptionniste-whatsapp (RDV WhatsApp — pré-approuvé)</option>
                <option value="production-maintenance">production-maintenance (Alerte maintenance — lecture)</option>
                <option value="phone-guard">phone-guard (Filtrage & relance vocale — HITL requis)</option>
                <option value="order-status-action">order-status-action (YouCan/Shopify/Woo — HITL requis)</option>
              </select>
            </div>

            <label className="zt1-checkbox">
              <input type="checkbox" checked={withHitl} onChange={(e) => setWithHitl(e.target.checked)} />
              <span>{isAr ? "إرفاق موافقة مشرف بشري (approve:1)" : isEn ? "Attach human supervisor approval (approve:1)" : "Joindre l’approbation superviseur (approve:1)"}</span>
            </label>

            <button type="button" className="zt1-run-btn" disabled={loading} onClick={() => void runSimulation()}>
              {loading
                ? isAr ? "جارٍ التنفيذ الحتمي…" : isEn ? "Running deterministic engines…" : "Exécution déterministe…"
                : isAr ? "تشغيل المحاكاة وإصدار الإيصال" : isEn ? "Run Governance & Issue Receipt" : "Exécuter la gouvernance & signer le reçu"}
            </button>
          </div>

          <div className="zt1-results">
            {result && (
              <>
                <article className="zt1-card">
                  <h3>1 · Multi-Tenant SOP ({result.tenant.name})</h3>
                  <span
                    className={`zt1-pill ${
                      result.sop.action === "ANSWER_FROM_CATALOG"
                        ? "zt1-pill-ok"
                        : result.sop.action === "CITE_REFUSAL"
                        ? "zt1-pill-stop"
                        : "zt1-pill-warn"
                    }`}
                  >
                    {result.sop.action}
                  </span>
                  {result.sop.matchedOffer && (
                    <p className="zt1-kv">
                      <strong>{result.sop.matchedOffer.name}</strong> — {result.sop.matchedOffer.priceMad} MAD ({result.sop.matchedOffer.deliveryDays}j)
                      <br />
                      Inclus : {result.sop.matchedOffer.includes.join(", ")}
                    </p>
                  )}
                  {result.sop.matchedRefusal && <p className="zt1-kv">Refus écrit cité : « {result.sop.matchedRefusal} »</p>}
                  {result.sop.escalationReason && (
                    <p className="zt1-kv">
                      Raison : <code>{result.sop.escalationReason}</code> → Escalade vers <strong>{result.sop.contact}</strong>
                    </p>
                  )}
                </article>

                <article className="zt1-card">
                  <h3>2 · FinOps MAD Budget Guard</h3>
                  <span className={`zt1-pill ${result.finops.verdict.allowed ? "zt1-pill-ok" : "zt1-pill-stop"}`}>
                    {result.finops.verdict.allowed ? "ALLOWED" : result.finops.verdict.reason}
                  </span>
                  <p className="zt1-kv">
                    Forfait <strong>{result.finops.tier.toUpperCase()}</strong> ({result.finops.limits.planPriceMad} MAD) · Plafond IA :{" "}
                    <strong>{result.finops.limits.monthlyComputeCapMad} MAD</strong>
                    <br />
                    Course estimée : <code>{result.finops.runCostMad} MAD</code> · Restant : <strong>{result.finops.verdict.remainingMonthlyMad} MAD</strong>
                  </p>
                </article>

                <article className="zt1-card">
                  <h3>3 · Pont ACP / n8n & Garde HITL</h3>
                  <span className={`zt1-pill ${result.acp.result.ok ? "zt1-pill-ok" : "zt1-pill-warn"}`}>
                    {result.acp.result.ok ? "DISPATCH_SIGNED" : "BLOCKED_BY_POLICY"}
                  </span>
                  {result.acp.result.ok ? (
                    <span className="zt1-mono">
                      POST {result.acp.result.endpointPath}
                      {"\n"}Signature ACP: {result.acp.result.signaturePreview}
                    </span>
                  ) : (
                    <p className="zt1-kv">{result.acp.result.error}</p>
                  )}
                </article>

                <article className="zt1-card">
                  <h3>4 · RAG Multilingue 768-d & HITL Telegram</h3>
                  <span className="zt1-pill zt1-pill-ok">
                    {result.rag768.dimensions}-d · HMAC {result.telegramHitl.constantTimeVerified ? "VERIFIED" : "ERR"}
                  </span>
                  <p className="zt1-kv">
                    Top offre vectorielle :{" "}
                    <strong>
                      {result.rag768.rankedOffers[0]?.name} ({result.rag768.rankedOffers[0]?.similarity})
                    </strong>
                  </p>
                  <span className="zt1-mono">callback_data: {result.telegramHitl.callbackTokenPreview}</span>
                </article>

                <article className="zt1-card zt1-card-wide">
                  <h3>5 · Reçu d’exécution cryptographique (Deloitte 2026 Audit Trail)</h3>
                  <span className={`zt1-pill ${result.receipt.signatureVerified ? "zt1-pill-ok" : "zt1-pill-stop"}`}>
                    {result.receipt.receiptId} · HMAC-SHA256 {result.receipt.signatureVerified ? "VALID" : "INVALID"}
                  </span>
                  <span className="zt1-mono">
                    payloadSha256 : {result.receipt.payloadSha256}
                    {"\n"}hmacSignature : {result.receipt.hmacSignature}
                    {"\n"}costMad       : {result.receipt.costMad} MAD
                  </span>
                </article>
              </>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
