"use client";

import { useCallback, useRef, useState } from "react";

import type { Lang } from "@/i18n/lang";
import { ROLES, type CmdId, type RoleId } from "@/bureau/roles";

/* Le bureau — six agents, un receveur de fiches, sept guichets de commande.
 *
 * Chaque agent a sa petite boîte : on tape un ordre, on envoie, il répond. Le receveur, lui, prend une
 * fiche entière (plusieurs lignes) et la distribue — c'est le seul qui découpe. La plume est le seul
 * agent qui parle à un modèle : sa carte le dit, et chaque réponse qu'elle rend porte la mention.
 *
 * Ce qui s'affiche sous chaque réponse n'est pas de la décoration : c'est la **fonction qui a tourné**
 * et, quand la phrase n'a été comprise par aucune voie, la mention « commande par défaut ».
 *
 * Deux voies, toujours nommées : le modèle du dépôt (`understand.ts`) et les mots-clés
 * (`roles.ts`). Le modèle ne choisit que des identifiants dans une liste fermée ; il ne produit
 * aucun chiffre. Une page qui cacherait la voie empruntée transformerait un routeur en oracle.
 */

type Fact = Record<string, unknown>;
type Understanding = {
  via: "llm" | "mots-cles";
  why: string;
  role: string | null;
  command: string | null;
  provider?: string;
  model?: string;
  ms?: number;
  fallback?: string;
};

type Reply = {
  ok?: boolean;
  understanding?: Understanding;
  line?: string;
  error?: string;
  facts?: Fact;
  ran?: string;
  command?: CmdId;
  model?: boolean;
  fiche?: { empreinte: string; lignes: { texte: string; role: string | null; command: string | null }[]; adressables: number; refusees: number; controles: string[] };
  roleName?: string;
  routed?: string;
  defaulted?: boolean;
  chain?: { role: RoleId; roleName: string; command: CmdId; line: string; ran: string; ok: boolean; facts: Fact }[];
};

type Entry = { id: number; who: string; title: string; line: string; ran: string; ok: boolean; note?: string; via?: string; model?: boolean };

const T = {
  fr: { banc: "Le banc d'essai", bancSub: "Neuf contrôles lancés pour de vrai, depuis cette page : un prix lu dans le catalogue, une route qui répond, une porte fermée qui reste fermée, l'empreinte d'une fiche. Aucun n'appelle un modèle.", bancRun: "Lancer les contrôles", bancAgain: "Relancer", bancOk: "contrôles verts", bancBad: "contrôles verts — regardez les rouges", free: "Hadra 7orra — écrivez ce que vous voulez", freeHint: "Français, anglais, arabe ou darija. Le modèle du studio lit la phrase, choisit qui répond — et les chiffres viennent toujours du catalogue, jamais du modèle.", freeSend: "Confier au bureau", send: "Envoyer", placeholder: "Écrivez l'ordre…", modelTag: "Cet agent parle à un modèle. Son texte est étiqueté comme tel, et aucun chiffre n'en sort.", log: "Journal du bureau", empty: "Aucun ordre encore. Donnez-en un à un rôle, ou une phrase au directeur.", clear: "Vider", ran: "fonction", def: "commande par défaut : aucun mot-clé reconnu" },
  en: { banc: "The test bench", bancSub: "Nine checks run for real from this page: a price read from the catalogue, a route that answers, a closed door still closed, a fiche's fingerprint. None of them calls a model.", bancRun: "Run the checks", bancAgain: "Run again", bancOk: "checks green", bancBad: "checks green — look at the red ones", free: "Free talk — write whatever you want", freeHint: "French, English, Arabic or Darija. The studio's model reads the sentence and picks who answers — the figures always come from the catalogue, never from the model.", freeSend: "Hand it to the office", send: "Send", placeholder: "Type the order…", modelTag: "This agent talks to a model. Its text is labelled as such, and no figure comes out of it.", log: "Office log", empty: "No order yet. Give one to a role, or a sentence to the director.", clear: "Clear", ran: "function", def: "default command: no keyword recognised" },
  ar: { banc: "منصة الاختبار", bancSub: "تسعة تحققات تُشغَّل فعلاً من هذه الصفحة: ثمن يُقرأ من الكتالوج، ومسار يجيب، وباب مغلق يبقى مغلقًا، وبصمة بطاقة. ولا واحد منها يستدعي نموذجًا.", bancRun: "شغّل التحققات", bancAgain: "أعِد التشغيل", bancOk: "تحققات خضراء", bancBad: "تحققات خضراء — انظر إلى الحمراء", free: "كلام حر — اكتب ما تريد", freeHint: "بالفرنسية أو الإنجليزية أو العربية أو الدارجة. نموذج الاستوديو يقرأ الجملة ويختار من يجيب — والأرقام دائمًا من الكتالوج، لا من النموذج.", freeSend: "سلّمها للمكتب", send: "أرسل", placeholder: "اكتب الأمر…", modelTag: "هذا الوكيل يتحدث إلى نموذج. نصّه موسوم كذلك، ولا يخرج منه أي رقم.", log: "سجل المكتب", empty: "لا أمر بعد. أعطِ أمرًا لدور، أو جملة للمدير.", clear: "إفراغ", ran: "الدالة", def: "أمر افتراضي: لم يُعرَف أي كلمة مفتاحية" },
} as const;

