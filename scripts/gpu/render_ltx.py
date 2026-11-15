"""Render one clip with an open video model, on whatever GPU the machine happens to have.

Written to be pasted whole into a Kaggle or Colab cell:

    !pip -q install -U diffusers transformers accelerate imageio imageio-ffmpeg
    !python render_ltx.py "a paper boat drifting down a rainy Casablanca street, film grain"

Why this model: LTX-Video is the only open video model whose standard recipe is documented at
17.75 GB of VRAM, and it ships a 2B distilled variant that fits a free T4 (16 GB). Wan 2.2 at
ComfyUI's default settings wants a 48-80 GB card, so it is the wrong first target on a free tier.

The script picks the smallest model that is likely to fit, prints what it picked and why, and
writes output.mp4 next to itself. Nothing here needs our site: this is the "can we even do it"
step, before any queue exists.
"""
from __future__ import annotations

import argparse
import os
import time

import torch


def pick_model(vram_gb: float) -> tuple[str, bool]:
    """(model id, use_cpu_offload). Bigger cards get the better weights."""
    if vram_gb >= 40:
        return "Lightricks/LTX-Video-0.9.8-dev", False
    if vram_gb >= 22:
        return "Lightricks/LTX-Video-0.9.8-distilled", True
    # 16 GB (a free T4) or less: the 2B distilled model, offloading the text encoder
    return "Lightricks/LTX-Video-0.9.8-distilled-fp8", True


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("prompt", nargs="?", default="a paper boat drifting down a rainy street at night, film grain")
    parser.add_argument("--seconds", type=float, default=4.0)
    parser.add_argument("--width", type=int, default=704)
    parser.add_argument("--height", type=int, default=480)
    parser.add_argument("--steps", type=int, default=30)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--out", default="output.mp4")
    args = parser.parse_args()

    if not torch.cuda.is_available():
        raise SystemExit("No GPU here. On Kaggle: Settings -> Accelerator -> GPU T4 x2. On Colab: Runtime -> Change runtime type -> T4 GPU.")
    name = torch.cuda.get_device_name(0)
    vram = torch.cuda.get_device_properties(0).total_memory / 1e9
    print(f"GPU: {name} · {vram:.1f} GB VRAM")

    model_id, offload = pick_model(vram)
    print(f"model: {model_id} · cpu offload: {offload}")

    from diffusers import LTXPipeline
    from diffusers.utils import export_to_video

    started = time.time()
    pipe = LTXPipeline.from_pretrained(model_id, torch_dtype=torch.bfloat16)
    if offload:
        pipe.enable_model_cpu_offload()
    else:
        pipe.to("cuda")
    pipe.vae.enable_tiling()
    print(f"loaded in {time.time() - started:.1f}s")

    # 24 fps, and the frame count the model was trained on (a multiple of 8, plus one)
    frames = int(round(args.seconds * 24)) // 8 * 8 + 1
    started = time.time()
    video = pipe(
        prompt=args.prompt,
        negative_prompt="worst quality, inconsistent motion, blurry, jittery, distorted",
        width=args.width,
        height=args.height,
        num_frames=frames,
        num_inference_steps=args.steps,
        generator=torch.Generator(device="cpu").manual_seed(args.seed),
    ).frames[0]
    took = time.time() - started

    export_to_video(video, args.out, fps=24)
    size_mb = os.path.getsize(args.out) / 1e6
    print(f"rendered {frames} frames ({frames / 24:.1f}s of video) in {took:.0f}s -> {args.out} ({size_mb:.1f} MB)")
    print(f"about {took / frames:.2f}s per frame on a {name}")


if __name__ == "__main__":
    main()
