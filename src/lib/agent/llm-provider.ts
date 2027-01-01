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

export interface ByokConfig {
  provider: ByokProvider;
  apiKey: string;
  model: string;
}

export const DEFAULT_BYOK_MODELS: Record<ByokProvider, string> = {
  anthropic: "claude-sonnet-4-5-20250929",
  openai: "gpt-4.1-mini",
  google: "gemini-2.5-flash",
};

/** Rough USD per 1M tokens used purely for client-side X-Ray cost telemetry. */
const MODEL_COST_PER_MILLION: Record<
  ByokProvider,
  { input: number; output: number }
> = {
  anthropic: { input: 3.0, output: 15.0 },
  openai: { input: 0.4, output: 1.6 },
  google: { input: 0.3, output: 2.5 },
};

export function estimateStepCostUsd(
  provider: ByokProvider,
  inputTokens: number,
  outputTokens: number
): number {
  const pricing = MODEL_COST_PER_MILLION[provider];
  return (
    (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000
  );
}

/**
 * Extracts BYOK credentials exclusively from HTTP headers.
 * Never reads or writes credentials in agent.state, RunAgentInput, or logs.
 */
export function extractByokConfigFromHeaders(
  headers: Headers
): ByokConfig | null {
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
    model: rawModel || DEFAULT_BYOK_MODELS[parsedProvider.data],
  };
}

export function redactSecrets(message: string, secrets: Array<string | undefined>): string {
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
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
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

function buildLanguageModel(config: ByokConfig): LanguageModel {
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

export function createAiSdkStepModel(config: ByokConfig): InspectStepModel {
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
        modelId: `${config.provider}/${config.model}`,
        toolCalls,
        text: result.text,
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateStepCostUsd(
          config.provider,
          inputTokens,
          outputTokens
        ),
      };
    },
  };
}
