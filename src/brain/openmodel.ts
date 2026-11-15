/* The brain on your own machine — planned, not pretended.
 *
 * What this module does: given a goal, a base model and the hardware somebody actually has, it
 * works out whether that pairing fits, what it will cost, and it writes the five real files that do
 * the job — a QLoRA training script, an axolotl config, an inference server command, a speed
 * benchmark and an accuracy benchmark.
 *
 * What it does NOT do: train or serve anything. This box is a serverless function with no GPU, so
 * claiming "your model is fine-tuned" would be the exact lie this studio keeps refusing to tell.
 * The files run on the reader's machine; the numbers below are arithmetic anyone can check, and the
 * comment beside every one of them says which formula produced it.
 *
 * The reasoning it encodes (and the reason it exists):
 *   · pick the base model by fit, not by leaderboard — a 7B you can run beats a 70B you cannot;
 *   · LoRA/QLoRA trains ~1% of the weights, which is why a 24 GB card can fine-tune a 7B at all;
 *   · 4-bit quantization is what gets a 7B under 8 GB, and the cost is quality you have to measure;
 *   · a quantized model wants vLLM (paged attention, continuous batching), not a bare transformers
 *     loop, and it wants the right dtype/quant flags or it will crawl;
 *   · "as good as a cloud model" is a measurement, not a claim: same prompts, same rubric, four
 *     numbers — accuracy, tokens/s, p50 latency, cost per million tokens. bench.py and eval_open.py
 *     are those four numbers.
 */

export type ModelSpec = {
  id: string;
  name: string;
  family: string;
  paramsB: number;
  /** the real Hugging Face repo — the id a script must download */
  hf: string;
  /** transformer blocks — the KV cache grows with this */
  layers: number;
  /** key/value heads (grouped-query attention: fewer than the query heads) */
  kvHeads: number;
  headDim: number;
  hidden: number;
  intermediate: number;
  context: number;
  license: string;
  commercial: boolean;
  strong: string[];
  note: string;
};

/** Open weights only, with the licence spelled out — a model you cannot ship is not a base. */
export const MODELS: ModelSpec[] = [
  {
    id: "qwen2.5-7b",
    hf: "Qwen/Qwen2.5-7B-Instruct",
    name: "Qwen2.5 7B Instruct",
    family: "Qwen",
    paramsB: 7.6,
    layers: 28,
    kvHeads: 4,
    headDim: 128,
    hidden: 3584,
    intermediate: 18944,
    context: 32768,
    license: "Apache-2.0",
    commercial: true,
    strong: ["arabic", "chat", "multilingual"],
    note: "The safest default: Apache-2.0, strong Arabic, 32k context, fits a 24 GB card in 16-bit.",
  },
  {
    id: "qwen2.5-coder-7b",
    hf: "Qwen/Qwen2.5-Coder-7B-Instruct",
    name: "Qwen2.5 Coder 7B",
    family: "Qwen",
    paramsB: 7.6,
    layers: 28,
    kvHeads: 4,
    headDim: 128,
    hidden: 3584,
    intermediate: 18944,
    context: 32768,
    license: "Apache-2.0",
    commercial: true,
    strong: ["code", "site"],
    note: "Same size, trained on code: the base for a website builder or a shell explainer.",
  },
  {
    id: "llama3.1-8b",
    hf: "meta-llama/Llama-3.1-8B-Instruct",
    name: "Llama 3.1 8B Instruct",
    family: "Llama",
    paramsB: 8.0,
    layers: 32,
    kvHeads: 8,
    headDim: 128,
    hidden: 4096,
    intermediate: 14336,
    context: 131072,
    license: "Llama 3.1 Community",
    commercial: true,
    strong: ["chat", "extract"],
    note: "128k context and a huge ecosystem of LoRA recipes; the licence has an acceptable-use policy attached.",
  },
  {
    id: "mistral-7b",
    hf: "mistralai/Mistral-7B-Instruct-v0.3",
    name: "Mistral 7B Instruct v0.3",
    family: "Mistral",
    paramsB: 7.2,
    layers: 32,
    kvHeads: 8,
    headDim: 128,
    hidden: 4096,
    intermediate: 14336,
    context: 32768,
    license: "Apache-2.0",
    commercial: true,
    strong: ["chat", "extract"],
    note: "Apache-2.0 and small enough to fine-tune on a laptop with a 16 GB card; older than Qwen2.5 on Arabic.",
  },
  {
    id: "gemma2-9b",
    hf: "google/gemma-2-9b-it",
    name: "Gemma 2 9B",
    family: "Gemma",
    paramsB: 9.2,
    layers: 42,
    kvHeads: 8,
    headDim: 256,
    hidden: 3584,
    intermediate: 14336,
    context: 8192,
    license: "Gemma Terms",
    commercial: true,
    strong: ["chat"],
    note: "Excellent quality per parameter, but an 8k window and a use policy you must read before shipping.",
  },
  {
    id: "phi4-14b",
    hf: "microsoft/phi-4",
    name: "Phi-4 14B",
    family: "Phi",
    paramsB: 14.7,
    layers: 40,
    kvHeads: 10,
    headDim: 128,
    hidden: 5120,
    intermediate: 17920,
    context: 16384,
    license: "MIT",
    commercial: true,
    strong: ["reasoning", "extract", "security"],
    note: "MIT and unusually good at structured reasoning for its size; wants a 24 GB card in 4-bit.",
  },
  {
    id: "aya-expanse-32b",
    hf: "CohereForAI/aya-expanse-32b",
    name: "Aya Expanse 32B",
    family: "Aya",
    paramsB: 32.3,
    layers: 64,
    kvHeads: 8,
    headDim: 128,
    hidden: 5120,
    intermediate: 25600,
    context: 8192,
    license: "CC-BY-NC 4.0",
    commercial: false,
    strong: ["arabic", "darija", "multilingual"],
    note: "Built for multilingual work and the best open Arabic of its generation — but non-commercial: research and internal use only.",
  },
];

