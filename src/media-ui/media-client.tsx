"use client";

import { useState } from "react";

import { Icons } from "@/app-shell/icons";

/* The free media page: what you get, measured, before you make anything.
 *
 * The samples on this page are real: a clip this site's free video model made, the same clip after
 * this site's own pass moved its index to the front, and an image from the keyless fallback with the
 * logo that source stamps on everything. Press "read it" and the same reader the models are held to
 * reports what the file actually is. No account, no key, no upload. */

type Facts = {
  kind: "image" | "video";
  mime: string;
  bytes: number;
  width: number;
  height: number;
  durationSec?: number;
  frames?: number;
  faststart?: boolean;
  codec?: string;
  audio?: boolean;
  stamp?: string;
  problems: string[];
};

type Answer = { url: string; facts: Facts; describe: string; ok: boolean; problems: string[]; error?: string };

const SAMPLES = [
  {
    path: "/samples/clip-index-first.mp4",
    title: "A clip, as this site hands it over",
    note: "Made by the free video model, then this site moved the index to the front. It starts playing before the file finishes downloading — which is what a phone needs.",
    tone: "good" as const,
  },
  {
    path: "/samples/clip-index-last.mp4",
    title: "The same model, straight out of the box",
    note: "Exactly what the model returns. Every picture is there, the index is at the end, so a phone shows a black rectangle until the whole file arrives. This is the reason the site reads every clip.",
    tone: "bad" as const,
  },
  {
    path: "/samples/image-stamped.jpg",
    title: "A picture from the keyless fallback",
    note: "The free, no-account image source stamps its logo in the corner unless you bring a key. The site records that on the file instead of pretending it is not there.",
    tone: "warn" as const,
  },
];

