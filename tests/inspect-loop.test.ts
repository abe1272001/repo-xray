import { describe, expect, it, vi } from "vitest";
import {
  createInitialBudget,
  type AuditCard,
  type RepoIdentity,
  type XRayVerifierRejectPayload,
} from "@/lib/contracts";
import { runInspectLoop } from "@/lib/agent/inspect-loop";
import type {
  InspectStepModel,
  InspectStepResponse,
} from "@/lib/agent/llm-provider";
import {
  frameUntrustedRepoFile,
  type GitHubReadOnlyClient,
  type RepoTreeResult,
} from "@/lib/github/client";

const sampleRepo: RepoIdentity = {
  owner: "abe1272001",
  name: "abe.dev",
  defaultBranch: "main",
  commitSha: "a84c91f1234",
  htmlUrl: "https://github.com/abe1272001/abe.dev",
  description: "Personal site",
  primaryLanguage: "Astro",
  totalTreeEntries: 6,
};

function makeTree(): RepoTreeResult {
  const paths = [
    "README.md",
    "package.json",
    "astro.config.mjs",
    "tsconfig.json",
    "src/content/config.ts",
    ".github/workflows/deploy.yml",
  ];
  return {
    commitSha: sampleRepo.commitSha,
    totalEntries: paths.length,
    truncatedByGitHub: false,
    authoritativePaths: new Set(paths),
    llmTreePreview: paths,
  };
}

function makeMockGitHubClient(
  files: Record<string, string> = {}
): GitHubReadOnlyClient {
  return {
    async getRepoMeta() {
      return { ok: true, data: sampleRepo };
    },
    async getRepoTree() {
      return { ok: true, data: makeTree() };
    },
    async readFile({ path, authoritativePaths }) {
      if (!authoritativePaths.has(path)) {
        return {
          ok: false,
          code: "PATH_NOT_IN_TREE",
          message: `Missing ${path}`,
          retryable: false,
        };
      }
      const rawContent = files[path] ?? `content of ${path}`;
      return {
        ok: true,
        data: {
          path,
          rawContent,
          framedContent: frameUntrustedRepoFile(path, rawContent, false),
          originalChars: rawContent.length,
          returnedChars: rawContent.length,
          truncated: false,
          fromCache: false,
        },
      };
    },
    async listWorkflows() {
      return {
        ok: true,
        data: [
          {
            name: "Deploy",
            path: ".github/workflows/deploy.yml",
            state: "active",
          },
        ],
      };
    },
    async getRecentCommits() {
      return {
        ok: true,
        data: [
          {
            sha: "a84c91f",
            date: "2027-01-01T00:00:00Z",
            author: "abe1272001",
            message: "feat: publish post",
          },
        ],
      };
    },
  };
}

function makeScriptedModel(
  steps: Array<
    (params: { allowReadTools: boolean; stepIdx: number }) => InspectStepResponse
  >
): InspectStepModel {
  let idx = 0;
  return {
    modelId: "mock/test-model",
    async invokeStep({ allowReadTools }) {
      const fn = steps[idx];
      const current = idx;
      idx += 1;
      if (!fn) {
        return {
          modelId: "mock/test-model",
          toolCalls: [],
          text: "",
          inputTokens: 100,
          outputTokens: 20,
          estimatedCostUsd: 0.0001,
        };
      }
      return fn({ allowReadTools, stepIdx: current });
    },
  };
}

