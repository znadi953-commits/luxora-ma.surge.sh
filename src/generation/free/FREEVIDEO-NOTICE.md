# FreeVideo v3 — a clip in 8 seconds, then checked before it ships

The free video model this site uses (Wan 2.2 fp8, on a public Hugging Face ZeroGPU Space) has
changed how it answers: it now returns the finished clip **synchronously**, in about 5–8 seconds for
a 2-second shot. The request shape is the same one we already send; nothing in this repository calls
`/v1/submit` or `/v1/check_status` any more, and a local run through `src/generation/free/hf-wan.ts`
produced a real 512×512 / 57-frame / 1.9 s MP4 on 2026-10-28.

## What is new in v3 that we do **not** use

| v3 feature | Why we skip it |
| --- | --- |
| `lora_paths` / `lora_weights` | needs third-party LoRA files we cannot audit or host |
| `num_frames` up to 201 at 16 fps | the free GPU budget is ~2 minutes a day; one 12 s clip spends it all |
| multi-GPU fan-out | not offered to the ZeroGPU visitor tier we call as |
| async `/v1/submit` + `/v1/check_status` | our request already blocks for ≤ 5 min and Vercel Hobby caps a function at 300 s — the sync path is strictly better here |

## The one rule we added on our side

Every file is read before it is stored (`src/generation/free/verify.ts`) and a clip whose index sits
behind the pictures is rewritten with the index first (`src/generation/free/faststart.ts`). On a phone,
"index last" means a black rectangle until the whole file arrives; after the pass, playback starts
immediately and **not one pixel changes** — `scripts/audit/audit_t93.py` decodes the first frame of the
clip before and after the rewrite and compares the hashes, then decodes the whole stream with ffmpeg.

Measured on this site's own output:

```
clip straight from the model : 512×512 · 1.9 s · 57 frames · avc1 · index last   → refused by verify
same clip after faststart()  : 512×512 · 1.9 s · 57 frames · avc1 · index first  → plays instantly
```

## The logo

The keyless image fallback (Pollinations) stamps `pollinations.ai` in the bottom-right corner. That is
their trade, not a bug: `nologo=true` is ignored on the anonymous tier, and since June 2026 they have
removed the legacy watermark parameters altogether ([their own changelog](https://github.com/pollinations/pollinations/blob/news/social/news/highlights.md)).
There are only two honest options, and this site does both:

1. **Bring a key** — `GEMINI_API_KEY` is already configured on this deployment; the HD image path
   (`FLUX.1-schnell` on ZeroGPU) makes pictures with no stamp at all, until the shared daily GPU
   budget is spent.
2. **Say it** — when a picture does come from the keyless source, `storeFreeMedia(..., { stamp:
   "pollinations" })` records `stamp` and `describe` on the asset in the library, so the file says what
   it is instead of pretending to be clean.

Nothing in this repository crops or paints over another service's watermark.
