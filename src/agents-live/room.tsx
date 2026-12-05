"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import Link from "next/link";

import { LIVE_AGENTS, type LiveAgent } from "./manifest";
import { DOMAIN_UI, agentCode } from "./studio-catalog";
import { CHAT_PREFILL_KEY } from "@/router-ui/prefill";
import { SKILLS, type Skill } from "./skills";
import { transcribeAudio } from "@/voice-ui/audio";

type ChatMsg = { id: number; who: "user" | "agent"; agentId?: string; text: string; error?: boolean; note?: boolean; trace?: { id: string; name: string; role: string; text: string; ms: number }[] };
type CallState = "idle" | "waiting" | "connected";

const ROBOT: Record<string, string> = {
  core: "/robots/zin-chef.webp",
  bureau: "/robots/bureau.webp",
  equipe: "/robots/equipe.webp",
  graphe: "/robots/graphe.webp",
  ouvrier: "/robots/ouvrier.webp",
  produit: "/robots/produit.webp",
  technique: "/robots/technique.webp",
};

function robotFor(agent: LiveAgent): string {
  if (agent.boss) return "/robots/zin-chef.webp";
  return ROBOT[agent.domain ?? "technique"] ?? "/robots/technique.webp";
}

/* Zin Chef — الروبوت الحقيقي (كونبوت): عينين «حياوات» — glow كتبع level ديال الصوت + blink عشوائي + translate مع السكرول */
function ZinChefRobot({ level, speaking }: { level: number; speaking: boolean }) {
  const [scrollY, setScrollY] = useState(0);
  const [closing, setClosing] = useState(false);
  const blinkTimer = useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => setScrollY(window.scrollY);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    let alive = true;
    let timer: number;
    const loop = () => {
      timer = window.setTimeout(() => {
        if (!alive) return;
        setClosing(true);
        blinkTimer.current = window.setTimeout(() => setClosing(false), 150);
        loop();
      }, 2400 + Math.random() * 2600);
    };
    loop();
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (blinkTimer.current) window.clearTimeout(blinkTimer.current);
    };
  }, []);

  const shift = Math.max(-6, Math.min(26, scrollY * 0.045));
  const eyesStyle = { transform: `translateY(${shift}px)`, "--lvl": level } as CSSProperties;

  return (
    <span className={`zinchef${speaking ? " zinchef--speaking" : ""}`} aria-hidden>
      <img className="zinchef-body" src="/robots/zin-chef.webp" alt="" width={176} height={264} />
      <span className={`zinchef-eyes${closing ? " closing" : ""}`} style={eyesStyle}>
        <span className="zinchef-eye zinchef-eye--l"><i className="zinchef-glow" /><i className="zinchef-lid" /></span>
        <span className="zinchef-eye zinchef-eye--r"><i className="zinchef-glow" /><i className="zinchef-lid" /></span>
      </span>
    </span>
  );
}

const BAR_COUNT = 22;
const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function genCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

/* ── routage automatique حسب المجال (طلب مـا معلومة: منو خبير فـهاذ المجال؟) ── */
const STOP_WORDS = new Set([
  "pour", "avec", "dans", "une", "des", "les", "que", "est", "sur", "par", "pas", "qui", "quoi", "toi", "moi", "nous", "vous", "leur", "donc", "mais", "plus", "como", "comment", "quand", "combien", "pourquoi",
  "bghit", "ana", "wahd", "li", "diali", "chi", "kayn", "ghadi", "wach", "3lach", "kifach", "chno", "bzaaf", "dima", "dima", "dyalk", "3ndi", "3lik", "3lina", "m3a", "f", "fi", "l", "dyal", "had",
]);

function normTokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u064B-\u0652]/g, "") /* التشكيل العربي */
    .split(/[^a-z0-9\u0600-\u06FF]+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

/** يقلب على أحسن وكيل لطلب حر — token overlap، واللي يفوز بأكتر كلمات كيتكلف. */
function matchAgent(text: string, pool: LiveAgent[]): LiveAgent | null {
  const tokens = normTokens(text);
  if (!tokens.length) return null;
  let best: LiveAgent | null = null;
  let bestHits = 0;
  for (const candidate of pool) {
    const keywords = candidate.keywords ?? [];
    let hits = 0;
    for (const raw of keywords) {
      const key = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u064B-\u0652]/g, "");
      if (key.length < 3) continue;
      if (tokens.some((token) => token === key || token.startsWith(key) || key.startsWith(token))) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = candidate;
    }
  }
  return bestHits > 0 ? best : null;
}

/* طلب خدمة؟ → الطلب كيتسلّم لـ chat نيشان (CHAT_PREFILL_KEY, send:true) */
const WORK_RE = /(بغيت|ابغي|بغيتني|صايبلي|صايب|صمّم|صميم|أنشئ|ابني|ابني ليا|دير ليا|ديرلي|دير|جهز|سولي|write|build|create|generate|coder|code[ -]?moi|fais[ -]?moi|make me|lance|crée|construis|génère|fabrique)/i;

function domainsPresentFn(pool: LiveAgent[]): string[] {
  const seen: string[] = [];
  for (const agent of pool) {
    const domain = agent.domain ?? "technique";
    if (!seen.includes(domain)) seen.push(domain);
  }
  return seen;
}

