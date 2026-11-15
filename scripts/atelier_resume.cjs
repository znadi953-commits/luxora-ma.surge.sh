const path = require("path");
const Module = require("module");

/* les fichiers compilés gardent les alias `@/…` : on les résout vers le dossier de compilation,
   sans quoi le test ne pourrait pas tourner hors de Next */
const compiled = process.env.ATELIER_UNIT || "/tmp/atelier-unit";
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) return resolve.call(this, path.join(compiled, request.slice(2)), ...rest);
  return resolve.call(this, request, ...rest);
};
const dir = process.env.ATELIER_UNIT || "/tmp/atelier-unit";
const { runAtelier } = require(path.join(dir, "atelier", "run.js"));

const brief = { topic: "artisanat marocain", goal: "boutique", lang: "fr", kinds: ["text", "image", "site"], minutes: 10 };
const sources = [
  { title: "Artisanat marocain — Wikipédia", url: "https://fr.wikipedia.org/wiki/Artisanat_marocain", line: "zellige, cuir, poterie", engine: "wiki" },
  { title: "Le marché de l'artisanat", url: "https://example.com/a", line: "artisanat marocain export", engine: "news" },
  { title: "Métiers d'art", url: "https://example.com/b", line: "artisanat marocain formation", engine: "news" },
];

let clock = 1_000_000;
const calls = [];
const ports = {
  search: async () => sources,
  call: async (tool, args) => {
    calls.push(tool);
    clock += 60_000; // each tool takes a minute of wall-clock in this fake
    return { ok: true, summary: `${tool} a livré`, artifact: { kind: "text", text: "x" } };
  },
  now: () => clock,
};

const ok = (label, cond) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) process.exitCode = 1;
};

(async () => {
  // 1 · plan (no spend)
  const planned = await runAtelier(brief, ports, { execute: false });
  ok("le plan écrit ses missions", planned.missions.length === 3);
  const tools = planned.missions.filter((m) => m.mode === "tool");
  console.log("     missions:", planned.missions.map((m) => `${m.id}:${m.mode}`).join(" "));
  ok("aucun outil appelé en mode plan", calls.length === 0);

  // 2 · execute with a deadline that only allows the first tool mission
  const saves = [];
  let first = null;
  let budget = 240_000;
  const run1 = await runAtelier(brief, { ...ports, call: async (tool, args) => {
    calls.push(tool);
    clock += 200_000; budget -= 200_000; // 200 s per tool: only one fits in the 240 s budget
    return { ok: true, summary: `${tool} a livré`, artifact: { kind: "text", text: "x" } };
  } }, {
    execute: true,
    resumeFrom: planned,
    deadline: () => Date.now() + budget,
    checkpoint: async (state) => { saves.push(state.missions.map((m) => m.state).join(",")); first = JSON.parse(JSON.stringify(state)); },
  });
  const waited = run1.missions.filter((m) => m.state === "planifiee");
  console.log("     après course 1:", run1.missions.map((m) => `${m.id}:${m.state}`).join(" "));
  ok("la course 1 s'arrête avant la fin", waited.length > 0);
  ok("le checkpoint écrit à chaque mission", saves.length >= 2);
  ok("les missions non lancées restent « planifiee »", waited.every((m) => (m.summary ?? "").includes("reprenable")));

  // 3 · resume: only the waiting ones run, nothing is redone
  calls.length = 0;
  budget = 600_000;
  const run2 = await runAtelier(brief, { ...ports, call: async (tool, args) => {
    calls.push(tool); clock += 60_000;
    return { ok: true, summary: `${tool} a livré`, artifact: { kind: "text", text: "x" } };
  } }, {
    execute: true,
    resumeFrom: JSON.parse(JSON.stringify(run1)),
    deadline: () => Date.now() + budget,
    checkpoint: async () => {},
  });
  console.log("     après reprise:", run2.missions.map((m) => `${m.id}:${m.state}`).join(" "));
  ok("la reprise ne relance rien de déjà livré", calls.length === waited.filter((m) => m.mode === "tool").length);
  ok("plus aucune mission en attente", run2.missions.every((m) => m.state !== "planifiee"));
  ok("le rapport garde le reçu", run2.report.includes("## Le reçu"));
  ok("la recherche n'est pas refaite (même idée)", run2.picked && run1.picked && run2.picked.id === run1.picked.id);
  ok("la reprise garde l'identifiant de la course", run2.id === run1.id);
})();