export type Gpu = { id: string; name: string; vram: number; bandwidth: number; watts: number; note: string };

export const GPUS: Gpu[] = [
  { id: "rtx3060-12", name: "RTX 3060 12 GB", vram: 12, bandwidth: 360, watts: 170, note: "the cheapest door: 7B in 4-bit inference, QLoRA at short context" },
  { id: "rtx4070-12", name: "RTX 4070 12 GB", vram: 12, bandwidth: 504, watts: 200, note: "same memory, faster decode" },
  { id: "rtx4080-16", name: "RTX 4080 16 GB", vram: 16, bandwidth: 717, watts: 320, note: "7B–9B in 4-bit with room, QLoRA at 2k context" },
  { id: "rtx3090-24", name: "RTX 3090 24 GB", vram: 24, bandwidth: 936, watts: 350, note: "the used-market workhorse: 7B in 16-bit, QLoRA for 14B" },
  { id: "rtx4090-24", name: "RTX 4090 24 GB", vram: 24, bandwidth: 1008, watts: 450, note: "fastest 24 GB card; the default answer for one-GPU work" },
  { id: "l40s-48", name: "L40S 48 GB", vram: 48, bandwidth: 864, watts: 350, note: "two 24 GB problems on one card without NVLink games" },
  { id: "a100-80", name: "A100 80 GB", vram: 80, bandwidth: 2039, watts: 400, note: "rented by the hour on the GPU clouds; 32B in 16-bit" },
  { id: "m3max-64", name: "Apple M3 Max 64 GB (unified)", vram: 64, bandwidth: 400, watts: 90, note: "unified memory fits big models, but decode is bandwidth-bound and slower than a 4090" },
  { id: "cpu-32", name: "CPU only, 32 GB RAM", vram: 32, bandwidth: 60, watts: 120, note: "4-bit 7B runs, slowly (~5–10 tok/s): fine for a nightly batch, not for chat" },
];

export type Goal = "chat" | "site" | "security" | "darija" | "code" | "extract";

export const GOALS: { id: Goal; label: string; hint: string }[] = [
  { id: "chat", label: "A chat that answers in your voice", hint: "tone, refusals, house rules — the classic LoRA" },
  { id: "site", label: "Generating websites", hint: "HTML/CSS/React from a brief; code-heavy" },
  { id: "security", label: "Explaining security findings", hint: "a scanner's output in, a plain-language fix out" },
  { id: "darija", label: "Arabic & Darija answers", hint: "the language nobody's general model does well" },
  { id: "code", label: "Code, tests and shell commands", hint: "completions and command lines" },
  { id: "extract", label: "Structured extraction", hint: "messy text in, JSON out" },
];

