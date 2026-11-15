import { NextResponse } from "next/server";

import { requireUser } from "@/auth/guard";
import { locate } from "@/geo/locate";

/* POST /api/geo { image: "data:image/jpeg;base64,…", hint?: "what the user already knows" }

   Where was this photo taken? EXIF GPS first (a fact), then a free vision model
   (a guess with reasons), then OpenStreetMap (the guess becoming coordinates).
   The picture is read in memory and never stored. */

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  let body: { image?: string; hint?: string } = {};
  try {
    body = (await request.json()) as { image?: string; hint?: string };
  } catch {
    return NextResponse.json({ error: "Send JSON: {\"image\": \"data:image/…\"}." }, { status: 400 });
  }
  const image = (body.image ?? "").trim();
  if (!image.startsWith("data:image/")) return NextResponse.json({ error: "Send a JPEG or PNG picture." }, { status: 400 });

  const base64 = image.slice(image.indexOf(",") + 1);
  const bytes = Math.floor((base64.length * 3) / 4);
  if (bytes > MAX_BYTES) return NextResponse.json({ error: `That picture is ${(bytes / 1e6).toFixed(1)} MB — send one under 4 MB.` }, { status: 413 });

  try {
    const buffer = Buffer.from(base64, "base64");
    const answer = await locate({ image, buffer: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer, hint: (body.hint ?? "").slice(0, 200) });
    return NextResponse.json(answer);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "That picture could not be read." }, { status: 422 });
  }
}
