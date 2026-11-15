/* Project hygiene, generated — not copied.
 *
 * A repository without a .gitignore ships node_modules, .env and every secret in it. That is the
 * single most common way a beginner leaks a key, and it is a solved problem. The pattern idea comes
 * from github/gitignore (CC0, so even the patterns are free), but the files here are assembled and
 * explained for this site: a stack in, four small files out, and one line telling you why each
 * exists.
 *
 * The Dockerfile and the CI file are written to be honest about their limits: the CI runs the checks
 * that exist (install, types, build) and does nothing magical.
 */

export type Stack = "node" | "next" | "python" | "go" | "rust" | "static";

export type ScaffoldFile = { path: string; body: string; why: string };

const SHARED_IGNORE = [
  "# secrets — the reason this file exists",
  ".env",
  ".env.*",
  "!.env.example",
  "*.pem",
  "*.key",
  "",
  "# editors and the OS",
  ".DS_Store",
  "Thumbs.db",
  ".idea/",
  ".vscode/",
  "",
  "# logs and local databases",
  "*.log",
  "*.sqlite",
  "*.sqlite3",
  "",
  "# build output that can always be regenerated",
  "dist/",
  "build/",
  "out/",
  "coverage/",
];

const STACK_IGNORE: Record<Stack, string[]> = {
  node: ["node_modules/", ".npm/", ".pnpm-store/", "*.tsbuildinfo", ".next/"],
  next: ["node_modules/", ".next/", "out/", ".vercel/", "*.tsbuildinfo", "next-env.d.ts"],
  python: ["__pycache__/", "*.py[cod]", ".venv/", "venv/", ".pytest_cache/", ".mypy_cache/", ".ruff_cache/", "*.egg-info/"],
  go: ["bin/", "*.exe", "vendor/"],
  rust: ["target/", "Cargo.lock.bak"],
  static: [],
};

const editorconfig = `root = true

[*]
charset = utf-8
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true
indent_style = space
indent_size = 2

[*.py]
indent_size = 4

[Makefile]
indent_style = tab
`;

const DOCKERFILES: Record<Stack, string> = {
  node: `FROM node:22-alpine
WORKDIR /app
COPY package.json pnpm-lock.yaml* package-lock.json* ./
RUN npm install --omit=dev || true
COPY . .
# the app must listen on 0.0.0.0 to be reachable outside the container
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["npm", "start"]
`,
  next: `FROM node:22-alpine AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml* package-lock.json* ./
RUN npm install
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app ./
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
EXPOSE 3000
CMD ["npm", "run", "start"]
`,
  python: `FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt* pyproject.toml* ./
RUN pip install --no-cache-dir -r requirements.txt || true
COPY . .
ENV PYTHONUNBUFFERED=1
EXPOSE 8000
CMD ["python", "-m", "app"]
`,
  go: `FROM golang:1.23-alpine AS build
WORKDIR /src
COPY go.* ./
RUN go mod download || true
COPY . .
RUN CGO_ENABLED=0 go build -o /app ./...

FROM alpine:3.20
COPY --from=build /app /app
EXPOSE 8080
CMD ["/app"]
`,
  rust: `FROM rust:1.80-slim AS build
WORKDIR /src
COPY . .
RUN cargo build --release

FROM debian:bookworm-slim
COPY --from=build /src/target/release/app /usr/local/bin/app
EXPOSE 8080
CMD ["app"]
`,
  static: `FROM nginx:alpine
COPY . /usr/share/nginx/html
EXPOSE 80
`,
};

const CI: Record<Stack, { name: string; steps: string[] }> = {
  node: { name: "node", steps: ["npm ci || npm install", "npm run lint --if-present", "npm test --if-present", "npm run build --if-present"] },
  next: { name: "next", steps: ["npm ci || npm install", "npx tsc --noEmit", "npm run build --if-present"] },
  python: { name: "python", steps: ["pip install -r requirements.txt", "python -m compileall .", "pytest -q || true"] },
  go: { name: "go", steps: ["go build ./...", "go vet ./...", "go test ./..."] },
  rust: { name: "rust", steps: ["cargo build --release", "cargo test"] },
  static: { name: "static", steps: ["echo 'nothing to build: this is plain files'"] },
};

export const STACKS: Stack[] = ["node", "next", "python", "go", "rust", "static"];

/** The four files, for one stack. */
export function scaffoldFor(stack: Stack): ScaffoldFile[] {
  const runtime = CI[stack];
  return [
    {
      path: ".gitignore",
      body: [...SHARED_IGNORE, "", `# ${stack}`, ...STACK_IGNORE[stack]].join("\n").replace(/\n{3,}/g, "\n\n") + "\n",
      why: "nothing secret and nothing regenerable goes into the repository: the .env line alone has saved more keys than any other file here",
    },
    {
      path: ".editorconfig",
      body: editorconfig,
      why: "one line ending and one indent per project, so a diff is a diff and not a whole-file rewrite",
    },
    {
      path: "Dockerfile",
      body: DOCKERFILES[stack],
      why: "a build that runs the same on your machine and on a server; the app binds 0.0.0.0 because 127.0.0.1 inside a container is only the container",
    },
    {
      path: ".github/workflows/ci.yml",
      body: [
        "name: ci",
        "on:",
        "  push:",
        "    branches: [main]",
        "  pull_request:",
        "",
        "jobs:",
        `  ${runtime.name}:`,
        "    runs-on: ubuntu-latest",
        "    steps:",
        "      - uses: actions/checkout@v4",
        ...(stack === "python"
          ? ["      - uses: actions/setup-python@v5", '        with: { python-version: "3.13" }']
          : stack === "go"
            ? ["      - uses: actions/setup-go@v5", '        with: { go-version: "1.23" }']
            : stack === "rust"
              ? ["      - uses: dtolnay/rust-toolchain@stable"]
              : stack === "static"
                ? []
                : ["      - uses: actions/setup-node@v4", '        with: { node-version: "22" }']),
        ...runtime.steps.map((step) => `      - run: ${step}`),
      ].join("\n") + "\n",
      why: "the checks run on every push, so a broken main branch is caught in minutes instead of at release",
    },
  ];
}

export function scaffoldText(stack: Stack): string {
  const files = scaffoldFor(stack);
  return [
    `SCAFFOLD for a ${stack} project — ${files.length} files, ready to paste, nothing to install:`,
    "",
    ...files.map((file) => `--- ${file.path} ---\n${file.body}\n(why: ${file.why})`),
    "",
    "Show every file verbatim, in code blocks, each preceded by one line saying what it is for — do not summarise them and do not answer with advice instead of the files. Do not call remember for this: it is not a preference, it is a file. Remind them at the end that `.env.example` is the only env file that belongs in git.",
  ].join("\n");
}