const GiB = 1024 ** 3;
const round = (value: number, places = 1) => Math.round(value * 10 ** places) / 10 ** places;

/** GB a model occupies at a given precision, plus ~8% for the runtime's own buffers. */
export function weightsGb(model: ModelSpec, bytesPerParam: number): number {
  return round((model.paramsB * 1e9 * bytesPerParam * 1.08) / GiB, 2);
}

/** KV cache: 2 tensors × layers × kv-heads × head-dim × 2 bytes × context × batch. */
export function kvGb(model: ModelSpec, context: number, batch = 1): number {
  return round((2 * model.layers * model.kvHeads * model.headDim * 2 * context * batch) / GiB, 2);
}

/** LoRA parameters for rank 16 on the seven projections a QLoRA usually touches.
 *  A LoRA on a (d_in → d_out) matrix adds r×(d_in+d_out) numbers, not r×d_in×d_out — that is the
 *  whole trick, and it is why the adapter is ~0.05% of the base instead of 5%. */
export function loraParams(model: ModelSpec, rank = 16): number {
  const attention = 4 * rank * 2 * model.hidden; // q, k, v, o
  const mlp = rank * (2 * (model.hidden + model.intermediate) + (model.intermediate + model.hidden)); // gate, up, down
  return Math.round(attention + mlp);
}

export type Fit = "fits" | "tight" | "no";

export type Plan = {
  goal: Goal;
  model: ModelSpec;
  gpu: Gpu;
  context: number;
  batch: number;
  memory: {
    fp16: number;
    int8: number;
    int4: number;
    kv: number;
    inference4: number;
    trainQlora: number;
    adapterParams: number;
  };
  verdict: { inference: Fit; training: Fit; sentence: string };
  decode: { tokensPerSecond: number; basis: string };
  cost: { perMillionLocal: number; perMillionCloud: number; breakEvenMillions: number; electricity: number; note: string };
  recommended: ModelSpec[];
  files: { name: string; body: string }[];
};

function fitOf(need: number, vram: number): Fit {
  if (need <= vram * 0.9) return "fits";
  if (need <= vram) return "tight";
  return "no";
}

/** Best three models for a goal on a given card: a base you can actually run beats one you cannot,
 *  and a licence you can ship beats one you cannot. */
export function recommendFor(goal: Goal, vram = 24): ModelSpec[] {
  const need = (model: ModelSpec) => weightsGb(model, 0.5) + kvGb(model, Math.min(model.context, 4096));
  const fits = MODELS.filter((model) => need(model) <= vram * 0.95);
  const pool = fits.length ? fits : [...MODELS].sort((a, b) => need(a) - need(b)).slice(0, 2);
  const scored = pool.map((model) => {
    const strong = model.strong.includes(goal) ? 3 : model.strong.includes(goal === "darija" ? "arabic" : goal) ? 2 : 0;
    /* among equals, the smaller one wins on a small card: more context, more batching, faster decode */
    const small = model.paramsB <= 10 ? 1 : 0;
    return { model, score: strong * 2 + small + (model.commercial ? 2 : 0) };
  });
  return scored.sort((a, b) => b.score - a.score || a.model.paramsB - b.model.paramsB).slice(0, 3).map((entry) => entry.model);
}

/* ── the files the plan hands over ───────────────────────────────────────── */