export function BureauClient({ lang }: { lang: Lang }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [free, setFree] = useState("");
  const [banc, setBanc] = useState<{ passed: number; total: number; probes: { nom: string; ok: boolean; detail: string; ms: number }[]; note?: string } | null>(null);
  const [bancBusy, setBancBusy] = useState(false);
  const [reading, setReading] = useState<string>("");
  const [speaking, setSpeaking] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const counter = useRef(0);
  const log = useRef<HTMLDivElement | null>(null);
  const t = T[lang];

  const push = useCallback((entry: Omit<Entry, "id">) => {
    counter.current += 1;
    setEntries((current) => [...current, { ...entry, id: counter.current }].slice(-30));
    window.setTimeout(() => log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" }), 60);
  }, []);

  const speak = useCallback((text: string) => {
    if (!text) return;
    audio.current?.pause();
    const player = new Audio(`/api/voice/say?text=${encodeURIComponent(text.slice(0, 400))}&lang=${lang === "ar" ? "ar" : lang === "en" ? "en" : "fr"}`);
    audio.current = player;
    setSpeaking("audio");
    player.onended = () => setSpeaking(null);
    player.onerror = () => setSpeaking(null);
    void player.play().catch(() => setSpeaking(null));
  }, [lang]);

  const askOffice = useCallback(
    async (text: string) => {
      if (text.trim().length < 3) return;
      setBusy("directeur");
      setReading("…");
      try {
        const response = await fetch("/api/bureau", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text }),
        });
        const data = (await response.json()) as Reply;
        const u = data.understanding;
        const via = u
          ? u.via === "llm"
            ? `compris par le modèle · ${u.provider ?? "?"}/${u.model ?? "?"} · ${u.ms ? `${u.ms} ms` : "même phrase déjà lue, réponse en cache"}${u.fallback ? ` · repli : ${u.fallback}` : ""}`
            : `mots-clés${u.fallback ? ` · ${u.fallback}` : ""}`
          : "—";
        setReading(via);
        if (data.chain?.length) {
          for (const step of data.chain) push({ who: step.roleName, title: step.command, line: step.line, ran: step.ran, ok: step.ok, via });
          push({ who: "Idriss", title: "délégation", line: data.line ?? "", ran: data.ran ?? "", ok: data.ok !== false, via });
        } else {
          push({ who: data.roleName ?? "bureau", title: String(u?.command ?? "réponse"), line: data.line ?? data.error ?? "Aucune réponse.", ran: data.ran ?? "", ok: data.ok !== false && !data.error, via });
        }
        if (data.line) speak(data.line);
      } catch (error) {
        setReading("");
        push({ who: "bureau", title: "échec", line: `L'appel a échoué : ${(error as Error).message}`, ran: "—", ok: false });
      } finally {
        setBusy(null);
        setFree("");
      }
    },
    [push, speak],
  );

  const send = useCallback(
    async (role: RoleId, text: string, command?: CmdId) => {
      const who = ROLES.find((entry) => entry.id === role)?.name ?? role;
      setBusy(role);
      try {
        const response = await fetch("/api/bureau", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ role, text, command }),
        });
        const data = (await response.json()) as Reply;
        if (data.chain?.length) {
          for (const step of data.chain) {
            push({ who: step.roleName, title: step.command, line: step.line, ran: step.ran, ok: step.ok });
          }
          push({ who, title: "délégation", line: data.line ?? "", ran: data.ran ?? "", ok: data.ok !== false });
        } else {
          push({
            who: data.roleName ?? who,
            /* la commande que le serveur a réellement exécutée, pas celle qu'on croyait demander */
            title: String(data.command ?? command ?? "commande"),
            line: data.line ?? data.error ?? "Aucune réponse — et aucune invention à la place.",
            ran: data.ran ?? "",
            ok: data.ok !== false && !data.error,
            note: data.fiche
              ? `fiche ${data.fiche.empreinte} · ${data.fiche.lignes?.length ?? 0} ligne(s) · ${data.fiche.adressables ?? 0} adressable(s) · ${data.fiche.refusees ?? 0} refusée(s)`
              : data.defaulted
                ? t.def
                : undefined,
            model: data.model === true,
          });
        }
        if (data.line) speak(data.line);
      } catch (error) {
        push({ who, title: "échec", line: `L'appel a échoué : ${(error as Error).message}`, ran: "—", ok: false });
      } finally {
        setBusy(null);
      }
    },
    [push, speak, t.def],
  );

  const lancerBanc = useCallback(async () => {
    setBancBusy(true);
    try {
      const response = await fetch("/api/bureau/banc", { cache: "no-store" });
      setBanc(await response.json());
    } catch {
      setBanc({ passed: 0, total: 0, probes: [], note: "Le banc n'a pas répondu. Rien n'est vérifié : ce n'est pas la même chose que « tout va bien »." });
    } finally {
      setBancBusy(false);
    }
  }, []);

  return (
    <div className="zbu-root">
      <div className="zbu-help">
        <span className="zbu-help-dot" aria-hidden="true" />
        <span className="zbu-help-text">
        La phrase libre est lue par le <b>modèle du studio</b> (chaîne gratuite, la même que le reste
        du site) : il choisit un rôle, une commande et une offre <em>dans une liste fermée</em>. Il
        n&apos;écrit aucune ligne et ne calcule aucun prix — tout ce qui est chiffré sort des fonctions.
        S&apos;il ne répond pas (panne, quota, 14 s), la page écrit <b>mots-clés</b> au lieu de faire
        croire qu&apos;un modèle a compris.
        </span>
      </div>

      {/* Hadra 7orra : une seule boîte, et le modèle décide qui répond */}
      <form
        className="zbu-free"
        onSubmit={(event) => {
          event.preventDefault();
          void askOffice(free);
        }}
      >
        <label className="zbu-free-label" htmlFor="zbu-free-input">
          {t.free}
        </label>
        <p className="zbu-free-hint">{t.freeHint}</p>
        <div className="zbu-free-row">
          <input
            id="zbu-free-input"
            type="text"
            value={free}
            maxLength={400}
            onChange={(event) => setFree(event.target.value)}
            placeholder="بغيت موقع وجواب على الثمن · combien pour un site et est-ce que tout marche ?"
          />
          <button type="submit" disabled={busy !== null || free.trim().length < 3}>
            {busy === "receveur" ? "…" : t.freeSend}
          </button>
        </div>
        {reading ? <p className={`zbu-free-reading ${reading.startsWith("compris") ? "is-llm" : ""}`}>{reading}</p> : null}
      </form>

      {/* Le banc : neuf contrôles réels, lançables d'un doigt. Aucun modèle ici — sinon ce serait une
          opinion, pas un contrôle. */}
      <section className="zbu-banc" aria-labelledby="zbu-banc-title">
        <div className="zbu-banc-head">
          <div>
            <h2 id="zbu-banc-title">{t.banc}</h2>
            <p className="zbu-banc-sub">{t.bancSub}</p>
          </div>
          <button type="button" className="zbu-banc-btn" onClick={() => void lancerBanc()} disabled={bancBusy || busy !== null}>
            {bancBusy ? "…" : banc ? t.bancAgain : t.bancRun}
          </button>
        </div>
        {banc ? (
          <>
            <p className={`zbu-banc-score ${banc.total && banc.passed === banc.total ? "is-ok" : "is-bad"}`}>
              {banc.total ? `${banc.passed}/${banc.total} ${banc.passed === banc.total ? t.bancOk : t.bancBad}` : banc.note}
            </p>
            <ul className="zbu-banc-list">
              {banc.probes.map((entry) => (
                <li key={entry.nom} className={entry.ok ? "ok" : "bad"}>
                  <span className="zbu-banc-dot" aria-hidden="true" />
                  <span className="zbu-banc-nom">{entry.nom}</span>
                  <code>{entry.detail}</code>
                  <span className="zbu-banc-ms">{entry.ms} ms</span>
                </li>
              ))}
            </ul>
            {banc.note && banc.total ? <p className="zbu-banc-note">{banc.note}</p> : null}
          </>
        ) : null}
      </section>

      <div className="zbu-roles">
        {ROLES.map((role) => {
          const isReceiver = role.id === "receveur";
          const draft = drafts[role.id] ?? "";
          return (
            <article key={role.id} className={`zbu-role ${isReceiver ? "is-receiver" : ""} ${role.model ? "is-model" : ""}`} data-role={role.id}>
              <div className="zbu-role-head">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={role.portrait} alt={`${role.name}, ${role.title[lang]}`} width={72} height={72} loading="eager" />
                <div>
                  <p className="zbu-role-title">{role.title[lang]}</p>
                  <h3 className="zbu-role-name">{role.name}</h3>
                </div>
                <span className="zbu-badge">{role.commands.length} cmd</span>
              </div>

              <p className="zbu-mission">{role.mission[lang]}</p>
              <p className="zbu-never">{role.never[lang]}</p>
              {role.model ? <p className="zbu-model">{t.modelTag}</p> : null}

              {/* la petite boîte : un ordre, un bouton — c'est tout */}
              <form
                className="zbu-box"
                onSubmit={(event) => {
                  event.preventDefault();
                  /* le receveur ne devine pas la fiche : sans texte, il n'y a rien à recevoir */
                  const value = isReceiver ? draft.trim() : draft.trim() || role.example[lang];
                  if (!value) return;
                  void send(role.id, value, isReceiver ? "fiche" : undefined);
                  if (!isReceiver) setDrafts((current) => ({ ...current, [role.id]: "" }));
                }}
              >
                {isReceiver ? (
                  <textarea
                    rows={4}
                    value={draft}
                    placeholder={role.example[lang] || t.placeholder}
                    onChange={(event) => setDrafts((current) => ({ ...current, [role.id]: event.target.value }))}
                    aria-label={`${t.placeholder} ${role.name}`}
                    maxLength={2000}
                  />
                ) : (
                  <input
                    type="text"
                    value={draft}
                    placeholder={role.example[lang] || t.placeholder}
                    onChange={(event) => setDrafts((current) => ({ ...current, [role.id]: event.target.value }))}
                    aria-label={`${t.placeholder} ${role.name}`}
                    maxLength={2000}
                  />
                )}
                <button type="submit" disabled={busy !== null}>
                  {busy === role.id ? "…" : t.send}
                </button>
              </form>

              <div className="zbu-cmds">
                {role.commands.map((command) => (
                  <button
                    key={command.id}
                    type="button"
                    className="zbu-cmd"
                    disabled={busy !== null}
                    title={command.runs}
                    onClick={() => void send(role.id, draft.trim(), command.id)}
                  >
                    {command.label[lang]}
                  </button>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      <section className="zbu-log-wrap">
        <div className="zbu-log-head">
          <h2>{t.log}</h2>
          <div className="zbu-log-actions">
            <button type="button" className="zbu-ghost" onClick={() => (speaking ? audio.current?.pause() : speak(entries[entries.length - 1]?.line ?? ""))} disabled={!entries.length}>
              {speaking ? "■" : "▶"} {speaking ? "stop" : "écouter"}
            </button>
            <button type="button" className="zbu-ghost" onClick={() => setEntries([])} disabled={!entries.length}>
              {t.clear}
            </button>
          </div>
        </div>
        <div className="zbu-log" ref={log} aria-live="polite">
          {!entries.length && <p className="zbu-log-empty">{t.empty}</p>}
          {entries.map((entry) => (
            <div key={entry.id} className={`zbu-entry ${entry.ok ? "" : "is-bad"}`}>
              <div className="zbu-entry-head">
                <b>{entry.who}</b>
                <span className="zbu-entry-cmd">{entry.title}</span>
                <span className={`zbu-dot ${entry.ok ? "ok" : "bad"}`} aria-label={entry.ok ? "ok" : "échec"} />
              </div>
              {entry.model ? <p className="zbu-entry-model">écrit par un modèle — pas un fait du dépôt</p> : null}
              <p className="zbu-entry-line">{entry.line}</p>
              <p className="zbu-entry-ran">
                {t.ran} : <code>{entry.ran || "—"}</code>
                {entry.note ? ` · ${entry.note}` : ""}
              </p>
              {entry.via ? <p className="zbu-entry-via">{entry.via}</p> : null}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
