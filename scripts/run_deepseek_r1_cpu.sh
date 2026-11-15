#!/usr/bin/env bash
# Déploiement DeepSeek R1 sur Intel Xeon 6 (AMX requis) avec le backend CPU de SGLang.
# Recette issue du blog LMSYS/Intel (2025-07-14), ingérée dans la bibliothèque du chat.
# NE PAS lancer sur une machine sans AMX : le backend CPU natif l'exige.
set -euo pipefail
MODEL="${1:-int8}"   # int8 | fp8
git clone https://github.com/sgl-project/sglang.git 2>/dev/null || true
cd sglang/docker
docker build -t sglang-cpu:main -f Dockerfile.xeon .
docker run -it --privileged --ipc=host --network=host \
  -v /dev/shm:/dev/shm -v ~/.cache/huggingface:/root/.cache/huggingface \
  -p 30000:30000 -e "HF_TOKEN=${HF_TOKEN:-}" sglang-cpu:main /bin/bash -c '
if [ "'"$MODEL"'" = "fp8" ]; then
  SGLANG_CPU_OMP_THREADS_BIND="0-42|43-85|86-127|128-170|171-213|214-255" python3 -m sglang.launch_server --model deepseek-ai/DeepSeek-R1 --trust-remote-code --device cpu --disable-overlap-schedule --disable-radix-cache --tp 6 --mem-fraction-static 0.8 --max-total-tokens 63356
else
  SGLANG_CPU_OMP_THREADS_BIND="0-42|43-85|86-127|128-170|171-213|214-255" python3 -m sglang.launch_server --model meituan/DeepSeek-R1-Channel-INT8 --trust-remote-code --device cpu --disable-overlap-schedule --quantization w8a8_int8 --disable-radix-cache --tp 6 --mem-fraction-static 0.8 --max-total-tokens 63356
fi'
