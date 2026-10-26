"use client";

import { useCallback, useEffect, useState } from "react";

/* /review — the yes before the thing that cannot be undone.

   The agent proposes; this page decides. A pending item carries the exact payload, so approving it
   is not a leap of faith: the page shows the change and the button runs the same code the agent
   would have run. Rejecting runs nothing at all. */

type Review = {
  id: string;
  kind: string;
  title: string;
  status: string;
  result: string;
  preview: string;
  created_at: string;
  detail: Record<string, unknown>;
};

const TABS = ["pending", "approved", "rejected", "all"] as const;

export function ReviewClient() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/review?status=${tab}`).catch(() => null);
    if (!response?.ok) return;
    const data = (await response.json()) as { reviews?: Review[] };
    setReviews(data.reviews ?? []);
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = useCallback(
    async (review: Review, action: "approve" | "reject") => {
      setBusy(review.id);
      setNote("");
      try {
        const response = await fetch("/api/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, id: review.id }),
        });
        const data = (await response.json()) as { ok?: boolean; result?: string; rejected?: boolean; error?: string };
        setNote(data.error ?? (action === "approve" ? `done: ${data.result ?? ""}` : "rejected — nothing was run"));
        await load();
      } finally {
        setBusy("");
      }
    },
    [load],
  );

  return (
    <main className="zs-page zrv">
      <div className="zsg-head">
        <h1>Review</h1>
        <p>
          Anything the agent wants to do that cannot be undone — publishing a page to a live link, saving a tool into your account, opening a data
          project strangers can write to — waits here first. Approving runs it. Rejecting runs nothing.
        </p>
      </div>

      <div className="zrv-tabs">
        {TABS.map((entry) => (
          <button key={entry} type="button" data-on={tab === entry} onClick={() => setTab(entry)}>
            {entry}
          </button>
        ))}
      </div>

      {note ? <p className="zrv-note">{note}</p> : null}

      {reviews.length === 0 ? (
        <p className="zrv-empty">{tab === "pending" ? "Nothing is waiting for you." : "Nothing here yet."}</p>
      ) : (
        <div className="zrv-list">
          {reviews.map((review) => (
            <article key={review.id} className="zrv-card" data-status={review.status}>
              <header>
                <div>
                  <h2>{review.title}</h2>
                  <p>
                    {review.kind.replace(/_/g, " ")} · {new Date(review.created_at).toLocaleString("en-GB")} · {review.status}
                    {review.result ? ` · ${review.result}` : ""}
                  </p>
                </div>
                {review.status === "pending" ? (
                  <div className="zrv-actions">
                    <button type="button" onClick={() => void decide(review, "approve")} disabled={busy === review.id}>
                      {busy === review.id ? "…" : "Approve"}
                    </button>
                    <button type="button" className="zrv-reject" onClick={() => void decide(review, "reject")} disabled={busy === review.id}>
                      Reject
                    </button>
                  </div>
                ) : null}
              </header>
              <p className="zrv-preview">{review.preview}</p>
              {typeof review.detail?.html === "string" ? (
                <details>
                  <summary>the page itself</summary>
                  <iframe title="proposed page" srcDoc={review.detail.html as string} sandbox="" className="zrv-frame" />
                </details>
              ) : null}
              {typeof review.detail?.code === "string" ? (
                <details>
                  <summary>the code</summary>
                  <pre className="zrv-code">{String(review.detail.code)}</pre>
                </details>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <p className="zrv-foot">
        A proposal is a row, not a chat message: it survives a reload, and it does nothing until it is decided. The agent is told to say “waiting for
        your approval”, never “done”.
      </p>
    </main>
  );
}
