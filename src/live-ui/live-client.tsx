"use client";

/* Zin Live — غرفة المباشر: يدخل المشاهد، يسمع اجتماع الوكلاء (أصوات المتصفح)،
   يشوف الموضوع والأرقام الحقيقية، ويدخل فالجدار بالتعليقات ولا بالقلوب. */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";

type AgentId = "ops" | "researcher" | "strategist" | "editor";
type Segment = { agent: AgentId; say: string; saySpeak?: string; seconds: number; audioUrl?: string };
type Show = { id: number; topic: string; durationSec: number; likes: number; views: number; createdAt: string; segments: Segment[] };
type AgentMeta = Record<AgentId, { name: string; role: string; color: string }>;
type Comment = { id: number; kind: string; name: string; text: string; createdAt: string };
type TodayResponse = { show: Show; agents: AgentMeta; stats: { publishedSites: number; disabledSites: number }; comments: Comment[]; serverTime: number };

const AGENT_ORDER: AgentId[] = ["ops", "researcher", "strategist", "editor"];
const VOICE_PITCH: Record<AgentId, number> = { ops: 0.8, researcher: 0.95, strategist: 1.05, editor: 1.2 };
const HEART = "#e11d2e";

function uid(): string {
  if (typeof window === "undefined") return "anon";
  let name = window.localStorage.getItem("lv_guest");
  if (!name) {
    name = `زائر ${Math.floor(1000 + Math.random() * 9000)}`;
    window.localStorage.setItem("lv_guest", name);
  }
  return name;
}

function Star() {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor" aria-hidden="true">
      <path d="M12 0 L14.6 9.4 L24 12 L14.6 14.6 L12 24 L9.4 14.6 L0 12 L9.4 9.4 Z" />
    </svg>
  );
}

