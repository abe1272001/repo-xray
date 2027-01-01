import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, tool, type LanguageModel, type ModelMessage } from "ai";
import { z } from "zod";
import {
  AuditCardDraftSchema,
  ByokProviderSchema,
  type ByokProvider,
} from "@/lib/contracts";
import {
  calculateCostFromCatalog,
  createUnavailableCatalog,
  type ModelCatalog,
} from "@/lib/agent/model-catalog";

export interface ByokHeaderConfig {
  provider: ByokProvider;
  apiKey: string;
  /** Optional explicit model from X-BYOK-Model; resolved dynamically via catalog if omitted. */
  model?: string;
}

export interface ResolvedByokConfig {
  provider: ByokProvider;
  apiKey: string;
  model: string;
}

/**
 * Extracts BYOK credentials exclusively from HTTP headers.
 * Never reads or writes credentials in agent.state, RunAgentInput, or logs.
 */
export function extractByokConfigFromHeaders(
  headers: Headers
): ByokHeaderConfig | null {
  const rawProvider = headers.get("x-byok-provider")?.trim().toLowerCase();
  const apiKey = headers.get("x-byok-key")?.trim();
  const rawModel = headers.get("x-byok-model")?.trim();

  if (!rawProvider || !apiKey) {
    return null;
  }

  const parsedProvider = ByokProviderSchema.safeParse(rawProvider);
  if (!parsedProvider.success) {
    return null;
  }

  return {
    provider: parsedProvider.data,
    apiKey,
    model: rawModel || undefined,
  };
}

export function redactSecrets(
  message: string,
  secrets: Array<string | undefined>
): string {
  let result = message;
  for (const secret of secrets) {
    if (secret && secret.length >= 6) {
      result = result.split(secret).join("[REDACTED]");
    }
  }
  return result;
}

export interface AgentToolCallRequest {
  toolCallId: string;
  toolName: "readFile" | "listWorkflows" | "getRecentCommits" | "submitAuditCard";
  input: unknown;
}

export interface InspectStepResponse {
  modelId: string;
  toolCalls: AgentToolCallRequest[];
  text: string;
  /** Raw assistant messages returned by the SDK (preserves provider metadata like Gemini thoughtSignature). */
  responseMessages?: ModelMessage[];
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
}

export interface InspectStepModel {
  readonly modelId: string;
  invokeStep(params: {
    system: string;
    messages: ModelMessage[];
    allowReadTools: boolean;
    signal?: AbortSignal;
  }): Promise<InspectStepResponse>;
}

const ReadFileInputSchema = z.object({
  path: z
    .string()
    .min(1)
    .describe("Exact repository file path copied from the tree index."),
});

const ListWorkflowsInputSchema = z.object({});

const GetRecentCommitsInputSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(5)
    .describe("Number of recent commits to fetch (max 10)."),
});

function buildLanguageModel(config: ResolvedByokConfig): LanguageModel {
  switch (config.provider) {
    case "anthropic": {
      const anthropic = createAnthropic({ apiKey: config.apiKey });
      return anthropic(config.model);
    }
    case "openai": {
      const openai = createOpenAI({ apiKey: config.apiKey });
      return openai(config.model);
    }
    case "google": {
      const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
      return google(config.model);
    }
  }
}

export function createAiSdkStepModel(
  config: ResolvedByokConfig,
  catalog: ModelCatalog = createUnavailableCatalog()
): InspectStepModel {
  const model = buildLanguageModel(config);

  const readTools = {
    readFile: tool({
      description:
        "Read a single text file from the pinned GitHub repository commit. Multiple readFile calls in one turn run concurrently.",
      inputSchema: ReadFileInputSchema,
    }),
    listWorkflows: tool({
      description: "List GitHub Actions workflows configured in the repository.",
      inputSchema: ListWorkflowsInputSchema,
    }),
    getRecentCommits: tool({
      description: "Fetch up to 10 recent commits on the default branch.",
      inputSchema: GetRecentCommitsInputSchema,
    }),
  };

  const submitTool = {
    submitAuditCard: tool({
      description:
        "Submit a structured audit card for one of the 4 dimensions (architecture, dependencies, docs_config, testing_ci). Every cited path must exist verbatim in the repository tree.",
      inputSchema: AuditCardDraftSchema,
    }),
  };

  return {
    modelId: `${config.provider}/${config.model}`,

    async invokeStep({ system, messages, allowReadTools, signal }) {
      const tools = allowReadTools ? { ...readTools, ...submitTool } : submitTool;

      const result = await generateText({
        model,
        system,
        messages,
        tools,
        abortSignal: signal,
      });

      const inputTokens = result.usage.inputTokens ?? 0;
      const outputTokens = result.usage.outputTokens ?? 0;
      // Prefer exact model snapshot reported by the upstream provider response
      const actualModelId = result.response?.modelId?.trim() || config.model;

      const toolCalls: AgentToolCallRequest[] = [];
      for (const tc of result.toolCalls) {
        if (
          tc.toolName === "readFile" ||
          tc.toolName === "listWorkflows" ||
          tc.toolName === "getRecentCommits" ||
          tc.toolName === "submitAuditCard"
        ) {
          toolCalls.push({
            toolCallId: tc.toolCallId,
            toolName: tc.toolName,
            input: tc.input,
          });
        }
      }

      return {
        modelId: `${config.provider}/${actualModelId}`,
        toolCalls,
        text: result.text,
        responseMessages: result.response?.messages,
        inputTokens,
        outputTokens,
        estimatedCostUsd: calculateCostFromCatalog(
          catalog,
          config.provider,
          actualModelId,
          inputTokens,
          outputTokens
        ),
      };
    },
  };
}
