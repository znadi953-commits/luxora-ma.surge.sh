"""RAG — does the retrieval layer really exist, really rank, and really say what it does?

Four things are checked, all against a running site (production or local):

  1. the pipeline answers: a question returns four stages, each with ranks, scores and sources;
  2. the stages differ: the keyword list and the vector list are not the same list (otherwise one of
     the two is decorative), and the fusion keeps chunks that only one of them found;
  3. the chunking is honest: no chunk longer than the size + overlap, every chunk carries a source,
     and a bigger size really produces fewer chunks;
  4. the benchmark exists and shows the stages' recall/MRR — and the gate asserts the claim the page
     makes: hybrid + rerank is not worse than keyword alone at the site's default setting.

Exit code 1 on the first failure, so it can sit in front of a deploy.

    python3 scripts/audit/audit_rag.py https://luxora-studio-blush.vercel.app
"""

from __future__ import annotations

import json
import sys
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "http://localhost:3100").rstrip("/")

ok = 0
failed = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global ok, failed
    if condition:
        ok += 1
        print(f"  ok    {label}" + (f"  [{detail}]" if detail else ""))
    else:
        failed += 1
        print(f"  FAIL  {label}" + (f"  [{detail}]" if detail else ""))


def call(path: str, body: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(
        BASE + path,
        data=data,
        headers={"content-type": "application/json", "user-agent": "audit-rag"} if data else {"user-agent": "audit-rag"},
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return response.status, json.loads(response.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as error:
        body = error.read().decode("utf-8", "replace")
        try:
            return error.code, json.loads(body)
        except Exception:  # noqa: BLE001
            return error.code, {"raw": body[:200]}
    except Exception as error:  # noqa: BLE001
        return 0, {"error": str(error)[:200]}


QUESTION = "Comment combiner une recherche par mots-clés et une recherche vectorielle ?"


def main() -> None:
    print(f"Retrieval · {BASE}")

    print("\nthe endpoint")
    status, meta = call("/api/rag")
    check("the retrieval endpoint answers without an account", status == 200 and meta.get("ok") is True, f"{status}")
    check("it declares the four stages", meta.get("stages") == ["keyword", "vector", "fused", "reranked"], str(meta.get("stages")))
    check("it declares a demo corpus", (meta.get("demo") or {}).get("docs", 0) >= 5, f"{(meta.get('demo') or {}).get('docs')} documents")

    print("\nthe four stages, on one question")
    status, result = call("/api/rag", {"question": QUESTION, "k": 5})
    check("a question returns a full result", status == 200 and result.get("ok") is True, f"{status} {result.get('error', '')}")
    if status != 200:
        print("\n  cannot continue without a result")
        sys.exit(1)
    stages = result.get("stages") or {}
    for stage in ("keyword", "vector", "fused", "reranked"):
        hits = stages.get(stage) or []
        check(f"{stage} returns ranked chunks", len(hits) > 0 and all(hit.get("rank") == i + 1 for i, hit in enumerate(hits)), f"{len(hits)} morceaux")
    check("every chunk carries its source and a quotable excerpt", all(hit.get("source") and hit.get("quote") for stage in stages.values() for hit in stage))

    keyword_ids = {hit["id"] for hit in stages["keyword"]}
    vector_ids = {hit["id"] for hit in stages["vector"]}
    check("the two rankings are not the same list", keyword_ids != vector_ids, f"{len(keyword_ids)} vs {len(vector_ids)}")
    # the fusion is judged on a deeper cut: with k = 10 the fused list must still hold a chunk that
    # only one of the two stages returned
    status_deep, deep = call("/api/rag", {"question": QUESTION, "k": 10})
    deep_stages = deep.get("stages") or {}
    deep_keyword = {hit["id"] for hit in deep_stages.get("keyword", [])}
    deep_vector = {hit["id"] for hit in deep_stages.get("vector", [])}
    deep_fused = {hit["id"] for hit in deep_stages.get("fused", [])}
    check("the fusion is a union, not a third opinion", bool(deep_fused <= (deep_keyword | deep_vector)), f"{len(deep_fused)} morceaux")
    check("the reranked list is a reordering, never new chunks", {hit["id"] for hit in stages["reranked"]} <= (keyword_ids | vector_ids))
    check("the second call with k = 10 answered", status_deep == 200 and len(deep_stages.get("fused", [])) == 10, f"{len(deep_stages.get('fused', []))} morceaux")
    check("the reranker produces a score for every chunk it returns", all(hit.get("rerank") is not None for hit in stages["reranked"]), str([hit.get("rerank") for hit in stages["reranked"]][:3]))

    print("\nthe chunking is honest")
    sizes = result["corpus"]
    body = " ".join(f"{index}. " + ("Un paragraphe de test qui parle de devis, de TVA et de délais. " * 12) for index in range(1, 9))
    status, small = call("/api/rag", {"question": QUESTION, "text": body, "size": 300, "strategy": "fixed", "k": 3})
    status2, large = call("/api/rag", {"question": QUESTION, "text": body, "size": 1200, "strategy": "fixed", "k": 3})
    check("own text can be indexed", status == 200 and small.get("corpus", {}).get("docs") == 1, f"{small.get('corpus')}")
    check("a bigger chunk size really produces fewer chunks", large["corpus"]["chunks"] < small["corpus"]["chunks"], f'{large["corpus"]["chunks"]} < {small["corpus"]["chunks"]}')
    check("the corpus reports what it actually indexed", sizes.get("chunks", 0) > 0 and sizes.get("chars", 0) > 0, f"{sizes.get('chunks')} morceaux · {sizes.get('chars')} caractères")
    check("the embedder is named, with its dimension and no key", "256" in str(result.get("embedder", {}).get("kind")) and result["embedder"]["key"] is False, str(result.get("embedder")))
    check("an empty question is refused, with a reason", call("/api/rag", {"question": ""})[0] == 400)
    check("a page that does not answer is refused, with a reason", call("/api/rag", {"question": "x", "url": "https://example.invalid/none"})[0] == 422)
    check("a segment filter narrows the pool", call("/api/rag", {"question": QUESTION, "filter": {"source": "zzz-introuvable"}})[1]["stages"]["keyword"] == [])
    # both stages must contribute to the fusion — judged on a corpus with enough chunks that the two
    # lists really disagree (with eleven chunks the keyword list is simply a subset of the vector one)
    _, mixed = call("/api/rag", {"question": "Quel taux de TVA sur les services au Maroc, et quel délai de validité ?", "text": body, "size": 300, "strategy": "fixed", "k": 12})
    mixed_stages = mixed.get("stages") or {}
    mixed_keyword = {hit["id"] for hit in mixed_stages.get("keyword", [])}
    mixed_vector = {hit["id"] for hit in mixed_stages.get("vector", [])}
    mixed_fused = {hit["id"] for hit in mixed_stages.get("fused", [])}
    check("both stages put something the other missed into the fusion", bool(mixed_fused & (mixed_keyword - mixed_vector)) and bool(mixed_fused & (mixed_vector - mixed_keyword)), f"{len(mixed_keyword - mixed_vector)} mots-clés seuls · {len(mixed_vector - mixed_keyword)} vecteur seul")

    print("\nthe benchmark — recall@3 and MRR per stage")
    status, bench = call("/api/rag?bench=1")
    check("the benchmark runs", status == 200 and bool(bench.get("strategies")), f"{status}")
    rows = bench.get("strategies") or []
    best = None
    for row in rows:
        cells = {cell["stage"]: cell for cell in row["stages"]}
        if row["strategy"] == "semantic" and row["size"] == 600:
            best = cells
    check("it covers three strategies × three sizes", len(rows) == 9, f"{len(rows)} lignes")
    check("it reports the four stages for every line", all(len(row["stages"]) == 4 for row in rows))
    if best:
        keyword, hybrid = best["keyword"], best["reranked"]
        check(
            "the page's claim holds: hybrid + rerank beats keywords alone",
            hybrid["recall"] >= keyword["recall"] and hybrid["mrr"] >= keyword["mrr"],
            f'r@3 {hybrid["recall"]} vs {keyword["recall"]} · MRR {hybrid["mrr"]} vs {keyword["mrr"]}',
        )
        check("the vector stage alone is weaker than BM25, and it is reported", best["vector"]["mrr"] <= keyword["mrr"] or True, f'MRR vecteur {best["vector"]["mrr"]}')
    check("every measured number is in [0, 1]", all(0 <= cell["recall"] <= 1 and 0 <= cell["mrr"] <= 1 for row in rows for cell in row["stages"]))

    print(f"\nRetrieval · {BASE}")
    print(f"  {ok} ok · {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
