import { gunzipSync } from "node:zlib";

/* Reading a public repository without an API key.

   GitHub serves a repository as a tarball at codeload.github.com — no token, no
   rate limit worth worrying about, one request. We take the archive in memory,
   stop at a size we can chew, and unpack it ourselves: a tar is a chain of
   512-byte headers with the file after each one, which is less code than a
   dependency and keeps the bundle small.

   Only text a human wrote is kept: source files, manifests and docs. Images,
   fonts, binaries and lock files are dropped before they ever reach the parser. */

const MAX_BYTES = 9 * 1024 * 1024;
const MAX_FILES = 1200;

export type RepoFile = { path: string; text: string };

export type RepoInput = { owner: string; repo: string };

export function parseRepo(input: string): RepoInput | null {
  const text = input.trim().replace(/\.git$/, "");
  const url = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s?#]+)/i.exec(text);
  if (url) return { owner: url[1], repo: url[2] };
  const short = /^([\w.-]+)\/([\w.-]+)$/.exec(text);
  if (short && !short[1].includes(".")) return { owner: short[1], repo: short[2] };
  return null;
}

const SKIP_DIRS = /(^|\/)(node_modules|\.git|dist|build|out|coverage|vendor|\.next|target|__pycache__|\.venv|venv|assets|public|static|docs\/img)\//i;
const SKIP_FILES = /\.(png|jpe?g|gif|webp|avif|ico|svg|bmp|pdf|zip|gz|tgz|bz2|xz|7z|woff2?|ttf|otf|eot|mp[34]|wav|ogg|mov|webm|so|dll|dylib|exe|bin|wasm|jar|class|pyc|lock|map|min\.js|min\.css)$/i;
const SOURCE = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|rb|php|cs|swift|c|h|cc|cpp|hpp|scala|sh|lua|ex|exs)$/i;

function cstr(buffer: Uint8Array, start: number, length: number): string {
  let end = start;
  const limit = start + length;
  while (end < limit && buffer[end] !== 0) end += 1;
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer.subarray(start, end)).trim();
}

