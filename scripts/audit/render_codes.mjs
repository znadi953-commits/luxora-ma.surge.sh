/* Renders the code menu and the strip with react-dom/server — no browser, no network.
 *
 * The composer that owns them lives on /chat, which is behind a login, so a crawl of the public site
 * cannot prove the menu exists. This does: it compiles the two files the feature is made of and renders
 * them, then reports what a person would actually get — twelve chips, twelve glyphs, twelve rows, the
 * pill text. Run by scripts/audit/audit_codes.py; prints one JSON object.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = resolve(root, "node_modules/.cache/render");

mkdirSync(out, { recursive: true });
execFileSync(process.execPath, [resolve(root, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.render.json"], { cwd: root, stdio: "pipe" });

/* the alias is a bundler's job, and this is not a bundler: point the emitted file at the emitted file */
const menuPath = resolve(out, "agent-ui/code-menu.js");
writeFileSync(menuPath, readFileSync(menuPath, "utf8").replace('"@/agent/codes"', '"../agent/codes.js"'));

const { default: React } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { CodeStrip, CodeMenu, CodePill, menuMatches, paletteQuery } = await import("./node_modules/.cache/render/agent-ui/code-menu.js".replace("./", "file://" + root + "/"));
const { CODES, codeSelftest } = await import("file://" + out + "/agent/codes.js");

const strip = renderToStaticMarkup(React.createElement(CodeStrip, { onPick() {} }));
const menu = renderToStaticMarkup(React.createElement(CodeMenu, { options: CODES, index: 0, onPick() {}, onHover() {} }));
const pill = renderToStaticMarkup(React.createElement(CodePill, { code: CODES[0], onClear() {} }));

console.log(
  JSON.stringify({
    codes: CODES.length,
    stripChips: (strip.match(/zn-code-chip/g) ?? []).length,
    stripGlyphs: (strip.match(/<svg/g) ?? []).length,
    stripHasEveryCode: CODES.every((code) => strip.includes("/" + code.id)),
    menuRows: (menu.match(/zn-code-row/g) ?? []).length,
    menuHasEveryCode: CODES.every((code) => menu.includes("/" + code.id)),
    menuIsAListbox: menu.includes('role="listbox"'),
    pillText: pill.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    paletteOpensOnSlash: paletteQuery("/") === "" && paletteQuery("/de") === "de" && paletteQuery("bonjour") === null,
    menuFilters: menuMatches("de").map((code) => code.id).join(",") === "deep,devil",
    selftestFailures: codeSelftest().filter((check) => !check.ok).length,
  }),
);
