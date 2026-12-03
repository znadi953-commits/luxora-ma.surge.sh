"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import {
  buildWhatsAppHandoffSummary,
  buildWhatsAppUrl,
  normalizeWhatsAppDigits,
  type HandoffLang,
  type HandoffTurn,
} from "@/handoff/summary";

import "@/handoff/human-handoff.css";

const WA_STORAGE_KEY = "zin_handoff_wa";

interface CopyPack {
  badgeText: string;
  infoBtn: string;
  legalTitle: string;
  legalSub: string;
  pillars: { title: string; body: string }[];
  waBtn: string;
  waBtnShort: string;
  waUrgentTitle: string;
  waUrgentSub: string;
  modalTitle: string;
  modalSub: string;
  contactLabel: string;
  contactPlaceholder: string;
  noteLabel: string;
  notePlaceholder: string;
  previewLabel: string;
  merchantToggle: string;
  merchantLabel: string;
  merchantHint: string;
  openWa: string;
  copyBtn: string;
  copiedBtn: string;
  sentNote: string;
}

const COPY: Record<HandoffLang, CopyPack> = {
  fr: {
    badgeText: "Agent IA supervisé · Art. 50 AI Act & CNDP 09-08",
    infoBtn: "ⓘ Garanties",
    legalTitle: "🛡️ Transparence IA & Garde-fous légaux",
    legalSub:
      "Conformément au Règlement européen sur l'IA (Art. 50, en vigueur depuis le 2 août 2026) et à la Loi 09-08 (CNDP Maroc), voici nos engagements :",
    pillars: [
      {
        title: "1. Transparence explicite (AI Act Art. 50)",
        body: "Vous interagissez avec un agent d'intelligence artificielle supervisé, jamais présenté comme un humain.",
      },
      {
        title: "2. Zéro tarif ou condition inventés",
        body: "L'agent répond uniquement à partir du catalogue vérifié (SOP Manifest). Toute demande hors barème déclenche une escalade humaine.",
      },
      {
        title: "3. Validation humaine obligatoire (HITL)",
        body: "Aucune opération financière ou engageante n'est exécutée sans validation humaine préalable.",
      },
      {
        title: "4. Relais humain 1-clic sans répétition",
        body: "À tout moment, transférez la discussion sur WhatsApp avec un résumé complet pour ne jamais répéter votre demande.",
      },
    ],
    waBtn: "💬 Conseiller humain · WhatsApp",
    waBtnShort: "Humain",
    waUrgentTitle: "🤝 Poursuivre avec un conseiller humain sur WhatsApp",
    waUrgentSub:
      "Le résumé complet de l'échange et les infos qualifiées sont pré-remplis — vous n'avez rien à répéter.",
    modalTitle: "💬 Relais Conseiller Humain (WhatsApp)",
    modalSub:
      "Votre historique est résumé automatiquement pour que le conseiller reprenne immédiatement sans vous faire répéter.",
    contactLabel: "Votre numéro ou nom (optionnel)",
    contactPlaceholder: "Ex. Karim · 06…",
    noteLabel: "Précision pour le conseiller (optionnel)",
    notePlaceholder: "Ex. Disponible cet après-midi…",
    previewLabel: "Résumé prêt à envoyer sur WhatsApp :",
    merchantToggle: "⚙️ Configurer le numéro WhatsApp du conseiller (démo / commerce)",
    merchantLabel: "Numéro WhatsApp destinataire (optionnel — vide = choix du contact dans WhatsApp)",
    merchantHint: "Ex. 0612345678 ou 212612345678 (sauvegardé uniquement dans votre navigateur)",
    openWa: "💬 Ouvrir WhatsApp avec le résumé ↗",
    copyBtn: "📋 Copier le résumé",
    copiedBtn: "✓ Résumé copié",
    sentNote: "✓ Relais enregistré — ouverture de WhatsApp avec le dossier complet.",
  },
  ar: {
    badgeText: "وكيل ذكاء اصطناعي خاضع للإشراف · شفافية AI Act م.50 و CNDP 09-08",
    infoBtn: "ⓘ الضمانات",
    legalTitle: "🛡️ شارة الشفافية القانونية وحواجز الأمان",
    legalSub:
      "طبقاً للمادة 50 من قانون الذكاء الاصطناعي الأوروبي (AI Act) والقانون المغربي 09-08 لحماية المعطيات الشخصية (CNDP):",
    pillars: [
      {
        title: "1. شفافية تامة منذ البداية (AI Act Art. 50)",
        body: "أنت تتحدث مع وكيل ذكاء اصطناعي معلَن بوضوح، ولا ينتحل أبداً صفة مستشار بشري.",
      },
      {
        title: "2. منع اختراع الأثمنة أو الشروط",
        body: "يلتزم الوكيل حرفياً بلائحة الأسعار والشروط المعتمدة (SOP Manifest)، وأي طلب خارجها يُحوَّل لمستشار بشري.",
      },
      {
        title: "3. موافقة بشرية إلزامية للعمليات الحساسة",
        body: "لا يتم تنفيذ أي التزام مالي أو عملية حساسة بدون مصادقة بشرية (HITL).",
      },
      {
        title: "4. تحويل لمستشار بشري فـ WhatsApp بلا إعادة الكلام",
        body: "بضغطة واحدة ينتقل ملخص محادثتك كاملاً للمستشار البشري حتى لا تعيد شرح طلبك من الصفر.",
      },
    ],
    waBtn: "💬 مستشار بشري · WhatsApp",
    waBtnShort: "بشري",
    waUrgentTitle: "🤝 إكمال المحادثة مع مستشار بشري عبر WhatsApp",
    waUrgentSub: "ملخص المحادثة وبيانات الطلب واجدين تلقائياً — بلا ما تعاود الهضرة من الأول.",
    modalTitle: "💬 تحويل لمستشار بشري (WhatsApp)",
    modalSub: "تم تلخيص المحادثة تلقائياً باش المستشار يكمل معاك فوراً بلا ما تعاود الشرح.",
    contactLabel: "اسمك أو رقمك (اختياري)",
    contactPlaceholder: "مثال: كريم · 06…",
    noteLabel: "ملاحظة إضافية للمستشار (اختياري)",
    notePlaceholder: "مثال: متاح بعد الزوال…",
    previewLabel: "الملخص الجاهز للإرسال فـ WhatsApp:",
    merchantToggle: "⚙️ تحديد رقم WhatsApp ديال المستشار (للتجربة / الشركة)",
    merchantLabel: "رقم WhatsApp المستقبل (اختياري — إلا بقى خاوي كتختار المراسل وسط WhatsApp)",
    merchantHint: "مثال: 0612345678 أو 212612345678 (كيتسجل غير فالمتصفح ديالك)",
    openWa: "💬 فتح WhatsApp مع الملخص ↗",
    copyBtn: "📋 نسخ الملخص",
    copiedBtn: "✓ تم نسخ الملخص",
    sentNote: "✓ تم تسجيل التحويل — جاري فتح WhatsApp مع الملخص الكامل.",
  },
  en: {
    badgeText: "Supervised AI Agent · EU AI Act Art. 50 & CNDP 09-08",
    infoBtn: "ⓘ Safeguards",
    legalTitle: "🛡️ AI Legal Transparency & Guardrails",
    legalSub:
      "In compliance with EU AI Act Article 50 (in force since Aug 2, 2026) and Morocco Law 09-08 (CNDP):",
    pillars: [
      {
        title: "1. Explicit AI Disclosure (AI Act Art. 50)",
        body: "You are interacting with a supervised AI system — never disguised as a human agent.",
      },
      {
        title: "2. Zero Hallucinated Pricing or Policies",
        body: "Quotes and rules come strictly from the verified SOP catalog; off-catalog requests escalate to a human.",
      },
      {
        title: "3. Mandatory Human-in-the-Loop (HITL)",
        body: "No sensitive or financial action executes without human confirmation.",
      },
      {
        title: "4. Zero-Repetition 1-Click Human Handoff",
        body: "Switch to a human advisor on WhatsApp at any time with your full conversation summary pre-filled.",
      },
    ],
    waBtn: "💬 Human Advisor · WhatsApp",
    waBtnShort: "Human",
    waUrgentTitle: "🤝 Continue with a Human Advisor on WhatsApp",
    waUrgentSub:
      "Your conversation summary and qualified details are pre-packaged — zero repetition needed.",
    modalTitle: "💬 WhatsApp Human Advisor Handoff",
    modalSub:
      "Your conversation is automatically summarized so the human advisor picks up right where you left off.",
    contactLabel: "Your name or phone (optional)",
    contactPlaceholder: "e.g. Karim · +212 6…",
    noteLabel: "Quick note for the advisor (optional)",
    notePlaceholder: "e.g. Best reached this afternoon…",
    previewLabel: "Summary ready to send on WhatsApp:",
    merchantToggle: "⚙️ Configure destination advisor WhatsApp number (demo / business)",
    merchantLabel: "Destination WhatsApp number (optional — blank lets you pick in WhatsApp)",
    merchantHint: "e.g. 0612345678 or 212612345678 (saved locally in your browser only)",
    openWa: "💬 Open WhatsApp with Summary ↗",
    copyBtn: "📋 Copy Summary",
    copiedBtn: "✓ Copied",
    sentNote: "✓ Handoff logged — opening WhatsApp with full context.",
  },
};

