"use client";

/* /copilot — Zin Copilot : la coquille noire façon Copilot (cf. captures Bing),
 * installable en PWA (manifest /copilot.webmanifest, start_url /copilot).
 * - Invité : 3 questions gratuites via /api/apex/answer (comme /chat).
 * - Connecté : /api/router/chat en streaming (model auto, mode auto, web configurable).
 * - Voix : ChatMic (Whisper/Gemini connecté · repli Web Speech invité).
 * - Image : jointe et envoyée au modèle (vision) — comptes connectés seulement.
 * - Ton : Créatif 0.95 / Équilibré 0.6 / Précis 0.15 → temperature du routeur. */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

import { useSession } from "@/app-shell/session-store";
import { ChatMic } from "@/voice-ui/chat-mic";
import { JARVIS_WAKE_HINT, type JarvisMode } from "./jarvis";
import { useJarvis } from "./use-jarvis";

import "./copilot-app.css";

type Wire = { role: "user" | "assistant"; content: string };
type Tone = "creative" | "balanced" | "precise";
type AgentStep = { label: string; ms?: number; note?: string };
type AgentTool = { name: string; ok: boolean; ms: number; summary: string };
type AgentInterrupt = { threadId: string; key: string; question: string; options: string[]; detail?: string };
type Turn = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  pending?: boolean;
  status?: string;
  error?: string;
  images?: string[];
  /** filled when the turn IS a generated picture */
  picture?: { url: string; model?: string; note?: string };
  /** agent mode: the live trace of the team run (nodes + tools) */
  agentTrace?: AgentStep[];
  agentTools?: AgentTool[];
  agentPhases?: string[];
  currentNode?: string;
  interrupt?: AgentInterrupt;
  /** design mode: the generated self-contained HTML document + model that made it */
  design?: { html: string; model?: string; prompt?: string };
};

/* الطور الحالي للتيم — chips ديال «كيف يعمل الوكيل» (perception → reasoning → planning → action → evaluation) */
const PHASES = [
  { id: "perceive", label: "Perception" },
  { id: "reason", label: "Reasoning" },
  { id: "plan", label: "Planning" },
  { id: "action", label: "Action" },
  { id: "eval", label: "Évaluation" },
] as const;
const NODE_PHASE: Record<string, string> = {
  intake: "perceive",
  plan: "plan",
  supervisor: "reason",
  research: "perceive",
  work: "action",
  critique: "eval",
  approve: "eval",
  write: "action",
};

/* « ارسم ليا … » / « create an image … » → توليد صورة عبر سلسلة الـfree models (بحال Bing Image Creator) */
const IMAGE_INTENT =
  /(ارسم|صوّر?\s*(ليا|لي|لينا|لنا)|ولّد?\s*صورة|دير(ي)?\s*(ليا\s*)?صورة|create\s+(an?\s+)?(image|picture|photo)|generate\s+(an?\s+)?(image|picture|photo)|draw\s+(me\s+)?(an?\s+)?|paint\s+(me\s+)?|make\s+an?\s+(image|picture)|dessine|génère?r?\s+une\s+image)/i;

const TONE_TEMP: Record<Tone, number> = { creative: 0.95, balanced: 0.6, precise: 0.15 };
const TONE_LABEL: { id: Tone; small: string; big: string }[] = [
  { id: "creative", small: "Plus", big: "Créatif" },
  { id: "balanced", small: "Plus", big: "Équilibré" },
  { id: "precise", small: "Plus", big: "Précis" },
];

const IDEAS = [
  { icon: "🚚", text: "شنو ثمن التوصيل لأكادير؟" },
  { icon: "✍️", text: "عاونّي نكتب وصف منتج بالدارجة" },
  { icon: "🧮", text: "كنشري بـ 80 درهم وأبيع بـ 129 — هامش الربح؟" },
  { icon: "⚖️", text: "شنو خاصّني باش نبيع أونلاين فالمغرب؟" },
  { icon: "🎨", text: "ارسم ليا قصبة مغربية فالغروب" },
];

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

async function fileToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 1024;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/* « Zin Design » — تصدير الـ HTML ديال التصميم: تحميل، نسخ، تبويب جديد، طباعة/PDF */
function downloadDesign(html: string) {
  try {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "zin-design.html";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } catch {
    /* التحميل ممنوع هنا — الزر الآخر كايبقى يخدم */
  }
}

function openDesign(html: string) {
  try {
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    window.open(url, "_blank", "noopener");
  } catch {
    /* النافذة انسداد — غير مشكل، استعمل 📋 Copy */
  }
}

function printDesign(html: string) {
  const win = window.open("", "_blank", "width=1000,height=760");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 300);
}

