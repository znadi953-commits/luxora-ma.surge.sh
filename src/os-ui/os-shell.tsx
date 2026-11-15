"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { readRegisterChoice } from "@/app-shell/register-store";
import { Icons, ZinMark } from "@/app-shell/icons";
import { CITIES, findCity, salaatInfo } from "@/islam/prayer";
import { asksForMatch, leagueAsked } from "@/sports/matches";

/* The desk itself: a rail of real places, one card that takes one instruction, the work in progress,
 * the files this device really holds, and a dock. Everything is wired to something that exists.
 *
 * The face's voice is here too, in the small print: the answer can be read out (the keyless voice in
 * src/voice/keyless.ts, through /api/voice/say), and if the question needs a real tool the card says
 * so and hands it to /agent instead of guessing.
 */

export type OsRun = { id: string; prompt: string; answer: string; ms: number; when: string; verdict: string };
export type OsAsset = { id: string; kind: string; title: string; url: string; when: string };

type Space = { id: string; label: string; note: string };
const SPACES: Space[] = [
  { id: "personal", label: "Personal", note: "votre vie : les prières, le match, les fichiers" },
  { id: "work", label: "Work", note: "le travail : le code, les sites, les leads" },
  { id: "ideas", label: "Ideas", note: "l-afkar: tswar, videos, l-musiqa" },
];

const PLACES: { id: string; href: string; label: string; icon: keyof typeof Icons; note: string }[] = [
  { id: "os", href: "/os", label: "Overview", icon: "home", note: "l-bureau" },
  { id: "apex", href: "/apex", label: "Face", icon: "face", note: "parlez à Zin, à la voix" },
  { id: "runs", href: "/runs", label: "Missions", icon: "queue", note: "kolchi li dar Zin" },
  { id: "skills", href: "/skills", label: "Memory", icon: "database", note: "ach t3ellem" },
  { id: "library", href: "/library", label: "Files", icon: "library", note: "kolchi li tsaweb" },
  { id: "flow", href: "/flow", label: "Automations", icon: "flow", note: "l-worflows" },
  { id: "mcp", href: "/mcp", label: "Connect", icon: "plug", note: "adawat l-agents khorin" },
  { id: "account", href: "/account", label: "Settings", icon: "wrench", note: "l-compte" },
];

const DOCK: { href: string; label: string; icon: keyof typeof Icons }[] = [
  { href: "/apex", label: "Face", icon: "face" },
  { href: "/match", label: "Match l-yom", icon: "ball" },
  { href: "/studio", label: "Studio", icon: "image" },
  { href: "/chat", label: "Chat", icon: "chat" },
  { href: "/agent", label: "Agent", icon: "agent" },
  { href: "/voice", label: "Voice", icon: "voice" },
  { href: "/watch", label: "Live", icon: "satellite" },
  { href: "/library", label: "Files", icon: "library" },
  { href: "/code", label: "Code", icon: "code" },
];

const KIND_GROUP: Record<string, string> = {
  image: "Tswar",
  video: "Video",
  audio: "Sawt",
  deck: "Wrdat",
  film: "Films",
  site: "Sites",
  vault: "Vaults",
  draft: "Drafts",
};

