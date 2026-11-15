/* Files attached to chat messages: pictures (sent to models that can see)
   and documents (their text goes into the message). The data stays in this
   browser, in IndexedDB — localStorage is far too small for pictures — and
   the message only keeps a small description. */

export interface Attachment {
  id: string;
  kind: "image" | "file";
  name: string;
  type: string;
  size: number;
  /** characters of text read from a document */
  chars?: number;
  w?: number;
  h?: number;
}

export interface Prepared {
  meta: Attachment;
  /** a data: URL for pictures, the text for documents */
  data: string;
}

const DB_NAME = "ohf-chat-files";
const STORE = "files";
const MAX_SIDE = 1600;
const MAX_TEXT = 150_000;
const PDF_VERSION = "6.4.299";

export const ACCEPT =
  "image/png,image/jpeg,image/webp,image/gif,.heic,video/mp4,video/webm,video/quicktime,.mov,.m4v,.pdf,.txt,.md,.csv,.tsv,.json,.html,.htm,.css,.js,.mjs,.ts,.tsx,.jsx,.py,.java,.c,.cpp,.cs,.go,.rs,.php,.rb,.swift,.kt,.sql,.xml,.yml,.yaml,.srt,.vtt,.log,.ini,.env.example";

/* Short videos are broken into frames right here in the browser (solution A):
   the chat never receives the video file itself — it receives a handful of
   timestamped stills plus a manifest, and reviews them shot by shot. */
export const MAX_VIDEO_SECONDS = 180;
export const VIDEO_FRAMES = 8;

function stamp(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("This video could not be read in this browser.")), 15_000);
    video.onseeked = () => {
      clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new Error("This video could not be read in this browser."));
    };
    video.currentTime = time;
  });
}

async function prepareVideo(file: File): Promise<Prepared[]> {
  if (file.size > 25_000_000) throw new Error("This video is too big (25 MB max).");
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("This video could not be read in this browser.")), 20_000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("This video could not be read in this browser (unsupported codec — MP4/H.264 works best)."));
      };
    });
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) throw new Error("This video has no readable duration.");
    if (duration > MAX_VIDEO_SECONDS)
      throw new Error(`This video is too long for the chat (${stamp(duration)} — ${MAX_VIDEO_SECONDS / 60} min max). Trim it, or send its VIDEO.md instead.`);
    const scale = Math.min(1, 1024 / Math.max(video.videoWidth || 1024, video.videoHeight || 1024));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((video.videoWidth || 1024) * scale));
    canvas.height = Math.max(1, Math.round((video.videoHeight || 1024) * scale));
    const context = canvas.getContext("2d")!;
    const frames: Prepared[] = [];
    const times: number[] = [];
    for (let index = 0; index < VIDEO_FRAMES; index++) {
      const time = Math.min(duration * ((index + 0.5) / VIDEO_FRAMES), Math.max(0, duration - 0.1));
      await seekTo(video, time);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.82);
      times.push(time);
      frames.push({
        meta: { id: uid(), kind: "image", name: `${file.name} — frame ${index + 1} @ ${stamp(time)}`, type: "image/jpeg", size: Math.round((data.length * 3) / 4), w: canvas.width, h: canvas.height },
        data,
      });
    }
    const manifest = [
      `Attached video reviewed from browser-extracted frames (the video file itself was NOT uploaded).`,
      `File: ${file.name} — duration ${stamp(duration)} (${duration.toFixed(1)}s), ${video.videoWidth}x${video.videoHeight}, ${(file.size / 1_000_000).toFixed(1)} MB.`,
      `${VIDEO_FRAMES} frames attached, in order, at: ${times.map(stamp).join(", ")}.`,
      `Review them with the rea-video method: judge shot by shot (filmed / AI-generated / 3D / coded / mixed), cite visual evidence frame by frame, give a confidence per shot and an overall verdict, then a remake plan. Limits to state: sparse stills only — no audio analysis, no frame-cadence or metadata forensics, motion between frames is inferred, not measured.`,
    ].join("\n");
    return [
      { meta: { id: uid(), kind: "file", name: `${file.name} — video frames manifest`, type: "text/plain", size: file.size, chars: manifest.length }, data: manifest },
      ...frames,
    ];
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Like prepareFile, but a video expands into a manifest + its frames. */
export async function prepareFileExpanded(file: File): Promise<Prepared[]> {
  if (/^video\//.test(file.type || "") || /\.(mp4|m4v|webm|mov)$/i.test(file.name)) return prepareVideo(file);
  return [await prepareFile(file)];
}

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|html?|css|m?js|ts|tsx|jsx|py|java|c|cpp|h|cs|go|rs|php|rb|swift|kt|sql|xml|ya?ml|srt|vtt|log|ini|example)$/i;

