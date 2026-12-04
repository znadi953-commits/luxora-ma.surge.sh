"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { LIVE_AGENTS, getLiveAgent } from "./manifest";
import { transcribeAudio } from "@/voice-ui/audio";

type ChatMsg = { id: number; who: "user" | "agent"; agentId?: string; text: string; error?: boolean };

const EMOJI: Record<string, string> = {
  boss: "👑",
  devops: "🚀",
  guard: "🛡️",
  receptionniste: "☎️",
  qualite: "🔎",
  metrics: "📊",
  content: "🎬",
};

const BAR_COUNT = 22;

export function AgentsLiveRoom() {
  const [agentId, setAgentId] = useState("boss");
  const agent = getLiveAgent(agentId);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recStage, setRecStage] = useState("");
  const [status, setStatus] = useState<{ text: string; error?: boolean }>({ text: "" });
  const [speakingAgent, setSpeakingAgent] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const idRef = useRef(0);
  const startedRef = useRef(Date.now());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - startedRef.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!speakingAgent) {
      setLevel(0);
      return;
    }
    const timer = setInterval(() => setLevel(0.35 + Math.random() * 0.65), 90);
    return () => clearInterval(timer);
  }, [speakingAgent]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages]);

  const authHint = (message: string) =>
    /401|unauthor|sign[ -]?in|account/i.test(message) ? (
      <> — <a href="/account">سجّل دخولك من /account</a> وعاود المحاولة.</>
    ) : (
      ""
    );

  const speak = useCallback(async (text: string, speakerId: string) => {
    const target = getLiveAgent(speakerId);
    try {
      const response = await fetch("/api/voice/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ engine: "gemini", text, voice: target.voice, lang: "darija" }),
      });
      if (!response.ok) {
        const json = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `TTS failed (${response.status})`);
      }
      const url = URL.createObjectURL(await response.blob());
      const audio = new Audio(url);
      audioRef.current?.pause();
      audioRef.current = audio;
      setSpeakingAgent(speakerId);
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setSpeakingAgent((current) => (current === speakerId ? null : current));
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setSpeakingAgent((current) => (current === speakerId ? null : current));
      };
      await audio.play();
    } catch (error) {
      setSpeakingAgent(null);
      const message = error instanceof Error ? error.message : String(error);
      setStatus({ text: `الصوت ما خرجش: ${message}`, error: true });
    }
  }, []);

  const sendMessage = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      setStatus({ text: "" });
      setMessages((prev) => [...prev, { id: ++idRef.current, who: "user", text }]);
      setInput("");
      setBusy(true);
      try {
        const history = messages.slice(-8).map((m) => ({ role: m.who === "user" ? "user" : "assistant", content: m.text }));
        const response = await fetch("/api/live-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agent: agentId, text, history }),
        });
        const json = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };
        if (!response.ok || !json.reply) throw new Error(json.error || `Agent failed (${response.status})`);
        setMessages((prev) => [...prev, { id: ++idRef.current, who: "agent", agentId, text: json.reply! }]);
        void speak(json.reply, agentId);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setMessages((prev) => [...prev, { id: ++idRef.current, who: "agent", agentId, text: message, error: true }]);
        setStatus({ text: message, error: true });
      } finally {
        setBusy(false);
      }
    },
    [agentId, busy, messages, speak],
  );

  const toggleRecording = useCallback(async () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => event.data.size && chunksRef.current.push(event.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) {
          setRecStage("");
          return;
        }
        try {
          setRecStage("Whisper يسمع…");
          const transcript = await transcribeAudio(blob, { language: "darija", model: "fast", task: "transcribe" }, setRecStage);
          const heard = transcript.text.trim();
          setRecStage("");
          if (heard) await sendMessage(heard);
          else setStatus({ text: "مافهمتش الصوت — عاود جرّب.", error: true });
        } catch (error) {
          setRecStage("");
          const message = error instanceof Error ? error.message : String(error);
          setStatus({ text: `STT فشل: ${message}`, error: true });
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      setStatus({ text: "كنسمعك… دوّب الميكروفون مرة أخرى باش تسكت." });
    } catch {
      setStatus({ text: "المتصفح رفض الميكروفون — اسمح ليه من إعدادات الصفحة.", error: true });
    }
  }, [recording, sendMessage]);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  const speaking = speakingAgent === agent.id;
  const agentStyle = { ["--agent-color" as string]: agent.color, ["--agent-glow" as string]: agent.glow } as React.CSSProperties;
  const bars = useMemo(() => Array.from({ length: BAR_COUNT }, (_, i) => i), []);

  return (
    <div className="agents-live">
      <header className="al-top">
        <span className="al-live"><i />LIVE</span>
        <div className="al-title">
          Zin Live <b>— Agents de conduite d’activité technique</b>
          <small>سبعة وكلاء ديال النشاط التقني، خدامين دابا — حضيهم وخَيّر مين كيهدر</small>
        </div>
        <div className="al-top-spacer" />
        <div className="al-clock" aria-label="مدة الجلسة">⏱ {mm}:{ss}</div>
        <div className="al-obs"><b>OBS؟</b> Browser Source → افتح هاد الرابط مع جلسة دخولك، والبث كيمشي بلا ما تبان الشاشة ديالك.</div>
      </header>

      <main className="al-main">
        <section className={`al-hero${speaking ? "" : " idle"}`} style={agentStyle} aria-live="polite">
          {agent.boss ? <span className="al-hero-badge">👑 كبير الموقع</span> : null}
          <div className="al-hero-row">
            <div className="al-avatar" aria-hidden>{EMOJI[agent.id] ?? "🤖"}</div>
            <div>
              <div className="al-hero-name">{agent.nameFr}<small>{agent.nameAr}</small></div>
              <p className="al-hero-role">{agent.roleAr} · <span style={{ opacity: .8 }}>{agent.mission}</span></p>
              <div className="al-skills">{agent.skills.map((skill) => <span key={skill} className="al-skill">{skill}</span>)}</div>
            </div>
          </div>

          <div className="al-bars" aria-hidden>
            {bars.map((i) => (
              <span key={i} style={{ height: speaking ? `${4 + level * (10 + 22 * Math.abs(Math.sin(i * 1.7 + elapsed)))}px` : "3px" }} />
            ))}
          </div>

          {messages.length === 0 ? (
            <div className="al-starters">
              <p>جرّب واحد من هاد الأسئلة:</p>
              {agent.starters.map((starter) => (
                <button key={starter} type="button" className="al-starter" onClick={() => void sendMessage(starter)}>{starter}</button>
              ))}
            </div>
          ) : null}
        </section>

        <aside className="al-chat" aria-label="المحادثة مع الوكلاء">
          <div className="al-chat-head"><span>المحادثة الحيّة</span><b>{busy ? "… كيكتب" : speakingAgent ? "🔊 كيهدر" : "جاهز"}</b></div>
          <div className="al-messages" ref={scrollRef}>
            {messages.length === 0 ? (
              <div className="al-empty"><b>اختار وكيل وكلّم عليه.</b><br />بالصوت (الميكروفون) ولا بالكتابة — كيفاهم الدارجة والفرنسية والعربية.<br /><span style={{ opacity: .7 }}>الصوت مخدوم بـ Whisper + Gemini TTS.</span></div>
            ) : (
              messages.map((message) =>
                message.who === "user" ? (
                  <div key={message.id} className="al-msg user"><span className="al-msg-who">أنت</span>{message.text}</div>
                ) : (
                  <div key={message.id} className={`al-msg agent${message.error ? " err" : ""}`}>
                    <span className="al-msg-who">{getLiveAgent(message.agentId).nameAr} · {getLiveAgent(message.agentId).nameFr}</span>{message.text}
                  </div>
                ),
              )
            )}
          </div>
          <div className={`al-status${status.error ? " err" : ""}`} role="status">{recStage || status.text}{status.error ? authHint(status.text) : null}</div>
          <div className="al-inputrow">
            <button type="button" className={`al-mic${recording ? " rec" : ""}`} onClick={() => void toggleRecording()} disabled={busy && !recording} aria-label={recording ? "سكر الميكروفون" : "حُلّ الميكروفون"} title={recording ? "سكر الميكروفون" : "تكلّم"}>
              {recording ? "⏹" : "🎙️"}
            </button>
            <textarea
              className="al-input"
              rows={1}
              value={input}
              placeholder="اكتب سؤالك هنا… (Enter باش تصيفط)"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void sendMessage(input);
                }
              }}
            />
            <button type="button" className="al-send" onClick={() => void sendMessage(input)} disabled={busy || !input.trim()} aria-label="صيفط">➤</button>
          </div>
        </aside>
      </main>

      <nav className="al-grid" style={{ maxWidth: 1380, margin: "0 auto", padding: "0 22px 18px", width: "100%" }} aria-label="اختيار الوكيل">
        {LIVE_AGENTS.map((candidate) => {
          const active = candidate.id === agentId;
          const style = { ["--agent-color" as string]: candidate.color } as React.CSSProperties;
          return (
            <button key={candidate.id} type="button" className={`al-tile${active ? " on" : ""}`} style={style} onClick={() => setAgentId(candidate.id)} aria-pressed={active} title={`${candidate.nameAr} — ${candidate.roleFr}`}>
              {candidate.boss ? <span className="al-tile-boss" aria-hidden>👑</span> : null}
              <span className="al-tile-emoji" aria-hidden>{EMOJI[candidate.id] ?? "🤖"}</span>
              <span className="al-tile-name">{candidate.nameAr}</span>
            </button>
          );
        })}
      </nav>

      <footer className="al-foot">الوكلاء ما عندهمش كاميرا حقيقية — هادشي avatar حي يقرأ صوت الرد · النص بالدارجة/الفرنسية/العربية · صوت: Whisper (Groq) + Gemini TTS · العقل: الـ router الحر ديال السيت · حساب مطلوب للصوت (/account مجاني)</footer>
    </div>
  );
}
