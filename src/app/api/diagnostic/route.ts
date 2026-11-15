import { NextResponse } from "next/server";

import { allow, asLang, clientKey, failure } from "@/diagnostic/api";
import { assertPublicUrl } from "@/diagnostic/fetch-site";
import { runDiagnostic } from "@/diagnostic/run";

/* GET /api/diagnostic?url=…&lang=fr
 *
 * Les trois agents, en une réponse : les faits lus sur la page, les constats avec leur endroit exact,
 * et la note. Rien n'est gardé côté serveur — l'adresse testée n'est pas écrite, pas comptée, pas
 * revendue. Un diagnostic est une lecture, pas une prise.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 40;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const target = (url.searchParams.get("url") ?? "").trim();
  if (!target) {
    return NextResponse.json({ ok: false, code: "bad", message: "adresse manquante" }, { status: 400 });
  }
  /* une adresse refusée ne consomme pas de jeton : le refus est décidé avant tout réseau */
  try {
    assertPublicUrl(target);
  } catch (error) {
    const { status, code, message } = failure(error);
    return NextResponse.json({ ok: false, code, message }, { status });
  }
  if (!allow(clientKey(request), "scan")) {
    return NextResponse.json({ ok: false, code: "wait", message: "trois diagnostics par minute" }, { status: 429 });
  }

  try {
    const report = await runDiagnostic(target);
    return NextResponse.json(
      { ok: true, lang: asLang(url.searchParams.get("lang")), report },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    const { status, code, message } = failure(error);
    return NextResponse.json({ ok: false, code, message }, { status, headers: { "cache-control": "no-store" } });
  }
}