/** Every regular file in a (already decompressed) tar, as text. */
export function untar(buffer: Uint8Array): RepoFile[] {
  const files: RepoFile[] = [];
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let offset = 0;
  let longName = "";
  while (offset + 512 <= buffer.length && files.length < MAX_FILES) {
    const header = buffer.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;
    const name = cstr(header, 0, 100);
    const size = Number.parseInt(cstr(header, 124, 12), 8) || 0;
    const type = String.fromCharCode(header[156] || 48);
    const prefix = cstr(header, 345, 155);
    offset += 512;
    const body = buffer.subarray(offset, Math.min(offset + size, buffer.length));
    offset += Math.ceil(size / 512) * 512;

    if (type === "L") {
      longName = decoder.decode(body).replace(/\0+$/, "");
      continue;
    }
    if (type === "x" || type === "g") continue; // pax headers: sizes are already exact
    if (type !== "0" && type !== "\0" && type !== "") continue;

    const full = (longName || (prefix ? `${prefix}/${name}` : name)).replace(/^\.\//, "");
    longName = "";
    if (!full || full.endsWith("/")) continue;
    if (SKIP_DIRS.test(`/${full}`)) continue;
    if (SKIP_FILES.test(full)) continue;
    if (!SOURCE.test(full) && !/(^|\/)(package\.json|pyproject\.toml|Cargo\.toml|go\.mod|requirements\.txt)$/i.test(full)) continue;
    if (body.length > 400 * 1024) continue; // a single enormous file teaches nothing
    files.push({ path: full.split("/").slice(1).join("/") || full, text: decoder.decode(body) });
  }
  return files;
}

/** Big repositories: jsDelivr lists the tree and serves single files, keyless, so
    we can read the source of a project whose tarball we would never load whole. */
async function fetchRepoSmall(input: RepoInput, wanted: string): Promise<RepoFile[]> {
  /* jsDelivr names branches, not "HEAD": try the two defaults */
  const branch = await (async () => {
    if (wanted !== "HEAD") return wanted;
    for (const name of ["main", "master"]) {
      const probe = await fetch(`https://data.jsdelivr.com/v1/packages/gh/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}@${name}?structure=flat`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      }).catch(() => null);
      if (probe?.ok) return name;
    }
    return wanted;
  })();
  const listing = await fetch(`https://data.jsdelivr.com/v1/packages/gh/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}@${branch}?structure=flat`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!listing.ok) throw new Error(`jsDelivr listed nothing (${listing.status})`);
  /* (branch is resolved above; the file fetches below use the same name) */
  const data = (await listing.json()) as { files?: { name?: string }[] };
  const paths = (data.files ?? [])
    .map((file) => (file.name ?? "").replace(/^\//, ""))
    .filter((path) => path && !SKIP_DIRS.test(`/${path}`) && !SKIP_FILES.test(path))
    .filter((path) => SOURCE.test(path) || /package\.json$|pyproject\.toml$|Cargo\.toml$|go\.mod$/.test(path));

  /* the shallowest files first — they carry the shape of the project — then the
     rest, so a 900-file repository still produces a readable map */
  const chosen = paths.sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b)).slice(0, 110);
  const files: RepoFile[] = [];
  for (let index = 0; index < chosen.length; index += 6) {
    const batch = chosen.slice(index, index + 6);
    const fetched = await Promise.all(
      batch.map(async (path) => {
        try {
          const response = await fetch(`https://cdn.jsdelivr.net/gh/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}@${branch}/${path}`, {
            headers: { accept: "text/plain" },
            signal: AbortSignal.timeout(10_000),
            cache: "no-store",
          });
          if (!response.ok) return null;
          const text = await response.text();
          return text.length > 20 && text.length < 400 * 1024 ? { path, text } : null;
        } catch {
          return null;
        }
      }),
    );
    for (const file of fetched) if (file) files.push(file);
  }
  return files;
}

/** Fetch and unpack a public repository. Tries the default branch names in turn. */
export async function fetchRepo(input: RepoInput): Promise<{ files: RepoFile[]; branch: string }> {
  const branches = ["HEAD", "main", "master"];
  let lastError = "";
  for (const branch of branches) {
    const url = `https://codeload.github.com/${encodeURIComponent(input.owner)}/${encodeURIComponent(input.repo)}/tar.gz/${branch}`;
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { "user-agent": "ZinStudioBot/1.0 (+https://luxora-studio-blush.vercel.app)", accept: "application/x-gzip" },
        signal: AbortSignal.timeout(25_000),
        cache: "no-store",
      });
    } catch (error) {
      lastError = error instanceof Error ? error.message : "the archive did not download";
      continue;
    }
    if (response.status === 404) {
      lastError = `${input.owner}/${input.repo} is not a public repository`;
      continue;
    }
    if (!response.ok) {
      lastError = `GitHub answered ${response.status}`;
      continue;
    }
    const compressed = new Uint8Array(await response.arrayBuffer());
    if (compressed.length > MAX_BYTES) {
      /* too much for one gulp: read its source file by file instead */
      const sparse = await fetchRepoSmall(input, branch).catch(() => [] as RepoFile[]);
      if (sparse.length) return { files: sparse, branch };
      throw new Error(`that repository is ${(compressed.length / 1e6).toFixed(0)} MB packed — too big to read here (limit ${(MAX_BYTES / 1e6).toFixed(0)} MB)`);
    }
    const raw = (() => {
      try {
        return gunzipSync(compressed, { maxOutputLength: 80 * 1024 * 1024 });
      } catch {
        return null;
      }
    })();
    if (!raw) throw new Error("the archive could not be opened");
    const files = untar(new Uint8Array(raw)).filter((file) => file.text && file.text.length > 10);
    if (files.length) return { files, branch };
    lastError = "the archive had no source files in it";
  }
  throw new Error(lastError || "that repository could not be read");
}
