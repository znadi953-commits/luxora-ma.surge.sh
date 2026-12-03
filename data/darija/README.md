# M2 — darija Dataset v1

## What exists now (honest state)
- `darija_seed_v1.jsonl` — **1 021 authored records** (20 hand-written Moroccan
  templates × slots: 8 cities, 8 products, 7 prices, 5 delays), intents:
  commerce (prix/livraison/stock), support, rendez-vous, facture, paiement
  (COD/CMI), promo, conseil. Every record carries `source`, `license`
  ("internal-authored — owned by the project") and `consent`
  ("n/a — synthetic authored content"). This seed is 100% legally ours.
- `build_seed.py` — regenerates the seed deterministically (seed 42).
- `clean_dataset.py` — the expansion pipeline for owner-licensed sources:
  refuses rows without source/license/consent, redacts phones/emails/IBAN,
  dedupes, drops too-short rows.

## Target: 10,000 records — what is still needed (owner decision)
Licensed volume must come from real sources. Options, in order of safety:
1. The owner's own support conversations (WhatsApp Business exports) —
   requires customer-consent basis + redaction (pipeline does redaction).
2. Content authored for the project (FAQ, product pages) — free, immediate.
3. Purchased/licensed Moroccan corpora — verify license terms in writing.
NOT allowed: scraped private conversations, leaked datasets, or any corpus
without a documented license. That is both a legal (CNDP 09-08) and a
quality decision.

## Quality gates before training/reranking use (M7)
- Human review sample ≥ 5% per intent by a native darija speaker.
- Balance: no intent < 5% or > 25% of the corpus.
- Held-out test split (10%) frozen for the Moroccan exam (M3).

## External candidates vetted (from nainiayoub/moroccan-darija-datasets, checked 2026-11-19)
| Dataset | Size/type | License found | Verdict for Luxora (commercial) |
|---|---|---|---|
| DODa (darija-open-dataset/dataset) | 48,840 sentence rows in `sentences.csv` (darija Latin + Arabic script + EN) | **Repo LICENSE file: CC BY-NC 4.0**; README: commercial use requires contacting holders Aissam & Hamza (the 2021 paper's "MIT" claim is superseded by the repo license) | 🔴 **Do not ingest** until written commercial permission is obtained. First contact target — by far the best fit. |
| MSAC sentiment (Twitter) | 2,000 tweets | Not stated in source repo | 🔴 No license, no use. |
| IADD / QADI / QCRI dialect ID | 135k–540k tweets, mixed dialects | Research corpora (Twitter-derived) | 🟠 Research reference only; not Moroccan-pure, not instruction data. |
| Goud.ma summarization | 158k news articles (scraped news) | Not clearly stated | 🟠 Summarization, not chat; license to verify before any use. |
| OMCD offensive comments | 8,024 YouTube comments | Repo-stated research use | 🟠 Useful one day for a darija toxicity filter — check license first. |
| DVoice (ASR) | 2,992 audio files | Zenodo DOI record | 🟠 Later (voice, M-future); check license first. |
Rule confirmed: a list repo is a *discovery* source, never a license. The
LICENSE file at the dataset's own repo is the only authority.
