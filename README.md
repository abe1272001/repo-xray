# Repo X-Ray

Public GitHub repository health & onboarding agent built with **AG-UI 1.0**, **CopilotKit v2 (headless)**, **Vercel AI SDK**, and **Next.js App Router**.

Instead of a generic chatbox, Repo X-Ray streams structured audit cards alongside a live **X-Ray Execution Trace** that exposes every read-only tool call, budget meter, and mechanical path-verification check.

## Highlights

- **Single-POST AG-UI Streaming**: One click runs `scan` (deterministic GitHub API bootstrap, 0 LLM tokens) → `inspect` (bounded tool-calling loop) → `completed` / `budget_exhausted`.
- **X-Ray Execution Trace**: Real-time `AgentSubscriber` timeline of `STEP_*`, `TOOL_CALL_*`, `STATE_DELTA`, and custom telemetry/verifier events.
- **Zero Hallucinated Path Verifier**: Every cited file path is checked mechanically against the repository's pinned-SHA git tree before any card is emitted; invalid paths trigger a structured work-order retry.
- **Configurable Budget Guardrails**: `Quick (8)` / `Standard (12)` / `Deep (20)` file-read presets with a hard server ceiling of 20 files and graceful `budget_exhausted` synthesis.
- **Zero-Key Preset Replays + BYOK**: Interactive recorded AG-UI replays run through the exact same frontend reducer; live runs accept BYOK keys via HTTP headers only (never persisted or written into `agent.state`).

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full Single-POST state machine, AG-UI 1.0 event mapping, harness guardrails, and security boundaries.

## Local Development

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

## Verification Commands

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
