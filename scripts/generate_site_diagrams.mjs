import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const outDir = path.join(root, "docs", "architecture-site");
fs.mkdirSync(outDir, { recursive: true });
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

/* Read closed source arrays without installing a compiler or executing repository code. */
function exportedArray(file, name) {
  const source = read(file);
  const start = source.indexOf(`export const ${name}`);
  if (start < 0) throw new Error(`Missing ${name} in ${file}`);
  const equals = source.indexOf("=", start);
  const open = source.indexOf("[", equals);
  if (equals < 0 || open < 0) throw new Error(`Missing array ${name} in ${file}`);
  let depth = 0;
  let quote = "";
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];
    if (lineComment) { if (char === "\n") lineComment = false; continue; }
    if (blockComment) { if (char === "*" && next === "/") { blockComment = false; index += 1; } continue; }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (char === "\\") { escaped = true; continue; }
      if (char === quote) quote = "";
      continue;
    }
    if (char === "/" && next === "/") { lineComment = true; index += 1; continue; }
    if (char === "/" && next === "*") { blockComment = true; index += 1; continue; }
    if (char === '"' || char === "'" || char === "`") { quote = char; continue; }
    if (char === "[") depth += 1;
    if (char === "]") {
      depth -= 1;
      if (depth === 0) return source.slice(open, index + 1);
    }
  }
  throw new Error(`Unclosed array ${name} in ${file}`);
}
const stringCount = (file, name) => (exportedArray(file, name).match(/"[^"\n]+"/g) ?? []).length;

const navSource = read("src/nav/sitemap.ts");
const publicSource = read("src/app/sitemap.ts");
const places = [];
const placePattern = /\{ href: "([^"]+)", label: "([^"]+)",([\s\S]*?)(?=\n  \{ href:|\n\];)/g;
for (const match of navSource.matchAll(placePattern)) {
  const section = /section: "([^"]+)"/.exec(match[3])?.[1];
  if (!section) throw new Error(`Missing section for ${match[1]}`);
  places.push({ href: match[1], label: match[2], section, admin: match[3].includes("admin: true") });
}
if (!places.length) throw new Error("No PLACES parsed");
const publicPaths = [...publicSource.matchAll(/\{ url: `\$\{origin\}([^`]+)`/g)].map((match) => match[1]);
const publicSet = new Set(publicPaths);
const placeSet = new Set(places.map((place) => place.href));
const union = new Set([...placeSet, ...publicSet]);
const extraPublic = publicPaths.filter((href) => !placeSet.has(href));
const adminCount = places.filter((place) => place.admin).length;

const agentTools = (exportedArray("src/agent/tools.ts", "TOOLS").match(/^    name: "[^"]+"/gm) ?? []).length;
const departments = [];
const departmentPattern = /\{\s*id: "([^"]+)",\s*label: "([^"]+)",[\s\S]*?tools: \[([^\]]*)\]/g;
for (const match of exportedArray("src/ceo/catalog.ts", "DEPARTMENTS").matchAll(departmentPattern)) {
  departments.push({ id: match[1], label: match[2], count: (match[3].match(/"[^"]+"/g) ?? []).length });
}
if (departments.length !== 5) throw new Error("Expected five CEO departments");
const ceoTools = departments.reduce((total, department) => total + department.count, 0);
const conversionRoutes = (exportedArray("src/file-agent/formats.ts", "CONVERSIONS").match(/^\s{2}route\(/gm) ?? []).length;
const conversionEngines = stringCount("src/file-agent/formats.ts", "CONVERSION_TOOLS");
const inputFormats = stringCount("src/file-agent/formats.ts", "INPUT_FORMAT_IDS");
const mcpTools = (exportedArray("src/mcp/registry.ts", "MCP_TOOLS").match(/^    name: "[^"]+"/gm) ?? []).length;
const systemChecks = stringCount("src/agentic-system/catalog.ts", "SYSTEM_CHECK_IDS");
const systemCapabilities = (exportedArray("src/agentic-system/catalog.ts", "SYSTEM_CAPABILITIES").match(/^  \{ id: "/gm) ?? []).length;
const teamSource = read("src/graph/team.ts");
const nodesBlock = teamSource.slice(teamSource.indexOf("    nodes: {"), teamSource.indexOf("    edges: {"));
const graphNodes = (nodesBlock.match(/^      \w+: \{ label:/gm) ?? []).length;
const computed = { agentTools, ceoTools, conversionRoutes, conversionEngines, inputFormats, mcpTools, systemChecks, systemCapabilities, graphNodes };
for (const [name, value] of Object.entries(computed)) if (!Number.isInteger(value) || value <= 0) throw new Error(`Invalid computed ${name}: ${value}`);

const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const text = (x, y, value, cls = "body", extra = "") => `<text x="${x}" y="${y}" fill="#e7f0fa" font-family="${cls === "path" || cls === "mono" ? "monospace" : "Arial, Helvetica, sans-serif"}" class="${cls}" ${extra}>${esc(value)}</text>`;
const rect = (x, y, width, height, cls = "card", extra = "") => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="18" class="${cls}" ${extra}/>`;
const pill = (x, y, width, label, cls = "pill", labelClass = "pillText") => `<g>${rect(x, y, width, 38, cls)}${text(x + 14, y + 25, label, labelClass)}</g>`;
const arrow = (x1, y1, x2, y2, cls = "flow") => {
  const color = cls === "support" ? "#71879e" : "#55d6ff";
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const baseX = x2 - 10 * Math.cos(angle);
  const baseY = y2 - 10 * Math.sin(angle);
  const leftX = baseX - 5 * Math.sin(angle);
  const leftY = baseY + 5 * Math.cos(angle);
  const rightX = baseX + 5 * Math.sin(angle);
  const rightY = baseY - 5 * Math.cos(angle);
  const dash = cls === "support" ? ' stroke-dasharray="7 7"' : "";
  return `<line x1="${x1}" y1="${y1}" x2="${baseX}" y2="${baseY}" class="${cls}" stroke="${color}" stroke-width="2" fill="none"${dash}/><polygon points="${x2},${y2} ${leftX},${leftY} ${rightX},${rightY}" fill="${color}"/>`;
};

const svgDefs = `
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#07111f"/><stop offset="1" stop-color="#0b1728"/></linearGradient>
  <linearGradient id="hero" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#55d6ff"/><stop offset="0.52" stop-color="#a88bff"/><stop offset="1" stop-color="#66e0b5"/></linearGradient>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#000814" flood-opacity="0.32"/></filter>
  <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#55d6ff"/></marker>
  <marker id="arrowMuted" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L0,6 L9,3 z" fill="#71879e"/></marker>
</defs>`;
const svgStyle = `
<style>
  text{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;fill:#e7f0fa}
  .title{font-size:42px;font-weight:700}.subtitle{font-size:17px;fill:#9db0c5}.section{font-size:22px;font-weight:720}.cardTitle{font-size:20px;font-weight:720}.body{font-size:15px;fill:#c6d4e3}.small{font-size:13px;fill:#91a6bb}.tiny{font-size:12px;fill:#7f96ac}.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px;fill:#8fdfff}.path{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12.5px;font-weight:650;fill:#79d8f8}.entryLabel{font-size:13px;fill:#cfdeed}.count{font-size:13px;font-weight:750;fill:#07111f}.pillText{font-size:13px;font-weight:650;fill:#dce9f6}.stat{font-size:14px;font-weight:700;fill:#dff6ff}.card{fill:#0e1c2d;stroke:#24394f;stroke-width:1.2}.panel{fill:#0b1828;stroke:#263d54;stroke-width:1.2}.entry{fill:#101f31;stroke:#23384c;stroke-width:1}.pill{fill:#13263a;stroke:#31506a;stroke-width:1}.cyan{fill:#103044;stroke:#2b8eb0}.violet{fill:#251f43;stroke:#6857a5}.green{fill:#10352f;stroke:#2a8a70}.amber{fill:#382b18;stroke:#9a7434}.rose{fill:#371f2c;stroke:#9a4e6c}.statBox{fill:#102b3a;stroke:#2b6077}.flow{stroke:#55d6ff;stroke-width:2;fill:none}.support{stroke:#71879e;stroke-width:1.6;stroke-dasharray:7 7;fill:none}.divider{stroke:#2a4056;stroke-width:1}.publicDot{fill:#66e0b5}.adminDot{fill:#ffc76a}.otherDot{fill:#62788d}.limit{fill:#151d29;stroke:#6f5360;stroke-width:1.2}.white{fill:#fff}.accent{fill:#55d6ff}.success{fill:#66e0b5}.warning{fill:#ffc76a}
</style>`;

/* ------------------------------------------------------------------ full site map */
const groupMeta = {
  public: { title: "Accès & portes publiques", color: "cyan", entries: extraPublic.map((href) => ({ href, label: ({ "/": "Accueil public", "/signup": "Créer un compte", "/agent": "Présentation de l’agent", "/echelle": "Échelle & preuves", "/tableau": "Tableau de course", "/equipe": "Équipe", "/bureau": "Bureau", "/login": "Connexion" })[href] ?? href, section: "public", admin: false })) },
  workspace: { title: "Votre espace", color: "violet" },
  make: { title: "Créer", color: "cyan" },
  grow: { title: "Développer", color: "green" },
  learn: { title: "Apprendre", color: "violet" },
  live: { title: "Live & données", color: "amber" },
  small: { title: "Compte & règles", color: "rose" },
};
for (const [id, meta] of Object.entries(groupMeta)) {
  if (id !== "public") meta.entries = places.filter((place) => place.section === id);
}
const columns = [["public", "workspace", "small"], ["make", "live"], ["grow"], ["learn"]];
const mapWidth = 2400;
const mapMargin = 56;
const mapGap = 24;
const mapColWidth = (mapWidth - mapMargin * 2 - mapGap * 3) / 4;
let mapContent = "";
const columnBottoms = [];
function renderGroup(id, x, y, width) {
  const meta = groupMeta[id];
  const entries = meta.entries;
  const height = 68 + entries.length * 42 + 14;
  let output = `<g filter="url(#shadow)">${rect(x, y, width, height, "card")}</g>`;
  output += rect(x + 16, y + 16, 38, 30, meta.color);
  output += text(x + 35, y + 37, String(entries.length).padStart(2, "0"), "count", 'text-anchor="middle"');
  output += text(x + 68, y + 38, meta.title, "section");
  entries.forEach((entry, index) => {
    const rowY = y + 68 + index * 42;
    const isPublic = publicSet.has(entry.href);
    const dotClass = entry.admin ? "adminDot" : isPublic ? "publicDot" : "otherDot";
    output += `<g><title>${esc(`${entry.href} — ${entry.label}`)}</title>${rect(x + 14, rowY, width - 28, 36, "entry")}${text(x + 28, rowY + 23, entry.href, "path")}${text(x + 166, rowY + 23, entry.label, "entryLabel")}<circle cx="${x + width - 30}" cy="${rowY + 18}" r="5" class="${dotClass}"/></g>`;
  });
  return { output, height };
}
columns.forEach((groupIds, columnIndex) => {
  const x = mapMargin + columnIndex * (mapColWidth + mapGap);
  let y = 190;
  for (const id of groupIds) {
    const rendered = renderGroup(id, x, y, mapColWidth);
    mapContent += rendered.output;
    y += rendered.height + 24;
  }
  if (columnIndex === 3) {
    const legendHeight = 264;
    mapContent += rect(x, y, mapColWidth, legendHeight, "panel");
    mapContent += text(x + 22, y + 36, "Comment lire la carte", "cardTitle");
    const legend = [
      ["publicDot", "Présent dans le sitemap public"],
      ["adminDot", "Accès admin déclaré"],
      ["otherDot", "Autre route du directory"],
    ];
    legend.forEach(([cls, label], index) => {
      mapContent += `<circle cx="${x + 30}" cy="${y + 76 + index * 38}" r="6" class="${cls}"/>`;
      mapContent += text(x + 48, y + 81 + index * 38, label, "body");
    });
    mapContent += `<line x1="${x + 22}" y1="${y + 184}" x2="${x + mapColWidth - 22}" y2="${y + 184}" class="divider"/>`;
    mapContent += text(x + 22, y + 214, `${union.size} routes = union dédupliquée`, "small");
    mapContent += text(x + 22, y + 240, "Les limites restent écrites sur chaque page.", "small");
    y += legendHeight + 24;
  }
  columnBottoms.push(y - 24);
});
const mapHeight = Math.max(...columnBottoms) + 112;
const statItems = [
  `${union.size} routes uniques`,
  `${places.length} entrées directory`,
  `${publicPaths.length} URLs au sitemap public`,
  `${adminCount} routes admin`,
];
let mapStats = "";
statItems.forEach((label, index) => {
  const widths = [260, 285, 330, 230];
  const x = mapMargin + widths.slice(0, index).reduce((sum, value) => sum + value + 14, 0);
  mapStats += rect(x, 118, widths[index], 42, "statBox") + text(x + 16, 145, label, "stat");
});
const mapSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${mapWidth}" height="${mapHeight}" viewBox="0 0 ${mapWidth} ${mapHeight}" role="img" aria-labelledby="mapTitle mapDesc">
<title id="mapTitle">Luxora Studio — carte complète du site</title><desc id="mapDesc">Les ${union.size} routes du site, groupées par usage, avec les routes publiques et admin identifiées.</desc>${svgDefs}${svgStyle}
<rect width="${mapWidth}" height="${mapHeight}" fill="url(#bg)"/><rect x="0" y="0" width="${mapWidth}" height="8" fill="url(#hero)"/>
${text(mapMargin, 66, "Luxora Studio — carte complète du site", "title")}
${text(mapMargin, 98, "Toutes les routes, groupées par intention · union du directory et du sitemap public", "subtitle")}
${mapStats}${mapContent}
${text(mapMargin, mapHeight - 62, "Sources calculées : src/nav/sitemap.ts + src/app/sitemap.ts", "small")}
${text(mapMargin, mapHeight - 34, "Un point gris ne déclare ni public ni privé : l’accès réel reste celui de la page et du proxy.", "tiny")}
${text(mapWidth - mapMargin, mapHeight - 34, "SCHEMA 01 / 02", "tiny", 'text-anchor="end"')}
</svg>`;
fs.writeFileSync(path.join(outDir, "01-carte-complete-site.svg"), mapSvg);

/* --------------------------------------------------------------- execution diagram */
const W = 2200;
const H = 1580;
let d = "";
function card(x, y, width, height, title, subtitle = "", cls = "card") {
  let output = `<g filter="url(#shadow)">${rect(x, y, width, height, cls)}</g>`;
  output += text(x + 24, y + 38, title, "cardTitle");
  if (subtitle) output += text(x + 24, y + 64, subtitle, "small");
  return output;
}
function smallBox(x, y, width, height, title, subtitle = "", cls = "panel") {
  let output = rect(x, y, width, height, cls);
  output += text(x + 16, y + 28, title, "body");
  if (subtitle) output += text(x + 16, y + 52, subtitle, "small");
  return output;
}

/* Header */
d += text(60, 64, "Luxora Studio — architecture d’exécution", "title");
d += text(60, 100, "Un socle commun, des parcours spécialisés, des preuves réelles et des limites explicites", "subtitle");
const architectureStats = [`${graphNodes} nœuds`, `${agentTools} outils`, `${ceoTools} CEO`, `${conversionRoutes} routes`, `${systemChecks} checks`];
architectureStats.forEach((label, index) => { d += pill(60 + index * 150, 122, 136, label, "statBox", "stat"); });
d += text(1330, 148, "━━ exécution    ┄ support / dépendance", "small");

/* Surfaces */
d += card(60, 180, 330, 180, "Utilisateur", "Visiteur · compte · admin");
d += pill(88, 266, 88, "Public", "cyan");
d += pill(188, 266, 88, "Compte", "violet");
d += pill(288, 266, 76, "Admin", "amber");
d += arrow(390, 270, 448, 270);
d += card(450, 180, 1250, 180, "Next.js · App Router · FR / EN / AR · RTL", "Pages, navigation, SEO, API et SSE dans la même application");
d += smallBox(478, 258, 380, 76, "Découvrir", "/ · /agent · /services · /inside", "cyan");
d += smallBox(882, 258, 380, 76, "Créer & agir", "/chat · /studio · /convert · /ceo", "violet");
d += smallBox(1286, 258, 386, 76, "Contrôler", "/system · /review · /obs · /eval", "green");
d += arrow(1700, 270, 1758, 270);
d += card(1760, 180, 380, 180, "Accès & propriétaire", "Session, appareil et droits existants");
d += text(1788, 282, "Public ≠ compte ≠ admin", "body");
d += text(1788, 312, "Un thread appartient à son owner.", "small");

/* Arrows to the three main lanes */
d += arrow(670, 360, 670, 398);
d += arrow(1475, 360, 1475, 398);
d += arrow(1880, 360, 1880, 398);

/* CEO lane */
d += card(60, 400, 1180, 600, "01 · CEO & équipe d’agents", "/ceo · /agents · POST /api/graph · événements node/tool en SSE");
d += smallBox(90, 486, 220, 68, "Objectif", "texte utilisateur", "cyan");
d += arrow(310, 520, 348, 520);
d += smallBox(350, 486, 330, 68, "routeCeoDepartment", "routeChatComplete · ID fermé", "violet");
d += arrow(680, 520, 718, 520);
d += smallBox(720, 486, 460, 68, "Département + scope", "llm · mots-cles · manuel · reprise", "green");
d += rect(90, 584, 1120, 156, "panel");
d += text(112, 616, `Graphe existant · ${graphNodes} nœuds · checkpoint après chaque nœud`, "body");
const nodeLabels = ["Intake", "Planner", "Supervisor", "Researcher", "Worker", "Critic", "Approval", "Writer"];
nodeLabels.forEach((label, index) => { d += pill(108 + index * 136, 638, 124, label, index === 6 ? "amber" : "pill"); });
d += text(112, 710, "Supervisor oriente les boucles · Approval peut garer le run · Writer termine", "small");
d += text(90, 776, "Un CEO, cinq départements — tailles calculées", "small");
departments.forEach((department, index) => {
  const classes = ["cyan", "violet", "green", "amber", "rose"];
  d += pill(90 + index * 220, 794, 204, `${department.label} · ${department.count} outils`, classes[index]);
});
d += smallBox(90, 854, 1120, 62, `Registre fermé : ${agentTools} outils · ${ceoTools} exposés au CEO`, "departmentHasTool() revérifié avant tool.run · aucun nom inventé exécuté", "panel");
d += text(90, 954, "HITL + reprise + compteurs par run · dry ≠ LLM · réponse finale liée aux preuves", "small");

/* Converter lane */
d += card(1270, 400, 410, 600, "02 · Converter déterministe", "/convert · POST /api/file-agent/convert");
d += smallBox(1296, 494, 358, 66, "1 · Upload + cible", "le visiteur choisit", "cyan");
d += arrow(1475, 560, 1475, 588);
d += smallBox(1296, 590, 358, 82, `2 · Matrice fermée · ${conversionRoutes} routes`, `${inputFormats} formats d’entrée · aucune route inventée`, "violet");
d += arrow(1475, 672, 1475, 700);
d += smallBox(1296, 702, 358, 88, `3 · ${conversionEngines} fonctions réelles`, "officeOxideModern · sharpRaster · pdfjs…", "green");
d += arrow(1475, 790, 1475, 818);
d += smallBox(1296, 820, 358, 82, "4 · Download vérifiable", "bytes + x-file-agent-tool + limites", "amber");
d += text(1296, 946, "Aucun modèle · discovery ≠ conversion", "small");

/* System lane */
d += card(1710, 400, 430, 600, "03 · Preuves & connaissances", "/system · /rag · /mcp · /obs · /eval");
d += smallBox(1736, 494, 378, 74, `/system · ${systemCapabilities} capacités`, `${systemChecks} contrôles réellement exécutés`, "cyan");
d += smallBox(1736, 592, 378, 74, "RAG hybride", "BM25 · vector · RRF · rerank", "violet");
d += smallBox(1736, 690, 378, 74, `MCP · ${mcpTools} outils read-only`, "découverte · pas de shell · pas de billing", "green");
d += smallBox(1736, 788, 378, 74, "Évaluation & observabilité", "traces · coûts · golden sets · rollback", "amber");
d += text(1736, 916, "Fixtures déterministes, pas une promesse", "small");
d += text(1736, 944, "de santé providers ou de SLO production.", "small");

/* Shared service arrows and cards */
d += arrow(430, 1000, 300, 1050, "support");
d += arrow(720, 1000, 820, 1050, "support");
d += arrow(1120, 1000, 1370, 1050, "support");
d += arrow(1930, 1000, 1900, 1050, "support");
const sharedY = 1052;
d += card(60, sharedY, 500, 238, "routeChatComplete", "Router de modèles partagé");
d += text(88, sharedY + 102, "• Providers configurés, avec fallback", "body");
d += text(88, sharedY + 134, "• Le modèle choisit dans une liste fermée", "body");
d += text(88, sharedY + 166, "• Mots-cles et dry restent étiquetés", "body");
d += text(88, sharedY + 198, "• Aucun chiffre calculé par le modèle", "body");
d += card(590, sharedY, 500, 238, "Mémoire & reprise", "src/graph/store.ts");
d += text(618, sharedY + 102, "• Postgres si configuré · mémoire sinon", "body");
d += text(618, sharedY + 134, "• État et trace sauvés après chaque nœud", "body");
d += text(618, sharedY + 166, "• Owner = compte ou appareil", "body");
d += text(618, sharedY + 198, "• Reload et reprise du même checkpoint", "body");
d += card(1120, sharedY, 500, 238, "Sécurité & limites", "Gateway · auth · scopes · budgets");
d += text(1148, sharedY + 102, "• Redaction, rate limits et tailles bornées", "body");
d += text(1148, sharedY + 134, "• Approbation avant les actions sensibles", "body");
d += text(1148, sharedY + 166, "• Scope du département revérifié", "body");
d += text(1148, sharedY + 198, "• Externe seulement si réellement configuré", "body");
d += card(1650, sharedY, 490, 238, "Preuves d’exécution", "Observer avant de conclure");
d += text(1678, sharedY + 102, "• SSE, traces, durées et erreurs", "body");
d += text(1678, sharedY + 134, "• Compteurs recalculés depuis le run", "body");
d += text(1678, sharedY + 166, "• Gates HTTP + navigateur propre", "body");
d += text(1678, sharedY + 198, "• Contrôles positifs et négatifs", "body");

/* Truth strip */
d += rect(60, 1330, 2080, 156, "limit");
d += text(88, 1368, "Règles de lecture — ce que le diagramme ne prétend pas", "cardTitle");
d += text(88, 1406, "DRY : aucun modèle, outil déterministe possible", "body");
d += text(620, 1406, "DISCOVERY : route trouvée, fichier non converti", "body");
d += text(1190, 1406, "LOCAL GREEN : pas une preuve de production", "body");
d += text(1690, 1406, "EXTERNE : non configuré = indisponible", "body");
d += text(88, 1450, "Local : CEO et derniers changements validés · Production publiée : https://luxora-studio-blush.vercel.app · dpl_4asLpxTW3DxuVMYbLk88YZXysenA", "small");

d += text(60, 1530, "Sources calculées : src/ceo · src/graph · src/agent/tools.ts · src/file-agent · src/agentic-system · src/mcp", "small");
d += text(60, 1556, "Le diagramme réutilise les modules existants ; il ne déclare aucune intégration Figma, Gmail, Slack, Notion ou autre service non configuré.", "tiny");
d += text(W - 60, 1556, "SCHEMA 02 / 02", "tiny", 'text-anchor="end"');

const architectureSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="archTitle archDesc">
<title id="archTitle">Luxora Studio — architecture d’exécution</title><desc id="archDesc">Diagramme technique des surfaces Next.js, du CEO et de ses cinq départements, du graphe checkpointé, du converter, du système de preuves et des services partagés.</desc>${svgDefs}${svgStyle}
<rect width="${W}" height="${H}" fill="url(#bg)"/><rect x="0" y="0" width="${W}" height="8" fill="url(#hero)"/>${d}</svg>`;
fs.writeFileSync(path.join(outDir, "02-architecture-execution.svg"), architectureSvg);

const dossierHtml = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Luxora Studio — schémas complets du site</title>
<style>
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#07111f;color:#e7f0fa;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}a{color:#79d8f8;text-decoration:none}a:hover{text-decoration:underline}.wrap{max-width:1680px;margin:auto;padding:36px 28px 64px}.eyebrow{color:#66e0b5;font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}h1{margin:12px 0 10px;font-size:clamp(30px,4vw,52px);line-height:1.08;letter-spacing:-.03em}h2{margin:0;font-size:clamp(23px,3vw,34px)}p{color:#a9bacb;line-height:1.65}.stats{display:flex;flex-wrap:wrap;gap:10px;margin:24px 0}.stat{padding:10px 14px;border:1px solid #2b6077;border-radius:999px;background:#102b3a;color:#dff6ff;font-size:14px;font-weight:700}.nav{display:flex;flex-wrap:wrap;gap:12px;margin:26px 0 34px}.nav a{padding:12px 16px;border:1px solid #2a435b;border-radius:12px;background:#0e1c2d;font-weight:700}.sheet{margin-top:34px;padding:24px;border:1px solid #263d54;border-radius:24px;background:#0b1828;box-shadow:0 20px 50px #0006}.sheetHead{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:18px}.downloads{display:flex;gap:10px;flex-wrap:wrap;font-size:13px}.drawing{overflow:auto;border-radius:18px;background:#07111f}.drawing svg{display:block;width:100%;height:auto;min-width:1250px}.note{padding:18px 20px;border-left:3px solid #ffc76a;background:#151d29;color:#c6d4e3;line-height:1.6}.foot{margin-top:30px;font-size:13px;color:#7f96ac}code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:#8fdfff}@media(max-width:700px){.wrap{padding:24px 14px 40px}.sheet{padding:14px}.drawing svg{min-width:1100px}}@media print{body{background:#fff}.wrap{max-width:none;padding:0}.nav,.downloads,.stats{display:none}.sheet{break-before:page;box-shadow:none;padding:0;border:0}.drawing{overflow:visible}.drawing svg{min-width:0}.note{color:#222}}
</style></head><body><main class="wrap">
<div class="eyebrow">Dossier d’architecture · 2 planches</div>
<h1>Luxora Studio, lu en entier.</h1>
<p>La première planche recense toutes les routes. La deuxième explique comment les parcours CEO, agents, converter et système utilisent le même socle sans dupliquer l’orchestration.</p>
<div class="stats"><span class="stat">${union.size} routes</span><span class="stat">${publicPaths.length} URLs publiques</span><span class="stat">${agentTools} outils</span><span class="stat">${ceoTools} outils CEO</span><span class="stat">${graphNodes} nœuds graphe</span><span class="stat">${conversionRoutes} conversions</span></div>
<nav class="nav" aria-label="Aller aux schémas"><a href="#carte">01 · Carte complète du site</a><a href="#execution">02 · Architecture d’exécution</a></nav>
<p class="note"><strong>Statut :</strong> les schémas décrivent le dépôt local vérifié. La production publiée reste <code>https://luxora-studio-blush.vercel.app</code>, déploiement <code>dpl_4asLpxTW3DxuVMYbLk88YZXysenA</code>. Les services externes ne sont jamais présumés connectés.</p>
<section class="sheet" id="carte"><div class="sheetHead"><div><h2>01 · Carte complète du site</h2><p>${places.length} entrées directory + les portes publiques supplémentaires, en une union de ${union.size} routes.</p></div><div class="downloads"><a href="01-carte-complete-site.svg" download>SVG</a><a href="01-carte-complete-site.png" download>PNG</a></div></div><div class="drawing">${mapSvg}</div></section>
<section class="sheet" id="execution"><div class="sheetHead"><div><h2>02 · Architecture d’exécution</h2><p>Utilisateur → surfaces Next.js → parcours spécialisés → outils et preuves → mémoire, sécurité et limites.</p></div><div class="downloads"><a href="02-architecture-execution.svg" download>SVG</a><a href="02-architecture-execution.png" download>PNG</a></div></div><div class="drawing">${architectureSvg}</div></section>
<p class="foot">Sources : <code>src/nav/sitemap.ts</code>, <code>src/app/sitemap.ts</code>, <code>src/ceo</code>, <code>src/graph</code>, <code>src/agent/tools.ts</code>, <code>src/file-agent</code>, <code>src/agentic-system</code> et <code>src/mcp</code>. Régénération : <code>node scripts/generate_site_diagrams.mjs</code>.</p>
</main></body></html>`;
fs.writeFileSync(path.join(outDir, "index.html"), dossierHtml);

const summary = {
  routes: union.size,
  directoryEntries: places.length,
  publicUrls: publicPaths.length,
  adminRoutes: adminCount,
  agentTools,
  ceoTools,
  departments: Object.fromEntries(departments.map((department) => [department.id, department.count])),
  graphNodes,
  conversionRoutes,
  conversionEngines,
  inputFormats,
  mcpTools,
  systemChecks,
  systemCapabilities,
  files: ["index.html", "01-carte-complete-site.svg", "01-carte-complete-site.png", "02-architecture-execution.svg", "02-architecture-execution.png"],
};
fs.writeFileSync(path.join(outDir, "inventory.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary, null, 2));
