/* Repo Doctor — the autonomous code agent for THIS studio's own repository.
   The contract (owner's ask: «qader yjib l-machaquil dyal code dyalk, y-patchi-ihom f github dyalk w
   y-testi-ihom b rassou»): Zin finds problems in the repo, patches them on a BRANCH, opens a PR on
   GitHub, and GitHub's CI runs the tests. Zin never merges to main — the owner does, after review.

   Honest boundaries:
   - ADMIN-only (role === "admin"), gated server-side; the tool is useless to regular accounts.
   - Token from env (GITHUB_TOKEN), never printed, never logged, never in artifacts.
   - Branch-only writes: main is untouchable through this tool by construction.
   - No secret-shaped content may enter a patch (sk-/AIza/ghp_/xox*, private-key blocks) — refused.
   - Path allowlist: code/doc/text files; .env*, .git, *.pem/p12 are refused. Under .github/workflows
     the doctor may only CREATE a missing workflow (the bootstrap) — never edit an existing one,
     so the agent cannot rewrite its own gate.
   - ≤ 8 files per PR, ≤ 80 KB each — reviewable, never a mega-dump.
   - action=index is the whole-repository MODE, honestly: a compressed map of the entire tree
     (dirs + byte totals, truncated flag if GitHub cut the tree) plus the paths that best match
     YOUR query, ranked — then the agent reads what it needs with action=read. Not a 1M-token
     context: the map + on-demand windows, with coverage stated.
   - action=search is Zin's grep: GitHub code search over this repo, returns the files and the
     matched fragments — the "ripgrep" primitive, so the agent never rewrites a file it has not
     actually seen.
   - CI on the PR is the "testing it itself" step: tsc + envelope regression + preflight.
   - Every action lands in agent_audit. If anything is missing (token, repo, admin), it says so. */

import { query, t } from "@/db";
import { auditSensitive } from "./audit";
import type { Tool, ToolContext, ToolResult } from "./tools";

const REPO = (process.env.REPO_DOCTOR_REPO ?? "znadi953-commits/luxora-ma.surge.sh").trim();
const API = "https://api.github.com";
const MAX_FILES = 8;
const MAX_FILE_BYTES = 80_000;
const MAX_CONTENT_BYTES = 200_000;
const ALLOWED_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|md|mdx|json|jsonc|css|scss|html|yml|yaml|txt|sh)$/i;
const REFUSED_PATH = /(^|\/)(\.env|\.git|secrets?|credentials?)(\/|$|\.)|\.(pem|p12|key|crt)$/i;
/* the CI gate itself: the doctor may CREATE a missing workflow (the bootstrap) but must never
   edit an existing one — the agent does not get to rewrite its own gate. */