export function CopilotApp() {
  const { me, loaded } = useSession();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [tone, setTone] = useState<Tone>("balanced");
  const [web, setWeb] = useState(true);
  const [agent, setAgent] = useState(false);
  const [designMode, setDesignMode] = useState(false);
  const [imageMode, setImageMode] = useState(false);
  const [jarvis, setJarvis] = useState(false);
  const spokenRef = useRef<Set<string>>(new Set());
  const [pendingImages, setPendingImages] = useState<{ id: string; url: string }[]>([]);
  const [installEvt, setInstallEvt] = useState<InstallPromptEvent | null>(null);
  const [toast, setToast] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  /* PWA : capture beforeinstallprompt (Chrome/Edge Android) pour le bouton « Installer » */
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstallEvt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  /* iOS : pas de beforeinstallprompt — on affiche la marche à suivre */
  const isIos = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

  /* Paramètres de lancement : share_target (?title&text&url — المشاركة من أي تطبيق)
     و shortcuts ديال الـ manifest (?tone=creative · ?voice=1). */
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const toneParam = q.get("tone");
      if (toneParam === "creative" || toneParam === "balanced" || toneParam === "precise") setTone(toneParam);
      if (q.get("voice") === "1") setToast("🎤 Touche le gros micro et parle — Darija, français, English");
      if (q.get("jarvis") === "1") setJarvis(true);
      const prefill = [q.get("title"), q.get("text"), q.get("url")]
        .map((v) => v?.trim())
        .filter(Boolean)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (prefill) {
        setInput(prefill);
        setTimeout(() => inputRef.current?.focus(), 120);
      }
      if ([...q.keys()].length) window.history.replaceState(null, "", window.location.pathname);
    } catch {
      /* params illisibles — on ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* file_handlers + protocol_handlers : quand Zin Copilot est installée,
     le système peut lui ouvrir des images (launchQueue) et des liens web+zin://. */
  useEffect(() => {
    const w = window as unknown as {
      launchQueue?: { setConsumer: (cb: (params: { files?: { getFile: () => Promise<File> }[] }) => void) => void };
    };
    if (!w.launchQueue?.setConsumer) return;
    w.launchQueue.setConsumer((params) => {
      void (async () => {
        for (const handle of params.files ?? []) {
          try {
            await addImageFile(await handle.getFile());
          } catch {
            /* fichier illisible — ignoré */
          }
        }
      })();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  /* Bandeau hors-ligne — l'app a besoin du réseau pour répondre. */
  const [offline, setOffline] = useState<boolean>(() => (typeof navigator !== "undefined" ? !navigator.onLine : false));
  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  /* Partage la réponse : navigator.share (mobile) ou presse-papier. */
  async function shareAnswer(text: string) {
    const clean = text.replace(/```[\s\S]*?(?:```|$)/g, " ").replace(/\s+/g, " ").trim().slice(0, 1200);
    try {
      if (navigator.share) {
        await navigator.share({ title: "Zin Copilot", text: clean, url: "https://luxora-studio-blush.vercel.app/copilot" });
        return;
      }
    } catch {
      /* annulé par l'utilisateur */
      return;
    }
    try {
      await navigator.clipboard?.writeText(clean);
      setToast("Copié — colle où tu veux.");
    } catch {
      /* clipboard indisponible */
    }
  }

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 5200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    threadRef.current?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  /* autosize du composer */
  useEffect(() => {
    const area = inputRef.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${Math.min(area.scrollHeight, 150)}px`;
  }, [input]);

  const patchTurn = useCallback((id: string, patch: (t: Turn) => Turn) => {
    setTurns((prev) => prev.map((t) => (t.id === id ? patch(t) : t)));
  }, []);

  const wireHistory = (all: Turn[]) =>
    all
      .filter((t) => t.content.trim() || t.images?.length)
      .map((t, i, arr) => {
        const isLatestUser = i === arr.length - 1 && t.role === "user";
        if (t.role === "user" && t.images?.length) {
          if (isLatestUser) {
            return {
              role: "user" as const,
              content: [
                { type: "text", text: t.content.trim() || "(image)" },
                ...t.images.map((url) => ({ type: "image_url", image_url: { url } })),
              ],
            };
          }
          return { role: "user" as const, content: `${t.content.trim()}\n[${t.images.length} picture(s) sent earlier]`.trim() };
        }
        return { role: t.role, content: t.content };
      });

  async function streamAuthed(history: Turn[], pendingId: string) {
    const messages = wireHistory(history);
    try {
      const response = await fetch("/api/router/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "auto",
          mode: "auto",
          ...(web ? { web: true } : {}),
          temperature: TONE_TEMP[tone],
          messages,
        }),
      });
      if (!response.ok || !response.body) {
        const detail =
          response.status === 401
            ? "Ta session n’est pas active — reconnecte-toi."
            : response.status === 413
              ? "Les images sont trop lourdes — retire-en une et réessaie."
              : ((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? `Échec de la requête (${response.status})`;
        patchTurn(pendingId, (t) => ({ ...t, pending: false, error: detail }));
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let split: number;
        while ((split = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, split).trim();
          buffer = buffer.slice(split + 2);
          if (!frame.startsWith("data:")) continue;
          let event: { type: string; [key: string]: unknown };
          try {
            event = JSON.parse(frame.slice(5).trim());
          } catch {
            continue;
          }
          switch (event.type) {
            case "status":
              patchTurn(pendingId, (t) => ({ ...t, status: String(event.text) }));
              break;
            case "delta":
              patchTurn(pendingId, (t) => ({ ...t, status: undefined, content: t.content + String(event.text) }));
              break;
            case "done":
              patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined }));
              break;
            case "error":
              patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: String(event.error) }));
              break;
            case "notice":
            case "route":
            case "sources":
            case "tokens":
            case "fallback":
            case "reasoning":
              patchTurn(pendingId, (t) => ({ ...t, status: undefined }));
              break;
          }
        }
      }
      patchTurn(pendingId, (t) => (t.pending ? { ...t, pending: false, status: undefined } : t));
    } catch {
      patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: "Connexion perdue — réessaie." }));
    }
  }

  /* 🤖 وضع العميل : الهدف يمشي لـ /api/graph (kind team, supervised) — intake → plan → research → work
     → critique → approve → write. كل عقدة checkpointed، وعقدة approve توقف التشغيل وتسولنا
     (human-in-the-loop) قبل ما يكتب الجواب النهائي. */
  async function agentFlow(goal: string, pendingId: string, resume?: { threadId: string; key?: string; answer: string }) {
    try {
      const response = await fetch("/api/graph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resume ? { resume } : { goal, mode: "supervised" }),
      });
      if (!response.ok || !response.body) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        const detail =
          response.status === 429
            ? data?.error ?? "ستة تشغيلات حيّة فالساعة بلا حساب — سجّل مجاناً وكمل بلا حدود."
            : data?.error ?? `الوكيل فشل (${response.status})`;
        patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: detail }));
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let threadId = "";
      const pushStep = (step: AgentStep) => patchTurn(pendingId, (t) => ({ ...t, agentTrace: [...(t.agentTrace ?? []), step] }));
      const pushTool = (tool: AgentTool) => patchTurn(pendingId, (t) => ({ ...t, agentTools: [...(t.agentTools ?? []), tool] }));
      const pushPhase = (phase?: string) => {
        if (!phase) return;
        patchTurn(pendingId, (t) => ({ ...t, agentPhases: [...new Set([...(t.agentPhases ?? []), phase])] }));
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let split: number;
        while ((split = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, split).trim();
          buffer = buffer.slice(split + 2);
          if (!frame.startsWith("data:")) continue;
          let event: { type: string; [key: string]: unknown };
          try {
            event = JSON.parse(frame.slice(5).trim());
          } catch {
            continue;
          }
          switch (event.type) {
            case "run_start":
              threadId = String(event.threadId ?? "");
              break;
            case "node_start": {
              const node = String(event.node ?? "");
              const label = String(event.label ?? node);
              pushPhase(NODE_PHASE[node]);
              patchTurn(pendingId, (t) => ({ ...t, currentNode: node, status: `${label}…` }));
              break;
            }
            case "node_end": {
              const node = String(event.node ?? "");
              const label = String(event.label ?? node);
              pushStep({ label, ms: typeof event.ms === "number" ? event.ms : undefined, note: typeof event.note === "string" ? event.note : undefined });
              patchTurn(pendingId, (t) => ({ ...t, currentNode: undefined, status: undefined }));
              break;
            }
            case "tool": {
              const call = (event.call ?? {}) as Record<string, unknown>;
              pushTool({
                name: String(call.name ?? "tool"),
                ok: call.ok !== false,
                ms: typeof call.ms === "number" ? call.ms : 0,
                summary: String(call.summary ?? ""),
              });
              break;
            }
            case "interrupt":
              /* الوكيل وقف وسولانا — الـrun محفوظ فالcheckpoint، الجواب غادي يستأنفو */
              patchTurn(pendingId, (t) => ({
                ...t,
                pending: false,
                status: undefined,
                interrupt: {
                  threadId,
                  key: String(event.key ?? ""),
                  question: String(event.question ?? ""),
                  options: Array.isArray(event.options) ? event.options.map(String).slice(0, 4) : ["ship", "revise"],
                  detail: typeof event.detail === "string" ? event.detail : undefined,
                },
              }));
              return;
            case "run_end": {
              const answer = typeof event.answer === "string" ? event.answer.trim() : "";
              const ok = event.status === "done";
              patchTurn(pendingId, (t) => ({
                ...t,
                pending: false,
                currentNode: undefined,
                status: undefined,
                ...(answer
                  ? { content: answer }
                  : ok
                    ? { content: "✅ التيم كمّل — الجواب طاح بلا نص. عاود المحاولة." }
                    : { error: "ما كملش التشغيل — عاود المحاولة." }),
              }));
              return;
            }
            case "meta":
              if (typeof event.error === "string") {
                patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: String(event.error) }));
                return;
              }
              break;
            default:
              break;
          }
        }
      }
      /* الـstream سد بلا run_end — نوقف الـpending باش ما يبقاش يدور */
      patchTurn(pendingId, (t) => (t.pending ? { ...t, pending: false, status: undefined } : t));
    } catch {
      patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: "انقطع الاتصال بالتيم — عاود المحاولة." }));
    }
  }

  /* ✨ Zin Design : وصف واجهة → HTML واحد self-contained (بحال Claude Design، بلا Figma).
     التحديث بالتكرار: الإصدار السابق كيتبعث كسياق ويدير refine بالمحادثة. */
  async function designFlow(prompt: string, pendingId: string) {
    try {
      const current = [...turnsRef.current].reverse().find((t) => t.design?.html)?.design?.html;
      const res = await fetch("/api/router/design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, ...(current ? { currentHtml: current } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as { html?: string; model?: string; error?: string };
      if (!res.ok) {
        const detail =
          res.status === 401
            ? "سجّل الدخول من جديد — الجلسة ختمات."
            : res.status === 402
              ? data.error ?? "التوكنز خلصو — عبّي الحساب وكمل."
              : data.error ?? `Zin Design فشل (${res.status})`;
        patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: detail }));
        return;
      }
      if (!data.html) {
        patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: "ما رجعش شي تصميم — عاود المحاولة بوصف أدق." }));
        return;
      }
      patchTurn(pendingId, (t) => ({
        ...t,
        pending: false,
        status: undefined,
        content: `✨ Zin Design${data.model ? ` — ${data.model}` : ""}`,
        design: { html: data.html!, model: data.model, prompt },
      }));
    } catch {
      patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: "انقطع الاتصال بـ Zin Design — عاود المحاولة." }));
    }
  }

  /* جواب على سؤال الوكيل — نفس الـrun كيستأنف من الـcheckpoint ديالو */
  async function resumeAgent(turnId: string, answer: string) {
    const turn = turnsRef.current.find((t) => t.id === turnId);
    const interrupt = turn?.interrupt;
    if (!interrupt || busy) return;
    setBusy(true);
    patchTurn(turnId, (t) => ({ ...t, interrupt: undefined, pending: true, status: "Zin يكمّل…" }));
    await agentFlow("", turnId, { threadId: interrupt.threadId, key: interrupt.key, answer });
    setBusy(false);
  }

  async function askGuest(history: Turn[], pendingId: string) {
    const wire: Wire[] = history
      .filter((t) => t.role === "user" || t.role === "assistant")
      .map((t) => ({ role: t.role, content: t.content }))
      .slice(-8);
    try {
      const res = await fetch("/api/apex/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: wire }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; needTool?: boolean; error?: string };
      if (res.status === 429) {
        patchTurn(pendingId, (t) => ({ ...t, pending: false, error: data.error ?? "Les 3 questions gratuites sont finies — crée un compte gratuit pour continuer." }));
        return;
      }
      if (!res.ok) {
        patchTurn(pendingId, (t) => ({ ...t, pending: false, error: data.error ?? `Ça n’a pas marché (${res.status}).` }));
        return;
      }
      if (data.needTool) {
        patchTurn(pendingId, (t) => ({ ...t, pending: false, content: "Cette demande a besoin des outils (site, image, vidéo…) — ils arrivent avec un compte gratuit." }));
        return;
      }
      const answer = (data.text ?? "").trim();
      patchTurn(pendingId, (t) => ({ ...t, pending: false, content: answer || "Réponse vide — réessaie." }));
    } catch {
      patchTurn(pendingId, (t) => ({ ...t, pending: false, error: "Pas de réponse du serveur — vérifie la connexion." }));
    }
  }

  /* ref miroir des turns — send() lit l'historique sans effet de bord dans l'updater de state */
  const turnsRef = useRef<Turn[]>([]);
  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  async function send(raw?: string) {
    const question = (raw ?? input).trim();
    if ((!question && pendingImages.length === 0) || busy) return;
    if (!loaded) {
      /* الجلسة عاد كتتحمل — بلاش يبان الزر مقطوع بلا سبب */
      setToast("ثواني — Zin يتحقق من الجلسة…");
      return;
    }
    const images = pendingImages.map((p) => p.url);
    const wantsAgent = agent;
    const wantsDesign = designMode;
    /* وضع العميل / وضع التصميم كيخدمو بالنص — الصور ماتدخلوش فيهم */
    if ((wantsAgent || wantsDesign) && images.length) {
      setToast(wantsAgent ? "🤖 وضع العميل كيشتغل بالنص — حيد الصور ولا عطّل وضع العميل." : "✨ Zin Design كيشتغل بالنص — حيد الصور ولا عطّل وضع التصميم.");
      return;
    }
    setInput("");
    setPendingImages([]);
    setBusy(true);
    const userTurn: Turn = { role: "user", content: question, images: images.length ? images : undefined };
    const pendingId = uid();
    const history = [...turnsRef.current, userTurn];
    const wantsImage = !wantsAgent && !wantsDesign && (imageMode || IMAGE_INTENT.test(question));
    if (wantsImage && !me) {
      setToast("🎨 الصور تحتاج حساب — سجّل مجاناً وتعاود.");
      setBusy(false);
      return;
    }
    setImageMode(false);
    setTurns((prev) => [
      ...prev,
      userTurn,
      { id: pendingId, role: "assistant", content: "", pending: true, status: wantsAgent ? "Zin يخطط…" : wantsDesign ? "Zin يصمم…" : wantsImage ? "Zin يرسم…" : me ? "Zin cherche…" : "Zin répond…" },
    ]);
    const job = wantsDesign ? designFlow(question, pendingId) : wantsAgent ? agentFlow(question, pendingId) : wantsImage ? imageFlow(question, pendingId) : me ? streamAuthed(history, pendingId) : askGuest(history, pendingId);
    void job.finally(() => setBusy(false));
  }

  function clearConversation() {
    if (busy) return;
    setTurns([]);
  }

  async function addImageFile(file: File) {
    if (!me) {
      setToast("Ajoute une image après connexion — c'est plus sûr pour ta galerie.");
      return;
    }
    try {
      const url = await fileToDataUrl(file);
      setPendingImages((prev) => [...prev, { id: uid(), url }].slice(0, 4));
    } catch {
      setToast("Image illisible — essaie une autre photo.");
    }
  }

  async function onPickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    e.target.value = "";
    if (!files?.length) return;
    for (const file of Array.from(files).slice(0, 4)) await addImageFile(file);
  }

  async function install() {
    if (!installEvt) return;
    await installEvt.prompt();
    await installEvt.userChoice.catch(() => undefined);
    setInstallEvt(null);
  }

  function speak(text: string) {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      if (synth.speaking) {
        synth.cancel();
        return;
      }
      const clean = text.replace(/```[\s\S]*?(?:```|$)/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/[*_`#>|~]/g, " ").trim();
      if (!clean) return;
      const utterance = new SpeechSynthesisUtterance(clean.slice(0, 2000));
      utterance.lang = /[\u0600-\u06ff]/.test(clean) ? "ar" : /\b(le|la|les|est|pour|avec|vous|des)\b|[éèêàçù]/i.test(clean) ? "fr-FR" : "en-US";
      synth.speak(utterance);
    } catch {
      /* lecture audio non offerte ici */
    }
  }

  /* 🎙️ Zin JARVIS — الحلقة الصوتية : « يا زين » → أمر → صوت يجاوب. تفعيلها من زر 🎙️ فالـ composer ولا ?jarvis=1 */
  const jarvisCtl = useJarvis({
    active: jarvis,
    busy,
    onCommand: (text) => {
      if (busy) return;
      void send(text);
    },
    onMode: (mode: JarvisMode) => {
      if (mode === "image") { setAgent(false); setDesignMode(false); setImageMode(true); setToast("🎨 وضع الصورة شغال — وصف وغ Zin يرسم."); }
      else if (mode === "design") { setAgent(false); setImageMode(false); setDesignMode(true); setToast("✨ وضع التصميم شغال — وصف الواجهة."); }
      else if (mode === "agent") { setImageMode(false); setDesignMode(false); setAgent(true); setToast("🤖 وضع العميل شغال — التيم يخطط وينفذ."); }
      else { setAgent(false); setDesignMode(false); setImageMode(false); setToast("رجعنا للوضع العادي."); }
    },
    onExit: () => {
      setJarvis(false);
      setToast("🎙️ JARVIS وقف — رجعنا للمحادثة العادية.");
    },
  });
  const speakRef = useRef(jarvisCtl.speak);
  speakRef.current = jarvisCtl.speak;

  /* أول مرة تفعّل JARVIS : نزرعو الأجوبات القديمة كـ «متقراية" باش مايعاودش يقراهم كلهوم، ونسلّمو بجملة وحدة قصيرة */
  const jarvisGreetedRef = useRef(false);
  useEffect(() => {
    if (!jarvis) {
      jarvisGreetedRef.current = false;
      return;
    }
    for (const turn of turns) {
      if (turn.role === "assistant" && turn.id) spokenRef.current.add(turn.id);
    }
    if (!jarvisGreetedRef.current) {
      jarvisGreetedRef.current = true;
      speakRef.current("أهلاً — أنا زين. واخا، قول الطلب ديالك ونسمعك. و « وقف » باش تسد الوضع.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jarvis]);

  /* كل جواب جديد كيوصل وهو JARVIS مفعّل : Zin كيقراه بصوت (التصميم/الصورة كيختصر بجملة برك) */
  useEffect(() => {
    if (!jarvis) return;
    for (const turn of turns) {
      if (turn.role !== "assistant" || turn.pending || !turn.id) continue;
      if (spokenRef.current.has(turn.id)) continue;
      spokenRef.current.add(turn.id);
      if (turn.error) speakRef.current("وقع مشكل — شوف المحادثة.");
      else if (turn.design) speakRef.current("التصميم جاهز — تشوفو فالمحادثة، وتقدر تحملو HTML و PDF.");
      else if (turn.picture) speakRef.current("الصورة ولات واجدة — شوفها فالمحادثة.");
      else if (turn.interrupt) speakRef.current("Zin وقف يسولك قبل ما يكتب — شوف المحادثة.");
      else if (turn.content) speakRef.current(turn.content);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turns, jarvis]);

  /* 🎨 وضع الصورة : يبعت للسلسلة ديال الصور (/api/router/media — FLUX/Gemini/إلخ) ويعرض النتيجة فالمحادثة */
  async function imageFlow(question: string, pendingId: string) {
    try {
      const res = await fetch("/api/router/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "image", prompt: question, ratio: "1:1" }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; model?: string; note?: string; error?: string };
      if (!res.ok) {
        const msg =
          res.status === 401
            ? "الصور تحتاج حساب — سجّل مجاناً وتعاود."
            : res.status === 429 || res.status === 402
              ? data.error ?? "نفذت الحصة ديال الصور الآن — عاود من بعد."
              : data.error ?? `فشل توليد الصورة (${res.status})`;
        patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: msg }));
        return;
      }
      if (!data.url) {
        patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: "ما رجعاتش شي صورة — عاود المحاولة." }));
        return;
      }
      patchTurn(pendingId, (t) => ({
        ...t,
        pending: false,
        status: undefined,
        content: `🎨 ${data.model ?? "الصورة واجدة"}`,
        picture: { url: data.url!, model: data.model, note: data.note },
      }));
    } catch {
      patchTurn(pendingId, (t) => ({ ...t, pending: false, status: undefined, error: "انقطع الاتصال — عاود المحاولة." }));
    }
  }

  const welcome = turns.length === 0;

  return (
    <div className="cpb" data-testid="zin-copilot">
      {/* ─── top bar ─── */}
      <header className="cpb-top">
        <Link href="/" className="cpb-brand" aria-label="Zin — retour au site">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/copilot/zin-192.png" alt="Zin" width={34} height={34} />
          <span>
            <b>Zin copilot</b>
            <span>copilote IA — peut se tromper</span>
          </span>
        </Link>
        <div className="cpb-top-actions">
          {installEvt && (
            <button type="button" className="cpb-install" onClick={() => void install()} data-testid="copilot-install">
              ⬇ Installer
            </button>
          )}
          {!isStandalone && (
            <Link href="/" className="cpb-iconbtn" aria-label="Retour au site" title="Retour au site">
              ⌂
            </Link>
          )}
        </div>
      </header>

      {/* ─── main ─── */}
      <main className="cpb-main" ref={threadRef}>
        {welcome ? (
          <div className="cpb-col">
            <section className="cpb-hero">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="cpb-orb" src="/copilot/zin-512.png" alt="Zin" width={96} height={96} />
              <h1>
                Ton <b>copilote</b> IA,<br />toujours dans ta poche.
              </h1>
              <p>Voix ou texte — Darija, français, English.<br />Zin cherche sur le web et répond.</p>
            </section>

            {/* big mic — the blue circle */}
            <div className="cpb-mic-wrap">
              <ChatMic
                guest={!me}
                disabled={busy}
                className="cpb-mic-big-host"
                onText={(spoken) => setInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${spoken}` : spoken))}
                onSend={(spoken) => {
                  setInput("");
                  void send(spoken);
                }}
              />
            </div>
            <p className="cpb-mic-hint">Touche le micro et parle — Darija, français, English</p>

            {isIos && !isStandalone && (
              <p className="cpb-ios-hint">📱 iPhone : Partager ⬆ puis « Sur l&apos;écran d&apos;accueil » — Zin s&apos;installe comme une vraie app.</p>
            )}

            {/* ideas */}
            <div className="cpb-ideas">
              <p className="cpb-ideas-label">Des idées pour commencer</p>
              <div className="cpb-chip-grid">
                {IDEAS.map((idea) => (
                  <button key={idea.text} type="button" className="cpb-chip" onClick={() => void send(idea.text)} disabled={busy}>
                    <span className="cpb-chip-ic" aria-hidden>{idea.icon}</span>
                    <span>{idea.text}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="cpb-col cpb-thread" aria-live="polite">
            {turns.map((turn, i) => (
              <div key={i} className={turn.role === "user" ? "cpb-msg cpb-msg--me" : turn.error ? "cpb-msg cpb-msg--err" : "cpb-msg cpb-msg--zin"}>
                {turn.images?.map((url, j) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={j} className="cpb-attach-thumb" src={url} alt="pièce jointe" />
                ))}
                {turn.picture && (
                  <a href={turn.picture.url} target="_blank" rel="noreferrer" className="cpb-gen" title="فتح الصورة بالحجم الكامل">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="cpb-gen-img" src={turn.picture.url} alt="صورة مولّدة بـ Zin" loading="lazy" />
                    <span className="cpb-gen-note">{turn.picture.model} · {turn.picture.note}</span>
                  </a>
                )}
                {turn.agentPhases && (
                  <div className="cpb-agent" aria-label="Trace de l'équipe d'agents">
                    <div className="cpb-agent-phases" aria-hidden>
                      {PHASES.map((phase) => {
                        const done = turn.agentPhases?.includes(phase.id);
                        const current = turn.currentNode ? NODE_PHASE[turn.currentNode] === phase.id : false;
                        return (
                          <span key={phase.id} className="cpb-agent-phase" data-state={current ? "current" : done ? "done" : "idle"}>{phase.label}</span>
                        );
                      })}
                    </div>
                    {turn.agentTrace?.map((step, stepIndex) => (
                      <div key={stepIndex} className="cpb-agent-step">
                        <span className="cpb-agent-dot" aria-hidden />
                        <span className="cpb-agent-step-label">{step.label}</span>
                        {typeof step.ms === "number" && <span className="cpb-agent-ms">{(step.ms / 1000).toFixed(1)}s</span>}
                      </div>
                    ))}
                    {turn.agentTools?.map((tool, toolIndex) => (
                      <div key={toolIndex} className="cpb-agent-tool">
                        <span aria-hidden>{tool.ok ? "✓" : "✕"}</span> {tool.name}
                        <span className="cpb-agent-ms"> · {(tool.ms / 1000).toFixed(1)}s{tool.summary ? ` · ${tool.summary.slice(0, 80)}` : ""}</span>
                      </div>
                    ))}
                  </div>
                )}
                {turn.interrupt && (
                  <div className="cpb-interrupt" role="group" aria-label="سؤال من الوكيل — واقف تسنى جوابك">
                    <p className="cpb-interrupt-q">⏸ {turn.interrupt.question}</p>
                    {turn.interrupt.detail && (
                      <details className="cpb-interrupt-draft">
                        <summary>شوف المسودة قبل ما تجاوب</summary>
                        <pre>{turn.interrupt.detail}</pre>
                      </details>
                    )}
                    <div className="cpb-interrupt-actions">
                      {turn.interrupt.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className="cpb-interrupt-btn"
                          disabled={busy}
                          onClick={() => turn.id && void resumeAgent(turn.id, opt)}
                        >
                          {opt.toLowerCase() === "ship" ? "✓ ship — كمّل واكتب" : opt.toLowerCase() === "revise" ? "↻ revise — بدّل المسودة" : opt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {turn.design && (
                  <div className="cpb-design" data-testid="zin-design-artifact">
                    <iframe className="cpb-design-frame" title="Zin Design — المعاينة" sandbox="" srcDoc={turn.design.html} />
                    <div className="cpb-design-bar">
                      <span className="cpb-design-note">{turn.design.model ?? "Zin Design"}</span>
                      <button type="button" className="cpb-speak" onClick={() => downloadDesign(turn.design!.html)}>⬇ HTML</button>
                      <button type="button" className="cpb-speak" onClick={() => void navigator.clipboard?.writeText(turn.design!.html).catch(() => undefined)}>📋 Copy</button>
                      <button type="button" className="cpb-speak" onClick={() => printDesign(turn.design!.html)}>🖨 PDF</button>
                      <button type="button" className="cpb-speak" onClick={() => openDesign(turn.design!.html)}>↗ فتح</button>
                    </div>
                  </div>
                )}
                {turn.pending && !turn.content
                  ? (
                    <span className="cpb-status">
                      <span className="cpb-dots"><i>●</i><i>●</i><i>●</i></span>
                      {turn.status ?? "Zin répond…"}
                    </span>
                  )
                  : turn.error ?? turn.content}
                {turn.role === "assistant" && !turn.pending && !turn.error && (turn.picture || turn.content) && (
                  <div className="cpb-msg-meta">
                    {turn.picture ? (
                      <>
                        <a className="cpb-speak" href={turn.picture.url} download target="_blank" rel="noreferrer">⬇ Télécharger</a>
                        <button type="button" className="cpb-speak" onClick={() => void shareAnswer(turn.picture!.url)}>📤 Partager</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="cpb-speak" onClick={() => speak(turn.content)}>🔊 Lire</button>
                        <button type="button" className="cpb-speak" onClick={() => void navigator.clipboard?.writeText(turn.content).catch(() => undefined)}>📋 Copier</button>
                        <button type="button" className="cpb-speak" onClick={() => void shareAnswer(turn.content)}>📤 Partager</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
            {!busy && (
              <div className="cpb-clear-row">
                <button type="button" className="cpb-clear" onClick={clearConversation}>Effacer la conversation</button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ─── bottom : tone + pending images + composer ─── */}
      <div className="cpb-bottom">
        {offline && (
          <p className="cpb-offline" role="alert">📡 Hors connexion — Zin a besoin du réseau pour répondre.</p>
        )}
        {/* tone segmented control */}
        <div className="cpb-tone" role="group" aria-label="Style de réponse">
          {TONE_LABEL.map((t) => (
            <button key={t.id} type="button" data-on={tone === t.id ? "1" : "0"} aria-pressed={tone === t.id} onClick={() => setTone(t.id)}>
              <small>{t.small}</small>
              <b>{t.big}</b>
            </button>
          ))}
        </div>

        {/* pending images */}
        {pendingImages.length > 0 && (
          <div className="cpb-pending">
            {pendingImages.map((img) => (
              <div key={img.id} className="cpb-pending-item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="aperçu" />
                <button type="button" aria-label="Retirer l’image" onClick={() => setPendingImages((prev) => prev.filter((p) => p.id !== img.id))}>×</button>
              </div>
            ))}
          </div>
        )}

        {/* toast */}
        {toast && <p className="cpb-ios-hint" role="status" style={{ marginBottom: 8 }}>{toast}</p>}

        {/* 🎙️ JARVIS HUD — كيتبان غير فالوضع الصوتي */}
        {jarvis && (
          <div className={`cpb-jarvis cpb-jarvis--${jarvisCtl.state}`} role="status" aria-live="polite">
            <span className="cpb-jarvis-eq" aria-hidden="true"><i /><i /><i /><i /><i /></span>
            <span className="cpb-jarvis-text">
              {jarvisCtl.state === "idle" && <>🎙️ JARVIS — قول <b>« {JARVIS_WAKE_HINT} »</b> وطلبك</>}
              {jarvisCtl.state === "engaged" && <>🎧 سمعت — قول الطلب…</>}
              {jarvisCtl.state === "speaking" && <>🔊 Zin كيهضر…</>}
              {jarvisCtl.state === "off" && <>🎙️ Zin JARVIS</>}
            </span>
            {!jarvisCtl.supported && <span className="cpb-jarvis-warn">المتصفح ما عطش التعرف على الصوت — جرّب Chrome/Edge</span>}
            <button type="button" className="cpb-jarvis-stop" onClick={() => setJarvis(false)} aria-label="وقف JARVIS">
              ✕ وقف
            </button>
          </div>
        )}

        {/* composer */}
        <form
          className="cpb-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {/* image attach */}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void onPickImage(e)} aria-hidden />
          <button
            type="button"
            className="cpb-attach"
            aria-pressed={imageMode}
            aria-label={imageMode ? "Mode image activé — Zin يرسم" : "Activer le mode image (Zin يرسم)"}
            title={imageMode ? "Mode image activé — Zin يرسم بدل ما يجاوب" : "Mode image : اكتب وصف الصورة وغ Zin يرسمها (بحال Bing Image Creator)"}
            onClick={() => {
              setAgent(false);
              setDesignMode(false);
              setImageMode((v) => !v);
            }}
            style={imageMode ? { borderColor: "#f0b429", color: "#ffd97a", background: "rgba(240,180,41,0.16)" } : undefined}
          >
            🎨
          </button>
          <button
            type="button"
            className="cpb-attach"
            aria-pressed={designMode}
            aria-label={designMode ? "Zin Design فعال" : "Zin Design — فعّل وضع التصميم"}
            title={designMode ? "Zin Design شغال — صف الواجهة وق Zin يرجع HTML كامل (prompt → design → refine)" : "Zin Design: وصف الواجهة (landing, dashboard, menu…) → HTML كامل self-contained يتعرض هنا — refine بالمحادثة و export HTML/PDF"}
            onClick={() => {
              setAgent(false);
              setImageMode(false);
              setDesignMode((v) => !v);
            }}
            style={designMode ? { borderColor: "#d1fe17", color: "#d1fe17", background: "rgba(209,254,23,0.13)" } : undefined}
          >
            ✨
          </button>
          <button type="button" className="cpb-attach" aria-label="Joindre une image" title="Joindre une image" onClick={() => (me ? fileRef.current?.click() : setToast("Connecte-toi pour joindre une image."))}>
            📷
          </button>
          <button
            type="button"
            className="cpb-attach"
            aria-pressed={agent}
            aria-label={agent ? "Mode agent actif" : "Activer le mode agent"}
            title={agent ? "وضع العميل شغال — التيم كيخطط وينفذ ويوقف يسولك قبل ما يكتب" : "وضع العميل: تيم الوكلاء يخطط وينفذ على هدفك (بحال Managed Agents) — يوقف يسولك قبل الجواب النهائي"}
            onClick={() => {
              setImageMode(false);
              setDesignMode(false);
              setAgent((v) => !v);
            }}
            style={agent ? { borderColor: "#ff8a3c", color: "#ffb066", background: "rgba(255,138,60,0.14)" } : undefined}
          >
            🤖
          </button>
          <button
            type="button"
            className="cpb-attach"
            aria-pressed={jarvis}
            aria-label={jarvis ? "JARVIS شغال — وقف الوضع الصوتي" : "Zin JARVIS — الوضع الصوتي hands-free"}
            title={jarvis ? "JARVIS شغال — « يا زين » وطلبك · « وقف » للخروج (Chrome/Edge)" : "Zin JARVIS: Zin كيسمع بلا ضغاط — قول « يا زين » وطلبك؛ الأجوبات كيقراهم بصوت. أوامر: وضع الصورة/التصميم/الوكيل/العادي · وقف"}
            onClick={() => {
              if (!jarvis && typeof window !== "undefined" && !("SpeechRecognition" in window || "webkitSpeechRecognition" in window)) {
                setToast("هاد المتصفح ما كيدعمش التعرف على الصوت — جرّب Chrome أو Edge.");
                return;
              }
              setJarvis((v) => !v);
            }}
            style={jarvis ? { borderColor: "#c084fc", color: "#e9c2ff", background: "rgba(192,132,252,0.16)" } : undefined}
          >
            🎙️
          </button>
          <button
            type="button"
            className="cpb-attach"
            aria-pressed={web}
            aria-label={web ? "Recherche web activée" : "Recherche web désactivée"}
            title={web ? "Web activé — Zin cherche sur Internet" : "Web désactivé"}
            onClick={() => setWeb((v) => !v)}
            style={web ? { borderColor: "#3b82f6", color: "#8ec5ff", background: "rgba(59,130,246,0.14)" } : undefined}
          >
            🌐
          </button>
          <textarea
            ref={inputRef}
            className="cpb-input"
            rows={1}
            placeholder="Pose ta question…"
            aria-label="Écris ta question"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <ChatMic
            guest={!me}
            disabled={busy}
            className="cpb-attach cpb-composer-mic"
            onText={(spoken) => setInput((prev) => (prev.trim() ? `${prev.trimEnd()} ${spoken}` : spoken))}
            onSend={(spoken) => void send(spoken)}
          />
          <button type="submit" className="cpb-send" disabled={busy || (!input.trim() && pendingImages.length === 0)} aria-label="Envoyer">
            ↑
          </button>
        </form>

        <p className="cpb-fineprint">
          Zin peut faire des erreurs — vérifie les réponses importantes. <Link href="/managed-agents">🤖 كيف يخدم الوكيل</Link> · <Link href="/design-skills">✨ مهارات التصميم</Link> · <Link href="/realisateur">🎬 Zin Réalisateur</Link>{" "}
          {!me && (
            <>
              3 questions gratuites. <Link href="/signup">Compte gratuit</Link> pour les modèles complets et l’image. · <Link href="/login">Connexion</Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