export interface WhatsAppHandoffButtonProps {
  channel: "chat" | "trial-chat" | "receptionniste" | "lead-catcher";
  contextLabel: string;
  turns: HandoffTurn[];
  metadata?: Record<string, string | undefined>;
  urgent?: boolean;
  theme?: "light" | "dark";
  lang?: HandoffLang;
  variant?: "inline" | "tool" | "banner";
  className?: string;
}

export function WhatsAppHandoffButton({
  channel,
  contextLabel,
  turns,
  metadata,
  urgent = false,
  theme = "light",
  lang = "fr",
  variant = "inline",
  className = "",
}: WhatsAppHandoffButtonProps) {
  const c = COPY[lang];
  const rtl = lang === "ar";

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [clientContact, setClientContact] = useState("");
  const [clientNote, setClientNote] = useState("");
  const [showMerchantCfg, setShowMerchantCfg] = useState(false);
  const [merchantWa, setMerchantWa] = useState("");
  const [copied, setCopied] = useState(false);
  const [sentFeedback, setSentFeedback] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.localStorage.getItem(WA_STORAGE_KEY);
      if (saved) setMerchantWa(saved);
    } catch {
      /* ignore private mode */
    }
  }, []);

  const saveMerchantWa = (val: string) => {
    setMerchantWa(val);
    try {
      if (val.trim()) window.localStorage.setItem(WA_STORAGE_KEY, val.trim());
      else window.localStorage.removeItem(WA_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  };

  const summary = useMemo(
    () =>
      buildWhatsAppHandoffSummary({
        channel,
        contextLabel,
        turns,
        metadata,
        urgent,
        clientContact,
        clientNote,
        lang,
      }),
    [channel, contextLabel, turns, metadata, urgent, clientContact, clientNote, lang]
  );

  const waUrl = useMemo(() => buildWhatsAppUrl(summary, merchantWa), [summary, merchantWa]);

  const triggerRelayAudit = () => {
    setSentFeedback(true);
    void fetch("/api/handoff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel,
        contextLabel,
        urgent,
        summary,
      }),
    }).catch(() => {});
  };

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const modal =
    mounted && open
      ? createPortal(
          <div
            className="zhh-scrim"
            role="dialog"
            aria-modal="true"
            aria-label={c.modalTitle}
            dir={rtl ? "rtl" : "ltr"}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div className={`zhh-modal ${theme === "dark" ? "zhh-modal--dark" : ""}`}>
              <div className="zhh-modal-head">
                <h3>{c.modalTitle}</h3>
                <button
                  type="button"
                  className="zhh-close"
                  onClick={() => setOpen(false)}
                  aria-label="Fermer"
                >
                  ✕
                </button>
              </div>
              <p className="zhh-sub">{c.modalSub}</p>

              <div className="zhh-field">
                <label>{c.contactLabel}</label>
                <input
                  type="text"
                  value={clientContact}
                  onChange={(e) => setClientContact(e.target.value)}
                  placeholder={c.contactPlaceholder}
                />
              </div>

              <div className="zhh-field">
                <label>{c.noteLabel}</label>
                <input
                  type="text"
                  value={clientNote}
                  onChange={(e) => setClientNote(e.target.value)}
                  placeholder={c.notePlaceholder}
                />
              </div>

              <div className="zhh-field">
                <label>{c.previewLabel}</label>
                <div className="zhh-preview">{summary}</div>
              </div>

              <button
                type="button"
                className="zhh-config-toggle"
                onClick={() => setShowMerchantCfg((v) => !v)}
              >
                {c.merchantToggle}
                {normalizeWhatsAppDigits(merchantWa)
                  ? ` (+${normalizeWhatsAppDigits(merchantWa)})`
                  : ""}
              </button>

              {showMerchantCfg && (
                <div className="zhh-field">
                  <label>{c.merchantLabel}</label>
                  <input
                    type="tel"
                    value={merchantWa}
                    onChange={(e) => saveMerchantWa(e.target.value)}
                    placeholder={c.merchantHint}
                  />
                </div>
              )}

              <div className="zhh-actions">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="zhh-cta-wa"
                  onClick={triggerRelayAudit}
                >
                  {c.openWa}
                </a>
                <button type="button" className="zhh-cta-copy" onClick={() => void copySummary()}>
                  {copied ? c.copiedBtn : c.copyBtn}
                </button>
              </div>

              {sentFeedback && <p className="zhh-status">{c.sentNote}</p>}
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === "banner") {
    return (
      <>
        <div
          className={`zhh-banner ${theme === "dark" ? "zhh-banner--dark" : ""} ${className}`.trim()}
          dir={rtl ? "rtl" : "ltr"}
        >
          <div className="zhh-banner-copy">
            <b>{c.waUrgentTitle}</b>
            <span>{c.waUrgentSub}</span>
          </div>
          <button
            type="button"
            className="zhh-wa-btn zhh-wa-btn--urgent"
            onClick={() => {
              setSentFeedback(false);
              setOpen(true);
            }}
          >
            {c.waBtn} ↗
          </button>
        </div>
        {modal}
      </>
    );
  }

  const btnClasses = [
    "zhh-wa-btn",
    theme === "dark" ? "zhh-wa-btn--dark" : "",
    variant === "tool" ? "zhh-wa-btn--tool" : "",
    urgent ? "zhh-wa-btn--urgent" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <button
        type="button"
        className={btnClasses}
        title={c.waBtn}
        onClick={() => {
          setSentFeedback(false);
          setOpen(true);
        }}
      >
        <span aria-hidden>💬</span>
        {variant === "tool" ? (
          <span className="zhh-tool-text">{c.waBtnShort}</span>
        ) : (
          <span>{c.waBtn.replace(/^💬\s*/, "")}</span>
        )}
      </button>
      {modal}
    </>
  );
}

