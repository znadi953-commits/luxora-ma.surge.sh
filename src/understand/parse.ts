import type { RepoFile } from "./fetch";

/* What a file says about itself: what it pulls in, and what it hands out.

   Language-aware but not language-complete — enough to draw the map a person
   needs when they open an unfamiliar repository: which files talk to which,
   where the entry points are, which packages the project leans on, and which
   files nobody imports. Regexes, because a real parser per language would be
   three dependencies and a megabyte of bundle for an answer that only has to be
   right about the shape of the code. */

export type Lang = "ts" | "py" | "go" | "rust" | "java" | "ruby" | "php" | "c" | "other";

export function langOf(path: string): Lang {
  if (/\.(ts|tsx|js|jsx|mjs|cjs)$/i.test(path)) return "ts";
  if (/\.py$/i.test(path)) return "py";
  if (/\.go$/i.test(path)) return "go";
  if (/\.rs$/i.test(path)) return "rust";
  if (/\.(java|kt|scala)$/i.test(path)) return "java";
  if (/\.rb$/i.test(path)) return "ruby";
  if (/\.php$/i.test(path)) return "php";
  if (/\.(c|h|cc|cpp|hpp|cs|swift)$/i.test(path)) return "c";
  return "other";
}

const JS_IMPORT = /(?:^|\n)\s*(?:import\s+(?:[^'"()]*?\s+from\s+)?|export\s+[^'"]*?\s+from\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;
const JS_DYNAMIC = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
/* `var router = require('./router')` — the CommonJS half of the world writes the call mid-line,
   so the line-anchored pattern above never sees it. */
const JS_REQUIRE_ANY = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const PY_IMPORT = /(?:^|\n)\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/g;
const GO_IMPORT = /import\s+(?:\(\s*([\s\S]*?)\)|"([^"]+)")/g;
const RS_USE = /(?:^|\n)\s*(?:pub\s+)?use\s+([\w:]+)/g;
const JAVA_IMPORT = /(?:^|\n)\s*import\s+([\w.]+);/g;
const RB_REQUIRE = /(?:^|\n)\s*require(?:_relative)?\s*['"]([^'"]+)['"]/g;
const PHP_USE = /(?:^|\n)\s*use\s+([\w\\]+)/g;

const SYMBOLS: Record<string, RegExp> = {
  ts: /(?:^|\n)\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g,
  py: /(?:^|\n)\s*(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/g,
  go: /(?:^|\n)\s*(?:func|type)\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/g,
  rust: /(?:^|\n)\s*pub\s+(?:async\s+)?(?:fn|struct|enum|trait|mod)\s+([A-Za-z_]\w*)/g,
  java: /(?:^|\n)\s*(?:public|protected)?\s*(?:abstract\s+|final\s+)?(?:class|interface|record|enum)\s+([A-Za-z_]\w*)/g,
  ruby: /(?:^|\n)\s*(?:class|module|def)\s+([A-Za-z_]\w*)/g,
  php: /(?:^|\n)\s*(?:abstract\s+|final\s+)?(?:class|interface|trait|function)\s+([A-Za-z_]\w*)/g,
  c: /(?:^|\n)\s*(?:class|struct|void|int|static\s+\w+)\s+([A-Za-z_]\w*)\s*[({]/g,
};

/** The file a relative import points at, or "" when it is a package. */
export function resolveImport(from: string, spec: string, files: Set<string>): string {
  const dir = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
  const join = (base: string, rest: string) => {
    const parts = `${base ? `${base}/` : ""}${rest}`.split("/");
    const out: string[] = [];
    for (const part of parts) {
      if (!part || part === ".") continue;
      if (part === "..") out.pop();
      else out.push(part);
    }
    return out.join("/");
  };
  const candidates: string[] = [];
  if (spec.startsWith("./") || spec.startsWith("../")) {
    const base = join(dir, spec);
    candidates.push(base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}/index.ts`, `${base}/index.tsx`, `${base}/index.js`, `${base}.py`, `${base}/__init__.py`, `${base}.rs`, `${base}.go`, `${base}.rb`);
  } else if (spec.startsWith("@/")) {
    for (const root of ["src", "", "app"]) for (const ext of [".ts", ".tsx", "/index.ts", ".js", "/index.tsx"])
      candidates.push(`${root ? `${root}/` : ""}${spec.slice(2)}${ext}`);
  } else if (spec === "." || spec.startsWith("./") || spec.startsWith("../")) {
    const base = join(dir, spec);
    for (const ext of [".py", "/__init__.py", ".ts", ".tsx", "/index.ts", ".js", ".rs", ".go"]) candidates.push(`${base}${ext}`);
    candidates.push(base);
  } else if (spec.startsWith("/")) {
    for (const ext of [".ts", ".tsx", "/index.ts"]) candidates.push(`${spec.slice(1)}${ext}`);
  }
  for (const candidate of candidates) if (files.has(candidate)) return candidate;
  return "";
}

export type ParsedFile = {
  path: string;
  lang: Lang;
  loc: number;
  symbols: string[];
  /** resolved repository paths this file imports */
  imports: string[];
  /** npm/pip/cargo packages it leans on */
  packages: string[];
};

/** `import geo` in a scripts folder means the sibling geo.py — not a PyPI package. */
function findPythonModule(from: string, spec: string, known: Set<string>): string {
  const parts = spec.split("/");
  const dir = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
  for (const base of [dir, "", "src", "scripts"]) {
    const candidate = [base, `${parts.join("/")}.py`].filter(Boolean).join("/");
    if (known.has(candidate)) return candidate;
    const pkg = [base, ...parts, "__init__.py"].filter(Boolean).join("/");
    if (known.has(pkg)) return pkg;
  }
  for (const path of known) if (path.endsWith(`/${parts.join("/")}.py`)) return path;
  return "";
}

function packageName(spec: string, lang: Lang): string {
  if (lang === "py") return spec.split(".")[0];
  if (lang === "go") {
    const parts = spec.split("/");
    return parts.length > 2 ? parts.slice(0, 3).join("/") : spec;
  }
  if (lang === "rust") return spec.split("::")[0];
  if (lang === "java") return spec.split(".").slice(0, 2).join(".");
  if (lang === "php") return spec.split("\\").slice(0, 2).join("\\");
  if (spec.startsWith("@")) return spec.split("/").slice(0, 2).join("/");
  return spec.split("/")[0];
}

/* node builtins, the python standard library and rust's prelude are not dependencies worth
   drawing: every repo uses them and none of them explains this repo. */
const NODE_STDLIB = /^(node:|fs|path|os|crypto|url|http|https|util|stream|events|child_process|zlib|timers|buffer|assert|net|tls|querystring|readline|worker_threads)$/;
const PY_STDLIB = /^(json|sys|os|re|math|pathlib|argparse|subprocess|typing|dataclasses|collections|itertools|functools|time|datetime|random|hashlib|base64|urllib|socket|struct|threading|concurrent|asyncio|io|csv|shutil|tempfile|glob|logging|unittest|__future__|string|copy|enum|abc|textwrap|traceback|warnings|contextlib|decimal|fractions|statistics|uuid|secrets|platform|signal|inspect|importlib|sqlite3|html|xml|zipfile|tarfile|gzip|pickle|difflib|pprint|shlex|stat|errno|weakref|types|operator|heapq|bisect|array|queue|multiprocessing|ssl|email|smtplib|webbrowser|unicodedata|locale|getpass|getopt|configparser|tomllib)$/;
const RUST_STD = /^(std|core|alloc|crate|super|self|proc_macro)$/;

export function isStdlib(name: string): boolean {
  return NODE_STDLIB.test(name) || PY_STDLIB.test(name) || RUST_STD.test(name);
}

export function parseFile(file: RepoFile, known: Set<string>): ParsedFile {
  const lang = langOf(file.path);
  const text = file.text;
  const raw: string[] = [];

  if (lang === "ts") {
    for (const regex of [JS_IMPORT, JS_DYNAMIC, JS_REQUIRE_ANY]) {
      regex.lastIndex = 0;
      for (const match of text.matchAll(regex)) if (match[1]) raw.push(match[1]);
    }
  } else if (lang === "py") {
    for (const match of text.matchAll(PY_IMPORT)) {
      const spec = (match[1] ?? match[2] ?? "").trim();
      if (!spec) continue;
      if (spec.startsWith(".")) {
        /* `from . import x` is one level up, `from ..models import y` two:
           leading dots - 1 hops, then the module path as folders */
        const dots = spec.length - spec.replace(/^\.+/, "").length;
        const rest = spec.replace(/^\.+/, "").replace(/\./g, "/");
        raw.push(`${"../".repeat(Math.max(0, dots - 1))}${rest || "."}`);
      } else {
        raw.push(`pkg:${spec}`);
        raw.push(spec.replace(/\./g, "/"));
      }
    }
  } else if (lang === "go") {
    for (const match of text.matchAll(GO_IMPORT)) {
      const block = match[1] ?? match[2] ?? "";
      for (const line of block.split("\n")) {
        const spec = /["`]([^"`]+)["`]/.exec(line)?.[1];
        if (spec) raw.push(`pkg:${spec}`);
      }
    }
  } else if (lang === "rust") {
    for (const match of text.matchAll(RS_USE)) {
      const spec = match[1];
      if (spec.startsWith("crate") || spec.startsWith("super") || spec.startsWith("self")) raw.push(spec.replace(/::/g, "/"));
      else raw.push(`pkg:${spec}`);
    }
  } else if (lang === "java") {
    for (const match of text.matchAll(JAVA_IMPORT)) raw.push(`pkg:${match[1]}`);
  } else if (lang === "ruby") {
    for (const match of text.matchAll(RB_REQUIRE)) raw.push(match[1].startsWith(".") ? match[1] : `pkg:${match[1]}`);
  } else if (lang === "php") {
    for (const match of text.matchAll(PHP_USE)) raw.push(`pkg:${match[1]}`);
  }

  const imports: string[] = [];
  const packages = new Set<string>();
  for (const spec of raw) {
    if (spec.startsWith("pkg:")) {
      const name = packageName(spec.slice(4), lang);
      /* node builtins and python stdlib are not dependencies worth drawing */
      if (!isStdlib(name)) packages.add(name);
      continue;
    }
    const resolved = resolveImport(file.path, spec, known) || (lang === "py" ? findPythonModule(file.path, spec, known) : "");
    if (resolved) {
      if (resolved !== file.path) imports.push(resolved);
      continue;
    }
    /* A spec that starts with a dot is relative and found nothing — a file that is not in the
       archive. Anything else is a published package: `import { NextResponse } from "next/server"`
       leans on next, and a diagram that does not say so stops at the door. (JS/TS `packages` used
       to stay empty because only the `pkg:` branch of this loop filled it.) */
    if (!/^\.|^\//.test(spec)) {
      const name = packageName(spec, lang);
      if (name && !isStdlib(name)) packages.add(name);
    }
  }

  const symbols: string[] = [];
  const symbolRegex = SYMBOLS[lang];
  if (symbolRegex) {
    symbolRegex.lastIndex = 0;
    for (const match of text.matchAll(symbolRegex)) {
      const name = match[1];
      if (name && name.length > 1 && name.length < 48 && !symbols.includes(name)) symbols.push(name);
      if (symbols.length >= 40) break;
    }
  }

  return {
    path: file.path,
    lang,
    loc: text.split("\n").length,
    symbols,
    imports: [...new Set(imports)],
    packages: [...packages],
  };
}