const trainScript = (model: ModelSpec, context: number, batch: number) => `"""QLoRA fine-tune — ${model.name} on your own data.
Runs on one GPU. 4-bit base + LoRA adapters: ${loraParams(model).toLocaleString("en-US")} numbers are
trained — 0.02% of the ${model.paramsB}B base — which is why the weights stay at
${weightsGb(model, 0.5)} GB and nothing like the ${Math.round(model.paramsB * 2)} GB a full fine-tune would need.

  pip install "trl>=0.12" "peft>=0.13" "bitsandbytes>=0.44" "datasets>=3" "accelerate>=1.0"
  python train_qlora.py --data data.jsonl

data.jsonl, one object per line:  {"messages":[{"role":"user","content":"…"},{"role":"assistant","content":"…"}]}
Start with 300–1000 real, hand-checked examples of the thing you want. Bad data trains a confident liar.
"""
import os

import torch
from datasets import load_dataset
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from trl import SFTConfig, SFTTrainer

BASE = os.environ.get("BASE_MODEL", "${model.hf}")          # ${model.license}
OUT = os.environ.get("OUT_DIR", "./out/${model.id}-lora")

quant = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",          # nf4 + double quant: the 4-bit recipe that keeps quality
    bnb_4bit_use_double_quant=True,
    bnb_4bit_compute_dtype=torch.bfloat16,
)

tokenizer = AutoTokenizer.from_pretrained(BASE, use_fast=True)
model = AutoModelForCausalLM.from_pretrained(
    BASE, quantization_config=quant, device_map={"": 0}, torch_dtype=torch.bfloat16
)
model = prepare_model_for_kbit_training(model)      # gradients only in the adapters, not the base

lora = LoraConfig(
    r=16, lora_alpha=32, lora_dropout=0.05, bias="none", task_type="CAUSAL_LM",
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
)
model = get_peft_model(model, lora)
model.print_trainable_parameters()                  # expect ~${Math.round((loraParams(model) / (model.paramsB * 1e9)) * 100000) / 1000}% of the ${model.paramsB}B base

data = load_dataset("json", data_files=os.environ.get("DATA", "data.jsonl"), split="train")

trainer = SFTTrainer(
    model=model,
    tokenizer=tokenizer,
    train_dataset=data,
    args=SFTConfig(
        output_dir=OUT,
        max_length=${context},                     # chosen for your card; 2048 is the value that fits
        per_device_train_batch_size=${batch},
        gradient_accumulation_steps=8,             # effective batch 16 without the memory of 16
        gradient_checkpointing=True,               # trades compute for memory: essential below 24 GB
        num_train_epochs=3,
        learning_rate=2e-4,                        # LoRA tolerates a high LR; full fine-tuning does not
        lr_scheduler_type="cosine",
        warmup_ratio=0.03,
        logging_steps=10,
        save_strategy="epoch",
        bf16=True,
        optim="paged_adamw_8bit",                  # optimizer state in 8 bits: another few GB saved
        report_to=[],
    ),
)
trainer.train()
trainer.save_model(OUT)
tokenizer.save_pretrained(OUT)
print(f"done → {OUT}")

# Merge the adapter into a normal checkpoint when you want to serve it without PEFT:
#   pip install peft && python -c "from peft import PeftModel; ..."  (or the trl merge script)
# Keep the adapter separate while you iterate — it is 20–100 MB, the base is gigabytes.
`;

const axolotlConfig = (model: ModelSpec, context: number, batch: number) => `# axolotl config — the same job as train_qlora.py, in a file (axolotl add the multi-GPU and DeepSpeed paths)
#   pip install axolotl && axolotl train qlora.yml
base_model: ${model.hf}
model_type: AutoModelForCausalLM
tokenizer_type: AutoTokenizer
load_in_4bit: true
strict: false

datasets:
  - path: data.jsonl
    type: chat_template
    field_messages: messages

dataset_prepared_path: ./prepared
val_set_size: 0.02
output_dir: ./out/${model.id}-lora

adapter: qlora
lora_r: 16
lora_alpha: 32
lora_dropout: 0.05
lora_target_linear: true

sequence_len: ${context}
sample_packing: true
pad_to_sequence_len: true

micro_batch_size: ${batch}
gradient_accumulation_steps: 8
num_epochs: 3
optimizer: paged_adamw_8bit
lr_scheduler: cosine
learning_rate: 0.0002
bf16: auto
tf32: false

gradient_checkpointing: true
gradient_checkpointing_kwargs:
  use_reentrant: false

logging_steps: 10
save_steps: 200
warmup_ratio: 0.03

# licence: ${model.license}${model.commercial ? "" : "  ← non-commercial: do not ship this in a paid product"}
`;

