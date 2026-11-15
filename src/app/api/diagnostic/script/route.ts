import { allow, clientKey } from "@/diagnostic/api";
import { assertPublicUrl } from "@/diagnostic/fetch-site";
import { buildPythonScript } from "@/diagnostic/script";

/* GET /api/diagnostic/script?url=…
 *
 * Le script de contrôle, en pièce jointe. Il ne dépend d'aucun réseau au moment où il est servi : on
 * l'écrit, on le donne, il tourne chez le client avec la bibliothèque standard de Python.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const target = (url.searchParams.get("url") ?? "").trim();
  if (!target) return new Response("adresse manquante", { status: 400 });
  try {
    assertPublicUrl(target);
  } catch {
    return new Response("adresse refusée", { status: 400 });
  }
  if (!allow(clientKey(request), "script")) return new Response("trop de demandes : patientez une minute", { status: 429 });

  const withProtocol = /^https?:\/\//i.test(target) ? target : `https://${target}`;
  const body = buildPythonScript(withProtocol, new Date().toISOString().slice(0, 10));
  const host = (() => {
    try {
      return new URL(withProtocol).host.replace(/[^a-z0-9.-]/gi, "");
    } catch {
      return "site";
    }
  })();

  return new Response(body, {
    headers: {
      "content-type": "text/x-python; charset=utf-8",
      "content-disposition": `attachment; filename="zin-check-${host}.py"`,
      "cache-control": "no-store",
    },
  });
}
