/* Zin Site Agent — widget de chat pour le site d'un client.
   Installation : une seule ligne avant </body> :
   <script src="https://luxora-studio-blush.vercel.app/site-agent/zin-site-agent.js" data-site="https://VOTRE-SITE.com" data-api="https://luxora-studio-blush.vercel.app"></script>
   Le widget lit la page d'accueil publique du site (data-site), puis répond aux
   visiteurs uniquement à partir de ce contenu. Aucune donnée visiteur stockée. */
(function () {
  var script = document.currentScript;
  var SITE = (script && script.getAttribute("data-site")) || window.location.origin;
  var API = ((script && script.getAttribute("data-api")) || "https://luxora-studio-blush.vercel.app").replace(/\/$/, "");
  var siteData = null, history = [], busy = false;
  var PROMPTS = ((script && script.getAttribute("data-prompts")) || "").split("|").map(function (x) { return x.trim(); }).filter(Boolean);

  var css = [
    "#zsa-bubble{position:fixed;right:18px;bottom:18px;z-index:99999;width:58px;height:58px;border-radius:999px;border:0;background:#93c572;color:#22350f;font-size:26px;cursor:pointer;box-shadow:0 10px 28px rgba(34,53,15,.28)}",
    "#zsa-panel{position:fixed;right:18px;bottom:86px;z-index:99999;width:min(370px,calc(100vw - 24px));height:min(540px,calc(100dvh - 110px));background:#fff;border:1px solid #e3edd8;border-radius:20px;box-shadow:0 22px 60px rgba(15,23,42,.22);display:none;flex-direction:column;overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a}",
    "#zsa-panel.open{display:flex}",
    "#zsa-head{background:#f4f9ee;padding:13px 16px;font-weight:800;font-size:14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e3edd8}",
    "#zsa-head button{border:0;background:transparent;font-size:16px;cursor:pointer;color:#64748b}",
    "#zsa-log{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px;font-size:13.5px;line-height:1.55}",
    ".zsa-m{max-width:88%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}",
    ".zsa-me{align-self:flex-end;background:rgba(147,197,114,.22);border:1px solid rgba(147,197,114,.4);border-bottom-right-radius:5px}",
    ".zsa-ai{align-self:flex-start;background:#f8fafc;border:1px solid #eef2e7}",
    "#zsa-bar{display:flex;gap:8px;padding:10px;border-top:1px solid #eef2e7}",
    "#zsa-in{flex:1;border:1px solid #e5e7eb;border-radius:999px;padding:10px 14px;font-size:13.5px;outline:none}",
    "#zsa-in:focus{border-color:#93c572}",
    "#zsa-send{border:0;background:#93c572;color:#22350f;width:40px;height:40px;border-radius:999px;font-size:16px;cursor:pointer;font-weight:800}",
    "#zsa-note{font-size:11px;color:#94a3b8;text-align:center;padding:0 10px 9px}",
    "#zsa-quick{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px 0}",
    ".zsa-q{border:1px solid #e3edd8;background:#fbfdf8;border-radius:999px;padding:6px 11px;font-size:12px;cursor:pointer}",
    ".zsa-q:hover{border-color:#93c572}"
  ].join("\n");
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var bubble = document.createElement("button");
  bubble.id = "zsa-bubble"; bubble.type = "button"; bubble.setAttribute("aria-label", "Discuter avec l'assistant du site"); bubble.textContent = "💬";
  var panel = document.createElement("div");
  panel.id = "zsa-panel";
  panel.innerHTML = '<div id="zsa-head"><span>✺ Assistant du site</span><button type="button" aria-label="Fermer">✕</button></div><div id="zsa-quick"></div><div id="zsa-log"></div><form id="zsa-bar"><input id="zsa-in" placeholder="Posez votre question…" autocomplete="off"><button id="zsa-send" type="submit" aria-label="Envoyer">↑</button></form><div id="zsa-note">Répond uniquement à partir du contenu de ce site.</div>';
  document.body.appendChild(bubble); document.body.appendChild(panel);

  var log = panel.querySelector("#zsa-log"), form = panel.querySelector("#zsa-bar"), input = panel.querySelector("#zsa-in");
  var quick = panel.querySelector("#zsa-quick");
  PROMPTS.forEach(function (q) { var b = document.createElement("button"); b.type = "button"; b.className = "zsa-q"; b.textContent = q; b.addEventListener("click", function () { input.value = q; form.requestSubmit(); }); quick.appendChild(b); });
  var hb = document.createElement("button"); hb.type = "button"; hb.className = "zsa-q"; hb.textContent = "👤 Humain"; hb.addEventListener("click", function () { input.value = "Je veux parler à un humain"; form.requestSubmit(); }); quick.appendChild(hb);
  function add(cls, text) { var d = document.createElement("div"); d.className = "zsa-m " + cls; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }

  function ensureSite() {
    if (siteData) return Promise.resolve(siteData);
    return fetch(API + "/api/site-agent/fetch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: SITE }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d.site) throw new Error(d.error || "site illisible"); siteData = d.site; return siteData; });
  }

  bubble.addEventListener("click", function () {
    var open = panel.classList.toggle("open");
    if (open && !log.children.length) add("zsa-ai", "Salam 👋 Posez-moi une question sur ce site — produits, services, horaires, contact…");
    if (open) input.focus();
  });
  panel.querySelector("#zsa-head button").addEventListener("click", function () { panel.classList.remove("open"); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value.trim(); if (!q || busy) return;
    input.value = ""; busy = true; add("zsa-me", q);
    var wait = add("zsa-ai", "…");
    ensureSite()
      .then(function (site) {
        history.push({ role: "user", content: q }); history = history.slice(-12);
        return fetch(API + "/api/site-agent/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history, site: site }) });
      })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var t = (d && d.text) || (d && d.error) || "Pas de réponse — réessayez.";
        var lead = null;
        t = t.replace(/\{[^{}]*"lead"\s*:\s*true[\s\S]*?\}\s*$/, function (m) { try { lead = JSON.parse(m); } catch (e) {} return ""; }).trim();
        if (lead) t = (t ? t + "\n\n" : "") + "✓ Demande enregistrée — l'équipe vous recontacte.";
        wait.textContent = t;
        history.push({ role: "assistant", content: t }); history = history.slice(-12);
      })
      .catch(function () { wait.textContent = "Le service ne répond pas pour le moment — réessayez."; })
      .finally(function () { busy = false; log.scrollTop = log.scrollHeight; });
  });
})();
