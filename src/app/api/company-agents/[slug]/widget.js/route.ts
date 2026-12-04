import { getCompanyAgentBySlug } from "@/chatagent/store";

/* /api/company-agents/[slug]/widget.js — Widget JavaScript 1-ligne prêt à coller
 * sur le site de n'importe quelle entreprise (Shopify, WordPress, HTML, React…).
 */

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const agent = await getCompanyAgentBySlug(slug);
  const origin = new URL(request.url).origin;

  if (!agent) {
    return new Response("/* ChatAgent: slug introuvable */", {
      status: 404,
      headers: { "Content-Type": "application/javascript; charset=utf-8" },
    });
  }

  const cfg = JSON.stringify({
    slug: agent.slug,
    company: agent.companyName,
    name: agent.agentName,
    emoji: agent.emoji,
    welcome: agent.welcomeMsg,
    endpoint: `${origin}/api/company-agents/${agent.slug}/ask`,
    portal: `${origin}/c/${agent.slug}`,
  });

  const script = `(function(){
  if(window.__CHATAGENT_WIDGET_LOADED__) return;
  window.__CHATAGENT_WIDGET_LOADED__ = true;
  var C = ${cfg};
  var btn = document.createElement("button");
  btn.setAttribute("aria-label", C.name);
  btn.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483640;border:0;border-radius:999px;background:#10b981;color:#052e16;font:700 14px/1 system-ui,sans-serif;padding:13px 18px;cursor:pointer;box-shadow:0 12px 32px rgba(16,185,129,.38);display:flex;align-items:center;gap:8px;";
  btn.textContent = C.emoji + " " + C.name;
  var box = document.createElement("div");
  box.style.cssText = "position:fixed;right:20px;bottom:74px;z-index:2147483640;width:min(370px,calc(100vw - 32px));height:490px;max-height:calc(100dvh - 100px);background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,.14);border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.45);display:none;flex-direction:column;overflow:hidden;font:14px/1.5 system-ui,sans-serif;";
  box.innerHTML = '<div style="padding:12px 14px;background:#1e293b;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,.08)"><div><b style="font-size:13.5px">' + C.emoji + ' ' + C.name.replace(/</g,"&lt;") + '</b><div style="font-size:10.5px;color:#94a3b8">Agent IA supervisé · ' + C.company.replace(/</g,"&lt;") + '</div></div><a href="' + C.portal + '" target="_blank" rel="noopener" style="color:#34d399;font-size:11px;text-decoration:none">Plein écran ↗</a></div>'
    + '<div id="ca-w-log" style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px"></div>'
    + '<form id="ca-w-form" style="padding:10px;border-top:1px solid rgba(255,255,255,.08);display:flex;gap:6px"><input id="ca-w-in" placeholder="Écrivez votre question…" style="flex:1;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:#1e293b;color:#fff;padding:8px 13px;font-size:13px;outline:0"/><button type="submit" style="border:0;border-radius:999px;background:#10b981;color:#052e16;font-weight:700;padding:8px 14px;cursor:pointer">↑</button></form>';
  document.body.appendChild(btn);
  document.body.appendChild(box);
  var logEl = box.querySelector("#ca-w-log");
  var formEl = box.querySelector("#ca-w-form");
  var inEl = box.querySelector("#ca-w-in");
  var hist = [];
  function addMsg(role, txt){
    var d = document.createElement("div");
    d.style.cssText = role === "user"
      ? "align-self:flex-end;background:#10b981;color:#052e16;padding:8px 12px;border-radius:14px 14px 3px 14px;max-width:85%;font-size:13px;font-weight:500"
      : "align-self:flex-start;background:#1e293b;color:#f1f5f9;padding:8px 12px;border-radius:14px 14px 14px 3px;max-width:88%;font-size:13px;white-space:pre-wrap";
    d.textContent = txt;
    logEl.appendChild(d);
    logEl.scrollTop = logEl.scrollHeight;
    return d;
  }
  addMsg("assistant", C.welcome);
  btn.onclick = function(){ box.style.display = box.style.display === "none" ? "flex" : "none"; };
  formEl.onsubmit = function(e){
    e.preventDefault();
    var q = inEl.value.trim();
    if(!q) return;
    inEl.value = "";
    addMsg("user", q);
    var wait = addMsg("assistant", "…");
    fetch(C.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: q, history: hist, device: "web" })
    }).then(function(r){ return r.json(); }).then(function(data){
      var a = data.answer || data.error || "Erreur";
      wait.textContent = a;
      hist.push({ role: "user", content: q }, { role: "assistant", content: a });
      hist = hist.slice(-8);
    }).catch(function(){ wait.textContent = "Connexion interrompue — réessayez."; });
  };
})();`;

  return new Response(script, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=120",
    },
  });
}