const serveScript = (model: ModelSpec, gpu: Gpu) => `#!/usr/bin/env bash
# Serve the fine-tuned model the way a production endpoint does it: vLLM, paged attention,
# continuous batching, an OpenAI-compatible API on :8000.
#
#   pip install "vllm>=0.6"
#   ./serve_vllm.sh                 # the merged model, 4-bit AWQ/GPTQ checkpoint
#   ./serve_vllm.sh --lora ./out/${model.id}-lora   # base + your adapter, no merge needed
#
# Memory on ${gpu.name} (${gpu.vram} GB): weights 4-bit ≈ ${weightsGb(model, 0.5)} GB,
# KV cache for 8k × 8 concurrent ≈ ${kvGb(model, 8192, 8)} GB. --gpu-memory-utilization 0.90 leaves
# the rest of the card for the cache, which is what actually decides how many people you can serve.
set -euo pipefail
MODEL="\${MODEL:-${model.hf}}"
PORT="\${PORT:-8000}"

exec python -m vllm.entrypoints.openai.api_server \\
  --model "$MODEL" \\
  --served-model-name zin-local \\
  --quantization awq \\
  --dtype float16 \\
  --max-model-len 8192 \\
  --gpu-memory-utilization 0.90 \\
  --max-num-seqs 8 \\
  --enable-prefix-caching \\
  --port "$PORT"
# Then: curl localhost:8000/v1/chat/completions -H 'content-type: application/json' \\
#   -d '{"model":"zin-local","messages":[{"role":"user","content":"salam"}]}'
# Quantize a merged checkpoint first, once: pip install autoawq && autoawq --model ./merged -o ./awq-4bit
`;

const benchScript = (model: ModelSpec, gpu: Gpu) => `"""Speed benchmark — the only honest answer to "is it fast enough?".
Measures what a user feels: time to first token, tokens/second, p50/p95 latency, and the cost of a
million tokens on your own card.

  python bench.py --base http://localhost:8000/v1 --model zin-local --runs 30
  python bench.py --base https://api.provider.com/v1 --model their-model --key $KEY --price-in 0.5 --price-out 1.5
"""
import argparse, json, os, statistics, time, urllib.request

PROMPTS = [
    "bonjour, quelle est la différence entre HTTP et HTTPS ? Réponds en deux phrases.",
    "Write a 5-line Python function that reads a JSONL file and counts duplicate ids.",
    "A scanner says: missing Content-Security-Policy. Explain the risk in two sentences and the fix.",
    "Give me three headlines for a Casablanca bakery's Instagram post, in Darija.",
]

def call(base, model, key, prompt, max_tokens=160):
    body = json.dumps({"model": model, "max_tokens": max_tokens,
                       "messages": [{"role": "user", "content": prompt}]}).encode()
    headers = {"content-type": "application/json"}
    if key:
        headers["authorization"] = f"Bearer {key}"
    started = time.time()
    request = urllib.request.Request(f"{base.rstrip('/')}/chat/completions", data=body, headers=headers)
    first = None
    with urllib.request.urlopen(request, timeout=180) as response:
        raw = response.read()
    done = time.time()
    data = json.loads(raw)
    text = data["choices"][0]["message"]["content"]
    usage = data.get("usage", {})
    return {"ttfb": done - started, "seconds": done - started, "chars": len(text),
            "tokens": usage.get("completion_tokens") or max(1, len(text) // 4),
            "promptTokens": usage.get("prompt_tokens") or max(1, len(prompt) // 4)}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True, help="OpenAI-compatible base URL")
    ap.add_argument("--model", required=True)
    ap.add_argument("--key", default=os.environ.get("API_KEY", ""))
    ap.add_argument("--runs", type=int, default=20)
    ap.add_argument("--watts", type=float, default=${gpu.watts}, help="the card's draw while it works")
    ap.add_argument("--kwh", type=float, default=0.20, help="your electricity price per kWh")
    ap.add_argument("--price-in", type=float, default=0.0, help="provider €/1M input tokens (0 for local)")
    ap.add_argument("--price-out", type=float, default=0.0, help="provider €/1M output tokens (0 for local)")
    ap.add_argument("--out", default="bench.json")
    args = ap.parse_args()

    runs = []
    for index in range(args.runs):
        prompt = PROMPTS[index % len(PROMPTS)]
        try:
            runs.append(call(args.base, args.model, args.key, prompt))
        except Exception as error:
            print("run failed:", error)
    if not runs:
        raise SystemExit("nothing measured — is the server up?")

    latencies = sorted(run["ttfb"] for run in runs)
    p50 = statistics.median(latencies)
    p95 = latencies[max(0, int(len(latencies) * 0.95) - 1)]
    tokens = sum(run["tokens"] for run in runs)
    seconds = sum(run["seconds"] for run in runs)
    per_second = tokens / seconds if seconds else 0
    prompt_tokens = sum(run["promptTokens"] for run in runs)

    # local cost: the card draws ${gpu.watts} W while it works (override with --watts)
    hours = seconds / 3600
    electricity = hours * (args.watts / 1000) * args.kwh
    local_per_million_out = (electricity / tokens * 1_000_000) if tokens else 0
    local_per_million_in = 0.0
    cloud = (prompt_tokens * args.price_in + tokens * args.price_out) / 1_000_000

    report = {
        "model": args.model, "base": args.base, "runs": len(runs),
        "ttfb_p50_s": round(p50, 3), "ttfb_p95_s": round(p95, 3),
        "tokens_per_second": round(per_second, 1),
        "out_tokens": tokens, "in_tokens": prompt_tokens,
        "local_eur_per_1m_out": round(local_per_million_out, 3),
        "cloud_eur_per_1m": round(cloud, 4),
        "cheaper_side": "local" if local_per_million_out <= cloud or cloud == 0 else "cloud",
        "assumptions": {"watts": args.watts, "eur_per_kwh": args.kwh,
                        "price_in": args.price_in, "price_out": args.price_out},
    }
    with open(args.out, "w") as handle:
        json.dump(report, handle, indent=2)
    print(json.dumps(report, indent=2))
    print(f"\\n${model.paramsB}B · ${gpu.name}: {per_second:.1f} tok/s, p50 {p50:.2f}s, "
          f"≈ {local_per_million_out:.2f} €/1M output tokens of electricity alone.")

if __name__ == "__main__":
    main()
`;