let opening: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error ?? new Error("This browser blocks storage for attachments"));
    };
  });
  return opening;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then(
    (database) =>
      new Promise<T | undefined>((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        const request = work(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(request ? request.result : undefined);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      }),
  );
}

export function saveAttachment(id: string, data: string): Promise<unknown> {
  return run("readwrite", (store) => store.put(data, id));
}

export async function loadAttachment(id: string): Promise<string | undefined> {
  try {
    const value = await run<unknown>("readonly", (store) => store.get(id));
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

export async function deleteAttachments(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await run("readwrite", (store) => {
    for (const id of ids) store.delete(id);
  }).catch(() => undefined);
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

async function decodeImage(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => undefined };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error("This picture format cannot be opened here — send a JPG or PNG.");
    }
  }
}

/** Pictures are resized (1600 px max) and saved as JPEG: small enough to send, sharp enough to read. */
async function prepareImage(file: File): Promise<Prepared> {
  const image = await decodeImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image.source, 0, 0, width, height);
  image.close();
  const data = canvas.toDataURL("image/jpeg", 0.86);
  return {
    meta: { id: uid(), kind: "image", name: file.name || "picture.jpg", type: "image/jpeg", size: Math.round((data.length * 3) / 4), w: width, h: height },
    data,
  };
}

type PdfJs = {
  GlobalWorkerOptions: { workerPort: Worker | null };
  getDocument: (source: { data: Uint8Array }) => {
    promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string; hasEOL?: boolean }[] }> }> }>;
  };
};

let pdfjs: Promise<PdfJs> | null = null;
/* pdf.js comes from jsDelivr the first time a PDF is attached; its worker is
   loaded as a same-origin blob because browsers refuse cross-origin workers. */
function loadPdfJs(): Promise<PdfJs> {
  pdfjs ??= (async () => {
    const base = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_VERSION}/build`;
    const importer = new Function("url", "return import(url)") as (url: string) => Promise<PdfJs>;
    const library = await importer(`${base}/pdf.min.mjs`);
    const source = await fetch(`${base}/pdf.worker.min.mjs`).then((response) => {
      if (!response.ok) throw new Error("Could not load the PDF reader");
      return response.text();
    });
    library.GlobalWorkerOptions.workerPort = new Worker(URL.createObjectURL(new Blob([source], { type: "text/javascript" })), { type: "module" });
    return library;
  })().catch((error) => {
    pdfjs = null;
    throw error;
  });
  return pdfjs;
}

async function pdfText(file: File): Promise<string> {
  const library = await loadPdfJs();
  const pdf = await library.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];
  let total = 0;
  for (let number = 1; number <= Math.min(pdf.numPages, 80) && total < MAX_TEXT; number++) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    const text = content.items.map((item) => `${item.str ?? ""}${item.hasEOL ? "\n" : " "}`).join("").replace(/[ \t]+/g, " ").trim();
    pages.push(`— page ${number} —\n${text}`);
    total += text.length;
  }
  const text = pages.join("\n\n").trim();
  if (text.replace(/— page \d+ —/g, "").trim().length < 20)
    throw new Error("This PDF has no text layer (it is a scan) — send its pages as pictures instead.");
  return text;
}

export async function prepareFile(file: File): Promise<Prepared> {
  const type = file.type || "";
  if (/^image\//.test(type) || /\.(heic|heif)$/i.test(file.name)) {
    if (file.size > 30_000_000) throw new Error("This picture is too big (30 MB max).");
    return prepareImage(file);
  }
  if (file.size > 25_000_000) throw new Error("This file is too big (25 MB max).");
  let text: string;
  if (type === "application/pdf" || /\.pdf$/i.test(file.name)) text = await pdfText(file);
  else if (/^text\/|json|xml|javascript|typescript|csv|yaml|x-sh/.test(type) || TEXT_EXT.test(file.name)) text = await file.text();
  else throw new Error(`“${file.name}” is not supported — attach pictures, short videos (mp4/webm, 3 min max), PDFs or text files (txt, md, csv, json, code…).`);
  text = text.replace(/\r\n?/g, "\n").trim();
  if (!text) throw new Error(`“${file.name}” is empty.`);
  const clipped = text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n[… the rest of the file was cut: too long]` : text;
  return { meta: { id: uid(), kind: "file", name: file.name, type: type || "text/plain", size: file.size, chars: text.length }, data: clipped };
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
