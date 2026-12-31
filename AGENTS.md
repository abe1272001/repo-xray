# AGENTS.md

Project rules and engineering guardrails for `repo-xray`.

## Architecture & Boundaries

- **Single-POST AG-UI 1.0**: All live and replay runs flow through standard `@ag-ui/core` events (`RUN_STARTED`, `STEP_*`, `TOOL_CALL_*`, `STATE_SNAPSHOT`, `STATE_DELTA`, `CUSTOM`, `RUN_FINISHED`, `RUN_ERROR`). Keep frontend rendering driven by headless `@copilotkit/react-core/v2` state and `AgentSubscriber` — do not replace the two-pane workspace with a chatbox UI.
- **Read-Only GitHub Access**: Tools under `src/lib/github/` must remain strictly read-only (`getRepoTree`, `readFile`, `listWorkflows`, `getRecentCommits`). Never add write permissions or execute untrusted repository code.
- **Zero Hallucinated Path Gate**: No `AuditCard` may be emitted to client state without passing `verifyAuditCardDraft` in `src/lib/agent/path-verifier.ts`. GitHub permalinks must always be generated server-side from the pinned `commitSha`.
- **Hard Server Budget Ceilings**: Budget presets (`quick: 8`, `standard: 12`, `deep: 20`) are clamped server-side (`MAX_FILES_HARD_CEILING = 20`, `MAX_CHARS_PER_FILE = 16_000`, `MAX_STEPS_HARD_CEILING = 20`). Reaching a ceiling must terminate cleanly as `budget_exhausted`, never `completed`.
- **BYOK Secret Isolation**: User API keys travel only via request HTTP headers (`X-BYOK-Key`). Never store, log, or serialize keys into `agent.state`, AG-UI events, error messages, or replay fixtures.
- **Untrusted Repo Content**: Wrap all content returned by `readFile` in explicit untrusted-data framing before passing it to the LLM.

## Verification Before Done

Run all four checks before committing or opening a PR:

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

## Conventions

- Runtime validation uses Zod (`safeParse`) at every API boundary.
- Use Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
