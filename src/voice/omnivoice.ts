import { downloadGradioFile, gradioChoices, gradioFileUrl, runGradio, uploadGradioFile } from "@/generation/free/gradio";

import { VoiceError } from "./errors";

/* VoiceStudio's engine (github.com/debpalash/VoiceStudio runs k2-fsa's
   OmniVoice locally): voice design and voice cloning in 600+ languages, here
   on public Hugging Face ZeroGPU Spaces — the official one, and Lahgtna, a
   fine-tune for Arabic dialects with a Moroccan Darija voice. Free within the
   daily GPU time shared with FLUX, LTX and Wan (each run asks for about a
   minute and a half of it). Server-only module. */

const OFFICIAL = (process.env.OMNIVOICE_SPACE_URL?.trim() || "https://k2-fsa-omnivoice.hf.space").replace(/\/+$/, "");
const DIALECTS = (process.env.OMNIVOICE_DIALECT_SPACE_URL?.trim() || "https://oddadmix-lahgtna-omnivoice-demo.hf.space").replace(/\/+$/, "");
const LABEL = "free voice GPU";
export const MAX_OMNI_CHARS = 600;

export const OMNI_LANGUAGES = [
  { id: "darija", label: "Darija (Moroccan)", space: "dialects", value: "Moroccan Lahgtna" },
  { id: "auto", label: "Auto (any language)", space: "official", value: "Auto" },
  { id: "ar", label: "Arabic", space: "official", value: "Standard Arabic" },
  { id: "fr", label: "French", space: "official", value: "French" },
  { id: "en", label: "English", space: "official", value: "English" },
  { id: "es", label: "Spanish", space: "official", value: "Spanish" },
  { id: "tzm", label: "Tamazight (Morocco)", space: "official", value: "Standard Moroccan Tamazight" },
  { id: "kab", label: "Kabyle", space: "official", value: "Kabyle" },
  { id: "dz", label: "Algerian Arabic", space: "dialects", value: "Algerian Lahgtna" },
  { id: "tn", label: "Tunisian Arabic", space: "dialects", value: "Tunisian Lahgtna" },
  { id: "eg", label: "Egyptian Arabic", space: "dialects", value: "Egyptian Lahgtna" },
  { id: "de", label: "German", space: "official", value: "German" },
  { id: "it", label: "Italian", space: "official", value: "Italian" },
  { id: "pt", label: "Portuguese", space: "official", value: "Portuguese" },
  { id: "tr", label: "Turkish", space: "official", value: "Turkish" },
] as const;

export type OmniRequest = {
  mode: "design" | "clone";
  text: string;
  language: string;
  speed?: number;
  /** design */
  gender?: string;
  age?: string;
  pitch?: string;
  whisper?: boolean;
  /** clone: a clean 3–20 s recording of the voice, and what it says (optional) */
  reference?: { bytes: Buffer; type: string };
  referenceText?: string;
};

export async function speakOmni(request: OmniRequest): Promise<Buffer> {
  const text = request.text.replace(/\s+/g, " ").trim();
  if (!text) throw new VoiceError(400, "Write the text to read first.");
  if (text.length > MAX_OMNI_CHARS) throw new VoiceError(400, `The free voice GPU reads ${MAX_OMNI_CHARS} characters at most per go.`);
  const language = OMNI_LANGUAGES.find((entry) => entry.id === request.language) ?? OMNI_LANGUAGES[0];
  const space = language.space === "dialects" ? DIALECTS : OFFICIAL;
  const speed = Math.min(Math.max(Number(request.speed) || 1, 0.5), 1.5);

  let output: unknown[];
  try {
    if (request.mode === "clone") {
      if (!request.reference?.bytes.length) throw new VoiceError(400, "Add a recording of the voice to clone (3 to 20 seconds).");
      const ext = /wav/.test(request.reference.type) ? "wav" : /mpeg|mp3/.test(request.reference.type) ? "mp3" : /ogg/.test(request.reference.type) ? "ogg" : "webm";
      const file = await uploadGradioFile(space, request.reference.bytes, `voice.${ext}`, request.reference.type || "audio/wav", LABEL);
      const choices = await gradioChoices(space, "_clone_fn", LABEL);
      output = await runGradio({
        space,
        apiName: "_clone_fn",
        label: LABEL,
        timeoutMs: 200_000,
        /* text, language, reference audio, its words, instruction, steps,
           guidance, denoise, speed, duration (auto), pre/post-process */
        data: [text, pick(choices[1], language.value), file, request.referenceText?.trim() ?? "", "", 32, 2, true, speed, null, true, true],
      });
    } else {
      const choices = await gradioChoices(space, "_design_fn", LABEL);
      output = await runGradio({
        space,
        apiName: "_design_fn",
        label: LABEL,
        timeoutMs: 200_000,
        /* text, language, steps, guidance, denoise, speed, duration (auto),
           pre/post-process, gender, age, pitch, style, English accent, Chinese dialect */
        data: [
          text,
          pick(choices[1], language.value),
          32,
          2,
          true,
          speed,
          null,
          true,
          true,
          pick(choices[9], request.gender),
          pick(choices[10], request.age),
          pick(choices[11], request.pitch),
          pick(choices[12], request.whisper ? "Whisper" : undefined),
          "Auto",
          "Auto",
        ],
      });
    }
  } catch (caught) {
    if (caught instanceof VoiceError) throw caught;
    throw new VoiceError(502, caught instanceof Error ? caught.message : String(caught));
  }
  const url = gradioFileUrl(space, output[0]);
  if (!url) throw new VoiceError(502, typeof output[1] === "string" && output[1] ? `the free voice GPU: ${output[1]}` : "the free voice GPU returned no audio");
  return downloadGradioFile(url, LABEL);
}

/** The dropdown value that starts with the English word (the Spaces add a translation after it). */
function pick(choices: string[] | null | undefined, wanted: string | undefined): string {
  if (!wanted || !choices?.length) return "Auto";
  const lower = wanted.toLowerCase();
  return choices.find((choice) => choice.toLowerCase() === lower) ?? choices.find((choice) => choice.toLowerCase().startsWith(lower)) ?? "Auto";
}