describe("runInspectLoop", () => {
  it("runs concurrent readFile calls, catches hallucinated path via verifier, recovers, and completes all 4 cards", async () => {
    const rejects: XRayVerifierRejectPayload[] = [];
    const verifiedCards: AuditCard[] = [];

    const model = makeScriptedModel([
      // Step 1: batch 2 concurrent readFile calls + listWorkflows
      () => ({
        modelId: "mock/test-model",
        text: "",
        inputTokens: 1000,
        outputTokens: 150,
        estimatedCostUsd: 0.002,
        toolCalls: [
          { toolCallId: "tc-1", toolName: "readFile", input: { path: "astro.config.mjs" } },
          { toolCallId: "tc-2", toolName: "readFile", input: { path: "src/content/config.ts" } },
          { toolCallId: "tc-3", toolName: "listWorkflows", input: {} },
        ],
      }),
      // Step 2: submit architecture with hallucinated path src/content.config.ts -> must be rejected!
      () => ({
        modelId: "mock/test-model",
        text: "",
        inputTokens: 1200,
        outputTokens: 200,
        estimatedCostUsd: 0.0025,
        toolCalls: [
          {
            toolCallId: "tc-4",
            toolName: "submitAuditCard",
            input: {
              dimension: "architecture",
              title: "Architecture & Entrypoints",
              severity: "healthy",
              headline: "Astro 5 static site",
              findings: [
                {
                  claim: "Uses content schema",
                  evidence: [{ path: "src/content.config.ts" }],
                },
              ],
            },
          },
        ],
      }),
      // Step 3: model repairs hallucinated path and submits all 4 valid cards
      () => ({
        modelId: "mock/test-model",
        text: "",
        inputTokens: 1500,
        outputTokens: 350,
        estimatedCostUsd: 0.004,
        toolCalls: [
          {
            toolCallId: "tc-5",
            toolName: "submitAuditCard",
            input: {
              dimension: "architecture",
              title: "Architecture & Entrypoints",
              severity: "healthy",
              headline: "Astro 5 static site",
              findings: [
                {
                  claim: "Uses content schema",
                  evidence: [{ path: "src/content/config.ts" }],
                },
              ],
            },
          },
          {
            toolCallId: "tc-6",
            toolName: "submitAuditCard",
            input: {
              dimension: "dependencies",
              title: "Dependencies & Tooling",
              severity: "healthy",
              headline: "pnpm + Astro",
              findings: [
                { claim: "Scripts defined in package.json", evidence: [{ path: "package.json" }] },
              ],
            },
          },
          {
            toolCallId: "tc-7",
            toolName: "submitAuditCard",
            input: {
              dimension: "docs_config",
              title: "Docs & Config",
              severity: "healthy",
              headline: "Clear README",
              findings: [
                { claim: "README documents dev flow", evidence: [{ path: "README.md" }] },
              ],
            },
          },
          {
            toolCallId: "tc-8",
            toolName: "submitAuditCard",
            input: {
              dimension: "testing_ci",
              title: "Testing & CI",
              severity: "watch",
              headline: "Deploy CI only",
              findings: [
                {
                  claim: "Deploy workflow present",
                  evidence: [{ path: ".github/workflows/deploy.yml" }],
                },
              ],
              gaps: ["No unit tests configured"],
            },
          },
        ],
      }),
    ]);

    const initialBudget = { ...createInitialBudget("standard"), filesRead: 2 };
    const result = await runInspectLoop({
      repo: sampleRepo,
      tree: makeTree(),
      seedFiles: [],
      readFiles: new Set(["README.md", "package.json"]),
      initialBudget,
      githubClient: makeMockGitHubClient(),
      model,
      observer: {
        onToolCallStart: vi.fn(),
        onToolCallResult: vi.fn(),
        onStepMetrics: vi.fn(),
        onVerifierReject: (p) => rejects.push(p),
        onCardVerified: (c) => verifiedCards.push(c),
        onBudgetUpdate: vi.fn(),
        onEnterSynthesize: vi.fn(),
      },
    });

    expect(result.phase).toBe("completed");
    expect(result.terminationReason).toBe("completed");
    expect(result.budget.filesRead).toBe(4);
    expect(result.budget.verifierRejections).toBe(1);
    expect(rejects).toHaveLength(1);
    expect(rejects[0]?.invalidPaths).toEqual(["src/content.config.ts"]);
    expect(verifiedCards).toHaveLength(4);
    expect(result.cards.architecture?.findings[0]?.evidence[0]?.githubUrl).toBe(
      "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/src/content/config.ts"
    );
  });

  it("enforces maxFiles ceiling cleanly and runs 1 synthesis-only pass ending in budget_exhausted", async () => {
    let enteredSynthesize = false;
    let sawReadDisabledInSynth = false;

    const model = makeScriptedModel([
      // Step 1: requests 3 files when only 1 file slot remains (2/3 already used)
      () => ({
        modelId: "mock/test-model",
        text: "",
        inputTokens: 500,
        outputTokens: 100,
        estimatedCostUsd: 0.001,
        toolCalls: [
          { toolCallId: "b-1", toolName: "readFile", input: { path: "astro.config.mjs" } },
          { toolCallId: "b-2", toolName: "readFile", input: { path: "tsconfig.json" } },
          { toolCallId: "b-3", toolName: "readFile", input: { path: "src/content/config.ts" } },
        ],
      }),
      // Synthesis turn: allowReadTools must be false!
      ({ allowReadTools }) => {
        sawReadDisabledInSynth = !allowReadTools;
        return {
          modelId: "mock/test-model",
          text: "",
          inputTokens: 600,
          outputTokens: 180,
          estimatedCostUsd: 0.0015,
          toolCalls: [
            {
              toolCallId: "b-4",
              toolName: "submitAuditCard",
              input: {
                dimension: "architecture",
                title: "Architecture & Entrypoints",
                status: "partial",
                severity: "healthy",
                headline: "Partial architecture from Astro config",
                findings: [
                  { claim: "Astro config present", evidence: [{ path: "astro.config.mjs" }] },
                ],
                gaps: ["Stopped at file budget cap"],
              },
            },
          ],
        };
      },
    ]);

    const budget = { ...createInitialBudget("quick"), maxFiles: 3, filesRead: 2 };
    const result = await runInspectLoop({
      repo: sampleRepo,
      tree: makeTree(),
      seedFiles: [],
      readFiles: new Set(["README.md", "package.json"]),
      initialBudget: budget,
      githubClient: makeMockGitHubClient(),
      model,
      observer: {
        onToolCallStart: vi.fn(),
        onToolCallResult: vi.fn(),
        onStepMetrics: vi.fn(),
        onVerifierReject: vi.fn(),
        onCardVerified: vi.fn(),
        onBudgetUpdate: vi.fn(),
        onEnterSynthesize: () => {
          enteredSynthesize = true;
        },
      },
    });

    expect(enteredSynthesize).toBe(true);
    expect(sawReadDisabledInSynth).toBe(true);
    expect(result.phase).toBe("budget_exhausted");
    expect(result.terminationReason).toBe("budget_files_exhausted");
    expect(result.budget.filesRead).toBe(3);
    expect(result.cards.architecture?.status).toBe("partial");
  });

  it("halts early with stalled when the same verifier defect repeats twice consecutively", async () => {
    const repeatedBadCall = (): InspectStepResponse => ({
      modelId: "mock/test-model",
      text: "",
      inputTokens: 300,
      outputTokens: 80,
      estimatedCostUsd: 0.0005,
      toolCalls: [
        {
          toolCallId: `stall-${Math.random()}`,
          toolName: "submitAuditCard",
          input: {
            dimension: "architecture",
            title: "Architecture",
            severity: "healthy",
            headline: "Repeated bad path",
            findings: [{ claim: "Bad ref", evidence: [{ path: "src/fake.ts" }] }],
          },
        },
      ],
    });

    const model = makeScriptedModel([repeatedBadCall, repeatedBadCall, repeatedBadCall]);
    const result = await runInspectLoop({
      repo: sampleRepo,
      tree: makeTree(),
      seedFiles: [],
      readFiles: new Set(["README.md"]),
      initialBudget: { ...createInitialBudget("standard"), filesRead: 1 },
      githubClient: makeMockGitHubClient(),
      model,
    });

    expect(result.phase).toBe("budget_exhausted");
    expect(result.terminationReason).toBe("stalled");
    expect(result.budget.stepsUsed).toBe(2);
    expect(result.budget.verifierRejections).toBe(2);
  });

  it("preserves provider responseMessages (e.g. Gemini thoughtSignature) across turns", async () => {
    const seenMessagesByStep: unknown[][] = [];
    const signedAssistantMsg = {
      role: "assistant" as const,
      content: [
        {
          type: "tool-call" as const,
          toolCallId: "sig-1",
          toolName: "readFile",
          input: { path: "astro.config.mjs" },
          providerOptions: { google: { thoughtSignature: "sig-xyz-123" } },
        },
      ],
    };

    const model: InspectStepModel = {
      modelId: "google/gemini-helium",
      async invokeStep({ messages }) {
        seenMessagesByStep.push([...messages]);
        if (seenMessagesByStep.length === 1) {
          return {
            modelId: "google/gemini-helium",
            text: "",
            responseMessages: [signedAssistantMsg],
            inputTokens: 500,
            outputTokens: 100,
            estimatedCostUsd: 0.001,
            toolCalls: [
              {
                toolCallId: "sig-1",
                toolName: "readFile",
                input: { path: "astro.config.mjs" },
              },
            ],
          };
        }
        return {
          modelId: "google/gemini-helium",
          text: "",
          inputTokens: 600,
          outputTokens: 200,
          estimatedCostUsd: 0.002,
          toolCalls: [
            "architecture",
            "dependencies",
            "docs_config",
            "testing_ci",
          ].map((dim, i) => ({
            toolCallId: `c-${i}`,
            toolName: "submitAuditCard" as const,
            input: {
              dimension: dim,
              title: dim,
              severity: "healthy",
              headline: `Summary for ${dim}`,
              findings: [
                { claim: `Verified ${dim}`, evidence: [{ path: "README.md" }] },
              ],
            },
          })),
        };
      },
    };

    const result = await runInspectLoop({
      repo: sampleRepo,
      tree: makeTree(),
      seedFiles: [],
      readFiles: new Set(["README.md"]),
      initialBudget: { ...createInitialBudget("standard"), filesRead: 1 },
      githubClient: makeMockGitHubClient(),
      model,
    });

    expect(result.phase).toBe("completed");
    expect(seenMessagesByStep).toHaveLength(2);
    expect(seenMessagesByStep[1]).toContainEqual(signedAssistantMsg);
  });

  it("atomically caps concurrent readFile calls so charsRead never exceeds maxCharsTotal", async () => {
    const mockClient = makeMockGitHubClient({
      "astro.config.mjs": "A".repeat(16_000),
      "tsconfig.json": "B".repeat(16_000),
      "src/content/config.ts": "C".repeat(16_000),
    });

    const model = makeScriptedModel([
      // Request 3 x 16k files simultaneously when only 20k chars remain (60k/80k used)
      () => ({
        modelId: "mock/test-model",
        text: "",
        inputTokens: 400,
        outputTokens: 100,
        estimatedCostUsd: 0.001,
        toolCalls: [
          { toolCallId: "c1", toolName: "readFile", input: { path: "astro.config.mjs" } },
          { toolCallId: "c2", toolName: "readFile", input: { path: "tsconfig.json" } },
          { toolCallId: "c3", toolName: "readFile", input: { path: "src/content/config.ts" } },
        ],
      }),
      // Synthesis turn
      () => ({
        modelId: "mock/test-model",
        text: "",
        inputTokens: 300,
        outputTokens: 80,
        estimatedCostUsd: 0.001,
        toolCalls: [],
      }),
    ]);

    // Override readFile to honor maxChars just like the real client
    const cappedClient: GitHubReadOnlyClient = {
      ...mockClient,
      async readFile(params) {
        const base = await mockClient.readFile(params);
        if (!base.ok) return base;
        const cap = params.maxChars ?? 16_000;
        const raw = base.data.rawContent.slice(0, cap);
        return {
          ok: true,
          data: {
            ...base.data,
            rawContent: raw,
            returnedChars: raw.length,
            truncated: base.data.originalChars > cap,
          },
        };
      },
    };

    const budget = {
      ...createInitialBudget("quick"),
      filesRead: 2,
      charsRead: 60_000,
      maxCharsTotal: 80_000,
    };

    const result = await runInspectLoop({
      repo: sampleRepo,
      tree: makeTree(),
      seedFiles: [],
      readFiles: new Set(["README.md", "package.json"]),
      initialBudget: budget,
      githubClient: cappedClient,
      model,
    });

    expect(result.budget.charsRead).toBeLessThanOrEqual(80_000);
    expect(result.budget.stepsUsed).toBeLessThanOrEqual(budget.maxSteps);
    expect(result.phase).toBe("budget_exhausted");
    expect(result.terminationReason).toBe("budget_chars_exhausted");
  });

  it("does not duplicate tool-result messages already included in responseMessages", async () => {
    const capturedMessages: unknown[][] = [];
    const model: InspectStepModel = {
      modelId: "anthropic/claude-sonnet-5-6",
      async invokeStep({ messages }) {
        capturedMessages.push([...messages]);
        if (capturedMessages.length === 1) {
          return {
            modelId: "anthropic/claude-sonnet-5-6",
            text: "",
            inputTokens: 300,
            outputTokens: 60,
            estimatedCostUsd: 0.001,
            responseMessages: [
              {
                role: "assistant",
                content: [
                  {
                    type: "tool-call",
                    toolCallId: "dup-1",
                    toolName: "submitAuditCard",
                    input: { invalid: true },
                  },
                ],
              },
              {
                role: "tool",
                content: [
                  {
                    type: "tool-result",
                    toolCallId: "dup-1",
                    toolName: "submitAuditCard",
                    output: { type: "text", value: "SDK invalid tool error" },
                  },
                ],
              },
            ],
            toolCalls: [
              {
                toolCallId: "dup-1",
                toolName: "submitAuditCard",
                input: { invalid: true },
              },
            ],
          };
        }
        return {
          modelId: "anthropic/claude-sonnet-5-6",
          text: "",
          inputTokens: 300,
          outputTokens: 60,
          estimatedCostUsd: 0.001,
          toolCalls: [
            "architecture",
            "dependencies",
            "docs_config",
            "testing_ci",
          ].map((dim, i) => ({
            toolCallId: `ok-${i}`,
            toolName: "submitAuditCard" as const,
            input: {
              dimension: dim,
              title: dim,
              severity: "healthy",
              headline: `Ok ${dim}`,
              findings: [{ claim: `Backed ${dim}`, evidence: [{ path: "README.md" }] }],
            },
          })),
        };
      },
    };

    const result = await runInspectLoop({
      repo: sampleRepo,
      tree: makeTree(),
      seedFiles: [],
      readFiles: new Set(["README.md"]),
      initialBudget: { ...createInitialBudget("standard"), filesRead: 1 },
      githubClient: makeMockGitHubClient(),
      model,
    });

    expect(result.phase).toBe("completed");
    const step2Msgs = capturedMessages[1] as Array<{
      role: string;
      content: unknown;
    }>;
    const dupToolResults = step2Msgs.filter(
      (m) =>
        m.role === "tool" &&
        Array.isArray(m.content) &&
        m.content.some(
          (p) =>
            typeof p === "object" &&
            p !== null &&
            (p as { toolCallId?: string }).toolCallId === "dup-1"
        )
    );
    expect(dupToolResults).toHaveLength(1);
  });

  it("triggers graceful synthesis when wall-clock deadlineMs expires and counts synthesis in stepsUsed", async () => {
    let enteredSynth = false;
    const model = makeScriptedModel([
      // Step 1 delays 25ms, surpassing deadlineMs: 10
      () => ({
        modelId: "mock/test-model",
        text: "",
        inputTokens: 200,
        outputTokens: 50,
        estimatedCostUsd: 0.001,
        toolCalls: [
          { toolCallId: "t1", toolName: "readFile", input: { path: "astro.config.mjs" } },
        ],
      }),
      ({ allowReadTools }) => {
        expect(allowReadTools).toBe(false);
        return {
          modelId: "mock/test-model",
          text: "",
          inputTokens: 200,
          outputTokens: 50,
          estimatedCostUsd: 0.001,
          toolCalls: [],
        };
      },
    ]);

    const slowClient: GitHubReadOnlyClient = {
      ...makeMockGitHubClient(),
      async readFile(params) {
        await new Promise((r) => setTimeout(r, 25));
        return makeMockGitHubClient().readFile(params);
      },
    };

    const result = await runInspectLoop({
      repo: sampleRepo,
      tree: makeTree(),
      seedFiles: [],
      readFiles: new Set(["README.md"]),
      initialBudget: { ...createInitialBudget("quick"), maxSteps: 4, filesRead: 1 },
      githubClient: slowClient,
      model,
      deadlineMs: 10,
      observer: {
        onToolCallStart: vi.fn(),
        onToolCallResult: vi.fn(),
        onStepMetrics: vi.fn(),
        onVerifierReject: vi.fn(),
        onCardVerified: vi.fn(),
        onBudgetUpdate: vi.fn(),
        onEnterSynthesize: () => {
          enteredSynth = true;
        },
      },
    });

    expect(enteredSynth).toBe(true);
    expect(result.phase).toBe("budget_exhausted");
    expect(result.terminationReason).toBe("budget_time_exhausted");
    expect(result.budget.stepsUsed).toBe(2);
    expect(result.budget.stepsUsed).toBeLessThanOrEqual(4);
  });
});