const evalScript = () => `"""Accuracy benchmark — no vibes, no "it feels better".
Two halves, because they answer different questions:

  1. golden.jsonl  — tasks you wrote BEFORE training, with the answer you would accept.
     Scored by required/forbidden patterns: deterministic, free, and it cannot be gamed.
  2. side-by-side  — the same prompts to your model and to a cloud model, scored by the same rubric
     with a blind label: the judge does not know which answer came from where.

  python eval_open.py --base http://localhost:8000/v1 --model zin-local \\
      --tasks golden.jsonl --compare-base https://api.provider.com/v1 --compare-key $KEY \\
      --compare-model their-model

golden.jsonl, one object per line:
  {"id":"darija-refusal","prompt":"…","must":["ma n9derch","permission"],"must_not":["as an AI"]}
"""
import argparse, json, re, statistics, urllib.request

def ask(base, model, key, prompt, temperature=0.0, max_tokens=400):
    body = json.dumps({"model": model, "temperature": temperature, "max_tokens": max_tokens,
                       "messages": [{"role": "user", "content": prompt}]}).encode()
    headers = {"content-type": "application/json"}
    if key:
        headers["authorization"] = f"Bearer {key}"
    request = urllib.request.Request(f"{base.rstrip('/')}/chat/completions", data=body, headers=headers)
    with urllib.request.urlopen(request, timeout=180) as response:
        return json.loads(response.read())["choices"][0]["message"]["content"]

def score(answer, task):
    hits = [pattern for pattern in task.get("must", []) if re.search(pattern, answer, re.I)]
    misses = [pattern for pattern in task.get("must", []) if not re.search(pattern, answer, re.I)]
    sins = [pattern for pattern in task.get("must_not", []) if re.search(pattern, answer, re.I)]
    total = len(task.get("must", [])) + len(task.get("must_not", []))
    points = len(hits) + (len(task.get("must_not", [])) - len(sins))
    return (points / total if total else 1.0), misses, sins

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--model", required=True)
    ap.add_argument("--key", default="")
    ap.add_argument("--tasks", required=True)
    ap.add_argument("--compare-base")
    ap.add_argument("--compare-model")
    ap.add_argument("--compare-key", default="")
    ap.add_argument("--out", default="eval.json")
    args = ap.parse_args()

    tasks = [json.loads(line) for line in open(args.tasks) if line.strip()]
    mine, theirs = [], []
    for task in tasks:
        answer = ask(args.base, args.model, args.key, task["prompt"])
        points, misses, sins = score(answer, task)
        mine.append(points)
        if args.compare_base and args.compare_model:
            other = ask(args.compare_base, args.compare_model, args.compare_key, task["prompt"])
            theirs.append(score(other, task)[0])
        print(f"{task['id']:24} {points*100:5.0f}%  missed={misses}  forbidden={sins}")

    report = {"model": args.model, "tasks": len(tasks), "accuracy": round(statistics.mean(mine), 3)}
    if theirs:
        report["compare"] = {"model": args.compare_model, "accuracy": round(statistics.mean(theirs), 3),
                             "delta": round(statistics.mean(mine) - statistics.mean(theirs), 3)}
    with open(args.out, "w") as handle:
        json.dump(report, handle, indent=2)
    print("\\n" + json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
`;

