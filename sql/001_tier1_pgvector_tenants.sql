-- ============================================================================
-- Luxora Studio — Tier 1 Upgrade Migration (Neon / PostgreSQL + pgvector)
-- Enables:
--   1. Multilingual Neural Vector RAG (Darija <-> FR <-> AR <-> EN)
--   2. Multi-Tenant Client SOPs & Price Guardrails (Decagon/Sierra pattern)
--   3. FinOps Token & MAD Budget Tracking per Plan (Starter/Atelier/Studio)
--   4. Cryptographic Execution Receipts & HITL Telegram Approval Queue
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Multi-Tenant Client SOPs (Operating Procedures & Strict Price Catalog)
CREATE TABLE IF NOT EXISTS tenant_sops (
  tenant_id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  plan_tier TEXT NOT NULL DEFAULT 'starter' CHECK (plan_tier IN ('starter', 'atelier', 'studio')),
  currency TEXT NOT NULL DEFAULT 'MAD',
  languages TEXT[] NOT NULL DEFAULT ARRAY['ary-MA', 'fr', 'ar'],
  catalog_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  refuses_list TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  escalation_contact TEXT,
  telegram_chat_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Multilingual Neural RAG Chunks (768-d Gemini text-embedding-004 or multilingual-e5-base)
CREATE TABLE IF NOT EXISTS tenant_rag_chunks (
  chunk_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenant_sops(tenant_id) ON DELETE CASCADE,
  doc_title TEXT NOT NULL,
  source_ref TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'multi',
  content TEXT NOT NULL,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_rag_chunks_tenant
  ON tenant_rag_chunks (tenant_id);

-- HNSW index for sub-10ms cosine similarity search across Darija/FR/AR docs
CREATE INDEX IF NOT EXISTS idx_tenant_rag_chunks_embedding
  ON tenant_rag_chunks USING hnsw (embedding vector_cosine_ops);

-- 3. FinOps Monthly & Per-Run Usage Ledger
CREATE TABLE IF NOT EXISTS finops_ledger (
  run_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  plan_tier TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_mad NUMERIC(10, 4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finops_tenant_month
  ON finops_ledger (tenant_id, created_at DESC);

-- 4. Immutable Cryptographic Execution Receipts (Deloitte 2026 Governance)
CREATE TABLE IF NOT EXISTS execution_receipts (
  receipt_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  tool_calls_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  human_approved_by TEXT,
  payload_sha256 TEXT NOT NULL,
  hmac_signature TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. HITL Approval Checkpoints (Web + Telegram 1-Click Resume)
CREATE TABLE IF NOT EXISTS hitl_approvals (
  approval_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  proposed_action TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
