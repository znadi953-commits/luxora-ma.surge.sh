# Zin CEO — five departments over the real registry

`/ceo` organises 42 existing agent tools into one CEO and five departments. It does not install the
vendor add-ons shown in the reference carousel and it does not create another orchestration runtime.
The execution engine is the existing checkpointed graph in `src/graph/`.

## Computed organisation

| Department | Tools | Actual registry names |
| --- | ---: | --- |
| BUILD | 8 | `build_website`, `understand_repo`, `run_code`, `verify`, `make_tool`, `scaffold`, `data_api`, `security_audit` |
| DESIGN | 9 | `design_review`, `design_screen`, `generate_image`, `generate_video`, `make_film`, `stock_footage`, `reverse_site`, `library`, `geolocate_photo` |
| GROW | 8 | `web_search`, `read_url`, `find_businesses`, `business_contacts`, `seo_audit`, `find_papers`, `youtube`, `api_call` |
| MAKE | 8 | `instagram`, `speak`, `convert_script`, `conversion_routes`, `academic_writer`, `build_class`, `study_vault`, `compose_music` |
| RUN | 9 | `task_plan`, `remember`, `recall`, `recall_runs`, `rule`, `learn_skill`, `use_skill`, `propose`, `command_help` |

`src/ceo/catalog.ts` is the pure organisation. `src/ceo/registry.ts` resolves every name against
`src/agent/tools.ts`; a missing or duplicate assignment fails the server render and the system probe.
The displayed 01–42 sequence, department counts and per-run call counters are computed, not typed.

## Routing and execution

- **Automatic live routing:** `routeCeoDepartment()` calls the existing `routeChatComplete` chain and
  accepts only one of five closed IDs. It is labelled `llm` with the responding provider/model.
- **Dry or fallback routing:** deterministic keyword routing is labelled `mots-cles`, with the reason
  shown. It is never described as LLM understanding.
- **Manual routing:** a selected department bypasses the model decision and is labelled `manuel`.
- **Resume:** the department is read from the owned checkpoint and labelled `reprise`.
- **Execution:** `buildAgentGraph({ department })` gives the worker only that department's prompt
  subset. Before `tool.run`, the graph checks `departmentHasTool()` again. An out-of-scope name is
  returned as a failed call and is not executed.

The UI uses `POST /api/graph` with:

```json
{
  "kind": "ceo",
  "goal": "Convert DOC to DOCX",
  "department": "auto",
  "mode": "supervised",
  "dry": true
}
```

A supervised run parks at `approve`. Resume uses the returned thread and key:

```json
{
  "kind": "ceo",
  "resume": { "threadId": "…", "answer": "ship", "key": "approve:1" }
}
```

The device/account owner check is unchanged. `/ceo?thread=…` restores the checkpoint, trace, pending
approval and computed counters after a reload.

## What the counters mean

A tool row starts at zero. Each real graph `tool` event increments that row and its department for the
displayed run. Restoring a run recomputes the counters from `checkpoint.trace[].tools`. They are not
lifetime calls, global production metrics or numbers copied from the reference image.

A dry run calls no model and its final response is explicitly a fixture. Depending on the department,
a dry graph may still execute an available tool; the trace is authoritative. An explicit request such
as `DOC file to DOCX` runs the real closed `conversion_routes` discovery before the worker, even in dry
mode, and increments its computed counter. A vague `DOC and DOCX` mention does not. If a final model
answer contradicts a positive route returned by that tool, the graph replaces it with the raw registry
evidence. Discovery never means that a file was uploaded or converted. The deterministic system probe
itself uses no model or network.

## Limits

- The 42 tools are a subset of the existing 66-tool registry, not 42 new external integrations.
- Figma, GitHub CLI, Vercel, Perplexity, Apify, Metricool, Notion, Gmail, Slack, Zapier and Ollama are
  not claimed as connected by this feature.
- `conversion_routes` only discovers a real route and links to `/convert`; it does not receive or
  convert file bytes in chat.
- `security_audit` is a defensive HTTP audit, not a penetration test.
- A live model can still choose poorly. The prompt list and the executor guard limit what it may call;
  they do not claim generated-answer quality.
- Local validation is not deployment validation. This feature remains local until an authorised deploy.

## Gates

```sh
npm run audit:ceo
npm run audit:ceo:browser
npm run audit:agentic-system
npm run audit:agentic-system:browser
```

The CEO HTTP gate covers localized pages, all 42 rendered rows, invalid departments, dry keyword and
manual routing, HITL, wrong approval keys, cross-device isolation, resume and the system probe. The
browser gate starts without cookies and verifies the same journey through the actual UI, the real
`conversion_routes` counter before and after reload, Arabic RTL and mobile overflow.

`GET /api/system/check` also runs `ceoProbe()`: closed LLM-ID parsing with an injected fixture, dry and
manual routing controls, explicit-format parsing with a negative control, a real MAKE
`conversion_routes` execution naming `officeOxideModern`, a deliberately contradictory final answer
that must be pinned to the tool evidence, and a `web_search` attempt refused before execution.
