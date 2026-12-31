# Repo X-Ray — Architecture & Event Contract

## Overview

Repo X-Ray is a single-POST, non-chatbox GitHub repository inspection agent built on Next.js App Router, TypeScript, `@ag-ui/core`, `@ag-ui/client`, CopilotKit v2 (headless), and Vercel AI SDK.

- **Left Pane**: Repo URL input, Budget preset selector (`Quick 8` / `Standard 12` / `Deep 20`), Preset Replay picker, and 4 structured audit cards (`architecture`, `dependencies`, `docs_config`, `testing_ci`) with pinned-SHA GitHub file links.
- **Right Pane (X-Ray Trace)**: Live `AgentSubscriber` timeline of steps, tool calls (`start` → `end` → `result`), verifier rejections, and budget progress bars.

## Verified Stack

- `next@16.5.3`, `react@19.3.1`, `typescript@5.9`
- `@ag-ui/core@1.0.9`, `@ag-ui/client@1.0.9`
- `@copilotkit/react-core@1.93.2` (`/v2`, `/v2/headless`, `/v2/context`), `@copilotkit/runtime@1.93.2` (`/v2`)
- `ai@7.1.23` (`@ai-sdk/anthropic`, `@ai-sdk/openai`, `@ai-sdk/google`), `zod@4.6.7`, `vitest@5.1.2`

## Run State Machine (Single-POST V1)

```text
idle
  -> scanning          (deterministic GitHub metadata + tree + README/manifest; 0 LLM tokens)
  -> inspecting        (bounded tool-calling loop + parallel readFile + mechanical Path Verifier)
  -> completed         (all 4 cards verified)
   | budget_exhausted  (hard ceiling reached; 1 synthesis-only turn preserves verified evidence + gaps)
   | cancelled         (user Stop -> stopAgent + POST /api/runs/[runId]/cancel)
   | error             (event-level RUN_ERROR after HTTP 200)
```

## AG-UI 1.0 Event Mapping

| Domain Event | AG-UI `EventType` | Purpose |
|---|---|---|
| Run start | `RUN_STARTED` | Start X-Ray run timer and bind active `runId` |
| Phase boundary | `STEP_STARTED` / `STEP_FINISHED` | Mark `scan`, `inspect`, and `synthesize` phases |
| Tool call start | `TOOL_CALL_START` + `TOOL_CALL_ARGS` | Open pending tool row in X-Ray (`streaming_args`) |
| Tool args complete | `TOOL_CALL_END` | Transition tool row to `executing` (not completion) |
| Tool result | `TOOL_CALL_RESULT` | Record summary, latency, truncation, or structured error |
| Baseline / final sync | `STATE_SNAPSHOT` | Sync initial `InspectorState` after `scan` and at run end |
| Card & budget updates | `STATE_DELTA` | RFC 6902 JSON Patch on `/cards/<dimension>` (post-verifier only) and `/budget` |
| Telemetry & verifier | `CUSTOM` | `xray.step_metrics` and `xray.verifier_reject` payloads |
| Run end | `RUN_FINISHED` | Finalize stream; terminal state lives in `state.phase` & `state.terminationReason` |
| Stream error | `RUN_ERROR` | Report rate limits, invalid BYOK keys, aborts, or upstream errors |

## Budget Presets & Hard Ceilings

| Preset | Max Files | Max Steps | Max Total Chars | Per-File Cap |
|---|---:|---:|---:|---:|
| `quick` | 8 | 10 | 80,000 | 16,000 |
| `standard` (default) | 12 | 14 | 120,000 | 16,000 |
| `deep` | 20 | 20 | 180,000 | 16,000 |

- Multiple `readFile` tool calls emitted in the same turn execute concurrently via `Promise.all` (still strictly enforcing `maxFiles` and `maxCharsTotal` in order).
- `getRepoTree` indexes the entire repository tree once per run and does not count against `maxFiles`.

## Harness & Mechanical Path Verifier

1. **Read-Only Tools**: `getRepoTree`, `readFile`, `listWorkflows`, `getRecentCommits`. Binary files and lockfiles are rejected with structured recoverable error codes.
2. **Mechanical Path Verifier (`src/lib/agent/path-verifier.ts`)**:
   - Every `EvidenceRef.path` in an `AuditCard` draft must exist in the pinned-SHA `AuthoritativePathSet`.
   - `githubUrl` is generated deterministically on the server from `owner`, `name`, `commitSha`, and `path`.
   - Invalid paths reject the card, emit `CUSTOM("xray.verifier_reject")`, and return a structured work order to the model for self-correction.
3. **Stall Detection**: Two consecutive turns with zero new verified evidence or identical verifier defects terminate cleanly as `stalled`.

## Security & Operational Boundaries

- **BYOK Isolation**: Keys travel only in request headers (`X-BYOK-Provider`, `X-BYOK-Key`, optional `X-BYOK-Model`) and are never serialized into `agent.state`, AG-UI events, logs, or error strings.
- **GitHub Rate Limit**: Optional server `GITHUB_READONLY_TOKEN` (fine-grained public-read PAT) raises unauthenticated 60 req/hr to 5,000 req/hr; SHA-keyed responses are immutable and cacheable.
- **Cancel Seam**: Frontend triggers `copilotkit.stopAgent({ agent })` plus `POST /api/runs/[runId]/cancel`, backed by a pluggable `CancelStore` interface (`InMemoryCancelStore` in V1; Redis seam in V2).
