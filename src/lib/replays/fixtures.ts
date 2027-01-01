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
    commitSha: "a84c91f",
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
          "Pinned SHA a84c91f · 142 paths indexed",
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
        event: toolResult("abe-tc-2", "2,180 chars", 215, "done"),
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
        event: toolResult("abe-tc-3", "1,420 chars · Astro 5 + Tailwind", 190, "done"),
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
              commitSha: "a84c91f1234",
              htmlUrl: "https://github.com/abe1272001/abe.dev",
              description: "Personal engineering blog & portfolio",
              primaryLanguage: "Astro",
              totalTreeEntries: 142,
            },
            cards: {},
            budget: {
              preset: "standard",
              filesRead: 2,
              maxFiles: 12,
              charsRead: 3600,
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
          delta: JSON.stringify({ path: "astro.config.mjs" }),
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
          delta: JSON.stringify({ path: "src/content/config.ts" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-5" }),
      },
      {
        delayMs: 240,
        event: toolResult("abe-tc-4", "980 chars · MDX + Sitemap + Shiki", 195, "done"),
      },
      {
        delayMs: 120,
        event: toolResult("abe-tc-5", "1,150 chars · Zod frontmatter schema", 205, "done"),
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
            estimatedCostUsd: 0.0137,
            model: "anthropic/claude-sonnet-5-6",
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
                charsRead: 5730,
                maxCharsTotal: 120000,
                maxCharsPerFile: 16000,
                stepsUsed: 1,
                maxSteps: 14,
                inputTokens: 4820,
                outputTokens: 410,
                estimatedCostUsd: 0.0137,
                verifierRejections: 0,
              },
            },
          ],
        }),
      },
      // Mechanical Path Verifier catches a hallucinated path
      {
        delayMs: 320,
        event: ev({
          type: EventType.CUSTOM,
          name: "xray.verifier_reject",
          value: {
            step: 2,
            dimension: "architecture",
            invalidPaths: ["src/content.config.ts"],
            action: "retry_with_work_order",
            workOrder:
              "Paths not found in pinned repo tree (src/content.config.ts). Cite exact paths returned by getRepoTree/readFile or remove the unsupported claim.",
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
                charsRead: 5730,
                maxCharsTotal: 120000,
                maxCharsPerFile: 16000,
                stepsUsed: 2,
                maxSteps: 14,
                inputTokens: 7940,
                outputTokens: 760,
                estimatedCostUsd: 0.0235,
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
                  "Static Astro 5 content site with Zod-typed MDX collections and minimal client JS.",
                findings: [
                  {
                    claim:
                      "Astro 5 configured with MDX, Sitemap, and Shiki syntax highlighting.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "astro.config.mjs",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/astro.config.mjs",
                      },
                    ],
                  },
                  {
                    claim:
                      "Content collections validated via Zod frontmatter schema (auto-repaired after verifier rejection).",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "src/content/config.ts",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/src/content/config.ts",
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
          delta: JSON.stringify({ path: "tsconfig.json" }),
        }),
      },
      {
        delayMs: 70,
        event: ev({ type: EventType.TOOL_CALL_END, toolCallId: "abe-tc-6" }),
      },
      {
        delayMs: 180,
        event: toolResult("abe-tc-6", "420 chars · strict Astro TS preset", 175, "done"),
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
                  "Lean pnpm + strict TypeScript setup without heavy frontend runtime bloat.",
                findings: [
                  {
                    claim:
                      "Single-package Astro + Tailwind toolchain managed via pnpm scripts.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "package.json",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/package.json",
                      },
                    ],
                  },
                  {
                    claim:
                      "Extends Astro strict TypeScript config for compile-time checks.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "tsconfig.json",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/tsconfig.json",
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
          delta: JSON.stringify({ path: ".kb.json" }),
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
          "680 chars · Project KB with doc-drift watches",
          185,
          "done"
        ),
      },
      {
        delayMs: 120,
        event: toolResult(
          "abe-tc-8",
          "1 workflow(s) found: .github/workflows/deploy.yml",
          220,
          "done"
        ),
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
            inputTokens: 13840,
            outputTokens: 1620,
            estimatedCostUsd: 0.0439,
            model: "anthropic/claude-sonnet-5-6",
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
                charsRead: 6830,
                maxCharsTotal: 120000,
                maxCharsPerFile: 16000,
                stepsUsed: 3,
                maxSteps: 14,
                inputTokens: 13840,
                outputTokens: 1620,
                estimatedCostUsd: 0.0439,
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
                severity: "healthy",
                headline:
                  "Clear human + agent documentation with automated code-drift tracking.",
                findings: [
                  {
                    claim: "README documents local dev, build, and deployment commands.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "README.md",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/README.md",
                      },
                    ],
                  },
                  {
                    claim:
                      "Project-local KB manifest tracks doc freshness against source paths.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: ".kb.json",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/.kb.json",
                      },
                    ],
                  },
                ],
                gaps: [],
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
                  "Automated deploy workflow exists, but no automated unit test suite is configured.",
                findings: [
                  {
                    claim: "GitHub Actions workflow builds and deploys the site.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: ".github/workflows/deploy.yml",
                        verifiedBy: "workflow",
                        githubUrl:
                          "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/.github/workflows/deploy.yml",
                      },
                    ],
                  },
                ],
                gaps: [
                  "No Vitest or Playwright test runner script detected in package.json.",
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
    commitSha: "9f31d0e",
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
          "Pinned SHA 9f31d0e · 12,480 paths indexed (LLM view capped at 2,000)",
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
          delta: JSON.stringify({ path: "README.md" }),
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
              commitSha: "9f31d0e5678",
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
                charsRead: 46120,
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
                          "https://github.com/vercel/next.js/blob/9f31d0e5678/pnpm-workspace.yaml",
                      },
                      {
                        path: "turbo.json",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/9f31d0e5678/turbo.json",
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
      // Hit 8/8 file ceiling and block file #9
      {
        delayMs: 220,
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
          delta: JSON.stringify({ path: "CONTRIBUTING.md" }),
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
                          "https://github.com/vercel/next.js/blob/9f31d0e5678/package.json",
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
                  "Comprehensive README and contributor guide present at repo root.",
                findings: [
                  {
                    claim:
                      "Onboarding and PR conventions documented in root markdown guides.",
                    confidence: "verified",
                    evidence: [
                      {
                        path: "README.md",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/9f31d0e5678/README.md",
                      },
                      {
                        path: "CONTRIBUTING.md",
                        verifiedBy: "readFile",
                        githubUrl:
                          "https://github.com/vercel/next.js/blob/9f31d0e5678/CONTRIBUTING.md",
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
                          "https://github.com/vercel/next.js/blob/9f31d0e5678/.github/workflows/build_and_test.yml",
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
