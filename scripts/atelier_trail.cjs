/* La piste, vérifiée sans réseau : chaque livrable doit laisser une ligne, avec une empreinte
   stable, et un contrôle quand il y en a un — jamais un « ok » inventé. */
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

const ok = (label, cond) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) process.exitCode = 1;
};

const brief = { topic: "artisanat marocain", lang: "fr", kinds: ["text", "image", "site"], minutes: 10 };
const sources = [
  { title: "Artisanat marocain — Wikipédia", url: "https://fr.wikipedia.org/wiki/Artisanat_marocain", line: "zellige, cuir", engine: "wiki" },
  { title: "Marché de l'artisanat", url: "https://example.com/a", line: "artisanat marocain export", engine: "news" },
];

(async () => {
  /* plan : la piste existe, dit qu'aucun contrôle n'a eu lieu, et n'invente pas de sortie */
  const planned = await runAtelier(brief, { search: async () => sources, call: async () => ({ ok: true, summary: "" }), now: () => Date.now() }, { execute: false });
  ok("le plan porte une piste", typeof planned.trail === "string" && planned.trail.includes("## La piste"));
  ok("une ligne par mission", (planned.trail.match(/^\| (text|image|site) /gm) || []).length === planned.missions.length);
  ok("la piste du plan dit qu'aucun contrôle n'a eu lieu", planned.trail.includes("aucun — rien n'a été relu"));
  ok("le rapport imprime la piste", planned.report.includes("## La piste"));
  ok("aucune sortie inventée en plan", !planned.trail.includes(" Ko"));

  /* exécution : l'image a une sortie et un contrôle, le texte n'a ni l'un ni l'autre */
  const executed = await runAtelier(brief, {
    search: async () => sources,
    call: async (tool) =>
      tool === "design_review" || tool === "verify" || tool === "seo_audit"
        ? { ok: true, summary: `${tool} : vert` }
        : { ok: true, summary: "livré", artifact: { kind: "image", url: "https://example.com/i.png" } },
    now: () => Date.now(),
  }, { execute: true, deadline: () => Date.now() + 240_000 });

  const rows = executed.trail.split("\n").filter((line) => /^\| (text|image|site) /.test(line));
  ok("trois lignes après exécution", rows.length === 3);
  ok("chaque ligne porte une empreinte de 12 caractères", rows.every((row) => /`[0-9a-f]{12}`/.test(row)));
  ok("le livrable exécuté nomme sa sortie", rows.some((row) => row.includes("example.com/i.png")));
  ok("le texte remis à l'agent ne prétend rien avoir produit", rows.some((row) => /\| rien \|/.test(row)));
  ok("les contrôles sont attachés au livrable", executed.trail.includes("**Contrôles attachés au livrable :**"));
  ok("un contrôle vert est écrit vert", /`seo_audit` → vert/.test(executed.trail));

  /* la même entrée donne la même empreinte : c'est ce qui permet de dire « c'est la même course » */
  const again = await runAtelier(brief, { search: async () => sources, call: async () => ({ ok: true, summary: "" }), now: () => Date.now() }, { execute: false });
  const fp = (trail) => (trail.match(/`([0-9a-f]{12})`/g) || []).join(" ");
  ok("deux plans identiques ont les mêmes empreintes", fp(planned.trail) === fp(again.trail));
})();
