"use client";

/* L'assistant du coin — le Site Agent de Zin, à la place de l'ancien « Ask Zin ».
 *
 * Il ne connaît que notre site : sa connaissance est construite côté serveur
 * depuis les catalogues du site lui-même (pages et offres), donc il « apprend »
 * chaque page ajoutée sans qu'on lui réécrive son prompt. Il répond en FR, EN,
 * AR et darija (il suit la langue du visiteur), et il est vocal : microphone
 * (reconnaissance du navigateur, fr/ar/en) et lecture à voix haute des réponses
 * (synthèse du navigateur — aucun coût, aucun envoi d'audio).
 * Sur /chat et /agent il se lève au-dessus des barres existantes ; sur /login
 * et /signup il disparaît (un chat flottant sur un formulaire est un piège). */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { RichText } from "@/router-ui/rich-text";
import { CHAT_PREFILL_KEY } from "@/router-ui/prefill";

import { Icons } from "./icons";

import "./shell.css";

type Line = { id: string; role: "you" | "zin"; text: string; pending?: boolean; error?: boolean };
type Lang = "fr" | "ar" | "en";

const HIDDEN_ON = ["/login", "/signup"];
const LIFTED_ON = ["/agent", "/chat", "/code"];
const KEY = "zin:mini-chat";
const REC_LANG: Record<Lang, string> = { fr: "fr-FR", ar: "ar-MA", en: "en-US" };

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

/* Phase 2 — l'assistant ne génère pas lui-même dans le coin : il DÉTECTE une
 * demande de génération (règle déterministe, FR/AR/EN/darija) et propose un
 * bouton qui ouvre l'atelier réel (/chat) avec la demande pré-remplie dans le
 * bon mode. La génération s'exécute là-bas, par l'outil réel — jamais ici. */
type GenAction =
  | { kind: "chat"; mode: "image" | "video" | "film" | "site"; task: string }
  | { kind: "page"; href: "/voice"; task: string };

const GEN_VERB = /(génère|genere|générer|generer|crée|cree|créer|creer|veux|voudrais|fais|faire|dessine|dessiner|produis|produire|generate|create|make|draw|design|want|أريد|اريد|اصنع|أنشئ|انشئ|صمم|بغيت|صاوب|دير)/i;

function detectGen(text: string): GenAction | null {
  if (!GEN_VERB.test(text)) return null;
  const t = text.toLowerCase();
  if (/(voix|voice|audio|vocal|تعليق صوتي|صوت|تسجيل صوتي)/i.test(t)) return { kind: "page", href: "/voice", task: text };
  if (/\bfilm\b|movie|فيلم/.test(t)) return { kind: "chat", mode: "film", task: text };
  if (/(vidéo|video|clip|animation|فيديو|مقطع)/.test(t)) return { kind: "chat", mode: "video", task: text };
  if (/(image|photo|logo|dessin|affiche|poster|صورة|شعار|صور|رسمة)/.test(t)) return { kind: "chat", mode: "image", task: text };
  if (/(site web|website|site|application|موقع|تطبيق)/.test(t)) return { kind: "chat", mode: "site", task: text };
  return null;
}

/* Phase 3 — devis réel : la demande part vers POST /api/quote (prix du
 * catalogue uniquement, référence ZN-…, écrite en base si elle est connectée).
 * L'assistant ne confirme JAMAIS un envoi que l'API n'a pas confirmé. */
const QUOTE_INTENT = /(devis|quote|طلب عرض|عرض سعر|بغيت نطلب|اطلب خدمة|demander un devis|get a quote)/i;

type QuoteService = { id: string; name: string; priceLine: string };

const QUOTE_LABEL: Record<Lang, { devis: string; humain: string; service: string; name: string; contact: string; need: string; send: string; sending: string }> = {
  fr: { devis: "📋 Devis", humain: "🧑 Humain", service: "Prestation (prix catalogue)", name: "Votre nom", contact: "E-mail ou téléphone", need: "Votre besoin, en une phrase", send: "Envoyer la demande", sending: "Envoi…" },
  ar: { devis: "📋 عرض سعر", humain: "🧑 إنسان", service: "الخدمة (سعر الكتالوج)", name: "اسمك", contact: "البريد أو الهاتف", need: "حاجتك في جملة واحدة", send: "إرسال الطلب", sending: "جارٍ الإرسال…" },
  en: { devis: "📋 Quote", humain: "🧑 Human", service: "Service (catalogue price)", name: "Your name", contact: "Email or phone", need: "What you need, in one sentence", send: "Send the request", sending: "Sending…" },
};