export function MediaClient() {
  const [open, setOpen] = useState<string>("");
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [busy, setBusy] = useState<string>("");

  const read = async (path: string) => {
    setBusy(path);
    setOpen(path);
    try {
      const response = await fetch("/api/media/facts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: path }),
      });
      const data = (await response.json().catch(() => null)) as Answer | null;
      setAnswers((current) => ({ ...current, [path]: data ?? { error: `The reader answered ${response.status}.` } as Answer }));
    } catch (error) {
      setAnswers((current) => ({ ...current, [path]: { error: error instanceof Error ? error.message : "Failed." } as Answer }));
    } finally {
      setBusy("");
    }
  };

  return (
    <main className="zn-page md-page">
      <h1 className="zn-h1">
        <Icons.film /> Free media, measured
      </h1>
      <p className="zn-sub">
        Image and video made on this site are free and need no key. But &quot;free&quot; usually hides something — a logo in the corner, a
        file that will not play on a phone, a size you did not ask for. So every file this site makes is read before it is stored, and the
        reading is shown to you. The samples below are real output, not mock-ups: press <strong>Read it</strong> and the same reader reports
        what the file actually is.
      </p>

      <section className="md-samples" aria-label="Real samples">
        {SAMPLES.map((sample) => {
          const answer = answers[sample.path];
          return (
            <article key={sample.path} className="md-sample" data-tone={sample.tone}>
              <div className="md-media">
                {sample.path.endsWith(".mp4") ? (
                  <video src={sample.path} controls playsInline muted preload="metadata" />
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={sample.path} alt="A picture made by the free image source, with its logo in the corner" />
                )}
              </div>
              <div className="md-body">
                <h2>{sample.title}</h2>
                <p>{sample.note}</p>
                <div className="md-row">
                  <button type="button" className="zn-btn zn-btn-sm" onClick={() => void read(sample.path)} disabled={busy === sample.path}>
                    {busy === sample.path ? "Reading…" : "Read it"}
                  </button>
                  <code className="zn-faint">{sample.path}</code>
                </div>
                {open === sample.path && answer ? (
                  <div className={`md-facts ${answer.error || !answer.ok ? "md-facts-bad" : ""}`} data-testid="md-facts">
                    {answer.error ? (
                      <p>{answer.error}</p>
                    ) : (
                      <>
                        <p className="md-facts-line">{answer.describe}</p>
                        <ul>
                          <li>
                            {answer.facts.width}×{answer.facts.height} px
                          </li>
                          {answer.facts.kind === "video" ? (
                            <>
                              <li>{answer.facts.frames} frames</li>
                              <li>{answer.facts.durationSec} s</li>
                              <li>{answer.facts.faststart ? "index first — plays while downloading" : "index last — stalls on a phone"}</li>
                              <li>{answer.facts.codec}</li>
                            </>
                          ) : (
                            <li>{answer.facts.stamp ? `logo: ${answer.facts.stamp}` : "no stamp recorded"}</li>
                          )}
                        </ul>
                        {answer.problems.length ? <p className="md-problem">{answer.problems.join(" · ")}</p> : <p className="zn-faint">Nothing wrong with this file.</p>}
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </section>

      <section className="md-chain" aria-labelledby="md-chain-title">
        <h2 className="zn-h2" id="md-chain-title">
          Ask the chat for a photo — which provider answers
        </h2>
        <p className="zn-sub">
          One request, three providers, and the order is chosen so a logo stays out of your picture:
        </p>
        <ol className="md-chain-list">
          <li data-state="clean">
            <strong>1 · Gemini&apos;s image model</strong> — a plain picture, nothing written on it. Uses the key this site already
            has. <em>Free tier quotas for image models are separate from text: when that quota is 0 on the key, this step reports it and
            moves on.</em>
          </li>
          <li data-state="clean">
            <strong>2 · FLUX.1 [schnell] on Cloudflare Workers AI</strong> — inside every account&apos;s free daily allowance, and nothing
            written on the output. Used when <code>CLOUDFLARE_API_TOKEN</code> and <code>CLOUDFLARE_ACCOUNT_ID</code> are set; skipped with a
            reason when they are not.
          </li>
          <li data-state="clean">
            <strong>3 · FLUX.1 on the public free GPU</strong> — also nothing written on it. Spends the shared daily GPU budget it shares
            with the video model; resets every 24 hours.
          </li>
          <li data-state="stamped">
            <strong>4 · Pollinations, keyless</strong> — always works, and always stamps <code>pollinations.ai</code> in the bottom-right
            corner. This is the one that was giving you a logo. It is now the <em>last</em> resort instead of the first, and when it answers,
            the chat tells you so instead of staying quiet.
          </li>
        </ol>
        <p className="md-chain-note">
          Two ways to make step 3 unnecessary for good: give the Gemini key image quota (Google AI Studio → the key&apos;s plan), or let the
          free GPU budget reset — the HD button on every picture uses FLUX, which has no watermark at all.
        </p>
      </section>

      <section className="md-clean" aria-labelledby="md-clean-title">
        <h2 className="zn-h2" id="md-clean-title">
          Three free ways to make step 3 unnecessary
        </h2>
        <p className="zn-sub">None of them costs money. Each one takes about a minute, and the logo goes away for good.</p>
        <ul className="md-clean-list">
          <li>
            <strong>A free Pollinations key</strong> — <code>enter.pollinations.ai</code> gives a key on their free tier; their own docs say a
            key removes the logo. Put it in Vercel as <code>POLLINATIONS_TOKEN</code>: every picture from then on is clean, same provider,
            still no GPU and no bill.
          </li>
          <li>
            <strong>A free Cloudflare Workers AI token</strong> — 10,000 neurons a day, FLUX.1 [schnell] among the models, nothing written on
            the output. <code>CLOUDFLARE_API_TOKEN</code> + <code>CLOUDFLARE_ACCOUNT_ID</code>.
          </li>
          <li>
            <strong>Image quota on the Gemini key that is already here</strong> — the text half of the key works today; the image models on
            the free tier answer 429 until that key gets image quota. Nothing to code: the chain already tries Gemini first.
          </li>
        </ul>
        <p className="md-chain-note">
          Until one of them is in place, the chat does not pretend: the line under the picture reads
          <strong> “logo in the corner”</strong> instead of leaving you to notice it.
        </p>
      </section>

      <section className="md-rules" aria-labelledby="md-rules-title">
        <h2 className="zn-h2" id="md-rules-title">
          What this site promises about a free file
        </h2>
        <ol>
          <li>
            <strong>It plays.</strong> Every clip has its index moved to the front before it is stored, so a phone starts playing immediately.
            That pass changes no pixel — the audit decodes frames before and after and compares them.
          </li>
          <li>
            <strong>It says what it is.</strong> Size, length, frames, codec, whether it has sound: written into the library with the file, not
            discovered after export.
          </li>
          <li>
            <strong>It says what it is not.</strong> A free source that stamps its logo is recorded as stamped. Nothing is claimed clean that
            is not.
          </li>
          <li>
            <strong>A broken file is an error, not a result.</strong> A clip with no frames, an image with no header, a file with nothing
            playable inside — the site refuses it and says why, instead of showing you a black box.
          </li>
          <li>
            <strong>No key, no account, no card.</strong> The models behind this are public: a Hugging Face ZeroGPU Space and Pollinations&apos;
            keyless endpoint. Both have free daily budgets, and when a budget is spent the site says so instead of guessing.
          </li>
        </ol>
      </section>
    </main>
  );
}