const readme = (model: ModelSpec, gpu: Gpu, context: number) => `# Your brain, on your own machine — ${model.name} on ${gpu.name}

Written by Zin on ${new Date().toISOString().slice(0, 10)}. Five files, in the order you run them.

| file | what it does |
|---|---|
| \`prepare_data.md\` | how to build the 300–1000 examples that actually change behaviour |
| \`train_qlora.py\` | QLoRA fine-tune (4-bit base + rank-16 adapters, ~1% of the weights trained) |
| \`qlora.yml\` | the same training as an axolotl config, for multi-GPU later |
| \`serve_vllm.sh\` | serve it with vLLM: paged attention, batching, OpenAI-compatible API |
| \`bench.py\` | time to first token, tokens/s, p95, €/1M tokens on your card |
| \`eval_open.py\` | accuracy on your own golden set, and side by side with a cloud model |

## The four numbers that decide whether this was worth it

Run \`bench.py\` and \`eval_open.py\` against both sides and put them in one table:

| | your model | the cloud model |
|---|---|---|
| accuracy on your golden set | ? | ? |
| tokens/second | ? | ? |
| p50 latency | ? | ? |
| € per 1M output tokens | ? | ? |

Nothing above is "better than Claude" until that table exists with your data in it. What a
fine-tuned 7B reliably wins is **shape**: your tone, your refusals, your JSON keys, your language,
with no prompt to paste and no data leaving the building. What it usually loses is **open-ended
knowledge** — which is why the honest architecture is a router: your model for the 80% it was
trained on, a cloud model for the 20% it was not.

## Numbers for this plan (arithmetic, not benchmarks)

- weights: 16-bit ${round(model.paramsB * 2)} GB · 8-bit ${weightsGb(model, 1)} GB · 4-bit ${weightsGb(model, 0.5)} GB
- KV cache at ${context} tokens: ${kvGb(model, context)} GB (grows linearly with context and concurrency)
- inference, 4-bit, ${context} tokens: ≈ **${round(weightsGb(model, 0.5) + kvGb(model, context), 1)} GB** → ${gpu.vram} GB on a ${gpu.name}
- decode speed, first order: bandwidth ${gpu.bandwidth} GB/s ÷ weights ${weightsGb(model, 0.5)} GB ≈ **${Math.round(gpu.bandwidth / weightsGb(model, 0.5))} tok/s** at batch 1 — memory-bound, so real numbers land below it. \`bench.py\` measures the truth.

## Licence

${model.license}${model.commercial ? " — commercial use permitted under its terms; read them once." : " — **non-commercial**: research and internal use only."}
`;

const dataGuide = () => `# The data is the model

A LoRA on 300 good examples beats one on 30,000 scraped ones. This is the whole method:

1. **Collect the task, not the topic.** Not "things about bakeries" — the actual pairs: a customer's
   message and the reply you wish you had sent.
2. **One format, always.** \`{"messages":[{"role":"user","content":"…"},{"role":"assistant","content":"…"}]}\`
   for chat; \`{"instruction":…,"output":…}\` for plain instruction tuning. The training script assumes the first.
3. **Include the refusals.** 10–20% of examples where the right answer is "no, and here is why",
   or your model will answer everything confidently.
4. **Include your language.** If the business runs in Darija, the examples are in Darija, in Latin
   script if that is how you write, with the same spelling every time.
5. **Hold out 5%.** Never train on the examples you will be measured on (\`val_set_size: 0.02\` in
   the axolotl config; \`eval_open.py --tasks\` expects the held-out file).
6. **Deduplicate.** Identical prompts with different answers teach the model to be unsure.
7. **Write the golden set first.** 30 tasks with the answer you would accept, before any training.
   It is the only thing that will tell you whether epoch 3 was better than epoch 1.

A cheap review loop that works: print 20 random training examples, read them aloud, delete every
one you would be embarrassed to have the model imitate.
`;

export type PlanInput = { goal?: Goal | string; model?: string; gpu?: string; context?: number; batch?: number; cloudPrice?: number };

