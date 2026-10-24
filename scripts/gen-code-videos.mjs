// Builds public/code-videos.json from awesome-opus5-5-videos' data/videos.json (MIT, yihui-dev):
//   node scripts/gen-code-videos.mjs <path/to/videos.json>
import { readFileSync, writeFileSync } from "node:fs";

const source = process.argv[2];
if (!source) {
  console.error("usage: node scripts/gen-code-videos.mjs <path/to/videos.json>");
  process.exit(1);
}
const items = JSON.parse(readFileSync(source, "utf8"));
const out = items
  .filter((item) => item && item.slug && typeof item.prompt === "string" && item.prompt.trim().length >= 20)
  .map((item) => ({
    s: item.slug,
    t: (item.title ?? "").trim(),
    a: item.author ?? "",
    au: item.author_url ?? "",
    u: item.post_url ?? "",
    c: item.category ?? "motion",
    g: Array.isArray(item.tech_tags) ? item.tech_tags : [],
    p: item.prompt.trim(),
    x: item.prompt_partial === true ? 1 : 0,
    i: item.poster_url ?? "",
    r: item.has_remake ? item.skillry_url ?? "" : "",
    d: item.added ?? "",
  }))
  .sort((a, b) => (b.d || "").localeCompare(a.d || "") || Number(Boolean(b.r)) - Number(Boolean(a.r)));
writeFileSync(new URL("../public/code-videos.json", import.meta.url), JSON.stringify(out));
console.log(`${out.length} prompts → public/code-videos.json`);
