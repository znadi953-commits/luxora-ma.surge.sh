"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* The free Hugging Face GPU the HD image, video and voice-cloning models share: a free
   account gets a few runs and 5 GPU minutes a day. The studio shows what is left so a
   model never fails by surprise — and says when it comes back. */

export type GpuQuota = {
  ok: boolean;
  runsLeft: number | null;
  runsLimit: number | null;
  secondsLeft: number | null;
  secondsLimit: number | null;
  resetsAt: string | null;
  empty: boolean;
  error?: string;
};

const listeners = new Set<(quota: GpuQuota | null) => void>();
let latest: GpuQuota | null = null;
let inflight: Promise<void> | null = null;

/** Asks the server again (after a generation, when the tab comes back…). */
export function refreshGpuQuota(): Promise<void> {
  inflight ??= fetch("/api/gpu-quota", { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) return;
      latest = (await response.json()) as GpuQuota;
      for (const listener of listeners) listener(latest);
    })
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useGpuQuota(): GpuQuota | null {
  const [quota, setQuota] = useState<GpuQuota | null>(latest);
  useEffect(() => {
    listeners.add(setQuota);
    if (!latest) void refreshGpuQuota();
    const onFocus = () => void refreshGpuQuota();
    window.addEventListener("focus", onFocus);
    return () => {
      listeners.delete(setQuota);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return quota;
}

/** "01:02" in the visitor's own time. */
export function resetTime(quota: GpuQuota | null): string {
  if (!quota?.resetsAt) return "";
  const at = new Date(quota.resetsAt);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** One line for a model that needs the GPU, or "" when it is free to use right now. */
export function gpuWarning(quota: GpuQuota | null): string {
  if (!quota?.ok || !quota.empty) return "";
  const when = resetTime(quota);
  return `Today's free GPU is used up${when ? ` — it comes back at ${when}` : " — it comes back within 24 hours"}. Free Image (Pollinations) still works.`;
}

function BoltIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
    </svg>
  );
}

export function GpuQuotaPill({ busy }: { busy: boolean }) {
  const quota = useGpuQuota();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const wasBusy = useRef(busy);

  /* a run just finished: it may have used a GPU run */
  useEffect(() => {
    if (wasBusy.current && !busy) void refreshGpuQuota();
    wasBusy.current = busy;
  }, [busy]);

  const close = useCallback((event: MouseEvent) => {
    if (!wrap.current?.contains(event.target as Node)) setOpen(false);
  }, []);
  useEffect(() => {
    if (!open) return;
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open, close]);

  const runs = quota?.ok && quota.runsLeft !== null && quota.runsLimit ? `${quota.empty ? 0 : quota.runsLeft}/${quota.runsLimit}` : "";
  const count = !quota ? "…" : !quota.ok ? "" : runs || (quota.empty ? "0" : "✓");
  const when = resetTime(quota);

  return (
    <div className="ohf-gpu" ref={wrap}>
      <button
        type="button"
        className="ohf-key"
        data-busy={busy}
        data-ready={Boolean(quota?.ok && !quota.empty)}
        data-empty={Boolean(quota?.empty)}
        onClick={() => {
          setOpen(!open);
          void refreshGpuQuota();
        }}
        aria-expanded={open}
        aria-label="Free GPU left today"
        title="Free GPU left today (Hugging Face)"
      >
        <BoltIcon />
        <span className="ohf-key-text">GPU</span>
        {count ? <span className="ohf-gpu-count">{count}</span> : null}
        {quota?.empty && when ? <span className="ohf-key-text ohf-gpu-when">· {when}</span> : null}
        <span className="ohf-lamp" />
      </button>
      {open ? (
        <div className="ohf-gpu-pop" role="dialog" aria-label="Free GPU">
          <b>Free GPU today (Hugging Face)</b>
          {quota?.ok ? (
            <p>
              {quota.runsLeft !== null && quota.runsLimit ? (
                <>
                  <strong>{quota.runsLeft}</strong> of {quota.runsLimit} runs left
                </>
              ) : (
                "Runs available"
              )}
              {quota.secondsLeft !== null ? ` · ${Math.floor(quota.secondsLeft / 60)} min ${quota.secondsLeft % 60} s of GPU time` : ""}
              {when ? ` · comes back at ${when}` : ""}.
            </p>
          ) : (
            <p>{quota?.error ?? "Checking…"}</p>
          )}
          <p className="ohf-gpu-note">
            One run = one HD picture (FLUX), one clip (Wan 2.2, LTX, LTX-2 with sound) or one cloned voice. <b>Free Image · Pollinations</b> does not use the
            GPU and always works.
          </p>
        </div>
      ) : null}
    </div>
  );
}
