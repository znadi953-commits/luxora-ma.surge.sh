#!/usr/bin/env python3
"""Ingestion d'un document dans la bibliothèque de l'assistant (user-docs.ts).

Usage : python3 scripts/ingest_doc.py <fichier> ["Titre"] [--target assistant|chat]

--target chat : le document part dans la bibliothèque PROPRE au chat des
visiteurs (src/router/chat-docs.ts) — l'assistant du coin ne le lit pas.
Sans --target : bibliothèque partagée du propriétaire (assistant + chat).

Le document est extrait, découpé en passages d'environ 1400 caractères avec
leur page (PDF/DOCX) ou leur section, puis fusionné dans le registre
src/assistant/user-docs.registry.json et dans le fichier généré
src/assistant/user-docs.ts que l'assistant indexe. Ré-ingérer le même fichier
remplace son document (même id = même nom de fichier).

C'est LE tuyau de synchro de la Phase 4 : un document déposé dans Google
Drive / Notion est téléchargé (connecteurs), passé ici, puis le site est
redéployé. Le site déployé ne lit pas Drive/Notion en direct : il lit ce
fichier, généré et versionné.
"""
import json
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = "chat" if "--target" in sys.argv and sys.argv[sys.argv.index("--target") + 1 :][:1] == ["chat"] else "assistant"
BASE = ("src/router/chat-docs", "CHAT_DOCS", "ChatDoc") if TARGET == "chat" else ("src/assistant/user-docs", "USER_DOCS", "UserDoc")
REGISTRY = ROOT / (BASE[0] + ".registry.json")
OUT = ROOT / (BASE[0] + ".ts")
CHUNK = 1400


def chunks_from_pages(pages):
    chunks = []
    for page_no, raw in pages:
        text = re.sub(r"\s+", " ", " ".join(ln.strip() for ln in raw.split("\n"))).strip()
        while len(text) > CHUNK:
            cut = text.rfind(". ", 0, CHUNK)
            if cut < 600:
                cut = CHUNK
            chunks.append({"page": page_no, "text": text[: cut + 1].strip()})
            text = text[cut + 1 :].strip()
        if text:
            chunks.append({"page": page_no, "text": text})
    return chunks


def extract(path: Path):
    ext = path.suffix.lower()
    if ext == ".pdf":
        from pypdf import PdfReader

        reader = PdfReader(str(path))
        return [(i + 1, p.extract_text() or "") for i, p in enumerate(reader.pages)], len(reader.pages)
    if ext == ".docx":
        xml = zipfile.ZipFile(path).read("word/document.xml").decode("utf-8", "ignore")
        paras = re.findall(r"<w:p[ >].*?</w:p>", xml, re.S)
        texts = []
        for para in paras:
            texts.append("".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", para)))
        joined = "\n".join(t for t in texts if t.strip())
        return [(1, joined)], 1
    if ext in (".txt", ".md"):
        return [(1, path.read_text(encoding="utf-8", errors="ignore"))], 1
    raise SystemExit(f"Format non supporté : {ext} (pdf, docx, txt, md)")


def doc_id(path: Path) -> str:
    return re.sub(r"[^a-z0-9]+", "-", path.stem.lower()).strip("-")


def regenerate(docs):
    who = "le CHAT des visiteurs — sa bibliothèque à lui (l'assistant du coin ne lit pas ce fichier)" if TARGET == "chat" else "le propriétaire du site (sa bibliothèque personnelle)"
    header = f"""/* Documents fournis par {who},
   extraits une fois et versionnés ici — réponses DEPUIS ces passages,
   cités avec le document + la page. Généré par scripts/ingest_doc.py,
   ne pas éditer à la main : ré-ingérer le fichier pour mettre à jour. */

export type {BASE[2]} = {{ id: string; title: string; fileName: string; pages: number; chunks: {{ page: number; text: string }}[] }};

export const {BASE[1]}: {BASE[2]}[] = [
"""
    body = "".join("  " + json.dumps(d, ensure_ascii=False, indent=2).replace("\n", "\n  ") + ",\n" for d in docs)
    OUT.write_text(header + body + "];\n", encoding="utf-8")


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    args = [a for a in sys.argv[1:] if a != "--target" and a != TARGET]
    path = Path(args[0]).resolve()
    title = args[1] if len(args) > 1 else path.stem.replace("-", " ").replace("_", " ").title()
    pages, page_count = extract(path)
    chunks = chunks_from_pages(pages)
    docs = json.loads(REGISTRY.read_text(encoding="utf-8")) if REGISTRY.exists() else []
    doc = {"id": doc_id(path), "title": title, "fileName": path.name, "pages": page_count, "chunks": chunks}
    docs = [d for d in docs if d["id"] != doc["id"]] + [doc]
    REGISTRY.write_text(json.dumps(docs, ensure_ascii=False, indent=2), encoding="utf-8")
    regenerate(docs)
    print(f"OK {doc['id']} : {len(chunks)} passages, {sum(len(c['text']) for c in chunks)} caractères — total bibliothèque : {len(docs)} document(s)")


if __name__ == "__main__":
    main()
