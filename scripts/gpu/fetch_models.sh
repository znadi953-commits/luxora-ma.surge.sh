#!/bin/sh
# Every file the Wan 2.2 Animate template asks for, into ComfyUI's model folders.
#
# The sizes are not a guess: they were read from the servers with a HEAD request before this
# script was written, and they are the reason this workflow is NOT the one to start with.
#   animate fp8      17.6 GB      <- the model itself, scaled FP8, Kijai's build
#   animate bf16     32.9 GB      <- the original weights, if you have the VRAM
#   umt5 xxl fp8      6.4 GB      <- text encoder
#   clip vision h     1.2 GB
#   relight lora      1.4 GB
#   lightx2v lora     0.7 GB
#   wan 2.1 vae       0.24 GB
#   ------------------------------
#   about 27.5 GB on disk with the fp8 model (34 GB until you delete the bf16 download)
#
# Two consequences worth knowing BEFORE the download:
#   1. A free Kaggle notebook gives ~20 GB of disk. This does not fit. Cloud GPU storage is where
#      the money goes on this workflow, not the GPU hour.
#   2. The checkpoints have to be paged in and out of VRAM while sampling, so a 16 GB T4 will
#      crawl; 24 GB is the practical floor and 48 GB is comfortable.
#
#   COMFY=/path/to/ComfyUI sh fetch_models.sh
#   COMFY=/path/to/ComfyUI sh fetch_models.sh --fp8-only
set -eu
COMFY="${COMFY:-$HOME/ComfyUI}"
HF=https://huggingface.co

get() { # dir file url
  mkdir -p "$COMFY/models/$1"
  target="$COMFY/models/$1/$2"
  if [ -f "$target" ]; then echo "have  $1/$2"; return; fi
  echo "get   $1/$2"
  curl -L --fail --progress-bar -o "$target" "$3"
}

get diffusion_models Wan2_2-Animate-14B_fp8_e4m3fn_scaled_KJ.safetensors \
  "$HF/Kijai/WanVideo_comfy_fp8_scaled/resolve/main/Wan22Animate/Wan2_2-Animate-14B_fp8_e4m3fn_scaled_KJ.safetensors"
get text_encoders umt5_xxl_fp8_e4m3fn_scaled.safetensors \
  "$HF/Comfy-Org/Wan_2.1_ComfyUI_repackaged/resolve/main/split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors"
get vae wan_2.1_vae.safetensors \
  "$HF/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/vae/wan_2.1_vae.safetensors"
get clip_vision clip_vision_h.safetensors \
  "$HF/Comfy-Org/Wan_2.1_ComfyUI_repackaged/resolve/main/split_files/clip_vision/clip_vision_h.safetensors"
get loras lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors \
  "$HF/Kijai/WanVideo_comfy/resolve/main/Lightx2v/lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors"
get loras WanAnimate_relight_lora_fp16.safetensors \
  "$HF/Kijai/WanVideo_comfy/resolve/main/LoRAs/Wan22_relight/WanAnimate_relight_lora_fp16.safetensors"

if [ "${1:-}" != "--fp8-only" ]; then
  get diffusion_models wan2.2_animate_14B_bf16.safetensors \
    "$HF/Comfy-Org/Wan_2.2_ComfyUI_Repackaged/resolve/main/split_files/diffusion_models/wan2.2_animate_14B_bf16.safetensors"
fi

echo
echo "done. now:"
echo "  cd $COMFY && python main.py --listen 0.0.0.0 --port 8188"
echo "then drag templates/video_wan2_2_14B_animate.json onto the canvas."
