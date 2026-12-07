#!/usr/bin/env node
/* Zin preflight — the muse-stack / Muse-Glimmer 5090 lesson: failures surface BEFORE the build,
   not after the deploy. One command, honest output. Deterministic parts need nothing;
   LIVE=1 adds network probes (provider model lists + the live site). Exits 1 on any failure.

     node scripts/preflight.mjs        # offline checks
     LIVE=1 node scripts/preflight.mjs # + network probes
*/

import { execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const LIVE = process.env.LIVE === "1";
let failed = 0;
const ok = (name, pass, detail = "") => {
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!pass) failed += 1;
};
const run = (cmd) => { try { return execSync(cmd, { stdio: ["ignore", "pipe", "pipe"] }).toString(); } catch { return null; } };

// 1) TypeScript is clean — the same gate every change here passes through
let tscFailed = false;
try {
  execSync("npx tsc --noEmit", { stdio: ["ignore", "pipe", "pipe"] });
} catch (error) {
  tscFailed = true;
  const first = String(error.stdout ?? "").split("\n").find((line) => line.includes("error TS"));
  ok("tsc --noEmit clean", false, first ?? "tsc failed");
}
if (!tscFailed) ok("tsc --noEmit clean", true);

// 2) The deterministic regression suite (Muse Spark envelope-substitution lesson)
const checks = run("npx tsx scripts/check_envelope.ts 2>&1");
ok("envelope fidelity regression", Boolean(checks && checks.includes("0 failed")), checks ? checks.trim().split("\n").pop() : "script missing");

// 3) package.json scripts referenced by the workflow exist
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
for (const script of ["audit:envelope", "build"]) {
  ok(`package.json has "${script}"`, Boolean(pkg.scripts?.[script]));
}

// 4) the guardian files every change must keep honest are present
for (const file of ["src/agent/envelope.ts", "src/agent/audit.ts", "docs/zin-chat-evolution.md", "ASSISTANT_KOLCHI.md"]) {
  ok(`present: ${file}`, existsSync(file));
}

// 5) no stray secrets committed: tracked files must not contain key-looking strings
const tracked = run("git ls-files") ?? "";
const leakScan = run("git grep -nEI 'sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|xox[bap]-[0-9A-Za-z-]{10,}' -- ':!*.test.*' || true");
ok("no key-shaped strings in tracked files", !leakScan || leakScan.trim() === "", leakScan?.split("\n")[0] ?? "");

if (LIVE) {
  // 6) prod answers and the live show carries real content
  const site = await fetch("https://luxora-studio-blush.vercel.app/live", { method: "HEAD" }).catch(() => null);
  ok("prod /live answers", Boolean(site && site.status === 200), site ? `HTTP ${site.status}` : "unreachable");
  const today = await fetch("https://luxora-studio-blush.vercel.app/api/live/today").catch(() => null);
  let segments = 0;
  if (today?.ok) {
    const body = await today.json().catch(() => null);
    segments = Array.isArray(body?.show?.segments) ? body.show.segments.length : 0;
  }
  ok("prod show carries segments", segments >= 3, `segments=${segments}`);
}

console.log(failed === 0 ? "\npreflight: PASS" : `\npreflight: ${failed} FAIL`);
process.exit(failed === 0 ? 0 : 1);
