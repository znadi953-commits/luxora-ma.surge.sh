/* Knowledge bases for the workflows (Dify's "Knowledge", simplified): documents are cut
   into passages and kept in this browser (IndexedDB); a question is answered with the
   passages that share the most words with it (BM25 ranking) — no embedding service, so it
   works offline, for free, in French, English, Arabic or Darija. */

export type Passage = { doc: string; n: number; text: string };
export type KnowledgeDoc = { id: string; name: string; chars: number; passages: number; addedAt: number };
export type KnowledgeBase = { id: string; name: string; docs: KnowledgeDoc[] };

const DB = "ohf-flow-knowledge";
const STORE = "bases";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

type Stored = { base: KnowledgeBase; passages: Passage[] };

export async function listBases(): Promise<KnowledgeBase[]> {
  const all = (await tx<Stored[]>("readonly", (store) => store.getAll() as IDBRequest<Stored[]>)) ?? [];
  return all.map((item) => item.base).sort((a, b) => a.name.localeCompare(b.name));
}

async function read(id: string): Promise<Stored | undefined> {
  return tx<Stored | undefined>("readonly", (store) => store.get(id) as IDBRequest<Stored | undefined>);
}

async function write(stored: Stored): Promise<void> {
  await tx("readwrite", (store) => store.put(stored, stored.base.id));
}

export async function createBase(name: string): Promise<KnowledgeBase> {
  const base: KnowledgeBase = { id: `kb${Date.now().toString(36)}`, name: name.trim() || "My documents", docs: [] };
  await write({ base, passages: [] });
  return base;
}

export async function deleteBase(id: string): Promise<void> {
  await tx("readwrite", (store) => store.delete(id));
}

/** Passages of about 900 characters, cut at paragraph or sentence ends, overlapping a little. */
export function split(text: string, size = 900): string[] {
  const clean = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const out: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + size);
    if (end < clean.length) {
      const window = clean.slice(start + size * 0.6, end);
      const cut = Math.max(window.lastIndexOf("\n\n"), window.lastIndexOf(". "), window.lastIndexOf("\n"));
      if (cut > 0) end = start + Math.floor(size * 0.6) + cut + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) out.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - 120, start + 1);
  }
  return out;
}

export async function addDocument(baseId: string, name: string, text: string): Promise<KnowledgeBase> {
  const stored = await read(baseId);
  if (!stored) throw new Error("This knowledge base no longer exists");
  const doc: KnowledgeDoc = { id: `d${Date.now().toString(36)}`, name, chars: text.length, passages: 0, addedAt: Date.now() };
  const pieces = split(text).map((piece, n) => ({ doc: doc.id, n, text: piece }));
  doc.passages = pieces.length;
  stored.base.docs.push(doc);
  stored.passages.push(...pieces);
  await write(stored);
  return stored.base;
}

export async function removeDocument(baseId: string, docId: string): Promise<KnowledgeBase | null> {
  const stored = await read(baseId);
  if (!stored) return null;
  stored.base.docs = stored.base.docs.filter((doc) => doc.id !== docId);
  stored.passages = stored.passages.filter((passage) => passage.doc !== docId);
  await write(stored);
  return stored.base;
}

/* ── search ── */

const STOP = new Set(
  "le la les un une des de du et ou en au aux a à dans sur pour par avec que qui quoi est sont the a an of to in on for and or is are was be with what how ce cette ces se sa son ses il elle ils on nous vous je tu me te lui leur y ne pas plus fi li dyal dial w o ma chno chnou kif kifach wach had hadi".split(
    " ",
  ),
);

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !STOP.has(word))
    .map((word) => (word.length > 5 ? word.replace(/(ment|tion|s|es|e)$/u, "") : word));
}

export type Hit = Passage & { score: number; docName: string };

export async function searchBase(baseId: string, query: string, topK = 4): Promise<Hit[]> {
  const stored = await read(baseId);
  if (!stored) throw new Error("Pick a knowledge base for this step (or create one in 📚 Knowledge)");
  const terms = [...new Set(words(query))];
  if (!terms.length || !stored.passages.length) return [];
  const docs = stored.passages.map((passage) => words(passage.text));
  const avg = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const term of terms) df.set(term, docs.filter((doc) => doc.includes(term)).length);
  const k1 = 1.4;
  const b = 0.75;
  const names = new Map(stored.base.docs.map((doc) => [doc.id, doc.name]));
  return stored.passages
    .map((passage, index) => {
      const doc = docs[index];
      let score = 0;
      for (const term of terms) {
        const tf = doc.filter((word) => word === term).length;
        if (!tf) continue;
        const idf = Math.log(1 + (docs.length - df.get(term)! + 0.5) / (df.get(term)! + 0.5));
        score += (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.length) / avg));
      }
      return { ...passage, score, docName: names.get(passage.doc) ?? "document" };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
