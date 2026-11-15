import { downloadGradioFile, gradioFileUrl, runGradio } from "./gradio";

/* CogVideoX-2B on its own public space (THUDM / zai-org). A second, different model behind a
 * different endpoint: when the LTX and Wan spaces are both refusing — the same account's free GPU
 * minutes are shared, but a space can also be down, restarting or full on its own — this is one
 * more real attempt instead of an excuse.
 *
 * The space takes a prompt, a step count and a guidance scale, and answers with one video file. */

const SPACE = (process.env.FREE_COGVIDEO_SPACE_URL?.trim() || "https://zai-org-cogvideox-2b-space.hf.space").replace(/\/+$/, "");
const LABEL = "free CogVideoX GPU";
const STEPS = 20;
const GUIDANCE = 6;

export async function generateCogVideoNow(input: { prompt: string }): Promise<{ bytes: Buffer; space: string; model: string }> {
  const prompt = input.prompt.trim().slice(0, 1500);
  if (!prompt) throw new Error("Enter a prompt");
  const output = await runGradio({
    space: SPACE,
    apiName: "generate",
    label: LABEL,
    timeoutMs: 200_000,
    data: [prompt, STEPS, GUIDANCE],
  });
  const url = gradioFileUrl(SPACE, output[0]);
  if (!url) throw new Error("CogVideoX returned no video");
  const bytes = await downloadGradioFile(url, LABEL);
  return { bytes, space: SPACE, model: "CogVideoX-2B" };
}
