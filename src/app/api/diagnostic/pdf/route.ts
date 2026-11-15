import { allow, asLang, clientKey, failure } from "@/diagnostic/api";
import { assertPublicUrl } from "@/diagnostic/fetch-site";
import { buildReportPdf } from "@/diagnostic/report";
import { runDiagnostic } from "@/diagnostic/run";

/* GET /api/diagnostic/pdf?url=…&lang=fr
 *
 * Le même rapport, en fichier. Les trois agents tournent à nouveau : un PDF ne doit jamais être la
 * photocopie d'un état qu'on n'a pas revérifié. Nom du fichier : le domaine, la date, rien d'autre.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 40;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const target = (url.searchParams.get("url") ?? "").trim();
  if (!target) return new Response("adresse manquante", { status: 400 });
  try {
    assertPublicUrl(target);
  } catch (error) {
    const { status, message } = failure(error);
    return new Response(message, { status });
  }
  if (!allow(clientKey(request), "scan")) return new Response("trop de diagnostics : patientez une minute", { status: 429 });

  try {
    const report = await runDiagnostic(target);
    const pdf = buildReportPdf(report, asLang(url.searchParams.get("lang")));
    const host = new URL(report.url).host.replace(/[^a-z0-9.-]/gi, "");
    return new Response(pdf as unknown as BodyInit, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="zin-diagnostic-${host}-${report.generatedAt.slice(0, 10)}.pdf"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    const { status, message } = failure(error);
    return new Response(message, { status });
  }
}