const ago = (iso: string) => {
  const at = new Date(iso).getTime();
  if (!Number.isFinite(at)) return "";
  const minutes = Math.round((Date.now() - at) / 60_000);
  if (minutes < 1) return "maintenant";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.round(hours / 24)} yom`;
};

export function OsShell({ name, runs, assets }: { name: string; runs: OsRun[]; assets: OsAsset[] }) {
  const [space, setSpace] = useState<Space>(SPACES[0]!);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [chain, setChain] = useState<{ label: string; ms?: number; model?: string } | null>(null);
  const [needTool, setNeedTool] = useState("");
  const [fileKind, setFileKind] = useState<string>("all");
  const [clock, setClock] = useState<Date | null>(null);
  const [matches, setMatches] = useState<{ count: number; line: string } | null>(null);
  const [speaking, setSpeaking] = useState("");
  const input = useRef<HTMLTextAreaElement | null>(null);
  const sound = useRef<HTMLAudioElement | null>(null);

  /* the clock starts in the browser: a greeting rendered on the server would be wrong by the time it
     arrives, and a countdown is only true in the second it is read */
  useEffect(() => {
    setClock(new Date());
    const beat = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(beat);
  }, []);

  /* the space is a context label, remembered on this device — not a decoration */
  useEffect(() => {
    const saved = window.localStorage.getItem("zin.os.space");
    const found = SPACES.find((row) => row.id === saved);
    if (found) setSpace(found);
  }, []);

  const chooseSpace = useCallback((next: Space) => {
    setSpace(next);
    try {
      window.localStorage.setItem("zin.os.space", next.id);
    } catch {
      /* storage blocked: the choice still holds for this visit */
    }
  }, []);

  /* today's football, from the same keyless feed as /match — the count, not a promise */
  useEffect(() => {
    let alive = true;
    fetch("/api/match?limit=3")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { matches?: { home: string; away: string; league: { short: string } }[]; total?: number } | null) => {
        if (!alive || !data?.matches?.length) return;
        const first = data.matches[0]!;
        setMatches({ count: data.total ?? data.matches.length, line: `${first.home} – ${first.away} · ${first.league.short}` });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const sky = useMemo(() => {
    if (!clock) return null;
    const info = salaatInfo({ city: findCity("casablanca") ?? CITIES[0]!, when: clock });
    return info;
  }, [clock]);

  const greeting = useMemo(() => {
    if (!clock) return "Salam";
    const hour = Number(clock.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Casablanca" }));
    const who = name ? `, ${name}` : "";
    if (hour < 5) return `Lil s3id${who}`;
    if (hour < 12) return `Sba7 l-khir${who}`;
    if (hour < 17) return `Msa l-khir${who}`;
    if (hour < 21) return `Msa l-khir${who}`;
    return `Msa l-khir${who}`;
  }, [clock, name]);

  const time = clock ? clock.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Casablanca" }) : "--:--";
  const day = clock ? clock.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Casablanca" }) : "";

  /* ── the one instruction ─────────────────────────────────────────────────── */

  const ask = useCallback(
    async (textGiven: string, local = false) => {
      const text = textGiven.trim();
      if (!text || busy) return;
      setBusy(true);
      setNeedTool("");
      setAnswer("");
      setChain(null);
      const started = Date.now();

      /* a question about today's football is answered from the feed, in words, before any model:
         it is a fact we already have, and a model that rephrases it can only make it wrong */
      if (asksForMatch(text)) {
        try {
          const league = leagueAsked(text);
          const response = await fetch(`/api/match?say=1${league ? `&league=${encodeURIComponent(league)}` : ""}`);
          const data = (await response.json()) as { say?: string; matches?: unknown[] };
          if (response.ok && data.say) {
            setAnswer(data.say);
            setChain({ label: "l-fixtures l-yom — feed 3omomi, bla model", ms: Date.now() - started });
            setBusy(false);
            return;
          }
        } catch {
          /* the feed is down: the agent below can still answer, and will say it does not know */
        }
      }

      if (local) {
        setAnswer(text);
        setChain({ label: "depuis notre code — sans modèle", ms: Date.now() - started });
        setBusy(false);
        return;
      }

      try {
        const response = await fetch("/api/apex/answer", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            messages: [{ role: "user", content: `${text}\n\n(space: ${space.id})` }],
            brief: `You are Zin, the assistant inside this person's desk (a page called Zin OS). The person is in the space "${space.label}" — ${space.note}. Answer in two or three short sentences, in the language they used.`,
          }),
        });
        const data = (await response.json()) as { text?: string; needTool?: boolean; question?: string; ms?: number; model?: string; error?: string };
        if (data.needTool && data.question) {
          setNeedTool(data.question);
          setChain({ label: "had l-su2al kayt7taj adawat", ms: data.ms });
        } else if (data.text) {
          setAnswer(data.text);
          setChain({ label: "jawab mobachar", ms: data.ms, model: data.model });
        } else {
          setAnswer(data.error || "Je n’ai pas pu répondre maintenant.");
        }
      } catch (error) {
        setAnswer(error instanceof Error ? error.message : String(error));
      } finally {
        setBusy(false);
      }
    },
    [busy, space],
  );

  /* the day, put together here from what we actually know: the sun, the fixture feed, this desk.
     Written twice on purpose: the summary is the one place in the studio where the words are made in
     our code and not by a model, so if the register is الفصحى the sentence has to be built in الفصحى —
     sending Latin Darija to the MSA voice would read it as letters. */
  const planMyDay = useCallback(() => {
    const fusha = readRegisterChoice() === "fusha";
    const lines: string[] = [];
    if (sky) {
      const left = sky.next.minutesLeft;
      const waiting = left >= 60 ? `${Math.floor(left / 60)} h ${String(left % 60).padStart(2, "0")} min` : `${left} minutes`;
      lines.push(
        fusha
          ? `Prochaine prière : ${sky.next.label} à ${sky.next.at}, dans ${waiting}.`
          : `L-w9t l-jay: ${sky.next.label} m3a ${sky.next.at} — b9a ${waiting}.`,
      );
    }
    if (matches) {
      lines.push(fusha ? `${matches.count} match(s) aujourd’hui, le premier : ${matches.line}.` : `${matches.count} match l-yom, l-lwel ${matches.line}.`);
    }
    if (runs.length) {
      lines.push(
        fusha
          ? `آخر مهمة: «${runs[0]!.prompt.slice(0, 60)}» — قبل ${ago(runs[0]!.when)}.`
          : `Dernier travail : « ${runs[0]!.prompt.slice(0, 60)} » — il y a ${ago(runs[0]!.when)}.`,
      );
    }
    if (assets.length) {
      const images = assets.filter((asset) => asset.kind === "image").length;
      const sounds = assets.filter((asset) => asset.kind === "audio").length;
      lines.push(fusha ? `${assets.length} fichier(s) au bureau : ${images} images et ${sounds} sons.` : `${assets.length} fichier f l-bureau — ${images} tswar o ${sounds} sawt.`);
    }
    if (!lines.length) lines.push(fusha ? "Je n’ai pas assez de données pour organiser votre journée." : "Je n’ai pas assez de données pour organiser votre journée.");
    setAnswer(lines.join(" "));
    setChain({ label: "depuis notre code : le soleil, le flux, le bureau — sans modèle" });
  }, [sky, matches, runs, assets]);

  const sayIt = useCallback(async () => {
    if (!answer.trim() || speaking) return;
    setSpeaking("Kayqra…");
    try {
      /* the register the person chose decides both the words and the voice (src/app-shell/register-store.ts) */
      const register = readRegisterChoice();
      const response = await fetch(`/api/voice/say?text=${encodeURIComponent(answer.slice(0, 900))}&register=${register}`);
      if (!response.ok) throw new Error(`sawt ${response.status}`);
      const engine = response.headers.get("x-zin-voice-engine") ?? "sawt";
      const el = sound.current ?? new Audio();
      sound.current = el;
      el.src = URL.createObjectURL(await response.blob());
      await el.play();
      setSpeaking(engine === "edge" ? "Sawt pro (Edge neural)" : engine === "gemini" ? "Sawt Gemini" : "Sawt keyless");
      el.onended = () => setSpeaking("");
    } catch (error) {
      setSpeaking(error instanceof Error ? error.message : String(error));
    }
  }, [answer, speaking]);

  /* ── the files ───────────────────────────────────────────────────────────── */

  const groups = useMemo(() => {
    const map = new Map<string, number>();
    for (const asset of assets) map.set(asset.kind, (map.get(asset.kind) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [assets]);

  const shown = fileKind === "all" ? assets.slice(0, 14) : assets.filter((asset) => asset.kind === fileKind).slice(0, 14);
  const recent = assets.slice(0, 3);

  return (
    <div className="os">
      <div className="os-wall" aria-hidden />

      <header className="os-bar">
        <Link href="/home" className="os-brand">
          <ZinMark />
          <span>
            Zin<b>.</b>OS
          </span>
        </Link>
        <nav className="os-spaces" aria-label="Spaces">
          {SPACES.map((row) => (
            <button
              key={row.id}
              type="button"
              className={space.id === row.id ? "on" : undefined}
              aria-pressed={space.id === row.id}
              onClick={() => chooseSpace(row)}
              data-space={row.id}
            >
              <i aria-hidden />
              {row.label}
            </button>
          ))}
        </nav>
        <div className="os-bar-right">
          <span className="os-chip" title="ce qui se passe aujourd’hui">
            {sky ? `${sky.next.label} ${sky.next.at}` : "—"}
          </span>
          <span className="os-clock">{time}</span>
          <span className="os-date">{day}</span>
        </div>
      </header>

      <aside className="os-rail">
        <div className="os-me">
          <div className="os-avatar" aria-hidden>
            <ZinMark />
          </div>
          <div>
            <b>{name || "Zin"}</b>
            <span>Votre agent, toujours là</span>
          </div>
        </div>

        <nav className="os-places" aria-label="Places">
          {PLACES.map((place) => {
            const Icon = Icons[place.icon];
            return (
              <Link key={place.id} href={place.href} className={place.id === "os" ? "on" : undefined} data-place={place.id}>
                <Icon />
                <span>{place.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="os-rail-foot">
          <p>{space.note}</p>
          <Link href="/apex" className="os-rail-cta">
            Parler à Zin
            <span aria-hidden>↗</span>
          </Link>
        </div>
      </aside>

      <main className="os-center">
        <section className="os-card" data-state={busy ? "busy" : "ready"}>
          <div className="os-status">
            <i aria-hidden />
            {busy ? "ZIN · KAYKHDEM" : "ZIN · WJEH READY"}
            {space.id !== "personal" ? <span className="os-space-tag">{space.label}</span> : null}
          </div>
          <h1>{greeting}</h1>
          <p className="os-sub">Votre journée est déjà en mouvement — dites-moi une chose et on commence.</p>

          <form
            className="os-box"
            onSubmit={(event) => {
              event.preventDefault();
              void ask(question);
              setQuestion("");
            }}
          >
            <textarea
              ref={input}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  const text = question;
                  setQuestion("");
                  void ask(text);
                }
              }}
              placeholder="Qu’est-ce que je fais ? (français, العربية, English…)"
              rows={2}
              aria-label="So what should happen?"
            />
            <div className="os-box-row">
              <button type="button" className="os-ghost" onClick={() => input.current?.focus()} title="écrire">
                <Icons.text />
              </button>
              <button
                type="button"
                className="os-ghost"
                title="parlez avec votre voix"
                onClick={() => {
                  const speech = (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (event: { results: { 0: { 0: { transcript: string } } } }) => void; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: (event: { results: { 0: { 0: { transcript: string } } } }) => void; start: () => void } });
                  const Engine = speech.SpeechRecognition ?? speech.webkitSpeechRecognition;
                  if (!Engine) {
                    setAnswer("Votre navigateur ne prend pas le micro. Écrivez la question — ou ouvrez /apex, qui a Whisper.");
                    return;
                  }
                  const recognition = new Engine();
                  recognition.lang = "ar-MA";
                  recognition.onresult = (event) => {
                    const said = event.results[0]![0]!.transcript;
                    setQuestion(said);
                    void ask(said);
                  };
                  recognition.start();
                }}
              >
                <Icons.voice />
              </button>
              <span className="os-spacer" />
              <button type="submit" className="os-send" disabled={busy || !question.trim()} aria-label="sift">
                <Icons.arrow />
              </button>
            </div>
          </form>

          <div className="os-quick">
            <button type="button" onClick={planMyDay} data-testid="plan-day">
              <Icons.sparkles />
              Khtet liya nhari
            </button>
            <Link href={`/agent?q=${encodeURIComponent(question || "bda mission")}`}>
              <Icons.bolt />
              Bda mission
            </Link>
            <button type="button" onClick={() => void ask("Quels matchs aujourd’hui ?")} data-testid="ask-match">
              <Icons.ball />
              Match l-yom
            </button>
          </div>

          {sky ? (
            <div className="os-day" aria-label="The day">
              {(["fajr", "dhuhr", "asr", "maghrib", "isha"] as const).map((key) => {
                const at = sky.times.times[key];
                const active = sky.next.name === key;
                return (
                  <span key={key} className={active ? "now" : undefined}>
                    {key === "dhuhr" ? "Dohr" : key === "asr" ? "L-3asr" : key === "maghrib" ? "L-maghrib" : key === "isha" ? "L-3icha" : "Fajr"}
                    <b>{at}</b>
                  </span>
                );
              })}
              <span>
                {sky.hijri.day} {sky.hijri.text.split(" ").slice(1).join(" ")}
              </span>
            </div>
          ) : null}

          {chain || answer || needTool ? (
            <div className="os-answer" data-testid="os-answer" aria-live="polite">
              {chain ? (
                <p className="os-chain">
                  <span aria-hidden>✓</span> {chain.label}
                  {chain.ms ? ` · ${chain.ms} ms` : ""}
                  {chain.model ? ` · ${chain.model}` : ""}
                </p>
              ) : null}
              {needTool ? (
                <p className="os-text">
                  Cette question demande des outils. Ouvrez l’agent et renvoyez-la :{" "}
                  <Link href={`/agent?q=${encodeURIComponent(needTool)}`}>“{needTool.slice(0, 90)}”</Link>
                </p>
              ) : null}
              {answer ? <p className="os-text">{answer}</p> : null}
              {answer ? (
                <div className="os-answer-actions">
                  <button type="button" onClick={() => void sayIt()} className="os-ghost" data-testid="say-answer">
                    <Icons.voice />
                    {speaking || "Smel3"}
                  </button>
                  <Link className="os-ghost" href="/apex">
                    <Icons.face />
                    Kmel f l-Face
                  </Link>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="os-block">
          <div className="os-block-head">
            <h2>Missions li kaydaro</h2>
            <Link href="/runs">Tout voir →</Link>
          </div>
          {runs.length ? (
            <ul className="os-missions">
              {runs.map((run) => (
                <li key={run.id} data-mission={run.id}>
                  <span className={`os-dot ${run.verdict === "wrong" ? "halt" : run.verdict === "good" ? "ok" : "run"}`} aria-hidden />
                  <div>
                    <b>{run.prompt.slice(0, 96)}</b>
                    <span>
                      {ago(run.when)} hadi · {run.ms} ms{run.verdict ? ` · ${run.verdict}` : ""}
                    </span>
                  </div>
                  <Link href={`/runs`} aria-label="ouvrir la mission">
                    <Icons.arrow />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="os-empty">
              <p>Ma kaynch mission ba3d.</p>
              <span>Dites-moi quelque chose là-haut — cela devient une mission.</span>
            </div>
          )}
        </section>

        <section className="os-block">
          <div className="os-block-head">
            <h2>Dernier travail</h2>
            <Link href="/library">Tout voir →</Link>
          </div>
          {recent.length ? (
            <div className="os-recent">
              {recent.map((asset) => (
                <Link key={asset.id} href="/library" className="os-recent-card" data-work={asset.kind}>
                  <span className="os-recent-icon" aria-hidden>
                    {asset.kind === "image" ? <Icons.image /> : asset.kind === "video" ? <Icons.video /> : asset.kind === "audio" ? <Icons.voice /> : <Icons.file />}
                  </span>
                  <b>{asset.title.slice(0, 40)}</b>
                  <span>
                    {KIND_GROUP[asset.kind] ?? asset.kind} · {ago(asset.when)}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="os-empty">
              <p>Ma kaynch fichier ba3d.</p>
              <span>Ouvrez /studio ou /voice — tout ce qui se fabrique apparaît ici.</span>
            </div>
          )}
        </section>
      </main>

      <aside className="os-files" aria-label="Files">
        <div className="os-files-head">
          <Icons.search />
          <input placeholder="Qelleb f l-fichiers…" aria-label="Search files" readOnly />
          <Icons.menu />
        </div>
        <nav className="os-files-nav">
          <button type="button" className={fileKind === "all" ? "on" : undefined} onClick={() => setFileKind("all")}>
            <Icons.home />
            L-bureau
          </button>
          {groups.map(([kind, count]) => (
            <button key={kind} type="button" className={fileKind === kind ? "on" : undefined} onClick={() => setFileKind(kind)} data-kind={kind}>
              <Icons.file />
              {KIND_GROUP[kind] ?? kind}
              <span>{count}</span>
            </button>
          ))}
          <Link href="/watch">
            <Icons.satellite />
            Network
          </Link>
          <Link href="/library">
            <Icons.library />
            Kolchi
          </Link>
        </nav>
        <div className="os-folders" aria-label="Folders">
          {[
            { kind: "image", label: "Tswar" },
            { kind: "audio", label: "Sawt" },
            { kind: "video", label: "Video" },
          ].map((folder) => (
            <button
              key={folder.kind}
              type="button"
              className={`os-folder${fileKind === folder.kind ? " on" : ""}`}
              onClick={() => setFileKind(fileKind === folder.kind ? "all" : folder.kind)}
              data-folder={folder.kind}
            >
              <i aria-hidden />
              <b>{folder.label}</b>
              <em>{groups.find(([kind]) => kind === folder.kind)?.[1] ?? 0}</em>
            </button>
          ))}
        </div>
        <div className="os-files-grid">
          {shown.length ? (
            shown.map((asset) => (
              <Link key={asset.id} href="/library" className="os-file" title={asset.title} data-file={asset.kind}>
                <span className="os-file-icon" aria-hidden>
                  {asset.kind === "image" ? <Icons.image /> : asset.kind === "video" ? <Icons.video /> : asset.kind === "audio" ? <Icons.voice /> : <Icons.file />}
                </span>
                <b>{asset.title.slice(0, 22)}</b>
                <span>{ago(asset.when)}</span>
              </Link>
            ))
          ) : (
            <p className="os-files-empty">Ma kaynch fichier f had l-9ism. Kolchi li kaytsaweb f l-sit kaybqa hna.</p>
          )}
        </div>
      </aside>

      <nav className="os-dock" aria-label="Dock">
        {DOCK.map((item) => {
          const Icon = Icons[item.icon];
          return (
            <Link key={item.href} href={item.href} title={item.label} aria-label={item.label} data-dock={item.label}>
              <Icon />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