export function AgentsLiveRoom({ agents = LIVE_AGENTS }: { agents?: LiveAgent[] }) {
  const findAgent = useCallback((id: string | undefined) => agents.find((a) => a.id === id) ?? agents.find((a) => a.boss) ?? agents[0]!, [agents]);
  const [agentId, setAgentId] = useState<string>(agents.find((a) => a.boss)?.id ?? agents[0]?.id ?? "boss");
  const agent = findAgent(agentId);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recStage, setRecStage] = useState("");
  const [status, setStatus] = useState<{ text: string; error?: boolean }>({ text: "" });
  const [speakingAgent, setSpeakingAgent] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  /* screen watch («شوف شاشتي») */
  const [sharing, setSharing] = useState(false);
  const shareVideoRef = useRef<HTMLVideoElement | null>(null);
  const shareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const shareFramesRef = useRef(0);

  /* P2P call */
  const [callOpen, setCallOpen] = useState(false);
  const [callTab, setCallTab] = useState<"create" | "join">("create");
  const [roomCode, setRoomCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [callState, setCallState] = useState<CallState>("idle");
  const [callError, setCallError] = useState("");
  const [callElapsed, setCallElapsed] = useState(0);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pollRef = useRef<number | null>(null);
  const afterRef = useRef(0);
  const sideRef = useRef<"caller" | "callee" | null>(null);
  const roomRef = useRef("");
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const callStartedRef = useRef(0);

  /* Zin Live — التوسعة: فلتر المجال، التسليم للـ chat، كود الوكيل، والاتصال مع الوكيل */
  const [domainFilter, setDomainFilter] = useState<string>("all");
  /* ⚡ المهارات — dashboard بحال CONBOT + APIs حقيقية (Notion/Vercel) */
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [skillPanel, setSkillPanel] = useState<"notion" | "vercel" | null>(null);
  const [skillBusy, setSkillBusy] = useState(false);
  const [skillError, setSkillError] = useState("");
  const [notionQuery, setNotionQuery] = useState("");
  const [notionResults, setNotionResults] = useState<{ id: string; title: string; url: string; edited: string }[] | null>(null);
  const [notionTitle, setNotionTitle] = useState("");
  const [notionParent, setNotionParent] = useState("");
  const [vercelList, setVercelList] = useState<{ id: string; url: string; state: string; created: number; message: string }[] | null>(null);
  const [handoff, setHandoff] = useState<{ agent: string } | null>(null);
  const [dialOpen, setDialOpen] = useState(false);
  const [dialCode, setDialCode] = useState("");
  const [dialError, setDialError] = useState("");
  const [agentCall, setAgentCall] = useState<null | { id: string; stage: "ringing" | "live"; turns: { who: "me" | "agent"; text: string }[]; started: number }>(null);
  const [acRecording, setAcRecording] = useState(false);
  const [acBusy, setAcBusy] = useState(false);
  const [acElapsed, setAcElapsed] = useState(0);
  const acRecorderRef = useRef<MediaRecorder | null>(null);
  const acChunksRef = useRef<Blob[]>([]);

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
    if (callState !== "connected") return;
    const timer = setInterval(() => setCallElapsed(Math.floor((Date.now() - callStartedRef.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [callState]);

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
    const target = findAgent(speakerId);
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
  }, [findAgent]);

  const sendMessage = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy) return;
      setStatus({ text: "" });
      setMessages((prev) => [...prev, { id: ++idRef.current, who: "user", text }]);
      setInput("");
      setBusy(true);
      /* routage تلقائي حسب المجال — غير ماشي للكبير: الكبير كيولّي orchestrator (trace visible) */
      const currentAgent = agents.find((candidate) => candidate.id === agentId) ?? null;
      const routed = currentAgent?.boss ? null : matchAgent(text, agents);
      const activeId = routed?.id ?? agentId;
      try {
        const history = messages.slice(-8).map((m) => ({ role: m.who === "user" ? ("user" as const) : ("assistant" as const), content: m.text }));
        if (routed && routed.id !== agentId) {
          const domainAr = DOMAIN_UI[(routed.domain ?? "technique") as keyof typeof DOMAIN_UI]?.ar ?? "التقنية";
          setMessages((prev) => [...prev, { id: ++idRef.current, who: "agent", agentId: routed.id, text: `🎯 Routage حسب المجال: ${routed.nameAr} (${domainAr}) — كيتكلف بهاد الطلب.`, note: true }]);
        }
        const response = await fetch("/api/live-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ agent: activeId, text, history }),
        });
        const json = (await response.json().catch(() => ({}))) as { reply?: string; error?: string; trace?: { id: string; name: string; role: string; text: string; ms: number }[] };
        if (!response.ok || !json.reply) throw new Error(json.error || `Agent failed (${response.status})`);
        setMessages((prev) => [...prev, { id: ++idRef.current, who: "agent", agentId: activeId, text: json.reply!, trace: json.trace }]);
        void speak(json.reply, activeId);
        /* طلب خدمة؟ → نيشان لـ chat (send:true) */
        if (WORK_RE.test(text)) {
          try {
            sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text, send: true }));
            setHandoff({ agent: findAgent(activeId).nameFr });
          } catch {
            /* sessionStorage ماشي متاح — نتجاوزو التسليم بصمت */
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setMessages((prev) => [...prev, { id: ++idRef.current, who: "agent", agentId: activeId, text: message, error: true }]);
        setStatus({ text: message, error: true });
      } finally {
        setBusy(false);
      }
    },
    [agentId, agents, busy, messages, speak, findAgent],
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

  /* ── «شوف شاشتي» — sampled frame → Gemini vision ───────────────────── */
  const stopShare = useCallback(() => {
    if (shareTimerRef.current) window.clearInterval(shareTimerRef.current);
    shareTimerRef.current = null;
    const video = shareVideoRef.current;
    const stream = video?.srcObject instanceof MediaStream ? video.srcObject : null;
    stream?.getTracks().forEach((track) => track.stop());
    if (video) video.srcObject = null;
    setSharing(false);
    shareFramesRef.current = 0;
    setStatus({ text: "وقفت مشاركة الشاشة." });
  }, []);

  const captureFrame = useCallback(async () => {
    const video = shareVideoRef.current;
    const canvas = shareCanvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;
    if (shareFramesRef.current >= 40) {
      stopShare();
      setStatus({ text: "وصلتي للحد (40 لقطة) — عاود شارك الشاشة إذا بغيت تكمّل." });
      return;
    }
    shareFramesRef.current += 1;
    const width = 1280;
    const height = Math.max(2, Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * width));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const image = canvas.toDataURL("image/jpeg", 0.55);
    try {
      const response = await fetch("/api/live-vision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image, question: "Décris en une phrase en français ce que montre exactement cette capture d'écran — sans inventer." }),
      });
      const json = (await response.json().catch(() => ({}))) as { description?: string; error?: string };
      const currentAgent = findAgent(agentId);
      if (json.description) {
        setMessages((prev) => [...prev, { id: ++idRef.current, who: "agent", agentId: currentAgent.id, text: `👁 ${json.description}`, note: true }]);
      } else if (json.error) {
        setStatus({ text: `رؤية فشلت: ${json.error}`, error: true });
      }
    } catch {
      /* transient — the next sample is in 6 s */
    }
  }, [agentId, findAgent, stopShare]);

  const toggleShare = useCallback(async () => {
    if (sharing) {
      stopShare();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = shareVideoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      stream.getVideoTracks()[0]?.addEventListener("ended", stopShare);
      setSharing(true);
      shareFramesRef.current = 0;
      setStatus({ text: "الوكيل كيشوف الشاشة دابا (لقطة كل 6 ثواني، بلا ما يتخزنش شي حاجة)." });
      shareTimerRef.current = window.setInterval(() => void captureFrame(), 6000);
      window.setTimeout(() => void captureFrame(), 900);
    } catch {
      setStatus({ text: "رفضتي مشاركة الشاشة — مسموح، الوكيل يبقى غير بالصوت." });
    }
  }, [captureFrame, sharing, stopShare]);

  /* ── اتصال P2P حقيقي ───────────────────────────────────────────── */
  const signalSend = useCallback((kind: string, payload: unknown = {}) => {
    return fetch("/api/live-signal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room: roomRef.current, side: sideRef.current, kind, payload }),
    });
  }, []);

  const cleanupCall = useCallback((note?: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    sideRef.current = null;
    roomRef.current = "";
    afterRef.current = 0;
    setCallState("idle");
    setCallElapsed(0);
    if (note) setCallError(note);
  }, []);

  const handleSignal = useCallback(
    async (signal: { id: string | number; kind: string; payload: unknown }) => {
      const id = Number(signal.id) || 0;
      if (id > afterRef.current) afterRef.current = id;
      const pc = pcRef.current;
      if (!pc) return;
      const payload = (signal.payload ?? {}) as Record<string, unknown>;
      try {
        if (signal.kind === "join" && sideRef.current === "caller") {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await signalSend("offer", offer);
        } else if (signal.kind === "offer" && sideRef.current === "callee") {
          await pc.setRemoteDescription(new RTCSessionDescription(payload as unknown as RTCSessionDescriptionInit));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await signalSend("answer", answer);
        } else if (signal.kind === "answer" && sideRef.current === "caller") {
          await pc.setRemoteDescription(new RTCSessionDescription(payload as unknown as RTCSessionDescriptionInit));
        } else if (signal.kind === "ice") {
          const candidate = (payload as { candidate?: RTCIceCandidateInit }).candidate;
          if (candidate) await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else if (signal.kind === "hangup") {
          cleanupCall("الطرف الآخر سد المكالمة.");
        }
      } catch {
        setCallError("مشكل فالـ handshake — عاود جرّب.");
      }
    },
    [cleanupCall, signalSend],
  );

  const pollSignals = useCallback(async () => {
    if (!roomRef.current || !sideRef.current) return;
    try {
      const response = await fetch(`/api/live-signal?room=${roomRef.current}&side=${sideRef.current}&after=${afterRef.current}`);
      const json = (await response.json().catch(() => ({}))) as { signals?: Array<{ id: string | number; kind: string; payload: unknown }> };
      for (const signal of json.signals ?? []) await handleSignal(signal);
    } catch {
      /* transient network — next poll */
    }
  }, [handleSignal]);

  const startCall = useCallback(
    async (role: "caller" | "callee") => {
      setCallError("");
      let code = role === "caller" ? genCode() : joinCode;
      if (role === "callee" && !/^[a-z0-9]{6}$/.test(code)) {
        setCallError("الكود خاصو 6 حروف صغيرة/أرقام — عطيها كيما هي.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        roomRef.current = code;
        sideRef.current = role;
        afterRef.current = 0;
        if (role === "caller") setRoomCode(code);

        const pc = new RTCPeerConnection({
          iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }],
        });
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        pc.onicecandidate = (event) => {
          if (event.candidate) void signalSend("ice", { candidate: event.candidate.toJSON() });
        };
        pc.ontrack = (event) => {
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = event.streams[0] ?? null;
          callStartedRef.current = Date.now();
          setCallElapsed(0);
          setCallState("connected");
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "failed") setCallError("الاتصال فشل — الشبكات ديال STUN ما كبروش (خص TURN فحالة NAT صارم).");
        };
        pcRef.current = pc;
        await signalSend("join");
        setCallState("waiting");
        if (pollRef.current) window.clearInterval(pollRef.current);
        pollRef.current = window.setInterval(() => void pollSignals(), 800);
      } catch {
        setCallError("المتصفح رفض الكاميرا/الميكروفون — اسمح ليهم من إعدادات الصفحة وعاود جرّب.");
      }
    },
    [joinCode, pollSignals, signalSend],
  );

  const hangup = useCallback(async () => {
    const room = roomRef.current;
    if (room) {
      try {
        await signalSend("hangup");
        await fetch(`/api/live-signal?room=${room}`, { method: "DELETE" });
      } catch {
        /* ignore — we clean locally anyway */
      }
    }
    cleanupCall("سدّيتي المكالمة.");
  }, [cleanupCall, signalSend]);

  /* مكالمة مع الوكيل: يرنّ → متصل → STT/LLM/TTS */
  const startAgentCall = useCallback((id: string) => {
    const target = findAgent(id);
    setAgentCall({ id: target.id, stage: "ringing", turns: [], started: Date.now() });
    setAcElapsed(0);
  }, [findAgent]);

  useEffect(() => {
    if (!agentCall || agentCall.stage !== "ringing") return;
    const timer = window.setTimeout(() => {
      setAgentCall((prev) => {
        if (!prev) return prev;
        const target = findAgent(prev.id);
        return { ...prev, stage: "live", started: Date.now(), turns: [{ who: "agent", text: `مرحباً، ${target.nameAr} كنسمعك — تقدر تتكلم دابا.` }] };
      });
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [agentCall, findAgent]);

  useEffect(() => {
    if (!agentCall || agentCall.stage !== "live") return;
    const timer = setInterval(() => setAcElapsed(Math.floor((Date.now() - agentCall.started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [agentCall]);

  const hangupAgentCall = useCallback(() => {
    acRecorderRef.current?.stop();
    setAgentCall(null);
    setAcRecording(false);
    setAcBusy(false);
    setAcElapsed(0);
  }, []);

  const toggleAgentCallMic = useCallback(async () => {
    if (!agentCall || agentCall.stage !== "live") return;
    if (acRecording) {
      acRecorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const recorder = new MediaRecorder(stream);
      acChunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) acChunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setAcRecording(false);
        const blob = new Blob(acChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) return;
        try {
          setAcBusy(true);
          const transcript = await transcribeAudio(blob, { language: "darija", model: "fast", task: "transcribe" }, (message) => setStatus({ text: message }));
          const heard = transcript.text.trim();
          if (!heard) { setAcBusy(false); return; }
          setAgentCall((prev) => (prev ? { ...prev, turns: [...prev.turns, { who: "me", text: heard }] } : prev));
          const history = [...agentCall.turns, { who: "me" as const, text: heard }].slice(-8)
            .map((turn) => ({ role: turn.who === "me" ? ("user" as const) : ("assistant" as const), content: turn.text }));
          const response = await fetch("/api/live-agent", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ agent: agentCall.id, text: heard, history }),
          });
          const json = (await response.json().catch(() => ({}))) as { reply?: string; error?: string };
          if (!response.ok || !json.reply) throw new Error(json.error || `Agent failed (${response.status})`);
          setAgentCall((prev) => (prev ? { ...prev, turns: [...prev.turns, { who: "agent", text: json.reply! }] } : prev));
          void speak(json.reply, agentCall.id);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          setAgentCall((prev) => (prev ? { ...prev, turns: [...prev.turns, { who: "agent", text: `⚠️ ${message}` }] } : prev));
        } finally {
          setAcBusy(false);
        }
      };
      recorder.start();
      acRecorderRef.current = recorder;
      setAcRecording(true);
    } catch {
      setStatus({ text: "المتصفح رفض الميكروفون — اسمح ليه من إعدادات الصفحة.", error: true });
    }
  }, [agentCall, acRecording, speak]);

  const submitDial = useCallback(() => {
    const needle = dialCode.trim().toLowerCase();
    setDialError("");
    const target = agents.find((candidate) => agentCode(candidate.id) === needle);
    if (!target) {
      setDialError("كود ماكاينش — شوف الكود فالبطاقة ديال أي وكيل.");
      return;
    }
    setDialOpen(false);
    setDialCode("");
    startAgentCall(target.id);
  }, [agents, dialCode, startAgentCall]);

  const pushAgentNote = useCallback(
    (text: string) => setMessages((prev) => [...prev, { id: ++idRef.current, who: "agent", agentId, text, note: true }]),
    [agentId],
  );

  const runSkill = useCallback(
    (skill: Skill) => {
      setSkillError("");
      if (skill.id === "talk") { setSkillsOpen(false); void speak("سمعت! هدر ليا — كنسمعك.", agentId); return; }
      if (skill.id === "call") { setSkillsOpen(false); startAgentCall(agentId); return; }
      if (skill.id === "agents") { setSkillsOpen(false); document.querySelector(".al-grid")?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      if (skill.id === "screen") { setSkillsOpen(false); void toggleShare(); return; }
      if (skill.id === "p2p") { setSkillsOpen(false); setCallOpen(true); return; }
      if (skill.id === "text" || skill.id === "image") {
        try { sessionStorage.setItem(CHAT_PREFILL_KEY, JSON.stringify({ text: skill.id === "text" ? "كتب ليا: " : "ولّد صورة: ", send: false })); } catch { /* تجاوز بصمت */ }
        window.location.href = "/chat";
        return;
      }
      setSkillPanel((current) => (current === skill.id ? null : (skill.id as "notion" | "vercel")));
    },
    [agentId, speak, startAgentCall, toggleShare],
  );

  const doNotionSearch = useCallback(async () => {
    const query = notionQuery.trim();
    if (!query || skillBusy) return;
    setSkillBusy(true); setSkillError("");
    try {
      const response = await fetch("/api/live-skills/notion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "search", query }) });
      const json = (await response.json().catch(() => ({}))) as { results?: { id: string; title: string; url: string; edited: string }[]; error?: string };
      if (!response.ok) throw new Error(json.error || `Notion ردّ بخطأ ${response.status}`);
      setNotionResults(json.results ?? []);
      pushAgentNote(`📓 Notion — لقيت ${json.results?.length ?? 0} صفحة على «${query}».`);
    } catch (error) {
      setSkillError(error instanceof Error ? error.message : String(error));
    } finally { setSkillBusy(false); }
  }, [notionQuery, skillBusy, pushAgentNote]);

  const doNotionCreate = useCallback(async () => {
    const title = (notionTitle.trim() || notionQuery.trim());
    if (!title || skillBusy) return;
    setSkillBusy(true); setSkillError("");
    try {
      const response = await fetch("/api/live-skills/notion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "create", title, content: `من Zin Live — ${new Date().toLocaleString("fr-FR")}`, parentPageId: notionParent.trim() || undefined }) });
      const json = (await response.json().catch(() => ({}))) as { id?: string; url?: string; error?: string };
      if (!response.ok) throw new Error(json.error || `Notion ردّ بخطأ ${response.status}`);
      pushAgentNote(`📓 صفحة جديدة فNotion: «${title}» — ${json.url ?? ""}`);
      void speak(`زيدت الصفحة ${title} فNotion.`, agentId);
      setSkillsOpen(false);
    } catch (error) {
      setSkillError(error instanceof Error ? error.message : String(error));
    } finally { setSkillBusy(false); }
  }, [notionTitle, notionQuery, notionParent, skillBusy, pushAgentNote, speak, agentId]);

  const doVercelList = useCallback(async () => {
    if (skillBusy) return;
    setSkillBusy(true); setSkillError("");
    try {
      const response = await fetch("/api/live-skills/vercel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "deployments" }) });
      const json = (await response.json().catch(() => ({}))) as { project?: string; deployments?: { id: string; url: string; state: string; created: number; message: string }[]; error?: string };
      if (!response.ok) throw new Error(json.error || `Vercel ردّ بخطأ ${response.status}`);
      setVercelList(json.deployments ?? []);
      const latest = json.deployments?.[0];
      pushAgentNote(`🚀 Vercel — ${json.project ?? "luxora-studio"}: آخر نشرة prod = ${latest?.url ?? "?"} (${latest?.state ?? "?"})${latest?.message ? ` — ${latest.message}` : ""}`);
    } catch (error) {
      setSkillError(error instanceof Error ? error.message : String(error));
    } finally { setSkillBusy(false); }
  }, [skillBusy, pushAgentNote]);

  const doRedeploy = useCallback(async (deploymentId: string) => {
    if (skillBusy) return;
    setSkillBusy(true); setSkillError("");
    try {
      const response = await fetch("/api/live-skills/vercel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "redeploy", deploymentId }) });
      const json = (await response.json().catch(() => ({}))) as { ok?: boolean; url?: string; state?: string; error?: string };
      if (!response.ok) throw new Error(json.error || `Vercel ردّ بخطأ ${response.status}`);
      pushAgentNote(`🚀 عاودت نشر ${deploymentId} — ${json.state ?? "QUEUED"} ${json.url ?? ""}`);
      void speak("عاودت النشر فVercel — غادي توصلك رسالة Ready من بعد دقائق.", agentId);
    } catch (error) {
      setSkillError(error instanceof Error ? error.message : String(error));
    } finally { setSkillBusy(false); }
  }, [skillBusy, pushAgentNote, speak, agentId]);

  const domainsPresent = useMemo(
    () => domainsPresentFn(agents),
    [agents],
  );
  const visibleAgents = useMemo(
    () => (domainFilter === "all" ? agents : agents.filter((candidate) => (candidate.domain ?? "technique") === domainFilter)),
    [agents, domainFilter],
  );

  /* stop everything on unmount */
  useEffect(() => {
    return () => {
      if (shareTimerRef.current) window.clearInterval(shareTimerRef.current);
      if (pollRef.current) window.clearInterval(pollRef.current);
      acRecorderRef.current?.stop();
      pcRef.current?.close();
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      audioRef.current?.pause();
    };
  }, []);

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  const cmm = String(Math.floor(callElapsed / 60)).padStart(2, "0");
  const css_ = String(callElapsed % 60).padStart(2, "0");
  const speaking = speakingAgent === agent.id;
  const agentStyle = { ["--agent-color" as string]: agent.color, ["--agent-glow" as string]: agent.glow } as React.CSSProperties;
  const bars = useMemo(() => Array.from({ length: BAR_COUNT }, (_, i) => i), []);

  return (
    <div className="agents-live">
      <header className="al-top">
        <span className="al-live"><i />LIVE</span>
        <div className="al-title">
          Zin Live <b>— Zin (default) · Le Grand Chef</b>
          <small>كامل وكلاء الستوديو خدامين دابا — اطلب خدمة، الوكيل المختص يكيتكلف بيها نيشان، والخدمة تتنقل للـ chat</small>
        </div>
        <div className="al-top-spacer" />
        <button type="button" className={`al-sharebtn${sharing ? " on" : ""}`} onClick={() => void toggleShare()} aria-pressed={sharing} title="الوكيل كيشوف شاشتك (لقطة كل 6 ثواني، بلا ما يتخزنش)">
          {sharing ? "👁 تشوف" : "👁 شوف شاشتي"}
        </button>
        <button type="button" className={`al-callbtn${callState !== "idle" ? " on" : ""}`} onClick={() => setCallOpen(true)} title="اتصال P2P حقيقي بينك وزبونك">
          📞 P2P
        </button>
        <button type="button" className="al-dialbtn" onClick={() => setDialOpen(true)} title="الوكيل عندو كود ديالو — كتبو هنا وسمعو">
          📟 كود وكيل
        </button>
        <button type="button" className="al-skillbtn" onClick={() => setSkillsOpen(true)} title="مهارات Le Grand Chef — حقيقية: Notion، Vercel، والباقي">
          ⚡ المهارات
        </button>
        <div className="al-clock" aria-label="مدة الجلسة">⏱ {mm}:{ss}</div>
        <div className="al-obs"><b>OBS؟</b> Browser Source → افتح هاد الرابط مع جلسة دخولك، والبث كيمشي بلا ما تبان الشاشة ديالك.</div>
      </header>

      <main className="al-main">
        <section className={`al-hero${speaking ? "" : " idle"}`} style={agentStyle} aria-live="polite">
          {agent.boss ? <span className="al-hero-badge">👑 كبير الموقع · ⚡ Zin (default)</span> : null}
          <div className="al-hero-row">
            <button
              type="button"
              className={`al-avatar al-avatar--robot${agent.boss ? " zinchef-btn" : ""}${speaking ? " speaking" : ""}`}
              onClick={() => void speak(`Salam! ana ${agent.nameAr} — t9addar tsa2elni fhad l'majal: ${agent.roleAr}. أنا هنا.`, agent.id)}
              aria-label={`${agent.nameFr} — كليكي باش يسلّم عليك بصوت`}
              title="كليكي عليا — غادي نسلم عليك بصوت"
            >
              {agent.boss ? <ZinChefRobot level={level} speaking={speaking} /> : <img src={robotFor(agent)} alt={agent.nameFr} />}
            </button>
            <div>
              <div className="al-hero-name">{agent.nameFr}<small>{agent.nameAr}</small></div>
              <p className="al-hero-role">{agent.roleAr} · <span style={{ opacity: .8 }}>{agent.mission}</span></p>
              <div className="al-skills">{agent.skills.map((skill) => <span key={skill} className="al-skill">{skill}</span>)}</div>
              <div className="al-codechip"><span>📞 كودي <b>{agentCode(agent.id)}</b></span><button type="button" onClick={() => startAgentCall(agent.id)}>📞 اتصل بي</button></div>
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
              <div className="al-empty"><b>اختار وكيل وكلّم عليه.</b><br />بالصوت (الميكروفون) ولا بالكتابة — كيفاهم الدارجة والفرنسية والعربية.<br /><span style={{ opacity: .7 }}>الصوت مخدوم بـ Whisper + Gemini TTS · «شوف شاشتي» = لقطة كل 6 ثواني عبر Gemini vision.</span></div>
            ) : (
              messages.map((message) =>
                message.who === "user" ? (
                  <div key={message.id} className="al-msg user"><span className="al-msg-who">أنت</span>{message.text}</div>
                ) : (
                  <div key={message.id} className={`al-msg agent${message.error ? " err" : ""}${message.note ? " note" : ""}`}>
                    <span className="al-msg-who">{findAgent(message.agentId).nameAr} · {findAgent(message.agentId).nameFr}{message.note ? (message.text.startsWith("👁") ? " · لقطة" : " · توجيه") : ""}</span>{message.text}
                    {message.trace?.length ? (
                      <details className="al-kawalis">
                        <summary>🧠 الكواليس — {message.trace.length} خطوات دارهم الفريق من الشريعة</summary>
                        <ol>
                          {message.trace.map((step, index) => (
                            <li key={`${step.id}-${index}`}>
                              <b>{step.name}</b> <small>{step.role} · {(step.ms / 1000).toFixed(1)}s</small>
                              <span>{step.text}</span>
                            </li>
                          ))}
                        </ol>
                      </details>
                    ) : null}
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

      <div className="al-domain-row" role="tablist" aria-label="المجال">
        <button type="button" className={`al-domain-chip${domainFilter === "all" ? " on" : ""}`} role="tab" aria-selected={domainFilter === "all"} onClick={() => setDomainFilter("all")}>الكل · {agents.length}</button>
        {domainsPresent.map((domain) => (
          <button key={domain} type="button" className={`al-domain-chip${domainFilter === domain ? " on" : ""}`} role="tab" aria-selected={domainFilter === domain} onClick={() => setDomainFilter(domain)}>
            {DOMAIN_UI[domain as keyof typeof DOMAIN_UI]?.ar ?? domain} · {agents.filter((candidate) => (candidate.domain ?? "technique") === domain).length}
          </button>
        ))}
      </div>

      <nav className="al-grid" style={{ maxWidth: 1380, margin: "0 auto", padding: "0 22px 18px", width: "100%" }} aria-label="اختيار الوكيل">
        {visibleAgents.map((candidate) => {
          const active = candidate.id === agentId;
          const style = { ["--agent-color" as string]: candidate.color } as React.CSSProperties;
          return (
            <button key={candidate.id} type="button" className={`al-tile${active ? " on" : ""}${speakingAgent === candidate.id ? " speaking" : ""}`} style={style} onClick={() => setAgentId(candidate.id)} aria-pressed={active} title={`${candidate.nameAr} — ${candidate.roleFr}`}>
              {candidate.boss ? <span className="al-tile-boss" aria-hidden>👑</span> : null}
              <img className="al-tile-robot" src={robotFor(candidate)} alt="" loading="lazy" />
              <span className="al-tile-name">{candidate.nameAr}</span>
              <span className="al-tile-code">📞 {agentCode(candidate.id)}</span>
            </button>
          );
        })}
      </nav>

      <footer className="al-foot">كل وكيل عندو كود اتصال فالداخل ديال السيت (STT → العقل → Gemini TTS) — ماشي WebRTC؛ P2P WebRTC غير بين بنادم؛ Apple/FaceTime ما كاين عندهمش API فيه وكيل (كيبغي فالداخل ديال السيت فقط) · طلب الخدمة ينتقل نيشان لـ chat عبر «send» · الأدوار محفوظة فـ Neon (live_agents) + كتالوج الستوديو (studio-catalog)</footer>

      {handoff ? (
        <div className="al-handoff" role="status">
          <span>✅ سلّمت المهمة للـ chat — <b>{handoff.agent}</b> كيتكلف بيها تماك</span>
          <Link href="/chat" className="al-handoff-cta">افتح الـ chat ←</Link>
          <button type="button" className="al-handoff-x" onClick={() => setHandoff(null)} aria-label="سكر">✕</button>
        </div>
      ) : null}

      {dialOpen ? (
        <div className="al-modal" role="dialog" aria-modal="true" aria-label="دخل بكود وكيل">
          <div className="al-modal-card">
            <button type="button" className="al-modal-x" onClick={() => setDialOpen(false)} aria-label="سكر">✕</button>
            <div className="al-modal-title">📞 دخل بكود وكيل</div>
            <div className="al-callstate">الكود (6 حروف/أرقام، كايتبان فالبطاقة ديال كل وكيل):</div>
            <div className="al-row">
              <input className="al-codeinput" value={dialCode} maxLength={6} spellCheck={false} autoCapitalize="off" placeholder="x7k2qm"
                onChange={(e) => { setDialCode(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "")); setDialError(""); }}
                onKeyDown={(e) => { if (e.key === "Enter") submitDial(); }} />
              <button type="button" className="al-cta" onClick={submitDial}>دخل وهضر</button>
            </div>
            {dialError ? <p className="al-call-err">{dialError}</p> : null}
          </div>
        </div>
      ) : null}

      {skillsOpen ? (
        <div className="al-modal" role="dialog" aria-modal="true" aria-label="مهارات Le Grand Chef">
          <div className="al-modal-card al-skills-card">
            <button type="button" className="al-modal-x" onClick={() => setSkillsOpen(false)} aria-label="سكر">✕</button>
            <div className="al-modal-title">⚡ مهارات Le Grand Chef <small>— تا حد واحد خارج ديالو، كلشي integré</small></div>
            <div className="al-skills-grid">
              {SKILLS.map((skill) => (
                <button
                  key={skill.id}
                  type="button"
                  className={`al-skill-card${skillPanel === skill.id ? " on" : ""}`}
                  style={{ ["--skill-hue" as string]: skill.hue }}
                  onClick={() => runSkill(skill)}
                >
                  <i className="al-skill-icon">{skill.emoji}</i>
                  <b>{skill.titleFr}</b>
                  <span>{skill.descAr}</span>
                  <em>{skill.cta} ←</em>
                </button>
              ))}
            </div>

            {skillPanel === "notion" ? (
              <div className="al-skill-panel">
                <div className="al-skill-panel-head">📓 Notion Brain <span>بحث وكتابة حقيقية فحسابك</span></div>
                <div className="al-skill-panel-row">
                  <input className="al-skill-input" value={notionQuery} onChange={(event) => setNotionQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void doNotionSearch(); }} placeholder="مثلاً: planning launch، facture، moodboard…" autoFocus />
                  <button type="button" className="al-cta al-skill-btn" onClick={() => void doNotionSearch()} disabled={skillBusy}>{skillBusy ? "…" : "بحث"}</button>
                </div>
                <div className="al-skill-panel-row">
                  <input className="al-skill-input" value={notionTitle} onChange={(event) => setNotionTitle(event.target.value)} placeholder="عنوان صفحة جديدة (افتراضي: نفس كلمة البحث)" />
                  <button type="button" className="al-cta al-skill-btn al-skill-btn--ghost" onClick={() => void doNotionCreate()} disabled={skillBusy}>+ صفحة</button>
                </div>
                <input className="al-skill-input al-skill-input--slim" value={notionParent} onChange={(event) => setNotionParent(event.target.value)} placeholder="id/link ديال الصفحة الأب — يتجاهل إذا NOTION_PARENT_PAGE_ID موجود فـ env" />
                {notionResults ? (
                  <ul className="al-skill-results">
                    {notionResults.map((result) => (
                      <li key={result.id}><a href={result.url} target="_blank" rel="noreferrer">{result.title}</a><small>{result.edited ? new Date(result.edited).toLocaleDateString("fr-FR") : ""}</small></li>
                    ))}
                    {notionResults.length === 0 ? <li className="al-skill-empty">ما لقيت حتى صفحة بهاد الكلمة.</li> : null}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {skillPanel === "vercel" ? (
              <div className="al-skill-panel">
                <div className="al-skill-panel-head">🚀 Deploy Radar <span>luxora-studio · production — ولا قل بالحوار: «عطيني آخر النشر»</span></div>
                <div className="al-skill-panel-row">
                  <button type="button" className="al-cta al-skill-btn" onClick={() => void doVercelList()} disabled={skillBusy}>{skillBusy ? "…" : "↻ آخر النشر (production)"}</button>
                </div>
                {vercelList ? (
                  <ul className="al-skill-results">
                    {vercelList.map((deployment) => (
                      <li key={deployment.id} className="al-skill-deploy">
                        <span className="al-skill-deploy-url" dir="ltr">{deployment.url}</span>
                        <small>{deployment.state}{deployment.message ? ` · ${deployment.message}` : ""}</small>
                        <button type="button" className="al-skill-redeploy" onClick={() => void doRedeploy(deployment.id)} disabled={skillBusy}>عاود نشر</button>
                      </li>
                    ))}
                    {vercelList.length === 0 ? <li className="al-skill-empty">ماكاينش حتى deployment.</li> : null}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {skillError ? <p className="al-call-err">{skillError}</p> : null}
          </div>
        </div>
      ) : null}

      {agentCall ? (
        <div className="al-modal al-acall" role="dialog" aria-modal="true" aria-label={`مكالمة مع ${findAgent(agentCall.id).nameFr}`}>
          <div className="al-modal-card al-acall-card">
            <button type="button" className="al-modal-x" onClick={hangupAgentCall} aria-label="سد المكالمة">✕</button>
            <img src="/robots/orb.webp" className="al-acall-orb" alt="" aria-hidden />
            <div
              className={`al-acall-avatar${speakingAgent === agentCall.id ? " speaking" : ""}${acRecording ? " listening" : ""}${agentCall.stage === "ringing" ? " ringing" : ""}`}
              style={{ ["--agent-color" as string]: findAgent(agentCall.id).color }}
              aria-hidden
            >
              {findAgent(agentCall.id).boss ? <ZinChefRobot level={level} speaking={speakingAgent === agentCall.id} /> : <img src={robotFor(findAgent(agentCall.id))} alt="" />}
            </div>
            <div className="al-modal-title">{findAgent(agentCall.id).nameFr} <small>{findAgent(agentCall.id).nameAr}</small></div>
            <div className="al-callstate">
              {agentCall.stage === "ringing" ? "📞 يرنّ…" : `✅ متصل — ⏱ ${String(Math.floor(acElapsed / 60)).padStart(2, "0")}:${String(acElapsed % 60).padStart(2, "0")}`}
            </div>
            {agentCall.stage === "live" && agentCall.turns.length ? (
              <div className="al-acall-turns" aria-live="polite">
                {agentCall.turns.map((turn, index) => (
                  <p key={index} className={turn.who}>{turn.text}</p>
                ))}
              </div>
            ) : null}
            {agentCall.stage === "live" ? (
              <>
                <button type="button" className={`al-mic al-acall-mic${acRecording ? " rec" : ""}`} onClick={() => void toggleAgentCallMic()} disabled={acBusy} aria-label={acRecording ? "سكر الميكروفون" : "تكلم"} title={acRecording ? "سكر الميكروفون" : "تكلم"}>
                  {acRecording ? "⏹" : acBusy ? "…" : "🎙️"}
                </button>
                <div className="al-acall-note">مكالمة صوتية مع الوكيل داخل السيت — نفس عقل Zin Live (STT/TTS)، ماشي WebRTC</div>
              </>
            ) : null}
            <div className="al-row" style={{ justifyContent: "center", marginTop: 10 }}>
              <button type="button" className="al-cta danger" onClick={hangupAgentCall}>📞 سد المكالمة</button>
            </div>
          </div>
        </div>
      ) : null}

      {/* عناصر خفية للشاشة/الاتصال */}
      <video ref={shareVideoRef} muted playsInline autoPlay style={{ display: "none" }} />
      <canvas ref={shareCanvasRef} width={1280} height={720} style={{ display: "none" }} />

      {/* ============ مكالمة P2P ============ */}
      {callOpen ? (
        <div className="al-modal" role="dialog" aria-modal="true" aria-label="اتصال P2P">
          <div className="al-modal-card">
            <button type="button" className="al-modal-x" onClick={() => { if (callState !== "idle") void hangup(); setCallOpen(false); }} aria-label="سكر">✕</button>
            <div className="al-modal-title">📞 مكالمة P2P — بنات بنادم <span style={{ fontWeight: 600, color: "#8b98ad", fontSize: 11 }}>media مباشرة بين الزوز، ما دوزش على الموقع</span></div>

            {callState === "idle" ? (
              <>
                <div className="al-tabs" role="tablist">
                  <button type="button" role="tab" aria-selected={callTab === "create"} className={callTab === "create" ? "on" : ""} onClick={() => setCallTab("create")}>أنشئ غرفة</button>
                  <button type="button" role="tab" aria-selected={callTab === "join"} className={callTab === "join" ? "on" : ""} onClick={() => setCallTab("join")}>دخل بكود</button>
                </div>
                {callTab === "create" ? (
                  <>
                    <div className="al-callstate">عطي الكود للطرف الآخر وقول ليه: افتح /agents-live → 📞 P2P → دخل بكود →</div>
                    <div className="al-code">{roomCode || "······"}</div>
                    <div className="al-row" style={{ justifyContent: "center" }}>
                      <button type="button" className="al-cta" onClick={() => void startCall("caller")}>{roomCode ? "📸 أنشئ غرفة جديدة" : "أنشئ الغرفة واطلب الاتصال"}</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="al-callstate">كتب الـ6 حروف/أرقام ديال الغرفة:</div>
                    <div className="al-row">
                      <input className="al-codeinput" value={joinCode} maxLength={6} spellCheck={false} autoCapitalize="off" placeholder="abcdef" onChange={(event) => setJoinCode(event.target.value.toLowerCase().replace(/[^a-z0-9]/g, ""))} onKeyDown={(event) => { if (event.key === "Enter") void startCall("callee"); }} />
                      <button type="button" className="al-cta" onClick={() => void startCall("callee")}>دخل والتقط</button>
                    </div>
                  </>
                )}
                {callError ? <p className="al-call-err">{callError}</p> : null}
              </>
            ) : (
              <div className="al-remote-wrap">
                <video ref={remoteVideoRef} className="al-remote" autoPlay playsInline />
                <video ref={localVideoRef} className="al-local" autoPlay playsInline muted />
                <div className="al-callstate">{callState === "connected" ? <b>✅ متصل — P2P حي</b> : "كانطرى الطرف الآخر يلتحق ويفتح الاتصال…"}</div>
                {callState === "connected" ? <div className="al-calltimer">⏱ {cmm}:{css_}</div> : null}
                <div className="al-row" style={{ justifyContent: "center", marginTop: 10 }}>
                  <button type="button" className="al-cta danger" onClick={() => void hangup()}>📞 سد المكالمة</button>
                </div>
                {callError ? <p className="al-call-err">{callError}</p> : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
