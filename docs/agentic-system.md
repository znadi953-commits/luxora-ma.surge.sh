# Agentic system console

`/system` is the common, public control plane for the agentic architecture already present in this
repository. It does not introduce another orchestration framework and it does not relabel the existing
keyword, deterministic or model-backed paths.

## What this phase connects

- `src/agentic-system/catalog.ts` builds the capability cards from the live tool registries. Every card
  names its source files, the checks that cover it, the user-facing entry and what it cannot do.
- `src/agentic-system/checks.ts` executes deterministic probes. The graph probe uses
  `FixtureRetrieval` and `InMemoryCheckpointStore`; it neither calls a model nor writes account data.
- `src/app/api/system/check/route.ts` exposes the resulting report at `GET /api/system/check`, with
  `Cache-Control: no-store`, request throttling and an identified `sys_…` run ID.
- `src/agentic-system-ui/system-client.tsx` renders French, English and Arabic, re-runs the real endpoint,
  shows each check's evidence and links to the relevant workflow.
- `src/file-agent/discovery.ts` is shared by the main agent (`conversion_routes`) and read-only MCP
  (`zin_conversion_routes`). It discovers routes from the same converter matrix as `/convert`.
- `src/ceo/` organises 42 verified tools into one CEO and five departments over the existing graph.
  Its worker prompt and executor both enforce the department scope; `/ceo` restores the owned run and
  computes call counters from its trace. See `docs/ceo.md`.

The page is public through `src/proxy.ts`. Private observability, prompts, files and account runs stay
behind their existing authentication. The public report contains only synthetic-fixture evidence and
computed registry counts.

## What the checks actually prove

| Check | Executed assertion |
| --- | --- |
| Registry | Duplicate-free closed registry, unknown-tool refusal, positive DOC→DOCX discovery and reverse-route refusal |
| Conversions | Unique matrix routes, real engine names, unsupported legacy output and unknown input refusal |
| MCP | Read-only discovery resolves the same matrix and refuses a modern-to-legacy pretence |
| Graph | A real `runGraph()` execution parks at HITL, resumes, reaches `done`, writes a terminal checkpoint and appends the resumed run |
| CEO | Closed routing controls, 42 unique registry bindings, a real MAKE conversion discovery and an out-of-scope call refused before execution |
| RAG | A labelled conversion fixture wins after keyword, vector, RRF and rerank stages |
| Evaluation | Known-bad answers are rejected and known-good answers accepted by the real golden-set report |
| Improvement | The fixed rubric, required-element gate, promotion and rollback self-tests pass |
| Gateway | A prompt-injection fixture is labelled, a fabricated secret fixture is redacted and benign text is unchanged |

A green report is a statement about this code path and this execution. It is **not** a provider-health,
vector-database, tracing-vendor, production-SLO or account-metric claim.

## Run the gates locally

Start the existing Next development server, then run:

```sh
npm run audit:agentic-system
npm run audit:agentic-system:browser
```

The HTTP gate calls the real URLs, including MCP positive and negative calls, the RAG route, localized
pages and the protected telemetry redirect. The browser gate starts with no cookies, waits for all
checks to execute, re-runs the API, switches FR→EN→AR, checks RTL and mobile overflow, and fails on
browser, console or same-origin HTTP errors.

For an authorised production smoke test:

```sh
BASE_URL=https://example.invalid SMOKE=1 npm run audit:agentic-system
```

Use the real deployment URL in place of the placeholder. A smoke run does not claim that the native
Office/canvas packaging, provider integrations or private telemetry were tested.

## Boundaries and next phases

- No LangGraph, CrewAI, Langfuse, hosted vector store or OpenTelemetry collector is connected by this
  phase. The repository graph, retrieval and telemetry implementations remain canonical.
- Chat and MCP can discover and link a conversion. They do not claim that a conversion ran; actual file
  conversion still executes through `/api/file-agent/convert`.
- The console does not expose private traces, token usage or prompts. Those remain in their respective
  authenticated workflows.
- Local success is not deployment success. Native Office, canvas and Sharp packaging must be checked on
  an authorised deployment before making production claims.
- Later phases should reuse this control plane to connect the remaining user journeys and evidence,
  rather than creating a second agent registry or a second orchestration runtime.
