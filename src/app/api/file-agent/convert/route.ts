import {
  ACCEPT_EXTENSIONS,
  CONVERSIONS,
  FORMATS,
  FORMAT_IDS,
  INPUT_FORMAT_IDS,
  MAX_DOCUMENT_PAGES,
  MAX_FILE_BYTES,
  MAX_IMAGE_PIXELS,
  MAX_OUTPUT_BYTES,
  MAX_PDF_RENDER_PAGES,
  MAX_TEXT_CHARS,
  OUTPUT_FORMAT_IDS,
  formatFromName,
  type FormatId,
} from "@/file-agent/formats";
import { ConversionError, convertFile } from "@/file-agent/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/* A public utility needs a guard against being used as a free batch-conversion worker. This is a
 * best-effort per-instance limit, not a global quota; development leaves it out so the exhaustive
 * 72-route audit can run in one pass. */
const hits = new Map<string, number[]>();
function allowed(key: string): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < 10 * 60_000);
  if (recent.length >= 20) return false;
  recent.push(now);
  hits.set(key, recent);
  return true;
}

function requestKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

function disposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function GET() {
  return Response.json(
    {
      engine: "deterministic",
      model: false,
      inputFormats: INPUT_FORMAT_IDS,
      outputFormats: OUTPUT_FORMAT_IDS,
      formats: FORMATS,
      accept: ACCEPT_EXTENSIONS,
      conversions: CONVERSIONS,
      limits: {
        fileBytes: MAX_FILE_BYTES,
        outputBytes: MAX_OUTPUT_BYTES,
        textCharacters: MAX_TEXT_CHARS,
        documentPages: MAX_DOCUMENT_PAGES,
        pdfRenderPages: MAX_PDF_RENDER_PAGES,
        imagePixels: MAX_IMAGE_PIXELS,
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" && !allowed(requestKey(request))) {
    return Response.json({ code: "rate_limited" }, { status: 429, headers: { "cache-control": "no-store" } });
  }
  /* Refuse a clearly oversized multipart body before parsing it into memory. The small allowance
     covers boundaries and headers; the exact 8 MiB file check still happens on File.size below. */
  const announced = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(announced) && announced > MAX_FILE_BYTES + 128 * 1024) {
    return Response.json({ code: "too_large" }, { status: 413, headers: { "cache-control": "no-store" } });
  }
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ code: "invalid_file" }, { status: 400 });
    if (file.size > MAX_FILE_BYTES) return Response.json({ code: "too_large" }, { status: 413 });
    const from = formatFromName(file.name);
    if (!from) return Response.json({ code: "invalid_file" }, { status: 415 });
    const rawTarget = form.get("target");
    const to = typeof rawTarget === "string" && (FORMAT_IDS as readonly string[]).includes(rawTarget) ? (rawTarget as FormatId) : null;
    if (!to) return Response.json({ code: "invalid_target" }, { status: 400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await convertFile({ name: file.name, bytes, from, to });
    const headers = new Headers({
      "cache-control": "no-store",
      "content-type": result.mime,
      "content-length": String(result.bytes.length),
      "content-disposition": disposition(result.filename),
      "x-content-type-options": "nosniff",
      "x-file-agent-tool": result.tool,
      "x-file-agent-note": result.note,
      "x-file-agent-output": result.extension,
      "x-file-agent-source": from,
    });
    if (result.pages !== undefined) headers.set("x-file-agent-pages", String(result.pages));
    return new Response(new Uint8Array(result.bytes), { status: 200, headers });
  } catch (error) {
    if (error instanceof ConversionError) {
      return Response.json({ code: error.code }, { status: error.status, headers: { "cache-control": "no-store" } });
    }
    console.error("[file-agent] request failed", error);
    return Response.json({ code: "conversion_failed" }, { status: 500, headers: { "cache-control": "no-store" } });
  }
}
