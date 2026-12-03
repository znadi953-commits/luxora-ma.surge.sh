import { chargeRequest } from "@/billing/charge";
import type { Feature } from "@/billing/catalog";
import { freeDimensions, freeHdDimensions, freeVideoDimensions, freeWanDimensions } from "@/generation/catalog/free";
import { pictureWithFallbacks } from "@/generation/free/image-chain";
import { generateLtx2VideoNow, soundAspect } from "@/generation/free/hf-sound";
import { generateFreeVideoNow } from "@/generation/free/hf-video";
import { generateWanVideoNow } from "@/generation/free/hf-wan";
import { generateFreeImageNow } from "@/generation/free/pollinations";
import { storeFreeMedia } from "@/generation/free/results";

/* Images and clips asked for in the chat (```image / ```video blocks), made
   with the studio's free models inside this request — the same code paths as
   the studio's "Free" models — and stored like their results. Signed-in users; the tokens are
   given back when the job fails. */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const RATIOS = {
  image: ["1:1", "16:9", "9:16", "4:3", "3:4"],
  video: ["16:9", "9:16", "1:1"],
} as const;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { kind?: unknown; prompt?: unknown; ratio?: unknown; hd?: unknown; enhance?: unknown };
  /* the chat writes English prompts itself; the site photo swap sends alt texts, which Gemini rewrites */
  const enhance = body.enhance === true;
  const kind = body.kind === "image" || body.kind === "video" ? body.kind : null;
  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 1500) : "";
  if (!kind || !prompt) return Response.json({ error: "Send a kind (image or video) and a prompt" }, { status: 400 });
  const allowed: readonly string[] = RATIOS[kind];
  const ratio = typeof body.ratio === "string" && allowed.includes(body.ratio) ? body.ratio : allowed[0];
  const name = `free_${kind === "video" ? "v" : "h"}_${crypto.randomUUID()}`;
  const started = Date.now();
  const feature: Feature = kind === "video" ? (body.hd === true ? "video_sound" : "video") : body.hd === true ? "image_hd" : "image";
  const charge = await chargeRequest(request, enhance ? [{ feature }, { feature: "enhance" }] : [{ feature }], `${kind === "video" ? "Video" : "Image"}: ${prompt.slice(0, 80)}`);
  if (charge instanceof Response) return charge;
  const reply = (data: Record<string, unknown>) => Response.json(data, { headers: charge.headers });

  try {
    if (kind === "video" && body.hd === true) {
      /* "With sound": LTX-2 makes the soundtrack together with the picture */
      const bytes = await generateLtx2VideoNow({ prompt, enhance: false, duration: 4, aspectRatio: soundAspect(ratio) });
      const url = await storeFreeMedia(`${name}.mp4`, bytes, "video/mp4", prompt);
      return reply({ url, kind, ratio, model: "LTX-2 with sound · Hugging Face", ms: Date.now() - started });
    }
    if (kind === "video") {
      /* Wan 2.2 first (far better motion); LTX-Video when Wan's Space fails for
         another reason than the daily GPU time, which both share. */
      let bytes: Buffer;
      let model = "Wan 2.2 · Hugging Face";
      try {
        bytes = await generateWanVideoNow({ prompt, enhance: false, duration: 3, ...freeWanDimensions(ratio) });
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : String(caught);
        if (/GPU (time|runs) (is|are) used up/i.test(message) || Date.now() - started > 120_000) throw caught;
        console.warn("[chat-media] Wan 2.2 failed, trying LTX-Video", message);
        bytes = await generateFreeVideoNow({ prompt, enhance: false, duration: 3, ...freeVideoDimensions(ratio) });
        model = "LTX-Video · Hugging Face";
      }
      const url = await storeFreeMedia(`${name}.mp4`, bytes, "video/mp4", prompt);
      return reply({ url, kind, ratio, model, ms: Date.now() - started });
    }
    /* Pictures: the clean chain first — owner's key, Gemini, Cloudflare FLUX, then FLUX.1
       [schnell] on the free GPU — all without anything written on the picture. Pollinations
       keyless (which stamps its logo, as the owner reported) is now only the last resort,
       and the reply names the provider so the chat can say honestly when a logo is on it. */
    try {
      const pic = await pictureWithFallbacks({
        prompt,
        enhance,
        keyless: freeDimensions(ratio),
        hd: freeHdDimensions(ratio),
        aspectRatio: ratio,
        preferHd: body.hd === true,
      });
      const url = await storeFreeMedia(`${name}.${pic.ext}`, pic.bytes, pic.contentType, prompt);
      const label =
        pic.provider === "flux" ? "FLUX.1 · Hugging Face"
        : pic.provider === "cloudflare" ? "FLUX.1 · Cloudflare"
        : pic.provider === "gemini" ? "Gemini Image"
        : pic.provider === "openai" ? "OpenAI Image"
        : pic.provider === "deepai" ? "DeepAI"
        : "Pollinations";
      return reply({ url, kind, ratio, model: label, provider: pic.provider, note: pic.note, ...(pic.stamp ? { stamp: pic.stamp } : {}), ms: Date.now() - started });
    } catch (caught) {
      if (Date.now() - started > 240_000) throw caught;
      console.warn("[chat-media] clean image chain failed; last resort Pollinations", caught instanceof Error ? caught.message : String(caught));
      const bytes = await generateFreeImageNow({ prompt, enhance, ...freeDimensions(ratio) });
      const url = await storeFreeMedia(`${name}.jpg`, bytes, "image/jpeg", prompt);
      return reply({ url, kind, ratio, model: "Pollinations", provider: "pollinations", ms: Date.now() - started });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("[chat-media] failed", { kind, error: message });
    await charge.refund(`${kind} failed`);
    return Response.json({ error: message, refunded: charge.amount }, { status: 502, headers: charge.balance === null ? {} : { "X-Tokens-Balance": String(charge.balance + charge.amount) } });
  }
}
