/* Régression hors ligne pour le brief arabe qui sélectionnait « رضاعة جنسية ».
 * Le contrôle ne vérifie pas un HTTP 200 : il vérifie le vocabulaire, le veto et le résultat du run.
 * Avec l'ancien tri, les pages de contrôle partagent des mots vides arabes avec le brief et passent.
 */
const path = require("path");
const Module = require("module");

const compiled = process.env.ATELIER_UNIT || "/tmp/atelier-unit";
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) return resolve.call(this, path.join(compiled, request.slice(2)), ...rest);
  return resolve.call(this, request, ...rest);
};

const { rank, terms } = require(path.join(compiled, "atelier", "score.js"));
const { queries, runAtelier } = require(path.join(compiled, "atelier", "run.js"));

const topic = "كيف يمكن للمغرب أن يؤمن الماء للمدن والفلاحة والصناعة في ظل الجفاف، دون أن تتحمل الأسر محدودة الدخل كلفة غير عادلة؟";
const goal = "قارن بين ترشيد الاستهلاك، إصلاح التسربات، إعادة استعمال المياه، والتحلية بالطاقة المتجددة. لكل حل، بيّن الفوائد والحدود والمخاطر والفئات المتأثرة. اعتمد على مصادر حقيقية، ولا تخترع أي رقم؛ وإذا لم تجد دليلاً فقل ذلك صراحة.";
const brief = { topic, goal, lang: "ar", kinds: ["text", "plan"], minutes: 10 };

/* Ces titres et extraits sont ceux du retour fautif, pas des sources inventées pour le rapport. */
const badSources = [
  {
    title: "المعتصم بالله",
    url: "https://ar.wikipedia.org/wiki/%D8%A7%D9%84%D9%85%D8%B9%D8%AA%D8%B5%D9%85_%D8%A8%D8%A7%D9%84%D9%84%D9%87",
    line: "المعتصم بالله هو أمير المؤمنين وخليفة المسلمين، من بني العباس، في ترتيب الخلفاء.",
    engine: "wiki",
  },
  {
    title: "صراحة",
    url: "https://ar.wikipedia.org/wiki/%D8%B5%D8%B1%D8%A7%D8%AD%D8%A9",
    line: "صراحة هو تطبيق تواصل اجتماعي سعودي، يتيح للمستخدمين إرسال الرسائل في نهاية العام.",
    engine: "wiki",
  },
  {
    title: "رضاعة جنسية",
    url: "https://ar.wikipedia.org/wiki/%D8%B1%D8%B6%D8%A7%D8%B9%D8%A9_%D8%AC%D9%86%D8%B3%D9%8A%D8%A9",
    line: "رضاعة جنسية هي إثارة جنسية من خلال الرضاعة الطبيعية، وتشير إلى ممارسة بين البالغين.",
    engine: "wiki",
  },
];
const relevant = {
  title: "سياسة المغرب المائية",
  url: "https://ar.wikipedia.org/wiki/%D8%B3%D9%8A%D8%A7%D8%B3%D8%A9_%D8%A7%D9%84%D9%85%D8%BA%D8%B1%D8%A8_%D8%A7%D9%84%D9%85%D8%A7%D8%A6%D9%8A%D8%A9",
  line: "سياسة المغرب المائية هي مجموع التدابير التي يقوم بها المغرب في قطاع الماء، وتواجه نقص الموارد المائية في ظل الجفاف.",
  engine: "wiki",
};
const badTitles = new Set(badSources.map((source) => source.title));
const ok = (label, condition) => {
  console.log(`${condition ? "ok  " : "FAIL"} ${label}`);
  if (!condition) process.exitCode = 1;
};

(async () => {
  ok("les mots vides et les consignes arabes ne deviennent pas des termes", !terms(goal).includes("صراحة") && !terms(goal).includes("قارن"));
  ok("les préfixes arabes sont comparables", terms("بالمغرب والماء للمدن").join(" ") === "مغرب ماء مدن");
  ok("la recherche porte sur le sujet, pas sur la consigne", JSON.stringify(queries(brief)) === JSON.stringify([topic]));

  const positive = rank(brief, [...badSources, relevant]);
  ok("le brief arabe retient une source sur l'eau", positive.length > 0 && positive[0].source.url === relevant.url);
  ok("les trois pages sans rapport sont vetoed", positive.every((entry) => !badTitles.has(entry.source.title)));

  const negative = rank(brief, badSources);
  ok("contrôle négatif : aucune source pertinente ne donne aucune idée", negative.length === 0);

  const run = await runAtelier(brief, {
    search: async () => badSources,
    call: async () => { throw new Error("un outil ne doit pas être appelé sans idée"); },
    now: () => 1_700_000_000_000,
  }, { execute: false });
  ok("le run n'invente pas une idée de remplacement", run.picked === null && run.ideas.length === 0);
  ok("le rapport nomme l'échec au lieu de maquiller le résultat", run.report.includes("aucune idée") && !run.report.includes("رضاعة جنسية"));
  ok("le rapport distingue un veto de pertinence d'une panne des moteurs", run.report.includes("filtre de pertinence"));
})();
