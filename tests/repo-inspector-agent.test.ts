import { EventType, type BaseEvent, type RunAgentInput } from "@ag-ui/core";
import { firstValueFrom, toArray } from "rxjs";
import { describe, expect, it } from "vitest";
import { InMemoryCancelStore } from "@/lib/agent/cancel-store";
import type { InspectStepModel } from "@/lib/agent/llm-provider";
import { RepoInspectorAgent } from "@/lib/agent/repo-inspector-agent";
import {
  frameUntrustedRepoFile,
  type GitHubReadOnlyClient,
} from "@/lib/github/client";

function makeInput(overrides: Partial<RunAgentInput> = {}): RunAgentInput {
  return {
    threadId: "thread-1",
    runId: "run-1",
    state: {},
    messages: [],
    tools: [],
    context: [],
    forwardedProps: {
      repoUrl: "https://github.com/abe1272001/abe.dev",
      budgetPreset: "quick",
    },
    ...overrides,
  };
}

function makeFakeGitHub(): GitHubReadOnlyClient {
  const paths = new Set(["README.md", "package.json", "astro.config.mjs"]);
  return {
    async getRepoMeta() {
      return {
        ok: true,
        data: {
          owner: "abe1272001",
          name: "abe.dev",
          defaultBranch: "main",
          commitSha: "a84c91f1234",
          htmlUrl: "https://github.com/abe1272001/abe.dev",
          description: "Site",
          primaryLanguage: "Astro",
          totalTreeEntries: 0,
        },
      };
    },
    async getRepoTree() {
      return {
        ok: true,
        data: {
          commitSha: "a84c91f1234",
          totalEntries: paths.size,
          truncatedByGitHub: false,
          authoritativePaths: new Set(paths),
          llmTreePreview: Array.from(paths),
        },
      };
    },
    async readFile({ path }) {
      const rawContent = `content of ${path}`;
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
      return { ok: true, data: [] };
    },
    async getRecentCommits() {
      return { ok: true, data: [] };
    },
  };
}

describe("RepoInspectorAgent AG-UI stream", () => {
  it("streams standard AG-UI 1.0 lifecycle, tool, state, custom, and finished events", async () => {
    const stepModel: InspectStepModel = {
      modelId: "mock/fast",
      async invokeStep() {
        return {
          modelId: "mock/fast",
          text: "",
          inputTokens: 400,
          outputTokens: 120,
          estimatedCostUsd: 0.001,
          toolCalls: [
            "architecture",
            "dependencies",
            "docs_config",
            "testing_ci",
          ].map((dim, idx) => ({
            toolCallId: `card-${idx}`,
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

    const agent = new RepoInspectorAgent({
      githubClient: makeFakeGitHub(),
      stepModel,
      cancelStore: new InMemoryCancelStore(),
    });

    const events = await firstValueFrom(agent.run(makeInput()).pipe(toArray()));
    const types = events.map((e) => e.type);

    expect(types[0]).toBe(EventType.RUN_STARTED);
    expect(types).toContain(EventType.STEP_STARTED);
    expect(types).toContain(EventType.TOOL_CALL_START);
    expect(types).toContain(EventType.TOOL_CALL_ARGS);
    expect(types).toContain(EventType.TOOL_CALL_END);
    expect(types).toContain(EventType.TOOL_CALL_RESULT);
    expect(types).toContain(EventType.STATE_SNAPSHOT);
    expect(types).toContain(EventType.STATE_DELTA);
    expect(types).toContain(EventType.CUSTOM);
    expect(types[types.length - 1]).toBe(EventType.RUN_FINISHED);
  });

  it("cancels an active run via CancelStore and emits RUN_ERROR with code ABORTED", async () => {
    const cancelStore = new InMemoryCancelStore();
    const stepModel: InspectStepModel = {
      modelId: "mock/slow",
      async invokeStep({ signal }) {
        return new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
          setTimeout(() => {
            cancelStore.cancel("run-cancel-test");
          }, 15);
        });
      },
    };

    const agent = new RepoInspectorAgent({
      githubClient: makeFakeGitHub(),
      stepModel,
      cancelStore,
    });

    const events = await firstValueFrom(
      agent.run(makeInput({ runId: "run-cancel-test" })).pipe(toArray())
    );
    const last = events[events.length - 1] as BaseEvent & { code?: string };

    expect(last.type).toBe(EventType.RUN_ERROR);
    expect(last.code).toBe("ABORTED");
    expect(cancelStore.has("run-cancel-test")).toBe(false);
  });

  it("redacts BYOK API keys and GitHub tokens from all emitted AG-UI events and error messages", async () => {
    const secretByok = "sk-ant-super-secret-byok-987654321";
    const secretGh = "ghp_super_secret_token_123456789";

    const stepModel: InspectStepModel = {
      modelId: "mock/error",
      async invokeStep() {
        throw new Error(
          `Upstream auth failed for key ${secretByok} with token ${secretGh}`
        );
      },
    };

    const agent = new RepoInspectorAgent({
      byokConfig: {
        provider: "anthropic",
        apiKey: secretByok,
        model: "claude-sonnet-5-6",
      },
      githubToken: secretGh,
      githubClient: makeFakeGitHub(),
      stepModel,
      cancelStore: new InMemoryCancelStore(),
    });

    const events = await firstValueFrom(agent.run(makeInput()).pipe(toArray()));
    const serialized = JSON.stringify(events);

    expect(serialized).not.toContain(secretByok);
    expect(serialized).not.toContain(secretGh);
    expect(serialized).toContain("[REDACTED]");

    const last = events[events.length - 1] as BaseEvent & {
      code?: string;
      message?: string;
    };
    expect(last.type).toBe(EventType.RUN_ERROR);
    expect(last.message).not.toContain(secretByok);
    expect(last.message).not.toContain(secretGh);
  });

  it("classifies provider 429 quota errors cleanly as QUOTA_EXCEEDED", async () => {
    const stepModel: InspectStepModel = {
      modelId: "google/gemini-4-neon",
      async invokeStep() {
        throw new Error(
          "Quota exceeded for metric: generate_content_free_tier_requests, limit: 0, model: gemini-4-neon"
        );
      },
    };

    const agent = new RepoInspectorAgent({
      githubClient: makeFakeGitHub(),
      stepModel,
      cancelStore: new InMemoryCancelStore(),
    });

    const events = await firstValueFrom(agent.run(makeInput()).pipe(toArray()));
    const last = events[events.length - 1] as BaseEvent & {
      code?: string;
      message?: string;
    };
    expect(last.type).toBe(EventType.RUN_ERROR);
    expect(last.code).toBe("QUOTA_EXCEEDED");
    expect(last.message).toContain("gemini-4-neon");
  });
});