export function LiveClient() {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [loadError, setLoadError] = useState("");
  const [entered, setEntered] = useState(false);
  const [ended, setEnded] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [comments, setComments] = useState<Comment[]>([]);
  const [likes, setLikes] = useState(0);
  const [views, setViews] = useState(0);
  const [hearts, setHearts] = useState<{ id: number; dx: number }[]>([]);
  const [draft, setDraft] = useState("");
  const [toast, setToast] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const startRef = useRef<number>(0);
  const lastCommentId = useRef(0);
  const feedRef = useRef<HTMLDivElement>(null);
  const heartId = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const segments = today?.show.segments ?? [];
  const stats = today?.stats;
  /* مرجع ثابت للـsegments — الـpolling (setToday كل 4 ثواني) كيبدل الهوية ديال الـarray؛
     ما نبغيوش لا التايمور لا الـTTS يعاودو يبدأو مع كل poll. */
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;

  /* تحميل الحلقة + المشاهدة مرة واحدة لكل السيسيون */
  const fetchToday = useCallback(async (initial: boolean) => {
    try {
      const response = await fetch("/api/live/today", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as TodayResponse;
      setToday(data);
      setLikes(data.show.likes);
      setViews(data.show.views);
      if (initial) {
        setComments(data.comments);
        lastCommentId.current = data.comments.length ? data.comments[data.comments.length - 1].id : 0;
        void fetch("/api/live/view", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ showId: data.show.id }),
        }).catch(() => undefined);
      } else {
        setComments((prev) => [...prev, ...data.comments.filter((c) => c.id > lastCommentId.current)]);
      }
    } catch {
      if (initial) setLoadError("ما وصلناش للـLive — تأكد من الاتصال وجرب من جديد.");
    }
  }, []);

  useEffect(() => {
    void fetchToday(true);
    const timer = setInterval(() => void fetchToday(false), 4_000);
    return () => clearInterval(timer);
  }, [fetchToday]);

  /* polling تعليقات أحدث بين K polling برك — today ترجع 40 الأخيرة؛ كنلتقطو غير الجديد */
  useEffect(() => {
    if (today?.comments.length) {
      lastCommentId.current = today.comments[today.comments.length - 1]?.id ?? lastCommentId.current;
    }
  }, [today?.comments]);

  /* الجدول الزمني: من اللحظة لي دخل فيها المشاهد (ماشي من وقت الحلقة) —
     قراية واحدة من segmentsRef فالدخول، ما كيعتمدش على polling. */
  useEffect(() => {
    if (!entered || ended) return;
    const segs = segmentsRef.current;
    if (!segs.length) return;
    const offsets: number[] = [];
    let acc = 0;
    for (const segment of segs) {
      offsets.push(acc);
      acc += segment.seconds;
    }
    const total = acc;
    startRef.current = Date.now();
    setCurrentIndex(0);
    const timer = setInterval(() => {
      const now = (Date.now() - startRef.current) / 1000;
      if (now >= total) {
        setEnded(true);
        window.speechSynthesis?.cancel();
        clearInterval(timer);
        return;
      }
      let index = segs.length - 1;
      for (let i = 0; i < segs.length; i++) {
        if (now < offsets[i] + segs[i].seconds) {
          index = i;
          break;
        }
      }
      setCurrentIndex((previous) => (previous === index ? previous : index));
    }, 200);
    return () => clearInterval(timer);
  }, [entered, ended]);

  /* الصوت: كل segment ميقعدش — كيعزف MP3 مولّد بأصوات ar-MA (Edge neural) إذا موجود،
     وإلا كيتقرا بـTTS ديال المتصفح. الـMP3 هو المقدم («ماشي صوت متصفح»). */
  useEffect(() => {
    if (!entered || ended || typeof window === "undefined") return;
    const segment = segmentsRef.current[currentIndex];
    if (!segment) return;
    audioRef.current?.pause();
    audioRef.current = null;
    if (segment.audioUrl) {
      window.speechSynthesis?.cancel();
      const audio = new Audio(segment.audioUrl);
      audio.preload = "auto";
      audio.volume = 1;
      audioRef.current = audio;
      void audio.play().catch(() => {
        /* الجستوريكشافات ما جات بلا ما نقرى بـTTS — نفس الكلام مسموع على أي حال بالـcaptions */
        audioRef.current = null;
      });
      return;
    }
    if (!window.speechSynthesis) return;
    const heard = segment.saySpeak ?? segment.say; // النسخة العربية للصوت، واللاتينية للعرض
    const hasArabic = /[\u0600-\u06FF]/.test(heard);
    const speak = () => {
      const voices = window.speechSynthesis.getVoices();
      const utterance = new SpeechSynthesisUtterance(heard);
      utterance.lang = hasArabic ? "ar" : "fr-FR";
      utterance.pitch = VOICE_PITCH[segment.agent];
      utterance.rate = 0.97;
      utterance.volume = 1;
      const preferred = hasArabic
        ? voices.find((voice) => voice.lang.toLowerCase().startsWith("ar"))
        : voices.find((voice) => voice.lang.toLowerCase().startsWith("fr"));
      const chosen = preferred ?? voices[0];
      if (chosen) utterance.voice = chosen;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    };
    if (window.speechSynthesis.getVoices().length === 0) {
      const onVoices = () => {
        speak();
        window.speechSynthesis.removeEventListener("voiceschanged", onVoices);
      };
      window.speechSynthesis.addEventListener("voiceschanged", onVoices);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", onVoices);
    }
    speak();
  }, [currentIndex, entered, ended]);

  /* كتسيت الصوت فاش تخلص الحلقة */
  useEffect(() => {
    if (ended) {
      audioRef.current?.pause();
      audioRef.current = null;
      window.speechSynthesis?.cancel();
    }
  }, [ended]);

  /* التمرير للأسفل فالفييد */
  useEffect(() => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: "smooth" });
  }, [comments.length]);

  function enter() {
    /* نفتح السيستم فـنفس جلسة الـclick — متصفحات الجوال كترفض speak() خارج gesture */
    if (typeof window !== "undefined" && window.speechSynthesis) {
      try {
        window.speechSynthesis.getVoices();
        const unlock = new SpeechSynthesisUtterance(" ");
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
      } catch {
        /* ماكاين حتى مشكلة — المتصفح يقرر */
      }
    }
    setEntered(true);
    setEnded(false);
  }

  function replay() {
    audioRef.current?.pause();
    audioRef.current = null;
    window.speechSynthesis?.cancel();
    setEntered(false);
    setEnded(false);
    setCurrentIndex(0);
    setTimeout(() => setEntered(true), 60);
  }

  const tapLike = useCallback(() => {
    if (!today) return;
    setLikes((value) => value + 1);
    const batch = Array.from({ length: 5 }, () => ({ id: ++heartId.current, dx: (Math.random() - 0.5) * 90 }));
    setHearts((current) => [...current, ...batch]);
    window.setTimeout(() => setHearts((current) => current.filter((heart) => !batch.some((b) => b.id === heart.id))), 1200);
    void fetch("/api/live/like", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ showId: today.show.id }),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { likes?: number } | null) => {
        if (data?.likes) setLikes(data.likes);
      })
      .catch(() => undefined);
  }, [today]);

  async function sendComment(event: React.FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !today || commentBusy) return;
    if (text.length > 280) {
      setToast("280 حرف كحد أقصى.");
      return;
    }
    setCommentBusy(true);
    try {
      const response = await fetch("/api/live/comments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ showId: today.show.id, name: uid(), text }),
      });
      const data = (await response.json().catch(() => ({}))) as { comment?: Comment; error?: string };
      if (!response.ok) {
        setToast(data.error ?? "ما ترسلاش — عاود حاول.");
        return;
      }
      if (data.comment) {
        setComments((current) => [...current, data.comment!]);
        lastCommentId.current = data.comment.id;
      }
      setDraft("");
      setToast("");
    } catch {
      setToast("انقطع الاتصال — عاود حاول.");
    } finally {
      setCommentBusy(false);
    }
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Zin Live — اجتماع الوكلاء", url });
        return;
      }
      await navigator.clipboard?.writeText(url);
      setToast("الرابط تنسخ ✔");
    } catch {
      setToast("الرابط: " + url);
    }
  }

  const active = entered && !ended ? segments[currentIndex] : undefined;
  const agentMeta = today?.agents;
  const activeMeta = active && agentMeta ? agentMeta[active.agent] : undefined;

  return (
    <div className="lv-root">
      {/* ══ الشريط العلوي ══ */}
      <header className="lv-topbar">
        <span className="lv-logo">
          <svg viewBox="0 0 24 24" fill="#d1fe17" aria-hidden="true">
            <path d="M12 0 L14.6 9.4 L24 12 L14.6 14.6 L12 24 L9.4 14.6 L0 12 L9.4 9.4 Z" />
          </svg>
          Zin <span style={{ color: "#d1fe17" }}>Live</span>
        </span>
        <span className="lv-livepill"><i />DIRECT</span>
        <span className="lv-topic">{today?.show.topic ?? "التحضير للحلقة…"}</span>
        <div className="lv-topactions">
          <span className="lv-chipbtn" title="مشاهدات">👁 {views}</span>
          <button type="button" className="lv-chipbtn" onClick={() => void share()} title="شارك الرابط">↗</button>
          <Link href="/signup" className="lv-chipbtn lv-chipbtn--lime">تابع Zin ←</Link>
        </div>
      </header>

      {/* ══ البوابة ══ */}
      {!entered ? (
        <main className="lv-gate">
          <div>
            <div className="lv-orbwrap" aria-hidden="true">
              <span className="lv-orbring" /><span className="lv-orbring" /><span className="lv-orbring" />
              <div className="lv-orb"><Star /></div>
            </div>
            <h1>Zin Live — <em>فريق الوكلاء</em><br />فـالـكونكشن.</h1>
            <p>اجتماع كل صباح: <b>Ops</b> · <b>Researcher</b> · <b>Strategist</b> · <b>Editor</b> — كيقراو معطيات الاستوديو الحقيقية وكيطركو وضعهم مع الجمهور. بلا أشخاص، بلا تسجيل — محتوى حقيقي والموعد متجدد.</p>
            <div className="lv-stagetime">
              <span>الموضوع: <b>{today?.show.topic ?? "…"}</b></span>
              <span>المدة: <b>{today ? `${today.show.durationSec} ث` : "…"}</b></span>
              <span>الحلقة تتجدد كل <b>6 ساعات</b></span>
            </div>
            {loadError ? <p className="lv-stagetime" style={{ color: "#ffb1a8" }}>{loadError}</p> : null}
            <button type="button" className="lv-enter" onClick={enter} disabled={!today}>
              ▶ دخل للمباشر
            </button>
            <p className="lv-gatefoot">ملاحظة من المصدر: المحتوى كيتولد بالوكلاء ديال Zin من معطيات السيت الحقيقية (المنشورات، الـstats) — ماشي أشخاص حقيقيين. الأصوات ديال المتصفح ديالك، ما كترجعش منها شي حاجة للسيرفر.</p>
          </div>
        </main>
      ) : (
        /* ══ قاعة الاجتماع ══ */
        <main className="lv-room">
          {/* المنصة */}
          <section className="lv-stage" aria-label="المسرح المباشر">
            <div className="lv-stagebg" />
            {ended ? (
              <div className="lv-endedband">
                <div>
                  <h2>الحلقة سالات ✦</h2>
                  <p>نفس الحلقة غادي تتجدد خلال 6 ساعات. شكراً لي حضر.</p>
                  <button type="button" className="lv-enter" onClick={replay}>↺ عاود سمع من الأول</button>
                </div>
              </div>
            ) : null}
            <div className="lv-stageinner">
              <div>
                <div className="lv-speakerorb" data-agent={active?.agent ?? "ops"}><Star /></div>
                <div className="lv-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
              </div>
            </div>
            <div className="lv-lowerthird">
              <span className="lv-spk-chip" style={{ "--c": activeMeta?.color ?? "#d1fe17" } as CSSProperties}>
                <i /> {activeMeta?.name ?? "Zin"} · {activeMeta?.role ?? ""}
              </span>
              <p className="lv-caption">{active?.say ?? "…"}</p>
            </div>
            <div className="lv-ticker" aria-hidden="true">
              <span className="lv-ticker-inner">{(today?.show.topic ?? "") + " — ✦ Zin Studio — وكلاء حقيقيون بمعطيات حقيقية، والجمهور يحضر ويعلق — " + (today?.show.topic ?? "")}</span>
            </div>
          </section>

          {/* الجانب: tiles + إحصائيات + التعليقات */}
          <aside className="lv-rail">
            <div className="lv-tiles" aria-label="الوكلاء">
              {AGENT_ORDER.map((id) => {
                const meta = agentMeta?.[id];
                const speaking = active?.agent === id;
                return (
                  <div key={id} className={`lv-tile${speaking ? " lv-tile--on" : ""}`} style={{ "--c": meta?.color ?? "#d1fe17" } as CSSProperties}>
                    <div className="lv-tile-top">
                      <div className="lv-ava"><Star /></div>
                      <div>
                        <div className="lv-tile-name">{meta?.name ?? id}</div>
                        <div className="lv-tile-role">{meta?.role ?? ""}</div>
                      </div>
                    </div>
                    <div className="lv-tile-foot">
                      <span className="lv-dot" />
                      <span className="lv-speaking">SPEAKING</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lv-stats" aria-label="أرقام الاستوديو">
              <h3>أرقام الاستوديو الحقيقية</h3>
              <div className="lv-statrow"><span>مواقع منشورة من الشات</span><b>{stats?.publishedSites ?? "—"}</b></div>
              <div className="lv-statrow"><span>منها متوقفة</span><b>{stats?.disabledSites ?? "—"}</b></div>
              <div className="lv-statrow"><span>مدة الحلقة</span><b>{today?.show.durationSec ?? 0}ث</b></div>
            </div>

            <div className="lv-comments" aria-label="التعليقات">
              <div className="lv-comments-head">التعليقات المباشرة <span>{comments.length} تعليق</span></div>
              <div className="lv-feed" ref={feedRef}>
                {comments.map((comment) => (
                  <div key={comment.id} className={`lv-cmt lv-cmt--${comment.kind}`}>
                    <span aria-hidden="true">💬</span>
                    <div>
                      <b>{comment.name || "زائر"}</b>
                      {comment.kind === "agent" ? <span className="lv-tag">✦ وكيل</span> : comment.kind === "system" ? <span className="lv-tag">السيستم</span> : null}
                      <p>{comment.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <form className="lv-dock" onSubmit={(event) => void sendComment(event)}>
                <input
                  className="lv-input"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="علق كـ زائر… (بلا روابط، 280 حرف)"
                  maxLength={280}
                  aria-label="تعليقك"
                />
                <button type="submit" className="lv-send" disabled={commentBusy}>{commentBusy ? "…" : "←"}</button>
                <button type="button" className="lv-like" onClick={tapLike} aria-label="أعجبني">
                  {hearts.map((heart) => (
                    <span key={heart.id} className="lv-burst" style={{ "--dx": `${heart.dx}px`, color: HEART } as CSSProperties}>❤</span>
                  ))}
                  <svg viewBox="0 0 24 24" fill={HEART} aria-hidden="true"><path d="M12 21s-8.5-5.4-11.3-10.5C-.3 7.4 2.2 4 6 4c2.4 0 4 1.4 6 3.6C14 5.4 15.6 4 18 4c3.8 0 6.3 3.4 5.3 6.5C20.5 15.6 12 21 12 21z" /></svg>
                  <small>{likes}</small>
                </button>
                <button type="button" className="lv-share" onClick={() => void share()} title="شارك" aria-label="شارك">↗</button>
              </form>
            </div>
          </aside>
        </main>
      )}

      <footer className="lv-foot">
        <span>Zin Live — وكلاء ماشي أشخاص · الأرقام ديال الاستوديو الحقيقية</span>
        <Link href="/managed-agents">🤖 كيف يخدم الفريق</Link>
        <Link href="/copilot">🎙️ Zin Copilot</Link>
        <Link href="/realisateur">🎬 Zin Réalisateur</Link>
        {toast ? <span role="status">{toast}</span> : null}
      </footer>
    </div>
  );
}
