import { EventType, type BaseEvent } from "@ag-ui/core";
import type { PresetReplayFixture } from "@/lib/replays/types";

function ev(payload: Record<string, unknown>): BaseEvent {
  return payload as BaseEvent;
}

function toolResult(
  toolCallId: string,
  summary: string,
  latencyMs: number,
  status: "done" | "error"
): BaseEvent {
  return ev({
    type: EventType.TOOL_CALL_RESULT,
    messageId: `replay-msg-${toolCallId}`,
    toolCallId,
    role: "tool",
    content: JSON.stringify({ summary, latencyMs, status }),
  });
}

export const PRESET_REPLAYS: readonly PresetReplayFixture[] = [
  {
    id: "abe-dev",
    label: "abe1272001/abe.dev",
    badge: "Verifier Catch",
    repoUrl: "https://github.com/abe1272001/abe.dev",
    commitSha: "a56496d",
    budgetPreset: "standard",
    events: [
      {
        delayMs: 120,
        event: ev({
          type: EventType.RUN_STARTED,
          threadId: "replay-abe-dev",
          runId: "run-replay-abe-dev",
        }),
      },
      {
        delayMs: 150,
        event: ev({ type: EventType.STEP_STARTED, stepName: "scan" }),
      },
      {
        delayMs: 160,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-1",
          toolCallName: "getRepoTree",
        }),
      },
      {
        delayMs: 120,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-1",
          delta: JSON.stringify({ owner: "abe1272001", repo: "abe.dev" }),
        }),
      },
      {
        delayMs: 100,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-1" }),
      },
      {
        delayMs: 280,
        event: toolResult(
          "abe-tc-1",
          "Pinned SHA a56496d · 101 paths indexed",
          310,
          "done"
        ),
      },
      {
        delayMs: 140,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-2",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 80,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-2",
          delta: JSON.stringify({ path: "README.md" }),
        }),
      },
      {
        delayMs: 80,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-2" }),
      },
      {
        delayMs: 210,
        event: toolResult("abe-tc-2", "1,120 chars", 215, "done"),
      },
      {
        delayMs: 120,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-3",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 80,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-3",
          delta: JSON.stringify({ path: "package.json" }),
        }),
      },
      {
        delayMs: 80,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-3" }),
      },
      {
        delayMs: 200,
        event: toolResult(
          "abe-tc-3",
          "2,340 chars · Next.js 16 + React 19 + content-collections",
          190,
          "done"
        ),
      },
      {
        delayMs: 140,
        event: ev({
          type: EventType.STATE_SNAPSHOT,
          snapshot: {
            phase: "inspecting",
            runSeq: 0,
            repo: {
              owner: "abe1272001",
              name: "abe.dev",
              defaultBranch: "main",
              commitSha: "a56496d91077ea5f6e982bf9ba61ae2a4cc738db",
              htmlUrl: "https://github.com/abe1272001/abe.dev",
              description: "My Personal Website",
              primaryLanguage: "TypeScript",
              totalTreeEntries: 101,
            },
            cards: {},
            budget: {
              preset: "standard",
              filesRead: 2,
              maxFiles: 12,
              charsRead: 3460,
              maxCharsTotal: 120000,
              maxCharsPerFile: 16000,
              stepsUsed: 0,
              maxSteps: 14,
              inputTokens: 0,
              outputTokens: 0,
              estimatedCostUsd: 0,
              verifierRejections: 0,
            },
            terminationReason: null,
            errorMessage: null,
          },
        }),
      },
      {
        delayMs: 100,
        event: ev({ type: EventType.STEP_FINISHED, stepName: "scan" }),
      },
      {
        delayMs: 120,
        event: ev({ type: EventType.STEP_STARTED, stepName: "inspect" }),
      },
      // Concurrent readFile batch
      {
        delayMs: 200,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-4",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-4",
          delta: JSON.stringify({ path: "next.config.ts" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-4" }),
      },
      {
        delayMs: 80,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-5",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-5",
          delta: JSON.stringify({ path: "content-collections.ts" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-5" }),
      },
      {
        delayMs: 240,
        event: toolResult(
          "abe-tc-4",
          "380 chars · withContentCollections + typedRoutes",
          195,
          "done"
        ),
      },
      {
        delayMs: 120,
        event: toolResult(
          "abe-tc-5",
          "4,620 chars · Zod posts/authors + Shiki/KaTeX MDX",
          205,
          "done"
        ),
      },
      {
        delayMs: 140,
        event: ev({
          type: EventType.CUSTOM,
          name: "xray.step_metrics",
          value: {
            step: 1,
            phase: "inspect",
            durationMs: 840,
            inputTokens: 4820,
            outputTokens: 410,
            estimatedCostUsd: 0.0103,
            model: "google/gemini-4-hydrogen",
          },
        }),
      },
      {
        delayMs: 120,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            {
              op: "replace",
              path: "/budget",
              value: {
                preset: "standard",
                filesRead: 4,
                maxFiles: 12,
                charsRead: 8460,
                maxCharsTotal: 120000,
                maxCharsPerFile: 16000,
                stepsUsed: 1,
                maxSteps: 14,
                inputTokens: 4820,
                outputTokens: 410,
                estimatedCostUsd: 0.0103,
                verifierRejections: 0,
              },
            },
          ],
        }),
      },
      // Mechanical Path Verifier catches a hallucinated path (next.config.js instead of next.config.ts)
      {
        delayMs: 320,
        event: ev({
          type: EventType.CUSTOM,
          name: "xray.verifier_reject",
          value: {
            step: 2,
            dimension: "architecture",
            invalidPaths: ["next.config.js"],
            action: "retry_with_work_order",
            workOrder:
              "Paths not found in pinned repo tree (next.config.js). Cite exact paths returned by getRepoTree/readFile or remove the unsupported claim.",
          },
        }),
      },
      {
        delayMs: 160,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            {
              op: "replace",
              path: "/budget",
              value: {
                preset: "standard",
                filesRead: 4,
                maxFiles: 12,
                charsRead: 8460,
                maxCharsTotal: 120000,
                maxCharsPerFile: 16000,
                stepsUsed: 2,
                maxSteps: 14,
                inputTokens: 7940,
                outputTokens: 760,
                estimatedCostUsd: 0.0176,
                verifierRejections: 1,
              },
            },
          ],
        }),
      },
      // Self-repaired architecture card + dependencies card
      {
        delayMs: 360,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            {
              op: "add",
              path: "/cards/architecture",
              value: {
                dimension: "architecture",
                title: "Architecture & Entrypoints",
                status: "verified",
                severity: "healthy",
                headline:
                  "Next.js 16 App Router personal site backed by content-collections MDX and a Silk WebGL hero.",
                findings: [
                  {
                    claim:
                      "Next.js config wraps withContentCollections, enables reactStrictMode and typedRoutes (auto-repaired from next.config.js).",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "next.config.ts",
                        lineStart: 1,
                        lineEnd: 11,
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/next.config.ts#L1-L11",
                      },
                    ],
                  },
                  {
                    claim:
                      "MDX posts and authors collections are Zod-validated and compiled with Shiki, KaTeX, and Schema.org structured data.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "content-collections.ts",
                        lineStart: 1,
                        lineEnd: 149,
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/content-collections.ts#L1-L149",
                      },
                    ],
                  },
                ],
                gaps: [],
              },
            },
          ],
        }),
      },
      {
        delayMs: 240,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-6",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 80,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-6",
          delta: JSON.stringify({ path: "eslint.config.mjs" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-6" }),
      },
      {
        delayMs: 180,
        event: toolResult(
          "abe-tc-6",
          "1,480 chars · flat ESLint (sonarjs, security, tailwind)",
          175,
          "done"
        ),
      },
      {
        delayMs: 200,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            {
              op: "add",
              path: "/cards/dependencies",
              value: {
                dimension: "dependencies",
                title: "Dependencies & Tooling",
                status: "verified",
                severity: "healthy",
                headline:
                  "Modern Node 24 + pnpm stack (Next.js 16, React 19, Tailwind v4, TypeScript 6) with strict ESLint flat config.",
                findings: [
                  {
                    claim:
                      "Runtime pins Node 24.x and pnpm@12.31.0 with @content-collections/next replacing contentlayer2.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "package.json",
                        lineStart: 6,
                        lineEnd: 72,
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/package.json#L6-L72",
                      },
                    ],
                  },
                  {
                    claim:
                      "Flat ESLint layers core-web-vitals, sonarjs, security, and tailwindcss plugins; eslint-plugin-simple-import-sort in devDependencies appears unused.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "eslint.config.mjs",
                        lineStart: 1,
                        lineEnd: 55,
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/eslint.config.mjs#L1-L55",
                      },
                    ],
                  },
                ],
                gaps: [],
              },
            },
          ],
        }),
      },
      {
        delayMs: 220,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-7",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-7",
          delta: JSON.stringify({ path: "data/siteMetadata.ts" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-7" }),
      },
      {
        delayMs: 80,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "abe-tc-8",
          toolCallName: "listWorkflows",
        }),
      },
      {
        delayMs: 60,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "abe-tc-8",
          delta: "{}",
        }),
      },
      {
        delayMs: 60,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-8" }),
      },
      {
        delayMs: 200,
        event: toolResult(
          "abe-tc-7",
          "2,380 chars · zh-Hant metadata, GA & Giscus env refs",
          185,
          "done"
        ),
      },
      {
        delayMs: 120,
        event: toolResult("abe-tc-8", "0 workflow(s) found", 220, "done"),
      },
      {
        delayMs: 180,
        event: ev({
          type: EventType.CUSTOM,
          name: "xray.step_metrics",
          value: {
            step: 3,
            phase: "inspect",
            durationMs: 1090,
            inputTokens: 11582,
            outputTokens: 1268,
            estimatedCostUsd: 0.0269,
            model: "google/gemini-4-hydrogen",
          },
        }),
      },
      {
        delayMs: 200,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            {
              op: "replace",
              path: "/budget",
              value: {
                preset: "standard",
                filesRead: 6,
                maxFiles: 12,
                charsRead: 12320,
                maxCharsTotal: 120000,
                maxCharsPerFile: 16000,
                stepsUsed: 3,
                maxSteps: 14,
                inputTokens: 11582,
                outputTokens: 1268,
                estimatedCostUsd: 0.0269,
                verifierRejections: 1,
              },
            },
            {
              op: "add",
              path: "/cards/docs_config",
              value: {
                dimension: "docs_config",
                title: "Docs & Config",
                status: "verified",
                severity: "watch",
                headline:
                  "Project KB (.kb.json + docs/kb/) is well organized, but README still mentions Contentlayer and no .env.example exists.",
                findings: [
                  {
                    claim:
                      "README documents local setup clearly, though tech stack still lists Contentlayer instead of content-collections.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "README.md",
                        lineStart: 1,
                        lineEnd: 28,
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/README.md#L1-L28",
                      },
                      {
                        path: ".kb.json",
                        verifiedBy: "tree",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/.kb.json",
                      },
                    ],
                  },
                  {
                    claim:
                      "siteMetadata.ts references NEXT_GA_ID, NEXT_PUBLIC_GISCUS_*, and /static/images/logo.png without a root .env.example.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "data/siteMetadata.ts",
                        lineStart: 1,
                        lineEnd: 89,
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/data/siteMetadata.ts#L1-L89",
                      },
                    ],
                  },
                ],
                gaps: [
                  "No .env.example template exists for analytics and Giscus env variables.",
                ],
              },
            },
            {
              op: "add",
              path: "/cards/testing_ci",
              value: {
                dimension: "testing_ci",
                title: "Testing & CI",
                status: "verified",
                severity: "watch",
                headline:
                  "Local lint/format scripts exist, but no GitHub Actions CI or automated test suite is configured.",
                findings: [
                  {
                    claim:
                      "package.json provides build and lint scripts without a test runner or GitHub Actions workflow.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "package.json",
                        lineStart: 10,
                        lineEnd: 20,
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a56496d91077ea5f6e982bf9ba61ae2a4cc738db/package.json#L10-L20",
                      },
                    ],
                  },
                ],
                gaps: [
                  "No GitHub Actions CI workflows exist under .github/workflows/.",
                  "No Vitest or Playwright test suite configured in the repository.",
                ],
              },
            },
          ],
        }),
      },
      {
        delayMs: 120,
        event: ev({ type: EventType.STEP_FINISHED, stepName: "inspect" }),
      },
      {
        delayMs: 120,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            { op: "replace", path: "/phase", value: "completed" },
            { op: "replace", path: "/terminationReason", value: "completed" },
          ],
        }),
      },
      {
        delayMs: 100,
        event: ev({
          type: EventType.RUN_FINISHED,
          threadId: "replay-abe-dev",
          runId: "run-replay-abe-dev",
        }),
      },
    ],
  },
  {
    id: "nextjs-monorepo",
    label: "vercel/next.js",
    badge: "Budget Exhausted",
    repoUrl: "https://github.com/vercel/next.js",
    commitSha: "0b56f76",
    budgetPreset: "quick",
    events: [
      {
        delayMs: 120,
        event: ev({
          type: EventType.RUN_STARTED,
          threadId: "replay-nextjs",
          runId: "run-replay-nextjs",
        }),
      },
      {
        delayMs: 150,
        event: ev({ type: EventType.STEP_STARTED, stepName: "scan" }),
      },
      {
        delayMs: 150,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-1",
          toolCallName: "getRepoTree",
        }),
      },
      {
        delayMs: 80,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-1",
          delta: JSON.stringify({ owner: "vercel", repo: "next.js" }),
        }),
      },
      {
        delayMs: 80,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-1" }),
      },
      {
        delayMs: 320,
        event: toolResult(
          "nx-tc-1",
          "Pinned SHA 0b56f76 · 12,480 paths indexed (LLM view capped at 2,000)",
          410,
          "done"
        ),
      },
      {
        delayMs: 150,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-2",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-2",
          delta: JSON.stringify({ path: "readme.md" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-2" }),
      },
      {
        delayMs: 190,
        event: toolResult("nx-tc-2", "4,820 chars", 190, "done"),
      },
      {
        delayMs: 120,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-3",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-3",
          delta: JSON.stringify({ path: "package.json" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-3" }),
      },
      {
        delayMs: 210,
        event: toolResult(
          "nx-tc-3",
          "16,000 chars (TRUNCATED)",
          230,
          "done"
        ),
      },
      {
        delayMs: 140,
        event: ev({
          type: EventType.STATE_SNAPSHOT,
          snapshot: {
            phase: "inspecting",
            runSeq: 0,
            repo: {
              owner: "vercel",
              name: "next.js",
              defaultBranch: "canary",
              commitSha: "0b56f76373d1f59862b4a19c720fc37fe611a267",
              htmlUrl: "https://github.com/vercel/next.js",
              description: "The React Framework",
              primaryLanguage: "TypeScript",
              totalTreeEntries: 12480,
            },
            cards: {},
            budget: {
              preset: "quick",
              filesRead: 2,
              maxFiles: 8,
              charsRead: 20820,
              maxCharsTotal: 80000,
              maxCharsPerFile: 16000,
              stepsUsed: 0,
              maxSteps: 10,
              inputTokens: 0,
              outputTokens: 0,
              estimatedCostUsd: 0,
              verifierRejections: 0,
            },
            terminationReason: null,
            errorMessage: null,
          },
        }),
      },
      {
        delayMs: 100,
        event: ev({ type: EventType.STEP_FINISHED, stepName: "scan" }),
      },
      {
        delayMs: 120,
        event: ev({ type: EventType.STEP_STARTED, stepName: "inspect" }),
      },
      {
        delayMs: 180,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-4",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-4",
          delta: JSON.stringify({ path: "pnpm-workspace.yaml" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-4" }),
      },
      {
        delayMs: 180,
        event: toolResult("nx-tc-4", "640 chars · workspace globs", 180, "done"),
      },
      {
        delayMs: 160,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-5",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-5",
          delta: JSON.stringify({ path: "turbo.json" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-5" }),
      },
      {
        delayMs: 180,
        event: toolResult("nx-tc-5", "3,400 chars · Turborepo graph", 195, "done"),
      },
      {
        delayMs: 120,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-5b",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 60,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-5b",
          delta: JSON.stringify({ path: "Cargo.toml" }),
        }),
      },
      {
        delayMs: 60,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-5b" }),
      },
      {
        delayMs: 150,
        event: toolResult("nx-tc-5b", "6,820 chars · Rust/SWC workspace", 155, "done"),
      },
      {
        delayMs: 180,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            {
              op: "replace",
              path: "/budget",
              value: {
                preset: "quick",
                filesRead: 5,
                maxFiles: 8,
                charsRead: 31680,
                maxCharsTotal: 80000,
                maxCharsPerFile: 16000,
                stepsUsed: 2,
                maxSteps: 10,
                inputTokens: 16400,
                outputTokens: 1290,
                estimatedCostUsd: 0.0228,
                verifierRejections: 0,
              },
            },
            {
              op: "add",
              path: "/cards/architecture",
              value: {
                dimension: "architecture",
                title: "Architecture & Entrypoints",
                status: "verified",
                severity: "healthy",
                headline:
                  "Large pnpm + Turborepo monorepo combining TypeScript packages and Rust/SWC crates.",
                findings: [
                  {
                    claim:
                      "Workspace coordinates packages/*, crates/*, and test harnesses under Turborepo.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "pnpm-workspace.yaml",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/0b56f76373d1f59862b4a19c720fc37fe611a267/pnpm-workspace.yaml",
                      },
                      {
                        path: "turbo.json",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/0b56f76373d1f59862b4a19c720fc37fe611a267/turbo.json",
                      },
                      {
                        path: "Cargo.toml",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/0b56f76373d1f59862b4a19c720fc37fe611a267/Cargo.toml",
                      },
                    ],
                  },
                ],
                gaps: [
                  "Rust crates/ internals not sampled within Quick (8 files) budget.",
                ],
              },
            },
          ],
        }),
      },
      // Read files #6, #7, #8 to reach 8/8 ceiling honestly, then block file #9
      {
        delayMs: 140,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-6a",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 60,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-6a",
          delta: JSON.stringify({ path: "tsconfig.json" }),
        }),
      },
      {
        delayMs: 60,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-6a" }),
      },
      {
        delayMs: 150,
        event: toolResult("nx-tc-6a", "2,410 chars · File 6/8", 150, "done"),
      },
      {
        delayMs: 140,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-6b",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 60,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-6b",
          delta: JSON.stringify({ path: ".oxlintrc.jsonc" }),
        }),
      },
      {
        delayMs: 60,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-6b" }),
      },
      {
        delayMs: 150,
        event: toolResult("nx-tc-6b", "4,130 chars · File 7/8", 145, "done"),
      },
      {
        delayMs: 180,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-6",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-6",
          delta: JSON.stringify({ path: "contributing.md" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-6" }),
      },
      {
        delayMs: 190,
        event: toolResult("nx-tc-6", "11,200 chars · File 8/8 reached", 210, "done"),
      },
      {
        delayMs: 160,
        event: ev({
          type: EventType.TOOL_CALL_START,
          toolCallId: "nx-tc-7",
          toolCallName: "readFile",
        }),
      },
      {
        delayMs: 70,
        event: ev({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId: "nx-tc-7",
          delta: JSON.stringify({
            path: ".github/workflows/build_and_test.yml",
          }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "nx-tc-7" }),
      },
      {
        delayMs: 140,
        event: toolResult(
          "nx-tc-7",
          "BLOCKED: BUDGET_EXCEEDED (8/8)",
          2,
          "error"
        ),
      },
      {
        delayMs: 160,
        event: ev({ type: EventType.STEP_FINISHED, stepName: "inspect" }),
      },
      {
        delayMs: 140,
        event: ev({ type: EventType.STEP_STARTED, stepName: "synthesize" }),
      },
      {
        delayMs: 220,
        event: ev({
          type: EventType.CUSTOM,
          name: "xray.step_metrics",
          value: {
            step: 4,
            phase: "synthesize",
            durationMs: 920,
            inputTokens: 29800,
            outputTokens: 2410,
            estimatedCostUsd: 0.0419,
            model: "openai/gpt-6.1-terra",
          },
        }),
      },
      {
        delayMs: 220,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            {
              op: "replace",
              path: "/budget",
              value: {
                preset: "quick",
                filesRead: 8,
                maxFiles: 8,
                charsRead: 73420,
                maxCharsTotal: 80000,
                maxCharsPerFile: 16000,
                stepsUsed: 4,
                maxSteps: 10,
                inputTokens: 29800,
                outputTokens: 2410,
                estimatedCostUsd: 0.0419,
                verifierRejections: 0,
              },
            },
            {
              op: "add",
              path: "/cards/dependencies",
              value: {
                dimension: "dependencies",
                title: "Dependencies & Tooling",
                status: "verified",
                severity: "healthy",
                headline:
                  "pnpm workspace + Turborepo orchestration with Node & Rust build scripts.",
                findings: [
                  {
                    claim:
                      "Root and core package manifests coordinate lint, typecheck, and SWC builds.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "package.json",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/0b56f76373d1f59862b4a19c720fc37fe611a267/package.json",
                      },
                    ],
                  },
                ],
                gaps: ["Root package.json truncated at 16,000 chars."],
              },
            },
            {
              op: "add",
              path: "/cards/docs_config",
              value: {
                dimension: "docs_config",
                title: "Docs & Config",
                status: "partial",
                severity: "healthy",
                headline:
                  "Comprehensive readme and contributor guide present at repo root.",
                findings: [
                  {
                    claim:
                      "Onboarding and PR conventions documented in root markdown guides.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "readme.md",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/0b56f76373d1f59862b4a19c720fc37fe611a267/readme.md",
                      },
                      {
                        path: "contributing.md",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/0b56f76373d1f59862b4a19c720fc37fe611a267/contributing.md",
                      },
                    ],
                  },
                ],
                gaps: ["docs/ directory not sampled after hitting 8/8 file limit."],
              },
            },
            {
              op: "add",
              path: "/cards/testing_ci",
              value: {
                dimension: "testing_ci",
                title: "Testing & CI",
                status: "partial",
                severity: "watch",
                headline:
                  "GitHub workflow files detected in tree, but YAML read blocked by file ceiling.",
                findings: [
                  {
                    claim:
                      "Workflow definitions exist under .github/workflows/ (verified via tree index only).",
                    confidence: "inferred",
                    evidence: [
                      {
                        path: ".github/workflows/build_and_test.yml",
                        verifiedBy: "tree",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/0b56f76373d1f59862b4a19c720fc37fe611a267/.github/workflows/build_and_test.yml",
                      },
                    ],
                  },
                ],
                gaps: [
                  "Could not inspect workflow YAML contents after hitting 8/8 file ceiling.",
                ],
              },
            },
          ],
        }),
      },
      {
        delayMs: 120,
        event: ev({ type: EventType.STEP_FINISHED, stepName: "synthesize" }),
      },
      {
        delayMs: 120,
        event: ev({
          type: EventType.STATE_DELTA,
          delta: [
            { op: "replace", path: "/phase", value: "budget_exhausted" },
            {
              op: "replace",
              path: "/terminationReason",
              value: "budget_files_exhausted",
            },
          ],
        }),
      },
      {
        delayMs: 100,
        event: ev({
          type: EventType.RUN_FINISHED,
          threadId: "replay-nextjs",
          runId: "run-replay-nextjs",
        }),
      },
    ],
  },
];