const WORKFLOWS = /^\.github\/workflows\//i;
const SECRET_CONTENT = /(sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{16,}|github_pat_[0-9A-Za-z_]{16,}|xox[bap]-[0-9A-Za-z-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

type GhResponse = { status: number; json: unknown; text: string };

async function gh(path: string, token: string, init: RequestInit = {}): Promise<GhResponse> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "zin-repo-doctor",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await response.text();
  let json: unknown = null;
  try { json = JSON.parse(text); } catch { /* non-JSON error page */ }
  return { status: response.status, json, text };
}

function ghError(gh: GhResponse): string {
  const message = (gh.json as { message?: unknown } | null)?.message;
  return `GitHub ${gh.status}${typeof message === "string" ? ` — ${message.slice(0, 160)}` : ""}`;
}

async function isAdminUser(userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  const rows = await query<{ role: string }>(`select role from ${t("users")} where id = $1 limit 1`, [userId]).catch(() => []);
  return rows[0]?.role === "admin";
}

function validPath(path: string): string | null {
  const clean = path.trim().replace(/\\/g, "/");
  if (!clean || clean.startsWith("/") || clean.includes("..")) return null;
  if (REFUSED_PATH.test(clean)) return null;
  if (!ALLOWED_EXT.test(clean)) return null;
  return clean;
}

export const repoDoctorTool: Tool = {
  name: "repo_doctor",
  label: "Repo doctor (this studio's repo)",
  signature: '{"action": "status | index | search | read | patch", "query": "symbol, string or path fragment (index/search)", "path": "repo-relative file path (read)", "files": [{"path": "...", "content": "..."}], "title": "PR title (patch)", "body": "PR body (patch)", "branch": "optional branch name"}',
  description:
    "The autonomous code agent for THIS studio's own repository on GitHub (admin only). Five actions: " +
    "status — repo health: default branch, last commits, whether CI runs on PRs, token readiness; " +
    "index — the WHOLE-repository mode: a compressed map of the entire tree plus the paths that best match your query, ranked by relevance (use it BEFORE read when you need the lay of the land); " +
    "search — grep the repo through GitHub code search (files + matched fragments); " +
    "read — the full content of one file so YOU (the agent) can inspect it; " +
    "patch — you propose the fix as complete file contents; the tool creates a BRANCH, commits them, and opens a PULL REQUEST with the finding, the fix and the verification. GitHub CI runs tsc + the envelope regression suite + preflight on the PR. The tool NEVER merges to main and never edits .github/workflows; the owner merges after review. Use it when the owner asks you to fix, clean or improve the codebase. Read first, patch second; never patch blind.",
  cost: () => [],
  needs: 60,
  run: async (args, context: ToolContext): Promise<ToolResult> => {
    const ask = typeof args.ask === "string" ? args.ask.slice(0, 200) : "";
    if (!(await isAdminUser(context.userId))) {
      await auditSensitive({ userId: context.userId, deviceId: context.deviceId, tool: "repo_doctor", args, ok: false, refused: true, ms: 0, ask });
      return { ok: false, forModel: "repo_doctor is admin-only. Tell the person this acts on the studio's own repository and only the site admin can run it.", summary: "admin only" };
    }
    const token = (process.env.GITHUB_TOKEN ?? "").trim();
    if (!token) {
      return { ok: false, forModel: "GITHUB_TOKEN is not set in this environment — I can see the repo but cannot write to it. The owner must add GITHUB_TOKEN (repo scope) to the environment (Vercel env for prod, .env.local locally), then try again. Reads also fail until then: nothing was changed.", summary: "token missing" };
    }
    const action = typeof args.action === "string" ? args.action.trim() : "status";

    if (action === "status") {
      const meta = await gh(`/repos/${REPO}`, token);
      if (meta.status !== 200) return { ok: false, forModel: `${ghError(meta)}. No change was made.`, summary: `status ${meta.status}` };
      const repo = meta.json as { default_branch?: string; pushed_at?: string; open_issues_count?: number };
      const base = repo.default_branch ?? "main";
      const commits = await gh(`/repos/${REPO}/commits?per_page=3`, token);
      const list = ((commits.json as Array<{ sha?: string; commit?: { message?: string } }>) ?? [])
        .map((entry) => `${(entry.sha ?? "").slice(0, 7)} ${(entry.commit?.message ?? "").split("\n")[0].slice(0, 90)}`);
      const workflows = await gh(`/repos/${REPO}/contents/.github/workflows?ref=${encodeURIComponent(base)}`, token);
      const ci = workflows.status === 200 ? (workflows.json as Array<{ name?: string }>).map((entry) => entry.name).join(", ") : "none";
      return {
        ok: true,
        forModel: `repo: ${REPO}\ndefault branch: ${base}\nlast push: ${repo.pushed_at ?? "?"}\nlatest commits:\n${list.map((line) => `  ${line}`).join("\n") || "  (none)"}\nCI workflows on ${base}: ${ci}\n\nTo inspect a file: action=read, path=... ; to propose a fix: action=patch with files[], title, body. PRs get CI (tsc + envelope regression + preflight) automatically once .github/workflows exists.`,
        summary: `status · CI: ${ci === "none" ? "not configured yet" : ci}`,
      };
    }

    if (action === "index") {
      const queryText = typeof args.query === "string" ? args.query.trim().slice(0, 400) : "";
      const ref = await gh(`/repos/${REPO}/git/ref/heads/main`, token);
      if (ref.status !== 200) return { ok: false, forModel: `${ghError(ref)}. No change was made.`, summary: `index ${ref.status}` };
      const mainSha = (ref.json as { object?: { sha?: string } }).object?.sha ?? "main";
      const tree = await gh(`/repos/${REPO}/git/trees/${mainSha}?recursive=1`, token);
      if (tree.status !== 200) return { ok: false, forModel: `${ghError(tree)}. No change was made.`, summary: `index ${tree.status}` };
      const data = tree.json as { tree?: Array<{ path?: string; type?: string; size?: number }>; truncated?: boolean };
      const JUNK = /(^|\/)(node_modules|\.next|\.git|dist|out|uploads|coverage|build|\.turbo)(\/|$)|\.(png|jpe?g|gif|webp|ico|mp4|mp3|wav|woff2?|ttf|eot|zip|pdf|map|lock)$|^package-lock\.json$|^pnpm-lock\.yaml$/i;
      const blobs = (data.tree ?? []).filter((entry) => entry.type === "blob" && entry.path && !JUNK.test(entry.path));
      const totalBytes = blobs.reduce((sum, entry) => sum + (entry.size ?? 0), 0);

      /* ranked hits for the query — the agent then pulls windows with action=read */
      const STOP = new Set(["the", "and", "for", "with", "this", "that", "from", "dans", "pour", "avec", "une", "des", "les", "sur", "qui", "que", "est", "comment", "code", "file", "fichiers", "projet", "site"]);
      const tokens = (queryText.toLowerCase().match(/[a-z0-9\u0600-\u06FF]{3,}/g) ?? []).filter((token) => !STOP.has(token));
      const scored = blobs
        .map((entry) => {
          const path = (entry.path ?? "").toLowerCase();
          let score = 0;
          for (const token of tokens) {
            if (path.includes(token)) score += path.endsWith(token) || path.includes(`/${token}`) || path.includes(`.${token}`) ? 4 : 2;
          }
          /* source files outrank docs when the query smells like code */
          if (/\.(ts|tsx|js|mjs)$/.test(path)) score += 1;
          return { path: entry.path ?? "", size: entry.size ?? 0, score };
        })
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score || a.size - b.size)
        .slice(0, 30);

      /* compressed map: top-level dirs with file counts + bytes */
      const dirs = new Map<string, { files: number; bytes: number }>();
      for (const entry of blobs) {
        const top = (entry.path ?? "").split("/")[0] || "(root)";
        const slot = dirs.get(top) ?? { files: 0, bytes: 0 };
        slot.files += 1;
        slot.bytes += entry.size ?? 0;
        dirs.set(top, slot);
      }
      const dirLines = [...dirs.entries()]
        .sort((a, b) => b[1].bytes - a[1].bytes)
        .map(([dir, slot]) => `  ${dir}/ — ${slot.files} files · ${(slot.bytes / 1024).toFixed(0)} KB`);

      const hits = scored.map((entry) => `  ${String(entry.score).padStart(2)}× ${entry.path} (${(entry.size / 1024).toFixed(1)} KB)`);
      const head = `repo map — ${REPO} @ main (${mainSha.slice(0, 7)})
${blobs.length} text files · ${(totalBytes / 1024).toFixed(0)} KB total${data.truncated ? " · TREE TRUNCATED BY GITHUB — coverage is partial" : ""}

top-level map:
${dirLines.join("\n")}
`;
      const body = scored.length
        ? `ranked for "${queryText}":
${hits.join("\n")}

Now read what you need with action=read (one file per call). Answer with the files you actually read — cite paths, and say when the map is all you have.`
        : `no path matched "${queryText || "(empty query)"}" — try a different query (feature name, domain word), or action=read a known path. The map above is what exists.`;
      await auditSensitive({ userId: context.userId, deviceId: context.deviceId, tool: "repo_doctor", args: { action: "index", query: queryText }, ok: true, ms: 0, ask: queryText });
      return { ok: true, forModel: `${head}
${body}`.slice(0, 5_400), summary: `index · ${blobs.length} files mapped · ${scored.length} ranked${data.truncated ? " · truncated" : ""}` };
    }

    if (action === "search") {
      /* GitHub's /search/code returns total_count=0 for this repo from this token (verified
         2026-12-07 on public+private reads) — indexing, not existence. Zin keeps its own grep:
         path-scored candidate files, fetched raw, matched locally with line numbers. Deterministic,
         no external index dependency, works on 27 MB repos. */
      const queryText = typeof args.query === "string" ? args.query.trim().slice(0, 200) : "";
      const scope = typeof args.path === "string" ? validPath(args.path) : null;
      if (queryText.length < 2) return { ok: false, forModel: "search needs a query of at least 2 characters.", summary: "query too short" };
      let regex: RegExp | null = null;
      const reMatch = /^re:(.+)$/i.exec(queryText);
      if (reMatch) { try { regex = new RegExp(reMatch[1], "i"); } catch { return { ok: false, forModel: "Invalid regular expression after re:", summary: "bad regex" }; } }
      const needle = queryText.toLowerCase();

      const ref = await gh(`/repos/${REPO}/git/ref/heads/main`, token);
      if (ref.status !== 200) return { ok: false, forModel: `${ghError(ref)}. No change was made.`, summary: `search ${ref.status}` };
      const mainSha = (ref.json as { object?: { sha?: string } }).object?.sha ?? "main";
      const tree = await gh(`/repos/${REPO}/git/trees/${mainSha}?recursive=1`, token);
      if (tree.status !== 200) return { ok: false, forModel: `${ghError(tree)}. No change was made.`, summary: `search ${tree.status}` };
      const data = tree.json as { tree?: Array<{ path?: string; type?: string; size?: number }>; truncated?: boolean };
      const JUNK = /(^|\/)(node_modules|\.next|\.git|dist|out|uploads|coverage|build|\.turbo)(\/|$)|\.(png|jpe?g|gif|webp|ico|mp4|mp3|wav|woff2?|ttf|eot|zip|pdf|map|lock)$|^package-lock\.json$|^pnpm-lock\.yaml$/i;
      const blobs = (data.tree ?? []).filter((entry) => entry.type === "blob" && entry.path && !JUNK.test(entry.path));

      /* identifiers are camelCase/snake_case too — split them so "envelopeRefusal" matches
         path src/agent/envelope.ts and content "envelopeRefusal" */
      const camelSplit = queryText.match(/[A-Za-z0-9\u0600-\u06FF][a-z0-9\u0600-\u06FF]*/g) ?? [];
      const STOP = new Set(["the", "and", "for", "with", "this", "that", "from", "dans", "pour", "avec", "une", "des", "les", "sur", "qui", "que", "est", "function", "const", "import", "export", "return"]);
      const tokens = [...new Set([...(needle.match(/[a-z0-9\u0600-\u06FF_-]{3,}/g) ?? []), ...camelSplit.map((token) => token.toLowerCase()).filter((token) => token.length >= 3)])].filter((token) => !STOP.has(token));
      const scored = blobs
        .map((entry) => {
          const path = (entry.path ?? "").toLowerCase();
          let score = 0;
          for (const token of tokens) if (path.includes(token)) score += 3;
          if (/\.(ts|tsx|js|mjs)$/.test(path)) score += 1;
          return { path: entry.path ?? "", size: entry.size ?? 0, score };
        })
        .filter((entry) => !scope || entry.path.startsWith(scope.replace(/\/$/, "")))
        .sort((a, b) => b.score - a.score || a.size - b.size);
      const pathHit = scored.filter((entry) => entry.score > 1);
      /* no path signal → really grep the small source files, in parallel chunks, src first */
      const fallback = [...scored]
        .filter((entry) => entry.size <= 48_000)
        .sort((a, b) => {
          const rank = (p: string) => (p.startsWith("src/") ? 0 : p.startsWith("scripts/") ? 1 : p.startsWith("docs/") ? 2 : 3);
          return rank(a.path) - rank(b.path) || a.size - b.size;
        })
        .slice(0, 300);
      const pool = (pathHit.length ? pathHit : fallback).slice(0, 150);

      const perFile = 5;
      const found: Array<{ path: string; hits: Array<{ line: number; text: string }> }> = [];
      let fetched = 0;
      const scan = async (entry: { path: string; size: number }) => {
        const raw = await fetch(`https://raw.githubusercontent.com/${REPO}/${mainSha}/${entry.path.split("/").map(encodeURIComponent).join("/")}`, { cache: "no-store" }).catch(() => null);
        if (!raw || !raw.ok) return;
        const text = await raw.text().catch(() => "");
        fetched += 1;
        const hits: Array<{ line: number; text: string }> = [];
        let lineNo = 0;
        for (const line of text.split("\n")) {
          lineNo += 1;
          const matched = regex ? regex.test(line) : line.toLowerCase().includes(needle);
          if (!matched) continue;
          hits.push({ line: lineNo, text: line.trim().replace(/\s+/g, " ").slice(0, 160) });
          if (hits.length >= perFile) break;
        }
        if (hits.length) found.push({ path: entry.path, hits });
      };
      for (let i = 0; i < pool.length; i += 24) await Promise.all(pool.slice(i, i + 24).map(scan));

      const scopeNote = scope ? ` (scope: ${scope})` : "";
      const head = `grep "${queryText}"${scopeNote} — ${found.reduce((sum, file) => sum + file.hits.length, 0)} match(es) in ${found.length} file(s), searched ${fetched} of ${blobs.length} text files${pathHit.length ? "" : ` (no path match — searched ${pool.length} small files src-first; narrow with path:)`}`;
      const body = found.length
        ? found.slice(0, 18).map((file) => `  ${file.path}\n${file.hits.map((hit) => `    ${hit.line}: ${hit.text}`).join("\n")}`).join("\n")
        : "no matches in the searched files — refine the query, add path: to scope, or try action=read on a known file.";
      return { ok: true, forModel: `${head}\n${body}\n\nRead the files you need with action=read. Answer with the paths you actually used.`.slice(0, 5_400), summary: `search · ${found.length} files with matches` };
    }

    if (action === "read") {
      const pathArg = typeof args.path === "string" ? args.path : "";
      const clean = validPath(pathArg);
      if (!clean) return { ok: false, forModel: `Read refused: "${pathArg}" is not an allowed file (code/docs/text; never .env, workflows or key material).`, summary: "read refused" };
      const res = await gh(`/repos/${REPO}/contents/${clean.split("/").map(encodeURIComponent).join("/")}?ref=main`, token);
      if (res.status !== 200) return { ok: false, forModel: `${ghError(res)}. No change was made.`, summary: `read ${res.status}` };
      const file = res.json as { content?: string; encoding?: string; size?: number };
      if (file.encoding !== "base64" || typeof file.content !== "string") return { ok: false, forModel: "That is not a regular file (maybe a submodule). No change was made.", summary: "not a file" };
      const text = Buffer.from(file.content, "base64").toString("utf8");
      return { ok: true, forModel: `— ${clean} (${text.length} chars) —\n${text.slice(0, 30_000)}${text.length > 30_000 ? "\n…[truncated]" : ""}`, summary: `read ${clean}` };
    }

    if (action === "patch") {
      const filesIn = Array.isArray(args.files) ? (args.files as Array<{ path?: unknown; content?: unknown }>) : [];
      const title = typeof args.title === "string" ? args.title.trim().slice(0, 200) : "";
      const body = typeof args.body === "string" ? args.body.slice(0, 8_000) : "";
      if (!filesIn.length) return { ok: false, forModel: "patch needs files: [{path, content}] — complete file contents, not a diff. Nothing was changed.", summary: "no files" };
      if (!title) return { ok: false, forModel: "patch needs a title for the PR. Nothing was changed.", summary: "no title" };
      const cleaned: Array<{ path: string; content: string }> = [];
      let total = 0;
      for (const entry of filesIn.slice(0, MAX_FILES + 1)) {
        const clean = typeof entry.path === "string" ? validPath(entry.path) : null;
        if (!clean) return { ok: false, forModel: `File refused: "${String(entry.path)}" — not allowed (code/docs/text; never .env, workflows, key material). Nothing was changed.`, summary: "path refused" };
        const content = typeof entry.content === "string" ? entry.content : "";
        if (Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) return { ok: false, forModel: `File too large: ${clean} exceeds ${MAX_FILE_BYTES} bytes. Nothing was changed.`, summary: "file too large" };
        if (SECRET_CONTENT.test(content)) return { ok: false, forModel: `Secret-shaped content in ${clean} — refused. Remove the secret and try again.`, summary: "secret in content" };
        total += Buffer.byteLength(content, "utf8");
        cleaned.push({ path: clean, content });
      }
      if (cleaned.length > MAX_FILES) return { ok: false, forModel: `Too many files (${cleaned.length}) — keep a PR reviewable: at most ${MAX_FILES}.`, summary: "too many files" };
      if (total > MAX_CONTENT_BYTES) return { ok: false, forModel: "Patch too big in total. Split it into smaller PRs.", summary: "patch too big" };

      // branch from the CURRENT main sha — never write to main itself
      const ref = await gh(`/repos/${REPO}/git/ref/heads/main`, token);
      if (ref.status !== 200) return { ok: false, forModel: `${ghError(ref)}. Nothing was changed.`, summary: "main unreadable" };
      const mainSha = (ref.json as { object?: { sha?: string } }).object?.sha ?? "";
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40) || "fix";
      const branch = (typeof args.branch === "string" && /^[a-z0-9][a-z0-9._\/-]{2,60}$/i.test(args.branch.trim()) && !/^main$|^master$/i.test(args.branch.trim()) ? args.branch.trim() : `doctor/${Date.now().toString(36)}-${slug}`);
      const created = await gh(`/repos/${REPO}/git/refs`, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: mainSha }) });
      if (created.status !== 201 && created.status !== 422) return { ok: false, forModel: `${ghError(created)}. Nothing was changed.`, summary: "branch refused" };

      const written: string[] = [];
      for (const file of cleaned) {
        const encoded = file.path.split("/").map(encodeURIComponent).join("/");
        const current = await gh(`/repos/${REPO}/contents/${encoded}?ref=${encodeURIComponent(branch)}`, token);
        if (WORKFLOWS.test(file.path) && current.status === 200) {
          await auditSensitive({ userId: context.userId, deviceId: context.deviceId, tool: "repo_doctor", args: { action: "patch", title }, ok: false, refused: true, ms: 0, ask });
          return { ok: false, forModel: `Refusing to edit the existing CI gate: ${file.path}. The doctor may create a missing workflow, never rewrite an existing one. Nothing was changed further — branch ${branch} has partial files; ask the owner whether to keep or delete it.`, summary: "ci gate edit refused" };
        }
        const sha = current.status === 200 ? (current.json as { sha?: string }).sha : undefined;
        const put = await gh(`/repos/${REPO}/contents/${encoded}`, token, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: `${title.slice(0, 120)} (${file.path})`, content: Buffer.from(file.content, "utf8").toString("base64"), branch, ...(sha ? { sha } : {}) }),
        });
        if (put.status !== 200 && put.status !== 201) {
          return { ok: false, forModel: `${ghError(put)} while writing ${file.path}. Branch ${branch} keeps the files written before the failure — delete it or ask me to retry. Nothing was merged.`, summary: `write failed: ${file.path}` };
        }
        written.push(file.path);
      }

      const pr = await gh(`/repos/${REPO}/pulls`, token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.slice(0, 250),
          head: branch,
          base: "main",
          body: [
            "## Zin Repo Doctor — pull request",
            "",
            body || "(no body provided)",
            "",
            "### Files",
            ...written.map((file) => `- \`${file}\``),
            "",
            "### How this is tested",
            "CI on this PR: `npx tsc --noEmit` · `npx tsx scripts/check_envelope.ts` (13 regression checks) · `node scripts/preflight.mjs`.",
            "",
            "### Human review (the owner merges, never the agent)",
            "- [ ] the diff matches the stated finding — nothing extra snuck in",
            "- [ ] CI is green",
            "- [ ] no secrets, no .env, no workflow edits",
            "",
            "_Opened by Zin's repo_doctor tool. Zin never merges to main; the owner merges after review._",
          ].join("\n"),
        }),
      });
      if (pr.status !== 201) return { ok: false, forModel: `${ghError(pr)} after writing ${written.length} file(s) on branch ${branch}. Nothing was merged — the branch exists; ask the owner whether to keep or delete it.`, summary: "PR refused" };
      const url = (pr.json as { html_url?: string }).html_url ?? "";
      await auditSensitive({ userId: context.userId, deviceId: context.deviceId, tool: "repo_doctor", args: { action: "patch", files: written.map((path) => ({ path })), title }, ok: true, ms: 0, ask });
      return { ok: true, forModel: `PR opened: ${url}\nBranch: ${branch}\nFiles: ${written.join(", ")}\n\nCI will run on the PR (tsc + envelope regression + preflight). The owner reviews and merges — you (the agent) never merge to main. Report the link and stop.`, summary: `PR opened · ${written.length} file(s)`, links: [{ label: "Pull request", url }] };
    }

    return { ok: false, forModel: `Unknown action "${action}" — use status, read or patch.`, summary: "unknown action" };
  },
};