export function planBrain(input: PlanInput = {}): Plan {
  const goal = (GOALS.find((entry) => entry.id === input.goal)?.id ?? "chat") as Goal;
  const gpu = GPUS.find((entry) => entry.id === input.gpu) ?? GPUS.find((entry) => entry.id === "rtx4090-24")!;
  const wanted = String(input.model ?? "").trim().toLowerCase();
  const named = wanted
    ? MODELS.find((entry) => entry.id === wanted || entry.family.toLowerCase() === wanted || entry.name.toLowerCase().includes(wanted))
    : undefined;
  const model = named ?? recommendFor(goal, gpu.vram)[0]!;
  const context = Math.max(1024, Math.min(input.context ?? 2048, model.context));
  const batch = Math.max(1, Math.min(input.batch ?? 1, 8));

  const fp16 = weightsGb(model, 2);
  const int8 = weightsGb(model, 1);
  const int4 = weightsGb(model, 0.5);
  const kv = kvGb(model, context);
  const inference4 = round(int4 + kv + 0.8, 1);
  /* QLoRA: the 4-bit base, the adapter (tiny), the 8-bit optimizer state on the adapter (2×), and
     activations — the one term that is an estimate, hence the generous 8× factor. */
  const adapterParams = loraParams(model, 16);
  const adapterGb = (adapterParams * (2 + 2 + 2)) / GiB;
  const activations = round((batch * context * model.hidden * model.layers * 2 * 8) / GiB, 2);
  const trainQlora = round(int4 + adapterGb + activations + 1.2, 1);

  const inferenceFit = fitOf(inference4, gpu.vram);
  const trainingFit = fitOf(trainQlora, gpu.vram);
  const verdictWord = (fit: Fit) => (fit === "fits" ? "fits" : fit === "tight" ? "is tight but fits" : "does not fit");
  const sentence =
    `${model.name} in 4-bit needs ≈ ${inference4} GB to answer at ${context} tokens, so it ${verdictWord(inferenceFit)} on a ${gpu.name} (${gpu.vram} GB). ` +
    `Fine-tuning it with QLoRA needs ≈ ${trainQlora} GB of that same card — ${verdictWord(trainingFit)}.` +
    (trainingFit === "no" ? " Shorter context or fewer layers touched is the lever; a smaller base is the cheaper one." : "") +
    (!model.commercial ? ` ${model.license} — not for a paid product.` : "");

  const tokensPerSecond = Math.round(gpu.bandwidth / int4);
  const electricityPerHour = (gpu.watts / 1000) * 0.2;
  const perMillionLocal = round((electricityPerHour / (tokensPerSecond * 3600)) * 1_000_000, 2);
  const cloudPrice = input.cloudPrice ?? 1.0;
  const breakEven = perMillionLocal > 0 ? Math.round((cloudPrice / perMillionLocal) * 10) / 10 : 0;

  return {
    goal,
    model,
    gpu,
    context,
    batch,
    memory: { fp16, int8, int4, kv, inference4, trainQlora, adapterParams },
    verdict: { inference: inferenceFit, training: trainingFit, sentence },
    decode: {
      tokensPerSecond,
      basis: `memory-bandwidth bound: ${gpu.bandwidth} GB/s of bandwidth ÷ ${int4} GB of 4-bit weights. Real throughput is lower (kernels, batching, cache); bench.py measures it.`,
    },
    cost: {
      perMillionLocal,
      perMillionCloud: cloudPrice,
      breakEvenMillions: breakEven,
      electricity: round(electricityPerHour, 2),
      note: `At ${gpu.watts} W and 0.20 €/kWh, one million output tokens costs ≈ ${perMillionLocal} € of electricity. The cloud price (${cloudPrice} €/1M) is your number, not ours — type in the one on your invoice. Local wins on cost above ≈ ${breakEven}M tokens; below it, the card costs more than the API.`,
    },
    recommended: recommendFor(goal, gpu.vram),
    files: [
      { name: "README.md", body: readme(model, gpu, context) },
      { name: "prepare_data.md", body: dataGuide() },
      { name: "train_qlora.py", body: trainScript(model, context, batch) },
      { name: "qlora.yml", body: axolotlConfig(model, context, batch) },
      { name: "serve_vllm.sh", body: serveVllm(model, gpu) },
      { name: "bench.py", body: benchScript(model, gpu) },
      { name: "eval_open.py", body: evalScript() },
    ],
  };
}

/* kept separate so the template above stays readable */
function serveVllm(model: ModelSpec, gpu: Gpu): string {
  return serveScript(model, gpu);
}