const GEN_LABEL: Record<Lang, { chat: Record<string, string>; voice: string; hint: string }> = {
  fr: { chat: { image: "Générer une image", video: "Générer une vidéo", film: "Générer un film", site: "Créer le site" }, voice: "Ouvrir le studio voix", hint: "dans l'atelier, demande pré-remplie" },
  ar: { chat: { image: "إنشاء صورة", video: "إنشاء فيديو", film: "إنشاء فيلم", site: "إنشاء الموقع" }, voice: "فتح استوديو الصوت", hint: "في الورشة، الطلب مُعبّأ مسبقاً" },
  en: { chat: { image: "Generate an image", video: "Generate a video", film: "Generate a film", site: "Build the site" }, voice: "Open the voice studio", hint: "in the workshop, request pre-filled" },
};

/* Le texte lu à voix haute : pas de markdown, pas d'URL, des phrases. */
function spoken(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*#_`>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
}

export function MiniChat() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<Lang>("fr");
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [genAction, setGenAction] = useState<GenAction | null>(null);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [qServices, setQServices] = useState<QuoteService[]>([]);
  const [qService, setQService] = useState("");
  const [qName, setQName] = useState("");
  const [qContact, setQContact] = useState("");
  const [qNeed, setQNeed] = useState("");
  const [qBusy, setQBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const recognition = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved) setLines((JSON.parse(saved) as Line[]).filter((line) => !line.pending).slice(-12));
    } catch { /* cache cassé : on repart à vide */ }
  }, []);
  useEffect(() => {
    if (!lines.length) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(lines.slice(-12)));
    } catch { /* stockage plein/bloqué : le chat vit en mémoire */ }
  }, [lines]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open ]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [lines, open]);
  useEffect(() => () => {
    recognition.current?.stop();
    window.speechSynthesis?.cancel();
  }, []);

  const speak = useCallback((text: string, inLang: Lang) => {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(spoken(text));
      utter.lang = REC_LANG[inLang];
      const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(inLang));
      if (voice) utter.voice = voice;
      synth.speak(utter);
    } catch { /* pas de synthèse sur ce navigateur */ }
  }, []);

  const launchGen = useCallback(() => {
    if (!genAction) return;
    if (genAction.kind === "chat") {
      try {
        sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text: genAction.task, mode: genAction.mode, send: false }));
      } catch { /* stockage bloqué : l'atelier s'ouvrira vide, la demande reste visible dans le fil */ }
      setOpen(false);
      router.push("/chat");
    } else {
      setOpen(false);
      router.push(genAction.href);
    }
  }, [genAction, router]);

  const openQuote = useCallback((prefillNeed?: string) => {
    setQuoteOpen(true);
    if (prefillNeed) setQNeed((current) => current || prefillNeed);
    if (!qServices.length) {
      fetch("/api/quote")
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { services?: QuoteService[] } | null) => {
          if (data?.services?.length) {
            setQServices(data.services);
            setQService((current) => current || data.services![0].id);
          }
        })
        .catch(() => { /* le formulaire montrera son erreur à l'envoi, pas avant */ });
    }
  }, [qServices.length]);

  const submitQuote = useCallback(async () => {
    if (qBusy) return;
    setQBusy(true);
    try {
      const response = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service: qService, name: qName, contact: qContact, need: qNeed }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok: true; ref: string; serviceName: string; priceLine: string; next: string[] }
        | { ok: false; error: string; draft?: string }
        | null;
      if (data && "ok" in data && data.ok) {
        setLines((current) => [...current, { id: uid(), role: "zin", text: `✅ Demande envoyée — référence **${data.ref}**\n${data.serviceName} · ${data.priceLine}\n${data.next.join("\n")}` }]);
        setQuoteOpen(false);
      } else {
        const reason = data && "error" in data ? data.error : `Le service ne répond pas (${response.status}).`;
        const draftLine = data && "draft" in data && data.draft ? `\n\nTexte à envoyer via [Support](/support) :\n${data.draft}` : "";
        setLines((current) => [...current, { id: uid(), role: "zin", error: true, text: `❌ ${reason}${draftLine}` }]);
      }
    } catch {
      setLines((current) => [...current, { id: uid(), role: "zin", error: true, text: "❌ La connexion a coupé — la demande n'a PAS été envoyée. Réessayez." }]);
    } finally {
      setQBusy(false);
    }
  }, [qBusy, qService, qName, qContact, qNeed]);

  const send = useCallback(async (raw?: string, fromVoice = false) => {
    const task = (raw ?? draft).trim();
    if (!task || busy) return;
    setDraft("");
    setGenAction(detectGen(task));
    if (QUOTE_INTENT.test(task)) openQuote(task);
    setBusy(true);
    const mine: Line = { id: uid(), role: "you", text: task };
    const answer: Line = { id: uid(), role: "zin", text: "", pending: true };
    const history = lines.filter((line) => !line.pending).slice(-8);
    setLines((current) => [...current, mine, answer]);
    const patch = (change: Partial<Line>) =>
      setLines((current) => current.map((line) => (line.id === answer.id ? { ...line, ...change } : line)));
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            ...history.map((line) => ({ role: line.role === "you" ? "user" as const : "assistant" as const, content: line.text })),
            { role: "user" as const, content: fromVoice ? `${task}\n(Réponds court, ta réponse sera lue à voix haute.)` : task },
          ],
        }),
      });
      const data = (await response.json().catch(() => null)) as { text?: string; error?: string } | null;
      if (!response.ok || !data?.text) {
        patch({ pending: false, error: true, text: data?.error ?? `Le service ne répond pas (${response.status}).` });
        return;
      }
      patch({ pending: false, text: data.text });
      if (voiceOut || fromVoice) speak(data.text, lang);
    } catch {
      patch({ pending: false, error: true, text: "La connexion a coupé — réessayez." });
    } finally {
      setBusy(false);
    }
  }, [busy, draft, lines, lang, speak, voiceOut, openQuote]);

  const toggleMic = useCallback(() => {
    if (listening) {
      recognition.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = (window as unknown as { SpeechRecognition?: new () => never; webkitSpeechRecognition?: new () => never }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: new () => never }).webkitSpeechRecognition;
    if (!Ctor) {
      setLines((current) => [...current, { id: uid(), role: "zin", text: lang === "ar" ? "المتصفح ديالك ما فيهش التعرف على الصوت — كتب سؤالك." : lang === "en" ? "Your browser has no voice recognition — please type your question." : "Votre navigateur n'a pas de reconnaissance vocale — écrivez votre question." }]);
      return;
    }
    try {
      const rec = new (Ctor as new () => {
        lang: string; interimResults: boolean; maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onend: (() => void) | null; onerror: (() => void) | null;
        start: () => void; stop: () => void;
      })();
      rec.lang = REC_LANG[lang];
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const said = event.results[0]?.[0]?.transcript?.trim() ?? "";
        setListening(false);
        if (said) void send(said, true);
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      recognition.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  }, [lang, listening, send]);

  const matches = (list: string[]) => list.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (matches(HIDDEN_ON)) return null;
  const lifted = matches(LIFTED_ON);

  const chips: Record<Lang, string[]> = {
    fr: ["Quels agents avez-vous ?", "Combien coûte un site web ?", "Comment créer un compte ?"],
    ar: ["ما هي خدماتكم؟", "كيف أنشئ حساباً؟", "أريد وكيلاً لواتساب"],
    en: ["What can this site do?", "How much is a website?", "Which agent for WhatsApp leads?"],
  };

  return (
    <div className="zn-mini" data-open={open} data-lift={lifted ? "true" : "false"}>
      {open ? (
        <section className="zn-mini-panel" aria-label="Assistant du site">
          <header className="zn-mini-head">
            <span className="zn-mini-dot" />
            <strong>Assistant Zin</strong>
            <span className="zn-mini-sub">Site Agent · connaît ce site</span>
            <span className="zn-mini-langs" role="group" aria-label="Langue vocale">
              {(["fr", "ar", "en"] as Lang[]).map((l) => (
                <button key={l} type="button" className={lang === l ? "zn-mini-lang zn-mini-lang--on" : "zn-mini-lang"} onClick={() => setLang(l)} aria-pressed={lang === l}>
                  {l.toUpperCase()}
                </button>
              ))}
            </span>
            <button
              type="button"
              className={voiceOut ? "zn-mini-x zn-mini-x--on" : "zn-mini-x"}
              aria-label={voiceOut ? "Couper la lecture vocale" : "Lire les réponses à voix haute"}
              title={voiceOut ? "Lecture vocale activée" : "Lire les réponses à voix haute"}
              onClick={() => { setVoiceOut((v) => !v); if (voiceOut) window.speechSynthesis?.cancel(); }}
            >
              {voiceOut ? "🔊" : "🔇"}
            </button>
            <button type="button" className="zn-mini-x" aria-label="Fermer" onClick={() => setOpen(false)}>
              <Icons.close />
            </button>
          </header>
          <div className="zn-mini-body" ref={scroller}>
            {!lines.length ? (
              <div className="zn-mini-hint">
                <p>{lang === "ar" ? "اسألني عن هذا الموقع: الخدمات، الأسعار، الوكلاء، وكيف تبدأ. أكتب أو تكلّم 🎙️" : lang === "en" ? "Ask me about this site: services, prices, agents, how to start. Type or speak 🎙️" : "Demandez-moi ce que fait ce site : services, prix, agents, par où commencer. Écrivez ou parlez 🎙️"}</p>
                <div className="zn-mini-chips">
                  {chips[lang].map((idea) => (
                    <button key={idea} type="button" className="zn-mini-chip" onClick={() => void send(idea)}>
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {lines.map((line) => (
              <div key={line.id} className={`zn-mini-line zn-mini-${line.role}`} data-error={line.error ? "true" : undefined}>
                {line.text ? (
                  <div className="zn-mini-md">
                    <RichText text={line.text} />
                  </div>
                ) : line.pending ? (
                  <p className="zn-mini-wait">…</p>
                ) : null}
                {line.role === "zin" && line.text && !line.error ? (
                  <button type="button" className="zn-mini-speak" onClick={() => speak(line.text, lang)} aria-label="Écouter cette réponse">🔊 écouter</button>
                ) : null}
              </div>
            ))}
          </div>
          <div className="zn-mini-actions">
            <button type="button" className="zn-mini-action" onClick={() => (quoteOpen ? setQuoteOpen(false) : openQuote())}>
              {QUOTE_LABEL[lang].devis}
            </button>
            <a className="zn-mini-action" href="/support" title="Parler à un humain — page Support">
              {QUOTE_LABEL[lang].humain}
            </a>
          </div>
          {quoteOpen ? (
            <form
              className="zn-mini-quote"
              onSubmit={(event) => {
                event.preventDefault();
                void submitQuote();
              }}
            >
              <label>
                {QUOTE_LABEL[lang].service}
                <select value={qService} onChange={(event) => setQService(event.target.value)} required>
                  {qServices.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name} — {service.priceLine}
                    </option>
                  ))}
                </select>
              </label>
              <input value={qName} onChange={(event) => setQName(event.target.value)} placeholder={QUOTE_LABEL[lang].name} required minLength={2} />
              <input value={qContact} onChange={(event) => setQContact(event.target.value)} placeholder={QUOTE_LABEL[lang].contact} required minLength={6} />
              <textarea rows={2} value={qNeed} onChange={(event) => setQNeed(event.target.value)} placeholder={QUOTE_LABEL[lang].need} required minLength={10} />
              <button type="submit" className="zn-mini-gen-go" disabled={qBusy || !qServices.length}>
                {qBusy ? QUOTE_LABEL[lang].sending : QUOTE_LABEL[lang].send}
              </button>
            </form>
          ) : null}
          {genAction ? (
            <div className="zn-mini-gen">
              <button type="button" className="zn-mini-gen-go" onClick={launchGen}>
                🚀 {genAction.kind === "chat" ? GEN_LABEL[lang].chat[genAction.mode] : GEN_LABEL[lang].voice}
                <small>{GEN_LABEL[lang].hint}</small>
              </button>
              <button type="button" className="zn-mini-gen-x" aria-label="Ignorer" onClick={() => setGenAction(null)}>
                <Icons.close />
              </button>
            </div>
          ) : null}
          <form
            className="zn-mini-form"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <button
              type="button"
              className={listening ? "zn-mini-send zn-mini-mic zn-mini-mic--on" : "zn-mini-send zn-mini-mic"}
              aria-label={listening ? "Arrêter le micro" : "Parler (FR, AR, EN)"}
              title="Parler — FR · AR · EN"
              onClick={toggleMic}
            >
              {listening ? "⏺" : "🎙️"}
            </button>
            <textarea
              ref={input}
              rows={1}
              value={draft}
              placeholder={listening ? (lang === "ar" ? "…كنسمع" : lang === "en" ? "Listening…" : "Je vous écoute…") : lang === "ar" ? "اسأل عن الموقع…" : lang === "en" ? "Ask about this site…" : "Demandez sur ce site… (Entrée pour envoyer)"}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
                if (event.key === "Escape") setOpen(false);
              }}
            />
            <button type="submit" className="zn-mini-send" aria-label="Envoyer" disabled={busy || !draft.trim()}>
              <Icons.caret />
            </button>
          </form>
        </section>
      ) : null}
      <button
        type="button"
        className="zn-mini-fab"
        aria-label={open ? "Fermer l'assistant" : "Assistant du site — posez votre question"}
        title="Assistant du site"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <Icons.close /> : <Icons.chat />}
      </button>
    </div>
  );
}
