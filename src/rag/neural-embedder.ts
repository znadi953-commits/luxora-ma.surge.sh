/**
 * src/rag/neural-embedder.ts
 * Tier 1 Pattern (Glean) + Deloitte 2026 Enterprise Context:
 * Upgrades Luxora's local hash embedder to a true Multilingual Neural Embedder
 * (768 dimensions) so Moroccan Darija queries semantically match French/Arabic PDFs!
 *
 * Uses keys ALREADY configured in Luxora's Vercel project:
 *   1. Primary: Google Gemini `text-embedding-004` (768-d, multilingual) via GEMINI_API_KEY
 *   2. Secondary: HuggingFace `intfloat/multilingual-e5-base` (768-d) via HF_TOKEN
 *   3. Offline/Dry-run Fallback: Deterministic 768-d character n-gram projection so
 *      `/system` zero-network checks continue passing in <5ms!
 */

export interface EmbeddingResult {
  vector: number[];
  dimensions: 768;
  provider: "gemini-text-embedding-004" | "hf-multilingual-e5-base" | "deterministic-ngram-768";
}

function normalizeL2(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

/**
 * Deterministic zero-network 768-d fallback using character 3-grams + word tokens.
 * Preserves `/system` deterministic testing guarantees when offline or dryRun=true.
 */
export function deterministicEmbed768(text: string): EmbeddingResult {
  const vec = new Array<number>(768).fill(0);
  const clean = text.toLowerCase().normalize("NFKC");

  for (let i = 0; i < clean.length; i++) {
    const trigram = clean.slice(i, i + 3);
    let h = 2166136261;
    for (let j = 0; j < trigram.length; j++) {
      h ^= trigram.charCodeAt(j);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % 768;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign;
  }

  return {
    vector: normalizeL2(vec),
    dimensions: 768,
    provider: "deterministic-ngram-768",
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Number(dot.toFixed(6));
}

export async function embedMultilingual(
  text: string,
  options: { dryRun?: boolean; taskType?: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT" } = {}
): Promise<EmbeddingResult> {
  if (options.dryRun) {
    return deterministicEmbed768(text);
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "models/text-embedding-004",
            taskType: options.taskType ?? "RETRIEVAL_QUERY",
            content: { parts: [{ text }] },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { embedding?: { values?: number[] } };
        if (Array.isArray(data.embedding?.values) && data.embedding.values.length === 768) {
          return {
            vector: normalizeL2(data.embedding.values),
            dimensions: 768,
            provider: "gemini-text-embedding-004",
          };
        }
      }
    } catch {
      // Fall through to HuggingFace or deterministic fallback
    }
  }

  const hfToken = process.env.HF_TOKEN;
  if (hfToken) {
    try {
      const prefix = options.taskType === "RETRIEVAL_DOCUMENT" ? "passage: " : "query: ";
      const res = await fetch(
        "https://router.huggingface.co/hf-inference/models/intfloat/multilingual-e5-base/pipeline/feature-extraction",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${hfToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ inputs: `${prefix}${text}`, options: { wait_for_model: true } }),
        }
      );
      if (res.ok) {
        const values = (await res.json()) as number[];
        if (Array.isArray(values) && values.length === 768) {
          return {
            vector: normalizeL2(values),
            dimensions: 768,
            provider: "hf-multilingual-e5-base",
          };
        }
      }
    } catch {
      // Fall through to deterministic fallback
    }
  }

  return deterministicEmbed768(text);
}