export interface AiTransparencyBarProps {
  channel: "chat" | "trial-chat" | "receptionniste" | "lead-catcher";
  contextLabel: string;
  turns: HandoffTurn[];
  metadata?: Record<string, string | undefined>;
  urgent?: boolean;
  theme?: "light" | "dark";
  lang?: HandoffLang;
  compact?: boolean;
  withHandoff?: boolean;
  className?: string;
}

export function AiTransparencyBar({
  channel,
  contextLabel,
  turns,
  metadata,
  urgent = false,
  theme = "light",
  lang = "fr",
  compact = false,
  withHandoff = true,
  className = "",
}: AiTransparencyBarProps) {
  const c = COPY[lang];
  const rtl = lang === "ar";
  const [mounted, setMounted] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const legalModal =
    mounted && legalOpen
      ? createPortal(
          <div
            className="zhh-scrim"
            role="dialog"
            aria-modal="true"
            aria-label={c.legalTitle}
            dir={rtl ? "rtl" : "ltr"}
            onClick={(e) => {
              if (e.target === e.currentTarget) setLegalOpen(false);
            }}
          >
            <div className={`zhh-modal ${theme === "dark" ? "zhh-modal--dark" : ""}`}>
              <div className="zhh-modal-head">
                <h3>{c.legalTitle}</h3>
                <button
                  type="button"
                  className="zhh-close"
                  onClick={() => setLegalOpen(false)}
                  aria-label="Fermer"
                >
                  ✕
                </button>
              </div>
              <p className="zhh-sub">{c.legalSub}</p>
              <div className="zhh-pillars">
                {c.pillars.map((p) => (
                  <div key={p.title} className="zhh-pillar">
                    <b>{p.title}</b>
                    <span>{p.body}</span>
                  </div>
                ))}
              </div>
              {withHandoff && (
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <WhatsAppHandoffButton
                    channel={channel}
                    contextLabel={contextLabel}
                    turns={turns}
                    metadata={metadata}
                    urgent={urgent}
                    theme={theme}
                    lang={lang}
                  />
                </div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        className={[
          "zhh-bar",
          theme === "dark" ? "zhh-bar--dark" : "",
          compact ? "zhh-bar--compact" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        dir={rtl ? "rtl" : "ltr"}
      >
        <span className="zhh-badge-group">
          <span className="zhh-dot" aria-hidden />
          <span className="zhh-label">🤖 {c.badgeText}</span>
          <button
            type="button"
            className="zhh-info-btn"
            onClick={() => setLegalOpen(true)}
            aria-label={c.legalTitle}
          >
            {c.infoBtn}
          </button>
        </span>

        {withHandoff && (
          <WhatsAppHandoffButton
            channel={channel}
            contextLabel={contextLabel}
            turns={turns}
            metadata={metadata}
            urgent={urgent}
            theme={theme}
            lang={lang}
          />
        )}
      </div>
      {legalModal}
    </>
  );
}
